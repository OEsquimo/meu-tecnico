import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAdaptadorMemoria } from '../../public/js/nucleo/adaptador-memoria.js';
import { definirAdaptadorBanco } from '../../public/js/nucleo/banco.js';
import {
  copiaPublicaDoOrcamento, orcamentoDaCopiaPublica, situacaoParaOCliente, mensagemDoOrcamentoComLink, validarOrcamento, LIMITE_COPIA_PUBLICA,
} from '../../public/js/dominio/orcamento.js';
import { linkCurtoDoOrcamento } from '../../public/js/dominio/link-horarios.js';
import { publicarLinkDoOrcamento, lerLinkDoOrcamento, decidirNoLinkDoOrcamento } from '../../public/js/servicos/links-curtos.js';
import { salvarRascunho, marcarEnviado, listarOrcamentos, sincronizarDecisoes, decisoesNaoVistas, marcarVisto, guardarCodigoDoLink } from '../../public/js/servicos/orcamentos.js';

const ENTRADA = {
  cliente: { id: 'c1', nome: 'Maria Souza', whatsapp: '(11) 91234-5678', endereco: { rua: 'Rua Secreta', numero: '77', bairro: 'Centro', cidade: 'Recife', uf: 'PE' } },
  equipamentoTexto: 'Ar condicionado · 12.000 BTUs',
  itens: [{ descricao: 'Instalação', quantidade: 1, valorCentavos: 45000 }],
  condicoes: { validadeDias: 7, pagamento: 'Pix', prazo: '2 dias', garantia: '90 dias', observacoes: 'Levar escada' },
};
const orc = (extra = {}) => ({ numero: 'ORC-261226-AB', validoAte: '2027-01-02', ...validarOrcamento(ENTRADA).dados, ...extra });

test('cópia pública: ida e volta, sem telefone nem endereço do cliente', () => {
  const json = copiaPublicaDoOrcamento(orc(), { empresa: 'Frio Bom', telefone: '(81) 98325-9341', emitidoEm: '2026-12-26' });
  assert.ok(!json.includes('5511912345678') && !json.includes('Rua Secreta') && !json.includes('91234'));
  const o = orcamentoDaCopiaPublica(json);
  assert.equal(o.numero, 'ORC-261226-AB');
  assert.equal(o.cliente.nome, 'Maria Souza');
  assert.equal(o.empresa, 'Frio Bom');
  assert.equal(o.telefone, '81983259341'); // WhatsApp DA EMPRESA
  assert.equal(o.totalCentavos, 45000);
  assert.deepEqual(o.condicoes, { pagamento: 'Pix', prazo: '2 dias', garantia: '90 dias', observacoes: 'Levar escada' });
  assert.equal(o.validoAte, '2027-01-02');
});

test('cópia pública estragada ou maliciosa é recusada', () => {
  assert.equal(orcamentoDaCopiaPublica('não é json'), null);
  assert.equal(orcamentoDaCopiaPublica('{"v":2}'), null);
  assert.equal(orcamentoDaCopiaPublica(JSON.stringify({ v: 1, n: 'ORC-1', i: [] })), null);
  const ok = JSON.parse(copiaPublicaDoOrcamento(orc(), {}));
  assert.equal(orcamentoDaCopiaPublica(JSON.stringify({ ...ok, i: [['X', -1, 5]] })), null);
  assert.equal(orcamentoDaCopiaPublica(JSON.stringify({ ...ok, i: [['X', 1, 'abc']] })), null);
  assert.equal(orcamentoDaCopiaPublica(JSON.stringify({ ...ok, i: Array.from({ length: 41 }, () => ['X', 1, 1]) })), null);
  assert.equal(orcamentoDaCopiaPublica(JSON.stringify({ ...ok, va: 'amanhã' })).validoAte, '');
});

test('40 itens completos cabem no limite do link', () => {
  const itens = Array.from({ length: 40 }, (_, i) => ({ descricao: `${'Descrição longa do item com acentuação ção '.repeat(3)}${i}`.slice(0, 100), quantidade: 999, valorCentavos: 99999999 }));
  const grande = orc({ itens, condicoes: { validadeDias: 7, pagamento: 'p'.repeat(140), prazo: 'p'.repeat(140), garantia: 'p'.repeat(140), observacoes: 'o'.repeat(300) } });
  assert.ok(copiaPublicaDoOrcamento(grande, { empresa: 'E'.repeat(100) }).length < LIMITE_COPIA_PUBLICA);
});

