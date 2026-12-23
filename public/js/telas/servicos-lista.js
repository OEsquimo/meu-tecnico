// =============================================================================
// TELA: Serviços (/servicos) — só administrador
// =============================================================================
// Uma lista de todos os serviços por situação, escolhida em botões com o número de serviços de cada uma (Pacote 84):
// Agendados (padrão), Pendentes, A receber, Concluídos, Cancelados, Reagendados e Todos. Cada número tem a cor do selo do cartão.
//   * Período (Pacote 85) para QUALQUER situação: Dia, Semana (segunda a domingo), Mês ou Tudo, com setas. Abre em Tudo para Agendados, Pendentes e A receber e em Mês para as demais; depois que a pessoa escolhe, o período continua ao trocar de situação.
//   * Agendados em blocos: Atrasados, Hoje, Amanhã e Próximos dias. Os cartões dos Pendentes e dos Cancelados mostram o motivo e o botão Reagendar.
//   * Busca por cliente (nome ou endereço) acima da lista.
//   * 30 serviços por vez; no fim, "Ver mais 30" (some quando não há mais).
//   * Um cartão por AGENDAMENTO (pacote 22): cliente, status, hora/dia, endereço, serviço(s) e técnico(s). Tocar abre a página do agendamento.
// Excluídos não aparecem (ao excluir, o agendamento é apagado de vez).
// =============================================================================

import { html, mostrar, aoClicar, comCarregando, mostrarErro, toast } from '../nucleo/ui.js';
import { cabecalho, botao, selo, estadoVazio, esqueletos } from '../nucleo/componentes.js';
import { listarServicosDaLista, contarServicosDaLista, contarAReceber, listarAReceber, buscarServico, registrarCobranca, registrarRecebimentoDaVisita } from '../servicos/servicos.js';
import { PAGINA_SERVICOS } from '../nucleo/constantes.js';
import { agruparConcluidos } from '../dominio/servicos.js';
import {
  STATUS_DA_LISTA, COR_DO_FILTRO, MODOS_DE_PERIODO, statusValido, ehAReceber, modoValido, modoPadraoDoPeriodo, intervaloDoPeriodo, moverReferencia, textoDoPeriodo, ordenarAgendados, haMais,
  blocosDeAgendados, visitaCombinaComBusca,
} from '../dominio/lista-servicos.js';
import { sessao } from '../nucleo/sessao.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarDataBR, paraISO, deISO } from '../dominio/datas.js';
import { totaisAReceber, distribuirRecebimento } from '../dominio/pagamentos.js';
import { montarCobranca, modeloDaEmpresa } from '../dominio/cobranca.js';
import { linkWhatsappDoCliente } from '../dominio/whatsapp.js';
import { pedirPagamento } from './pagamento-comum.js';
import { carregarEstilos, contextoDoUsuario, mostrarErroComTentar, cartaoDaVisita } from './servicos-comum.js';

