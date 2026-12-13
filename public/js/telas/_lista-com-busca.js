// =============================================================================
// CAMPO DE SELEÇÃO QUE ABRE A LISTA POR CIMA (Pacote 56)
// =============================================================================
// Parece um campo de formulário. Ao tocar, sobe uma lista de baixo com busca, o item escolhido marcado e a saída
// "Usar o que digitei" para um valor que não está na lista. O valor vai num campo escondido (name = nome), então
// lerCampos, os erros por campo e o "Voltar e editar" funcionam como em qualquer outro campo.
// =============================================================================

import { html, criarJanela } from '../nucleo/ui.js';

const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Marcação do campo. valor = o que já estava escolhido (ou ''). */
export function campoListaComBusca({ nome, rotulo, valor = '', vazio = 'Escolha' }) {
  return html`
    <div class="campo" data-campo="${nome}">
      <span class="campo__rotulo" id="rotulo-${nome}">${rotulo}</span>
      <button type="button" class="campo__entrada seletor-campo" id="campo-${nome}" data-acao="abrir-lista" aria-haspopup="dialog" aria-labelledby="rotulo-${nome} texto-${nome}">
        <span id="texto-${nome}" class="seletor-campo__texto ${valor ? '' : 'seletor-campo__texto--vazio'}">${valor || vazio}</span>
        <span class="seletor-campo__seta" aria-hidden="true">▾</span>
      </button>
      <input type="hidden" name="${nome}" value="${valor}" />
    </div>`;
}

/**
 * Liga o campo: opcoes = lista de textos (ou função que devolve a lista no momento de abrir). maximo = tamanho do texto livre.
 * O valor escolhido fica em form.elements[nome]. Com `aoEscolher`, o campo vira um "adicionar": cada escolha é entregue
 * à função e o campo não guarda valor (usado para escolher vários serviços). `depoisDeEscolher(valor)` avisa depois que o valor do campo mudou. Com `livre: false`, só vale o que está na lista. Enter escolhe a primeira sugestão; texto livre só se nada combinar.
 */
export function ligarListaComBusca(form, nome, { opcoes, titulo, vazio = 'Escolha', maximo = 60, outro = 'Outro (digitar)', livre = true, aoEscolher = null, depoisDeEscolher = null }) {
  const campo = form.querySelector(`[data-campo="${nome}"]`);
  const botao = campo.querySelector('.seletor-campo');
  const escondido = campo.querySelector(`input[name="${nome}"]`);
  const texto = campo.querySelector('.seletor-campo__texto');

  function escolher(valor) {
    if (aoEscolher) { aoEscolher(valor); return; }
    escondido.value = valor;
    texto.textContent = valor || vazio;
    texto.classList.toggle('seletor-campo__texto--vazio', !valor);
    campo.classList.remove('campo--erro');
    campo.querySelector('.campo__erro')?.remove();
    depoisDeEscolher?.(valor);
  }

  botao.addEventListener('click', () => {
    const janela = criarJanela();
    janela.classList.add('janela--lista');
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">${titulo}</h2>
      <input class="campo__entrada" type="search" data-busca placeholder="Buscar ou digitar" maxlength="${maximo}" autocomplete="off" aria-label="Buscar" />
      <div class="lista-opcoes" data-lista></div>`);
    const lista = janela.querySelector('[data-lista]');
    const todas = typeof opcoes === 'function' ? opcoes() : opcoes;
    const busca = janela.querySelector('[data-busca]');

    function desenhar() {
      const termo = busca.value.trim();
      const n = normalizar(termo);
      const filtradas = todas.filter((o) => n === '' || normalizar(o).includes(n));
      const igual = todas.some((o) => normalizar(o) === n);
      lista.innerHTML = String(html`
        ${filtradas.map((o) => html`<button type="button" class="lista-opcoes__item ${o === escondido.value ? 'lista-opcoes__item--marcada' : ''}" data-valor="${o}">${o}${o === escondido.value ? html`<span aria-hidden="true">✓</span>` : ''}</button>`)}
        ${!livre ? (filtradas.length === 0 ? html`<p class="texto-suave">Nada encontrado.</p>` : '') : termo && !igual
          ? html`<button type="button" class="lista-opcoes__item lista-opcoes__item--extra" data-valor="${termo}">+ Usar “${termo}”</button>`
          : (termo === '' ? html`<button type="button" class="lista-opcoes__item lista-opcoes__item--extra" data-digitar>+ ${outro}</button>` : '')}`);
    }

    janela.addEventListener('click', (e) => {
      if (e.target.closest('[data-digitar]')) { busca.focus(); return; }
      const item = e.target.closest('[data-valor]');
      if (item) { escolher(item.dataset.valor); janela.close(); }
    });
    busca.addEventListener('input', desenhar);
    busca.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const termo = busca.value.trim();
      // Enter escolhe a igual ou, senão, a primeira sugestão; texto livre só quando nada da lista combina (ou pelo botão "+ Usar")
      const achada = todas.find((o) => normalizar(o) === normalizar(termo)) || todas.find((o) => normalizar(o).includes(normalizar(termo)));
      if (termo && (achada || livre)) { escolher(achada || termo); janela.close(); }
    });
    janela.addEventListener('close', () => { janela.remove(); botao.focus(); });
    desenhar();
    janela.showModal();
  });
}
