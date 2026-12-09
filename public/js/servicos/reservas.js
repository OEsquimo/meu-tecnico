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

/** Reserva a oportunidade por "minutos". Devolve o código MT-xxxxxx. */
export async function reservarOportunidade({ oportunidade, empresaId, empresaNome, minutos }) {
  const vaga = await lerVaga(oportunidade.id);
  const livreParaMim = !vagaOcupada(vaga);
  if (vaga && !livreParaMim) throw new ErroApp('Outro prestador está com esta oportunidade agora. Tente de novo se a reserva dele acabar.', 'vaga-ocupada');
  const codigo = gerarCodigo();
  const expiraEm = new Date(Date.now() + minutos * 60000);
  await gravar([
    op.mesclar(vagaCaminho(oportunidade.id), { empresaId, codigo, expiraEm, informado: false, atualizadoEm: AGORA, ...(vaga ? {} : { criadoEm: AGORA }) }),
    op.criar(`reservas/${codigo}`, {
      oportunidadeId: oportunidade.id, empresaId, empresaNome, valorCentavos: oportunidade.valorCentavos, status: 'reservada',
      expiraEm, criadoEm: AGORA, atualizadoEm: AGORA,
    }),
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

/** Dono: confirma o Pix e libera o contato para esta reserva. Recusa se outro prestador já travou a vaga. */
export async function confirmarReserva(reserva) {
  const vaga = await lerVaga(reserva.oportunidadeId);
  if (vaga && vaga.codigo !== reserva.id && vaga.informado === true) {
    throw new ErroApp('Outro prestador já está com esta indicação. Devolva este pagamento.', 'vaga-ocupada');
  }
  await gravar([
    op.atualizar(`reservas/${reserva.id}`, { status: 'confirmado', atualizadoEm: AGORA }),
    op.mesclar(vagaCaminho(reserva.oportunidadeId), { empresaId: reserva.empresaId, codigo: reserva.id, informado: true, atualizadoEm: AGORA }),
  ]);
}

/** Dono: devolve/recusa. Se a vaga era desta reserva, ela fica livre. */
export async function devolverReserva(reserva) {
  const vaga = await lerVaga(reserva.oportunidadeId);
  const operacoes = [op.atualizar(`reservas/${reserva.id}`, { status: 'devolvido', atualizadoEm: AGORA })];
  if (vaga && vaga.codigo === reserva.id) operacoes.push(op.atualizar(vagaCaminho(reserva.oportunidadeId), { informado: false, expiraEm: AGORA, atualizadoEm: AGORA }));
  await gravar(operacoes);
}
