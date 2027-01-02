// =============================================================================
// TÉCNICO BOT — o robozinho flutuante e a janela de conversa
// =============================================================================
// • Fica por cima de TODAS as telas (inclusive as públicas), em um único elemento criado aqui; não altera as rotas.
// • Arrasta com o dedo (Pointer Events; Touch Events como reserva), sem abrir a conversa sem querer, e lembra a posição.
// • Responde só com a biblioteca local (biblioteca.js). Não lê nem altera dados do app; é um orientador.
// • Sem resposta: mostra a frase combinada e o botão de WhatsApp para o administrador (o usuário toca em enviar).
// =============================================================================

import { sessao, aoMudarSessao } from '../nucleo/sessao.js';
import { BIBLIOTECA, TEXTO_SEM_RESPOSTA } from './biblioteca.js';
import { perguntar, perfisDoUsuario, sugestoesDaRota } from './busca.js';
import { interpretarAtalho, entradaDaSugestao, mensagensDoTutorial, mensagemDeAssuntos, mensagemDoAssunto, FRASE_TUTORIAL, FRASE_OUTRAS } from './atalhos.js';
import { rotaAtual, textoDaTela, textoConferivel, mensagemDeAbertura, ROTAS_COM_FORMULARIO, ROTAS_PREENCHIVEIS } from './contexto.js';
import { CHAVE_POSICAO, CHAVE_CONVERSA, CHAVE_BALAO, CHAVE_AVISO_VOZ, destinoDasDuvidas, linkDaDuvida } from './configuracao.js';
import { preenchedorAtual, mensagemDoPreenchimento, avisarQuandoRegistrar } from './preenchimento.js';
import { interpretarDestino, podeAbrir, mensagemDeNavegacao } from './navegacao.js';
import { ehPergunta } from './interpretar.js';
import { responderConsulta, responderOperacao, podeAgendarPorConversa, dadosParaAgendar, dadosParaBloquear, hojeLocal } from './dados.js';
import { ehInicioDeAgendamento, iniciarAgendamento, avancarAgendamento } from './agendar-conversa.js';
import { interpretarPedidoDeDestaque, acharCampo, destacar, limparDestaque } from './destaque.js';
import { passosDaTela, trilhaDoPerfil, interpretarComando, iniciarTela, mensagemDoPasso, passoEfetivo, mensagemDeOferta, mensagemDaOfertaDaTrilha, FRASE_TRILHA } from './tutorial.js';
import { nomesAusentes, textoDoAlerta } from './consistencia.js';
import { ehInicioDeBloqueio, iniciarBloqueio, avancarBloqueio } from './bloqueio-conversa.js';
import { suportaReconhecimento, suportaFala, textoParaFalar, mensagemDeErroDeVoz, ouvir, falar, pararDeFalar } from './voz.js';

const TAMANHO = 52; // px do botão
const MARGEM = 8;
const LIMIAR_ARRASTO = 6; // px: abaixo disso é toque, acima é arrasto
const MAX_MENSAGENS = 40;

const SVG_ROBO = `<svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true" focusable="false">
  <line x1="24" y1="6" x2="24" y2="11" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><circle cx="24" cy="5.5" r="2.6" fill="#ffd166"/>
  <rect x="9" y="11" width="30" height="26" rx="9" fill="#fff"/><rect x="3.5" y="20" width="4" height="9" rx="2" fill="#fff"/><rect x="40.5" y="20" width="4" height="9" rx="2" fill="#fff"/>
  <circle cx="18" cy="23" r="3.6" fill="#0b6e99"/><circle cx="30" cy="23" r="3.6" fill="#0b6e99"/>
  <path d="M18 30.5 Q24 35 30 30.5" stroke="#0b6e99" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>`;
const SVG_ENVIAR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l16-8-6 16-3-7-7-1z"/></svg>';
const SVG_NOVA = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5"/></svg>';
const SVG_MIC = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const SVG_SOM = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const SVG_FECHAR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

let el = null; // { raiz, botao, balao, janela, mensagens, sugestoes, campo, ... }
let conversa = [];
let aberto = false;
let posicao = null; // { fx, fy } frações 0..1 dentro da área livre
let temporizadorBalao = null;
let escutando = null; // { parar } enquanto o microfone está ligado
let lendo = { indice: -1, fala: null }; // resposta que está sendo lida em voz alta

// ------------------------------------------------------------------ armazenamento do aparelho (nunca quebra o app)
function lerJSON(armazem, chave, padrao) {
  try { const t = armazem.getItem(chave); return t ? JSON.parse(t) : padrao; } catch { return padrao; }
}
function gravarJSON(armazem, chave, valor) {
  try { armazem.setItem(chave, JSON.stringify(valor)); } catch { /* sem armazenamento: o robô funciona do mesmo jeito */ }
}

