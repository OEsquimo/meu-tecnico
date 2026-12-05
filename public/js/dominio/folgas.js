// =============================================================================
// FOLGAS DO TÉCNICO (funções puras) — Pacote 47
// =============================================================================
// Uma folga tira o técnico da agenda no dia INTEIRO: ele não é oferecido no seletor de dia e hora nem no link
// de horários enviado ao cliente. Os agendamentos que já existem NÃO são mexidos (o app só avisa).
// Guardadas em empresas/{id}/folgas/{folgaId}. Dois formatos:
//   período: { tecnicoUid, tipo: 'folga'|'ferias'|'licenca'|'atestado'|'outro', de: 'AAAA-MM-DD', ate: 'AAAA-MM-DD' ('' = só o dia `de`) }
//   toda a equipe (feriado, recesso): período com tecnicoUid = '*' e tipo 'feriado'|'recesso'|'outro' — vale para todos os técnicos.
//   fixa:    { tecnicoUid, tipo: 'fixa', dias: [0..6] (0 = domingo), de: 'AAAA-MM-DD' (a partir de), ate: 'AAAA-MM-DD' ('' = sem fim), excecoes: ['AAAA-MM-DD'] }
// A folga fixa só conta nos dias em que a empresa abre (se for informado o expediente).
// =============================================================================

import { ehISOValido, deISO, somarDias, diasEntre, paraISO, formatarDataBR } from './datas.js';
import { expedienteDoDia, ROTULOS_DOS_DIAS } from './expediente.js';
import { STATUS, tecnicosDoServico } from './servicos.js';

export const TIPOS_DE_FOLGA = [
  { valor: 'folga', rotulo: 'Folga' },
  { valor: 'ferias', rotulo: 'Férias' },
  { valor: 'licenca', rotulo: 'Licença' },
  { valor: 'atestado', rotulo: 'Atestado' },
  { valor: 'outro', rotulo: 'Outro' },
];

/** tecnicoUid das folgas que valem para TODA a equipe (feriado, recesso). */
export const EQUIPE = '*';

export const TIPOS_DE_FOLGA_DA_EQUIPE = [
  { valor: 'feriado', rotulo: 'Feriado' },
  { valor: 'recesso', rotulo: 'Recesso' },
  { valor: 'outro', rotulo: 'Outro' },
];

export const ROTULOS_DOS_TIPOS = { ...Object.fromEntries([...TIPOS_DE_FOLGA, ...TIPOS_DE_FOLGA_DA_EQUIPE].map((t) => [t.valor, t.rotulo])), fixa: 'Folga fixa' };

/** Os dias da semana em ordem de tela (segunda a domingo), com a chave numérica de Date.getDay(). */
export const DIAS_PARA_FOLGA_FIXA = [
  { valor: 1, rotulo: 'Seg' }, { valor: 2, rotulo: 'Ter' }, { valor: 3, rotulo: 'Qua' }, { valor: 4, rotulo: 'Qui' },
  { valor: 5, rotulo: 'Sex' }, { valor: 6, rotulo: 'Sáb' }, { valor: 0, rotulo: 'Dom' },
];

/** O maior período de folga aceito (um ano e meio): evita digitar o ano errado e sumir com o técnico. */
export const MAXIMO_DIAS_DE_FOLGA = 550;
const MAXIMO_EXCECOES = 400;

/** Última data coberta por uma folga de período ('' = só o primeiro dia). */
const fimDoPeriodo = (f) => (f.ate || f.de);

/** Quais folgas (de todos) valem para este técnico: as dele e as de toda a equipe. `soDele`: sem as da equipe. */
export function folgasDoTecnico(todas, uid, soDele = false) {
  return (Array.isArray(todas) ? todas : []).filter((f) => f && (f.tecnicoUid === uid || (!soDele && f.tecnicoUid === EQUIPE)));
}

/** Só as folgas de toda a equipe (feriado, recesso). */
export function folgasDaEquipe(todas) {
  return (Array.isArray(todas) ? todas : []).filter((f) => f && f.tecnicoUid === EQUIPE);
}

