// =============================================================================
// TELA: Painel do dono — uma oportunidade (#/dono/oportunidades/ID) — Pacote 54
// =============================================================================
// Mostra o pedido, o contato do cliente (só o dono vê) e, para cada prestador escolhido, o botão de enviar o link
// curto pelo WhatsApp. O dono pode cancelar a oportunidade.
// =============================================================================
import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { lerOportunidade, lerContato, cancelarOportunidade } from '../servicos/oportunidades.js';
import { listarPrestadores } from '../servicos/prestadores.js';
import { listarReservasDaOportunidade, confirmarReserva, devolverReserva } from '../servicos/reservas.js';
import { ROTULOS_RESERVA, TONS_RESERVA, pagouForaDoPrazo } from '../dominio/reservas.js';
import { ROTULOS_STATUS, TONS_STATUS, localDaOportunidade, linkDaOportunidade, mensagemDaOportunidade } from '../dominio/oportunidades.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  const volta = '#/dono/oportunidades';
  mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidade', voltarPara: volta })}${esqueletos(3)}`);
  let o, contato, prestadores, reservas;
  try {
    o = await lerOportunidade(params.id);
    if (o) [contato, prestadores, reservas] = await Promise.all([lerContato(params.id), listarPrestadores(), listarReservasDaOportunidade(params.id)]);
  } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  if (!o) {
    mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidade', voltarPara: volta })}${estadoVazio({ icone: 'info', titulo: 'Oportunidade não encontrada', acao: botao({ texto: 'Voltar à lista', href: volta }) })}`);
    return;
  }
  const base = location.origin + location.pathname;
  const link = linkDaOportunidade(base, o.id);
  const porId = new Map(prestadores.map((p) => [p.id, p]));
  const aberta = o.status === 'aberta';

  mostrar(raiz, html`
    ${cabecalho({ titulo: o.servico, voltarPara: volta })}
    <div class="pilha">
      ${!aberta && aviso({ tom: 'amarelo', texto: 'Oportunidade cancelada. Os prestadores não a veem mais como aberta.' })}
      <section class="cartao pilha pilha--pequena">
        <div class="linha linha--entre"><h2>${o.servico}</h2>${selo(ROTULOS_STATUS[o.status] || o.status, TONS_STATUS[o.status] || '')}</div>
        ${listaDeDados([
          ['Local', localDaOportunidade(o)],
          ['Valor da indicação', formatarReais(o.valorCentavos)],
          ...(o.resumo ? [['Resumo', o.resumo]] : []),
          ['Código', o.id],
        ])}
      </section>
      <section class="cartao pilha pilha--pequena">
        <h3>Cliente (só você vê)</h3>
        ${contato ? listaDeDados([['Nome', contato.nome], ['WhatsApp', formatarTelefone(contato.whatsapp)]]) : html`<p class="texto-suave">Contato indisponível.</p>`}
      </section>
      <section class="cartao pilha pilha--pequena">
        <h3>Prestadores escolhidos (${o.destinatarios.length})</h3>
        ${o.destinatarios.map((eid) => {
          const p = porId.get(eid);
          if (!p) return html`<p class="texto-suave">Prestador removido (${eid})</p>`;
          const texto = mensagemDaOportunidade({ prestadorNome: p.nome, servico: o.servico, local: localDaOportunidade(o), valorCentavos: o.valorCentavos, link });
          return html`<div class="pilha pilha--pequena"><strong>${p.nome}</strong>
            ${aberta && botao({ texto: 'Enviar no WhatsApp', href: linkWhatsapp(p.whatsapp, texto), externo: true, variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true })}</div>`;
        })}
      </section>
      <section class="cartao pilha pilha--pequena" data-bloco="reservas">
        <h3>Reservas e pagamentos</h3>
        ${reservas.length === 0 ? html`<p class="texto-suave">Nenhum prestador reservou ainda.</p>` : reservas.map((r) => html`
          <div class="pilha pilha--pequena" data-reserva="${r.id}">
            <div class="linha linha--entre"><strong>${r.empresaNome}</strong>${selo(ROTULOS_RESERVA[r.status] || r.status, TONS_RESERVA[r.status] || '')}</div>
            <span class="texto-pequeno texto-suave">Código ${r.id} · ${formatarReais(r.valorCentavos)}${pagouForaDoPrazo(r) ? ' · pagou fora do prazo' : ''}</span>
            ${(r.status === 'informado' || r.status === 'reservada') && html`
              ${botao({ texto: 'Confirmar pagamento e liberar contato', acao: 'confirmar', dados: { id: r.id }, bloco: true })}
              ${botao({ texto: 'Devolver / não confirmar', variante: 'secundario', acao: 'devolver', dados: { id: r.id }, bloco: true })}`}
          </div>`)}
      </section>
      ${aberta && botao({ texto: 'Cancelar oportunidade', variante: 'perigo', acao: 'cancelar', bloco: true })}
    </div>`);

  aoClicar(raiz, {
    confirmar: async (el) => {
      const r = reservas.find((x) => x.id === el.dataset.id);
      const sim = await confirmar({ titulo: 'Confirmar o pagamento?', mensagem: `Confira no seu banco o Pix de ${formatarReais(r.valorCentavos)} com o código ${r.id}. Ao confirmar, ${r.empresaNome} vê o contato do cliente.`, confirmar: 'Sim, confirmar', cancelar: 'Voltar' });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await confirmarReserva(r); toast('Pagamento confirmado. Contato liberado.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
      });
    },
    devolver: async (el) => {
      const r = reservas.find((x) => x.id === el.dataset.id);
      const sim = await confirmar({ titulo: 'Devolver este pagamento?', mensagem: `O contato do cliente não será liberado para ${r.empresaNome}. Se ele já pagou, devolva o Pix por fora do app.`, confirmar: 'Sim, devolver', cancelar: 'Voltar', perigo: true });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await devolverReserva(r); toast('Reserva devolvida.', 'sucesso'); ctx.recarregar(); } catch (erro) { mostrarErro(erro); }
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
