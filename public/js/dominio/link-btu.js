// =============================================================================
// LINK DA CALCULADORA DE BTUs PARA O CLIENTE (Pacote 40)
// =============================================================================
// Funções puras (sem tela, sem banco), testadas em testes/unitarios/link-btu.test.mjs.
// O técnico/administrador manda um link; o cliente abre SEM login, calcula e, se quiser, envia o resultado de
// volta para a empresa pelo WhatsApp (com as medidas que digitou, para a empresa conferir na visita).
//   * link curto:     #/b/<código>   (o código guarda, no banco, o nome da empresa e o WhatsApp; vale 1 ano)
//   * link comprido:  #/btu?e=<empresa>&w=<whatsapp>   (usado se não der para gravar o código curto)
// =============================================================================

import { normalizarWhatsappBR } from './telefone.js';
import { formatarBtu, formatarMetros, TIPOS } from './btu.js';

export const TAMANHO_MAX_NOME = 60;

/** Nome da empresa limpo: sem caracteres de controle, espaços repetidos, no máximo 60 letras. */
export function limparNomeDaEmpresa(texto) {
  // eslint-disable-next-line no-control-regex
  return String(texto ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TAMANHO_MAX_NOME);
}

/** Parte depois de "#/btu?" (também é o que o link curto guarda no banco). */
export function consultaDoLinkBtu({ empresa = '', whatsapp = '' } = {}) {
  const p = new URLSearchParams();
  const nome = limparNomeDaEmpresa(empresa);
  if (nome) p.set('e', nome);
  const w = normalizarWhatsappBR(whatsapp);
  if (w) p.set('w', w);
  return p.toString();
}

/** Lê o link (comprido ou o texto guardado no link curto). Nunca confia no que veio: limpa e valida. */
export function lerLinkBtu(consulta) {
  const p = consulta instanceof URLSearchParams ? consulta : new URLSearchParams(String(consulta ?? ''));
  return {
    empresa: limparNomeDaEmpresa(p.get('e')),
    whatsapp: normalizarWhatsappBR(String(p.get('w') ?? '').replace(/\D/g, '')) || '',
  };
}

export function linkBtuComprido(base, dados) {
  const consulta = consultaDoLinkBtu(dados);
  return `${base}#/btu${consulta ? `?${consulta}` : ''}`;
}

export function linkCurtoDoBtu(base, codigo) {
  return `${base}#/b/${codigo}`;
}

/** Mensagem que o técnico manda ao cliente junto com o link. */
export function mensagemDoLinkBtu({ empresa = '', link, podeResponder = true }) {
  const quem = limparNomeDaEmpresa(empresa);
  return [
    `Olá! ${quem ? `Aqui é da ${quem}. ` : ''}Para saber qual ar-condicionado serve para o seu ambiente, use esta calculadora:`,
    link,
    `É só informar as medidas e responder as perguntas.${podeResponder ? ' No fim, você pode nos enviar o resultado pelo WhatsApp.' : ''}`,
  ].join('\n');
}

/**
 * Mensagem que o cliente manda para a empresa (Pacote 42): curta, com o essencial para conferir na visita.
 * `resumoConferido` = o que o cliente confirmou como fora do comum (ex.: "pé-direito de 4,0 m"); vazio se nada.
 */
export function mensagemParaAEmpresa({ nomeCliente = '', entrada, resultado, resumoConferido = '' }) {
  const nome = limparNomeDaEmpresa(nomeCliente);
  const tipo = TIPOS.find((t) => t.valor === entrada.tipo)?.rotulo || 'Ambiente';
  const pessoas = `${entrada.pessoas} pessoa${entrada.pessoas === 1 ? '' : 's'}`;
  const aparelhos = `${entrada.aparelhos} aparelho${entrada.aparelhos === 1 ? '' : 's'} ligado${entrada.aparelhos === 1 ? '' : 's'}`;
  const linhas = [
    `Olá! ${nome ? `Aqui é ${nome}. ` : ''}Usei a calculadora de BTUs de vocês.`,
    resultado.recomendado === null
      ? `❄️ ${tipo}, ${formatarMetros(entrada.area)} m²: é maior do que um aparelho comum atende e precisa de projeto.`
      : `❄️ ${tipo}, ${formatarMetros(entrada.area)} m²: preciso de um aparelho de ${formatarBtu(resultado.recomendado)} BTUs.`,
    `Medidas: ${formatarMetros(entrada.largura)} × ${formatarMetros(entrada.comprimento)} m, pé-direito ${formatarMetros(entrada.peDireito)} m. ${pessoas} e ${aparelhos}.`,
  ];
  if (resumoConferido) linhas.push(`Atenção: conferi os números fora do comum: ${resumoConferido}.`);
  linhas.push('Podem confirmar na visita?');
  return linhas.join('\n');
}
