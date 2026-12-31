import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarDestino, podeAbrir, mensagemDeNavegacao, DESTINOS } from '../../public/js/robo/navegacao.js';
import { ROTAS } from '../../public/js/nucleo/rotas.js';

test('todo destino do robô é uma rota real do app', () => {
  const reais = new Set(ROTAS.map((r) => r.padrao));
  for (const d of DESTINOS) assert.ok(reais.has(d.rota), `rota inexistente: ${d.rota}`);
});

test('entende o pedido de abrir tela', () => {
  const id = (t) => interpretarDestino(t)?.id ?? null;
  assert.equal(id('quero cadastrar um cliente'), 'cliente-novo');
  assert.equal(id('novo cliente Maria Souza whatsapp 81 98325 9341'), 'cliente-novo');
  assert.equal(id('agendamento para Wellington Ferreira de Melo ar condicionado split 9000 btu'), 'agendar');
  assert.equal(id('quero fazer um agendamento'), 'agendar');
  assert.equal(id('marcar serviço amanhã às 14h'), 'agendar');
  assert.equal(id('fazer um orçamento para a Maria'), 'orcamento-novo');
  assert.equal(id('abrir a agenda'), 'agenda');
  assert.equal(id('me leve para o financeiro'), 'financeiro');
  assert.equal(id('ver os clientes'), 'clientes');
});

test('perguntas e consultas NÃO abrem tela', () => {
  assert.equal(interpretarDestino('como cadastrar um cliente?'), null);
  assert.equal(interpretarDestino('como agendar um serviço'), null);
  assert.equal(interpretarDestino('quais são os agendamentos do dia 2'), null);
  assert.equal(interpretarDestino('onde vejo a agenda?'), null);
  assert.equal(interpretarDestino('bom dia'), null);
});

test('permissões: visitante nunca; técnico não abre telas do administrador', () => {
  const cliente = DESTINOS.find((d) => d.id === 'cliente-novo');
  const agendar = DESTINOS.find((d) => d.id === 'agendar');
  assert.equal(podeAbrir(agendar, new Set(['admin', 'tecnico'])), true);
  assert.equal(podeAbrir(agendar, new Set(['tecnico'])), false);
  assert.equal(podeAbrir(cliente, new Set(['tecnico'])), true);
  assert.equal(podeAbrir(cliente, new Set(['visitante'])), false);
  assert.equal(podeAbrir(null, new Set(['admin'])), false);
});

test('mensagem com botão Abrir; só telas que preenchem guardam a frase', () => {
  const m1 = mensagemDeNavegacao(DESTINOS.find((d) => d.id === 'cliente-novo'), 'novo cliente Ana');
  assert.equal(m1.abrir.rotulo, 'Abrir Novo cliente');
  assert.equal(m1.abrir.frase, 'novo cliente Ana');
  assert.equal(m1.abrir.preenche, true);
  const m2 = mensagemDeNavegacao(DESTINOS.find((d) => d.id === 'agenda'), 'abrir a agenda');
  assert.equal(m2.abrir.frase, '');
  assert.equal(m2.abrir.preenche, false);
});
