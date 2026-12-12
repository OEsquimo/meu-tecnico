// =============================================================================
// PRESTADORES (Beta) — regras puras do perfil (Pacote 52)
// =============================================================================
// Um perfil por empresa (o administrador é o prestador). Sem fotos. Documento: prestadores/{empresaId}.
//   naRede           : false depois de "Sair da rede" (o documento fica, para guardar o histórico)
//   ativo            : o administrador liga/pausa o recebimento de indicações
//   pausadoPeloDono  : o dono do app pausa; o administrador não consegue desfazer
// Só aparece nas escolhas de indicação quem está na rede, ligado e não pausado pelo dono.
// =============================================================================

import { normalizarWhatsappBR } from './telefone.js';

export const MAXIMO_NOME = 60;
export const MAXIMO_SERVICOS = 10;
export const MAXIMO_NOME_SERVICO = 40;
export const MAXIMO_ATENDE = 120;
export const MAXIMO_SOBRE = 200;

/** Onde o prestador atua (Pacote 59). É o mesmo tipo de atendimento da oportunidade. */
export const AREAS_DE_ATUACAO = { residencial: 'Residencial', comercial: 'Comercial', industrial: 'Industrial' };
export const TODAS_AS_AREAS = Object.keys(AREAS_DE_ATUACAO);

/** Serviços da rede (Pacote 60): três fixos para todas as empresas + "Todos" (qualquer serviço de ar condicionado). */
export const SERVICOS_FIXOS = ['Instalação de ar condicionado', 'Limpeza de ar condicionado', 'Manutenção de ar condicionado'];
export const ROTULO_TODOS_OS_SERVICOS = 'Todos os serviços de ar condicionado';

/** Outros equipamentos (Pacote 61): geladeira e chopeira. "Todos os serviços de ar condicionado" NÃO cobre estes. */
export const OUTROS_SERVICOS_FIXOS = ['Geladeira / freezer', 'Chopeira / câmara fria / balcão'];
export const MAXIMO_OUTROS = 10;
export const MAXIMO_OUTROS_DIGITADOS = 5;

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Cadastro antigo (lista própria da empresa, de antes do Pacote 60) lido no formato novo: "Instalação…", "Limpeza…" e
 * "Manutenção…" viram os fixos; qualquer outro serviço (carga de gás, visita técnica…) vira "Todos os serviços".
 * Só na leitura: o documento é regravado no formato novo quando o perfil é salvo.
 */
export function normalizarServicosDoPrestador(p) {
  if (!p) return p;
  const fixos = []; let todos = p.todosServicos === true;
  for (const s of p.servicos || []) {
    const n = semAcento(s);
    const f = SERVICOS_FIXOS.find((x) => semAcento(x) === n) || (n.startsWith('instala') ? SERVICOS_FIXOS[0] : n.startsWith('limpeza') ? SERVICOS_FIXOS[1] : n.startsWith('manuten') ? SERVICOS_FIXOS[2] : null);
    if (f) { if (!fixos.includes(f)) fixos.push(f); } else todos = true;
  }
  return { ...p, servicos: todos ? [] : fixos, todosServicos: todos };
}

const texto = (v) => String(v ?? '').trim();

