import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizarServicosDoPrestador, SERVICOS_FIXOS, validarPerfil, areasDoPrestador } from '../../public/js/dominio/prestadores.js';
import { prestadoresDosServicos, servicosDisponiveis, mensagemContato } from '../../public/js/dominio/oportunidades.js';

const ligado = (extra) => ({ ativo: true, naRede: true, pausadoPeloDono: false, atende: 'Recife', ...extra });

// Pacote 62: a opção "Todos os serviços de ar condicionado" saiu (marcar os três já quer dizer isso) e os outros
// equipamentos deixaram a lista de serviços do pedido.
test('serviços da rede: 3 fixos no perfil do prestador; a oportunidade tem lista completa (Pacote 65)', () => {
  assert.equal(SERVICOS_FIXOS.length, 3);
  assert.ok(servicosDisponiveis().length > 3);
});

test('cadastro antigo: instalação, limpeza e manutenção viram os fixos; qualquer outro serviço e "Todos" viram os três', () => {
  const n = (servicos, extra = {}) => normalizarServicosDoPrestador({ servicos, ...extra });
  const [I, L, M] = SERVICOS_FIXOS;
  const igual = (r, servicos) => { assert.deepEqual(r.servicos, servicos); assert.equal(r.todosServicos, false); assert.deepEqual(r.outros, []); };
  igual(n(['Limpeza', 'Instalação 9 mil BTUs']), [L, I]);
  igual(n(['Manutenção preventiva']), [M]);
  igual(n(['Limpeza', 'Carga de gás']), SERVICOS_FIXOS);
  igual(n(['Visita técnica']), SERVICOS_FIXOS);
  igual(n(['Retirada de ar-condicionado']), SERVICOS_FIXOS);
  igual(n([], { todosServicos: true }), SERVICOS_FIXOS);
  igual(n([L]), [L]);
  assert.equal(normalizarServicosDoPrestador(null), null);
  assert.equal(n(['Limpeza'], { nome: 'Ana' }).nome, 'Ana', 'o resto do cadastro não muda');
});

// Pacote 65: qualquer prestador de ar condicionado recebe qualquer serviço da lista (antes, o digitado só ia a quem marcou os três).
test('qualquer prestador de ar condicionado recebe qualquer serviço do pedido', () => {
  const [I, L] = SERVICOS_FIXOS;
  const lista = [
    ligado({ id: 'a', nome: 'Ana', servicos: [L], todosServicos: false }),
    ligado({ id: 'b', nome: 'Bia', servicos: [...SERVICOS_FIXOS], todosServicos: false }),
    ligado({ id: 'c', nome: 'Caio', servicos: [I], todosServicos: false }),
  ];
  const nomes = (servicos) => prestadoresDosServicos(lista, { servicos }).map((x) => x.prestador.nome).sort();
  assert.deepEqual(nomes([L]), ['Ana', 'Bia', 'Caio']);
  assert.deepEqual(nomes(['Carga de gás (recarga)']), ['Ana', 'Bia', 'Caio']);
  assert.deepEqual(nomes([I, 'Carga de gás (recarga)']), ['Ana', 'Bia', 'Caio']);
});

test('área de atuação: cadastro novo começa sem nada marcado, e salvar exige ao menos uma', () => {
  const base = { nome: 'Gelo Norte', servicos: ['Limpeza de ar condicionado'], estado: 'PE', cidade: 'Recife', lat: -8.054, lng: -34.881, raioKm: 30, whatsapp: '(81) 99999-0000' };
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

import { acoesDaOportunidade } from '../../public/js/dominio/oportunidades.js';
// Pacote 67: o menu ⋮ e a seleção usam as mesmas regras (antes: um botão por caso). Agora Excluir vale também com pagamento.
test('lista do dono: o que cada oportunidade permite (arquivar, desarquivar, excluir)', () => {
  const futuro = new Date(Date.now() + 86400000);
  const passado = new Date(Date.now() - 86400000);
  const base = { vagas: 1, status: 'aberta', expiraEm: futuro };
  const so = (o) => { const a = acoesDaOportunidade(o); return ['arquivar', 'desarquivar', 'excluir'].filter((k) => a[k]).join('+') || 'nada'; };
  assert.equal(so({ ...base, vagasPreenchidas: 0 }), 'arquivar+excluir');
  assert.equal(so({ ...base, vagasPreenchidas: 0, status: 'cancelada' }), 'arquivar+excluir');
  assert.equal(so({ ...base }), 'arquivar+excluir', 'oportunidade antiga sem o campo vagasPreenchidas');
  assert.equal(so({ ...base, vagas: 2, vagasPreenchidas: 1 }), 'nada', 'aberta com pagamento: cancele antes');
  assert.equal(acoesDaOportunidade({ ...base, vagas: 2, vagasPreenchidas: 1 }).motivo, 'Cancele antes');
  assert.equal(so({ ...base, vagasPreenchidas: 1 }), 'arquivar+excluir', 'vagas preenchidas');
  assert.equal(so({ ...base, vagas: 2, vagasPreenchidas: 1, status: 'cancelada' }), 'arquivar+excluir');
  assert.equal(so({ ...base, vagas: 2, vagasPreenchidas: 1, expiraEm: passado }), 'arquivar+excluir');
  assert.equal(so({ ...base, vagasPreenchidas: 1, arquivada: true }), 'desarquivar+excluir');
  assert.equal(so({ ...base, vagasPreenchidas: 0, arquivada: true }), 'desarquivar+excluir');
});
