// =============================================================================
// AGENDAR POR CONVERSA — o robô pergunta UMA coisa por vez, na ordem do formulário (Pacote 109)
// =============================================================================
// Ordem da tela Agendar: cliente → aparelho → serviço → dia → horário → técnico → conferir.
// Parte PURA: quem lê os dados reais (clientes, aparelhos, tipos, horários livres) é `io`, passado por quem chama
// (robo/dados.js no app; dados falsos nos testes). NADA é gravado aqui. No fim, o robô só devolve o que a tela Agendar
// deve abrir e preencher; quem grava é o botão "Agendar" da tela, com todas as conferências que ela já tem.
// =============================================================================

import { normalizar } from './busca.js';
import { ehPergunta, interpretarData, interpretarHora, acharPessoas, filtrarPorNomeDito, interpretarNomeDoCliente, trechoDoTecnico, semTrechoDoTecnico } from './interpretar.js';
import { periodoDoDia, rotuloDoDia } from './consultas.js';

const CANCELAR = /^(cancelar|cancela|cancele|desistir|desisto|sair|parar|pare|deixa pra la|deixa para la|esquece|esquecer)\b/;
const SIM = /^(sim|s|confirmo|confirmar|confirma|pode|pode ser|ok|isso|isso mesmo|certo|abrir|abra|bora|vamos|claro)\b/;
const NAO = /^(nao|n|negativo|errado|mudar|alterar|trocar)\b/;
const DEPOIS = /\b(depois|definir|definirei|na tela|nenhum|sem aparelho|sem servico|nao sei|a definir|pular)\b/;
const QUALQUER = /\b(qualquer|tanto faz|voce escolhe|o sistema escolhe|quem estiver livre|pode ser qualquer|automatico)\b/;
const MAX_CHIPS = 8;
const CANCELAR_CHIP = { rotulo: 'Cancelar', frase: 'cancelar' };

/** A frase pede para COMEÇAR um agendamento por conversa? ("quero fazer um agendamento", "marcar um serviço") */
export function ehInicioDeAgendamento(texto) {
  if (!texto || ehPergunta(texto)) return false;
  const t = normalizar(texto);
  return /\b(fazer|marcar|criar|novo|nova|abrir|iniciar|comecar|quero|preciso|vou|gostaria de)\b.*\b(agendamento|agendar)\b/.test(t)
    || /\bagendar (um |o |uma )?(servico|atendimento|cliente|visita)?\b/.test(t) && /\b(quero|preciso|vou|gostaria|vamos|bora|pode)\b/.test(t)
    || /\b(marcar|agendar) (um |uma )?(servico|atendimento|visita)\b/.test(t)
    || /^(agendar|agendamento|novo agendamento)$/.test(t);
}

const chip = (rotulo, frase = rotulo) => ({ rotulo, frase });
const achar = (texto, opcoes, campo = 'rotulo') => {
  const t = normalizar(texto);
  if (!t) return [];
  const exatas = opcoes.filter((o) => normalizar(o[campo]) === t);
  if (exatas.length) return exatas;
  const contem = opcoes.filter((o) => { const n = normalizar(o[campo]); return n.includes(t) || t.includes(n); });
  if (contem.length) return contem;
  // palavras em comum (ex.: "split da sala")
  const palavras = t.split(' ').filter((p) => p.length >= 3);
  if (!palavras.length) return [];
  const pontos = opcoes.map((o) => ({ o, n: palavras.filter((p) => normalizar(o[campo]).split(' ').includes(p)).length })).filter((x) => x.n > 0);
  const maior = Math.max(0, ...pontos.map((x) => x.n));
  return pontos.filter((x) => x.n === maior).map((x) => x.o);
};

function resumo(d) {
  const linhas = [`Cliente: ${d.clienteNome}`];
  linhas.push(`Aparelho: ${d.aparelhoId ? d.aparelhoRotulo : 'a definir na tela'}`);
  linhas.push(`Serviço: ${d.tipoId ? d.tipoNome : 'a definir na tela'}`);
  linhas.push(`Dia: ${rotuloDoDia(d.data)}`);
  linhas.push(`Horário: ${d.hora}`);
  linhas.push(`Técnico: ${d.tecnicoUid ? d.tecnicoNome : 'o sistema escolhe o que estiver livre'}`);
  return linhas;
}

