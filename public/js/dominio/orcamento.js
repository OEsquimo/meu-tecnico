// =============================================================================
// ORÇAMENTO (Pacote 90) — funções puras (sem tela, sem banco), testadas em testes/unitarios/pacote90.test.mjs
// =============================================================================
// O administrador monta um orçamento organizado (cliente, área e equipamento, itens, desconto e condições), vê a prévia e
// envia pelo WhatsApp (texto) ou em PDF. Dinheiro sempre em CENTAVOS. Sem login do cliente: nesta etapa o orçamento é só
// do administrador; "aprovado/recusado" é marcado por ele depois da resposta do cliente.
//
// Documento guardado em empresas/{id}/orcamentos/{oid}:
//   numero, status ('rascunho'|'enviado'|'aprovado'|'recusado'), cliente { id, nome, whatsapp, endereco, referencia },
//   equipamentos [{ texto, aparelhoId, equipamento, btus }] (Pacote 93: até 5; cada um com seus serviços), itens [{ descricao,
//   quantidade, valorCentavos, g }] (g = posição do equipamento da lista acima; sem equipamentos = orçamento antigo, um grupo só),
//   equipamentoTexto (os textos dos equipamentos juntos, para a lista), aparelhoId (o do primeiro), aparelhosPedido (para o Agendar), descontoCentavos, totalCentavos, condicoes { validadeDias, pagamento, prazo, garantia,
//   observacoes }, validoAte (AAAA-MM-DD), criadoEm, atualizadoEm, enviadoEm, decididoEm, autorUid.
// "Vencido" não é gravado: é um orçamento ENVIADO cuja validade passou (situacaoDoOrcamento).
// =============================================================================

import { formatarReais } from './dinheiro.js';
import { hojeISO, somarDias, ehISOValido, formatarDataBR } from './datas.js';
import { normalizarWhatsappBR } from './telefone.js';
import { linhaDoEndereco } from './endereco.js';
import { limparAparelhosDoPedido } from './link-horarios.js';
import { equipamentoDoAparelho, resumoDoAparelho } from './aparelhos.js';
import { precoDoServico, ehAr, EQUIPAMENTO_AR } from './catalogo-servicos.js';

export const STATUS_DO_ORCAMENTO = ['rascunho', 'enviado', 'aprovado', 'recusado'];
export const CONDICOES_PADRAO = Object.freeze({ validadeDias: 7, pagamento: 'A combinar', prazo: 'A combinar', garantia: '' });
export const LIMITES = Object.freeze({
  nome: 100, equipamento: 140, descricao: 100, quantidadeMaxima: 999, valorMaximoCentavos: 100000000, itens: 40, equipamentos: 5,
  condicao: 140, observacoes: 300, validadeMaxDias: 90,
});
/** Tamanho máximo da logo guardada (texto "data:image/jpeg;base64,..."). */
export const LIMITE_LOGO = 90000;

const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // sem I, L, O (confundem com 1 e 0)
const dois = (n) => String(n).padStart(2, '0');

/** "ORC-261226-A7": data (aammdd) + 2 letras sorteadas. Não depende de contador, então dois administradores nunca repetem na hora. */
export function gerarNumeroDoOrcamento(agora = new Date(), sorteio = Math.random) {
  const sufixo = Array.from({ length: 2 }, () => LETRAS[Math.floor(sorteio() * LETRAS.length) % LETRAS.length]).join('');
  return `ORC-${String(agora.getFullYear()).slice(2)}${dois(agora.getMonth() + 1)}${dois(agora.getDate())}-${sufixo}`;
}

const texto = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Subtotal, desconto (nunca maior que o subtotal) e total, em centavos. */
export function totaisDoOrcamento(itens, descontoCentavos = 0) {
  const subtotalCentavos = (Array.isArray(itens) ? itens : []).reduce((t, i) => t + (Number.isInteger(i?.quantidade) && Number.isInteger(i?.valorCentavos) ? i.quantidade * i.valorCentavos : 0), 0);
  const desconto = Number.isInteger(descontoCentavos) && descontoCentavos > 0 ? Math.min(descontoCentavos, subtotalCentavos) : 0;
  return { subtotalCentavos, descontoCentavos: desconto, totalCentavos: subtotalCentavos - desconto };
}

