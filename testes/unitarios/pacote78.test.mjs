// Pacote 78: formulário do pedido em passos — lista de BTUs e edição do pedido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BTUS_COMUNS } from '../../public/js/nucleo/constantes.js';
import { blocoDoAparelho } from '../../public/js/dominio/pedido-aparelhos.js';
import { validarAparelhosDoPedido } from '../../public/js/dominio/link-horarios.js';
import { CATALOGO_PADRAO, nomesDosEquipamentos } from '../../public/js/dominio/catalogo-servicos.js';

test('Pacote 78: 10.000 BTUs não existe na lista', () => {
  assert.ok(!BTUS_COMUNS.includes(10000));
  assert.deepEqual(BTUS_COMUNS.slice(0, 4), [7000, 7500, 9000, 12000]);
});

test('Pacote 78: aparelho do pedido vira bloco do formulário (e volta igual)', () => {
  const nomes = nomesDosEquipamentos(CATALOGO_PADRAO);
  const a = { equipamento: 'Ar condicionado', btus: 12000, dificuldade: 'medio', servicos: ['Limpeza'], outros: '' };
  const b = blocoDoAparelho(a, nomes);
  assert.equal(b.equipamento, 'Ar condicionado');
  assert.equal(b.btus, '12000');
  const v = validarAparelhosDoPedido([b]);
  assert.ok(v.valido);
  assert.deepEqual(v.dados[0], { equipamento: 'Ar condicionado', btus: 12000, dificuldade: 'medio', servicos: ['Limpeza'], outros: '' });
});

test('Pacote 78: capacidade fora da lista vira "Outra capacidade"; equipamento fora do catálogo vira "Outro"', () => {
  const nomes = nomesDosEquipamentos(CATALOGO_PADRAO);
  const b = blocoDoAparelho({ equipamento: 'Ar condicionado', btus: 15000, dificuldade: '', servicos: ['Limpeza'], outros: '' }, nomes);
  assert.equal(b.btus, 'outra');
  assert.equal(b.btusOutra, '15000');
  const o = blocoDoAparelho({ equipamento: 'Bebedouro industrial', btus: 0, dificuldade: '', servicos: ['Outros'], outros: 'Pingando' }, nomes);
  assert.equal(o.equipamento, 'Outro');
  assert.equal(o.equipamentoOutro, 'Bebedouro industrial');
});
