// =============================================================================
// CALCULADORA DE BTUs — estimativa simplificada de qual ar-condicionado serve para um ambiente
// =============================================================================
// ATENÇÃO: é uma REGRA PRÁTICA de mercado, não o cálculo de carga térmica da NBR 16401.
//   * base: 600 BTU/h por m² (loja: 700) — referência popular (600 a 800);
//   * ajuste de sol de ±10% e +600 por pessoa acima de 2 e +4.000 para cozinha — referências populares;
//   * pé-direito, o que fica acima, janelas e paredes externas: fatores PROPOSTOS (sem consenso nas fontes);
//     todos ficam na tabela abaixo e aparecem na tela "Como calculamos". Para calibrar, mude só os números aqui.
// Funções puras (sem tela, sem rede). Tudo calculado em BTU/h inteiros.
//
// Contra dado falso ou absurdo (o app não consegue saber a medida real, mas barra o impossível):
//   * `erros`  — valor impossível (letra, zero, fora do limite, mais gente do que cabe): NÃO calcula;
//   * `avisos` — possível, mas incomum: só calcula se quem usa confirmar "Conferi as medidas e os números",
//                e o resultado registra quem confirmou, quando e o quê.
//   * não existe campo "m²" livre: a área sai de largura × comprimento.
// =============================================================================

export const TIPOS = [
  { valor: 'quarto', rotulo: 'Quarto', porM2: 600 },
  { valor: 'sala', rotulo: 'Sala', porM2: 600 },
  { valor: 'escritorio', rotulo: 'Escritório', porM2: 600 },
  { valor: 'cozinha', rotulo: 'Cozinha', porM2: 600, extra: 4000 },
  { valor: 'loja', rotulo: 'Loja', porM2: 700 },
];

export const SOLS = [
  { valor: 'sombra', rotulo: 'Sombra', fator: 0.9 },
  { valor: 'manha', rotulo: 'Manhã', fator: 1.0 },
  { valor: 'tarde', rotulo: 'Tarde', fator: 1.1 },
  { valor: 'dia-todo', rotulo: 'O dia todo', fator: 1.15 },
];

export const ACIMAS = [
  { valor: 'outro-andar', rotulo: 'Outro andar', fator: 1.0 },
  { valor: 'laje', rotulo: 'Laje exposta', fator: 1.1 },
  { valor: 'telhado-forro', rotulo: 'Telhado c/ forro', fator: 1.1 },
  { valor: 'telhado-sem-forro', rotulo: 'Telhado sem forro', fator: 1.2 },
];

export const JANELAS = [
  { valor: 'pequenas', rotulo: 'Pequenas', fator: 1.0 },
  { valor: 'grandes-cortina', rotulo: 'Grandes com cortina', fator: 1.05 },
  { valor: 'grandes-sem-protecao', rotulo: 'Grandes sem proteção', fator: 1.1 },
];

export const PAREDES = [
  { valor: '1', rotulo: '1', fator: 1.0 },
  { valor: '2', rotulo: '2 ou mais', fator: 1.05 },
];

/** Pé-direito: até X metros, multiplica por `fator`. */
export const FAIXAS_PE_DIREITO = [
  { ate: 2.7, fator: 1.0, texto: 'até 2,7 m' },
  { ate: 3.0, fator: 1.05, texto: 'até 3,0 m' },
  { ate: 3.5, fator: 1.15, texto: 'até 3,5 m' },
  { ate: Infinity, fator: 1.25, texto: 'acima de 3,5 m' },
];

export const BTU_POR_PESSOA_EXTRA = 600;
export const PESSOAS_JA_CONTADAS = 2;
export const BTU_POR_APARELHO = 600;

/** Capacidades comerciais (BTU/h), da menor para a maior. */
export const CAPACIDADES = [7500, 9000, 12000, 18000, 24000, 30000, 36000, 48000, 60000];
export const MAXIMO_RECOMENDAVEL = CAPACIDADES[CAPACIDADES.length - 1];

/** Folga mínima para não dizer que está "no limite". */
export const FOLGA_MINIMA = 0.05;

