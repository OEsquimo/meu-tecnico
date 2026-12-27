// =============================================================================
// TELA: Prévia do orçamento — Pacote 90
// =============================================================================
// O orçamento como o cliente vai ver. Um só botão de envio ("Enviar pelo WhatsApp": manda o texto completo); o resto
// (PDF, Editar, Duplicar, Renovar, Excluir) fica no ⋮. Orçamento aprovado mostra "Agendar serviço".
// =============================================================================

import { html, mostrar, aoClicar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, selo } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { empresaId, sessao } from '../nucleo/sessao.js';
import { buscarOrcamento, marcarEnviado, lerConfigOrcamento } from '../servicos/orcamentos.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarDataBR } from '../dominio/datas.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { linhaDoEndereco } from '../dominio/endereco.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { pedidoNaConsulta } from '../dominio/link-horarios.js';
import { totaisDoOrcamento, linhasDeCondicoes, mensagemDoOrcamento, situacaoDoOrcamento, ROTULO_DA_SITUACAO, TOM_DA_SITUACAO, milissegundos, validarOrcamento } from '../dominio/orcamento.js';
import { acoesDoOrcamento } from './_orcamento-acoes.js';

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  const topo = cabecalho({ titulo: 'Prévia', voltarPara: `#/ferramentas/orcamento/${params.id}` });
  mostrar(raiz, html`${topo}${esqueletos(2)}`);
  let o; let config;
  try { [o, config] = await Promise.all([buscarOrcamento(empresaId(), params.id), lerConfigOrcamento(empresaId()).catch(() => ({ logo: '' }))]); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  if (!o) { ctx.ir('/ferramentas/orcamento', { substituir: true }); return; }

  const empresa = sessao.empresa?.nome || '';
  const s = situacaoDoOrcamento(o);
  const t = totaisDoOrcamento(o.itens, o.descontoCentavos);
  const ms = milissegundos(o.criadoEm) || Date.now();
  const emitido = formatarDataBR(new Date(ms).toISOString().slice(0, 10));
  const endereco = o.cliente?.endereco ? linhaDoEndereco(o.cliente.endereco) : '';

  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Prévia', voltarPara: `#/ferramentas/orcamento/${o.id}`, acaoDireita: botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu', rotulo: 'Mais opções' }) })}
    <div class="pilha">
      <article class="orcamento-folha" aria-label="Orçamento ${o.numero}">
        <header class="orcamento-folha__topo">
          ${config.logo ? html`<img class="orcamento-folha__logo" src="${config.logo}" alt="Logo da empresa" />` : ''}
          <div class="expande"><strong>${empresa}</strong></div>
          <div class="orcamento-folha__numero"><strong>ORÇAMENTO</strong><br />${o.numero}<br /><span class="texto-suave">${emitido}</span></div>
        </header>
        <p class="orcamento-folha__linha"><span class="texto-suave">Cliente</span><br /><strong>${o.cliente?.nome}</strong>${o.cliente?.whatsapp ? html`<br />${formatarTelefone(o.cliente.whatsapp)}` : ''}${endereco ? html`<br />${endereco}` : ''}</p>
        ${o.equipamentoTexto && html`<p class="orcamento-folha__linha"><span class="texto-suave">Área e equipamento</span><br />${o.equipamentoTexto}</p>`}
        <table class="tabela orcamento-tabela">
          <thead><tr><th>Descrição</th><th>Qtd</th><th>Valor</th><th>Total</th></tr></thead>
          <tbody>${o.itens.map((i) => html`<tr><td>${i.descricao}</td><td>${i.quantidade}</td><td>${formatarReais(i.valorCentavos)}</td><td>${formatarReais(i.quantidade * i.valorCentavos)}</td></tr>`)}</tbody>
        </table>
        ${t.descontoCentavos > 0 && html`<p class="orcamento-folha__soma"><span>Desconto</span><span>− ${formatarReais(t.descontoCentavos)}</span></p>`}
        <p class="orcamento-folha__soma orcamento-folha__soma--total"><strong>Total</strong><strong>${formatarReais(t.totalCentavos)}</strong></p>
        <dl class="orcamento-folha__condicoes">${linhasDeCondicoes(o).map((l) => html`<dt>${l.rotulo}</dt><dd>${l.texto}</dd>`)}</dl>
      </article>
      <p>${selo(ROTULO_DA_SITUACAO[s], TOM_DA_SITUACAO[s])}</p>
      ${botao({ texto: 'Enviar pelo WhatsApp', iconeNome: 'whatsapp', bloco: true, acao: 'enviar' })}
      ${s === 'aprovado' && botao({ texto: 'Agendar serviço', iconeNome: 'check', bloco: true, variante: 'secundario', acao: 'agendar' })}
    </div>`);

  async function enviar(el) {
    const r = validarOrcamento(o, { paraEnviar: true });
    if (!r.valido) { toast(r.erros.whatsapp || r.erros.itens || 'Complete o orçamento antes de enviar.', 'erro'); ctx.ir(`/ferramentas/orcamento/${o.id}`); return; }
    await comCarregando(el, async () => {
      const validoAte = await marcarEnviado(empresaId(), o);
      const texto = mensagemDoOrcamento({ ...o, validoAte, status: 'enviado' }, { empresa, chavePix: sessao.empresa?.chavePix || '' });
      window.open(linkWhatsapp(o.cliente.whatsapp, texto), '_blank', 'noopener');
      ctx.recarregar();
    });
  }

  function agendar() {
    const q = pedidoNaConsulta(new URLSearchParams({ pedido: '1', orc: '1' }), {
      nome: o.cliente.nome, whatsapp: o.cliente.whatsapp, endereco: o.cliente.endereco, referencia: o.cliente.referencia, servicos: [], aparelhos: o.aparelhosPedido || [], autorizou: o.autorizou === true,
    });
    if (o.cliente.id) q.set('cliente', o.cliente.id);
    ctx.ir(`/agendar?${q.toString()}`);
  }

  aoClicar(raiz, {
    enviar: (el) => enviar(el).catch(mostrarErro),
    agendar,
    menu: () => acoesDoOrcamento(o, { ctx, aoMudar: ctx.recarregar, aoExcluir: () => ctx.ir('/ferramentas/orcamento', { substituir: true }) }),
  });
}
