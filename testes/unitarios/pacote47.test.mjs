// =============================================================================
// TESTES — Pacote 47: folgas por técnico
// =============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import { folgaDoDia, tecnicoDeFolga, validarFolgaPeriodo, validarFolgaFixa, agendamentosNaFolga, diasDeFolgaDoMes, periodoEmTexto, folgasDoTecnico, folgasDaEquipe, quemFolgaNoDia, EQUIPE } from '../../public/js/dominio/folgas.js';
import { expedientePadrao } from '../../public/js/dominio/expediente.js';
import { horariosLivresDoDia, diasLotados } from '../../public/js/dominio/disponibilidade.js';
import { tecnicosLivres } from '../../public/js/dominio/agenda.js';
import { horariosLivresParaOLink } from '../../public/js/dominio/link-horarios.js';
import { planejarAjustesDeAtraso } from '../../public/js/dominio/atraso.js';

// 2031-04-14 segunda; 04-12 sábado; 04-13 domingo.
const SEG = '2031-04-14';
const SAB = '2031-04-12';
const DOM = '2031-04-13';
const passado = new Date(2000, 0, 1);
const ferias = { id: 'f1', tecnicoUid: 'a', tipo: 'ferias', de: '2031-04-14', ate: '2031-04-18' };
const fixa = { id: 'f2', tecnicoUid: 'a', tipo: 'fixa', dias: [6, 0], de: '2031-04-01', ate: '', excecoes: [] };

function agendado(uid, iso, hora, duracaoMin = 60, agendamentoId = 'x') {
  const [h, m] = hora.split(':').map(Number);
  const [ano, mes, dia] = iso.split('-').map(Number);
  return { status: 'agendado', agendamentoId, id: `${agendamentoId}-${uid}`, dataAgendada: new Date(ano, mes - 1, dia, h, m), duracaoMin, tecnicoUid: uid, tecnicoUids: [uid], tecnicos: [{ uid }] };
}

test('folga de período: vale do primeiro ao último dia (inclusive); sem fim = só o primeiro dia', () => {
  assert.ok(folgaDoDia([ferias], '2031-04-14'));
  assert.ok(folgaDoDia([ferias], '2031-04-18'));
  assert.equal(folgaDoDia([ferias], '2031-04-13'), null);
  assert.equal(folgaDoDia([ferias], '2031-04-19'), null);
  const um = { tipo: 'folga', de: '2031-04-20', ate: '' };
  assert.ok(folgaDoDia([um], '2031-04-20'));
  assert.equal(folgaDoDia([um], '2031-04-21'), null);
});

test('folga fixa: todo sábado e domingo a partir da data; exceção libera só aquele dia; data final encerra', () => {
  assert.ok(folgaDoDia([fixa], SAB));
  assert.ok(folgaDoDia([fixa], DOM));
  assert.equal(folgaDoDia([fixa], SEG), null);
  assert.equal(folgaDoDia([fixa], '2031-03-29'), null, 'antes de "a partir de"');
  assert.equal(folgaDoDia([{ ...fixa, excecoes: [SAB] }], SAB), null, 'trabalhar só neste dia');
  assert.ok(folgaDoDia([{ ...fixa, excecoes: [SAB] }], '2031-04-19'), 'o sábado seguinte continua de folga');
  assert.equal(folgaDoDia([{ ...fixa, ate: '2031-04-12' }], '2031-04-19'), null, 'depois da data final');
});

test('folga fixa só conta em dia que a empresa abre (domingo fechado no padrão)', () => {
  const e = expedientePadrao();
  assert.ok(folgaDoDia([fixa], SAB, e));
  assert.equal(folgaDoDia([fixa], DOM, e), null);
  const mapa = diasDeFolgaDoMes([fixa], 2031, 3, e);
  assert.equal(mapa.get(SAB), 'fixa');
  assert.equal(mapa.has(DOM), false);
});

