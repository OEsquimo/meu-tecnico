// =============================================================================
// TELA: Serviços por equipamento (Pacote 75) — administrador (a lista da empresa) e dono (a lista padrão do app)
// =============================================================================
// Duas telas num arquivo só:
//   * lista de equipamentos (Ar condicionado, Geladeira...) com "+ Adicionar equipamento" e menu ⋮ (Editar nome, Excluir);
//   * ao abrir um equipamento: os serviços dele, cada um com ⋮ (Editar, Excluir), e "+ Adicionar serviço".
// "Outros" fica sempre no fim de toda lista e não se edita. O ar condicionado não se exclui nem se renomeia (tem os 3
// botões fixos do formulário). Cada mudança já é gravada. A empresa que nunca editou acompanha a lista padrão do app.
// extras.escopo: 'empresa' (administrador) ou 'dono' (lista padrão do app).
// =============================================================================

import { html, mostrar, aoClicar, confirmar, escolher, pedirTexto, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, itemLista, aviso } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { empresaId } from '../nucleo/sessao.js';
import { traduzirErro } from '../nucleo/erros.js';
import {
  catalogoDaEmpresa, catalogoPadraoDoApp, gravarCatalogoDaEmpresa, gravarCatalogoPadrao, restaurarCatalogoDaEmpresa,
} from '../servicos/catalogo.js';
import {
  normalizarCatalogo, validarNomeDoEquipamento, validarNomeDoServico, adicionarEquipamento, renomearEquipamento, excluirEquipamento,
  adicionarServico, renomearServico, excluirServico, ehAr, mesmoNome, DESTAQUES_AR, SERVICO_OUTROS, MAXIMO_EQUIPAMENTOS, MAXIMO_SERVICOS_DO_EQUIPAMENTO,
} from '../dominio/catalogo-servicos.js';