/** Valida o formulário do perfil. Devolve { valido, erros, dados } como as outras validações. */
export function validarPerfil({ nome, servicos, atende, whatsapp, sobre, ativo, areas, todosServicos, outros, outroTexto }) {
  const erros = {};
  const n = texto(nome);
  if (n.length < 2) erros.nome = 'Digite o nome que aparece na rede.';
  else if (n.length > MAXIMO_NOME) erros.nome = `O nome está muito longo (máximo ${MAXIMO_NOME} letras).`;

  const todos = todosServicos === true || todosServicos === 'on' || todosServicos === 'true';
  const lista = [...new Set((Array.isArray(servicos) ? servicos : servicos ? [servicos] : []).map(texto).filter(Boolean))];
  // Outros serviços (Pacote 61): os fixos marcados + os que a pessoa digitou (separados por vírgula)
  const digitados = String(outroTexto ?? '').split(/[,;\n]/).map(texto).filter(Boolean);
  const listaOutros = [];
  for (const o of [...(Array.isArray(outros) ? outros : outros ? [outros] : []).map(texto).filter((x) => OUTROS_SERVICOS_FIXOS.includes(x)), ...digitados]) {
    if (!listaOutros.some((x) => semAcento(x) === semAcento(o))) listaOutros.push(o);
  }
  if (digitados.length > MAXIMO_OUTROS_DIGITADOS) erros.outroTexto = `Digite no máximo ${MAXIMO_OUTROS_DIGITADOS} outros serviços.`;
  else if (digitados.some((x) => x.length > MAXIMO_NOME_SERVICO)) erros.outroTexto = `Cada serviço digitado tem no máximo ${MAXIMO_NOME_SERVICO} letras.`;
  else if (listaOutros.length > MAXIMO_OUTROS) erros.outros = `Escolha no máximo ${MAXIMO_OUTROS} outros serviços.`;

  if (todos || listaOutros.length > 0) {
    // "Todos" faz qualquer serviço de ar condicionado; "Outros serviços" já conta como serviço que faz
    if (!todos && lista.length > MAXIMO_SERVICOS) erros.servicos = `Escolha no máximo ${MAXIMO_SERVICOS} serviços.`;
  }
  else if (lista.length === 0) erros.servicos = 'Escolha ao menos um serviço que você faz.';
  else if (lista.length > MAXIMO_SERVICOS) erros.servicos = `Escolha no máximo ${MAXIMO_SERVICOS} serviços.`;
  else if (lista.some((s) => s.length > MAXIMO_NOME_SERVICO)) erros.servicos = 'Um dos nomes de serviço é longo demais.';

  // quem não informa a área (cadastros antigos) atua em todas
  const listaAreas = areas === undefined ? [...TODAS_AS_AREAS] : [...new Set((Array.isArray(areas) ? areas : areas ? [areas] : []).map(texto))].filter((x) => TODAS_AS_AREAS.includes(x));
  if (listaAreas.length === 0) erros.areas = 'Marque onde você atua: residencial, comercial ou industrial.';

  const a = texto(atende);
  if (a.length < 2) erros.atende = 'Informe a cidade (e bairros, se quiser) que você atende.';
  else if (a.length > MAXIMO_ATENDE) erros.atende = `Texto muito longo (máximo ${MAXIMO_ATENDE} letras).`;

  let zap = '';
  if (!texto(whatsapp)) erros.whatsapp = 'Informe seu WhatsApp. É por ele que o dono fala com você.';
  else {
    zap = normalizarWhatsappBR(whatsapp);
    if (!zap) { erros.whatsapp = 'Número inválido. Digite com DDD, por exemplo (11) 91234-5678.'; zap = ''; }
  }

  const s = texto(sobre);
  if (s.length > MAXIMO_SOBRE) erros.sobre = `Máximo ${MAXIMO_SOBRE} letras (você digitou ${s.length}).`;

  return { valido: Object.keys(erros).length === 0, erros, dados: { nome: n, servicos: todos ? lista.slice(0, MAXIMO_SERVICOS) : lista, todosServicos: todos, outros: listaOutros, areas: listaAreas, atende: a, whatsapp: zap, sobre: s, ativo: ativo !== false && ativo !== 'pausado' } };
}

/**
 * Situação do perfil para as telas:
 *   'sem' (nunca criou) | 'saiu' (saiu da rede) | 'ligado' | 'pausado' (pelo administrador) | 'pausado-dono'
 */
export function situacaoDoPerfil(perfil) {
  if (!perfil) return 'sem';
  if (perfil.naRede === false) return 'saiu';
  if (perfil.pausadoPeloDono === true) return 'pausado-dono';
  if (perfil.ativo === false) return 'pausado';
  return 'ligado';
}

/** Áreas em que atua. Cadastro antigo (sem o campo) atua em todas. */
export const areasDoPrestador = (p) => (Array.isArray(p?.areas) && p.areas.length > 0 ? p.areas : TODAS_AS_AREAS);

/** Atende este tipo de atendimento? Tipos antigos (ex.: "urgente") não filtram ninguém. */
export const atendeArea = (p, tipo) => !TODAS_AS_AREAS.includes(tipo) || areasDoPrestador(p).includes(tipo);

/** Texto curto dos serviços do prestador. */
export const resumoDosServicos = (p) => [p?.todosServicos === true ? 'Todos os serviços' : (p?.servicos || []).join(', '), ...(p?.outros || [])].filter(Boolean).join(', ');

/** Prestador cadastrado pelo dono, sem login: recebe só pelo WhatsApp (Pacote 59). */
export const ehPrestadorExterno = (p) => p?.externo === true;

/** Código do prestador sem login (vira o id do documento): "ext-" + 12 letras minúsculas/números. */
export function gerarIdExterno(sorteio = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))) {
  const alfabeto = 'abcdefghijkmnpqrstuvwxyz23456789';
  return `ext-${Array.from(sorteio(12), (b) => alfabeto[b % alfabeto.length]).join('')}`;
}

/** Recebe indicações? (aparece nas escolhas do dono) */
export const recebeIndicacoes = (perfil) => situacaoDoPerfil(perfil) === 'ligado';

export const ROTULOS_DA_SITUACAO = { ligado: 'Ligado', pausado: 'Pausado', 'pausado-dono': 'Pausado pelo dono', saiu: 'Saiu da rede', sem: '' };
export const TONS_DA_SITUACAO = { ligado: 'verde', pausado: 'amarelo', 'pausado-dono': 'vermelho', saiu: '', sem: '' };

/** Filtro da lista do dono: 'todos' | 'ligados' | 'pausados' (já sem quem saiu da rede) e busca por nome/cidade. */
export function filtrarPrestadores(lista, { filtro = 'todos', busca = '' } = {}) {
  const q = texto(busca).toLowerCase();
  return lista
    .filter((p) => p.naRede !== false)
    .filter((p) => (filtro === 'ligados' ? recebeIndicacoes(p) : filtro === 'pausados' ? !recebeIndicacoes(p) : true))
    .filter((p) => !q || `${p.nome} ${p.empresaNome} ${p.atende}`.toLowerCase().includes(q))
    .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
}
