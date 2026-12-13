// =============================================================================
// ESTADO, CIDADE E RAIO NO MAPA (Pacote 64)
// =============================================================================
// Usado no perfil do prestador (com raio e mapa) e no cadastro da oportunidade (só estado e cidade). Estado e cidade
// são listas com busca (cidades do IBGE com o ponto central). O ponto vai em campos escondidos (lat, lng), então
// lerCampos, os erros por campo e o "Voltar e editar" funcionam como nos outros campos.
// O mapa é feito com os ladrilhos do OpenStreetMap (sem biblioteca): círculo do raio sobre a cidade.
// =============================================================================

import { html } from '../nucleo/ui.js';
import { campoListaComBusca, ligarListaComBusca } from './_lista-com-busca.js';
import { NOMES_DOS_ESTADOS, MUNICIPIOS } from '../dados/municipios.js';
import { RAIO_MIN, RAIO_MAX, RAIO_PASSO, RAIO_PADRAO } from '../dominio/local.js';

const rotuloDoEstado = (uf) => (uf ? `${NOMES_DOS_ESTADOS[uf]} (${uf})` : '');
const ufDoRotulo = (r) => /\(([A-Z]{2})\)\s*$/.exec(r || '')?.[1] || '';
const ESTADOS = Object.keys(NOMES_DOS_ESTADOS).map(rotuloDoEstado);

/** Campos: estado, cidade e (se comRaio) raio com mapa. `valor` = {estado, cidade, lat, lng, raioKm}. */
export function camposDeLocal({ valor = {}, comRaio = false, rotuloCidade = 'Cidade' }) {
  const raio = Number.isInteger(valor.raioKm) ? valor.raioKm : RAIO_PADRAO;
  return html`
    ${campoListaComBusca({ nome: 'estado', rotulo: 'Estado', valor: rotuloDoEstado(valor.estado), vazio: 'Escolha o estado' })}
    ${campoListaComBusca({ nome: 'cidade', rotulo: rotuloCidade, valor: valor.cidade || '', vazio: 'Escolha a cidade' })}
    <input type="hidden" name="lat" value="${valor.lat ?? ''}" />
    <input type="hidden" name="lng" value="${valor.lng ?? ''}" />
    ${comRaio ? html`
      <div class="campo" data-campo="raioKm">
        <span class="campo__rotulo">Raio de atuação: <strong data-raio-texto>${raio} km</strong></span>
        <input type="range" class="campo__faixa" name="raioKm" min="${RAIO_MIN}" max="${RAIO_MAX}" step="${RAIO_PASSO}" value="${raio}" aria-label="Raio de atuação em quilômetros" />
        <div class="mapa-raio" data-mapa aria-label="Mapa do raio de atuação"></div>
        <p class="campo__ajuda">Você recebe as oportunidades de clientes dentro deste raio, em linha reta a partir da cidade.</p>
      </div>` : ''}`;
}

/** Liga estado → cidade → mapa. aoMudar() é chamado depois de trocar a cidade (para atualizar contagens etc.). */
export function ligarLocal(form, { comRaio = false, aoMudar = null } = {}) {
  const ufAtual = () => ufDoRotulo(form.elements.estado.value);
  const cidades = () => MUNICIPIOS[ufAtual()]?.map((m) => m[0]) || [];
  ligarListaComBusca(form, 'estado', {
    opcoes: ESTADOS, titulo: 'Estado', vazio: 'Escolha o estado', livre: false,
    depoisDeEscolher: () => {
      // trocar de estado limpa a cidade e o ponto
      const campo = form.querySelector('[data-campo="cidade"]');
      form.elements.cidade.value = ''; form.elements.lat.value = ''; form.elements.lng.value = '';
      const t = campo.querySelector('.seletor-campo__texto'); t.textContent = 'Escolha a cidade'; t.classList.add('seletor-campo__texto--vazio');
      desenharMapa(); aoMudar?.();
    },
  });
  ligarListaComBusca(form, 'cidade', {
    opcoes: cidades, titulo: 'Cidade', vazio: 'Escolha a cidade', livre: false,
    depoisDeEscolher: (nome) => {
      const m = MUNICIPIOS[ufAtual()]?.find((x) => x[0] === nome);
      form.elements.lat.value = m ? m[1] : ''; form.elements.lng.value = m ? m[2] : '';
      desenharMapa(); aoMudar?.();
    },
  });
  // sem estado escolhido a lista de cidades fica vazia: avisa em vez de abrir sem nada
  form.querySelector('[data-campo="cidade"] .seletor-campo').addEventListener('click', (e) => {
    if (ufAtual()) return;
    e.stopImmediatePropagation();
    form.querySelector('[data-campo="estado"] .seletor-campo').click();
  }, true);

  const faixa = form.elements.raioKm;
  const desenharMapa = () => {
    if (!comRaio) return;
    form.querySelector('[data-raio-texto]').textContent = `${faixa.value} km`;
    const numero = (v) => (String(v).trim() === '' ? NaN : Number(v)); // campo vazio não é o ponto (0, 0)
    desenharMapaDoRaio(form.querySelector('[data-mapa]'), { lat: numero(form.elements.lat.value), lng: numero(form.elements.lng.value) }, Number(faixa.value));
  };
  faixa?.addEventListener('input', desenharMapa);
  desenharMapa();
}

