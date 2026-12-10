// =============================================================================
// RESERVAS DE OPORTUNIDADE (Prestadores, Pacote 55) — funções puras
// =============================================================================
// O prestador RESERVA a oportunidade por alguns minutos (o dono do app define quantos), paga a indicação por Pix com o
// código MT-xxxxxx e avisa "Já paguei". O dono confere no banco e confirma: só então o contato do cliente aparece.
//
// Dois registros no banco:
//  - oportunidades/{id}/reserva/atual  -> a "vaga": quem está com a oportunidade agora (empresaId, codigo, expiraEm, informado).
//    Só uma por oportunidade. Vale até expiraEm; depois que o prestador informa o pagamento, fica travada até o dono decidir.
//  - reservas/{MT-xxxxxx}              -> a tentativa de cada prestador (histórico e pagamento): status
//    reservada -> informado -> confirmado | devolvido.
// =============================================================================

import { formatarTelefone } from './telefone.js';
import { situacaoDaOportunidade, vagasDaOportunidade } from './oportunidades.js';

export const MINUTOS_PADRAO_RESERVA = 10;
export const MINUTOS_MAXIMO_RESERVA = 60;

export const ROTULOS_RESERVA = { reservada: 'Reservada', informado: 'Pagamento informado', confirmado: 'Confirmado', devolvido: 'Devolvido' };
export const TONS_RESERVA = { reservada: 'amarelo', informado: 'amarelo', confirmado: 'verde', devolvido: '' };

/** Minutos da reserva a partir das regras globais (config/regras.minutosReserva). */
export function minutosDaReserva(regras) {
  const n = Number(regras?.minutosReserva);
  return Number.isInteger(n) && n >= 1 && n <= MINUTOS_MAXIMO_RESERVA ? n : MINUTOS_PADRAO_RESERVA;
}

const ms = (d) => (d instanceof Date ? d.getTime() : Number(d?.toMillis?.() ?? 0));

/** A vaga ainda está presa por alguém (reserva em andamento ou pagamento informado)? */
export function vagaOcupada(vaga, agora = new Date()) {
  if (!vaga) return false;
  return vaga.informado === true || ms(vaga.expiraEm) > agora.getTime();
}

/** Pagou depois de a reserva acabar? */
export const pagouForaDoPrazo = (reserva) => Boolean(reserva?.informadoEm) && ms(reserva.informadoEm) > ms(reserva.expiraEm);

/**
 * O que o prestador vê numa oportunidade:
 *  - cancelada | confirmado (contato liberado) | informado (aguardando o dono)
 *  - ativa (reserva valendo: pague e avise) | expirada (acabou o tempo; ainda pode avisar que pagou ou reservar de novo)
 *  - ocupada (outro prestador está com ela) | reservar (livre)
 *  - vencida (passou do prazo da oportunidade) | esgotada (todas as vagas já foram confirmadas) — Pacote 57
 * "minhas" = reservas desta empresa nesta oportunidade (qualquer ordem).
 */
export function estadoDoPrestador({ oportunidade, vaga, minhas, empresaId, agora = new Date() }) {
  const ultima = [...(minhas || [])].sort((a, b) => ms(b.criadoEm) - ms(a.criadoEm))[0] || null;
  if (ultima?.status === 'confirmado') return { tipo: 'confirmado', reserva: ultima };
  const situacao = situacaoDaOportunidade(oportunidade, agora);
  if (situacao === 'cancelada') return { tipo: 'cancelada', reserva: ultima };
  if (ultima?.status === 'informado') return { tipo: 'informado', reserva: ultima };
  if (situacao === 'esgotada') return { tipo: 'esgotada', reserva: ultima };
  if (situacao === 'expirada') return { tipo: 'vencida', reserva: ultima };
  if (vagasDaOportunidade(oportunidade) > 1) {
    // várias vagas: sem trava; a reserva só marca o prazo para pagar
    if (ultima?.status === 'reservada') return { tipo: ms(ultima.expiraEm) > agora.getTime() ? 'ativa' : 'expirada', reserva: ultima };
    return { tipo: 'reservar', reserva: ultima };
  }
  const comAVaga = ultima?.status === 'reservada' && vaga?.empresaId === empresaId && vaga.codigo === ultima.id;
  if (comAVaga) return { tipo: ms(ultima.expiraEm) > agora.getTime() ? 'ativa' : 'expirada', reserva: ultima };
  return { tipo: vagaOcupada(vaga, agora) ? 'ocupada' : 'reservar', reserva: ultima };
}

/** "mm:ss" que falta (nunca negativo). */
export function tempoRestante(expiraEm, agora = new Date()) {
  const s = Math.max(0, Math.ceil((ms(expiraEm) - agora.getTime()) / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Mensagem do prestador para o cliente (abre o WhatsApp dele depois do pagamento confirmado). */
export function mensagemParaCliente({ clienteNome, empresaNome, servico }) {
  return `Olá, ${clienteNome}! Aqui é da ${empresaNome}. Recebi o seu pedido de ${servico} pelo Meu Técnico. Podemos combinar o atendimento?`;
}

/** Mensagem curta do dono para o prestador (resultado da conferência). */
export const rotuloContato = (c) => (c ? `${c.nome} — ${formatarTelefone(c.whatsapp)}` : '');
