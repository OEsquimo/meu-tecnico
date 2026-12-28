// Pacote 93 — Orçamento com vários equipamentos, cada um com seus serviços e subtotal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validarOrcamento, gruposDoOrcamento, comEquipamentos, aparelhosPedidoDosGrupos, mensagemDoOrcamento, copiaPublicaDoOrcamento,
  orcamentoDaCopiaPublica, orcamentoDoPedidoDoCliente, totaisDoOrcamento, resumoDosItens,
} from '../../public/js/dominio/orcamento.js';

const cliente = { nome: 'Ferreira T', whatsapp: '81983259341' };
const dois = () => ({
  cliente,
  equipamentos: [
    { texto: 'Ar condicionado · Sala · Split 9.000 BTUs', aparelhoId: 'a1', equipamento: 'Ar condicionado', btus: 9000 },
    { texto: 'Geladeira · Aparelho 2', aparelhoId: '', equipamento: 'Geladeira', btus: null },
  ],
  itens: [
    { descricao: 'Limpeza completa', quantidade: 1, valorCentavos: 18000, g: 0 },
    { descricao: 'Carga de gás', quantidade: 1, valorCentavos: 25000, g: 0 },
    { descricao: 'Troca de compressor', quantidade: 1, valorCentavos: 67000, g: 1 },
  ],
});

test('dois equipamentos: cada um com seus serviços e subtotal; total é a soma', () => {
  const r = validarOrcamento(dois(), { paraEnviar: true });
  assert.equal(r.valido, true, JSON.stringify(r.erros));
  const g = gruposDoOrcamento(r.dados);
  assert.equal(g.length, 2);
  assert.deepEqual(g.map((x) => x.itens.length), [2, 1]);
  assert.deepEqual(g.map((x) => x.subtotalCentavos), [43000, 67000]);
  assert.equal(r.dados.totalCentavos, 110000);
  assert.equal(r.dados.equipamentoTexto, 'Ar condicionado · Sala · Split 9.000 BTUs + Geladeira · Aparelho 2');
  assert.equal(r.dados.aparelhoId, 'a1');
});

test('equipamento sem serviço não deixa enviar (rascunho pode)', () => {
  const e = dois(); e.itens = e.itens.filter((i) => i.g === 0);
  assert.match(validarOrcamento(e, { paraEnviar: true }).erros.itens, /Todo equipamento precisa de pelo menos um serviço/);
  assert.equal(validarOrcamento(e).valido, true);
});

test('g inválido volta para o primeiro equipamento; no máximo 5 equipamentos', () => {
  const e = dois(); e.itens[2].g = 9;
  assert.equal(validarOrcamento(e).dados.itens[2].g, 0);
  const seis = { cliente, equipamentos: Array.from({ length: 6 }, (_, n) => ({ texto: `Eq ${n}` })), itens: [{ descricao: 'x', quantidade: 1, valorCentavos: 1, g: 5 }] };
  const r = validarOrcamento(seis);
  assert.equal(r.dados.equipamentos.length, 5);
  assert.equal(r.dados.itens[0].g, 0);
});

test('orçamento antigo (sem equipamentos) vira um grupo só e abre no formato novo', () => {
  const antigo = { equipamentoTexto: 'Ar condicionado · 9.000 BTUs', aparelhoId: 'a1', aparelhosPedido: [{ equipamento: 'Ar condicionado', btus: 9000, servicos: [] }], itens: [{ descricao: 'Limpeza', quantidade: 1, valorCentavos: 15000 }] };
  const g = gruposDoOrcamento(antigo);
  assert.equal(g.length, 1); assert.equal(g[0].texto, 'Ar condicionado · 9.000 BTUs'); assert.equal(g[0].subtotalCentavos, 15000);
  const m = comEquipamentos(antigo);
  assert.equal(m.equipamentos.length, 1); assert.equal(m.equipamentos[0].equipamento, 'Ar condicionado'); assert.equal(m.equipamentos[0].btus, 9000);
  assert.equal(m.itens[0].g, 0);
  assert.deepEqual(comEquipamentos({ itens: [] }), { equipamentos: [], itens: [] });
});

