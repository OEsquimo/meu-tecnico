import test from 'node:test';
import assert from 'node:assert/strict';
import { enderecoDeAbertura } from '../../public/js/nucleo/roteador.js';
import { pendentesDeHojeEAmanha } from '../../public/js/dominio/compromissos.js';
import { temConteudo, limparRascunho, enderecoDoRascunho } from '../../public/js/dominio/rascunho-cliente.js';

const q = (s) => new URLSearchParams(s);

test('abrir o app: sempre no Início, menos página pública e link com parâmetros', () => {
  assert.equal(enderecoDeAbertura('/agenda', q(''), { acesso: 'membro' }), '/');
  assert.equal(enderecoDeAbertura('/cliente/novo', q(''), { acesso: 'membro' }), '/');
  assert.equal(enderecoDeAbertura('/', q(''), { acesso: 'membro' }), null);
  assert.equal(enderecoDeAbertura('/h/abc', q(''), { acesso: 'publico' }), null, 'link do cliente abre onde foi pedido');
  assert.equal(enderecoDeAbertura('/agendar', q('data=2026-12-26'), { acesso: 'membro' }), null, 'link com parâmetros (abrir no app)');
  assert.equal(enderecoDeAbertura('/cliente/novo', q('rascunho=1'), { acesso: 'membro' }), null);
});

test('rascunho: em branco não conta; só campos conhecidos e com limite', () => {
  assert.equal(temConteudo({ nome: ' ', whatsapp: '', observacoes: '', enderecos: [{ rua: '', cep: '' }] }), false);
  assert.equal(temConteudo({ nome: 'Maria', whatsapp: '', observacoes: '', enderecos: [] }), true);
  assert.equal(temConteudo({ nome: '', whatsapp: '(81) 9', observacoes: '', enderecos: [] }), true);
  assert.equal(temConteudo({ nome: '', whatsapp: '', observacoes: '', enderecos: [{ rua: 'Rua A' }] }), true);
  const l = limparRascunho({ nome: 'x'.repeat(500), extra: 1, enderecos: Array.from({ length: 9 }, () => ({ rua: 'R', hack: 1 })) });
  assert.equal(l.nome.length, 120); assert.equal(l.enderecos.length, 5); assert.equal(l.extra, undefined); assert.equal(l.enderecos[0].hack, undefined);
  const e = enderecoDoRascunho({ lat: '-8.05', lng: '', rua: 'R', id: '' });
  assert.equal(e.lat, -8.05); assert.equal(e.lng, null); assert.equal(e.id, undefined);
});

test('aviso do compromisso: 1 dia antes, no dia e depois da data até marcar como feito', () => {
  const c = (id, data, extra = {}) => ({ id, data, hora: '', texto: id, repete: '', feitos: [], autorUid: 'u', autorNome: 'A', ...extra });
  const lista = [c('amanha', '2026-12-25'), c('hoje', '2026-12-24'), c('ontem', '2026-12-23'), c('feito', '2026-12-22', { feitos: ['2026-12-22'] }), c('longe', '2026-12-26'), c('velho', '2026-10-01')];
  const r = pendentesDeHojeEAmanha(lista, '2026-12-24', '2026-12-25');
  assert.deepEqual(r.amanha.map((x) => x.id), ['amanha']);
  assert.deepEqual(r.hoje.map((x) => x.id), ['hoje']);
  assert.deepEqual(r.atrasados.map((x) => x.id), ['ontem'], 'esquecido continua; feito e o de 2 meses atrás não');
  assert.equal(pendentesDeHojeEAmanha([c('depois', '2026-12-27')], '2026-12-24', '2026-12-25').amanha.length, 0, '2 dias antes não avisa');
});
