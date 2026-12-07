import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gerarCodigo, codigoValido, tipoDoPedido, validadeDoPedido, diasParaData, textoDeDias, avisoDeLimite, ehAntigo, diasDoPedido,
  montarPedido, mensagemDoPedido, mensagemDeAtivacao, linkWhatsappSemNumero, DIAS_PEDIDO_ANTIGO,
} from '../../public/js/dominio/pedidos-plano.js';
import { validarRegrasGlobais } from '../../public/js/dominio/validacoes.js';

const DIA = 86400000;
const agora = new Date('2026-12-06T15:00:00-03:00');
const em = (n) => new Date(agora.getTime() + n * DIA);
const regras = { diasTeste: 7 };
const empresa = (extra) => ({ nome: 'Frio', planoId: 'medio', planoAte: em(10), testeEstendidoAte: null, bloqueada: false, criadoEm: em(-60), ...extra });

test('código do pedido: MT- e 6 caracteres sem confusão, sempre válido', () => {
  for (let i = 0; i < 300; i++) {
    const c = gerarCodigo();
    assert.match(c, /^MT-[2-9A-HJKMNP-Z]{6}$/);
    assert.ok(codigoValido(c));
    assert.ok(!/[01ILO]/.test(c.slice(3)));
  }
  assert.equal(gerarCodigo(() => 0), 'MT-222222');
  assert.equal(gerarCodigo(() => 0.9999999), 'MT-ZZZZZZ');
  for (const ruim of ['', 'MT-12345', 'MT-ABCDE0', 'mt-ABCDEF', 'MT-ABCDEFG', 'XX-ABCDEF', null, undefined]) assert.equal(codigoValido(ruim), false, String(ruim));
});

test('tipo do pedido: renovação, troca ou plano novo', () => {
  assert.equal(tipoDoPedido(empresa(), regras, 'medio', agora), 'renovacao');
  assert.equal(tipoDoPedido(empresa(), regras, 'basico', agora), 'troca');
  assert.equal(tipoDoPedido(empresa({ planoAte: em(-3) }), regras, 'medio', agora), 'renovacao', 'vencido, mesmo plano');
  assert.equal(tipoDoPedido(empresa({ planoAte: em(-3) }), regras, 'basico', agora), 'novo', 'vencido, outro plano');
  assert.equal(tipoDoPedido(empresa({ planoId: 'gratis', planoAte: null, criadoEm: em(-2) }), regras, 'medio', agora), 'novo', 'em teste');
  assert.equal(tipoDoPedido(empresa({ planoId: 'gratis', planoAte: null, criadoEm: em(-30) }), regras, 'medio', agora), 'novo', 'grátis');
});

test('validade: renovação soma ao fim atual; troca, vencido e grátis contam de hoje; teste conta do fim do teste', () => {
  const ate = (e, tipo) => validadeDoPedido({ empresa: e, regras, tipo, agora }).getTime();
  assert.equal(ate(empresa(), 'renovacao'), em(10).getTime() + 30 * DIA, 'renovação vigente: soma');
  assert.equal(ate(empresa({ planoAte: em(-3) }), 'renovacao'), agora.getTime() + 30 * DIA, 'renovação vencida: de hoje');
  assert.equal(ate(empresa(), 'troca'), agora.getTime() + 30 * DIA, 'troca: de hoje, os dias que sobravam não somam');
  assert.equal(ate(empresa({ planoId: 'gratis', planoAte: null, criadoEm: em(-30) }), 'novo'), agora.getTime() + 30 * DIA, 'grátis: de hoje');
  const teste = empresa({ planoId: 'gratis', planoAte: null, criadoEm: em(-2) }); // teste de 7 dias: termina em +5
  assert.equal(ate(teste, 'novo'), em(5).getTime() + 30 * DIA, 'teste: conta do fim do teste (não perde os dias)');
  const estendido = empresa({ planoId: 'gratis', planoAte: null, criadoEm: em(-30), testeEstendidoAte: em(3) });
  assert.equal(ate(estendido, 'novo'), em(3).getTime() + 30 * DIA, 'teste estendido pelo dono também');
});

