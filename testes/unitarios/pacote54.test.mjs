import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarCodigoOportunidade, codigoOportunidadeValido, normalizar, localDaOportunidade, linkDaOportunidade } from '../../public/js/dominio/oportunidades.js';

test('código: 8 caracteres do alfabeto sem confusão e válido', () => {
  for (let i = 0; i < 50; i++) assert.ok(codigoOportunidadeValido(gerarCodigoOportunidade()));
  assert.equal(codigoOportunidadeValido('abc'), false);
  assert.equal(codigoOportunidadeValido('0000000O'), false);
});

test('normalizar tira acento, caixa e pontuação', () => {
  assert.equal(normalizar('  Instalação,  SPLIT! '), 'instalacao split');
});

test('local e link da oportunidade', () => {
  assert.equal(localDaOportunidade({ cidade: 'Campinas', bairro: 'Centro' }), 'Campinas — Centro');
  assert.equal(localDaOportunidade({ cidade: 'Campinas', bairro: '' }), 'Campinas');
  assert.equal(linkDaOportunidade('https://x.app/', 'ABCD2345'), 'https://x.app/#/o/ABCD2345');
});
// A validação, a sugestão de prestadores e as mensagens mudaram no Pacote 57: ver pacote57.test.mjs.
