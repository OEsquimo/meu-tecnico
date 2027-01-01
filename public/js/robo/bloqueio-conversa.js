// =============================================================================
// BLOQUEAR DIAS POR CONVERSA — reaproveita as "Folgas da equipe" (Pacote 111)
// =============================================================================
// O app já sabe bloquear DIAS INTEIROS: folga de um funcionário ou de toda a equipe (feriado, recesso). O robô só conduz a
// conversa e grava pela MESMA regra da tela (dominio/folgas.js → servicos/folgas.js). Bloquear HORÁRIOS soltos (ex.: 13h–15h)
// NÃO existe no app: o robô explica e não finge. Agendamentos que já existem no período NUNCA são cancelados nem mexidos: o robô só avisa.
// Gravar exige a frase CONFIRMAR BLOQUEIO. Parte PURA: quem lê/grava os dados é `io` (robo/dados.js no app; falso nos testes).
// =============================================================================

import { normalizar } from './busca.js';
import { ehPergunta, interpretarData, interpretarHora, acharPessoas } from './interpretar.js';
import { interpretarPeriodo, periodoDoDia, rotuloDoDia } from './consultas.js';
import { TIPOS_DE_FOLGA, TIPOS_DE_FOLGA_DA_EQUIPE, EQUIPE, ROTULOS_DOS_TIPOS, validarFolgaPeriodo, folgaDoDia, folgasDoTecnico, folgasDaEquipe, agendamentosNaFolga, periodoEmTexto } from '../dominio/folgas.js';
import { somarDias } from '../dominio/datas.js';

const CANCELAR = /^(cancelar|cancela|cancele|desistir|desisto|sair|parar|pare|deixa pra la|esquece|nao|n)\b/;
const chip = (rotulo, frase = rotulo) => ({ rotulo, frase });
const CANCELAR_CHIP = chip('Cancelar', 'cancelar');
const FRASE_DE_CONFIRMACAO = 'CONFIRMAR BLOQUEIO';

/** A frase pede para BLOQUEAR dia(s)? Perguntas ("como bloquear um dia?") ficam com a biblioteca. */
export function ehInicioDeBloqueio(texto) {
  if (!texto || ehPergunta(texto)) return false;
  const t = normalizar(texto);
  return /\b(bloquear|bloqueie|bloqueio|bloqueia)\b/.test(t)
    || /\b(fechar|fecha) (a )?agenda\b/.test(t)
    || /\b(marcar|cadastrar|lancar|colocar|registrar) (uma |um )?(folga|feriado|recesso|ferias)\b/.test(t)
    || /\b(nao vou atender|nao vamos atender|nao atendo|nao atendemos)\b/.test(t)
    || /\b\w+ (vai|vao) (de|tirar) (folga|ferias)\b/.test(t);
}

const MOTIVOS = [
  [/\bferias\b/, 'ferias'], [/\blicenca\b/, 'licenca'], [/\batestado\b/, 'atestado'], [/\bferiado\b/, 'feriado'], [/\brecesso\b/, 'recesso'], [/\bfolga\b/, 'folga'],
];
export function motivoDito(texto) { const t = normalizar(texto); return MOTIVOS.find(([r]) => r.test(t))?.[1] || ''; }

/** Período dito: { de, ate } ('ate' vazio = só o dia) ou null. Aceita "de 20/01 a 25/01", "de 20 a 25 de janeiro", "amanhã", "esta semana". */
export function interpretarIntervalo(texto, hoje) {
  const t = String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // mantém "/" das datas
  const par = t.match(/\b(?:de|do dia|dia)\s+(.+?)\s+(?:a|ate|ao dia|a o dia)\s+(?:dia\s+)?(.+?)$/);
  if (par) {
    const fim = interpretarData(par[2], hoje);
    let ini = interpretarData(par[1], hoje);
    if (/^\s*(?:dia\s+)?\d{1,2}\s*$/.test(par[1]) && fim) ini = `${fim.slice(0, 8)}${String(Number(par[1].match(/\d+/)[0])).padStart(2, '0')}`; // "de 20 a 25 de janeiro"
    if (ini && fim && ini <= fim) return { de: ini, ate: ini === fim ? '' : fim };
    if (ini && fim && ini > fim) return null;
  }
  const p = interpretarPeriodo(texto, hoje);
  if (p && !p.passada && (p.tipo === 'semana' || p.tipo === 'mes')) return { de: p.de < hoje ? hoje : p.de, ate: somarDias(p.ate, -1) };
  const d = interpretarData(texto, hoje);
  return d ? { de: d, ate: '' } : null;
}

