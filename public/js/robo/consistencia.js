// =============================================================================
// CONFERÊNCIA DA AJUDA COM A TELA — alerta de inconsistência (Pacote 112)
// =============================================================================
// Quando o robô responde sobre a tela em que a pessoa está, ele confere se os botões/telas que a resposta cita em **negrito**
// aparecem mesmo nessa tela. Se algum não aparece, avisa o ADMINISTRADOR ("a ajuda pode estar desatualizada") e registra no console.
// Isso pega o caso em que a tela mudou e a biblioteca ficou para trás. Só confere `resposta` (não os passos, que falam de outras telas).
// Para não atrapalhar com falso alarme: só entradas de UMA rota e só quando metade ou mais dos nomes citados não aparece.
// Parte pura: o texto da tela vem de quem chama.
// =============================================================================

import { normalizar } from './busca.js';

/** Nomes em **negrito** da resposta (sem repetir). */
export function nomesCitados(texto) {
  return [...new Set([...String(texto || '').matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1].trim()).filter(Boolean))];
}

/** Os nomes citados pela entrada que NÃO aparecem no texto da tela. Só confere entradas feitas para a rota atual. */
export function nomesAusentes(entrada, rotaAtual, textoDaTela) {
  // Só entradas feitas para UMA rota (as que cobrem lista + ficha citam botões de telas diferentes).
  if (!entrada || !Array.isArray(entrada.rotas) || entrada.rotas.length !== 1 || entrada.rotas[0] !== rotaAtual) return [];
  const tela = normalizar(textoDaTela);
  if (!tela) return []; // tela ainda carregando: não alerta
  const citados = nomesCitados(entrada.resposta);
  const ausentes = citados.filter((n) => !tela.includes(normalizar(n)));
  // Botão que só aparece em certos casos é normal: só alerta quando metade ou mais dos nomes citados sumiu.
  return ausentes.length > 0 && ausentes.length * 2 >= citados.length ? ausentes : [];
}

export function textoDoAlerta(ausentes) {
  const lista = ausentes.map((n) => `“${n}”`).join(', ');
  return `Aviso ao administrador: a ajuda cita ${lista} e não achei ${ausentes.length > 1 ? 'esses nomes' : 'esse nome'} nesta tela agora. Pode ser que a tela tenha mudado e a ajuda esteja desatualizada (ou o botão só aparece em certos casos).`;
}
