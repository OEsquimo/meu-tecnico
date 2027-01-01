import test from 'node:test';
import assert from 'node:assert/strict';
import { ehInicioDeBloqueio, iniciarBloqueio, avancarBloqueio, interpretarIntervalo, motivoDito } from '../../public/js/robo/bloqueio-conversa.js';

const HOJE = '2026-12-10';
const fazerIo = ({ agendados = [], folgas = [] } = {}) => {
  const gravados = [];
  return {
    gravados,
    tecnicos: async () => [{ id: 'u1', nome: 'Rafael Costa' }, { id: 'u2', nome: 'Marcos Frio' }],
    folgas: async () => folgas,
    expediente: async () => null,
    agendados: async () => agendados,
    salvar: async (d) => { gravados.push(d); return 'novo'; },
  };
};
const servico = (id, uid, dia, h = 9) => ({ id, status: 'agendado', tecnicoUids: [uid], clienteNome: 'Maria Souza', dataAgendada: new Date(`${dia}T${String(h).padStart(2, '0')}:00:00`) });

test('reconhece pedidos de bloqueio; perguntas ficam com a biblioteca', () => {
  for (const f of ['bloquear amanhã', 'quero bloquear o dia 15', 'marcar feriado dia 25/12', 'fechar a agenda na sexta', 'bloquear a agenda do Rafael de 20/12 a 24/12', 'não vou atender amanhã']) assert.equal(ehInicioDeBloqueio(f), true, f);
  for (const f of ['como bloquear um dia?', 'agendamentos de amanhã', 'quero fazer um agendamento', 'onde vejo as folgas?']) assert.equal(ehInicioDeBloqueio(f), false, f);
});

test('intervalos e motivos', () => {
  assert.deepEqual(interpretarIntervalo('bloquear de 20/12 a 24/12', HOJE), { de: '2026-12-20', ate: '2026-12-24' });
  assert.deepEqual(interpretarIntervalo('de 20 a 24 de dezembro', HOJE), { de: '2026-12-20', ate: '2026-12-24' });
  assert.deepEqual(interpretarIntervalo('bloquear amanhã', HOJE), { de: '2026-12-11', ate: '' });
  assert.deepEqual(interpretarIntervalo('bloquear dia 15/12', HOJE), { de: '2026-12-15', ate: '' });
  assert.equal(interpretarIntervalo('bloquear', HOJE), null);
  assert.equal(motivoDito('Rafael vai de férias'), 'ferias'); assert.equal(motivoDito('marcar feriado'), 'feriado');
});

test('horário solto é recusado com explicação (não existe no app) e oferece o dia inteiro com a data', async () => {
  const io = fazerIo();
  const r = await iniciarBloqueio('bloquear amanhã das 13h às 15h', io, HOJE);
  assert.equal(r.fluxo, null); assert.match(r.mensagem.texto, /DIAS inteiros/);
  assert.equal(r.mensagem.sugestoes[0].frase, 'bloquear 11/12/2026');
  const r2 = await iniciarBloqueio('bloquear a tarde de amanhã', io, HOJE); assert.equal(r2.fluxo, null);
  assert.equal(io.gravados.length, 0);
});

test('fluxo completo da equipe: pergunta só o que falta, resume, exige CONFIRMAR BLOQUEIO e grava', async () => {
  const io = fazerIo();
  let r = await iniciarBloqueio('quero bloquear dia 25/12 feriado', io, HOJE);
  assert.equal(r.fluxo.d.tecnicoUid, '*'); assert.equal(r.fluxo.etapa, 'confirmar');
  assert.ok(r.mensagem.linhas.includes('Quem: Toda a equipe') && r.mensagem.linhas.includes('Motivo: Feriado'));
  assert.match(r.mensagem.texto, /CONFIRMAR BLOQUEIO.*Nada foi gravado/);
  let x = await avancarBloqueio(r.fluxo, 'sim', io, HOJE);
  assert.match(x.mensagem.texto, /escreva exatamente CONFIRMAR BLOQUEIO/); assert.equal(io.gravados.length, 0, 'sim não basta');
  x = await avancarBloqueio(x.fluxo, 'CONFIRMAR BLOQUEIO', io, HOJE);
  assert.deepEqual(io.gravados, [{ tecnicoUid: '*', tipo: 'feriado', de: '2026-12-25', ate: '' }]);
  assert.equal(x.fluxo, null); assert.equal(x.mensagem.abrir.rota, '/folgas');
});

test('conversa passo a passo para um funcionário', async () => {
  const io = fazerIo();
  let r = await iniciarBloqueio('quero bloquear uma data', io, HOJE); assert.equal(r.fluxo.etapa, 'quem');
  r = await avancarBloqueio(r.fluxo, 'Rafael', io, HOJE); assert.equal(r.fluxo.etapa, 'periodo');
  r = await avancarBloqueio(r.fluxo, 'de 20/12 a 24/12', io, HOJE); assert.equal(r.fluxo.etapa, 'motivo');
  assert.deepEqual(r.mensagem.sugestoes.map((s) => s.rotulo).slice(0, 4), ['Folga', 'Férias', 'Licença', 'Atestado']);
  r = await avancarBloqueio(r.fluxo, 'férias', io, HOJE); assert.equal(r.fluxo.etapa, 'confirmar');
  assert.ok(r.mensagem.linhas.includes('Quem: Rafael Costa'));
  r = await avancarBloqueio(r.fluxo, 'CONFIRMAR BLOQUEIO', io, HOJE);
  assert.deepEqual(io.gravados[0], { tecnicoUid: 'u1', tipo: 'ferias', de: '2026-12-20', ate: '2026-12-24' });
  assert.equal(r.mensagem.abrir.rota, '/folgas/u1');
});

test('agendamentos existentes: só avisa, nunca cancela; outro técnico não conta; a equipe conta todos', async () => {
  const io = fazerIo({ agendados: [servico('s1', 'u1', '2026-12-15'), servico('s2', 'u2', '2026-12-15', 10)] });
  let r = await iniciarBloqueio('bloquear o Rafael dia 15/12 folga', io, HOJE);
  assert.ok(r.mensagem.linhas.some((l) => l.includes('1 agendamento já existe')), 'só o do Rafael');
  assert.match(r.mensagem.texto, /NÃO cancela nem muda/);
  r = await iniciarBloqueio('bloquear dia 15/12 feriado', io, HOJE);
  assert.ok(r.mensagem.linhas.some((l) => l.includes('2 agendamentos já existem')));
  assert.equal(io.gravados.length, 0);
});

test('cancelar, dia passado, dia já bloqueado e pergunta de ajuda', async () => {
  const io = fazerIo({ folgas: [{ tecnicoUid: '*', tipo: 'feriado', de: '2026-12-25', ate: '' }] });
  let r = await iniciarBloqueio('bloquear dia 25/12 feriado', io, HOJE);
  assert.equal(r.fluxo.etapa, 'periodo'); assert.match(r.mensagem.texto, /já está bloqueado/);
  r = await avancarBloqueio(r.fluxo, 'dia 28/12', io, HOJE); r = await avancarBloqueio(r.fluxo, 'recesso', io, HOJE);
  assert.equal(r.fluxo.etapa, 'confirmar');
  assert.equal(await avancarBloqueio(r.fluxo, 'como desfaço isso?', io, HOJE), null);
  const c = await avancarBloqueio(r.fluxo, 'cancelar', io, HOJE); assert.equal(c.fluxo, null); assert.match(c.mensagem.texto, /nada foi bloqueado/i);
  assert.equal(io.gravados.length, 0);
});
