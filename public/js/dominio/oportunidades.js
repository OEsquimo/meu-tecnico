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
import { mascararTelefoneParcial, formatarTelefone } from './telefone.js';

export const MAXIMO_SERVICO = 60;
export const MAXIMO_SERVICOS_POR_PEDIDO = 5;
export const MAXIMO_APARELHOS = 20;
export const MAXIMO_VAGAS = 5;
export const MAXIMO_RUA = 100;
export const MAXIMO_NUMERO = 15;
export const MAXIMO_COMPLEMENTO = 60;
export const MAXIMO_REFERENCIA = 100;
export const MAXIMO_OBSERVACOES = 200;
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

export const TIPOS_ATENDIMENTO = { residencial: 'Residencial', comercial: 'Comercial', urgente: 'Urgente' };
export const PRAZOS_EXPIRACAO = [{ horas: 6, rotulo: '6 horas' }, { horas: 24, rotulo: '24 horas' }, { horas: 48, rotulo: '48 horas' }, { horas: 168, rotulo: '7 dias' }];
export const EXPIRACAO_PADRAO_HORAS = 24;
export const TIPOS_CHAVE_PIX = { cpf_cnpj: 'CPF/CNPJ', celular: 'Celular', email: 'E-mail', aleatoria: 'Aleatória' };

