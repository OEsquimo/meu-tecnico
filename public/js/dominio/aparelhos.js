// =============================================================================
// APARELHOS — textos e resumos (funções puras)
// =============================================================================

import { TIPOS_APARELHO } from '../nucleo/constantes.js';
import { ehAr } from './catalogo-servicos.js';

export function rotuloTipoAparelho(valor) {
  return TIPOS_APARELHO.find((t) => t.valor === valor)?.rotulo || 'Aparelho';
}

/**
 * Equipamento do aparelho (Pacote 76). Aparelho criado pelo pedido do cliente tem tipo "Outro" e o equipamento escrito na
 * descrição ("Equipamento: Geladeira. ..."): mostramos o equipamento no lugar de "Outro". Os tipos de ar condicionado
 * (Split, Janela...) são ar condicionado. Devolve '' quando não dá para saber.
 */
export function equipamentoDoAparelho(a) {
  if (!a) return '';
  if (a.tipo && a.tipo !== 'outro') return 'Ar condicionado';
  const m = /(?:^|\n)\s*Equipamento:\s*([^.\n]+)/.exec(String(a.descricao ?? ''));
  return m ? m[1].trim() : '';
}

/** Só o ar condicionado tem capacidade em BTUs: nos outros equipamentos ela não aparece. */
const mostraBtus = (a) => { const e = equipamentoDoAparelho(a); return !e || ehAr(e); };

/** O que aparece no lugar do tipo: o equipamento (aparelho do pedido) ou o tipo ("Split (parede)"). */
export function rotuloDoAparelho(a) {
  if (a?.tipo === 'outro') return equipamentoDoAparelho(a) || rotuloTipoAparelho('outro');
  return rotuloTipoAparelho(a?.tipo);
}

/** 12000 -> "12.000 BTUs" */
export function formatarBtus(btus) {
  if (!Number.isFinite(btus) || btus <= 0) return '';
  return `${new Intl.NumberFormat('pt-BR').format(btus)} BTUs`;
}

/** "Split (parede) · 12.000 BTUs" — o tipo (ou o equipamento) e a capacidade (só ar condicionado). */
export function descricaoTecnica(a) {
  return [rotuloDoAparelho(a), mostraBtus(a) ? formatarBtus(a.btus) : ''].filter(Boolean).join(' · ');
}

/** Título do aparelho: o nome (se tiver) ou o tipo/equipamento. Ex.: "Sala" / "Split (parede)" / "Geladeira". */
export function tituloDoAparelho(a) {
  return a.nome ? a.nome : rotuloDoAparelho(a);
}

/** Resumo de uma linha para listas e para guardar dentro do serviço: "Sala · Split (parede) · 12.000 BTUs", "Aparelho 2 · Geladeira". */
export function resumoDoAparelho(a) {
  const partes = [a.nome, rotuloDoAparelho(a), mostraBtus(a) ? formatarBtus(a.btus) : ''].filter(Boolean);
  return partes.join(' · ');
}
