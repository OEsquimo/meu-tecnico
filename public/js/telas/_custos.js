// =============================================================================
// JANELA "CUSTOS DO SERVIÇO" (Pacote 98) — usada em Concluir serviço e em Editar → Custos
// =============================================================================
// Uma janela só, com três visões que se trocam: lista → tipo de custo → valor e descrição.
// Devolve as linhas (Promise) ao salvar, ou null se cancelar. O administrador vê o lucro; o técnico, não.
// =============================================================================

import { criarJanela, html } from '../nucleo/ui.js';
import { campoTexto } from '../nucleo/componentes.js';
import { reaisParaCentavos, formatarReais, centavosParaCampo } from '../dominio/dinheiro.js';
import { traduzirErro } from '../nucleo/erros.js';
import { CATEGORIAS_DE_CUSTO, MAXIMO_LINHAS_DE_CUSTO, MAXIMO_DESCRICAO_DO_CUSTO, rotuloDaCategoria } from '../dominio/custos.js';

const MAXIMO_CENTAVOS = 100000000;

/** Texto curto de uma linha: "Material · Tubo e suporte" ou só "Combustível". */
export function textoDaLinhaDeCusto(i) {
  return i.d ? `${rotuloDaCategoria(i.c)} · ${i.d}` : rotuloDaCategoria(i.c);
}

/**
 * @param {object} p
 * @param {Array}  p.itens           linhas atuais [{ c, v, d }]
 * @param {number|null} p.valorCentavos valor do serviço (para o lucro; só quando verLucro)
 * @param {boolean} p.verLucro       true só para o administrador
 * @param {string} p.subtitulo       ex.: "Instalação · Carlos Menezes"
 * @param {Function} [p.aoSalvar]    async (itens) => void; se der erro a janela fica aberta com a mensagem
 */
