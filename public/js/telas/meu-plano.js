// =============================================================================
// TELA: Meu plano
// =============================================================================
// Mostra o plano atual, o uso de clientes, a validade/teste e os planos que o
// dono do app oferece. Pacote 50: o pagamento é por Pix e CONFERIDO À MÃO pelo dono.
// "Quero o plano X" / "Renovar" abre a tela do pedido (#/plano/pedir/ID); aqui o
// administrador vê se o pedido está aguardando, pode cancelá-lo ou reenviar o WhatsApp.
// =============================================================================

import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos } from '../nucleo/componentes.js';
import { resumoDoPlano, empresaId } from '../nucleo/sessao.js';
import { listarPlanos, lerRegras } from '../servicos/planos.js';
import { listarPedidosDaEmpresa, cancelarPedido } from '../servicos/pedidos-plano.js';
import { fimDoTeste, rotuloSituacao } from '../dominio/planos.js';
import { textoLimite } from '../dominio/planos.js';
import { DIAS_AVISO_VENCIMENTO, diasParaData, textoDeDias, mensagemDoPedido, ROTULOS_DO_TIPO } from '../dominio/pedidos-plano.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarDataBR } from '../dominio/datas.js';
import { normalizarWhatsappBR } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { REGRAS_PADRAO, LIMITE_ILIMITADO } from '../nucleo/constantes.js';
import { mostrarFalha, seloSituacao } from './_auxiliar-admin.js';

