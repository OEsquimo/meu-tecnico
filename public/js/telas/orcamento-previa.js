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
import { buscarOrcamento, marcarEnviado, marcarVisto, lerConfigOrcamento } from '../servicos/orcamentos.js';
import { formatarDataBR } from '../dominio/datas.js';
import { linhaDoEndereco } from '../dominio/endereco.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { pedidoNaConsulta } from '../dominio/link-horarios.js';
import { mensagemDoOrcamento, mensagemDoOrcamentoComLink, situacaoDoOrcamento, ROTULO_DA_SITUACAO, TOM_DA_SITUACAO, milissegundos, validarOrcamento } from '../dominio/orcamento.js';
import { folhaDoOrcamento } from './_orcamento-folha.js';
import { publicarOrcamento } from './_orcamento-link.js';
import { acoesDoOrcamento } from './_orcamento-acoes.js';

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  const topo = cabecalho({ titulo: 'Prévia', voltarPara: `#/ferramentas/orcamento/${params.id}` });
  mostrar(raiz, html`${topo}${esqueletos(2)}`);
  let o; let config;
  try { [o, config] = await Promise.all([buscarOrcamento(empresaId(), params.id), lerConfigOrcamento(empresaId()).catch(() => ({ logo: '' }))]); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  if (!o) { ctx.ir('/ferramentas/orcamento', { substituir: true }); return; }
  if (o.visto === false) marcarVisto(empresaId(), o.id).catch(() => {}); // Pacote 91: abriu o orçamento que o cliente decidiu

  const empresa = sessao.empresa?.nome || '';
  const s = situacaoDoOrcamento(o);
  const ms = milissegundos(o.criadoEm) || Date.now();
  const emitido = formatarDataBR(new Date(ms).toISOString().slice(0, 10));
  const endereco = o.cliente?.endereco ? linhaDoEndereco(o.cliente.endereco) : '';

  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Prévia', voltarPara: `#/ferramentas/orcamento/${o.id}`, acaoDireita: botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu', rotulo: 'Mais opções' }) })}
    <div class="pilha">
      ${folhaDoOrcamento(o, { empresa, logo: config.logo, emitido, mostrarContato: true, endereco })}
      <p>${selo(ROTULO_DA_SITUACAO[s], TOM_DA_SITUACAO[s])}${o.decididoPor === 'cliente' && o.decididoEm ? html` <span class="texto-suave">pelo cliente em ${formatarDataBR(new Date(milissegundos(o.decididoEm)).toISOString().slice(0, 10))}</span>` : ''}</p>
      ${botao({ texto: 'Enviar pelo WhatsApp', iconeNome: 'whatsapp', bloco: true, acao: 'enviar' })}
      ${s === 'aprovado' && botao({ texto: 'Agendar serviço', iconeNome: 'check', bloco: true, variante: 'secundario', acao: 'agendar' })}
    </div>`);

  async function enviar(el) {
    const r = validarOrcamento(o, { paraEnviar: true });
    if (!r.valido) { toast(r.erros.whatsapp || r.erros.itens || 'Complete o orçamento antes de enviar.', 'erro'); ctx.ir(`/ferramentas/orcamento/${o.id}`); return; }
    await comCarregando(el, async () => {
      const validoAte = await marcarEnviado(empresaId(), o);
      const enviado = { ...o, validoAte, status: 'enviado' };
      // Pacote 91: manda o LINK da página do orçamento (o cliente vê, aprova ou recusa). Sem link (falha ao publicar), vai o texto completo.
      const publicado = await publicarOrcamento(enviado);
      const texto = publicado ? mensagemDoOrcamentoComLink(enviado, { empresa, link: publicado.link }) : mensagemDoOrcamento(enviado, { empresa });
      window.open(linkWhatsapp(o.cliente.whatsapp, texto), '_blank', 'noopener');
      ctx.recarregar();
    });
  }

  function agendar() {
    const q = pedidoNaConsulta(new URLSearchParams({ pedido: '1', orc: '1' }), {
      nome: o.cliente.nome, whatsapp: o.cliente.whatsapp, endereco: o.cliente.endereco, referencia: o.cliente.referencia, servicos: [], aparelhos: o.aparelhosPedido || [], autorizou: o.autorizou === true,
    });
    if (o.cliente.id) q.set('cliente', o.cliente.id);
    q.set('oid', o.id); // Pacote 96: o Agendar usa para tirar o aviso do Início depois de salvar
    ctx.ir(`/agendar?${q.toString()}`);
  }

  aoClicar(raiz, {
    enviar: (el) => enviar(el).catch(mostrarErro),
    agendar,
    menu: () => acoesDoOrcamento(o, { ctx, aoMudar: ctx.recarregar, aoExcluir: () => ctx.ir('/ferramentas/orcamento', { substituir: true }) }),
  });
}
