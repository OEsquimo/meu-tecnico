import test from 'node:test';
import assert from 'node:assert/strict';
import { validarCompromisso, caiNoDia, doDia, diasComCompromisso, alternarFeito, pendentesDeHojeEAmanha, MAX_TEXTO } from '../../public/js/dominio/compromissos.js';

const base = { id: 'a', data: '2026-12-26', hora: '14:00', texto: 'Reunião', repete: '', feitos: [], autorUid: 'u1', autorNome: 'Ana' };

test('validar: texto obrigatório, hora opcional e válida, até 140 letras', () => {
  assert.deepEqual(validarCompromisso({ data: '2026-12-26', texto: 'Comprar gás' }).erros, {});
  assert.ok(validarCompromisso({ data: '2026-12-26', texto: '  ' }).erros.texto);
  assert.ok(validarCompromisso({ data: '2026-12-26', texto: 'x'.repeat(MAX_TEXTO + 1) }).erros.texto);
  assert.ok(validarCompromisso({ data: '2026-12-26', texto: 'ok', hora: '25:00' }).erros.hora);
  assert.ok(validarCompromisso({ data: '26/12', texto: 'ok' }).erros.data);
  const { dados } = validarCompromisso({ data: '2026-12-26', texto: ' a   b ', hora: '09:30', repete: true });
  assert.deepEqual(dados, { data: '2026-12-26', hora: '09:30', texto: 'a b', repete: 'mensal' });
});

test('anotação simples cai só no dia dela', () => {
  assert.equal(caiNoDia(base, '2026-12-26'), true);
  assert.equal(caiNoDia(base, '2027-01-26'), false);
  assert.equal(caiNoDia(base, '2026-12-25'), false);
});

test('repetir todo mês: mesmo dia dos meses seguintes, nunca antes, e mês curto cai no último dia', () => {
  const m = { ...base, repete: 'mensal', data: '2026-12-31' };
  assert.equal(caiNoDia(m, '2027-01-31'), true);
  assert.equal(caiNoDia(m, '2027-02-28'), true);
  assert.equal(caiNoDia(m, '2027-02-27'), false);
  assert.equal(caiNoDia(m, '2026-11-30'), false);
  assert.equal(caiNoDia({ ...m, data: '2026-12-05' }, '2027-03-05'), true);
});

test('dia: ordem por hora e marca de feito por dia (a repetida tem uma marca por mês)', () => {
  const m = { ...base, id: 'm', repete: 'mensal', data: '2026-12-05', hora: '', texto: 'Aluguel', feitos: ['2026-12-05'] };
  const lista = doDia([base, m], '2026-12-26');
  assert.deepEqual(lista.map((x) => x.id), ['a']);
  const dez = doDia([m], '2026-12-05'); const jan = doDia([m], '2027-01-05');
  assert.equal(dez[0].feito, true); assert.equal(jan[0].feito, false);
  assert.deepEqual(doDia([{ ...base, id: 'b', hora: '08:00' }, base], '2026-12-26').map((x) => x.id), ['b', 'a']);
});

test('alternar feito liga e desliga sem mexer nos outros dias', () => {
  const c = { ...base, feitos: ['2026-11-26'] };
  const ligado = alternarFeito(c, '2026-12-26');
  assert.deepEqual(ligado, ['2026-11-26', '2026-12-26']);
  assert.deepEqual(alternarFeito({ ...c, feitos: ligado }, '2026-12-26'), ['2026-11-26']);
});

test('⚠️ do calendário: dias do mês com anotação, inclusive as que repetem', () => {
  const m = { ...base, id: 'm', repete: 'mensal', data: '2026-10-15' };
  const dias = diasComCompromisso([base, m], 2026, 11);
  assert.deepEqual([...dias].sort(), ['2026-12-15', '2026-12-26']);
});

test('Início: só o que falta fazer hoje e amanhã', () => {
  const feita = { ...base, id: 'f', data: '2026-12-24', feitos: ['2026-12-24'] };
  const hoje = { ...base, id: 'h', data: '2026-12-24', texto: 'Hoje' };
  const amanha = { ...base, id: 'x', data: '2026-12-25', texto: 'Amanhã' };
  const r = pendentesDeHojeEAmanha([feita, hoje, amanha, base], '2026-12-24', '2026-12-25');
  assert.deepEqual(r.hoje.map((x) => x.id), ['h']);
  assert.deepEqual(r.amanha.map((x) => x.id), ['x']);
});
