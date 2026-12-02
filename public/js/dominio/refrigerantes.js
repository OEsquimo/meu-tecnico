// GERADO a partir da tabela P-T do CERN (Refr.ptchart2), conferida com a carta Arkema/Forane (NIST REFPROP 9.0)
// e cartas Hudson (R-290/R-600a). Pressão MANOMÉTRICA (psig), de -40 °F a 150 °F em passos de 10 °F.
// Vácuo já convertido de inHg para psig (x 0,4911541).
export const TABELA_PSIG = {
  R134a: [-7.269, -4.862, -1.817, 1.9, 6.5, 11.9, 18.4, 26.1, 35, 45.4, 57.4, 71.1, 86.7, 104.3, 124.1, 146.4, 171.1, 198.7, 229.2, 262.9],
  R22: [0.6, 4.9, 10.2, 16.5, 24, 32.8, 43.1, 55, 68.6, 84.1, 101.6, 121.4, 143.6, 168.4, 195.9, 226.4, 260, 296.9, 337.4, 381.7],
  R290: [1.4, 5.6, 10.7, 16.7, 23.7, 31.8, 41.1, 51.8, 63.9, 77.6, 93, 110.2, 129.3, 150.5, 173.9, 199.6, 227.8, 258.6, 292.3, 328.9],
  R32: [11, 18.2, 26.8, 37.1, 49.2, 63.5, 80, 99.1, 121, 145.9, 174.2, 206, 241.8, 281.7, 326.1, 375.5, 430, 490.3, 556.6, 629.7],
  R404A_b: [5.4, 10.8, 17.4, 25.3, 34.5, 45.2, 57.7, 72.1, 88.5, 107.2, 128.3, 152, 178.6, 208.2, 241.1, 277.5, 317.6, 361.8, 410.1, 462.9],
  R404A_d: [4.8, 10.2, 16.7, 24.4, 33.6, 44.2, 56.6, 70.8, 87.1, 105.7, 126.7, 150.3, 176.8, 206.4, 239.2, 275.6, 315.7, 359.9, 408.4, 461.6],
  R407C_b: [3, 8, 14.1, 21.3, 29.9, 39.9, 51.7, 65.2, 80.7, 98.4, 118.5, 141.1, 166.5, 194.8, 226.3, 261.1, 299.4, 341.5, 387.5, 437.6],
  R407C_d: [-2.161, 1.7, 6.5, 12.4, 19.4, 27.9, 37.8, 49.5, 63, 78.7, 96.6, 117.1, 140.4, 166.7, 196.2, 229.4, 266.3, 307.5, 353.2, 403.8],
  R410A_b: [11.1, 18.3, 26.8, 37, 49, 63, 79.3, 98.1, 119.6, 144, 171.6, 202.7, 237.6, 276.4, 319.6, 367.4, 420.1, 478, 541.6, 611.1],
  R410A_d: [11.1, 18.2, 26.7, 36.9, 48.8, 62.8, 79, 97.7, 119.1, 143.4, 170.9, 201.9, 236.6, 275.3, 318.3, 366, 418.6, 476.5, 540.2, 609.9],
  R600a: [-10.609, -9.283, -7.662, -5.648, -3.242, -0.344, 3.1, 7.1, 11.8, 17.2, 23.5, 30.6, 38.6, 47.7, 57.9, 69.3, 81.9, 95.8, 111.2, 128.2],
};

// -----------------------------------------------------------------------------
// Gases suportados. "bolha" = líquido saturado (usar no sub-resfriamento);
// "orvalho" = vapor saturado (usar no superaquecimento). Em gases puros e
// quase-azeótropos as duas colunas são iguais ou quase.
// -----------------------------------------------------------------------------
export const GASES = [
  { id: 'R-410A', nome: 'R-410A', bolha: 'R410A_b', orvalho: 'R410A_d', inflamavel: false },
  { id: 'R-32', nome: 'R-32', bolha: 'R32', orvalho: 'R32', inflamavel: true },
  { id: 'R-22', nome: 'R-22', bolha: 'R22', orvalho: 'R22', inflamavel: false },
  { id: 'R-134a', nome: 'R-134a', bolha: 'R134a', orvalho: 'R134a', inflamavel: false },
  { id: 'R-404A', nome: 'R-404A', bolha: 'R404A_b', orvalho: 'R404A_d', inflamavel: false },
  { id: 'R-407C', nome: 'R-407C', bolha: 'R407C_b', orvalho: 'R407C_d', inflamavel: false },
  { id: 'R-290', nome: 'R-290', bolha: 'R290', orvalho: 'R290', inflamavel: true },
  { id: 'R-600a', nome: 'R-600a', bolha: 'R600a', orvalho: 'R600a', inflamavel: true },
];

