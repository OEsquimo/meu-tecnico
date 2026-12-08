// =============================================================================
// PRESTADORES (Beta) — regras puras do perfil (Pacote 52)
// =============================================================================
// Um perfil por empresa (o administrador é o prestador). Sem fotos. Documento: prestadores/{empresaId}.
//   naRede           : false depois de "Sair da rede" (o documento fica, para guardar o histórico)
//   ativo            : o administrador liga/pausa o recebimento de indicações
//   pausadoPeloDono  : o dono do app pausa; o administrador não consegue desfazer
// Só aparece nas escolhas de indicação quem está na rede, ligado e não pausado pelo dono.
// =============================================================================

import { normalizarWhatsappBR } from './telefone.js';

export const MAXIMO_NOME = 60;
export const MAXIMO_SERVICOS = 10;
export const MAXIMO_NOME_SERVICO = 40;
export const MAXIMO_ATENDE = 120;
export const MAXIMO_SOBRE = 200;

const texto = (v) => String(v ?? '').trim();

/** Valida o formulário do perfil. Devolve { valido, erros, dados } como as outras validações. */
export function validarPerfil({ nome, servicos, atende, whatsapp, sobre, ativo }) {
  const erros = {};
  const n = texto(nome);
  if (n.length < 2) erros.nome = 'Digite o nome que aparece na rede.';
  else if (n.length > MAXIMO_NOME) erros.nome = `O nome está muito longo (máximo ${MAXIMO_NOME} letras).`;

  const lista = [...new Set((Array.isArray(servicos) ? servicos : servicos ? [servicos] : []).map(texto).filter(Boolean))];
  if (lista.length === 0) erros.servicos = 'Escolha ao menos um serviço que você faz.';
  else if (lista.length > MAXIMO_SERVICOS) erros.servicos = `Escolha no máximo ${MAXIMO_SERVICOS} serviços.`;
  else if (lista.some((s) => s.length > MAXIMO_NOME_SERVICO)) erros.servicos = 'Um dos nomes de serviço é longo demais.';

  const a = texto(atende);
  if (a.length < 2) erros.atende = 'Informe a cidade (e bairros, se quiser) que você atende.';
  else if (a.length > MAXIMO_ATENDE) erros.atende = `Texto muito longo (máximo ${MAXIMO_ATENDE} letras).`;

  let zap = '';
  if (!texto(whatsapp)) erros.whatsapp = 'Informe seu WhatsApp. É por ele que o dono fala com você.';
  else {
    zap = normalizarWhatsappBR(whatsapp);
    if (!zap) { erros.whatsapp = 'Número inválido. Digite com DDD, por exemplo (11) 91234-5678.'; zap = ''; }
  }

  const s = texto(sobre);
  if (s.length > MAXIMO_SOBRE) erros.sobre = `Máximo ${MAXIMO_SOBRE} letras (você digitou ${s.length}).`;

  return { valido: Object.keys(erros).length === 0, erros, dados: { nome: n, servicos: lista, atende: a, whatsapp: zap, sobre: s, ativo: ativo !== false && ativo !== 'pausado' } };
}

/**
 * Situação do perfil para as telas:
 *   'sem' (nunca criou) | 'saiu' (saiu da rede) | 'ligado' | 'pausado' (pelo administrador) | 'pausado-dono'
 */
export function situacaoDoPerfil(perfil) {
  if (!perfil) return 'sem';
  if (perfil.naRede === false) return 'saiu';
  if (perfil.pausadoPeloDono === true) return 'pausado-dono';
  if (perfil.ativo === false) return 'pausado';
  return 'ligado';
}

/** Recebe indicações? (aparece nas escolhas do dono) */
export const recebeIndicacoes = (perfil) => situacaoDoPerfil(perfil) === 'ligado';

export const ROTULOS_DA_SITUACAO = { ligado: 'Ligado', pausado: 'Pausado', 'pausado-dono': 'Pausado pelo dono', saiu: 'Saiu da rede', sem: '' };
export const TONS_DA_SITUACAO = { ligado: 'verde', pausado: 'amarelo', 'pausado-dono': 'vermelho', saiu: '', sem: '' };

/** Filtro da lista do dono: 'todos' | 'ligados' | 'pausados' (já sem quem saiu da rede) e busca por nome/cidade. */
export function filtrarPrestadores(lista, { filtro = 'todos', busca = '' } = {}) {
  const q = texto(busca).toLowerCase();
  return lista
    .filter((p) => p.naRede !== false)
    .filter((p) => (filtro === 'ligados' ? recebeIndicacoes(p) : filtro === 'pausados' ? !recebeIndicacoes(p) : true))
    .filter((p) => !q || `${p.nome} ${p.empresaNome} ${p.atende}`.toLowerCase().includes(q))
    .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
}