/** Serviços que o dono pode pedir: a soma (sem repetir) dos serviços dos prestadores LIGADOS. */
export function servicosDisponiveis(prestadores) {
  return [...new Set((prestadores || []).filter((p) => recebeIndicacoes(p)).flatMap((p) => p.servicos || []))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

const fazEste = (p, servico) => {
  const s = normalizar(servico);
  return s !== '' && (p.servicos || []).some((x) => { const n = normalizar(x); return n !== '' && (n.includes(s) || s.includes(n)); });
};

/**
 * Quem recebe? Só prestador LIGADO que faz pelo menos um dos serviços pedidos. Ninguém vem marcado.
 * Cada item diz quais serviços cobre, se cobre todos e se atende outra região (só marca, não esconde).
 */
export function prestadoresDosServicos(prestadores, { servicos, cidade = '' }) {
  const pedidos = (servicos || []).filter(Boolean);
  const c = normalizar(cidade);
  return (prestadores || []).filter((p) => recebeIndicacoes(p)).map((p) => {
    const cobre = pedidos.filter((s) => fazEste(p, s));
    const outraRegiao = c !== '' && !normalizar(p.atende).includes(c);
    return { prestador: p, cobre, fazTodos: cobre.length === pedidos.length && pedidos.length > 0, outraRegiao };
  }).filter((x) => x.cobre.length > 0)
    .sort((a, b) => Number(a.outraRegiao) - Number(b.outraRegiao) || String(a.prestador.nome).localeCompare(String(b.prestador.nome), 'pt-BR'));
}

/** Passo 1: serviços, tipo, aparelhos e descrição. */
export function validarPassoServicos({ servicos, tipoAtendimento, aparelhos, descricao }) {
  const erros = {};
  const lista = [...new Set((servicos || []).map(texto).filter(Boolean))];
  if (lista.length === 0) erros.servicos = 'Escolha pelo menos um serviço.';
  else if (lista.length > MAXIMO_SERVICOS_POR_PEDIDO) erros.servicos = `No máximo ${MAXIMO_SERVICOS_POR_PEDIDO} serviços.`;
  else if (lista.some((x) => x.length > MAXIMO_SERVICO)) erros.servicos = `Cada serviço tem no máximo ${MAXIMO_SERVICO} letras.`;
  if (!Object.hasOwn(TIPOS_ATENDIMENTO, tipoAtendimento)) erros.tipoAtendimento = 'Escolha o tipo de atendimento.';
  const n = Number(texto(aparelhos));
  if (!Number.isInteger(n) || n < 1 || n > MAXIMO_APARELHOS) erros.aparelhos = `Informe de 1 a ${MAXIMO_APARELHOS} aparelhos.`;
  const d = texto(descricao);
  if (d.length > MAXIMO_RESUMO) erros.descricao = `Máximo ${MAXIMO_RESUMO} letras (você digitou ${d.length}).`;
  return { valido: Object.keys(erros).length === 0, erros, dados: { servicos: lista, tipoAtendimento, aparelhos: n, resumo: d } };
}

/** Passo 2: cliente e local. O consentimento do cliente é obrigatório (LGPD). */
export function validarPassoCliente({ clienteNome, clienteWhatsapp, cidade, bairro, rua, numero, complemento, referencia, observacoes, consentimento }) {
  const erros = {};
  const nome = texto(clienteNome);
  if (nome.length < 2) erros.clienteNome = 'Digite o nome do cliente.';
  else if (nome.length > MAXIMO_NOME_CLIENTE) erros.clienteNome = `Máximo ${MAXIMO_NOME_CLIENTE} letras.`;
  let zap = '';
  if (!texto(clienteWhatsapp)) erros.clienteWhatsapp = 'Informe o WhatsApp do cliente.';
  else { zap = normalizarWhatsappBR(clienteWhatsapp); if (!zap) { erros.clienteWhatsapp = 'Número inválido. Digite com DDD, por exemplo (11) 91234-5678.'; zap = ''; } }
  const c = texto(cidade);
  if (c.length < 2) erros.cidade = 'Informe a cidade do cliente.';
  else if (c.length > MAXIMO_CIDADE) erros.cidade = `Máximo ${MAXIMO_CIDADE} letras.`;
  const b = texto(bairro);
  if (b.length < 2) erros.bairro = 'Informe o bairro.';
  else if (b.length > MAXIMO_BAIRRO) erros.bairro = `Máximo ${MAXIMO_BAIRRO} letras.`;
  const r = texto(rua);
  if (r.length < 2) erros.rua = 'Informe a rua ou avenida.';
  else if (r.length > MAXIMO_RUA) erros.rua = `Máximo ${MAXIMO_RUA} letras.`;
  const num = texto(numero);
  if (num === '') erros.numero = 'Informe o número (ou "s/n").';
  else if (num.length > MAXIMO_NUMERO) erros.numero = `Máximo ${MAXIMO_NUMERO} letras.`;
  const comp = texto(complemento);
  if (comp.length > MAXIMO_COMPLEMENTO) erros.complemento = `Máximo ${MAXIMO_COMPLEMENTO} letras.`;
  const ref = texto(referencia);
  if (ref.length > MAXIMO_REFERENCIA) erros.referencia = `Máximo ${MAXIMO_REFERENCIA} letras.`;
  const obs = texto(observacoes);
  if (obs.length > MAXIMO_OBSERVACOES) erros.observacoes = `Máximo ${MAXIMO_OBSERVACOES} letras (você digitou ${obs.length}).`;
  if (consentimento !== true) erros.consentimento = 'Marque que o cliente autorizou o compartilhamento do contato e do endereço.';
  return {
    valido: Object.keys(erros).length === 0, erros,
    dados: { cidade: c, bairro: b },
    contato: { nome, whatsapp: zap, rua: r, numero: num, complemento: comp, referencia: ref, observacoes: obs, consentimento: consentimento === true },
  };
}

/** Passo 3: taxa, vagas, prazo e quem recebe. */
export function validarPassoEnvio({ valor, vagas, expiraHoras, destinatarios }) {
  const erros = {};
  const centavos = reaisParaCentavos(texto(valor));
  if (texto(valor) === '' || centavos === null) erros.valor = 'Informe o valor da indicação. Exemplo: 40 ou 40,50';
  else if (centavos <= 0) erros.valor = 'O valor precisa ser maior que zero.';
  else if (centavos > MAXIMO_CENTAVOS) erros.valor = 'Esse valor é alto demais. Confira.';
  const v = Number(texto(vagas));
  if (!Number.isInteger(v) || v < 1 || v > MAXIMO_VAGAS) erros.vagas = `Use de 1 a ${MAXIMO_VAGAS} vagas.`;
  const h = Number(texto(expiraHoras));
  if (!PRAZOS_EXPIRACAO.some((x) => x.horas === h)) erros.expiraHoras = 'Escolha o prazo.';
  const dest = [...new Set(destinatarios || [])];
  if (dest.length === 0) erros.destinatarios = 'Marque pelo menos um prestador.';
  else if (dest.length > MAXIMO_DESTINATARIOS) erros.destinatarios = `No máximo ${MAXIMO_DESTINATARIOS} prestadores por oportunidade.`;
  return { valido: Object.keys(erros).length === 0, erros, dados: { valorCentavos: centavos ?? 0, vagas: v, expiraHoras: h }, destinatarios: dest };
}

/** Junta os três passos nos dois registros do banco: público (prestador escolhido lê) e contato (liberado após o Pix). */
export function montarOportunidade({ servicos, cliente, envio, agora = new Date() }) {
  const lista = servicos.dados.servicos;
  return {
    dados: {
      servico: lista.join(' + '), servicos: lista, tipoAtendimento: servicos.dados.tipoAtendimento, aparelhos: servicos.dados.aparelhos,
      resumo: servicos.dados.resumo, cidade: cliente.dados.cidade, bairro: cliente.dados.bairro,
      valorCentavos: envio.dados.valorCentavos, vagas: envio.dados.vagas, vagasPreenchidas: 0,
      expiraEm: new Date(agora.getTime() + envio.dados.expiraHoras * 3600000),
    },
    contato: cliente.contato,
    destinatarios: envio.destinatarios,
  };
}

const ms = (d) => (d instanceof Date ? d.getTime() : Number(d?.toMillis?.() ?? 0));
export const vagasDaOportunidade = (o) => Number.isInteger(o?.vagas) ? o.vagas : 1;
export const vagasRestantes = (o) => Math.max(0, vagasDaOportunidade(o) - (o?.vagasPreenchidas || 0));

/** aberta | cancelada | expirada (passou do prazo) | esgotada (todas as vagas confirmadas). */
export function situacaoDaOportunidade(o, agora = new Date()) {
  if (o.status === 'cancelada') return 'cancelada';
  if (vagasRestantes(o) === 0) return 'esgotada';
  if (o.expiraEm && ms(o.expiraEm) <= agora.getTime()) return 'expirada';
  return 'aberta';
}

export const ROTULOS_STATUS = { aberta: 'Aberta', cancelada: 'Cancelada', expirada: 'Expirada', esgotada: 'Vagas preenchidas' };
export const TONS_STATUS = { aberta: 'verde', cancelada: '', expirada: 'amarelo', esgotada: '' };

export const localDaOportunidade = (o) => (o.bairro ? `${o.cidade} — ${o.bairro}` : o.cidade);
export const textoAparelhos = (n) => (n === 1 ? '1 aparelho' : `${n} aparelhos`);
export const primeiroNome = (nome) => texto(nome).split(/\s+/)[0] || '';

/** Link curto da oportunidade (abre #/o/CÓDIGO; pede login do prestador). */
export const linkDaOportunidade = (base, id) => `${base}#/o/${id}`;

/** Dados do Pix a partir das regras globais (config/regras). */
export function dadosPix(regras) {
  return {
    chave: texto(regras?.chavePix), tipo: texto(regras?.tipoChavePix), tipoRotulo: TIPOS_CHAVE_PIX[regras?.tipoChavePix] || '',
    titular: texto(regras?.titularPix), instituicao: texto(regras?.instituicaoPix),
  };
}
export const linhasDoPix = (pix) => [
  `Pix${pix.tipoRotulo ? ` (${pix.tipoRotulo})` : ''}: ${pix.chave}`,
  ...(pix.titular ? [`Titular: ${pix.titular}`] : []),
  ...(pix.instituicao ? [`Instituição: ${pix.instituicao}`] : []),
];

/**
 * 1ª mensagem (WhatsApp, só dados PARCIAIS): primeiro nome, telefone com o meio escondido, só bairro e cidade.
 * Rua, número e telefone completo só vão na 2ª mensagem, depois do Pix confirmado.
 */
export function mensagemParcial({ prestadorNome, oportunidade: o, clienteNome, clienteWhatsapp, pix, link }) {
  const mascara = mascararTelefoneParcial(clienteWhatsapp);
  return [
    `Olá, ${prestadorNome}! Nova oportunidade de serviço na rede Meu Técnico:`, '',
    `🔧 ${o.servicos?.join(', ') || o.servico}`,
    `📍 ${localDaOportunidade(o)}`,
    `🔢 ${textoAparelhos(o.aparelhos || 1)} · ${TIPOS_ATENDIMENTO[o.tipoAtendimento] || 'Residencial'}`,
    `👤 Cliente: ${primeiroNome(clienteNome)}${mascara ? ` · ${mascara}` : ''}`,
    ...(o.resumo ? [`📝 ${o.resumo}`] : []),
    `💰 Indicação: ${formatarReais(o.valorCentavos)}`, '',
    ...(pix?.chave ? [...linhasDoPix(pix), ''] : []),
    `Depois de pagar, responda PAGUEI com o nome da sua empresa, ou toque no link: ${link}`,
  ].join('\n');
}

/** Linha do endereço só com o que existe (oportunidades antigas não têm rua nem número). */
export function enderecoDoCliente(contato, o) {
  const rua = [texto(contato.rua), texto(contato.numero)].filter(Boolean).join(', ');
  const rua2 = [rua, texto(contato.complemento)].filter(Boolean).join(' — ');
  return [rua2, localDaOportunidade(o)].filter(Boolean).join(' · ');
}

/** Mensagem de dados completos (WhatsApp): só depois de o dono confirmar o pagamento. */
export function mensagemCompleta({ prestadorNome, oportunidade: o, contato }) {
  return [
    `${prestadorNome}, pagamento confirmado! Dados completos do cliente:`, '',
    `👤 ${contato.nome}`, `📱 ${formatarTelefone(contato.whatsapp)}`, `📍 ${enderecoDoCliente(contato, o)}`,
    ...(contato.referencia ? [`🧭 Referência: ${contato.referencia}`] : []),
    `🔧 ${o.servicos?.join(', ') || o.servico} · ${textoAparelhos(o.aparelhos || 1)} · ${TIPOS_ATENDIMENTO[o.tipoAtendimento] || 'Residencial'}`,
    ...(o.resumo ? [`📝 ${o.resumo}`] : []),
    ...(contato.observacoes ? [`ℹ️ ${contato.observacoes}`] : []),
  ].join('\n');
}

const vc = (t) => String(t ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/**
 * Cartão de contato (vCard 3.0) do cliente. O parâmetro `waid` é o que faz o WhatsApp mostrar o botão "Conversar".
 * O nome do arquivo é o nome do cliente.
 */
export function cartaoDoCliente({ contato, oportunidade: o }) {
  const partes = texto(contato.nome).split(/\s+/);
  const sobrenome = partes.length > 1 ? partes.slice(1).join(' ') : '';
  const nota = [`Cliente de ${o.servicos?.join(', ') || o.servico}`, enderecoDoCliente(contato, o)].filter(Boolean).join(' · ');
  const linhas = [
    'BEGIN:VCARD', 'VERSION:3.0',
    `N:${vc(sobrenome)};${vc(partes[0] || '')};;;`, `FN:${vc(contato.nome)}`,
    `TEL;type=CELL;waid=${contato.whatsapp}:+${contato.whatsapp}`,
    `NOTE:${vc(nota)}`, 'END:VCARD',
  ];
  const nomeArquivo = `${texto(contato.nome).replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'cliente'}.vcf`;
  return { texto: linhas.join('\r\n') + '\r\n', nomeArquivo };
}

export const ROTULOS_ENVIO = { nenhuma: 'Não enviada', preparada: 'Preparada, falta enviar', enviada: 'Enviada' };
export const TONS_ENVIO = { nenhuma: '', preparada: 'amarelo', enviada: 'verde' };