test('validação do período: tipo, datas, ordem, passado e limite', () => {
  const ok = validarFolgaPeriodo({ tecnicoUid: 'a', tipo: 'ferias', de: '2031-04-14', ate: '2031-04-18' }, '2031-04-01');
  assert.equal(ok.valido, true);
  assert.equal(validarFolgaPeriodo({ tecnicoUid: 'a', tipo: 'ferias', de: '2031-04-14', ate: '2031-04-14' }, '2031-04-01').dados.ate, '', 'último = primeiro vira só um dia');
  assert.ok(validarFolgaPeriodo({ tecnicoUid: 'a', tipo: 'xis', de: '2031-04-14', ate: '' }, '2031-04-01').erros.tipo);
  assert.ok(validarFolgaPeriodo({ tecnicoUid: 'a', tipo: 'folga', de: '', ate: '' }, '2031-04-01').erros.de);
  assert.ok(validarFolgaPeriodo({ tecnicoUid: 'a', tipo: 'folga', de: '2031-03-01', ate: '' }, '2031-04-01').erros.de, 'passado');
  assert.ok(validarFolgaPeriodo({ tecnicoUid: 'a', tipo: 'folga', de: '2031-04-14', ate: '2031-04-10' }, '2031-04-01').erros.ate, 'fim antes do início');
  assert.ok(validarFolgaPeriodo({ tecnicoUid: 'a', tipo: 'folga', de: '2031-04-14', ate: '2035-04-10' }, '2031-04-01').erros.ate, 'período absurdo');
  assert.ok(validarFolgaPeriodo({ tecnicoUid: '', tipo: 'folga', de: '2031-04-14', ate: '' }, '2031-04-01').erros.geral);
});

test('validação da folga fixa: pelo menos um dia, não os 7, datas', () => {
  assert.equal(validarFolgaFixa({ tecnicoUid: 'a', dias: [6, 0], de: '2031-04-14', ate: '' }, '2031-04-01').valido, true);
  assert.ok(validarFolgaFixa({ tecnicoUid: 'a', dias: [], de: '2031-04-14', ate: '' }, '2031-04-01').erros.dias);
  assert.ok(validarFolgaFixa({ tecnicoUid: 'a', dias: [0, 1, 2, 3, 4, 5, 6], de: '2031-04-14', ate: '' }, '2031-04-01').erros.dias);
  assert.ok(validarFolgaFixa({ tecnicoUid: 'a', dias: [6], de: '2031-04-14', ate: '2031-04-01' }, '2031-04-01').erros.ate);
  assert.deepEqual(validarFolgaFixa({ tecnicoUid: 'a', dias: ['6', 6, '0'], de: '2031-04-14', ate: '' }, '2031-04-01').dados.dias, [0, 6]);
});

test('técnico de folga não é oferecido: tecnicosLivres, horários livres e dia lotado', () => {
  const A = { uid: 'a', nome: 'Ana', folgas: [ferias] };
  const B = { uid: 'b', nome: 'Bruno', folgas: [] };
  const inicio = new Date(2031, 3, 14, 9, 0);
  assert.deepEqual(tecnicosLivres({ tecnicos: [A, B], agendados: [], inicio, duracaoMin: 60 }).map((t) => t.uid), ['b']);
  const horas = horariosLivresDoDia({ expediente: expedientePadrao(), iso: SEG, duracaoMin: 60, tecnicos: [A, B], agendados: [], agora: passado });
  assert.ok(horas.length > 0 && horas.every((h) => h.tecnicos.every((t) => t.uid === 'b')), 'só o Bruno aparece');
  const soAna = horariosLivresDoDia({ expediente: expedientePadrao(), iso: SEG, duracaoMin: 60, tecnicos: [A], agendados: [], agora: passado });
  assert.equal(soAna.length, 0, 'todos de folga: nenhum horário');
  assert.ok(diasLotados({ expediente: expedientePadrao(), ano: 2031, mes: 3, tecnicos: [A], agendados: [], agora: passado }).has(SEG), 'todos de folga: dia lotado');
  const fora = horariosLivresDoDia({ expediente: expedientePadrao(), iso: '2031-04-21', duracaoMin: 60, tecnicos: [A], agendados: [], agora: passado });
  assert.ok(fora.length > 0, 'depois das férias ele volta');
});

