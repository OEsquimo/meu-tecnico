// =============================================================================
// ORÇAMENTOS — leitura e gravação (empresas/{id}/orcamentos e orcamentoConfig/padrao) — Pacote 90
// =============================================================================
// Só o administrador lê e grava (regras do Firestore). O "vencido" não é gravado (veja dominio/orcamento.js).
// =============================================================================

import { ler, listar, gravar, operacao as op, novoId, AGORA } from '../nucleo/banco.js';
import { CONDICOES_PADRAO, gerarNumeroDoOrcamento, validadeAte, validarOrcamento } from '../dominio/orcamento.js';

const caminhoO = (empresaId) => `empresas/${empresaId}/orcamentos`;
const caminhoConfig = (empresaId) => `empresas/${empresaId}/orcamentoConfig/padrao`;

export function listarOrcamentos(empresaId) {
  return listar(caminhoO(empresaId), { limite: 500 });
}

export function buscarOrcamento(empresaId, id) {
  return ler(`${caminhoO(empresaId)}/${id}`);
}

/** Documento completo (o que as regras conferem) a partir dos dados já validados. */
function documento(dados, { numero, status, validoAte, autorUid, autorizou = false }) {
  return {
    numero, status, cliente: dados.cliente, equipamentoTexto: dados.equipamentoTexto, aparelhoId: dados.aparelhoId,
    aparelhosPedido: dados.aparelhosPedido, itens: dados.itens, descontoCentavos: dados.descontoCentavos, totalCentavos: dados.totalCentavos,
    condicoes: dados.condicoes, validoAte, autorizou, autorUid,
  };
}

/** Grava o rascunho (cria na primeira vez, depois atualiza). Devolve o id. `dados` = resultado de validarOrcamento().dados. */
export async function salvarRascunho(empresaId, { id = null, dados, autorizou = false, autorUid }) {
  if (!id) {
    const novo = novoId(caminhoO(empresaId));
    await gravar([op.criar(`${caminhoO(empresaId)}/${novo}`, {
      ...documento(dados, { numero: gerarNumeroDoOrcamento(), status: 'rascunho', validoAte: '', autorUid, autorizou }),
      criadoEm: AGORA, atualizadoEm: AGORA,
    })]);
    return novo;
  }
  const { cliente, equipamentoTexto, aparelhoId, aparelhosPedido, itens, descontoCentavos, totalCentavos, condicoes } = dados;
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${id}`, { cliente, equipamentoTexto, aparelhoId, aparelhosPedido, itens, descontoCentavos, totalCentavos, condicoes, atualizadoEm: AGORA })]);
  return id;
}

/** Marca como enviado (ao tocar em "Enviar pelo WhatsApp"). A validade começa a contar na primeira vez que é enviado. */
export async function marcarEnviado(empresaId, o) {
  const campos = { status: 'enviado', enviadoEm: AGORA, atualizadoEm: AGORA };
  if (o.status !== 'enviado' || !o.validoAte) campos.validoAte = validadeAte(o.condicoes?.validadeDias);
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${o.id}`, campos)]);
  return campos.validoAte || o.validoAte;
}

/** "Marcar como aprovado" / "Marcar como recusado": a resposta do cliente (por enquanto registrada pelo administrador). */
export async function decidirOrcamento(empresaId, id, status) {
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${id}`, { status, decididoEm: AGORA, atualizadoEm: AGORA })]);
}

/** Renovar validade: novo prazo contado de hoje e volta para "enviado". */
export async function renovarOrcamento(empresaId, o) {
  const validoAte = validadeAte(o.condicoes?.validadeDias);
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${o.id}`, { status: 'enviado', validoAte, atualizadoEm: AGORA })]);
  return validoAte;
}

/** Cópia como novo rascunho (número novo, sem enviar). Devolve o id da cópia. */
export async function duplicarOrcamento(empresaId, o, autorUid) {
  const { dados } = validarOrcamento(o);
  return salvarRascunho(empresaId, { dados, autorizou: o.autorizou === true, autorUid });
}

export async function excluirOrcamento(empresaId, id) {
  await gravar([op.apagar(`${caminhoO(empresaId)}/${id}`)]);
}

// ---- Logo e textos padrão (Configurações) ----

/** Padrões da empresa (validade, pagamento, prazo, garantia e logo). Sem documento: os padrões do app e sem logo. */
export async function lerConfigOrcamento(empresaId) {
  const d = await ler(caminhoConfig(empresaId)).catch(() => null);
  return { ...CONDICOES_PADRAO, logo: '', ...(d || {}) };
}

export async function salvarConfigOrcamento(empresaId, { validadeDias, pagamento, prazo, garantia, logo }) {
  await gravar([op.definir(caminhoConfig(empresaId), { validadeDias, pagamento, prazo, garantia, logo: logo || '', atualizadoEm: AGORA })]);
}
