import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SERVICOS_DO_CLIENTE, validarAparelhosDoPedido, limparAparelhosDoPedido, pedidoNaConsulta, lerPedidoDaConsulta,
  mensagemDoPedido, textoDoAparelhoDoPedido, servicosDosAparelhos,
} from '../../public/js/dominio/link-horarios.js';
import { sugerirAparelhos, tipoDoServicoDoCliente, gruposDoPedido } from '../../public/js/dominio/pedido-aparelhos.js';

const bloco = (local, servicos, outros = '', localOutro = '') => ({ local, localOutro, servicos, outros });

test('serviços do cliente são fixos: Limpeza, Instalação, Manutenção e Outros', () => {
  assert.deepEqual(SERVICOS_DO_CLIENTE, ['Limpeza', 'Instalação', 'Manutenção', 'Outros']);
});

test('validarAparelhosDoPedido: cada pendência vira uma mensagem, na ordem dos blocos', () => {
  assert.equal(validarAparelhosDoPedido([]).valido, false);
  assert.equal(validarAparelhosDoPedido([bloco('', [])]).erro, 'Diga onde fica o 1º aparelho.');
  assert.equal(validarAparelhosDoPedido([bloco('Outro', ['Limpeza'])]).erro, 'Escreva onde fica o 1º aparelho.');
  assert.equal(validarAparelhosDoPedido([bloco('Sala', [])]).erro, 'Marque o que precisa fazer no 1º aparelho.');
  assert.equal(validarAparelhosDoPedido([bloco('Sala', ['Outros'])]).erro, 'Conte o que precisa em "Outros" (1º aparelho).');
  const r = validarAparelhosDoPedido([bloco('Sala', ['Limpeza']), bloco('Quarto', [])]);
  assert.equal(r.erro, 'Marque o que precisa fazer no 2º aparelho.');
  assert.equal(r.bloco, 1);
});

test('validarAparelhosDoPedido: lugar "Outro" usa o texto; serviços na ordem fixa; texto de Outros só se marcado', () => {
  const r = validarAparelhosDoPedido([bloco('Outro', ['Manutenção', 'Limpeza'], 'ignorado', 'Varanda'), bloco('Sala', ['Outros'], 'barulho | e pinga')]);
  assert.equal(r.valido, true);
  assert.deepEqual(r.dados, [
    { local: 'Varanda', servicos: ['Limpeza', 'Manutenção'], outros: '' },
    { local: 'Sala', servicos: ['Outros'], outros: 'barulho e pinga' },
  ]);
});

test('limparAparelhosDoPedido: tira bloco sem lugar/serviço, serviço fora da lista e passa de 5', () => {
  const l = limparAparelhosDoPedido([{ local: '', servicos: ['Limpeza'] }, { local: 'Sala', servicos: [] }, { local: 'Sala', servicos: ['Troca de capacitor', 'Limpeza'] }]);
  assert.deepEqual(l, [{ local: 'Sala', servicos: ['Limpeza'], outros: '' }]);
  const muitos = Array.from({ length: 8 }, (_, i) => ({ local: `Sala ${i}`, servicos: ['Limpeza'] }));
  assert.equal(limparAparelhosDoPedido(muitos).length, 5);
});

test('o pedido guarda os aparelhos no link (ap) e lê de volta igual; pedido antigo continua sem "aparelhos"', () => {
  const aparelhos = [{ local: 'Quarto', servicos: ['Limpeza', 'Manutenção'], outros: '' }, { local: 'Sala', servicos: ['Outros'], outros: 'Está fazendo barulho' }];
  const c = pedidoNaConsulta(new URLSearchParams({ pedido: '1', data: '2031-04-14', hora: '09:00' }), { nome: 'Ana', whatsapp: '5581983259341', servicos: servicosDosAparelhos(aparelhos), aparelhos });
  assert.equal(c.getAll('ap').length, 2);
  assert.deepEqual(c.getAll('serv'), ['Limpeza', 'Manutenção', 'Outros']);
  const volta = lerPedidoDaConsulta(c);
  assert.deepEqual(volta.aparelhos, aparelhos);
  const antigo = lerPedidoDaConsulta(new URLSearchParams('pedido=1&data=2031-04-14&hora=09:00&nome=Ana&whatsapp=5581983259341&serv=Limpeza'));
  assert.equal('aparelhos' in antigo, false);
  assert.deepEqual(antigo.servicos, ['Limpeza']);
});

test('mensagem do pedido: uma linha ❄️ por aparelho no lugar da linha 🔧', () => {
  const aparelhos = [{ local: 'Quarto', servicos: ['Limpeza', 'Manutenção'], outros: '' }, { local: 'Sala', servicos: ['Outros'], outros: 'barulho' }];
  const m = mensagemDoPedido({ empresa: 'Frio Certo', data: '2031-04-14', hora: '09:00', nome: 'Ana', whatsapp: '5581983259341', servicos: ['Limpeza'], aparelhos, linkApp: 'https://x.app/#/p/abc' });
  assert.match(m, /❄️ Quarto: Limpeza, Manutenção/);
  assert.match(m, /❄️ Sala: Outros \(barulho\)/);
  assert.doesNotMatch(m, /🔧/);
  assert.equal(textoDoAparelhoDoPedido(aparelhos[1]), 'Sala: Outros (barulho)');
});

const cadastrados = [{ id: 'a1', nome: 'Quarto do Casal' }, { id: 'a2', nome: 'Sala' }, { id: 'a3', nome: '' }];

test('sugerirAparelhos: o nome do cadastro combina com o lugar (sem acento, sem repetir aparelho)', () => {
  const itens = [{ local: 'Quarto' }, { local: 'Sala' }, { local: 'Escritório' }, { local: 'Sala' }];
  assert.deepEqual(sugerirAparelhos(itens, cadastrados), ['a1', 'a2', '', '']);
  assert.deepEqual(sugerirAparelhos([{ local: 'QUARTO' }], cadastrados), ['a1']);
  assert.deepEqual(sugerirAparelhos([{ local: 'Sala' }], []), ['']);
});

const tipos = [{ id: 't1', nome: 'Limpeza' }, { id: 't2', nome: 'Instalação de split' }, { id: 't3', nome: 'Manutenção preventiva', ativo: false }, { id: 't4', nome: 'Carga de gás' }];

test('tipoDoServicoDoCliente: Limpeza/Instalação/Manutenção ligam ao tipo parecido; Outros nunca; inativo não vale', () => {
  assert.equal(tipoDoServicoDoCliente('Limpeza', tipos).id, 't1');
  assert.equal(tipoDoServicoDoCliente('Instalação', tipos).id, 't2');
  assert.equal(tipoDoServicoDoCliente('Manutenção', tipos), null);
  assert.equal(tipoDoServicoDoCliente('Outros', tipos), null);
});

test('gruposDoPedido: um cartão por aparelho; o que não tem tipo vai escrito; mesmo aparelho em 2 itens junta', () => {
  const itens = [{ local: 'Quarto', servicos: ['Limpeza', 'Manutenção'], outros: '' }, { local: 'Sala', servicos: ['Outros'], outros: 'barulho' }, { local: 'Quarto 2', servicos: ['Instalação'], outros: '' }];
  const g = gruposDoPedido(itens, ['a1', 'a2', 'a1'], tipos);
  assert.deepEqual(g, [
    { aparelhoId: 'a1', tipoIds: ['t1', 't2'], obs: 'Pedido do cliente: Manutenção' },
    { aparelhoId: 'a2', tipoIds: [], obs: 'Pedido do cliente: Outros: barulho' },
  ]);
});
