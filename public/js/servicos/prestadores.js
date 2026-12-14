// =============================================================================
// PRESTADORES (Beta) — Pacote 52 — coleção global prestadores/{empresaId}
// =============================================================================
// Um perfil por empresa (o id do documento é o id da empresa). O administrador cria, edita e
// "sai da rede" (o documento fica); o dono do app só pausa/liga. As regras do Firestore valem.
// =============================================================================

import { listar, ler, gravar, operacao as op, AGORA } from '../nucleo/banco.js';
import { gerarIdExterno, normalizarServicosDoPrestador } from '../dominio/prestadores.js';

const COLECAO = 'prestadores';

/** Os serviços saem sempre no formato da rede (3 fixos + Todos): cadastro antigo é convertido na leitura. */
export const lerPerfil = async (empresaId) => normalizarServicosDoPrestador(await ler(`${COLECAO}/${empresaId}`));

/** Primeiro cadastro do perfil da empresa. */
export async function criarPerfil(empresaId, dados, { empresaNome, emailAdmin }) {
  await gravar([op.criar(`${COLECAO}/${empresaId}`, {
    empresaId, empresaNome: String(empresaNome || '').slice(0, 100), emailAdmin: String(emailAdmin || '').slice(0, 120),
    ...dados, naRede: true, pausadoPeloDono: false, criadoEm: AGORA, atualizadoEm: AGORA,
  })]);
}

/** Edita o perfil (e volta para a rede, se tinha saído). Não mexe na pausa do dono. */
export async function salvarPerfil(empresaId, dados) {
  await gravar([op.atualizar(`${COLECAO}/${empresaId}`, { ...dados, naRede: true, atualizadoEm: AGORA })]);
}

/** "Sair da rede": o perfil fica guardado (compras e avaliações futuras), mas some das indicações. */
export async function sairDaRede(empresaId) {
  await gravar([op.atualizar(`${COLECAO}/${empresaId}`, { naRede: false, atualizadoEm: AGORA })]);
}

// ---- Dono do aplicativo ----
export const listarPrestadores = async () => (await listar(COLECAO, { limite: 500 })).map(normalizarServicosDoPrestador);

export async function pausarPrestador(empresaId, pausado) {
  await gravar([op.atualizar(`${COLECAO}/${empresaId}`, { pausadoPeloDono: pausado === true, atualizadoEm: AGORA })]);
}

// ---- Prestador sem login (Pacote 59): o dono cadastra e edita; ele recebe só pelo WhatsApp ----
/** Cria o prestador sem login. O id é "ext-…" e o próprio nome faz o papel de nome da empresa. Devolve o id. */
export async function criarPrestadorExterno(dados) {
  const id = gerarIdExterno();
  await gravar([op.criar(`${COLECAO}/${id}`, {
    empresaId: id, empresaNome: dados.nome, emailAdmin: '', ...dados,
    externo: true, naRede: true, pausadoPeloDono: false, criadoEm: AGORA, atualizadoEm: AGORA,
  })]);
  return id;
}

/** Edita o cadastro de um prestador sem login (só o dono). */
export async function salvarPrestadorExterno(id, dados) {
  await gravar([op.atualizar(`${COLECAO}/${id}`, { ...dados, empresaNome: dados.nome, atualizadoEm: AGORA })]);
}

/** Dono: exclui um prestador SEM LOGIN que ele mesmo cadastrou (Pacote 67). O Histórico continua com o nome dele. */
export async function excluirPrestadorExterno(id) {
  await gravar([op.apagar(`${COLECAO}/${id}`)]);
}
