import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarOperacao, escolherAlvo, rotuloDoAlvo, TEXTOS } from '../../public/js/robo/operacoes.js';

const HOJE = '2026-12-10';
const l = (id, cliente, h, extra = {}) => ({ id, clienteId: `c-${cliente}`, clienteNome: cliente, tipoServicoNome: 'Limpeza', dataAgendada: new Date(2026, 11, 10, h, 0), ...extra });

test('reconhece concluir e iniciar; ignora perguntas e assuntos de fora', () => {
  assert.deepEqual(interpretarOperacao('concluir o serviço da Maria'), { acao: 'concluir', este: false });
  assert.deepEqual(interpretarOperacao('concluir este serviço'), { acao: 'concluir', este: true });
  assert.equal(interpretarOperacao('terminei o atendimento do Carlos').acao, 'concluir');
  assert.equal(interpretarOperacao('finalizar o serviço de hoje').acao, 'concluir');
  assert.equal(interpretarOperacao('iniciar o serviço da Ana').acao, 'iniciar');
  assert.equal(interpretarOperacao('vou começar o atendimento').acao, 'iniciar');
  for (const f of ['como concluir um serviço?', 'como iniciar o serviço', 'terminar a conversa', 'quais os agendamentos de hoje', 'cliente Maria amanhã às 14h']) assert.equal(interpretarOperacao(f), null, f);
});

test('escolhe o serviço pelo cliente, hora e dia', () => {
  const lista = [l(1, 'Maria Souza', 9), l(2, 'Ana Lima', 14), l(3, 'Maria Souza', 16)];
  assert.equal(escolherAlvo(lista, 'concluir o serviço da Ana', HOJE).linhas[0].id, 2);
  const m = escolherAlvo(lista, 'concluir o serviço da Maria', HOJE); assert.equal(m.tipo, 'varios'); assert.deepEqual(m.linhas.map((x) => x.id), [1, 3]);
  assert.equal(escolherAlvo(lista, 'concluir o serviço da Maria às 16h', HOJE).linhas[0].id, 3);
  assert.equal(escolherAlvo(lista, 'concluir o serviço da Carla', HOJE).tipo, 'nenhum', 'cliente citado que não está na lista: não adivinha');
  assert.equal(escolherAlvo([], 'concluir o serviço da Maria', HOJE).tipo, 'nenhum');
  assert.equal(escolherAlvo([l(1, 'Maria Souza', 9)], 'concluir o serviço de hoje', HOJE).tipo, 'um');
});

test('nome completo que não existe nos candidatos não vira outro cliente', () => {
  const lista = [l(1, 'Carlos Menezes', 9), l(2, 'Ana Lima', 10)];
  assert.equal(escolherAlvo(lista, 'concluir o serviço do cliente Carlos Souza', HOJE).tipo, 'nenhum');
});

test('muitos candidatos e nada que identifique: pergunta o cliente', () => {
  const lista = Array.from({ length: 8 }, (_, i) => l(i + 1, `Cliente${i}`, 8 + i));
  assert.equal(escolherAlvo(lista, 'concluir o serviço', HOJE).tipo, 'perguntar');
});

test('rótulos e destinos', () => {
  assert.equal(rotuloDoAlvo(l(1, 'Maria Souza', 9), HOJE), '09:00 Maria Souza · Limpeza');
  assert.equal(rotuloDoAlvo({ ...l(1, 'Maria Souza', 9), dataAgendada: new Date(2026, 11, 8, 9, 0) }, HOJE), '08/12 09:00 Maria Souza · Limpeza');
  assert.equal(TEXTOS.concluir.rota('x y'), '/concluir/x%20y');
  assert.equal(TEXTOS.iniciar.rota('abc'), '/servico/abc');
});