test('link de horários do cliente: dia em que todos estão de folga some; com outro técnico livre, continua', () => {
  const agora = new Date(2031, 3, 10, 8, 0); // quinta
  const A = { uid: 'a', nome: 'Ana', folgas: [ferias] };
  const B = { uid: 'b', nome: 'Bruno', folgas: [] };
  const base = { expediente: expedientePadrao(), agendados: [], agora, dias: 14 };
  const so = horariosLivresParaOLink({ ...base, tecnicos: [A] }).map((d) => d.iso);
  assert.ok(!so.includes('2031-04-14') && !so.includes('2031-04-18'), 'férias da única técnica: dias fora do link');
  assert.ok(so.includes('2031-04-19') || so.includes('2031-04-21'), 'depois das férias volta');
  const dois = horariosLivresParaOLink({ ...base, tecnicos: [A, B] }).map((d) => d.iso);
  assert.ok(dois.includes('2031-04-14'), 'com outro técnico livre o dia continua');
});

test('aviso: lista os agendamentos do técnico dentro da folga, sem repetir e ignorando outros técnicos/status', () => {
  const folga = { tecnicoUid: 'a', tipo: 'ferias', de: '2031-04-14', ate: '2031-04-18' };
  const lista = [
    agendado('a', '2031-04-16', '14:00', 60, 'v1'),
    { ...agendado('a', '2031-04-16', '14:00', 60, 'v1'), id: 'segunda-linha' }, // mesma visita, outra linha
    agendado('a', '2031-04-22', '09:00', 60, 'v2'), // fora
    agendado('b', '2031-04-15', '09:00', 60, 'v3'), // outro técnico
    { ...agendado('a', '2031-04-15', '09:00', 60, 'v4'), status: 'concluido' },
  ];
  const achados = agendamentosNaFolga(folga, 'a', lista);
  assert.equal(achados.length, 1);
  assert.equal(achados[0].iso, '2031-04-16');
});

test('atraso: quem está de folga hoje não assume a visita de outro técnico', () => {
  const agora = new Date(2031, 3, 14, 11, 0);
  const iniciou = { iniciadoEm: new Date(2031, 3, 14, 9, 5) };
  const lista = [{ ...agendado('a', SEG, '09:00', 60, 'v1'), ...iniciou }, agendado('a', SEG, '11:00', 60, 'v2')];
  const livre = planejarAjustesDeAtraso({ agendados: lista, agora, tecnicos: [{ uid: 'a', nome: 'A', folgas: [] }, { uid: 'b', nome: 'B', folgas: [] }] });
  assert.equal(livre.length, 1);
  assert.equal(livre[0].tipo, 'reatribuir');
  assert.equal(livre[0].para.uid, 'b', 'sem folga, B assume');
  const folgando = planejarAjustesDeAtraso({ agendados: lista, agora, tecnicos: [{ uid: 'a', nome: 'A', folgas: [] }, { uid: 'b', nome: 'B', folgas: [{ tipo: 'folga', de: SEG, ate: '' }] }] });
  assert.equal(folgando.length, 1);
  assert.equal(folgando[0].tipo, 'atrasar', 'B de folga não recebe: o próximo só fica marcado como atrasado');
});

