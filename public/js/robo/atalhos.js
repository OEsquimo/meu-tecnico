// =============================================================================
// ATALHOS DO ROBÔ: "Tutorial desta página" e "Outras dúvidas" (Pacote 113)
// =============================================================================
// Puro (sem tela): entende o atalho e monta as mensagens a partir da biblioteca, do perfil e da rota atual.
// =============================================================================

import { normalizar, rotaCombina } from './busca.js';
import { BIBLIOTECA } from './biblioteca.js';
import { SUGESTOES, SEM_BOTAO_NA_TELA } from './sugestoes.js';

export const FRASE_TUTORIAL = 'Tutorial desta página';
export const FRASE_OUTRAS = 'Outras dúvidas';

/** { tipo: 'tutorial' } | { tipo: 'assuntos' } | { tipo: 'assunto', nome } | null */
export function interpretarAtalho(texto) {
  const t = normalizar(texto);
  if (/^(tutorial|me guie|me guia|me ensine|tutorial desta (pagina|tela)|tutorial da (pagina|tela)|ensine esta (pagina|tela)|como usar esta (pagina|tela))$/.test(t)) return { tipo: 'tutorial' };
  if (/^(outras duvidas|outros assuntos|assuntos|lista de assuntos|voltar aos assuntos)$/.test(t)) return { tipo: 'assuntos' };
  const m = t.match(/^assunto\s+(.+)$/);
  return m ? { tipo: 'assunto', nome: m[1] } : null;
}

const visiveis = (perfis, biblioteca) => biblioteca.filter((e) => e.perfis.some((p) => perfis.has(p)) && !(e.exclusivo && perfis.has('admin')));

/** Perguntas curtas de uma entrada (curadas em sugestoes.js; senão as 2 primeiras). */
export function perguntasDaEntrada(e) {
  if (SUGESTOES[e.id]) return SUGESTOES[e.id];
  return e.perguntas.slice(0, 2).map((p) => p.charAt(0).toUpperCase() + p.slice(1) + '?');
}

/** O tutorial da página: uma mensagem por funcionalidade que existe nesta tela, para o perfil da pessoa. */
export function mensagensDoTutorial(rota, tituloDaTela, perfis, biblioteca = BIBLIOTECA) {
  const daRota = visiveis(perfis, biblioteca).filter((e) => rotaCombina(e.rotas || [], rota) && !SEM_BOTAO_NA_TELA.has(e.id));
  if (!daRota.length) return [{ de: 'bot', texto: 'Ainda não tenho um tutorial para esta página. Toque em **Outras dúvidas** para ver os assuntos do app.' }];
  const lista = [{ de: 'bot', titulo: `Tutorial · ${tituloDaTela || daRota[0].tela}`, texto: daRota.length > 1 ? `Nesta página você pode fazer ${daRota.length} coisas. Vou explicar uma de cada vez.` : 'Veja como usar esta página.' }];
  for (const e of daRota) lista.push({ de: 'bot', titulo: e.titulo, texto: e.resposta, passos: e.passos, nota: e.nota, tela: e.tela });
  return lista;
}

/** Assuntos do app (módulos da biblioteca) que o perfil pode ver. */
export function assuntosDoPerfil(perfis, biblioteca = BIBLIOTECA) {
  return [...new Set(visiveis(perfis, biblioteca).map((e) => e.modulo))];
}

export function mensagemDeAssuntos(perfis, biblioteca = BIBLIOTECA) {
  return { de: 'bot', titulo: 'Outras dúvidas', texto: 'Sobre qual assunto do app você quer saber?', sugestoes: assuntosDoPerfil(perfis, biblioteca).map((m) => ({ rotulo: m, frase: `assunto ${m}` })) };
}

export function mensagemDoAssunto(nome, perfis, biblioteca = BIBLIOTECA) {
  const alvo = assuntosDoPerfil(perfis, biblioteca).find((m) => normalizar(m) === nome || normalizar(m).startsWith(nome));
  if (!alvo) return mensagemDeAssuntos(perfis, biblioteca);
  const sugestoes = [];
  for (const e of visiveis(perfis, biblioteca).filter((x) => x.modulo === alvo)) for (const p of perguntasDaEntrada(e).slice(0, 2)) sugestoes.push({ rotulo: p, frase: p.replace(/\?$/, '') });
  sugestoes.push({ rotulo: 'Voltar aos assuntos', frase: 'outras dúvidas' });
  return { de: 'bot', titulo: alvo, texto: 'Toque na dúvida:', sugestoes };
}

/**
 * O botão de sugestão leva SEMPRE à resposta da entrada dele (sem depender da busca por palavras).
 * Devolve a entrada cuja lista de sugestões tem exatamente essa frase, preferindo a da tela atual.
 */
export function entradaDaSugestao(texto, rota, perfis, biblioteca = BIBLIOTECA) {
  const alvo = normalizar(texto);
  if (!alvo) return null;
  const candidatas = visiveis(perfis, biblioteca).filter((e) => perguntasDaEntrada(e).some((p) => normalizar(p) === alvo));
  return candidatas.find((e) => rotaCombina(e.rotas || [], rota)) || candidatas[0] || null;
}