/**
 * Quem não trabalha num dia: `equipe` = a folga de toda a equipe que vale (ou null); `pessoas` = quem está de folga
 * (cada um com a folga própria que vale). `pessoas` entra com { uid, nome }; `todas` são as folgas da empresa.
 */
export function quemFolgaNoDia(pessoas, todas, iso, expediente = null) {
  const equipe = folgaDoDia(folgasDaEquipe(todas), iso, expediente);
  const lista = [];
  for (const p of pessoas) {
    const f = folgaDoDia(folgasDoTecnico(todas, p.uid, true), iso, expediente) || equipe;
    if (f) lista.push({ pessoa: p, folga: f });
  }
  return { equipe, pessoas: lista };
}

/**
 * A folga que vale nesse dia para as folgas de UM técnico (ou null). O período vale antes da fixa.
 * `expediente` (opcional): a folga fixa só conta em dia que a empresa abre.
 */
export function folgaDoDia(folgas, iso, expediente = null) {
  if (!Array.isArray(folgas) || folgas.length === 0 || !ehISOValido(iso)) return null;
  for (const f of folgas) {
    if (f.tipo === 'fixa') continue;
    if (f.de && iso >= f.de && iso <= fimDoPeriodo(f)) return f;
  }
  for (const f of folgas) {
    if (f.tipo !== 'fixa') continue;
    if (!f.de || iso < f.de || (f.ate && iso > f.ate)) continue;
    if (!Array.isArray(f.dias) || !f.dias.includes(deISO(iso).getDay())) continue;
    if ((f.excecoes || []).includes(iso)) continue;
    if (expediente && !expedienteDoDia(expediente, iso)?.aberto) continue;
    return f;
  }
  return null;
}

/** O técnico ({ uid, nome, folgas }) está de folga nesse dia? */
export function tecnicoDeFolga(tecnico, iso) {
  return Boolean(folgaDoDia(tecnico?.folgas, iso));
}

/** Dias de folga de um mês: Map "AAAA-MM-DD" -> 'fixa' | 'periodo'. */
export function diasDeFolgaDoMes(folgas, ano, mes, expediente = null) {
  const mapa = new Map();
  const total = new Date(ano, mes + 1, 0).getDate();
  for (let d = 1; d <= total; d += 1) {
    const iso = paraISO(new Date(ano, mes, d));
    const f = folgaDoDia(folgas, iso, expediente);
    if (f) mapa.set(iso, f.tipo === 'fixa' ? 'fixa' : 'periodo');
  }
  return mapa;
}

// -----------------------------------------------------------------------------
// Textos
// -----------------------------------------------------------------------------

const abreviar = (iso) => formatarDataBR(deISO(iso)).slice(0, 5);

/** "15/12 a 30/12" ou "18/12". */
export function periodoEmTexto(f) {
  if (f.tipo === 'fixa') {
    const dias = DIAS_PARA_FOLGA_FIXA.filter((d) => f.dias.includes(d.valor)).map((d) => ROTULOS_DOS_DIAS[d.valor].replace('-feira', '').toLowerCase());
    const lista = dias.length > 1 ? `${dias.slice(0, -1).join(', ')} e ${dias[dias.length - 1]}` : dias[0] || '';
    const desde = f.de ? ` · desde ${abreviar(f.de)}` : '';
    const ate = f.ate ? ` até ${abreviar(f.ate)}` : '';
    return `${lista.charAt(0).toUpperCase()}${lista.slice(1)}, toda semana${desde}${ate}`;
  }
  return f.ate && f.ate !== f.de ? `${abreviar(f.de)} a ${abreviar(f.ate)}` : abreviar(f.de);
}

// -----------------------------------------------------------------------------
// Validação
// -----------------------------------------------------------------------------

