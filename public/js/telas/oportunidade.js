// =============================================================================
// TELA: Oportunidade para o prestador (#/o/CÓDIGO) — só administrador — Pacotes 54 e 55
// =============================================================================
// Mostra serviço, local, resumo e valor. Para ver o cliente: Reservar (tempo limitado) -> pagar a indicação por Pix com
// o código MT-xxxxxx -> "Já paguei" -> o dono confere e confirma -> aparece o contato do cliente.
// =============================================================================
import { html, mostrar, aoClicar, comCarregando, toast, mostrarErro, copiarTexto, confirmar } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { empresaId } from '../nucleo/sessao.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { lerOportunidade, lerContato } from '../servicos/oportunidades.js';
import { lerVaga, listarMinhasReservas, reservarOportunidade, informarPagamento } from '../servicos/reservas.js';
import { lerRegras } from '../servicos/planos.js';
import { equipamentoDaOportunidade, ACESSOS, ROTULOS_STATUS, TONS_STATUS, rotuloDoTipo, localDaOportunidade, situacaoDaOportunidade, vagasDaOportunidade, textoAparelhos, dadosPix } from '../dominio/oportunidades.js';
import { formatarDataHoraBR } from '../dominio/datas.js';
import { estadoDoPrestador, minutosDaReserva, tempoRestante, mensagemParaCliente, pagouForaDoPrazo } from '../dominio/reservas.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';

