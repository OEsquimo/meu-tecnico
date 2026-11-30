// =============================================================================
// TESTES: calculadora de BTUs (Pacote 40) — cálculo, capacidades e validação contra dado falso
// =============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lerMedida, lerQuantidade, validarEntradas, calcular, capacidadeRecomendada, descreverAvisos,
  mensagemDoResultado, CAPACIDADES, formatarBtu,
} from '../../public/js/dominio/btu.js';

const base = {
  tipo: 'sala', largura: '4,0', comprimento: '5,0', peDireito: '2,8', sol: 'tarde', acima: 'outro-andar',
  janelas: 'grandes-cortina', paredes: '1', pessoas: '4', aparelhos: '1',
};

test('exemplo da tela: sala 4×5, sol da tarde, 4 pessoas, 1 aparelho → 16.353 e 18.000 BTU/h', () => {
  const v = validarEntradas(base);
  assert.deepEqual(v.erros, {});
  assert.deepEqual(v.avisos, {});
  const r = calcular(v.entrada);
  assert.equal(r.area, 20);
  assert.equal(r.base, 12000);
  assert.equal(r.subtotal, 14553); // 12000 × 1,05 × 1,10 × 1,05
  assert.equal(r.pessoasBtu, 1200); // 4 pessoas, 2 já contam
  assert.equal(r.aparelhosBtu, 600);
  assert.equal(r.total, 16353);
  assert.equal(r.recomendado, 18000);
  assert.equal(r.folga, 1647);
  assert.equal(r.noLimite, false);
});

test('cozinha soma 4.000; loja usa 700 por m²', () => {
  const coz = calcular(validarEntradas({ ...base, tipo: 'cozinha', sol: 'manha', janelas: 'pequenas', peDireito: '2,5', pessoas: '2', aparelhos: '0' }).entrada);
  assert.equal(coz.total, 12000 + 4000);
  const loja = calcular(validarEntradas({ ...base, tipo: 'loja', sol: 'manha', janelas: 'pequenas', peDireito: '2,5', pessoas: '2', aparelhos: '0' }).entrada);
  assert.equal(loja.total, 14000);
});

test('pé-direito: faixas de fator', () => {
  const total = (pd) => calcular(validarEntradas({ ...base, sol: 'manha', janelas: 'pequenas', pessoas: '2', aparelhos: '0', peDireito: pd }).entrada).total;
  assert.equal(total('2,7'), 12000);
  assert.equal(total('3,0'), 12600);
  assert.equal(total('3,5'), 13800);
  assert.equal(total('4,0'), 15000);
});

test('capacidade comercial: a menor que cobre; passou de 60.000 → null', () => {
  assert.equal(capacidadeRecomendada(7000), 7500);
  assert.equal(capacidadeRecomendada(9000), 9000);
  assert.equal(capacidadeRecomendada(9001), 12000);
  assert.equal(capacidadeRecomendada(60000), 60000);
  assert.equal(capacidadeRecomendada(60001), null);
  assert.deepEqual([...CAPACIDADES].sort((a, b) => a - b), CAPACIDADES);
});

test('"no limite": folga menor que 5% avisa', () => {
  // 12000 × 1 + 0 = 12000 → recomenda 12000 com folga 0 → no limite
  const r = calcular(validarEntradas({ ...base, sol: 'manha', janelas: 'pequenas', peDireito: '2,5', pessoas: '2', aparelhos: '0' }).entrada);
  assert.equal(r.total, 12000);
  assert.equal(r.recomendado, 12000);
  assert.equal(r.noLimite, true);
});

test('acima de 60.000: não recomenda aparelho', () => {
  const v = validarEntradas({ ...base, tipo: 'loja', largura: '12', comprimento: '12', sol: 'dia-todo', acima: 'telhado-sem-forro', janelas: 'grandes-sem-protecao', paredes: '2', peDireito: '4', pessoas: '20', aparelhos: '10' });
  assert.deepEqual(v.erros, {});
  const r = calcular(v.entrada);
  assert.ok(r.total > 60000);
  assert.equal(r.recomendado, null);
  assert.equal(r.acimaDoAlcance, true);
});

test('leitura: vírgula e ponto valem; letra, negativo, vazio e 3 casas não', () => {
  assert.equal(lerMedida('4,5'), 4.5);
  assert.equal(lerMedida('4.5'), 4.5);
  assert.equal(lerMedida(' 4 '), 4);
  for (const ruim of ['', 'abc', '-3', '4,555', '1e3', '4,,5', '0x10', null, undefined, '4 m']) assert.equal(lerMedida(ruim), null, String(ruim));
  assert.equal(lerQuantidade('12'), 12);
  for (const ruim of ['', '4,5', '-1', 'abc', '100', null]) assert.equal(lerQuantidade(ruim), null, String(ruim));
});