export function abrirCustos({ itens, valorCentavos = null, verLucro = false, subtitulo = '', aoSalvar = null }) {
  return new Promise((resolver) => {
    const janela = criarJanela();
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    const lista = itens.map((i) => ({ ...i }));
    let visao = 'lista'; let editando = -1; let categoria = 'material'; let erro = '';
    let resposta = null;

    const total = () => lista.reduce((t, i) => t + i.v, 0);

    const desenharLista = () => {
      const lucro = verLucro && Number.isInteger(valorCentavos) ? valorCentavos - total() : null;
      return html`
        <h2 id="janela-titulo">Custos do serviço</h2>
        ${subtitulo && html`<p class="texto-suave">${subtitulo}</p>`}
        <div class="lancamentos__lista">
          ${lista.map((i, n) => html`
            <div class="lancamento">
              <button type="button" class="lancamento__nome lancamento__editar" data-acao="editar-linha" data-n="${n}">${textoDaLinhaDeCusto(i)}</button>
              <span class="lancamento__valor">${formatarReais(i.v)}</span>
              <button type="button" class="lancamento__x" data-acao="remover-linha" data-n="${n}" aria-label="Remover custo">×</button>
            </div>`)}
        </div>
        ${lista.length < MAXIMO_LINHAS_DE_CUSTO ? html`<button type="button" class="botao botao--bloco botao--secundario" data-acao="adicionar-linha">+ Adicionar custo</button>` : html`<p class="texto-suave">Limite de ${MAXIMO_LINHAS_DE_CUSTO} custos neste serviço.</p>`}
        ${lista.length > 0 ? html`<div class="resumo-custos" data-resumo-custos>
          <div class="linha-total"><span>Custo total</span><strong>${formatarReais(total())}</strong></div>
          ${lucro !== null ? html`
            <div class="linha-total"><span>Valor do serviço</span><strong>${formatarReais(valorCentavos)}</strong></div>
            <div class="linha-total"><span>Lucro</span><strong>${formatarReais(lucro)}</strong></div>
            ${lucro < 0 ? html`<p class="texto-suave">Esse serviço dá prejuízo.</p>` : ''}` : ''}
        </div>` : ''}
        ${erro && html`<p class="campo__erro" role="alert">${erro}</p>`}
        <div class="janela__acoes">
          <button type="button" class="botao botao--bloco" data-acao="salvar">Salvar custos</button>
          <button type="button" class="botao botao--bloco botao--secundario" data-acao="cancelar">Cancelar</button>
        </div>`;
    };

    const desenharCategorias = () => html`
      <h2 id="janela-titulo">Tipo de custo</h2>
      <div class="janela__acoes">
        ${CATEGORIAS_DE_CUSTO.map((c) => html`<button type="button" class="janela__opcao" data-acao="categoria" data-id="${c.id}">${c.rotulo}</button>`)}
        <button type="button" class="botao botao--bloco botao--secundario" data-acao="voltar">Cancelar</button>
      </div>`;

    const desenharFormulario = () => {
      const atual = editando >= 0 ? lista[editando] : null;
      return html`
        <h2 id="janela-titulo">${atual ? 'Editar custo' : 'Adicionar custo'}: ${rotuloDaCategoria(categoria)}</h2>
        <form class="pilha pilha--pequena" data-form-custo novalidate>
          ${campoTexto({ nome: 'valor', rotulo: 'Valor (R$)', valor: atual ? centavosParaCampo(atual.v) : '', modo: 'decimal', maximo: 12, placeholder: '0,00', id: 'custo-valor' })}
          ${campoTexto({ nome: 'descricao', rotulo: 'Descrição', valor: atual?.d || '', opcional: true, maximo: MAXIMO_DESCRICAO_DO_CUSTO, placeholder: 'Ex.: tubo e suporte', id: 'custo-descricao' })}
          ${erro && html`<p class="campo__erro" role="alert">${erro}</p>`}
          <div class="janela__acoes">
            <button type="submit" class="botao botao--bloco">${atual ? 'Salvar' : 'Adicionar'}</button>
            <button type="button" class="botao botao--bloco botao--secundario" data-acao="voltar">Cancelar</button>
          </div>
        </form>`;
    };

    const desenhar = () => {
      janela.innerHTML = String(visao === 'lista' ? desenharLista() : visao === 'categoria' ? desenharCategorias() : desenharFormulario());
      const campo = janela.querySelector('#custo-valor');
      if (campo) campo.focus();
    };

    const guardarLinha = () => {
      const texto = janela.querySelector('#custo-valor').value.trim();
      const centavos = reaisParaCentavos(texto);
      if (centavos === null || centavos <= 0) { erro = 'Informe o valor. Exemplo: 100 ou 100,50'; desenhar(); return; }
      if (centavos > MAXIMO_CENTAVOS) { erro = 'Esse valor é alto demais. Confira.'; desenhar(); return; }
      const d = janela.querySelector('#custo-descricao').value.trim();
      const linha = d ? { c: categoria, v: centavos, d } : { c: categoria, v: centavos };
      if (editando >= 0) lista[editando] = linha; else lista.push(linha);
      erro = ''; visao = 'lista'; desenhar();
    };

    janela.addEventListener('submit', (e) => { e.preventDefault(); guardarLinha(); });
    janela.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-acao]');
      if (!b) return;
      const n = Number(b.dataset.n);
      switch (b.dataset.acao) {
        case 'adicionar-linha': editando = -1; erro = ''; visao = 'categoria'; desenhar(); break;
        case 'categoria': categoria = b.dataset.id; erro = ''; visao = 'formulario'; desenhar(); break;
        case 'editar-linha': editando = n; categoria = lista[n].c; erro = ''; visao = 'formulario'; desenhar(); break;
        case 'remover-linha': lista.splice(n, 1); desenhar(); break;
        case 'voltar': erro = ''; visao = 'lista'; desenhar(); break;
        case 'cancelar': janela.close(); break;
        case 'salvar':
          try {
            if (aoSalvar) { b.disabled = true; await aoSalvar(lista); }
            resposta = lista; janela.close();
          } catch (falha) { b.disabled = false; erro = traduzirErro(falha); desenhar(); }
          break;
        default:
      }
    });
    janela.addEventListener('close', () => { janela.remove(); resolver(resposta); });
    desenhar();
    janela.showModal();
  });
}