// ------------------------------------------------------------------ texto com **negrito** (sem innerHTML: o texto nunca vira código)
export function escreverComNegrito(pai, texto) {
  String(texto).split(/(\*\*[^*]+\*\*)/).forEach((parte) => {
    if (!parte) return;
    if (parte.startsWith('**') && parte.endsWith('**')) {
      const b = document.createElement('strong');
      b.textContent = parte.slice(2, -2);
      pai.append(b);
    } else pai.append(document.createTextNode(parte));
  });
}
function criar(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

// ------------------------------------------------------------------ posição do botão
function margens() {
  const sonda = el.sonda.getBoundingClientRect(); // padding = áreas seguras do aparelho (ver robo.css)
  const menu = document.getElementById('menu-topo');
  return { topo: MARGEM + (sonda.top || 0), baixo: MARGEM, esq: MARGEM, dir: MARGEM, menuBaixo: menu && !menu.hidden ? menu.getBoundingClientRect().bottom : 0 };
}
function areaLivre() {
  const larg = document.documentElement.clientWidth;
  const alt = window.innerHeight;
  const m = margens();
  const xmin = m.esq; const xmax = Math.max(xmin, larg - TAMANHO - m.dir);
  const ymin = m.topo; const ymax = Math.max(ymin, alt - TAMANHO - m.baixo);
  return { xmin, xmax, ymin, ymax, m };
}
function posicaoInicial() {
  // À direita, na parte de baixo, logo acima da faixa dos botões fixos (ex.: "Agendar"). O topo do lado direito é ocupado pelo ⋮ e
  // pelas setas do calendário; ali o robô tapava botões. A pessoa pode arrastar para onde preferir (e a posição fica salva).
  const a = areaLivre();
  const y = a.m.menuBaixo > 0 ? a.ymax - 84 : a.ymin + (a.ymax - a.ymin) * 0.5; // telas públicas (sem menu): meio da altura
  return { fx: 1, fy: a.ymax === a.ymin ? 0 : Math.min(1, Math.max(0, (y - a.ymin) / (a.ymax - a.ymin))) };
}
function aplicarPosicao() {
  const a = areaLivre();
  // posição inicial NÃO é guardada: enquanto a pessoa não arrasta, ela é recalculada (o menu pode aparecer depois)
  const p = posicao || lerJSON(localStorage, CHAVE_POSICAO, null) || posicaoInicial();
  const fx = Math.min(1, Math.max(0, Number(p.fx) || 0));
  const fy = Math.min(1, Math.max(0, Number(p.fy) || 0));
  const x = a.xmin + (a.xmax - a.xmin) * fx;
  const y = a.ymin + (a.ymax - a.ymin) * fy;
  el.botao.style.left = `${Math.round(x)}px`;
  el.botao.style.top = `${Math.round(y)}px`;
  posicionarBalao(x, y);
}
function posicionarBalao(x, y) {
  if (el.balao.hidden) return;
  const larg = document.documentElement.clientWidth;
  const aEsquerda = x > larg / 2;
  el.balao.classList.toggle('robo-balao--direita', !aEsquerda);
  const largBalao = el.balao.offsetWidth || 180;
  el.balao.style.top = `${Math.round(y + 6)}px`;
  el.balao.style.left = `${Math.round(aEsquerda ? Math.max(MARGEM, x - largBalao - 8) : Math.min(larg - largBalao - MARGEM, x + TAMANHO + 8))}px`;
}
function guardarPosicao(x, y) {
  const a = areaLivre();
  posicao = { fx: a.xmax === a.xmin ? 0 : (x - a.xmin) / (a.xmax - a.xmin), fy: a.ymax === a.ymin ? 0 : (y - a.ymin) / (a.ymax - a.ymin) };
  gravarJSON(localStorage, CHAVE_POSICAO, posicao);
}

// ------------------------------------------------------------------ arrastar (Pointer Events; Touch Events se não houver)
function ligarArrasto() {
  const b = el.botao;
  let inicio = null;
  let arrastou = false;

  const comecar = (cx, cy) => {
    const r = b.getBoundingClientRect();
    inicio = { cx, cy, x: r.left, y: r.top };
    arrastou = false;
    esconderBalao();
  };
  const mover = (cx, cy) => {
    if (!inicio) return;
    const dx = cx - inicio.cx; const dy = cy - inicio.cy;
    if (!arrastou && Math.hypot(dx, dy) < LIMIAR_ARRASTO) return;
    arrastou = true;
    b.classList.add('robo-botao--arrastando');
    const a = areaLivre();
    const x = Math.min(a.xmax, Math.max(a.xmin, inicio.x + dx));
    const y = Math.min(a.ymax, Math.max(a.ymin, inicio.y + dy));
    b.style.left = `${Math.round(x)}px`;
    b.style.top = `${Math.round(y)}px`;
  };
  const soltar = () => {
    if (!inicio) return;
    b.classList.remove('robo-botao--arrastando');
    if (arrastou) {
      const r = b.getBoundingClientRect();
      guardarPosicao(r.left, r.top);
      el.ignorarCliqueAte = Date.now() + 350; // o "clique" que o navegador gera ao soltar não abre a conversa
    }
    inicio = null;
  };

  if (window.PointerEvent) {
    b.addEventListener('pointerdown', (e) => { if (e.button > 0) return; b.setPointerCapture?.(e.pointerId); comecar(e.clientX, e.clientY); });
    b.addEventListener('pointermove', (e) => mover(e.clientX, e.clientY));
    b.addEventListener('pointerup', soltar);
    b.addEventListener('pointercancel', soltar);
  } else {
    b.addEventListener('touchstart', (e) => { const t = e.touches[0]; comecar(t.clientX, t.clientY); }, { passive: true });
    b.addEventListener('touchmove', (e) => { const t = e.touches[0]; mover(t.clientX, t.clientY); if (arrastou) e.preventDefault(); }, { passive: false });
    b.addEventListener('touchend', soltar);
    b.addEventListener('touchcancel', soltar);
  }
  b.addEventListener('click', () => {
    if (Date.now() < (el.ignorarCliqueAte || 0)) return;
    alternar();
  });
  // Teclado: setas movem o robô (acessibilidade), Enter/Espaço abre.
  b.addEventListener('keydown', (e) => {
    const passos = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] };
    if (!passos[e.key]) return;
    e.preventDefault();
    const atual = posicao || lerJSON(localStorage, CHAVE_POSICAO, null) || posicaoInicial();
    posicao = { fx: Math.min(1, Math.max(0, atual.fx + passos[e.key][0])), fy: Math.min(1, Math.max(0, atual.fy + passos[e.key][1])) };
    gravarJSON(localStorage, CHAVE_POSICAO, posicao);
    aplicarPosicao();
  });
}

// ------------------------------------------------------------------ balão "Precisa de ajuda nesta tela?"
function esconderBalao() {
  clearTimeout(temporizadorBalao);
  if (el?.balao) el.balao.hidden = true;
}
let balaoOcupadoAte = 0; // o aviso "Preenchi a tela" não pode ser trocado pelo balão padrão da rota
function talvezMostrarBalao() {
  if (aberto || !el || el.raiz.hidden || Date.now() < balaoOcupadoAte) return;
  const { padrao } = rotaAtual();
  if (!ROTAS_COM_FORMULARIO.includes(padrao)) { esconderBalao(); return; }
  const vistos = lerJSON(sessionStorage, CHAVE_BALAO, []);
  if (vistos.includes(padrao)) return;
  gravarJSON(sessionStorage, CHAVE_BALAO, [...vistos, padrao]);
  el.balao.textContent = ROTAS_PREENCHIVEIS.includes(padrao) ? 'Posso preencher falando' : 'Precisa de ajuda nesta tela?';
  el.balao.hidden = false;
  aplicarPosicao();
  clearTimeout(temporizadorBalao);
  temporizadorBalao = setTimeout(esconderBalao, 9000);
}

