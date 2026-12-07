// =============================================================================
// TELA: Pedido de plano (administrador) — #/plano/pedir/ID
// =============================================================================
// Mostra o código do pedido, a chave Pix (com "Copiar") e os avisos antes de pedir.
// "Já paguei, avisar no WhatsApp" REGISTRA o pedido e abre o WhatsApp do dono.
// O dono confere o Pix no banco e ativa o plano (não há verificação automática).
// =============================================================================

import { html, mostrar, aoClicar, comCarregando, toast, mostrarErro, escolher, copiarTexto } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { resumoDoPlano, empresaId, sessao as sessaoGlobal } from '../nucleo/sessao.js';
import { listarPlanos, lerRegras } from '../servicos/planos.js';
import { listarPedidosDaEmpresa, criarPedido } from '../servicos/pedidos-plano.js';
import { fimDoTeste } from '../dominio/planos.js';
import { gerarCodigo, tipoDoPedido, validadeDoPedido, avisoDeLimite, montarPedido, mensagemDoPedido } from '../dominio/pedidos-plano.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarDataBR } from '../dominio/datas.js';
import { normalizarWhatsappBR } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { REGRAS_PADRAO, LIMITE_ILIMITADO } from '../nucleo/constantes.js';
import { mostrarFalha } from './_auxiliar-admin.js';

