// =============================================================================
// CUSTO DO MATERIAL (Pacote 97)
// =============================================================================
//   empresas/{id}/custosPadrao/{tipoId}  -> custo padrão de cada tipo de serviço (só administrador lê e grava)
//   empresas/{id}/custos/{servicoId}     -> custo de cada serviço concluído (só administrador lê; o técnico só CRIA ao concluir)
// Ficam fora de `valores` porque o técnico informa o custo mas não pode ver nenhum dinheiro por lá.
// Guardado em centavos. Sem documento = sem custo informado.
// =============================================================================

import { ler, listar, gravar, operacao as op, AGORA } from '../nucleo/banco.js';
import { normalizarCustos, itensDoDocumentoDeCusto } from '../dominio/custos.js';
import { comCache, invalidarCache } from '../nucleo/cache.js';

const caminhoPadrao = (empresaId) => `empresas/${empresaId}/custosPadrao`;

/** { tipoId: centavos } dos tipos que têm custo padrão (só administrador). */
export function listarCustosPadrao(empresaId) {
  return comCache(`${empresaId}:custosPadrao`, async () => {
    const lista = await listar(caminhoPadrao(empresaId));
    return Object.fromEntries(lista.filter((p) => Number.isInteger(p.custoCentavos)).map((p) => [p.id, p.custoCentavos]));
  });
}

/** Define o custo padrão do tipo (centavos) ou remove (null). */
export async function definirCustoPadrao(empresaId, tipoId, centavos) {
  const ref = `${caminhoPadrao(empresaId)}/${tipoId}`;
  await gravar([centavos === null || centavos === undefined
    ? op.apagar(ref)
    : op.definir(ref, { custoCentavos: centavos, atualizadoEm: AGORA })]);
  invalidarCache(`${empresaId}:custosPadrao`);
}

/** Operação que grava as linhas de custo de um serviço concluído (vai no mesmo lote da conclusão). Sem linhas válidas: null. */
export function operacaoDeCusto(empresaId, servicoId, itens, dataConclusao) {
  const { itens: validos, totalCentavos } = normalizarCustos(itens);
  if (validos.length === 0) return null;
  return op.definir(`empresas/${empresaId}/custos/${servicoId}`, { custoCentavos: totalCentavos, itens: validos, dataConclusao, atualizadoEm: AGORA });
}

/** Linhas de custo de um serviço (só administrador lê). */
export async function lerCustoDoServico(empresaId, servicoId) {
  const doc = await ler(`empresas/${empresaId}/custos/${servicoId}`);
  return doc ? { itens: itensDoDocumentoDeCusto(doc), dataConclusao: doc.dataConclusao || null } : { itens: [], dataConclusao: null };
}

/** Administrador corrige os custos de um serviço já concluído. Sem linhas: apaga o custo. */
export async function salvarCustoDoServico(empresaId, servico, itens) {
  const atual = await lerCustoDoServico(empresaId, servico.id);
  const operacao = operacaoDeCusto(empresaId, servico.id, itens, atual.dataConclusao || servico.concluidoEm || servico.dataConclusao);
  await gravar([operacao || op.apagar(`empresas/${empresaId}/custos/${servico.id}`)]);
}

/** Custos com dataConclusao em [inicio, fim) -> { totais: { [servicoId]: centavos }, itens: { [servicoId]: linhas } } (só administrador). */
export async function listarCustosDoPeriodo(empresaId, inicio, fim) {
  const lista = await listar(`empresas/${empresaId}/custos`, {
    onde: [['dataConclusao', '>=', inicio], ['dataConclusao', '<', fim]],
    limite: 2000,
  });
  const totais = {}; const itens = {};
  for (const c of lista) {
    const linhas = itensDoDocumentoDeCusto(c);
    if (linhas.length === 0) continue;
    itens[c.id] = linhas;
    totais[c.id] = linhas.reduce((t, i) => t + i.v, 0);
  }
  return { totais, itens };
}
