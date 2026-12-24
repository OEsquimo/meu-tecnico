import test from 'node:test';
import assert from 'node:assert/strict';
import { MARCAS, acharMarca, acharLinhaDoModelo, buscarCodigo, SELOS } from '../../public/js/dominio/ajuda-tecnica-dados.js';
import { GUIAS, DESENHOS } from '../../public/js/dominio/ajuda-tecnica-guias.js';
import { validarEntradas, calcular } from '../../public/js/dominio/btu.js';

test('toda marca citada pelo técnico existe, com e sem manual', () => {
  for (const id of ['lg', 'midea', 'springer', 'samsung', 'philco', 'hitachi', 'tcl']) assert.ok(acharMarca(id), id);
});

test('todo dado traz fonte (manual, modelo e página) e selo válido', () => {
  for (const m of MARCAS) for (const l of m.linhas) {
    for (const x of l.codigos) { assert.ok(x.fonte.manual && x.fonte.modelo && x.fonte.pagina, `${m.id} ${x.codigo}`); assert.ok(SELOS[x.selo]); }
    for (const s of l.sensores) { assert.ok(s.fonte.pagina && SELOS[s.selo], `${m.id} ${s.nome}`); assert.ok(s.kohm25 > 0); }
  }
});

test('marca sem manual técnico não inventa dado', () => {
  for (const id of ['midea', 'springer', 'samsung', 'hitachi']) { const m = acharMarca(id); assert.equal(m.linhas.length, 0); assert.ok(m.semManual); }
});

test('modelo: reconhece o que existe e não reconhece o que não existe', () => {
  const tcl = acharMarca('tcl');
  assert.ok(acharLinhaDoModelo(tcl, 'xa81i'));
  assert.ok(acharLinhaDoModelo(tcl, 'TAC-12CSD/XA81I'));
  assert.equal(acharLinhaDoModelo(tcl, 'T-Pro 2000'), null);
  assert.equal(acharLinhaDoModelo(tcl, ''), null);
});

test('busca de código: por código e por palavra', () => {
  const lg = acharMarca('lg');
  assert.equal(buscarCodigo(lg, 'ch67')[0].texto.includes('ventilador externo'), true);
  assert.ok(buscarCodigo(acharMarca('daikin'), 'compressor').length >= 2);
  assert.deepEqual(buscarCodigo(lg, 'zzzz'), []);
});

test('tabelas de sensor batem com o valor de 25 °C do manual', () => {
  const gree = acharMarca('gree').linhas[0].sensores;
  assert.deepEqual(gree.map((s) => s.kohm25), [15, 20, 49.19]);
  const tcl = acharMarca('tcl').linhas[0].sensores[0];
  assert.equal(tcl.tabela.find((p) => p[0] === 25)[1], 5);
});

test('guias: 3 tipos de motor BLDC e 4 blocos em todos os testes', () => {
  const bldc = GUIAS.find((g) => g.id === 'bldc');
  assert.equal(bldc.escolha.length, 3);
  for (const g of GUIAS) for (const t of g.testes) {
    for (const k of ['testar', 'instrumento', 'esperado', 'significa']) assert.ok(t[k], `${g.id} ${t.titulo} ${k}`);
    if (t.desenho) assert.ok(DESENHOS[t.desenho]);
  }
  for (const d of Object.values(DESENHOS)) assert.ok(!/style=/.test(d), 'CSP: sem style inline');
});

test('calculadora de BTU: sem a pergunta de paredes externas', () => {
  const base = { tipo: 'quarto', largura: '3', comprimento: '4', peDireito: '2,7', sol: 'manha', acima: 'outro-andar', janelas: 'pequenas', pessoas: '2', aparelhos: '0' };
  const r = validarEntradas(base);
  assert.deepEqual(r.erros, {});
  assert.ok(!calcular(r.entrada).fatores.some((l) => l.id === 'paredes'));
});
