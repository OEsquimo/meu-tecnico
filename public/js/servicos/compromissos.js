// =============================================================================
// COMPROMISSOS — leitura e gravação (empresas/{id}/compromissos) — Pacote 87
// =============================================================================
// Todo membro lê. Quem cria é o autor; o administrador ou o próprio autor edita e apaga.
// =============================================================================

import { listar, gravar, operacao as op, novoId, AGORA } from '../nucleo/banco.js';
import { comCache, invalidarCache } from '../nucleo/cache.js';
import { alternarFeito } from '../dominio/compromissos.js';

const caminhoC = (empresaId) => `empresas/${empresaId}/compromissos`;
const chaveCache = (empresaId) => `${empresaId}:compromissos`;

export function listarCompromissos(empresaId) {
  return comCache(chaveCache(empresaId), () => listar(caminhoC(empresaId), { limite: 500 }));
}

export async function criarCompromisso(empresaId, dados, autor) {
  const id = novoId(caminhoC(empresaId));
  await gravar([op.criar(`${caminhoC(empresaId)}/${id}`, { ...dados, feitos: [], autorUid: autor.uid, autorNome: String(autor.nome || '').slice(0, 60), criadoEm: AGORA })]);
  invalidarCache(chaveCache(empresaId));
  return id;
}

export async function atualizarCompromisso(empresaId, id, dados) {
  await gravar([op.atualizar(`${caminhoC(empresaId)}/${id}`, { ...dados, atualizadoEm: AGORA })]);
  invalidarCache(chaveCache(empresaId));
}

export async function marcarFeito(empresaId, compromisso, iso) {
  await gravar([op.atualizar(`${caminhoC(empresaId)}/${compromisso.id}`, { feitos: alternarFeito(compromisso, iso), atualizadoEm: AGORA })]);
  invalidarCache(chaveCache(empresaId));
}

export async function excluirCompromisso(empresaId, id) {
  await gravar([op.apagar(`${caminhoC(empresaId)}/${id}`)]);
  invalidarCache(chaveCache(empresaId));
}