export default async function montar({ raiz, sessao, recarregar, ativo }) {
  mostrar(raiz, html`${cabecalho({ titulo: 'Meu plano', voltarPara: '#/administrativa' })}${esqueletos(3)}`);

  let planos;
  let regras;
  let pedidos = [];
  try {
    [planos, regras] = await Promise.all([listarPlanos(), lerRegras()]);
    // Os pedidos são um extra: se não carregarem, a tela continua funcionando.
    pedidos = await listarPedidosDaEmpresa(empresaId()).catch(() => []);
  } catch (erro) {
    if (ativo()) mostrarFalha(raiz, erro, recarregar);
    return;
  }
  if (!ativo()) return;
  regras = { ...REGRAS_PADRAO, ...(regras || {}) };

  const resumo = resumoDoPlano();
  const empresa = sessao.empresa;
  const disponiveis = planos.filter((p) => p.ativo !== false);
  const numeroVendas = regras.whatsappVendas ? normalizarWhatsappBR(regras.whatsappVendas) : null;
  const pagamentoDisponivel = Boolean(regras.chavePix || regras.instrucoesPagamento);
  const pedidoAberto = pedidos.find((p) => p.status === 'aberto') || null;
  const ultimo = pedidos[0] || null;
  const recusado = !pedidoAberto && ultimo?.status === 'recusado' ? ultimo : null;

  // Preço com o desconto de lançamento (se o dono ligou).
  const desconto = regras.descontoLancamentoAtivo === true ? Number(regras.descontoLancamentoPercentual) || 0 : 0;
  const precoFinal = (p) => Math.round((p.precoCentavos * (100 - desconto)) / 100);

  // Frase sobre validade / teste.
  let validade = '';
  let avisoVencimento = '';
  if (resumo.situacao === 'ativa') {
    validade = `Plano pago válido até ${formatarDataBR(empresa.planoAte)}`;
    const dias = diasParaData(empresa.planoAte);
    if (dias <= DIAS_AVISO_VENCIMENTO) avisoVencimento = `Seu plano ${resumo.plano.nome} vence ${textoDeDias(dias)} (${formatarDataBR(empresa.planoAte)}).`;
  } else if (resumo.situacao === 'teste') {
    const fim = fimDoTeste(empresa, sessao.regras);
    validade = `Teste grátis com tudo liberado até ${formatarDataBR(fim)}`;
    const dias = diasParaData(fim);
    if (dias <= DIAS_AVISO_VENCIMENTO) avisoVencimento = `Seu teste grátis termina ${textoDeDias(dias)} (${formatarDataBR(fim)}).`;
  } else if (resumo.situacao === 'vencida') validade = `Plano vencido em ${formatarDataBR(empresa.planoAte)}`;

  const limite = resumo.limite;
  const ilimitado = limite >= LIMITE_ILIMITADO;
  const percentual = ilimitado || limite === 0 ? 0 : Math.min(100, Math.round((resumo.usados / limite) * 100));

  /** Botão de WhatsApp para reenviar o aviso do pedido aberto (só se o dono cadastrou o número). */
  const linkDoPedido = pedidoAberto && numeroVendas ? linkWhatsapp(numeroVendas, mensagemDoPedido(pedidoAberto)) : null;

  /** Botão de cada plano pago: Renovar (plano atual) / Quero o plano / indisponível / pedido já enviado. */
  const botaoDoPlano = (p, atual) => {
    if (pedidoAberto) return botao({ texto: 'Pedido já enviado', desabilitado: true, variante: 'secundario', bloco: true });
    if (!pagamentoDisponivel) return botao({ texto: 'Pagamento ainda não disponível', desabilitado: true, variante: 'secundario', bloco: true });
    return botao({ texto: atual ? `Renovar plano ${p.nome}` : `Quero o plano ${p.nome}`, href: `#/plano/pedir/${p.id}`, variante: atual ? 'primario' : 'secundario', bloco: true });
  };

  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Meu plano', voltarPara: '#/administrativa' })}
    <div class="pilha">
      ${resumo.situacao === 'vencida' && aviso({ tom: 'amarelo', titulo: 'Plano vencido', texto: 'Você não pode cadastrar novos clientes até renovar. Seus dados continuam guardados.' })}
      ${avisoVencimento && !pedidoAberto && aviso({ tom: 'amarelo', texto: avisoVencimento })}
      ${pedidoAberto && html`
        <section class="cartao pilha pilha--pequena" data-bloco="pedido-aberto">
          ${aviso({ tom: 'amarelo', titulo: 'Aguardando confirmação', texto: `Pedido ${pedidoAberto.codigo} (${pedidoAberto.planoNome}, ${formatarReais(pedidoAberto.valorCentavos)}) enviado em ${formatarDataBR(pedidoAberto.criadoEm)}. Assim que o pagamento for conferido, o plano é ativado.` })}
          ${linkDoPedido && botao({ texto: 'Enviar de novo no WhatsApp', href: linkDoPedido, externo: true, variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true })}
          ${botao({ texto: 'Cancelar pedido', variante: 'perigo', acao: 'cancelar-pedido', bloco: true })}
          <p class="texto-pequeno texto-suave">Depois de cancelar, você pode escolher outro plano.</p>
        </section>`}
      ${recusado && aviso({ tom: 'vermelho', titulo: `Pedido ${recusado.codigo} recusado`, texto: `${recusado.motivo ? `Motivo: “${recusado.motivo}”. ` : ''}Fale com o suporte ou faça um novo pedido abaixo.` })}

      <section class="cartao pilha pilha--pequena" aria-label="Plano atual">
        <div class="linha linha--entre">
          <h2>${resumo.plano.nome}</h2>
          ${seloSituacao(resumo.situacao, rotuloSituacao(resumo.situacao))}
        </div>
        ${validade && html`<p class="texto-suave">${validade}</p>`}
        ${listaDeDados([
          ['Clientes', `${resumo.usados} de ${textoLimite(limite)}`],
          ['Financeiro completo', resumo.financeiroCompleto ? 'Liberado' : 'Não incluído'],
        ])}
        ${!ilimitado && html`<div class="barra-horizontal" role="img" aria-label="${percentual}% do limite de clientes usado">
          <div class="barra-horizontal__preenchimento" data-largura="${percentual}"></div></div>`}
        ${!resumo.podeCadastrar && resumo.motivoBloqueio === 'limite' && html`<p class="texto-erro">Você chegou ao limite de clientes do plano.</p>`}
      </section>

      <h2>Planos disponíveis</h2>
      ${desconto > 0 && aviso({ tom: 'verde', texto: `Desconto de lançamento: ${desconto}% em todos os planos pagos.` })}
      ${!pagamentoDisponivel && aviso({ tom: 'amarelo', texto: 'O pagamento ainda não foi configurado pelo dono do aplicativo. Fale com o suporte.' })}
      ${disponiveis.length === 0
        ? aviso({ texto: 'Nenhum plano foi cadastrado ainda.' })
        : disponiveis.map((p) => {
          const atual = p.id === empresa.planoId;
          const gratis = p.precoCentavos === 0;
          return html`
            <article class="cartao pilha pilha--pequena ${atual ? 'cartao--destaque' : ''}">
              <div class="linha linha--entre">
                <h3>${p.nome}</h3>
                ${atual && selo('Seu plano', 'azul')}
              </div>
              <div class="numero-medio">${gratis ? 'Grátis' : formatarReais(precoFinal(p))}${!gratis && html` <span class="texto-pequeno texto-suave">/mês</span>`}</div>
              ${!gratis && desconto > 0 && html`<p class="texto-pequeno texto-suave">Preço normal: ${formatarReais(p.precoCentavos)}</p>`}
              <ul class="lista-recursos">
                <li>${p.limiteClientes >= LIMITE_ILIMITADO ? 'Clientes sem limite' : `Até ${p.limiteClientes} clientes`}</li>
                <li>${p.financeiroCompleto ? 'Financeiro completo (gráficos e por tipo)' : 'Financeiro: só o resumo do dia'}</li>
                <li>Backup e equipe inclusos</li>
              </ul>
              ${p.descricao && html`<p class="texto-pequeno texto-suave">${p.descricao}</p>`}
              ${!gratis && botaoDoPlano(p, atual && resumo.situacao !== 'teste')}
            </article>`;
        })}
      ${pedidos.length > 0 && !pedidoAberto && !recusado && ultimo.status === 'ativado' && html`<p class="texto-pequeno texto-suave">Último pedido: ${ultimo.codigo} (${ROTULOS_DO_TIPO[ultimo.tipo] || ''}) ativado em ${formatarDataBR(ultimo.decididoEm || ultimo.criadoEm)}.</p>`}
    </div>`);

  aoClicar(raiz, {
    'cancelar-pedido': async (el) => {
      if (!pedidoAberto) return;
      const sim = await confirmar({ titulo: 'Cancelar o pedido?', mensagem: `O pedido ${pedidoAberto.codigo} será cancelado. Se você já pagou, avise o suporte antes.`, confirmar: 'Cancelar pedido', cancelar: 'Voltar', perigo: true });
      if (!sim) return;
      await comCarregando(el, async () => {
        try {
          await cancelarPedido(pedidoAberto.id);
          toast('Pedido cancelado.', 'sucesso');
          recarregar();
        } catch (erro) { mostrarErro(erro); }
      });
    },
  });
}
