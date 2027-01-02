// =============================================================================
// TUTORIAL GUIADO PASSO A PASSO (Pacote 114)
// =============================================================================
// Puro (sem tela): os passos de cada tela, a trilha "Primeiros passos" e a máquina de estados.
// O robô (robo.js) procura na tela o campo/botão de cada passo (`alvo`, texto visível), destaca e espera a pessoa
// tocar em Próximo ou mexer no próprio campo. Passo `opcional` só aparece se o alvo existir na tela agora.
// Nomes em **negrito** nos textos são nomes REAIS de botões/campos da tela (um teste confere).
// =============================================================================

import { normalizar } from './busca.js';

const T = ['tecnico'];
const A = ['admin'];

export const TUTORIAIS = {
  '/cliente/novo': {
    titulo: 'Cadastrar um cliente',
    passos: [
      { alvo: 'Nome', texto: 'Digite o **Nome** do cliente.' },
      { alvo: 'Telefone (WhatsApp)', texto: 'Digite o **Telefone (WhatsApp)** com DDD.' },
      { alvo: 'Endereço', texto: 'Agora o **Endereço**. Em **Como quer preencher?** escolha CEP, rua, localização ou digitar à mão.',
        // a ajuda acompanha o que a pessoa escolher em "Como quer preencher?" (valor do botão → texto e campo a destacar)
        modos: {
          cep: { alvo: 'CEP', texto: 'Você escolheu **Tenho o CEP**: digite o **CEP** e toque em **Buscar**. A rua e a cidade vêm sozinhas.' },
          rua: { alvo: 'Nome da rua', texto: 'Você escolheu **Procurar pela rua**: escolha o **Estado**, digite a **Cidade** e o **Nome da rua**, e toque em **Procurar**.' },
          gps: { alvo: 'Pegar minha localização', texto: 'Você escolheu **Usar minha localização**: toque em **Pegar minha localização** quando estiver na casa do cliente.' },
          manual: { alvo: 'Rua ou avenida', texto: 'Você escolheu **Digitar à mão**: preencha **Rua ou avenida**, **Número** e **Cidade**.' },
        } },
      { alvo: 'Cadastrar cliente', texto: 'Para salvar, toque em **Cadastrar cliente**.' },
    ],
  },
  '/agendar': {
    titulo: 'Agendar um serviço', perfis: A,
    passos: [
      { alvo: 'Cliente', texto: 'Escolha o **Cliente** na lista. Se ele ainda não existe, toque em **Cadastrar cliente novo**.' },
      { alvo: 'Quando', texto: 'Em **Quando**, escolha o dia no calendário e depois o horário.' },
      { alvo: '+ Observação', opcional: true, texto: 'Se precisar avisar algo, toque em **+ Observação**.' },
      { alvo: 'Agendar', texto: 'Para marcar, toque em **Agendar**. Na página do serviço você adiciona o aparelho e o serviço.' },
    ],
  },
  '/agenda': {
    titulo: 'Usar a Agenda',
    passos: [
      { alvo: 'Técnico', opcional: true, perfis: A, texto: 'Em **Técnico** você vê a agenda de cada pessoa da equipe.' },
      { alvo: null, texto: 'Toque num dia do calendário para ver os serviços dele. Toque num serviço para abrir a página dele.' },
      { alvo: 'Agendar hoje', opcional: true, perfis: A, texto: 'Para marcar um serviço, toque em **Agendar hoje**.' },
      { alvo: 'Ir até o cliente', opcional: true, perfis: T, texto: 'Toque em **Ir até o cliente** para abrir o mapa.' },
      { alvo: 'Concluir', opcional: true, perfis: T, texto: 'Quando terminar o serviço, toque em **Concluir**.' },
    ],
  },
  '/servico/:id': {
    titulo: 'A página do serviço',
    passos: [
      { alvo: 'Aparelhos e serviços', texto: 'Aqui ficam os aparelhos e serviços desta visita.' },
      { alvo: 'Adicionar aparelhos e serviços', opcional: true, texto: 'Para incluir outro, toque em **Adicionar aparelhos e serviços**.' },
      { alvo: 'WhatsApp', opcional: true, texto: 'O botão **WhatsApp** abre a conversa com o cliente.' },
      { alvo: 'Concluir serviço', opcional: true, texto: 'Quando terminar, toque em **Concluir serviço**.' },
    ],
  },
  '/concluir/:id': {
    titulo: 'Concluir o serviço',
    passos: [
      { alvo: '+ Adicionar cobrança', opcional: true, perfis: A, texto: 'Para cobrar algo a mais ou dar desconto, toque em **+ Adicionar cobrança**.' },
      { alvo: 'Valor pago', opcional: true, perfis: A, texto: 'Em **Valor pago** marque **Não pagou**, **Pagou tudo** ou **Outro valor**.' },
      { alvo: 'O cliente já pagou', opcional: true, perfis: T, texto: 'Só marque se o cliente já pagou.' },
      { alvo: 'Informar custo', opcional: true, texto: 'Se quiser registrar o que gastou, toque em **Informar custo**.' },
      { alvo: 'Horários do serviço', opcional: true, texto: 'Confira o **Início** e a **Conclusão** do serviço.' },
      { alvo: 'Concluir serviço', texto: 'Para finalizar, toque em **Concluir serviço**.' },
    ],
  },
  '/financeiro': {
    titulo: 'Entender o Financeiro', perfis: A,
    passos: [
      { alvo: 'Hoje', texto: 'Escolha o período: **Hoje**, **Semana**, **Mês** ou **Ano**.' },
      { alvo: null, texto: 'Os cartões mostram o **Recebido**, o que ainda está **A receber**, o **Custo** e o **Lucro** do período.' },
      { alvo: 'Concluídos sem valor', opcional: true, texto: 'Serviços concluídos sem valor ficam aqui. Toque em **Informar** para lançar.' },
    ],
  },
};

