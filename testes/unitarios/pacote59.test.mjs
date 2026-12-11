import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarPerfil, areasDoPrestador, atendeArea, resumoDosServicos, gerarIdExterno, ehPrestadorExterno, TODAS_AS_AREAS } from '../../public/js/dominio/prestadores.js';
import { prestadoresDosServicos, servicosDisponiveis, TIPOS_ATENDIMENTO, rotuloDoTipo, mensagemParcial, ROTULOS_ENVIO, validarPassoServicos } from '../../public/js/dominio/oportunidades.js';

const base = { nome: 'Gelo Norte', servicos: ['Limpeza'], atende: 'Recife', whatsapp: '(81) 99999-0000' };

test('perfil: "todos os serviços" dispensa a lista, e a área de atuação é obrigatória', () => {
  assert.equal(validarPerfil({ ...base, servicos: [] }).valido, false);
  const todos = validarPerfil({ ...base, servicos: [], todosServicos: true });
  assert.equal(todos.valido, true);
  assert.equal(todos.dados.todosServicos, true);
  assert.equal(validarPerfil({ ...base, todosServicos: 'on' }).dados.todosServicos, true);
  assert.ok(validarPerfil({ ...base, areas: [] }).erros.areas);
  assert.ok(validarPerfil({ ...base, areas: ['rural'] }).erros.areas);
  const r = validarPerfil({ ...base, areas: ['industrial', 'residencial', 'industrial'] });
  assert.deepEqual(r.dados.areas, ['industrial', 'residencial']);
  // quem não informa a área (cadastro antigo) atua em todas
  assert.deepEqual(validarPerfil(base).dados.areas, TODAS_AS_AREAS);
});

test('área de atuação: cadastro antigo atua em todas; tipo antigo ("urgente") não filtra ninguém', () => {
  assert.deepEqual(areasDoPrestador({}), TODAS_AS_AREAS);
  assert.deepEqual(areasDoPrestador({ areas: [] }), TODAS_AS_AREAS);
  assert.equal(atendeArea({ areas: ['residencial'] }, 'industrial'), false);
  assert.equal(atendeArea({ areas: ['residencial'] }, 'residencial'), true);
  assert.equal(atendeArea({ areas: ['residencial'] }, 'urgente'), true);
  assert.equal(atendeArea({}, 'industrial'), true);
});

test('tipo de atendimento: Industrial no lugar de Urgente; oportunidade antiga continua legível', () => {
  assert.deepEqual(Object.keys(TIPOS_ATENDIMENTO), ['residencial', 'comercial', 'industrial']);
  assert.equal(rotuloDoTipo('industrial'), 'Industrial');
  assert.equal(rotuloDoTipo('urgente'), 'Urgente');
  assert.equal(rotuloDoTipo(undefined), 'Residencial');
  assert.ok(validarPassoServicos({ servicos: ['A'], tipoAtendimento: 'urgente', aparelhos: 1, descricao: '' }).erros.tipoAtendimento);
  assert.equal(validarPassoServicos({ servicos: ['A'], tipoAtendimento: 'industrial', aparelhos: 1, descricao: '' }).valido, true);
});

const ligado = (extra) => ({ ativo: true, naRede: true, pausadoPeloDono: false, atende: 'Recife', ...extra });

test('Quem recebe: filtra por serviço e por área; "todos" cobre qualquer serviço, até os que não estão na lista', () => {
  const lista = [
    ligado({ id: 'a', nome: 'Ana', servicos: ['Limpeza'], areas: ['residencial'] }),
    ligado({ id: 'b', nome: 'Bia', servicos: ['Limpeza'], areas: ['industrial', 'comercial'] }),
    ligado({ id: 'c', nome: 'Caio', servicos: [], todosServicos: true, areas: ['industrial'] }),
    ligado({ id: 'd', nome: 'Davi', servicos: ['Instalação'] }), // cadastro antigo: todas as áreas
    ligado({ id: 'e', nome: 'Eva', servicos: ['Limpeza'], ativo: false }),
  ];
  const nomes = (tipo, servicos = ['Limpeza']) => prestadoresDosServicos(lista, { servicos, tipoAtendimento: tipo }).map((x) => x.prestador.nome).sort();
  assert.deepEqual(nomes('residencial'), ['Ana']);
  assert.deepEqual(nomes('industrial'), ['Bia', 'Caio']);
  assert.deepEqual(nomes('comercial'), ['Bia']);
  assert.deepEqual(nomes('industrial', ['Serviço que ninguém listou']), ['Caio']);
  assert.deepEqual(nomes('', ['Instalação']), ['Caio', 'Davi']);
  const caio = prestadoresDosServicos(lista, { servicos: ['Limpeza', 'Instalação'], tipoAtendimento: 'industrial' }).find((x) => x.prestador.id === 'c');
  assert.equal(caio.fazTodos, true);
});

test('serviços disponíveis continuam vindo dos prestadores Ligados', () => {
  const lista = [ligado({ servicos: ['Limpeza', 'Instalação'] }), ligado({ servicos: ['Limpeza'], ativo: false }), ligado({ servicos: ['Carga de gás'] })];
  assert.deepEqual(servicosDisponiveis(lista), ['Carga de gás', 'Instalação', 'Limpeza']);
});

test('prestador sem login: id "ext-…", resumo dos serviços e marca', () => {
  const id = gerarIdExterno();
  assert.match(id, /^ext-[a-z0-9]{12}$/);
  assert.notEqual(id, gerarIdExterno());
  assert.equal(ehPrestadorExterno({ externo: true }), true);
  assert.equal(ehPrestadorExterno({}), false);
  assert.equal(resumoDosServicos({ todosServicos: true, servicos: ['A'] }), 'Todos os serviços');
  assert.equal(resumoDosServicos({ servicos: ['A', 'B'] }), 'A, B');
});

test('1ª mensagem: com link para quem tem login, só "PAGUEI" para quem não tem', () => {
  const o = { servicos: ['Limpeza'], cidade: 'Recife', bairro: 'Boa Viagem', aparelhos: 1, tipoAtendimento: 'industrial', valorCentavos: 4000 };
  const args = { prestadorNome: 'Ana', oportunidade: o, clienteNome: 'Maria Souza', clienteWhatsapp: '5581988774321', pix: { chave: 'a@b.com', tipoRotulo: '', titular: '', instituicao: '' } };
  const com = mensagemParcial({ ...args, link: 'https://x.app/#/o/ABCD2345' });
  assert.match(com, /toque no link: https:\/\/x\.app/);
  assert.match(com, /Industrial/);
  const sem = mensagemParcial({ ...args, link: '' });
  assert.doesNotMatch(sem, /link|http/);
  assert.match(sem, /responda PAGUEI/);
});

test('estado do envio: o antigo "preparada" conta como não enviada', () => {
  assert.equal(ROTULOS_ENVIO.preparada, 'Não enviada');
  assert.equal(ROTULOS_ENVIO.enviada, 'Enviada');
});
