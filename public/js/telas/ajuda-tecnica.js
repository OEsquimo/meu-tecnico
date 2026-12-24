// =============================================================================
// TELA: Ajuda técnico — Ferramentas (administrador e técnico)
// =============================================================================
// Início: escolhe a MARCA (obrigatória) e, se quiser, o MODELO (opcional). Abaixo, os guias de bancada.
// Consulta por marca: códigos de erro, sensores e notas, cada dado com fonte (manual, modelo, página) e selo.
// Dados em dominio/ajuda-tecnica-dados.js e dominio/ajuda-tecnica-guias.js. Nada é gravado.
// =============================================================================

import { html, mostrar, aoClicar, aoEnviar, bruto } from '../nucleo/ui.js';
import { cabecalho, campoSelecao, campoTexto, botao, selo, aviso } from '../nucleo/componentes.js';
import { carregarEstilos } from './servicos-comum.js';
import { MARCAS, SELOS, SEM_DADO, acharMarca, acharLinhaDoModelo, buscarCodigo } from '../dominio/ajuda-tecnica-dados.js';
import { GUIAS, DESENHOS, acharGuia } from '../dominio/ajuda-tecnica-guias.js';

const seloDe = (nome) => { const s = SELOS[nome] || SELOS.aproximado; return selo(s.texto, s.tom); };
const fonteTexto = (f) => `${f.manual}, modelo ${f.modelo}, ${f.pagina}`;
const kohm = (n) => `${String(n).replace('.', ',')} kΩ`;

