// =============================================================================
// SUPERAQUECIMENTO E SUB-RESFRIAMENTO — regras puras (sem tela, sem rede)
// =============================================================================
//   SH (superaquecimento) = T do tubo de SUCÇÃO  − T de saturação do VAPOR (orvalho) na pressão de baixa
//   SC (sub-resfriamento) = T de saturação do LÍQUIDO (bolha) na pressão de alta − T do tubo de LÍQUIDO
// A pressão é a MANOMÉTRICA (a do manômetro) ao nível do mar; altitude ignorada (erro ~0,3 K a 1.000 m).
// Faixas sem meta do fabricante (regra prática; o manual do aparelho sempre manda):
//   SH com válvula de expansão: normal 4–8 K · atenção 2–4 e 8–12 · fora < 2 ou > 12
//   SH com capilar/pistão: sem veredito (depende da temperatura externa e do bulbo úmido: usar a tabela do fabricante)
//   SC: normal 4–10 K · atenção 2–4 e 10–14 · fora < 2 ou > 14
// Com meta do fabricante: normal |desvio| ≤ 2 K · atenção até 4 K · fora acima disso.
// =============================================================================

import { GASES, faixaPressaoPsig, temperaturaSaturacaoC } from './refrigerantes.js';
import { converterPressao, lerNumero, formatarNumero, casasDaUnidade, rotuloDaUnidade } from './unidades.js';

export const MODOS = [
  { valor: 'sh', rotulo: 'Superaquecimento' },
  { valor: 'sc', rotulo: 'Sub-resfriamento' },
];
export const DISPOSITIVOS = [
  { valor: 'valvula', rotulo: 'Válvula de expansão' },
  { valor: 'capilar', rotulo: 'Capilar ou pistão' },
  { valor: 'nao-sei', rotulo: 'Não sei' },
];
export const UNIDADES_ENTRADA = [
  { valor: 'psi', rotulo: 'psi' },
  { valor: 'bar', rotulo: 'bar' },
  { valor: 'kPa', rotulo: 'kPa' },
  { valor: 'kgf', rotulo: 'kgf/cm²' },
];
export const GASES_OPCOES = GASES.map((g) => ({ valor: g.id, rotulo: g.nome }));

export const LIMITES = {
  tubo: { min: -50, max: 120 },
  meta: { min: 0.5, max: 30 },
  confirmarAcimaDe: 25,
  bloquearAcimaDe: 40,
  sucaoSuspeita: { aviso: 22, bloqueio: 30 }, // Tsat (°C) na "sucção"
  liquidoSuspeito: { aviso: 30, bloqueio: 20 }, // Tsat (°C) no "líquido"
};
export const FAIXAS = {
  sh: { normal: [4, 8], atencao: [2, 12] },
  sc: { normal: [4, 10], atencao: [2, 14] },
};

const gasDe = (id) => GASES.find((g) => g.id === id) || null;

/** Faixa de pressão aceita pelo gás, na unidade escolhida. */
export function faixaNaUnidade(gasId, tipo, unidade) {
  const f = faixaPressaoPsig(gasId, tipo);
  return { min: converterPressao(f.min, 'psi', unidade), max: converterPressao(f.max, 'psi', unidade) };
}

/**
 * Valida o formulário. Valores = textos do formulário.
 * Devolve { erros, avisos, entrada } — erros impedem a conta; avisos exigem "Conferi as leituras".
 */
