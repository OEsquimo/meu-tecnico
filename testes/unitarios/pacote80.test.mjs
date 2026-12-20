import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  catalogoDosTipos, catalogoDaEmpresaPorTipos, paraOCliente, codificarCatalogo, decodificarCatalogo, precoDoServico, orcamentoDoPedido,
  alternarServico, editarServicoDoCatalogo, adicionarServico, adicionarEquipamento, excluirServico, renomearServico, equipamentoDoTipo, rotuloDoTipo,
  normalizarCatalogo, servicosDoEquipamento, CATALOGO_PADRAO, MAXIMO_CATALOGO_TEXTO, limparNome,
} from '../../public/js/dominio/catalogo-servicos.js';
import { validarTipoServico } from '../../public/js/dominio/validacoes.js';
import { tipoDoServicoDoCliente, gruposDoPedido } from '../../public/js/dominio/pedido-aparelhos.js';

const tipos = [
  { id: 't1', nome: 'Limpeza', ordem: 1, ativo: true },
  { id: 't2', nome: 'Instalação', ordem: 2, ativo: true },
  { id: 't3', nome: 'Carga de gás', ordem: 3, ativo: false },
  { id: 't4', nome: 'Limpeza', ordem: 4, ativo: true, equipamento: 'Geladeira' },
  { id: 't5', nome: 'Troca de compressor', ordem: 5, ativo: true, equipamento: 'Geladeira' },
];
const precos = { t1: 15000, t2: 60000, t4: 12000 };

test('tipo antigo (sem equipamento) é de ar condicionado; o catálogo da empresa agrupa por equipamento, ar primeiro', () => {
  assert.equal(equipamentoDoTipo(tipos[0]), 'Ar condicionado');
  const c = catalogoDosTipos([...tipos].reverse(), precos);
  assert.deepEqual(c.map((i) => i.nome), ['Ar condicionado', 'Geladeira']);
  assert.deepEqual(c[0].servicos, ['Limpeza', 'Instalação']);
  assert.deepEqual(c[0].inativos, ['Carga de gás']);
  assert.deepEqual(c[0].precos, { Limpeza: 15000, Instalação: 60000 });
  assert.deepEqual(c[1].servicos, ['Limpeza', 'Troca de compressor']);
  assert.deepEqual(c[1].precos, { Limpeza: 12000 });
});

test('o cliente só vê os ATIVOS; equipamento sem serviço ativo some; empresa sem tipo usa a lista padrão', () => {
  const c = paraOCliente(catalogoDosTipos(tipos, precos));
  assert.deepEqual(servicosDoEquipamento(c, 'Ar condicionado'), ['Limpeza', 'Instalação', 'Outros'], 'desativado fora');
  assert.equal(paraOCliente(catalogoDosTipos([{ id: 'x', nome: 'Degelo', ativo: false, equipamento: 'Freezer' }])).length, 0);
  assert.deepEqual(catalogoDaEmpresaPorTipos([], {}).map((i) => i.nome), CATALOGO_PADRAO.map((i) => i.nome));
  assert.deepEqual(catalogoDaEmpresaPorTipos(tipos, precos, null).map((i) => i.nome), ['Ar condicionado', 'Geladeira']);
});

test('texto do catálogo: preço vai junto (centavos), desativado só na lista do dono, nada que o cliente não veja', () => {
  const c = catalogoDosTipos(tipos, precos);
  const cliente = codificarCatalogo(paraOCliente(c), { paraCliente: true });
  assert.match(cliente, /^Ar condicionado~Limpeza@15000\|Instalação@60000\nGeladeira~Limpeza@12000\|Troca de compressor$/);
  assert.ok(!cliente.includes('Carga de gás') && !cliente.includes('!'));
  const dono = codificarCatalogo(c);
  assert.ok(dono.includes('!Carga de gás'));
  assert.deepEqual(decodificarCatalogo(dono), normalizarCatalogo(c), 'volta igual (preço, ativos e desativados)');
  assert.ok(cliente.length < MAXIMO_CATALOGO_TEXTO);
  assert.equal(limparNome('A@B|C~D'), 'A B C D', '@ e ! não quebram o texto');
  assert.equal(limparNome('!Oi'), 'Oi');
});

