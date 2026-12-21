// =============================================================================
// TELA: Tipos de serviço (Pacote 80, navegação nova no Pacote 81)
// =============================================================================
// Duas telas no mesmo arquivo:
//  1) /tipos-servico — só as áreas/equipamentos (nome + "N serviços · M desativados" + ›) e "+ Adicionar área ou equipamento".
//  2) /tipos-servico/area/:nome — os serviços daquele equipamento, uma linha cada ("Nome · preço"), com ⋮ (Editar, Excluir) e um
//     quadrado no fim (marcado = ativado, o cliente vê; desmarcado = desativado, fica apagado no fim, sob "Desativados").
//     O ⋮ do topo edita o nome ou exclui o equipamento; "+ Serviço" fica fixo embaixo. Retorno e duração: só em ⋮ → Editar.
// Administrador: serviços da empresa (equipamento, preço, retorno, duração, status).
// Dono (/dono/tipos-servico): a lista padrão do app — só nome, equipamento e status (extras.escopo = 'dono').
// =============================================================================

import { html, mostrar, aoClicar, confirmar, escolher, pedirTexto, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, itemLista, estadoVazio } from '../nucleo/componentes.js';
import { seta } from './_auxiliar-admin.js';
import { empresaId } from '../nucleo/sessao.js';
import { listarPrecos } from '../servicos/precos.js';
import { criarTipo, atualizarTipo, excluirTipo } from '../servicos/tiposServico.js';
import { catalogoPadraoDoApp, gravarCatalogoPadrao, migrarCatalogoAntigo } from '../servicos/catalogo.js';
import { formatarReais } from '../dominio/dinheiro.js';
import {
  catalogoDosTipos, equipamentoDoTipo, mesmoNome, normalizarCatalogo, validarNomeDoEquipamento, adicionarEquipamento, renomearEquipamento,
  excluirEquipamento, alternarServico, excluirServico, MAXIMO_EQUIPAMENTOS,
} from '../dominio/catalogo-servicos.js';

