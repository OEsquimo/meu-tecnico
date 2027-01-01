// =============================================================================
// OPERAÇÕES — "concluir o serviço da Maria", "iniciar o serviço de hoje" (Pacote 110)
// =============================================================================
// O robô NÃO conclui nem inicia sozinho: acha o serviço certo (nos dados reais, respeitando o perfil) e abre a tela que já
// existe — Concluir serviço (/concluir/:id) ou o próprio Agendamento (/servico/:id, onde fica o botão Iniciar serviço).
// A pessoa confere lá e toca no botão da tela. Este arquivo é PURO (entende a frase e escolhe o serviço); ler os dados fica em dados.js.
// =============================================================================

import { normalizar } from './busca.js';
import { ehPergunta, interpretarData, interpretarHora, acharPessoas, filtrarPorNomeDito, interpretarNomeDoCliente } from './interpretar.js';

const SERVICO = '(?:servico|atendimento|visita|trabalho)';
const REFERE_ESTE = /\b(este|esse|esta|essa|atual|aqui|que estou vendo|que esta na tela)\b/;

/** { acao: 'concluir'|'iniciar', este: boolean } ou null. Perguntas ("como concluir um serviço?") ficam com a biblioteca. */
export function interpretarOperacao(texto) {
  if (!texto || ehPergunta(texto)) return null;
  const t = normalizar(texto);
  const concluir = new RegExp(`\\b(concluir|conclua|concluo|finalizar|finalize|terminar|termine|encerrar|encerre|dar baixa)\\b`).test(t) || new RegExp(`\\b(terminei|finalizei|conclui|encerrei)\\b`).test(t);
  const iniciar = /\b(iniciar|inicie|comecar|comece|inicio|vou comecar|cheguei)\b/.test(t);
  if (!concluir && !iniciar) return null;
  if (concluir && iniciar) return null;
  // precisa falar de serviço/atendimento ou de um cliente/hoje: evita "terminar a conversa", "iniciar sessão"
  const fala = new RegExp(`\\b${SERVICO}\\b`).test(t) || /\bcliente\b/.test(t) || /\b(da|do|de) [a-z]{3,}/.test(t) && /\b(hoje|ontem|agora)\b/.test(t);
  if (!fala) return null;
  return { acao: concluir ? 'concluir' : 'iniciar', este: REFERE_ESTE.test(t) };
}

/**
 * Escolhe o(s) serviço(s) certo(s) entre as linhas candidatas (já filtradas por perfil e por situação).
 * Devolve { tipo: 'um'|'varios'|'nenhum'|'perguntar', linhas, cliente? }.
 *  - cita cliente → só os dele; cita hora → só essa hora; cita dia → só esse dia
 *  - sem nada que identifique e mais de 6 candidatos → 'perguntar' (de qual cliente?)
 */
export function escolherAlvo(linhas, texto, hoje) {
  let lista = [...linhas];
  const clientes = [...new Map(lista.filter((l) => l.clienteId || l.clienteNome).map((l) => [l.clienteId || l.clienteNome, { id: l.clienteId || l.clienteNome, nome: l.clienteNome || '' }])).values()];
  const r = acharPessoas(texto, clientes);
  const achados = filtrarPorNomeDito(r.achados, interpretarNomeDoCliente(texto));
  let citou = false;
  if (achados.length > 0) { const ids = new Set(achados.map((a) => a.id)); lista = lista.filter((l) => ids.has(l.clienteId || l.clienteNome)); citou = true; }
  else {
    // a frase cita alguém ("da Carla", "cliente Carlos Souza") que não está entre os candidatos: não adivinha
    const dito = normalizar(texto).match(/\b(?:da|do|de|cliente)\s+([a-z]{3,})/);
    const nao = new Set(['hoje', 'ontem', 'amanha', 'agora', 'manha', 'tarde', 'noite', 'servico', 'atendimento', 'visita', 'este', 'esse', 'esta', 'essa', 'tela', 'dia', 'cliente']);
    if (dito && !nao.has(dito[1])) return { tipo: 'nenhum', linhas: [] };
    if (r.achados.length > 0) return { tipo: 'nenhum', linhas: [] };
  }
  const hora = interpretarHora(texto);
  if (hora) { lista = lista.filter((l) => l.dataAgendada instanceof Date && `${String(l.dataAgendada.getHours()).padStart(2, '0')}:${String(l.dataAgendada.getMinutes()).padStart(2, '0')}` === hora); citou = true; }
  const dia = interpretarData(texto, hoje);
  if (dia) { lista = lista.filter((l) => l.dataAgendada instanceof Date && dataISO(l.dataAgendada) === dia); citou = true; }
  lista.sort((a, b) => a.dataAgendada - b.dataAgendada);
  if (lista.length === 0) return { tipo: 'nenhum', linhas: [] };
  if (lista.length === 1) return { tipo: 'um', linhas: lista };
  if (!citou && lista.length > 6) return { tipo: 'perguntar', linhas: lista };
  return { tipo: 'varios', linhas: lista };
}

export function dataISO(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

/** Uma linha curta para o botão/lista: "14:00 Maria Souza · Limpeza". */
export function rotuloDoAlvo(l, hoje) {
  const d = l.dataAgendada;
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const dia = dataISO(d) === hoje ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} `;
  return [`${dia}${hora} ${l.clienteNome || ''}`.trim(), l.tipoServicoNome].filter(Boolean).join(' · ');
}

export const TEXTOS = {
  concluir: { titulo: 'Concluir serviço', botao: 'Abrir Concluir serviço', rota: (id) => `/concluir/${encodeURIComponent(id)}`, nota: 'Abro a tela Concluir. Lá você confere valor, pagamento e custo e toca em **Concluir serviço**. Nada foi concluído ainda.' },
  iniciar: { titulo: 'Iniciar serviço', botao: 'Abrir o serviço', rota: (id) => `/servico/${encodeURIComponent(id)}`, nota: 'Abro o serviço. Lá toque em **Iniciar serviço**. Nada foi iniciado ainda.' },
};
