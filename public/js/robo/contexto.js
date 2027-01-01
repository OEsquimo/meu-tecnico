// =============================================================================
// CONTEXTO DO TÉCNICO BOT — em que tela o usuário está e o que o robô diz ao abrir
// =============================================================================
// Só LÊ o endereço atual (a rota) e o texto visível da tela; não muda nada no roteador.
// =============================================================================

import { resolverRota } from '../nucleo/rotas.js';
import { lerEndereco } from '../nucleo/roteador.js';

/** Rota atual: { padrao, titulo, caminho, consulta }. */
export function rotaAtual() {
  const { caminho, consulta } = lerEndereco();
  const { rota } = resolverRota(caminho);
  return { padrao: rota.padrao, titulo: rota.titulo || '', caminho, consulta };
}

/** Texto que está na tela agora (limitado), para o robô entender do que se trata. */
export function textoDaTela(raiz = document.getElementById('conteudo')) {
  return raiz ? String(raiz.innerText || '').slice(0, 1500) : '';
}

/** Todo o texto visível da tela (conteúdo, menus, rótulos de acessibilidade), sem o próprio robô — para conferir a ajuda com a tela. */
export function textoConferivel() {
  const partes = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('#robo-janela, #robo-botao, #robo-balao') || el.hidden || el.closest('[hidden]')) continue;
    const r = el.getAttribute('aria-label') || el.getAttribute('title');
    if (r) partes.push(r);
  }
  const conteudo = document.getElementById('conteudo');
  const menu = document.querySelector('nav');
  return [conteudo?.innerText || '', menu?.innerText || '', ...partes].join(' ');
}

/** Telas com formulário: nelas o robô mostra o balão de ajuda uma vez por sessão. */
/** Telas em que o robô preenche falando (Pacote 105). */
export const ROTAS_PREENCHIVEIS = ['/agendar', '/horarios', '/h/:codigo', '/cliente/novo', '/ferramentas/orcamento/novo', '/ferramentas/orcamento/:id'];
export const ROTAS_COM_FORMULARIO = ['/agendar', '/horarios', '/h/:codigo', '/cliente/novo', '/cliente/:id/editar', '/concluir/:id', '/ferramentas/orcamento/novo', '/ferramentas/orcamento/:id'];

// Mensagens de abertura guiadas (o que o usuário precisa fazer nesta tela).
// Os nomes de campos são os da tela real; mudou a tela, revise aqui (docs/TECNICO-BOT.md).
const ABERTURAS = {
  '/agendar': { titulo: 'Vamos agendar um serviço 👋', pede: ['**Cliente**', '**Aparelho** e **serviço** (opcional)', '**Dia** e **horário**', '**Técnico** (aparecem os livres)'], fim: 'Posso preencher falando: diga, por exemplo, **cliente Maria, amanhã às 14h, com o técnico João**. Aparelho e serviço você escolhe na tela. Nada é salvo até você tocar em **Agendar**.' },
  '/horarios': { titulo: 'Vou ajudar no seu pedido 👋', pede: ['O que você precisa (**agendar um serviço** ou **orçamento**)', '**Aparelho** e **serviço**', '**Dia** e **horário**', '**Nome**, **WhatsApp** e **endereço**'], fim: 'Posso preencher falando: diga, por exemplo, **quero agendar amanhã às 14h, meu nome é Ana, WhatsApp 81 98325 9341, moro na rua das Flores número 12, bairro Centro, cidade Recife, estado PE**. O que faltar eu pergunto. Antes de enviar, você confere tudo. Não precisa escolher técnico.' },
  '/h/:codigo': 'mesma:/horarios',
  '/cliente/novo': { titulo: 'Vamos cadastrar um cliente 👋', pede: ['**Dados do cliente** (nome e WhatsApp)', '**Endereço**'], fim: 'Posso preencher falando: diga, por exemplo, “novo cliente Maria Souza, WhatsApp 81 98325 9341, rua das Flores número 12, bairro Centro, cidade Recife, estado PE”. Nada é salvo até você tocar em **Cadastrar cliente**.' },
  '/ferramentas/orcamento/novo': { titulo: 'Vamos montar o orçamento 👋', pede: ['**Cliente**', '**Equipamento** e **serviços**', 'Desconto e condições (opcional)'], fim: 'Posso preencher falando: diga, por exemplo, “cliente Maria Souza, ar condicionado de 12 mil BTUs, limpeza e carga de gás, desconto de 50 reais, garantia de 90 dias”. Nada vai adiante até você tocar em **Ver prévia**.' },
  '/ferramentas/orcamento/:id': 'mesma:/ferramentas/orcamento/novo',
  '/concluir/:id': { titulo: 'Vamos concluir o serviço 👋', pede: ['O **valor pago**', 'Se precisar, **+ Adicionar cobrança**', 'Quando gerar retorno, em quantos meses o cliente volta'], fim: '**O que foi feito?** é opcional.' },
};

/**
 * Mensagem inicial da conversa: guia da tela (se houver) ou apresentação geral.
 * @returns {{ titulo, linhas: string[], fim?: string }}
 */
export function mensagemDeAbertura(padrao, tela) {
  let guia = ABERTURAS[padrao];
  if (typeof guia === 'string') guia = ABERTURAS[guia.replace('mesma:', '')];
  if (guia) return { titulo: `Olá! ${guia.titulo}`, intro: 'Me diga:', linhas: guia.pede, fim: guia.fim };
  const onde = tela ? `Você está em **${tela}**. ` : '';
  return { titulo: 'Olá! Eu sou o TÉCNICO BOT 👋', intro: `${onde}Posso explicar, passo a passo, como usar o Meu Técnico. Escreva sua pergunta ou toque em uma sugestão.`, linhas: [] };
}

/** Página atual com o registro aberto (se houver): { padrao, titulo, params, registro: { tipo, id } | null }. Usado pelo robô para saber "o que está na tela". */
export function paginaAtual() {
  const { caminho } = lerEndereco();
  const { rota, params } = resolverRota(caminho);
  const id = params?.id || params?.clienteId || params?.codigo || null;
  const tipos = [['/cliente/', 'cliente'], ['/servico/', 'servico'], ['/agendamento/', 'agendamento'], ['/ferramentas/orcamento/', 'orcamento'], ['/concluir/', 'servico'], ['/aparelho/', 'aparelho'], ['/equipe/', 'tecnico']];
  const tipo = id ? (tipos.find(([prefixo]) => rota.padrao.startsWith(prefixo)) || [null, null])[1] : null;
  return { padrao: rota.padrao, titulo: rota.titulo || '', params: params || {}, registro: tipo ? { tipo, id } : null };
}
