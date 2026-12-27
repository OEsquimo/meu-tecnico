// =============================================================================
// AÇÕES DO ORÇAMENTO (menu ⋮ da lista e da prévia) — Pacote 90
// =============================================================================
// Um só lugar para Editar, Duplicar, PDF, Renovar validade, marcar Aprovado/Recusado e Excluir (sem repetir nas duas telas).
// =============================================================================

import { escolher, confirmar, toast, mostrarErro } from '../nucleo/ui.js';
import { empresaId, sessao } from '../nucleo/sessao.js';
import { duplicarOrcamento, excluirOrcamento, renovarOrcamento, decidirOrcamento } from '../servicos/orcamentos.js';
import { situacaoDoOrcamento } from '../dominio/orcamento.js';
import { compartilharPdfDoOrcamento } from './_orcamento-pdf.js';
import { publicarOrcamento } from './_orcamento-link.js';

/**
 * Abre o menu do orçamento. `aoMudar` é chamado depois de qualquer mudança (a tela se redesenha);
 * `aoExcluir` (opcional) é chamado depois de excluir (a prévia volta para a lista).
 */
export async function acoesDoOrcamento(o, { ctx, aoMudar, aoExcluir = null, comLista = false }) {
  const s = situacaoDoOrcamento(o);
  const opcoes = [
    { id: 'editar', rotulo: 'Editar' },
    ...(comLista ? [{ id: 'previa', rotulo: 'Ver prévia' }] : []),
    { id: 'pdf', rotulo: 'Baixar ou compartilhar PDF' },
    { id: 'duplicar', rotulo: 'Duplicar' },
    ...(s === 'enviado' || s === 'vencido' ? [{ id: 'renovar', rotulo: 'Renovar validade' }] : []),
    ...(s === 'enviado' || s === 'vencido' ? [{ id: 'aprovado', rotulo: 'Marcar como aprovado' }, { id: 'recusado', rotulo: 'Marcar como recusado' }] : []),
    { id: 'excluir', rotulo: 'Excluir', perigo: true },
  ];
  const escolha = await escolher({ titulo: `${o.numero} · ${o.cliente?.nome || ''}`, opcoes });
  if (!escolha) return;
  try {
    if (escolha === 'editar') ctx.ir(`/ferramentas/orcamento/${o.id}`);
    else if (escolha === 'previa') ctx.ir(`/ferramentas/orcamento/${o.id}/previa`);
    else if (escolha === 'pdf') await compartilharPdfDoOrcamento(o);
    else if (escolha === 'duplicar') {
      const id = await duplicarOrcamento(empresaId(), o, sessao.usuario?.uid);
      toast('Cópia criada como rascunho.', 'sucesso');
      ctx.ir(`/ferramentas/orcamento/${id}`);
    } else if (escolha === 'renovar') {
      const validoAte = await renovarOrcamento(empresaId(), o);
      if (o.codigoLink) await publicarOrcamento({ ...o, validoAte, status: 'enviado' }); // a mesma página passa a valer até a nova data
      toast('Validade renovada.', 'sucesso');
      aoMudar();
    } else if (escolha === 'aprovado' || escolha === 'recusado') {
      await decidirOrcamento(empresaId(), o.id, escolha);
      toast(escolha === 'aprovado' ? 'Marcado como aprovado.' : 'Marcado como recusado.', 'sucesso');
      aoMudar();
    } else if (escolha === 'excluir') {
      const sim = await confirmar({ titulo: 'Excluir este orçamento?', mensagem: 'Não dá para desfazer.', confirmar: 'Sim, excluir', cancelar: 'Voltar', perigo: true });
      if (!sim) return;
      await excluirOrcamento(empresaId(), o.id);
      toast('Orçamento excluído.', 'sucesso');
      if (aoExcluir) aoExcluir(); else aoMudar();
    }
  } catch (erro) { mostrarErro(erro); }
}
