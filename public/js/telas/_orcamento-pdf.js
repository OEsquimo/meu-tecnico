// =============================================================================
// PDF DO ORÇAMENTO NO CELULAR — Pacote 90
// =============================================================================
// Gera o PDF no próprio aparelho (dominio/pdf-orcamento.js) e abre a folha de compartilhar do celular com o arquivo;
// onde o navegador não compartilha arquivo, baixa o PDF.
// =============================================================================

import { toast } from '../nucleo/ui.js';
import { empresaId, sessao } from '../nucleo/sessao.js';
import { lerConfigOrcamento } from '../servicos/orcamentos.js';
import { gerarPdfDoOrcamento } from '../dominio/pdf-orcamento.js';
import { nomeDoPdf, milissegundos } from '../dominio/orcamento.js';
import { formatarTelefone } from '../dominio/telefone.js';

export async function compartilharPdfDoOrcamento(o) {
  const config = await lerConfigOrcamento(empresaId()).catch(() => ({ logo: '' }));
  const ms = milissegundos(o.criadoEm) || Date.now();
  const bytes = gerarPdfDoOrcamento(o, {
    empresa: sessao.empresa?.nome || '',
    telefone: sessao.vinculo?.telefone ? formatarTelefone(sessao.vinculo.telefone) : '',
    logo: config.logo || '',
    emitidoEm: new Date(ms).toISOString().slice(0, 10),
  });
  const nome = nomeDoPdf(o);
  const arquivo = new File([bytes], nome, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: `Orçamento ${o.numero}` }); return; } catch (erro) { if (erro?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url; link.download = nome;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('PDF baixado. Anexe no WhatsApp para enviar ao cliente.', 'sucesso');
}
