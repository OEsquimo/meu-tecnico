import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarConsulta, interpretarPeriodo, periodoDoDia, situacaoPedida, filtrarLinhas, linhaDoServico, rotuloDoDia } from '../../public/js/robo/consultas.js';

const HOJE = '2026-12-10'; // quinta-feira

test('períodos', () => {
  assert.equal(interpretarPeriodo('agendamentos do dia 15', HOJE).de, '2026-12-15');
  assert.equal(interpretarPeriodo('amanhã', HOJE).de, '2026-12-11');
  assert.equal(interpretarPeriodo('dia 2 de janeiro', HOJE).de, '2027-01-02');
  assert.equal(interpretarPeriodo('2 de janeiro de 2027', HOJE).de, '2027-01-02');
  assert.equal(interpretarPeriodo('próxima segunda', HOJE).de, '2026-12-14');
  const sem = interpretarPeriodo('esta semana', HOJE);
  assert.equal(sem.de, '2026-12-07'); assert.equal(sem.ate, '2026-12-14');
  const prox = interpretarPeriodo('próxima semana', HOJE);
  assert.equal(prox.de, '2026-12-14'); assert.equal(prox.ate, '2026-12-21');
  const mes = interpretarPeriodo('neste mês', HOJE); assert.equal(mes.de, '2026-12-01'); assert.equal(mes.ate, '2027-01-01');
  assert.equal(interpretarPeriodo('próximo mês', HOJE).de, '2027-01-01');
  assert.equal(interpretarPeriodo('sem data', HOJE), null);
});

test('"dia N" que já passou neste mês pergunta em vez de chutar', () => {
  const p = interpretarPeriodo('quais os agendamentos do dia 2', HOJE);
  assert.equal(p.passada, true);
  assert.equal(p.opcoes.length, 2);
  assert.match(p.opcoes[1].frase, /2 de janeiro de 2027/);
  assert.equal(interpretarPeriodo('dia 10', HOJE).de, '2026-12-10', 'hoje não é passado');
});

test('partes do dia e situação', () => {
  assert.equal(periodoDoDia('atendimentos da manhã'), 'manha');
  assert.equal(periodoDoDia('serviços da tarde'), 'tarde');
  assert.equal(periodoDoDia('às 14h da tarde'), null, 'com hora marcada não é parte do dia');
  assert.equal(situacaoPedida('serviços concluídos'), 'concluido');
  assert.equal(situacaoPedida('os cancelados de ontem'), 'cancelado');
  assert.equal(situacaoPedida('o que tenho amanhã'), null);
});

test('reconhece consultas da agenda (várias formas da mesma pergunta)', () => {
  const tipo = (f) => interpretarConsulta(f, HOJE)?.tipo ?? null;
  for (const f of ['Quais são os agendamentos do dia 15?', 'Mostre a agenda do dia 15 deste mês', 'O que tenho marcado para o dia 15?',
    'Quero ver os atendimentos de 15 de dezembro', 'Mostre os agendamentos do dia 15 de dezembro', 'Tenho algum serviço marcado para amanhã?',
    'Quais clientes vou atender amanhã', 'Como está minha agenda amanhã?', 'O que tenho às 8 horas?', 'Quem está marcado às 14h?',
    'Tenho atendimento às 10h?', 'Mostre os atendimentos da manhã', 'Mostre os serviços da tarde', 'agenda da próxima semana']) {
    assert.equal(tipo(f), 'agenda', f);
  }
  for (const f of ['Mostre os horários disponíveis', 'Quais horários estão livres?', 'Quais horários estão ocupados amanhã?']) assert.equal(tipo(f), 'livres', f);
});

test('NÃO são consultas: perguntas de "como fazer" e pedidos de preencher', () => {
  const tipo = (f) => interpretarConsulta(f, HOJE)?.tipo ?? null;
  assert.equal(tipo('como agendar um serviço'), null);
  assert.equal(tipo('onde vejo a agenda?'), null);
  assert.equal(tipo('agendamento para João Pereira dia 15/12 às 14h'), null);
  assert.equal(tipo('cliente Maria amanhã às 14h com o técnico João'), null);
  assert.equal(tipo('quero cadastrar um cliente'), null);
});

test('consultas de cliente', () => {
  const c = (f) => interpretarConsulta(f, HOJE);
  assert.equal(c('buscar cliente Maria Souza').alvo, 'dados');
  assert.equal(c('qual o telefone da Maria Souza').alvo, 'telefone');
  assert.equal(c('aparelhos do cliente João Pereira').alvo, 'aparelhos');
  assert.equal(c('histórico do cliente João Pereira').alvo, 'historico');
  assert.equal(c('procurar 81 98325 9341').alvo, 'dados');
});

test('filtros e texto das linhas', () => {
  const d = (h, m = 0) => new Date(2026, 11, 15, h, m);
  const nomes = (l) => l.tec || [];
  const linhas = [
    { id: 1, dataAgendada: d(8), duracaoMin: 60, status: 'agendado', clienteNome: 'Ana', tipoServicoNome: 'Limpeza', aparelhoResumo: 'Split 12.000 BTUs', tec: ['Rafael'] },
    { id: 2, dataAgendada: d(14), duracaoMin: 120, status: 'agendado', clienteNome: 'Bia', tipoServicoNome: 'Instalação', tec: ['Marcos'] },
    { id: 3, dataAgendada: d(15), duracaoMin: 60, status: 'concluido', clienteNome: 'Caio', tipoServicoNome: 'Limpeza', tec: ['Rafael'] },
    { id: 4, dataAgendada: d(9), duracaoMin: 60, status: 'cancelado', clienteNome: 'Dani', tipoServicoNome: 'Limpeza', tec: [] },
  ];
  const ids = (o) => filtrarLinhas(linhas, { ...o, nomesDosTecnicos: nomes }).map((l) => l.id);
  assert.deepEqual(ids({}), [1, 2, 3], 'cancelado fica de fora se não pedir');
  assert.deepEqual(ids({ parteDoDia: 'manha' }), [1]);
  assert.deepEqual(ids({ parteDoDia: 'tarde' }), [2, 3]);
  assert.deepEqual(ids({ hora: '08:00' }), [1]);
  assert.deepEqual(ids({ hora: '15:00' }), [2, 3], 'serviço de 2h começado às 14h ainda está em andamento às 15h');
  assert.deepEqual(ids({ situacao: 'cancelado' }), [4]);
  assert.deepEqual(ids({ tecnico: 'rafael' }), [1, 3]);
  assert.equal(linhaDoServico(linhas[0], { nomesDosTecnicos: nomes }), '08:00 · Ana · Limpeza · Split 12.000 BTUs · Técnico: Rafael');
  assert.match(linhaDoServico(linhas[2], { nomesDosTecnicos: nomes }), /Concluído$/);
  assert.equal(rotuloDoDia('2026-12-15'), 'Terça-feira, 15 de dezembro');
});

test('"agendamentos de amanhã" / "agenda desta semana" sem verbo também consultam; com nome de cliente não', () => {
  const tipo = (f) => interpretarConsulta(f, HOJE)?.tipo ?? null;
  assert.equal(tipo('agendamentos de amanhã'), 'agenda');
  assert.equal(tipo('agenda desta semana'), 'agenda');
  assert.equal(tipo('agendamentos do dia 2'), 'agenda');
  assert.equal(tipo('agendamento para João amanhã'), null);
  assert.equal(tipo('agendamento para amanhã às 14h com João Pereira'), 'agenda', 'ambíguo: o robô só consulta antes do preenchimento quando há pedido claro');
});