test('dias para vencer e o texto (hoje, amanhã, em N dias)', () => {
  assert.equal(diasParaData(em(3), agora), 3);
  assert.equal(diasParaData(agora, agora), 0);
  assert.equal(diasParaData(em(-2), agora), -2);
  assert.equal(textoDeDias(0), 'hoje');
  assert.equal(textoDeDias(-1), 'hoje');
  assert.equal(textoDeDias(1), 'amanhã');
  assert.equal(textoDeDias(3), 'em 3 dias');
});

test('aviso de limite só quando o plano pedido permite menos clientes do que a empresa tem', () => {
  assert.match(avisoDeLimite({ usados: 80, limite: 50, nomePlano: 'Básico' }), /80 clientes.*Básico.*até 50/);
  assert.equal(avisoDeLimite({ usados: 50, limite: 50, nomePlano: 'Básico' }), '');
  assert.equal(avisoDeLimite({ usados: 500, limite: 1e9, nomePlano: 'Ilimitado' }), '');
});

test('pedido antigo: aberto há 7 dias ou mais', () => {
  const p = (dias, status = 'aberto') => ({ status, criadoEm: em(-dias) });
  assert.equal(ehAntigo(p(DIAS_PEDIDO_ANTIGO - 1), agora), false);
  assert.equal(ehAntigo(p(DIAS_PEDIDO_ANTIGO), agora), true);
  assert.equal(ehAntigo(p(30, 'ativado'), agora), false, 'só aberto conta');
  assert.equal(diasDoPedido(p(9), agora), 9);
});

test('documento do pedido tem só os campos esperados e textos cortados', () => {
  const d = montarPedido({ empresaId: 'e1', empresa: { nome: 'N'.repeat(300), emailAdmin: 'a@b.com' }, plano: { id: 'medio', nome: 'Médio' }, valorCentavos: 2490, tipo: 'renovacao', codigo: 'MT-222222', emailAdmin: '' });
  assert.deepEqual(Object.keys(d).sort(), ['codigo', 'emailAdmin', 'empresaId', 'empresaNome', 'planoId', 'planoNome', 'status', 'tipo', 'valorCentavos']);
  assert.equal(d.empresaNome.length, 100);
  assert.equal(d.status, 'aberto');
  assert.equal(d.emailAdmin, 'a@b.com');
});

test('mensagens: pedido (leva o código) e ativação; link do WhatsApp sem número', () => {
  const pedido = { planoNome: 'Médio', valorCentavos: 2490, codigo: 'MT-7K3Q9X', empresaNome: 'Frio', emailAdmin: 'a@b.com' };
  const m = mensagemDoPedido(pedido).replace(/ /g, ' ');
  assert.match(m, /plano Médio \(R\$ 24,90\)/);
  assert.match(m, /MT-7K3Q9X/);
  assert.match(m, /comprovante/);
  assert.match(mensagemDeAtivacao(pedido, new Date(2027, 0, 5)), /ativo até 05\/01\/2027/);
  assert.ok(linkWhatsappSemNumero('oi tudo').startsWith('https://wa.me/?text=oi%20tudo'));
});

test('regras globais aceitam a chave Pix (até 100 letras)', () => {
  const base = { diasTeste: '7', descontoAtivo: false, descontoPercentual: '0', whatsappVendas: '', instrucoesPagamento: '' };
  const ok = validarRegrasGlobais({ ...base, chavePix: '  12.345.678/0001-90 ' });
  assert.equal(ok.valido, true);
  assert.equal(ok.dados.chavePix, '12.345.678/0001-90');
  assert.equal(validarRegrasGlobais({ ...base, chavePix: 'x'.repeat(101) }).valido, false);
  assert.equal(validarRegrasGlobais(base).dados.chavePix, '');
});
