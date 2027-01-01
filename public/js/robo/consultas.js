// =============================================================================
// CONSULTAS — o robô entende perguntas sobre agenda, horários e clientes (Pacote 108)
// =============================================================================
// Parte PURA (sem banco e sem tela): entende a frase e organiza os resultados. Quem lê os dados reais é dados.js, que usa as
// MESMAS funções de serviços/clientes que o app já usa (e as mesmas regras de permissão). Só leitura: nada é gravado aqui.
// =============================================================================

import { normalizar } from './busca.js';
import { ehPergunta, interpretarData, interpretarHora, interpretarTelefone } from './interpretar.js';

const leve = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const dois = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const deISO = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
const somar = (s, n) => { const d = deISO(s); d.setDate(d.getDate() + n); return iso(d); };
const NOMES_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const NOMES_DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export function rotuloDoDia(s) {
  const d = deISO(s);
  const n = NOMES_DIAS[d.getDay()];
  return `${n.charAt(0).toUpperCase()}${n.slice(1)}, ${d.getDate()} de ${NOMES_MESES[d.getMonth()]}`;
}
const valido = (a, m, d) => { const x = new Date(a, m - 1, d); return x.getFullYear() === a && x.getMonth() === m - 1 && x.getDate() === d; };

/**
 * Período pedido na frase: { tipo: 'dia'|'semana'|'mes', de, ate (exclusivo), rotulo } ou
 * { passada: true, dia, opcoes: [{ rotulo, frase }] } quando "dia N" já passou neste mês (a regra é perguntar).
 * Sem data na frase: null.
 */
export function interpretarPeriodo(texto, hoje) {
  const t = leve(texto);
  const base = deISO(hoje);
  const segunda = (s) => { const d = deISO(s); const sub = (d.getDay() + 6) % 7; return somar(s, -sub); };
  if (/\bproxima semana\b|\bsemana que vem\b/.test(t)) { const de = somar(segunda(hoje), 7); return { tipo: 'semana', de, ate: somar(de, 7), rotulo: `Semana de ${deISO(de).getDate()}/${dois(deISO(de).getMonth() + 1)}` }; }
  if (/\b(esta|essa|nesta|nessa|desta|dessa) semana\b/.test(t)) { const de = segunda(hoje); return { tipo: 'semana', de, ate: somar(de, 7), rotulo: `Semana de ${deISO(de).getDate()}/${dois(deISO(de).getMonth() + 1)}` }; }
  if (/\bproximo mes\b|\bmes que vem\b/.test(t)) { const d = new Date(base.getFullYear(), base.getMonth() + 1, 1); const f = new Date(d.getFullYear(), d.getMonth() + 1, 1); return { tipo: 'mes', de: iso(d), ate: iso(f), rotulo: `${NOMES_MESES[d.getMonth()]} de ${d.getFullYear()}` }; }
  if (/\b(este|esse|neste|nesse|deste|desse) mes\b/.test(t) && !/\bdia\s+\d/.test(t)) { const d = new Date(base.getFullYear(), base.getMonth(), 1); const f = new Date(d.getFullYear(), d.getMonth() + 1, 1); return { tipo: 'mes', de: iso(d), ate: iso(f), rotulo: `${NOMES_MESES[d.getMonth()]} de ${d.getFullYear()}` }; }
  // "dia 2" sozinho: mês corrente; se já passou, pergunta
  const soDia = t.match(/\bdia\s+(\d{1,2})\b(?!\s*(?:\/|-|de\s+[a-z]))/);
  if (soDia) {
    const dia = Number(soDia[1]);
    const a = base.getFullYear(); const m = base.getMonth() + 1;
    if (!valido(a, m, dia)) return null;
    const alvo = `${a}-${dois(m)}-${dois(dia)}`;
    if (alvo < hoje) {
      const prox = new Date(a, m, 1);
      const opcoes = [{ rotulo: `Dia ${dia} de ${NOMES_MESES[m - 1]} (passou)`, frase: `agendamentos do dia ${dia} de ${NOMES_MESES[m - 1]} de ${a}` }];
      if (valido(prox.getFullYear(), prox.getMonth() + 1, dia)) opcoes.push({ rotulo: `Dia ${dia} de ${NOMES_MESES[prox.getMonth()]}`, frase: `agendamentos do dia ${dia} de ${NOMES_MESES[prox.getMonth()]} de ${prox.getFullYear()}` });
      return { passada: true, dia, opcoes };
    }
    return { tipo: 'dia', de: alvo, ate: somar(alvo, 1), rotulo: rotuloDoDia(alvo) };
  }
  // "2 de janeiro de 2027": ano explícito
  const comAno = t.match(/\b(\d{1,2})\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+de\s+(\d{4})\b/);
  if (comAno) {
    const mes = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'].indexOf(comAno[2]) + 1;
    const a = Number(comAno[3]); const d = Number(comAno[1]);
    if (!valido(a, mes, d)) return null;
    const alvo = `${a}-${dois(mes)}-${dois(d)}`;
    return { tipo: 'dia', de: alvo, ate: somar(alvo, 1), rotulo: rotuloDoDia(alvo) };
  }
  const data = interpretarData(texto, hoje);
  if (data) return { tipo: 'dia', de: data, ate: somar(data, 1), rotulo: rotuloDoDia(data) };
  return null;
}

