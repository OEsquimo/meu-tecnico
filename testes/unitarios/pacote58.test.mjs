import test from 'node:test';
import assert from 'node:assert/strict';
import * as dominio from '../../public/js/dominio/oportunidades.js';

// Pacote 60: o cartão .vcf, o menu de compartilhar e o arquivo baixado foram trocados por uma mensagem no WhatsApp do
// prestador (testada em pacote60.test.mjs). Este teste garante que o código antigo não voltou por engano.
test('o cartão vCard do cliente não existe mais (Pacote 60)', () => {
  assert.equal(dominio.cartaoDoCliente, undefined);
  assert.equal(dominio.enderecoDoCliente, undefined);
  assert.equal(typeof dominio.mensagemContato, 'function');
});