export function validar(v) {
  const erros = {};
  const avisos = {};
  const gas = gasDe(v.gas);
  const modo = v.modo === 'sc' ? 'sc' : v.modo === 'sh' ? 'sh' : '';
  if (!modo) erros.modo = 'Escolha o que quer calcular.';
  if (!gas) erros.gas = 'Escolha o gás.';
  if (!UNIDADES_ENTRADA.some((u) => u.valor === v.unidade)) erros.unidade = 'Escolha a unidade da pressão.';
  if (modo === 'sh' && !DISPOSITIVOS.some((d) => d.valor === v.dispositivo)) erros.dispositivo = 'Escolha o dispositivo de expansão.';

  const tipoSat = modo === 'sc' ? 'bolha' : 'orvalho';
  const pressao = lerNumero(v.pressao);
  let psig = null;
  let tsat = null;
  if (String(v.pressao ?? '').trim() === '') erros.pressao = 'Informe a pressão.';
  else if (pressao === null) erros.pressao = 'Pressão inválida. Use só números (ex.: 118,5).';
  else if (gas && !erros.unidade) {
    psig = converterPressao(pressao, v.unidade, 'psi');
    tsat = temperaturaSaturacaoC(gas.id, psig, tipoSat);
    if (tsat === null) {
      const f = faixaNaUnidade(gas.id, tipoSat, v.unidade);
      const c = casasDaUnidade(v.unidade);
      erros.pressao = `Fora do que a tabela do ${gas.nome} cobre (${formatarNumero(f.min, c)} a ${formatarNumero(f.max, c)} ${rotuloDaUnidade(v.unidade)} manométrica). Confira a unidade, o gás e se não é pressão absoluta.`;
    } else if (modo === 'sh') {
      if (tsat > LIMITES.sucaoSuspeita.bloqueio) erros.pressao = `Essa pressão dá ${formatarNumero(tsat, 1)} °C de saturação, típica de linha de líquido (alta). Para superaquecimento use a pressão de baixa (sucção).`;
      else if (tsat > LIMITES.sucaoSuspeita.aviso) avisos.pressao = `Saturação de ${formatarNumero(tsat, 1)} °C é alta para uma sucção. Confira se é mesmo a pressão de baixa.`;
    } else if (tsat < LIMITES.liquidoSuspeito.bloqueio) erros.pressao = `Essa pressão dá ${formatarNumero(tsat, 1)} °C de saturação, típica de sucção (baixa). Para sub-resfriamento use a pressão de alta (linha de líquido).`;
    else if (tsat < LIMITES.liquidoSuspeito.aviso) avisos.pressao = `Saturação de ${formatarNumero(tsat, 1)} °C é baixa para a linha de líquido. Confira se é mesmo a pressão de alta.`;
  }

  const tubo = lerNumero(v.temperatura);
  if (String(v.temperatura ?? '').trim() === '') erros.temperatura = 'Informe a temperatura do tubo (°C).';
  else if (tubo === null) erros.temperatura = 'Temperatura inválida. Use só números (ex.: 12,5).';
  else if (tubo < LIMITES.tubo.min || tubo > LIMITES.tubo.max) erros.temperatura = `Temperatura fora do possível para um tubo (${LIMITES.tubo.min} a ${LIMITES.tubo.max} °C).`;

  let meta = null;
  if (String(v.meta ?? '').trim() !== '') {
    meta = lerNumero(v.meta, { negativo: false });
    if (meta === null) erros.meta = 'Meta inválida. Use só números (ex.: 7).';
    else if (meta < LIMITES.meta.min || meta > LIMITES.meta.max) erros.meta = `A meta deve ficar entre ${formatarNumero(LIMITES.meta.min, 1)} e ${LIMITES.meta.max} K.`;
  }

  let k = null;
  if (tsat !== null && tubo !== null && !erros.temperatura) {
    k = modo === 'sh' ? tubo - tsat : tsat - tubo;
    const nome = modo === 'sh' ? 'Superaquecimento' : 'Sub-resfriamento';
    if (k < 0) {
      erros.resultado = modo === 'sh'
        ? `Deu superaquecimento negativo (${formatarNumero(k, 1)} K): o tubo está mais frio que a saturação. Confira a pressão, a unidade, o gás e a temperatura (sensor bem preso e isolado).`
        : `Deu sub-resfriamento negativo (${formatarNumero(k, 1)} K): o tubo está mais quente que a saturação. Confira a pressão, a unidade, o gás e a temperatura.`;
    } else if (k > LIMITES.bloquearAcimaDe) {
      erros.resultado = `${nome} de ${formatarNumero(k, 1)} K é impossível na prática (acima de ${LIMITES.bloquearAcimaDe} K). Confira as leituras.`;
    } else if (k > LIMITES.confirmarAcimaDe) {
      avisos.resultado = `${nome} de ${formatarNumero(k, 1)} K é muito alto. Confira as leituras antes de seguir.`;
    }
  }

  const entrada = Object.keys(erros).length === 0 && gas ? {
    modo, gas: gas.id, unidade: v.unidade, dispositivo: modo === 'sh' ? v.dispositivo : null,
    pressao, psig, tubo, meta, tsat, k, naturalmenteSemFaixa: false,
  } : null;
  return { erros, avisos, entrada };
}