const mencionaHorario = (texto) => Boolean(interpretarHora(texto)) || Boolean(periodoDoDia(texto)) || /\b(das|a partir das|ate as|depois das|antes das)\s+\d/.test(normalizar(texto));

const rotuloDoPeriodo = (d) => periodoEmTexto({ tipo: 'periodo', de: d.de, ate: d.ate });
const nomeDaPessoa = (d) => (d.tecnicoUid === EQUIPE ? 'Toda a equipe' : d.tecnicoNome);

async function resumirEPedirConfirmacao(fluxo, io, hoje) {
  const d = fluxo.d;
  const v = validarFolgaPeriodo({ tecnicoUid: d.tecnicoUid, tipo: d.tipo, de: d.de, ate: d.ate }, hoje);
  if (!v.valido) {
    const msg = Object.values(v.erros)[0];
    fluxo.etapa = 'periodo'; d.de = ''; d.ate = '';
    return { fluxo, mensagem: { de: 'bot', texto: `${msg} Diga o dia ou o período de novo.`, sugestoes: [CANCELAR_CHIP] } };
  }
  // dia(s) já bloqueado(s)
  const todas = await io.folgas();
  const existentes = d.tecnicoUid === EQUIPE ? folgasDaEquipe(todas) : folgasDoTecnico(todas, d.tecnicoUid);
  const fim = d.ate || d.de;
  let dia = d.de; const ja = [];
  for (let i = 0; i < 600 && dia <= fim; i += 1) { if (folgaDoDia(existentes, dia)) ja.push(dia); dia = somarDias(dia, 1); }
  const totalDias = (() => { let n = 0; let x = d.de; for (let i = 0; i < 600 && x <= fim; i += 1) { n += 1; x = somarDias(x, 1); } return n; })();
  if (ja.length === totalDias) {
    fluxo.etapa = 'periodo'; d.de = ''; d.ate = '';
    return { fluxo, mensagem: { de: 'bot', texto: `${nomeDaPessoa(d)} já está bloqueado em todo esse período. Diga outro dia ou período.`, sugestoes: [CANCELAR_CHIP] } };
  }
  // agendamentos que já existem (só avisa; nunca cancela nem muda)
  const agendados = await io.agendados(d.de, fim);
  const expediente = await io.expediente();
  const afetados = agendamentosNaFolga({ tipo: 'periodo', de: d.de, ate: d.ate }, d.tecnicoUid, agendados, expediente);
  const linhas = [`Quem: ${nomeDaPessoa(d)}`, `Período: ${rotuloDoPeriodo(d)}`, `Motivo: ${ROTULOS_DOS_TIPOS[d.tipo]}`];
  const m = { de: 'bot', titulo: 'Confira o bloqueio', linhas };
  if (ja.length) m.nota = `${ja.length} ${ja.length === 1 ? 'dia já estava bloqueado' : 'dias já estavam bloqueados'} e continua${ja.length === 1 ? '' : 'm'} assim.`;
  if (afetados.length) {
    m.linhas = [...linhas, `⚠️ ${afetados.length} ${afetados.length === 1 ? 'agendamento já existe' : 'agendamentos já existem'} nesse período:`,
      ...afetados.slice(0, 5).map((a) => `${rotuloDoDia(a.iso)} · ${String(a.dataAgendada.getHours()).padStart(2, '0')}:${String(a.dataAgendada.getMinutes()).padStart(2, '0')} · ${a.servico.clienteNome || ''}`),
      ...(afetados.length > 5 ? [`… e mais ${afetados.length - 5}.`] : [])];
    m.texto = `O bloqueio NÃO cancela nem muda esses agendamentos: você precisa reagendá-los. Para gravar o bloqueio, escreva ${FRASE_DE_CONFIRMACAO}. Nada foi gravado ainda.`;
  } else {
    m.texto = `Para gravar o bloqueio, escreva ${FRASE_DE_CONFIRMACAO}. Nada foi gravado ainda.`;
  }
  m.sugestoes = [chip(FRASE_DE_CONFIRMACAO, FRASE_DE_CONFIRMACAO), CANCELAR_CHIP];
  fluxo.etapa = 'confirmar';
  return { fluxo, mensagem: m };
}