/** 'manha' | 'tarde' | 'noite' | null (só quando a frase fala do período, sem hora marcada). */
export function periodoDoDia(texto) {
  const t = leve(texto);
  if (/\b\d{1,2}\s*(?::|h)/.test(t)) return null;
  if (/\bmanha\b/.test(t)) return 'manha';
  if (/\btarde\b/.test(t)) return 'tarde';
  if (/\bnoite\b/.test(t)) return 'noite';
  return null;
}

/** Situação pedida: 'agendado' | 'concluido' | 'cancelado' | 'todos' | null. */
export function situacaoPedida(texto) {
  const t = leve(texto);
  if (/\bconcluid/.test(t)) return 'concluido';
  if (/\bcancelad/.test(t)) return 'cancelado';
  if (/\btodos os (servicos|agendamentos|atendimentos)\b|\bcom todos os status\b/.test(t)) return 'todos';
  if (/\bagendad/.test(t)) return 'agendado';
  return null;
}

const PALAVRA_DE_AGENDA = /\b(agendamentos?|agenda|atendimentos?|compromissos?|marcad[oa]s?|servicos?|clientes? (?:vou|vamos) atender|visitas?)\b/;
const PEDIDO_DE_CONSULTA = /\b(quais|qual|mostre|mostrar|me mostre|ver|veja|quero ver|lista|listar|liste|o que|que horas|quem|quantos?|tenho|tem|como esta|consultar|consulte|existe)\b/;
const TEM_REFERENCIA_DE_TEMPO = /\b(hoje|amanha|depois de amanha|dia\s+\d|\d{1,2}\s*[\/-]\s*\d{1,2}|\d{1,2}\s+de\s+[a-z]+|segunda|terca|quarta|quinta|sexta|sabado|domingo|semana|mes|manha|tarde|noite|\d{1,2}\s*(?::|h|horas?)\b|meio dia|esse dia|essa data|nesse dia|nessa data|neste dia)\b/;

/**
 * A frase é uma CONSULTA? Devolve:
 *  { tipo: 'agenda', periodo, hora, parteDoDia, situacao, tecnico } | { tipo: 'livres', periodo, hora, parteDoDia } |
 *  { tipo: 'cliente', alvo: 'dados'|'telefone'|'aparelhos'|'historico', texto } | null.
 * "Como agendar um serviço?" e "agendamento para João amanhã 14h" (que preenche) NÃO são consultas.
 */
export function interpretarConsulta(texto, hoje) {
  if (!texto) return null;
  const t = leve(texto);
  if (/^(como (?!esta)|onde|por que|porque)\b/.test(t) && !/\b(horarios? (livres?|disponiveis?))\b/.test(t)) return null;
  // ---- cliente: telefone, endereço, aparelhos, histórico
  const alvoCliente = (() => {
    if (/\bhistorico\b|\b(servicos|atendimentos) (do|da|de) cliente\b|\bja fez\b|\bultimos servicos\b/.test(t) && !/\bdia\b|\bamanha\b|\bhoje\b/.test(t)) return 'historico';
    if (/\b(aparelhos?|equipamentos?) d[aeo]s?\b|\baparelhos? do cliente\b/.test(t)) return 'aparelhos';
    if (/\b(telefone|whatsapp|zap|celular|numero) d[aeo]s?\b/.test(t)) return 'telefone';
    if (/\b(buscar|busque|procurar|procure|consultar|consulte|achar|encontrar|localizar|abrir|abra|dados d[aeo]|ficha d[aeo]|mostrar|mostre|ver)\b/.test(t) && /\bcliente\b/.test(t)) return 'dados';
    if (/\b(buscar|busque|procurar|procure|consultar|consulte|achar|encontrar|localizar)\b/.test(t) && interpretarTelefone(texto)) return 'dados';
    return null;
  })();
  if (alvoCliente && !(PALAVRA_DE_AGENDA.test(t) && TEM_REFERENCIA_DE_TEMPO.test(t) && alvoCliente !== 'historico')) return { tipo: 'cliente', alvo: alvoCliente, texto };
  // ---- horários livres / ocupados
  const livres = /\bhorarios?\b.*\b(livres?|disponiveis?|vagos?|ocupados?)\b|\b(livres?|disponiveis?|vagos?)\b.*\bhorarios?\b|\bhorarios? (livres?|disponiveis?|vagos?|ocupados?)\b/.test(t) || /\bquais horarios\b/.test(t);
  const periodo = interpretarPeriodo(texto, hoje);
  const parteDoDia = periodoDoDia(texto);
  const hora = interpretarHora(texto);
  if (livres) return { tipo: 'livres', periodo: periodo?.passada ? periodo : (periodo || { tipo: 'dia', de: hoje, ate: somar(hoje, 1), rotulo: rotuloDoDia(hoje) }), hora, parteDoDia, ocupados: /\bocupados?\b/.test(t) };
  // ---- agenda
  const soAgendaDoPeriodo = /^(agendamentos?|agenda|atendimentos?|servicos|compromissos)\s+(?:(?:d[aeo]s?|para|pra|em)\s+)?(hoje|amanha|depois de amanha|dia\s+\d|\d{1,2}\s*[\/-]\s*\d|\d{1,2}\s+de\s|proxima semana|semana que vem|(?:esta|essa|nesta|nessa|desta|dessa|este|esse|neste|nesse|deste|desse|proximo) (?:semana|mes)|mes que vem|segunda|terca|quarta|quinta|sexta|sabado|domingo|manha|tarde|noite)/.test(t) && (!!periodo || !!periodoDoDia(texto));
  const pergunta = soAgendaDoPeriodo || PEDIDO_DE_CONSULTA.test(t) || ehPergunta(texto) || /\?\s*$/.test(texto);
  if (!PALAVRA_DE_AGENDA.test(t) || !pergunta) {
    // "o que tenho às 8 horas?", "quem está marcado às 14h?" — sem a palavra agenda, mas com tenho/marcado/atendo + hora ou dia
    if (!(/\b(o que tenho|quem esta marcad|tenho (algum|atendimento|servico)|quem vou atender|quais clientes)\b/.test(t) && TEM_REFERENCIA_DE_TEMPO.test(t))) return null;
  }
  if (!TEM_REFERENCIA_DE_TEMPO.test(t) && !periodo && !hora) return null;
  const tecnicoMatch = String(texto).match(/\bt[ée]cnic[oa]\s+([A-Za-zÀ-ÿ]{3,})/i);
  return {
    tipo: 'agenda',
    periodo: periodo || { tipo: 'dia', de: hoje, ate: somar(hoje, 1), rotulo: rotuloDoDia(hoje) },
    hora, parteDoDia, situacao: situacaoPedida(texto), tecnico: tecnicoMatch ? tecnicoMatch[1] : null,
  };
}

