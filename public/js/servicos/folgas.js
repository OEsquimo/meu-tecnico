// =============================================================================
// FOLGAS — leitura e gravação (empresas/{id}/folgas) — Pacote 47
// =============================================================================
// Só o administrador grava; todo membro lê. As regras de negócio estão em dominio/folgas.js.
// =============================================================================

import { listar, gravar, operacao as op, novoId, AGORA } from '../nucleo/banco.js';
import { comCache, invalidarCache } from '../nucleo/cache.js';

const caminhoFolgas = (empresaId) => `empresas/${empresaId}/folgas`;
const chaveCache = (empresaId) => `${empresaId}:folgas`;

/** Todas as folgas da empresa (a lista é pequena). */
export function listarFolgas(empresaId) {
  return comCache(chaveCache(empresaId), () => listar(caminhoFolgas(empresaId)));
}

/** Grava uma folga nova (dados já validados em dominio/folgas.js). Devolve o id. */
export async function criarFolga(empresaId, dados) {
  const id = novoId(caminhoFolgas(empresaId));
  await gravar([op.criar(`${caminhoFolgas(empresaId)}/${id}`, { ...dados, criadoEm: AGORA })]);
  invalidarCache(chaveCache(empresaId));
  return id;
}

/** Troca os dados de uma folga fixa (dias, datas, exceções). `criadoEm` não muda. */
export async function atualizarFolga(empresaId, id, dados) {
  await gravar([op.atualizar(`${caminhoFolgas(empresaId)}/${id}`, dados)]);
  invalidarCache(chaveCache(empresaId));
}

export async function excluirFolga(empresaId, id) {
  await gravar([op.apagar(`${caminhoFolgas(empresaId)}/${id}`)]);
  invalidarCache(chaveCache(empresaId));
}
