import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarPerfil, resumoDosServicos, normalizarServicosDoPrestador, OUTROS_EQUIPAMENTOS } from '../../public/js/dominio/prestadores.js';
import { prestadoresDosServicos, servicosDisponiveis } from '../../public/js/dominio/oportunidades.js';

const base = { nome: 'Gelo Norte', estado: 'PE', cidade: 'Recife', lat: -8.054, lng: -34.881, raioKm: 30, whatsapp: '(81) 99999-0000', areas: ['residencial'] };
const ligado = (extra) => ({ ativo: true, naRede: true, pausadoPeloDono: false, atende: 'Recife', ...extra });
const L = 'Limpeza de ar condicionado';

// Pacote 62: o botão "Geladeira / freezer" virou dois e "Chopeira / câmara fria / balcão" virou três, um por equipamento.
test('outros serviços: um botão por equipamento', () => {
  assert.deepEqual(OUTROS_EQUIPAMENTOS, ['Geladeira', 'Freezer', 'Chopeira', 'Câmara fria', 'Balcão']);
  assert.ok(!OUTROS_EQUIPAMENTOS.some((x) => /comercial/i.test(x)));
});

test('perfil: "outros serviços" sozinhos já valem como serviço; sem nada, avisa', () => {
  const so = validarPerfil({ ...base, servicos: [], outros: ['Geladeira'] });
  assert.equal(so.valido, true); assert.deepEqual(so.dados.outros, ['Geladeira']); assert.deepEqual(so.dados.servicos, []);
  assert.ok(validarPerfil({ ...base, servicos: [], outros: [] }).erros.servicos);
  const junto = validarPerfil({ ...base, servicos: [L], outros: ['Chopeira', 'Balcão'] });
  assert.deepEqual(junto.dados.outros, ['Chopeira', 'Balcão']); assert.deepEqual(junto.dados.servicos, [L]);
  assert.deepEqual(validarPerfil({ ...base, servicos: [L] }).dados.outros, [], 'sem marcar nada: lista vazia');
});

test('perfil: texto digitado vira itens (vírgula), sem repetir e com limites', () => {
  const r = validarPerfil({ ...base, servicos: [], outros: ['Geladeira'], outroTexto: 'bebedouro, Máquina de gelo; bebedouro,  geladeira ' });
  assert.deepEqual(r.dados.outros, ['Geladeira', 'bebedouro', 'Máquina de gelo']);
  assert.ok(validarPerfil({ ...base, servicos: [], outroTexto: 'a,b,c,d,e,f' }).erros.outroTexto, 'mais de 5 digitados');
  assert.ok(validarPerfil({ ...base, servicos: [], outroTexto: 'x'.repeat(41) }).erros.outroTexto, 'nome longo');
  assert.equal(validarPerfil({ ...base, servicos: [], outros: ['Qualquer coisa inventada'] }).valido, false, 'só os equipamentos da lista valem como marcação');
});

test('oportunidade de ar condicionado: quem só faz outro equipamento não entra (Pacote 65: lista completa)', () => {
  assert.equal(servicosDisponiveis().length, 11, 'Pacote 75: lista do catálogo');
  const lista = [
    ligado({ id: 'a', nome: 'Ana', servicos: [L], outros: [] }),
    ligado({ id: 'c', nome: 'Caio', servicos: [], outros: ['Geladeira'] }),
  ];
  const nomes = (servicos) => prestadoresDosServicos(lista, { servicos }).map((x) => x.prestador.nome).sort();
  assert.deepEqual(nomes([L]), ['Ana'], 'quem só faz geladeira não recebe limpeza de ar condicionado');
});

test('resumo dos serviços inclui os outros', () => {
  assert.equal(resumoDosServicos({ servicos: [L], outros: ['Geladeira', 'Freezer'] }), `${L}, Geladeira, Freezer`);
  assert.equal(resumoDosServicos({ servicos: [], outros: ['Geladeira'] }), 'Geladeira');
  assert.equal(resumoDosServicos({ servicos: [L] }), L);
});

test('cadastro do Pacote 61 lido no formato novo: um botão vira vários', () => {
  const n = normalizarServicosDoPrestador({ servicos: [L], outros: ['Geladeira / freezer', 'Chopeira / câmara fria / balcão', 'bebedouro'] });
  assert.deepEqual(n.outros, ['Geladeira', 'Freezer', 'Chopeira', 'Câmara fria', 'Balcão', 'bebedouro']);
});