// ------------------------------------------------------------------ conversa
function salvarConversa() { gravarJSON(sessionStorage, CHAVE_CONVERSA, conversa.slice(-MAX_MENSAGENS)); }

function desenharMensagem(m, indice) {
  const linha = criar('div', `robo-msg robo-msg--${m.de}`);
  if (m.de === 'eu') { linha.textContent = m.texto; return linha; }
  if (m.titulo) linha.append(Object.assign(criar('div', 'robo-msg__titulo'), {}));
  if (m.titulo) escreverComNegrito(linha.lastChild, m.titulo);
  if (m.texto) { const p = criar('div', 'robo-msg__texto'); escreverComNegrito(p, m.texto); linha.append(p); }
  if (m.linhas?.length) {
    const ul = criar('ul', 'robo-msg__lista');
    m.linhas.forEach((t) => { const li = document.createElement('li'); escreverComNegrito(li, t); ul.append(li); });
    linha.append(ul);
  }
  if (m.passos?.length) {
    const ol = criar('ol', 'robo-msg__passos');
    m.passos.forEach((t) => { const li = document.createElement('li'); escreverComNegrito(li, t); ol.append(li); });
    linha.append(ol);
  }
  if (m.nota) { const n = criar('div', 'robo-msg__nota'); escreverComNegrito(n, m.nota); linha.append(n); }
  if (m.fim) { const f = criar('div', 'robo-msg__texto'); escreverComNegrito(f, m.fim); linha.append(f); }
  if (m.tela) linha.append(criar('div', 'robo-msg__tela', `Tela: ${m.tela}`));
  if (m.abrir) {
    const b = criar('button', 'botao botao--bloco robo-msg__abrir', m.abrir.rotulo); b.type = 'button'; b.dataset.abrir = String(indice);
    linha.append(b);
  }
  if (m.link) {
    const a = criar('a', 'botao botao--whatsapp botao--bloco robo-msg__zap', 'Enviar ao administrador');
    a.href = m.link; a.target = '_blank'; a.rel = 'noopener';
    linha.append(a);
  }
  if (suportaFala() && textoParaFalar(m)) {
    const b = criar('button', 'robo-ouvir'); b.type = 'button'; b.dataset.ouvir = String(indice);
    b.innerHTML = SVG_SOM; b.append(criar('span', '', lendo.indice === indice ? 'Parar' : 'Ouvir'));
    b.setAttribute('aria-label', lendo.indice === indice ? 'Parar de ler a resposta' : 'Ouvir a resposta em voz alta');
    linha.append(b);
  }
  if (m.sugestoes?.length) {
    const o = criar('div', 'robo-msg__outras');
    // Pacote 115: botão tocado fica azul (selecionado); botões de mensagens antigas do tutorial ficam desativados
    const antiga = m.tut && indice < conversa.length - 1;
    m.sugestoes.forEach((p) => {
      const c = criar('button', `robo-chip robo-chip--pequeno${m.marcado === p.frase ? ' robo-chip--marcado' : ''}`, p.rotulo);
      c.type = 'button'; c.dataset.pergunta = p.frase; c.dataset.msg = String(indice); c.disabled = antiga; o.append(c);
    });
    linha.append(o);
  }
  if (m.itens?.length) {
    const o = criar('div', 'robo-msg__outras');
    if (m.itensRotulo) o.append(criar('div', '', m.itensRotulo));
    m.itens.forEach((p) => { const c = criar('button', 'robo-chip robo-chip--pequeno', p.rotulo); c.type = 'button'; c.dataset.rota = p.rota; o.append(c); });
    linha.append(o);
  }
  if (m.outras?.length) {
    const o = criar('div', 'robo-msg__outras', 'Também posso explicar:');
    m.outras.forEach((p) => { const c = criar('button', 'robo-chip robo-chip--pequeno', p.titulo); c.type = 'button'; c.dataset.pergunta = p.perguntas[0]; o.append(c); });
    linha.append(o);
  }
  return linha;
}

function redesenharConversa() {
  el.mensagens.replaceChildren(...conversa.map((m, i) => desenharMensagem(m, i)));
  rolarParaOFim();
}
function rolarParaOFim() {
  const area = el.mensagens;
  const ultima = area.lastElementChild;
  // resposta comprida: mostra o COMEÇO dela (senão a pessoa teria que rolar para cima para ler o primeiro passo)
  if (ultima && ultima.classList.contains('robo-msg--bot') && ultima.offsetHeight > area.clientHeight - 24) {
    area.scrollTop += ultima.getBoundingClientRect().top - area.getBoundingClientRect().top - 8;
  } else area.scrollTop = area.scrollHeight;
}

function sugestoes() {
  const { padrao } = rotaAtual();
  el.janela.classList.toggle('robo-janela--tutorial', !!tutorial);
  if (tutorial) { // Pacote 114: durante o tutorial os botões de baixo são os do passo (Próximo, Voltar, Sair)
    const m = mensagemDoPasso(tutorial, perfisDoUsuario(sessao), trilhaDoPerfil(perfisDoUsuario(sessao)), modoDaTela());
    const chipT = (texto, frase) => { const c = criar('button', 'robo-chip robo-chip--pequeno', texto); c.type = 'button'; c.dataset.pergunta = frase; return c; };
    if (m) { el.sugestoes.replaceChildren(...m.sugestoes.map((x) => chipT(x.rotulo, x.frase)), chipT('Repetir passo', 'tutorial repetir')); return; }
  }
  const lista = sugestoesDaRota(padrao, perfisDoUsuario(sessao));
  const chip = (texto, frase, extra = '') => { const c = criar('button', `robo-chip${extra}`, texto); c.type = 'button'; c.dataset.pergunta = frase; return c; };
  // Tutorial desta página primeiro, as perguntas da tela no meio, "Outras dúvidas" por último (Pacote 113)
  el.sugestoes.replaceChildren(
    chip(FRASE_TUTORIAL, FRASE_TUTORIAL),
    ...(padrao === '/' && trilhaDoPerfil(perfisDoUsuario(sessao)).length > 1 ? [chip('Primeiros passos', FRASE_TRILHA)] : []),
    ...lista.map((t) => chip(t, t.replace(/\?$/, ''))),
    chip(FRASE_OUTRAS, FRASE_OUTRAS, ' robo-chip--outras'),
  );
}