export default async function montar(ctx) {
  const { raiz, sessao, ir } = ctx;
  const doDono = ctx.extras?.escopo === 'dono';
  const base = doDono ? '#/dono/tipos-servico' : '#/tipos-servico';
  const voltarPara = doDono ? '#/dono/oportunidades' : '#/administrativa';
  let nomeDaArea = ctx.params?.nome ? decodeURIComponent(ctx.params.nome) : '';

  let precos = {};
  let catalogo = []; // dono: a lista padrão do app (com os desativados)
  if (doDono) catalogo = await catalogoPadraoDoApp();
  else {
    await migrarCatalogoAntigo(empresaId());
    precos = await listarPrecos(empresaId()).catch(() => ({}));
  }

  /** Grupos { nome, linhas: [{ chave, nome, ativo, sub, href }] } no formato único das duas telas. */
  function grupos() {
    if (doDono) {
      return normalizarCatalogo(catalogo).map((i) => ({
        nome: i.nome,
        linhas: [...i.servicos.map((n) => ({ nome: n, ativo: true })), ...i.inativos.map((n) => ({ nome: n, ativo: false }))]
          .map((l) => ({ ...l, chave: `${i.nome}~${l.nome}`, href: `${base}/${encodeURIComponent(`${i.nome}~${l.nome}`)}`, preco: '' })),
      }));
    }
    const tipos = [...sessao.tipos].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
    return catalogoDosTipos(tipos, precos).map((i) => ({
      nome: i.nome,
      linhas: tipos.filter((t) => mesmoNome(equipamentoDoTipo(t), i.nome)).map((t) => ({
        chave: t.id, nome: t.nome, ativo: t.ativo !== false, href: `${base}/${encodeURIComponent(t.id)}`,
        preco: Number.isInteger(precos[t.id]) ? formatarReais(precos[t.id]) : 'a combinar',
      })),
    }));
  }

  const quando = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const caminhoDaArea = (n) => `${base.slice(1)}/area/${encodeURIComponent(n)}`;

  function desenharAreas() {
    const lista = grupos();
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Tipos de serviço', subtitulo: doDono ? 'Lista padrão dos formulários do dono' : 'O que você faz para os clientes', voltarPara })}
      <div class="pilha">
        ${lista.length === 0 && estadoVazio({ icone: 'ferramenta', titulo: 'Nada cadastrado', texto: 'Adicione uma área ou equipamento para criar os serviços.' })}
        ${lista.map((g) => {
          const off = g.linhas.filter((l) => !l.ativo).length;
          const sub = [quando(g.linhas.length - off, 'serviço', 'serviços'), off > 0 ? quando(off, 'desativado', 'desativados') : ''].filter(Boolean).join(' · ');
          return itemLista({ href: `${base}/area/${encodeURIComponent(g.nome)}`, titulo: g.nome, sub, direita: seta });
        })}
      </div>
      ${lista.length < MAXIMO_EQUIPAMENTOS && html`<div class="barra-selecao">${botao({ texto: '+ Adicionar área ou equipamento', variante: 'secundario', bloco: true, acao: 'novo-equipamento' })}</div>`}`);
  }

  function desenharServicos() {
    const g = grupos().find((x) => mesmoNome(x.nome, nomeDaArea));
    if (!g) {
      mostrar(raiz, html`
        ${cabecalho({ titulo: 'Tipos de serviço', voltarPara: `#${base}` })}
        ${estadoVazio({ icone: 'info', titulo: 'Sem serviços', texto: 'Esta área ou equipamento não tem serviços (ou foi excluído).', acao: botao({ texto: 'Ver todos', href: `#${base}` }) })}`);
      return;
    }
    nomeDaArea = g.nome;
    const ativos = g.linhas.filter((l) => l.ativo);
    const desativados = g.linhas.filter((l) => !l.ativo);
    const linha = (l) => html`
      <div class="servico-linha ${l.ativo ? '' : 'servico-linha--desativado'}" data-grupo="${g.nome}" data-servico="${l.nome}">
        ${itemLista({ href: l.href, titulo: l.preco ? `${l.nome} · ${l.preco}` : l.nome })}
        ${botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', pequeno: true, acao: 'menu-servico', dados: { chave: l.chave, equipamento: g.nome, nome: l.nome }, rotulo: `Mais opções de ${l.nome}` })}
        <button type="button" class="quadrado-ativo" role="checkbox" aria-checked="${l.ativo ? 'true' : 'false'}" aria-label="${l.ativo ? 'Desativar' : 'Ativar'} ${l.nome}" data-acao="alternar" data-chave="${l.chave}" data-equipamento="${g.nome}" data-nome="${l.nome}">${l.ativo ? '✓' : ''}</button>
      </div>`;
    mostrar(raiz, html`
      ${cabecalho({
        titulo: g.nome,
        subtitulo: quando(ativos.length, 'serviço', 'serviços'),
        voltarPara: `#${base}`,
        acaoDireita: botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', pequeno: true, acao: 'menu-equipamento', dados: { nome: g.nome }, rotulo: `Mais opções de ${g.nome}` }),
      })}
      <div class="pilha pilha--pequena">
        ${g.linhas.length === 0 && estadoVazio({ icone: 'ferramenta', titulo: 'Nenhum serviço', texto: 'Toque em "+ Serviço" para criar o primeiro.' })}
        ${ativos.map(linha)}
        ${desativados.length > 0 && html`<h2 class="grupo-equipamento__nome grupo-equipamento__nome--separador">Desativados</h2>`}
        ${desativados.map(linha)}
        ${!doDono && g.linhas.length > 0 && html`<p class="texto-suave">Retorno e duração de cada serviço aparecem ao tocar em ⋮ → Editar.</p>`}
      </div>
      <div class="barra-selecao">${botao({ texto: '+ Serviço', variante: 'secundario', bloco: true, href: `${base}/novo?equipamento=${encodeURIComponent(g.nome)}` })}</div>`);
  }

  const desenhar = () => (nomeDaArea ? desenharServicos() : desenharAreas());

  async function salvarCatalogo(novos) {
    try { await gravarCatalogoPadrao(novos); catalogo = normalizarCatalogo(novos); desenhar(); } catch (erro) { mostrarErro(erro); }
  }
  async function perguntarNome(titulo, valor, validar) {
    let mensagem = '';
    let digitado = valor;
    for (;;) {
      digitado = await pedirTexto({ titulo, mensagem, rotulo: 'Nome da área ou equipamento', valor: digitado, maximo: 40 });
      if (digitado === null) return null;
      const r = validar(digitado);
      if (r.valido) return r.dados;
      mensagem = r.erro;
    }
  }
  const catalogoAtual = () => (doDono ? catalogo : catalogoDosTipos(sessao.tipos, precos));

  desenhar();

  return aoClicar(raiz, {
    alternar: async (el) => {
      try {
        if (doDono) { await salvarCatalogo(alternarServico(catalogo, el.dataset.equipamento, el.dataset.nome)); return; }
        const t = sessao.tipos.find((x) => x.id === el.dataset.chave);
        if (!t) return;
        await atualizarTipo(empresaId(), t, { nome: t.nome, geraRetorno: t.geraRetorno, retornoPadraoMeses: t.retornoPadraoMeses, ativo: t.ativo === false });
        desenhar();
      } catch (erro) { mostrarErro(erro); }
    },
    'menu-servico': async (el) => {
      const { chave, equipamento, nome } = el.dataset;
      const r = await escolher({ titulo: nome, opcoes: [{ id: 'editar', rotulo: 'Editar' }, { id: 'excluir', rotulo: 'Excluir', perigo: true }], cancelar: 'Fechar' });
      if (r === 'editar') { ir(`${base.slice(1)}/${encodeURIComponent(chave)}`); return; }
      if (r !== 'excluir') return;
      const ok = await confirmar({ titulo: `Excluir "${nome}"?`, mensagem: 'Os serviços já feitos continuam no histórico com este nome. Se só quer esconder do cliente, desative no quadrado. Não dá para desfazer.', confirmar: 'Excluir', perigo: true });
      if (!ok) return;
      try {
        if (doDono) await salvarCatalogo(excluirServico(catalogo, equipamento, nome));
        else { await excluirTipo(empresaId(), chave); toast('Serviço excluído.', 'sucesso'); desenhar(); }
      } catch (erro) { mostrarErro(erro); }
    },
    'menu-equipamento': async (el) => {
      const nome = el.dataset.nome;
      const r = await escolher({ titulo: nome, opcoes: [{ id: 'editar', rotulo: 'Editar nome' }, { id: 'excluir', rotulo: 'Excluir área ou equipamento', perigo: true }], cancelar: 'Fechar' });
      if (r === 'editar') {
        const novo = await perguntarNome('Editar nome', nome, (t) => validarNomeDoEquipamento(t, catalogoAtual(), nome));
        if (!novo || novo === nome) return;
        try {
          if (doDono) await gravarCatalogoPadrao(renomearEquipamento(catalogo, nome, novo));
          else {
            for (const t of sessao.tipos.filter((x) => mesmoNome(equipamentoDoTipo(x), nome))) await atualizarTipo(empresaId(), t, { nome: t.nome, geraRetorno: t.geraRetorno, retornoPadraoMeses: t.retornoPadraoMeses, equipamento: novo });
          }
          ir(caminhoDaArea(novo));
        } catch (erro) { mostrarErro(erro); }
      } else if (r === 'excluir') {
        const ok = await confirmar({ titulo: `Excluir ${nome}?`, mensagem: 'O equipamento e todos os serviços dele saem da lista e do formulário. Serviços já feitos, clientes e aparelhos não mudam.', confirmar: 'Excluir', perigo: true });
        if (!ok) return;
        try {
          if (doDono) await gravarCatalogoPadrao(excluirEquipamento(catalogo, nome));
          else for (const t of sessao.tipos.filter((x) => mesmoNome(equipamentoDoTipo(x), nome))) await excluirTipo(empresaId(), t.id);
          ir(base.slice(1));
        } catch (erro) { mostrarErro(erro); }
      }
    },
    'novo-equipamento': async () => {
      try {
        if (doDono) {
          const nome = await perguntarNome('Nova área ou equipamento', '', (t) => validarNomeDoEquipamento(t, catalogo));
          if (nome) { await gravarCatalogoPadrao(adicionarEquipamento(catalogo, nome)); ir(caminhoDaArea(nome)); }
          return;
        }
        // Administrador: escolhe um equipamento da lista padrão do app (já vem com os serviços, sem preço nem retorno) ou digita outro.
        const padrao = (await catalogoPadraoDoApp()).filter((i) => i.servicos.length > 0 && !sessao.tipos.some((t) => mesmoNome(equipamentoDoTipo(t), i.nome)));
        const r = await escolher({
          titulo: 'Adicionar área ou equipamento',
          mensagem: padrao.length > 0 ? 'Escolha um da lista (já vem com os serviços) ou crie outro.' : '',
          opcoes: [...padrao.map((i) => ({ id: `p:${i.nome}`, rotulo: i.nome })), { id: 'outro', rotulo: 'Outra área ou equipamento…' }],
          cancelar: 'Fechar',
        });
        if (r === 'outro') {
          const nome = await perguntarNome('Nova área ou equipamento', '', (t) => validarNomeDoEquipamento(t, catalogoAtual()));
          if (nome) ir(`${base.slice(1)}/novo?equipamento=${encodeURIComponent(nome)}`);
        } else if (typeof r === 'string' && r.startsWith('p:')) {
          const item = padrao.find((i) => i.nome === r.slice(2));
          for (const nome of item.servicos) await criarTipo(empresaId(), { nome, geraRetorno: false, retornoPadraoMeses: 0, equipamento: item.nome });
          toast(`${item.nome} adicionado.`, 'sucesso');
          ir(caminhoDaArea(item.nome));
        }
      } catch (erro) { mostrarErro(erro); }
    },
  });
}
