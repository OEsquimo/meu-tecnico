// =============================================================================
// UNIDADES — conversões puras (pressão, temperatura, capacidade). Sem tela, sem rede.
// =============================================================================
// Pressão: tudo passa por kPa. "Manométrica" = lida no manômetro (zero = atmosfera);
// "absoluta" = manométrica + atmosfera padrão (101,325 kPa). Altitude é ignorada.
// =============================================================================

export const ATM_KPA = 101.325;

export const UNIDADES_PRESSAO = [
  { valor: 'psi', rotulo: 'psi', kPa: 6.894757293168361, casas: 1 },
  { valor: 'bar', rotulo: 'bar', kPa: 100, casas: 2 },
  { valor: 'kPa', rotulo: 'kPa', kPa: 1, casas: 0 },
  { valor: 'kgf', rotulo: 'kgf/cm²', kPa: 98.0665, casas: 2 },
  { valor: 'MPa', rotulo: 'MPa', kPa: 1000, casas: 3 },
];

const unidadeDe = (v) => {
  const u = UNIDADES_PRESSAO.find((x) => x.valor === v);
  if (!u) throw new Error(`Unidade de pressão desconhecida: ${v}`);
  return u;
};

/** Converte entre unidades de pressão do MESMO tipo (ambos manométricos ou ambos absolutos). */
export function converterPressao(valor, de, para) {
  return (valor * unidadeDe(de).kPa) / unidadeDe(para).kPa;
}

/** Converte mudando também o tipo: 'man' | 'abs'. */
export function converterPressaoTipo(valor, de, tipoDe, para, tipoPara) {
  let kPa = valor * unidadeDe(de).kPa;
  if (tipoDe === 'man' && tipoPara === 'abs') kPa += ATM_KPA;
  if (tipoDe === 'abs' && tipoPara === 'man') kPa -= ATM_KPA;
  return kPa / unidadeDe(para).kPa;
}

export const casasDaUnidade = (v) => unidadeDe(v).casas;
export const rotuloDaUnidade = (v) => unidadeDe(v).rotulo;

// Temperatura -----------------------------------------------------------------
export const UNIDADES_TEMP = [
  { valor: 'C', rotulo: '°C' },
  { valor: 'F', rotulo: '°F' },
  { valor: 'K', rotulo: 'K' },
];
export function temperaturaParaC(v, de) {
  if (de === 'C') return v;
  if (de === 'F') return (v - 32) / 1.8;
  if (de === 'K') return v - 273.15;
  throw new Error(`Unidade de temperatura desconhecida: ${de}`);
}
export function temperaturaDeC(c, para) {
  if (para === 'C') return c;
  if (para === 'F') return c * 1.8 + 32;
  if (para === 'K') return c + 273.15;
  throw new Error(`Unidade de temperatura desconhecida: ${para}`);
}
/** Mínimo físico (zero absoluto) em °C. */
export const ZERO_ABSOLUTO_C = -273.15;

// Capacidade ------------------------------------------------------------------
// Fatores em W (1 BTU/h = 0,29307107 W; 1 TR = 12.000 BTU/h; 1 kcal/h = 1,163 W).
export const UNIDADES_CAPACIDADE = [
  { valor: 'btu', rotulo: 'BTU/h', W: 0.29307107, casas: 0 },
  { valor: 'kw', rotulo: 'kW', W: 1000, casas: 2 },
  { valor: 'tr', rotulo: 'TR', W: 12000 * 0.29307107, casas: 2 },
  { valor: 'kcal', rotulo: 'kcal/h', W: 1.163, casas: 0 },
];
export function converterCapacidade(valor, de, para) {
  const a = UNIDADES_CAPACIDADE.find((u) => u.valor === de);
  const b = UNIDADES_CAPACIDADE.find((u) => u.valor === para);
  if (!a || !b) throw new Error('Unidade de capacidade desconhecida');
  return (valor * a.W) / b.W;
}

/** "12,5" / "12.5" / "-3" → número (até 4 casas decimais, sinal opcional). Senão null. */
export function lerNumero(texto, { negativo = true } = {}) {
  const t = String(texto ?? '').trim().replace(/\s+/g, '').replace('−', '-');
  const re = negativo ? /^-?\d{1,9}([.,]\d{1,4})?$/ : /^\d{1,9}([.,]\d{1,4})?$/;
  if (!re.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Formata com vírgula e N casas; milhar com ponto só acima de 9.999. */
export function formatarNumero(n, casas = 1) {
  const s = Number(n).toFixed(casas).replace('.', ',');
  return s.replace(/^(-?\d+)/, (m) => (Math.abs(Number(m)) >= 10000 ? m.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : m));
}
