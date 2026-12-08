// =============================================================================
// OPORTUNIDADES (Prestadores, Pacote 54) — oportunidades/{codigo} e oportunidades/{codigo}/privado/contato
// =============================================================================
// O dono do app cria e cancela. O prestador (administrador de uma empresa escolhida) só lê. O contato do cliente fica
// em um registro separado que só o dono lê nesta etapa. As regras do Firestore valem.
// =============================================================================

import { listar, ler, gravar, operacao as op, AGORA } from '../nucleo/banco.js';
import { gerarCodigoOportunidade } from '../dominio/oportunidades.js';

const COLECAO = 'oportunidades';

/** Cria a oportunidade e o contato juntos (tudo ou nada). Devolve o código. */
export async function criarOportunidade(dados, contato, destinatarios) {
  const id = gerarCodigoOportunidade();
  await gravar([
    op.criar(`${COLECAO}/${id}`, { ...dados, destinatarios, status: 'aberta', criadoEm: AGORA, atualizadoEm: AGORA }),
    op.criar(`${COLECAO}/${id}/privado/contato`, { ...contato, criadoEm: AGORA }),
  ]);
  return id;
}

export const lerOportunidade = (id) => ler(`${COLECAO}/${id}`);
export const lerContato = (id) => ler(`${COLECAO}/${id}/privado/contato`);

/** Dono: todas, da mais nova para a mais antiga. */
export async function listarOportunidades() {
  const lista = await listar(COLECAO, { limite: 300 });
  return lista.sort((a, b) => (b.criadoEm?.toMillis?.() ?? 0) - (a.criadoEm?.toMillis?.() ?? 0));
}

/** Prestador: só as que foram enviadas à empresa dele. */
export async function listarDaEmpresa(empresaId) {
  const lista = await listar(COLECAO, { onde: [['destinatarios', 'array-contains', empresaId]], limite: 100 });
  return lista.sort((a, b) => (b.criadoEm?.toMillis?.() ?? 0) - (a.criadoEm?.toMillis?.() ?? 0));
}

export async function cancelarOportunidade(id) {
  await gravar([op.atualizar(`${COLECAO}/${id}`, { status: 'cancelada', atualizadoEm: AGORA })]);
}
