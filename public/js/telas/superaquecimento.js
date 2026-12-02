// =============================================================================
// TELA: Superaquecimento e sub-resfriamento — Ferramentas (administrador e técnico)
// =============================================================================
// Formulário → resultado → "Como calculamos". Regras e validações em dominio/superaquecimento.js
// (erro impede a conta; valor estranho exige "Conferi as leituras" e fica registrado no resultado).
// Nada é gravado: é só uma conta.
// =============================================================================

import { html, mostrar, aoClicar, aoEnviar } from '../nucleo/ui.js';
import { cabecalho, campoTexto, campoPilulas, botao } from '../nucleo/componentes.js';
import { sessao } from '../nucleo/sessao.js';
import { carregarEstilos } from './servicos-comum.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { formatarDataBR, formatarHora } from '../dominio/datas.js';
import { GASES } from '../dominio/refrigerantes.js';
import { formatarNumero, casasDaUnidade, rotuloDaUnidade } from '../dominio/unidades.js';
import {
  MODOS, DISPOSITIVOS, UNIDADES_ENTRADA, GASES_OPCOES, FAIXAS, LIMITES,
  validar, avaliar, interpretar, descreverAvisos, mensagemDoResultado, faixaNaUnidade,
} from '../dominio/superaquecimento.js';

const NIVEIS = {
  normal: { texto: 'Dentro da faixa', classe: 'verde' },
  atencao: { texto: 'Atenção', classe: 'amarelo' },
  fora: { texto: 'Fora da faixa', classe: 'vermelho' },
  'sem-faixa': { texto: 'Sem faixa para este dispositivo', classe: 'amarelo' },
};
const ESCALA_MAX = 20;
const VAZIO = { modo: 'sh', gas: '', unidade: 'psi', pressao: '', temperatura: '', meta: '', dispositivo: '' };