/** Dia (AAAA-MM-DD) até o qual o orçamento vale, contando de hoje. */
export const validadeAte = (dias, hoje = hojeISO()) => somarDias(hoje, Math.max(1, Math.min(LIMITES.validadeMaxDias, Number(dias) || CONDICOES_PADRAO.validadeDias)));

function limparItens(lista, grupos = 0) {
  const itens = [];
  for (const i of Array.isArray(lista) ? lista : []) {
    const descricao = texto(i?.descricao, LIMITES.descricao);
    if (!descricao) continue;
    const quantidade = Number(i?.quantidade);
    const valor = Number(i?.valorCentavos);
    const item = {
      descricao,
      quantidade: Number.isInteger(quantidade) && quantidade >= 1 && quantidade <= LIMITES.quantidadeMaxima ? quantidade : 1,
      valorCentavos: Number.isInteger(valor) && valor >= 0 && valor <= LIMITES.valorMaximoCentavos ? valor : 0,
    };
    if (grupos > 0) item.g = Number.isInteger(i?.g) && i.g >= 0 && i.g < grupos ? i.g : 0;
    itens.push(item);
  }
  return itens.slice(0, LIMITES.itens);
}

/** Equipamentos do orçamento (Pacote 93): texto (o título do cartão), aparelho cadastrado (se for), nome do equipamento e BTUs. */
function limparEquipamentos(lista) {
  return (Array.isArray(lista) ? lista : []).slice(0, LIMITES.equipamentos).map((e) => {
    const btus = Number(e?.btus);
    return {
      texto: texto(e?.texto, LIMITES.equipamento) || 'Equipamento',
      aparelhoId: texto(e?.aparelhoId, 60),
      equipamento: texto(e?.equipamento, 60),
      btus: Number.isInteger(btus) && btus > 0 && btus <= 1000000 ? btus : null,
    };
  });
}

/**
 * Os equipamentos do orçamento, cada um com seus serviços e o subtotal: [{ texto, aparelhoId, equipamento, btus, itens, subtotalCentavos }].
 * Orçamento antigo (sem `equipamentos`): um grupo só, com o texto "Área e equipamento" de antes (ou sem título).
 */
export function gruposDoOrcamento(o) {
  const itens = Array.isArray(o?.itens) ? o.itens : [];
  const base = Array.isArray(o?.equipamentos) && o.equipamentos.length > 0
    ? o.equipamentos
    : (itens.length > 0 || o?.equipamentoTexto ? [{ texto: o?.equipamentoTexto || '', aparelhoId: o?.aparelhoId || '', equipamento: '', btus: null }] : []);
  const grupos = base.map((e) => ({ texto: e.texto || '', aparelhoId: e.aparelhoId || '', equipamento: e.equipamento || '', btus: e.btus ?? null, itens: [] }));
  for (const i of itens) grupos[Number.isInteger(i?.g) && i.g >= 0 && i.g < grupos.length ? i.g : 0]?.itens.push(i);
  for (const g of grupos) g.subtotalCentavos = totaisDoOrcamento(g.itens, 0).subtotalCentavos;
  return grupos;
}

/** Orçamento antigo vira o formato novo (um equipamento com todos os serviços); o novo volta igual. Usado ao abrir para editar. */
export function comEquipamentos(o) {
  if (Array.isArray(o?.equipamentos) && o.equipamentos.length > 0) return { equipamentos: o.equipamentos, itens: (o.itens || []).map((i) => ({ ...i, g: Number.isInteger(i.g) && i.g < o.equipamentos.length ? i.g : 0 })) };
  const [g] = gruposDoOrcamento(o);
  if (!g) return { equipamentos: [], itens: [] };
  const pedido = o?.aparelhosPedido?.[0];
  return {
    equipamentos: [{ texto: g.texto || 'Serviços', aparelhoId: g.aparelhoId, equipamento: pedido?.equipamento || String(g.texto || '').split(' · ')[0] || '', btus: pedido?.btus ?? null }],
    itens: (o.itens || []).map((i) => ({ ...i, g: 0 })),
  };
}