/** Classifica o resultado. nivel: 'normal' | 'atencao' | 'fora' | 'sem-faixa'. */
export function avaliar(entrada) {
  const { modo, k, meta, dispositivo } = entrada;
  if (meta !== null) {
    const d = k - meta;
    const a = Math.abs(d);
    const nivel = a <= 2 ? 'normal' : a <= 4 ? 'atencao' : 'fora';
    return { nivel, origem: 'meta', desvio: d, direcao: d < 0 ? 'baixo' : d > 0 ? 'alto' : 'igual' };
  }
  if (modo === 'sh' && dispositivo === 'capilar') return { nivel: 'sem-faixa', origem: 'capilar', desvio: null, direcao: null };
  const f = FAIXAS[modo];
  const nivel = k >= f.normal[0] && k <= f.normal[1] ? 'normal' : k >= f.atencao[0] && k <= f.atencao[1] ? 'atencao' : 'fora';
  const direcao = k < f.normal[0] ? 'baixo' : k > f.normal[1] ? 'alto' : 'igual';
  return { nivel, origem: 'padrao', desvio: null, direcao };
}

const CAUSAS = {
  sh: {
    baixo: 'Superaquecimento baixo costuma indicar excesso de gás, válvula muito aberta ou pouco ar passando no evaporador. Risco de retorno de líquido ao compressor.',
    alto: 'Superaquecimento alto costuma indicar pouco gás, restrição na linha de líquido ou válvula muito fechada.',
  },
  sc: {
    baixo: 'Sub-resfriamento baixo costuma indicar pouco gás.',
    alto: 'Sub-resfriamento alto costuma indicar excesso de gás ou restrição depois do condensador.',
  },
};

export function interpretar(entrada, av = avaliar(entrada)) {
  const nome = entrada.modo === 'sh' ? 'superaquecimento' : 'sub-resfriamento';
  const linhas = [];
  if (av.nivel === 'sem-faixa') {
    linhas.push('Em capilar ou pistão o superaquecimento ideal varia com a temperatura externa e o bulbo úmido do ar interno. Use a tabela do fabricante do aparelho; sem ela esta ferramenta não dá veredito.');
  } else if (av.nivel === 'normal') {
    linhas.push(av.origem === 'meta' ? `Dentro de 2 K da meta do fabricante.` : `Dentro da faixa prática para ${nome}.`);
  } else {
    linhas.push(CAUSAS[entrada.modo][av.direcao]);
  }
  if (entrada.modo === 'sh' && entrada.dispositivo === 'nao-sei' && av.nivel !== 'normal' && av.nivel !== 'sem-faixa' && av.origem !== 'meta') {
    linhas.push('Você marcou "Não sei" no dispositivo: se for capilar ou pistão, esta faixa não vale.');
  }
  linhas.push('Não é diagnóstico: vale o manual do fabricante e conferir vazamento, filtros, ventilação e carga antes de mexer no gás.');
  return linhas;
}

export function descreverAvisos(avisos) {
  return Object.values(avisos).join(' ');
}

const unidadeTxt = (e) => rotuloDaUnidade(e.unidade);

/** Mensagem curta para copiar/enviar (tem os números lidos e o resultado). */
export function mensagemDoResultado(entrada, av, { confirmou = '' } = {}) {
  const sh = entrada.modo === 'sh';
  const casas = casasDaUnidade(entrada.unidade);
  const nivelTxt = { normal: 'dentro da faixa', atencao: 'atenção', fora: 'fora da faixa', 'sem-faixa': 'sem faixa para esse dispositivo' }[av.nivel];
  const linhas = [
    `${sh ? 'Superaquecimento' : 'Sub-resfriamento'}: ${formatarNumero(entrada.k, 1)} K (${nivelTxt})`,
    `Gás ${entrada.gas} · pressão ${formatarNumero(entrada.pressao, casas)} ${unidadeTxt(entrada)} manométrica → saturação ${formatarNumero(entrada.tsat, 1)} °C`,
    `Tubo de ${sh ? 'sucção' : 'líquido'}: ${formatarNumero(entrada.tubo, 1)} °C`,
  ];
  if (entrada.meta !== null) linhas.push(`Meta do fabricante: ${formatarNumero(entrada.meta, 1)} K`);
  if (confirmou) linhas.push(confirmou);
  return linhas.join('\n');
}
