import test from 'node:test';
import assert from 'node:assert/strict';
import { validarPerfil, situacaoDoPerfil, recebeIndicacoes, filtrarPrestadores, MAXIMO_SOBRE, MAXIMO_SERVICOS } from '../../public/js/dominio/prestadores.js';

const ok = { nome: 'Esquimó Refrigeração', servicos: ['Limpeza', 'Instalação'], estado: 'SP', cidade: 'Campinas', lat: -22.905, lng: -47.066, raioKm: 30, whatsapp: '(19) 99999-0000', sobre: '', ativo: 'ligado' };

test('perfil válido: normaliza WhatsApp (55 + DDD), tira espaços e repetidos', () => {
  const r = validarPerfil({ ...ok, nome: '  Esquimó  ', servicos: ['Limpeza', ' Limpeza ', 'Instalação', ''] });
  assert.equal(r.valido, true);
  assert.equal(r.dados.nome, 'Esquimó');
  assert.deepEqual(r.dados.servicos, ['Limpeza', 'Instalação']);
  assert.equal(r.dados.whatsapp, '5519999990000');
  assert.equal(r.dados.ativo, true);
  assert.equal(r.dados.atende, 'Campinas/SP', 'o texto "atende" é montado a partir da cidade');
  assert.equal(r.dados.raioKm, 30);
});

test('Ligado/Pausado vira ativo true/false', () => {
  assert.equal(validarPerfil({ ...ok, ativo: 'pausado' }).dados.ativo, false);
  assert.equal(validarPerfil({ ...ok, ativo: false }).dados.ativo, false);
  assert.equal(validarPerfil({ ...ok, ativo: 'ligado' }).dados.ativo, true);
});

test('campos obrigatórios e limites', () => {
  const erros = (extra) => validarPerfil({ ...ok, ...extra }).erros;
  assert.ok(erros({ nome: 'A' }).nome);
  assert.ok(erros({ nome: 'x'.repeat(61) }).nome);
  assert.ok(erros({ servicos: [] }).servicos, 'sem serviço');
  assert.ok(erros({ servicos: undefined }).servicos);
  assert.ok(erros({ servicos: Array.from({ length: MAXIMO_SERVICOS + 1 }, (_, i) => `S${i}`) }).servicos, 'serviços demais');
  assert.ok(erros({ servicos: ['x'.repeat(41)] }).servicos);
  // Pacote 64: o texto livre "cidade e bairros" deu lugar a estado, cidade e raio
  assert.ok(erros({ estado: '' }).estado);
  assert.ok(erros({ cidade: '' }).cidade);
  assert.ok(erros({ raioKm: '' }).raioKm);
  assert.ok(erros({ whatsapp: '' }).whatsapp, 'WhatsApp é obrigatório');
  assert.ok(erros({ whatsapp: '123' }).whatsapp);
  assert.ok(erros({ whatsapp: '(11) 21234-5678' }).whatsapp, 'celular precisa começar com 9');
  assert.ok(erros({ sobre: 'x'.repeat(MAXIMO_SOBRE + 1) }).sobre);
  assert.equal(validarPerfil({ ...ok, sobre: 'x'.repeat(MAXIMO_SOBRE) }).valido, true);
});

test('situação do perfil', () => {
  const base = { naRede: true, ativo: true, pausadoPeloDono: false };
  assert.equal(situacaoDoPerfil(null), 'sem');
  assert.equal(situacaoDoPerfil(base), 'ligado');
  assert.equal(situacaoDoPerfil({ ...base, ativo: false }), 'pausado');
  assert.equal(situacaoDoPerfil({ ...base, pausadoPeloDono: true }), 'pausado-dono');
  assert.equal(situacaoDoPerfil({ ...base, pausadoPeloDono: true, ativo: false }), 'pausado-dono', 'a pausa do dono vale mais');
  assert.equal(situacaoDoPerfil({ ...base, naRede: false }), 'saiu');
  assert.equal(recebeIndicacoes(base), true);
  for (const x of [null, { ...base, ativo: false }, { ...base, pausadoPeloDono: true }, { ...base, naRede: false }]) assert.equal(recebeIndicacoes(x), false);
});

test('lista do dono: quem saiu não aparece; filtros e busca', () => {
  const p = (nome, extra = {}) => ({ nome, empresaNome: `${nome} Ltda`, atende: 'Campinas', naRede: true, ativo: true, pausadoPeloDono: false, ...extra });
  const lista = [p('Zeta'), p('Alfa', { atende: 'Valinhos' }), p('Beta', { ativo: false }), p('Gama', { pausadoPeloDono: true }), p('Saiu', { naRede: false })];
  assert.deepEqual(filtrarPrestadores(lista).map((x) => x.nome), ['Alfa', 'Beta', 'Gama', 'Zeta']);
  assert.deepEqual(filtrarPrestadores(lista, { filtro: 'ligados' }).map((x) => x.nome), ['Alfa', 'Zeta']);
  assert.deepEqual(filtrarPrestadores(lista, { filtro: 'pausados' }).map((x) => x.nome), ['Beta', 'Gama']);
  assert.deepEqual(filtrarPrestadores(lista, { busca: 'valinhos' }).map((x) => x.nome), ['Alfa']);
  assert.deepEqual(filtrarPrestadores(lista, { busca: 'zeta ltda' }).map((x) => x.nome), ['Zeta']);
});
