// =============================================================================
// TELA: Detalhe do agendamento / serviço (/servico/:id)
// =============================================================================
// Mostra a visita inteira: cliente, local, dia e hora, e UM CARTÃO POR APARELHO
// com um cartão por serviço dentro (cada um com seu técnico e seu botão
// "Concluir serviço"). Serviços antigos aparecem como uma visita de um serviço.
//   * TÉCNICO: vê só os serviços dele, NUNCA o valor. Pode adicionar serviço
//     na visita (depois de escolher ou cadastrar o aparelho).
//   * ADMINISTRADOR: também vê/edita valor e "pago", e pode editar, cancelar
//     ou excluir o agendamento.
// =============================================================================

import { tiposDoEquipamento, opcoesDeServico } from '../dominio/catalogo-servicos.js';
import { html, bruto, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro, escolher, pedirTexto } from '../nucleo/ui.js';
import { icone } from '../nucleo/icones.js';
import { cabecalho, botao, selo, listaDeDados, esqueletos, aviso } from '../nucleo/componentes.js';
import { podeVerValores, podeGerirClientes } from '../nucleo/permissoes.js';
import { lerCustoDoServico, salvarCustoDoServico } from '../servicos/custos.js';
import { CATEGORIAS_DE_CUSTO, somarPorCategoria } from '../dominio/custos.js';
import { abrirCustos } from './_custos.js';
import { sessao, tiposAtivos } from '../nucleo/sessao.js';
import {
  buscarServico, salvarObservacaoDoServico, marcarPendente, listarLinhasDoAgendamento, cancelarAgendamentoCompleto, excluirAgendamentoCompleto, excluirServicoMantendoAgendamento, excluirServico, editarDescricao, marcarPago, registrarCobranca, informarServicoNaVisita, informarAparelhoNaLinha, corrigirServicoAdicionado, excluirServicoAdicionado, marcarIncluidosComoVistos, marcarReatribuicoesComoVistas, buscarValores, iniciarVisita, corrigirHorariosDoServico, registrarPagamento, corrigirPagamento, apagarPagamento, limparPagamentos, registrarRecebimentoDaVisita, corrigirTipoDoConcluido, trocarAparelhoDaVisita } from '../servicos/servicos.js';
import { listarAparelhosDoCliente } from '../servicos/aparelhos.js';
import { perguntarMotivoDaPendencia } from './pendencia.js';
import { seloDoServico, resumoDaVisita, estaPendente, STATUS, ehLinhaSemServico, precisaInformarAparelhoEServico, textoDosTecnicos, nomesDosTecnicos, servicoTemTecnico } from '../dominio/servicos.js';
import { resumoDoAparelho, equipamentoDoAparelho } from '../dominio/aparelhos.js';
import { formatarDataHoraBR, formatarDataBR, paraISO, hojeISO } from '../dominio/datas.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { linkWhatsappDoCliente } from '../dominio/whatsapp.js';
import { linhasCobraveis, montarCobranca, modeloDaEmpresa, saldoDaLinha } from '../dominio/cobranca.js';
import { situacaoDePagamento, distribuirRecebimento } from '../dominio/pagamentos.js';
import { pedirPagamento, textoDaDivisao } from './pagamento-comum.js';
import { textoDoRetorno } from './agendamento-comum.js';
import { pedirCorrecaoDeHorarios } from './tempo-comum.js';
import { horaDeCampo, tempoNoCliente, textoDeMinutos, inicioDaVisita, horarioConferido, seloDaLinha } from '../dominio/tempo-servico.js';
import { carregarEstilos, contextoDoUsuario, mostrarErroComTentar, mostrarNaoEncontrado, abrirNavegacao, linkLigar, tituloSecao, oferecerAvisoDasLinhas } from './servicos-comum.js';

const semInternet = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Pacote 99: valor da linha + ícone tocável no fim (o texto fica alinhado com o ícone). */
function comIcone(valor, acao, nomeIcone, rotulo) {
  return html`<span class="dado-com-icone"><span class="dado-com-icone__texto">${valor}</span><button type="button" class="dado-icone" data-acao="${acao}" aria-label="${rotulo}">${icone(nomeIcone, 20)}</button></span>`;
}

/** Pacote 99: só a cidade (último trecho do endereço); com um trecho só, mostra o texto puro. */
function localRecolhivel(local) {
  if (!local) return '';
  const partes = String(local).split(' · ');
  if (partes.length < 2) return local;
  const cidade = partes[partes.length - 1];
  return html`<button type="button" class="link-local" data-acao="alternar-local" aria-expanded="false" data-cidade="${cidade}" data-completo="${local}">${cidade} ›</button>`;
}

