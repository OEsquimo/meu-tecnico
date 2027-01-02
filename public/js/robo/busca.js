// =============================================================================
// BUSCA DO TÉCNICO BOT — encontra, na biblioteca, a resposta que combina com a pergunta
// =============================================================================
// Tudo local, sem internet e sem serviço externo. Funções puras (testadas em testes/unitarios/robo.test.mjs).
// Reconhece: maiúsculas/acentos, erros simples de digitação (distância de edição pequena), plural, sinônimos
// (marcar = agendar) e dá mais peso a palavras raras. Se a confiança for baixa, devolve null: o robô NÃO inventa.
// =============================================================================

import { BIBLIOTECA } from './biblioteca.js';
import { SUGESTOES, SEM_BOTAO_NA_TELA } from './sugestoes.js';

/** Confiança mínima para responder (abaixo disso o robô diz que não encontrou). */
export const CONFIANCA_MINIMA = 0.42;
/** Parte (por peso) das palavras da pergunta que precisa existir na entrada. */
export const COBERTURA_MINIMA = 0.5;

const PARADAS = new Set((
  'a o as os um uma uns umas de do da dos das em no na nos nas por pra para com sem que e ou eu me meu minha meus minhas '
  + 'como faco fazer fazendo posso pode podem quero queria preciso gostaria quais qual onde quando se sao ser esta estao '
  + 'isso isto esse essa aqui la mais muito tem ter tenho ha ao aos ainda ja so sobre favor por vez tudo todo toda '
  + 'funciona funcionam e eh ta mim voce vc ola oi bom boa dia tarde noite obrigado obrigada ajuda ajudar ajudo duvida'
).split(' '));

// Palavras com o mesmo sentido viram uma só (aplicado na pergunta e na biblioteca).
const SINONIMOS = {
  marcar: 'agendar', marcacao: 'agendar', agendamento: 'agendar', agendado: 'agendar', agendada: 'agendar', remarcar: 'reagendar',
  incluir: 'cadastrar', registrar: 'cadastrar', criar: 'cadastrar', cadastro: 'cadastrar', novo: 'cadastrar', nova: 'cadastrar', adicionar: 'cadastrar',
  apagar: 'excluir', remover: 'excluir', deletar: 'excluir', tirar: 'excluir',
  alterar: 'editar', corrigir: 'editar', modificar: 'editar', mudar: 'editar', trocar: 'editar',
  finalizar: 'concluir', terminar: 'concluir', encerrar: 'concluir', conclusao: 'concluir', concluido: 'concluir', concluida: 'concluir',
  freguês: 'cliente', fregues: 'cliente', consumidor: 'cliente',
  celular: 'telefone', fone: 'telefone', zap: 'whatsapp', whats: 'whatsapp', wpp: 'whatsapp',
  funcionario: 'tecnico', colaborador: 'tecnico', ajudante: 'tecnico',
  dinheiro: 'valor', preco: 'valor', cobranca: 'cobrar', pagamento: 'pago', pagar: 'pago', paguei: 'pago', quitar: 'pago',
  btus: 'btu', ar: 'aparelho', split: 'aparelho', equipamento: 'aparelho', condicionado: 'aparelho',
  senha: 'senha', logar: 'entrar', login: 'entrar', logout: 'sair', desconectar: 'sair',
  copia: 'backup', exportar: 'backup', restaurar: 'backup', importar: 'backup',
  calendario: 'agenda', compromisso: 'agenda',
  lucros: 'lucro', ganho: 'lucro', ganhei: 'lucro', faturei: 'faturamento', faturamento: 'financeiro',
  orcar: 'orcamento', proposta: 'orcamento',
  feriado: 'folga', folgas: 'folga', ferias: 'folga',
  abrir: 'abrir', consertar: 'editar',
};

export function normalizar(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function raiz(p) {
  let q = p;
  if (q.length > 4 && q.endsWith('s')) q = q.slice(0, -1);
  if (q.length > 5 && q.endsWith('es')) q = q.slice(0, -2);
  return q;
}

/** Palavras úteis da frase, já sem acento, sem plural e com sinônimos unificados. */
export function tokens(texto, { manterParadas = false } = {}) {
  const saida = [];
  for (const bruta of normalizar(texto).split(' ')) {
    if (!bruta) continue;
    if (!manterParadas && PARADAS.has(bruta)) continue;
    const sin = SINONIMOS[bruta] || SINONIMOS[raiz(bruta)] || raiz(bruta);
    if (!manterParadas && PARADAS.has(sin)) continue;
    saida.push(sin);
  }
  return saida;
}

/** Distância de edição (Levenshtein) com corte: devolve limite+1 se passar do limite. */
export function distancia(a, b, limite = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limite) return limite + 1;
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const atual = [i];
    let minimo = i;
    for (let j = 1; j <= b.length; j += 1) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + custo);
      if (atual[j] < minimo) minimo = atual[j];
    }
    if (minimo > limite) return limite + 1;
    anterior = atual;
  }
  return anterior[b.length];
}

/** 1 = igual, 0.8 = erro de digitação, 0 = diferente. */
function parecido(a, b) {
  if (a === b) return 1;
  if (a.length < 5 || b.length < 5) return 0; // palavras curtas só valem iguais
  const limite = a.length >= 8 && b.length >= 8 ? 2 : 1;
  return distancia(a, b, limite) <= limite ? 0.8 : 0;
}

