// =============================================================================
// ORÇAMENTOS — leitura e gravação (empresas/{id}/orcamentos e orcamentoConfig/padrao) — Pacote 90
// =============================================================================
// Só o administrador lê e grava (regras do Firestore). O "vencido" não é gravado (veja dominio/orcamento.js).
// =============================================================================

import { ler, listar, gravar, operacao as op, novoId, AGORA } from '../nucleo/banco.js';
import { lerLinkDoOrcamento } from './links-curtos.js';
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
    aparelhosPedido: dados.aparelhosPedido, equipamentos: dados.equipamentos, itens: dados.itens, descontoCentavos: dados.descontoCentavos, totalCentavos: dados.totalCentavos,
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
  const { cliente, equipamentoTexto, aparelhoId, aparelhosPedido, equipamentos, itens, descontoCentavos, totalCentavos, condicoes } = dados;
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${id}`, { cliente, equipamentoTexto, aparelhoId, aparelhosPedido, equipamentos, itens, descontoCentavos, totalCentavos, condicoes, atualizadoEm: AGORA })]);
  return id;
}

/** Marca como enviado (ao tocar em "Enviar pelo WhatsApp"). A validade começa a contar na primeira vez que é enviado. */
export async function marcarEnviado(empresaId, o, { codigoLink = '' } = {}) {
  const campos = { status: 'enviado', enviadoEm: AGORA, atualizadoEm: AGORA };
  if (codigoLink) campos.codigoLink = codigoLink;
  if (o.status !== 'enviado' || !o.validoAte) campos.validoAte = validadeAte(o.condicoes?.validadeDias);
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${o.id}`, campos)]);
  return campos.validoAte || o.validoAte;
}

/** Guarda o código da página pública no orçamento (a primeira vez que o link é criado). */
export async function guardarCodigoDoLink(empresaId, id, codigoLink) {
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${id}`, { codigoLink, atualizadoEm: AGORA })]);
}

/** Marca como visto o aviso de "o cliente aprovou/recusou". */
export async function marcarVisto(empresaId, id) {
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${id}`, { visto: true })]);
}

/**
 * Pacote 91: olha a página pública dos orçamentos ENVIADOS e, se o cliente já aprovou ou recusou, passa o orçamento para
 * aprovado/recusado (com `decididoPor: 'cliente'` e `visto: false`, que gera o aviso no Início). Devolve a lista já atualizada.
 * Qualquer falha de leitura de um link é ignorada (o orçamento continua "enviado").
 */
export async function sincronizarDecisoes(empresaId, lista) {
  const enviados = lista.filter((o) => o.status === 'enviado' && o.codigoLink);
  if (enviados.length === 0) return lista;
  const respostas = await Promise.all(enviados.map((o) => lerLinkDoOrcamento(o.codigoLink).catch(() => null)));
  const mudou = new Map();
  const ops = [];
  enviados.forEach((o, i) => {
    const r = respostas[i];
    if (!r?.decisao) return;
    ops.push(op.atualizar(`${caminhoO(empresaId)}/${o.id}`, { status: r.decisao, decididoEm: AGORA, decididoPor: 'cliente', visto: false, atualizadoEm: AGORA }));
    mudou.set(o.id, { ...o, status: r.decisao, decididoPor: 'cliente', visto: false, decididoEm: r.decididoEm || new Date() });
  });
  if (ops.length === 0) return lista;
  await gravar(ops).catch(() => { mudou.clear(); });
  return lista.map((o) => mudou.get(o.id) || o);
}

/** Orçamentos que o cliente decidiu e o administrador ainda não viu (para o aviso do Início). Sincroniza antes. */
export async function decisoesNaoVistas(empresaId) {
  const enviados = await listar(caminhoO(empresaId), { onde: [['status', '==', 'enviado']] });
  await sincronizarDecisoes(empresaId, enviados);
  const naoVistos = await listar(caminhoO(empresaId), { onde: [['visto', '==', false]] });
  return naoVistos.filter((o) => o.decididoPor === 'cliente' && (o.status === 'aprovado' || o.status === 'recusado'));
}

/** "Marcar como aprovado" / "Marcar como recusado": resposta do cliente que chegou por fora do link (por telefone, por exemplo). */
export async function decidirOrcamento(empresaId, id, status) {
  await gravar([op.atualizar(`${caminhoO(empresaId)}/${id}`, { status, decididoEm: AGORA, decididoPor: 'admin', atualizadoEm: AGORA })]);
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
