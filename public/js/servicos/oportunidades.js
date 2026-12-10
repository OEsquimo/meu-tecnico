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

// --- Acompanhamento do envio das mensagens (Pacote 57): oportunidades/{id}/envios/{empresaId}, só o dono ---
const ENVIO_VAZIO = { primeira: 'nenhuma', segunda: 'nenhuma', contato: 'nenhuma' };

/** Dono: situação das mensagens por prestador. Devolve { [empresaId]: { primeira, segunda } }. */
export async function lerEnvios(id) {
  const lista = await listar(`${COLECAO}/${id}/envios`, { limite: 50 });
  return Object.fromEntries(lista.map((e) => [e.id, { primeira: e.primeira || 'nenhuma', segunda: e.segunda || 'nenhuma', contato: e.contato || 'nenhuma' }]));
}

/** Dono: marca a 1ª mensagem, os dados completos (segunda) ou o cartão do cliente (contato) como "preparada" (WhatsApp aberto com o texto) ou "enviada" (ele confirmou). */
export async function registrarEnvio(id, empresaId, qual, estado) {
  const atual = (await ler(`${COLECAO}/${id}/envios/${empresaId}`)) || ENVIO_VAZIO;
  // "enviada" nunca volta para "preparada": abrir o WhatsApp de novo não apaga o que o dono já confirmou.
  if (atual[qual] === 'enviada' && estado === 'preparada') return;
  await gravar([op.mesclar(`${COLECAO}/${id}/envios/${empresaId}`, { primeira: atual.primeira || 'nenhuma', segunda: atual.segunda || 'nenhuma', contato: atual.contato || 'nenhuma', [qual]: estado, atualizadoEm: AGORA })]);
}
