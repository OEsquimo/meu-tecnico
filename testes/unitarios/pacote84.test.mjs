// Pacote 84: lista de Serviços — contagens por botão, cores, blocos de Agendados e busca.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAdaptadorMemoria } from '../../public/js/nucleo/adaptador-memoria.js';
import { definirAdaptadorBanco, gravar, operacao as op, contar } from '../../public/js/nucleo/banco.js';
import { definirAdaptadorAuth } from '../../public/js/nucleo/autenticacao.js';
import { contarServicosDaLista, listarServicosDaLista } from '../../public/js/servicos/servicos.js';
import { COR_DO_FILTRO, STATUS_DA_LISTA, blocosDeAgendados, visitaCombinaComBusca, consultaDeContagem } from '../../public/js/dominio/lista-servicos.js';
import { agruparConcluidos, seloDoServico } from '../../public/js/dominio/servicos.js';

const E = 'e1';
const col = (id) => `empresas/${E}/servicos/${id}`;

async function banco() {
  const adaptador = criarAdaptadorMemoria({ persistir: false });
  definirAdaptadorBanco(adaptador.banco);
  if (adaptador.auth) definirAdaptadorAuth(adaptador.auth);
}

test('cada botão tem a cor do selo do cartão (Cancelado e Todos sem cor)', () => {
  assert.deepEqual(STATUS_DA_LISTA.map((o) => o.valor).sort(), Object.keys(COR_DO_FILTRO).sort());
  assert.equal(COR_DO_FILTRO.agendado, 'azul');
  assert.equal(COR_DO_FILTRO.pendente, 'amarelo');
  assert.equal(COR_DO_FILTRO['a-receber'], 'laranja');
  assert.equal(COR_DO_FILTRO.concluido, 'verde');
  assert.equal(COR_DO_FILTRO.reagendado, 'roxo');
  assert.equal(COR_DO_FILTRO.cancelado, '');
  assert.equal(COR_DO_FILTRO.todos, '');
  assert.deepEqual(seloDoServico({ status: 'cancelado' }), { texto: 'Cancelado', tom: '' });
  assert.deepEqual(seloDoServico({ status: 'cancelado', pendente: true }), { texto: 'Pendente', tom: 'amarelo' });
  assert.deepEqual(seloDoServico({ status: 'concluido', valorDefinido: true, pago: false }), { texto: 'Concluído a receber', tom: 'laranja' });
});

test('consulta de contagem leva só os filtros (sem ordem nem limite)', () => {
  const c = consultaDeContagem({ status: 'concluido', ano: 2031, mes: 2 });
  assert.deepEqual(Object.keys(c), ['onde']);
  assert.equal(c.onde[0][0], 'status');
});

test('contar: serviços por situação; Pendentes e Agendados no total, o resto no mês', async () => {
  await banco();
  const d = (m, dia) => new Date(2031, m, dia, 9, 0);
  await gravar([
    op.definir(col('a1'), { status: 'agendado', clienteNome: 'A1', dataAgendada: d(2, 10) }),
    op.definir(col('a2'), { status: 'agendado', clienteNome: 'A2', dataAgendada: d(5, 10) }),
    op.definir(col('c1'), { status: 'concluido', clienteNome: 'C1', dataAgendada: d(2, 5) }),
    op.definir(col('c2'), { status: 'concluido', clienteNome: 'C2', dataAgendada: d(3, 5) }),
    op.definir(col('x1'), { status: 'cancelado', clienteNome: 'X1', dataAgendada: d(2, 6) }),
    op.definir(col('p1'), { status: 'cancelado', pendente: true, clienteNome: 'P1', dataAgendada: d(0, 7) }),
    op.definir(col('p2'), { status: 'agendado', reagendado: true, pendente: true, clienteNome: 'P2', dataAgendada: d(8, 9) }),
  ]);
  const n = await contarServicosDaLista({ empresaId: E, ano: 2031, mes: 2 });
  assert.equal(n.agendado, 3);
  assert.equal(n.pendente, 2, 'pendentes de qualquer mês');
  assert.equal(n.concluido, 1, 'só março');
  assert.equal(n.cancelado, 1);
  assert.equal(n.reagendado, 0);
  assert.equal(await contar(`empresas/${E}/servicos`, { onde: [['status', '==', 'agendado']] }), 3);
  // Pendentes de outros meses aparecem na lista (sem filtro de mês)
  const pend = await listarServicosDaLista({ empresaId: E, status: 'pendente', ano: 2031, mes: 2, limite: 30 });
  assert.deepEqual(pend.map((s) => s.clienteNome), ['P2', 'P1']);
});

test('Agendados em blocos: Atrasados, Hoje, Amanhã e Próximos dias', () => {
  const agora = new Date(2031, 2, 10, 12, 0);
  const lin = (id, nome, dia, hora) => ({ id, clienteNome: nome, status: 'agendado', aparelhoId: id, dataAgendada: new Date(2031, 2, dia, hora, 0), tipoServicoId: 't' });
  const visitas = agruparConcluidos([lin('1', 'Atrasada', 9, 16), lin('2', 'Hoje 1', 10, 14), lin('3', 'Amanha', 11, 9), lin('4', 'Depois', 20, 9)]);
  const b = blocosDeAgendados(visitas, agora);
  assert.deepEqual(b.map((x) => x.titulo), ['Atrasados', 'Hoje', 'Amanhã', 'Próximos dias']);
  assert.deepEqual(b.map((x) => x.visitas.length), [1, 1, 1, 1]);
  assert.deepEqual(blocosDeAgendados([], agora), []);
});

test('busca por cliente ignora acento e maiúscula; procura também no endereço', () => {
  const v = { clienteNome: 'José da Conceição', linhas: [{ local: 'Rua das Flores, 120' }] };
  assert.equal(visitaCombinaComBusca(v, 'jose'), true);
  assert.equal(visitaCombinaComBusca(v, 'CONCEICAO'), true);
  assert.equal(visitaCombinaComBusca(v, 'flores'), true);
  assert.equal(visitaCombinaComBusca(v, 'maria'), false);
  assert.equal(visitaCombinaComBusca(v, '  '), true);
});
