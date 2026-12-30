// =============================================================================
// TELA: Financeiro — só administrador
// =============================================================================
// Abas Hoje / Semana / Mês / Ano. Mostra recebido, a receber e quantidade de
// serviços; gráfico de barras; totais por tipo de serviço e por técnico; e a
// lista de concluídos SEM VALOR (feitos por técnicos) para o administrador
// preencher.
// Plano sem "financeiro completo": só o resumo de HOJE e um convite ao plano.
// Custo: cada serviço lido = 2 leituras (serviço + valor), por isso só o
// período escolhido é carregado.
// =============================================================================

import { CATEGORIAS_DE_CUSTO } from '../dominio/custos.js';
import { html, mostrar, aoClicar } from '../nucleo/ui.js';
import { cabecalho, botao, abas, estadoVazio, esqueletos, aviso, itemLista } from '../nucleo/componentes.js';
import { resumoDoPlano } from '../nucleo/sessao.js';
import { carregarFinanceiro } from '../servicos/valores.js';
import { listarSemValor, listarEsperandoConclusao, listarAReceber } from '../servicos/servicos.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarDataBR } from '../dominio/datas.js';
import { totaisAReceber } from '../dominio/pagamentos.js';
import { mostrarFalha } from './_auxiliar-admin.js';

const ABAS = [
  { id: 'hoje', rotulo: 'Hoje' }, { id: 'semana', rotulo: 'Semana' },
  { id: 'mes', rotulo: 'Mês' }, { id: 'ano', rotulo: 'Ano' },
];

