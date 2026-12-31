// =============================================================================
// NAVEGAÇÃO — o robô leva a pessoa até a tela certa (Pacote 107)
// =============================================================================
// Funções puras: entendem "quero cadastrar um cliente", "abrir a agenda" etc. e dizem QUAL tela abrir. Só usa rotas reais do app
// (o teste confere). Quem abre a tela e preenche é o robo.js. Perguntas ("como cadastrar...?") continuam indo para a biblioteca.
// =============================================================================

import { normalizar } from './busca.js';
import { ehPergunta } from './interpretar.js';

/** Telas que o robô sabe abrir. `acesso`: quem pode (perfil do robô). `preenche`: a tela entende frases (preenchimento falando). */
export const DESTINOS = [
  { id: 'cliente-novo', rota: '/cliente/novo', rotulo: 'Novo cliente', botao: 'Cadastrar cliente', acesso: 'tecnico', preenche: true },
  { id: 'agendar', rota: '/agendar', rotulo: 'Agendar serviço', botao: 'Agendar', acesso: 'admin', preenche: true },
  { id: 'orcamento-novo', rota: '/ferramentas/orcamento/novo', rotulo: 'Novo orçamento', botao: 'Ver prévia', acesso: 'admin', preenche: true },
  { id: 'agenda', rota: '/agenda', rotulo: 'Agenda', acesso: 'tecnico', preenche: false },
  { id: 'servicos', rota: '/servicos', rotulo: 'Serviços', acesso: 'admin', preenche: false },
  { id: 'clientes', rota: '/clientes', rotulo: 'Clientes', acesso: 'tecnico', preenche: false },
  { id: 'financeiro', rota: '/financeiro', rotulo: 'Financeiro', acesso: 'admin', preenche: false },
  { id: 'inicio', rota: '/', rotulo: 'Início', acesso: 'tecnico', preenche: false },
  { id: 'ferramentas', rota: '/ferramentas', rotulo: 'Ferramentas', acesso: 'tecnico', preenche: false },
];

const VERBO_DE_IR = /\b(abrir|abra|abre|ir para|ir pra|ir na|ir no|va para|va pra|vai para|me leve|leve me|levar|mostrar|mostre|me mostre|ver|quero ver|acessar|acesse|entrar)\b/;

/** Qual tela a frase pede? (ou null). Não decide se o perfil pode: use `podeAbrir`. */
export function interpretarDestino(texto) {
  if (!texto || ehPergunta(texto)) return null;
  const t = ` ${normalizar(texto)} `;
  if (/\b(novo cliente|cliente novo|cadastrar (?:o |um |uma )?(?:novo |nova )?cliente|cadastro de cliente|adicionar (?:um |o )?cliente|incluir (?:um |o )?cliente)\b/.test(t)) return DESTINOS.find((d) => d.id === 'cliente-novo');
  if (/\b(orcamento|orcar)\b/.test(t) && !/\b(ver|mostre|mostrar|lista|listar|meus orcamentos)\b/.test(t)) return DESTINOS.find((d) => d.id === 'orcamento-novo');
  if (/\b(agendar|marcar (?:um |o )?(?:servico|atendimento|visita)|(?:fazer|criar|novo|quero|preciso de) (?:um |o )?agendamento|agendamento para)\b/.test(t)) return DESTINOS.find((d) => d.id === 'agendar');
  if (VERBO_DE_IR.test(t)) {
    if (/\b(a |na |no |minha |meu )?agenda\b/.test(t)) return DESTINOS.find((d) => d.id === 'agenda');
    if (/\bservicos\b/.test(t)) return DESTINOS.find((d) => d.id === 'servicos');
    if (/\bclientes\b/.test(t)) return DESTINOS.find((d) => d.id === 'clientes');
    if (/\bfinanceiro\b|\bfinancas\b/.test(t)) return DESTINOS.find((d) => d.id === 'financeiro');
    if (/\b(inicio|tela inicial|pagina inicial)\b/.test(t)) return DESTINOS.find((d) => d.id === 'inicio');
    if (/\bferramentas\b/.test(t)) return DESTINOS.find((d) => d.id === 'ferramentas');
  }
  return null;
}

/** O perfil (Set de 'visitante'|'tecnico'|'admin'|'dono') pode abrir este destino? Visitante nunca. */
export function podeAbrir(destino, perfis) {
  if (!destino || !perfis || perfis.has('visitante')) return false;
  if (destino.acesso === 'admin') return perfis.has('admin');
  return perfis.has('tecnico') || perfis.has('admin') || perfis.has('dono');
}

/** Mensagem do robô com o botão "Abrir …". `frase` só é guardada se a tela entende frases e a frase tem mais que o pedido de abrir. */
export function mensagemDeNavegacao(destino, frase) {
  const m = { de: 'bot', abrir: { rota: destino.rota, rotulo: `Abrir ${destino.rotulo}`, frase: destino.preenche ? frase : '', preenche: destino.preenche } };
  m.texto = destino.preenche
    ? `Claro! Vou abrir **${destino.rotulo}** e já preencher o que você disse. Você confere e toca em **${destino.botao}**.`
    : `Claro! Toque no botão para abrir **${destino.rotulo}**.`;
  return m;
}