// ------------------------------------------------------------------ tutorial guiado (Pacote 114)
const CHAVE_TUTORIAL = 'meu-tecnico-robo-tutorial';
const CHAVE_VISTOS = 'meu-tecnico-tutorial-visto';
let tutorial = lerJSON(sessionStorage, CHAVE_TUTORIAL, null);
let religarAuto = null; let esperaAuto = 0;

function gravarTutorial() { if (tutorial) gravarJSON(sessionStorage, CHAVE_TUTORIAL, tutorial); else sessionStorage.removeItem(CHAVE_TUTORIAL); }
const areaDaTela = () => document.getElementById('conteudo');
const modoDaTela = () => areaDaTela()?.querySelector('input[type="radio"][name^="modo"]:checked')?.value || null;
const alvoDoPasso = (p) => (p.alvo ? acharCampo(areaDaTela(), p.alvo) : null);
function desligarAuto() { clearTimeout(esperaAuto); if (religarAuto) { religarAuto(); religarAuto = null; } }

function encerrarTutorial(texto) {
  desligarAuto(); limparDestaque();
  tutorial = null; gravarTutorial();
  if (texto) conversa.push({ de: 'bot', texto });
  salvarConversa();
  if (el) { sugestoes(); if (aberto) redesenharConversa(); }
}

function iniciarTutorial(rota, trilha) {
  tutorial = iniciarTela(rota, trilha);
  if (rotaAtual().padrao !== rota) { tutorial.aguardando = true; gravarTutorial(); location.hash = `#${rota}`; return; }
  mostrarPasso();
}

/** Acha o passo a mostrar (pulando opcionais que não existem na tela agora); vai para a próxima tela quando acabam. */
function mostrarPasso(sentido = 1) {
  const perfis = perfisDoUsuario(sessao);
  const d = passosDaTela(tutorial.rota, perfis);
  if (!d) { encerrarTutorial(); return; }
  tutorial.aguardando = false;
  while (tutorial.i >= 0 && tutorial.i < d.passos.length && d.passos[tutorial.i].opcional && d.passos[tutorial.i].alvo && !alvoDoPasso(d.passos[tutorial.i])) tutorial.i += sentido;
  if (tutorial.i < 0) tutorial.i = 0;
  if (tutorial.i >= d.passos.length) { terminarTela(); return; }
  const rotas = trilhaDoPerfil(perfis);
  const modo = modoDaTela();
  const m = mensagemDoPasso(tutorial, perfis, rotas, modo);
  const alvo = alvoDoPasso(passoEfetivo(d.passos[tutorial.i], modo));
  desligarAuto();
  if (alvo) { destacar(alvo, 180000); if (!m.ultimo) ligarAvancoAutomatico(alvo, tutorial.i); } else limparDestaque();
  if (d.passos[tutorial.i].modos) ligarMudancaDeModo(tutorial.i);
  const { passo, ultimo, ...msg } = m;
  conversa.push(msg);
  gravarTutorial(); salvarConversa();
  if (!aberto) abrir(); else { sugestoes(); redesenharConversa(); }
}

/** Avança sozinho quando a pessoa mexe no campo (ou toca no botão) do passo. Nunca no último passo (ele costuma salvar e sair da tela). */
function ligarAvancoAutomatico(alvo, indice) {
  const evento = alvo.matches('button, a, summary') ? 'click' : 'change';
  const ouvinte = (e) => {
    if (e.target.closest?.('#robo-janela') || !alvo.contains(e.target)) return;
    clearTimeout(esperaAuto);
    esperaAuto = setTimeout(() => { if (tutorial && tutorial.i === indice && rotaAtual().padrao === tutorial.rota) comandoDoTutorial('proximo'); }, 700);
  };
  document.addEventListener(evento, ouvinte, true);
  religarAuto = () => document.removeEventListener(evento, ouvinte, true);
}

/** Passo que acompanha uma escolha da tela: ao escolher outro modo, a ajuda e o destaque mudam (sem repetir o passo na conversa). */
function ligarMudancaDeModo(indice) {
  const anterior = religarAuto;
  const ouvinte = (e) => {
    if (!/^modo/.test(e.target.name || '')) return;
    const valor = e.target.value;
    setTimeout(() => { // espera a tela abrir o painel do modo escolhido (ela trata o mesmo evento)
      if (!tutorial || tutorial.i !== indice) return;
      const perfis = perfisDoUsuario(sessao);
      const d = passosDaTela(tutorial.rota, perfis);
      const m = mensagemDoPasso(tutorial, perfis, trilhaDoPerfil(perfis), valor);
      const alvo = alvoDoPasso(passoEfetivo(d.passos[indice], valor));
      if (alvo) destacar(alvo, 180000); else limparDestaque();
      const { passo, ultimo, ...msg } = m;
      conversa.push(msg); salvarConversa();
      if (aberto) { sugestoes(); redesenharConversa(); }
    }, 150);
  };
  document.addEventListener('change', ouvinte, true);
  religarAuto = () => { document.removeEventListener('change', ouvinte, true); anterior?.(); };
}

function terminarTela() {
  const rotas = trilhaDoPerfil(perfisDoUsuario(sessao));
  const prox = tutorial.trilha >= 0 ? rotas[tutorial.trilha + 1] : null;
  if (!prox) { encerrarTutorial(tutorial.trilha >= 0 ? 'Pronto! Você passou pelos **Primeiros passos**. Quando tiver dúvida, é só perguntar.' : 'Tutorial concluído. Se ficar com dúvida, é só perguntar.'); return; }
  desligarAuto(); limparDestaque();
  iniciarTutorial(prox, tutorial.trilha + 1);
}

