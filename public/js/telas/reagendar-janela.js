// =============================================================================
// Pacote 72 — janela "Reagendar" de UM serviço (dia + hora, com aviso de técnico ocupado)
// =============================================================================
// Abre com o dia e a hora atuais do serviço; o botão Reagendar só acende quando algo muda.
// Se o técnico já estiver ocupado, aparece o aviso e o botão vira "Reagendar mesmo assim".
// Só administrador. Quem chama grava (reagendarServicoDaVisita) e oferece o aviso pelo WhatsApp.
// =============================================================================

import { html, criarJanela } from '../nucleo/ui.js';
import { paraISO, formatarHora } from '../dominio/datas.js';

/**
 * @param {object} o
 * @param {string} o.nomeDoServico
 * @param {Date}   o.quandoAtual
 * @param {(data:string, hora:string)=>Promise<string>} o.conferir  devolve o aviso de conflito ('' = livre)
 * @returns {Promise<{data:string, hora:string, forcar:boolean}|null>}
 */
export function pedirNovoHorario({ nomeDoServico, quandoAtual, conferir }) {
  return new Promise((resolver) => {
    const janela = criarJanela();
    const diaAtual = paraISO(quandoAtual);
    const horaAtual = formatarHora(quandoAtual);
    janela.setAttribute('data-reagendar', '');
    janela.innerHTML = String(html`
      <h2>Reagendar ${nomeDoServico ? `“${nomeDoServico}”` : 'o serviço'}</h2>
      <div class="campo"><label class="campo__rotulo" for="rea-dia">Dia</label><input class="campo__entrada" id="rea-dia" type="date" value="${diaAtual}" data-dia></div>
      <div class="campo"><label class="campo__rotulo" for="rea-hora">Hora</label><input class="campo__entrada" id="rea-hora" type="time" value="${horaAtual}" data-hora></div>
      <p class="aviso aviso--amarelo" data-conflito hidden role="status"></p>
      <div class="janela__acoes">
        <button type="button" class="botao botao--bloco" data-resposta="sim" disabled>Reagendar</button>
        <button type="button" class="botao botao--bloco botao--secundario" data-resposta="nao">Fechar</button>
      </div>`);
    const campoDia = janela.querySelector('[data-dia]');
    const campoHora = janela.querySelector('[data-hora]');
    const caixa = janela.querySelector('[data-conflito]');
    const confirmar = janela.querySelector('[data-resposta="sim"]');
    let conflito = false;
    let vez = 0;
    const atualizar = async () => {
      const minha = ++vez;
      const mudou = Boolean(campoDia.value) && Boolean(campoHora.value) && (campoDia.value !== diaAtual || campoHora.value !== horaAtual);
      conflito = false;
      caixa.hidden = true;
      confirmar.textContent = 'Reagendar';
      confirmar.disabled = !mudou;
      if (!mudou) return;
      let aviso = '';
      try { aviso = await conferir(campoDia.value, campoHora.value); } catch { aviso = ''; } // sem rede: a gravação confere de novo
      if (minha !== vez) return;
      if (aviso) {
        conflito = true;
        caixa.textContent = aviso;
        caixa.hidden = false;
        confirmar.textContent = 'Reagendar mesmo assim';
      }
    };
    campoDia.addEventListener('input', atualizar);
    campoHora.addEventListener('input', atualizar);
    let resposta = null;
    janela.addEventListener('click', (e) => {
      const b = e.target.closest('[data-resposta]');
      if (!b || b.disabled) return;
      if (b.dataset.resposta === 'sim') resposta = { data: campoDia.value, hora: campoHora.value, forcar: conflito };
      janela.close();
    });
    janela.addEventListener('close', () => { janela.remove(); resolver(resposta); });
    janela.showModal();
  });
}
