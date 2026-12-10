// =============================================================================
// RESERVAS DE OPORTUNIDADE (Pacote 55) — oportunidades/{id}/reserva/atual e reservas/{MT-xxxxxx}
// =============================================================================
// Reservar e informar pagamento: administrador de uma empresa escolhida. Confirmar e devolver: só o dono do app.
// Cada ação é UM lote (tudo ou nada). As regras do Firestore são quem decide quem pode.
// =============================================================================

import { listar, ler, gravar, operacao as op, AGORA } from '../nucleo/banco.js';
import { ErroApp } from '../nucleo/erros.js';
import { gerarCodigo } from '../dominio/pedidos-plano.js';
import { vagaOcupada } from '../dominio/reservas.js';
import { vagasDaOportunidade, vagasRestantes } from '../dominio/oportunidades.js';
import { lerOportunidade } from './oportunidades.js';

const vagaCaminho = (oportunidadeId) => `oportunidades/${oportunidadeId}/reserva/atual`;
const maisNovasPrimeiro = (a, b) => (b.criadoEm?.getTime?.() ?? 0) - (a.criadoEm?.getTime?.() ?? 0);

export const lerVaga = (oportunidadeId) => ler(vagaCaminho(oportunidadeId));
export const lerReserva = (codigo) => ler(`reservas/${codigo}`);

/** Reservas desta empresa nesta oportunidade (a empresa só lê as próprias). */
export async function listarMinhasReservas(empresaId, oportunidadeId) {
  const lista = await listar('reservas', { onde: [['empresaId', '==', empresaId], ['oportunidadeId', '==', oportunidadeId]] });
  return lista.sort(maisNovasPrimeiro);
}

/** Dono: todas as reservas de uma oportunidade. */
export async function listarReservasDaOportunidade(oportunidadeId) {
  const lista = await listar('reservas', { onde: [['oportunidadeId', '==', oportunidadeId]] });
  return lista.sort(maisNovasPrimeiro);
}

/** Dono: pagamentos informados esperando conferência. */
export async function listarReservasInformadas() {
  const lista = await listar('reservas', { onde: [['status', '==', 'informado']] });
  return lista.sort(maisNovasPrimeiro);
}

/**
 * Reserva a oportunidade por "minutos". Devolve o código MT-xxxxxx.
 * 1 vaga: a reserva trava a vaga (só um prestador por vez). Mais vagas: todos podem pagar ao mesmo tempo e o dono
 * confirma os primeiros (os demais são devolvidos).
 */
export async function reservarOportunidade({ oportunidade, empresaId, empresaNome, minutos }) {
  const codigo = gerarCodigo();
  const expiraEm = new Date(Date.now() + minutos * 60000);
  const reserva = op.criar(`reservas/${codigo}`, {
    oportunidadeId: oportunidade.id, empresaId, empresaNome, valorCentavos: oportunidade.valorCentavos, status: 'reservada',
    expiraEm, criadoEm: AGORA, atualizadoEm: AGORA,
  });
  if (vagasDaOportunidade(oportunidade) > 1) { await gravar([reserva]); return codigo; }
  const vaga = await lerVaga(oportunidade.id);
  if (vaga && vagaOcupada(vaga)) throw new ErroApp('Outro prestador está com esta oportunidade agora. Tente de novo se a reserva dele acabar.', 'vaga-ocupada');
  await gravar([
    op.mesclar(vagaCaminho(oportunidade.id), { empresaId, codigo, expiraEm, informado: false, atualizadoEm: AGORA, ...(vaga ? {} : { criadoEm: AGORA }) }),
    reserva,
  ]);
  return codigo;
}

/** "Já paguei": a reserva vira "informado" e a vaga fica travada até o dono decidir (se ainda for dele). */
export async function informarPagamento(reserva) {
  const vaga = await lerVaga(reserva.oportunidadeId);
  const operacoes = [op.atualizar(`reservas/${reserva.id}`, { status: 'informado', informadoEm: AGORA, atualizadoEm: AGORA })];
  if (vaga && vaga.codigo === reserva.id && vaga.empresaId === reserva.empresaId) {
    operacoes.push(op.atualizar(vagaCaminho(reserva.oportunidadeId), { informado: true, atualizadoEm: AGORA }));
  }
  await gravar(operacoes);
}

/** Quem decidiu (para o registro de quem confirmou e quando). */
const decisao = (quem) => ({ decididoPor: quem.uid, decididoPorNome: String(quem.nome || '').slice(0, 100), decididoEm: AGORA });

/**
 * Dono: confirma o Pix e libera o contato para esta reserva. Registra quem confirmou e quando, conta a vaga preenchida
 * e grava a liberação. Recusa se as vagas já acabaram ou se outro prestador travou a vaga única.
 */
export async function confirmarReserva(reserva, quem) {
  const [o, vaga] = await Promise.all([lerOportunidade(reserva.oportunidadeId), lerVaga(reserva.oportunidadeId)]);
  if (!o) throw new ErroApp('Oportunidade não encontrada.', 'nao-encontrada');
  if (vagasRestantes(o) === 0) throw new ErroApp('As vagas desta oportunidade já foram preenchidas. Devolva este pagamento.', 'vagas-esgotadas');
  const unica = vagasDaOportunidade(o) === 1;
  if (unica && vaga && vaga.codigo !== reserva.id && vaga.informado === true) {
    throw new ErroApp('Outro prestador já está com esta indicação. Devolva este pagamento.', 'vaga-ocupada');
  }
  const operacoes = [
    op.atualizar(`reservas/${reserva.id}`, { status: 'confirmado', atualizadoEm: AGORA, ...decisao(quem) }),
    op.criar(`oportunidades/${o.id}/liberados/${reserva.empresaId}`, { codigo: reserva.id, criadoEm: AGORA }),
    op.atualizar(`oportunidades/${o.id}`, { vagasPreenchidas: (o.vagasPreenchidas || 0) + 1, atualizadoEm: AGORA }),
  ];
  if (unica) operacoes.push(op.mesclar(vagaCaminho(o.id), { empresaId: reserva.empresaId, codigo: reserva.id, informado: true, atualizadoEm: AGORA }));
  await gravar(operacoes);
}

/** Dono: devolve/recusa. Se a vaga única era desta reserva, ela fica livre. */
export async function devolverReserva(reserva, quem) {
  const vaga = await lerVaga(reserva.oportunidadeId);
  const operacoes = [op.atualizar(`reservas/${reserva.id}`, { status: 'devolvido', atualizadoEm: AGORA, ...decisao(quem) })];
  if (vaga && vaga.codigo === reserva.id) operacoes.push(op.atualizar(vagaCaminho(reserva.oportunidadeId), { informado: false, expiraEm: AGORA, atualizadoEm: AGORA }));
  await gravar(operacoes);
}
