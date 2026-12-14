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
import { validarLocalDaOportunidade, situacaoNoRaio } from './local.js';
import { recebeIndicacoes, atendeArea, SERVICOS_FIXOS, OUTROS_EQUIPAMENTOS, fazTodosOsServicos } from './prestadores.js';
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

export const TIPOS_ATENDIMENTO = { residencial: 'Residencial', comercial: 'Comercial', industrial: 'Industrial' };
/** Rótulo do tipo. "Urgente" existiu até o Pacote 58: oportunidades antigas continuam mostrando o rótulo antigo. */
export const rotuloDoTipo = (t) => TIPOS_ATENDIMENTO[t] || (t === 'urgente' ? 'Urgente' : 'Residencial');
export const PRAZOS_EXPIRACAO = [{ horas: 6, rotulo: '6 horas' }, { horas: 24, rotulo: '24 horas' }, { horas: 48, rotulo: '48 horas' }, { horas: 168, rotulo: '7 dias' }];
export const EXPIRACAO_PADRAO_HORAS = 24;
export const TIPOS_CHAVE_PIX = { cpf_cnpj: 'CPF/CNPJ', celular: 'Celular', email: 'E-mail', aleatoria: 'Aleatória' };

/** Equipamento da oportunidade (Pacote 62): um só por oportunidade. "Outro" o dono digita. */
export const EQUIPAMENTO_AR = 'Ar condicionado';
export const EQUIPAMENTO_OUTRO = 'Outro';
export const EQUIPAMENTOS = [EQUIPAMENTO_AR, ...OUTROS_EQUIPAMENTOS, EQUIPAMENTO_OUTRO];

/** Acesso ao equipamento (Pacote 62, opcional): quanto custa chegar nele. */
export const ACESSOS = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' };
export const ROTULO_ACESSO = 'Dificuldade de acesso ao equipamento';

/** Serviço para quando o cliente não sabe informar (Pacote 63). Fica sempre por último na lista dos outros equipamentos. */
export const SERVICO_OUTROS = 'Outros';

/** Serviços de ar condicionado pedidos na oportunidade (Pacote 65). "Outros" por último, como nos demais equipamentos. */
export const SERVICOS_AR_CONDICIONADO = [
  'Instalação', 'Limpeza (higienização)', 'Manutenção preventiva', 'Manutenção corretiva (reparo)', 'Carga de gás (recarga)',
  'Troca de capacitor', 'Troca do compressor', 'Troca da placa eletrônica', 'Troca do motor do ventilador', 'Troca do sensor',
  'Desentupimento do dreno', 'Reparo de vazamento / solda', 'Troca ou reforma da tubulação', 'Desinstalação',
  'Mudança (retirar e instalar)', 'Visita técnica / diagnóstico', SERVICO_OUTROS,
];

/** Serviços pedidos por equipamento (Pacote 63). Só da oportunidade: o prestador marca apenas o equipamento no cadastro. */
export const SERVICOS_POR_EQUIPAMENTO = {
  Geladeira: ['Não gela / gela pouco', 'Congela demais', 'Carga de gás', 'Troca do compressor', 'Troca do termostato / placa eletrônica', 'Borracha de vedação', 'Gelo excessivo (degelo)', 'Vazamento de água', 'Barulho', 'Não liga', SERVICO_OUTROS],
  Freezer: ['Não congela', 'Carga de gás', 'Troca do compressor', 'Troca do termostato / controlador', 'Borracha de vedação', 'Gelo excessivo (degelo)', 'Vazamento de água', 'Barulho', 'Não liga', SERVICO_OUTROS],
  Chopeira: ['Chopp quente / não gela', 'Higienização das linhas', 'Troca de mangueira / torneira', 'Regulagem de pressão (CO₂)', 'Carga de gás', 'Troca do compressor', 'Vazamento', 'Instalação', SERVICO_OUTROS],
  'Câmara fria': ['Instalação', 'Manutenção preventiva', 'Carga de gás', 'Troca do compressor', 'Limpeza do evaporador / condensador', 'Degelo', 'Gaxeta e porta', 'Controlador / termostato', 'Dreno', SERVICO_OUTROS],
  Balcão: ['Não gela', 'Carga de gás', 'Troca do compressor', 'Ventilador do evaporador', 'Controlador / termostato', 'Borracha de vedação', 'Gelo excessivo (degelo)', 'Limpeza do condensador', 'Vazamento de água', SERVICO_OUTROS],
};

