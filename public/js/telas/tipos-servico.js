// =============================================================================
// TELA: Tipos de serviço (Pacote 80) — a lista única de serviços, agrupada por equipamento
// =============================================================================
// Administrador (/tipos-servico): os serviços da empresa — cada um com equipamento, preço, retorno, duração e status.
// Dono (/dono/tipos-servico): a lista padrão do app — só nome, equipamento e status (extras.escopo = 'dono').
// Cada serviço tem ⋮ (Editar, Excluir) e um quadrado no fim: marcado = ativado (o cliente vê); desmarcado = desativado
// (continua aqui, apagado, e some para o cliente). "+ Serviço" em cada equipamento e "+ Adicionar equipamento" no fim.
// Esta tela substitui "Serviços por equipamento" (era a mesma coisa com outro nome).
// =============================================================================

import { html, mostrar, aoClicar, confirmar, escolher, pedirTexto, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, itemLista, estadoVazio, aviso } from '../nucleo/componentes.js';
import { empresaId } from '../nucleo/sessao.js';
import { DURACAO_PADRAO_MIN } from '../nucleo/constantes.js';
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
          .map((l) => ({ ...l, chave: `${i.nome}~${l.nome}`, href: `${base}/${encodeURIComponent(`${i.nome}~${l.nome}`)}`, sub: l.ativo ? '' : 'Desativado' })),
      }));
    }
    const tipos = [...sessao.tipos].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
    return catalogoDosTipos(tipos, precos).map((i) => ({
      nome: i.nome,
      linhas: tipos.filter((t) => mesmoNome(equipamentoDoTipo(t), i.nome)).map((t) => ({
        chave: t.id, nome: t.nome, ativo: t.ativo !== false, href: `${base}/${encodeURIComponent(t.id)}`,
        sub: [t.ativo === false ? 'Desativado' : '', t.geraRetorno ? `Retorno ${t.retornoPadraoMeses} meses` : 'Sem retorno', `${t.duracaoMin || DURACAO_PADRAO_MIN} min`, Number.isInteger(precos[t.id]) ? formatarReais(precos[t.id]) : 'a combinar'].filter(Boolean).join(' · '),
      })),
    }));
  }

  function desenhar() {
    const lista = grupos();
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Tipos de serviço', subtitulo: doDono ? 'Lista padrão dos formulários do dono' : 'O que você faz para os clientes', voltarPara })}
      <div class="pilha">
        ${lista.length === 0 && estadoVazio({ icone: 'ferramenta', titulo: 'Nenhum serviço cadastrado', texto: 'Adicione um equipamento para criar os serviços.' })}
        ${lista.map((g) => html`
          <div class="grupo-equipamento" data-equipamento="${g.nome}">
            <h2 class="grupo-equipamento__nome">${g.nome}</h2>
            <div class="grupo-equipamento__acoes">
              ${botao({ texto: '+ Serviço', variante: 'fantasma', pequeno: true, href: `${base}/novo?equipamento=${encodeURIComponent(g.nome)}` })}
              ${botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', pequeno: true, acao: 'menu-equipamento', dados: { nome: g.nome }, rotulo: `Mais opções de ${g.nome}` })}
            </div>
          </div>
          <div class="pilha pilha--pequena">
            ${g.linhas.map((l) => html`
              <div class="servico-linha ${l.ativo ? '' : 'servico-linha--desativado'}" data-grupo="${g.nome}" data-servico="${l.nome}">
                ${itemLista({ href: l.href, titulo: l.nome, sub: l.sub })}
                ${botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', pequeno: true, acao: 'menu-servico', dados: { chave: l.chave, equipamento: g.nome, nome: l.nome }, rotulo: `Mais opções de ${l.nome}` })}
                <button type="button" class="quadrado-ativo" role="checkbox" aria-checked="${l.ativo ? 'true' : 'false'}" aria-label="${l.ativo ? 'Desativar' : 'Ativar'} ${l.nome}" data-acao="alternar" data-chave="${l.chave}" data-equipamento="${g.nome}" data-nome="${l.nome}">${l.ativo ? '✓' : ''}</button>
              </div>`)}
          </div>`)}
        ${lista.length < MAXIMO_EQUIPAMENTOS && botao({ texto: '+ Adicionar equipamento', variante: 'secundario', bloco: true, acao: 'novo-equipamento' })}
        ${lista.some((g) => g.linhas.some((l) => !l.ativo)) && aviso({ texto: 'Serviço desativado fica aqui, apagado, e não aparece para o cliente. Toque no quadrado para ativar de novo.' })}
      </div>`);
  }

  async function salvarCatalogo(novos) {
    try { await gravarCatalogoPadrao(novos); catalogo = normalizarCatalogo(novos); desenhar(); } catch (erro) { mostrarErro(erro); }
  }
  async function perguntarNome(titulo, valor, validar) {
    let mensagem = '';
    let digitado = valor;
    for (;;) {
      digitado = await pedirTexto({ titulo, mensagem, rotulo: 'Nome do equipamento', valor: digitado, maximo: 40 });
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
      const r = await escolher({ titulo: nome, opcoes: [{ id: 'editar', rotulo: 'Editar nome' }, { id: 'excluir', rotulo: 'Excluir equipamento', perigo: true }], cancelar: 'Fechar' });
      if (r === 'editar') {
        const novo = await perguntarNome('Editar nome', nome, (t) => validarNomeDoEquipamento(t, catalogoAtual(), nome));
        if (!novo || novo === nome) return;
        try {
          if (doDono) await salvarCatalogo(renomearEquipamento(catalogo, nome, novo));
          else {
            for (const t of sessao.tipos.filter((x) => mesmoNome(equipamentoDoTipo(x), nome))) await atualizarTipo(empresaId(), t, { nome: t.nome, geraRetorno: t.geraRetorno, retornoPadraoMeses: t.retornoPadraoMeses, equipamento: novo });
            desenhar();
          }
        } catch (erro) { mostrarErro(erro); }
      } else if (r === 'excluir') {
        const ok = await confirmar({ titulo: `Excluir ${nome}?`, mensagem: 'O equipamento e todos os serviços dele saem da lista e do formulário. Serviços já feitos, clientes e aparelhos não mudam.', confirmar: 'Excluir', perigo: true });
        if (!ok) return;
        try {
          if (doDono) await salvarCatalogo(excluirEquipamento(catalogo, nome));
          else {
            for (const t of sessao.tipos.filter((x) => mesmoNome(equipamentoDoTipo(x), nome))) await excluirTipo(empresaId(), t.id);
            desenhar();
          }
        } catch (erro) { mostrarErro(erro); }
      }
    },
    'novo-equipamento': async () => {
      try {
        if (doDono) {
          const nome = await perguntarNome('Novo equipamento', '', (t) => validarNomeDoEquipamento(t, catalogo));
          if (nome) await salvarCatalogo(adicionarEquipamento(catalogo, nome));
          return;
        }
        // Administrador: escolhe um equipamento da lista padrão do app (já vem com os serviços, sem preço nem retorno) ou digita outro.
        const padrao = (await catalogoPadraoDoApp()).filter((i) => i.servicos.length > 0 && !sessao.tipos.some((t) => mesmoNome(equipamentoDoTipo(t), i.nome)));
        const r = await escolher({
          titulo: 'Adicionar equipamento',
          mensagem: padrao.length > 0 ? 'Escolha um da lista (já vem com os serviços) ou crie outro.' : '',
          opcoes: [...padrao.map((i) => ({ id: `p:${i.nome}`, rotulo: i.nome })), { id: 'outro', rotulo: 'Outro equipamento…' }],
          cancelar: 'Fechar',
        });
        if (r === 'outro') {
          const nome = await perguntarNome('Novo equipamento', '', (t) => validarNomeDoEquipamento(t, catalogoAtual()));
          if (nome) ir(`${base.slice(1)}/novo?equipamento=${encodeURIComponent(nome)}`);
        } else if (typeof r === 'string' && r.startsWith('p:')) {
          const item = padrao.find((i) => i.nome === r.slice(2));
          for (const nome of item.servicos) await criarTipo(empresaId(), { nome, geraRetorno: false, retornoPadraoMeses: 0, equipamento: item.nome });
          toast(`${item.nome} adicionado.`, 'sucesso');
          desenhar();
        }
      } catch (erro) { mostrarErro(erro); }
    },
  });
}