export default async function montar(ctx) {
  const { raiz } = ctx;
  await carregarEstilos();
  const estado = { marca: '', modelo: '' };
  let desligar = () => {};

  function trocar(conteudo, ligar) {
    desligar();
    mostrar(raiz, conteudo);
    desligar = ligar();
    window.scrollTo?.(0, 0);
  }

  // ---------------------------------------------------------------- início
  function inicio() {
    trocar(html`
      ${cabecalho({ titulo: 'Ajuda técnico', subtitulo: 'Ar-condicionado', voltarPara: '#/ferramentas' })}
      <div class="pilha">
        <form id="form-ajuda" class="cartao pilha pilha--pequena" novalidate autocomplete="off">
          ${campoSelecao({ nome: 'marca', rotulo: 'Marca do aparelho', opcoes: MARCAS.map((m) => ({ valor: m.id, rotulo: m.nome })), valor: estado.marca, vazio: 'Escolha a marca' })}
          ${campoTexto({ nome: 'modelo', rotulo: 'Modelo', opcional: true, valor: estado.modelo, placeholder: 'Ex.: FTXB-B, XA81I', maximo: 40, ajuda: 'Com o modelo, o app diz se os dados são confirmados para ele.' })}
          <p class="campo__erro" id="ajuda-erro" role="alert" hidden>Escolha a marca primeiro.</p>
          ${botao({ texto: 'Consultar', tipo: 'submit', bloco: true })}
        </form>
        <h2 class="ajuda__secao">Guias de bancada</h2>
        <div class="pilha pilha--pequena">${GUIAS.map((g) => html`
          <button type="button" class="cartao cartao-link item-lista" data-acao="guia" data-guia="${g.id}">
            <span class="item-lista__textos"><span class="item-lista__titulo">${g.titulo}</span><span class="item-lista__sub">${g.sub}</span></span>
          </button>`)}</div>
        ${aviso({ tom: 'amarelo', texto: 'Cada valor mostra o manual, o modelo e a página de onde veio. O que não está confirmado para o modelo aparece como tal. O app orienta; a decisão de trocar peça é sua, conferindo no manual do aparelho.' })}
      </div>`, () => {
      const form = raiz.querySelector('#form-ajuda');
      aoEnviar(form, () => {
        const d = new FormData(form);
        estado.marca = String(d.get('marca') || '');
        estado.modelo = String(d.get('modelo') || '').trim();
        const erro = raiz.querySelector('#ajuda-erro');
        erro.hidden = !!estado.marca;
        if (estado.marca) marca();
      });
      return aoClicar(raiz, { guia: (el) => guia(el.dataset.guia) });
    });
  }

  // ---------------------------------------------------------------- guia
  function guia(id, tipoEscolhido = null) {
    const g = acharGuia(id);
    if (!g) return inicio();
    const testes = g.escolha && tipoEscolhido ? g.testes.filter((t) => t.tipo === tipoEscolhido) : (g.escolha ? [] : g.testes);
    trocar(html`
      ${cabecalho({ titulo: g.titulo, voltarPara: true })}
      <div class="pilha">
        ${aviso({ tom: 'vermelho', titulo: 'Segurança', texto: g.aviso })}
        ${g.escolha ? html`
          <div class="pilha pilha--pequena">
            <span class="rotulo-pequeno">Qual é o motor?</span>
            ${g.escolha.map((e) => html`
              <button type="button" class="cartao cartao-link item-lista ${tipoEscolhido === e.id ? 'ajuda__escolhido' : ''}" data-acao="tipo" data-tipo="${e.id}">
                <span class="item-lista__textos"><span class="item-lista__titulo">${e.titulo}</span><span class="item-lista__sub">${e.texto}</span></span>
              </button>`)}
          </div>` : ''}
        ${testes.map((t) => html`
          <section class="cartao pilha pilha--pequena ajuda__teste">
            <div class="ajuda__topo"><strong>${t.titulo}</strong> ${seloDe(t.selo)}</div>
            ${t.desenho ? html`<div class="ajuda__desenho">${bruto(DESENHOS[t.desenho])}<p class="campo__ajuda">Desenho ilustrativo, não é de nenhum modelo.</p></div>` : ''}
            <dl class="ajuda__blocos">
              <dt>O que testar</dt><dd>${t.testar}</dd>
              <dt>Instrumento e escala</dt><dd>${t.instrumento}</dd>
              <dt>Resultado esperado</dt><dd>${t.esperado}</dd>
              <dt>O que significa</dt><dd>${t.significa}</dd>
            </dl>
            <p class="campo__ajuda">Fonte: ${t.fonte || 'procedimento geral de bancada, sem valor de modelo'}</p>
          </section>`)}
      </div>`, () => aoClicar(raiz, { voltar: inicio, tipo: (el) => guia(id, el.dataset.tipo) }));
  }

  // ---------------------------------------------------------------- consulta por marca
  function marca(busca = '') {
    const m = acharMarca(estado.marca);
    if (!m) return inicio();
    const achada = estado.modelo ? acharLinhaDoModelo(m, estado.modelo) : null;
    const linhas = achada ? [achada, ...m.linhas.filter((l) => l !== achada)] : m.linhas;
    const resultado = busca ? buscarCodigo(m, busca) : null;
    trocar(html`
      ${cabecalho({ titulo: m.nome, subtitulo: estado.modelo ? `Modelo: ${estado.modelo}` : 'Todos os modelos conhecidos', voltarPara: true })}
      <div class="pilha">
        ${m.linhas.length === 0 ? aviso({ tom: 'amarelo', titulo: SEM_DADO, texto: m.semManual || '' }) : ''}
        ${estado.modelo && m.linhas.length > 0 ? (achada
    ? aviso({ tom: 'verde', texto: `Modelo reconhecido: ${achada.nome}. Os dados desta linha são do manual dela.` })
    : aviso({ tom: 'amarelo', titulo: SEM_DADO, texto: `Não temos manual de "${estado.modelo}". Abaixo, os dados de outras linhas da ${m.nome}: use só como referência (aproximado) e confirme no manual do modelo.` })) : ''}
        ${m.linhas.length > 0 ? html`
          <form id="form-codigo" class="cartao pilha pilha--pequena" novalidate autocomplete="off">
            ${campoTexto({ nome: 'codigo', rotulo: 'Buscar código de erro ou palavra', valor: busca, placeholder: 'Ex.: E6, ventilador, descarga', maximo: 30 })}
            ${botao({ texto: 'Buscar', tipo: 'submit', variante: 'secundario', bloco: true })}
          </form>` : ''}
        ${resultado ? html`
          <section class="cartao pilha pilha--pequena">
            <strong>${resultado.length ? `${resultado.length} resultado(s)` : 'Nada encontrado nesta marca'}</strong>
            ${resultado.map((x) => html`<div class="ajuda__codigo"><span class="ajuda__cod">${x.codigo}</span><span>${x.texto}<br /><small>${x.linha} · ${fonteTexto(x.fonte)}</small></span>${seloDe(achada && x.linha !== achada.nome ? 'aproximado' : x.selo)}</div>`)}
            <button type="button" class="botao botao--secundario botao--bloco" data-acao="limpar">Limpar busca</button>
          </section>` : ''}
        ${!resultado ? linhas.map((l) => linhaHtml(l, achada)) : ''}
      </div>`, () => {
      const form = raiz.querySelector('#form-codigo');
      if (form) aoEnviar(form, () => marca(String(new FormData(form).get('codigo') || '').trim()));
      return aoClicar(raiz, { voltar: inicio, limpar: () => marca('') });
    });
  }

  function linhaHtml(l, achada) {
    const ehAproximado = !!estado.modelo && l !== achada;
    const nivel = (s) => (ehAproximado ? 'aproximado' : s);
    return html`
      <section class="cartao pilha pilha--pequena">
        <h2 class="ajuda__secao">${l.nome}</h2>
        ${l.sensores.length ? html`
          <h3 class="rotulo-pequeno">Sensores de temperatura (a 25 °C)</h3>
          ${l.sensores.map((s) => html`
            <div class="ajuda__sensor">
              <div class="ajuda__topo"><strong>${s.nome}: ${kohm(s.kohm25)}</strong> ${seloDe(nivel(s.selo))}</div>
              ${s.nota ? html`<p class="campo__ajuda">${s.nota}</p>` : ''}
              ${s.tabela ? html`<table class="btu__tabela"><tr><td>°C</td>${s.tabela.map((p) => html`<td>${p[0]}</td>`)}</tr><tr><td>kΩ</td>${s.tabela.map((p) => html`<td>${String(p[1]).replace('.', ',')}</td>`)}</tr></table>` : ''}
              <p class="campo__ajuda">Fonte: ${fonteTexto(s.fonte)}</p>
            </div>`)}` : ''}
        ${l.codigos.length ? html`
          <h3 class="rotulo-pequeno">Códigos de erro</h3>
          ${l.codigos.map((x) => html`<div class="ajuda__codigo"><span class="ajuda__cod">${x.codigo}</span><span>${x.texto}</span>${seloDe(nivel(x.selo))}</div>`)}
          <p class="campo__ajuda">Fonte dos códigos: ${fonteTexto(l.codigos[0].fonte)}</p>` : ''}
        ${l.notas.length ? html`<h3 class="rotulo-pequeno">Anotações do manual</h3>${l.notas.map((n) => html`<p class="ajuda__nota">${n}</p>`)}` : ''}
      </section>`;
  }

  inicio();
}
