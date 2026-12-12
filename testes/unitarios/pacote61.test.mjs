import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarPerfil, resumoDosServicos, OUTROS_SERVICOS_FIXOS } from '../../public/js/dominio/prestadores.js';
import { prestadoresDosServicos, servicosDisponiveis } from '../../public/js/dominio/oportunidades.js';

const base = { nome: 'Gelo Norte', atende: 'Recife', whatsapp: '(81) 99999-0000', areas: ['residencial'] };
const ligado = (extra) => ({ ativo: true, naRede: true, pausadoPeloDono: false, atende: 'Recife', ...extra });

test('outros serviços: dois fixos (geladeira, chopeira) e nada de "comercial" no nome', () => {
  assert.deepEqual(OUTROS_SERVICOS_FIXOS, ['Geladeira / freezer', 'Chopeira / câmara fria / balcão']);
  assert.ok(!OUTROS_SERVICOS_FIXOS.some((x) => /comercial/i.test(x)));
});

test('perfil: "outros serviços" sozinhos já valem como serviço; sem nada, avisa', () => {
  const so = validarPerfil({ ...base, servicos: [], outros: ['Geladeira / freezer'] });
  assert.equal(so.valido, true); assert.deepEqual(so.dados.outros, ['Geladeira / freezer']); assert.deepEqual(so.dados.servicos, []);
  assert.ok(validarPerfil({ ...base, servicos: [], outros: [] }).erros.servicos);
  const junto = validarPerfil({ ...base, servicos: ['Limpeza de ar condicionado'], outros: ['Chopeira / câmara fria / balcão'] });
  assert.deepEqual(junto.dados.outros, ['Chopeira / câmara fria / balcão']); assert.deepEqual(junto.dados.servicos, ['Limpeza de ar condicionado']);
  assert.deepEqual(validarPerfil({ ...base, servicos: ['Limpeza de ar condicionado'] }).dados.outros, [], 'sem marcar nada: lista vazia');
});

test('perfil: texto digitado vira itens (vírgula), sem repetir e com limites', () => {
  const r = validarPerfil({ ...base, servicos: [], outros: ['Geladeira / freezer'], outroTexto: 'bebedouro, Máquina de gelo; bebedouro,  geladeira / freezer ' });
  assert.deepEqual(r.dados.outros, ['Geladeira / freezer', 'bebedouro', 'Máquina de gelo']);
  assert.ok(validarPerfil({ ...base, servicos: [], outroTexto: 'a,b,c,d,e,f' }).erros.outroTexto, 'mais de 5 digitados');
  assert.ok(validarPerfil({ ...base, servicos: [], outroTexto: 'x'.repeat(41) }).erros.outroTexto, 'nome longo');
  assert.equal(validarPerfil({ ...base, servicos: [], outros: ['Qualquer coisa inventada'] }).valido, false, 'só os fixos valem como marcação');
});

test('oportunidade: lista com os 5 serviços e quem recebe respeita "Outros serviços"', () => {
  assert.equal(servicosDisponiveis().length, 5);
  const lista = [
    ligado({ id: 'a', nome: 'Ana', servicos: ['Limpeza de ar condicionado'], todosServicos: false }),
    ligado({ id: 'b', nome: 'Bia', servicos: [], todosServicos: true }),
    ligado({ id: 'c', nome: 'Caio', servicos: [], todosServicos: false, outros: ['Geladeira / freezer'] }),
    ligado({ id: 'd', nome: 'Duda', servicos: [], todosServicos: false, outros: ['bebedouro'] }),
  ];
  const nomes = (servicos) => prestadoresDosServicos(lista, { servicos }).map((x) => x.prestador.nome).sort();
  assert.deepEqual(nomes(['Geladeira / freezer']), ['Caio'], '"Todos os serviços de ar condicionado" NÃO cobre geladeira');
  assert.deepEqual(nomes(['Chopeira / câmara fria / balcão']), []);
  assert.deepEqual(nomes(['Limpeza de ar condicionado']), ['Ana', 'Bia']);
  assert.deepEqual(nomes(['Bebedouro industrial']), ['Bia', 'Duda'], 'serviço digitado: quem faz "Todos" ou digitou algo parecido');
  assert.deepEqual(nomes(['Geladeira / freezer', 'Limpeza de ar condicionado']), ['Ana', 'Bia', 'Caio']);
});

test('resumo dos serviços inclui os outros', () => {
  assert.equal(resumoDosServicos({ servicos: ['Limpeza de ar condicionado'], outros: ['Geladeira / freezer'] }), 'Limpeza de ar condicionado, Geladeira / freezer');
  assert.equal(resumoDosServicos({ servicos: [], todosServicos: true, outros: ['bebedouro'] }), 'Todos os serviços, bebedouro');
  assert.equal(resumoDosServicos({ servicos: [], outros: ['Geladeira / freezer'] }), 'Geladeira / freezer');
  assert.equal(resumoDosServicos({ servicos: ['Limpeza de ar condicionado'] }), 'Limpeza de ar condicionado');
});