function comandoDoTutorial(tipo) {
  const perfis = perfisDoUsuario(sessao);
  const rota = rotaAtual().padrao;
  const avisar = (texto) => { conversa.push({ de: 'bot', texto }); salvarConversa(); redesenharConversa(); };
  if (tipo === 'depois') { avisar('Tudo bem. Quando quiser, toque em **Tutorial desta página**.'); return; }
  if (tipo === 'comecar') { if (passosDaTela(rota, perfis)) iniciarTutorial(rota, -1); else avisar('Esta tela ainda não tem tutorial guiado. Toque em **Outras dúvidas** para ver os assuntos.'); return; }
  if (tipo === 'trilha') { const rotas = trilhaDoPerfil(perfis); if (rotas.length) iniciarTutorial(rotas[0], 0); return; }
  if (!tutorial) { avisar('Nenhum tutorial em andamento. Toque em **Tutorial desta página** para começar.'); return; }
  if (tipo === 'sair') { encerrarTutorial('Saí do tutorial. Toque em **Tutorial desta página** quando quiser voltar.'); return; }
  if (tipo === 'proximo') tutorial.i += 1;
  if (tipo === 'anterior') { tutorial.i -= 1; mostrarPasso(-1); return; }
  mostrarPasso(1);
}

/** Na 1ª vez em cada tela (por pessoa, neste aparelho) o robô oferece o tutorial; no Início, a trilha. */
function oferecerTutorial() {
  const uid = sessao.usuario?.uid;
  if (tutorial || !uid) return;
  const perfis = perfisDoUsuario(sessao);
  const rota = rotaAtual().padrao;
  const vistos = lerJSON(localStorage, CHAVE_VISTOS, []);
  const chave = rota === '/' ? `${uid}|trilha` : `${uid}|${rota}`;
  if (vistos.includes(chave)) return;
  const oferta = rota === '/' ? (trilhaDoPerfil(perfis).length > 1 ? mensagemDaOfertaDaTrilha() : null) : mensagemDeOferta(rota, perfis);
  if (!oferta) return;
  gravarJSON(localStorage, CHAVE_VISTOS, [...vistos, chave]);
  conversa.push(oferta); salvarConversa();
}

function abertura() {
  const r = rotaAtual();
  const a = mensagemDeAbertura(r.padrao, r.titulo);
  conversa = [{ de: 'bot', titulo: a.titulo, texto: a.intro, linhas: a.linhas, fim: a.fim }];
}

async function responder(pergunta) {
  const texto = String(pergunta || '').trim();
  if (!texto) return;
  pararLeitura();
  const comando = interpretarComando(texto);
  if (comando) { comandoDoTutorial(comando.tipo); return; }
  conversa.push({ de: 'eu', texto });
  const r = rotaAtual();
  // Pacote 113: atalhos "Tutorial desta página" e "Outras dúvidas" (valem mesmo no meio de uma conversa guiada)
  const atalho = interpretarAtalho(texto);
  if (atalho) {
    const perfis = perfisDoUsuario(sessao);
    if (atalho.tipo === 'tutorial' && passosDaTela(r.padrao, perfis)) { iniciarTutorial(r.padrao, -1); return; }
    if (atalho.tipo === 'tutorial') conversa.push(...mensagensDoTutorial(r.padrao, r.titulo, perfis));
    else conversa.push(atalho.tipo === 'assunto' ? mensagemDoAssunto(atalho.nome, perfis) : mensagemDeAssuntos(perfis));
    salvarConversa(); redesenharConversa();
    return;
  }
  // Pacote 109: agendamento por conversa em andamento (guardado na sessão: continua ao trocar de tela).
  const fluxo = lerJSON(sessionStorage, CHAVE_FLUXO, null);
  if (fluxo && podeAgendarPorConversa()) {
    const res = await executarFluxo(() => (fluxo.fluxo === 'bloquear' ? avancarBloqueio(fluxo, texto, dadosParaBloquear(), hojeLocal()) : avancarAgendamento(fluxo, texto, dadosParaAgendar(), hojeLocal())));
    if (res) { aplicarResultadoDoFluxo(res); return; }
  }
  // Pacote 110: "concluir o serviço da Maria", "iniciar o serviço de hoje" → acha o serviço e abre a tela (a pessoa confirma lá).
  if (!fluxo) {
    const op = await responderOperacao(texto);
    if (op) { conversa.push(op); salvarConversa(); redesenharConversa(); return; }
  }
  // Pacote 112: "onde preencho o horário?" → destaca o campo na tela (só se ele existir nela; senão segue para a biblioteca).
  if (!fluxo) {
    const nomeDoCampo = interpretarPedidoDeDestaque(texto);
    const campo = nomeDoCampo ? acharCampo(document.getElementById('conteudo'), nomeDoCampo) : null;
    if (campo) {
      destacar(campo);
      conversa.push({ de: 'bot', texto: `Destaquei “${nomeDoCampo}” na tela. Fechei a janela para você ver; toque no robô para voltar.` });
      salvarConversa(); redesenharConversa(); fechar();
      return;
    }
  }
  const preenchedor = preenchedorAtual();
  // Numa tela de formulário, "agendamento para amanhã 14h" é para PREENCHER; só perguntas claras viram consulta antes do preenchimento.
  const pedidoClaro = ehPergunta(texto) || /\b(quais|qual|mostre|mostrar|ver|veja|liste|listar|lista)\b/i.test(texto);
  const consultar = async () => {
    const c = await responderConsulta(texto);
    if (!c) return false;
    conversa.push(c); salvarConversa(); redesenharConversa(); return true;
  };
  if ((!preenchedor || pedidoClaro) && await consultar()) return;
  if (preenchedor && !ehPergunta(texto)) {
    let res = null;
    try { res = await preenchedor.aplicar(texto); } catch (erro) { console.error('[robo] não consegui preencher:', erro); res = null; }
    if (res && !res.nada) {
      conversa.push(mensagemDoPreenchimento(res, { nomeDoBotao: preenchedor.botao }));
      salvarConversa(); redesenharConversa();
      return;
    }
  }
  if (preenchedor && !pedidoClaro && await consultar()) return;
  if (!fluxo && podeAgendarPorConversa() && ehInicioDeBloqueio(texto)) {
    const res = await executarFluxo(() => iniciarBloqueio(texto, dadosParaBloquear(), hojeLocal()));
    if (res) { aplicarResultadoDoFluxo(res); return; }
  }
  if (!fluxo && podeAgendarPorConversa() && ehInicioDeAgendamento(texto)) {
    const res = await executarFluxo(() => iniciarAgendamento(texto, dadosParaAgendar(), hojeLocal()));
    if (res) { aplicarResultadoDoFluxo(res); return; }
  }
  const destino = interpretarDestino(texto);
  if (destino && podeAbrir(destino, perfisDoUsuario(sessao)) && destino.rota !== r.padrao) {
    conversa.push(mensagemDeNavegacao(destino, texto));
    salvarConversa(); redesenharConversa();
    return;
  }
  // Botão de sugestão: vai direto à resposta dele (Pacote 113); frase digitada segue pela busca
  const daSugestao = entradaDaSugestao(texto, r.padrao, perfisDoUsuario(sessao));
  const achou = daSugestao ? { entrada: daSugestao, confianca: 1, outras: [] } : perguntar(texto, { perfis: perfisDoUsuario(sessao), rota: r.padrao, textoDaTela: textoDaTela() });
  if (achou) {
    const e = achou.entrada;
    const ausentes = perfisDoUsuario(sessao).has('admin') || perfisDoUsuario(sessao).has('dono') ? nomesAusentes(e, r.padrao, textoConferivel()) : [];
    if (ausentes.length) console.warn(`[robo] ajuda "${e.id}" cita nomes que não estão na tela ${r.padrao}:`, ausentes);
    const nota = ausentes.length ? [e.nota, textoDoAlerta(ausentes)].filter(Boolean).join(' ') : e.nota;
    conversa.push({ de: 'bot', texto: e.resposta, passos: e.passos, nota, tela: e.tela, outras: achou.outras.map((o) => ({ titulo: o.titulo, perguntas: o.perguntas })) });
  } else {
    const destino = destinoDasDuvidas(sessao, r.consulta);
    const mensagem = { de: 'bot', texto: TEXTO_SEM_RESPOSTA };
    if (destino) mensagem.link = linkDaDuvida(destino, { pergunta: texto, tela: r.titulo, empresa: sessao.empresa?.nome || '' });
    else mensagem.nota = 'Fale com a empresa pelo WhatsApp que enviou este link.';
    conversa.push(mensagem);
  }
  salvarConversa();
  redesenharConversa();
}