export const PSI_ATM = 14.696;
export const T_MIN_C = -40;
export const T_MAX_C = (150 - 32) / 1.8; // 65,56 °C
const T_F = Array.from({ length: 20 }, (_, i) => -40 + i * 10);
const kDeF = (f) => (f - 32) / 1.8 + 273.15;

function achar(id) {
  const g = GASES.find((x) => x.id === id);
  if (!g) throw new Error(`Gás desconhecido: ${id}`);
  return g;
}

// Spline cúbica natural de y(x); x crescente.
function criarSpline(x, y) {
  const n = x.length;
  const h = [];
  for (let i = 0; i < n - 1; i++) h.push(x[i + 1] - x[i]);
  const a = new Array(n).fill(0);
  const b = new Array(n).fill(1);
  const c = new Array(n).fill(0);
  const d = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    a[i] = h[i - 1];
    b[i] = 2 * (h[i - 1] + h[i]);
    c[i] = h[i];
    d[i] = 6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1]);
  }
  for (let i = 1; i < n; i++) {
    const m = a[i] / b[i - 1];
    b[i] -= m * c[i - 1];
    d[i] -= m * d[i - 1];
  }
  const M = new Array(n).fill(0);
  M[n - 1] = d[n - 1] / b[n - 1];
  for (let i = n - 2; i >= 0; i--) M[i] = (d[i] - c[i] * M[i + 1]) / b[i];
  return (xv) => {
    let i = 0;
    while (i < n - 2 && xv > x[i + 1]) i++;
    const t1 = x[i + 1] - xv;
    const t0 = xv - x[i];
    return (
      (M[i] * t1 ** 3) / (6 * h[i]) + (M[i + 1] * t0 ** 3) / (6 * h[i]) +
      (y[i] / h[i] - (M[i] * h[i]) / 6) * t1 + (y[i + 1] / h[i] - (M[i + 1] * h[i]) / 6) * t0
    );
  };
}

const cache = new Map();
function curva(coluna) {
  if (!cache.has(coluna)) {
    const psig = TABELA_PSIG[coluna];
    // x = 1/T (K) cresce quando T diminui: invertemos a ordem para ficar crescente.
    const x = T_F.map((f) => 1 / kDeF(f)).reverse();
    const y = psig.map((p) => Math.log(p + PSI_ATM)).reverse();
    cache.set(coluna, criarSpline(x, y));
  }
  return cache.get(coluna);
}

function psigDe(coluna, tC) {
  const k = tC + 273.15;
  return Math.exp(curva(coluna)(1 / k)) - PSI_ATM;
}

/** Pressão de saturação (psig) à temperatura tC. tipo: 'orvalho' | 'bolha'. */
export function pressaoSaturacaoPsig(gasId, tC, tipo = 'orvalho') {
  const g = achar(gasId);
  return psigDe(tipo === 'bolha' ? g.bolha : g.orvalho, tC);
}

/** Faixa de pressão (psig) coberta pela tabela: do ponto de -40 °C ao de 65,6 °C. */
export function faixaPressaoPsig(gasId, tipo = 'orvalho') {
  return { min: pressaoSaturacaoPsig(gasId, T_MIN_C, tipo), max: pressaoSaturacaoPsig(gasId, T_MAX_C, tipo) };
}

/** Temperatura de saturação (°C) para uma pressão manométrica (psig); null se fora da tabela. */
export function temperaturaSaturacaoC(gasId, psig, tipo = 'orvalho') {
  const g = achar(gasId);
  const coluna = tipo === 'bolha' ? g.bolha : g.orvalho;
  let lo = T_MIN_C;
  let hi = T_MAX_C;
  const f = (t) => psigDe(coluna, t);
  if (!Number.isFinite(psig) || psig < f(lo) - 1e-9 || psig > f(hi) + 1e-9) return null;
  for (let i = 0; i < 70; i++) {
    const m = (lo + hi) / 2;
    if (f(m) < psig) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}