export default async function montar(ctx) {
  const { raiz, params, ir } = ctx;
  const usuario = contextoDoUsuario();
  const voltarPara = '#/agenda';
  let linhasDaTela = []; // linhas da visita que estão na tela (para saber quais serviços cada aparelho já tem)
  const custos = {}; // Pacote 98: linhas de custo dos serviços concluídos (só o administrador lê)
  const detalhesAbertos = new Set(); // "Ver detalhes" abertos (continuam abertos depois de atualizar a tela)
  let desligar = () => {}; // remove os cliques ao sair da tela (não vazam para a próxima)

  async function carregar() {
    mostrar(raiz, html`${cabecalho({ titulo: 'Serviço', voltarPara })}${esqueletos(2)}`);
    try {
      await carregarEstilos();
      const servico = await buscarServico(usuario.empresaId, params.id);
      if (!ctx.ativo()) return;
      if (!servico) return mostrarNaoEncontrado(raiz, 'Serviço não encontrado', 'Ele pode ter sido excluído.', voltarPara);
      const linhas = await listarLinhasDoAgendamento(usuario.empresaId, servico, { tecnicoUid: usuario.admin ? null : usuario.uid });
      // Se a consulta não trouxe a própria linha (por segurança), mostra ao menos ela.
      if (!linhas.some((l) => l.id === servico.id)) linhas.push(servico);
      // O administrador lê o valor; o técnico só se foi liberado ("Pode ver valores").
      const valores = {};
      if (podeVerValores(sessao)) {
        await Promise.all(linhas.filter((l) => l.status === STATUS.CONCLUIDO).map(async (l) => {
          valores[l.id] = await buscarValores(usuario.empresaId, l.id).catch(() => null);
        }));
      }
      if (usuario.admin) {
        await Promise.all(linhas.filter((l) => l.status === STATUS.CONCLUIDO).map(async (l) => {
          custos[l.id] = (await lerCustoDoServico(usuario.empresaId, l.id).catch(() => ({ itens: [] }))).itens;
        }));
      }
      if (!ctx.ativo()) return;
      desenhar(servico, linhas, valores);
      if (ctx.consulta?.get('informar') === '1' && linhas.some((l) => l.status === STATUS.AGENDADO)) {
        history.replaceState(null, '', `#/servico/${encodeURIComponent(servico.id)}`); // tira o "?informar=1" para não reabrir ao voltar
        setTimeout(() => raiz.querySelector('[data-acao="informar-servico"], [data-acao="informar-aparelho"], [data-acao="adicionar-servico"]')?.click(), 0);
      }
      // O administrador abriu: o aviso de "incluído em campo" some do Início (sem atrapalhar a tela se falhar).
      if (usuario.admin) marcarIncluidosComoVistos(usuario.empresaId, linhas).catch(() => {});
      if (usuario.admin) marcarReatribuicoesComoVistas(usuario.empresaId, linhas).catch(() => {});
    } catch (erro) {
      if (ctx.ativo()) mostrarErroComTentar(raiz, erro, carregar, cabecalho({ titulo: 'Serviço', voltarPara }));
    }
  }

  /** Nome do serviço entre aspas; sem serviço definido, fala do agendamento. */
  function nomeNoAviso(l) { return ehLinhaSemServico(l) || !l.tipoServicoNome ? 'Este agendamento' : `"${l.tipoServicoNome}"`; }

  /** Agrupa as linhas por aparelho (linhas sem aparelho ficam juntas). */
  function porAparelho(linhas) {
    const mapa = new Map();
    for (const l of linhas) {
      const chave = l.aparelhoId || '';
      if (!mapa.has(chave)) mapa.set(chave, []);
      mapa.get(chave).push(l);
    }
    return [...mapa.entries()];
  }

  /** Serviços ainda NÃO informados neste aparelho (nesta visita): os já informados não aparecem mais. */
  function servicosQueFaltam(aparelhoId) {
    const jaTem = linhasDaTela.filter((x) => x.status === STATUS.AGENDADO && x.aparelhoId === aparelhoId && x.tipoServicoId).map((x) => x.tipoServicoId);
    return tiposAtivos().filter((t) => !jaTem.includes(t.id));
  }

  /**
   * O botão principal de uma linha ainda aberta (pacote 23):
   *   - sem aparelho: "Informar aparelho e serviço" (pergunta os dois);
   *   - com serviço e sem aparelho (pacote 25): "Informar o aparelho" (pergunta só o aparelho);
   *   - com aparelho e sem serviço: "Informar o serviço" (não pergunta o aparelho; só oferece o que ainda falta);
   *   - tudo informado: "Concluir serviço".
   */
  function botaoDaLinha(l) {
    if (!precisaInformarAparelhoEServico(l)) return botao({ texto: 'Concluir serviço', iconeNome: 'check', href: `#/concluir/${l.id}`, bloco: true });
    if (!l.aparelhoId && l.tipoServicoId) {
      // Pacote 25: o serviço já está (veio do pedido do cliente); falta só o aparelho.
      return botao({ texto: 'Informar o aparelho', iconeNome: 'mais', acao: 'informar-aparelho', dados: { id: l.id }, bloco: true });
    }
    if (l.aparelhoId && !l.tipoServicoId) {
      return servicosQueFaltam(l.aparelhoId).length > 0
        ? botao({ texto: 'Informar o serviço', iconeNome: 'mais', acao: 'informar-servico', dados: { id: l.id }, bloco: true })
        : html`<p class="texto-suave texto-pequeno">Todos os serviços deste aparelho já foram informados.</p>`;
    }
    return botao({ texto: 'Informar aparelho e serviço', iconeNome: 'mais', acao: 'adicionar-servico', bloco: true });
  }

  /**
   * Pacote 26: o selo de retorno de um serviço JÁ CONCLUÍDO mostra o prazo que foi realmente usado na conclusão
   * (ex.: "Retorno em 12 meses"), e não o prazo padrão do tipo. Agendado/cancelado: o padrão do tipo, como antes.
   */
  function tipoParaOSelo(l) {
    const tipo = sessao.tipos.find((t) => t.id === l.tipoServicoId) || { geraRetorno: l.geraRetorno, retornoPadraoMeses: l.retornoMeses };
    if (l.status === STATUS.CONCLUIDO && l.geraRetorno === true && l.retornoMeses) return { ...tipo, geraRetorno: true, retornoPadraoMeses: l.retornoMeses };
    return tipo;
  }
  /**
   * Pacote 71: as ações de cada serviço ficam num menu ⋮ (só as que valem para a situação dele).
   * Concluído: Editar e Excluir. Cancelado: Reagendar e Excluir. Agendado: Editar, Reagendar (só este serviço; se ainda não tem serviço, a visita inteira), Cancelar e Excluir.
   * Técnico: só o que ele mesmo incluiu (Editar e Excluir).
   */
  function opcoesDaLinha(l, linhas = linhasDaTela) {
    // Pacote 82: "Observação" no menu (o mesmo campo "Observações do serviço" do Editar): administrador em qualquer situação,
    // técnico nos serviços agendados dele.
    const obs = { id: 'observacao', rotulo: l.obsServico ? 'Editar observação' : 'Observação' };
    // Pacote 84: qualquer serviço agendado pode ficar pendente (administrador e técnico), um a um.
    const pend = { id: 'marcar-pendente', rotulo: 'Marcar como pendente' };
    if (l.status === STATUS.CONCLUIDO) return usuario.admin ? [{ id: 'editar-menu', rotulo: 'Editar' }, obs, { id: 'excluir-concluido', rotulo: 'Excluir', perigo: true }] : [];
    if (l.status === STATUS.CANCELADO) return usuario.admin ? [{ id: 'reagendar', rotulo: 'Reagendar' }, obs, { id: 'excluir-cancelado', rotulo: 'Excluir', perigo: true }] : [];
    if (l.status !== STATUS.AGENDADO) return [];
    if (usuario.admin) {
      // Pacote 73: Reagendar mexe só neste serviço (calendário, horário vago e técnicos livres). Sem serviço informado, a visita inteira muda.
      const mesmoAparelho = Boolean(l.aparelhoId) && linhas.some((o) => o.id !== l.id && o.status === STATUS.AGENDADO && o.aparelhoId === l.aparelhoId);
      return [
        ...(ehLinhaSemServico(l) ? [{ id: 'reagendar', rotulo: 'Reagendar' }, obs, pend] : [
          { id: 'editar', rotulo: 'Mudar serviço' },
          obs,
          mesmoAparelho
            ? { id: 'reagendar-servico', rotulo: 'Reagendar', desativado: true, dica: 'Este aparelho tem outro serviço na visita. Use o Reagendar do agendamento inteiro.' }
            : { id: 'reagendar-servico', rotulo: 'Reagendar' },
          pend,
        ]),
        { id: 'cancelar-servico', rotulo: 'Cancelar serviço' },
        { id: 'excluir-servico', rotulo: 'Excluir', perigo: true },
      ];
    }
    return l.adicionadoPeloTecnico === true ? [{ id: 'editar-adicionado', rotulo: 'Editar' }, obs, pend, { id: 'excluir-adicionado', rotulo: 'Excluir', perigo: true }] : [obs, pend];
  }

  function botaoDoMenuDaLinha(l) {
    return opcoesDaLinha(l).length === 0 ? '' : botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu-linha', dados: { id: l.id, situacao: l.status }, rotulo: 'Mais opções do serviço', pequeno: true });
  }

  /** `repetidos`: o que o cabeçalho e o cartão de cima já dizem (nome do serviço, situação, técnicos) e não precisa se repetir na linha. */
  function cartaoDaLinha(l, valores, cobraveis, repetidos = {}) {
    const sit = seloDaLinha(l);
    const agendada = l.status === STATUS.AGENDADO;
    const concluida = l.status === STATUS.CONCLUIDO;
    const valor = valores[l.id];
    const nota = l.obsServico || (agendada ? l.descricao : '');
    return html`
      <div class="visita-servico ${concluida ? 'visita-servico--concluido' : ''} ${l.status === STATUS.CANCELADO ? 'visita-servico--cancelado' : ''}" data-linha="${l.id}">
        <div class="visita-servico__topo">
          <div class="expande">
            ${l.tipoServicoNome && !repetidos.nome && html`<div class="visita-servico__nome">${l.tipoServicoNome}</div>`}
            ${!repetidos.tecnicos && html`<div class="item-lista__sub">${textoDosTecnicos(l) ? `${nomesDosTecnicos(l).length > 1 ? 'Técnicos' : 'Técnico'}: ${textoDosTecnicos(l)}` : 'Sem técnico'}</div>`}
          </div>
          ${botaoDoMenuDaLinha(l)}
        </div>
        <div class="visita-servico__selos">
          ${!ehLinhaSemServico(l) && selo(textoDoRetorno(tipoParaOSelo(l)), l.geraRetorno ? 'azul' : '')}
          ${!repetidos.situacao && selo(sit.texto, sit.tom)}
          ${l.adicionadoPeloTecnico === true && selo('Incluído pelo técnico')}
          ${concluida && horarioConferido(l) === false && selo('Horário não conferido', 'amarelo')}
        </div>
        ${nota && html`<div class="visita-obs">${nota}</div>`}
        ${concluida && !usuario.admin && listaDeDados([
          ['Concluído em', formatarDataHoraBR(l.dataConclusao)],
          ...(l.iniciadoEm instanceof Date ? [['Início', horaDeCampo(l.iniciadoEm)]] : []),
          ...(horarioConferido(l) === false ? [['Horários', 'Sugeridos pelo app, não conferidos (fora das médias)']] : []),
          ...(tempoNoCliente(l) !== null ? [['Tempo no cliente', textoDeMinutos(tempoNoCliente(l))]] : []),
          ...(l.atrasoMotivo ? [['Motivo do atraso', l.atrasoDetalhe ? `${l.atrasoMotivo} — ${l.atrasoDetalhe}` : l.atrasoMotivo]] : []),
          ['Técnico', l.concluidoPorNome],
          ['O que foi feito', l.descricao],
          ['Cliente pagou?', l.pago ? 'Sim' : 'Não'],
          ...linhasDeValor(valor, l),
          ['Garantia até', l.garantiaAte ? formatarDataBR(l.garantiaAte) : ''],
          ['Próximo retorno', l.dataRetorno ? formatarDataBR(l.dataRetorno) : ''],
        ])}
        ${concluida && usuario.admin && html`
          ${listaDeDados([
            ['Concluído em', formatarDataHoraBR(l.dataConclusao)],
            ['O que foi feito', l.descricao],
            ...resumoDeValorDoAdmin(valor, l),
            ['Garantia até', l.garantiaAte ? formatarDataBR(l.garantiaAte) : ''],
            ['Próximo retorno', l.dataRetorno ? formatarDataBR(l.dataRetorno) : ''],
          ])}
          ${valor && situacaoDePagamento(l, valor).saldoCentavos > 0 && blocoDePagamentos(l, valor)}
          ${detalhesDoAdmin(l, valor)}`}
        ${(l.status === STATUS.CANCELADO || estaPendente(l)) && l.motivoPendencia && html`<div class="visita-obs">Motivo: ${l.motivoPendencia}</div>`}
        ${agendada && botaoDaLinha(l)}
      </div>`;
  }

  /** Pacote 32 (admin): pagamentos já feitos, cada um numa linha tocável (abre Corrigir / Apagar). */
  function blocoDePagamentos(l, valor) {
    const p = situacaoDePagamento(l, valor);
    if (p.pagamentos.length === 0) return '';
    return html`
      <div class="pagamentos-lista" data-bloco="pagamentos">
        ${p.pagamentos.map((pg, i) => html`
          <button type="button" class="pagamento-linha" data-acao="pagamento" data-id="${l.id}" data-indice="${i}" data-pagamento="${i}">
            <span>${pg.em ? `${formatarDataBR(pg.em)} · ` : ''}${formatarReais(pg.centavos)}${pg.implicito ? ' (ao concluir)' : ''}</span><span aria-hidden="true">›</span>
          </button>`)}
      </div>`;
  }

  /**
   * Admin (Pacote 33): "Valor do serviço" é sempre o valor integral; "Valor pago" e "Valor a pagar" só aparecem com pagamento parcial
   * (nada pago: só "Valor a pagar"; quitado: só "Valor do serviço" — o histórico de pagamentos fica em "Ver detalhes").
   */
  function resumoDeValorDoAdmin(valor, linha) {
    if (!valor) return [['Valor do serviço', 'Ainda não informado']];
    const p = situacaoDePagamento(linha, valor);
    const itens = [['Valor do serviço', formatarReais(valor.valorCentavos)]];
    if (p.saldoCentavos > 0) {
      if (p.pagoCentavos > 0) itens.push(['Valor pago', formatarReais(p.pagoCentavos)]);
      itens.push(['Valor a pagar', formatarReais(p.saldoCentavos)]);
    }
    return itens;
  }

  /** Pacote 98 (só administrador): uma linha por categoria usada, Custo total e Lucro (valor do serviço - custo). */
  function linhasDeCusto(l, valor) {
    const itens = custos[l.id] || [];
    if (itens.length === 0) return [];
    const soma = somarPorCategoria(itens);
    const total = itens.reduce((t, i) => t + i.v, 0);
    return [
      ...CATEGORIAS_DE_CUSTO.filter((c) => soma[c.id]).map((c) => [c.rotulo, formatarReais(soma[c.id])]),
      ['Custo total', formatarReais(total)],
      ...(valor ? [['Lucro', html`<strong class="dados__total">${formatarReais(valor.valorCentavos - total)}</strong>`]] : []),
    ];
  }

  /** Admin: "Ver detalhes" (recolhido): horários, tempo, atraso, quem concluiu, composição do valor e cobrança. */
  function detalhesDoAdmin(l, valor) {
    const horarios = [
      ...(l.iniciadoEm instanceof Date ? [['Início', horaDeCampo(l.iniciadoEm)]] : []),
      ...(horarioConferido(l) === false ? [['Horários', 'Sugeridos pelo app, não conferidos (fora das médias)']] : []),
      ...(tempoNoCliente(l) !== null ? [['Tempo no cliente', textoDeMinutos(tempoNoCliente(l))]] : []),
      ...(l.atrasoMotivo ? [['Motivo do atraso', l.atrasoDetalhe ? `${l.atrasoMotivo} — ${l.atrasoDetalhe}` : l.atrasoMotivo]] : []),
      ['Técnico', l.concluidoPorNome],
    ].filter(([, v]) => v);
    // Pacote 37: valores em bloco próprio, com o Total em destaque no fim.
    const valores = [
      ...(valor ? [['Valor do serviço', formatarReais(valor.baseCentavos)], ...valor.extras.map((e) => [`Extra: ${e.descricao}`, formatarReais(e.valorCentavos)]), ...(valor.descontoCentavos > 0 ? [['Desconto', `- ${formatarReais(valor.descontoCentavos)}`]] : []), ['Total', html`<strong class="dados__total">${formatarReais(valor.valorCentavos)}</strong>`]] : []),
      ...linhasDeCusto(l, valor),
      ...(l.cobradoEm && !l.pago ? [['Cobrado em', formatarDataBR(l.cobradoEm)]] : []),
    ].filter(([, v]) => v);
    const itens = [...horarios, ...valores];
    const bloco = (titulo, lista) => (lista.length === 0 ? '' : html`<div class="detalhes-bloco" data-bloco-detalhe="${titulo}"><h4 class="detalhes-bloco__titulo">${titulo}</h4>${listaDeDados(lista)}</div>`);
    const pagamentosNosDetalhes = valor && situacaoDePagamento(l, valor).saldoCentavos === 0 ? blocoDePagamentos(l, valor) : '';
    if (itens.length === 0 && !pagamentosNosDetalhes) return '';
    return html`<details class="detalhes-servico" data-detalhes="${l.id}" ${detalhesAbertos.has(l.id) ? bruto('open') : ''}><summary>Ver detalhes</summary>${pagamentosNosDetalhes}${bloco('Horários', horarios)}${bloco('Valores', valores)}</details>`;
  }

  /** Linhas "Valor / Extras / Desconto / Total" para a lista de dados (vazio se não pode ver). */
  function linhasDeValor(valor, linha) {
    if (!podeVerValores(sessao)) return [];
    if (!valor) return [['Valor', usuario.admin ? 'Ainda não informado' : 'Ainda não confirmado']];
    const itens = [['Valor do serviço', formatarReais(valor.baseCentavos)]];
    for (const e of valor.extras) itens.push([`Extra: ${e.descricao}`, formatarReais(e.valorCentavos)]);
    if (valor.descontoCentavos > 0) itens.push(['Desconto', `- ${formatarReais(valor.descontoCentavos)}`]);
    itens.push(['Total', formatarReais(valor.valorCentavos)]);
    if (usuario.admin && linha) {
      const p = situacaoDePagamento(linha, valor);
      if (p.pagoCentavos > 0) itens.push(['Já pago', formatarReais(p.pagoCentavos)]);
      if (p.saldoCentavos > 0) itens.push(['Falta pagar', formatarReais(p.saldoCentavos)]);
    }
    return itens;
  }

  function desenhar(s, linhas, valores) {
    linhasDaTela = linhas;
    const totalDaVisita = linhas.reduce((t, l) => t + (valores[l.id]?.valorCentavos || 0), 0);
    const concluidasComValor = linhas.filter((l) => valores[l.id]).length;
    const abertas = linhas.filter((l) => l.status === STATUS.AGENDADO);
    const agendado = abertas.length > 0;
    const temServicoReal = abertas.some((l) => !ehLinhaSemServico(l));
    // Cancelado (e nada mais aberto): espera uma nova data. Concluídos ficam sempre guardados.
    const canceladas = linhas.filter((l) => l.status === STATUS.CANCELADO);
    const aguardando = !agendado && canceladas.length > 0;
    const temConcluida = linhas.some((l) => l.status === STATUS.CONCLUIDO);
    const aguardandoSemConcluida = () => aguardando && !temConcluida;
    // Pacote 39: cada serviço tem os próprios botões no cartão; o agendamento inteiro (2 ou mais serviços que não foram concluídos)
    // tem uma linha "Todo o agendamento" no cartão de cima. O rodapé não tem botões.
    const naoConcluidas = linhas.filter((l) => l.status !== STATUS.CONCLUIDO);
    const linhaDoAgendamento = usuario.admin && naoConcluidas.length >= 2;
    const situacao = agendado ? seloDaLinha(abertas[0], new Date(), { curto: true }) : (aguardandoSemConcluida() ? seloDoServico(canceladas[0], new Date(), { curto: true }) : seloDoServico(linhas.find((l) => l.status === STATUS.CONCLUIDO) || linhas[0], new Date(), { curto: true }));
    const ligar = linkLigar(s.clienteWhatsapp);
    const whats = linkWhatsappDoCliente(s.clienteWhatsapp, '');
    const tecnicos = [...new Set(linhas.flatMap((l) => nomesDosTecnicos(l)).filter(Boolean))].join(', ');
    const observacao = s.obsAgendamento || '';
    const unico = linhas.length === 1 && !ehLinhaSemServico(linhas[0]);
    const grupos = porAparelho(linhas);
    // O que já aparece no cabeçalho e no cartão de cima não se repete nas linhas (visita com um serviço só: título e situação; todos com os mesmos técnicos: técnicos).
    const repetidos = { situacao: unico, tecnicos: Boolean(tecnicos) && linhas.every((l) => textoDosTecnicos(l) === textoDosTecnicos(linhas[0])) };
    const cobraveis = usuario.admin ? linhasCobraveis(linhas, valores) : [];
    // Se já há botão de cobrança (abre o WhatsApp do cliente com a mensagem pronta), o "WhatsApp" simples sai.
    const temCobranca = cobraveis.length > 0;
    const resumo = resumoDaVisita(linhas);
    // Pacote 33: visita toda concluída não repete telefone e endereço (ficam no cadastro do cliente).
    const visitaTodaConcluida = linhas.length > 0 && linhas.every((l) => l.status === STATUS.CONCLUIDO);
    const pendentes = canceladas.filter((l) => l.pendente === true);

    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Agendamento', voltarPara, seloCentral: html`<span class="selo selo--grande ${situacao.tom ? `selo--${situacao.tom}` : ''}" data-situacao-da-visita>${situacao.texto}</span>` })}
      <div class="pilha">
        <div class="cartao">
          ${listaDeDados([
            ['Quando', usuario.admin ? comIcone(formatarDataHoraBR(s.dataAgendada), 'icone-quando', 'calendario', 'Reagendar') : formatarDataHoraBR(s.dataAgendada)],
            ['Cliente', podeGerirClientes(sessao) ? comIcone(s.clienteId ? html`<a class="link-nome" href="#/cliente/${encodeURIComponent(s.clienteId)}?de=${encodeURIComponent('/servico/' + s.id)}" data-link-cliente>${s.clienteNome}</a>` : s.clienteNome, 'icone-cliente', 'clientes', 'Abrir ficha do cliente') : s.clienteNome],
            ...(visitaTodaConcluida ? [] : [
              ['Telefone', comIcone(s.clienteWhatsapp ? formatarTelefone(s.clienteWhatsapp) : 'Não cadastrado', 'icone-telefone', 'telefone', 'Ligar para o cliente')],
              ['Local', comIcone(s.local ? localRecolhivel(s.local) : 'Não cadastrado', 'navegar', 'navegar', 'Ir até o cliente')],
            ]),
            ['Técnicos', tecnicos ? (usuario.admin ? comIcone(tecnicos, 'icone-tecnicos', 'ferramenta', 'Trocar técnico') : tecnicos) : ''],
            ...(usuario.admin && abertas.length > 0 && inicioDaVisita(abertas) ? [['Em andamento', `desde ${horaDeCampo(inicioDaVisita(abertas))}`]] : []),
            ...(abertas[0]?.reatribuidoDeNome ? [['Passou de', `${abertas[0].reatribuidoDeNome} (atraso)`]] : []),
            ['Observação', observacao],
            ...(pendentes.length > 0 && temConcluida ? [['Situação do agendamento', resumo]] : []),
            ...(podeVerValores(sessao) && concluidasComValor > 1 ? [['Valor dos serviços', formatarReais(totalDaVisita)]] : []),
          ])}
          <div class="acoes-cartao acoes-cartao--grade">
            ${usuario.admin && abertas.length > 0 && !inicioDaVisita(abertas) && paraISO(s.dataAgendada) === hojeISO() ? botao({ texto: 'Iniciar serviço', variante: 'secundario', acao: 'iniciar-visita', pequeno: true }) : ''}
            ${whats && !temCobranca ? botao({ texto: 'WhatsApp', variante: 'whatsapp', href: whats, externo: true, pequeno: true }) : ''}
          </div>
          ${linhaDoAgendamento && html`
            <div class="agendamento-todo" data-bloco="todo-agendamento">
              <div class="agendamento-todo__rotulo">Todo o agendamento</div>
              <div class="acoes-cartao">
                ${abertas.length >= 2 ? botao({ texto: 'Cancelar', variante: 'secundario', acao: 'cancelar', pequeno: true }) : ''}
                ${botao({ texto: 'Excluir', variante: 'perigo', iconeNome: 'lixeira', acao: 'excluir', pequeno: true })}
              </div>
            </div>`}
        </div>

        ${aguardando && aviso({ tom: 'amarelo', texto: canceladas.length > 1 ? 'Há serviços cancelados neste agendamento. Toque em Reagendar no cartão de cada serviço para escolher uma nova data, ou exclua os que não vão mais acontecer.' : 'Há um serviço cancelado neste agendamento. Toque em Reagendar no cartão dele para escolher uma nova data, ou exclua se não for mais acontecer.' })}
        ${usuario.admin && cobraveis.length > 0 && html`
          <div class="cartao" data-bloco="receber-visita">
            <div class="item-lista__sub">Falta receber</div>
            <div class="item-lista__titulo" data-falta-visita>${formatarReais(cobraveis.reduce((t, c) => t + saldoDaLinha(c, valores[c.id]), 0))}</div>
            <div class="acoes-cartao">
              ${botao({ texto: cobraveis.length > 1 ? 'Recebi um valor' : 'Registrar pagamento', variante: 'primario', acao: 'recebi-visita', pequeno: true })}
              ${botao({ texto: 'Cobrar cliente', variante: 'whatsapp', iconeNome: 'whatsapp', acao: 'cobrar', dados: { ids: cobraveis.map((c) => c.id).join(',') }, pequeno: true })}
            </div>
          </div>`}
        ${tituloSecao('Aparelhos e serviços')}
        ${grupos.map(([aparelhoId, lista]) => (!aparelhoId && lista.every((l) => l.status === STATUS.AGENDADO && ehLinhaSemServico(l)) ? html`
          <section class="cartao visita-aparelho" data-vazio="1">
            <div class="agenda-aparelho__topo">
              <div class="expande"><div class="item-lista__titulo">Aparelho e serviço ainda não foram informados</div></div>
              ${botaoDoMenuDaLinha(lista[0])}
            </div>
            ${botao({ texto: 'Informar aparelho e serviço', iconeNome: 'mais', acao: 'adicionar-servico', bloco: true })}
          </section>` : html`
          <section class="cartao visita-aparelho">
            <div class="agenda-aparelho__topo">
              <div class="expande">
                <div class="item-lista__titulo">${aparelhoId ? (lista[0].aparelhoResumo || 'Aparelho') : 'Aparelho ainda não escolhido'}</div>
                ${lista[0].obsAparelho && html`<div class="visita-obs">${lista[0].obsAparelho}</div>`}
              </div>
              ${usuario.admin && aparelhoId && botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu-aparelho', dados: { aparelho: aparelhoId }, rotulo: 'Mais opções do aparelho', pequeno: true })}
            </div>
            ${lista.map((l) => cartaoDaLinha(l, valores, cobraveis, repetidos))}
          </section>`))}

        ${temServicoReal ? html`<div class="barra-adicionar__espaco" aria-hidden="true"></div>
        <div class="barra-adicionar">${botao({ texto: 'Adicionar aparelhos e serviços', variante: 'secundario', iconeNome: 'mais', acao: 'adicionar-servico', bloco: true })}</div>` : ''}
        ${usuario.admin && temConcluida ? html`<p class="texto-suave texto-pequeno">Serviço concluído é registro e garantia: o administrador só corrige o que está errado, e excluir pede confirmação.</p>` : ''}
      </div>`);

    desligar();
    // Depois de excluir: se ainda sobrou serviço na visita, continua nela (usando um serviço que existe);
    // se não sobrou nada, volta para a Agenda. Evita recarregar o endereço de um serviço já apagado.
    function seguirDepoisDeExcluir(idsExcluidos) {
      const restantes = linhas.filter((l) => !idsExcluidos.includes(l.id));
      if (restantes.length === 0) { ir('/agenda'); return; }
      if (restantes.some((l) => l.id === s.id)) { ctx.recarregar(); return; }
      ir(`/servico/${encodeURIComponent(restantes[0].id)}`, { substituir: true });
    }

    /** Relê só os serviços alterados e redesenha (sem recarregar a visita inteira). */
    async function atualizar(ids) {
      for (const id of ids) {
        // eslint-disable-next-line no-await-in-loop
        const nova = await buscarServico(usuario.empresaId, id);
        const i = linhas.findIndex((x) => x.id === id);
        if (nova && i >= 0) linhas[i] = nova;
        // eslint-disable-next-line no-await-in-loop
        valores[id] = await buscarValores(usuario.empresaId, id).catch(() => null);
        // eslint-disable-next-line no-await-in-loop
        if (usuario.admin) custos[id] = (await lerCustoDoServico(usuario.empresaId, id).catch(() => ({ itens: [] }))).itens;
      }
      if (ctx.ativo()) desenhar(linhas.find((x) => x.id === s.id) || s, linhas, valores);
    }

    /** Executa e mostra no aviso a mensagem de texto que a ação devolver; falha inesperada também avisa. */
    const tentar = async (fazer) => {
      try {
        const aviso = await fazer();
        if (typeof aviso === 'string' && aviso) toast(aviso, 'erro');
      } catch {
        toast('Não foi possível abrir. Tente de novo.', 'erro');
      }
    };
    /** Reagendar (calendário) e trocar técnico (chave inglesa) usam a mesma tela de edição; "foco" abre já no técnico. */
    const abrirEdicao = (foco) => tentar(() => {
      if (!usuario.admin) return null;
      if (abertas.length === 0) return linhas.some((l) => l.status === STATUS.CONCLUIDO) && !linhas.some((l) => l.status === STATUS.CANCELADO) ? 'Este serviço já foi concluído. Não dá para reagendar.' : 'Este serviço foi cancelado. Use Reagendar no cartão do serviço.';
      if (semInternet()) return 'Sem internet. Não foi possível reagendar.';
      const id = encodeURIComponent(abertas[0].id);
      const q = new URLSearchParams(abertas.length >= 2 ? {} : { so: abertas[0].id, reagendar: '1' });
      if (foco) q.set('foco', foco);
      const texto = q.toString();
      ir(`/servico/${id}/editar${texto ? `?${texto}` : ''}`);
      return null;
    });

    const acoes = {
      // Pacote 99: ícones do cartão — cada um avisa com clareza quando não dá (sem internet, dado não cadastrado, serviço já fechado).
      navegar: () => tentar(() => {
        if (!s.local && !Number.isFinite(s.localLat)) return 'Este serviço não tem endereço cadastrado.';
        if (semInternet()) return 'Sem internet. Não foi possível abrir o mapa.';
        return abrirNavegacao(s);
      }),
      'icone-telefone': () => tentar(() => {
        if (!s.clienteWhatsapp) return 'Este cliente não tem telefone cadastrado.';
        if (!ligar) return 'O telefone cadastrado parece inválido. Confira o cadastro do cliente.';
        window.location.href = ligar;
        return null;
      }),
      'icone-cliente': () => tentar(() => {
        if (!s.clienteId) return 'Este cliente não está cadastrado no sistema.';
        if (semInternet()) return 'Sem internet. Não foi possível abrir a ficha.';
        ir(`/cliente/${encodeURIComponent(s.clienteId)}?de=${encodeURIComponent('/servico/' + s.id)}`);
        return null;
      }),
      'icone-quando': () => abrirEdicao(''),
      'icone-tecnicos': () => abrirEdicao('tecnicos'),
      // Pacote 99: "Local" mostra só a cidade; tocar abre o endereço completo, tocar de novo fecha.
      'alternar-local': (el) => {
        const aberto = el.getAttribute('aria-expanded') === 'true';
        el.setAttribute('aria-expanded', aberto ? 'false' : 'true');
        el.textContent = aberto ? `${el.dataset.cidade} ›` : el.dataset.completo;
      },
      pagamento: async (el) => {
        const escolha = await escolher({ titulo: 'Este pagamento', opcoes: [{ id: 'corrigir', rotulo: 'Corrigir valor ou dia' }, { id: 'apagar', rotulo: 'Apagar pagamento' }] });
        if (escolha === 'corrigir') acoes['corrigir-pagamento'](el);
        if (escolha === 'apagar') acoes['apagar-pagamento'](el);
      },
      'registrar-pagamento': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        const saldo = saldoDaLinha(linha, valores[linha.id]);
        const r = await pedirPagamento({ titulo: 'Registrar pagamento', saldoMaximoCentavos: saldo });
        if (!r) return;
        await comCarregando(el, async () => {
          try { await registrarPagamento(usuario.empresaId, linha, r); toast('Pagamento registrado.', 'sucesso'); await atualizar([linha.id]); } catch (e) { mostrarErro(e); }
        });
      },
      'corrigir-pagamento': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        const indice = Number(el.dataset.indice);
        const sit = situacaoDePagamento(linha, valores[linha.id]);
        const atual = sit.pagamentos[indice];
        if (!atual) return;
        const r = await pedirPagamento({ titulo: 'Corrigir pagamento', saldoMaximoCentavos: sit.saldoCentavos + atual.centavos, valorInicial: atual.centavos, diaInicial: atual.em, confirmarTexto: 'Salvar correção' });
        if (!r) return;
        await comCarregando(el, async () => {
          try { await corrigirPagamento(usuario.empresaId, linha, indice, r); toast('Pagamento corrigido.', 'sucesso'); await atualizar([linha.id]); } catch (e) { mostrarErro(e); }
        });
      },
      'apagar-pagamento': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        const indice = Number(el.dataset.indice);
        const atual = situacaoDePagamento(linha, valores[linha.id]).pagamentos[indice];
        if (!atual) return;
        if (!await confirmar({ titulo: 'Apagar este pagamento?', mensagem: `${atual.em ? `${formatarDataBR(atual.em)} · ` : ''}${formatarReais(atual.centavos)}. O saldo deste serviço volta a aumentar.`, confirmar: 'Apagar pagamento', cancelar: 'Voltar', perigo: true })) return;
        await comCarregando(el, async () => {
          try { await apagarPagamento(usuario.empresaId, linha, indice); toast('Pagamento apagado.', 'sucesso'); await atualizar([linha.id]); } catch (e) { mostrarErro(e); }
        });
      },
      'recebi-visita': async (el) => {
        const itens = cobraveis.map((l) => ({ id: l.id, nome: l.tipoServicoNome, saldoCentavos: saldoDaLinha(l, valores[l.id]) }));
        const total = itens.reduce((t, i) => t + i.saldoCentavos, 0);
        const r = await pedirPagamento({
          titulo: 'Recebi um valor deste agendamento', saldoMaximoCentavos: total,
          explicacao: 'O app abate dos serviços na ordem em que aparecem.',
          previsao: (c) => textoDaDivisao(distribuirRecebimento(itens, c).divisao, itens),
        });
        if (!r) return;
        await comCarregando(el, async () => {
          try { await registrarRecebimentoDaVisita(usuario.empresaId, cobraveis, r); toast('Pagamento registrado.', 'sucesso'); await atualizar(cobraveis.map((c) => c.id)); } catch (e) { mostrarErro(e); }
        });
      },
      'editar-adicionado': (el) => comCarregando(el, async () => {
        try {
          const linha = linhas.find((l) => l.id === el.dataset.id);
          if (!linha) return;
          const jaTem = linhas.filter((l) => l.id !== linha.id && l.aparelhoId === linha.aparelhoId && l.status === STATUS.AGENDADO).map((l) => l.tipoServicoId);
          const equipamento = await equipamentoDaLinha(linha);
          const tipos = tiposDoEquipamento(tiposAtivos(), equipamento).filter((t) => !jaTem.includes(t.id));
          if (tipos.length === 0) { toast('Não há outro tipo de serviço disponível.', 'erro'); return; }
          const tipoId = await escolher({ titulo: 'Trocar para qual serviço?', opcoes: opcoesDeServico(tipos, { equipamento }) });
          if (!tipoId || tipoId === linha.tipoServicoId) return;
          await corrigirServicoAdicionado({ empresaId: usuario.empresaId, servico: linha, tipo: sessao.tipos.find((t) => t.id === tipoId) });
          toast('Serviço corrigido.', 'sucesso');
          ctx.recarregar();
        } catch (e) { mostrarErro(e); }
      }),
      'excluir-adicionado': (el) => comCarregando(el, async () => {
        try {
          const linha = linhas.find((l) => l.id === el.dataset.id);
          if (!linha) return;
          // O único serviço aberto da visita não sai por aqui: sumiria o agendamento do administrador.
          if (linhas.filter((l) => l.status === STATUS.AGENDADO).length <= 1) {
            toast('Este é o único serviço do agendamento. Se não deu para fazer, use "Não deu para fazer".', 'erro');
            return;
          }
          if (!await confirmar({ titulo: 'Excluir este serviço?', mensagem: 'Ele sai do agendamento. O cliente e os outros serviços não são afetados.', confirmar: 'Excluir serviço', cancelar: 'Voltar', perigo: true })) return;
          await excluirServicoAdicionado(usuario.empresaId, linha);
          toast('Serviço excluído.', 'sucesso');
          seguirDepoisDeExcluir([linha.id]);
        } catch (e) { mostrarErro(e); }
      }),
      'iniciar-visita': (el) => comCarregando(el, async () => {
        try {
          await iniciarVisita({ empresaId: usuario.empresaId, linhas: abertas, inicio: new Date() });
          toast('Serviço iniciado.', 'sucesso');
          ctx.recarregar();
        } catch (e) { mostrarErro(e); }
      }),
      'corrigir-horarios': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!linha) return;
        const r = await pedirCorrecaoDeHorarios({ servico: linha });
        if (!r) return;
        await comCarregando(el, async () => {
          try {
            await corrigirHorariosDoServico({ empresaId: usuario.empresaId, servico: linha, inicio: r.inicio, conclusao: r.conclusao, atraso: r.atraso });
            toast('Horários corrigidos.', 'sucesso');
            ctx.recarregar();
          } catch (e) { mostrarErro(e); }
        });
      },
      'editar-menu': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!linha) return;
        const sit = situacaoDePagamento(linha, valores[linha.id]);
        const opcoes = [
          { id: 'tipo', rotulo: 'Tipo de serviço' },
          { id: 'descricao', rotulo: 'O que foi feito' },
          { id: 'horarios', rotulo: 'Horários' },
          { id: 'valor', rotulo: valores[linha.id] ? 'Valor' : 'Informar valor' },
          { id: 'custos', rotulo: 'Custos' },
          ...(sit.saldoCentavos > 0 ? [{ id: 'pagamento', rotulo: 'Informar pagamento' }] : []),
        ];
        const escolha = await escolher({ titulo: 'Editar serviço concluído', opcoes });
        if (escolha === 'horarios') acoes['corrigir-horarios'](el);
        if (escolha === 'valor') ir(`/servico/${encodeURIComponent(linha.id)}/valor`);
        if (escolha === 'custos') {
          const salvos = await abrirCustos({
            itens: custos[linha.id] || [], valorCentavos: valores[linha.id]?.valorCentavos ?? null, verLucro: true,
            subtitulo: [linha.tipoServicoNome, linha.clienteNome].filter(Boolean).join(' · '),
            aoSalvar: (novos) => salvarCustoDoServico(usuario.empresaId, linha, novos),
          });
          if (salvos) { toast('Custos salvos.', 'sucesso'); await atualizar([linha.id]); }
        }
        if (escolha === 'descricao') acoes['editar-concluido'](el);
        if (escolha === 'pagamento') acoes['registrar-pagamento'](el);
        if (escolha === 'tipo') {
          const equipamento = await equipamentoDaLinha(linha);
          const tipos = tiposDoEquipamento(tiposAtivos(), equipamento);
          const tipoId = await escolher({ titulo: 'Tipo de serviço', opcoes: opcoesDeServico(tipos, { equipamento, comRetorno: false }) });
          const tipo = tipos.find((t) => t.id === tipoId);
          if (!tipo || tipo.id === linha.tipoServicoId) return;
          if (!await confirmar({ titulo: `Trocar para "${tipo.nome}"?`, mensagem: 'O valor e os pagamentos não mudam. A média de tempo desse serviço no Desempenho passa a contar no novo tipo.', confirmar: 'Trocar', cancelar: 'Voltar' })) return;
          await comCarregando(el, async () => {
            try { await corrigirTipoDoConcluido(usuario.empresaId, linha, tipo); toast('Tipo de serviço corrigido.', 'sucesso'); await atualizar([linha.id]); } catch (e) { mostrarErro(e); }
          });
        }
      },
      'editar-concluido': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        const texto = await pedirTexto({ titulo: 'O que foi feito?', rotulo: 'Descreva o serviço', valor: linha.descricao || '', multilinha: true, maximo: 2000, confirmar: 'Salvar' });
        if (texto === null) return;
        await comCarregando(el, async () => {
          try {
            await editarDescricao(usuario.empresaId, linha.id, texto);
            toast('Descrição corrigida.', 'sucesso');
            ctx.recarregar();
          } catch (e) { mostrarErro(e); }
        });
      },
      'excluir-cancelado': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!linha || !await confirmar({ titulo: 'Excluir este serviço cancelado?', mensagem: `"${linha.tipoServicoNome}" sai deste agendamento. Excluir apaga de vez e não pode ser desfeito.`, confirmar: 'Excluir', cancelar: 'Voltar', perigo: true })) return;
        await comCarregando(el, async () => {
          try {
            await excluirServico(usuario.empresaId, linha.id);
            toast('Serviço excluído.', 'sucesso');
            seguirDepoisDeExcluir([linha.id]);
          } catch (e) { mostrarErro(e); }
        });
      },
      'excluir-concluido': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!await confirmar({ titulo: 'Excluir este serviço concluído?', mensagem: `"${linha.tipoServicoNome}" sai do histórico e do financeiro (o valor também é apagado). Ele era registro e garantia do cliente. Não dá para desfazer.`, confirmar: 'Excluir', cancelar: 'Voltar', perigo: true })) return;
        await comCarregando(el, async () => {
          try {
            await excluirServico(usuario.empresaId, linha.id, { permitirConcluido: true });
            toast('Serviço excluído.', 'sucesso');
            seguirDepoisDeExcluir([linha.id]);
          } catch (e) { mostrarErro(e); }
        });
      },
      cobrar: (el) => {
        const ids = String(el.dataset.ids || '').split(',').filter(Boolean);
        const itens = cobraveis.filter((l) => ids.includes(l.id));
        if (itens.length === 0) return;
        const e = sessao.empresa || {};
        const texto = montarCobranca(modeloDaEmpresa(e), {
          nome: String(s.clienteNome || '').split(' ')[0], empresa: e.nome, pix: e.chavePix,
          itens: itens.map((l) => ({ servico: l.tipoServicoNome, aparelho: l.aparelhoResumo, data: l.dataConclusao, centavos: saldoDaLinha(l, valores[l.id]) })),
        });
        const link = linkWhatsappDoCliente(s.clienteWhatsapp, texto);
        if (!link) { toast('Este cliente não tem WhatsApp cadastrado.', 'erro'); return; }
        window.open(link, '_blank', 'noopener');
        registrarCobranca(usuario.empresaId, ids).then(() => atualizar(ids)).catch(mostrarErro);
      },
      'adicionar-servico': (el) => adicionarServico(el, s, abertas),
      'informar-aparelho': (el) => informarAparelhoDaLinha(el, linhas.find((l) => l.id === el.dataset.id), abertas),
      'informar-servico': (el) => informarServicoDoAparelho(el, linhas.find((l) => l.id === el.dataset.id), abertas),
      cancelar: async (el) => {
        const n = abertas.length;
        const motivo = await pedirTexto({
          titulo: 'Cancelar o agendamento?',
          mensagem: `${n === 1 ? 'O serviço agendado será cancelado' : `Os ${n} serviços agendados serão cancelados`}. Cancelar mantém ${n === 1 ? 'o serviço' : 'os serviços'} aguardando nova data: você reagenda pelo cartão de cada serviço. O cliente não será avisado automaticamente.`,
          rotulo: 'Motivo (opcional)', maximo: 300, confirmar: n === 1 ? 'Cancelar o serviço' : `Cancelar os ${n} serviços`, cancelar: 'Voltar',
        });
        if (motivo === null) return;
        await comCarregando(el, async () => {
          try {
            await cancelarAgendamentoCompleto(usuario.empresaId, linhas, motivo);
            toast('Agendamento cancelado.', 'sucesso');
            await oferecerAvisoDasLinhas('cancelado', linhas);
            ir('/agenda');
          } catch (e) { mostrarErro(e); }
        });
      },
      'cancelar-servico': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!linha) return;
        const outros = abertas.length - 1;
        const motivo = await pedirTexto({
          titulo: 'Cancelar este serviço?',
          mensagem: `${nomeNoAviso(linha)} será cancelado.${outros > 0 ? ` ${outros === 1 ? 'O outro serviço continua agendado' : `Os outros ${outros} serviços continuam agendados`}.` : ''} Cancelar mantém o serviço aguardando nova data. Para apagar de vez, use Excluir.`,
          rotulo: 'Motivo (opcional)', maximo: 300, confirmar: 'Cancelar o serviço', cancelar: 'Voltar',
        });
        if (motivo === null) return;
        await comCarregando(el, async () => {
          try {
            await cancelarAgendamentoCompleto(usuario.empresaId, [linha], motivo, linhas);
            toast('Serviço cancelado.', 'sucesso');
            await oferecerAvisoDasLinhas('cancelado', [linha]);
            // Se era o último serviço agendado, o agendamento acabou: volta para a Agenda (como cancelar o agendamento inteiro).
            if (outros === 0) ir('/agenda'); else ctx.recarregar();
          } catch (e) { mostrarErro(e); }
        });
      },
      // Editar e Reagendar abrem a tela de edição só deste serviço.
      editar: (el) => ir(`/servico/${encodeURIComponent(el.dataset.id)}/editar?so=${encodeURIComponent(el.dataset.id)}&trocar=1`), // Pacote 100: abre direto a lista de serviços
      // Pacote 73: Reagendar de UM serviço agendado = mesmo fluxo do serviço cancelado (calendário do mês, horário vago, técnicos livres).
      'reagendar-servico': (el) => ir(`/servico/${encodeURIComponent(el.dataset.id)}/editar?so=${encodeURIComponent(el.dataset.id)}&reagendar=1`),
      reagendar: (el) => ir(`/servico/${encodeURIComponent(el.dataset.id)}/editar?so=${encodeURIComponent(el.dataset.id)}`),
      'marcar-pendente': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!linha) return;
        if (!await confirmar({ titulo: 'Deixar pendente?', mensagem: 'Este serviço não foi concluído. Deseja deixá-lo pendente?', confirmar: 'Sim', cancelar: 'Não' })) return;
        const motivo = await perguntarMotivoDaPendencia();
        const outros = abertas.length - 1;
        await comCarregando(el, async () => {
          try {
            await marcarPendente(usuario.empresaId, [linha.id], motivo);
            toast('Serviço ficou pendente, aguardando reagendamento.', 'sucesso');
            // Só o administrador reagenda; o técnico só deixa pendente.
            if (usuario.admin) {
              const quando = await escolher({ titulo: 'Reagendar o serviço?', opcoes: [{ id: 'agora', rotulo: 'Reagendar agora' }, { id: 'depois', rotulo: 'Deixar para reagendar depois' }], cancelar: 'Fechar' });
              if (quando === 'agora') { ir(`/servico/${encodeURIComponent(linha.id)}/editar?so=${encodeURIComponent(linha.id)}`); return; }
            }
            // Era o último serviço agendado: o agendamento acabou de ficar sem nada agendado (como o Cancelar).
            if (outros === 0) ir('/agenda'); else ctx.recarregar();
          } catch (e) { mostrarErro(e); }
        });
      },
      'observacao': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!linha) return;
        const texto = await pedirTexto({ titulo: linha.tipoServicoNome ? `Observação: ${linha.tipoServicoNome}` : 'Observação do serviço', rotulo: 'Ex.: cliente pediu para ligar antes', valor: linha.obsServico || '', maximo: 500, multilinha: true, cancelar: 'Cancelar' });
        if (texto === null) return;
        await comCarregando(el, async () => {
          try {
            await salvarObservacaoDoServico(usuario.empresaId, linha.id, texto);
            toast(texto ? 'Observação salva.' : 'Observação apagada.', 'sucesso');
            ctx.recarregar();
          } catch (e) { mostrarErro(e); }
        });
      },
      'menu-linha': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!linha) return;
        const escolha = await escolher({ titulo: linha.tipoServicoNome || 'Serviço', opcoes: opcoesDaLinha(linha), cancelar: 'Fechar' });
        if (escolha && acoes[escolha]) acoes[escolha](el);
      },
      'menu-aparelho': async (el) => {
        const aparelhoId = el.dataset.aparelho;
        const doAparelho = linhas.filter((l) => l.aparelhoId === aparelhoId);
        const abertasDele = doAparelho.filter((l) => l.status === STATUS.AGENDADO);
        const removiveis = doAparelho.filter((l) => l.status !== STATUS.CONCLUIDO);
        const escolha = await escolher({
          titulo: doAparelho[0]?.aparelhoResumo || 'Aparelho',
          opcoes: [
            { id: 'editar-aparelho', rotulo: 'Editar aparelho' },
            abertasDele.length > 0 ? { id: 'trocar-aparelho', rotulo: 'Trocar aparelho' } : { id: 'trocar-aparelho', rotulo: 'Trocar aparelho', desativado: true, dica: 'Serviço concluído não muda de aparelho' },
            removiveis.length > 0 ? { id: 'remover-aparelho', rotulo: 'Remover da visita', perigo: true } : { id: 'remover-aparelho', rotulo: 'Remover da visita', desativado: true, dica: 'Serviço concluído fica no registro' },
          ],
          cancelar: 'Fechar',
        });
        if (escolha === 'editar-aparelho') ir(`/aparelho/${encodeURIComponent(aparelhoId)}/editar?de=${encodeURIComponent('/servico/' + s.id)}`);
        if (escolha === 'trocar-aparelho') await trocarAparelho(el, aparelhoId, abertasDele, linhas);
        if (escolha === 'remover-aparelho') await removerAparelhoDaVisita(el, removiveis, linhas, seguirDepoisDeExcluir);
      },
      'excluir-servico': async (el) => {
        const linha = linhas.find((l) => l.id === el.dataset.id);
        if (!linha) return;
        const ultimo = linhas.length === 1;
        const restam = linhas.length - 1;
        // Pacote 44: último serviço (com serviço informado) → pergunta se o agendamento também sai. "Não" mantém o agendamento sem serviço.
        if (ultimo && !ehLinhaSemServico(linha)) {
          const resposta = await escolher({
            titulo: 'Excluir o último serviço',
            mensagem: 'Este é o último serviço do agendamento. Deseja excluir também o agendamento? Sim: apaga o serviço e o agendamento. Não: apaga só o serviço, e o agendamento continua para você incluir novos aparelhos e serviços. O cliente e os aparelhos do cadastro dele nunca são apagados.',
            opcoes: [{ id: 'sim', rotulo: 'Sim' }, { id: 'nao', rotulo: 'Não' }],
            cancelar: 'Voltar',
          });
          if (!resposta) return;
          await comCarregando(el, async () => {
            try {
              if (resposta === 'nao') {
                await excluirServicoMantendoAgendamento(usuario.empresaId, linha);
                toast('Serviço excluído. O agendamento continua: informe o novo serviço.', 'sucesso');
                await atualizar([linha.id]);
              } else {
                await excluirAgendamentoCompleto(usuario.empresaId, [linha], linhas);
                toast('Agendamento excluído.', 'sucesso');
                seguirDepoisDeExcluir([linha.id]);
              }
            } catch (e) { mostrarErro(e); }
          });
          return;
        }
        if (!await confirmar({
          titulo: ultimo ? 'Excluir o agendamento?' : 'Excluir este serviço?',
          mensagem: ultimo
            ? `${ehLinhaSemServico(linha) ? 'Este agendamento' : `${nomeNoAviso(linha)} é o último serviço deste agendamento e`} será apagado inteiro. Excluir apaga de vez e não pode ser desfeito.`
            : `${nomeNoAviso(linha)} será apagado. ${restam === 1 ? 'O outro serviço continua' : `Os outros ${restam} serviços continuam`} no agendamento. Excluir apaga de vez e não pode ser desfeito.`,
          confirmar: ultimo ? 'Excluir o agendamento' : 'Excluir o serviço', cancelar: 'Voltar', perigo: true,
        })) return;
        await comCarregando(el, async () => {
          try {
            await excluirAgendamentoCompleto(usuario.empresaId, [linha], linhas);
            toast('Serviço excluído.', 'sucesso');
            seguirDepoisDeExcluir([linha.id]);
          } catch (e) { mostrarErro(e); }
        });
      },
      excluir: async (el) => {
        // O botão do cartão de cima apaga tudo o que não foi concluído (agendados e cancelados); o concluído nunca é apagado.
        const alvos = linhas.filter((l) => l.status !== STATUS.CONCLUIDO);
        const n = alvos.length;
        const descr = abertas.length > 0 && canceladas.length > 0 ? 'serviços agendados e cancelados' : (abertas.length > 0 ? 'serviços agendados' : 'serviços cancelados');
        if (!await confirmar({
          titulo: !temConcluida ? 'Excluir o agendamento?' : (abertas.length > 0 ? 'Excluir os serviços não concluídos?' : 'Excluir os serviços cancelados?'),
          mensagem: `${n === 1 ? 'O serviço' : `Os ${n} ${descr}`} deste agendamento ${n === 1 ? 'será apagado' : 'serão apagados'}.${temConcluida ? ' O serviço concluído não é apagado.' : ''} Excluir apaga de vez e não pode ser desfeito.${abertas.length > 0 ? ' Para manter aguardando nova data, use Cancelar.' : ''}`,
          confirmar: n === 1 ? 'Excluir o serviço' : `Excluir os ${n} serviços`, cancelar: 'Voltar', perigo: true,
        })) return;
        await comCarregando(el, async () => {
          try {
            await excluirAgendamentoCompleto(usuario.empresaId, linhas);
            toast('Agendamento excluído.', 'sucesso');
            seguirDepoisDeExcluir(alvos.map((l) => l.id));
          } catch (e) { mostrarErro(e); }
        });
      },
    };
    desligar = aoClicar(raiz, acoes);
  }

  /** O serviço já está na linha (veio do pedido do cliente): só falta o aparelho. Escolhe um aparelho do cliente ou cadastra um novo. */
  /** Pacote 71 (menu ⋮ do aparelho): passa os serviços ABERTOS deste aparelho, nesta visita, para outro aparelho do mesmo cliente. */
  async function trocarAparelho(el, aparelhoId, abertasDele, linhas) {
    await comCarregando(el, async () => {
      try {
        const aparelhos = await listarAparelhosDoCliente(usuario.empresaId, abertasDele[0].clienteId).catch(() => []);
        // Só os aparelhos que ainda não têm nenhum destes serviços nesta visita.
        const livres = aparelhos.filter((a) => a.id !== aparelhoId && !linhas.some((l) => l.status === STATUS.AGENDADO && l.aparelhoId === a.id && abertasDele.some((m) => m.tipoServicoId === l.tipoServicoId)));
        const escolhaId = await escolher({
          titulo: 'Trocar aparelho',
          mensagem: 'Os serviços abertos desta visita passam para o aparelho escolhido.',
          opcoes: [
            ...livres.map((a) => ({ id: a.id, rotulo: resumoDoAparelho(a) })),
            { id: '__novo', rotulo: '+ Cadastrar outro aparelho' },
          ],
          cancelar: 'Voltar',
        });
        if (!escolhaId) return;
        if (escolhaId === '__novo') {
          ir(`/cliente/${encodeURIComponent(abertasDele[0].clienteId)}/aparelho/novo?voltar=1&endereco=${encodeURIComponent(abertasDele[0].enderecoId || '')}`);
          return;
        }
        await trocarAparelhoDaVisita({ empresaId: usuario.empresaId, linhasDaVisita: linhas, deAparelhoId: aparelhoId, aparelho: livres.find((a) => a.id === escolhaId) });
        toast('Aparelho trocado.', 'sucesso');
        ctx.recarregar();
      } catch (e) { mostrarErro(e); }
    });
  }

  /** Pacote 71 (menu ⋮ do aparelho): tira o aparelho e os serviços não concluídos dele desta visita. O aparelho continua cadastrado no cliente. */
  async function removerAparelhoDaVisita(el, alvos, linhas, seguirDepoisDeExcluir) {
    const restam = linhas.length - alvos.length;
    const nome = alvos[0]?.aparelhoResumo || 'Este aparelho';
    const n = alvos.length;
    const confirmou = await confirmar({
      titulo: 'Remover da visita?',
      mensagem: restam === 0
        ? `${nome} é o único aparelho desta visita: o agendamento inteiro será apagado. O aparelho continua cadastrado no cliente. Não dá para desfazer.`
        : `${nome} e ${n === 1 ? 'o serviço dele' : `os ${n} serviços dele`} saem desta visita. O aparelho continua cadastrado no cliente. Não dá para desfazer.`,
      confirmar: 'Sim, remover', cancelar: 'Voltar', perigo: true,
    });
    if (!confirmou) return;
    await comCarregando(el, async () => {
      try {
        await excluirAgendamentoCompleto(usuario.empresaId, alvos, linhas);
        toast('Aparelho removido da visita.', 'sucesso');
        seguirDepoisDeExcluir(alvos.map((l) => l.id));
      } catch (e) { mostrarErro(e); }
    });
  }

  async function informarAparelhoDaLinha(el, linha, abertas) {
    if (!linha) return;
    await comCarregando(el, async () => {
      try {
        const aparelhos = await listarAparelhosDoCliente(usuario.empresaId, linha.clienteId).catch(() => []);
        // Só os aparelhos que ainda não têm este serviço nesta visita.
        const livres = aparelhos.filter((a) => !abertas.some((l) => l.id !== linha.id && l.aparelhoId === a.id && l.tipoServicoId === linha.tipoServicoId));
        const escolhaAparelho = await escolher({
          titulo: `Em qual aparelho? (${linha.tipoServicoNome})`,
          opcoes: [
            ...livres.map((a) => ({ id: a.id, rotulo: resumoDoAparelho(a) })),
            { id: '__novo', rotulo: '+ Cadastrar aparelho novo' },
          ],
        });
        if (!escolhaAparelho) return;
        if (escolhaAparelho === '__novo') {
          ir(`/cliente/${encodeURIComponent(linha.clienteId)}/aparelho/novo?voltar=1&endereco=${encodeURIComponent(linha.enderecoId || '')}`);
          return;
        }
        await informarAparelhoNaLinha({
          empresaId: usuario.empresaId,
          linhasDaVisita: abertas,
          linha,
          aparelho: livres.find((a) => a.id === escolhaAparelho),
          tecnico: usuario.admin ? null : { uid: usuario.uid, nome: usuario.nome },
        });
        toast('Aparelho informado.', 'sucesso');
        ctx.recarregar();
      } catch (e) { mostrarErro(e); }
    });
  }

  /** Pacote 82: equipamento do aparelho da linha ('' se não tem aparelho ou não dá para saber: a lista mostra todos). */
  async function equipamentoDaLinha(l) {
    if (!l?.aparelhoId) return '';
    const aparelhos = await listarAparelhosDoCliente(usuario.empresaId, l.clienteId).catch(() => []);
    return equipamentoDoAparelho(aparelhos.find((a) => a.id === l.aparelhoId));
  }

  /** O aparelho já está na linha: só falta o serviço. Oferece apenas os serviços que o aparelho ainda não tem na visita. */
  async function informarServicoDoAparelho(el, linha, abertas) {
    if (!linha) return;
    await comCarregando(el, async () => {
      try {
        const aparelhos = await listarAparelhosDoCliente(usuario.empresaId, linha.clienteId).catch(() => []);
        const aparelho = aparelhos.find((a) => a.id === linha.aparelhoId);
        if (!aparelho) { await adicionarServico(el, linha, abertas); return; } // aparelho apagado: volta ao caminho completo
        const equipamento = equipamentoDoAparelho(aparelho);
        const tipos = tiposDoEquipamento(servicosQueFaltam(aparelho.id), equipamento);
        if (tipos.length === 0) { toast('Este aparelho já tem todos os serviços disponíveis neste agendamento.', 'erro'); return; }
        const tipoId = await escolher({
          titulo: 'Qual serviço?',
          opcoes: opcoesDeServico(tipos, { equipamento }),
        });
        if (!tipoId) return;
        await informarServicoNaVisita({
          empresaId: usuario.empresaId,
          aparelho,
          tipo: sessao.tipos.find((t) => t.id === tipoId),
          tecnico: usuario.admin ? null : { uid: usuario.uid, nome: usuario.nome },
          linhasDaVisita: abertas,
        });
        toast('Serviço informado.', 'sucesso');
        ctx.recarregar();
      } catch (e) { mostrarErro(e); }
    });
  }

  /** Só dá para adicionar serviço depois de escolher (ou cadastrar) o aparelho. */
  async function adicionarServico(el, base, abertas) {
    await comCarregando(el, async () => {
      try {
        const aparelhos = await listarAparelhosDoCliente(usuario.empresaId, base.clienteId).catch(() => []);
        const escolhaAparelho = await escolher({
          titulo: 'Em qual aparelho?',
          opcoes: [
            ...aparelhos.map((a) => ({ id: a.id, rotulo: resumoDoAparelho(a) })),
            { id: '__novo', rotulo: '+ Cadastrar aparelho novo' },
          ],
        });
        if (!escolhaAparelho) return;
        if (escolhaAparelho === '__novo') {
          ir(`/cliente/${encodeURIComponent(base.clienteId)}/aparelho/novo?voltar=1&endereco=${encodeURIComponent(base.enderecoId || '')}`);
          return;
        }
        // O mesmo serviço não entra duas vezes no mesmo aparelho da visita.
        const jaTem = abertas.filter((l) => l.aparelhoId === escolhaAparelho).map((l) => l.tipoServicoId);
        const equipamento = equipamentoDoAparelho(aparelhos.find((a) => a.id === escolhaAparelho));
        const tipos = tiposDoEquipamento(tiposAtivos(), equipamento).filter((t) => !jaTem.includes(t.id));
        if (tipos.length === 0) { toast(tiposAtivos().length === 0 ? 'Não há tipo de serviço ativo.' : 'Este aparelho já tem todos os serviços disponíveis neste agendamento.', 'erro'); return; }
        const tipoId = await escolher({
          titulo: 'Qual serviço?',
          opcoes: opcoesDeServico(tipos, { equipamento }),
        });
        if (!tipoId) return;
        await informarServicoNaVisita({
          empresaId: usuario.empresaId,
          aparelho: aparelhos.find((a) => a.id === escolhaAparelho),
          tipo: sessao.tipos.find((t) => t.id === tipoId),
          // O técnico que adiciona fica com o serviço; o administrador mantém o técnico da visita.
          tecnico: usuario.admin ? null : { uid: usuario.uid, nome: usuario.nome },
          linhasDaVisita: abertas,
        });
        toast('Serviço informado.', 'sucesso');
        ctx.recarregar();
      } catch (e) { mostrarErro(e); }
    });
  }

  await carregar();
  const aoAbrirDetalhes = (e) => { const d = e.target.closest?.('[data-detalhes]'); if (!d) return; if (d.open) detalhesAbertos.add(d.dataset.detalhes); else detalhesAbertos.delete(d.dataset.detalhes); };
  raiz.addEventListener('toggle', aoAbrirDetalhes, true);
  return () => { raiz.removeEventListener('toggle', aoAbrirDetalhes, true); desligar(); };
}