export default async function montar(ctx) {
  const { raiz, params, sessao } = ctx;
  const volta = '#/prestadores';
  mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidade', voltarPara: volta })}${esqueletos(2)}`);
  let o;
  try { o = await lerOportunidade(params.id); } catch (erro) {
    // Sem permissão = oportunidade que não é desta empresa (ou não existe): mesma mensagem, sem revelar.
    if (erro?.code === 'permission-denied') o = null; else { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  }
  if (!ctx.ativo()) return;
  if (!o || !o.destinatarios?.includes(empresaId())) {
    mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidade', voltarPara: volta })}${estadoVazio({ icone: 'info', titulo: 'Oportunidade não encontrada', texto: 'Ela não existe ou não foi enviada para a sua empresa.', acao: botao({ texto: 'Ver minhas oportunidades', href: volta }) })}`);
    return;
  }

  let vaga; let minhas; let regras; let contato = null;
  try {
    [vaga, minhas, regras] = await Promise.all([lerVaga(o.id), listarMinhasReservas(empresaId(), o.id), lerRegras()]);
    if (minhas.some((r) => r.status === 'confirmado')) contato = await lerContato(o.id);
  } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;

  const estado = estadoDoPrestador({ oportunidade: o, vaga, minhas, empresaId: empresaId() });
  const r = estado.reserva;
  const minutos = minutosDaReserva(regras);
  const pix = dadosPix(regras);
  const chavePix = pix.chave;
  const situacao = situacaoDaOportunidade(o);
  const empresaNome = sessao.empresa?.nome || 'minha empresa';

  const dados = html`
    <section class="cartao pilha pilha--pequena">
      <div class="linha">${selo(ROTULOS_STATUS[situacao], TONS_STATUS[situacao] || '')}</div>
      ${listaDeDados([
        // o título já traz o equipamento nos que não são ar condicionado ("Geladeira · Carga de gás"); a linha só aparece quando falta
        ...(equipamentoDaOportunidade(o) && !String(o.servico).startsWith(equipamentoDaOportunidade(o)) ? [['Equipamento', equipamentoDaOportunidade(o)]] : []),
        ['Local', localDaOportunidade(o)],
        ['Atendimento', `${rotuloDoTipo(o.tipoAtendimento)} · ${textoAparelhos(o.aparelhos || 1)}`],
        ...(o.acesso && ACESSOS[o.acesso] ? [['Dificuldade de acesso', ACESSOS[o.acesso]]] : []),
        ...(o.resumo ? [['Descrição', o.resumo]] : []),
        ['Valor da indicação', formatarReais(o.valorCentavos)],
        ...(vagasDaOportunidade(o) > 1 ? [['Vagas', `${vagasDaOportunidade(o) - (o.vagasPreenchidas || 0)} de ${vagasDaOportunidade(o)} livres`]] : []),
        ...(o.expiraEm ? [['Vale até', formatarDataHoraBR(o.expiraEm)]] : []),
      ], { empilhada: true })}
    </section>`;

  const pagamento = (r) => html`
    <section class="cartao pilha pilha--pequena" data-bloco="pagamento-indicacao">
      <div class="texto-suave">Código do pagamento</div>
      <div class="numero-medio" data-codigo>${r.id}</div>
      <div class="texto-suave">Pague ${formatarReais(o.valorCentavos)} por Pix${chavePix ? ' para a chave:' : ':'}</div>
      ${chavePix && html`<div class="mensagem-previa" data-chave-pix>${chavePix}</div>
        ${(pix.tipoRotulo || pix.titular || pix.instituicao) && listaDeDados([...(pix.tipoRotulo ? [['Tipo da chave', pix.tipoRotulo]] : []), ...(pix.titular ? [['Titular', pix.titular]] : []), ...(pix.instituicao ? [['Instituição', pix.instituicao]] : [])])}
        ${botao({ texto: 'Copiar chave Pix', variante: 'secundario', acao: 'copiar-pix', bloco: true })}`}
      <p class="texto-pequeno texto-suave">Escreva o código <strong>${r.id}</strong> na mensagem do Pix. O dono confere o pagamento no banco e libera o contato do cliente.</p>
    </section>`;

  let corpo;
  if (estado.tipo === 'confirmado') {
    corpo = html`
      <section class="cartao pilha pilha--pequena" data-bloco="contato-cliente">
        <h3>Cliente</h3>
        ${listaDeDados([['Nome', contato?.nome || '—'], ['WhatsApp', contato ? formatarTelefone(contato.whatsapp) : '—']], { empilhada: true })}
        ${contato && botao({ texto: 'Abrir WhatsApp', href: linkWhatsapp(contato.whatsapp, mensagemParaCliente({ clienteNome: contato.nome, empresaNome, servico: o.servico })), externo: true, variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true })}
      </section>`;
  } else if (estado.tipo === 'vencida') {
    corpo = aviso({ tom: 'amarelo', titulo: 'O prazo desta oportunidade acabou', texto: 'Ela não aceita mais reservas. Se você já pagou e informou, o dono decide.' });
  } else if (estado.tipo === 'esgotada') {
    corpo = aviso({ tom: 'amarelo', titulo: 'Vagas preenchidas', texto: 'Outros prestadores já confirmaram o pagamento. Se você pagou, fale com o dono para a devolução.' });
  } else if (estado.tipo === 'cancelada') {
    corpo = aviso({ tom: 'amarelo', texto: 'Esta oportunidade foi cancelada.' });
  } else if (estado.tipo === 'informado') {
    corpo = html`${aviso({ tom: 'amarelo', titulo: 'Pagamento informado', texto: `Código ${r.id}. O dono vai conferir o Pix e liberar o contato do cliente. Volte aqui depois.` })}${pagouForaDoPrazo(r) ? aviso({ tom: 'amarelo', texto: 'Você avisou depois de a reserva acabar. O dono decide se libera o contato ou devolve o valor.' }) : ''}`;
  } else if (estado.tipo === 'ativa') {
    corpo = html`
      ${aviso({ tom: 'verde', titulo: 'Oportunidade reservada para você', texto: html`Falta <strong data-contagem>${tempoRestante(r.expiraEm)}</strong> para pagar. Depois disso outro prestador pode reservar.` })}
      ${chavePix || regras?.instrucoesPagamento ? pagamento(r) : aviso({ tom: 'amarelo', titulo: 'Pagamento ainda não disponível', texto: 'O dono do aplicativo ainda não informou a chave Pix. Fale com ele.' })}
      ${botao({ texto: 'Já paguei', acao: 'ja-paguei', bloco: true })}`;
  } else if (estado.tipo === 'expirada') {
    corpo = html`
      ${aviso({ tom: 'amarelo', titulo: 'O tempo da reserva acabou', texto: 'Se você já pagou, toque em "Já paguei": o dono confere. Se não pagou, reserve de novo.' })}
      ${botao({ texto: 'Já paguei', acao: 'ja-paguei', bloco: true })}
      ${botao({ texto: 'Reservar de novo', variante: 'secundario', acao: 'reservar', bloco: true })}`;
  } else if (estado.tipo === 'ocupada') {
    corpo = html`${aviso({ tom: 'amarelo', titulo: 'Outro prestador está com esta oportunidade', texto: 'Se a reserva dele acabar sem pagamento, ela volta a ficar livre. Abra de novo daqui a pouco.' })}
      `;
  } else {
    corpo = html`
      ${r?.status === 'devolvido' && aviso({ tom: 'amarelo', texto: 'O dono não confirmou o seu pagamento anterior. Se tiver dúvida, fale com ele.' })}
      <p class="texto-suave">O contato do cliente aparece depois do pagamento da indicação. Ao reservar, ela fica só sua por <strong>${minutos} minutos</strong>.</p>
      ${botao({ texto: `Reservar por ${minutos} minutos`, acao: 'reservar', bloco: true })}`;
  }

  mostrar(raiz, html`${cabecalho({ titulo: o.servico, voltarPara: volta })}<div class="pilha">${dados}${corpo}</div>`);

  // Contagem regressiva: ao chegar a zero, a tela se refaz.
  const contagem = raiz.querySelector('[data-contagem]');
  if (contagem && r) {
    const timer = setInterval(() => {
      if (!ctx.ativo() || !raiz.contains(contagem)) { clearInterval(timer); return; }
      contagem.textContent = tempoRestante(r.expiraEm);
      if (new Date() >= new Date(r.expiraEm?.getTime?.() ?? r.expiraEm)) { clearInterval(timer); ctx.recarregar(); }
    }, 1000);
  }

  aoClicar(raiz, {
    reservar: (el) => comCarregando(el, async () => {
      try {
        await reservarOportunidade({ oportunidade: o, empresaId: empresaId(), empresaNome, minutos });
        toast('Oportunidade reservada.', 'sucesso');
        ctx.recarregar();
      } catch (erro) { mostrarErro(erro); ctx.recarregar(); }
    }),
    'copiar-pix': async () => {
      const ok = await copiarTexto(chavePix);
      toast(ok ? 'Chave Pix copiada.' : 'Não foi possível copiar. Selecione e copie a chave.', ok ? 'sucesso' : 'erro');
    },
    'ja-paguei': async (el) => {
      const sim = await confirmar({ titulo: 'Você já pagou?', mensagem: `Só confirme depois de fazer o Pix de ${formatarReais(o.valorCentavos)} com o código ${r.id}. O dono vai conferir no banco.`, confirmar: 'Sim, já paguei', cancelar: 'Voltar' });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await informarPagamento(r); toast('Pagamento informado. Aguarde a confirmação.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
  });
}
