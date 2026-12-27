// =============================================================================
// FOLHA DO ORÇAMENTO — o orçamento como o cliente vê (Pacote 91: compartilhada pela prévia do administrador e pela página do cliente)
// =============================================================================

import { html } from '../nucleo/ui.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { totaisDoOrcamento, linhasDeCondicoes } from '../dominio/orcamento.js';

/**
 * @param {object} o  orçamento (ou a cópia pública)
 * @param {{empresa:string, logo?:string, emitido:string, mostrarContato?:boolean, endereco?:string}} p
 *   mostrarContato: true só para o administrador (o cliente não vê telefone nem endereço dele mesmo na página pública)
 */
export function folhaDoOrcamento(o, { empresa, logo = '', emitido, mostrarContato = false, endereco = '' }) {
  const t = totaisDoOrcamento(o.itens, o.descontoCentavos);
  return html`
    <article class="orcamento-folha" aria-label="Orçamento ${o.numero}">
      <header class="orcamento-folha__topo">
        ${logo ? html`<img class="orcamento-folha__logo" src="${logo}" alt="Logo da empresa" />` : ''}
        <div class="expande"><strong>${empresa}</strong></div>
        <div class="orcamento-folha__numero"><strong>ORÇAMENTO</strong><br />${o.numero}<br /><span class="texto-suave">${emitido}</span></div>
      </header>
      <p class="orcamento-folha__linha"><span class="texto-suave">Cliente</span><br /><strong>${o.cliente?.nome}</strong>${mostrarContato && o.cliente?.whatsapp ? html`<br />${formatarTelefone(o.cliente.whatsapp)}` : ''}${mostrarContato && endereco ? html`<br />${endereco}` : ''}</p>
      ${o.equipamentoTexto && html`<p class="orcamento-folha__linha"><span class="texto-suave">Área e equipamento</span><br />${o.equipamentoTexto}</p>`}
      <table class="tabela orcamento-tabela">
        <thead><tr><th>Descrição</th><th>Qtd</th><th>Valor</th><th>Total</th></tr></thead>
        <tbody>${o.itens.map((i) => html`<tr><td>${i.descricao}</td><td>${i.quantidade}</td><td>${formatarReais(i.valorCentavos)}</td><td>${formatarReais(i.quantidade * i.valorCentavos)}</td></tr>`)}</tbody>
      </table>
      ${t.descontoCentavos > 0 && html`<p class="orcamento-folha__soma"><span>Desconto</span><span>− ${formatarReais(t.descontoCentavos)}</span></p>`}
      <p class="orcamento-folha__soma orcamento-folha__soma--total"><strong>Total</strong><strong>${formatarReais(t.totalCentavos)}</strong></p>
      <dl class="orcamento-folha__condicoes">${linhasDeCondicoes(o).map((l) => html`<dt>${l.rotulo}</dt><dd>${l.texto}</dd>`)}</dl>
    </article>`;
}