test('textos e filtro por técnico', () => {
  assert.equal(periodoEmTexto(ferias), '14/04 a 18/04');
  assert.equal(periodoEmTexto({ tipo: 'folga', de: SEG, ate: '' }), '14/04');
  assert.match(periodoEmTexto(fixa), /^Sábado e domingo, toda semana/);
  assert.equal(folgasDoTecnico([ferias, fixa, { ...ferias, tecnicoUid: 'b' }], 'a').length, 2);
  assert.equal(folgasDoTecnico([ferias, { tecnicoUid: EQUIPE, tipo: 'feriado', de: SEG, ate: '' }], 'b').length, 1, 'a folga da equipe vale para todos');
  assert.equal(folgasDoTecnico([ferias, { tecnicoUid: EQUIPE, tipo: 'feriado', de: SEG, ate: '' }], 'b', true).length, 0, 'soDele ignora a da equipe');
  assert.equal(tecnicoDeFolga({ folgas: [ferias] }, SEG), true);
  assert.equal(tecnicoDeFolga({}, SEG), false);
});

const natal = { id: 'n1', tecnicoUid: EQUIPE, tipo: 'feriado', de: '2031-12-25', ate: '' };

test('toda a equipe (feriado/recesso): vale para todos; validação própria; técnico nenhum é oferecido', () => {
  assert.ok(folgaDoDia(folgasDoTecnico([natal], 'qualquer'), '2031-12-25'));
  assert.equal(validarFolgaPeriodo({ tecnicoUid: EQUIPE, tipo: 'feriado', de: '2031-12-25', ate: '' }, '2031-12-01').valido, true);
  assert.equal(validarFolgaPeriodo({ tecnicoUid: EQUIPE, tipo: 'ferias', de: '2031-12-25', ate: '' }, '2031-12-01').valido, false, 'férias não é motivo de equipe');
  assert.equal(validarFolgaPeriodo({ tecnicoUid: 'a', tipo: 'feriado', de: '2031-12-25', ate: '' }, '2031-12-01').valido, false, 'feriado não é motivo de uma pessoa');
  const tecnicos = [{ uid: 'a', nome: 'A', folgas: [natal] }, { uid: 'b', nome: 'B', folgas: [natal] }];
  const inicio = new Date(2031, 11, 25, 9, 0);
  assert.deepEqual(tecnicosLivres({ tecnicos, agendados: [], inicio, duracaoMin: 60 }), []);
});

test('quemFolgaNoDia: quem não trabalha no dia, com a folga que vale; feriado vale para todos', () => {
  const pessoas = [{ uid: 'a', nome: 'Ana' }, { uid: 'b', nome: 'Bruno' }, { uid: 'c', nome: 'Carla' }];
  const todas = [ferias, { ...fixa, id: 'f3', tecnicoUid: 'b' }, natal];
  const seg = quemFolgaNoDia(pessoas, todas, SEG);
  assert.deepEqual(seg.pessoas.map((x) => x.pessoa.uid), ['a'], 'segunda: só a Ana (férias)');
  assert.equal(seg.equipe, null);
  const sab = quemFolgaNoDia(pessoas, todas, SAB);
  assert.deepEqual(sab.pessoas.map((x) => x.pessoa.uid), ['b'], 'sábado: o Bruno (folga fixa)');
  const nat = quemFolgaNoDia(pessoas, todas, '2031-12-25');
  assert.equal(nat.pessoas.length, 3, 'feriado: todos');
  assert.equal(nat.equipe.tipo, 'feriado');
  assert.equal(folgasDaEquipe(todas).length, 1);
});

test('aviso de agendamentos para toda a equipe: pega os agendamentos de qualquer técnico', () => {
  const lista = [agendado('a', '2031-12-25', '09:00', 60, 'v1'), agendado('b', '2031-12-25', '14:00', 60, 'v2'), agendado('b', '2031-12-26', '14:00', 60, 'v3')];
  const achados = agendamentosNaFolga({ tipo: 'feriado', de: '2031-12-25', ate: '' }, EQUIPE, lista);
  assert.deepEqual(achados.map((x) => x.servico.agendamentoId), ['v1', 'v2']);
});
