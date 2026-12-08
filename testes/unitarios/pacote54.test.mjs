import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarCodigoOportunidade, codigoOportunidadeValido, normalizar, validarOportunidade, sugerirPrestadores, localDaOportunidade, linkDaOportunidade, mensagemDaOportunidade } from '../../public/js/dominio/oportunidades.js';

const ok = { servico: 'Instalação de split', cidade: 'Campinas', bairro: 'Centro', resumo: 'Split 12000 BTU', valor: '40,50', clienteNome: 'Maria', clienteWhatsapp: '(19) 99999-0000' };

test('código: 8 caracteres do alfabeto sem confusão e válido', () => {
  for (let i = 0; i < 50; i++) assert.ok(codigoOportunidadeValido(gerarCodigoOportunidade()));
  assert.equal(codigoOportunidadeValido('abc'), false);
  assert.equal(codigoOportunidadeValido('0000000O'), false);
});

test('normalizar tira acento, caixa e pontuação', () => {
  assert.equal(normalizar('  Instalação,  SPLIT! '), 'instalacao split');
});

test('validação válida separa dados públicos do contato do cliente', () => {
  const r = validarOportunidade(ok);
  assert.equal(r.valido, true);
  assert.equal(r.dados.valorCentavos, 4050);
  assert.deepEqual(r.contato, { nome: 'Maria', whatsapp: '5519999990000' });
  assert.equal('nome' in r.dados, false);
  assert.equal('whatsapp' in r.dados, false);
});

test('validação: campos obrigatórios e limites', () => {
  const e = (x) => validarOportunidade({ ...ok, ...x }).erros;
  assert.ok(e({ servico: '' }).servico);
  assert.ok(e({ cidade: '' }).cidade);
  assert.ok(e({ valor: '' }).valor);
  assert.ok(e({ valor: '0' }).valor);
  assert.ok(e({ valor: 'abc' }).valor);
  assert.ok(e({ resumo: 'x'.repeat(201) }).resumo);
  assert.ok(e({ clienteNome: '' }).clienteNome);
  assert.ok(e({ clienteWhatsapp: '' }).clienteWhatsapp);
  assert.ok(e({ clienteWhatsapp: '123' }).clienteWhatsapp);
  assert.equal(validarOportunidade({ ...ok, bairro: '', resumo: '' }).valido, true);
});

const P = (id, nome, servicos, atende, extra = {}) => ({ id, nome, servicos, atende, ativo: true, naRede: true, pausadoPeloDono: false, ...extra });
test('sugestão: só Ligados; marca quem faz o serviço e atende a cidade', () => {
  const lista = [
    P('a', 'Ana', ['Instalação'], 'Campinas — Centro'),
    P('b', 'Bia', ['Limpeza'], 'Campinas'),
    P('c', 'Caio', ['Instalação de split'], 'Sumaré'),
    P('d', 'Dani', ['Instalação'], 'Campinas', { ativo: false }),
    P('e', 'Edu', ['Instalação'], 'Campinas', { pausadoPeloDono: true }),
    P('f', 'Fábio', ['Instalação'], 'Campinas', { naRede: false }),
  ];
  const r = sugerirPrestadores(lista, { servico: 'Instalação de split', cidade: 'campinas' });
  assert.deepEqual(r.map((x) => x.prestador.id), ['a', 'b', 'c']);
  assert.deepEqual(r.map((x) => x.sugerido), [true, false, false]);
  assert.match(r[1].motivo, /não faz/);
  assert.match(r[2].motivo, /não atende/);
});

test('local, link e mensagem (sem dado do cliente)', () => {
  assert.equal(localDaOportunidade({ cidade: 'Campinas', bairro: 'Centro' }), 'Campinas — Centro');
  assert.equal(localDaOportunidade({ cidade: 'Campinas', bairro: '' }), 'Campinas');
  assert.equal(linkDaOportunidade('https://x.app/', 'ABCD2345'), 'https://x.app/#/o/ABCD2345');
  const m = mensagemDaOportunidade({ prestadorNome: 'Ana', servico: 'Split', local: 'Campinas', valorCentavos: 4000, link: 'https://x.app/#/o/ABCD2345' });
  assert.match(m, /Ana/); assert.match(m, /#\/o\/ABCD2345/); assert.doesNotMatch(m, /Maria|5519/);
});
