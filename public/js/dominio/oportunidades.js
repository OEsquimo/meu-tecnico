// =============================================================================
// OPORTUNIDADES (Prestadores, Pacote 54) — funções puras
// =============================================================================
// O cliente chama o dono do app pelo WhatsApp (fora do app). O dono cadastra a oportunidade, o app sugere os
// prestadores Ligados que fazem o serviço e atendem a cidade, o dono ajusta e manda um link curto a cada um.
// Os dados do CLIENTE ficam num registro separado (oportunidades/{id}/privado/contato): só o dono lê (e, na próxima
// etapa, quem comprar a indicação). O prestador só vê serviço, local, resumo e o valor da indicação.
// =============================================================================

import { reaisParaCentavos, formatarReais } from './dinheiro.js';
import { normalizarWhatsappBR } from './telefone.js';
import { MAXIMO_CENTAVOS } from './valores.js';
import { recebeIndicacoes } from './prestadores.js';

export const MAXIMO_SERVICO = 60;
export const MAXIMO_CIDADE = 60;
export const MAXIMO_BAIRRO = 60;
export const MAXIMO_RESUMO = 200;
export const MAXIMO_DESTINATARIOS = 30;
export const MAXIMO_NOME_CLIENTE = 60;

const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // sem 0/O/1/I/L (não confunde ao digitar)
const texto = (v) => String(v ?? '').trim();

/** Código curto da oportunidade (8 letras/números): vira o id do documento e o link "#/o/CÓDIGO". */
export function gerarCodigoOportunidade(sorteio = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(sorteio(8), (b) => ALFABETO[b % ALFABETO.length]).join('');
}
export const codigoOportunidadeValido = (c) => /^[2-9A-HJKMNP-Z]{8}$/.test(String(c || ''));

/** Sem acento, minúsculo, espaços simples: para comparar "Instalação" com "instalacao". */
export function normalizar(t) {
  return texto(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Valida o formulário da oportunidade (dono). Devolve { valido, erros, dados, contato }. */
export function validarOportunidade({ servico, cidade, bairro, resumo, valor, clienteNome, clienteWhatsapp }) {
  const erros = {};
  const s = texto(servico);
  if (s.length < 2) erros.servico = 'Diga qual serviço o cliente pediu.';
  else if (s.length > MAXIMO_SERVICO) erros.servico = `Máximo ${MAXIMO_SERVICO} letras.`;
  const c = texto(cidade);
  if (c.length < 2) erros.cidade = 'Informe a cidade do cliente.';
  else if (c.length > MAXIMO_CIDADE) erros.cidade = `Máximo ${MAXIMO_CIDADE} letras.`;
  const b = texto(bairro);
  if (b.length > MAXIMO_BAIRRO) erros.bairro = `Máximo ${MAXIMO_BAIRRO} letras.`;
  const r = texto(resumo);
  if (r.length > MAXIMO_RESUMO) erros.resumo = `Máximo ${MAXIMO_RESUMO} letras (você digitou ${r.length}).`;

  const centavos = reaisParaCentavos(texto(valor));
  if (texto(valor) === '' || centavos === null) erros.valor = 'Informe o valor da indicação. Exemplo: 40 ou 40,50';
  else if (centavos <= 0) erros.valor = 'O valor precisa ser maior que zero.';
  else if (centavos > MAXIMO_CENTAVOS) erros.valor = 'Esse valor é alto demais. Confira.';

  const nome = texto(clienteNome);
  if (nome.length < 2) erros.clienteNome = 'Digite o nome do cliente.';
  else if (nome.length > MAXIMO_NOME_CLIENTE) erros.clienteNome = `Máximo ${MAXIMO_NOME_CLIENTE} letras.`;
  let zap = '';
  if (!texto(clienteWhatsapp)) erros.clienteWhatsapp = 'Informe o WhatsApp do cliente.';
  else { zap = normalizarWhatsappBR(clienteWhatsapp); if (!zap) { erros.clienteWhatsapp = 'Número inválido. Digite com DDD, por exemplo (11) 91234-5678.'; zap = ''; } }

  return {
    valido: Object.keys(erros).length === 0, erros,
    dados: { servico: s, cidade: c, bairro: b, resumo: r, valorCentavos: centavos ?? 0 },
    contato: { nome, whatsapp: zap },
  };
}

/**
 * Quem recebe? Só prestador LIGADO pode receber (pausado e quem saiu da rede não entram).
 * Vem sugerido (marcado) quem faz o serviço e atende a cidade; os outros ficam desmarcados, com o motivo.
 * "Faz o serviço": algum serviço do perfil contém o pedido (ou o contrário), sem acento nem maiúscula.
 * "Atende a cidade": o texto "atende" do perfil contém a cidade.
 */
export function sugerirPrestadores(prestadores, { servico, cidade }) {
  const s = normalizar(servico);
  const c = normalizar(cidade);
  const lista = (prestadores || []).filter((p) => recebeIndicacoes(p)).map((p) => {
    const fazServico = s !== '' && (p.servicos || []).some((x) => { const n = normalizar(x); return n !== '' && (n.includes(s) || s.includes(n)); });
    const atendeCidade = c !== '' && normalizar(p.atende).includes(c);
    const motivo = fazServico && atendeCidade ? '' : !fazServico && !atendeCidade ? 'não faz este serviço nem atende a cidade' : !fazServico ? 'não faz este serviço' : `não atende ${cidade}`;
    return { prestador: p, sugerido: fazServico && atendeCidade, motivo };
  });
  return lista.sort((a, b) => Number(b.sugerido) - Number(a.sugerido) || String(a.prestador.nome).localeCompare(String(b.prestador.nome), 'pt-BR'));
}

export const ROTULOS_STATUS = { aberta: 'Aberta', cancelada: 'Cancelada' };
export const TONS_STATUS = { aberta: 'verde', cancelada: '' };

export const localDaOportunidade = (o) => (o.bairro ? `${o.cidade} — ${o.bairro}` : o.cidade);

/** Link curto da oportunidade (abre #/o/CÓDIGO; pede login do prestador). */
export const linkDaOportunidade = (base, id) => `${base}#/o/${id}`;

/** Mensagem curta para o prestador (WhatsApp). Não leva dado do cliente. */
export function mensagemDaOportunidade({ prestadorNome, servico, local, valorCentavos, link }) {
  return `Olá, ${prestadorNome}! Surgiu uma indicação de serviço na rede Meu Técnico:\n\n`
    + `🔧 ${servico}\n📍 ${local}\n💰 Indicação: ${formatarReais(valorCentavos)}\n\n`
    + `Veja os detalhes: ${link}`;
}