/** Aparelhos do pedido (para o Agendar): um por equipamento, com os serviços dele que existem nos tipos de serviço. */
export function aparelhosPedidoDosGrupos(o, tiposAtivos) {
  return gruposDoOrcamento(o).flatMap((g) => (g.equipamento ? aparelhoDoOrcamento({ equipamento: g.equipamento, btus: g.btus, nomesDeServico: nomesDeServicoDosItens(g.itens, tiposAtivos) }) : []));
}

function limparCondicoes(c = {}) {
  const dias = Number(c.validadeDias);
  return {
    validadeDias: Number.isInteger(dias) && dias >= 1 && dias <= LIMITES.validadeMaxDias ? dias : CONDICOES_PADRAO.validadeDias,
    pagamento: texto(c.pagamento, LIMITES.condicao),
    prazo: texto(c.prazo, LIMITES.condicao),
    garantia: texto(c.garantia, LIMITES.condicao),
    observacoes: String(c.observacoes ?? '').replace(/[ \t]+/g, ' ').trim().slice(0, LIMITES.observacoes),
  };
}

function limparCliente(c = {}) {
  const e = c.endereco && typeof c.endereco === 'object' ? c.endereco : null;
  const endereco = e ? Object.fromEntries(['rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'].map((k) => [k, texto(e[k], 120)])) : null;
  return {
    id: texto(c.id, 60),
    nome: texto(c.nome, LIMITES.nome),
    whatsapp: normalizarWhatsappBR(c.whatsapp ?? '') || '',
    endereco: endereco && linhaDoEndereco(endereco) ? endereco : null,
    referencia: texto(c.referencia, 120),
  };
}

/**
 * Confere e limpa o que o administrador preencheu. `paraEnviar` exige WhatsApp válido, pelo menos um item e todos os valores
 * maiores que zero; o rascunho só exige o nome do cliente.
 * Devolve { valido, erros: { chave: mensagem }, dados }.
 */
export function validarOrcamento(entrada, { paraEnviar = false } = {}) {
  const erros = {};
  const cliente = limparCliente(entrada?.cliente);
  if (cliente.nome.length < 2) erros.nome = 'Escolha o cliente ou digite o nome.';
  if (entrada?.cliente?.whatsapp && !cliente.whatsapp) erros.whatsapp = 'WhatsApp inválido. Digite com DDD, por exemplo (11) 91234-5678.';
  const equipamentos = limparEquipamentos(entrada?.equipamentos);
  const itens = limparItens(entrada?.itens, equipamentos.length);
  const desconto = Number(entrada?.descontoCentavos);
  const totais = totaisDoOrcamento(itens, Number.isInteger(desconto) ? desconto : 0);
  if (Number.isInteger(desconto) && desconto > totais.subtotalCentavos && itens.length > 0) erros.desconto = 'O desconto não pode ser maior que o total dos serviços.';
  if (paraEnviar) {
    if (!cliente.whatsapp && !erros.whatsapp) erros.whatsapp = 'Digite o WhatsApp do cliente para enviar.';
    if (itens.length === 0) erros.itens = 'Adicione pelo menos um serviço.';
    else if (itens.some((i) => i.valorCentavos <= 0)) erros.itens = 'Preencha o valor de todos os serviços.';
    else if (equipamentos.some((_, n) => !itens.some((i) => i.g === n))) erros.itens = 'Todo equipamento precisa de pelo menos um serviço. Adicione um serviço ou remova o equipamento.';
  }
  const aparelhosPedido = limparAparelhosDoPedido(entrada?.aparelhosPedido);
  const dados = {
    cliente,
    equipamentos,
    equipamentoTexto: equipamentos.length > 0 ? texto(equipamentos.map((e) => e.texto).join(' + '), LIMITES.equipamento) : texto(entrada?.equipamentoTexto, LIMITES.equipamento),
    aparelhoId: equipamentos.length > 0 ? equipamentos[0].aparelhoId : texto(entrada?.aparelhoId, 60),
    aparelhosPedido,
    itens,
    descontoCentavos: totais.descontoCentavos,
    totalCentavos: totais.totalCentavos,
    condicoes: limparCondicoes(entrada?.condicoes),
  };
  return { valido: Object.keys(erros).length === 0, erros, dados };
}

