import test from 'node:test';
import assert from 'node:assert/strict';
import { ehInicioDeAgendamento, iniciarAgendamento, avancarAgendamento, destinoDoAgendamento } from '../../public/js/robo/agendar-conversa.js';

const HOJE = '2026-12-10';
const fazerIo = ({ aparelhos = [{ id: 'a1', rotulo: 'Sala · Split (parede) · 12.000 BTUs', equipamento: 'Ar condicionado' }], tipos = [{ id: 't1', nome: 'Limpeza', duracaoMin: 60 }, { id: 't2', nome: 'Carga de gás', duracaoMin: 90 }], livres = null } = {}) => ({
  clientes: async () => [{ id: 'c1', nome: 'Maria Souza' }, { id: 'c2', nome: 'Carlos Menezes' }, { id: 'c3', nome: 'Carlos Souza' }],
  tecnicos: async () => [{ id: 'u1', nome: 'Rafael Costa' }, { id: 'u2', nome: 'Marcos Frio' }],
  aparelhos: async () => aparelhos,
  tipos: async () => tipos,
  livres: async (iso) => livres ? livres(iso) : (iso === '2026-12-12' ? [] : [
    { hora: '08:00', tecnicos: [{ uid: 'u1', nome: 'Rafael Costa' }, { uid: 'u2', nome: 'Marcos Frio' }] },
    { hora: '14:00', tecnicos: [{ uid: 'u2', nome: 'Marcos Frio' }] },
    { hora: '15:00', tecnicos: [{ uid: 'u1', nome: 'Rafael Costa' }, { uid: 'u2', nome: 'Marcos Frio' }] },
  ]),
});

test('reconhece o início do agendamento e ignora perguntas', () => {
  for (const f of ['quero fazer um agendamento', 'quero agendar um serviço', 'preciso marcar um atendimento', 'novo agendamento', 'agendar']) assert.equal(ehInicioDeAgendamento(f), true, f);
  for (const f of ['como agendar um serviço?', 'como faço um agendamento', 'agendamentos de hoje', 'cliente Maria amanhã às 14h']) assert.equal(ehInicioDeAgendamento(f), false, f);
});

test('conversa completa, uma pergunta por vez, na ordem do formulário', async () => {
  const io = fazerIo();
  let r = await iniciarAgendamento('quero fazer um agendamento', io, HOJE);
  assert.equal(r.fluxo.etapa, 'cliente');
  r = await avancarAgendamento(r.fluxo, 'Maria Souza', io, HOJE); assert.equal(r.fluxo.etapa, 'aparelho');
  assert.match(r.mensagem.sugestoes[0].rotulo, /Sala/);
  r = await avancarAgendamento(r.fluxo, 'Sala · Split (parede) · 12.000 BTUs', io, HOJE); assert.equal(r.fluxo.etapa, 'servico');
  r = await avancarAgendamento(r.fluxo, 'limpeza', io, HOJE); assert.equal(r.fluxo.etapa, 'data');
  r = await avancarAgendamento(r.fluxo, 'dia 15/12', io, HOJE); assert.equal(r.fluxo.etapa, 'hora');
  assert.deepEqual(r.mensagem.sugestoes.slice(0, 3).map((s) => s.rotulo), ['08:00', '14:00', '15:00']);
  r = await avancarAgendamento(r.fluxo, '15h', io, HOJE); assert.equal(r.fluxo.etapa, 'tecnico');
  r = await avancarAgendamento(r.fluxo, 'Rafael', io, HOJE); assert.equal(r.fluxo.etapa, 'confirmar');
  assert.ok(r.mensagem.linhas.includes('Técnico: Rafael Costa'));
  assert.match(r.mensagem.texto, /Nada foi salvo/);
  r = await avancarAgendamento(r.fluxo, 'sim', io, HOJE);
  assert.equal(r.fluxo, null);
  assert.equal(r.abrir.rota, '/agendar');
  const q = new URLSearchParams(r.abrir.consulta);
  assert.deepEqual([q.get('cliente'), q.get('aparelho'), q.get('tipo'), q.get('data')], ['c1', 'a1', 't1', '2026-12-15']);
  assert.equal(r.abrir.frase, 'às 15:00 com o técnico Rafael Costa');
});

test('a frase inicial já traz dados: o robô pergunta só o que falta', async () => {
  const io = fazerIo({ aparelhos: [] });
  let r = await iniciarAgendamento('quero agendar para Maria Souza amanhã às 08:00', io, HOJE);
  assert.equal(r.fluxo.d.clienteId, 'c1'); assert.equal(r.fluxo.d.data, '2026-12-11'); assert.equal(r.fluxo.d.hora, '08:00');
  assert.equal(r.fluxo.etapa, 'tecnico', 'sem aparelho pula aparelho e serviço; 2 técnicos livres às 08:00');
  assert.match(r.mensagem.nota, /não tem aparelho cadastrado/);
});

