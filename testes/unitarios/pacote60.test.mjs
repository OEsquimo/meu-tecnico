import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizarServicosDoPrestador, SERVICOS_FIXOS, ROTULO_TODOS_OS_SERVICOS, validarPerfil, areasDoPrestador } from '../../public/js/dominio/prestadores.js';
import { prestadoresDosServicos, servicosDisponiveis, mensagemContato } from '../../public/js/dominio/oportunidades.js';

const ligado = (extra) => ({ ativo: true, naRede: true, pausadoPeloDono: false, atende: 'Recife', ...extra });

test('serviços da rede: 3 fixos e "Todos os serviços de ar condicionado"', () => {
  assert.equal(SERVICOS_FIXOS.length, 3);
  assert.match(ROTULO_TODOS_OS_SERVICOS, /Todos os serviços de ar condicionado/);
  assert.deepEqual(servicosDisponiveis().slice(0, 3), SERVICOS_FIXOS, 'os 3 de ar condicionado vêm primeiro (Pacote 61 acrescentou os outros)');
});

test('cadastro antigo: instalação, limpeza e manutenção viram os fixos; qualquer outro serviço vira "Todos"', () => {
  const n = (servicos, extra = {}) => normalizarServicosDoPrestador({ servicos, ...extra });
  assert.deepEqual(n(['Limpeza', 'Instalação 9 mil BTUs']), { servicos: ['Limpeza de ar condicionado', 'Instalação de ar condicionado'], todosServicos: false });
  assert.deepEqual(n(['Manutenção preventiva']), { servicos: ['Manutenção de ar condicionado'], todosServicos: false });
  assert.deepEqual(n(['Limpeza', 'Carga de gás']), { servicos: [], todosServicos: true });
  assert.deepEqual(n(['Visita técnica']), { servicos: [], todosServicos: true });
  assert.deepEqual(n(['Retirada de ar-condicionado']), { servicos: [], todosServicos: true });
  assert.deepEqual(n([], { todosServicos: true }), { servicos: [], todosServicos: true });
  assert.deepEqual(n(['Limpeza de ar condicionado']), { servicos: ['Limpeza de ar condicionado'], todosServicos: false });
  assert.equal(normalizarServicosDoPrestador(null), null);
  assert.equal(n(['Limpeza'], { nome: 'Ana' }).nome, 'Ana', 'o resto do cadastro não muda');
});

test('serviço fora dos 3 só chega a prestador "Todos"; os 3 chegam a quem marcou o serviço', () => {
  const lista = [
    ligado({ id: 'a', nome: 'Ana', servicos: ['Limpeza de ar condicionado'], todosServicos: false }),
    ligado({ id: 'b', nome: 'Bia', servicos: [], todosServicos: true }),
    ligado({ id: 'c', nome: 'Caio', servicos: ['Instalação de ar condicionado'], todosServicos: false }),
  ];
  const nomes = (servicos) => prestadoresDosServicos(lista, { servicos }).map((x) => x.prestador.nome).sort();
  assert.deepEqual(nomes(['Limpeza de ar condicionado']), ['Ana', 'Bia']);
  assert.deepEqual(nomes(['Carga de gás']), ['Bia']);
  assert.deepEqual(nomes(['Instalação de ar condicionado', 'Carga de gás']), ['Bia', 'Caio']);
  // oportunidade antiga, com o nome antigo do serviço, continua achando quem faz
  assert.deepEqual(nomes(['Limpeza']), ['Ana', 'Bia']);
});

test('área de atuação: cadastro novo começa sem nada marcado, e salvar exige ao menos uma', () => {
  const base = { nome: 'Gelo Norte', servicos: ['Limpeza de ar condicionado'], atende: 'Recife', whatsapp: '(81) 99999-0000' };
  assert.ok(validarPerfil({ ...base, areas: [] }).erros.areas);
  assert.deepEqual(validarPerfil({ ...base, areas: ['comercial'] }).dados.areas, ['comercial']);
  assert.equal(areasDoPrestador({ areas: ['industrial'] }).length, 1);
});

test('mensagem do contato do cliente: nome e link do WhatsApp, sem telefone solto nem endereço', () => {
  const m = mensagemContato({ prestadorNome: 'Ana', contato: { nome: 'Maria Fernanda', whatsapp: '5581983259341' } });
  assert.match(m, /Ana/); assert.match(m, /Maria Fernanda/);
  assert.match(m, /https:\/\/wa\.me\/5581983259341/);
  assert.doesNotMatch(m, /undefined|null/);
  assert.equal(m.split('\n').filter((l) => l.includes('wa.me')).length, 1);
});

import { acaoDaLista } from '../../public/js/dominio/oportunidades.js';
test('lista do dono: um botão por caso (excluir, arquivar, desarquivar ou nenhum)', () => {
  const futuro = new Date(Date.now() + 86400000);
  const passado = new Date(Date.now() - 86400000);
  const base = { vagas: 1, status: 'aberta', expiraEm: futuro };
  assert.equal(acaoDaLista({ ...base, vagasPreenchidas: 0 }), 'excluir');
  assert.equal(acaoDaLista({ ...base, vagasPreenchidas: 0, status: 'cancelada' }), 'excluir');
  assert.equal(acaoDaLista({ ...base }), 'excluir', 'oportunidade antiga sem o campo vagasPreenchidas');
  assert.equal(acaoDaLista({ ...base, vagas: 2, vagasPreenchidas: 1 }), null, 'aberta com pagamento: cancele antes');
  assert.equal(acaoDaLista({ ...base, vagasPreenchidas: 1 }), 'arquivar', 'vagas preenchidas');
  assert.equal(acaoDaLista({ ...base, vagas: 2, vagasPreenchidas: 1, status: 'cancelada' }), 'arquivar');
  assert.equal(acaoDaLista({ ...base, vagas: 2, vagasPreenchidas: 1, expiraEm: passado }), 'arquivar');
  assert.equal(acaoDaLista({ ...base, vagasPreenchidas: 1, arquivada: true }), 'desarquivar');
  assert.equal(acaoDaLista({ ...base, vagasPreenchidas: 0, arquivada: true }), 'desarquivar');
});
