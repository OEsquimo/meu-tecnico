// ============================================================================
// Pacote 84 — Motivo da pendência (uma só pergunta, usada na conclusão e no menu ⋮ do serviço)
// ============================================================================
import { escolher, pedirTexto } from '../nucleo/ui.js';
import { MOTIVOS_PENDENCIA, MOTIVO_OUTROS } from '../dominio/servicos.js';

/** Pergunta "Por que ficou pendente?". Devolve o texto do motivo ('' = "Sem informar"). */
export async function perguntarMotivoDaPendencia() {
  const motivo = await escolher({
    titulo: 'Por que ficou pendente?',
    opcoes: [...MOTIVOS_PENDENCIA, MOTIVO_OUTROS].map((m) => ({ id: m, rotulo: m })),
    cancelar: 'Sem informar',
  });
  if (motivo !== MOTIVO_OUTROS) return motivo || '';
  const texto = await pedirTexto({ titulo: 'Qual o motivo?', rotulo: 'Ex.: cliente não estava em casa', maximo: 200 });
  return String(texto || '').trim() || MOTIVO_OUTROS;
}
