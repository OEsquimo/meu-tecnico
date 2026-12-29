// =============================================================================
// CUSTO DO MATERIAL (Pacote 97)
// =============================================================================
//   empresas/{id}/custosPadrao/{tipoId}  -> custo padrão de cada tipo de serviço (só administrador lê e grava)
//   empresas/{id}/custos/{servicoId}     -> custo de cada serviço concluído (só administrador lê; o técnico só CRIA ao concluir)
// Ficam fora de `valores` porque o técnico informa o custo mas não pode ver nenhum dinheiro por lá.
// Guardado em centavos. Sem documento = sem custo informado.
// =============================================================================

import { listar, gravar, operacao as op, AGORA } from '../nucleo/banco.js';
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

/** Operação que grava o custo de um serviço concluído (vai no mesmo lote da conclusão). */
export function operacaoDeCusto(empresaId, servicoId, centavos, dataConclusao) {
  return op.definir(`empresas/${empresaId}/custos/${servicoId}`, { custoCentavos: centavos, dataConclusao, atualizadoEm: AGORA });
}

/** Custos com dataConclusao em [inicio, fim) -> { [servicoId]: centavos } (só administrador). */
export async function listarCustosDoPeriodo(empresaId, inicio, fim) {
  const lista = await listar(`empresas/${empresaId}/custos`, {
    onde: [['dataConclusao', '>=', inicio], ['dataConclusao', '<', fim]],
    limite: 2000,
  });
  const mapa = {};
  for (const c of lista) if (Number.isInteger(c.custoCentavos)) mapa[c.id] = c.custoCentavos;
  return mapa;
}
