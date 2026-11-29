// =============================================================================
// TESTES: link da calculadora de BTUs para o cliente (Pacote 40)
// =============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consultaDoLinkBtu, lerLinkBtu, linkBtuComprido, linkCurtoDoBtu, mensagemDoLinkBtu, mensagemParaAEmpresa, limparNomeDaEmpresa,
} from '../../public/js/dominio/link-btu.js';
import { validarEntradas, calcular } from '../../public/js/dominio/btu.js';

const BASE = 'https://oesquimo.github.io/meu-tecnico/';

test('link: guarda nome da empresa e WhatsApp válido; lê de volta', () => {
  const c = consultaDoLinkBtu({ empresa: 'Frio Certo', whatsapp: '(81) 99999-0000' });
  assert.deepEqual(lerLinkBtu(c), { empresa: 'Frio Certo', whatsapp: '5581999990000' });
  assert.equal(linkBtuComprido(BASE, { empresa: 'Frio Certo', whatsapp: '81999990000' }), `${BASE}#/btu?e=Frio+Certo&w=5581999990000`);
  assert.equal(linkCurtoDoBtu(BASE, 'abc1234567'), `${BASE}#/b/abc1234567`);
});

test('link: WhatsApp inválido some; sem nada, o link fica sem parâmetros', () => {
  assert.equal(consultaDoLinkBtu({ empresa: 'X', whatsapp: '123' }), 'e=X');
  assert.equal(linkBtuComprido(BASE, {}), `${BASE}#/btu`);
  assert.deepEqual(lerLinkBtu('w=abc&e='), { empresa: '', whatsapp: '' });
});

test('link: não confia no que vem no endereço (limpa controles, corta o tamanho)', () => {
  assert.equal(limparNomeDaEmpresa('  Frio\n\tCerto   Ltda  '), 'Frio Certo Ltda');
  assert.equal(limparNomeDaEmpresa('x'.repeat(200)).length, 60);
  assert.equal(lerLinkBtu(new URLSearchParams('e=' + 'y'.repeat(300))).empresa.length, 60);
});

test('mensagem ao cliente leva o link e o nome da empresa', () => {
  const m = mensagemDoLinkBtu({ empresa: 'Frio Certo', link: `${BASE}#/b/abc1234567` });
  assert.match(m, /Aqui é da Frio Certo/);
  assert.match(m, /#\/b\/abc1234567/);
  assert.doesNotMatch(mensagemDoLinkBtu({ link: 'x' }), /Aqui é da/);
  assert.match(mensagemDoLinkBtu({ link: 'x' }), /enviar o resultado pelo WhatsApp/);
  assert.doesNotMatch(mensagemDoLinkBtu({ link: 'x', podeResponder: false }), /enviar o resultado/);
});

test('mensagem do cliente para a empresa traz as medidas e o resultado', () => {
  const v = validarEntradas({ tipo: 'sala', largura: '4,0', comprimento: '5,0', peDireito: '2,8', sol: 'tarde', acima: 'outro-andar', janelas: 'grandes-cortina', paredes: '1', pessoas: '4', aparelhos: '1' });
  const m = mensagemParaAEmpresa({ nomeCliente: 'Maria', entrada: v.entrada, resultado: calcular(v.entrada), conferido: 'Dados conferidos pelo usuário: x.' });
  assert.match(m, /Aqui é Maria/);
  assert.match(m, /sala, 4,0 × 5,0 m \(20,0 m²\), pé-direito 2,8 m/);
  assert.match(m, /4 pessoas e 1 aparelho ligado/);
  assert.match(m, /16\.353 BTU\/h/);
  assert.match(m, /18\.000 BTU\/h/);
  assert.match(m, /Dados conferidos/);
  assert.match(m, /confirmar essas medidas na visita/);
});
