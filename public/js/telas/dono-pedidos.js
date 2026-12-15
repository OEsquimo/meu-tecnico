// =============================================================================
// TELA: Painel do dono — Pedidos de plano (lista)
// =============================================================================
// Abas Abertos | Encerrados. Cada pedido abre #/dono/pedidos/ID, onde o dono confere
// o Pix no banco e confirma (ativa o plano) ou recusa.
// =============================================================================

import { html, mostrar, aoClicar } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, estadoVazio, selo, itemLista } from '../nucleo/componentes.js';
import { mostrarFalha, seta } from './_auxiliar-admin.js';
import { listarPedidos } from '../servicos/pedidos-plano.js';
import { ROTULOS_DO_STATUS, ROTULOS_DO_TIPO, ehAntigo, diasDoPedido } from '../dominio/pedidos-plano.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarDataBR } from '../dominio/datas.js';

const TONS = { aberto: 'amarelo', ativado: 'verde', recusado: 'vermelho', cancelado: '' };

export default async function montar(ctx) {
  const { raiz } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Pedidos de plano' })}${esqueletos(3)}`);
  let pedidos;
  try {
    pedidos = await listarPedidos();
  } catch (erro) {
    if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar);
    return;
  }
  if (!ctx.ativo()) return;

  let aba = 'abertos';
  const abertos = pedidos.filter((p) => p.status === 'aberto');
  const encerrados = pedidos.filter((p) => p.status !== 'aberto');

  function desenhar() {
    const lista = aba === 'abertos' ? abertos : encerrados;
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Pedidos de plano' })}
      <div class="pilha">
        <div class="chips" role="tablist">
          ${botao({ texto: `Abertos${abertos.length > 0 ? ` (${abertos.length})` : ''}`, pequeno: true, acao: 'aba', dados: { aba: 'abertos' }, variante: aba === 'abertos' ? 'primario' : 'secundario' })}
          ${botao({ texto: 'Encerrados', pequeno: true, acao: 'aba', dados: { aba: 'encerrados' }, variante: aba === 'encerrados' ? 'primario' : 'secundario' })}
        </div>
        ${lista.length === 0
          ? estadoVazio({ icone: 'info', titulo: aba === 'abertos' ? 'Nenhum pedido aguardando' : 'Nenhum pedido encerrado', texto: aba === 'abertos' ? 'Quando uma empresa pedir um plano, ele aparece aqui.' : 'Ativados, recusados e cancelados aparecem aqui.' })
          : lista.map((p) => itemLista({
            acao: 'abrir', dados: { id: p.id }, avatarNome: p.empresaNome, titulo: p.empresaNome,
            sub: `${p.codigo} · ${p.planoNome} · ${formatarReais(p.valorCentavos)} · ${ROTULOS_DO_TIPO[p.tipo] || ''} · ${formatarDataBR(p.criadoEm)}`,
            abaixo: html`${selo(ROTULOS_DO_STATUS[p.status] || p.status, TONS[p.status] ?? '')}${ehAntigo(p) ? html`<span class="texto-pequeno texto-erro">há ${diasDoPedido(p)} dias</span>` : ''}`, direita: seta,
          }))}
      </div>`);
  }
  desenhar();
  aoClicar(raiz, {
    aba: (el) => { aba = el.dataset.aba; desenhar(); },
    abrir: (el) => { location.hash = `#/dono/pedidos/${el.dataset.id}`; },
  });
}
