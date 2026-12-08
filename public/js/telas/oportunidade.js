// =============================================================================
// TELA: Oportunidade para o prestador (#/o/CÓDIGO) — só administrador — Pacote 54
// =============================================================================
// Mostra serviço, local, resumo e valor da indicação. O contato do cliente só aparece depois do pagamento (próxima etapa).
// =============================================================================
import { html, mostrar } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { empresaId } from '../nucleo/sessao.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { lerOportunidade } from '../servicos/oportunidades.js';
import { ROTULOS_STATUS, TONS_STATUS, localDaOportunidade } from '../dominio/oportunidades.js';
import { formatarReais } from '../dominio/dinheiro.js';

export default async function montar(ctx) {
  const { raiz, params } = ctx;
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
  mostrar(raiz, html`
    ${cabecalho({ titulo: o.servico, voltarPara: volta })}
    <div class="pilha">
      ${o.status !== 'aberta' && aviso({ tom: 'amarelo', texto: 'Esta oportunidade foi cancelada.' })}
      <section class="cartao pilha pilha--pequena">
        <div class="linha linha--entre"><h2>${o.servico}</h2>${selo(ROTULOS_STATUS[o.status] || o.status, TONS_STATUS[o.status] || '')}</div>
        ${listaDeDados([['Local', localDaOportunidade(o)], ...(o.resumo ? [['Resumo', o.resumo]] : []), ['Valor da indicação', formatarReais(o.valorCentavos)]])}
        <p class="texto-pequeno texto-suave">O contato do cliente aparece depois do pagamento da indicação. A reserva e o pagamento chegam na próxima atualização.</p>
      </section>
    </div>`);
}
