// =============================================================================
// COMPARTILHAR UM ARQUIVO (Pacote 58) — menu de compartilhar do celular, com plano B
// =============================================================================
// O celular escolhe o aplicativo e a conversa; o app só entrega o arquivo pronto. Sem suporte (computador, navegador
// antigo), baixa o arquivo para o dono enviar pelo WhatsApp em "Anexar → Contato".
// Devolve 'compartilhado' (o menu abriu e o dono escolheu), 'cancelado' (ele fechou o menu) ou 'baixado' (plano B).
// =============================================================================

export async function compartilharArquivo({ texto, nomeArquivo, tipo = 'text/vcard', titulo = '' }) {
  const arquivo = new File([texto], nomeArquivo, { type: tipo });
  if (typeof navigator.canShare === 'function' && typeof navigator.share === 'function' && navigator.canShare({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: titulo || nomeArquivo });
      return 'compartilhado';
    } catch (erro) {
      if (erro?.name === 'AbortError') return 'cancelado';
      // qualquer outro erro: tenta o plano B abaixo
    }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url; a.download = nomeArquivo; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'baixado';
}
