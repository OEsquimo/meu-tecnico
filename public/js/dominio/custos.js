// =============================================================================
// CUSTOS DO SERVIÇO POR CATEGORIA (Pacote 98) — funções puras
// =============================================================================
// Um serviço tem 0 a 20 linhas de custo: { c: categoria, v: centavos, d: descrição (opcional) }.
// O total é a soma das linhas; lucro = valor do serviço - total. Tudo é opcional.
// Documento antigo (Pacote 97, só `custoCentavos`) vale como UMA linha de "Material".
// =============================================================================

export const CATEGORIAS_DE_CUSTO = [
  { id: 'material', rotulo: 'Material' },
  { id: 'combustivel', rotulo: 'Combustível' },
  { id: 'ajudante', rotulo: 'Ajudante' },
  { id: 'outros', rotulo: 'Outros' },
];
export const MAXIMO_LINHAS_DE_CUSTO = 20;
export const MAXIMO_DESCRICAO_DO_CUSTO = 60;
const MAXIMO_CENTAVOS_CUSTO = 100000000;

export function rotuloDaCategoria(id) {
  return CATEGORIAS_DE_CUSTO.find((c) => c.id === id)?.rotulo || 'Outros';
}

/** Limpa a lista: só categorias conhecidas e valores inteiros > 0; no máximo 20 linhas. Devolve { itens, totalCentavos }. */
export function normalizarCustos(lista) {
  const itens = [];
  for (const x of Array.isArray(lista) ? lista : []) {
    if (itens.length >= MAXIMO_LINHAS_DE_CUSTO) break;
    if (!CATEGORIAS_DE_CUSTO.some((c) => c.id === x?.c)) continue;
    if (!Number.isInteger(x.v) || x.v <= 0 || x.v > MAXIMO_CENTAVOS_CUSTO) continue;
    const d = String(x.d || '').trim().slice(0, MAXIMO_DESCRICAO_DO_CUSTO);
    itens.push(d ? { c: x.c, v: x.v, d } : { c: x.c, v: x.v });
  }
  return { itens, totalCentavos: itens.reduce((t, i) => t + i.v, 0) };
}

/** Linhas de um documento de custo (aceita o formato antigo do Pacote 97). */
export function itensDoDocumentoDeCusto(doc) {
  if (!doc) return [];
  if (Array.isArray(doc.itens)) return normalizarCustos(doc.itens).itens;
  return Number.isInteger(doc.custoCentavos) && doc.custoCentavos > 0 ? [{ c: 'material', v: doc.custoCentavos }] : [];
}

/** { material: centavos, ... } só das categorias usadas. */
export function somarPorCategoria(itens) {
  const soma = {};
  for (const i of itens) soma[i.c] = (soma[i.c] || 0) + i.v;
  return soma;
}

/** Soma só do Material (base do "custo padrão" do tipo de serviço). */
export function totalDoMaterial(itens) {
  return somarPorCategoria(itens).material || 0;
}

/** Linhas de custo de um novo serviço: o custo padrão do tipo entra como uma linha de Material. */
export function itensIniciais(custoPadraoCentavos) {
  return Number.isInteger(custoPadraoCentavos) && custoPadraoCentavos > 0 ? [{ c: 'material', v: custoPadraoCentavos }] : [];
}