// -----------------------------------------------------------------------------------------------------------------
// Organização dos resultados
// -----------------------------------------------------------------------------------------------------------------
const horaDe = (d) => `${dois(d.getHours())}:${dois(d.getMinutes())}`;

/** Filtra linhas de serviço ({dataAgendada: Date, duracaoMin, status, ...}) por hora, parte do dia, situação e técnico. */
export function filtrarLinhas(linhas, { hora = null, parteDoDia = null, situacao = null, tecnico = null, nomesDosTecnicos = () => [] } = {}) {
  return linhas.filter((l) => {
    const d = l.dataAgendada;
    if (!(d instanceof Date)) return false;
    const minutos = d.getHours() * 60 + d.getMinutes();
    if (hora) { const [h, m] = hora.split(':').map(Number); const alvo = h * 60 + m; if (!(alvo >= minutos && alvo < minutos + (l.duracaoMin || 60)) && !(minutos >= alvo && minutos < alvo + 60)) return false; }
    if (parteDoDia === 'manha' && d.getHours() >= 12) return false;
    if (parteDoDia === 'tarde' && (d.getHours() < 12 || d.getHours() >= 18)) return false;
    if (parteDoDia === 'noite' && d.getHours() < 18) return false;
    if (situacao === 'agendado' && l.status !== 'agendado') return false;
    if (situacao === 'concluido' && l.status !== 'concluido') return false;
    if (situacao === 'cancelado' && l.status !== 'cancelado') return false;
    if (!situacao && l.status === 'cancelado') return false; // sem pedir, cancelados ficam de fora
    if (tecnico) { const alvo = normalizar(tecnico); if (!nomesDosTecnicos(l).some((n) => normalizar(n).includes(alvo))) return false; }
    return true;
  }).sort((a, b) => a.dataAgendada - b.dataAgendada);
}

const SITUACAO = { agendado: '', concluido: 'Concluído', cancelado: 'Cancelado' };

/** Uma linha de texto por serviço: "08:00 · Maria Souza · Limpeza · Split 12.000 BTUs · Técnico: Rafael · Concluído". */
export function linhaDoServico(l, { comData = false, nomesDosTecnicos = () => [] } = {}) {
  const d = l.dataAgendada;
  const quando = comData ? `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${horaDe(d)}` : horaDe(d);
  const tecnicos = nomesDosTecnicos(l).filter(Boolean);
  return [quando, l.clienteNome, l.tipoServicoNome, l.aparelhoResumo, tecnicos.length ? `Técnico: ${tecnicos.join(', ')}` : '', SITUACAO[l.status] ?? ''].filter(Boolean).join(' · ');
}

/** Agrupa horários livres consecutivos em texto curto: "08:00, 09:00, 10:00". */
export const listaDeHoras = (horas) => horas.join(', ');
