// =============================================================================
// JANELAS DA FOLGA (Pacote 47) — marcar folga e avisar dos agendamentos que já existem
// =============================================================================
// Só desenham e pedem confirmação; guardar no banco é com quem chama (telas/folgas-equipe.js).
// =============================================================================

import { html, criarJanela, lerCampos, mostrarErrosNosCampos, limparErros } from '../nucleo/ui.js';
import { campoTexto, campoPilulas, interruptor } from '../nucleo/componentes.js';
import { formatarDataBR, formatarHora } from '../dominio/datas.js';
import {
  TIPOS_DE_FOLGA, TIPOS_DE_FOLGA_DA_EQUIPE, DIAS_PARA_FOLGA_FIXA, EQUIPE,
  validarFolgaPeriodo, validarFolgaFixa, agendamentosNaFolga, limiteDaBuscaDeAgendamentos,
} from '../dominio/folgas.js';

const MAXIMO_NO_AVISO = 8;

/**
 * Janela "Folga de <nome>". `pessoa`: { uid, nome } ou { uid: '*', nome: 'Toda a equipe' }.
 * Motivo, primeiro dia e último dia (opcional); para uma pessoa há também "Repetir toda semana".
 * `buscarAgendados(de, ate)` devolve os serviços agendados no período, para o aviso (nenhum é alterado).
 * Devolve null (voltou) ou { tipo: 'periodo'|'fixa', dados } já validado.
 */
