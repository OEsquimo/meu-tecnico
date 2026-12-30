// =============================================================================
// UI — ajudantes de tela (DOM): desenhar, avisos, janelas, formulários, botões
// =============================================================================
// Tudo que mexe na página (document) e é usado por várias telas fica aqui.
// =============================================================================

import { html, esc, bruto } from './ui-texto.js';
import { traduzirErro } from './erros.js';

export { html, esc, bruto };

// -----------------------------------------------------------------------------
// DESENHAR NA TELA
// -----------------------------------------------------------------------------

/**
 * Coloca o HTML dentro do elemento e aplica larguras/alturas dinâmicas
 * (data-altura / data-largura), já que o CSP não deixa usar style="".
 */
export function mostrar(elemento, conteudo) {
  elemento.innerHTML = String(conteudo);
  aplicarEstilosDinamicos(elemento);
}

/**
 * Elementos com data-altura="40" ou data-largura="75" recebem a variável CSS
 * --altura / --largura (0 a 100). Mexer por JavaScript (CSSOM) é permitido pelo CSP.
 */
export function aplicarEstilosDinamicos(raiz) {
  for (const el of raiz.querySelectorAll('[data-altura]')) {
    el.style.setProperty('--altura', String(Math.max(0, Math.min(100, Number(el.dataset.altura) || 0))));
  }
  for (const el of raiz.querySelectorAll('[data-largura]')) {
    el.style.setProperty('--largura', String(Math.max(0, Math.min(100, Number(el.dataset.largura) || 0))));
  }
}

/**
 * Liga cliques em elementos com data-acao="nome" aos manipuladores do mapa.
 *   aoClicar(raiz, { excluir: (el, ev) => ..., voltar: () => ... })
 * Usa delegação: funciona mesmo para elementos criados depois.
 */
/** Cliques ligados por aoClicar, por elemento: o roteador solta todos ao trocar de tela (limparCliques). */
const cliquesLigados = new Map();

/**
 * Remove TODOS os cliques que aoClicar ligou neste elemento. O roteador chama ao sair de uma tela:
 * sem isso, uma tela que esquece de desligar o próprio clique continua agindo nas telas seguintes
 * (ex.: o "+ Novo aparelho" abria o cliente da ficha visitada antes).
 */
export function limparCliques(raiz) {
  for (const ouvinte of cliquesLigados.get(raiz) || []) raiz.removeEventListener('click', ouvinte);
  cliquesLigados.delete(raiz);
}

export function aoClicar(raiz, mapa) {
  const ouvinte = (evento) => {
    const alvo = evento.target.closest('[data-acao]');
    if (!alvo || !raiz.contains(alvo)) return;
    const funcao = mapa[alvo.dataset.acao];
    if (!funcao) return;
    if (alvo.tagName === 'A' && !alvo.getAttribute('href')) evento.preventDefault();
    funcao(alvo, evento);
  };
  raiz.addEventListener('click', ouvinte);
  if (!cliquesLigados.has(raiz)) cliquesLigados.set(raiz, new Set());
  cliquesLigados.get(raiz).add(ouvinte);
  return () => { raiz.removeEventListener('click', ouvinte); cliquesLigados.get(raiz)?.delete(ouvinte); };
}

/** Liga o envio de um formulário (Enter ou botão) ao manipulador. */
export function aoEnviar(formulario, manipulador) {
  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    manipulador(evento);
  });
}

// -----------------------------------------------------------------------------
// AVISOS RÁPIDOS (toast)
// -----------------------------------------------------------------------------

/**
 * Quanto tempo o aviso fica na tela: dá tempo de ler. Erro fica mais (exige ação);
 * textos longos ficam um pouco mais. Entre 3 e 10 segundos.
 */
export function duracaoDoAviso(mensagem, tipo = 'info') {
  const base = tipo === 'erro' ? 6000 : 3000;
  const extra = Math.max(0, String(mensagem).length - 40) * 45;
  return Math.min(10000, base + extra);
}

/**
 * Mensagem curta que some sozinha (sem botão de fechar; um toque nela também a fecha).
 * Fica FIXA na parte de baixo da tela, então aparece onde o usuário está, mesmo no meio de uma página longa.
 * tipo: 'info' | 'sucesso' | 'erro'. duracaoMs é opcional (o padrão depende do tipo e do tamanho do texto).
 */
export function toast(mensagem, tipo = 'info', duracaoMs = null) {
  const area = document.getElementById('avisos-rapidos');
  if (!area) return;
  const item = document.createElement('div');
  item.className = `aviso-rapido${tipo === 'erro' ? ' aviso-rapido--erro' : tipo === 'sucesso' ? ' aviso-rapido--sucesso' : ''}`;
  item.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  item.textContent = mensagem;
  item.addEventListener('click', () => item.remove());
  area.appendChild(item);
  setTimeout(() => item.remove(), duracaoMs ?? duracaoDoAviso(mensagem, tipo));
}

