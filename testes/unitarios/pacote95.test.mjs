// Pacote 95 — "voltar" do celular não fecha o app quando o administrador abre um link público logo ao abrir o app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { precisaDeVoltaParaOInicio } from '../../public/js/nucleo/roteador.js';

const publica = { acesso: 'publico', permiteLogado: true };

test('logado, aberto direto numa página pública (histórico de 1): coloca o Início por baixo', () => {
  assert.equal(precisaDeVoltaParaOInicio({ rota: publica, caminho: '/q/abc', logado: true, tamanhoHistorico: 1 }), true);
});
test('visitante (o cliente do link) não muda', () => {
  assert.equal(precisaDeVoltaParaOInicio({ rota: publica, caminho: '/q/abc', logado: false, tamanhoHistorico: 1 }), false);
});
test('quem chegou navegando (histórico maior) não muda', () => {
  assert.equal(precisaDeVoltaParaOInicio({ rota: publica, caminho: '/termos', logado: true, tamanhoHistorico: 4 }), false);
});
test('telas internas e o Início não mudam', () => {
  assert.equal(precisaDeVoltaParaOInicio({ rota: { acesso: 'admin' }, caminho: '/agenda', logado: true, tamanhoHistorico: 1 }), false);
  assert.equal(precisaDeVoltaParaOInicio({ rota: { acesso: 'publico', permiteLogado: false }, caminho: '/entrar', logado: true, tamanhoHistorico: 1 }), false);
  assert.equal(precisaDeVoltaParaOInicio({ rota: publica, caminho: '/', logado: true, tamanhoHistorico: 1 }), false);
});
