import test from 'node:test';
import assert from 'node:assert/strict';
import { BIBLIOTECA } from '../../public/js/robo/biblioteca.js';
import { ROTAS } from '../../public/js/nucleo/rotas.js';
import { SUGESTOES } from '../../public/js/robo/sugestoes.js';
import { perguntar, sugestoesDaRota, rotaCombina } from '../../public/js/robo/busca.js';
import { interpretarAtalho, mensagensDoTutorial, mensagemDeAssuntos, mensagemDoAssunto, assuntosDoPerfil, entradaDaSugestao } from '../../public/js/robo/atalhos.js';

const ADMIN = new Set(['admin', 'tecnico']); const TECNICO = new Set(['tecnico']); const VISITANTE = new Set(['visitante']); const DONO = new Set(['dono']);

test('toda lista curada aponta para uma entrada que existe', () => {
  const ids = new Set(BIBLIOTECA.map((e) => e.id));
  for (const id of Object.keys(SUGESTOES)) assert.ok(ids.has(id), `sugestão de entrada inexistente: ${id}`);
});

test('o caso do print: no Financeiro não aparece pergunta de outra tela', () => {
  const s = sugestoesDaRota('/financeiro', ADMIN);
  assert.ok(s.length >= 3);
  assert.ok(s.every((x) => /recebido|custo|lucro|receber/i.test(x)), s.join(' | '));
  assert.ok(!s.some((x) => /cliente|agend/i.test(x)));
});

test('sem enchimento: sugestões de cada tela vêm só de entradas daquela tela e do perfil', () => {
  for (const perfis of [ADMIN, TECNICO, VISITANTE, DONO]) {
    for (const r of ROTAS) {
      const s = sugestoesDaRota(r.padrao, perfis, BIBLIOTECA, 99);
      const permitidas = new Set();
      for (const e of BIBLIOTECA) if (e.perfis.some((p) => perfis.has(p)) && rotaCombina(e.rotas || [], r.padrao)) for (const f of (SUGESTOES[e.id] || e.perguntas.slice(0, 2).map((p) => p.charAt(0).toUpperCase() + p.slice(1) + '?'))) permitidas.add(f);
      for (const x of s) assert.ok(permitidas.has(x), `${r.padrao}: "${x}" não pertence à tela`);
    }
  }
});

test('cada botão de sugestão leva direto à resposta da própria entrada, na própria tela', () => {
  for (const [id, lista] of Object.entries(SUGESTOES)) {
    const entrada = BIBLIOTECA.find((e) => e.id === id);
    for (const rota of (entrada.rotas || ['/']).map((x) => x.replace(/\+$/, ''))) {
      const perfis = new Set(entrada.perfis.includes('admin') ? ['admin', 'tecnico'] : entrada.perfis);
      for (const frase of lista) {
        const achada = entradaDaSugestao(frase.replace(/\?$/, ''), rota, perfis);
        assert.ok(achada, `"${frase}" (${id}) não leva a nenhuma resposta`);
        assert.equal(achada.id, id, `"${frase}" deveria levar a ${id}, levou a ${achada.id}`);
      }
    }
  }
});

test('atalhos: tutorial, outras dúvidas e assunto', () => {
  assert.deepEqual(interpretarAtalho('Tutorial desta página'), { tipo: 'tutorial' });
  assert.deepEqual(interpretarAtalho('tutorial'), { tipo: 'tutorial' });
  assert.deepEqual(interpretarAtalho('Outras dúvidas'), { tipo: 'assuntos' });
  assert.deepEqual(interpretarAtalho('assunto Clientes'), { tipo: 'assunto', nome: 'clientes' });
  for (const f of ['como cadastrar um cliente', 'tutorial de btu para o aparelho', 'agendamentos de hoje']) assert.equal(interpretarAtalho(f), null, f);
});

test('tutorial da página: explica cada função da tela, do perfil certo', () => {
  const adm = mensagensDoTutorial('/agenda', 'Agenda', ADMIN);
  assert.match(adm[0].titulo, /Tutorial · Agenda/);
  assert.ok(adm.length >= 2 && adm.slice(1).every((m) => m.titulo && m.texto));
  const tec = mensagensDoTutorial('/agenda', 'Agenda', TECNICO);
  assert.ok(tec.some((m) => /agenda/i.test(m.titulo)));
  const fin = mensagensDoTutorial('/financeiro', 'Financeiro', ADMIN); assert.ok(fin.some((m) => /lucro/i.test(m.texto + m.titulo)));
  const semTutorial = mensagensDoTutorial('/financeiro', 'Financeiro', TECNICO); assert.match(semTutorial[0].texto, /Ainda não tenho um tutorial/);
});

test('outras dúvidas: assuntos só do perfil, e cada assunto lista as dúvidas dele', () => {
  const a = assuntosDoPerfil(ADMIN); assert.ok(a.includes('Clientes') && a.includes('Financeiro') && !a.includes('Dono do aplicativo'));
  assert.ok(!assuntosDoPerfil(TECNICO).includes('Financeiro'));
  assert.ok(assuntosDoPerfil(VISITANTE).length >= 1 && !assuntosDoPerfil(VISITANTE).includes('Clientes'));
  const m = mensagemDeAssuntos(ADMIN); assert.equal(m.sugestoes[0].frase.startsWith('assunto '), true);
  const c = mensagemDoAssunto('clientes', ADMIN); assert.equal(c.titulo, 'Clientes');
  assert.ok(c.sugestoes.length >= 3 && c.sugestoes.at(-1).frase === 'outras dúvidas');
  assert.equal(mensagemDoAssunto('naoexiste', ADMIN).titulo, 'Outras dúvidas');
});
