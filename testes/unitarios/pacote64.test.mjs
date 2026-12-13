import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UFS, RAIO_MIN, RAIO_MAX, distanciaKm, validarLocalDoPrestador, validarLocalDaOportunidade, situacaoNoRaio, textoDoLocal, textoDoRaio, arredondarKm } from '../../public/js/dominio/local.js';
import { MUNICIPIOS, NOMES_DOS_ESTADOS } from '../../public/js/dados/municipios.js';
import { prestadoresDosServicos } from '../../public/js/dominio/oportunidades.js';
import { SERVICOS_FIXOS } from '../../public/js/dominio/prestadores.js';

const campinas = { lat: -22.905, lng: -47.066 };
const SP = { lat: -23.55, lng: -46.633 };

test('municípios: 27 estados, 5.571 cidades, ponto dentro do Brasil e em ordem alfabética', () => {
  assert.deepEqual(Object.keys(MUNICIPIOS).sort(), [...UFS].sort());
  assert.deepEqual(Object.keys(NOMES_DOS_ESTADOS).sort(), [...UFS].sort());
  const todas = Object.values(MUNICIPIOS).flat();
  assert.equal(todas.length, 5571);
  assert.ok(todas.every(([n, lat, lng]) => n && lat >= -34 && lat <= 6 && lng >= -74 && lng <= -28), 'todos dentro da caixa do Brasil');
  assert.deepEqual(MUNICIPIOS.SP.find((m) => m[0] === 'Campinas').slice(1), [campinas.lat, campinas.lng]);
  const sem = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const nomes = MUNICIPIOS.MG.map((m) => sem(m[0]));
  assert.deepEqual(nomes, [...nomes].sort(), 'ordem alfabética sem contar acento');
});

test('distância em linha reta', () => {
  assert.equal(distanciaKm(campinas, campinas), 0);
  const d = distanciaKm(campinas, SP);
  assert.ok(d > 80 && d < 95, `Campinas–São Paulo ≈ 85 km (deu ${d})`);
  assert.equal(distanciaKm(campinas, SP).toFixed(3), distanciaKm(SP, campinas).toFixed(3), 'simétrica');
});

test('local do prestador: estado, cidade com ponto e raio de 5 a 100 km', () => {
  const ok = validarLocalDoPrestador({ estado: 'sp', cidade: ' Campinas ', ...campinas, raioKm: '30' });
  assert.deepEqual(ok.erros, {});
  assert.deepEqual(ok.dados, { estado: 'SP', cidade: 'Campinas', ...campinas, raioKm: 30 });
  const e = (x) => validarLocalDoPrestador({ estado: 'SP', cidade: 'Campinas', ...campinas, raioKm: 30, ...x }).erros;
  assert.ok(e({ estado: '' }).estado); assert.ok(e({ estado: 'XX' }).estado);
  assert.ok(e({ cidade: '' }).cidade); assert.ok(e({ lat: '' }).cidade); assert.ok(e({ lat: 50 }).cidade, 'ponto fora do Brasil');
  assert.ok(e({ raioKm: RAIO_MIN - 1 }).raioKm); assert.ok(e({ raioKm: RAIO_MAX + 1 }).raioKm); assert.ok(e({ raioKm: 12.5 }).raioKm); assert.ok(e({ raioKm: '' }).raioKm);
  assert.deepEqual(e({ raioKm: RAIO_MAX }), {}); assert.deepEqual(e({ raioKm: RAIO_MIN }), {});
});

test('local da oportunidade: estado e cidade com ponto (sem raio)', () => {
  assert.deepEqual(validarLocalDaOportunidade({ estado: 'PE', cidade: 'Recife', lat: -8.054, lng: -34.881 }).erros, {});
  assert.ok(validarLocalDaOportunidade({ estado: '', cidade: 'Recife', lat: -8, lng: -34 }).erros.estado);
  assert.ok(validarLocalDaOportunidade({ estado: 'PE', cidade: '', lat: -8, lng: -34 }).erros.cidade);
});

test('situação no raio: dentro, fora, sem raio (antigo) e sem ponto (oportunidade antiga)', () => {
  const p = { ...campinas, raioKm: 100 };
  assert.equal(situacaoNoRaio(p, SP).situacao, 'dentro');
  assert.equal(situacaoNoRaio({ ...campinas, raioKm: 50 }, SP).situacao, 'fora');
  assert.equal(situacaoNoRaio({ ...campinas, raioKm: 85 }, SP).situacao === 'dentro' || situacaoNoRaio({ ...campinas, raioKm: 85 }, SP).situacao === 'fora', true);
  assert.equal(situacaoNoRaio({ atende: 'Campinas' }, SP).situacao, 'sem-raio');
  assert.equal(situacaoNoRaio(p, null).situacao, 'sem-ponto');
  assert.equal(situacaoNoRaio({ raioKm: 30 }, SP).situacao, 'sem-raio', 'raio sem ponto da cidade também conta como não configurado');
});

test('quem recebe: fora do raio fica escondido; antigo sem raio aparece com o aviso', () => {
  const L = SERVICOS_FIXOS[1];
  const base = { ativo: true, naRede: true, pausadoPeloDono: false, servicos: [L] };
  const lista = [
    { ...base, id: 'perto', nome: 'Perto', ...campinas, estado: 'SP', cidade: 'Campinas', raioKm: 20 },
    { ...base, id: 'fora', nome: 'Fora', ...SP, estado: 'SP', cidade: 'São Paulo', raioKm: 20 },
    { ...base, id: 'antigo', nome: 'Antigo', atende: 'Campinas' },
  ];
  const r = prestadoresDosServicos(lista, { servicos: [L], ponto: campinas });
  assert.deepEqual(r.map((x) => x.prestador.id), ['perto', 'antigo']);
  assert.deepEqual(r.map((x) => x.situacao), ['dentro', 'sem-raio']);
  const daqui = prestadoresDosServicos(lista, { servicos: [L], ponto: SP });
  assert.deepEqual(daqui.map((x) => x.prestador.id), ['fora', 'antigo'], 'o mesmo prestador aparece ou some conforme a cidade do cliente');
});

test('textos do local', () => {
  assert.equal(textoDoLocal({ cidade: 'Campinas', estado: 'SP', atende: 'x' }), 'Campinas/SP');
  assert.equal(textoDoLocal({ atende: 'Campinas — Centro' }), 'Campinas — Centro', 'cadastro antigo mostra o texto antigo');
  assert.equal(textoDoRaio({ raioKm: 30 }), 'raio 30 km');
  assert.equal(textoDoRaio({}), 'sem raio definido');
  assert.equal(arredondarKm(7.34), 7.3); assert.equal(arredondarKm(34.6), 35);
});

test('zoom do mapa: o círculo de qualquer raio, em qualquer latitude, cabe no quadro', async () => {
  const { zoomDoRaio } = await import('../../public/js/telas/_local-mapa.js');
  for (const lat of [-33.7, -22.9, -8, 2.8, 4.5]) {
    for (let r = RAIO_MIN; r <= RAIO_MAX; r += 5) {
      const z = zoomDoRaio(lat, r);
      const px = (r * 1000) / ((156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z);
      assert.ok(px <= 95.5 && (px >= 47 || z === 14), `lat ${lat} raio ${r}: ${px}px (zoom ${z})`);
    }
  }
});
