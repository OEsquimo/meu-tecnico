import test from 'node:test';
import assert from 'node:assert/strict';
import { TUTORIAIS, TRILHAS, passosDaTela, trilhaDoPerfil, interpretarComando, iniciarTela, mensagemDoPasso, mensagemDeOferta, mensagemDaOfertaDaTrilha } from '../../public/js/robo/tutorial.js';
import { ROTAS } from '../../public/js/nucleo/rotas.js';

const ADMIN = new Set(['admin']); const TEC = new Set(['tecnico']); const VIS = new Set(['visitante']);

test('toda tela com tutorial é uma rota real do app e tem passos', () => {
  const padroes = new Set(ROTAS.map((r) => r.padrao));
  for (const [rota, t] of Object.entries(TUTORIAIS)) { assert.ok(padroes.has(rota), rota); assert.ok(t.passos.length >= 2, rota); }
});

test('tutorial respeita o perfil', () => {
  assert.ok(passosDaTela('/financeiro', ADMIN));
  assert.equal(passosDaTela('/financeiro', TEC), null);
  assert.equal(passosDaTela('/agendar', TEC), null);
  assert.equal(passosDaTela('/cliente/novo', VIS) === null, false); // tela sem restrição de perfil
  const ag = (p) => passosDaTela('/agenda', p).passos.map((x) => x.alvo);
  assert.ok(ag(ADMIN).includes('Agendar hoje') && !ag(ADMIN).includes('Concluir'));
  assert.ok(ag(TEC).includes('Concluir') && !ag(TEC).includes('Agendar hoje'));
  assert.equal(passosDaTela('/nao-existe', ADMIN), null);
});

test('trilha Primeiros passos: só telas com tutorial para o perfil, na ordem', () => {
  assert.deepEqual(trilhaDoPerfil(ADMIN), ['/cliente/novo', '/agendar', '/agenda', '/financeiro']);
  assert.deepEqual(trilhaDoPerfil(TEC), ['/agenda']);
  for (const r of TRILHAS.admin) assert.ok(!r.includes(':'), 'a trilha navega sem precisar de id');
});

test('comandos do tutorial', () => {
  assert.deepEqual(interpretarComando('tutorial proximo'), { tipo: 'proximo' });
  assert.deepEqual(interpretarComando('Tutorial anterior'), { tipo: 'anterior' });
  assert.equal(interpretarComando('tutorial'), null);
  assert.equal(interpretarComando('como faço o tutorial'), null);
});

test('mensagem do passo: contagem, botões e próxima tela da trilha', () => {
  const rotas = trilhaDoPerfil(ADMIN);
  let m = mensagemDoPasso(iniciarTela('/cliente/novo', 0), ADMIN, rotas);
  assert.match(m.texto, /^Passo 1 de 4\./); assert.match(m.titulo, /Primeiros passos · tela 1 de 4/);
  assert.deepEqual(m.sugestoes.map((s) => s.rotulo), ['Próximo', 'Sair do tutorial']);
  const fim = { ...iniciarTela('/cliente/novo', 0), i: 3 };
  m = mensagemDoPasso(fim, ADMIN, rotas);
  assert.ok(m.ultimo && m.sugestoes[0].rotulo.startsWith('Próxima tela'));
  assert.ok(m.sugestoes.some((s) => s.rotulo === 'Voltar'));
  m = mensagemDoPasso({ ...iniciarTela('/financeiro', -1), i: 2 }, ADMIN, rotas);
  assert.equal(m.sugestoes[0].rotulo, 'Terminei');
  assert.equal(mensagemDoPasso(iniciarTela('/financeiro', -1), TEC, []), null);
});

test('ofertas de 1ª vez', () => {
  assert.equal(mensagemDeOferta('/financeiro', TEC), null);
  const o = mensagemDeOferta('/agendar', ADMIN); assert.deepEqual(o.sugestoes.map((s) => s.frase), ['tutorial comecar', 'tutorial depois']);
  assert.equal(mensagemDaOfertaDaTrilha().sugestoes[0].frase, 'tutorial trilha');
});

test('negritos dos passos citam só nomes que existem (botões/campos reais)', () => {
  const reais = /Nome|Telefone \(WhatsApp\)|Como quer preencher\?|Cadastrar cliente|Cadastrar cliente novo|Cliente|Quando|\+ Observação|Agendar|Agendar hoje|Técnico|Ir até o cliente|Concluir|Adicionar aparelhos e serviços|WhatsApp|Concluir serviço|\+ Adicionar cobrança|Valor pago|Não pagou|Pagou tudo|Outro valor|Informar custo|Início|Conclusão|Hoje|Semana|Mês|Ano|Recebido|A receber|Custo|Lucro|Informar|Endereço/;
  for (const t of Object.values(TUTORIAIS)) for (const p of t.passos) for (const [, n] of p.texto.matchAll(/\*\*(.+?)\*\*/g)) assert.match(n, new RegExp(`^(${reais.source})$`), `"${n}" não é nome conhecido`);
});