/** Serviços que o dono pode pedir: cada equipamento tem a sua lista (Pacote 65: ar condicionado também); "Outro" equipamento = só "Outros". */
export function servicosDisponiveis(equipamento = EQUIPAMENTO_AR) {
  if (equipamento === EQUIPAMENTO_AR) return [...SERVICOS_AR_CONDICIONADO];
  return [...(SERVICOS_POR_EQUIPAMENTO[equipamento] || [SERVICO_OUTROS])];
}

/** Equipamento mostrado ao prestador. Oportunidade antiga (sem o campo) só com serviços de ar condicionado é ar condicionado. */
export function equipamentoDaOportunidade(o) {
  if (o?.equipamento) return o.equipamento;
  const lista = o?.servicos || [];
  return lista.length > 0 && lista.every((x) => SERVICOS_FIXOS.includes(x)) ? EQUIPAMENTO_AR : '';
}

const parecidos = (a, b) => a !== '' && b !== '' && (a.includes(b) || b.includes(a));

/**
 * O prestador faz este pedido? Ar condicionado: os três serviços fixos, quem marcou o serviço; serviço digitado, só quem
 * marcou os três. Outro equipamento (o pedido é o nome dele): quem marcou esse equipamento em "Outros serviços" (ou digitou algo parecido).
 */
const fazEste = (p, servico, equipamento = EQUIPAMENTO_AR) => {
  const s = normalizar(servico);
  if (s === '') return false;
  if (equipamento !== EQUIPAMENTO_AR) return (p.outros || []).some((o) => parecidos(normalizar(o), s));
  // Pacote 65: quem faz ar condicionado (marcou algum dos 3 serviços do perfil) recebe qualquer serviço da lista
  return (p.servicos || []).length > 0 || p.todosServicos === true;
};

/**
 * Quem recebe? Só prestador LIGADO que faz o equipamento/serviços pedidos, atua nesse tipo de atendimento
 * (residencial, comercial ou industrial) e está dentro do raio de atuação dele (Pacote 64: quem está fora fica escondido).
 * `ponto` = {lat, lng} da cidade do cliente. Prestador antigo, sem raio, aparece com situacao 'sem-raio' até configurar.
 * Cada item diz quais serviços cobre, se cobre todos, a situação no raio e a distância em km. Ninguém vem marcado.
 */
export function prestadoresDosServicos(prestadores, { servicos, equipamento = EQUIPAMENTO_AR, ponto = null, tipoAtendimento = '' }) {
  const pedidos = (servicos || []).filter(Boolean);
  return (prestadores || []).filter((p) => recebeIndicacoes(p) && atendeArea(p, tipoAtendimento)).map((p) => {
    const cobre = pedidos.filter((s) => fazEste(p, s, equipamento));
    const { situacao, km } = situacaoNoRaio(p, ponto);
    return { prestador: p, cobre, fazTodos: cobre.length === pedidos.length && pedidos.length > 0, situacao, km };
  }).filter((x) => x.cobre.length > 0 && x.situacao !== 'fora')
    .sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9) || String(a.prestador.nome).localeCompare(String(b.prestador.nome), 'pt-BR'));
}

/**
 * Passo 1: equipamento, serviços, tipo, aparelhos, descrição e acesso (opcional).
 * Todo equipamento tem lista de serviços (ar condicionado: os 3 fixos; os outros: a lista do equipamento, com "Outros"). A descrição é opcional.
 */
export function validarPassoServicos({ servicos, tipoAtendimento, aparelhos, descricao, equipamento = EQUIPAMENTO_AR, equipamentoOutro = '', acesso = '' }) {
  const erros = {};
  let nomeEquip = equipamento;
  if (equipamento === EQUIPAMENTO_OUTRO) {
    nomeEquip = texto(equipamentoOutro);
    if (nomeEquip.length < 2) erros.equipamento = 'Digite o nome do equipamento.';
    else if (nomeEquip.length > MAXIMO_SERVICO) erros.equipamento = `Máximo ${MAXIMO_SERVICO} letras.`;
  } else if (!EQUIPAMENTOS.includes(equipamento)) erros.equipamento = 'Escolha o equipamento.';
  const lista = [...new Set((servicos || []).map(texto).filter(Boolean))];
  if (lista.length === 0) erros.servicos = 'Escolha pelo menos um serviço.';
  else if (lista.length > MAXIMO_SERVICOS_POR_PEDIDO) erros.servicos = `No máximo ${MAXIMO_SERVICOS_POR_PEDIDO} serviços.`;
  else if (lista.some((x) => x.length > MAXIMO_SERVICO)) erros.servicos = `Cada serviço tem no máximo ${MAXIMO_SERVICO} letras.`;
  if (!Object.hasOwn(TIPOS_ATENDIMENTO, tipoAtendimento)) erros.tipoAtendimento = 'Escolha o tipo de atendimento.';
  const n = Number(texto(aparelhos));
  if (!Number.isInteger(n) || n < 1 || n > MAXIMO_APARELHOS) erros.aparelhos = `Informe de 1 a ${MAXIMO_APARELHOS} aparelhos.`;
  const d = texto(descricao);
  if (d.length > MAXIMO_RESUMO) erros.descricao = `Máximo ${MAXIMO_RESUMO} letras (você digitou ${d.length}).`;
  const ac = texto(acesso);
  if (ac !== '' && !Object.hasOwn(ACESSOS, ac)) erros.acesso = 'Escolha fácil, médio ou difícil.';
  return { valido: Object.keys(erros).length === 0, erros, dados: { equipamento: nomeEquip, servicos: lista, tipoAtendimento, aparelhos: n, resumo: d, acesso: ac } };
}

