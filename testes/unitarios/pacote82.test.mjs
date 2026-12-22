// Pacote 82: pendência até concluir, lista "Qual serviço?" por equipamento e sem "Sem retorno" na lista de escolha.
import test from 'node:test';
import assert from 'node:assert/strict';
import { estaPendente, seloDoServico, resumoDaVisita } from '../../public/js/dominio/servicos.js';
import { montarConsultaDaLista, seloDaLista } from '../../public/js/dominio/lista-servicos.js';
import { tiposDoEquipamento, opcoesDeServico } from '../../public/js/dominio/catalogo-servicos.js';
import { equipamentoDoAparelho } from '../../public/js/dominio/aparelhos.js';

const futuro = new Date(2099, 0, 1);
const agora = new Date(2026, 10, 15, 10, 0);

test('pendência: vale para cancelado e para reagendado, e acaba só quando concluído', () => {
  assert.equal(estaPendente({ status: 'cancelado', pendente: true }), true);
  assert.equal(estaPendente({ status: 'agendado', pendente: true, reagendado: true }), true);
  assert.equal(estaPendente({ status: 'concluido', pendente: true, reagendado: true }), false); // a marca fica no histórico, mas já não vale
  assert.equal(estaPendente({ status: 'agendado' }), false);
  assert.equal(estaPendente({ status: 'cancelado' }), false);
});

test('selo do serviço reagendado e pendente', () => {
  const s = seloDoServico({ status: 'agendado', pendente: true, reagendado: true, dataAgendada: futuro }, agora);
  assert.equal(s.texto, 'Reagendado e pendente');
  assert.equal(s.tom, 'amarelo');
  assert.equal(seloDaLista({ status: 'agendado', pendente: true, reagendado: true, dataAgendada: futuro }, agora).texto, 'Reagendado e pendente');
  assert.equal(seloDoServico({ status: 'agendado', reagendado: true, dataAgendada: futuro }, agora).texto, 'Reagendado'); // sem pendência: como antes
  assert.equal(seloDoServico({ status: 'concluido', pendente: true, reagendado: true }, agora).texto, 'Concluído'); // concluiu: a pendência sai
  assert.equal(seloDaLista({ status: 'cancelado', pendente: true }, agora).texto, 'Pendente'); // cancelado pendente: como antes
});

test('resumo da visita conta o reagendado pendente e não conta o concluído', () => {
  const linhas = [{ status: 'concluido' }, { status: 'agendado', pendente: true, reagendado: true }, { status: 'cancelado', pendente: true }, { status: 'concluido', pendente: true }];
  assert.equal(resumoDaVisita(linhas), '2 concluídos · 2 pendentes');
});

test('filtro "Pendentes" traz cancelados e reagendados pendentes', () => {
  const p = montarConsultaDaLista({ status: 'pendente', ano: 2026, mes: 10, limite: 30 });
  assert.deepEqual(p.onde[0], ['status', 'in', ['cancelado', 'agendado']]);
  assert.deepEqual(p.onde[1], ['pendente', '==', true]);
});

const tipos = [
  { id: 'a1', nome: 'Limpeza', geraRetorno: true, retornoPadraoMeses: 3 },
  { id: 'a2', nome: 'Carga de gás', geraRetorno: false, retornoPadraoMeses: 0 },
  { id: 'g1', nome: 'Limpeza', equipamento: 'Geladeira', geraRetorno: false },
  { id: 'g2', nome: 'Troca de termostato', equipamento: 'Geladeira', geraRetorno: false },
  { id: 'f1', nome: 'Limpeza', equipamento: 'Freezer', geraRetorno: true, retornoPadraoMeses: 1 },
];

test('lista de escolha: só os serviços do equipamento do aparelho', () => {
  assert.deepEqual(tiposDoEquipamento(tipos, 'Ar condicionado').map((t) => t.id), ['a1', 'a2']); // tipo sem equipamento = ar condicionado
  assert.deepEqual(tiposDoEquipamento(tipos, 'geladeira').map((t) => t.id), ['g1', 'g2']); // sem diferenciar maiúscula
  assert.deepEqual(tiposDoEquipamento(tipos, '').map((t) => t.id), ['a1', 'a2', 'g1', 'g2', 'f1']); // equipamento desconhecido: todos
  assert.deepEqual(tiposDoEquipamento(tipos, 'Chopeira'), []);
});

test('equipamento do aparelho: Split é ar condicionado; pedido traz o equipamento; "Outro" sem nada = desconhecido', () => {
  assert.equal(equipamentoDoAparelho({ tipo: 'split' }), 'Ar condicionado');
  assert.equal(equipamentoDoAparelho({ tipo: 'outro', descricao: 'Equipamento: Geladeira. Pedido do cliente.' }), 'Geladeira');
  assert.equal(equipamentoDoAparelho({ tipo: 'outro' }), '');
});

test('opções: sem "Sem retorno"; filtrado não repete o equipamento; sem filtro mantém "(Geladeira)"', () => {
  const ar = opcoesDeServico(tiposDoEquipamento(tipos, 'Ar condicionado'), { equipamento: 'Ar condicionado' });
  assert.deepEqual(ar.map((o) => o.rotulo), ['Limpeza · Retorno em 3 meses', 'Carga de gás']);
  const sem = opcoesDeServico(tipos, { equipamento: '' }).map((o) => o.rotulo);
  assert.ok(sem.includes('Limpeza (Geladeira)') && sem.includes('Limpeza (Freezer) · Retorno em 1 mês'), sem.join(' | '));
  assert.ok(sem.every((r) => !r.includes('Sem retorno')));
  const marcado = opcoesDeServico([tipos[0]], { equipamento: 'Ar condicionado', marcadoId: 'a1' });
  assert.equal(marcado[0].rotulo, '✓ Limpeza · Retorno em 3 meses');
  assert.equal(opcoesDeServico([tipos[0]], { equipamento: 'Ar condicionado', comRetorno: false })[0].rotulo, 'Limpeza');
});