// ------------------------------------------------------------------ agendar por conversa (Pacote 109)
const CHAVE_FLUXO = 'meu-tecnico-robo-fluxo';
async function executarFluxo(funcao) {
  try { return await funcao(); } catch (erro) {
    console.error('[robo] agendamento por conversa falhou:', erro);
    sessionStorage.removeItem(CHAVE_FLUXO);
    return { fluxo: null, mensagem: { de: 'bot', texto: 'Não consegui continuar o agendamento agora. Nada foi salvo. Tente de novo em instantes.' } };
  }
}
function aplicarResultadoDoFluxo(res) {
  if (res.fluxo) gravarJSON(sessionStorage, CHAVE_FLUXO, res.fluxo); else sessionStorage.removeItem(CHAVE_FLUXO);
  conversa.push({ ...res.mensagem });
  salvarConversa(); redesenharConversa();
  if (res.abrir) abrirPara(res.abrir);
}

// ------------------------------------------------------------------ abrir a tela e preencher sozinho (Pacote 107)
const CHAVE_PENDENTE = 'meu-tecnico-robo-pendente';
function abrirDestino(indice) { const a = conversa[indice]?.abrir; if (a) abrirPara(a); }
function abrirPara(a) {
  pararLeitura();
  if (a.preenche) gravarJSON(sessionStorage, CHAVE_PENDENTE, { rota: a.rota, frase: a.frase || '', ate: Date.now() + 60000 });
  fechar();
  if (a.preenche && !a.consulta && rotaAtual().caminho === a.rota) { executarPendente(preenchedorAtual()); return; }
  location.hash = `#${a.rota}${a.consulta || ''}`;
}
async function executarPendente(preenchedor) {
  const p = lerJSON(sessionStorage, CHAVE_PENDENTE, null);
  if (!p || Date.now() > p.ate || !preenchedor) return;
  if (rotaAtual().caminho !== p.rota) return;
  sessionStorage.removeItem(CHAVE_PENDENTE);
  let res = null;
  if (p.frase) { try { res = await preenchedor.aplicar(p.frase); } catch (erro) { console.error('[robo] não consegui preencher:', erro); } }
  if (res && !res.nada) conversa.push(mensagemDoPreenchimento(res, { nomeDoBotao: preenchedor.botao }));
  else { const r = rotaAtual(); conversa.push(mensagemDeAbertura(r.padrao, r.titulo)); }
  salvarConversa();
  if (el) {
    if (aberto) redesenharConversa();
    else {
      el.balao.textContent = res && !res.nada ? 'Preenchi a tela. Toque para ver o resumo.' : 'Tela aberta. Toque para ver como preencher.';
      el.balao.hidden = false; aplicarPosicao();
      balaoOcupadoAte = Date.now() + 12000;
      clearTimeout(temporizadorBalao); temporizadorBalao = setTimeout(esconderBalao, 12000);
    }
  }
}

// ------------------------------------------------------------------ voz
function pararLeitura() {
  pararDeFalar();
  if (lendo.indice !== -1) { lendo = { indice: -1, fala: null }; if (el) redesenharSemRolar(); }
}
function redesenharSemRolar() {
  const topo = el.mensagens.scrollTop;
  el.mensagens.replaceChildren(...conversa.map((m, i) => desenharMensagem(m, i)));
  el.mensagens.scrollTop = topo;
}
function alternarLeitura(indice) {
  const m = conversa[indice];
  if (!m) return;
  if (lendo.indice === indice) { pararLeitura(); return; }
  pararLeitura();
  pararEscuta();
  const fala = falar(textoParaFalar(m), { onFim: () => { if (lendo.indice === indice) { lendo = { indice: -1, fala: null }; if (el) redesenharSemRolar(); } } });
  if (fala) { lendo = { indice, fala }; redesenharSemRolar(); }
}

