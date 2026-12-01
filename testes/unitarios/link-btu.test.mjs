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

test('mensagem do cliente para a empresa (versão B): curta, com medidas e sem códigos internos', () => {
  const v = validarEntradas({ tipo: 'escritorio', largura: '2,0', comprimento: '5,0', peDireito: '4,0', sol: 'tarde', acima: 'telhado-sem-forro', janelas: 'pequenas', paredes: '1', pessoas: '1', aparelhos: '1' });
  const r = calcular(v.entrada);
  const m = mensagemParaAEmpresa({ nomeCliente: 'Maria', entrada: v.entrada, resultado: r, resumoConferido: 'pé-direito de 4,0 m' });
  assert.match(m, /Aqui é Maria/);
  assert.match(m, /❄️ Escritório, 10,0 m²: preciso de um aparelho de 12\.000 BTUs\./);
  assert.match(m, /Medidas: 2,0 × 5,0 m, pé-direito 4,0 m\. 1 pessoa e 1 aparelho ligado\./);
  assert.match(m, /Atenção: conferi os números fora do comum: pé-direito de 4,0 m\./);
  assert.match(m, /Podem confirmar na visita\?/);
  assert.doesNotMatch(m, /telhado-sem-forro|NBR|Sol:|Janelas:|Dados conferidos/);
  const sem = mensagemParaAEmpresa({ entrada: v.entrada, resultado: r });
  assert.doesNotMatch(sem, /Atenção/);
  assert.match(sem, /^Olá! Usei a calculadora/);
  const grande = mensagemParaAEmpresa({ entrada: v.entrada, resultado: { ...r, recomendado: null } });
  assert.match(grande, /precisa de projeto/);
});
