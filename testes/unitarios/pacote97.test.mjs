import test from 'node:test';
import assert from 'node:assert/strict';
import { resumirCustos } from '../../public/js/dominio/financeiro.js';

const servicos = [
  { id: 'a', tipoServicoNome: 'Carga de gás' },
  { id: 'b', tipoServicoNome: 'Carga de gás' },
  { id: 'c', tipoServicoNome: 'Instalação' },
  { id: 'd', tipoServicoNome: 'Limpeza' },
];

test('Pacote 97: lucro = valor do serviço - custo, só onde há valor e custo', () => {
  const r = resumirCustos(servicos, { a: 35000, b: 35000, c: 58000, d: 20000 }, { a: 10000, c: 18500 });
  assert.equal(r.comCusto, 2);
  assert.equal(r.custoCentavos, 28500);
  assert.equal(r.lucroCentavos, 25000 + 39500);
  assert.deepEqual(r.porTipo['Carga de gás'], { custoCentavos: 10000, lucroCentavos: 25000 });
  assert.deepEqual(r.porTipo['Instalação'], { custoCentavos: 18500, lucroCentavos: 39500 });
  assert.equal(r.porTipo['Limpeza'], undefined);
});

test('Pacote 97: sem custos nada aparece; custo sem valor é ignorado; lucro pode ser negativo', () => {
  assert.equal(resumirCustos(servicos, { a: 100 }, {}).comCusto, 0);
  assert.equal(resumirCustos(servicos, {}, { a: 100 }).comCusto, 0);
  assert.equal(resumirCustos(servicos, { a: 100 }, { a: 300 }).lucroCentavos, -200);
  assert.equal(resumirCustos(servicos, { a: 100 }, undefined).comCusto, 0);
});
