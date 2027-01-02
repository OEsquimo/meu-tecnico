// =============================================================================
// TESTES: TÉCNICO BOT — biblioteca (cobertura das rotas, perfis, botões que existem) e busca
// =============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BIBLIOTECA, TEXTO_SEM_RESPOSTA } from '../../public/js/robo/biblioteca.js';
import { perguntar, normalizar, tokens, distancia, perfisDoUsuario, rotaCombina, sugestoesDaRota } from '../../public/js/robo/busca.js';
import { ROTAS } from '../../public/js/nucleo/rotas.js';

const ADMIN = new Set(['admin', 'tecnico']);
const TECNICO = new Set(['tecnico']);
const VISITANTE = new Set(['visitante']);
const DONO = new Set(['dono']);

const resp = (p, perfis = ADMIN, rota = '') => perguntar(p, { perfis, rota })?.entrada.id ?? null;

// ------------------------------------------------------------------ biblioteca
test('biblioteca: ids únicos e campos obrigatórios', () => {
  const ids = new Set();
  for (const e of BIBLIOTECA) {
    assert.ok(!ids.has(e.id), `id repetido: ${e.id}`);
    ids.add(e.id);
    for (const campo of ['modulo', 'titulo', 'tela', 'resposta', 'versao']) assert.ok(e[campo], `${e.id} sem ${campo}`);
    for (const campo of ['rotas', 'perfis', 'palavras', 'perguntas']) assert.ok(Array.isArray(e[campo]) && e[campo].length > 0, `${e.id} sem ${campo}`);
    for (const p of e.perfis) assert.ok(['visitante', 'tecnico', 'admin', 'dono'].includes(p), `${e.id}: perfil inválido ${p}`);
  }
});

test('biblioteca: TODA rota do app tem uma entrada (nenhuma tela fica sem resposta)', () => {
  const faltando = ROTAS.map((r) => r.padrao).filter((padrao) => !BIBLIOTECA.some((e) => rotaCombina(e.rotas, padrao)));
  assert.deepEqual(faltando, [], `rotas sem entrada na biblioteca do robô: ${faltando.join(', ')} (veja docs/TECNICO-BOT.md)`);
});

test('biblioteca: toda rota citada existe no app (nada inventado)', () => {
  const reais = new Set(ROTAS.map((r) => r.padrao));
  for (const e of BIBLIOTECA) {
    for (const r of e.rotas) {
      if (r.endsWith('+')) assert.ok([...reais].some((x) => x.startsWith(`${r.slice(0, -1)}/`)), `${e.id}: ${r} não existe`);
      else assert.ok(reais.has(r), `${e.id}: rota inexistente ${r}`);
    }
  }
});

test('biblioteca: todo botão citado em **negrito** existe no código do app', () => {
  const fontes = [];
  const lerDir = (dir) => { for (const f of readdirSync(dir, { withFileTypes: true })) { const c = `${dir}/${f.name}`; if (f.isDirectory()) lerDir(c); else if (f.name.endsWith('.js') && !c.includes('/robo/')) fontes.push(readFileSync(c, 'utf8')); } };
  lerDir('public/js');
  const tudo = fontes.join('\n');
  const semAcento = (t) => t.toLowerCase();
  // textos que são nomes de seção/variáveis e não precisam existir literalmente (ou vêm de dados)
  const livres = new Set(['agendar em', 'início', 'ferramentas', 'concluídos', 'conta', 'meus serviços', 'quando', 'cliente', 'aparelhos e serviços', 'aparelhos', 'agendamentos e serviços', 'endereço', 'dados do cliente', 'quero agendar um serviço', 'quero um orçamento',
    'resumo', 'planos', 'contas', 'pedidos', 'prestadores', 'propaganda', 'oportunidades', 'agendado', 'a receber', 'recebido', 'custo', 'lucro', 'hoje', 'semana', 'mês', 'ano', 'em aberto', 'aprovados', 'perdidos', 'todos', 'meus dados',
    'equipe', 'funcionário', 'serviços', 'clientes', 'financeiro', 'agenda', 'administrativa', 'backup', 'configurações', 'meu plano', 'desempenho', 'tipos de serviço', 'horário de funcionamento', 'orçamento', 'enviar horários ao cliente',
    'microfone', 'ouvir', 'calculadora de btus', 'superaquecimento e sub-resfriamento', 'ajuda técnico', 'conversor de unidades', 'pressão', 'temperatura', 'capacidade', 'mudar serviço', 'concluir serviço', 'iniciar serviço', 'novo cliente', 'cancelar', 'whatsapp',
    'folgas da equipe', 'concluídos sem valor', 'minha conta', 'esperando conclusão', 'retornos', 'pedido do cliente', 'escolher dia e horário', 'termos de uso', 'privacidade', 'entrar', 'agendamento', 'serviços concluídos',
    'salvar uma cópia', 'restaurar de um arquivo', 'qual serviço?', 'conferir o pedido', 'o que foi feito?', 'novo funcionário', 'painel do dono']);
  for (const e of BIBLIOTECA) {
    const textos = [e.resposta, ...(e.passos || []), e.nota || ''].join(' ');
    for (const m of textos.matchAll(/\*\*([^*]+)\*\*/g)) {
      const nome = m[1].replace(/\.$/, '');
      if (livres.has(semAcento(nome))) continue;
      assert.ok(tudo.includes(nome), `${e.id}: o texto "${nome}" não existe em nenhuma tela do app`);
    }
  }
});