export default async function montar(ctx) {
  const { raiz } = ctx;
  const usuario = contextoDoUsuario();
  const topo = cabecalho({ titulo: 'Serviços', subtitulo: 'Todos os serviços, por situação e período' });

  const hoje = new Date();
  const consultaStatus = ctx.consulta?.get('status');
  // `modo` fica vazio até a pessoa escolher Dia/Semana/Mês/Tudo; depois vale para qualquer situação. `ref` = o dia em torno do qual o período é calculado.
  const estado = { status: statusValido(consultaStatus), modo: null, ref: hoje, limite: PAGINA_SERVICOS };
  const modoAtual = () => estado.modo || modoPadraoDoPeriodo(estado.status);
  const periodoAtual = () => intervaloDoPeriodo(modoAtual(), estado.ref);
  const LIMITE_DA_BUSCA = 200; // com texto na busca a tela lê mais serviços de uma vez (a busca é feita na tela)
  let busca = '';
  let contagens = {}; // número de cada botão (preenchido depois da lista, sem atrasar a tela)
  let leituraDasContagens = 0;
  let lista = [];
  let aReceber = { cartoes: [], truncado: false };
  let leitura = 0; // descarta respostas antigas se o usuário mudar o filtro rápido

  async function ler() {
    const minha = ++leitura;
    if (ehAReceber(estado.status)) {
      const r = await listarAReceber({ empresaId: usuario.empresaId, periodo: periodoAtual() });
      if (minha !== leitura || !ctx.ativo()) return false;
      aReceber = r;
      return true;
    }
    const dados = await listarServicosDaLista({ empresaId: usuario.empresaId, status: estado.status, periodo: periodoAtual(), limite: estado.limite });
    if (minha !== leitura || !ctx.ativo()) return false;
    lista = estado.status === 'agendado' ? ordenarAgendados(dados) : dados;
    return true;
  }

  async function carregar() {
    mostrar(raiz, html`${topo}${esqueletos(4)}`);
    try {
      await carregarEstilos();
      if (await ler()) { desenhar(); carregarContagens(); }
    } catch (erro) {
      if (ctx.ativo()) mostrarErroComTentar(raiz, erro, carregar, topo);
    }
  }

  /** Escolha do período (Dia, Semana, Mês, Tudo) e a caixa com as setas. Vale para qualquer situação. */
  function blocoDoPeriodo() {
    const modo = modoAtual();
    const { titulo, sub } = textoDoPeriodo(modo, estado.ref, estado.status);
    const comSetas = modo !== 'tudo';
    return html`<div><div class="rotulo-pequeno">Período</div>
      <div class="chips-periodo" role="group" aria-label="Período">
        ${MODOS_DE_PERIODO.map((m) => html`<button type="button" class="chip-periodo ${m.valor === modo ? 'chip-periodo--ativo' : ''}" data-acao="modo" data-modo="${m.valor}" aria-pressed="${m.valor === modo}">${m.rotulo}</button>`)}
      </div>
      <div class="periodo">
        ${comSetas && html`<button type="button" class="periodo__seta" data-acao="mes-anterior" aria-label="Anterior">‹</button>`}
        <div class="periodo__centro ${modo === 'dia' ? 'periodo__centro--data' : ''}"><div class="periodo__titulo" id="periodo-titulo">${titulo}</div><div class="periodo__sub">${sub}</div>
          ${modo === 'dia' && html`<input type="date" class="periodo__calendario" data-data aria-label="Escolher o dia" value="${paraISO(estado.ref)}">`}</div>
        ${comSetas && html`<button type="button" class="periodo__seta" data-acao="mes-seguinte" aria-label="Próximo">›</button>`}
      </div></div>`;
  }

  /** Pacote 31: um cartão por visita com o que falta receber. */
  function cartaoAReceber(c) {
    const pode = c.cobraveis.length > 0 && Boolean(c.whatsapp);
    const dica = c.cobraveis.length === 0 ? 'Informe o valor do serviço para cobrar.' : (!c.whatsapp ? 'Este cliente não tem WhatsApp cadastrado.' : '');
    return html`
      <div class="cartao" data-a-receber="${c.chave}">
        <div class="visita-cartao__linha">
          <div class="item-lista__titulo visita-cartao__nome">${c.clienteNome}</div>
          <div class="servico-cartao__hora">${c.dataServico ? formatarDataBR(c.dataServico) : ''}</div>
        </div>
        ${c.atraso && html`<div class="item-lista__sub">Serviço feito ${c.atraso}</div>`}
        <div class="visita-obs">
          ${c.itens.map((i) => html`<div class="item-lista__sub">${i.servico}${i.aparelho ? ` (${i.aparelho})` : ''} · ${i.semValor ? 'Valor não informado' : (i.parcial ? `${formatarReais(i.valorCentavos)} · pagou ${formatarReais(i.pagoCentavos)} · falta ${formatarReais(i.saldoCentavos)}` : formatarReais(i.valorCentavos))}</div>`)}
        </div>
        <div class="item-lista__titulo" data-divida>${c.dividaCentavos > 0 ? `Deve ${formatarReais(c.dividaCentavos)}` : 'Valor não informado'}</div>
        ${c.cobradoEm && html`<div class="item-lista__sub">Cobrado em ${formatarDataBR(c.cobradoEm)}</div>`}
        <div class="acoes-cartao">
          ${botao({ texto: 'Abrir serviço', variante: 'secundario', href: `#/servico/${encodeURIComponent(c.abrirId)}`, pequeno: true })}
          ${botao({ texto: 'Cobrar cliente', variante: 'whatsapp', iconeNome: 'whatsapp', acao: 'cobrar-cliente', dados: { chave: c.chave }, pequeno: true, desabilitado: !pode })}
          ${c.cobraveis.length > 0 && botao({ texto: 'Recebi', variante: 'secundario', acao: 'recebi-cartao', dados: { chave: c.chave }, pequeno: true })}
        </div>
        ${dica && html`<p class="texto-pequeno texto-suave">${dica}</p>`}
      </div>`;
  }

  /** Os botões de situação, cada um com o número de serviços (a cor do número é a do selo do cartão). */
  function barraDeFiltros() {
    return html`<div class="filtros-servico" role="group" aria-label="Situação dos serviços">
      ${STATUS_DA_LISTA.map((o) => {
    const n = contagemDe(o.valor);
    return html`<button type="button" class="filtro-servico ${o.valor === estado.status ? 'filtro-servico--ativo' : ''}" data-acao="filtro" data-valor="${o.valor}" data-filtro="${o.valor}" aria-pressed="${o.valor === estado.status}">${o.rotulo}${n === undefined ? '' : selo(String(n), COR_DO_FILTRO[o.valor])}</button>`;
  })}
    </div>`;
  }

  function contagemDe(valor) {
    return valor === 'a-receber' ? contagens.aReceber : contagens[valor];
  }

  /** Busca os números dos botões sem travar a tela; se falhar (ex.: sem internet), os botões ficam sem número. */
  async function carregarContagens() {
    const minha = ++leituraDasContagens;
    const [porSituacao, aReceberTotal] = await Promise.all([
      contarServicosDaLista({ empresaId: usuario.empresaId, periodo: periodoAtual() }).catch(() => ({})),
      contarAReceber({ empresaId: usuario.empresaId, periodo: periodoAtual() }).catch(() => undefined),
    ]);
    if (minha !== leituraDasContagens || !ctx.ativo()) return;
    contagens = { ...porSituacao, aReceber: aReceberTotal };
    const barra = raiz.querySelector('.filtros-servico');
    if (barra) barra.outerHTML = String(barraDeFiltros());
  }

  function caixaDeBusca() {
    return html`<div class="campo"><input type="search" class="campo__entrada" data-busca placeholder="Buscar cliente" aria-label="Buscar cliente" autocomplete="off" value="${busca}"></div>`;
  }

  /** Visitas da lista que combinam com a busca (cada cartão é uma visita). */
  const visitasDaLista = () => agruparConcluidos(lista).filter((v) => visitaCombinaComBusca(v, busca));

  function corpoDaAReceber() {
    const cartoes = aReceber.cartoes.filter((c) => visitaCombinaComBusca({ clienteNome: c.clienteNome, linhas: [] }, busca));
    const t = totaisAReceber(cartoes);
    return html`
      ${blocoDoPeriodo()}
      ${cartoes.length === 0
    ? html`<div class="cartao">${busca ? estadoVazio({ icone: 'agenda', titulo: 'Nada encontrado', texto: 'Nenhum cliente com este nome.' }) : estadoVazio({ icone: 'dinheiro', titulo: 'Ninguém está devendo', texto: modoAtual() === 'tudo' ? 'Todos os serviços concluídos já foram pagos.' : 'Nada a receber neste período.' })}</div>`
    : html`<div class="cartao" data-total-a-receber><strong>Total a receber: ${formatarReais(t.dividaCentavos)}</strong> · ${t.clientes} ${t.clientes === 1 ? 'cliente' : 'clientes'}
          ${t.servicosSemValor > 0 && html`<div class="texto-pequeno texto-suave">${t.servicosSemValor} serviço(s) sem valor informado não entram na soma.</div>`}</div>
        <div class="lista" id="itens">${cartoes.map(cartaoAReceber)}</div>`}
      ${aReceber.truncado && html`<p class="texto-pequeno texto-suave">Há muitos serviços em aberto e só parte deles está na lista. Quite alguns para ver os demais.</p>`}`;
  }

  function corpoDaLista() {
    const temMais = haMais(lista.length, estado.limite);
    const visitas = visitasDaLista();
    const cartao = (g) => cartaoDaVisita(g, {
      mostrarData: true,
      motivo: estado.status === 'pendente' || estado.status === 'cancelado',
      reagendar: estado.status === 'pendente' || estado.status === 'cancelado',
    });
    const itens = estado.status === 'agendado'
      ? blocosDeAgendados(visitas).map((b) => html`<div class="bloco-agendados" data-bloco="${b.chave}"><div class="rotulo-pequeno bloco-agendados__titulo ${b.chave === 'atrasados' ? 'bloco-agendados__titulo--atrasados' : ''}">${b.titulo} · ${b.visitas.length}</div>${b.visitas.map(cartao)}</div>`)
      : visitas.map(cartao);
    return html`
      ${blocoDoPeriodo()}
      ${visitas.length === 0
    ? html`<div class="cartao">${estadoVazio({
      icone: 'agenda',
      titulo: busca ? 'Nada encontrado' : 'Nenhum serviço aqui',
      texto: busca
        ? (temMais ? 'Nenhum cliente com este nome entre os serviços lidos. Toque em "Ver mais" para procurar em mais serviços.' : 'Nenhum cliente com este nome.')
        : (modoAtual() === 'tudo' ? 'Não há serviços em aberto aqui.' : 'Não há serviços nesta situação neste período. Tente outro período.'),
    })}</div>`
    : html`<div class="lista" id="itens">${itens}</div>`}
      ${temMais ? botao({ texto: `Ver mais ${PAGINA_SERVICOS}`, variante: 'secundario', acao: 'ver-mais', bloco: true }) : ''}
      ${!temMais && visitas.length > 0 ? html`<p class="fim-da-lista">Fim da lista</p>` : ''}`;
  }

  function desenharCorpo() {
    const corpo = raiz.querySelector('#corpo-servicos');
    if (corpo) mostrar(corpo, ehAReceber(estado.status) ? corpoDaAReceber() : corpoDaLista());
  }

  function desenhar() {
    mostrar(raiz, html`
      ${topo}
      <div class="pilha">
        ${barraDeFiltros()}
        ${caixaDeBusca()}
        <div class="pilha" id="corpo-servicos"></div>
      </div>`);
    desenharCorpo();
  }

  async function trocar(mudanca) {
    Object.assign(estado, mudanca, { limite: busca ? LIMITE_DA_BUSCA : PAGINA_SERVICOS });
    try {
      if (await ler()) {
        // Trocar de situação redesenha tudo (botão marcado); mudar de período só a lista.
        if (mudanca.status !== undefined) desenhar(); else desenharCorpo();
      }
      carregarContagens();
    } catch (e) { mostrarErro(e); }
  }

  // Busca por cliente: espera a pessoa parar de digitar; com texto, lê mais serviços de uma vez (a busca é na tela).
  let relogioDaBusca = null;
  const aoDigitar = (e) => {
    if (!e.target?.matches?.('[data-busca]')) return;
    clearTimeout(relogioDaBusca);
    relogioDaBusca = setTimeout(async () => {
      busca = e.target.value;
      const limiteNovo = busca ? LIMITE_DA_BUSCA : PAGINA_SERVICOS;
      try {
        if (limiteNovo !== estado.limite && !ehAReceber(estado.status)) { estado.limite = limiteNovo; if (await ler()) desenharCorpo(); } else desenharCorpo();
      } catch (erro) { mostrarErro(erro); }
    }, 250);
  };
  raiz.addEventListener('input', aoDigitar);
  // Calendário do modo Dia: escolher uma data muda o dia do período.
  const aoEscolherData = (e) => {
    if (!e.target?.matches?.('[data-data]') || !e.target.value) return;
    trocar({ ref: deISO(e.target.value) });
  };
  raiz.addEventListener('change', aoEscolherData);

  const desligar = aoClicar(raiz, {
    filtro: (el) => { const v = statusValido(el.dataset.valor); if (v !== estado.status) trocar({ status: v }); },
    'cobrar-cliente': (el) => {
      const c = aReceber.cartoes.find((x) => x.chave === el.dataset.chave);
      if (!c || c.cobraveis.length === 0) return;
      const e = sessao.empresa || {};
      const texto = montarCobranca(modeloDaEmpresa(e), {
        nome: String(c.clienteNome || '').split(' ')[0], empresa: e.nome, pix: e.chavePix,
        itens: c.cobraveis.map((i) => ({ servico: i.servico, aparelho: i.aparelho, data: i.data, centavos: i.saldoCentavos })),
      });
      const link = linkWhatsappDoCliente(c.whatsapp, texto);
      if (!link) { toast('Este cliente não tem WhatsApp cadastrado.', 'erro'); return; }
      window.open(link, '_blank', 'noopener');
      registrarCobranca(usuario.empresaId, c.cobraveis.map((i) => i.id)).then(() => trocar({})).catch(mostrarErro);
    },
    'recebi-cartao': async (el) => {
      const c = aReceber.cartoes.find((x) => x.chave === el.dataset.chave);
      if (!c) return;
      const itens = c.cobraveis.map((i) => ({ id: i.id, nome: i.servico, saldoCentavos: i.saldoCentavos }));
      const r = await pedirPagamento({
        titulo: 'Recebi um valor', saldoMaximoCentavos: c.dividaCentavos,
        explicacao: 'O app abate dos serviços na ordem em que aparecem.',
        previsao: (v) => distribuirRecebimento(itens, v).divisao.map((d) => `${itens.find((x) => x.id === d.id).nome}: ${formatarReais(d.centavos)}${d.quita ? ' (quita)' : ''}`).join(' · '),
      });
      if (!r) return;
      await comCarregando(el, async () => {
        try {
          const ids = c.cobraveis.map((i) => i.id);
          const linhas = (await Promise.all(ids.map((id) => buscarServico(usuario.empresaId, id)))).filter(Boolean);
          await registrarRecebimentoDaVisita(usuario.empresaId, linhas, r);
          toast('Pagamento registrado.', 'sucesso');
          await trocar({});
        } catch (e) { mostrarErro(e); }
      });
    },
    modo: (el) => { const m = modoValido(el.dataset.modo); if (m && m !== modoAtual()) trocar({ modo: m }); },
    'mes-anterior': () => trocar({ ref: moverReferencia(modoAtual(), estado.ref, -1) }),
    'mes-seguinte': () => trocar({ ref: moverReferencia(modoAtual(), estado.ref, 1) }),
    'ver-mais': (el) => comCarregando(el, async () => {
      estado.limite += PAGINA_SERVICOS;
      try {
        if (await ler()) desenharCorpo();
      } catch (e) { estado.limite -= PAGINA_SERVICOS; mostrarErro(e); }
    }),
  });

  await carregar();
  return () => { clearTimeout(relogioDaBusca); raiz.removeEventListener('input', aoDigitar); raiz.removeEventListener('change', aoEscolherData); desligar(); };
}
