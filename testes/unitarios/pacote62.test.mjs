import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SERVICOS_FIXOS } from '../../public/js/dominio/prestadores.js';
import {
  EQUIPAMENTOS, ACESSOS, AJUDA_ACESSO, validarPassoServicos, validarPassoCliente, validarPassoEnvio, montarOportunidade, mensagemParcial,
  prestadoresDosServicos, equipamentoDaOportunidade,
} from '../../public/js/dominio/oportunidades.js';

const L = SERVICOS_FIXOS[1];
const ligado = (extra) => ({ ativo: true, naRede: true, pausadoPeloDono: false, atende: 'Recife', servicos: [], outros: [], ...extra });
const passo = (x) => validarPassoServicos({ servicos: [], tipoAtendimento: 'residencial', aparelhos: 1, descricao: '', ...x });

test('equipamentos: ar condicionado, os cinco outros e "Outro"', () => {
  assert.deepEqual(EQUIPAMENTOS, ['Ar condicionado', 'Geladeira', 'Freezer', 'Chopeira', 'Câmara fria', 'Balcão', 'Outro']);
});

test('acesso: fácil, médio ou difícil, e a ajuda tem uma linha para cada, nessa ordem', () => {
  assert.deepEqual(ACESSOS, { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' });
  assert.equal(AJUDA_ACESSO.length, 3);
  assert.match(AJUDA_ACESSO[0], /^Fácil/); assert.match(AJUDA_ACESSO[1], /^Médio/); assert.match(AJUDA_ACESSO[2], /^Difícil.*risco de queda/);
});

test('passo 1 com ar condicionado: serviços obrigatórios, acesso opcional', () => {
  const ok = passo({ servicos: [L] });
  assert.equal(ok.valido, true);
  assert.equal(ok.dados.equipamento, 'Ar condicionado'); assert.equal(ok.dados.acesso, '');
  assert.ok(passo({ servicos: [] }).erros.servicos);
  assert.equal(passo({ servicos: [L], acesso: 'dificil' }).dados.acesso, 'dificil');
  assert.ok(passo({ servicos: [L], acesso: 'impossivel' }).erros.acesso);
});

test('passo 1 com outro equipamento: o serviço é o equipamento e a descrição é obrigatória', () => {
  assert.ok(passo({ equipamento: 'Geladeira', descricao: '' }).erros.descricao);
  const ok = passo({ equipamento: 'Geladeira', descricao: 'Não gela', servicos: ['ignorado'] });
  assert.equal(ok.valido, true);
  assert.deepEqual(ok.dados.servicos, ['Geladeira']); assert.equal(ok.dados.equipamento, 'Geladeira');
  const outro = passo({ equipamento: 'Outro', equipamentoOutro: ' Bebedouro ', descricao: 'Vazando' });
  assert.deepEqual(outro.dados.servicos, ['Bebedouro']); assert.equal(outro.dados.equipamento, 'Bebedouro');
  assert.ok(passo({ equipamento: 'Outro', equipamentoOutro: '', descricao: 'Vazando' }).erros.equipamento);
  assert.ok(passo({ equipamento: 'Avião', descricao: 'x' }).erros.equipamento);
});

test('quem recebe um equipamento: só quem marcou esse equipamento; "todos de ar" não cobre', () => {
  const lista = [
    ligado({ id: 'a', nome: 'Ana', servicos: [...SERVICOS_FIXOS] }),
    ligado({ id: 'b', nome: 'Bia', outros: ['Geladeira', 'Freezer'] }),
    ligado({ id: 'c', nome: 'Caio', outros: ['Chopeira'] }),
    ligado({ id: 'd', nome: 'Duda', outros: ['bebedouro'] }),
  ];
  const nomes = (servicos, equipamento) => prestadoresDosServicos(lista, { servicos, equipamento }).map((x) => x.prestador.nome);
  assert.deepEqual(nomes(['Geladeira'], 'outro'), ['Bia']);
  assert.deepEqual(nomes(['Freezer'], 'outro'), ['Bia']);
  assert.deepEqual(nomes(['Chopeira'], 'outro'), ['Caio']);
  assert.deepEqual(nomes(['Balcão'], 'outro'), []);
  assert.deepEqual(nomes(['Bebedouro industrial'], 'outro'), ['Duda'], 'equipamento digitado: quem digitou algo parecido');
  assert.deepEqual(nomes([L]), ['Ana'], 'ar condicionado não vai a quem só faz geladeira');
});

test('oportunidade guarda equipamento e acesso (acesso só se informado)', () => {
  const p1 = passo({ servicos: [L], acesso: 'medio' });
  const cli = validarPassoCliente({ clienteNome: 'Maria', clienteWhatsapp: '(81) 98877-4321', cidade: 'Recife', bairro: 'Boa Viagem', rua: 'Rua A', numero: '1', consentimento: true });
  const env = validarPassoEnvio({ valor: '40', vagas: 1, expiraHoras: 24, destinatarios: ['x'] });
  const o = montarOportunidade({ servicos: p1, cliente: cli, envio: env }).dados;
  assert.equal(o.equipamento, 'Ar condicionado'); assert.equal(o.acesso, 'medio');
  const sem = montarOportunidade({ servicos: passo({ servicos: [L] }), cliente: cli, envio: env }).dados;
  assert.equal(sem.equipamento, 'Ar condicionado'); assert.ok(!('acesso' in sem), 'sem acesso informado, o campo nem existe');
});

test('1ª mensagem mostra equipamento e acesso; sem acesso, sem a linha', () => {
  const o = { servico: 'Geladeira', servicos: ['Geladeira'], equipamento: 'Geladeira', acesso: 'dificil', aparelhos: 1, tipoAtendimento: 'comercial', cidade: 'Recife', bairro: 'Boa Viagem', resumo: 'Não gela', valorCentavos: 4000 };
  const m = (x) => mensagemParcial({ prestadorNome: 'Ana', oportunidade: { ...o, ...x }, clienteNome: 'Maria Souza', clienteWhatsapp: '5581988774321', pix: null, link: '' });
  assert.match(m(), /Equipamento: Geladeira/); assert.match(m(), /Acesso: Difícil/); assert.match(m(), /Não gela/);
  assert.doesNotMatch(m({ acesso: undefined }), /Acesso/);
});

test('oportunidade antiga (sem o campo equipamento): só serviços de ar condicionado = ar condicionado', () => {
  assert.equal(equipamentoDaOportunidade({ servicos: [L] }), 'Ar condicionado');
  assert.equal(equipamentoDaOportunidade({ servicos: ['Geladeira / freezer'] }), '');
  assert.equal(equipamentoDaOportunidade({ equipamento: 'Freezer', servicos: ['Freezer'] }), 'Freezer');
});
