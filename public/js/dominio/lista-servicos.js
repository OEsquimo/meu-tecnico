// =============================================================================
// LISTA DE SERVIÇOS (página "Serviços", só administrador) — regras puras
// =============================================================================
// Uma página para ver os serviços por situação: Agendados (padrão), Concluídos,
// Cancelados, Pendentes, Reagendados e Todos. Excluídos não aparecem: ao excluir,
// o agendamento é apagado de vez e não sobra registro.
//   * Agendados: do mais próximo para o mais distante (os atrasados vêm primeiro);
//     não tem filtro de mês ("a partir de hoje", todos os que ainda estão agendados).
//   * Demais: do mais recente para o mais antigo, sempre dentro de UM mês.
// Este arquivo só monta a consulta e decide selos/ordem; quem lê o banco é servicos/servicos.js.
// =============================================================================

import { STATUS, estaAtrasado } from './servicos.js';
import { seloDaLinha } from './tempo-servico.js';
import { inicioDoDia, inicioDoDiaSeguinte, inicioDaSemana, formatarMesAno } from './datas.js';

export const STATUS_DA_LISTA = [
  // Ordem dos botões (Pacote 84): primeiro o que pede ação, depois o histórico.
  { valor: 'agendado', rotulo: 'Agendados' },
  { valor: 'pendente', rotulo: 'Pendentes' },
  { valor: 'a-receber', rotulo: 'A receber' },
  { valor: 'concluido', rotulo: 'Concluídos' },
  { valor: 'cancelado', rotulo: 'Cancelados' },
  { valor: 'reagendado', rotulo: 'Reagendados' },
  { valor: 'todos', rotulo: 'Todos' },
];

export const STATUS_PADRAO_DA_LISTA = 'agendado';

export function statusValido(valor) {
  return STATUS_DA_LISTA.some((s) => s.valor === valor) ? valor : STATUS_PADRAO_DA_LISTA;
}

/** Agendados, Pendentes e A receber ignoram o mês (Pacote 84: tudo o que ainda pede ação, de qualquer mês). */
export function usaFiltroDeMes(status) {
  const s = statusValido(status);
  return s !== 'agendado' && s !== 'pendente' && s !== 'a-receber';
}

/** Cor do número ao lado de cada botão (a mesma do selo do cartão). '' = cinza. */
export const COR_DO_FILTRO = {
  agendado: 'azul', pendente: 'amarelo', 'a-receber': 'laranja', concluido: 'verde', cancelado: '', reagendado: 'roxo', todos: '',
};

/** "A receber" (Pacote 31) não é uma consulta de lista de serviços: tem tela própria, sem mês. */
export function ehAReceber(status) {
  return statusValido(status) === 'a-receber';
}

// Pacote 85: o período vale para QUALQUER situação: Dia, Semana (segunda a domingo), Mês ou Tudo.
export const MODOS_DE_PERIODO = [
  { valor: 'dia', rotulo: 'Dia' },
  { valor: 'semana', rotulo: 'Semana' },
  { valor: 'mes', rotulo: 'Mês' },
  { valor: 'tudo', rotulo: 'Tudo' },
];

export function modoValido(valor) {
  return MODOS_DE_PERIODO.some((m) => m.valor === valor) ? valor : null;
}

/** Enquanto a pessoa não escolhe, cada situação abre como sempre abriu: o que pede ação em Tudo, o histórico por Mês. */
export function modoPadraoDoPeriodo(status) {
  return usaFiltroDeMes(status) ? 'mes' : 'tudo';
}

/** {de, ate} (de inclusive, ate exclusive) do período em torno do dia `ref`; null para Tudo. */
export function intervaloDoPeriodo(modo, ref) {
  const base = inicioDoDia(ref);
  if (modo === 'dia') return { de: base, ate: inicioDoDiaSeguinte(base) };
  if (modo === 'semana') {
    const de = inicioDaSemana(base);
    return { de, ate: new Date(de.getFullYear(), de.getMonth(), de.getDate() + 7) };
  }
  if (modo === 'mes') return periodoDoMes(base.getFullYear(), base.getMonth());
  return null;
}

/** Anda um dia, uma semana ou um mês para trás (-1) ou para a frente (+1). Em Tudo não muda nada. */
export function moverReferencia(modo, ref, delta) {
  const d = inicioDoDia(ref);
  if (modo === 'dia') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
  if (modo === 'semana') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * delta);
  if (modo === 'mes') return new Date(d.getFullYear(), d.getMonth() + delta, 1);
  return d;
}

const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const dd = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Título e frase de apoio da caixa de período. */
export function textoDoPeriodo(modo, ref, status) {
  const i = intervaloDoPeriodo(modo, ref);
  if (modo === 'dia') return { titulo: `${DIAS_CURTOS[i.de.getDay()]}, ${dd(i.de)}/${i.de.getFullYear()}`, sub: 'Toque na data para abrir o calendário' };
  if (modo === 'semana') {
    const fim = new Date(i.ate.getFullYear(), i.ate.getMonth(), i.ate.getDate() - 1);
    return { titulo: `${dd(i.de)} a ${dd(fim)}/${fim.getFullYear()}`, sub: 'Use as setas para mudar a semana' };
  }
  if (modo === 'mes') return { titulo: formatarMesAno(ref.getFullYear(), ref.getMonth()), sub: 'Use as setas para mudar o mês' };
  if (statusValido(status) === 'agendado') return { titulo: 'A partir de hoje', sub: 'Todos os agendamentos que ainda não foram feitos' };
  return { titulo: 'Todos os períodos', sub: 'Escolha Dia, Semana ou Mês para filtrar' };
}