/** Monta o que a tela Agendar abre: rota, ?cliente=&aparelho=&tipo=&data= (a tela já entende) e a frase com hora e técnico. */
export function destinoDoAgendamento(d) {
  const q = new URLSearchParams();
  q.set('cliente', d.clienteId);
  if (d.aparelhoId) q.set('aparelho', d.aparelhoId);
  if (d.aparelhoId && d.tipoId) q.set('tipo', d.tipoId);
  q.set('data', d.data);
  return {
    rota: '/agendar', consulta: `?${q.toString()}`, rotulo: 'Agendar serviço', preenche: true,
    frase: `às ${d.hora}${d.tecnicoUid ? ` com o técnico ${d.tecnicoNome}` : ''}`,
  };
}

/**
 * Decide a próxima pergunta (ou o resumo final), validando o que já foi dito contra a agenda real.
 * Devolve { fluxo, mensagem }. `fluxo` = { etapa, d }.
 */
async function proxima(fluxo, io, hoje, avisos = []) {
  const d = fluxo.d;
  const nota = () => (avisos.length ? avisos.join(' ') : undefined);
  const pergunta = (etapa, texto, sugestoes = [], extra = {}) => {
    fluxo.etapa = etapa;
    const m = { de: 'bot', texto, sugestoes: [...sugestoes, CANCELAR_CHIP], ...extra };
    const n = nota(); if (n) m.nota = n;
    return { fluxo, mensagem: m };
  };

  if (!d.clienteId) return pergunta('cliente', 'Vamos agendar. Para qual cliente? Diga o nome.');

  if (d.aparelhoId === undefined) {
    const ap = await io.aparelhos(d.clienteId);
    if (ap.length === 0) { d.aparelhoId = ''; d.aparelhoRotulo = ''; avisos.push('Esse cliente não tem aparelho cadastrado: aparelho e serviço ficam para definir na tela.'); }
    else return pergunta('aparelho', `Qual aparelho de ${d.clienteNome.split(' ')[0]}?`, [...ap.slice(0, MAX_CHIPS).map((a) => chip(a.rotulo)), chip('Definir na tela', 'definir na tela')]);
  }

  if (d.tipoId === undefined) {
    if (!d.aparelhoId) d.tipoId = '';
    else {
      const tipos = await io.tipos(d.aparelhoId, d.equipamento);
      if (tipos.length === 0) { d.tipoId = ''; avisos.push('Não há tipo de serviço ativo para esse aparelho: o serviço fica para definir na tela.'); }
      else return pergunta('servico', 'Qual serviço?', [...tipos.slice(0, MAX_CHIPS).map((t) => chip(t.nome)), chip('Definir na tela', 'definir na tela')]);
    }
  }
  if (d.tipoId && !d.duracaoMin) d.duracaoMin = (await io.tipos(d.aparelhoId, d.equipamento)).find((t) => t.id === d.tipoId)?.duracaoMin || 60;
  const duracao = d.duracaoMin || 60;

  if (!d.data) return pergunta('data', 'Para qual dia? Por exemplo: amanhã, sexta ou 15/01.');
  if (d.data < hoje) { const quando = rotuloDoDia(d.data); d.data = ''; d.hora = ''; avisos.push(`${quando} já passou.`); return pergunta('data', 'Para qual dia?'); }
  const livres = await io.livres(d.data, duracao);
  if (livres.length === 0) {
    const quando = rotuloDoDia(d.data); d.data = ''; d.hora = ''; d.tecnicoUid = undefined;
    avisos.push(`${quando} não tem horário livre.`);
    return pergunta('data', 'Escolha outro dia.');
  }

  const chipsDeHoras = (lista) => lista.slice(0, MAX_CHIPS).map((l) => chip(l.hora));
  if (!d.hora) return pergunta('hora', `Em ${rotuloDoDia(d.data)} tenho estes horários livres. Qual prefere?`, chipsDeHoras(livres));
  const slot = livres.find((l) => l.hora === d.hora);
  if (!slot) {
    const h = d.hora; d.hora = ''; d.tecnicoUid = undefined;
    avisos.push(`${h} não está livre.`);
    return pergunta('hora', `Livres em ${rotuloDoDia(d.data)}:`, chipsDeHoras(livres));
  }

  if (d.tecnicoUid === undefined) {
    if (slot.tecnicos.length === 1) { d.tecnicoUid = slot.tecnicos[0].uid; d.tecnicoNome = slot.tecnicos[0].nome; avisos.push(`Técnico: ${d.tecnicoNome} (o único livre nesse horário).`); }
    else return pergunta('tecnico', `Qual técnico às ${d.hora}?`, [...slot.tecnicos.slice(0, MAX_CHIPS).map((t) => chip(t.nome)), chip('Qualquer um', 'qualquer um')]);
  } else if (d.tecnicoUid && !slot.tecnicos.some((t) => t.uid === d.tecnicoUid)) {
    const n = d.tecnicoNome; d.tecnicoUid = undefined; d.tecnicoNome = '';
    avisos.push(`${n} está ocupado às ${d.hora}.`);
    return pergunta('tecnico', 'Quem pode fazer?', [...slot.tecnicos.slice(0, MAX_CHIPS).map((t) => chip(t.nome)), chip('Qualquer um', 'qualquer um')]);
  }

  fluxo.etapa = 'confirmar';
  const m = {
    de: 'bot', titulo: 'Confira o agendamento', linhas: resumo(d),
    texto: 'Posso abrir a tela Agendar já preenchida? Lá você confere e toca em Agendar para salvar. Nada foi salvo ainda.',
    sugestoes: [chip('Sim, abrir o Agendar', 'sim'), chip('Mudar o dia', 'mudar o dia'), chip('Mudar o horário', 'mudar o horário'), chip('Mudar o técnico', 'mudar o técnico'), CANCELAR_CHIP],
  };
  const n = nota(); if (n) m.nota = n;
  return { fluxo, mensagem: m };
}

