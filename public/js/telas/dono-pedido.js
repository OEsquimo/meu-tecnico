// =============================================================================
// TELA: Painel do dono — um pedido de plano (#/dono/pedidos/ID)
// =============================================================================
// O dono confere o Pix no banco (procure o código do pedido na mensagem do Pix) e:
//   * "Confirmar e ativar": troca o plano e soma 30 dias, fechando o pedido (tudo ou nada);
//   * "Recusar": fecha o pedido com um motivo curto que a empresa vê.
// =============================================================================

import { html, mostrar, aoClicar, confirmar, escolher, pedirTexto, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { lerPedido, ativarPedido, recusarPedido } from '../servicos/pedidos-plano.js';
import { listarPlanos, lerRegras } from '../servicos/planos.js';
import { ler } from '../nucleo/banco.js';
import { pagoVigente } from '../dominio/planos.js';
import { ROTULOS_DO_STATUS, ROTULOS_DO_TIPO, MOTIVOS_DE_RECUSA, ehAntigo, diasDoPedido, tipoDoPedido, validadeDoPedido, mensagemDeAtivacao, linkWhatsappSemNumero } from '../dominio/pedidos-plano.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarDataBR } from '../dominio/datas.js';
import { REGRAS_PADRAO } from '../nucleo/constantes.js';

const TONS = { aberto: 'amarelo', ativado: 'verde', recusado: 'vermelho', cancelado: '' };

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Pedido de plano', voltarPara: '#/dono/pedidos' })}${esqueletos(3)}`);
  let pedido; let empresa; let planos; let regras;
  try {
    pedido = await lerPedido(params.id);
    if (pedido) {
      [empresa, planos, regras] = await Promise.all([
        ler(`empresas/${pedido.empresaId}`).catch(() => null), listarPlanos(), lerRegras().then((r) => r || REGRAS_PADRAO).catch(() => REGRAS_PADRAO),
      ]);
    }
  } catch (erro) {
    if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar);
    return;
  }
  if (!ctx.ativo()) return;
  if (!pedido) {
    mostrar(raiz, html`${cabecalho({ titulo: 'Pedido de plano', voltarPara: '#/dono/pedidos' })}${estadoVazio({ icone: 'info', titulo: 'Pedido não encontrado', acao: botao({ texto: 'Voltar à lista', href: '#/dono/pedidos' }) })}`);
    return;
  }

  const plano = planos.find((p) => p.id === pedido.planoId) || null;
  const aberto = pedido.status === 'aberto';
  const desconto = regras.descontoLancamentoAtivo === true ? Number(regras.descontoLancamentoPercentual) || 0 : 0;
  const precoHoje = plano ? Math.round((plano.precoCentavos * (100 - desconto)) / 100) : null;
  const tipoAgora = empresa ? tipoDoPedido(empresa, regras, pedido.planoId) : pedido.tipo;
  const ate = empresa ? validadeDoPedido({ empresa, regras, tipo: tipoAgora }) : null;
  const validadeAtual = empresa && pagoVigente(empresa) ? formatarDataBR(empresa.planoAte) : 'Sem plano pago vigente';

  const linhas = [
    ['Empresa', pedido.empresaNome],
    ['E-mail', pedido.emailAdmin],
    ['Código', pedido.codigo],
    ['Plano', `${pedido.planoNome} (${ROTULOS_DO_TIPO[tipoAgora] || ''})`],
    ['Valor', formatarReais(pedido.valorCentavos)],
    ['Pedido em', formatarDataBR(pedido.criadoEm)],
  ];
  if (aberto && ate) { linhas.push(['Validade atual', validadeAtual]); linhas.push(['Ficará válido até', formatarDataBR(ate)]); }
  if (!aberto && pedido.decididoEm) linhas.push(['Encerrado em', formatarDataBR(pedido.decididoEm)]);
  if (pedido.status === 'ativado' && pedido.ativoAte) linhas.push(['Plano ativo até', formatarDataBR(pedido.ativoAte)]);
  if (pedido.motivo) linhas.push(['Motivo', pedido.motivo]);

  mostrar(raiz, html`
    ${cabecalho({ titulo: `Pedido ${pedido.codigo}`, voltarPara: '#/dono/pedidos' })}
    <div class="pilha">
      <section class="cartao pilha pilha--pequena">
        <div class="linha linha--entre"><h2>${pedido.empresaNome}</h2>${selo(ROTULOS_DO_STATUS[pedido.status] || pedido.status, TONS[pedido.status] ?? '')}</div>
        ${listaDeDados(linhas)}
      </section>
      ${aberto && ehAntigo(pedido) && aviso({ tom: 'amarelo', texto: `Pedido aberto há ${diasDoPedido(pedido)} dias.` })}
      ${aberto && !plano && aviso({ tom: 'vermelho', titulo: 'Este plano não existe mais', texto: 'Não dá para ativar. Recuse o pedido ou recadastre o plano em Planos.' })}
      ${aberto && !empresa && aviso({ tom: 'vermelho', titulo: 'Empresa não encontrada', texto: 'A conta dessa empresa não existe mais. Recuse o pedido.' })}
      ${aberto && plano && precoHoje !== pedido.valorCentavos && aviso({ tom: 'amarelo', titulo: 'Valor diferente do plano hoje', texto: `O pedido foi feito por ${formatarReais(pedido.valorCentavos)}, mas o plano custa ${formatarReais(precoHoje)} agora. Confira o Pix recebido.` })}
      ${aberto ? html`
        <p class="texto-suave">Procure o código ${pedido.codigo} no Pix e confira o valor no seu banco.</p>
        ${botao({ texto: 'Confirmar e ativar', acao: 'confirmar', bloco: true, desabilitado: !plano || !empresa })}
        ${botao({ texto: 'Recusar', variante: 'perigo', acao: 'recusar', bloco: true })}` : ''}
      ${pedido.status === 'ativado' && pedido.ativoAte && html`
        ${botao({ texto: 'Avisar a empresa no WhatsApp', href: linkWhatsappSemNumero(mensagemDeAtivacao(pedido, pedido.ativoAte)), externo: true, variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true })}
        <p class="texto-pequeno texto-suave">O WhatsApp pergunta para quem enviar: escolha o contato da empresa.</p>`}
    </div>`);

  aoClicar(raiz, {
    confirmar: async (el) => {
      const sim = await confirmar({
        titulo: `Recebeu ${formatarReais(pedido.valorCentavos)} de ${pedido.empresaNome}?`,
        mensagem: `O plano ${pedido.planoNome} ficará válido até ${formatarDataBR(ate)}.`,
        confirmar: 'Sim, ativar', cancelar: 'Voltar',
      });
      if (!sim) return;
      await comCarregando(el, async () => {
        try {
          await ativarPedido(pedido, ate);
          toast('Plano ativado.', 'sucesso');
          ctx.recarregar();
        } catch (erro) { mostrarErro(erro); }
      });
    },
    recusar: async (el) => {
      const escolha = await escolher({
        titulo: 'Recusar o pedido',
        mensagem: 'A empresa vê o motivo em Meu plano.',
        opcoes: [...MOTIVOS_DE_RECUSA.map((m) => ({ id: m, rotulo: m })), { id: '__outro', rotulo: 'Outro motivo…' }, { id: '__sem', rotulo: 'Recusar sem motivo' }],
        cancelar: 'Voltar',
      });
      if (!escolha) return;
      let motivo = escolha === '__sem' ? '' : escolha;
      if (escolha === '__outro') {
        motivo = await pedirTexto({ titulo: 'Motivo da recusa', rotulo: 'Ex.: pagamento em duplicidade', maximo: 60, confirmar: 'Recusar pedido' });
        if (motivo === null) return;
      }
      await comCarregando(el, async () => {
        try {
          await recusarPedido(pedido.id, motivo);
          toast('Pedido recusado.', 'sucesso');
          ctx.recarregar();
        } catch (erro) { mostrarErro(erro); }
      });
    },
  });
}