// ---------------------------------------------------------------------------------------------------------------------
// Situação, filtros e lista
// ---------------------------------------------------------------------------------------------------------------------

/** 'rascunho' | 'enviado' | 'aprovado' | 'recusado' | 'vencido' (enviado com a validade vencida). */
export function situacaoDoOrcamento(o, hoje = hojeISO()) {
  const status = STATUS_DO_ORCAMENTO.includes(o?.status) ? o.status : 'rascunho';
  if (status === 'enviado' && ehISOValido(o?.validoAte) && o.validoAte < hoje) return 'vencido';
  return status;
}

export const ROTULO_DA_SITUACAO = { rascunho: 'Rascunho', enviado: 'Enviado', aprovado: 'Aprovado', recusado: 'Recusado', vencido: 'Vencido' };
export const TOM_DA_SITUACAO = { rascunho: '', enviado: 'azul', aprovado: 'verde', recusado: 'vermelho', vencido: 'vermelho' };

export const FILTROS_DO_ORCAMENTO = [
  { id: 'aberto', rotulo: 'Em aberto', tom: 'azul', situacoes: ['rascunho', 'enviado'] },
  { id: 'aprovados', rotulo: 'Aprovados', tom: 'verde', situacoes: ['aprovado'] },
  { id: 'perdidos', rotulo: 'Perdidos', tom: 'vermelho', situacoes: ['recusado', 'vencido'] },
  { id: 'todos', rotulo: 'Todos', tom: '', situacoes: null },
];

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Milissegundos de um carimbo (Date, Timestamp do Firestore ou número); 0 se não der. */
export function milissegundos(v) {
  if (!v) return 0;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (v instanceof Date) return v.getTime();
  return Number.isFinite(v) ? v : 0;
}

export function filtrarOrcamentos(lista, filtro = 'aberto', termo = '', hoje = hojeISO()) {
  const f = FILTROS_DO_ORCAMENTO.find((x) => x.id === filtro) || FILTROS_DO_ORCAMENTO[0];
  const busca = semAcento(termo).trim();
  return (lista || [])
    .filter((o) => !f.situacoes || f.situacoes.includes(situacaoDoOrcamento(o, hoje)))
    .filter((o) => !busca || semAcento(o.cliente?.nome).includes(busca) || semAcento(o.numero).includes(busca))
    .sort((a, b) => milissegundos(b.atualizadoEm || b.criadoEm) - milissegundos(a.atualizadoEm || a.criadoEm));
}

export function contarPorFiltro(lista, termo = '', hoje = hojeISO()) {
  return Object.fromEntries(FILTROS_DO_ORCAMENTO.map((f) => [f.id, filtrarOrcamentos(lista, f.id, termo, hoje).length]));
}