export default async function montar(ctx) {
  const { raiz, sessao } = ctx;
  const empresaId = sessao.vinculo.empresaId;
  const completo = resumoDoPlano()?.financeiroCompleto === true;
  const topo = cabecalho({ titulo: 'Financeiro', voltarPara: '#/' });
  let periodo = 'hoje';
  let semValor = [];
  let totalGeral = null; // Pacote 31: tudo o que falta receber, de qualquer época (null = não deu para ler)
  let esperando = 0; // visitas que passaram do horário e ainda não foram concluídas (não entram nos totais)

  async function carregar() {
    mostrar(raiz, html`${topo}${esqueletos(3)}`);
    try {
      const [dados, pendentes, aguardando, geral] = await Promise.all([
        carregarFinanceiro(empresaId, periodo),
        listarSemValor(empresaId).catch(() => []),
        listarEsperandoConclusao({ empresaId }).catch(() => []),
        listarAReceber({ empresaId }).then((r) => totaisAReceber(r.cartoes).dividaCentavos).catch(() => null),
      ]);
      if (!ctx.ativo()) return;
      semValor = pendentes;
      esperando = aguardando.length;
      totalGeral = geral;
      desenhar(dados);
    } catch (erro) {
      if (ctx.ativo()) mostrarFalha(raiz, erro, carregar);
    }
  }

  function desenhar(d) {
    const r = d.resumo;
    const maiorBarra = Math.max(1, ...d.serie.map((b) => b.totalCentavos));
    const maiorTipo = Math.max(1, ...r.porTipo.map((t) => t.totalCentavos));
    // Pacote 98: custos por categoria (maior primeiro; só as categorias usadas no período)
    const categoriasDeCusto = CATEGORIAS_DE_CUSTO.map((c) => ({ ...c, centavos: r.custos?.porCategoria?.[c.id] || 0 })).filter((c) => c.centavos > 0).sort((x, y) => y.centavos - x.centavos);

    mostrar(raiz, html`
      ${topo}
      <div class="pilha">
        ${completo ? abas(ABAS, periodo) : ''}
        ${esperando > 0 ? html`<div data-aviso="esperando-conclusao">${aviso({ tom: 'amarelo', titulo: `${esperando} ${esperando === 1 ? 'serviço esperando conclusão' : 'serviços esperando conclusão'}`, texto: html`Não entram nos totais abaixo. ${botao({ texto: 'Ver serviços', href: '#/esperando-conclusao', variante: 'secundario', pequeno: true })}` })}</div>` : ''}
        <div class="cartao painel-numeros">
          <div class="financeiro-numero"><span class="financeiro-numero__rotulo">Recebido</span><span class="numero-grande valor-recebido">${formatarReais(r.recebidoCentavos)}</span></div>
          <div class="financeiro-numero"><span class="financeiro-numero__rotulo">A receber</span><span class="numero-medio valor-a-receber">${formatarReais(r.aReceberCentavos)}</span></div>
          <div class="financeiro-numero"><span class="financeiro-numero__rotulo">Serviços</span><span class="numero-medio">${r.quantidade}</span></div>
          ${r.custos?.comCusto > 0 ? html`
            <div class="financeiro-numero" data-custo><span class="financeiro-numero__rotulo">Custo (${r.custos.comCusto} de ${r.quantidade} serviços)</span><span class="numero-medio">${formatarReais(r.custos.custoCentavos)}</span></div>
            <div class="financeiro-numero" data-lucro><span class="financeiro-numero__rotulo">Lucro (${r.custos.comCusto} de ${r.quantidade} serviços)</span><span class="numero-grande ${r.custos.lucroCentavos < 0 ? 'valor-a-receber' : 'valor-recebido'}">${formatarReais(r.custos.lucroCentavos)}</span></div>` : ''}
        </div>

        ${totalGeral !== null && html`<a class="aviso-link" href="#/servicos?status=a-receber" data-total-geral><div class="cartao">Total geral a receber: <strong>${formatarReais(totalGeral)}</strong> ›</div></a>`}

        ${!completo ? aviso({ titulo: 'Financeiro completo', texto: html`Gráficos, totais por tipo e por técnico e os outros períodos estão nos planos pagos. ${botao({ texto: 'Ver planos', href: '#/plano', variante: 'secundario', pequeno: true })}` }) : ''}

        ${completo && d.serie.length > 0 ? html`
          <div class="cartao">
            <h2 class="titulo-secao">Faturamento</h2>
            <div class="grafico grafico--financeiro" role="img" aria-label="Gráfico de faturamento do período">
              ${d.serie.map((b) => html`
                <div class="grafico__coluna ${b.totalCentavos === 0 ? 'grafico__coluna--vazia' : ''}">
                  <div class="grafico__barra" data-altura="${Math.round((b.totalCentavos / maiorBarra) * 100)}"></div>
                  <span class="grafico__rotulo">${b.rotulo}</span>
                </div>`)}
            </div>
          </div>` : ''}

        ${completo && r.porTipo.length > 0 ? html`
          <div class="cartao pilha">
            <h2 class="titulo-secao">Por tipo de serviço</h2>
            ${r.porTipo.map((t) => html`
              <div class="linha-resumo">
                <div class="linha-resumo__topo"><span class="linha-resumo__nome">${t.nome} (${t.quantidade})</span><span class="linha-resumo__valor">${formatarReais(t.totalCentavos)}</span></div>
                ${r.custos?.porTipo?.[t.nome] ? html`<div class="linha-resumo__lucro" data-lucro-tipo>Lucro: ${formatarReais(r.custos.porTipo[t.nome].lucroCentavos)}</div>` : ''}
                <div class="barra-horizontal"><div class="barra-horizontal__preenchimento" data-largura="${Math.round((t.totalCentavos / maiorTipo) * 100)}"></div></div>
              </div>`)}
          </div>` : ''}

        ${completo && categoriasDeCusto.length > 0 ? html`
          <div class="cartao pilha" data-custos-categoria>
            <h2 class="titulo-secao">Custos por categoria</h2>
            ${categoriasDeCusto.map((c) => html`
              <div class="linha-resumo">
                <div class="linha-resumo__topo"><span class="linha-resumo__nome">${c.rotulo}</span><span class="linha-resumo__valor">${formatarReais(c.centavos)}</span></div>
                <div class="barra-horizontal"><div class="barra-horizontal__preenchimento" data-largura="${Math.round((c.centavos / categoriasDeCusto[0].centavos) * 100)}"></div></div>
              </div>`)}
          </div>` : ''}

        ${r.quantidade === 0 ? estadoVazio({ icone: 'dinheiro', titulo: 'Nenhum serviço concluído neste período', texto: 'Quando você concluir serviços, os valores aparecem aqui.' }) : ''}

        ${semValor.length > 0 ? html`
          <div class="cartao pilha">
            <h2 class="titulo-secao">Concluídos sem valor (${semValor.length})</h2>
            <p class="texto-suave texto-pequeno">Serviços feitos por técnicos. Toque para informar o valor.</p>
            <div class="lista pilha pilha--pequena">
              ${semValor.map((s) => itemLista({
                acao: 'valor', dados: { id: s.id },
                titulo: s.clienteNome, sub: `${s.tipoServicoNome} · ${formatarDataBR(s.dataConclusao)}`,
                direita: botao({ texto: 'Informar', variante: 'secundario', pequeno: true, acao: 'valor', dados: { id: s.id } }),
              }))}
            </div>
          </div>` : ''}
      </div>`);
  }

  aoClicar(raiz, {
    aba: (el) => { periodo = el.dataset.aba; carregar(); },
    valor: (el) => { location.hash = `#/servico/${encodeURIComponent(el.dataset.id)}/valor`; },
  });

  await carregar();
}