async function proxima(fluxo, io, hoje, aviso = '') {
  const d = fluxo.d;
  const pergunta = (etapa, texto, sugestoes = []) => { fluxo.etapa = etapa; const m = { de: 'bot', texto, sugestoes: [...sugestoes, CANCELAR_CHIP] }; if (aviso) m.nota = aviso; return { fluxo, mensagem: m }; };
  if (d.tecnicoUid === undefined) {
    const tecs = await io.tecnicos();
    return pergunta('quem', 'Bloquear para quem?', [chip('Toda a equipe', 'toda a equipe'), ...tecs.slice(0, 8).map((t) => chip(t.nome))]);
  }
  if (!d.de) return pergunta('periodo', 'Qual dia, ou de que dia até que dia? Por exemplo: amanhã, 15/01 ou de 20/01 a 25/01.');
  if (!d.tipo) {
    const lista = d.tecnicoUid === EQUIPE ? TIPOS_DE_FOLGA_DA_EQUIPE : TIPOS_DE_FOLGA;
    return pergunta('motivo', 'Qual o motivo?', lista.map((x) => chip(x.rotulo)));
  }
  return resumirEPedirConfirmacao(fluxo, io, hoje);
}

/** Começa o fluxo. Horário solto é explicado e recusado antes de qualquer pergunta (viabilidade primeiro). */
export async function iniciarBloqueio(texto, io, hoje) {
  if (mencionaHorario(texto)) {
    const iv = interpretarIntervalo(texto.replace(/\b\d{1,2}\s*(?::\d{2}|h)\w*/gi, ' '), hoje);
    const br = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
    const frase = iv ? `bloquear ${iv.ate ? `de ${br(iv.de)} a ${br(iv.ate)}` : br(iv.de)}` : 'bloquear o dia inteiro';
    return { fluxo: null, mensagem: { de: 'bot', titulo: 'Bloqueio por horário', texto: 'O app bloqueia DIAS inteiros (toda a equipe ou um funcionário). Bloquear só um horário, como 13h às 15h, ainda não existe. Posso bloquear o dia inteiro?', nota: 'Os agendamentos que já existem não são cancelados.', sugestoes: [chip('Bloquear o dia inteiro', frase), CANCELAR_CHIP] }, horarioRecusado: true };
  }
  const d = {};
  const tecs = await io.tecnicos();
  const t = normalizar(texto);
  if (/\b(toda a equipe|todos|todo mundo|a empresa|empresa toda|feriado|recesso)\b/.test(t) || /\bfechar (a )?agenda\b/.test(t) || /\bnao (vou|vamos) atender\b/.test(t) && !/\bsomente|so o\b/.test(t) && acharPessoas(texto, tecs.map((x) => ({ id: x.id, nome: x.nome }))).achados.length === 0) d.tecnicoUid = EQUIPE;
  const r = acharPessoas(texto, tecs.map((x) => ({ id: x.id, nome: x.nome })));
  if (r.achados.length === 1 && d.tecnicoUid !== EQUIPE) { d.tecnicoUid = r.achados[0].id; d.tecnicoNome = r.achados[0].nome; }
  const iv = interpretarIntervalo(texto, hoje); if (iv) { d.de = iv.de; d.ate = iv.ate; }
  const motivo = motivoDito(texto);
  if (motivo) {
    const valida = (d.tecnicoUid === EQUIPE ? TIPOS_DE_FOLGA_DA_EQUIPE : TIPOS_DE_FOLGA).some((x) => x.valor === motivo);
    if (valida) d.tipo = motivo;
  }
  return proxima({ fluxo: 'bloquear', etapa: 'quem', d }, io, hoje);
}

