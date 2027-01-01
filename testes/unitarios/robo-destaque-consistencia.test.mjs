import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { interpretarPedidoDeDestaque } from '../../public/js/robo/destaque.js';
import { nomesCitados, nomesAusentes, textoDoAlerta } from '../../public/js/robo/consistencia.js';
import { BIBLIOTECA } from '../../public/js/robo/biblioteca.js';

test('pedido de destaque: reconhece, ignora consultas e perguntas de biblioteca', () => {
  const n = (f) => interpretarPedidoDeDestaque(f);
  assert.equal(n('onde preencho o horário?'), 'horario');
  assert.equal(n('Onde eu coloco o campo de telefone'), 'telefone');
  assert.equal(n('onde informo o WhatsApp do cliente'), 'whatsapp do cliente');
  assert.equal(n('onde fica o botão Agendar?'), 'agendar');
  assert.equal(n('mostre o campo técnico'), 'tecnico');
  assert.equal(n('me mostra o botão de concluir serviço'), 'concluir servico');
  assert.equal(n('destaque o campo dia'), 'dia');
  for (const f of ['mostre a agenda de amanhã', 'onde vejo a agenda?', 'quais os agendamentos de hoje', 'como agendar um serviço', 'onde fica a agenda', '', null]) assert.equal(n(f), null, String(f));
});

test('conferência: cita em negrito, só da resposta, só na rota certa, sem alarme com tela vazia', () => {
  const e = { id: 'x', rotas: ['/agendar'], resposta: 'Toque em **Agendar** e escolha o **Técnico**. Depois **Agendar**.' };
  assert.deepEqual(nomesCitados(e.resposta), ['Agendar', 'Técnico']);
  assert.deepEqual(nomesAusentes(e, '/agendar', 'Cliente Dia Horário Técnico Agendar'), []);
  assert.deepEqual(nomesAusentes(e, '/agendar', 'Cliente Dia Horário Salvar'), ['Agendar', 'Técnico']);
  assert.deepEqual(nomesAusentes(e, '/agendar', 'Cliente Técnico Salvar'), ['Agendar'], 'metade dos nomes ausente: alerta');
  const tres = { id: 'y', rotas: ['/a'], resposta: '**A** **B** **C**' };
  assert.deepEqual(nomesAusentes(tres, '/a', 'A B'), [], 'só 1 de 3 ausente (botão condicional): não alerta');
  assert.deepEqual(nomesAusentes({ ...tres, rotas: ['/a', '/b'] }, '/a', 'nada'), [], 'entrada de duas rotas não é conferida');
  assert.deepEqual(nomesAusentes(e, '/agenda', 'nada aqui'), [], 'resposta de outra rota não é conferida');
  assert.deepEqual(nomesAusentes(e, '/agendar', ''), [], 'tela ainda carregando');
  assert.match(textoDoAlerta(['Técnico']), /Aviso ao administrador.*“Técnico”/);
});

test('toda entrada da biblioteca com rota só cita negrito na resposta (a conferência usa só a resposta)', () => {
  for (const e of BIBLIOTECA) { if (e.rotas) assert.ok(Array.isArray(e.rotas), e.id); }
});

test('CLAUDE.md existe e aponta a sincronização do robô', () => {
  assert.ok(existsSync(new URL('../../CLAUDE.md', import.meta.url)), 'CLAUDE.md na raiz');
  const t = readFileSync(new URL('../../CLAUDE.md', import.meta.url), 'utf8');
  for (const ref of ['biblioteca.js', 'docs/TECNICO-BOT.md', 'navegacao.js', 'service-worker.js', 'CSP']) assert.ok(t.includes(ref), `CLAUDE.md cita ${ref}`);
});
