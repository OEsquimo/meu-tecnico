import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAdaptadorMemoria } from '../../public/js/nucleo/adaptador-memoria.js';
import { definirAdaptadorBanco } from '../../public/js/nucleo/banco.js';
import {
  gerarNumeroDoOrcamento, totaisDoOrcamento, validarOrcamento, situacaoDoOrcamento, filtrarOrcamentos, contarPorFiltro, resumoDosItens,
  mensagemDoOrcamento, orcamentoDoPedidoDoCliente, nomesDeServicoDosItens, validadeAte, aparelhoDoOrcamento, nomeDoPdf, linhasDeCondicoes,
} from '../../public/js/dominio/orcamento.js';
import { gerarPdfDoOrcamento } from '../../public/js/dominio/pdf-orcamento.js';
import { consultaDoPedido, lerPedidoDaConsulta, mensagemDoPedido, linkDoPedidoNoApp } from '../../public/js/dominio/link-horarios.js';
import { catalogoDosTipos } from '../../public/js/dominio/catalogo-servicos.js';
import {
  salvarRascunho, listarOrcamentos, marcarEnviado, decidirOrcamento, renovarOrcamento, duplicarOrcamento, excluirOrcamento, lerConfigOrcamento, salvarConfigOrcamento,
} from '../../public/js/servicos/orcamentos.js';

const ENTRADA = {
  cliente: { nome: 'Maria Souza', whatsapp: '(11) 91234-5678' },
  equipamentoTexto: 'Ar condicionado · 12.000 BTUs',
  itens: [{ descricao: 'Instalação', quantidade: 1, valorCentavos: 45000 }, { descricao: 'Cano de cobre', quantidade: 3, valorCentavos: 2000 }],
  descontoCentavos: 1000,
  condicoes: { validadeDias: 7, pagamento: 'Pix', prazo: '2 dias', garantia: '90 dias' },
};

test('número do orçamento: formato, sem letras confusas', () => {
  const n = gerarNumeroDoOrcamento(new Date(2026, 11, 26), () => 0);
  assert.equal(n, 'ORC-261226-AA');
  for (let i = 0; i < 50; i += 1) assert.match(gerarNumeroDoOrcamento(), /^ORC-\d{6}-[A-HJKMNP-Z]{2}$/);
});

test('totais: desconto nunca passa do subtotal', () => {
  assert.deepEqual(totaisDoOrcamento(ENTRADA.itens, 1000), { subtotalCentavos: 51000, descontoCentavos: 1000, totalCentavos: 50000 });
  assert.equal(totaisDoOrcamento(ENTRADA.itens, 999999).totalCentavos, 0);
  assert.equal(totaisDoOrcamento([], 500).descontoCentavos, 0);
});

test('validação: rascunho exige só o cliente; envio exige WhatsApp, itens e valores', () => {
  assert.equal(validarOrcamento(ENTRADA).valido, true);
  assert.equal(validarOrcamento({ cliente: { nome: '' } }).erros.nome !== undefined, true);
  const semZap = { ...ENTRADA, cliente: { nome: 'Ana' } };
  assert.equal(validarOrcamento(semZap).valido, true);
  assert.ok(validarOrcamento(semZap, { paraEnviar: true }).erros.whatsapp);
  assert.ok(validarOrcamento({ ...ENTRADA, itens: [] }, { paraEnviar: true }).erros.itens);
  assert.ok(validarOrcamento({ ...ENTRADA, itens: [{ descricao: 'X', quantidade: 1, valorCentavos: 0 }] }, { paraEnviar: true }).erros.itens);
  assert.ok(validarOrcamento({ ...ENTRADA, cliente: { nome: 'Ana', whatsapp: '123' } }).erros.whatsapp);
  assert.equal(validarOrcamento(ENTRADA).dados.totalCentavos, 50000);
  assert.equal(validarOrcamento(ENTRADA).dados.cliente.whatsapp.startsWith('55'), true);
});