/** O Date está dentro do intervalo (null = sem filtro)? */
export function dentroDoPeriodo(data, intervalo) {
  if (!intervalo) return true;
  return data instanceof Date && data >= intervalo.de && data < intervalo.ate;
}

/** Primeiro dia do mês (inclusive) e do mês seguinte (exclusive). mesIndice: 0 a 11. */
export function periodoDoMes(ano, mesIndice) {
  return { de: new Date(ano, mesIndice, 1, 0, 0, 0, 0), ate: new Date(ano, mesIndice + 1, 1, 0, 0, 0, 0) };
}

/** Mês anterior (delta -1) ou seguinte (+1), virando o ano quando precisa. */
export function mesVizinho({ ano, mes }, delta) {
  const d = new Date(ano, mes + delta, 1);
  return { ano: d.getFullYear(), mes: d.getMonth() };
}

/**
 * Monta a consulta ao banco para a lista.
 * Todas as consultas usam índices declarados em firestore.indexes.json.
 */
export function montarConsultaDaLista({ status, ano, mes, periodo, limite }) {
  const s = statusValido(status);
  // Pacote 85: `periodo` ({de, ate} ou null = Tudo) vale para toda situação. Sem ele (chamada antiga), vale o mês só onde sempre valeu.
  const intervalo = periodo !== undefined ? periodo : (usaFiltroDeMes(s) ? periodoDoMes(ano, mes) : null);
  const datas = intervalo ? [['dataAgendada', '>=', intervalo.de], ['dataAgendada', '<', intervalo.ate]] : [];
  if (s === 'agendado') {
    return { onde: [['status', '==', STATUS.AGENDADO], ...datas], ordenarPor: [['dataAgendada', 'asc']], limite };
  }
  const onde = [];
  if (s === 'concluido') onde.push(['status', '==', STATUS.CONCLUIDO]);
  if (s === 'cancelado') onde.push(['status', '==', STATUS.CANCELADO]);
  // Pacote 82: pendente = cancelado OU já reagendado (a pendência só sai ao concluir). O índice (status, pendente, dataAgendada) serve aos dois.
  if (s === 'pendente') onde.push(['status', 'in', [STATUS.CANCELADO, STATUS.AGENDADO]], ['pendente', '==', true]);
  // Pacote 87: Reagendados = os que AINDA estão reagendados (agendados). Concluído e cancelado saem do filtro. Índice (status, reagendado, dataAgendada).
  if (s === 'reagendado') onde.push(['status', '==', STATUS.AGENDADO], ['reagendado', '==', true]);
  // Pacote 84: Pendentes sem mês (todos os pendentes, do mais recente ao mais antigo; usa o mesmo índice de antes).
  onde.push(...datas);
  return { onde, ordenarPor: [['dataAgendada', 'desc']], limite };
}

/** Só os filtros da consulta (para contar no servidor, sem baixar os serviços). */
export function consultaDeContagem({ status, ano, mes, periodo }) {
  return { onde: montarConsultaDaLista({ status, ano, mes, periodo, limite: 1 }).onde };
}

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** A visita (agrupada) combina com o texto da busca? Procura no nome do cliente e no endereço. */
export function visitaCombinaComBusca(visita, texto) {
  const t = semAcento(texto);
  if (!t) return true;
  return semAcento(`${visita.clienteNome} ${visita.linhas?.[0]?.local || ''}`).includes(t);
}

/**
 * Agendados em blocos: Atrasados, Hoje, Amanhã e Próximos dias (só os que têm visitas). A ordem de dentro é a que já vem.
 * `visitas` = grupos de agruparConcluidos (cada um com `linhas`).
 */
export function blocosDeAgendados(visitas, agora = new Date()) {
  const dia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const hoje = dia(agora);
  const amanha = dia(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1));
  const blocos = [
    { chave: 'atrasados', titulo: 'Atrasados', visitas: [] },
    { chave: 'hoje', titulo: 'Hoje', visitas: [] },
    { chave: 'amanha', titulo: 'Amanhã', visitas: [] },
    { chave: 'depois', titulo: 'Próximos dias', visitas: [] },
  ];
  for (const v of visitas) {
    const primeira = v.linhas[0];
    const quando = primeira.dataAgendada instanceof Date ? dia(primeira.dataAgendada) : hoje;
    let i = 3;
    if (v.linhas.some((l) => estaAtrasado(l, agora))) i = 0;
    else if (quando <= hoje) i = 1;
    else if (quando === amanha) i = 2;
    blocos[i].visitas.push(v);
  }
  return blocos.filter((b) => b.visitas.length > 0);
}

/** Atrasados primeiro (do mais antigo ao mais novo), depois o resto na ordem de data. */
export function ordenarAgendados(lista, agora = new Date()) {
  const tempo = (s) => (s.dataAgendada instanceof Date ? s.dataAgendada.getTime() : 0);
  const atrasados = lista.filter((s) => estaAtrasado(s, agora)).sort((a, b) => tempo(a) - tempo(b));
  const resto = lista.filter((s) => !estaAtrasado(s, agora)).sort((a, b) => tempo(a) - tempo(b));
  return [...atrasados, ...resto];
}

/** Selo do cartão: o do serviço, mas um cancelado com a marca de pendente aparece como "Pendente". */
export function seloDaLista(servico, agora = new Date()) {
  if (servico.status === STATUS.CANCELADO && servico.pendente === true) return { texto: 'Pendente', tom: 'amarelo' };
  return seloDaLinha(servico, agora);
}

/** Pode haver mais? Se veio menos do que o pedido, acabou. */
export function haMais(quantidadeLida, limite) {
  return quantidadeLida >= limite;
}