/** "Instalação de split + 2 serviços" — resumo curto dos serviços para o cartão da lista. */
export function resumoDosItens(itens) {
  const lista = Array.isArray(itens) ? itens : [];
  if (lista.length === 0) return 'Sem serviços';
  return lista.length === 1 ? lista[0].descricao : `${lista[0].descricao} + ${lista.length - 1} ${lista.length === 2 ? 'serviço' : 'serviços'}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Área e equipamento
// ---------------------------------------------------------------------------------------------------------------------

/** "Ar condicionado · Split 12.000 BTUs · Sala" — a linha do orçamento a partir do aparelho cadastrado. */
export function equipamentoTextoDoAparelho(a) {
  if (!a) return '';
  const equipamento = equipamentoDoAparelho(a) || EQUIPAMENTO_AR;
  const resumo = resumoDoAparelho(a);
  return resumo.startsWith(equipamento) ? resumo : [equipamento, resumo].filter(Boolean).join(' · ');
}

/** Aparelho do orçamento no formato do pedido do cliente, para o Agendar (equipamento, BTUs e os serviços que existem nos tipos). */
export function aparelhoDoOrcamento({ aparelho = null, equipamento = '', btus = null, nomesDeServico = [] }) {
  const nome = equipamento || (aparelho ? equipamentoDoAparelho(aparelho) || EQUIPAMENTO_AR : '');
  if (!nome || nomesDeServico.length === 0) return [];
  const capacidade = ehAr(nome) ? (btus ?? aparelho?.btus ?? null) : null;
  return limparAparelhosDoPedido([{ equipamento: nome, btus: capacidade, dificuldade: '', servicos: nomesDeServico, outros: '' }]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Orçamento a partir do pedido do cliente (caminho 2)
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Rascunho já preenchido com o pedido do cliente: cliente, endereço, "Área e equipamento" e um item por serviço pedido,
 * com o preço de "Tipos de serviço" (catálogo). Serviço sem preço fica com valor 0 para o administrador preencher.
 * Nada é cadastrado: o cliente só entra em Clientes quando o orçamento é aprovado e agendado.
 */
export function orcamentoDoPedidoDoCliente(pedido, catalogo) {
  const aparelhos = limparAparelhosDoPedido(pedido?.aparelhos).slice(0, LIMITES.equipamentos);
  const itens = [];
  aparelhos.forEach((a, g) => {
    for (const servico of a.servicos) {
      if (servico === 'Outros') { itens.push({ descricao: texto(a.outros || 'Outros serviços', LIMITES.descricao), quantidade: 1, valorCentavos: 0, g }); continue; }
      const preco = precoDoServico(catalogo, a.equipamento, servico);
      itens.push({ descricao: texto(servico, LIMITES.descricao), quantidade: 1, valorCentavos: Number.isInteger(preco) ? preco : 0, g });
    }
  });
  const equipamentos = aparelhos.map((a) => ({
    texto: [a.equipamento, ehAr(a.equipamento) && a.btus ? `${new Intl.NumberFormat('pt-BR').format(a.btus)} BTUs` : ''].filter(Boolean).join(' · '),
    aparelhoId: '', equipamento: a.equipamento, btus: ehAr(a.equipamento) && a.btus ? a.btus : null,
  }));
  const equipamentoTexto = equipamentos.map((e) => e.texto).join(' + ');
  return {
    cliente: { id: '', nome: pedido?.nome || '', whatsapp: pedido?.whatsapp || '', endereco: pedido?.endereco || null, referencia: pedido?.referencia || '' },
    equipamentos,
    equipamentoTexto,
    aparelhoId: '',
    aparelhosPedido: aparelhos,
    itens,
    descontoCentavos: 0,
    condicoes: { ...CONDICOES_PADRAO },
    autorizou: pedido?.autorizou === true,
  };
}

/** Serviços do pedido do orçamento que podem ir ao Agendar: os itens cujo nome é um tipo de serviço ativo (os outros são material). */
export function nomesDeServicoDosItens(itens, tiposAtivos) {
  const nomes = [];
  for (const i of itens || []) {
    const t = (tiposAtivos || []).find((x) => semAcento(x.nome) === semAcento(String(i.descricao).replace(/^Aparelho \d+ · /, '')));
    if (t && !nomes.includes(t.nome)) nomes.push(t.nome);
  }
  return nomes;
}

// ---------------------------------------------------------------------------------------------------------------------
// Mensagem do WhatsApp e linhas da prévia
// ---------------------------------------------------------------------------------------------------------------------

/** Linhas de condições que têm texto, na ordem da prévia: [{ rotulo, texto }]. */
export function linhasDeCondicoes(o) {
  const c = o?.condicoes || {};
  return [
    o?.validoAte ? { rotulo: 'Validade', texto: `até ${formatarDataBR(o.validoAte)}` } : null,
    c.pagamento ? { rotulo: 'Pagamento', texto: c.pagamento } : null,
    c.prazo ? { rotulo: 'Prazo', texto: c.prazo } : null,
    c.garantia ? { rotulo: 'Garantia', texto: c.garantia } : null,
    c.observacoes ? { rotulo: 'Observações', texto: c.observacoes } : null,
  ].filter(Boolean);
}

/** Texto do orçamento para o WhatsApp do cliente. */
export function mensagemDoOrcamento(o, { empresa = '' } = {}) {
  const nome = String(o?.cliente?.nome ?? '').split(' ')[0] || 'tudo bem';
  const linhas = [`Olá, ${nome}! Segue o orçamento ${o.numero}${empresa ? ` da ${empresa}` : ''}.`, ''];
  const grupos = gruposDoOrcamento(o);
  const varios = grupos.length > 1;
  if (!varios && grupos[0]?.texto) linhas.push(`🔧 ${grupos[0].texto}`, '');
  grupos.forEach((g, n) => {
    if (varios) linhas.push(`🔧 ${g.texto || 'Serviços'}`);
    for (const i of g.itens) {
      const detalhe = i.quantidade > 1 ? ` (${i.quantidade} × ${formatarReais(i.valorCentavos)})` : '';
      linhas.push(`• ${i.descricao}${detalhe}: ${formatarReais(i.quantidade * i.valorCentavos)}`);
    }
    if (varios) linhas.push(`Subtotal: ${formatarReais(g.subtotalCentavos)}`);
    if (varios && n < grupos.length - 1) linhas.push('');
  });
  const t = totaisDoOrcamento(o.itens, o.descontoCentavos);
  if (t.descontoCentavos > 0) linhas.push(`Desconto: − ${formatarReais(t.descontoCentavos)}`);
  linhas.push('', `*Total: ${formatarReais(t.totalCentavos)}*`, '');
  for (const l of linhasDeCondicoes(o)) linhas.push(`${l.rotulo}: ${l.texto}`);
  linhas.push('', 'Qualquer dúvida, é só responder esta mensagem.');
  return linhas.join('\n');
}

/** Nome do arquivo do PDF: "Orcamento-ORC-261226-A7-Maria-Souza.pdf". */
export function nomeDoPdf(o) {
  const cliente = String(o?.cliente?.nome ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  return `Orcamento-${o?.numero || 'novo'}${cliente ? `-${cliente}` : ''}.pdf`;
}


// =============================================================================
// PÁGINA PÚBLICA DO ORÇAMENTO (Pacote 91)
// =============================================================================
// O cliente abre "#/q/<código>" sem login. O que ele vê é uma CÓPIA guardada no link curto (linksCurtos, tipo 'orcamento'):
// nome do cliente, equipamento, itens, total, condições e o WhatsApp DA EMPRESA. Nunca o telefone nem o endereço do cliente.
// A cópia usa chaves curtas para caber no limite do link (8.000 letras).

/** Limite do texto da cópia pública (o mesmo das regras do Firestore). */
export const LIMITE_COPIA_PUBLICA = 8000;

/** Há vários equipamentos (ou um com título)? Então a cópia pública leva os títulos. */
const gruposComTitulo = (o) => Array.isArray(o?.equipamentos) && o.equipamentos.length > 0;

/** Texto (JSON) da cópia pública do orçamento. */
export function copiaPublicaDoOrcamento(o, { empresa = '', telefone = '', emitidoEm = '' } = {}) {
  const c = o.condicoes || {};
  return JSON.stringify({
    v: 1, n: o.numero, e: texto(empresa, 100), t: String(telefone || '').replace(/\D/g, '').slice(0, 15), c: texto(o.cliente?.nome, LIMITES.nome),
    q: texto(o.equipamentoTexto, LIMITES.equipamento),
    // Pacote 93: g = os títulos dos equipamentos; cada serviço leva o número do seu equipamento (4º valor). Sem g = orçamento de um grupo só.
    ...(gruposComTitulo(o) ? { g: gruposDoOrcamento(o).map((g) => texto(g.texto, LIMITES.equipamento)) } : {}),
    i: gruposDoOrcamento(o).flatMap((g, n) => g.itens.map((i) => [texto(i.descricao, LIMITES.descricao), i.quantidade, i.valorCentavos, n])),
    d: o.descontoCentavos || 0, tt: o.totalCentavos || 0,
    k: [texto(c.pagamento, LIMITES.condicao), texto(c.prazo, LIMITES.condicao), texto(c.garantia, LIMITES.condicao), texto(c.observacoes, LIMITES.observacoes)],
    va: o.validoAte || '', em: emitidoEm || '',
  });
}

/** Lê a cópia pública (vem da internet: confere tudo). Devolve um objeto no formato do orçamento, ou null se estiver estragada. */
export function orcamentoDaCopiaPublica(json) {
  let d;
  try { d = JSON.parse(json); } catch { return null; }
  if (!d || d.v !== 1 || typeof d.n !== 'string' || !/^ORC-\d{6}-[A-Z]{2}$/.test(d.n) || !Array.isArray(d.i) || d.i.length > LIMITES.itens) return null;
  const inteiro = (n, max) => (Number.isInteger(n) && n >= 0 && n <= max ? n : null);
  const titulos = Array.isArray(d.g) ? d.g.slice(0, LIMITES.equipamentos).map((t) => texto(t, LIMITES.equipamento) || 'Equipamento') : [];
  const itens = [];
  for (const x of d.i) {
    if (!Array.isArray(x)) return null;
    const quantidade = inteiro(x[1], LIMITES.quantidadeMaxima); const valorCentavos = inteiro(x[2], LIMITES.valorMaximoCentavos);
    if (quantidade === null || valorCentavos === null) return null;
    const item = { descricao: texto(x[0], LIMITES.descricao), quantidade, valorCentavos };
    if (titulos.length > 0) item.g = Number.isInteger(x[3]) && x[3] >= 0 && x[3] < titulos.length ? x[3] : 0;
    itens.push(item);
  }
  const k = Array.isArray(d.k) ? d.k : [];
  return {
    numero: d.n, empresa: texto(d.e, 100), telefone: String(d.t ?? '').replace(/\D/g, '').slice(0, 15), cliente: { nome: texto(d.c, LIMITES.nome) },
    equipamentoTexto: texto(d.q, LIMITES.equipamento), equipamentos: titulos.map((t) => ({ texto: t, aparelhoId: '', equipamento: '', btus: null })), itens, descontoCentavos: inteiro(d.d, LIMITES.valorMaximoCentavos) ?? 0, totalCentavos: inteiro(d.tt, LIMITES.valorMaximoCentavos) ?? 0,
    condicoes: { pagamento: texto(k[0], LIMITES.condicao), prazo: texto(k[1], LIMITES.condicao), garantia: texto(k[2], LIMITES.condicao), observacoes: texto(k[3], LIMITES.observacoes) },
    validoAte: ehISOValido(d.va) ? d.va : '', emitidoEm: ehISOValido(d.em) ? d.em : '',
  };
}

/** Situação que o cliente vê: 'aberto' | 'aprovado' | 'recusado' | 'vencido' (decidido vale mais que vencido). */
export function situacaoParaOCliente({ validoAte = '', decisao = '' } = {}, hoje = hojeISO()) {
  if (decisao === 'aprovado' || decisao === 'recusado') return decisao;
  return validoAte && validoAte < hoje ? 'vencido' : 'aberto';
}

/** Mensagem curta do WhatsApp quando há link (o orçamento completo está na página; o PDF vai à parte, pelo ⋮). */
export function mensagemDoOrcamentoComLink(o, { empresa = '', link = '' } = {}) {
  const nome = String(o?.cliente?.nome ?? '').split(' ')[0] || 'tudo bem';
  const t = totaisDoOrcamento(o.itens, o.descontoCentavos);
  const linhas = [`Olá, ${nome}! Segue o orçamento ${o.numero}${empresa ? ` da ${empresa}` : ''}.`, '', `*Total: ${formatarReais(t.totalCentavos)}*`];
  if (o.validoAte) linhas.push(`Válido até ${formatarDataBR(o.validoAte)}.`);
  linhas.push('', 'Veja os detalhes e aprove por aqui:', link);
  return linhas.join('\n');
}
