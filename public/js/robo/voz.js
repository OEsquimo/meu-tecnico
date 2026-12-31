// =============================================================================
// VOZ DO TÉCNICO BOT — ouvir a pergunta (microfone) e ler a resposta (🔊 Ouvir)
// =============================================================================
// Usa os recursos de voz do próprio navegador (gratuitos, sem chave nem servidor nosso):
//   • Microfone → texto: Web Speech API. No Chrome/Android o áudio é transcrito pelo serviço de voz do Google, por isso
//     PRECISA DE INTERNET (o texto digitado continua funcionando offline). O Meu Técnico não grava nem guarda o áudio.
//   • Texto → voz: speechSynthesis (voz do aparelho, funciona offline).
// Quando o navegador não tem o recurso, os botões simplesmente não aparecem.
// =============================================================================

export function suportaReconhecimento(janela = globalThis) {
  return Boolean(janela.SpeechRecognition || janela.webkitSpeechRecognition);
}
export function suportaFala(janela = globalThis) {
  return Boolean(janela.speechSynthesis && janela.SpeechSynthesisUtterance);
}

/** Texto que o robô lê em voz alta: sem os ** do negrito, com "Passo N" e sem a linha "Tela:". */
export function textoParaFalar(m) {
  const limpar = (t) => String(t || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  const partes = [];
  if (m.titulo) partes.push(limpar(m.titulo).replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').trim());
  if (m.texto) partes.push(limpar(m.texto));
  (m.linhas || []).forEach((l) => partes.push(limpar(l)));
  (m.passos || []).forEach((p, i) => partes.push(`Passo ${i + 1}. ${limpar(p)}`));
  if (m.nota) partes.push(limpar(m.nota));
  if (m.fim) partes.push(limpar(m.fim));
  return partes.filter(Boolean).map((p) => (/[.!?:]$/.test(p) ? p : `${p}.`)).join(' ');
}

/** Mensagem clara para cada falha do microfone (códigos da Web Speech API). */
export function mensagemDeErroDeVoz(codigo, online = true) {
  if (!online || codigo === 'network') return 'O microfone precisa de internet agora. Digite sua pergunta.';
  if (codigo === 'not-allowed' || codigo === 'service-not-allowed') return 'Não consegui usar o microfone. Permita o microfone para este site nas configurações do navegador, ou digite sua pergunta.';
  if (codigo === 'no-speech') return 'Não ouvi nada. Toque no microfone e fale de novo.';
  if (codigo === 'audio-capture') return 'Não encontrei um microfone neste aparelho. Digite sua pergunta.';
  if (codigo === 'language-not-supported') return 'Este aparelho não entende português falado. Digite sua pergunta.';
  if (codigo === 'unsupported') return 'Este navegador não tem microfone para o app. Digite sua pergunta.';
  return 'Não consegui entender o áudio. Tente de novo ou digite sua pergunta.';
}

/**
 * Começa a ouvir. Devolve { parar } ou null se não houver suporte.
 * onParcial(texto) enquanto fala; onFinal(texto) ao terminar; onFim() sempre ao encerrar; onErro(codigo).
 */
export function ouvir({ onParcial, onFinal, onFim, onErro }, janela = globalThis) {
  const Reconhecimento = janela.SpeechRecognition || janela.webkitSpeechRecognition;
  if (!Reconhecimento) return null;
  const r = new Reconhecimento();
  r.lang = 'pt-BR';
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  let final = '';
  let ultimoParcial = '';
  let erro = false;
  r.onresult = (e) => {
    let parcial = '';
    for (let i = e.resultIndex; i < e.results.length; i += 1) {
      const trecho = e.results[i][0]?.transcript || '';
      if (e.results[i].isFinal) final += `${trecho} `; else parcial += trecho;
    }
    ultimoParcial = parcial;
    onParcial?.(`${final}${parcial}`.trim());
  };
  r.onerror = (e) => { erro = true; onErro?.(e.error || 'desconhecido'); };
  r.onend = () => {
    const texto = (final || ultimoParcial).trim();
    if (!erro && texto) onFinal?.(texto);
    else if (!erro) onErro?.('no-speech');
    onFim?.();
  };
  try { r.start(); } catch { onErro?.('desconhecido'); onFim?.(); return null; }
  return { parar: () => { try { r.stop(); } catch { /* já parou */ } } };
}

/** Lê o texto em voz alta (pt-BR). Devolve { parar } ou null. */
export function falar(texto, { onFim } = {}, janela = globalThis) {
  if (!suportaFala(janela) || !texto) return null;
  janela.speechSynthesis.cancel();
  const fala = new janela.SpeechSynthesisUtterance(texto);
  fala.lang = 'pt-BR';
  fala.rate = 1;
  fala.onend = () => onFim?.();
  fala.onerror = () => onFim?.();
  janela.speechSynthesis.speak(fala);
  return { parar: () => { janela.speechSynthesis.cancel(); onFim?.(); } };
}
export function pararDeFalar(janela = globalThis) {
  try { janela.speechSynthesis?.cancel(); } catch { /* sem voz */ }
}