/** Uma resposta dentro do fluxo. Devolve { fluxo|null, mensagem } ou null (pergunta de ajuda: segue o fluxo normal do robô). */
export async function avancarBloqueio(fluxo, texto, io, hoje) {
  const t = normalizar(texto);
  const d = fluxo.d;
  if (fluxo.etapa === 'confirmar') {
    if (/\bconfirmar bloqueio\b|\bconfirmo o bloqueio\b/.test(t)) {
      const v = validarFolgaPeriodo({ tecnicoUid: d.tecnicoUid, tipo: d.tipo, de: d.de, ate: d.ate }, hoje);
      if (!v.valido) return { fluxo: null, mensagem: { de: 'bot', texto: `${Object.values(v.erros)[0]} Nada foi gravado.` } };
      await io.salvar(v.dados);
      return {
        fluxo: null, gravou: v.dados,
        mensagem: { de: 'bot', titulo: 'Bloqueio gravado', linhas: [`Quem: ${nomeDaPessoa(d)}`, `Período: ${rotuloDoPeriodo(d)}`, `Motivo: ${ROTULOS_DOS_TIPOS[d.tipo]}`], texto: 'Esses dias deixam de ser oferecidos ao agendar. Para desfazer, exclua a folga em Folgas da equipe.', abrir: { rota: d.tecnicoUid === EQUIPE ? '/folgas' : `/folgas/${d.tecnicoUid}`, rotulo: 'Abrir Folgas da equipe', preenche: false } },
      };
    }
    if (CANCELAR.test(t) || /\bcancelar\b/.test(t)) return { fluxo: null, mensagem: { de: 'bot', texto: 'Tudo bem, nada foi bloqueado.' } };
    if (/^(sim|s|ok|confirmo|confirmar|pode|isso)\b/.test(t)) return { fluxo, mensagem: { de: 'bot', texto: `Para gravar, escreva exatamente ${FRASE_DE_CONFIRMACAO}. Ou diga "cancelar". Nada foi gravado.`, sugestoes: [chip(FRASE_DE_CONFIRMACAO, FRASE_DE_CONFIRMACAO), CANCELAR_CHIP] } };
    if (ehPergunta(texto)) return null;
    return { fluxo, mensagem: { de: 'bot', texto: `Não gravei nada. Escreva ${FRASE_DE_CONFIRMACAO} para gravar ou "cancelar" para desistir.`, sugestoes: [chip(FRASE_DE_CONFIRMACAO, FRASE_DE_CONFIRMACAO), CANCELAR_CHIP] } };
  }
  if (/^(cancelar|cancela|cancele|desistir|desisto|sair|parar|pare|deixa pra la|esquece)\b/.test(t)) return { fluxo: null, mensagem: { de: 'bot', texto: 'Tudo bem, nada foi bloqueado.' } };
  const repetir = (aviso) => proxima(fluxo, io, hoje, aviso);
  switch (fluxo.etapa) {
    case 'quem': {
      if (/\b(toda a equipe|todos|todo mundo|equipe)\b/.test(t)) { d.tecnicoUid = EQUIPE; d.tecnicoNome = ''; d.tipo = ''; return proxima(fluxo, io, hoje); }
      const tecs = (await io.tecnicos()).map((x) => ({ id: x.id, nome: x.nome }));
      const r = acharPessoas(texto, tecs);
      if (r.achados.length === 1) { d.tecnicoUid = r.achados[0].id; d.tecnicoNome = r.achados[0].nome; d.tipo = ''; return proxima(fluxo, io, hoje); }
      if (ehPergunta(texto)) return null;
      return repetir(r.achados.length > 1 ? 'Mais de um funcionário combina. Toque em um deles.' : 'Não achei esse funcionário. Toque em um deles.');
    }
    case 'periodo': {
      if (mencionaHorario(texto) && !interpretarIntervalo(texto, hoje)) return repetir('Só bloqueio dias inteiros, não horários.');
      const iv = interpretarIntervalo(texto, hoje);
      if (!iv) { if (ehPergunta(texto)) return null; return repetir('Não entendi o dia. Diga, por exemplo, "amanhã", "15/01" ou "de 20/01 a 25/01".'); }
      d.de = iv.de; d.ate = iv.ate; return proxima(fluxo, io, hoje);
    }
    case 'motivo': {
      const lista = d.tecnicoUid === EQUIPE ? TIPOS_DE_FOLGA_DA_EQUIPE : TIPOS_DE_FOLGA;
      const achado = lista.find((x) => normalizar(x.rotulo) === t || t.includes(normalizar(x.rotulo)));
      if (achado) { d.tipo = achado.valor; return proxima(fluxo, io, hoje); }
      if (ehPergunta(texto)) return null;
      return repetir('Não entendi o motivo. Toque em um deles.');
    }
    default: return null;
  }
}
export { FRASE_DE_CONFIRMACAO };