test('situação, filtros e contagem', () => {
  const hoje = '2026-12-26';
  const l = [
    { id: 'a', status: 'rascunho', cliente: { nome: 'Ana' }, numero: 'ORC-1' },
    { id: 'b', status: 'enviado', validoAte: '2026-12-30', cliente: { nome: 'Bia' } },
    { id: 'c', status: 'enviado', validoAte: '2026-12-01', cliente: { nome: 'Caio' } },
    { id: 'd', status: 'aprovado', cliente: { nome: 'Dani' } },
    { id: 'e', status: 'recusado', cliente: { nome: 'Édson' } },
  ];
  assert.equal(situacaoDoOrcamento(l[2], hoje), 'vencido');
  assert.equal(situacaoDoOrcamento(l[1], hoje), 'enviado');
  assert.deepEqual(contarPorFiltro(l, '', hoje), { aberto: 2, aprovados: 1, perdidos: 2, todos: 5 });
  assert.deepEqual(filtrarOrcamentos(l, 'todos', 'edson', hoje).map((x) => x.id), ['e']);
});

test('resumo e validade', () => {
  assert.equal(resumoDosItens([]), 'Sem serviços');
  assert.equal(resumoDosItens([{ descricao: 'A' }, { descricao: 'B' }]), 'A + 1 serviço');
  assert.equal(validadeAte(7, '2026-12-26'), '2027-01-02');
});

test('mensagem do WhatsApp traz itens, total e condições (sem Pix)', () => {
  const o = { numero: 'ORC-261226-AB', validoAte: '2027-01-02', ...validarOrcamento(ENTRADA).dados };
  const m = mensagemDoOrcamento(o, { empresa: 'Frio Bom', chavePix: 'pix@frio.com' });
  assert.match(m, /Olá, Maria!/);
  assert.match(m, /ORC-261226-AB da Frio Bom/);
  assert.match(m, /Instalação: R\$\s450,00/);
  assert.match(m, /Total: R\$\s500,00/);
  assert.match(m, /Validade: até 02\/01\/2027/);
  assert.ok(!/Chave Pix/.test(m), 'Pacote 92: o Pix não vai no orçamento (só na cobrança, depois do serviço)');
  assert.equal(linhasDeCondicoes({ condicoes: {}, validoAte: '' }).length, 0);
  assert.equal(nomeDoPdf(o), 'Orcamento-ORC-261226-AB-Maria-Souza.pdf');
});

test('PDF: começa e termina certo, tem logo opcional e várias páginas', () => {
  const o = { numero: 'ORC-261226-AB', validoAte: '2027-01-02', ...validarOrcamento(ENTRADA).dados };
  const pdf = gerarPdfDoOrcamento(o, { empresa: 'Frio Bom', emitidoEm: '2026-12-26' });
  assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), '%PDF-');
  assert.match(Buffer.from(pdf.slice(-6)).toString(), /%%EOF/);
  const muitos = { ...o, itens: Array.from({ length: 40 }, (_, i) => ({ descricao: `Item ${i}`, quantidade: 1, valorCentavos: 100 })) };
  const grande = gerarPdfDoOrcamento(muitos, { empresa: 'Frio Bom' });
  assert.ok((Buffer.from(grande).toString('latin1').match(/\/Type \/Page\b/g) || []).length >= 2);
});

