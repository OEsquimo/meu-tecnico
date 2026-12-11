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

/**
 * Dono: exclui de vez uma oportunidade em que nenhum pagamento foi confirmado (Pacote 60): ela, o contato, os envios,
 * a vaga e as reservas que não foram pagas. Tudo ou nada. As regras do Firestore recusam se houver vaga paga.
 */
export async function excluirOportunidade(id) {
  const [liberados, envios, reservasDaOp] = await Promise.all([
    listar(`${COLECAO}/${id}/liberados`, { limite: 50 }),
    listar(`${COLECAO}/${id}/envios`, { limite: 50 }),
    listar('reservas', { onde: [['oportunidadeId', '==', id]], limite: 100 }),
  ]);
  const confirmadas = reservasDaOp.filter((r) => r.status === 'confirmado');
  if (confirmadas.length || liberados.length) throw new Error('Esta oportunidade já tem pagamento confirmado. Use "Arquivar".');
  const ops = [
    ...reservasDaOp.map((r) => op.apagar(`reservas/${r.id}`)),
    ...envios.map((e) => op.apagar(`${COLECAO}/${id}/envios/${e.id}`)),
    op.apagar(`${COLECAO}/${id}/reserva/atual`),
    op.apagar(`${COLECAO}/${id}/privado/contato`),
    op.apagar(`${COLECAO}/${id}`),
  ];
  await gravar(ops);
}

/** Dono: guarda (ou tira) a oportunidade da lista principal sem apagar nada (Pacote 60). */
export async function arquivarOportunidade(id, arquivada = true) {
  await gravar([op.atualizar(`${COLECAO}/${id}`, { arquivada, atualizadoEm: AGORA })]);
}

// --- Acompanhamento do envio das mensagens (Pacote 57): oportunidades/{id}/envios/{empresaId}, só o dono ---
const ENVIO_VAZIO = { primeira: 'nenhuma', segunda: 'nenhuma', contato: 'nenhuma' };

/** Dono: situação das mensagens por prestador. Devolve { [empresaId]: { primeira, segunda } }. */
export async function lerEnvios(id) {
  const lista = await listar(`${COLECAO}/${id}/envios`, { limite: 50 });
  return Object.fromEntries(lista.map((e) => [e.id, { primeira: e.primeira || 'nenhuma', segunda: e.segunda || 'nenhuma', contato: e.contato || 'nenhuma' }]));
}

/** Dono: marca a 1ª mensagem ou o cartão do cliente (contato) como "enviada" ao tocar no botão (Pacote 59). "segunda" é o campo antigo. */
export async function registrarEnvio(id, empresaId, qual, estado) {
  const atual = (await ler(`${COLECAO}/${id}/envios/${empresaId}`)) || ENVIO_VAZIO;
  await gravar([op.mesclar(`${COLECAO}/${id}/envios/${empresaId}`, { primeira: atual.primeira || 'nenhuma', segunda: atual.segunda || 'nenhuma', contato: atual.contato || 'nenhuma', [qual]: estado, atualizadoEm: AGORA })]);
}
