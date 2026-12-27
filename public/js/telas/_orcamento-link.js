// =============================================================================
// LINK DO ORÇAMENTO (lado do administrador) — Pacote 91
// =============================================================================
// Cria ou atualiza a página pública do orçamento ("#/o/<código>") com o conteúdo atual. Usado ao enviar e ao renovar.
// Se não der para publicar (sem internet, regras ainda não publicadas, link curto desligado na demonstração) devolve ''
// e quem chamou usa o texto completo do orçamento, como na Etapa 1.
// =============================================================================

import { empresaId, sessao } from '../nucleo/sessao.js';
import { usaLinkCurto, publicarLinkDoOrcamento } from '../servicos/links-curtos.js';
import { lerConfigOrcamento, guardarCodigoDoLink } from '../servicos/orcamentos.js';
import { copiaPublicaDoOrcamento, LIMITE_COPIA_PUBLICA } from '../dominio/orcamento.js';
import { linkCurtoDoOrcamento, enderecoBaseDoApp } from '../dominio/link-horarios.js';
import { milissegundos } from '../dominio/orcamento.js';

/** @returns {Promise<{codigo:string, link:string}|null>} */
export async function publicarOrcamento(o) {
  if (!usaLinkCurto() || !o.validoAte) return null;
  try {
    const config = await lerConfigOrcamento(empresaId()).catch(() => ({ logo: '' }));
    const ms = milissegundos(o.criadoEm) || Date.now();
    const copia = copiaPublicaDoOrcamento(o, { empresa: sessao.empresa?.nome || '', telefone: sessao.vinculo?.telefone || '', emitidoEm: new Date(ms).toISOString().slice(0, 10) });
    if (copia.length > LIMITE_COPIA_PUBLICA) return null;
    const codigo = await publicarLinkDoOrcamento({ empresaId: empresaId(), codigo: o.codigoLink || '', copia, logo: config.logo || '', validoAte: o.validoAte });
    if (codigo !== o.codigoLink) await guardarCodigoDoLink(empresaId(), o.id, codigo);
    return { codigo, link: linkCurtoDoOrcamento(enderecoBaseDoApp(window.location.href), codigo) };
  } catch { return null; }
}
