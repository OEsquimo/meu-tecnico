// =============================================================================
// TELA: Painel do dono — uma oportunidade (#/dono/oportunidades/ID) — Pacote 54
// =============================================================================
// Mostra o pedido, o contato completo do cliente (só o dono vê) e, para cada prestador escolhido, a 1ª mensagem de
// WhatsApp (dados parciais + Pix), "Enviada" ou "Não enviada". Nas reservas: confirmar/devolver (com quem decidiu e
// quando) e, depois de confirmado, UM botão: enviar o contato do cliente pelo WhatsApp do prestador (Pacotes 58 a 60). Prestador
// sem login: o dono registra o pagamento por aqui. O dono pode cancelar a oportunidade.
// =============================================================================
import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { minutosDaReserva } from '../dominio/reservas.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { lerOportunidade, lerContato, cancelarOportunidade, lerEnvios, registrarEnvio } from '../servicos/oportunidades.js';
import { lerRegras } from '../servicos/planos.js';
import { sessao } from '../nucleo/sessao.js';
import { listarPrestadores } from '../servicos/prestadores.js';
import { listarReservasDaOportunidade, confirmarReserva, devolverReserva, registrarPagamentoExterno } from '../servicos/reservas.js';
import { ROTULOS_RESERVA, TONS_RESERVA, pagouForaDoPrazo } from '../dominio/reservas.js';
import { equipamentoDaOportunidade, ACESSOS, ROTULOS_STATUS, TONS_STATUS, ROTULOS_ENVIO, TONS_ENVIO, rotuloDoTipo, localDaOportunidade, linkDaOportunidade, mensagemParcial, mensagemContato, dadosPix, situacaoDaOportunidade, vagasDaOportunidade, vagasRestantes, textoAparelhos } from '../dominio/oportunidades.js';
import { formatarDataHoraBR } from '../dominio/datas.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  const volta = '#/dono/oportunidades';
  mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidade', voltarPara: volta })}${esqueletos(3)}`);
  let o, contato, prestadores, reservas, envios, regras;
  try {
    o = await lerOportunidade(params.id);
    if (o) [contato, prestadores, reservas, envios, regras] = await Promise.all([lerContato(params.id), listarPrestadores(), listarReservasDaOportunidade(params.id), lerEnvios(params.id), lerRegras().catch(() => null)]);
  } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  if (!o) {
    mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidade', voltarPara: volta })}${estadoVazio({ icone: 'info', titulo: 'Oportunidade não encontrada', acao: botao({ texto: 'Voltar à lista', href: volta }) })}`);
    return;
  }
  const base = location.origin + location.pathname;
  const link = linkDaOportunidade(base, o.id);
  const porId = new Map(prestadores.map((p) => [p.id, p]));
  const situacao = situacaoDaOportunidade(o);
  const aberta = situacao === 'aberta';
  const pix = dadosPix(regras);
  const quem = () => ({ uid: sessao.usuario?.uid, nome: sessao.vinculo?.nome || sessao.usuario?.email || 'Dono' });
  // prestador sem login não tem como abrir o link: a mensagem pede só o "PAGUEI"
  const textoPrimeira = (p) => mensagemParcial({ prestadorNome: p.nome, oportunidade: o, clienteNome: contato.nome, clienteWhatsapp: contato.whatsapp, pix, minutos: minutosDaReserva(regras), link: p.externo === true ? '' : link });

  // Um botão por passo: tocar já marca "Enviada"; depois ele vira "Enviar de novo" (Pacote 59).
  const passoDeEnvio = ({ titulo, sub, estado, acao, textoAbrir, empresaId }) => {
    const enviada = estado === 'enviada';
    return html`
    <div class="pilha pilha--pequena" data-passo="${acao}">
      <div class="linha linha--entre"><div class="pilha pilha--pequena"><span>${titulo}</span><span class="texto-pequeno texto-suave">${sub}</span></div>${selo(ROTULOS_ENVIO[estado || 'nenhuma'], TONS_ENVIO[estado || 'nenhuma'])}</div>
      ${botao({ texto: enviada ? 'Enviar de novo' : textoAbrir, acao, dados: { id: empresaId }, variante: enviada ? 'secundario' : 'whatsapp', iconeNome: enviada ? undefined : 'whatsapp' })}
    </div>`;
  };

  const temPagamentoConfirmado = (empresaId) => reservas.some((r) => r.empresaId === empresaId && r.status === 'confirmado');

  mostrar(raiz, html`
    ${cabecalho({ titulo: o.servico, voltarPara: volta })}
    <div class="pilha">
      ${situacao === 'cancelada' && aviso({ tom: 'amarelo', texto: 'Oportunidade cancelada. Os prestadores não a veem mais como aberta.' })}
      ${situacao === 'expirada' && aviso({ tom: 'amarelo', texto: 'O prazo desta oportunidade acabou. Nenhum prestador novo consegue reservar.' })}
      ${situacao === 'esgotada' && aviso({ tom: 'verde', texto: 'Todas as vagas foram preenchidas.' })}
      <section class="cartao pilha pilha--pequena">
        <div class="linha">${selo(ROTULOS_STATUS[situacao], TONS_STATUS[situacao] || '')}</div>
        ${listaDeDados([
          // o título já traz o equipamento nos que não são ar condicionado ("Geladeira · Carga de gás"); a linha só aparece quando falta
          ...(equipamentoDaOportunidade(o) && !String(o.servico).startsWith(equipamentoDaOportunidade(o)) ? [['Equipamento', equipamentoDaOportunidade(o)]] : []),
          ['Local', localDaOportunidade(o)],
          ['Atendimento', `${rotuloDoTipo(o.tipoAtendimento)} · ${textoAparelhos(o.aparelhos || 1)}`],
          ...(o.acesso && ACESSOS[o.acesso] ? [['Dificuldade de acesso', ACESSOS[o.acesso]]] : []),
          ['Vagas', `${o.vagasPreenchidas || 0} de ${vagasDaOportunidade(o)} preenchidas`],
          ...(o.expiraEm ? [['Expira em', formatarDataHoraBR(o.expiraEm)]] : []),
          ['Valor da indicação', formatarReais(o.valorCentavos)],
          ...(o.resumo ? [['Resumo', o.resumo]] : []),
          ['Código', o.id],
        ], { empilhada: true })}
      </section>
      <section class="cartao pilha pilha--pequena">
        <h3>Cliente (só você vê)</h3>
        ${contato ? listaDeDados([['Nome', contato.nome], ['WhatsApp', formatarTelefone(contato.whatsapp)], ...(contato.rua ? [['Endereço', `${contato.rua}, ${contato.numero}${contato.complemento ? ` — ${contato.complemento}` : ''}`]] : []), ...(contato.referencia ? [['Referência', contato.referencia]] : []), ...(contato.observacoes ? [['Observações', contato.observacoes]] : []), ...(contato.consentimento ? [['Autorização', 'O cliente autorizou compartilhar']] : [])], { empilhada: true }) : html`<p class="texto-suave">Contato indisponível.</p>`}
      </section>
      <section class="cartao pilha pilha--pequena">
        <h3>Prestadores escolhidos (${o.destinatarios.length})</h3>
        ${o.destinatarios.map((eid) => {
          const p = porId.get(eid);
          if (!p) return html`<p class="texto-suave">Prestador excluído${reservas.find((r) => r.empresaId === eid)?.empresaNome ? ` (${reservas.find((r) => r.empresaId === eid).empresaNome})` : ''}</p>`;
          const e = envios[eid] || { primeira: 'nenhuma', contato: 'nenhuma' };
          const semLogin = p.externo === true;
          return html`<div class="pilha pilha--pequena" data-prestador="${eid}">
            <div class="linha linha--entre"><strong>${p.nome}</strong>${semLogin && html`<span class="texto-pequeno texto-suave">só WhatsApp</span>`}</div>
            ${aberta && contato ? passoDeEnvio({ titulo: '1ª mensagem', sub: 'Dados parciais e Pix', estado: e.primeira, acao: 'abrir-primeira', textoAbrir: 'Abrir WhatsApp', empresaId: eid }) : selo(ROTULOS_ENVIO[e.primeira || 'nenhuma'], TONS_ENVIO[e.primeira || 'nenhuma'])}
            ${semLogin && aberta && vagasRestantes(o) > 0 && !temPagamentoConfirmado(eid) && botao({ texto: 'Registrar pagamento recebido', acao: 'registrar-pagamento', dados: { id: eid }, variante: 'secundario', bloco: true })}
          </div>`;
        })}
      </section>
      <section class="cartao pilha pilha--pequena" data-bloco="reservas">
        <h3>Reservas e pagamentos</h3>
        ${reservas.length === 0 ? html`<p class="texto-suave">Nenhum prestador reservou ainda.</p>` : reservas.map((r) => html`
          <div class="pilha pilha--pequena" data-reserva="${r.id}">
            <div class="linha linha--entre"><strong>${r.empresaNome}</strong>${selo(ROTULOS_RESERVA[r.status] || r.status, TONS_RESERVA[r.status] || '')}</div>
            <span class="texto-pequeno texto-suave">Código ${r.id} · ${formatarReais(r.valorCentavos)}${pagouForaDoPrazo(r) ? ' · pagou fora do prazo' : ''}</span>
            ${r.decididoPorNome && html`<span class="texto-pequeno texto-suave" data-decisao>${r.status === 'confirmado' ? 'Confirmado' : 'Devolvido'} por ${r.decididoPorNome}${r.decididoEm ? ` em ${formatarDataHoraBR(r.decididoEm)}` : ''}</span>`}
            ${r.status === 'confirmado' && contato && passoDeEnvio({ titulo: 'Contato do cliente', sub: 'Nome e link para conversar', estado: (envios[r.empresaId] || {}).contato, acao: 'enviar-contato', textoAbrir: 'Enviar contato do cliente', empresaId: r.empresaId })}
            ${(r.status === 'informado' || r.status === 'reservada') && html`
              ${botao({ texto: 'Confirmar pagamento e liberar contato', acao: 'confirmar', dados: { id: r.id }, bloco: true })}
              ${botao({ texto: 'Devolver / não confirmar', variante: 'secundario', acao: 'devolver', dados: { id: r.id }, bloco: true })}`}
          </div>`)}
      </section>
      ${situacao !== 'cancelada' && botao({ texto: 'Cancelar oportunidade', variante: 'perigo', acao: 'cancelar', bloco: true })}
    </div>`);

  // Abrir o WhatsApp já marca "Enviada": o app não tem como saber se você desistiu, por isso existe "Enviar de novo".
  const abrirMensagem = async (empresaId, qual, texto) => {
    const p = porId.get(empresaId);
    const numero = p?.whatsapp || '';
    window.open(linkWhatsapp(numero, texto), '_blank', 'noopener');
    try { await registrarEnvio(o.id, empresaId, qual, 'enviada'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
  };

  aoClicar(raiz, {
    'abrir-primeira': (el) => abrirMensagem(el.dataset.id, 'primeira', textoPrimeira(porId.get(el.dataset.id))),
    'enviar-contato': (el) => abrirMensagem(el.dataset.id, 'contato', mensagemContato({ prestadorNome: porId.get(el.dataset.id).nome, contato })),
    'registrar-pagamento': async (el) => {
      const p = porId.get(el.dataset.id);
      const sim = await confirmar({ titulo: 'O Pix já caiu na sua conta?', mensagem: `Confira no seu banco o Pix de ${formatarReais(o.valorCentavos)} de ${p.nome}. Ao registrar, o contato do cliente fica liberado para você enviar a ele.`, confirmar: 'Sim, registrar', cancelar: 'Voltar' });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await registrarPagamentoExterno(o, p, quem()); toast('Pagamento registrado. Agora envie o contato do cliente.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
    confirmar: async (el) => {
      const r = reservas.find((x) => x.id === el.dataset.id);
      const sim = await confirmar({ titulo: 'Confirmar o pagamento?', mensagem: `Confira no seu banco o Pix de ${formatarReais(r.valorCentavos)} com o código ${r.id}. Ao confirmar, ${r.empresaNome} vê o contato do cliente.`, confirmar: 'Sim, confirmar', cancelar: 'Voltar' });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await confirmarReserva(r, quem()); toast('Pagamento confirmado. Contato liberado.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
    devolver: async (el) => {
      const r = reservas.find((x) => x.id === el.dataset.id);
      const sim = await confirmar({ titulo: 'Devolver este pagamento?', mensagem: `O contato do cliente não será liberado para ${r.empresaNome}. Se ele já pagou, devolva o Pix por fora do app.`, confirmar: 'Sim, devolver', cancelar: 'Voltar', perigo: true });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await devolverReserva(r, quem()); toast('Reserva devolvida.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
    cancelar: async (el) => {
      const sim = await confirmar({ titulo: 'Cancelar esta oportunidade?', mensagem: 'Ela deixa de aparecer como aberta para os prestadores.', confirmar: 'Sim, cancelar', cancelar: 'Voltar', perigo: true });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await cancelarOportunidade(o.id); toast('Oportunidade cancelada.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
  });
}
