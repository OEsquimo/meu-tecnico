// =============================================================================
// JANELA: anotar ou editar um compromisso da Agenda (Pacote 87)
// =============================================================================
// Campos: hora (opcional), texto e "repetir todo mês". Ao editar, também "Excluir".
// Devolve { acao: 'salvar', dados } | { acao: 'excluir' } | null (voltou).
// =============================================================================

import { html, criarJanela } from '../nucleo/ui.js';
import { formatarDiaExtenso } from '../dominio/datas.js';
import { validarCompromisso, MAX_TEXTO } from '../dominio/compromissos.js';

export function abrirCompromisso({ data, compromisso = null }) {
  return new Promise((resolver) => {
    const janela = criarJanela();
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    const editando = !!compromisso;
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">${editando ? 'Compromisso' : 'Anotar compromisso'}</h2>
      <p class="texto-suave">${formatarDiaExtenso(data)}</p>
      <form id="form-compromisso" novalidate class="pilha pilha--pequena">
        <div class="campo"><label class="campo__rotulo" for="comp-texto">O que é?</label>
          <input class="campo__entrada" id="comp-texto" name="texto" type="text" maxlength="${MAX_TEXTO}" value="${compromisso?.texto || ''}" placeholder="Ex.: Reunião com fornecedor" autocomplete="off" />
          <p class="campo__erro" data-erro="texto" role="alert" hidden></p></div>
        <div class="campo"><label class="campo__rotulo" for="comp-hora">Hora <span class="campo__opcional">(opcional)</span></label>
          <input class="campo__entrada" id="comp-hora" name="hora" type="time" value="${compromisso?.hora || ''}" />
          <p class="campo__erro" data-erro="hora" role="alert" hidden></p></div>
        <label class="comp-repete"><input type="checkbox" name="repete" ${compromisso?.repete === 'mensal' ? 'checked' : ''} /> Repetir todo mês neste dia</label>
        <div class="janela__acoes">
          <button type="submit" class="botao botao--bloco">Salvar</button>
          ${editando ? html`<button type="button" class="botao botao--bloco botao--secundario botao--perigo" data-resposta="excluir">Excluir compromisso</button>` : ''}
          <button type="button" class="botao botao--bloco botao--secundario" data-resposta="voltar">Voltar</button>
        </div>
      </form>`);
    let resposta = null;
    const form = janela.querySelector('form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const { erros, dados } = validarCompromisso({ data, hora: f.get('hora'), texto: f.get('texto'), repete: f.get('repete') === 'on' });
      for (const campo of ['texto', 'hora']) {
        const p = janela.querySelector(`[data-erro="${campo}"]`);
        p.hidden = !erros[campo]; p.textContent = erros[campo] || '';
      }
      if (Object.keys(erros).length) return;
      resposta = { acao: 'salvar', dados };
      janela.close();
    });
    janela.addEventListener('click', (e) => {
      const b = e.target.closest('[data-resposta]');
      if (!b) return;
      if (b.dataset.resposta === 'excluir') resposta = { acao: 'excluir' };
      janela.close();
    });
    janela.addEventListener('close', () => { janela.remove(); resolver(resposta); });
    janela.showModal();
  });
}
