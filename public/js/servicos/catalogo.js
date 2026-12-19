// =============================================================================
// CATÁLOGO DE SERVIÇOS POR EQUIPAMENTO (Pacote 75)
// =============================================================================
//   config/catalogoServicos                    -> lista PADRÃO do app (só o dono do app grava; todo usuário logado lê)
//   empresas/{id}/catalogo/servicos            -> cópia editada pela empresa (administrador grava; membros leem)
// Cada documento guarda { texto, atualizadoEm }: o texto é o catálogo codificado (dominio/catalogo-servicos.js).
// Empresa que nunca editou não tem documento e acompanha a lista padrão.
// =============================================================================

import { ler, gravar, operacao as op, AGORA } from '../nucleo/banco.js';
import { comCache, invalidarCache } from '../nucleo/cache.js';
import { catalogoEfetivo, codificarCatalogo, decodificarCatalogo, CATALOGO_PADRAO } from '../dominio/catalogo-servicos.js';

const DOC_PADRAO = 'config/catalogoServicos';
const docDaEmpresa = (empresaId) => `empresas/${empresaId}/catalogo/servicos`;
const chave = (empresaId) => `${empresaId || 'app'}:catalogo`;

/** Documento da lista padrão do app (ou null). Erro de leitura não derruba quem só precisa da lista: vira null. */
export const lerCatalogoPadrao = () => comCache(chave(''), () => ler(DOC_PADRAO).catch(() => null));
export const lerCatalogoDaEmpresa = (empresaId) => comCache(chave(empresaId), () => ler(docDaEmpresa(empresaId)).catch(() => null));

/** { efetivo, daEmpresa (itens ou null), padrao (itens) }: o que vale para a empresa e de onde veio. */
export async function catalogoDaEmpresa(empresaId) {
  const [empresa, padrao] = await Promise.all([lerCatalogoDaEmpresa(empresaId), lerCatalogoPadrao()]);
  return {
    efetivo: catalogoEfetivo({ empresa, padrao }),
    daEmpresa: decodificarCatalogo(empresa?.texto),
    padrao: catalogoEfetivo({ padrao }),
  };
}

/** A lista padrão do app (para o dono editar e para a nova oportunidade). */
export async function catalogoPadraoDoApp() {
  return catalogoEfetivo({ padrao: await lerCatalogoPadrao() });
}

export async function gravarCatalogoDaEmpresa(empresaId, itens) {
  await gravar([op.definir(docDaEmpresa(empresaId), { texto: codificarCatalogo(itens), atualizadoEm: AGORA })]);
  invalidarCache(chave(empresaId));
}

/** A empresa volta a acompanhar a lista padrão do app. */
export async function restaurarCatalogoDaEmpresa(empresaId) {
  await gravar([op.apagar(docDaEmpresa(empresaId))]);
  invalidarCache(chave(empresaId));
}

export async function gravarCatalogoPadrao(itens) {
  await gravar([op.definir(DOC_PADRAO, { texto: codificarCatalogo(itens), atualizadoEm: AGORA })]);
  invalidarCache(chave(''));
}

/** O texto que o link curto de horários leva (a página do cliente não lê o banco da empresa). */
export const textoDoCatalogo = (itens) => codificarCatalogo(itens);
export { CATALOGO_PADRAO };