test('aparelhos do pedido para o Agendar: um por equipamento, só com serviços dos tipos', () => {
  const tipos = [{ nome: 'Limpeza completa' }, { nome: 'Troca de compressor' }, { nome: 'Carga de gás' }];
  const a = aparelhosPedidoDosGrupos(validarOrcamento(dois()).dados, tipos);
  assert.equal(a.length, 2);
  assert.deepEqual(a[0].servicos, ['Limpeza completa', 'Carga de gás']);
  assert.equal(a[0].btus, 9000);
  assert.equal(a[1].equipamento, 'Geladeira');
});

test('mensagem de texto com 2 equipamentos agrupa e mostra subtotais; com 1 fica como antes', () => {
  const o = { numero: 'ORC-261227-AB', cliente, ...validarOrcamento(dois()).dados };
  const m = mensagemDoOrcamento(o);
  assert.match(m, /🔧 Ar condicionado · Sala · Split 9\.000 BTUs\n• Limpeza completa: R\$\s180,00\n• Carga de gás: R\$\s250,00\nSubtotal: R\$\s430,00\n\n🔧 Geladeira · Aparelho 2\n• Troca de compressor: R\$\s670,00\nSubtotal: R\$\s670,00/);
  assert.match(m, /\*Total: R\$\s1\.100,00\*/);
  const um = { numero: 'ORC-261227-AB', cliente, ...validarOrcamento({ cliente, equipamentos: [{ texto: 'Geladeira' }], itens: [{ descricao: 'Limpeza', quantidade: 1, valorCentavos: 10000, g: 0 }] }).dados };
  assert.ok(!/Subtotal/.test(mensagemDoOrcamento(um)));
});

test('cópia pública leva os equipamentos e continua sem telefone nem endereço do cliente', () => {
  const o = { numero: 'ORC-261227-AB', validoAte: '2027-01-05', ...validarOrcamento({ ...dois(), cliente: { ...cliente, endereco: { rua: 'Rua Secreta', numero: '1' } } }).dados };
  const json = copiaPublicaDoOrcamento(o, { empresa: 'Frio Bom', telefone: '81999990000' });
  assert.ok(!json.includes('Secreta') && !json.includes('83259341'));
  assert.ok(json.length < 8000);
  const c = orcamentoDaCopiaPublica(json);
  const g = gruposDoOrcamento(c);
  assert.equal(g.length, 2);
  assert.deepEqual(g.map((x) => x.itens.length), [2, 1]);
  assert.equal(g[0].texto, 'Ar condicionado · Sala · Split 9.000 BTUs');
});

test('cópia pública antiga (sem equipamentos) continua abrindo', () => {
  const antiga = JSON.stringify({ v: 1, n: 'ORC-261227-AB', e: 'Frio', t: '', c: 'Maria', q: 'Split 9.000 BTUs', i: [['Limpeza', 1, 15000]], d: 0, tt: 15000, k: ['', '', '', ''], va: '2027-01-05', em: '' });
  const c = orcamentoDaCopiaPublica(antiga);
  assert.ok(c);
  const g = gruposDoOrcamento(c);
  assert.equal(g.length, 1); assert.equal(g[0].texto, 'Split 9.000 BTUs'); assert.equal(g[0].itens.length, 1);
});

test('orçamento do pedido do cliente: um equipamento por aparelho, serviços dentro dele', () => {
  const pedido = { nome: 'Ana', whatsapp: '11912345678', aparelhos: [
    { equipamento: 'Ar condicionado', btus: 12000, dificuldade: '', servicos: ['Limpeza completa'], outros: '' },
    { equipamento: 'Geladeira', btus: null, dificuldade: '', servicos: ['Troca de compressor', 'Outros'], outros: 'Trocar borracha' },
  ] };
  const o = orcamentoDoPedidoDoCliente(pedido, {});
  assert.equal(o.equipamentos.length, 2);
  assert.equal(o.equipamentos[0].texto, 'Ar condicionado · 12.000 BTUs');
  assert.deepEqual(o.itens.map((i) => [i.descricao, i.g]), [['Limpeza completa', 0], ['Troca de compressor', 1], ['Trocar borracha', 1]]);
  assert.match(resumoDosItens(o.itens), /\+ 2 serviços/);
  assert.equal(totaisDoOrcamento(o.itens).subtotalCentavos, 0);
});
