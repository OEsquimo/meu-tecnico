import test from 'node:test';
import assert from 'node:assert/strict';
import { GASES, temperaturaSaturacaoC, pressaoSaturacaoPsig, faixaPressaoPsig } from '../../public/js/dominio/refrigerantes.js';
import { converterPressao, converterPressaoTipo, temperaturaParaC, temperaturaDeC, converterCapacidade, lerNumero } from '../../public/js/dominio/unidades.js';
import { validar, avaliar } from '../../public/js/dominio/superaquecimento.js';

// Pontos conhecidos (psig, °F) das cartas Arkema/CERN: tolerância 0,5 K.
const PONTOS = [
  ['R-410A', 'orvalho', 118.8, 40],   ['R-22', 'orvalho', 68.6, 40], ['R-22', 'orvalho', 195.9, 100],
  ['R-134a', 'orvalho', 35.0, 40], ['R-134a', 'orvalho', -1.817, -20],
  ['R-32', 'orvalho', 99.1, 30], ['R-404A', 'orvalho', 33.6, 0], ['R-407C', 'bolha', 29.9, 0],
  ['R-407C', 'orvalho', 19.4, 0], ['R-290', 'orvalho', 63.9, 40], ['R-600a', 'orvalho', 11.8, 40],
];
test('tabelas: pressão → temperatura bate com os pontos publicados', () => {
  for (const [gas, tipo, psig, f] of PONTOS) {
    const c = temperaturaSaturacaoC(gas, psig, tipo);
    assert.ok(Math.abs(c - (f - 32) / 1.8) < 0.5, `${gas} ${tipo} ${psig} → ${c}`);
  }
  assert.ok(Math.abs(temperaturaSaturacaoC('R-410A', 118.8, 'orvalho') - 4.4) < 0.1);
});
test('tabelas: ida e volta e monotonia, nos 8 gases', () => {
  assert.equal(GASES.length, 8);
  for (const g of GASES) for (const tipo of ['orvalho', 'bolha']) {
    let ant = -Infinity;
    for (let t = -40; t <= 65; t += 1) {
      const p = pressaoSaturacaoPsig(g.id, t, tipo);
      assert.ok(p > ant, `${g.id} ${tipo} ${t}`);
      ant = p;
      assert.ok(Math.abs(temperaturaSaturacaoC(g.id, p, tipo) - t) < 0.01);
    }
  }
});
test('tabelas: fora da faixa → null; vácuo só onde existe', () => {
  assert.equal(temperaturaSaturacaoC('R-410A', 700, 'orvalho'), null);
  assert.equal(temperaturaSaturacaoC('R-410A', -5, 'orvalho'), null);
  assert.ok(faixaPressaoPsig('R-134a').min < 0 && faixaPressaoPsig('R-600a').min < 0);
  assert.ok(faixaPressaoPsig('R-410A').min > 0);
});
test('unidades: pressão, temperatura, capacidade', () => {
  assert.ok(Math.abs(converterPressao(100, 'psi', 'bar') - 6.89476) < 1e-4);
  assert.ok(Math.abs(converterPressao(1, 'kgf', 'kPa') - 98.0665) < 1e-6);
  assert.ok(Math.abs(converterPressaoTipo(0, 'psi', 'man', 'bar', 'abs') - 1.01325) < 1e-6);
  assert.ok(Math.abs(converterPressaoTipo(1.01325, 'bar', 'abs', 'psi', 'man')) < 1e-6);
  assert.equal(temperaturaParaC(212, 'F'), 100);
  assert.equal(temperaturaDeC(0, 'K'), 273.15);
  assert.ok(Math.abs(converterCapacidade(12000, 'btu', 'tr') - 1) < 1e-9);
  assert.ok(Math.abs(converterCapacidade(1, 'kw', 'btu') - 3412.14) < 0.1);
  assert.equal(lerNumero('-12,5'), -12.5);
  assert.equal(lerNumero('abc'), null);
});
const base = { modo: 'sh', gas: 'R-410A', unidade: 'psi', pressao: '118,8', temperatura: '10', meta: '', dispositivo: 'valvula' };
test('superaquecimento: conta e faixas', () => {
  const r = validar(base);
  assert.deepEqual(r.erros, {});
  assert.ok(Math.abs(r.entrada.k - 5.63) < 0.05);
  assert.equal(avaliar(r.entrada).nivel, 'normal');
  assert.equal(avaliar(validar({ ...base, temperatura: '8' }).entrada).nivel, 'atencao');
  assert.equal(avaliar(validar({ ...base, temperatura: '6,5' }).entrada).nivel, 'atencao');
  assert.equal(avaliar(validar({ ...base, temperatura: '20' }).entrada).nivel, 'fora');
  assert.equal(avaliar(validar({ ...base, dispositivo: 'capilar' }).entrada).nivel, 'sem-faixa');
  assert.equal(avaliar(validar({ ...base, dispositivo: 'capilar', meta: '5' }).entrada).nivel, 'normal');
  assert.equal(avaliar(validar({ ...base, meta: '12' }).entrada).nivel, 'fora');
});
test('sub-resfriamento: conta e faixas', () => {
  const v = { modo: 'sc', gas: 'R-410A', unidade: 'psi', pressao: '350', temperatura: '35', meta: '', dispositivo: '' };
  const r = validar(v);
  assert.deepEqual(r.erros, {});
  assert.equal(avaliar(r.entrada).nivel, 'normal');
  assert.equal(avaliar(validar({ ...v, temperatura: '41' }).entrada).nivel, 'fora');
});
test('validações: bloqueios e avisos', () => {
  assert.ok(validar({ ...base, pressao: '700' }).erros.pressao);
  assert.ok(validar({ ...base, pressao: '350', temperatura: '35' }).erros.pressao); // alta no lugar de baixa
  assert.ok(validar({ ...base, modo: 'sc', pressao: '118,8', temperatura: '5' }).erros.pressao); // baixa no lugar de alta
  assert.ok(validar({ ...base, temperatura: '0' }).erros.resultado); // negativo
  assert.ok(validar({ ...base, temperatura: '60' }).erros.resultado); // > 40 K
  assert.ok(validar({ ...base, temperatura: '40' }).avisos.resultado); // > 25 K
  assert.ok(validar({ ...base, temperatura: '200' }).erros.temperatura);
  assert.ok(validar({ ...base, temperatura: '' }).erros.temperatura);
  assert.ok(validar({ ...base, pressao: 'abc' }).erros.pressao);
  assert.ok(validar({ ...base, meta: '50' }).erros.meta);
  assert.ok(validar({ ...base, gas: '' }).erros.gas);
  assert.ok(validar({ ...base, dispositivo: '' }).erros.dispositivo);
  assert.deepEqual(validar({ ...base, modo: 'sc', dispositivo: '', pressao: '350', temperatura: '35' }).erros, {});
});
test('unidades de entrada: bar e kgf/cm² dão o mesmo que psi', () => {
  const a = validar(base).entrada.k;
  const b = validar({ ...base, unidade: 'bar', pressao: converterPressao(118.8, 'psi', 'bar').toFixed(3).replace('.', ',') }).entrada.k;
  const c = validar({ ...base, unidade: 'kgf', pressao: converterPressao(118.8, 'psi', 'kgf').toFixed(3) }).entrada.k;
  assert.ok(Math.abs(a - b) < 0.05 && Math.abs(a - c) < 0.05);
});
test('vácuo: R-134a aceita pressão negativa, R-410A não', () => {
  assert.deepEqual(validar({ ...base, gas: 'R-134a', pressao: '-5', temperatura: '-30', dispositivo: 'valvula' }).erros, {});
  assert.ok(validar({ ...base, pressao: '-5' }).erros.pressao);
});