export default async function montar(ctx) {
  const { raiz, params, extras } = ctx;
  const doDono = extras.escopo === 'dono';
  const base = doDono ? '#/dono/servicos-equipamento' : '#/servicos-equipamento';
  const voltarLista = doDono ? '#/dono/oportunidades' : '#/administrativa';
  const equipamentoAberto = params?.equipamento ? decodeURIComponent(params.equipamento) : '';
  mostrar(raiz, html`${cabecalho({ titulo: 'Serviços por equipamento', voltarPara: voltarLista })}${esqueletos(3)}`);

  let itens;
  let daEmpresa = false; // a empresa já tem lista própria?
  try {
    if (doDono) itens = await catalogoPadraoDoApp();
    else {
      const c = await catalogoDaEmpresa(empresaId());
      itens = c.efetivo;
      daEmpresa = c.daEmpresa !== null;
    }
  } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return undefined; }
  if (!ctx.ativo()) return undefined;

  async function salvar(novos) {
    try {
      if (doDono) await gravarCatalogoPadrao(novos);
      else { await gravarCatalogoDaEmpresa(empresaId(), novos); daEmpresa = true; }
      itens = normalizarCatalogo(novos);
      desenhar();
    } catch (erro) { mostrarErro(erro); }
  }

  /** Pergunta um nome até ficar válido (ou a pessoa desistir). `validar(texto)` devolve { valido, erro, dados }. */
  async function perguntarNome({ titulo, rotulo, valor = '', validar }) {
    let mensagem = '';
    let digitado = valor;
    for (;;) {
      digitado = await pedirTexto({ titulo, mensagem, rotulo, valor: digitado, maximo: 50 });
      if (digitado === null) return null;
      const r = validar(digitado);
      if (r.valido) return r.dados;
      mensagem = r.erro;
    }
  }

  function desenhar() {
    if (!equipamentoAberto) return desenharLista();
    const item = itens.find((i) => mesmoNome(i.nome, equipamentoAberto));
    return item ? desenharEquipamento(item) : desenharLista();
  }

  function desenharLista() {
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Serviços por equipamento', subtitulo: doDono ? 'Lista padrão do app' : 'A lista que o seu cliente vê', voltarPara: voltarLista })}
      <div class="pilha">
        ${aviso({ texto: doDono
    ? 'Esta é a lista padrão do Meu Técnico: vale para as oportunidades e para as empresas que não mudaram a própria lista.'
    : daEmpresa ? 'Esta é a lista da sua empresa. O cliente escolhe o equipamento e depois os serviços dele no formulário.' : 'Você ainda usa a lista padrão do Meu Técnico. Ao mudar qualquer coisa, a lista passa a ser só da sua empresa.' })}
        <div class="pilha pilha--pequena">
          ${itens.map((i) => html`
            <div class="cartao-com-menu" data-equipamento="${i.nome}">
              ${itemLista({ href: `${base}/${encodeURIComponent(i.nome)}`, titulo: i.nome, sub: `${i.servicos.length + (ehAr(i.nome) ? DESTAQUES_AR.length : 0)} ${i.servicos.length + (ehAr(i.nome) ? DESTAQUES_AR.length : 0) === 1 ? 'serviço' : 'serviços'} e "Outros"` })}
              ${!ehAr(i.nome) && botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu-equipamento', dados: { nome: i.nome }, rotulo: `Mais opções de ${i.nome}` })}
            </div>`)}
        </div>
        ${itens.length < MAXIMO_EQUIPAMENTOS && botao({ texto: '+ Adicionar equipamento', bloco: true, acao: 'novo-equipamento' })}
        ${!doDono && daEmpresa && botao({ texto: 'Voltar à lista padrão', variante: 'fantasma', bloco: true, acao: 'restaurar' })}
      </div>`);
  }

  function desenharEquipamento(item) {
    mostrar(raiz, html`
      ${cabecalho({ titulo: item.nome, subtitulo: 'Serviços que o cliente pode escolher', voltarPara: base })}
      <div class="pilha">
        ${ehAr(item.nome) && aviso({ texto: `Botões fixos do formulário: ${DESTAQUES_AR.join(', ')}. Os serviços abaixo aparecem em "Outros serviços".` })}
        <div class="pilha pilha--pequena">
          ${item.servicos.map((s) => html`
            <div class="cartao-com-menu" data-servico="${s}">
              ${itemLista({ titulo: s })}
              ${botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu-servico', dados: { nome: s }, rotulo: `Mais opções de ${s}` })}
            </div>`)}
          ${itemLista({ titulo: SERVICO_OUTROS, sub: 'Fixo no fim da lista: o cliente escreve o que precisa', inativo: true })}
        </div>
        ${item.servicos.length < MAXIMO_SERVICOS_DO_EQUIPAMENTO && botao({ texto: '+ Adicionar serviço', bloco: true, acao: 'novo-servico' })}
      </div>`);
  }

  desenhar();

  return aoClicar(raiz, {
    'novo-equipamento': async () => {
      const nome = await perguntarNome({ titulo: 'Novo equipamento', rotulo: 'Ex.: Bebedouro', validar: (t) => validarNomeDoEquipamento(t, itens) });
      if (nome) { await salvar(adicionarEquipamento(itens, nome)); ctx.ir(`${base.slice(1)}/${encodeURIComponent(nome)}`); }
    },
    'menu-equipamento': async (el) => {
      const nome = el.dataset.nome;
      const r = await escolher({ titulo: nome, opcoes: [{ id: 'editar', rotulo: 'Editar nome' }, { id: 'excluir', rotulo: 'Excluir' }], cancelar: 'Fechar' });
      if (r === 'editar') {
        const novo = await perguntarNome({ titulo: 'Editar nome', rotulo: 'Nome do equipamento', valor: nome, validar: (t) => validarNomeDoEquipamento(t, itens, nome) });
        if (novo) await salvar(renomearEquipamento(itens, nome, novo));
      } else if (r === 'excluir') {
        const ok = await confirmar({ titulo: `Excluir ${nome}?`, mensagem: 'O equipamento e os serviços dele saem do formulário. Clientes e aparelhos já cadastrados não mudam.', confirmar: 'Excluir', perigo: true });
        if (ok) await salvar(excluirEquipamento(itens, nome));
      }
    },
    'novo-servico': async () => {
      const item = itens.find((i) => mesmoNome(i.nome, equipamentoAberto));
      const nome = await perguntarNome({ titulo: 'Novo serviço', rotulo: 'Ex.: Troca de compressor', validar: (t) => validarNomeDoServico(t, item.servicos, '', item.nome) });
      if (nome) await salvar(adicionarServico(itens, item.nome, nome));
    },
    'menu-servico': async (el) => {
      const item = itens.find((i) => mesmoNome(i.nome, equipamentoAberto));
      const nome = el.dataset.nome;
      const r = await escolher({ titulo: nome, opcoes: [{ id: 'editar', rotulo: 'Editar' }, { id: 'excluir', rotulo: 'Excluir' }], cancelar: 'Fechar' });
      if (r === 'editar') {
        const novo = await perguntarNome({ titulo: 'Editar serviço', rotulo: 'Nome do serviço', valor: nome, validar: (t) => validarNomeDoServico(t, item.servicos, nome, item.nome) });
        if (novo) await salvar(renomearServico(itens, item.nome, nome, novo));
      } else if (r === 'excluir') {
        const ok = await confirmar({ titulo: `Excluir "${nome}"?`, mensagem: 'O serviço sai do formulário. Serviços já agendados não mudam.', confirmar: 'Excluir', perigo: true });
        if (ok) await salvar(excluirServico(itens, item.nome, nome));
      }
    },
    restaurar: async () => {
      const ok = await confirmar({ titulo: 'Voltar à lista padrão?', mensagem: 'A lista da sua empresa será apagada e você passa a usar a lista padrão do Meu Técnico.', confirmar: 'Voltar à padrão', perigo: true });
      if (!ok) return;
      try {
        await restaurarCatalogoDaEmpresa(empresaId());
        const c = await catalogoDaEmpresa(empresaId());
        itens = c.efetivo; daEmpresa = false;
        toast('Voltou à lista padrão.', 'sucesso');
        desenhar();
      } catch (erro) { toast(traduzirErro(erro), 'erro'); }
    },
  });
}
