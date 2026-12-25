import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAdaptadorMemoria } from '../../public/js/nucleo/adaptador-memoria.js';
import { definirAdaptadorBanco, ler } from '../../public/js/nucleo/banco.js';
import {
  situacaoDaPropaganda, escolherPropaganda, linkDaPropaganda, validarPropaganda, MENSAGEM_PROPAGANDA, LIMITE_IMAGEM,
} from '../../public/js/dominio/propaganda.js';
import {
  salvarPropaganda, listarPropagandas, listarPropagandasAtivas, contarAbertura, contarToque, excluirPropaganda,
} from '../../public/js/servicos/propagandas.js';

const FOTO = `data:image/jpeg;base64,${'A'.repeat(100)}`;
const base = (extra = {}) => ({
  nomeLoja: 'Gelo Frio', titulo: 'Tudo para refrigeração!', texto: 'Tubos de cobre e ferramentas.', whatsapp: '(81) 99111-2222',
  inicio: '2026-12-01', fim: '2026-12-31', ativa: true, ...extra,
});

test('situação: no ar só dentro do período e ativada', () => {
  const p = { ativa: true, inicio: '2026-12-10', fim: '2026-12-20' };
  assert.equal(situacaoDaPropaganda(p, '2026-12-09'), 'agendada');
  assert.equal(situacaoDaPropaganda(p, '2026-12-10'), 'no-ar');
  assert.equal(situacaoDaPropaganda(p, '2026-12-20'), 'no-ar');
  assert.equal(situacaoDaPropaganda(p, '2026-12-21'), 'encerrada');
  assert.equal(situacaoDaPropaganda({ ...p, ativa: false }, '2026-12-15'), 'desativada');
});

test('escolher: a mais recente entre as que estão no ar', () => {
  const mk = (id, dia, extra = {}) => ({ id, ativa: true, inicio: '2026-12-01', fim: '2026-12-31', imagem: FOTO, whatsapp: '5581991112222', criadoEm: new Date(2026, 11, dia), ...extra });
  const lista = [mk('a', 3), mk('b', 9), mk('c', 20, { ativa: false }), mk('d', 25, { fim: '2026-12-10' }), mk('e', 28, { whatsapp: '123' })];
  assert.equal(escolherPropaganda(lista, '2026-12-15').id, 'b', 'a mais nova válida: ignora desativada, vencida e sem WhatsApp válido');
  assert.equal(escolherPropaganda([], '2026-12-15'), null);
  assert.equal(escolherPropaganda([mk('x', 1, { fim: '2026-12-02' })], '2026-12-15'), null);
});

test('link: WhatsApp da loja com a mensagem pronta', () => {
  const l = linkDaPropaganda({ whatsapp: '(81) 99111-2222' });
  assert.equal(l, `https://wa.me/5581991112222?text=${encodeURIComponent(MENSAGEM_PROPAGANDA)}`);
  assert.equal(MENSAGEM_PROPAGANDA, 'Olá! Vi a propaganda da sua loja no aplicativo Meu Técnico e gostaria de conhecer as ofertas.');
  assert.equal(linkDaPropaganda({ whatsapp: '12' }), null);
});

test('validar: campos obrigatórios, limites, período e foto', () => {
  const ok = validarPropaganda(base(), FOTO);
  assert.equal(ok.valido, true);
  assert.equal(ok.dados.whatsapp, '5581991112222');
  assert.equal(ok.dados.titulo, 'Tudo para refrigeração!');
  const ruim = validarPropaganda(base({ nomeLoja: '', titulo: 'ab', texto: '', whatsapp: '1', inicio: '', fim: '' }), '');
  assert.equal(ruim.valido, false);
  for (const k of ['nomeLoja', 'titulo', 'texto', 'whatsapp', 'inicio', 'fim', 'imagem']) assert.ok(ruim.erros[k], `erro em ${k}`);
  assert.ok(validarPropaganda(base({ fim: '2026-11-30' }), FOTO).erros.fim, 'fim antes do início');
  assert.ok(validarPropaganda(base({ texto: 'x'.repeat(161) }), FOTO).erros.texto);
  assert.ok(validarPropaganda(base(), 'http://site/a.jpg').erros.imagem, 'foto precisa ser data:image');
  assert.ok(validarPropaganda(base(), `data:image/jpeg;base64,${'A'.repeat(LIMITE_IMAGEM)}`).erros.imagem, 'foto grande demais');
  assert.equal(validarPropaganda(base({ ativa: false }), FOTO).dados.ativa, false);
});

test('banco: cadastro, contagem, edição sem zerar contagem, ativas e exclusão', async () => {
  const memoria = criarAdaptadorMemoria();
  definirAdaptadorBanco(memoria.banco);
  const id1 = await salvarPropaganda(null, { ...validarPropaganda(base(), FOTO).dados });
  await new Promise((r) => setTimeout(r, 5));
  const id2 = await salvarPropaganda(null, { ...validarPropaganda(base({ nomeLoja: 'Outra', ativa: false }), FOTO).dados });
  let p1 = await ler(`propagandas/${id1}`);
  assert.equal(p1.aberturas, 0); assert.equal(p1.toques, 0);
  await contarAbertura(id1); await contarAbertura(id1); await contarToque(id1);
  p1 = await ler(`propagandas/${id1}`);
  assert.equal(p1.aberturas, 2); assert.equal(p1.toques, 1);
  await salvarPropaganda(id1, { ...validarPropaganda(base({ titulo: 'Título novo' }), FOTO).dados });
  p1 = await ler(`propagandas/${id1}`);
  assert.equal(p1.titulo, 'Título novo'); assert.equal(p1.aberturas, 2, 'editar não zera a contagem'); assert.equal(p1.toques, 1);
  assert.deepEqual((await listarPropagandas()).map((p) => p.id), [id2, id1], 'mais recente primeiro');
  assert.deepEqual((await listarPropagandasAtivas()).map((p) => p.id), [id1], 'só as ativadas');
  await contarAbertura('nao-existe'); // falha ignorada
  await excluirPropaganda(id1);
  assert.equal(await ler(`propagandas/${id1}`), null);
});