export const LIMITES = {
  lado: { min: 1.5, max: 30 },
  peDireito: { min: 2.2, max: 6, aviso: 3.5 },
  areaMax: 200,
  areaAviso: 60,
  /** 1 pessoa a cada 1,5 m² é o máximo possível; abaixo de 2 m² por pessoa é incomum. */
  m2PorPessoaMin: 1.5,
  m2PorPessoaAviso: 2,
  pessoasMax: 99,
  aparelhosMax: 20,
  aparelhosAviso: 5,
  /** BTU por m² fora dessa faixa, no resultado, pede para conferir os números. */
  btuPorM2Aviso: { min: 400, max: 1200 },
};

// -----------------------------------------------------------------------------
// Leitura segura do que foi digitado
// -----------------------------------------------------------------------------

/** "4,5", "4.5" ou "4" → número. Letras, negativo, vazio e mais de 2 casas → null. */
export function lerMedida(texto) {
  const t = String(texto ?? '').trim().replace(/\s+/g, '');
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** "4" → 4. Só inteiros de até 2 dígitos; "4,5", "-1", "abc" → null. */
export function lerQuantidade(texto) {
  const t = String(texto ?? '').trim();
  if (!/^\d{1,2}$/.test(t)) return null;
  return Number(t);
}

export function formatarMetros(n) {
  return Number(n).toFixed(1).replace('.', ',');
}

export function formatarBtu(n) {
  return `${Math.round(n)}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function achar(lista, valor) {
  return lista.find((o) => o.valor === valor) || null;
}

// -----------------------------------------------------------------------------
// Validação
// -----------------------------------------------------------------------------

/**
 * @param {object} v  valores do formulário (texto): { tipo, largura, comprimento, peDireito, sol, acima, janelas, paredes, pessoas, aparelhos }
 * @returns {{ erros: object, avisos: object, entrada: object|null }}  `entrada` só vem se não houver erros.
 */
export function validarEntradas(v = {}) {
  const erros = {};
  const avisos = {};

  if (!achar(TIPOS, v.tipo)) erros.tipo = 'Escolha o tipo de ambiente.';
  if (!achar(SOLS, v.sol)) erros.sol = 'Escolha quando o sol bate.';
  if (!achar(ACIMAS, v.acima)) erros.acima = 'Escolha o que fica acima do teto.';
  if (!achar(JANELAS, v.janelas)) erros.janelas = 'Escolha o tipo de janela.';
  if (!achar(PAREDES, v.paredes)) erros.paredes = 'Escolha quantas paredes são externas.';

  const { lado, peDireito } = LIMITES;
  const largura = lerMedida(v.largura);
  const comprimento = lerMedida(v.comprimento);
  const pd = lerMedida(v.peDireito);
  const textoLado = `Medida impossível. Use de ${formatarMetros(lado.min)} a ${lado.max} m.`;
  if (String(v.largura ?? '').trim() === '') erros.largura = 'Informe a largura em metros.';
  else if (largura === null || largura < lado.min || largura > lado.max) erros.largura = textoLado;
  if (String(v.comprimento ?? '').trim() === '') erros.comprimento = 'Informe o comprimento em metros.';
  else if (comprimento === null || comprimento < lado.min || comprimento > lado.max) erros.comprimento = textoLado;
  if (String(v.peDireito ?? '').trim() === '') erros.peDireito = 'Informe o pé-direito em metros.';
  else if (pd === null || pd < peDireito.min || pd > peDireito.max) erros.peDireito = `Pé-direito deve ficar entre ${formatarMetros(peDireito.min)} e ${formatarMetros(peDireito.max)} m.`;
  else if (pd > peDireito.aviso) avisos.peDireito = `Pé-direito de ${formatarMetros(pd)} m é alto. Confira.`;

  const area = largura !== null && comprimento !== null && !erros.largura && !erros.comprimento
    ? Math.round(largura * comprimento * 100) / 100
    : null;
  if (area !== null) {
    if (area > LIMITES.areaMax) erros.comprimento = `Mais de ${LIMITES.areaMax} m² precisa de projeto de carga térmica. Confira as medidas.`;
    else if (area > LIMITES.areaAviso) avisos.comprimento = `Área de ${formatarMetros(area)} m² é grande. Confira.`;
  }

  const pessoas = lerQuantidade(v.pessoas);
  if (String(v.pessoas ?? '').trim() === '') erros.pessoas = 'Informe quantas pessoas.';
  else if (pessoas === null || pessoas < 1 || pessoas > LIMITES.pessoasMax) erros.pessoas = 'Use um número inteiro de 1 a 99.';
  else if (area !== null) {
    const cabem = Math.max(1, Math.floor(area / LIMITES.m2PorPessoaMin));
    if (pessoas > cabem) erros.pessoas = `Cabem no máximo ${cabem} pessoas em ${formatarMetros(area)} m² (1 a cada ${formatarMetros(LIMITES.m2PorPessoaMin)} m²).`;
    else if (area / pessoas < LIMITES.m2PorPessoaAviso) avisos.pessoas = `Muita gente para ${formatarMetros(area)} m² (1 pessoa a cada ${formatarMetros(area / pessoas)} m²). Confira.`;
  }

  const aparelhos = lerQuantidade(v.aparelhos);
  if (String(v.aparelhos ?? '').trim() === '') erros.aparelhos = 'Informe quantos aparelhos (0 se nenhum).';
  else if (aparelhos === null || aparelhos > LIMITES.aparelhosMax) erros.aparelhos = `Use um número inteiro de 0 a ${LIMITES.aparelhosMax}.`;
  else if (aparelhos > LIMITES.aparelhosAviso) avisos.aparelhos = `${aparelhos} aparelhos é muito. Confira.`;

  if (Object.keys(erros).length > 0) return { erros, avisos, entrada: null };

  const entrada = {
    tipo: v.tipo, sol: v.sol, acima: v.acima, janelas: v.janelas, paredes: v.paredes,
    largura, comprimento, area, peDireito: pd, pessoas, aparelhos,
  };

  // Resultado fora do normal por m² (ex.: sala pequena lotada): pede conferência também.
  const r = calcular(entrada);
  const porM2 = r.total / area;
  if (porM2 < LIMITES.btuPorM2Aviso.min || porM2 > LIMITES.btuPorM2Aviso.max) {
    avisos.geral = `O resultado dá ${formatarBtu(porM2)} BTU/h por m², fora do comum (${LIMITES.btuPorM2Aviso.min} a ${LIMITES.btuPorM2Aviso.max}). Confira os números.`;
  }
  return { erros: {}, avisos, entrada };
}

/** Texto curto do que o usuário confirmou ("12 pessoas e 8 aparelhos"), para o registro no resultado. */
export function descreverAvisos(avisos, entrada) {
  const partes = [];
  if (avisos.comprimento) partes.push(`área de ${formatarMetros(entrada.area)} m²`);
  if (avisos.peDireito) partes.push(`pé-direito de ${formatarMetros(entrada.peDireito)} m`);
  if (avisos.pessoas) partes.push(`${entrada.pessoas} pessoas`);
  if (avisos.aparelhos) partes.push(`${entrada.aparelhos} aparelhos`);
  if (avisos.geral) partes.push('o resultado por m²');
  if (partes.length <= 1) return partes[0] || '';
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

// -----------------------------------------------------------------------------
// Cálculo
// -----------------------------------------------------------------------------

export function fatorPeDireito(pd) {
  return FAIXAS_PE_DIREITO.find((f) => pd <= f.ate);
}

/** Capacidade comercial mais próxima que cobre `total`; null se passar do maior split. */
export function capacidadeRecomendada(total) {
  return CAPACIDADES.find((c) => total <= c) ?? null;
}

/**
 * @param entrada  saída de validarEntradas().entrada (números já lidos)
 * @returns { area, base, linhas[], fatorTotal, subtotal, pessoasBtu, aparelhosBtu, total,
 *            recomendado, folga, folgaPct, noLimite, acimaDoAlcance }
 */
export function calcular(entrada) {
  const tipo = achar(TIPOS, entrada.tipo);
  const sol = achar(SOLS, entrada.sol);
  const acima = achar(ACIMAS, entrada.acima);
  const janelas = achar(JANELAS, entrada.janelas);
  const paredes = achar(PAREDES, entrada.paredes);
  const faixaPd = fatorPeDireito(entrada.peDireito);

  const area = entrada.area;
  const baseM2 = Math.round(area * tipo.porM2);
  const base = baseM2 + (tipo.extra || 0);
  const fatores = [
    { id: 'peDireito', texto: `Pé-direito ${formatarMetros(entrada.peDireito)} m`, fator: faixaPd.fator },
    { id: 'sol', texto: `Sol: ${sol.rotulo.toLowerCase()}`, fator: sol.fator },
    { id: 'acima', texto: `Acima do teto: ${acima.rotulo.toLowerCase()}`, fator: acima.fator },
    { id: 'janelas', texto: `Janelas: ${janelas.rotulo.toLowerCase()}`, fator: janelas.fator },
    { id: 'paredes', texto: `Paredes externas: ${paredes.rotulo}`, fator: paredes.fator },
  ];
  const fatorTotal = fatores.reduce((t, f) => t * f.fator, 1);
  const subtotal = Math.round(base * fatorTotal);
  const pessoasExtras = Math.max(0, entrada.pessoas - PESSOAS_JA_CONTADAS);
  const pessoasBtu = pessoasExtras * BTU_POR_PESSOA_EXTRA;
  const aparelhosBtu = entrada.aparelhos * BTU_POR_APARELHO;
  const total = subtotal + pessoasBtu + aparelhosBtu;

  const recomendado = capacidadeRecomendada(total);
  const folga = recomendado === null ? null : recomendado - total;
  const folgaPct = recomendado === null ? null : folga / total;
  return {
    area, tipo: tipo.rotulo, baseM2, base, extraCozinha: tipo.extra || 0, porM2: tipo.porM2,
    fatores, fatorTotal, subtotal, pessoasExtras, pessoasBtu, aparelhosBtu, total,
    recomendado, folga, folgaPct,
    noLimite: recomendado !== null && folgaPct < FOLGA_MINIMA,
    acimaDoAlcance: recomendado === null,
  };
}

/** Texto para compartilhar (WhatsApp). */
export function mensagemDoResultado(entrada, r, { confirmou = '' } = {}) {
  const linhas = [
    `Cálculo de BTUs — ${r.tipo}, ${formatarMetros(r.area)} m² (${formatarMetros(entrada.largura)} × ${formatarMetros(entrada.comprimento)} m), pé-direito ${formatarMetros(entrada.peDireito)} m.`,
    `${entrada.pessoas} pessoa${entrada.pessoas === 1 ? '' : 's'} e ${entrada.aparelhos} aparelho${entrada.aparelhos === 1 ? '' : 's'} ligado${entrada.aparelhos === 1 ? '' : 's'}.`,
    `Necessário: cerca de ${formatarBtu(r.total)} BTU/h.`,
    r.recomendado === null
      ? 'Acima do que um split comum atende: precisa de projeto de carga térmica.'
      : `Aparelho recomendado: ${formatarBtu(r.recomendado)} BTU/h.`,
  ];
  if (r.noLimite) linhas.push('Atenção: a folga é pequena (menos de 5%); considere o próximo tamanho.');
  if (confirmou) linhas.push(confirmou);
  linhas.push('Estimativa simplificada. Não substitui o cálculo de carga térmica (NBR 16401) nem a visita técnica.');
  return linhas.join('\n');
}

/** Mensagem curta, sem termos técnicos, para o técnico mandar ao cliente (Pacote 41). */
export function mensagemCurtaParaOCliente(r) {
  if (r.recomendado === null) {
    return ['❄️ Cálculo de BTUs', 'Seu ambiente é grande e precisa de um projeto específico.', 'O técnico avalia na visita.'].join('\n');
  }
  const linhas = [
    '❄️ Cálculo de BTUs',
    'Para o seu ambiente, a capacidade do ar-condicionado é de:',
    `❄️ ${formatarBtu(r.recomendado)} BTUs ❄️`,
  ];
  if (r.noLimite) linhas.push('A folga é pequena; o técnico pode indicar o próximo tamanho.');
  linhas.push('Valor estimado. O técnico confirma na visita.');
  return linhas.join('\n');
}