/** Mostra a mensagem de um erro qualquer (já traduzida). */
export function mostrarErro(erro) {
  toast(traduzirErro(erro), 'erro');
}

// -----------------------------------------------------------------------------
// JANELAS (confirmar / escolher)
// -----------------------------------------------------------------------------

export function criarJanela() {
  const janela = document.createElement('dialog');
  janela.className = 'janela';
  document.body.appendChild(janela);
  return janela;
}

/**
 * Pergunta "tem certeza?" e devolve true/false. Use antes de apagar qualquer coisa.
 * perigo=true deixa o botão de confirmar vermelho.
 */
export function confirmar({ titulo, mensagem = '', confirmar = 'Confirmar', cancelar = 'Cancelar', perigo = false }) {
  return new Promise((resolver) => {
    const janela = criarJanela();
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">${titulo}</h2>
      ${mensagem && html`<p class="texto-suave">${mensagem}</p>`}
      <div class="janela__acoes">
        <button type="button" class="botao botao--bloco ${perigo ? 'botao--perigo-cheio' : ''}" data-resposta="sim">${confirmar}</button>
        <button type="button" class="botao botao--bloco botao--secundario" data-resposta="nao">${cancelar}</button>
      </div>`);
    let resposta = false;
    janela.addEventListener('click', (e) => {
      const botao = e.target.closest('[data-resposta]');
      if (botao) {
        resposta = botao.dataset.resposta === 'sim';
        janela.close();
      }
    });
    janela.addEventListener('close', () => {
      janela.remove();
      resolver(resposta);
    });
    janela.showModal();
  });
}

/**
 * Janela com várias opções (ex.: escolher Waze ou Google Maps).
 * opcoes: [{ id, rotulo, href?, icone?, perigo?, desativado?, dica? }]. Se a opção tem href, abre o link.
 * Retorna o id escolhido ou null se cancelou.
 */
export function escolher({ titulo, mensagem = '', opcoes, cancelar = 'Cancelar' }) {
  return new Promise((resolver) => {
    const janela = criarJanela();
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">${titulo}</h2>
      ${mensagem && html`<p class="texto-suave">${mensagem}</p>`}
      <div class="janela__acoes">
        ${opcoes.map((o) => (o.href
          ? html`<a class="janela__opcao" href="${o.href}" target="_blank" rel="noopener noreferrer" data-escolha="${o.id}">${o.rotulo}</a>`
          // Pacote 67: opção desativada (com a explicação embaixo) e opção em vermelho (Excluir)
          : o.desativado
            ? html`<div class="janela__opcao janela__opcao--desativada" aria-disabled="true"><span>${o.rotulo}${o.dica && html`<small>${o.dica}</small>`}</span></div>`
            : html`<button type="button" class="janela__opcao ${o.perigo ? 'janela__opcao--perigo' : ''}" data-escolha="${o.id}">${o.dica ? html`<span>${o.rotulo}<small>${o.dica}</small></span>` : o.rotulo}</button>`))}
        <button type="button" class="botao botao--bloco botao--secundario" data-escolha="">${cancelar}</button>
      </div>`);
    let escolhido = null;
    janela.addEventListener('click', (e) => {
      const alvo = e.target.closest('[data-escolha]');
      if (alvo) {
        escolhido = alvo.dataset.escolha || null;
        janela.close();
      }
    });
    janela.addEventListener('close', () => {
      janela.remove();
      resolver(escolhido);
    });
    janela.showModal();
  });
}