export default async function montar(ctx) {
  const { raiz } = ctx;
  const nome = sessao.vinculo?.nome || '';
  let valores = { ...VAZIO };
  let desligar = () => {};

  function trocarVisao(conteudo, ligar) {
    desligar();
    mostrar(raiz, conteudo);
    desligar = ligar();
  }

  function desenharFormulario() {
    trocarVisao(html`
      ${cabecalho({ titulo: 'Superaquecimento e sub-resfriamento', voltarPara: '#/ferramentas' })}
      <form id="form-sh" class="pilha" novalidate autocomplete="off">
        <section class="cartao pilha pilha--pequena">
          ${campoPilulas({ nome: 'modo', rotulo: 'O que calcular', opcoes: MODOS, valor: valores.modo })}
          ${campoPilulas({ nome: 'gas', rotulo: 'Gás refrigerante', opcoes: GASES_OPCOES, valor: valores.gas })}
          ${campoPilulas({ nome: 'unidade', rotulo: 'Unidade da pressão', opcoes: UNIDADES_ENTRADA, valor: valores.unidade })}
          ${campoTexto({ nome: 'pressao', rotulo: 'Pressão de baixa (sucção)', valor: valores.pressao, modo: 'decimal', maximo: 9, placeholder: 'Ex.: 118,5', ajuda: 'Manométrica: a que aparece no manômetro.' })}
          ${campoTexto({ nome: 'temperatura', rotulo: 'Temperatura do tubo de sucção (°C)', valor: valores.temperatura, modo: 'decimal', maximo: 7, placeholder: 'Ex.: 12,5', ajuda: 'Sensor bem preso ao tubo e isolado, perto de onde mediu a pressão.' })}
          <div id="sh-dispositivo">
            ${campoPilulas({ nome: 'dispositivo', rotulo: 'Dispositivo de expansão', opcoes: DISPOSITIVOS, valor: valores.dispositivo })}
          </div>
          ${campoTexto({ nome: 'meta', rotulo: 'Meta do fabricante (K)', opcional: true, valor: valores.meta, modo: 'decimal', maximo: 5, placeholder: 'Ex.: 7', ajuda: 'Se o manual ou a etiqueta informar, a conta compara com ela.' })}
          <p class="campo__ajuda" id="sh-faixa"></p>
        </section>
        <div class="aviso aviso--amarelo" id="sh-flamavel" hidden>Gás inflamável: só mexa com ferramentas e procedimentos adequados a ele.</div>
        <div class="aviso aviso--amarelo" id="sh-geral" hidden></div>
        <label class="interruptor" id="sh-confirmar" hidden>
          <input type="checkbox" name="confirmou" />
          <span class="interruptor__texto"><span class="interruptor__titulo">Conferi as leituras acima</span></span>
        </label>
        ${botao({ texto: 'Calcular', tipo: 'submit', bloco: true, id: 'sh-calcular', desabilitado: true })}
      </form>`, () => {
      const form = raiz.querySelector('#form-sh');
      const ler = () => {
        const d = new FormData(form);
        const v = {};
        for (const k of Object.keys(VAZIO)) v[k] = String(d.get(k) ?? '');
        return v;
      };
      const marcarCampo = (campoNome, msg, tipo) => {
        const campo = form.querySelector(`[data-campo="${campoNome}"]`);
        if (!campo) return;
        const p = document.createElement('p');
        p.className = tipo === 'erro' ? 'campo__erro' : 'campo__aviso';
        p.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
        p.dataset.shMsg = '';
        p.textContent = msg;
        campo.appendChild(p);
        if (tipo === 'erro') campo.classList.add('campo--erro');
      };
      const rotulo = (id, txt) => { const e = form.querySelector(`label[for="${id}"]`); if (e && e.firstChild) e.firstChild.textContent = txt; };

      function atualizar() {
        valores = ler();
        const confirmou = form.elements.confirmou.checked;
        const sh = valores.modo === 'sh';
        rotulo('campo-pressao', sh ? 'Pressão de baixa (sucção)' : 'Pressão de alta (linha de líquido)');
        rotulo('campo-temperatura', sh ? 'Temperatura do tubo de sucção (°C)' : 'Temperatura do tubo de líquido (°C)');
        raiz.querySelector('#sh-dispositivo').hidden = !sh;
        // Gases com vácuo (R-134a, R-600a): o teclado decimal de alguns celulares não tem o sinal de menos.
        const aceitaVacuo = valores.gas === 'R-134a' || valores.gas === 'R-600a';
        form.elements.pressao.setAttribute('inputmode', aceitaVacuo ? 'text' : 'decimal');
        form.elements.temperatura.setAttribute('inputmode', 'text');
        raiz.querySelector('#sh-flamavel').hidden = !GASES.find((g) => g.id === valores.gas)?.inflamavel;
        const faixa = raiz.querySelector('#sh-faixa');
        faixa.textContent = valores.gas
          ? (() => { const f = faixaNaUnidade(valores.gas, sh ? 'orvalho' : 'bolha', valores.unidade); const c = casasDaUnidade(valores.unidade); return `Tabela do ${valores.gas}: ${formatarNumero(f.min, c)} a ${formatarNumero(f.max, c)} ${rotuloDaUnidade(valores.unidade)}.`; })()
          : '';

        form.querySelectorAll('[data-sh-msg]').forEach((e) => e.remove());
        form.querySelectorAll('.campo--erro').forEach((e) => e.classList.remove('campo--erro'));
        const { erros, avisos } = validar(valores);
        for (const c of ['pressao', 'temperatura', 'meta']) {
          if (erros[c] && valores[c].trim() !== '') marcarCampo(c, erros[c], 'erro');
        }
        const geral = raiz.querySelector('#sh-geral');
        const msgGeral = erros.resultado || '';
        const semErro = Object.keys(erros).length === 0;
        for (const c of ['pressao']) if (semErro && avisos[c]) marcarCampo(c, avisos[c], 'aviso');
        const texto = msgGeral || (semErro && avisos.resultado ? avisos.resultado : '');
        geral.hidden = !texto;
        geral.textContent = texto;
        const precisa = semErro && Object.keys(avisos).length > 0;
        raiz.querySelector('#sh-confirmar').hidden = !precisa;
        if (!precisa) form.elements.confirmou.checked = false;
        raiz.querySelector('#sh-calcular').disabled = !semErro || (precisa && !form.elements.confirmou.checked);
      }

      form.addEventListener('input', atualizar);
      form.addEventListener('change', atualizar);
      form.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && ev.target?.classList?.contains('campo__entrada')) {
          ev.preventDefault();
          const campos = [...form.querySelectorAll('input.campo__entrada')];
          const prox = campos[campos.indexOf(ev.target) + 1];
          if (prox) prox.focus(); else ev.target.blur();
        }
      });
      aoEnviar(form, () => {
        const { erros, avisos, entrada } = validar(ler());
        if (Object.keys(erros).length || !entrada) { atualizar(); return; }
        const precisa = Object.keys(avisos).length > 0;
        if (precisa && !form.elements.confirmou.checked) { atualizar(); return; }
        const agora = new Date();
        const conferido = precisa
          ? `Leituras conferidas pelo usuário: ${descreverAvisos(avisos)} foram marcadas como corretas em ${formatarDataBR(agora)}, ${formatarHora(agora)}${nome ? `, por ${nome}` : ''}.`
          : '';
        desenharResultado(entrada, conferido);
      });
      atualizar();
      return () => {};
    });
  }

  function barra(entrada) {
    const f = FAIXAS[entrada.modo];
    const usaMeta = entrada.meta !== null;
    const z = usaMeta
      ? [[Math.max(0, entrada.meta - 4), entrada.meta - 2, 'atencao'], [entrada.meta - 2, entrada.meta + 2, 'normal'], [entrada.meta + 2, entrada.meta + 4, 'atencao']]
      : entrada.modo === 'sh' && entrada.dispositivo === 'capilar' ? []
        : [[f.atencao[0], f.normal[0], 'atencao'], [f.normal[0], f.normal[1], 'normal'], [f.normal[1], f.atencao[1], 'atencao']];
    return html`<div class="sh__barra" aria-hidden="true">
      ${z.map(([a, b, n]) => html`<span class="sh__zona sh__zona--${n}" data-style-esq="${a}" data-style-larg="${b - a}"></span>`)}
      <span class="sh__marca" data-style-esq="${Math.min(entrada.k, ESCALA_MAX)}"></span>
    </div>
    <p class="campo__ajuda sh__escala"><span>0 K</span><span>${ESCALA_MAX} K</span></p>`;
  }

  function desenharResultado(entrada, conferido) {
    const av = avaliar(entrada);
    const sh = entrada.modo === 'sh';
    const nivel = NIVEIS[av.nivel];
    const casas = casasDaUnidade(entrada.unidade);
    const texto = mensagemDoResultado(entrada, av, { confirmou: conferido });
    const f = FAIXAS[entrada.modo];
    const faixaTxt = av.origem === 'meta'
      ? `Meta ${formatarNumero(entrada.meta, 1)} K: normal até 2 K de diferença, atenção até 4 K.`
      : av.origem === 'capilar' ? '' : `Faixa prática: normal ${f.normal[0]} a ${f.normal[1]} K.`;
    trocarVisao(html`
      ${cabecalho({ titulo: 'Resultado' })}
      <div class="pilha">
        <section class="cartao pilha pilha--pequena" id="sh-topo" tabindex="-1">
          <p class="campo__ajuda">${sh ? 'Superaquecimento' : 'Sub-resfriamento'} · ${entrada.gas}</p>
          <p class="btu__grande" id="sh-valor">${formatarNumero(entrada.k, 1)} K</p>
          <div class="aviso aviso--${nivel.classe}" id="sh-nivel"><strong>${nivel.texto}.</strong> ${faixaTxt}</div>
          ${barra(entrada)}
          ${interpretar(entrada, av).map((l) => html`<p class="campo__ajuda">${l}</p>`)}
          ${conferido && html`<div class="aviso aviso--amarelo" id="sh-conferido">${conferido}</div>`}
        </section>
        <section class="cartao pilha pilha--pequena">
          <h2 class="btu__secao btu__secao--titulo">A conta</h2>
          <table class="btu__tabela" id="sh-conta">
            <tr><td>Pressão ${sh ? 'de baixa' : 'de alta'} (manométrica)</td><td>${formatarNumero(entrada.pressao, casas)} ${rotuloDaUnidade(entrada.unidade)}</td></tr>
            <tr><td>Saturação do ${entrada.gas} (${sh ? 'vapor' : 'líquido'})</td><td>${formatarNumero(entrada.tsat, 1)} °C</td></tr>
            <tr><td>Tubo de ${sh ? 'sucção' : 'líquido'}</td><td>${formatarNumero(entrada.tubo, 1)} °C</td></tr>
            <tr><td><strong>${sh ? 'Tubo − saturação' : 'Saturação − tubo'}</strong></td><td><strong>${formatarNumero(entrada.k, 1)} K</strong></td></tr>
          </table>
        </section>
        <p class="campo__ajuda">Confira sempre com o manual do fabricante. Tabelas de pressão e temperatura com diferença de até cerca de 0,5 K entre fontes.</p>
        ${botao({ texto: 'Enviar pelo WhatsApp', variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true, href: linkWhatsapp('', texto), externo: true, id: 'sh-enviar' })}
        <div class="btu__linha">
          ${botao({ texto: 'Refazer', variante: 'secundario', bloco: true, acao: 'refazer' })}
          ${botao({ texto: 'Como calculamos', variante: 'secundario', bloco: true, acao: 'como' })}
        </div>
      </div>`, () => {
      aplicarPosicoes();
      try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); raiz.querySelector('#sh-topo')?.focus({ preventScroll: true }); } catch { /* sem rolagem */ }
      return aoClicar(raiz, { refazer: desenharFormulario, como: () => desenharComo(() => desenharResultado(entrada, conferido)) });
    });
  }

  // O CSP bloqueia style inline: as posições da barra vão por CSSOM (setProperty), não por atributo.
  function aplicarPosicoes() {
    raiz.querySelectorAll('[data-style-esq]').forEach((e) => {
      e.style.setProperty('left', `${(Math.max(0, Number(e.dataset.styleEsq)) / ESCALA_MAX) * 100}%`);
      if (e.dataset.styleLarg) e.style.setProperty('width', `${(Number(e.dataset.styleLarg) / ESCALA_MAX) * 100}%`);
    });
  }

  function desenharComo(voltar) {
    trocarVisao(html`
      ${cabecalho({ titulo: 'Como calculamos' })}
      <div class="pilha">
        <section class="cartao pilha pilha--pequena">
          <table class="btu__tabela" id="sh-como">
            <tr><td>Superaquecimento</td><td>temperatura do tubo de sucção − temperatura de saturação do vapor (orvalho) na pressão de baixa</td></tr>
            <tr><td>Sub-resfriamento</td><td>temperatura de saturação do líquido (bolha) na pressão de alta − temperatura do tubo de líquido</td></tr>
            <tr><td>Pressão</td><td>manométrica, ao nível do mar (altitude ignorada: erro de cerca de 0,3 K a 1.000 m). Absoluta = manométrica + 14,7 psi (1,013 bar)</td></tr>
            <tr><td>Tabelas</td><td>pressão × temperatura do CERN, conferidas com a carta Arkema/Forane (NIST REFPROP) e cartas Hudson para R-290 e R-600a; entre os pontos, interpolação suave. Diferença típica de até cerca de 0,5 K entre fontes.</td></tr>
            <tr><td>Faixa prática do superaquecimento</td><td>válvula de expansão: normal ${FAIXAS.sh.normal.join(' a ')} K, atenção ${FAIXAS.sh.atencao[0]} a ${FAIXAS.sh.normal[0]} e ${FAIXAS.sh.normal[1]} a ${FAIXAS.sh.atencao[1]} K. Capilar ou pistão: sem faixa, use a tabela do fabricante.</td></tr>
            <tr><td>Faixa prática do sub-resfriamento</td><td>normal ${FAIXAS.sc.normal.join(' a ')} K, atenção ${FAIXAS.sc.atencao[0]} a ${FAIXAS.sc.normal[0]} e ${FAIXAS.sc.normal[1]} a ${FAIXAS.sc.atencao[1]} K</td></tr>
            <tr><td>Meta do fabricante</td><td>normal até 2 K de diferença, atenção até 4 K, fora acima disso</td></tr>
            <tr><td>Bloqueios</td><td>pressão fora da tabela, pressão que não combina com sucção ou líquido, resultado negativo ou acima de ${LIMITES.bloquearAcimaDe} K; acima de ${LIMITES.confirmarAcimaDe} K pede conferência</td></tr>
          </table>
          <p class="campo__ajuda">É uma ajuda de bancada, não um diagnóstico. Zeotrópicos (R-407C, R-404A): sucção usa o orvalho e líquido usa a bolha.</p>
        </section>
        ${botao({ texto: 'Voltar ao resultado', variante: 'secundario', bloco: true, acao: 'voltar-resultado' })}
      </div>`, () => aoClicar(raiz, { 'voltar-resultado': voltar }));
  }

  await carregarEstilos();
  desenharFormulario();
  return () => { desligar(); };
}