test('nome completo diferente não vira outro cliente; nome repetido pergunta', async () => {
  const io = fazerIo();
  let r = await iniciarAgendamento('quero fazer um agendamento', io, HOJE);
  let x = await avancarAgendamento(structuredClone(r.fluxo), 'Carlos', io, HOJE);
  assert.equal(x.fluxo.etapa, 'cliente'); assert.equal(x.mensagem.sugestoes.length, 3, 'dois Carlos + cancelar');
  x = await avancarAgendamento(x.fluxo, 'Carlos Souza', io, HOJE); assert.equal(x.fluxo.d.clienteId, 'c3');
  const y = await avancarAgendamento(structuredClone(r.fluxo), 'Fulano Inexistente', io, HOJE);
  assert.match(y.mensagem.texto, /Não achei esse cliente/);
});

test('valida com a agenda: dia passado, dia lotado, horário ocupado, técnico ocupado', async () => {
  const io = fazerIo({ aparelhos: [] });
  let r = await iniciarAgendamento('quero fazer um agendamento para Maria Souza', io, HOJE);
  assert.equal(r.fluxo.etapa, 'data');
  let x = await avancarAgendamento(r.fluxo, 'dia 12/12', io, HOJE); assert.equal(x.fluxo.etapa, 'data'); assert.match(x.mensagem.nota, /não tem horário livre/);
  x = await avancarAgendamento(x.fluxo, 'dia 15/12', io, HOJE);
  x = await avancarAgendamento(x.fluxo, '10h', io, HOJE); assert.equal(x.fluxo.etapa, 'hora'); assert.match(x.mensagem.nota, /10:00 não está livre/);
  x = await avancarAgendamento(x.fluxo, '14h', io, HOJE);
  assert.equal(x.fluxo.etapa, 'confirmar', 'às 14h só Marcos está livre: escolhido sozinho e avisado');
  assert.equal(x.fluxo.d.tecnicoNome, 'Marcos Frio'); assert.match(x.mensagem.nota, /o único livre/);
  const passado = await iniciarAgendamento('quero agendar', io, HOJE);
  passado.fluxo.d.clienteId = 'c1'; passado.fluxo.d.clienteNome = 'Maria Souza'; passado.fluxo.d.aparelhoId = ''; passado.fluxo.d.tipoId = ''; passado.fluxo.d.data = '2026-12-01'; passado.fluxo.etapa = 'data';
  const p = await avancarAgendamento(passado.fluxo, 'ok', io, HOJE);
  assert.ok(p === null || /já passou/.test(p.mensagem.nota ?? ''), 'dia passado guardado no fluxo nunca chega ao resumo');
});

test('técnico pedido na frase que está ocupado é trocado com aviso; "qualquer um" deixa para o sistema', async () => {
  const io = fazerIo({ aparelhos: [] });
  let r = await iniciarAgendamento('agendar Maria Souza dia 15/12 às 14h com o técnico Rafael', io, HOJE);
  assert.equal(r.fluxo.etapa, 'tecnico'); assert.match(r.mensagem.nota, /Rafael Costa está ocupado/);
  r = await avancarAgendamento(r.fluxo, 'qualquer um', io, HOJE);
  assert.equal(r.fluxo.etapa, 'confirmar'); assert.ok(r.mensagem.linhas.includes('Técnico: o sistema escolhe o que estiver livre'));
  assert.equal(destinoDoAgendamento(r.fluxo.d).frase, 'às 14:00');
});

test('mudar dia/horário/técnico volta só àquela pergunta; cancelar encerra; pergunta de ajuda sai do fluxo', async () => {
  const io = fazerIo({ aparelhos: [] });
  let r = await iniciarAgendamento('agendar Maria Souza dia 15/12 às 15h', io, HOJE);
  r = await avancarAgendamento(r.fluxo, 'Rafael', io, HOJE); assert.equal(r.fluxo.etapa, 'confirmar');
  let x = await avancarAgendamento(r.fluxo, 'mudar o horário', io, HOJE); assert.equal(x.fluxo.etapa, 'hora'); assert.equal(x.fluxo.d.data, '2026-12-15');
  x = await avancarAgendamento(x.fluxo, 'de manhã', io, HOJE); assert.equal(x.fluxo.etapa, 'hora'); assert.deepEqual(x.mensagem.sugestoes.map((s) => s.rotulo), ['08:00', 'Cancelar']);
  assert.equal(await avancarAgendamento(x.fluxo, 'como escolho o técnico?', io, HOJE), null);
  const c = await avancarAgendamento(x.fluxo, 'cancelar', io, HOJE);
  assert.equal(c.fluxo, null); assert.match(c.mensagem.texto, /não agendei nada/);
  assert.equal(c.abrir, undefined);
});