test('biblioteca: respostas por perfil (técnico não recebe o que é do administrador)', () => {
  assert.equal(resp('como agendar um serviço', TECNICO), 'tecnico-nao-agenda');
  assert.equal(resp('como agendar um serviço', ADMIN), 'agendar');
  assert.equal(resp('o que é lucro no financeiro', TECNICO), null);
  assert.equal(resp('como fazer backup dos dados', TECNICO), null);
  assert.equal(resp('como ativar o plano de uma empresa', ADMIN), null);
  assert.equal(resp('como ativar o plano de uma empresa', DONO), 'dono');
});

// ------------------------------------------------------------------ busca
test('busca: normalizar, tokens e distância', () => {
  assert.equal(normalizar('  Olá,  AGENDAMENTO!! '), 'ola agendamento');
  assert.deepEqual(tokens('Como faço para marcar um serviço?'), ['agendar', 'servico']);
  assert.equal(distancia('agendar', 'agedar'), 1);
  assert.ok(distancia('cliente', 'financeiro') > 2);
});

test('busca: perguntas equivalentes caem no mesmo assunto (agendamento)', () => {
  for (const p of ['Como faço para marcar um serviço?', 'Quero agendar uma limpeza', 'Como marcar um horário para o cliente?', 'como criar um agendamento']) {
    assert.equal(resp(p), 'agendar', p);
  }
});

test('busca: erros de digitação e maiúsculas', () => {
  assert.equal(resp('COMO AGEDAR UM SERVIÇO'), 'agendar');
  assert.equal(resp('como cadasrtar cliente'), 'clientes-cadastrar');
  assert.equal(resp('esqeci minha senha', VISITANTE), 'acesso');
});

test('busca: assuntos principais', () => {
  const casos = [
    ['como cadastrar um cliente novo', 'clientes-cadastrar'],
    ['como cadastrar um aparelho do cliente', 'aparelhos'],
    ['como concluir o serviço e lançar o valor pago', 'concluir'],
    ['como reagendar um serviço', 'agendamento-reagendar-cancelar'],
    ['como cancelar o agendamento', 'agendamento-reagendar-cancelar'],
    ['o que significa lucro e custo', 'financeiro'],
    ['por que meu lucro é menor que o recebido', 'financeiro'],
    ['como funcionam os retornos', 'retornos'],
    ['como cadastrar um técnico na equipe', 'equipe'],
    ['como marcar a folga de um técnico', 'folgas-expediente'],
    ['como fazer backup', 'backup'],
    ['como mudar de plano', 'plano'],
    ['como calcular os btus', 'btu'],
    ['como enviar o link de horários para o cliente', 'horarios-enviar'],
    ['como fazer um orçamento', 'orcamento'],
    ['como ver os serviços de hoje na agenda', 'agenda-ver'],
    ['como trocar a senha', 'conta'],
    ['como usar o microfone para falar com o robô', 'robo-voz'],
  ];
  for (const [p, id] of casos) assert.equal(resp(p), id, p);
});

test('busca: visitante só recebe respostas do formulário público', () => {
  assert.equal(resp('como envio meu pedido de atendimento', VISITANTE, '/horarios'), 'cliente-pedido');
  assert.equal(resp('como agendar um serviço', VISITANTE), 'cliente-pedido'); // o visitante só recebe o formulário público
  assert.equal(resp('como ver o financeiro', VISITANTE), null);
});

test('busca: sem resposta na biblioteca → null (não inventa)', () => {
  for (const p of ['como emitir nota fiscal', 'qual a previsão do tempo amanhã', 'quanto custa o plano premium de 2030', 'asdfgh qwerty', 'como integrar com o contador', '']) {
    assert.equal(resp(p), null, p);
  }
  assert.ok(TEXTO_SEM_RESPOSTA.startsWith('Não encontrei essa informação na minha biblioteca de conhecimento.'));
});

test('busca: a tela atual desempata', () => {
  const ambigua = 'como editar';
  const a = perguntar(ambigua, { perfis: ADMIN, rota: '/cliente/:id/editar' });
  const b = perguntar(ambigua, { perfis: ADMIN, rota: '/servico/:id/editar' });
  if (a && b) assert.notEqual(a.entrada.id, b.entrada.id);
});

