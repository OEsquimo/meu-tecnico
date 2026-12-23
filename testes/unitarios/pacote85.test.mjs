// Pacote 85: período Dia / Semana / Mês / Tudo para qualquer situação da lista de Serviços.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAdaptadorMemoria } from '../../public/js/nucleo/adaptador-memoria.js';
import { definirAdaptadorBanco, gravar, operacao as op } from '../../public/js/nucleo/banco.js';
import { definirAdaptadorAuth } from '../../public/js/nucleo/autenticacao.js';
import { contarServicosDaLista, listarServicosDaLista, contarAReceber } from '../../public/js/servicos/servicos.js';
import {
  intervaloDoPeriodo, moverReferencia, textoDoPeriodo, modoPadraoDoPeriodo, modoValido, dentroDoPeriodo, montarConsultaDaLista,
} from '../../public/js/dominio/lista-servicos.js';

const E = 'e1';
const col = (id) => `empresas/${E}/servicos/${id}`;
const d = (m, dia, h = 9) => new Date(2031, m, dia, h, 0);

async function banco() {
  const adaptador = criarAdaptadorMemoria({ persistir: false });
  definirAdaptadorBanco(adaptador.banco);
  if (adaptador.auth) definirAdaptadorAuth(adaptador.auth);
}

test('intervalo: dia, semana (segunda a domingo), mês e tudo', () => {
  const ref = d(2, 19); // quarta-feira, 19/03/2031
  const dia = intervaloDoPeriodo('dia', ref);
  assert.equal(dia.de.getDate(), 19); assert.equal(dia.ate.getDate(), 20);
  const sem = intervaloDoPeriodo('semana', ref);
  assert.equal(sem.de.getDay(), 1, 'começa na segunda');
  assert.equal(sem.de.getDate(), 17); assert.equal(sem.ate.getDate(), 24);
  const mes = intervaloDoPeriodo('mes', ref);
  assert.equal(mes.de.getDate(), 1); assert.equal(mes.ate.getMonth(), 3);
  assert.equal(intervaloDoPeriodo('tudo', ref), null);
});

test('setas andam um dia, uma semana ou um mês (virando mês e ano)', () => {
  assert.equal(moverReferencia('dia', d(11, 31), 1).getFullYear(), 2032);
  assert.equal(moverReferencia('semana', d(2, 19), -1).getDate(), 12);
  const m = moverReferencia('mes', d(0, 31), -1);
  assert.equal(m.getFullYear(), 2030); assert.equal(m.getMonth(), 11);
  assert.equal(moverReferencia('tudo', d(2, 19), 1).getDate(), 19);
});

test('textos da caixa de período', () => {
  assert.equal(textoDoPeriodo('dia', d(2, 19), 'concluido').titulo, 'Qua, 19/03/2031');
  assert.equal(textoDoPeriodo('semana', d(2, 19), 'agendado').titulo, '17/03 a 23/03/2031');
  assert.equal(textoDoPeriodo('mes', d(2, 19), 'agendado').titulo, 'Março de 2031');
  assert.equal(textoDoPeriodo('tudo', d(2, 19), 'agendado').titulo, 'A partir de hoje');
  assert.equal(textoDoPeriodo('tudo', d(2, 19), 'pendente').titulo, 'Todos os períodos');
});

test('padrão de cada situação e modo inválido', () => {
  for (const s of ['agendado', 'pendente', 'a-receber']) assert.equal(modoPadraoDoPeriodo(s), 'tudo');
  for (const s of ['concluido', 'cancelado', 'reagendado', 'todos']) assert.equal(modoPadraoDoPeriodo(s), 'mes');
  assert.equal(modoValido('semana'), 'semana');
  assert.equal(modoValido('ano'), null);
});

test('consulta: o período entra em qualquer situação; Tudo não filtra data', () => {
  const sem = intervaloDoPeriodo('semana', d(2, 19));
  for (const status of ['agendado', 'pendente', 'concluido', 'cancelado', 'reagendado', 'todos']) {
    const com = montarConsultaDaLista({ status, periodo: sem, limite: 30 });
    assert.equal(com.onde.filter((c) => c[0] === 'dataAgendada').length, 2, `${status} com período`);
    const tudo = montarConsultaDaLista({ status, periodo: null, limite: 30 });
    assert.equal(tudo.onde.filter((c) => c[0] === 'dataAgendada').length, 0, `${status} em Tudo`);
  }
});

test('lista e contagem seguem o período escolhido', async () => {
  await banco();
  await gravar([
    op.definir(col('a1'), { status: 'agendado', clienteNome: 'A1', dataAgendada: d(2, 19) }),
    op.definir(col('a2'), { status: 'agendado', clienteNome: 'A2', dataAgendada: d(2, 21) }),
    op.definir(col('a3'), { status: 'agendado', clienteNome: 'A3', dataAgendada: d(4, 2) }),
    op.definir(col('p1'), { status: 'cancelado', pendente: true, clienteNome: 'P1', dataAgendada: d(2, 20) }),
    op.definir(col('p2'), { status: 'cancelado', pendente: true, clienteNome: 'P2', dataAgendada: d(0, 3) }),
    op.definir(col('c1'), { status: 'concluido', clienteNome: 'C1', dataAgendada: d(2, 19) }),
  ]);
  const dia = intervaloDoPeriodo('dia', d(2, 19));
  const sem = intervaloDoPeriodo('semana', d(2, 19)); // 17/03 a 23/03
  const mes = intervaloDoPeriodo('mes', d(2, 19));
  let n = await contarServicosDaLista({ empresaId: E, periodo: dia });
  assert.equal(n.agendado, 1); assert.equal(n.concluido, 1); assert.equal(n.pendente, 0);
  n = await contarServicosDaLista({ empresaId: E, periodo: sem });
  assert.equal(n.agendado, 2); assert.equal(n.pendente, 1);
  n = await contarServicosDaLista({ empresaId: E, periodo: mes });
  assert.equal(n.agendado, 2);
  n = await contarServicosDaLista({ empresaId: E, periodo: null });
  assert.equal(n.agendado, 3); assert.equal(n.pendente, 2);
  const lista = await listarServicosDaLista({ empresaId: E, status: 'pendente', periodo: sem, limite: 30 });
  assert.deepEqual(lista.map((s) => s.clienteNome), ['P1']);
  const todos = await listarServicosDaLista({ empresaId: E, status: 'agendado', periodo: null, limite: 30 });
  assert.equal(todos.length, 3);
});

test('A receber também segue o período (pela data de conclusão)', async () => {
  await banco();
  await gravar([
    op.definir(col('r1'), { status: 'concluido', pago: false, clienteId: 'c1', agendamentoId: 'g1', dataConclusao: d(2, 19) }),
    op.definir(col('r2'), { status: 'concluido', pago: false, clienteId: 'c2', agendamentoId: 'g2', dataConclusao: d(5, 3) }),
  ]);
  assert.equal(await contarAReceber({ empresaId: E }), 2);
  assert.equal(await contarAReceber({ empresaId: E, periodo: intervaloDoPeriodo('mes', d(2, 1)) }), 1);
  assert.equal(await contarAReceber({ empresaId: E, periodo: intervaloDoPeriodo('dia', d(2, 20)) }), 0);
  assert.equal(dentroDoPeriodo(d(2, 19), null), true);
  assert.equal(dentroDoPeriodo(undefined, intervaloDoPeriodo('dia', d(2, 19))), false);
});
