// =============================================================================
// TELA: Orçamento (lista) — Pacote 90
// =============================================================================
// Busca por cliente, 4 filtros com contagem (Em aberto, Aprovados, Perdidos, Todos) e um ⋮ por cartão. Só administrador.
// =============================================================================

import { html, mostrar, aoClicar, escolher, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, estadoVazio, selo, itemLista } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { empresaId } from '../nucleo/sessao.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarDataBR } from '../dominio/datas.js';
import { listarOrcamentos, sincronizarDecisoes } from '../servicos/orcamentos.js';
import { FILTROS_DO_ORCAMENTO, filtrarOrcamentos, contarPorFiltro, situacaoDoOrcamento, ROTULO_DA_SITUACAO, TOM_DA_SITUACAO, resumoDosItens, milissegundos } from '../dominio/orcamento.js';
import { acoesDoOrcamento } from './_orcamento-acoes.js';

export default async function montar(ctx) {
  const { raiz } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Orçamento', voltarPara: '#/ferramentas' })}${esqueletos(3)}`);
  let lista;
  // Pacote 91: traz o que o cliente já aprovou ou recusou pelo link
  try { lista = await listarOrcamentos(empresaId()); lista = await sincronizarDecisoes(empresaId(), lista).catch(() => lista); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  const pedido = ctx.consulta?.get('filtro');
  let filtro = FILTROS_DO_ORCAMENTO.some((f) => f.id === pedido) ? pedido : 'aberto';
  let termo = '';

  const dataDoCartao = (o) => { const ms = milissegundos(o.atualizadoEm || o.criadoEm); return ms ? formatarDataBR(new Date(ms).toISOString().slice(0, 10)) : ''; };

  function cartao(o) {
    const s = situacaoDoOrcamento(o);
    return html`<div class="cartao-com-menu" data-orcamento="${o.id}">${itemLista({
      acao: 'abrir', dados: { id: o.id }, titulo: o.cliente?.nome || 'Sem nome',
      sub: `${o.numero} · ${resumoDosItens(o.itens)}`,
      direita: html`<span class="orcamento-total">${formatarReais(o.totalCentavos)}</span>`,
      abaixo: html`${selo(ROTULO_DA_SITUACAO[s], TOM_DA_SITUACAO[s])} <span class="texto-suave">${dataDoCartao(o)}</span>`,
    })}${botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu', dados: { id: o.id }, rotulo: 'Mais opções' })}</div>`;
  }

  function desenharLista() {
    const area = raiz.querySelector('[data-lista]');
    const itens = filtrarOrcamentos(lista, filtro, termo);
    const contagem = contarPorFiltro(lista, termo);
    const areaFiltros = raiz.querySelector('[data-filtros]');
    // Mesmos botões de filtro da lista de Serviços (uma linha que rola, nome inteiro, sem espremer).
    if (areaFiltros) areaFiltros.innerHTML = String(html`${FILTROS_DO_ORCAMENTO.map((f) => html`<button type="button" class="filtro-servico ${f.id === filtro ? 'filtro-servico--ativo' : ''}" data-acao="filtro" data-filtro="${f.id}" aria-pressed="${f.id === filtro}">${f.rotulo} ${contagem[f.id]}</button>`)}`);
    area.innerHTML = String(lista.length === 0
      ? estadoVazio({ icone: 'dinheiro', titulo: 'Nenhum orçamento ainda', texto: 'Toque em "Novo orçamento" para montar o primeiro. Ele pode ser enviado pelo WhatsApp ou em PDF.' })
      : itens.length === 0
        ? estadoVazio({ icone: 'info', titulo: 'Nada aqui', texto: termo ? 'Nenhum orçamento deste cliente nesta lista.' : 'Nenhum orçamento nesta lista.' })
        : html`<div class="pilha">${itens.map(cartao)}</div>`);
  }

  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Orçamento', voltarPara: '#/ferramentas' })}
    <div class="pilha">
      ${botao({ texto: 'Novo orçamento', iconeNome: 'dinheiro', href: '#/ferramentas/orcamento/novo', bloco: true })}
      ${lista.length > 0 && html`<input class="campo__entrada" type="search" data-busca placeholder="Buscar por cliente" maxlength="60" autocomplete="off" aria-label="Buscar por cliente" />`}
      ${lista.length > 0 && html`<div class="filtros-servico" role="group" aria-label="Situação dos orçamentos" data-filtros></div>`}
      <div data-lista></div>
    </div>`);
  if (lista.length > 0) {
    desenharLista();
    raiz.querySelector('[data-busca]').addEventListener('input', (e) => { termo = e.target.value; desenharLista(); });
  } else desenharLista();

  aoClicar(raiz, {
    filtro: (el) => { filtro = el.dataset.filtro; desenharLista(); },
    abrir: (el) => ctx.ir(`/ferramentas/orcamento/${el.dataset.id}/previa`),
    menu: async (el) => {
      const o = lista.find((x) => x.id === el.dataset.id);
      if (o) await acoesDoOrcamento(o, { ctx, aoMudar: ctx.recarregar, comLista: true });
    },
  });
}