/** Janela com um campo de texto. Retorna o texto (sem espaços nas pontas) ou null se cancelou. */
export function pedirTexto({ titulo, mensagem = '', rotulo = '', confirmar = 'Salvar', cancelar = 'Voltar', maximo = 200, valor = '', multilinha = false }) {
  return new Promise((resolver) => {
    const janela = criarJanela();
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">${titulo}</h2>
      ${mensagem && html`<p class="texto-suave">${mensagem}</p>`}
      <div class="campo">${multilinha
    ? html`<textarea class="campo__entrada" rows="5" maxlength="${maximo}" aria-label="${rotulo || titulo}" placeholder="${rotulo}" data-texto>${valor}</textarea>`
    : html`<input class="campo__entrada" type="text" maxlength="${maximo}" aria-label="${rotulo || titulo}" placeholder="${rotulo}" value="${valor}" data-texto />`}</div>
      <div class="janela__acoes">
        <button type="button" class="botao botao--bloco" data-resposta="sim">${confirmar}</button>
        <button type="button" class="botao botao--bloco botao--secundario" data-resposta="nao">${cancelar}</button>
      </div>`);
    let resposta = null;
    janela.addEventListener('click', (e) => {
      const b = e.target.closest('[data-resposta]');
      if (!b) return;
      if (b.dataset.resposta === 'sim') resposta = janela.querySelector('[data-texto]').value.trim().slice(0, maximo);
      janela.close();
    });
    janela.addEventListener('close', () => { janela.remove(); resolver(resposta); });
    janela.showModal();
  });
}

// -----------------------------------------------------------------------------
// BOTÕES COM "CARREGANDO" (impede toque duplo = gravação duplicada)
// -----------------------------------------------------------------------------

/**
 * Executa "funcao" desligando o botão e mostrando o círculo girando.
 * Se der erro, mostra a mensagem e religa o botão. Retorna o resultado da função
 * (ou undefined se deu erro).
 */
export async function comCarregando(botao, funcao) {
  if (botao.dataset.ocupado === 'sim') return undefined;
  botao.dataset.ocupado = 'sim';
  botao.disabled = true;
  botao.setAttribute('aria-busy', 'true');
  botao.classList.add('botao--carregando');
  try {
    return await funcao();
  } catch (erro) {
    mostrarErro(erro);
    return undefined;
  } finally {
    // O botão pode já ter saído da tela (a tela mudou): só religa se ainda existe.
    if (botao.isConnected) {
      botao.dataset.ocupado = 'nao';
      botao.disabled = false;
      botao.removeAttribute('aria-busy');
      botao.classList.remove('botao--carregando');
    }
  }
}

// -----------------------------------------------------------------------------
// FORMULÁRIOS
// -----------------------------------------------------------------------------

/**
 * Lê todos os campos de um formulário: texto vira string (sem espaços nas
 * pontas), checkbox único vira true/false, radios viram o valor marcado.
 */
export function lerCampos(formulario) {
  const dados = {};
  for (const el of formulario.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') {
      dados[el.name] = el.checked;
    } else if (el.type === 'radio') {
      if (el.checked) dados[el.name] = el.value;
      else if (!(el.name in dados)) dados[el.name] = '';
    } else {
      dados[el.name] = typeof el.value === 'string' ? el.value.trim() : el.value;
    }
  }
  return dados;
}

/** Remove todas as mensagens de erro do formulário. */
export function limparErros(formulario) {
  for (const campo of formulario.querySelectorAll('.campo--erro')) campo.classList.remove('campo--erro');
  for (const msg of formulario.querySelectorAll('.campo__erro')) msg.remove();
  for (const el of formulario.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
}

/**
 * Leva a tela até o elemento (com folga no topo) e, se for um campo, coloca o cursor nele.
 * Usado quando algo falta ou está errado: o usuário nunca fica olhando uma tela sem saber o que fazer.
 */
export function levarAte(elemento, { focar = true } = {}) {
  if (!elemento) return;
  try {
    elemento.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } catch {
    elemento.scrollIntoView();
  }
  if (focar && typeof elemento.focus === 'function') elemento.focus({ preventScroll: true });
}

/**
 * Mostra cada erro embaixo do seu campo, leva a tela ao primeiro e coloca o cursor nele.
 * erros = { nomeDoCampo: 'mensagem' }. Erros sem campo correspondente vão para
 * o aviso do topo do formulário ([data-erros-gerais]) ou para um aviso rápido.
 * Sempre aparece também um aviso rápido fixo na tela com o primeiro erro.
 */
export function mostrarErrosNosCampos(formulario, erros) {
  limparErros(formulario);
  let primeiro = null; // campo (input/select/textarea) com o primeiro erro
  let primeiroBloco = null; // bloco do campo, para quando não há input dentro
  let primeiraMensagem = '';
  const semCampo = [];
  for (const [nome, mensagem] of Object.entries(erros)) {
    const campo = formulario.querySelector(`[data-campo="${nome}"]`);
    if (!primeiraMensagem) primeiraMensagem = mensagem;
    if (!campo) {
      semCampo.push(mensagem);
      continue;
    }
    campo.classList.add('campo--erro');
    const entrada = campo.querySelector('input, select, textarea');
    const idErro = `erro-${nome}`;
    const p = document.createElement('p');
    p.className = 'campo__erro';
    p.id = idErro;
    p.setAttribute('role', 'alert');
    p.textContent = mensagem;
    campo.appendChild(p);
    if (!primeiroBloco) primeiroBloco = campo;
    if (entrada) {
      entrada.setAttribute('aria-invalid', 'true');
      entrada.setAttribute('aria-describedby', idErro);
      if (!primeiro) primeiro = entrada;
    }
  }
  let areaGeral = null;
  if (semCampo.length) {
    areaGeral = formulario.querySelector('[data-erros-gerais]');
    if (areaGeral) {
      areaGeral.innerHTML = String(html`<div class="aviso aviso--vermelho" role="alert">${semCampo.join(' ')}</div>`);
    } else {
      toast(semCampo.join(' '), 'erro');
      primeiraMensagem = ''; // já avisado acima
    }
  }
  if (primeiraMensagem) toast(primeiraMensagem, 'erro');
  if (primeiro) levarAte(primeiro);
  else if (primeiroBloco) levarAte(primeiroBloco, { focar: false });
  else if (areaGeral) levarAte(areaGeral, { focar: false });
}

/** Limpa o aviso geral do formulário (chamado antes de enviar de novo). */
export function limparErrosGerais(formulario) {
  const area = formulario.querySelector('[data-erros-gerais]');
  if (area) area.innerHTML = '';
}

// -----------------------------------------------------------------------------
// OUTROS AJUDANTES
// -----------------------------------------------------------------------------

/** Baixa um arquivo gerado no próprio aparelho (usado no backup JSON). */
export function baixarArquivo(nome, conteudo, tipo = 'application/json') {
  const blob = new Blob([conteudo], { type: `${tipo};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Copia um texto para a área de transferência. Retorna true se conseguiu. */
export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = texto;
      area.setAttribute('readonly', '');
      area.className = 'somente-leitor';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Espera o usuário parar de digitar antes de executar (buscas). */
export function esperarDigitar(funcao, atrasoMs = 200) {
  let relogio;
  return (...args) => {
    clearTimeout(relogio);
    relogio = setTimeout(() => funcao(...args), atrasoMs);
  };
}

// -----------------------------------------------------------------------------
// AVANÇO ENTRE CAMPOS
// -----------------------------------------------------------------------------

const TIPOS_DE_TEXTO = new Set(['text', 'tel', 'email', 'number', 'search', 'url', 'password', '']);

/** Campo de digitar (não é botão, caixa de marcar, lista nem escondido). */
function ehCampoDeDigitar(el) {
  return el instanceof HTMLInputElement && TIPOS_DE_TEXTO.has(el.type) && !el.disabled && !el.readOnly && !el.hidden && !el.closest('[hidden]');
}

/** Próximo campo de digitar do formulário, na ordem da tela (ou null se este é o último). */
export function proximoCampo(formulario, atual) {
  const campos = [...formulario.querySelectorAll('input, textarea, select')];
  const i = campos.indexOf(atual);
  for (const c of campos.slice(i + 1)) {
    if (c instanceof HTMLTextAreaElement) return !c.disabled && !c.closest('[hidden]') ? c : null;
    if (ehCampoDeDigitar(c)) return c;
  }
  return null;
}

/**
 * Faz o formulário andar sozinho entre os campos de digitar:
 *  - Enter no campo preenchido (e válido) vai para o próximo, em vez de enviar o formulário. No último campo, ou se o
 *    campo está vazio/inválido, o Enter continua como antes (envia e mostra o que falta);
 *  - `automatico` = { nomeDoCampo: (valor) => true quando o campo está completo }: ao digitar o último número o foco
 *    segue sozinho (ex.: WhatsApp com 11 dígitos). Só avança digitando no fim do campo, nunca apaga nada e nunca pula
 *    para listas ou botões;
 *  - `validos` = { nomeDoCampo: (valor) => true se o valor serve } para o Enter (sem isso: basta não estar vazio, ou ser opcional).
 * O teclado do celular mostra "Próximo" (enterkeyhint) nos campos que têm um seguinte.
 */
export function avancarEntreCampos(formulario, { automatico = {}, validos = {} } = {}) {
  const opcional = (el) => Boolean(el.closest('.campo')?.querySelector('.campo__opcional'));
  const servePara = (el) => {
    const regra = validos[el.name];
    if (regra) return regra(el.value);
    return el.value.trim() !== '' || opcional(el);
  };

  formulario.addEventListener('focusin', (ev) => {
    if (ehCampoDeDigitar(ev.target)) ev.target.enterKeyHint = proximoCampo(formulario, ev.target) ? 'next' : 'done';
  });

  formulario.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || ev.defaultPrevented || ev.isComposing || !ehCampoDeDigitar(ev.target)) return;
    const seguinte = proximoCampo(formulario, ev.target);
    if (!seguinte || !servePara(ev.target)) return;
    ev.preventDefault();
    seguinte.focus();
  });

  formulario.addEventListener('input', (ev) => {
    const campo = ev.target;
    const completo = automatico[campo.name];
    if (!completo || !ehCampoDeDigitar(campo) || !String(ev.inputType || '').startsWith('insert')) return;
    if (campo.selectionStart !== null && campo.selectionStart !== campo.value.length) return;
    if (!completo(campo.value)) return;
    const seguinte = proximoCampo(formulario, campo);
    if (ehCampoDeDigitar(seguinte)) seguinte.focus();
  });
}
