// =============================================================================
// EDITOR DE VALORES (não é uma tela: não tem rota)
// =============================================================================
// Bloco usado ao concluir o serviço e ao corrigir o valor depois:
//   Valor do serviço  +  Serviços/materiais (um botão só)  -  Desconto  =  Total
// Pacote 51: tela limpa. Só aparece o botão "+ Serviços / materiais / descontos"; ao tocar, abre um cartão
// (tipo: Serviço | Material | Desconto | Outro, descrição, valor). Cada lançamento vira uma linha pequena com ×.
// "Serviço" lista os serviços cadastrados, SEM os que já estão no agendamento (o valor deles já está no total).
// O total aparece na hora. Tudo em centavos por baixo (dominio/valores.js). Os dados gravados não mudam:
// serviços/materiais/outros continuam sendo "extras" (descrição + valor) e os descontos somam em um desconto só.
//
// Uso:  html`${editorDeValores({ base, extras, desconto })}`   (dentro do <form>)
//       const editor = ligarEditorDeValores(form, { catalogo }); // depois de mostrar a tela
//       aoClicar(raiz, { ...editor.acoes })                    // abrir/adicionar/cancelar/remover
//       const lido = editor.ler();                             // { base, extras, desconto } (textos)
//   catalogo (opcional): () => [{ id, nome, centavos|null }] serviços que ainda podem ser lançados.
// =============================================================================

import { html, bruto, mostrar, escolher } from '../nucleo/ui.js';
import { botao } from '../nucleo/componentes.js';
import { reaisParaCentavos, formatarReais, centavosParaCampo } from '../dominio/dinheiro.js';
import { calcularTotal, MAXIMO_EXTRAS, MAXIMO_CENTAVOS } from '../dominio/valores.js';

const TIPOS_DE_LANCAMENTO = [
  { id: 'servico', rotulo: 'Serviço' },
  { id: 'material', rotulo: 'Material' },
  { id: 'desconto', rotulo: 'Desconto' },
  { id: 'outro', rotulo: 'Outro' },
];
const SEM_FORMULARIO = 'sem-formulario'; // controles do cartão ficam fora do <form>: não entram em lerCampos nem no Enter-para-o-próximo

function linhaDeLancamento({ tipo = 'extra', descricao = '', valor = '', tipoId = '' }, i) {
  const desconto = tipo === 'desconto';
  const cent = reaisParaCentavos(String(valor)) ?? 0;
  return html`
    <div class="lancamento ${desconto ? 'lancamento--desconto' : ''}" data-lancamento data-indice="${i}" data-tipo="${tipo}" data-descricao="${descricao}" data-valor="${valor}" data-tipoid="${tipoId}">
      <span class="lancamento__nome">${desconto ? 'Desconto' : descricao}</span>
      <span class="lancamento__valor">${desconto ? '− ' : ''}${formatarReais(cent)}</span>
      <button type="button" class="lancamento__x" data-acao="remover-extra" data-indice="${i}" aria-label="Remover ${desconto ? 'desconto' : descricao}">×</button>
    </div>`;
}

/** Linhas guardadas -> lançamentos da tela (cada extra vira uma linha; o desconto, uma só). */
function lancamentosIniciais(extras, desconto) {
  const itens = (extras || []).map((e) => ({ tipo: 'extra', descricao: e.descricao, valor: e.valor, tipoId: e.tipoId || '' }));
  if (String(desconto || '').trim() !== '' && (reaisParaCentavos(String(desconto)) ?? 0) > 0) itens.push({ tipo: 'desconto', descricao: 'Desconto', valor: String(desconto), tipoId: '' });
  return itens;
}

/** Converte centavos guardados em textos para preencher o editor. */
export function textosDeValores(v) {
  if (!v) return { base: '', extras: [], desconto: '' };
  return {
    base: Number.isInteger(v.baseCentavos) ? centavosParaCampo(v.baseCentavos) : '',
    extras: (v.extras || []).map((e) => ({ descricao: e.descricao, valor: centavosParaCampo(e.valorCentavos) })),
    desconto: v.descontoCentavos ? centavosParaCampo(v.descontoCentavos) : '',
  };
}