test('pedido de orçamento: consulta e leitura sem dia e horário', () => {
  const dados = { nome: 'João', whatsapp: '5511987654321', servicos: ['Limpeza'], aparelhos: [{ equipamento: 'Ar condicionado', btus: 12000, dificuldade: '', servicos: ['Limpeza'], outros: '' }], orcamento: true, autorizou: true };
  const q = new URLSearchParams(consultaDoPedido(dados));
  assert.equal(q.get('orc'), '1');
  assert.equal(q.get('data'), null);
  const p = lerPedidoDaConsulta(q);
  assert.equal(p.orcamento, true);
  assert.equal(p.data, '');
  assert.equal(p.nome, 'João');
  assert.equal(p.aparelhos.length, 1);
  assert.match(linkDoPedidoNoApp('https://x.com/', dados), /#\/ferramentas\/orcamento\/novo\?/);
  assert.match(mensagemDoPedido({ empresa: 'Frio Bom', nome: 'João', orcamento: true, linkApp: 'L' }), /Quero um orçamento com a Frio Bom/);
  // pedido comum continua exigindo data e hora
  assert.equal(lerPedidoDaConsulta(new URLSearchParams('pedido=1&nome=Ana')), null);
  // ?orc=1 não vale junto com dono=1
  assert.equal(lerPedidoDaConsulta(new URLSearchParams('pedido=1&dono=1&orc=1')).orcamento, undefined);
});

test('orçamento preenchido pelo pedido: itens com o preço do catálogo, sem cadastrar nada', () => {
  const tipos = [{ id: 't1', nome: 'Limpeza', equipamento: 'Ar condicionado', ordem: 1 }, { id: 't2', nome: 'Instalação', equipamento: 'Ar condicionado', ordem: 2 }];
  const catalogo = catalogoDosTipos(tipos, { t1: 15000 });
  const q = new URLSearchParams(consultaDoPedido({ nome: 'João', whatsapp: '5511987654321', orcamento: true, aparelhos: [{ equipamento: 'Ar condicionado', btus: 12000, dificuldade: '', servicos: ['Limpeza', 'Instalação', 'Outros'], outros: 'Barulho' }] }));
  const o = orcamentoDoPedidoDoCliente(lerPedidoDaConsulta(q), catalogo);
  assert.equal(o.cliente.id, '');
  assert.equal(o.equipamentoTexto, 'Ar condicionado · 12.000 BTUs');
  assert.deepEqual(o.itens.map((i) => [i.descricao, i.valorCentavos]), [['Limpeza', 15000], ['Instalação', 0], ['Barulho', 0]]);
  assert.deepEqual(nomesDeServicoDosItens(o.itens, tipos), ['Limpeza', 'Instalação']);
  assert.equal(aparelhoDoOrcamento({ equipamento: 'Ar condicionado', btus: null, nomesDeServico: ['Limpeza'] })[0].servicos[0], 'Limpeza');
  assert.deepEqual(aparelhoDoOrcamento({ equipamento: 'Ar condicionado', nomesDeServico: [] }), []);
});

test('armazenamento: rascunho, enviar, renovar, decidir, duplicar, excluir e configuração', async () => {
  definirAdaptadorBanco(criarAdaptadorMemoria().banco);
  const dados = validarOrcamento(ENTRADA).dados;
  const id = await salvarRascunho('e1', { dados, autorUid: 'u1' });
  let lista = await listarOrcamentos('e1');
  assert.equal(lista.length, 1);
  assert.equal(lista[0].status, 'rascunho');
  assert.match(lista[0].numero, /^ORC-\d{6}-[A-Z]{2}$/);
  const numero = lista[0].numero;
  await salvarRascunho('e1', { id, dados: { ...dados, descontoCentavos: 0, totalCentavos: 51000 }, autorUid: 'u1' });
  lista = await listarOrcamentos('e1');
  assert.equal(lista[0].numero, numero);
  assert.equal(lista[0].totalCentavos, 51000);
  const validade = await marcarEnviado('e1', lista[0]);
  assert.equal(validade, validadeAte(7));
  lista = await listarOrcamentos('e1');
  assert.equal(lista[0].status, 'enviado');
  await renovarOrcamento('e1', lista[0]);
  await decidirOrcamento('e1', id, 'aprovado');
  lista = await listarOrcamentos('e1');
  assert.equal(lista[0].status, 'aprovado');
  const copia = await duplicarOrcamento('e1', lista[0], 'u1');
  lista = await listarOrcamentos('e1');
  const c = lista.find((x) => x.id === copia);
  assert.equal(c.status, 'rascunho');
  assert.notEqual(c.numero, numero);
  await excluirOrcamento('e1', id);
  assert.equal((await listarOrcamentos('e1')).length, 1);
  assert.equal((await lerConfigOrcamento('e1')).validadeDias, 7);
  await salvarConfigOrcamento('e1', { validadeDias: 10, pagamento: 'Pix', prazo: '1 dia', garantia: '30 dias', logo: '' });
  assert.equal((await lerConfigOrcamento('e1')).validadeDias, 10);
});
