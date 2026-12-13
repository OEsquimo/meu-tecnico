// =============================================================================
// LOCAL E RAIO DE ATUAÇÃO (Pacote 64)
// =============================================================================
// O prestador escolhe estado, cidade e o raio (5 a 100 km) em que atende, em qualquer lugar do Brasil. A cidade traz o
// ponto central (IBGE); a distância até a cidade do cliente é em linha reta. Quem está fora do raio não recebe a
// oportunidade (fica escondido); quem ainda não definiu o raio aparece com o aviso "sem raio definido".
// =============================================================================

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
export const RAIO_MIN = 5;
export const RAIO_MAX = 100;
export const RAIO_PASSO = 5;
export const RAIO_PADRAO = 30;

const LIMITES = { lat: [-34, 6], lng: [-74, -28] }; // caixa do Brasil, incluindo as ilhas

/** Distância em linha reta (km) entre dois pontos {lat, lng}. */
export function distanciaKm(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const numero = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
export const pontoValido = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng)
  && p.lat >= LIMITES.lat[0] && p.lat <= LIMITES.lat[1] && p.lng >= LIMITES.lng[0] && p.lng <= LIMITES.lng[1];

/** Estado, cidade (com o ponto central) e raio do prestador. Devolve só os dados que são válidos. */
export function validarLocalDoPrestador({ estado, cidade, lat, lng, raioKm }) {
  const erros = {};
  const uf = String(estado ?? '').trim().toUpperCase();
  const c = String(cidade ?? '').trim();
  const ponto = { lat: numero(lat), lng: numero(lng) };
  if (!UFS.includes(uf)) erros.estado = 'Escolha o estado.';
  if (!erros.estado && (c.length < 2 || c.length > 80 || !pontoValido(ponto))) erros.cidade = 'Escolha a cidade.';
  const r = numero(raioKm);
  if (!Number.isInteger(r) || r < RAIO_MIN || r > RAIO_MAX) erros.raioKm = `Escolha um raio de ${RAIO_MIN} a ${RAIO_MAX} km.`;
  return { erros, dados: { estado: uf, cidade: c, lat: ponto.lat, lng: ponto.lng, raioKm: r } };
}

/** Local da oportunidade (estado, cidade e ponto central da cidade do cliente). */
export function validarLocalDaOportunidade({ estado, cidade, lat, lng }) {
  const erros = {};
  const uf = String(estado ?? '').trim().toUpperCase();
  const c = String(cidade ?? '').trim();
  const ponto = { lat: numero(lat), lng: numero(lng) };
  if (!UFS.includes(uf)) erros.estado = 'Escolha o estado.';
  if (!erros.estado && (c.length < 2 || c.length > 80 || !pontoValido(ponto))) erros.cidade = 'Escolha a cidade.';
  return { erros, dados: { estado: uf, cidade: c, lat: ponto.lat, lng: ponto.lng } };
}

/**
 * O prestador atende este ponto?
 *  - 'dentro' / 'fora': tem raio e a cidade do pedido tem ponto; km = distância;
 *  - 'sem-raio': prestador antigo, ainda sem raio definido (aparece com aviso até configurar);
 *  - 'sem-ponto': oportunidade antiga, sem o ponto da cidade (não dá para calcular; não esconde).
 */
export function situacaoNoRaio(prestador, ponto) {
  if (!pontoValido(ponto)) return { situacao: 'sem-ponto', km: null };
  if (!Number.isInteger(prestador?.raioKm) || !pontoValido(prestador)) return { situacao: 'sem-raio', km: null };
  const km = distanciaKm(prestador, ponto);
  return { situacao: km <= prestador.raioKm ? 'dentro' : 'fora', km };
}

export const textoDoLocal = (p) => (p?.cidade && p?.estado ? `${p.cidade}/${p.estado}` : (p?.atende || ''));
export const textoDoRaio = (p) => (Number.isInteger(p?.raioKm) ? `raio ${p.raioKm} km` : 'sem raio definido');
export const arredondarKm = (km) => (km < 10 ? Math.round(km * 10) / 10 : Math.round(km));