test('erros bloqueiam: medidas impossíveis, pé-direito fora, pessoas demais, campos vazios', () => {
  const v = validarEntradas({ ...base, peDireito: '9,5', pessoas: '40' });
  assert.ok(v.erros.peDireito && v.erros.pessoas);
  assert.equal(v.entrada, null);
  assert.ok(validarEntradas({ ...base, largura: '400' }).erros.largura);
  for (const campo of ['largura', 'comprimento', 'peDireito', 'pessoas', 'aparelhos', 'tipo', 'sol', 'acima', 'janelas', 'paredes']) {
    const vazio = validarEntradas({ ...base, [campo]: '' });
    assert.ok(vazio.erros[campo], `${campo} vazio deve dar erro`);
  }
  assert.ok(validarEntradas({ ...base, largura: '0' }).erros.largura);
  assert.ok(validarEntradas({ ...base, largura: '1,4' }).erros.largura);
  assert.ok(validarEntradas({ ...base, tipo: 'castelo' }).erros.tipo, 'opção inventada não vale');
  assert.ok(validarEntradas({ ...base, sol: 'lua' }).erros.sol);
  assert.ok(validarEntradas({ ...base, largura: '30', comprimento: '30' }).erros.comprimento, 'mais de 200 m² vai para projeto');
});

test('pessoas: máximo é 1 a cada 1,5 m²; abaixo de 2 m² por pessoa é só aviso', () => {
  assert.match(validarEntradas({ ...base, pessoas: '14' }).erros.pessoas, /13 pessoas/);
  const ok = validarEntradas({ ...base, pessoas: '13' });
  assert.deepEqual(ok.erros, {});
  assert.ok(ok.avisos.pessoas);
  assert.equal(validarEntradas({ ...base, pessoas: '10' }).avisos.pessoas, undefined, '2 m² por pessoa já é normal');
});

test('avisos (não bloqueiam): muitos aparelhos, área grande, pé-direito alto', () => {
  const v = validarEntradas({ ...base, aparelhos: '8' });
  assert.deepEqual(v.erros, {});
  assert.ok(v.avisos.aparelhos);
  assert.ok(validarEntradas({ ...base, largura: '10', comprimento: '7' }).avisos.comprimento);
  assert.ok(validarEntradas({ ...base, peDireito: '4' }).avisos.peDireito);
});

test('aviso geral: BTU por m² fora do comum (sala pequena lotada)', () => {
  const v = validarEntradas({ ...base, largura: '3', comprimento: '3', pessoas: '6', aparelhos: '10', sol: 'dia-todo', acima: 'telhado-sem-forro' });
  assert.deepEqual(v.erros, {});
  assert.ok(v.avisos.geral);
});

test('descreverAvisos: lista só o que foi avisado', () => {
  const v = validarEntradas({ ...base, pessoas: '12', aparelhos: '8' });
  // 12 pessoas e 8 aparelhos em 20 m² também dão mais de 1.200 BTU/h por m²: o aviso geral entra na lista
  assert.equal(descreverAvisos(v.avisos, v.entrada), '12 pessoas, 8 aparelhos e o resultado por m²');
  assert.equal(descreverAvisos({}, v.entrada), '');
});

test('mensagem para compartilhar traz a conta e o aviso de estimativa', () => {
  const v = validarEntradas(base);
  const r = calcular(v.entrada);
  const m = mensagemDoResultado(v.entrada, r, { confirmou: 'Conferido por Wellington.' });
  assert.match(m, /16\.353 BTU\/h/);
  assert.match(m, /18\.000 BTU\/h/);
  assert.match(m, /Conferido por Wellington/);
  assert.match(m, /Estimativa simplificada/);
  assert.equal(formatarBtu(25353), '25.353');
});

// Pacote 41: mensagem curta e sem termos técnicos para o cliente.
import { mensagemCurtaParaOCliente as curta } from '../../public/js/dominio/btu.js';
test('mensagem curta ao cliente: só a capacidade, com ❄️ e sem jargão', () => {
  const r = calcular({ tipo: 'quarto', largura: 3, comprimento: 6, area: 18, peDireito: 2.2, sol: 'manha', acima: 'outro-andar', janelas: 'pequenas', paredes: '1', pessoas: 2, aparelhos: 1 });
  const t = curta(r);
  assert.match(t, /❄️ [\d.]+ BTUs ❄️/);
  assert.ok(t.includes('Valor estimado. O técnico confirma na visita.'));
  assert.ok(!/NBR|carga térmica|BTU\/h/.test(t));
});
test('mensagem curta: ambiente acima do alcance não recomenda aparelho', () => {
  const t = curta({ recomendado: null });
  assert.ok(t.includes('projeto') && !/BTUs ❄️/.test(t));
});
