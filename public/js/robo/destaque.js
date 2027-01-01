// =============================================================================
// DESTAQUE GUIADO — "onde preencho o horário?" (Pacote 112)
// =============================================================================
// O robô acha o campo ou botão na tela que a pessoa está vendo e o destaca (contorno pulsando + rolagem até ele), sem mexer em nada.
// Só destaca o que EXISTE na tela agora; se não achar, a pergunta segue para a biblioteca. Nada é preenchido, clicado nem salvo.
// A busca é feita pelo texto visível (rótulos, botões, títulos de seção): mudou a tela, o destaque acompanha sozinho.
// =============================================================================

import { normalizar } from './busca.js';

const VERBOS_DE_PREENCHER = '(?:preencho|informo|coloco|escolho|seleciono|digito|marco|digitar|preencher|informar|escolher)';
const ARTIGOS = '(?:o|a|os|as|um|uma)?\\s*';

/** Nome do campo/botão pedido na frase, ou null. Exige "campo"/"botão" ou um verbo de preencher, para não atropelar consultas e a biblioteca. */
export function interpretarPedidoDeDestaque(texto) {
  if (!texto) return null;
  const t = normalizar(texto).replace(/[?!.]+$/, '').trim();
  const limpar = (n) => n.replace(/^(?:de|do|da|dos|das)\s+/, '').replace(/\s+(?:na tela|aqui|nesta tela|nessa tela)$/, '').trim();
  let m = t.match(new RegExp(`^(?:onde|em que lugar)\\s+(?:eu\\s+)?${VERBOS_DE_PREENCHER}\\s+${ARTIGOS}(?:campo|botao|opcao)?\\s*(.+)$`));
  if (!m) m = t.match(new RegExp(`^(?:onde|em que lugar)\\s+(?:fica|esta|estao|ficam)\\s+${ARTIGOS}(?:campo|botao|opcao)\\s*(.+)$`));
  if (!m) m = t.match(new RegExp(`^(?:me\\s+)?(?:mostre|mostra|destaque|destaca|aponte|aponta|indique|indica)\\s+(?:(?:pra|para)\\s+mim\\s+)?${ARTIGOS}(?:campo|botao|opcao)\\s*(.+)$`));
  if (!m) return null;
  const nome = limpar(m[m.length - 1]);
  return nome.length >= 3 ? nome : null;
}

const SELETOR = 'label, legend, .campo__rotulo, button, a.botao, [role="tab"], h2, h3, summary';

/** O elemento a destacar para `nome` dentro de `raiz` (ou null). Ignora o próprio robô e elementos escondidos. */
export function acharCampo(raiz, nome) {
  if (!raiz || !nome) return null;
  const alvo = normalizar(nome);
  const achados = [];
  for (const el of raiz.querySelectorAll(SELETOR)) {
    if (el.closest('#robo-janela, #robo-botao, #robo-balao')) continue;
    if (el.hidden || el.closest('[hidden]')) continue;
    const texto = normalizar(el.textContent || el.getAttribute('aria-label') || '');
    if (!texto || texto.length > 80) continue;
    const pontos = texto === alvo ? 3 : texto.startsWith(alvo) ? 2 : new RegExp(`\\b${alvo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(texto) ? 1 : 0;
    if (pontos) achados.push({ el, pontos, tamanho: texto.length });
  }
  if (!achados.length) return null;
  achados.sort((a, b) => b.pontos - a.pontos || a.tamanho - b.tamanho);
  const el = achados[0].el;
  // rótulo → o campo que ele descreve (ou o bloco do campo); título de seção/botão → ele mesmo
  if (el.tagName === 'LABEL') return el.control || el.closest('.campo, .campo-grupo, [class*="campo"]') || el;
  if (el.tagName === 'LEGEND') return el.closest('fieldset') || el;
  if (el.classList.contains('campo__rotulo')) return el.closest('.campo') || el.parentElement || el;
  return el;
}

let anterior = null; let temporizador = null;
export function limparDestaque() { clearTimeout(temporizador); anterior?.classList.remove('robo-destaque'); anterior = null; }

/** Contorno pulsando por alguns segundos e rolagem até o elemento. */
export function destacar(el, ms = 7000) {
  limparDestaque();
  el.classList.add('robo-destaque');
  try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* navegador antigo */ }
  anterior = el;
  temporizador = setTimeout(limparDestaque, ms);
}
