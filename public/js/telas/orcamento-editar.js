// =============================================================================
// TELA: Novo orçamento / Editar orçamento (tela única) — Pacote 90
// =============================================================================
// Cliente, equipamentos (cada um com seus serviços e subtotal), desconto e condições na mesma tela. Tudo que se edita abre numa folha
// pequena; cada mudança já grava o rascunho (não existe botão "salvar rascunho"). Embaixo: "Ver prévia".
// Caminho 2: vem de um pedido de orçamento do cliente (?pedido=1&orc=1&...) e abre já preenchido. Nada é cadastrado
// aqui: o cliente e o aparelho só entram em Clientes quando o orçamento é aprovado e agendado.
// =============================================================================

import { html, mostrar, aoClicar, aoEnviar, criarJanela, lerCampos, mostrarErrosNosCampos, limparErrosGerais, toast, mostrarErro, comCarregando, escolher, confirmar } from '../nucleo/ui.js';
import { cabecalho, botao, campoTexto, campoTextoLongo, campoSelecao, esqueletos, aviso } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { empresaId, sessao, tiposAtivos } from '../nucleo/sessao.js';
import { listarClientes } from '../servicos/clientes.js';
import { listarAparelhosDoCliente } from '../servicos/aparelhos.js';
import { listarPrecos } from '../servicos/precos.js';
import { buscarOrcamento, salvarRascunho, lerConfigOrcamento } from '../servicos/orcamentos.js';
import { formatarReais, reaisParaCentavos, centavosParaCampo } from '../dominio/dinheiro.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { BTUS_COMUNS } from '../nucleo/constantes.js';
import { formatarBtus } from '../dominio/aparelhos.js';
import { lerPedidoDaConsulta } from '../dominio/link-horarios.js';
import { catalogoDosTipos, precoDoServico, nomesDosEquipamentos, tiposDoEquipamento, equipamentoDoTipo, ehAr, EQUIPAMENTO_AR } from '../dominio/catalogo-servicos.js';
import {
  validarOrcamento, totaisDoOrcamento, equipamentoTextoDoAparelho, orcamentoDoPedidoDoCliente, comEquipamentos, gruposDoOrcamento, aparelhosPedidoDosGrupos, LIMITES,
} from '../dominio/orcamento.js';
import { linhaDoEndereco } from '../dominio/endereco.js';
import { registrarPreenchedor } from '../robo/preenchimento.js';
import { interpretarCliente, interpretarAparelho, interpretarDesconto, interpretarCondicoes, acharPessoas, filtrarPorNomeDito, ehPergunta } from '../robo/interpretar.js';

const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Folha (janela de baixo) com um formulário. `aoSalvar(dados)` devolve { erros } para mostrar nos campos, ou nada para fechar. */
function folha({ titulo, corpo, texto = 'Salvar', extra = '', aoSalvar, aoAbrir = null }) {
  const janela = criarJanela();
  janela.setAttribute('aria-labelledby', 'janela-titulo');
  janela.innerHTML = String(html`
    <h2 id="janela-titulo">${titulo}</h2>
    <form class="formulario" novalidate>
      <div data-erros-gerais></div>
      ${corpo}
      ${botao({ texto, tipo: 'submit', bloco: true })}
      ${extra}
      ${botao({ texto: 'Voltar', variante: 'secundario', bloco: true, acao: 'fechar' })}
    </form>`);
  const form = janela.querySelector('form');
  janela.addEventListener('click', (e) => { if (e.target.closest('[data-acao="fechar"]')) janela.close(); });
  janela.addEventListener('close', () => janela.remove());
  aoEnviar(form, async () => {
    limparErrosGerais(form);
    const r = await aoSalvar(lerCampos(form), form);
    if (r?.erros) { mostrarErrosNosCampos(form, r.erros); return; }
    janela.close();
  });
  aoAbrir?.(janela, form);
  janela.showModal();
  return janela;
}

