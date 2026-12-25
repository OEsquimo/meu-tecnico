// =============================================================================
// PROPAGANDA (Pacote 89) — regras do módulo de publicidade das lojas parceiras
// =============================================================================
// O dono do app cadastra a propaganda (loja, foto, título, texto, WhatsApp,
// período). Quem usa o app vê UMA propaganda ao abrir: a mais recente que está
// no ar. O botão abre o WhatsApp da loja com a mensagem pronta.
// Nada daqui conhece tela ou banco.
// =============================================================================

import { normalizarWhatsappBR } from './telefone.js';
import { ehISOValido, hojeISO } from './datas.js';

export const MENSAGEM_PROPAGANDA = 'Olá! Vi a propaganda da sua loja no aplicativo Meu Técnico e gostaria de conhecer as ofertas.';

/** A foto é guardada dentro do cadastro (texto base64). Tamanho máximo desse texto. */
export const LIMITE_IMAGEM = 240000;
export const LIMITES = { nomeLoja: 60, titulo: 60, texto: 160 };

/** 'desativada' | 'agendada' | 'encerrada' | 'no-ar' */
export function situacaoDaPropaganda(p, hoje = hojeISO()) {
  if (!p || p.ativa !== true) return 'desativada';
  if (p.inicio && hoje < p.inicio) return 'agendada';
  if (p.fim && hoje > p.fim) return 'encerrada';
  return 'no-ar';
}

export const ROTULO_SITUACAO = {
  'no-ar': 'No ar', agendada: 'Agendada', encerrada: 'Encerrada', desativada: 'Desativada',
};

function tempo(p) {
  const c = p.criadoEm;
  return c instanceof Date ? c.getTime() : Number(c) || 0;
}

/** A propaganda que aparece ao abrir: a mais recente (cadastrada por último) entre as que estão no ar. */
export function escolherPropaganda(lista, hoje = hojeISO()) {
  const noAr = (lista || []).filter((p) => situacaoDaPropaganda(p, hoje) === 'no-ar' && p.imagem && normalizarWhatsappBR(p.whatsapp));
  noAr.sort((a, b) => tempo(b) - tempo(a) || (a.id < b.id ? 1 : -1));
  return noAr[0] || null;
}

/** Link do WhatsApp da loja com a mensagem pronta (ou null se o número for inválido). */
export function linkDaPropaganda(p) {
  const numero = normalizarWhatsappBR(p?.whatsapp);
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(MENSAGEM_PROPAGANDA)}` : null;
}

/** Valida o formulário do dono. c = campos digitados; imagem = texto da foto já reduzida. */
export function validarPropaganda(c, imagem) {
  const erros = {};
  const nomeLoja = String(c.nomeLoja ?? '').trim();
  const titulo = String(c.titulo ?? '').trim();
  const texto = String(c.texto ?? '').trim();
  const whatsapp = normalizarWhatsappBR(c.whatsapp);
  const inicio = String(c.inicio ?? '').trim();
  const fim = String(c.fim ?? '').trim();
  if (nomeLoja.length < 2) erros.nomeLoja = 'Digite o nome da loja.';
  else if (nomeLoja.length > LIMITES.nomeLoja) erros.nomeLoja = `Use até ${LIMITES.nomeLoja} letras.`;
  if (titulo.length < 3) erros.titulo = 'Digite o título da propaganda.';
  else if (titulo.length > LIMITES.titulo) erros.titulo = `Use até ${LIMITES.titulo} letras.`;
  if (texto.length < 3) erros.texto = 'Digite o texto da propaganda.';
  else if (texto.length > LIMITES.texto) erros.texto = `Use até ${LIMITES.texto} letras.`;
  if (!whatsapp) erros.whatsapp = 'Digite um WhatsApp válido, com DDD.';
  if (!ehISOValido(inicio)) erros.inicio = 'Escolha o primeiro dia.';
  if (!ehISOValido(fim)) erros.fim = 'Escolha o último dia.';
  else if (ehISOValido(inicio) && fim < inicio) erros.fim = 'O último dia não pode ser antes do primeiro.';
  if (!imagem || !/^data:image\/(jpeg|png|webp);base64,/.test(imagem)) erros.imagem = 'Escolha a foto da propaganda.';
  else if (imagem.length > LIMITE_IMAGEM) erros.imagem = 'A foto ficou grande demais. Escolha outra.';
  if (Object.keys(erros).length) return { valido: false, erros };
  return {
    valido: true,
    dados: { nomeLoja, titulo, texto, whatsapp, inicio, fim, ativa: c.ativa === true || c.ativa === 'on', imagem },
  };
}