test('preço e orçamento: o preço do serviço vale em CADA aparelho; sem preço e "Outros" ficam "a combinar"', () => {
  const c = paraOCliente(catalogoDosTipos(tipos, precos));
  assert.equal(precoDoServico(c, 'Ar condicionado', 'Limpeza'), 15000);
  assert.equal(precoDoServico(c, 'Geladeira', 'Limpeza'), 12000, 'mesmo nome em outro equipamento tem outro preço');
  assert.equal(precoDoServico(c, 'Geladeira', 'Troca de compressor'), null);
  assert.equal(precoDoServico(c, 'Ar condicionado', 'Outros'), null);
  const ap = [
    { equipamento: 'Ar condicionado', servicos: ['Limpeza', 'Instalação'] },
    { equipamento: 'Ar condicionado', servicos: ['Limpeza'] },
    { equipamento: 'Geladeira', servicos: ['Troca de compressor', 'Outros'] },
  ];
  const o = orcamentoDoPedido(ap, c);
  assert.equal(o.totalCentavos, 15000 + 60000 + 15000, '2 aparelhos com Limpeza = 2× o preço');
  assert.equal(o.temACombinar, true);
  assert.equal(o.temPreco, true);
  assert.equal(o.linhas.length, 5);
  assert.equal(orcamentoDoPedido([{ equipamento: 'Geladeira', servicos: ['Outros'] }], c).temPreco, false);
  assert.equal(orcamentoDoPedido([{ equipamento: 'Ar condicionado', servicos: ['Limpeza'] }], c).temACombinar, false);
});

test('lista do dono: ativar/desativar, editar nome/equipamento/status, excluir; preço não existe aí', () => {
  let c = normalizarCatalogo(CATALOGO_PADRAO);
  c = alternarServico(c, 'Geladeira', 'Troca de compressor');
  const g = () => c.find((i) => i.nome === 'Geladeira');
  assert.ok(g().inativos.includes('Troca de compressor') && !g().servicos.includes('Troca de compressor'));
  assert.ok(!servicosDoEquipamento(c, 'Geladeira').includes('Troca de compressor'), 'desativado some do formulário');
  c = alternarServico(c, 'Geladeira', 'Troca de compressor');
  assert.ok(g().servicos.includes('Troca de compressor'));
  c = editarServicoDoCatalogo(c, { equipamento: 'Geladeira', nome: 'Degelo', novoEquipamento: 'Geladeira', novoNome: 'Degelo', ativo: true });
  c = editarServicoDoCatalogo(c, { equipamento: 'Geladeira', nome: 'Troca de compressor', novoEquipamento: 'Freezer', novoNome: 'Troca do compressor', ativo: false });
  assert.ok(c.find((i) => i.nome === 'Freezer').inativos.includes('Troca do compressor'));
  assert.ok(![...g().servicos, ...g().inativos].includes('Troca de compressor'));
  c = adicionarServico(adicionarEquipamento(c, 'Bebedouro'), 'Bebedouro', 'Troca de filtro');
  c = renomearServico(c, 'Bebedouro', 'Troca de filtro', 'Troca do filtro');
  assert.deepEqual(c.find((i) => i.nome === 'Bebedouro').servicos, ['Troca do filtro']);
  c = excluirServico(c, 'Bebedouro', 'Troca do filtro');
  assert.deepEqual(c.find((i) => i.nome === 'Bebedouro').servicos, []);
});

test('serviço do cliente liga ao tipo do MESMO equipamento (Limpeza da geladeira ≠ Limpeza do ar)', () => {
  assert.equal(tipoDoServicoDoCliente('Limpeza', tipos, 'Ar condicionado').id, 't1');
  assert.equal(tipoDoServicoDoCliente('Limpeza', tipos, 'Geladeira').id, 't4');
  assert.equal(tipoDoServicoDoCliente('Limpeza', tipos, 'Freezer'), null);
  const g = gruposDoPedido([{ equipamento: 'Geladeira', servicos: ['Limpeza', 'Troca de compressor'], outros: '', dificuldade: '' }], ['ap1'], tipos);
  assert.deepEqual(g[0].tipoIds, ['t4', 't5']);
});

test('validar tipo: equipamento padrão é ar condicionado; nome do rótulo na lista de escolha leva o equipamento fora do ar', () => {
  assert.equal(validarTipoServico({ nome: 'Limpeza', geraRetorno: false }).dados.equipamento, 'Ar condicionado');
  assert.equal(validarTipoServico({ nome: 'Limpeza', geraRetorno: false, equipamento: ' Geladeira ' }).dados.equipamento, 'Geladeira');
  assert.equal(validarTipoServico({ nome: 'Limpeza', geraRetorno: false, equipamento: 'A' }).valido, false);
  assert.equal(rotuloDoTipo(tipos[0]), 'Limpeza');
  assert.equal(rotuloDoTipo(tipos[3]), 'Limpeza (Geladeira)');
});