export default async function montar(ctx) {
  const { raiz, params, consulta } = ctx;
  const topoCarregando = cabecalho({ titulo: 'Orçamento', voltarPara: '#/ferramentas/orcamento' });
  mostrar(raiz, html`${topoCarregando}${esqueletos(3)}`);

  const empresa = empresaId();
  let config; let precos; let clientes; let existente = null;
  try {
    [config, precos, clientes] = await Promise.all([lerConfigOrcamento(empresa), listarPrecos(empresa).catch(() => ({})), listarClientes(empresa).catch(() => [])]);
    if (params.id) existente = await buscarOrcamento(empresa, params.id);
  } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  if (params.id && !existente) { ctx.ir('/ferramentas/orcamento', { substituir: true }); return; }
  const catalogo = catalogoDosTipos(tiposAtivos(), precos);

  const padroes = { validadeDias: config.validadeDias, pagamento: config.pagamento, prazo: config.prazo, garantia: config.garantia, observacoes: '' };
  const pedido = !existente ? lerPedidoDaConsulta(consulta) : null;
  const doPedido = pedido?.orcamento ? pedido : null;
  const migrado = existente ? comEquipamentos(existente) : null;
  const base = existente
    ? { cliente: existente.cliente, equipamentos: migrado.equipamentos, aparelhosPedido: existente.aparelhosPedido || [], itens: migrado.itens, descontoCentavos: existente.descontoCentavos || 0, condicoes: { ...padroes, ...existente.condicoes }, autorizou: existente.autorizou === true }
    : doPedido
      ? { ...orcamentoDoPedidoDoCliente(doPedido, catalogo), condicoes: { ...padroes } }
      : { cliente: { id: '', nome: '', whatsapp: '', endereco: null, referencia: '' }, equipamentos: [], aparelhosPedido: [], itens: [], descontoCentavos: 0, condicoes: { ...padroes }, autorizou: false };
  // Orçamento novo de cliente já cadastrado (?cliente=ID) começa com o cliente escolhido.
  const st = { id: existente?.id || null, ...base };
  let aparelhosDoCliente = [];

  async function carregarAparelhos() {
    aparelhosDoCliente = st.cliente.id ? await listarAparelhosDoCliente(empresa, st.cliente.id).catch(() => []) : [];
    // Um aparelho só: já vem como o primeiro equipamento (se ainda não há nenhum).
    if (aparelhosDoCliente.length === 1 && st.equipamentos.length === 0) st.equipamentos.push(equipamentoDoAparelho(aparelhosDoCliente[0]));
  }

  const equipamentoDoAparelho = (a) => ({ texto: equipamentoTextoDoAparelho(a), aparelhoId: a.id, equipamento: equipamentoTextoDoAparelho(a).split(' · ')[0] || EQUIPAMENTO_AR, btus: a.btus ?? null });

  function dadosParaSalvar() {
    // Um aparelho do pedido por equipamento (para o Agendar), guardando a dificuldade que veio do pedido do cliente.
    const aparelhosPedido = aparelhosPedidoDosGrupos({ equipamentos: st.equipamentos, itens: st.itens }, tiposAtivos()).map((a, n) => ({ ...a, dificuldade: st.aparelhosPedido?.[n]?.equipamento === a.equipamento ? st.aparelhosPedido[n].dificuldade || '' : '' }));
    return { cliente: st.cliente, equipamentos: st.equipamentos, aparelhosPedido: aparelhosPedido.length > 0 ? aparelhosPedido : st.aparelhosPedido, itens: st.itens, descontoCentavos: st.descontoCentavos, condicoes: st.condicoes };
  }

  // Grava o rascunho a cada mudança, uma gravação por vez (para não criar dois documentos).
  let fila = Promise.resolve();
  function gravar() {
    fila = fila.then(async () => {
      const r = validarOrcamento(dadosParaSalvar());
      if (r.dados.cliente.nome.length < 2) return;
      st.id = await salvarRascunho(empresa, { id: st.id, dados: r.dados, autorizou: st.autorizou, autorUid: sessao.usuario?.uid });
    }).catch((erro) => { mostrarErro(erro); });
    return fila;
  }

  // ---------------------------------------------------------------------------------------------------------------
  function linhaDoItem(i, n) {
    const semValor = i.valorCentavos <= 0;
    return html`<button type="button" class="orcamento-item" data-acao="item" data-n="${n}">
      <span class="orcamento-item__texto"><strong>${i.descricao}</strong><br /><span class="texto-suave">${i.quantidade} × ${semValor ? 'informe o valor' : formatarReais(i.valorCentavos)}</span></span>
      <span class="orcamento-item__valor ${semValor ? 'orcamento-item__valor--falta' : ''}">${semValor ? 'Valor?' : formatarReais(i.quantidade * i.valorCentavos)}</span>
    </button>`;
  }

  /** Um cartão por equipamento: título e ⋮, os serviços dele, "+ Serviço" e o subtotal. */
  function cartaoDoEquipamento(g, n) {
    const subtotal = totaisDoOrcamento(g.itens, 0).subtotalCentavos;
    return html`<div class="cartao orcamento-equip-cartao">
      <div class="orcamento-equip-cartao__topo"><strong>${g.texto || 'Serviços'}</strong>${botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu-equipamento', dados: { g: n }, rotulo: 'Mais opções do equipamento' })}</div>
      ${g.itens.length > 0 && html`<div class="orcamento-itens">${g.itens.map((i) => linhaDoItem(i, st.itens.indexOf(i)))}</div>`}
      <div class="orcamento-equip-cartao__rodape">${botao({ texto: '+ Serviço', pequeno: true, variante: 'secundario', acao: 'adicionar-servico', dados: { g: n } })}<span><span class="texto-suave">Subtotal</span> <strong>${formatarReais(subtotal)}</strong></span></div>
    </div>`;
  }

  function desenhar() {
    const t = totaisDoOrcamento(st.itens, st.descontoCentavos);
    const grupos = gruposDoOrcamento({ equipamentos: st.equipamentos, itens: st.itens });
    const c = st.condicoes;
    const resumoCondicoes = [`Validade ${c.validadeDias} ${c.validadeDias === 1 ? 'dia' : 'dias'}`, c.pagamento, c.prazo && `Prazo: ${c.prazo}`, c.garantia && `Garantia: ${c.garantia}`].filter(Boolean).join(' · ');
    mostrar(raiz, html`
      ${cabecalho({ titulo: st.id ? 'Editar orçamento' : 'Novo orçamento', voltarPara: '#/ferramentas/orcamento' })}
      <div class="pilha orcamento-editor">
        ${doPedido && !existente && aviso({ tom: 'verde', texto: `Preenchido com o pedido de ${doPedido.nome || 'o cliente'}. Confira os valores.` })}

        <section class="pilha pilha--pequena">
          <h2 class="titulo-secao">Cliente</h2>
          ${st.cliente.nome
    ? html`<button type="button" class="cartao orcamento-cliente" data-acao="cliente"><strong>${st.cliente.nome}</strong><br /><span class="texto-suave">${st.cliente.whatsapp ? formatarTelefone(st.cliente.whatsapp) : 'Sem WhatsApp'}${st.cliente.id ? '' : ' · cliente novo'}</span><span class="orcamento-trocar">Trocar</span></button>`
    : botao({ texto: 'Escolher ou cadastrar cliente', variante: 'secundario', bloco: true, acao: 'cliente' })}
        </section>

        <section class="pilha pilha--pequena">
          <h2 class="titulo-secao">Equipamentos e serviços</h2>
          ${grupos.map(cartaoDoEquipamento)}
          ${st.equipamentos.length < LIMITES.equipamentos && botao({ texto: '+ Adicionar equipamento', variante: 'secundario', bloco: true, acao: 'adicionar-equipamento' })}
        </section>

        <section class="pilha pilha--pequena orcamento-totais">
          <button type="button" class="orcamento-linha" data-acao="desconto"><span>Desconto</span><span>${t.descontoCentavos > 0 ? `− ${formatarReais(t.descontoCentavos)}` : 'Adicionar'}</span></button>
          <div class="orcamento-linha orcamento-linha--total"><strong>Total</strong><strong data-total>${formatarReais(t.totalCentavos)}</strong></div>
        </section>

        <section class="pilha pilha--pequena">
          <h2 class="titulo-secao">Condições</h2>
          <button type="button" class="cartao orcamento-cliente" data-acao="condicoes"><span class="texto-suave">${resumoCondicoes}</span><span class="orcamento-trocar">Editar</span></button>
        </section>
      </div>
      <div class="barra-fixa">${botao({ texto: 'Ver prévia', bloco: true, acao: 'previa' })}</div>`);
  }

  // ---- Cliente -----------------------------------------------------------------------------------------------
  function abrirCliente() {
    const janela = criarJanela();
    janela.classList.add('janela--lista');
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">Cliente</h2>
      <input class="campo__entrada" type="search" data-busca placeholder="Buscar cliente" maxlength="60" autocomplete="off" aria-label="Buscar cliente" />
      <div class="lista-opcoes" data-lista></div>`);
    const lista = janela.querySelector('[data-lista]');
    const busca = janela.querySelector('[data-busca]');
    const pintar = () => {
      const n = normalizar(busca.value);
      const achados = clientes.filter((x) => !n || normalizar(x.nome).includes(n) || String(x.whatsapp || '').includes(n.replace(/\D/g, '') || '§')).slice(0, 30);
      lista.innerHTML = String(html`
        <button type="button" class="lista-opcoes__item lista-opcoes__item--extra" data-novo>+ Novo cliente</button>
        ${achados.map((x) => html`<button type="button" class="lista-opcoes__item" data-id="${x.id}">${x.nome}${x.whatsapp ? html` <span class="texto-suave">${formatarTelefone(x.whatsapp)}</span>` : ''}</button>`)}
        ${achados.length === 0 && n ? html`<p class="texto-suave">Nenhum cliente com esse nome.</p>` : ''}`);
    };
    janela.addEventListener('click', async (e) => {
      if (e.target.closest('[data-novo]')) { janela.close(); abrirClienteNovo(busca.value.trim()); return; }
      const item = e.target.closest('[data-id]');
      if (!item) return;
      const x = clientes.find((k) => k.id === item.dataset.id);
      if (!x) return;
      const e0 = Array.isArray(x.enderecos) ? x.enderecos[0] : null;
      st.cliente = { id: x.id, nome: x.nome, whatsapp: x.whatsapp || '', endereco: e0 && linhaDoEndereco(e0) ? e0 : null, referencia: e0?.referencia || '' };
      st.equipamentos = st.equipamentos.map((e) => ({ ...e, aparelhoId: '' }));
      janela.close();
      await carregarAparelhos();
      desenhar(); gravar();
    });
    busca.addEventListener('input', pintar);
    janela.addEventListener('close', () => janela.remove());
    pintar();
    janela.showModal();
  }

  function abrirClienteNovo(nomeInicial = '') {
    folha({
      titulo: 'Novo cliente',
      corpo: html`${campoTexto({ nome: 'nome', rotulo: 'Nome', valor: st.cliente.id ? '' : (st.cliente.nome || nomeInicial), maximo: LIMITES.nome, autocompletar: 'off' })}
        ${campoTexto({ nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'tel', modo: 'tel', valor: st.cliente.id ? '' : st.cliente.whatsapp, placeholder: '(11) 91234-5678', ajuda: 'O cliente só é cadastrado no app quando aprovar o orçamento.' })}`,
      texto: 'Usar este cliente',
      aoSalvar: async (d) => {
        const r = validarOrcamento({ cliente: { ...st.cliente, id: '', nome: d.nome, whatsapp: d.whatsapp }, itens: [] });
        const erros = {};
        if (r.erros.nome) erros.nome = r.erros.nome;
        if (r.erros.whatsapp) erros.whatsapp = r.erros.whatsapp;
        if (Object.keys(erros).length) return { erros };
        st.cliente = { ...r.dados.cliente, endereco: st.cliente.id ? null : st.cliente.endereco, referencia: st.cliente.id ? '' : st.cliente.referencia };
        aparelhosDoCliente = [];
        st.equipamentos = st.equipamentos.map((e) => ({ ...e, aparelhoId: '' }));
        desenhar(); gravar();
        return undefined;
      },
    });
  }

  // ---- Equipamentos ---------------------------------------------------------------------------------------
  /** Formulário do equipamento novo (tipo, BTUs ou detalhe). `aoUsar(equipamento)` recebe { texto, aparelhoId:'', equipamento, btus }. */
  function abrirNovoEquipamento(aoUsar) {
    const nomes = nomesDosEquipamentos(catalogo);
    const lista = nomes.length ? nomes : [EQUIPAMENTO_AR];
    folha({
      titulo: 'Equipamento',
      corpo: html`${campoSelecao({ nome: 'equipamento', rotulo: 'Equipamento', opcoes: lista.map((n) => ({ valor: n, rotulo: n })), valor: lista[0] })}
        <div data-bloco-btus>${campoSelecao({ nome: 'btus', rotulo: 'BTUs', opcoes: [{ valor: 'nao-sei', rotulo: 'Não sei' }, ...BTUS_COMUNS.map((b) => ({ valor: b, rotulo: formatarBtus(b) }))], valor: 'nao-sei' })}</div>
        <div data-bloco-detalhe>${campoTexto({ nome: 'detalhe', rotulo: 'Detalhe', opcional: true, maximo: 60, placeholder: 'Ex.: Geladeira Brastemp, sala' })}</div>`,
      texto: 'Usar',
      aoAbrir: (_j, form) => {
        const ajustar = () => {
          const ar = ehAr(form.elements.equipamento.value);
          form.querySelector('[data-bloco-btus]').hidden = !ar;
          form.querySelector('[data-bloco-detalhe]').hidden = ar;
        };
        form.elements.equipamento.addEventListener('change', ajustar);
        ajustar();
      },
      aoSalvar: async (d) => {
        const ar = ehAr(d.equipamento);
        const btus = ar && d.btus && d.btus !== 'nao-sei' ? Number(d.btus) : null;
        const detalhe = ar ? '' : String(d.detalhe || '').slice(0, 60);
        aoUsar({ texto: [d.equipamento, btus ? formatarBtus(btus) : '', detalhe].filter(Boolean).join(' · '), aparelhoId: '', equipamento: d.equipamento, btus });
        return undefined;
      },
    });
  }

  /** Escolhe o equipamento (um aparelho do cliente que ainda não está no orçamento, ou um novo) e entrega a `aoEscolher`. */
  async function escolherEquipamento(titulo, aoEscolher, { trocando = -1 } = {}) {
    const usados = new Set(st.equipamentos.filter((_, n) => n !== trocando).map((e) => e.aparelhoId).filter(Boolean));
    const disponiveis = aparelhosDoCliente.filter((a) => !usados.has(a.id));
    if (disponiveis.length === 0) { abrirNovoEquipamento(aoEscolher); return; }
    const escolha = await escolher({ titulo, opcoes: [...disponiveis.map((a) => ({ id: a.id, rotulo: equipamentoTextoDoAparelho(a) })), { id: '__novo', rotulo: '+ Outro equipamento (novo)' }] });
    if (!escolha) return;
    if (escolha === '__novo') { abrirNovoEquipamento(aoEscolher); return; }
    const a = disponiveis.find((x) => x.id === escolha);
    if (a) aoEscolher(equipamentoDoAparelho(a));
  }

  function adicionarEquipamento() {
    if (st.equipamentos.length >= LIMITES.equipamentos) { toast(`No máximo ${LIMITES.equipamentos} equipamentos por orçamento.`, 'erro'); return; }
    escolherEquipamento('Adicionar equipamento', (e) => {
      st.equipamentos.push(e); desenhar(); gravar();
      adicionarServico(st.equipamentos.length - 1); // já oferece os serviços do equipamento
    });
  }

  async function menuDoEquipamento(g) {
    const e = st.equipamentos[g];
    if (!e) return;
    const acao = await escolher({ titulo: e.texto, opcoes: [{ id: 'trocar', rotulo: 'Trocar equipamento' }, { id: 'remover', rotulo: 'Remover equipamento e seus serviços' }] });
    if (acao === 'trocar') {
      escolherEquipamento('Trocar equipamento', (novo) => { st.equipamentos[g] = novo; desenhar(); gravar(); }, { trocando: g });
    } else if (acao === 'remover') {
      const qtd = st.itens.filter((i) => i.g === g).length;
      if (qtd > 0 && !(await confirmar({ titulo: 'Remover equipamento?', mensagem: `Os ${qtd} ${qtd === 1 ? 'serviço' : 'serviços'} dele também saem do orçamento.`, confirmar: 'Remover', perigo: true }))) return;
      st.equipamentos.splice(g, 1);
      st.itens = st.itens.filter((i) => i.g !== g).map((i) => ({ ...i, g: i.g > g ? i.g - 1 : i.g }));
      desenhar(); gravar();
    }
  }

  // ---- Itens -----------------------------------------------------------------------------------------------
  function abrirItem(n = null, g = 0) {
    const i = n === null ? null : st.itens[n];
    folha({
      titulo: i ? 'Serviço' : 'Outro serviço ou material',
      corpo: html`${campoTexto({ nome: 'descricao', rotulo: 'Descrição', valor: i?.descricao || '', maximo: LIMITES.descricao, autocompletar: 'off' })}
        ${campoTexto({ nome: 'quantidade', rotulo: 'Quantidade', tipo: 'number', modo: 'numeric', valor: i?.quantidade ?? 1, minimo: 1, passo: 1 })}
        ${campoTexto({ nome: 'valor', rotulo: 'Valor de cada (R$)', modo: 'decimal', valor: i && i.valorCentavos > 0 ? centavosParaCampo(i.valorCentavos) : '', placeholder: '0,00', ajuda: i ? 'Vale só para este orçamento.' : '' })}`,
      extra: i ? botao({ texto: 'Remover serviço', variante: 'perigo', bloco: true, acao: 'remover-item' }) : '',
      aoAbrir: (janela) => {
        janela.addEventListener('click', (e) => {
          if (!e.target.closest('[data-acao="remover-item"]')) return;
          st.itens.splice(n, 1); janela.close(); desenhar(); gravar();
        });
      },
      aoSalvar: async (d) => {
        const valor = d.valor === '' ? 0 : reaisParaCentavos(d.valor);
        const quantidade = Number(d.quantidade);
        const erros = {};
        if (!d.descricao) erros.descricao = 'Escreva o que é o serviço.';
        if (valor === null || valor > LIMITES.valorMaximoCentavos) erros.valor = 'Valor inválido. Use por exemplo 150 ou 150,50.';
        if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > LIMITES.quantidadeMaxima) erros.quantidade = 'Use uma quantidade inteira de 1 a 999.';
        if (Object.keys(erros).length) return { erros };
        const novo = { descricao: d.descricao, quantidade, valorCentavos: valor, g: i ? i.g : g };
        if (n === null) { if (st.itens.length >= LIMITES.itens) return { erros: { descricao: `No máximo ${LIMITES.itens} serviços.` } }; st.itens.push(novo); } else st.itens[n] = novo;
        desenhar(); gravar();
        return undefined;
      },
    });
  }

  /** Serviços do tipo do equipamento (com o preço de "Tipos de serviço"), ou um serviço digitado, dentro do equipamento `g`. */
  async function adicionarServico(g) {
    const e = st.equipamentos[g];
    if (!e) return;
    const tipos = e.equipamento ? tiposDoEquipamento(tiposAtivos(), e.equipamento) : tiposAtivos();
    const opcoes = tipos.map((t) => {
      const preco = precoDoServico(catalogo, equipamentoDoTipo(t), t.nome);
      return { id: t.id, rotulo: `${t.nome}${Number.isInteger(preco) ? ` · ${formatarReais(preco)}` : ''}` };
    });
    const escolha = await escolher({ titulo: `Serviço para ${e.texto}`, opcoes: [...opcoes, { id: '__outro', rotulo: '+ Outro serviço (digitar)' }] });
    if (!escolha) return;
    if (escolha === '__outro') { abrirItem(null, g); return; }
    const t = tipos.find((x) => x.id === escolha);
    if (!t) return;
    if (st.itens.length >= LIMITES.itens) { toast(`No máximo ${LIMITES.itens} serviços por orçamento.`, 'erro'); return; }
    const preco = precoDoServico(catalogo, equipamentoDoTipo(t), t.nome);
    st.itens.push({ descricao: t.nome, quantidade: 1, valorCentavos: Number.isInteger(preco) ? preco : 0, g });
    desenhar(); gravar();
    if (!Number.isInteger(preco) || preco <= 0) abrirItem(st.itens.length - 1);
  }

  // ---- Desconto e condições -------------------------------------------------------------------------------
  function abrirDesconto() {
    folha({
      titulo: 'Desconto',
      corpo: campoTexto({ nome: 'desconto', rotulo: 'Desconto (R$)', modo: 'decimal', valor: st.descontoCentavos > 0 ? centavosParaCampo(st.descontoCentavos) : '', placeholder: '0,00', ajuda: 'Em reais. Deixe vazio para tirar o desconto.' }),
      aoSalvar: async (d) => {
        const v = d.desconto === '' ? 0 : reaisParaCentavos(d.desconto);
        if (v === null) return { erros: { desconto: 'Valor inválido. Use por exemplo 50 ou 50,50.' } };
        if (v > totaisDoOrcamento(st.itens, 0).subtotalCentavos) return { erros: { desconto: 'O desconto não pode ser maior que o total dos serviços.' } };
        st.descontoCentavos = v; desenhar(); gravar();
        return undefined;
      },
    });
  }

  function abrirCondicoes() {
    const c = st.condicoes;
    folha({
      titulo: 'Condições',
      corpo: html`${campoTexto({ nome: 'validadeDias', rotulo: 'Validade (dias)', tipo: 'number', modo: 'numeric', valor: c.validadeDias, minimo: 1, passo: 1 })}
        ${campoTexto({ nome: 'pagamento', rotulo: 'Pagamento', valor: c.pagamento, maximo: LIMITES.condicao, opcional: true })}
        ${campoTexto({ nome: 'prazo', rotulo: 'Prazo de execução', valor: c.prazo, maximo: LIMITES.condicao, opcional: true })}
        ${campoTexto({ nome: 'garantia', rotulo: 'Garantia', valor: c.garantia, maximo: LIMITES.condicao, opcional: true })}
        ${campoTextoLongo({ nome: 'observacoes', rotulo: 'Observações', valor: c.observacoes, maximo: LIMITES.observacoes, opcional: true })}`,
      aoSalvar: async (d) => {
        const dias = Number(d.validadeDias);
        if (!Number.isInteger(dias) || dias < 1 || dias > LIMITES.validadeMaxDias) return { erros: { validadeDias: `Use de 1 a ${LIMITES.validadeMaxDias} dias.` } };
        st.condicoes = { validadeDias: dias, pagamento: d.pagamento, prazo: d.prazo, garantia: d.garantia, observacoes: d.observacoes };
        desenhar(); gravar();
        return undefined;
      },
    });
  }

  async function verPrevia(el) {
    const r = validarOrcamento(dadosParaSalvar());
    if (r.erros.nome) { toast('Escolha o cliente primeiro.', 'erro'); return; }
    if (r.dados.itens.length === 0) { toast('Adicione pelo menos um serviço.', 'erro'); return; }
    if (r.erros.desconto) { toast(r.erros.desconto, 'erro'); return; }
    await comCarregando(el, async () => {
      await gravar();
      if (!st.id) throw new Error('Não consegui salvar o orçamento. Tente de novo.');
      ctx.ir(`/ferramentas/orcamento/${st.id}/previa`);
    });
  }

  // ---- Início ---------------------------------------------------------------------------------------------
  const clienteDaUrl = !existente && !doPedido ? clientes.find((c) => c.id === consulta.get('cliente')) : null;
  if (clienteDaUrl) {
    const e0 = Array.isArray(clienteDaUrl.enderecos) ? clienteDaUrl.enderecos[0] : null;
    st.cliente = { id: clienteDaUrl.id, nome: clienteDaUrl.nome, whatsapp: clienteDaUrl.whatsapp || '', endereco: e0 && linhaDoEndereco(e0) ? e0 : null, referencia: e0?.referencia || '' };
  }
  await carregarAparelhos();
  desenhar();

  const desligarCliques = aoClicar(raiz, {
    cliente: () => abrirCliente(),
    'adicionar-equipamento': () => adicionarEquipamento(),
    'menu-equipamento': (el) => menuDoEquipamento(Number(el.dataset.g)),
    'adicionar-servico': (el) => adicionarServico(Number(el.dataset.g)),
    item: (el) => abrirItem(Number(el.dataset.n)),
    desconto: () => abrirDesconto(),
    condicoes: () => abrirCondicoes(),
    previa: (el) => verPrevia(el),
  });

  // Pacote 106: o TÉCNICO BOT monta o orçamento a partir de uma frase: cliente (existente ou novo com WhatsApp), equipamento com
  // BTUs, serviços (com o preço de "Tipos de serviço"), desconto e condições. Nada vai para a prévia sozinho.
  let esperandoNome = false;
  const sairDoPreenchimento = registrarPreenchedor({
    botao: '**Ver prévia**',
    async aplicar(frase) {
      const dc = interpretarCliente(frase);
      const ap = interpretarAparelho(frase, catalogo);
      const desconto = interpretarDesconto(frase);
      const cond = interpretarCondicoes(frase);
      const achados = filtrarPorNomeDito(acharPessoas(frase, clientes.map((c) => ({ id: c.id, nome: c.nome }))).achados, dc.nome);
      if (esperandoNome && !dc.nome && achados.length === 0 && !ap.equipamento && desconto === null && Object.keys(cond).length === 0
        && /^[A-Za-zÀ-ÿ' ]+$/.test(frase.trim()) && frase.trim().split(/\s+/).length <= 5 && !ehPergunta(frase)) {
        dc.nome = frase.trim().split(/\s+/).map((x) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()).join(' ');
      }
      if (!dc.nome && !dc.whatsapp && achados.length === 0 && !ap.equipamento && desconto === null && Object.keys(cond).length === 0) return { nada: true };
      const preenchidos = [];
      const avisos = [];
      // Cliente
      if (achados.length === 1) {
        const x = clientes.find((k) => k.id === achados[0].id);
        if (x && st.cliente.id !== x.id) {
          const e0 = Array.isArray(x.enderecos) ? x.enderecos[0] : null;
          st.cliente = { id: x.id, nome: x.nome, whatsapp: x.whatsapp || '', endereco: e0 && linhaDoEndereco(e0) ? e0 : null, referencia: e0?.referencia || '' };
          st.equipamentos = st.equipamentos.map((e) => ({ ...e, aparelhoId: '' }));
          await carregarAparelhos();
        }
        preenchidos.push(`Cliente: ${st.cliente.nome}`);
      } else if (achados.length > 1) avisos.push(`Há mais de um cliente com esse nome (${achados.slice(0, 4).map((c) => c.nome).join(', ')}). Diga o nome completo.`);
      else if (dc.nome && dc.whatsapp) {
        st.cliente = { id: '', nome: dc.nome, whatsapp: dc.whatsapp, endereco: null, referencia: '' };
        aparelhosDoCliente = [];
        preenchidos.push(`Cliente novo: ${dc.nome} · ${formatarTelefone(dc.whatsapp)}`);
      } else if (dc.nome && !st.cliente.nome) {
        avisos.push(`Não achei ${dc.nome} nos clientes. Para orçamento de cliente novo, diga também o WhatsApp.`);
      }
      // Equipamento e serviços
      if (ap.equipamento) {
        const btus = ap.btus && BTUS_COMUNS.map(String).includes(ap.btus) ? Number(ap.btus) : null;
        let g = st.equipamentos.findIndex((e) => normalizar(e.equipamento) === normalizar(ap.equipamento) && (e.btus ?? null) === (ehAr(ap.equipamento) ? btus : null));
        if (g < 0) {
          if (st.equipamentos.length >= LIMITES.equipamentos) avisos.push(`No máximo ${LIMITES.equipamentos} equipamentos por orçamento.`);
          else {
            st.equipamentos.push({ texto: [ap.equipamento, btus ? formatarBtus(btus) : ''].filter(Boolean).join(' · '), aparelhoId: '', equipamento: ap.equipamento, btus: ehAr(ap.equipamento) ? btus : null });
            g = st.equipamentos.length - 1;
          }
        }
        if (ap.btus && !btus && ehAr(ap.equipamento)) avisos.push(`Não tenho ${ap.btus} BTUs na lista; escolha a capacidade na tela.`);
        if (g >= 0) {
          preenchidos.push(`Equipamento: ${st.equipamentos[g].texto}`);
          for (const nome of ap.servicos) {
            if (st.itens.some((i) => i.g === g && normalizar(i.descricao) === normalizar(nome))) continue;
            if (st.itens.length >= LIMITES.itens) { avisos.push(`No máximo ${LIMITES.itens} serviços por orçamento.`); break; }
            const preco = precoDoServico(catalogo, ap.equipamento, nome);
            st.itens.push({ descricao: nome, quantidade: 1, valorCentavos: Number.isInteger(preco) ? preco : 0, g });
            preenchidos.push(`Serviço: ${nome}${Number.isInteger(preco) && preco > 0 ? ` · ${formatarReais(preco)}` : ' (sem preço cadastrado)'}`);
          }
        }
      }
      // Desconto
      if (desconto !== null) {
        if (desconto > totaisDoOrcamento(st.itens, 0).subtotalCentavos) avisos.push('O desconto não pode ser maior que o total dos serviços.');
        else { st.descontoCentavos = desconto; preenchidos.push(`Desconto: ${formatarReais(desconto)}`); }
      }
      // Condições
      const nomes = { validadeDias: 'Validade', garantia: 'Garantia', prazo: 'Prazo', pagamento: 'Pagamento' };
      for (const [k, v] of Object.entries(cond)) {
        if (k === 'validadeDias' && (v < 1 || v > 365)) { avisos.push('Validade deve ter de 1 a 365 dias.'); continue; }
        st.condicoes = { ...st.condicoes, [k]: v };
        preenchidos.push(`${nomes[k]}: ${v}${k === 'validadeDias' ? ' dias' : ''}`);
      }
      if (preenchidos.length > 0) { desenhar(); gravar(); }
      const faltando = [];
      if (!st.cliente.nome) { faltando.push('o cliente'); esperandoNome = true; } else esperandoNome = false;
      if (st.equipamentos.length === 0) faltando.push('o equipamento');
      else if (st.equipamentos.some((_, g) => !st.itens.some((i) => i.g === g))) faltando.push('o serviço');
      if (st.itens.some((i) => !(i.valorCentavos > 0))) faltando.push('o valor dos serviços sem preço (toque no serviço)');
      return { preenchidos, faltando, avisos };
    },
  });

  return () => { sairDoPreenchimento(); desligarCliques(); };
}