/** Passo 2: cliente e local. O consentimento do cliente é obrigatório (LGPD). */
export function validarPassoCliente({ clienteNome, clienteWhatsapp, estado, cidade, lat, lng, bairro, rua, numero, complemento, referencia, observacoes, consentimento }) {
  const erros = {};
  const nome = texto(clienteNome);
  if (nome.length < 2) erros.clienteNome = 'Digite o nome do cliente.';
  else if (nome.length > MAXIMO_NOME_CLIENTE) erros.clienteNome = `Máximo ${MAXIMO_NOME_CLIENTE} letras.`;
  let zap = '';
  if (!texto(clienteWhatsapp)) erros.clienteWhatsapp = 'Informe o WhatsApp do cliente.';
  else { zap = normalizarWhatsappBR(clienteWhatsapp); if (!zap) { erros.clienteWhatsapp = 'Número inválido. Digite com DDD, por exemplo (11) 91234-5678.'; zap = ''; } }
  const local = validarLocalDaOportunidade({ estado, cidade, lat, lng });
  Object.assign(erros, local.erros);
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
    dados: { ...local.dados, bairro: b },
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
      servico: `${servicos.dados.equipamento || EQUIPAMENTO_AR} · ${lista.join(' + ')}`, servicos: lista, equipamento: servicos.dados.equipamento || EQUIPAMENTO_AR, ...(servicos.dados.acesso ? { acesso: servicos.dados.acesso } : {}), tipoAtendimento: servicos.dados.tipoAtendimento, aparelhos: servicos.dados.aparelhos,
      resumo: servicos.dados.resumo, estado: cliente.dados.estado, cidade: cliente.dados.cidade, lat: cliente.dados.lat, lng: cliente.dados.lng, bairro: cliente.dados.bairro,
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

/**
 * O que o dono pode fazer com uma oportunidade na lista (Pacote 67, menu ⋮ e barra de seleção):
 * - arquivada: desarquivar e excluir;
 * - aberta COM pagamento confirmado: nada (cancele antes);
 * - qualquer outra: arquivar e excluir.
 */
export function acoesDaOportunidade(o, agora = new Date()) {
  if (o.arquivada === true) return { arquivar: false, desarquivar: true, excluir: true, motivo: '' };
  if ((o.vagasPreenchidas || 0) > 0 && situacaoDaOportunidade(o, agora) === 'aberta') return { arquivar: false, desarquivar: false, excluir: false, motivo: 'Cancele antes' };
  return { arquivar: true, desarquivar: false, excluir: true, motivo: '' };
}

const dataCurta = (d) => { const t = ms(d); if (!t) return ''; const x = new Date(t); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`; };

/**
 * Registro em texto que fica no Histórico quando se exclui uma oportunidade que já teve pagamento (Pacote 67):
 * só data, serviço, local, valor e quem pagou. Nada do cliente (nome, telefone, endereço).
 */
export function registroDoHistorico(o, pagantes = []) {
  const nomes = [...new Set(pagantes.map((p) => texto(p)).filter(Boolean))].slice(0, 20);
  return {
    oportunidadeId: o.id,
    servico: texto(o.servico).slice(0, 200),
    local: localDaOportunidade(o).slice(0, 200),
    valorCentavos: (o.valorCentavos || 0) * Math.max(1, nomes.length),
    pagoPor: nomes,
    criadaEm: o.criadoEm,
  };
}

/** As duas linhas de um registro do Histórico: "12/12/2026 · serviço" e "Recife/PE · R$ 5,00 · pago por A e B". */
export function linhasDoHistorico(h) {
  const quem = h.pagoPor || [];
  const nomes = quem.length > 1 ? `${quem.slice(0, -1).join(', ')} e ${quem.at(-1)}` : quem[0] || '';
  return {
    titulo: [dataCurta(h.criadaEm), h.servico].filter(Boolean).join(' · '),
    sub: [h.local, formatarReais(h.valorCentavos), nomes && `pago por ${nomes}`].filter(Boolean).join(' · '),
  };
}

/** Quantas viram registro no Histórico (já tiveram pagamento) e quantas somem por completo. */
export const resumoDaExclusao = (lista) => {
  const comRegistro = lista.filter((o) => (o.vagasPreenchidas || 0) > 0).length;
  return { comRegistro, completas: lista.length - comRegistro };
};

export const ROTULOS_STATUS = { aberta: 'Aberta', cancelada: 'Cancelada', expirada: 'Expirada', esgotada: 'Vagas preenchidas' };
export const TONS_STATUS = { aberta: 'verde', cancelada: '', expirada: 'amarelo', esgotada: '' };

export const localDaOportunidade = (o) => { const c = o.estado ? `${o.cidade}/${o.estado}` : o.cidade; return o.bairro ? `${c} — ${o.bairro}` : c; };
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
 * Pacote 66: abre vendendo o cliente, diz o que o prestador ganha com o Pix (o contato) e termina em passos numerados.
 * `minutos` (reserva) só entra quando há link, porque a reserva começa ao abrir a página da oportunidade.
 */
export function mensagemParcial({ prestadorNome, oportunidade: o, clienteNome, clienteWhatsapp, pix, link, minutos }) {
  const mascara = mascararTelefoneParcial(clienteWhatsapp);
  const equipamento = equipamentoDaOportunidade(o);
  const servicos = o.servicos?.join(', ') || o.servico;
  const vagas = vagasDaOportunidade(o);
  const ordem = vagas === 1 ? 'Atende quem pagar primeiro.' : `São ${vagas} vagas: atende quem pagar primeiro.`;
  const passos = [
    ...(pix?.chave ? [['Pague o Pix:', ...linhasDoPix(pix)]] : []),
    [`Responda *PAGUEI* com o nome da sua empresa${link ? `, ou toque aqui: ${link}` : ''}.`],
    ['Pronto: você recebe o contato do cliente por aqui.'],
  ];
  const teclas = ['1️⃣', '2️⃣', '3️⃣'];
  return [
    `Olá, ${prestadorNome}! 👋 Surgiu um cliente para você na rede Meu Técnico.`, '',
    equipamento ? `🧊 ${equipamento} · ${servicos}` : `🔧 ${servicos}`,
    ...(o.acesso && ACESSOS[o.acesso] ? [`🪜 Dificuldade de acesso: ${ACESSOS[o.acesso]}`] : []),
    `📍 ${localDaOportunidade(o)}`,
    `🔢 ${textoAparelhos(o.aparelhos || 1)} · ${rotuloDoTipo(o.tipoAtendimento)}`,
    `👤 Cliente: ${primeiroNome(clienteNome)}${mascara ? ` · ${mascara}` : ''}`,
    ...(o.resumo ? [`📝 ${o.resumo}`] : []), '',
    `💰 Para receber este cliente, a indicação custa ${formatarReais(o.valorCentavos)}.`,
    '⚡ O contato completo do cliente (nome e WhatsApp) é liberado assim que o Pix for confirmado.',
    link && minutos ? `⏳ Ao tocar no link, sua vaga fica reservada por ${minutos} minutos. ${ordem}` : `⏳ ${ordem}`, '',
    '*Como garantir:*',
    ...passos.flatMap((linhas, n) => [`${teclas[n]} ${linhas[0]}`, ...linhas.slice(1)]),
  ].join('\n');
}

/** Mensagem enviada ao prestador depois do pagamento: nome do cliente e o link que abre a conversa com ele (Pacote 60). */
export function mensagemContato({ prestadorNome, contato }) {
  return [
    `Olá, ${primeiroNome(prestadorNome)}! Pagamento confirmado. ✅ Este cliente é seu.`, '',
    `👤 Cliente: ${texto(contato.nome)}`,
    '📲 Toque para chamar no WhatsApp:',
    `https://wa.me/${contato.whatsapp}`, '',
    'Dica: fale com o cliente logo. Quem responde rápido fecha mais serviços.',
  ].join('\n');
}

// "preparada" existiu até o Pacote 58: hoje tocar no botão já marca "enviada", então o estado antigo conta como não enviada.
export const ROTULOS_ENVIO = { nenhuma: 'Não enviada', preparada: 'Não enviada', enviada: 'Enviada' };
export const TONS_ENVIO = { nenhuma: '', preparada: '', enviada: 'verde' };