function mostrarErroDeVoz(codigo) {
  conversa.push({ de: 'bot', texto: mensagemDeErroDeVoz(codigo, navigator.onLine !== false) });
  salvarConversa(); redesenharConversa();
}
function modoOuvindo(ligado) {
  el.janela.classList.toggle('robo-janela--ouvindo', ligado);
  el.ouvindo.hidden = !ligado;
  el.mic.classList.toggle('robo-mic--gravando', ligado);
  el.mic.setAttribute('aria-label', ligado ? 'Parar de ouvir' : 'Falar a pergunta');
  el.campo.placeholder = ligado ? 'Ouvindo…' : 'Digite sua pergunta';
  if (!ligado) el.campo.value = '';
}
function pararEscuta() {
  if (escutando) { const e = escutando; escutando = null; e.parar(); }
}
function comecarEscuta() {
  if (navigator.onLine === false) { mostrarErroDeVoz('network'); return; }
  pararLeitura();
  modoOuvindo(true);
  const sessaoDeEscuta = ouvir({
    onParcial: (t) => { el.campo.value = t; },
    onFinal: (t) => { escutando = null; modoOuvindo(false); responder(t); },
    onErro: (codigo) => { escutando = null; modoOuvindo(false); mostrarErroDeVoz(codigo); },
    onFim: () => { if (escutando) { escutando = null; modoOuvindo(false); } },
  });
  if (!sessaoDeEscuta) { modoOuvindo(false); mostrarErroDeVoz('unsupported'); return; }
  escutando = sessaoDeEscuta;
}
function aoTocarNoMicrofone() {
  if (escutando) { pararEscuta(); return; }
  let aceitou = false;
  try { aceitou = localStorage.getItem(CHAVE_AVISO_VOZ) === 'sim'; } catch { /* sem armazenamento: pergunta sempre */ }
  if (aceitou) comecarEscuta(); else el.aviso.hidden = false;
}

function abrir(oferecer = false) {
  if (aberto) return;
  aberto = true;
  esconderBalao();
  if (conversa.length === 0) abertura();
  if (oferecer) oferecerTutorial(); // só quando a pessoa toca no robô (não ao abrir pelo balão "Preenchi a tela")
  sugestoes();
  redesenharConversa();
  el.janela.hidden = false;
  el.botao.setAttribute('aria-expanded', 'true');
  setTimeout(() => el.campo.focus({ preventScroll: true }), 50);
}
function fechar() {
  if (!aberto) return;
  pararEscuta(); pararLeitura(); el.aviso.hidden = true;
  aberto = false;
  el.janela.hidden = true;
  el.botao.setAttribute('aria-expanded', 'false');
  el.botao.focus({ preventScroll: true });
}
function alternar() { if (aberto) fechar(); else abrir(true); }
function limpar() {
  pararEscuta(); pararLeitura(); sessionStorage.removeItem(CHAVE_FLUXO);
  conversa = [];
  salvarConversa();
  abertura();
  sugestoes();
  redesenharConversa();
}

