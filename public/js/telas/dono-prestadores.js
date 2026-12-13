// =============================================================================
// TELA: Painel do dono — Prestadores (lista) — Pacote 52
// =============================================================================
// Todos os prestadores da rede (quem saiu não aparece). Filtros Todos | Ligados | Pausados e busca.
// =============================================================================

import { textoDoLocal, textoDoRaio } from '../dominio/local.js';
import { html, mostrar, aoClicar, esperarDigitar } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, estadoVazio, selo, itemLista } from '../nucleo/componentes.js';
import { mostrarFalha, seta } from './_auxiliar-admin.js';
import { listarPrestadores } from '../servicos/prestadores.js';
import { filtrarPrestadores, situacaoDoPerfil, resumoDosServicos, ehPrestadorExterno, ROTULOS_DA_SITUACAO, TONS_DA_SITUACAO } from '../dominio/prestadores.js';

export default async function montar(ctx) {
  const { raiz } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Prestadores (Beta)' })}${esqueletos(3)}`);
  let todos;
  try {
    todos = await listarPrestadores();
  } catch (erro) {
    if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar);
    return;
  }
  if (!ctx.ativo()) return;

  const naRede = todos.filter((p) => p.naRede !== false);
  const ligados = naRede.filter((p) => situacaoDoPerfil(p) === 'ligado').length;
  let filtro = 'todos';
  let busca = '';

  function lista() {
    const itens = filtrarPrestadores(todos, { filtro, busca });
    mostrar(raiz.querySelector('#lista-prestadores'), itens.length === 0
      ? estadoVazio({ icone: 'info', titulo: naRede.length === 0 ? 'Nenhum prestador ainda' : 'Nada encontrado', texto: naRede.length === 0 ? 'Cadastre um prestador em "Novo prestador" ou espere um administrador criar o perfil na rede.' : 'Mude o filtro ou a busca.' })
      : html`${itens.map((p) => {
        const sit = situacaoDoPerfil(p);
        return itemLista({
          acao: 'abrir', dados: { id: p.id }, avatarNome: p.nome, titulo: p.nome,
          sub: `${textoDoLocal(p)} · ${textoDoRaio(p)} · ${resumoDosServicos(p)}${ehPrestadorExterno(p) ? ' · só WhatsApp' : ''}`,
          direita: html`${selo(ROTULOS_DA_SITUACAO[sit], TONS_DA_SITUACAO[sit])}${seta}`,
        });
      })}`);
  }

  const chip = (id, texto) => botao({ texto, pequeno: true, acao: 'filtro', dados: { filtro: id }, variante: filtro === id ? 'primario' : 'secundario' });
  function desenhar() {
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Prestadores (Beta)' })}
      <div class="pilha">
        <div class="linha-campos">
          ${botao({ texto: 'Novo prestador', href: '#/dono/prestadores/novo', iconeNome: 'mais' })}
          ${botao({ texto: 'Oportunidades', variante: 'secundario', href: '#/dono/oportunidades' })}
        </div>
        <div class="chips chips--linha" role="tablist">${chip('todos', `Todos (${naRede.length})`)}${chip('ligados', `Ligados (${ligados})`)}${chip('pausados', `Pausados (${naRede.length - ligados})`)}</div>
        <div class="campo"><input class="campo__entrada" id="busca-prestador" type="search" placeholder="Buscar nome ou cidade" value="${busca}" autocomplete="off" aria-label="Buscar prestador" /></div>
        <div id="lista-prestadores" class="pilha"></div>
      </div>`);
    lista();
    raiz.querySelector('#busca-prestador').addEventListener('input', esperarDigitar((e) => { busca = e.target.value; lista(); }));
  }
  desenhar();
  aoClicar(raiz, {
    filtro: (el) => { filtro = el.dataset.filtro; desenhar(); },
    abrir: (el) => { location.hash = `#/dono/prestadores/${el.dataset.id}`; },
  });
}
