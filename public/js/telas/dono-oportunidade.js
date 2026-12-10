// =============================================================================
// TELA: Painel do dono — uma oportunidade (#/dono/oportunidades/ID) — Pacote 54
// =============================================================================
// Mostra o pedido, o contato completo do cliente (só o dono vê) e, para cada prestador escolhido, a 1ª mensagem de
// WhatsApp (dados parciais + Pix) com o estado "preparada" ou "enviada". Nas reservas: confirmar/devolver (com quem
// decidiu e quando) e, depois de confirmado, os dados completos e o cartão de contato do cliente (Pacote 58). O dono pode cancelar a oportunidade.
// =============================================================================
import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { lerOportunidade, lerContato, cancelarOportunidade, lerEnvios, registrarEnvio } from '../servicos/oportunidades.js';
import { lerRegras } from '../servicos/planos.js';
import { sessao } from '../nucleo/sessao.js';
import { compartilharArquivo } from '../nucleo/compartilhar.js';
import { listarPrestadores } from '../servicos/prestadores.js';
import { listarReservasDaOportunidade, confirmarReserva, devolverReserva } from '../servicos/reservas.js';
import { ROTULOS_RESERVA, TONS_RESERVA, pagouForaDoPrazo } from '../dominio/reservas.js';
import { ROTULOS_STATUS, TONS_STATUS, ROTULOS_ENVIO, TONS_ENVIO, TIPOS_ATENDIMENTO, localDaOportunidade, linkDaOportunidade, mensagemParcial, mensagemCompleta, cartaoDoCliente, dadosPix, situacaoDaOportunidade, vagasDaOportunidade, textoAparelhos } from '../dominio/oportunidades.js';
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
  const nomePrestador = (empresaId) => porId.get(empresaId)?.nome || reservas.find((r) => r.empresaId === empresaId)?.empresaNome || 'prestador';
  const textoPrimeira = (p) => mensagemParcial({ prestadorNome: p.nome, oportunidade: o, clienteNome: contato.nome, clienteWhatsapp: contato.whatsapp, pix, link });

  const passoDeEnvio = ({ titulo, sub, estado = 'nenhuma', abrir, textoAbrir, enviada, empresaId, icone }) => html`
    <div class="pilha pilha--pequena" data-passo="${abrir}">
      <div class="linha linha--entre"><div class="pilha pilha--pequena"><span>${titulo}</span><span class="texto-pequeno texto-suave">${sub}</span></div>${selo(ROTULOS_ENVIO[estado || 'nenhuma'], TONS_ENVIO[estado || 'nenhuma'])}</div>
      ${estado !== 'enviada' && html`<div class="linha-campos">
        ${botao({ texto: textoAbrir, acao: abrir, dados: { id: empresaId }, variante: 'whatsapp', iconeNome: icone })}
        ${botao({ texto: 'Marcar enviado', acao: enviada, dados: { id: empresaId }, variante: 'secundario' })}</div>`}
    </div>`;

  mostrar(raiz, html`
    ${cabecalho({ titulo: o.servico, voltarPara: volta })}
    <div class="pilha">
      ${situacao === 'cancelada' && aviso({ tom: 'amarelo', texto: 'Oportunidade cancelada. Os prestadores não a veem mais como aberta.' })}
      ${situacao === 'expirada' && aviso({ tom: 'amarelo', texto: 'O prazo desta oportunidade acabou. Nenhum prestador novo consegue reservar.' })}
      ${situacao === 'esgotada' && aviso({ tom: 'verde', texto: 'Todas as vagas foram preenchidas.' })}
      <section class="cartao pilha pilha--pequena">
        <div class="linha linha--entre"><h2>${o.servico}</h2>${selo(ROTULOS_STATUS[situacao], TONS_STATUS[situacao] || '')}</div>
        ${listaDeDados([
          ['Local', localDaOportunidade(o)],
          ['Atendimento', `${TIPOS_ATENDIMENTO[o.tipoAtendimento] || 'Residencial'} · ${textoAparelhos(o.aparelhos || 1)}`],
          ['Vagas', `${o.vagasPreenchidas || 0} de ${vagasDaOportunidade(o)} preenchidas`],
          ...(o.expiraEm ? [['Expira em', formatarDataHoraBR(o.expiraEm)]] : []),
          ['Valor da indicação', formatarReais(o.valorCentavos)],
          ...(o.resumo ? [['Resumo', o.resumo]] : []),
          ['Código', o.id],
        ])}
      </section>
      <section class="cartao pilha pilha--pequena">
        <h3>Cliente (só você vê)</h3>
        ${contato ? listaDeDados([['Nome', contato.nome], ['WhatsApp', formatarTelefone(contato.whatsapp)], ...(contato.rua ? [['Endereço', `${contato.rua}, ${contato.numero}${contato.complemento ? ` — ${contato.complemento}` : ''}`]] : []), ...(contato.referencia ? [['Referência', contato.referencia]] : []), ...(contato.observacoes ? [['Observações', contato.observacoes]] : []), ...(contato.consentimento ? [['Autorização', 'O cliente autorizou compartilhar']] : [])]) : html`<p class="texto-suave">Contato indisponível.</p>`}
      </section>
      <section class="cartao pilha pilha--pequena">
        <h3>Prestadores escolhidos (${o.destinatarios.length})</h3>
        ${o.destinatarios.map((eid) => {
          const p = porId.get(eid);
          if (!p) return html`<p class="texto-suave">Prestador removido (${eid})</p>`;
          const e = envios[eid] || { primeira: 'nenhuma', segunda: 'nenhuma' };
          return html`<div class="pilha pilha--pequena" data-prestador="${eid}">
            <div class="linha linha--entre"><strong>${p.nome}</strong>${selo(ROTULOS_ENVIO[e.primeira], TONS_ENVIO[e.primeira])}</div>
            ${aberta && contato && e.primeira !== 'enviada' && html`<div class="linha-campos">
              ${botao({ texto: 'Abrir WhatsApp', acao: 'abrir-primeira', dados: { id: eid }, variante: 'whatsapp', iconeNome: 'whatsapp' })}
              ${botao({ texto: 'Marcar enviado', acao: 'enviada-primeira', dados: { id: eid }, variante: 'secundario' })}</div>`}
          </div>`;
        })}
        <p class="texto-pequeno texto-suave">O app só marca "enviada" quando você confirma. Abrir o WhatsApp não prova o envio.</p>
      </section>
      <section class="cartao pilha pilha--pequena" data-bloco="reservas">
        <h3>Reservas e pagamentos</h3>
        ${reservas.length === 0 ? html`<p class="texto-suave">Nenhum prestador reservou ainda.</p>` : reservas.map((r) => html`
          <div class="pilha pilha--pequena" data-reserva="${r.id}">
            <div class="linha linha--entre"><strong>${r.empresaNome}</strong>${selo(ROTULOS_RESERVA[r.status] || r.status, TONS_RESERVA[r.status] || '')}</div>
            <span class="texto-pequeno texto-suave">Código ${r.id} · ${formatarReais(r.valorCentavos)}${pagouForaDoPrazo(r) ? ' · pagou fora do prazo' : ''}</span>
            ${r.decididoPorNome && html`<span class="texto-pequeno texto-suave" data-decisao>${r.status === 'confirmado' ? 'Confirmado' : 'Devolvido'} por ${r.decididoPorNome}${r.decididoEm ? ` em ${formatarDataHoraBR(r.decididoEm)}` : ''}</span>`}
            ${r.status === 'confirmado' && contato && html`
              <strong>Enviar ao prestador</strong>
              ${passoDeEnvio({ titulo: '1. Dados completos', sub: 'Texto com nome, telefone e endereço', estado: (envios[r.empresaId] || {}).segunda, abrir: 'abrir-segunda', textoAbrir: 'Abrir WhatsApp', enviada: 'enviada-segunda', empresaId: r.empresaId, icone: 'whatsapp' })}
              ${passoDeEnvio({ titulo: '2. Contato do cliente', sub: 'Cartão com o botão "Conversar"', estado: (envios[r.empresaId] || {}).contato, abrir: 'compartilhar-contato', textoAbrir: 'Compartilhar contato', enviada: 'enviada-contato', empresaId: r.empresaId, icone: 'whatsapp' })}`}
            ${(r.status === 'informado' || r.status === 'reservada') && html`
              ${botao({ texto: 'Confirmar pagamento e liberar contato', acao: 'confirmar', dados: { id: r.id }, bloco: true })}
              ${botao({ texto: 'Devolver / não confirmar', variante: 'secundario', acao: 'devolver', dados: { id: r.id }, bloco: true })}`}
          </div>`)}
      </section>
      ${situacao !== 'cancelada' && botao({ texto: 'Cancelar oportunidade', variante: 'perigo', acao: 'cancelar', bloco: true })}
    </div>`);

  const abrirMensagem = async (empresaId, qual, texto) => {
    const p = porId.get(empresaId);
    const numero = p?.whatsapp || '';
    window.open(linkWhatsapp(numero, texto), '_blank', 'noopener');
    try { await registrarEnvio(o.id, empresaId, qual, 'preparada'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
  };
  const marcarEnviada = async (el, empresaId, qual) => {
    await comCarregando(el, async () => {
      try { await registrarEnvio(o.id, empresaId, qual, 'enviada'); toast('Marcado como enviado.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
    });
  };

  aoClicar(raiz, {
    'abrir-primeira': (el) => abrirMensagem(el.dataset.id, 'primeira', textoPrimeira(porId.get(el.dataset.id))),
    'enviada-primeira': (el) => marcarEnviada(el, el.dataset.id, 'primeira'),
    'abrir-segunda': (el) => abrirMensagem(el.dataset.id, 'segunda', mensagemCompleta({ prestadorNome: nomePrestador(el.dataset.id), oportunidade: o, contato })),
    'enviada-segunda': (el) => marcarEnviada(el, el.dataset.id, 'segunda'),
    'compartilhar-contato': async (el) => {
      const cartao = cartaoDoCliente({ contato, oportunidade: o });
      let resultado;
      try { resultado = await compartilharArquivo({ texto: cartao.texto, nomeArquivo: cartao.nomeArquivo, titulo: contato.nome }); } catch (erro) { mostrarErro(erro); return; }
      if (resultado === 'cancelado') return;
      if (resultado === 'baixado') toast('Contato baixado. Abra o arquivo e envie pelo WhatsApp em Anexar → Contato.', 'sucesso');
      try { await registrarEnvio(o.id, el.dataset.id, 'contato', 'preparada'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
    },
    'enviada-contato': (el) => marcarEnviada(el, el.dataset.id, 'contato'),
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
