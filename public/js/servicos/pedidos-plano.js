// =============================================================================
// PEDIDOS DE PLANO (Pacote 50) — coleção global pedidosPlano/{id}
// =============================================================================
// O administrador cria e cancela o pedido da própria empresa; só o dono do
// aplicativo confirma (ativa o plano) ou recusa. As regras do Firestore valem.
// =============================================================================

import { listar, ler, gravar, operacao as op, novoId, AGORA } from '../nucleo/banco.js';
import { ErroApp } from '../nucleo/erros.js';

const COLECAO = 'pedidosPlano';
const maisNovosPrimeiro = (a, b) => (b.criadoEm?.getTime() ?? 0) - (a.criadoEm?.getTime() ?? 0);

/** Pedidos da empresa (mais novo primeiro). Só o administrador da empresa lê. */
export async function listarPedidosDaEmpresa(empresaId) {
  const lista = await listar(COLECAO, { onde: [['empresaId', '==', empresaId]] });
  return lista.sort(maisNovosPrimeiro);
}

/** Cria o pedido. Só pode haver UM aberto por empresa. Devolve o pedido criado. */
export async function criarPedido(dados) {
  const existentes = await listarPedidosDaEmpresa(dados.empresaId);
  if (existentes.some((p) => p.status === 'aberto')) {
    throw new ErroApp('Você já tem um pedido aguardando confirmação. Cancele-o para fazer outro.', 'pedido-aberto');
  }
  const id = novoId(COLECAO);
  await gravar([op.criar(`${COLECAO}/${id}`, { ...dados, criadoEm: AGORA })]);
  return { id, ...dados };
}

/** O administrador cancela o pedido enquanto está aberto. */
export async function cancelarPedido(id) {
  await gravar([op.atualizar(`${COLECAO}/${id}`, { status: 'cancelado', decididoEm: AGORA })]);
}

// ---- Dono do aplicativo ------------------------------------------------------

/** Todos os pedidos (mais novo primeiro). Só o dono lê. */
export async function listarPedidos() {
  const lista = await listar(COLECAO, { ordenarPor: [['criadoEm', 'desc']], limite: 300 });
  return lista.sort(maisNovosPrimeiro);
}

export function lerPedido(id) {
  return ler(`${COLECAO}/${id}`);
}

/**
 * Confirma o pagamento: muda o plano e a validade da empresa E fecha o pedido num só lote
 * (tudo ou nada). Se o pedido já não estiver aberto, as regras recusam o lote inteiro.
 */
export async function ativarPedido(pedido, planoAte) {
  await gravar([
    op.atualizar(`empresas/${pedido.empresaId}`, { planoId: pedido.planoId, planoAte }),
    op.atualizar(`${COLECAO}/${pedido.id}`, { status: 'ativado', decididoEm: AGORA, ativoAte: planoAte }),
  ]);
}

export async function recusarPedido(id, motivo) {
  const dados = { status: 'recusado', decididoEm: AGORA };
  if (motivo) dados.motivo = String(motivo).slice(0, 60);
  await gravar([op.atualizar(`${COLECAO}/${id}`, dados)]);
}
