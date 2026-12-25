// =============================================================================
// PROPAGANDAS (Pacote 89) — coleção global "propagandas"
// =============================================================================
// O dono do app cadastra; qualquer pessoa logada lê e só soma os contadores
// (aberturas e toques), nunca muda o resto. Ver firestore.rules.
// =============================================================================

import { listar, gravar, novoId, operacao as op, AGORA, somar } from '../nucleo/banco.js';

const COLECAO = 'propagandas';

function maisRecentesPrimeiro(lista) {
  const t = (p) => (p.criadoEm instanceof Date ? p.criadoEm.getTime() : 0);
  return lista.sort((a, b) => t(b) - t(a));
}

/** Painel do dono: todas, da mais nova para a mais antiga. */
export async function listarPropagandas() {
  return maisRecentesPrimeiro(await listar(COLECAO));
}

/** Abertura do app: só as ativas (o período é conferido na tela). */
export function listarPropagandasAtivas() {
  return listar(COLECAO, { onde: [['ativa', '==', true]] });
}

/** Cria (sem id) ou altera (com id). Devolve o id. Os contadores nascem zerados e nunca são regravados aqui. */
export async function salvarPropaganda(id, dados) {
  if (!id) {
    const novo = novoId(COLECAO);
    await gravar([op.criar(`${COLECAO}/${novo}`, { ...dados, aberturas: 0, toques: 0, criadoEm: AGORA, atualizadoEm: AGORA })]);
    return novo;
  }
  await gravar([op.atualizar(`${COLECAO}/${id}`, { ...dados, atualizadoEm: AGORA })]);
  return id;
}

export function excluirPropaganda(id) {
  return gravar([op.apagar(`${COLECAO}/${id}`)]);
}

/** Contagens: nunca atrapalham o uso do app (qualquer falha é ignorada). */
export async function contarAbertura(id) {
  try { await gravar([op.atualizar(`${COLECAO}/${id}`, { aberturas: somar(1) })]); } catch { /* ignora */ }
}

export async function contarToque(id) {
  try { await gravar([op.atualizar(`${COLECAO}/${id}`, { toques: somar(1) })]); } catch { /* ignora */ }
}
