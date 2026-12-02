// =============================================================================
// TELA: Conversor de unidades — Ferramentas (administrador e técnico)
// =============================================================================
// Três abas (Pressão, Temperatura, Capacidade). Todos os resultados aparecem de uma vez, enquanto se digita:
// não há botão "Converter". Regras em dominio/unidades.js. Nada é gravado.
// =============================================================================

import { html, mostrar, aoClicar } from '../nucleo/ui.js';
import { cabecalho, campoTexto, campoPilulas } from '../nucleo/componentes.js';
import { carregarEstilos } from './servicos-comum.js';
import {
  UNIDADES_PRESSAO, UNIDADES_TEMP, UNIDADES_CAPACIDADE, ZERO_ABSOLUTO_C,
  converterPressaoTipo, temperaturaParaC, temperaturaDeC, converterCapacidade, lerNumero, formatarNumero,
} from '../dominio/unidades.js';

const ABAS = [
  { valor: 'pressao', rotulo: 'Pressão' },
  { valor: 'temperatura', rotulo: 'Temperatura' },
  { valor: 'capacidade', rotulo: 'Capacidade' },
];
const TIPOS_PRESSAO = [{ valor: 'man', rotulo: 'Manométrica' }, { valor: 'abs', rotulo: 'Absoluta' }];
const opcoes = (l) => l.map((u) => ({ valor: u.valor, rotulo: u.rotulo }));

export default async function montar(ctx) {
  const { raiz } = ctx;
  let aba = 'pressao';
  const estado = {
    pressao: { valor: '', unidade: 'psi', tipo: 'man' },
    temperatura: { valor: '', unidade: 'C' },
    capacidade: { valor: '', unidade: 'btu' },
  };
  let desligar = () => {};

  function desenhar() {
    desligar();
    const e = estado[aba];
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Conversor de unidades', voltarPara: '#/ferramentas' })}
      <div class="pilha">
        <div class="chips" role="tablist" aria-label="Tipo de conversão">
          ${ABAS.map((a) => html`<button type="button" role="tab" class="chip__texto conv__aba ${a.valor === aba ? 'conv__aba--ativa' : ''}" aria-selected="${a.valor === aba ? 'true' : 'false'}" data-acao="aba" data-aba="${a.valor}">${a.rotulo}</button>`)}
        </div>
        <form id="form-conv" class="cartao pilha pilha--pequena" novalidate autocomplete="off">
          ${campoTexto({ nome: 'valor', rotulo: 'Valor', valor: e.valor, modo: 'text', maximo: 14, placeholder: 'Ex.: 118,5' })}
          ${campoPilulas({ nome: 'unidade', rotulo: 'Unidade', opcoes: opcoesDa(), valor: e.unidade })}
          ${aba === 'pressao' ? campoPilulas({ nome: 'tipo', rotulo: 'Tipo', opcoes: TIPOS_PRESSAO, valor: e.tipo }) : ''}
        </form>
        <section class="cartao pilha pilha--pequena">
          <p class="campo__erro" id="conv-erro" role="alert" hidden></p>
          <table class="btu__tabela" id="conv-resultados"></table>
          <p class="campo__ajuda" id="conv-nota"></p>
        </section>
      </div>`);
    const form = raiz.querySelector('#form-conv');
    const atualizar = () => {
      const d = new FormData(form);
      e.valor = String(d.get('valor') ?? '');
      e.unidade = String(d.get('unidade') ?? e.unidade);
      if (aba === 'pressao') e.tipo = String(d.get('tipo') ?? e.tipo);
      resultados(e);
    };
    form.addEventListener('input', atualizar);
    form.addEventListener('change', atualizar);
    form.addEventListener('submit', (ev) => ev.preventDefault());
    const parar = aoClicar(raiz, { aba: (el) => { aba = el.dataset.aba; desenhar(); } });
    desligar = parar;
    atualizar();
  }

  function opcoesDa() {
    if (aba === 'pressao') return opcoes(UNIDADES_PRESSAO);
    if (aba === 'temperatura') return opcoes(UNIDADES_TEMP);
    return opcoes(UNIDADES_CAPACIDADE);
  }

  function resultados(e) {
    const erro = raiz.querySelector('#conv-erro');
    const tabela = raiz.querySelector('#conv-resultados');
    const nota = raiz.querySelector('#conv-nota');
    const v = lerNumero(e.valor, { negativo: aba !== 'capacidade' });
    let linhas = [];
    let msg = '';
    if (e.valor.trim() === '') msg = '';
    else if (v === null) msg = aba === 'capacidade' ? 'Use só números positivos (ex.: 12000).' : 'Número inválido. Use só números (ex.: 118,5).';
    else if (aba === 'pressao') {
      linhas = UNIDADES_PRESSAO.filter((u) => u.valor !== e.unidade).map((u) => [u.rotulo, formatarNumero(converterPressaoTipo(v, e.unidade, e.tipo, u.valor, e.tipo), u.valor === 'MPa' ? 4 : Math.max(u.casas, 2) > 3 ? 3 : Math.max(u.casas, 2))]);
      const outro = e.tipo === 'man' ? 'abs' : 'man';
      linhas.push([`${UNIDADES_PRESSAO.find((u) => u.valor === e.unidade).rotulo} ${outro === 'abs' ? 'absoluta' : 'manométrica'}`, formatarNumero(converterPressaoTipo(v, e.unidade, e.tipo, e.unidade, outro), 2)]);
    } else if (aba === 'temperatura') {
      const c = temperaturaParaC(v, e.unidade);
      if (c < ZERO_ABSOLUTO_C) msg = 'Abaixo do zero absoluto (−273,15 °C). Confira o valor e a unidade.';
      else linhas = UNIDADES_TEMP.filter((u) => u.valor !== e.unidade).map((u) => [u.rotulo, formatarNumero(temperaturaDeC(c, u.valor), 1)]);
    } else {
      linhas = UNIDADES_CAPACIDADE.filter((u) => u.valor !== e.unidade).map((u) => [u.rotulo, formatarNumero(converterCapacidade(v, e.unidade, u.valor), Math.max(u.casas, 1) === 1 ? 1 : u.casas)]);
    }
    erro.hidden = !msg;
    erro.textContent = msg;
    mostrar(tabela, html`${linhas.map(([r, n]) => html`<tr><td>${r}</td><td><strong>${n}</strong></td></tr>`)}`);
    nota.textContent = aba === 'pressao'
      ? 'Absoluta = manométrica + 1,013 bar (14,7 psi), ao nível do mar. O manômetro do manifold lê a manométrica.'
      : aba === 'capacidade' ? '1 TR = 12.000 BTU/h · 1 kW = 3.412 BTU/h · 1 kcal/h = 3,968 BTU/h.' : '';
  }

  await carregarEstilos();
  desenhar();
  return () => { desligar(); };
}