/** Lê estado (sigla), cidade, ponto e raio do formulário, no formato dos validadores. */
export function lerLocalDoFormulario(form) {
  return {
    estado: ufDoRotulo(form.elements.estado.value), cidade: form.elements.cidade.value.trim(),
    lat: form.elements.lat.value, lng: form.elements.lng.value, ...(form.elements.raioKm ? { raioKm: form.elements.raioKm.value } : {}),
  };
}

// ----------------------------------------------------------------------------- mapa

const LARGURA = 320; const ALTURA = 220; const RAIO_MAX_PX = 95; const ZOOM_MIN = 4; const ZOOM_MAX = 14;
const mundoX = (lng, z) => ((lng + 180) / 360) * 256 * 2 ** z;
const mundoY = (lat, z) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 256 * 2 ** z; };

/** Maior ampliação em que o círculo do raio ainda cabe no quadro (raio de até ~95 px). */
export function zoomDoRaio(lat, raioKm) {
  const metrosPorPixelNoZoom0 = 156543.03392 * Math.cos((lat * Math.PI) / 180);
  const z = Math.floor(Math.log2((metrosPorPixelNoZoom0 * RAIO_MAX_PX) / (raioKm * 1000)));
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
}

/** Desenha os ladrilhos do OpenStreetMap em volta do ponto e o círculo do raio. Sem cidade: quadro vazio com instrução. */
export function desenharMapaDoRaio(caixa, ponto, raioKm) {
  if (!caixa) return;
  if (!Number.isFinite(ponto.lat) || !Number.isFinite(ponto.lng)) {
    caixa.innerHTML = '<div class="mapa-raio__vazio">Escolha a cidade para ver o raio no mapa.</div>';
    return;
  }
  const z = zoomDoRaio(ponto.lat, raioKm);
  const metrosPorPixel = (156543.03392 * Math.cos((ponto.lat * Math.PI) / 180)) / 2 ** z;
  const raioPx = (raioKm * 1000) / metrosPorPixel;
  const cx = mundoX(ponto.lng, z); const cy = mundoY(ponto.lat, z);
  const x0 = cx - LARGURA / 2; const y0 = cy - ALTURA / 2;
  const n = 2 ** z;
  // montado pelo DOM (e não por texto com style="") porque o CSP não aceita estilo inline
  const quadro = document.createElement('div');
  quadro.className = 'mapa-raio__quadro';
  quadro.style.width = `${LARGURA}px`; quadro.style.height = `${ALTURA}px`;
  const posicionar = (el, esquerda, topo, largura = null, altura = null) => {
    el.style.left = `${Math.round(esquerda)}px`; el.style.top = `${Math.round(topo)}px`;
    if (largura !== null) { el.style.width = `${Math.round(largura)}px`; el.style.height = `${Math.round(altura)}px`; }
  };
  // nos testes não se baixam ladrilhos da internet
  if (!globalThis.__MT_TESTE__) {
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + LARGURA) / 256); tx += 1) {
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + ALTURA) / 256); ty += 1) {
        if (ty < 0 || ty >= n) continue;
        const img = document.createElement('img');
        img.className = 'mapa-raio__ladrilho'; img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
        img.src = `https://tile.openstreetmap.org/${z}/${((tx % n) + n) % n}/${ty}.png`;
        posicionar(img, tx * 256 - x0, ty * 256 - y0);
        quadro.append(img);
      }
    }
  }
  const circulo = document.createElement('div');
  circulo.className = 'mapa-raio__circulo'; circulo.dataset.circulo = '';
  posicionar(circulo, LARGURA / 2 - raioPx, ALTURA / 2 - raioPx, raioPx * 2, raioPx * 2);
  const marca = document.createElement('div');
  marca.className = 'mapa-raio__ponto'; posicionar(marca, LARGURA / 2 - 5, ALTURA / 2 - 5);
  const credito = document.createElement('span');
  credito.className = 'mapa-raio__credito'; credito.textContent = '© OpenStreetMap';
  quadro.append(circulo, marca, credito);
  caixa.replaceChildren(quadro);
}
