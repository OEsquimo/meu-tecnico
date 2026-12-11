// =============================================================================
// TELA: Painel do dono — Oportunidades (lista) — Pacote 54
// =============================================================================
import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, estadoVazio, selo, itemLista } from '../nucleo/componentes.js';
import { mostrarFalha, seta } from './_auxiliar-admin.js';
import { listarOportunidades, excluirOportunidade, arquivarOportunidade } from '../servicos/oportunidades.js';
import { ROTULOS_STATUS, TONS_STATUS, localDaOportunidade, situacaoDaOportunidade, acaoDaLista } from '../dominio/oportunidades.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { listarReservasInformadas } from '../servicos/reservas.js';

export default async function montar(ctx) {
  const { raiz } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidades', voltarPara: '#/dono/prestadores' })}${esqueletos(3)}`);
  let lista; let informadas;
  try { [lista, informadas] = await Promise.all([listarOportunidades(), listarReservasInformadas()]); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  const conferir = new Set(informadas.map((r) => r.oportunidadeId));
  lista = [...lista].sort((a, b) => Number(conferir.has(b.id)) - Number(conferir.has(a.id)));
  const arquivadas = lista.filter((o) => o.arquivada === true);
  let verArquivadas = false;
  const TEXTO_ACAO = { excluir: 'Excluir', arquivar: 'Arquivar', desarquivar: 'Desarquivar' };
  const chip = (id, texto) => botao({ texto, pequeno: true, acao: 'aba', dados: { aba: id }, variante: (id === 'arquivadas') === verArquivadas ? 'primario' : 'secundario' });

  function desenhar() {
    const itens = lista.filter((o) => (o.arquivada === true) === verArquivadas);
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Oportunidades', voltarPara: '#/dono/prestadores' })}
      <div class="pilha">
        ${botao({ texto: 'Nova oportunidade', href: '#/dono/oportunidades/nova', bloco: true })}
        ${arquivadas.length > 0 && html`<div class="chips chips--linha" role="tablist">${chip('ativas', `Ativas (${lista.length - arquivadas.length})`)}${chip('arquivadas', `Arquivadas (${arquivadas.length})`)}</div>`}
        ${itens.length === 0
          ? estadoVazio({ icone: 'info', titulo: verArquivadas ? 'Nenhuma arquivada' : 'Nenhuma oportunidade ainda', texto: verArquivadas ? 'Oportunidades com pagamento confirmado que você arquivar aparecem aqui.' : 'Quando um cliente pedir um serviço, cadastre aqui e envie aos prestadores.' })
          : html`<div class="pilha">${itens.map((o) => {
            const acao = acaoDaLista(o);
            return html`<div class="pilha pilha--pequena" data-oportunidade="${o.id}">${itemLista({
              acao: 'abrir', dados: { id: o.id }, avatarNome: o.servico, titulo: o.servico,
              sub: `${localDaOportunidade(o)} · ${formatarReais(o.valorCentavos)} · ${o.destinatarios.length} prestador(es)`,
              direita: html`${conferir.has(o.id) ? selo('Conferir pagamento', 'amarelo') : selo(ROTULOS_STATUS[situacaoDaOportunidade(o)], TONS_STATUS[situacaoDaOportunidade(o)] || '')}${seta}`,
            })}${acao && botao({ texto: TEXTO_ACAO[acao], pequeno: true, variante: acao === 'excluir' ? 'perigo' : 'secundario', acao, dados: { id: o.id } })}</div>`;
          })}</div>`}
      </div>`);
  }
  desenhar();

  const doItem = (el) => lista.find((o) => o.id === el.dataset.id);
  aoClicar(raiz, {
    abrir: (el) => { location.hash = `#/dono/oportunidades/${el.dataset.id}`; },
    aba: (el) => { verArquivadas = el.dataset.aba === 'arquivadas'; desenhar(); },
    excluir: async (el) => {
      const o = doItem(el);
      const pendente = conferir.has(o.id);
      const sim = await confirmar({
        titulo: 'Excluir esta oportunidade?',
        mensagem: `"${o.servico}" será apagada de vez, com o contato do cliente e as reservas que ainda não foram pagas.${pendente ? ' Atenção: há um pagamento esperando conferência. Se o prestador já pagou, devolva o Pix por fora do app.' : ''} Não dá para desfazer.`,
        confirmar: 'Sim, excluir', cancelar: 'Voltar', perigo: true,
      });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await excluirOportunidade(o.id); toast('Oportunidade excluída.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
    arquivar: async (el) => {
      const o = doItem(el);
      await comCarregando(el, async () => {
        try { await arquivarOportunidade(o.id, true); toast('Arquivada. Veja em "Arquivadas".', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
    desarquivar: async (el) => {
      await comCarregando(el, async () => {
        try { await arquivarOportunidade(el.dataset.id, false); toast('Voltou para a lista.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
  });
}