// ------------------------------------------------------------------ montagem
function montar() {
  const raiz = criar('div', 'robo'); raiz.id = 'robo'; raiz.hidden = true;

  const sonda = criar('div', 'robo-sonda'); sonda.setAttribute('aria-hidden', 'true');
  const botao = criar('button', 'robo-botao'); botao.type = 'button'; botao.innerHTML = SVG_ROBO;
  botao.setAttribute('aria-label', 'Abrir o TÉCNICO BOT'); botao.setAttribute('aria-expanded', 'false'); botao.setAttribute('aria-controls', 'robo-janela');
  botao.id = 'robo-botao';
  const balao = criar('div', 'robo-balao', 'Precisa de ajuda nesta tela?'); balao.hidden = true; balao.id = 'robo-balao';

  const janela = criar('section', 'robo-janela'); janela.id = 'robo-janela'; janela.hidden = true;
  janela.setAttribute('role', 'dialog'); janela.setAttribute('aria-label', 'TÉCNICO BOT');
  const topo = criar('header', 'robo-janela__topo');
  const avatar = criar('div', 'robo-janela__avatar'); avatar.innerHTML = SVG_ROBO;
  const nomes = criar('div', 'robo-janela__nomes');
  nomes.append(criar('div', 'robo-janela__nome', 'TÉCNICO BOT'), criar('div', 'robo-janela__sub', 'Assistente do Meu Técnico'));
  const bNova = criar('button', 'robo-icone'); bNova.type = 'button'; bNova.innerHTML = SVG_NOVA; bNova.setAttribute('aria-label', 'Limpar conversa e começar de novo'); bNova.id = 'robo-limpar';
  const bFechar = criar('button', 'robo-icone'); bFechar.type = 'button'; bFechar.innerHTML = SVG_FECHAR; bFechar.setAttribute('aria-label', 'Fechar a conversa'); bFechar.id = 'robo-fechar';
  topo.append(avatar, nomes, bNova, bFechar);

  const mensagens = criar('div', 'robo-janela__mensagens'); mensagens.setAttribute('role', 'log'); mensagens.setAttribute('aria-live', 'polite');
  const sugest = criar('div', 'robo-janela__sugestoes');
  // Não é <form> nem type=submit de propósito: assim não se confunde com os formulários das telas do app.
  const form = criar('div', 'robo-janela__form');
  const campo = criar('input', 'robo-campo'); campo.type = 'text'; campo.name = 'robo-pergunta'; campo.placeholder = 'Digite sua pergunta'; campo.setAttribute('aria-label', 'Sua pergunta'); campo.maxLength = 300; campo.enterKeyHint = 'send';
  campo.setAttribute('autocomplete', 'off'); campo.setAttribute('autocorrect', 'off');
  const enviar = criar('button', 'robo-enviar'); enviar.type = 'button'; enviar.innerHTML = SVG_ENVIAR; enviar.setAttribute('aria-label', 'Enviar pergunta');
  const mic = criar('button', 'robo-mic'); mic.type = 'button'; mic.innerHTML = SVG_MIC; mic.id = 'robo-mic'; mic.setAttribute('aria-label', 'Falar a pergunta');
  mic.hidden = !suportaReconhecimento();
  form.append(mic, campo, enviar);
  const ouvindo = criar('div', 'robo-ouvindo'); ouvindo.hidden = true; ouvindo.setAttribute('role', 'status');
  const ondas = criar('div', 'robo-ouvindo__ondas'); ondas.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 9; i += 1) ondas.append(criar('span'));
  ouvindo.append(ondas, criar('div', 'robo-ouvindo__titulo', 'Ouvindo… fale sua pergunta'), criar('div', 'robo-ouvindo__sub', 'Toque no microfone vermelho para parar.'));
  const aviso = criar('div', 'robo-aviso'); aviso.hidden = true; aviso.setAttribute('role', 'alertdialog'); aviso.setAttribute('aria-label', 'Antes de gravar');
  const cartaoAviso = criar('div', 'robo-aviso__cartao');
  const bSim = criar('button', 'botao botao--bloco', 'Entendi, gravar'); bSim.type = 'button'; bSim.id = 'robo-aviso-sim';
  const bNao = criar('button', 'botao botao--secundario botao--bloco', 'Agora não'); bNao.type = 'button'; bNao.id = 'robo-aviso-nao';
  cartaoAviso.append(criar('div', 'robo-aviso__titulo', 'Antes de gravar'), criar('div', 'robo-aviso__texto', 'Sua voz é transformada em texto pelo serviço de voz do seu celular (Google). O Meu Técnico não guarda o áudio. Precisa de internet.'), bSim, bNao);
  aviso.append(cartaoAviso);
  janela.append(topo, mensagens, ouvindo, sugest, form, aviso);

  raiz.append(sonda, botao, balao, janela);
  document.body.append(raiz);
  el = { raiz, sonda, botao, balao, janela, mensagens, sugestoes: sugest, campo, mic, ouvindo, aviso, ignorarCliqueAte: 0 };

  ligarArrasto();
  mic.addEventListener('click', aoTocarNoMicrofone);
  bSim.addEventListener('click', () => { try { localStorage.setItem(CHAVE_AVISO_VOZ, 'sim'); } catch { /* ok */ } aviso.hidden = true; comecarEscuta(); });
  bNao.addEventListener('click', () => { aviso.hidden = true; campo.focus({ preventScroll: true }); });
  bFechar.addEventListener('click', fechar);
  bNova.addEventListener('click', limpar);
  balao.addEventListener('click', () => { esconderBalao(); abrir(); });
  const enviarPergunta = () => { const t = campo.value; campo.value = ''; responder(t); campo.focus({ preventScroll: true }); };
  enviar.addEventListener('click', enviarPergunta);
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enviarPergunta(); } });
  janela.addEventListener('click', (e) => {
    const rt = e.target.closest('[data-rota]');
    if (rt) { pararLeitura(); fechar(); location.hash = `#${rt.dataset.rota}`; return; }
    const ab = e.target.closest('[data-abrir]');
    if (ab) { abrirDestino(Number(ab.dataset.abrir)); return; }
    const o = e.target.closest('[data-ouvir]');
    if (o) { alternarLeitura(Number(o.dataset.ouvir)); return; }
    const c = e.target.closest('[data-pergunta]');
    if (c) {
      if (c.closest('.robo-janela__sugestoes')) { // o botão tocado fica azul (selecionado); o anterior volta a branco
        el.sugestoes.querySelectorAll('.robo-chip--marcado').forEach((x) => x.classList.remove('robo-chip--marcado'));
        c.classList.add('robo-chip--marcado');
      } else if (c.dataset.msg != null && conversa[Number(c.dataset.msg)]) conversa[Number(c.dataset.msg)].marcado = c.dataset.pergunta;
      responder(c.dataset.pergunta);
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberto) fechar(); });
  window.addEventListener('resize', () => aplicarPosicao());
  window.addEventListener('orientationchange', () => setTimeout(aplicarPosicao, 250));
  window.addEventListener('hashchange', () => {
    if (tutorial) { // Pacote 114: chegou à tela do passo → mostra; saiu da tela por conta própria → encerra
      if (rotaAtual().padrao === tutorial.rota) { if (tutorial.aguardando) setTimeout(() => { if (tutorial?.aguardando) mostrarPasso(); }, 900); }
      else encerrarTutorial('Tutorial encerrado, você saiu da tela. Para retomar, toque em **Tutorial desta página**.');
    }
    if (aberto) sugestoes(); setTimeout(() => { aplicarPosicao(); talvezMostrarBalao(); }, 700); });
  conversa = lerJSON(sessionStorage, CHAVE_CONVERSA, []);
}

/** O robô aparece quando o app está aberto (com ou sem login); some só nas falhas e na abertura. */
function atualizarVisibilidade() {
  const visivel = ['visitante', 'pronto', 'dono', 'sem-vinculo', 'usuario-bloqueado', 'conta-bloqueada'].includes(sessao.estado);
  const eraVisivel = !el.raiz.hidden;
  el.raiz.hidden = !visivel;
  if (visivel && !eraVisivel) { aplicarPosicao(); setTimeout(talvezMostrarBalao, 900); }
  if (!visivel && aberto) fechar();
}

let iniciado = false;
export function iniciarRobo() {
  if (iniciado || typeof document === 'undefined') return;
  iniciado = true;
  montar();
  avisarQuandoRegistrar(executarPendente);
  let uidAnterior = sessao.usuario?.uid || '';
  aoMudarSessao(() => {
    const uid = sessao.usuario?.uid || '';
    if (uid !== uidAnterior) { // outra pessoa entrou ou saiu: a conversa anterior não aparece para ela
      uidAnterior = uid;
      conversa = [];
      salvarConversa();
      if (aberto) { abertura(); sugestoes(); redesenharConversa(); }
    }
    atualizarVisibilidade();
    setTimeout(aplicarPosicao, 400); // o menu de cima pode ter aparecido ou sumido
  });
  atualizarVisibilidade();
  aplicarPosicao();
}

// Para os testes de tela
export const _robo = { responder, abrir, fechar, limpar, biblioteca: BIBLIOTECA };
