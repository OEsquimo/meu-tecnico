import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarCustos, itensDoDocumentoDeCusto, somarPorCategoria, totalDoMaterial, itensIniciais, CATEGORIAS_DE_CUSTO, MAXIMO_LINHAS_DE_CUSTO } from '../../public/js/dominio/custos.js';
import { resumirCustos } from '../../public/js/dominio/financeiro.js';

test('Pacote 98: categorias do custo', () => {
  assert.deepEqual(CATEGORIAS_DE_CUSTO.map((c) => c.rotulo), ['Material', 'Combustível', 'Ajudante', 'Outros']);
});

test('Pacote 98: normalizarCustos descarta linhas inválidas, limpa descrição e soma o total', () => {
  const r = normalizarCustos([
    { c: 'material', v: 12000, d: '  Tubo e suporte  ' },
    { c: 'combustivel', v: 4000 },
    { c: 'ajudante', v: 15000, d: '' },
    { c: 'gasolina', v: 100 },          // categoria desconhecida
    { c: 'outros', v: 0 },               // valor zero
    { c: 'outros', v: -5 },              // negativo
    { c: 'outros', v: 10.5 },            // não inteiro
    { c: 'outros', v: 100000001 },       // alto demais
    null,
  ]);
  assert.deepEqual(r.itens, [{ c: 'material', v: 12000, d: 'Tubo e suporte' }, { c: 'combustivel', v: 4000 }, { c: 'ajudante', v: 15000 }]);
  assert.equal(r.totalCentavos, 31000);
  assert.deepEqual(normalizarCustos(undefined), { itens: [], totalCentavos: 0 });
});

test('Pacote 98: no máximo 20 linhas e descrição até 60 caracteres', () => {
  const muitas = Array.from({ length: 30 }, () => ({ c: 'material', v: 100 }));
  assert.equal(normalizarCustos(muitas).itens.length, MAXIMO_LINHAS_DE_CUSTO);
  assert.equal(normalizarCustos([{ c: 'material', v: 1, d: 'x'.repeat(100) }]).itens[0].d.length, 60);
});

test('Pacote 98: documento antigo (Pacote 97) vira uma linha de Material', () => {
  assert.deepEqual(itensDoDocumentoDeCusto({ custoCentavos: 5000 }), [{ c: 'material', v: 5000 }]);
  assert.deepEqual(itensDoDocumentoDeCusto({ custoCentavos: 9, itens: [{ c: 'ajudante', v: 7 }] }), [{ c: 'ajudante', v: 7 }]);
  assert.deepEqual(itensDoDocumentoDeCusto(null), []);
});

test('Pacote 98: soma por categoria, material e custo padrão inicial', () => {
  const itens = [{ c: 'material', v: 100 }, { c: 'material', v: 50 }, { c: 'ajudante', v: 30 }];
  assert.deepEqual(somarPorCategoria(itens), { material: 150, ajudante: 30 });
  assert.equal(totalDoMaterial(itens), 150);
  assert.equal(totalDoMaterial([{ c: 'ajudante', v: 30 }]), 0);
  assert.deepEqual(itensIniciais(10000), [{ c: 'material', v: 10000 }]);
  assert.deepEqual(itensIniciais(null), []);
});

test('Pacote 98: Financeiro soma custos por categoria dos serviços com valor e custo', () => {
  const servicos = [{ id: 'a', tipoServicoNome: 'Instalação' }, { id: 'b', tipoServicoNome: 'Limpeza' }];
  const linhas = { a: [{ c: 'material', v: 12000 }, { c: 'ajudante', v: 15000 }], b: [{ c: 'material', v: 1000 }] };
  const r = resumirCustos(servicos, { a: 58000, b: 20000 }, { a: 27000, b: 1000 }, linhas);
  assert.deepEqual(r.porCategoria, { material: 13000, ajudante: 15000 });
  assert.equal(r.custoCentavos, 28000);
  assert.equal(r.lucroCentavos, 58000 + 20000 - 28000);
  // sem valor, o custo não entra (nem na categoria)
  assert.deepEqual(resumirCustos(servicos, { b: 20000 }, { a: 27000, b: 1000 }, linhas).porCategoria, { material: 1000 });
});
