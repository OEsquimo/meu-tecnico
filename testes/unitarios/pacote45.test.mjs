// Pacote 45: máscara do telefone com número colado trazendo o código do país.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mascararTelefoneDigitando } from '../../public/js/dominio/telefone.js';

test('número colado com +55 vira o número sem o código do país', () => {
  for (const colado of ['+55 81 99862-4380', '5581998624380', '55 81 99862-4380', '+5581998624380', '+55 (81) 99862-4380']) {
    assert.equal(mascararTelefoneDigitando(colado), '(81) 99862-4380', colado);
  }
});

test('fixo colado com +55 também', () => {
  assert.equal(mascararTelefoneDigitando('+55 81 3456-7890'), '(81) 3456-7890');
});

test('o que já funcionava continua', () => {
  assert.equal(mascararTelefoneDigitando('81998624380'), '(81) 99862-4380');
  assert.equal(mascararTelefoneDigitando('(81) 99862-4380'), '(81) 99862-4380');
  assert.equal(mascararTelefoneDigitando('8'), '8');
  assert.equal(mascararTelefoneDigitando('81 9986'), '(81) 9986');
  assert.equal(mascararTelefoneDigitando('819986243801234'), '(81) 99862-4380');
});

test('DDD 55 (RS) com o número completo continua valendo', () => {
  assert.equal(mascararTelefoneDigitando('55999998888'), '(55) 99999-8888');
  assert.equal(mascararTelefoneDigitando('(55) 3333-4444'), '(55) 3333-4444');
});