/** Começa o fluxo. Aproveita o que a frase já trouxe (cliente, dia, hora, técnico) e pergunta só o que falta. */
export async function iniciarAgendamento(texto, io, hoje) {
  const d = {};
  const trechoTec = trechoDoTecnico(texto);
  const fraseCliente = semTrechoDoTecnico(texto);
  const clientes = await io.clientes();
  const achados = filtrarPorNomeDito(acharPessoas(fraseCliente, clientes).achados, interpretarNomeDoCliente(fraseCliente));
  if (achados.length === 1) { d.clienteId = achados[0].id; d.clienteNome = achados[0].nome; }
  const data = interpretarData(texto, hoje); if (data) d.data = data;
  const hora = interpretarHora(texto); if (hora) d.hora = hora;
  if (trechoTec) {
    const tecs = acharPessoas(trechoTec, await io.tecnicos());
    if (tecs.achados.length === 1) { d.tecnicoUid = tecs.achados[0].id; d.tecnicoNome = tecs.achados[0].nome; }
  }
  return proxima({ fluxo: 'agendar', etapa: 'cliente', d }, io, hoje);
}

/** Uma resposta da pessoa dentro do fluxo. Devolve { fluxo|null, mensagem, abrir? } ou null se a frase não é para o fluxo (pergunta de ajuda). */
export async function avancarAgendamento(fluxo, texto, io, hoje) {
  const t = normalizar(texto);
  if (CANCELAR.test(t)) return { fluxo: null, mensagem: { de: 'bot', texto: 'Tudo bem, não agendei nada.' } };
  const d = fluxo.d;
  const repetir = (aviso) => proxima(fluxo, io, hoje, aviso ? [aviso] : []);

  switch (fluxo.etapa) {
    case 'cliente': {
      if (ehPergunta(texto)) return null;
      const lista = await io.clientes();
      const achados = filtrarPorNomeDito(acharPessoas(texto, lista).achados, interpretarNomeDoCliente(texto));
      if (achados.length === 1) { d.clienteId = achados[0].id; d.clienteNome = achados[0].nome; return proxima(fluxo, io, hoje); }
      if (achados.length > 1) {
        return { fluxo, mensagem: { de: 'bot', texto: 'Há mais de um cliente com esse nome. Qual deles?', sugestoes: [...achados.slice(0, MAX_CHIPS).map((c) => chip(c.nome)), CANCELAR_CHIP] } };
      }
      return { fluxo, mensagem: { de: 'bot', texto: 'Não achei esse cliente. Diga o nome como está no cadastro.', nota: 'Se ele ainda não é cliente, diga "cancelar" e depois "cadastrar um cliente".', sugestoes: [CANCELAR_CHIP] } };
    }
    case 'aparelho': {
      if (ehPergunta(texto)) return null;
      if (DEPOIS.test(t)) { d.aparelhoId = ''; d.aparelhoRotulo = ''; d.tipoId = ''; return proxima(fluxo, io, hoje); }
      const ap = await io.aparelhos(d.clienteId);
      const a = achar(texto, ap);
      if (a.length === 1) { d.aparelhoId = a[0].id; d.aparelhoRotulo = a[0].rotulo; d.equipamento = a[0].equipamento || ''; d.tipoId = undefined; return proxima(fluxo, io, hoje); }
      return repetir(a.length > 1 ? 'Mais de um aparelho combina. Toque em um deles.' : 'Não entendi qual aparelho. Toque em um deles.');
    }
    case 'servico': {
      if (ehPergunta(texto)) return null;
      if (DEPOIS.test(t)) { d.tipoId = ''; d.tipoNome = ''; return proxima(fluxo, io, hoje); }
      const tipos = (await io.tipos(d.aparelhoId, d.equipamento)).map((x) => ({ ...x, rotulo: x.nome }));
      const s = achar(texto, tipos);
      if (s.length === 1) { d.tipoId = s[0].id; d.tipoNome = s[0].nome; d.duracaoMin = s[0].duracaoMin || 60; return proxima(fluxo, io, hoje); }
      return repetir(s.length > 1 ? 'Mais de um serviço combina. Toque em um deles.' : 'Não entendi qual serviço. Toque em um deles.');
    }
    case 'data': {
      const data = interpretarData(texto, hoje);
      if (!data) { if (ehPergunta(texto)) return null; return repetir('Não entendi o dia. Diga, por exemplo, "amanhã", "sexta" ou "15/01".'); }
      d.data = data; d.hora = ''; d.tecnicoUid = undefined; d.tecnicoNome = '';
      const hora = interpretarHora(texto); if (hora) d.hora = hora;
      return proxima(fluxo, io, hoje);
    }
    case 'hora': {
      const hora = interpretarHora(texto);
      if (hora) { d.hora = hora; d.tecnicoUid = undefined; d.tecnicoNome = ''; return proxima(fluxo, io, hoje); }
      const parte = periodoDoDia(texto);
      if (parte) {
        const livres = (await io.livres(d.data, d.duracaoMin || 60)).filter((l) => { const h = Number(l.hora.slice(0, 2)); return parte === 'manha' ? h < 12 : parte === 'tarde' ? h >= 12 && h < 18 : h >= 18; });
        if (!livres.length) return repetir(`Não há horário livre de ${parte === 'manha' ? 'manhã' : parte} nesse dia.`);
        return { fluxo, mensagem: { de: 'bot', texto: 'Livres nesse período:', sugestoes: [...livres.slice(0, MAX_CHIPS).map((l) => chip(l.hora)), CANCELAR_CHIP] } };
      }
      if (ehPergunta(texto)) return null;
      return repetir('Não entendi o horário. Diga, por exemplo, "14h" ou toque em um horário.');
    }
    case 'tecnico': {
      if (ehPergunta(texto)) return null;
      const livres = await io.livres(d.data, d.duracaoMin || 60);
      const slot = livres.find((l) => l.hora === d.hora);
      if (QUALQUER.test(t)) { d.tecnicoUid = ''; d.tecnicoNome = ''; return proxima(fluxo, io, hoje); }
      const r = acharPessoas(texto, (slot?.tecnicos || []).map((x) => ({ id: x.uid, nome: x.nome })));
      if (r.achados.length === 1) { d.tecnicoUid = r.achados[0].id; d.tecnicoNome = r.achados[0].nome; return proxima(fluxo, io, hoje); }
      return repetir(r.achados.length > 1 ? 'Mais de um técnico combina. Diga o nome completo.' : 'Não achei esse técnico entre os livres. Toque em um deles.');
    }
    case 'confirmar': {
      if (/\bmudar (o )?(dia|data)\b|\boutro dia\b/.test(t)) { d.data = ''; d.hora = ''; d.tecnicoUid = undefined; d.tecnicoNome = ''; return proxima(fluxo, io, hoje); }
      if (/\bmudar (o )?(horario|hora)\b|\boutro horario\b/.test(t)) { d.hora = ''; d.tecnicoUid = undefined; d.tecnicoNome = ''; return proxima(fluxo, io, hoje); }
      if (/\bmudar (o )?tecnico\b|\boutro tecnico\b/.test(t)) { d.tecnicoUid = undefined; d.tecnicoNome = ''; return proxima(fluxo, io, hoje); }
      if (/\b(mudar|trocar) (o )?cliente\b/.test(t)) { Object.keys(d).forEach((k) => delete d[k]); return proxima(fluxo, io, hoje); }
      if (SIM.test(t)) {
        return {
          fluxo: null,
          mensagem: { de: 'bot', texto: 'Abrindo a tela Agendar com tudo preenchido. Confira e toque em **Agendar** para salvar.' },
          abrir: destinoDoAgendamento(d),
        };
      }
      if (NAO.test(t)) return { fluxo, mensagem: { de: 'bot', texto: 'O que você quer mudar?', sugestoes: [chip('O dia', 'mudar o dia'), chip('O horário', 'mudar o horário'), chip('O técnico', 'mudar o técnico'), chip('O cliente', 'mudar o cliente'), CANCELAR_CHIP] } };
      return null;
    }
    default: return null;
  }
}
