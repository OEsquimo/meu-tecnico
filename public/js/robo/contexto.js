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

/** Telas com formulário: nelas o robô mostra o balão de ajuda uma vez por sessão. */
export const ROTAS_COM_FORMULARIO = ['/agendar', '/horarios', '/h/:codigo', '/cliente/novo', '/cliente/:id/editar', '/concluir/:id'];

// Mensagens de abertura guiadas (o que o usuário precisa fazer nesta tela).
// Os nomes de campos são os da tela real; mudou a tela, revise aqui (docs/TECNICO-BOT.md).
const ABERTURAS = {
  '/agendar': { titulo: 'Vamos agendar um serviço 👋', pede: ['**Cliente**', '**Aparelho** e **serviço** (opcional)', '**Dia** e **horário**', '**Técnico** (aparecem os livres)'], fim: 'Se faltar algo, o app avisa junto do item.' },
  '/horarios': { titulo: 'Vou ajudar no seu pedido 👋', pede: ['O que você precisa (**agendar um serviço** ou **orçamento**)', '**Aparelho** e **serviço**', '**Dia** e **horário**', '**Nome**, **WhatsApp** e **endereço**'], fim: 'Antes de enviar, você confere tudo. Não precisa escolher técnico.' },
  '/h/:codigo': 'mesma:/horarios',
  '/cliente/novo': { titulo: 'Vamos cadastrar um cliente 👋', pede: ['**Dados do cliente** (nome e WhatsApp)', '**Endereço**'], fim: 'Dá para usar **Buscar** (CEP) ou **Pegar minha localização**.' },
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