/** Trilha "Primeiros passos": telas na ordem de uso, por perfil. */
export const TRILHAS = {
  admin: ['/cliente/novo', '/agendar', '/agenda', '/financeiro'],
  tecnico: ['/agenda'],
};

export const FRASE_COMECAR = 'tutorial comecar';
export const FRASE_TRILHA = 'tutorial trilha';

const temPerfil = (item, perfis) => !item.perfis || item.perfis.some((p) => perfis.has(p));

/** Passos da tela para este perfil, ou null se a tela não tem tutorial guiado. */
export function passosDaTela(rota, perfis) {
  const t = TUTORIAIS[rota];
  if (!t || !temPerfil(t, perfis)) return null;
  const passos = t.passos.filter((p) => temPerfil(p, perfis));
  return passos.length ? { titulo: t.titulo, passos } : null;
}

export function trilhaDoPerfil(perfis) {
  const nome = perfis.has('admin') ? 'admin' : perfis.has('tecnico') ? 'tecnico' : null;
  return nome ? TRILHAS[nome].filter((r) => passosDaTela(r, perfis)) : [];
}

/** "tutorial proximo" etc. → { tipo } ou null. */
export function interpretarComando(texto) {
  const m = normalizar(texto).match(/^tutorial (proximo|anterior|repetir|sair|comecar|trilha|depois)$/);
  return m ? { tipo: m[1] } : null;
}

/** Estado inicial de uma tela (`trilha` = posição na trilha, ou -1 fora dela). */
export const iniciarTela = (rota, trilha = -1) => ({ rota, i: 0, trilha });

/** Mensagem do passo atual. `acharAlvo(alvo)` diz se o alvo existe na tela agora (para passos opcionais). */
/** O passo como aparece agora: se ele acompanha uma escolha da tela (`modos`), usa o texto e o alvo do modo escolhido. */
export function passoEfetivo(passo, modo) {
  return passo?.modos?.[modo] ? { ...passo, ...passo.modos[modo] } : passo;
}

export function mensagemDoPasso(estado, perfis, trilhaRotas = [], modo = null) {
  const d = passosDaTela(estado.rota, perfis);
  if (!d) return null;
  const p = passoEfetivo(d.passos[estado.i], modo);
  if (!p) return null;
  const ultimo = estado.i === d.passos.length - 1;
  const proxRota = estado.trilha >= 0 ? trilhaRotas[estado.trilha + 1] : null;
  const sugestoes = [];
  if (!ultimo) sugestoes.push({ rotulo: 'Próximo', frase: 'tutorial proximo' });
  else if (proxRota) sugestoes.push({ rotulo: `Próxima tela: ${TUTORIAIS[proxRota].titulo}`, frase: 'tutorial proximo' });
  else sugestoes.push({ rotulo: 'Terminei', frase: 'tutorial proximo' });
  if (estado.i > 0) sugestoes.push({ rotulo: 'Voltar', frase: 'tutorial anterior' });
  sugestoes.push({ rotulo: 'Sair do tutorial', frase: 'tutorial sair' });
  const passo = `Passo ${estado.i + 1} de ${d.passos.length}`;
  const local = estado.trilha >= 0 ? `Primeiros passos · tela ${estado.trilha + 1} de ${trilhaRotas.length} · ` : '';
  return { de: 'bot', tut: true, titulo: `${local}${d.titulo}`, texto: `${passo}. ${p.texto}`, sugestoes, passo: p, ultimo };
}

export const mensagemDeOferta = (rota, perfis) => {
  const d = passosDaTela(rota, perfis);
  return d ? { de: 'bot', tut: true, titulo: d.titulo, texto: 'Primeira vez nesta tela? Posso te guiar passo a passo.', sugestoes: [{ rotulo: 'Começar tutorial', frase: FRASE_COMECAR }, { rotulo: 'Agora não', frase: 'tutorial depois' }] } : null;
};

export const mensagemDaOfertaDaTrilha = () => ({ de: 'bot', tut: true, titulo: 'Primeiros passos', texto: 'Quer que eu te guie pelo app, tela por tela, do primeiro cliente até o financeiro?', sugestoes: [{ rotulo: 'Começar Primeiros passos', frase: FRASE_TRILHA }, { rotulo: 'Agora não', frase: 'tutorial depois' }] });