/** Folga de um dia ou período. `entrada`: { tecnicoUid, tipo, de, ate }. `ate` vazio = só o dia `de`. */
export function validarFolgaPeriodo(entrada, hoje) {
  const daEquipe = entrada?.tecnicoUid === EQUIPE;
  const erros = {};
  const tecnicoUid = String(entrada?.tecnicoUid ?? '').trim();
  const tipo = String(entrada?.tipo ?? '').trim();
  const de = String(entrada?.de ?? '').trim();
  let ate = String(entrada?.ate ?? '').trim();
  if (!tecnicoUid) erros.geral = 'Escolha o funcionário.';
  if (!(daEquipe ? TIPOS_DE_FOLGA_DA_EQUIPE : TIPOS_DE_FOLGA).some((t) => t.valor === tipo)) erros.tipo = 'Escolha o motivo.';
  if (!ehISOValido(de)) erros.de = 'Informe o primeiro dia da folga.';
  else if (hoje && de < hoje) erros.de = 'O primeiro dia não pode ser anterior a hoje.';
  if (ate && !ehISOValido(ate)) erros.ate = 'Informe uma data válida ou deixe em branco.';
  else if (ate && ehISOValido(de) && ate < de) erros.ate = 'O último dia não pode ser antes do primeiro.';
  else if (ate && ehISOValido(de) && diasEntre(de, ate) + 1 > MAXIMO_DIAS_DE_FOLGA) erros.ate = 'O período é muito longo. Confira a data.';
  if (ate === de) ate = '';
  return { valido: Object.keys(erros).length === 0, erros, dados: { tecnicoUid, tipo, de, ate } };
}

/** Folga fixa semanal. `entrada`: { tecnicoUid, dias: number[], de, ate }. `ate` vazio = sem data final. */
export function validarFolgaFixa(entrada, hoje, excecoes = []) {
  const erros = {};
  const tecnicoUid = String(entrada?.tecnicoUid ?? '').trim();
  const dias = [...new Set((Array.isArray(entrada?.dias) ? entrada.dias : []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
  const de = String(entrada?.de ?? '').trim();
  const ate = String(entrada?.ate ?? '').trim();
  if (!tecnicoUid) erros.geral = 'Escolha o técnico.';
  if (dias.length === 0) erros.dias = 'Marque pelo menos um dia da semana.';
  if (dias.length === 7) erros.dias = 'Todos os dias da semana: use férias ou licença.';
  if (!ehISOValido(de)) erros.de = 'Informe a partir de quando vale.';
  else if (hoje && de < hoje) erros.de = 'A data inicial não pode ser anterior a hoje.';
  if (ate && !ehISOValido(ate)) erros.ate = 'Informe uma data válida ou deixe em branco.';
  else if (ate && ehISOValido(de) && ate < de) erros.ate = 'A data final não pode ser antes da inicial.';
  return {
    valido: Object.keys(erros).length === 0,
    erros,
    dados: { tecnicoUid, tipo: 'fixa', dias, de, ate, excecoes: [...new Set(excecoes)].filter(ehISOValido).sort().slice(-MAXIMO_EXCECOES) },
  };
}

// -----------------------------------------------------------------------------
// Aviso: agendamentos que já existem dentro da folga
// -----------------------------------------------------------------------------

/**
 * Serviços AGENDADOS do técnico que caem em dia de folga (da folga `folga`, já no formato guardado).
 * Devolve uma lista de { iso, dataAgendada, servico } ordenada por data; o mesmo agendamento aparece uma vez por dia.
 */
export function agendamentosNaFolga(folga, uid, agendados, expediente = null) {
  const so = [{ ...folga, tecnicoUid: uid }];
  const vistos = new Set();
  const achados = [];
  for (const s of agendados || []) {
    if (s.status !== STATUS.AGENDADO || !(s.dataAgendada instanceof Date)) continue;
    if (uid !== EQUIPE && !tecnicosDoServico(s).includes(uid)) continue;
    const iso = paraISO(s.dataAgendada);
    if (!folgaDoDia(so, iso, expediente)) continue;
    const chave = `${s.agendamentoId || s.id}|${iso}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    achados.push({ iso, dataAgendada: s.dataAgendada, servico: s });
  }
  return achados.sort((a, b) => a.dataAgendada.getTime() - b.dataAgendada.getTime());
}

/** Até que dia buscar agendamentos para o aviso: o fim da folga, ou um ano à frente quando não tem fim. */
export function limiteDaBuscaDeAgendamentos(folga) {
  if (folga.tipo === 'fixa') return folga.ate || somarDias(folga.de, 365);
  return folga.ate || folga.de;
}
