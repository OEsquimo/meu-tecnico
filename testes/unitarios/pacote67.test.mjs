import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registroDoHistorico, linhasDoHistorico, resumoDaExclusao } from '../../public/js/dominio/oportunidades.js';

const norm = (l) => ({ titulo: l.titulo, sub: l.sub.replace(/\u00a0/g, ' ') });
const criada = { toMillis: () => new Date(2026, 11, 12, 10).getTime() };
const o = { id: 'ABCD2345', servico: 'Ar condicionado · Instalação', estado: 'PE', cidade: 'Recife', bairro: 'Madalena', valorCentavos: 500, criadoEm: criada, vagasPreenchidas: 1 };

test('registro do Histórico: só texto (data, serviço, local, valor, quem pagou), nada do cliente', () => {
  const r = registroDoHistorico({ ...o, clienteNome: 'Lady', rua: 'Rua X', whatsapp: '5581999999999' }, ['Eletrical clima']);
  assert.deepEqual(Object.keys(r).sort(), ['criadaEm', 'local', 'oportunidadeId', 'pagoPor', 'servico', 'valorCentavos']);
  assert.equal(r.local, 'Recife/PE — Madalena');
  assert.equal(r.valorCentavos, 500);
  assert.deepEqual(r.pagoPor, ['Eletrical clima']);
  assert.doesNotMatch(JSON.stringify(r), /Lady|Rua X|5581999/);
});

test('registro com 2 pagantes: valor total e nomes sem repetir', () => {
  const r = registroDoHistorico({ ...o, vagas: 2, vagasPreenchidas: 2 }, ['Ana', 'Beto', 'Ana']);
  assert.equal(r.valorCentavos, 1000); assert.deepEqual(r.pagoPor, ['Ana', 'Beto']);
});

test('linhas do Histórico: "data · serviço" e "local · valor · pago por …"', () => {
  assert.deepEqual(norm(linhasDoHistorico(registroDoHistorico(o, ['Eletrical clima']))), { titulo: '12/12/2026 · Ar condicionado · Instalação', sub: 'Recife/PE — Madalena · R$ 5,00 · pago por Eletrical clima' });
  assert.match(linhasDoHistorico(registroDoHistorico({ ...o, vagas: 2 }, ['Ana', 'Beto'])).sub, /pago por Ana e Beto$/);
  assert.match(linhasDoHistorico(registroDoHistorico(o, ['A', 'B', 'C'])).sub, /pago por A, B e C$/);
  assert.equal(linhasDoHistorico({ servico: 'X', local: 'Y', valorCentavos: 0 }).titulo, 'X', 'sem data, só o serviço');
});

test('resumo da exclusão: quantas deixam linha no Histórico e quantas somem', () => {
  assert.deepEqual(resumoDaExclusao([{ vagasPreenchidas: 1 }, { vagasPreenchidas: 0 }, {}, { vagasPreenchidas: 2 }]), { comRegistro: 2, completas: 2 });
  assert.deepEqual(resumoDaExclusao([]), { comRegistro: 0, completas: 0 });
});