export function abrirJanelaDeFolga({ pessoa, data, hoje, expediente = null, buscarAgendados }) {
  return new Promise((resolver) => {
    const daEquipe = pessoa.uid === EQUIPE;
    const janela = criarJanela();
    janela.classList.add('janela--folga');
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">${daEquipe ? 'Toda a equipe' : `Folga de ${pessoa.nome}`}</h2>
      <form id="form-folga" novalidate>
        <div data-parte="periodo">
          ${campoPilulas({ nome: 'tipo', rotulo: 'Motivo', valor: daEquipe ? 'feriado' : 'folga', opcoes: daEquipe ? TIPOS_DE_FOLGA_DA_EQUIPE : TIPOS_DE_FOLGA })}
        </div>
        <div data-parte="dias" hidden>
          ${campoPilulas({ nome: 'dias', rotulo: 'Dias da semana', multiplo: true, valor: [], opcoes: DIAS_PARA_FOLGA_FIXA })}
        </div>
        ${campoTexto({ nome: 'de', rotulo: 'Primeiro dia', tipo: 'date', valor: data, minimo: hoje })}
        <div data-parte="ultimo">
          ${campoTexto({ nome: 'ate', rotulo: 'Último dia (se for mais de um)', tipo: 'date', opcional: true, ajuda: 'Em branco: só o primeiro dia.', minimo: hoje })}
        </div>
        ${daEquipe ? html`<p class="texto-suave texto-pequeno">Nesse período ninguém é oferecido para agendar.</p>` : interruptor({ nome: 'repetir', titulo: 'Repetir toda semana', descricao: 'Ex.: todo sábado e domingo.', marcado: false })}
        <div data-erros-gerais></div>
        <div class="janela__acoes">
          <button type="submit" class="botao botao--bloco">Salvar folga</button>
          <button type="button" class="botao botao--bloco botao--secundario" data-resposta="voltar">Voltar</button>
        </div>
      </form>`);

    const form = janela.querySelector('#form-folga');
    let resultado = null;
    let ocupado = false;
    const parte = (nome) => janela.querySelector(`[data-parte="${nome}"]`);
    const repetindo = () => Boolean(form.querySelector('input[name="repetir"]')?.checked);
    // "Repetir toda semana" troca o motivo pelos dias da semana e esconde o último dia; o primeiro dia vira "A partir de".
    function atualizar() {
      const rep = repetindo();
      parte('periodo').hidden = rep;
      parte('dias').hidden = !rep;
      parte('ultimo').hidden = rep;
      const rotulo = form.querySelector('[data-campo="de"] label, [data-campo="de"] .campo__rotulo');
      if (rotulo) rotulo.textContent = rep ? 'A partir de' : 'Primeiro dia';
    }
    form.addEventListener('change', (e) => { if (e.target.name === 'repetir') { limparErros(form); atualizar(); } });

    const lerDias = () => [...form.querySelectorAll('input[name="dias"]:checked')].map((i) => Number(i.value));

    async function salvar() {
      if (ocupado) return;
      limparErros(form);
      const c = lerCampos(form);
      const v = repetindo()
        ? validarFolgaFixa({ tecnicoUid: pessoa.uid, dias: lerDias(), de: c.de, ate: '' }, hoje)
        : validarFolgaPeriodo({ tecnicoUid: pessoa.uid, tipo: c.tipo, de: c.de, ate: c.ate }, hoje);
      if (!v.valido) { mostrarErrosNosCampos(form, v.erros); return; }
      ocupado = true;
      try {
        const achados = agendamentosNaFolga(v.dados, pessoa.uid, await buscarAgendados(v.dados.de, limiteDaBuscaDeAgendamentos(v.dados)), expediente);
        if (achados.length > 0 && !await avisarDeAgendamentos({ nome: pessoa.nome, achados, daEquipe })) { ocupado = false; return; }
      } catch (erro) {
        ocupado = false;
        mostrarErrosNosCampos(form, { geral: erro?.message || 'Não foi possível conferir os agendamentos. Tente de novo.' });
        return;
      }
      resultado = { tipo: repetindo() ? 'fixa' : 'periodo', dados: v.dados };
      janela.close();
    }

    form.addEventListener('submit', (e) => { e.preventDefault(); salvar(); });
    janela.addEventListener('click', (e) => { if (e.target.closest('[data-resposta=voltar]')) janela.close(); });
    janela.addEventListener('close', () => { janela.remove(); resolver(resultado); });
    janela.showModal();
  });
}

/** "Já há agendamentos nesse período": lista e pergunta. Salvar não muda nenhum deles. Devolve true para "Salvar mesmo assim". */
export function avisarDeAgendamentos({ nome, achados, daEquipe = false }) {
  return new Promise((resolver) => {
    const janela = criarJanela();
    janela.classList.add('janela--folga');
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    const mostrados = achados.slice(0, MAXIMO_NO_AVISO);
    const linha = (a) => {
      const cliente = a.servico.clienteNome || '';
      return `${formatarDataBR(a.iso).slice(0, 5)} às ${formatarHora(a.dataAgendada)}${cliente ? ` · ${cliente}` : ''}`;
    };
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">Já há ${achados.length === 1 ? '1 agendamento' : `${achados.length} agendamentos`} nesse período</h2>
      <p class="texto-suave">${daEquipe ? 'A equipe tem' : `${nome} tem`} agendamento${achados.length === 1 ? '' : 's'} nos dias da folga:</p>
      <ul class="lista-simples">${mostrados.map((a) => html`<li>${linha(a)}</li>`)}</ul>
      ${achados.length > mostrados.length && html`<p class="texto-suave">e mais ${achados.length - mostrados.length}.</p>`}
      <p class="texto-suave">Salvar a folga não muda esses agendamentos. Reagende ou troque o técnico depois.</p>
      <div class="janela__acoes">
        <button type="button" class="botao botao--bloco" data-resposta="sim">Salvar mesmo assim</button>
        <button type="button" class="botao botao--bloco botao--secundario" data-resposta="nao">Voltar</button>
      </div>`);
    let resposta = false;
    janela.addEventListener('click', (e) => {
      const b = e.target.closest('[data-resposta]');
      if (!b) return;
      resposta = b.dataset.resposta === 'sim';
      janela.close();
    });
    janela.addEventListener('close', () => { janela.remove(); resolver(resposta); });
    janela.showModal();
  });
}
