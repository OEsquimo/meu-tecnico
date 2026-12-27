// =============================================================================
// FERRAMENTAS — a lista de ferramentas do app e quem pode usar cada uma
// =============================================================================
// Para criar uma ferramenta nova (ex.: calculadora de BTU):
//   1. crie a tela dela em telas/ e a rota em nucleo/rotas.js;
//   2. acrescente UMA linha em FERRAMENTAS abaixo, dizendo quem pode usar (campo "acesso").
// A tela "Ferramentas" e o quadrado do Início se ajustam sozinhos: o técnico só vê as ferramentas
// liberadas para ele, e o quadrado "Ferramentas" some se não houver nenhuma para o papel dele.
// (A segurança de verdade das telas está nas rotas e no servidor; isto só decide o que mostrar.)
// =============================================================================

import { acessoPermitido } from './permissoes.js';

/**
 * Campos: id, titulo, sub (uma linha explicando), icone (nome de nucleo/icones.js),
 * href (endereço da tela) e acesso: 'admin' (só administrador) | 'membro' (administrador e técnico).
 */
export const FERRAMENTAS = [
  {
    id: 'horarios',
    titulo: 'Enviar horários ao cliente',
    sub: 'Mande um link pelo WhatsApp para o cliente escolher dia e horário.',
    icone: 'whatsapp',
    href: '#/ferramentas/horarios',
    acesso: 'admin',
  },
  {
    id: 'orcamento',
    titulo: 'Orçamento',
    sub: 'Monte um orçamento organizado e envie pelo WhatsApp ou em PDF.',
    icone: 'dinheiro',
    href: '#/ferramentas/orcamento',
    acesso: 'admin',
  },
  {
    id: 'btu',
    titulo: 'Calculadora de BTUs',
    sub: 'Qual ar-condicionado serve para o ambiente.',
    icone: 'floco',
    href: '#/ferramentas/btu',
    acesso: 'membro',
  },
  {
    id: 'superaquecimento',
    titulo: 'Superaquecimento e sub-resfriamento',
    sub: 'Calcule a partir da pressão e da temperatura do tubo.',
    icone: 'termometro',
    href: '#/ferramentas/superaquecimento',
    acesso: 'membro',
  },
  {
    id: 'ajuda-tecnica',
    titulo: 'Ajuda técnico',
    sub: 'Códigos de erro, sensores e testes de bancada, por marca.',
    icone: 'ferramenta',
    href: '#/ferramentas/ajuda',
    acesso: 'membro',
  },
  {
    id: 'conversor',
    titulo: 'Conversor de unidades',
    sub: 'Pressão, temperatura e capacidade.',
    icone: 'trocar',
    href: '#/ferramentas/conversor',
    acesso: 'membro',
  },
];

/** As ferramentas que o usuário atual pode abrir. */
export function ferramentasDoUsuario(s) {
  return FERRAMENTAS.filter((f) => acessoPermitido(f.acesso, s));
}
