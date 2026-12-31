// =============================================================================
// CONFIGURAÇÃO DO TÉCNICO BOT
// =============================================================================
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { normalizarWhatsappBR } from '../dominio/telefone.js';

/** WhatsApp de reserva que recebe as dúvidas sem resposta (dono do aplicativo). Troque aqui, sem mexer no resto. */
export const WHATSAPP_RESERVA = '5581983259341';

/** Chaves do armazenamento do aparelho. */
export const CHAVE_POSICAO = 'meu-tecnico-robo-posicao';
export const CHAVE_CONVERSA = 'meu-tecnico-robo-conversa';
export const CHAVE_BALAO = 'meu-tecnico-robo-balao';
export const CHAVE_AVISO_VOZ = 'meu-tecnico-robo-aviso-voz'; // 'sim' depois que a pessoa leu o aviso do microfone

/**
 * Para quem vai a dúvida sem resposta.
 *  - visitante (cliente do formulário público): só o WhatsApp da própria empresa, que vem no link (?w=...); sem ele, sem botão;
 *  - logado: WhatsApp do administrador da empresa, se o app o conhecer (empresa.whatsappAdmin); senão o de reserva.
 */
export function destinoDasDuvidas(s, consulta) {
  if (!s || s.estado === 'visitante') {
    const w = normalizarWhatsappBR(consulta?.get?.('w') || '');
    return w ? { numero: w, para: 'a empresa' } : null;
  }
  const doAdmin = normalizarWhatsappBR(s.empresa?.whatsappAdmin || '');
  return doAdmin ? { numero: doAdmin, para: 'o administrador' } : { numero: WHATSAPP_RESERVA, para: 'o administrador' };
}

/** Mensagem pronta (o usuário revisa e toca em enviar no WhatsApp). */
export function mensagemDaDuvida({ pergunta, tela, empresa }) {
  const onde = tela ? ` (tela: ${tela})` : '';
  const quem = empresa ? ` Empresa: ${empresa}.` : '';
  return `Olá! Dúvida no Meu Técnico${onde}: ${String(pergunta).trim()}${quem}`;
}

export function linkDaDuvida(destino, dados) {
  return linkWhatsapp(destino.numero, mensagemDaDuvida(dados));
}