test('perfis do usuário seguem a sessão', () => {
  assert.deepEqual([...perfisDoUsuario({ estado: 'visitante' })], ['visitante']);
  assert.deepEqual([...perfisDoUsuario({ estado: 'pronto', papel: 'tecnico' })], ['tecnico']);
  assert.deepEqual([...perfisDoUsuario({ estado: 'pronto', papel: 'admin' })].sort(), ['admin', 'tecnico']);
  assert.deepEqual([...perfisDoUsuario({ estado: 'pronto', papel: 'admin', ehDonoApp: true })].sort(), ['admin', 'dono', 'tecnico']);
  assert.deepEqual([...perfisDoUsuario({ estado: 'dono' })], ['dono']);
});

test('sugestões: perguntas da tela atual, só do perfil', () => {
  const s = sugestoesDaRota('/agendar', ADMIN);
  assert.ok(s.length > 0 && s.length <= 8, 'Pacote 113: sem limite fixo de 4; só as da tela (no máximo 8 para caber)');
  assert.ok(s[0].endsWith('?'));
  const v = sugestoesDaRota('/horarios', VISITANTE);
  assert.ok(v.length > 0);
  assert.ok(!v.some((x) => /financeiro|backup/i.test(x)));
});

// ------------------------------------------------------------------ voz (Pacote 104)
import { textoParaFalar, mensagemDeErroDeVoz, suportaReconhecimento, suportaFala, ouvir, falar } from '../../public/js/robo/voz.js';

test('voz: texto lido em voz alta (sem ** e com passos numerados)', () => {
  const t = textoParaFalar({ texto: 'Para agendar:', passos: ['Toque em **Agenda**.', 'Escolha o **dia**'], nota: 'Só o administrador agenda.', tela: 'Agendar serviço' });
  assert.equal(t, 'Para agendar: Passo 1. Toque em Agenda. Passo 2. Escolha o dia. Só o administrador agenda.');
  assert.ok(!t.includes('**') && !t.includes('Tela:'));
  assert.equal(textoParaFalar({ titulo: 'Olá! Vamos agendar 👋', texto: 'Me diga:', linhas: ['**Cliente**', '**Dia** e **horário**'] }), 'Olá! Vamos agendar. Me diga: Cliente. Dia e horário.');
});

test('voz: mensagens de erro compreensíveis', () => {
  assert.match(mensagemDeErroDeVoz('network'), /precisa de internet/);
  assert.match(mensagemDeErroDeVoz('qualquer', false), /precisa de internet/);
  assert.match(mensagemDeErroDeVoz('not-allowed'), /Permita o microfone/);
  assert.match(mensagemDeErroDeVoz('no-speech'), /Não ouvi nada/);
  assert.match(mensagemDeErroDeVoz('audio-capture'), /Não encontrei um microfone/);
  assert.match(mensagemDeErroDeVoz('xyz'), /Não consegui entender/);
});

test('voz: sem suporte do navegador, nada quebra', () => {
  assert.equal(suportaReconhecimento({}), false);
  assert.equal(suportaFala({}), false);
  assert.equal(ouvir({}, {}), null);
  assert.equal(falar('oi', {}, {}), null);
});

test('voz: reconhecimento entrega parcial, final e fim; erro não vira pergunta', () => {
  class Falso {
    start() { Falso.ultimo = this; }
    stop() { this.onend(); }
  }
  const janela = { webkitSpeechRecognition: Falso };
  const eventos = [];
  ouvir({ onParcial: (t) => eventos.push(['parcial', t]), onFinal: (t) => eventos.push(['final', t]), onFim: () => eventos.push(['fim']), onErro: (c) => eventos.push(['erro', c]) }, janela);
  const r = Falso.ultimo;
  assert.equal(r.lang, 'pt-BR');
  r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'como agendar' }], { isFinal: false })] });
  r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'como agendar um serviço' }], { isFinal: true })] });
  r.onend();
  assert.deepEqual(eventos, [['parcial', 'como agendar'], ['parcial', 'como agendar um serviço'], ['final', 'como agendar um serviço'], ['fim']]);

  const e2 = [];
  ouvir({ onFinal: (t) => e2.push(['final', t]), onFim: () => e2.push(['fim']), onErro: (c) => e2.push(['erro', c]) }, janela);
  const r2 = Falso.ultimo; r2.onerror({ error: 'network' }); r2.onend();
  assert.deepEqual(e2, [['erro', 'network'], ['fim']]);

  const e3 = [];
  ouvir({ onFinal: (t) => e3.push(['final', t]), onFim: () => e3.push(['fim']), onErro: (c) => e3.push(['erro', c]) }, janela);
  Falso.ultimo.onend(); // não falou nada
  assert.deepEqual(e3, [['erro', 'no-speech'], ['fim']]);
});

test('biblioteca: preencher falando é achado nas telas de formulário', () => {
  const r = perguntar('posso falar para preencher o formulário', { perfis: new Set(['admin']), rota: '/agendar', textoDaTela: '' });
  assert.equal(r?.entrada.id, 'robo-preencher');
});
