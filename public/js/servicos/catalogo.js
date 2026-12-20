// =============================================================================
// CATÁLOGO DE SERVIÇOS POR EQUIPAMENTO (Pacotes 75 e 80)
// =============================================================================
//   config/catalogoServicos          -> lista PADRÃO do app (só o dono do app grava; todo usuário logado lê)
//   empresas/{id}/tiposServico       -> (Pacote 80) os serviços da EMPRESA: cada tipo tem equipamento, status e preço
//   empresas/{id}/catalogo/servicos  -> lista antiga da empresa (Pacote 75): vira tipos de serviço na primeira leitura e é apagada
// O documento padrão guarda { texto, atualizadoEm } (catálogo codificado, dominio/catalogo-servicos.js).
// =============================================================================

import { ler, gravar, operacao as op, AGORA } from '../nucleo/banco.js';
import { comCache, invalidarCache } from '../nucleo/cache.js';
import { sessao } from '../nucleo/sessao.js';
import {
  catalogoPadraoEfetivo, catalogoDaEmpresaPorTipos, paraOCliente, catalogoDosTipos, codificarCatalogo, decodificarCatalogo, equipamentoDoTipo, mesmoNome, CATALOGO_PADRAO,
} from '../dominio/catalogo-servicos.js';
import { listarPrecos } from './precos.js';
import { criarTipo } from './tiposServico.js';

const DOC_PADRAO = 'config/catalogoServicos';
const docAntigoDaEmpresa = (empresaId) => `empresas/${empresaId}/catalogo/servicos`;
const chave = () => 'app:catalogo';

/** Documento da lista padrão do app (ou null). Erro de leitura não derruba quem só precisa da lista: vira null. */
export const lerCatalogoPadrao = () => comCache(chave(), () => ler(DOC_PADRAO).catch(() => null));

/** A lista padrão do app, com os serviços desativados (para o dono editar). */
export async function catalogoPadraoDoApp() {
  return catalogoPadraoEfetivo(await lerCatalogoPadrao());
}

export async function gravarCatalogoPadrao(itens) {
  await gravar([op.definir(DOC_PADRAO, { texto: codificarCatalogo(itens), atualizadoEm: AGORA })]);
  invalidarCache(chave());
}

const jaMigrou = new Set();
/**
 * Pacote 80: a lista antiga da empresa (Pacote 75) vira tipos de serviço (sem retorno, no equipamento certo, os que ainda não
 * existem) e o documento antigo é apagado. Roda uma vez por sessão; qualquer falha é ignorada (tenta de novo na próxima).
 */
export async function migrarCatalogoAntigo(empresaId) {
  if (!empresaId || jaMigrou.has(empresaId)) return;
  try {
    const antigo = await ler(docAntigoDaEmpresa(empresaId));
    jaMigrou.add(empresaId);
    if (!antigo) return;
    const lista = decodificarCatalogo(antigo.texto) || [];
    for (const item of lista) {
      for (const nome of item.servicos) {
        const existe = sessao.tipos.some((t) => mesmoNome(equipamentoDoTipo(t), item.nome) && mesmoNome(t.nome, nome));
        if (!existe) await criarTipo(empresaId, { nome, geraRetorno: false, retornoPadraoMeses: 0, equipamento: item.nome });
      }
    }
    await gravar([op.apagar(docAntigoDaEmpresa(empresaId))]);
  } catch { /* segue sem migrar: a lista antiga continua lá */ }
}

/** { efetivo }: o catálogo que o CLIENTE vê (só os serviços ativos, com preço), montado dos tipos de serviço da empresa. */
export async function catalogoDaEmpresa(empresaId) {
  await migrarCatalogoAntigo(empresaId);
  const [precos, padrao] = await Promise.all([listarPrecos(empresaId).catch(() => ({})), lerCatalogoPadrao()]);
  return { efetivo: catalogoDaEmpresaPorTipos(sessao.tipos, precos, padrao) };
}

/** Catálogo da empresa com os desativados (tela "Tipos de serviço"). */
export async function catalogoCompletoDaEmpresa(empresaId) {
  const precos = await listarPrecos(empresaId).catch(() => ({}));
  return catalogoDosTipos(sessao.tipos, precos);
}

/** O texto que o link curto de horários leva (a página do cliente não lê o banco da empresa): só o que o cliente vê. */
export const textoDoCatalogo = (itens) => codificarCatalogo(paraOCliente(itens), { paraCliente: true });
export { CATALOGO_PADRAO };