export default async function montar({ raiz, sessao, params, recarregar, ativo }) {
  mostrar(raiz, html`${cabecalho({ titulo: 'Pedido de plano', voltarPara: '#/plano' })}${esqueletos(2)}`);

  let planos;
  let regras;
  let pedidos;
  try {
    [planos, regras] = await Promise.all([listarPlanos(), lerRegras()]);
    pedidos = await listarPedidosDaEmpresa(empresaId());
  } catch (erro) {
    if (ativo()) mostrarFalha(raiz, erro, recarregar);
    return;
  }
  if (!ativo()) return;
  regras = { ...REGRAS_PADRAO, ...(regras || {}) };

  const plano = planos.find((p) => p.id === params.planoId && p.ativo !== false && p.precoCentavos > 0);
  const voltar = botao({ texto: 'Voltar para Meu plano', href: '#/plano', variante: 'secundario' });
  if (!plano) {
    mostrar(raiz, html`${cabecalho({ titulo: 'Pedido de plano', voltarPara: '#/plano' })}${estadoVazio({ icone: 'info', titulo: 'Plano não encontrado', texto: 'Esse plano não está mais disponível. Escolha outro em Meu plano.', acao: voltar })}`);
    return;
  }
  if (pedidos.some((p) => p.status === 'aberto')) {
    mostrar(raiz, html`${cabecalho({ titulo: 'Pedido de plano', voltarPara: '#/plano' })}${estadoVazio({ icone: 'info', titulo: 'Você já tem um pedido aguardando', texto: 'Cancele-o em Meu plano para fazer outro.', acao: voltar })}`);
    return;
  }
  if (!regras.chavePix && !regras.instrucoesPagamento) {
    mostrar(raiz, html`${cabecalho({ titulo: 'Pedido de plano', voltarPara: '#/plano' })}${estadoVazio({ icone: 'info', titulo: 'Pagamento ainda não disponível', texto: 'O dono do aplicativo ainda não informou como pagar. Fale com o suporte.', acao: voltar })}`);
    return;
  }

  const empresa = sessao.empresa;
  const resumo = resumoDoPlano();
  const tipo = tipoDoPedido(empresa, sessao.regras, plano.id);
  const desconto = regras.descontoLancamentoAtivo === true ? Number(regras.descontoLancamentoPercentual) || 0 : 0;
  const valor = Math.round((plano.precoCentavos * (100 - desconto)) / 100);
  const ate = validadeDoPedido({ empresa, regras: sessao.regras, tipo });
  const codigo = gerarCodigo();
  const numeroVendas = regras.whatsappVendas ? normalizarWhatsappBR(regras.whatsappVendas) : null;

  const avisos = [];
  const aviso_limite = avisoDeLimite({ usados: resumo.usados, limite: plano.limiteClientes, nomePlano: plano.nome });
  if (aviso_limite) avisos.push(aviso({ tom: 'amarelo', titulo: 'Limite de clientes', texto: aviso_limite }));
  if (tipo === 'troca') {
    avisos.push(aviso({ tom: 'amarelo', titulo: 'Troca de plano', texto: `Trocar de plano começa uma nova validade de 30 dias na confirmação. Os dias que sobraram do plano ${resumo.plano.nome} não são somados.` }));
  }
  if (tipo === 'novo' && resumo.situacao === 'teste') {
    avisos.push(aviso({ tom: 'verde', texto: `Você não perde o teste: os 30 dias contam a partir do fim do teste (${formatarDataBR(fimDoTeste(empresa, sessao.regras))}).` }));
  }

  const titulo = tipo === 'renovacao' ? `Renovar plano ${plano.nome}` : `Plano ${plano.nome}`;
  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Pedido de plano', voltarPara: '#/plano' })}
    <div class="pilha">
      <h2>${titulo} — ${formatarReais(valor)}</h2>
      ${desconto > 0 && html`<p class="texto-pequeno texto-suave">Com o desconto de lançamento de ${desconto}%.</p>`}
      ${avisos}
      <section class="cartao pilha pilha--pequena" data-bloco="pagamento-plano">
        <div class="texto-suave">Código do pedido</div>
        <div class="numero-medio" data-codigo>${codigo}</div>
        <div class="texto-suave">1. Pague por Pix${regras.chavePix ? ' para a chave:' : ':'}</div>
        ${regras.chavePix && html`<div class="mensagem-previa" data-chave-pix>${regras.chavePix}</div>
          ${botao({ texto: 'Copiar chave Pix', variante: 'secundario', acao: 'copiar-pix', bloco: true })}`}
        ${regras.instrucoesPagamento && html`<div class="mensagem-previa">${regras.instrucoesPagamento}</div>`}
        <p class="texto-pequeno texto-suave">Dica: escreva o código <strong>${codigo}</strong> na mensagem do Pix. Ajuda a identificar o seu pagamento.</p>
        <div class="texto-suave">2. Depois de pagar, toque no botão abaixo. O plano fica válido até ${formatarDataBR(ate)} quando o pagamento for conferido.</div>
      </section>
      ${botao({ texto: numeroVendas ? 'Já paguei, avisar no WhatsApp' : 'Já paguei, registrar pedido', variante: 'whatsapp', iconeNome: 'whatsapp', acao: 'ja-paguei', bloco: true })}
      <p class="texto-pequeno texto-suave">O pedido fica registrado no aplicativo. ${numeroVendas ? 'Depois o WhatsApp abre com a mensagem pronta (plano, valor, código, empresa e e-mail). Anexe o comprovante.' : 'O dono do aplicativo vê o pedido na lista dele.'}</p>
    </div>`);

  aoClicar(raiz, {
    'copiar-pix': async () => {
      const ok = await copiarTexto(regras.chavePix);
      toast(ok ? 'Chave Pix copiada.' : 'Não foi possível copiar. Selecione e copie a chave.', ok ? 'sucesso' : 'erro');
    },
    'ja-paguei': (el) => comCarregando(el, async () => {
      try {
        const pedido = await criarPedido(montarPedido({
          empresaId: empresaId(), empresa, plano, valorCentavos: valor, tipo, codigo, emailAdmin: empresa.emailAdmin || sessaoGlobal.usuario?.email || '',
        }));
        toast('Pedido registrado.', 'sucesso');
        if (numeroVendas) {
          // Janela com link de verdade (abre o WhatsApp sem ser bloqueado pelo navegador).
          await escolher({
            titulo: 'Pedido registrado',
            mensagem: `Pedido ${codigo}. Agora avise no WhatsApp e anexe o comprovante.`,
            opcoes: [{ id: 'whatsapp', rotulo: 'Abrir WhatsApp', href: linkWhatsapp(numeroVendas, mensagemDoPedido(pedido)) }],
            cancelar: 'Agora não',
          });
        }
        location.hash = '#/plano';
      } catch (erro) { mostrarErro(erro); }
    }),
  });
}
