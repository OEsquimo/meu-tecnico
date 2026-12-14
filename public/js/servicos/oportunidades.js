// =============================================================================
// OPORTUNIDADES (Prestadores, Pacote 54) — oportunidades/{codigo} e oportunidades/{codigo}/privado/contato
// =============================================================================
// O dono do app cria e cancela. O prestador (administrador de uma empresa escolhida) só lê. O contato do cliente fica
// em um registro separado que só o dono lê nesta etapa. As regras do Firestore valem.
// =============================================================================

import { listar, ler, gravar, operacao as op, AGORA } from '../nucleo/banco.js';
import { gerarCodigoOportunidade, registroDoHistorico } from '../dominio/oportunidades.js';

const COLECAO = 'oportunidades';
const HISTORICO = 'historico';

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
 * Dono: exclui uma oportunidade (Pacote 67). Apaga o contato do cliente, os envios, a vaga, os liberados e as reservas.
 * Se ela já teve pagamento confirmado, grava antes (no mesmo lote) uma linha em historico/{codigo}: só texto, sem dados
 * do cliente. Tudo ou nada; as regras do Firestore só deixam apagar uma oportunidade paga se o registro nascer junto.
 */
export async function excluirOportunidade(id) {
  const [o, liberados, envios, reservasDaOp] = await Promise.all([
    ler(`${COLECAO}/${id}`),
    listar(`${COLECAO}/${id}/liberados`, { limite: 50 }),
    listar(`${COLECAO}/${id}/envios`, { limite: 50 }),
    listar('reservas', { onde: [['oportunidadeId', '==', id]], limite: 100 }),
  ]);
  if (!o) return { registro: false };
  const confirmadas = reservasDaOp.filter((r) => r.status === 'confirmado');
  const registro = confirmadas.length > 0 || liberados.length > 0 || (o.vagasPreenchidas || 0) > 0;
  const ops = [
    ...(registro ? [op.criar(`${HISTORICO}/${id}`, { ...registroDoHistorico({ ...o, id }, confirmadas.map((r) => r.empresaNome)), excluidaEm: AGORA })] : []),
    ...reservasDaOp.map((r) => op.apagar(`reservas/${r.id}`)),
    ...envios.map((e) => op.apagar(`${COLECAO}/${id}/envios/${e.id}`)),
    ...liberados.map((l) => op.apagar(`${COLECAO}/${id}/liberados/${l.id}`)),
    op.apagar(`${COLECAO}/${id}/reserva/atual`),
    op.apagar(`${COLECAO}/${id}/privado/contato`),
    op.apagar(`${COLECAO}/${id}`),
  ];
  await gravar(ops);
  return { registro };
}

/** Exclui várias, uma de cada vez (cada uma é tudo ou nada). Devolve quantas foram, quantas ficaram no Histórico e as que falharam. */
export async function excluirOportunidades(ids) {
  const resultado = { excluidas: 0, noHistorico: 0, falhas: [] };
  for (const id of ids) {
    try { const r = await excluirOportunidade(id); resultado.excluidas += 1; if (r.registro) resultado.noHistorico += 1; } catch (erro) { resultado.falhas.push({ id, erro }); }
  }
  return resultado;
}

/** Histórico: registros em texto das oportunidades pagas que foram excluídas, da mais recente para a mais antiga. */
export async function listarHistorico() {
  const lista = await listar(HISTORICO, { limite: 300 });
  return lista.sort((a, b) => (b.excluidaEm?.toMillis?.() ?? 0) - (a.excluidaEm?.toMillis?.() ?? 0));
}

/** Dono: guarda (ou tira) a oportunidade da lista principal sem apagar nada (Pacote 60). */
export async function arquivarOportunidade(id, arquivada = true) {
  await arquivarOportunidades([id], arquivada);
}

/** Arquiva (ou desarquiva) várias de uma vez, em um lote só (Pacote 67). */
export async function arquivarOportunidades(ids, arquivada = true) {
  await gravar(ids.map((id) => op.atualizar(`${COLECAO}/${id}`, { arquivada, atualizadoEm: AGORA })));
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