export function editorDeValores({ base = '', extras = [], desconto = '', ajudaValor = '', travarBase = false }) {
  return html`
    <section class="editor-valores" id="editor-valores">
      <div class="campo" data-campo="valor">
        <label class="campo__rotulo" for="campo-valor" data-valor-rotulo ${travarBase ? bruto('hidden') : ''}>Valor do serviço (R$)</label>
        <div class="editor-valores__total" data-valor-info ${travarBase ? '' : bruto('hidden')}><span>Valor do serviço</span><strong data-valor-info-texto>${travarBase && base !== '' ? 'R$ ' + base : ''}</strong></div>
        <input class="campo__entrada" id="campo-valor" name="valor" type="text" inputmode="decimal" maxlength="12" value="${base}" placeholder="150,00" ${travarBase ? bruto('hidden readonly aria-readonly="true"') : ''} />
        ${ajudaValor && html`<p class="campo__ajuda">${ajudaValor}</p>`}
      </div>
      <div class="campo lancamentos" data-campo="extras">
        <div id="lista-extras" class="lancamentos__lista">${lancamentosIniciais(extras, desconto).map((e, i) => linhaDeLancamento(e, i))}</div>
        <div data-campo="desconto"></div>
        ${botao({ texto: '+ Adicionar cobrança', variante: 'secundario', bloco: true, acao: 'abrir-lancamento', id: 'botao-lancamento' })}
        <div class="cartao lancamento-cartao" id="cartao-lancamento" hidden>
          <span class="campo__rotulo">Adicionar cobrança</span>
          <div class="chips" data-tipos-lancamento>
            ${TIPOS_DE_LANCAMENTO.map((t) => botao({ texto: t.rotulo, variante: 'secundario', pequeno: true, acao: 'tipo-lancamento', dados: { tipo: t.id } }))}
          </div>
          <div data-lanc-campo="servico" hidden>
            ${botao({ texto: 'Escolher serviço', variante: 'secundario', bloco: true, acao: 'escolher-servico-cobranca', id: 'lanc-servico' })}
          </div>
          <div data-lanc-campo="descricao" hidden>
            <label class="campo__rotulo" for="lanc-descricao" data-lanc-rotulo-descricao>Descrição</label>
            <input class="campo__entrada" id="lanc-descricao" form="${SEM_FORMULARIO}" type="text" maxlength="50" autocomplete="off" />
          </div>
          <div data-lanc-campo="valor" hidden>
            <label class="campo__rotulo" for="lanc-valor">Valor (R$)</label>
            <input class="campo__entrada" id="lanc-valor" form="${SEM_FORMULARIO}" type="text" inputmode="decimal" maxlength="12" placeholder="0,00" autocomplete="off" />
          </div>
          <p class="campo__erro" data-lanc-erro role="alert" hidden></p>
          <div class="acoes-cartao">
            ${botao({ texto: 'Adicionar', acao: 'adicionar-lancamento', pequeno: true })}
            ${botao({ texto: 'Cancelar', variante: 'secundario', acao: 'fechar-lancamento', pequeno: true })}
          </div>
        </div>
      </div>
      <div class="editor-valores__total" aria-live="polite">
        <span>Total</span><strong id="total-valores">R$ 0,00</strong>
      </div>
    </section>`;
}

/** Valor só para ler (técnico que pode ver, mas não alterar). */
export function valorSoParaLer(centavos) {
  return html`
    <section class="editor-valores editor-valores--leitura">
      <div class="editor-valores__total"><span>Valor do serviço</span><strong>${centavos === null ? 'Ainda não definido' : formatarReais(centavos)}</strong></div>
      <p class="campo__ajuda">O administrador confirma o valor final depois.</p>
    </section>`;
}

/** Pacote 35: com preço cadastrado o valor aparece só como texto; sem preço, volta o campo para digitar. */
export function travarValor(form, centavos) {
  const travar = centavos !== null && centavos !== undefined;
  const campo = form.elements.valor;
  campo.hidden = travar; campo.readOnly = travar;
  form.querySelector('[data-valor-rotulo]').hidden = travar;
  form.querySelector('[data-valor-info]').hidden = !travar;
  form.querySelector('[data-valor-info-texto]').textContent = travar ? formatarReais(centavos) : '';
}