test('situação para o cliente: decidido vale mais que vencido', () => {
  assert.equal(situacaoParaOCliente({ validoAte: '2027-01-02' }, '2026-12-30'), 'aberto');
  assert.equal(situacaoParaOCliente({ validoAte: '2027-01-02' }, '2027-01-02'), 'aberto');
  assert.equal(situacaoParaOCliente({ validoAte: '2027-01-02' }, '2027-01-03'), 'vencido');
  assert.equal(situacaoParaOCliente({ validoAte: '2027-01-02', decisao: 'aprovado' }, '2027-02-01'), 'aprovado');
  assert.equal(situacaoParaOCliente({ decisao: 'recusado' }, '2026-12-30'), 'recusado');
});

test('mensagem curta com link', () => {
  const m = mensagemDoOrcamentoComLink(orc(), { empresa: 'Frio Bom', chavePix: 'pix@frio.com', link: linkCurtoDoOrcamento('https://x.com/app/', 'abc1234567') });
  assert.match(m, /Olá, Maria!/);
  assert.match(m, /\*Total: R\$\s450,00\*/);
  assert.match(m, /Válido até 02\/01\/2027/);
  assert.match(m, /https:\/\/x\.com\/app\/#\/q\/abc1234567/);
  assert.ok(!/Pix/.test(m), 'Pacote 92: o serviço é pago depois de feito; a chave Pix vai só na cobrança');
  assert.ok(!m.includes('Instalação'), 'os itens ficam na página, não na mensagem');
});

test('página pública: publicar, ler, decidir uma vez, atualizar e sincronizar com o orçamento', async () => {
  definirAdaptadorBanco(criarAdaptadorMemoria().banco);
  const copia = copiaPublicaDoOrcamento(orc(), { empresa: 'Frio Bom' });
  const codigo = await publicarLinkDoOrcamento({ empresaId: 'e1', copia, logo: '', validoAte: '2099-01-02' });
  assert.match(codigo, /^[a-z0-9]{10}$/);
  let l = await lerLinkDoOrcamento(codigo);
  assert.equal(l.decisao, '');
  assert.equal(l.empresaId, 'e1');
  assert.equal(await lerLinkDoOrcamento('zzzzzzzzzz'), null);
  assert.equal(await lerLinkDoOrcamento('curto'), null);
  // o administrador atualiza o conteúdo na mesma página
  const igual = await publicarLinkDoOrcamento({ empresaId: 'e1', codigo, copia: copia.replace('450', '451'), validoAte: '2099-02-02' });
  assert.equal(igual, codigo);
  await assert.rejects(() => decidirNoLinkDoOrcamento(codigo, 'talvez'));
  // orçamento enviado com esse link
  const id = await salvarRascunho('e1', { dados: validarOrcamento(ENTRADA).dados, autorUid: 'u1' });
  let lista = await listarOrcamentos('e1');
  await marcarEnviado('e1', lista[0], { codigoLink: codigo });
  lista = await listarOrcamentos('e1');
  assert.equal(lista[0].codigoLink, codigo);
  assert.equal((await sincronizarDecisoes('e1', lista))[0].status, 'enviado'); // ainda sem resposta
  assert.equal((await decisoesNaoVistas('e1')).length, 0);
  await decidirNoLinkDoOrcamento(codigo, 'aprovado');
  assert.equal((await lerLinkDoOrcamento(codigo)).decisao, 'aprovado');
  const novos = await decisoesNaoVistas('e1');
  assert.equal(novos.length, 1);
  assert.equal(novos[0].status, 'aprovado');
  assert.equal(novos[0].decididoPor, 'cliente');
  lista = await listarOrcamentos('e1');
  assert.equal(lista[0].status, 'aprovado');
  await marcarVisto('e1', id);
  assert.equal((await decisoesNaoVistas('e1')).length, 0);
  await guardarCodigoDoLink('e1', id, codigo);
});

test('link grande demais não é publicado', async () => {
  definirAdaptadorBanco(criarAdaptadorMemoria().banco);
  await assert.rejects(() => publicarLinkDoOrcamento({ empresaId: 'e1', copia: 'x'.repeat(8001), validoAte: '2099-01-02' }));
});