// -----------------------------------------------------------------------------
// Índice (calculado uma vez por biblioteca)
// -----------------------------------------------------------------------------
function montarIndice(biblioteca) {
  const itens = biblioteca.map((e) => {
    const chaves = new Set();
    [...e.palavras, e.titulo].forEach((p) => tokens(p).forEach((t) => chaves.add(t)));
    const perguntas = e.perguntas.map((p) => new Set(tokens(p)));
    return { entrada: e, chaves, perguntas };
  });
  const df = new Map();
  for (const it of itens) {
    const todos = new Set([...it.chaves, ...it.perguntas.flatMap((s) => [...s])]);
    todos.forEach((t) => df.set(t, (df.get(t) || 0) + 1));
  }
  return { itens, df, total: itens.length };
}
const indices = new WeakMap();
function indiceDe(biblioteca) {
  if (!indices.has(biblioteca)) indices.set(biblioteca, montarIndice(biblioteca));
  return indices.get(biblioteca);
}

function pesoDe(indice, token) {
  const f = indice.df.get(token) || 0.5;
  return Math.log(1 + indice.total / f);
}

export function rotaCombina(padroes, rota) {
  if (!rota) return false;
  // "/dono+" = "/dono" e tudo que vem depois dele
  return padroes.some((p) => (p.endsWith('+') ? rota === p.slice(0, -1) || rota.startsWith(`${p.slice(0, -1)}/`) : p === rota));
}

/** Quem pode receber cada entrada: o administrador também recebe o que é do técnico. */
export function perfisDoUsuario(s) {
  const perfis = new Set();
  if (!s || s.estado === 'visitante' || s.estado === 'iniciando' || s.estado === 'carregando') perfis.add('visitante');
  else if (s.estado === 'dono') perfis.add('dono');
  else {
    if (s.papel === 'admin') { perfis.add('admin'); perfis.add('tecnico'); }
    else if (s.papel === 'tecnico') perfis.add('tecnico');
    else perfis.add('visitante');
    if (s.ehDonoApp) perfis.add('dono');
  }
  return perfis;
}

/**
 * Procura a melhor resposta.
 * @returns {{ entrada, confianca, outras: Array } | null}  null = não encontrei com segurança
 */
export function perguntar(pergunta, { perfis = new Set(['visitante']), rota = '', textoDaTela = '', biblioteca = BIBLIOTECA } = {}) {
  const q = tokens(pergunta);
  if (q.length === 0) return null;
  const indice = indiceDe(biblioteca);
  const unicos = [...new Set(q)];
  const textoTela = new Set(tokens(textoDaTela));
  const pesoTotal = unicos.reduce((s, t) => s + pesoDe(indice, t), 0) || 1;

  const pontuadas = [];
  for (const it of indice.itens) {
    if (!it.entrada.perfis.some((p) => perfis.has(p))) continue;
    if (it.entrada.exclusivo && perfis.has('admin')) continue; // resposta feita só para quem NÃO é administrador
    let somaChaves = 0;
    let acertos = 0;
    for (const t of unicos) {
      let melhor = 0;
      for (const c of it.chaves) {
        const v = parecido(t, c);
        if (v > melhor) melhor = v;
        if (melhor === 1) break;
      }
      if (melhor > 0) acertos += 1;
      somaChaves += melhor * pesoDe(indice, t);
    }
    if (acertos === 0) continue;
    const porPalavras = somaChaves / pesoTotal;
    if (unicos.length >= 2 && porPalavras < COBERTURA_MINIMA) continue; // palavras demais sem correspondência: melhor não arriscar
    let melhorPergunta = 0;
    for (const set of it.perguntas) {
      if (set.size === 0) continue;
      let comum = 0;
      for (const t of unicos) {
        let m = 0;
        for (const c of set) { const v = parecido(t, c); if (v > m) m = v; if (m === 1) break; }
        comum += m;
      }
      const sim = comum / Math.max(unicos.length, set.size * 0.6);
      if (sim > melhorPergunta) melhorPergunta = Math.min(1, sim);
    }
    let pontos = porPalavras * 0.65 + melhorPergunta * 0.35;
    if (rotaCombina(it.entrada.rotas, rota)) pontos += 0.12; // a tela atual desempata
    if ([...it.chaves].some((c) => textoTela.has(c))) pontos += 0.03; // o que está escrito na tela também ajuda um pouco
    pontuadas.push({ entrada: it.entrada, confianca: pontos });
  }
  pontuadas.sort((a, b) => b.confianca - a.confianca);
  const melhor = pontuadas[0];
  if (!melhor || melhor.confianca < CONFIANCA_MINIMA) return null;
  const outras = pontuadas.slice(1, 3).filter((p) => p.confianca >= CONFIANCA_MINIMA && p.confianca >= melhor.confianca - 0.12);
  return { entrada: melhor.entrada, confianca: melhor.confianca, outras: outras.map((p) => p.entrada) };
}

/**
 * Perguntas sugeridas para a tela atual (Pacote 113): SÓ as da tela e do perfil — nunca enchimento com assuntos de outras telas.
 * Vêm de sugestoes.js (curadas por tela); entrada sem lista usa as 2 primeiras perguntas dela.
 */
export function sugestoesDaRota(rota, perfis, biblioteca = BIBLIOTECA, limite = 8) {
  const daRota = biblioteca.filter((e) => e.perfis.some((p) => perfis.has(p)) && !(e.exclusivo && perfis.has('admin')) && rotaCombina(e.rotas || [], rota) && !SEM_BOTAO_NA_TELA.has(e.id));
  const saida = [];
  for (const e of daRota) {
    const lista = SUGESTOES[e.id] || e.perguntas.slice(0, 2).map((p) => p.charAt(0).toUpperCase() + p.slice(1) + '?');
    for (const frase of lista) if (!saida.includes(frase)) saida.push(frase);
  }
  return saida.slice(0, limite);
}