export function ligarEditorDeValores(form, { catalogo = () => [] } = {}) {
  const lista = form.querySelector('#lista-extras');
  const total = form.querySelector('#total-valores');
  const cartao = form.querySelector('#cartao-lancamento');
  const botaoAbrir = form.querySelector('#botao-lancamento');
  const campoServico = cartao.querySelector('#lanc-servico');
  let servicoEscolhido = '';
  const campoDescricao = cartao.querySelector('#lanc-descricao');
  const campoValor = cartao.querySelector('#lanc-valor');
  const erroDoCartao = cartao.querySelector('[data-lanc-erro]');
  const cent = (t) => (String(t).trim() === '' ? 0 : reaisParaCentavos(String(t)) ?? 0);
  let tipoAtual = '';

  // Estado: lido das linhas que a tela já desenhou (valores guardados ou rascunho).
  let itens = [...lista.querySelectorAll('[data-lancamento]')].map((l) => ({
    tipo: l.dataset.tipo, descricao: l.dataset.descricao, valor: l.dataset.valor, tipoId: l.dataset.tipoid || '',
  }));

  const somaDeDescontos = () => itens.filter((x) => x.tipo === 'desconto').reduce((t, x) => t + cent(x.valor), 0);
  const ler = () => {
    const desconto = somaDeDescontos();
    return {
      base: form.elements.valor.value,
      extras: itens.filter((x) => x.tipo !== 'desconto').map((x) => ({ descricao: x.descricao, valor: x.valor, tipoId: x.tipoId })),
      desconto: desconto > 0 ? centavosParaCampo(desconto) : '',
    };
  };

  function atualizarTotal() {
    const v = ler();
    const extras = v.extras.map((e) => ({ valorCentavos: cent(e.valor) }));
    total.textContent = formatarReais(calcularTotal({ baseCentavos: cent(v.base), extras, descontoCentavos: cent(v.desconto) }));
  }
  function desenharLinhas() {
    mostrar(lista, html`${itens.map((e, i) => linhaDeLancamento(e, i))}`);
    atualizarTotal();
    // O que mudou aqui também precisa avisar a tela (aviso de pagamento depende do total).
    form.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // ---- cartão ----
  const mostrarCampos = () => {
    const ver = (nome, sim) => { cartao.querySelector(`[data-lanc-campo="${nome}"]`).hidden = !sim; };
    ver('servico', tipoAtual === 'servico');
    ver('descricao', tipoAtual === 'material' || tipoAtual === 'outro');
    ver('valor', tipoAtual !== '');
    const rotulo = cartao.querySelector('[data-lanc-rotulo-descricao]');
    rotulo.textContent = tipoAtual === 'material' ? 'Material (opcional)' : 'Descrição';
    campoDescricao.placeholder = tipoAtual === 'material' ? 'Ex.: capacitor, tubo de cobre' : 'Ex.: deslocamento';
    for (const b of cartao.querySelectorAll('[data-acao="tipo-lancamento"]')) {
      const ativo = b.dataset.tipo === tipoAtual;
      b.classList.toggle('botao--secundario', !ativo);
      b.setAttribute('aria-pressed', String(ativo));
    }
  };
  const servicosLivres = () => {
    const jaLancados = new Set(itens.map((x) => x.tipoId).filter(Boolean));
    return catalogo().filter((t) => !jaLancados.has(t.id));
  };
  const erroNoCartao = (texto) => { erroDoCartao.textContent = texto; erroDoCartao.hidden = texto === ''; };
  function escolherTipo(tipo) {
    tipoAtual = tipo;
    erroNoCartao('');
    if (tipo === 'servico') {
      servicoEscolhido = '';
      campoServico.textContent = 'Escolher serviço';
    }
    mostrarCampos();
    (tipo === 'servico' ? campoServico : tipo === 'desconto' ? campoValor : campoDescricao).focus();
  }
  async function escolherServico() {
    const livres = servicosLivres();
    const id = await escolher({
      titulo: 'Qual serviço?',
      mensagem: 'Toque no serviço para cobrar.',
      opcoes: livres.map((t) => ({ id: t.id, rotulo: t.nome, dica: Number.isInteger(t.centavos) ? formatarReais(t.centavos) : '' })),
    });
    const t = livres.find((x) => x.id === id);
    if (!t) return;
    servicoEscolhido = t.id;
    campoServico.textContent = Number.isInteger(t.centavos) ? `${t.nome} · ${formatarReais(t.centavos)}` : t.nome;
    if (Number.isInteger(t.centavos)) campoValor.value = centavosParaCampo(t.centavos);
    erroNoCartao('');
  }
  function abrir() {
    cartao.hidden = false;
    botaoAbrir.hidden = true;
    campoDescricao.value = ''; campoValor.value = '';
    // "Serviço" só aparece se ainda houver serviço cadastrado que não esteja no agendamento.
    cartao.querySelector('[data-acao="tipo-lancamento"][data-tipo="servico"]').hidden = servicosLivres().length === 0;
    escolherTipo(servicosLivres().length > 0 ? 'servico' : 'material');
  }
  function fechar() {
    cartao.hidden = true;
    botaoAbrir.hidden = false;
    tipoAtual = '';
    erroNoCartao('');
    campoDescricao.value = ''; campoValor.value = '';
  }
  function adicionar() {
    const valorTexto = campoValor.value.trim();
    const centavos = reaisParaCentavos(valorTexto);
    let descricao = campoDescricao.value.trim();
    let tipoId = '';
    if (tipoAtual === 'servico') {
      const t = servicosLivres().find((x) => x.id === servicoEscolhido);
      if (!t) return erroNoCartao('Escolha o serviço.');
      descricao = t.nome; tipoId = t.id;
    } else if (tipoAtual === 'outro' && descricao === '') return erroNoCartao('Escreva o que é. Exemplo: deslocamento.');
    else if (tipoAtual === 'material') descricao = descricao ? `Material: ${descricao}` : 'Material';
    if (valorTexto === '' || centavos === null) return erroNoCartao('Informe o valor. Exemplo: 50 ou 50,50');
    if (centavos <= 0) return erroNoCartao('O valor precisa ser maior que zero.');
    if (centavos > MAXIMO_CENTAVOS) return erroNoCartao('Esse valor é alto demais. Confira.');
    if (tipoAtual === 'desconto') {
      const atual = itens.find((x) => x.tipo === 'desconto');
      if (atual) atual.valor = centavosParaCampo(cent(atual.valor) + centavos);
      else itens.push({ tipo: 'desconto', descricao: 'Desconto', valor: centavosParaCampo(centavos), tipoId: '' });
    } else {
      if (itens.filter((x) => x.tipo !== 'desconto').length >= MAXIMO_EXTRAS) return erroNoCartao(`Use no máximo ${MAXIMO_EXTRAS} lançamentos de serviço/material.`);
      itens.push({ tipo: 'extra', descricao, valor: centavosParaCampo(centavos), tipoId });
    }
    fechar();
    desenharLinhas();
  }

  cartao.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); adicionar(); }
  });
  // Cartão aberto com valor digitado e nada adicionado: não deixa gravar sem perceber.
  form.addEventListener('submit', (e) => {
    if (cartao.hidden || (campoValor.value.trim() === '' && campoDescricao.value.trim() === '')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    erroNoCartao('Toque em Adicionar para lançar, ou em Cancelar.');
    cartao.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, true);

  form.addEventListener('input', (e) => {
    if (e.target.name === 'valor') atualizarTotal();
  });
  atualizarTotal();

  return {
    ler,
    acoes: {
      'abrir-lancamento': abrir,
      'fechar-lancamento': fechar,
      'escolher-servico-cobranca': escolherServico,
      'tipo-lancamento': (el) => escolherTipo(el.dataset.tipo),
      'adicionar-lancamento': adicionar,
      'remover-extra': (el) => {
        const i = Number(el.dataset.indice);
        itens = itens.filter((_, n) => n !== i);
        desenharLinhas();
      },
    },
  };
}
