// =============================================================================
// TELA: Agendar serviço / Editar agendamento (só administrador)
// =============================================================================
// Rotas: /agendar  e  /servico/:id/editar
// Parâmetros opcionais na consulta (usados por Retornos, Cliente e Agenda):
//   ?cliente=ID  ?aparelho=ID  ?tipo=ID  ?data=AAAA-MM-DD
//   ?retorno=ID  -> ID do serviço de ORIGEM do lembrete de retorno; ao agendar,
//                   o lembrete passa a "agendado" (origemRetornoId).
//   ?pedido=1&data=AAAA-MM-DD&hora=HH:MM&nome=...&whatsapp=...  -> PEDIDO DE UM CLIENTE (vem do botão
//                   "Técnico: abrir no app" da mensagem do link de horários): dia e hora já vêm preenchidos,
//                   um aviso "Pedido do cliente" aparece no alto, o cliente é achado pelo WhatsApp (ou pelo nome)
//                   e, se não existir, "Cadastrar novo cliente" leva nome e WhatsApp preenchidos.
//
// REGRAS DESTA TELA
//   * UM dia e UMA hora por agendamento (dá para mudar depois). Dia, hora e técnicos da visita
//     são escolhidos juntos no seletor de tela cheia (seletor-horario.js): só dias e horários
//     livres, dentro do expediente da empresa, e a lista de técnicos livres naquele horário.
//   * Pode agendar só com cliente, dia, hora e técnico. Aparelhos e serviços
//     são opcionais aqui; o aparelho passa a ser obrigatório na CONCLUSÃO.
//   * Cartões: um por aparelho e, dentro dele, um por serviço. Só dá para
//     adicionar serviço depois que o aparelho está no cartão.
//   * Cada serviço tem um ou mais técnicos (pelo menos um) e dá para trocá-los no cartão do serviço. Só aparecem na lista os
//     técnicos LIVRES naquele dia e horário (o mesmo técnico pode fazer vários
//     serviços da visita: os tempos se somam). Sem técnico livre: aviso e botão bloqueado.
//   * Cliente, aparelhos e serviços podem ser editados/removidos aqui. "Remover"
//     tira só deste agendamento; excluir o cadastro é na ficha do cliente.
// =============================================================================

import { tiposDoEquipamento, opcoesDeServico } from '../dominio/catalogo-servicos.js';
import { html, mostrar, aoClicar, aoEnviar, lerCampos, mostrarErrosNosCampos, limparErrosGerais, comCarregando, esperarDigitar, toast, escolher, confirmar, levarAte, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, avatar, estadoVazio, esqueletos, campoTextoLongo, campoPilulas, selo } from '../nucleo/componentes.js';
import { criarTipo } from '../servicos/tiposServico.js';
import { marcarVisto } from '../servicos/orcamentos.js';
import { sessao, tiposAtivos } from '../nucleo/sessao.js';
import { menorDuracaoDosTipos, escolherTecnicoEquilibrado } from '../dominio/disponibilidade.js';
import { mesVizinho } from '../dominio/agenda.js';
import { calendarioDeDisponibilidade } from './calendario-comum.js';
import { traduzirErro } from '../nucleo/erros.js';
import { icone } from '../nucleo/icones.js';
import { listarClientes, buscarCliente } from '../servicos/clientes.js';
import { listarAparelhosDoCliente } from '../servicos/aparelhos.js';
import { tecnicosParaAtribuir } from '../servicos/equipe.js';
import { buscarServico, listarAgendados, listarLinhasDoAgendamento, salvarAgendamento, acharVisitaParaJuntar, juntarServicoNaVisita, excluirServicoMantendoAgendamento } from '../servicos/servicos.js';
import { filtrarClientes, enderecoDoCliente } from '../dominio/clientes.js';
import { validarAgendamento } from '../dominio/validacoes.js';
import { resumoDoAparelho, tituloDoAparelho, descricaoTecnica, equipamentoDoAparelho } from '../dominio/aparelhos.js';
import { linhaCurtaDoEndereco } from '../dominio/endereco.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { ehISOValido, formatarDataHoraBR, formatarDataBR, hojeISO, paraISO, formatarHora, formatarDiaExtenso, formatarMesAno } from '../dominio/datas.js';
import { linhaDoEndereco } from '../dominio/endereco.js';
import { lerPedidoDaConsulta, pedidoNaConsulta, SERVICO_NAO_SEI, textoDoAparelhoDoPedido } from '../dominio/link-horarios.js';
import { gruposDoPedido, servicosSemTipo } from '../dominio/pedido-aparelhos.js';
import { abrirConfirmarPedido } from './confirmar-pedido.js';
import { normalizarWhatsappBR } from '../dominio/telefone.js';
import { STATUS, chaveDoAgendamento, tecnicosDoServico, nomesDosTecnicos, linhasEditaveis } from '../dominio/servicos.js';
import { diaDeVolta, carregarEstilos, contextoDoUsuario, mostrarErroComTentar, mostrarNaoEncontrado, oferecerAviso } from './servicos-comum.js';
import { registrarPreenchedor } from '../robo/preenchimento.js';
import { interpretarFrase, acharPessoas, filtrarPorNomeDito, interpretarNomeDoCliente, trechoDoTecnico, semTrechoDoTecnico } from '../robo/interpretar.js';
import { horariosLivresDoDia } from '../dominio/disponibilidade.js';
import { abrirSeletorDeHorario } from './seletor-horario.js';
import { expedienteDaEmpresa, regrasDaEmpresa } from '../dominio/expediente.js';
import {
  estadoInicial, novoGrupo, novoServico, inicioDoEstado, todosOsServicos, textoDoRetorno, duracaoDoTipo, duracaoDoServicoNaTela,
  textoDaDuracao, problemasDoAgendamento,
  tecnicosLivresParaAgendamento, limparTecnicosOcupados, tecnicosSugeridos,
  duracaoNecessaria, pendenciasDoAgendamento, montarLinhas, estadoDeLinhas, guardarRascunho, pegarRascunho, descartarRascunho,
} from './agendamento-comum.js';

const MAXIMO_RESULTADOS = 8;

const PENDENCIAS_JA_VISIVEIS = new Set(['Escolha o cliente.', 'Escolha o dia e a hora.']);

export default async function montar(ctx) {
  const { raiz, params, consulta } = ctx;
  const usuario = contextoDoUsuario();
  const editando = Boolean(params.id);
  // Pacote 39: o título acompanha o que a pessoa está fazendo (reagendar o agendamento todo, ou editar/reagendar um serviço só).
  let topo = cabecalho({ titulo: editando ? 'Reagendar agendamento' : 'Agendar serviço', voltarPara: true });
  let desligar = () => {};
  let ouvintes = [];

  // Agendamento novo: dia e hora começam vazios; a pessoa escolhe no seletor (só aparecem horários livres).
  let estado = estadoInicial({ data: '', hora: '' });
  let servico = null; // serviço aberto na rota de edição
  let servicoComErro = null; // chave do cartão de serviço destacado em vermelho (falta o técnico)
  let linhasPreservadas = []; // ids de linhas abertas que não dá para mostrar (aparelho/tipo excluído)
  let linhasExistentes = []; // todas as linhas do agendamento em edição
  let quandoOriginal = ''; // 'AAAA-MM-DD HH:MM' do agendamento antes de editar (para saber se mudou o dia ou a hora)
  let agendamentoId = null;
  let soAgendado = false; // Pacote 39: "Editar" do cartão de um serviço agendado: mexe só nele
  let alvoDoServico = null; // id do serviço quando só ele está sendo editado/reagendado
  let tecnicosOriginais = []; // técnicos do agendamento antes de editar
  let outrosAgendados = 0; // quantos outros serviços agendados ficam no agendamento antigo
  let aparelhoDoAlvo = '';
  let aparelhosDosOutros = new Set(); // aparelhos dos outros serviços agendados (um aparelho só tem um agendamento aberto)
  let origemRetornoId = null;
  let pedidoDoCliente = null; // pedido que veio do link de horários (só em agendamento novo)
  let pedidoSemVaga = false; // o horário pedido já não está livre
  let buscaInicial = ''; // nome do pedido, para já filtrar a lista de clientes na primeira vez
  let daAgenda = false; // veio da Agenda: o dia vem de lá e a hora/técnico da tela flutuante; não mostra calendário
  let buscandoPedido = false; // no pedido de cliente, a busca só abre quando a pessoa toca em "Buscar cliente já cadastrado"
  let todosClientes = [];
  let tecnicos = []; // { uid, nome }
  let aparelhos = []; // aparelhos do cliente escolhido
  let ocupacao = []; // serviços agendados em volta do dia escolhido
  let contadorOcupacao = 0;
  // Calendário da própria tela (card "Quando"): mês mostrado, dia em destaque e os agendados de cada mês já buscado.
  const hojeDaTela = hojeISO();
  let calAno = Number(hojeDaTela.slice(0, 4));
  let calMes = Number(hojeDaTela.slice(5, 7)) - 1;
  let diaDestaque = '';
  let calCarregando = true;
  let calErro = false;
  let calAgendados = [];
  const calGuardados = new Map();
  let contadorCal = 0;

  const tiposPorId = () => Object.fromEntries(sessao.tipos.map((t) => [t.id, t]));
  const aparelhosPorId = () => Object.fromEntries(aparelhos.map((a) => [a.id, a]));
  const tecnicosPorUid = () => Object.fromEntries(tecnicos.map((t) => [t.uid, {
    uid: t.uid,
    // O administrador aparece na lista como "Nome (eu)"; dentro do serviço guardamos só o nome.
    nome: t.uid === usuario.uid ? (usuario.nome || 'Administrador') : t.nome,
  }]));
  // Editando só UM serviço agendado, os outros serviços do mesmo agendamento continuam ocupando os técnicos: não se ignora o grupo.
  const agendamentoParaChecar = () => (soAgendado ? null : agendamentoId);
  const modoServico = () => reagendarSoEste || soAgendado;
  // Um aparelho só tem UM agendamento aberto: se outro serviço do mesmo aparelho continua neste agendamento, o dia, a hora e os técnicos
  // não mudam só para este serviço (mudam para o agendamento todo, em Reagendar).
  const quandoTravado = () => soAgendado && Boolean(aparelhoDoAlvo) && aparelhosDosOutros.has(aparelhoDoAlvo);
  const contexto = () => ({ estado, tecnicos, tiposPorId: tiposPorId(), agendados: ocupacao, agendamentoId: agendamentoParaChecar() });
  /** Um agendamento = um grupo de técnicos (um ou mais) para todos os serviços. */
  function sincronizarTecnicos() {
    for (const s of todosOsServicos(estado)) s.tecnicoUids = [...estado.tecnicoUids];
  }

  // ---------------------------------------------------------------------------
  // Carregamento
  // ---------------------------------------------------------------------------
  async function carregar() {
    mostrar(raiz, html`${topo}${esqueletos(3)}`);
    try {
      await carregarEstilos();
      [todosClientes, tecnicos] = await Promise.all([
        listarClientes(usuario.empresaId),
        tecnicosParaAtribuir(usuario.empresaId, { uid: usuario.uid, nome: usuario.nome, atende: sessao.empresa?.adminAtende !== false }),
      ]);
      estado.tecnicoUids = [];

      const rascunho = pegarRascunho();
      // O rascunho só volta quando a pessoa RETORNA da tela para onde saiu (mesmo endereço da página).
      // Antes ele reaparecia em qualquer agendamento novo, com o cliente de outra tentativa.
      if (rascunho && (rascunho.extras.editandoId || null) === (params.id || null) && rascunho.extras.endereco === location.hash) {
        daAgenda = !editando && consulta.get('agenda') === '1';
        await restaurarRascunho(rascunho);
      } else if (editando) {
        await carregarParaEditar();
        if (!servico) return;
      } else {
        await preencherPelaConsulta();
      }
      // Técnico que saiu da equipe continua aparecendo neste agendamento.
      for (const l of linhasExistentes) {
        const uids = tecnicosDoServico(l);
        const nomes = nomesDosTecnicos(l);
        uids.forEach((uid, i) => {
          if (!tecnicos.some((t) => t.uid === uid)) tecnicos.push({ uid, nome: nomes[i] || 'Técnico' });
        });
      }
      if (estado.cliente) await carregarAparelhos();
      linhasPreservadas = linhasEditaveis(linhasExistentes)
        .filter((l) => (l.aparelhoId && !aparelhos.some((a) => a.id === l.aparelhoId)) || (l.tipoServicoId && !sessao.tipos.some((t) => t.id === l.tipoServicoId)))
        .map((l) => l.id);
      // Pacote 83: aparelho excluído e sem serviço na tela não gera uma linha nova "Serviço a definir" (a original fica preservada).
      estado.grupos = estado.grupos.filter((g) => !(g.aparelhoId && g.servicos.length === 0 && !aparelhos.some((a) => a.id === g.aparelhoId)));
      await carregarOcupacao({ avisar: false });
      sugerirTecnicoDoAgendamento();
      conferirPedidoDoCliente();
      // Serviços que já chegam preenchidos (retorno, ficha do cliente) recebem um técnico livre.
      for (const s of todosOsServicos(estado)) {
        if (s.tecnicoUids.length === 0) s.tecnicoUids = tecnicosSugeridos({ ...contexto(), servico: s });
      }
      if (!ctx.ativo()) return;
      desenhar();
    } catch (erro) {
      if (ctx.ativo()) mostrarErroComTentar(raiz, erro, carregar, topo);
    }
  }

  /**
   * Pacote 40: "?so=ID" (botão Reagendar do cartão de um serviço cancelado) reagenda SÓ aquele serviço.
   * Os outros cancelados ficam fora desta edição: o serviço escolhido sai da visita antiga e vira um agendamento novo
   * (os concluídos ficam com o registro e a garantia).
   */
  let focoUsado = false;
  let trocarUsado = false;
  let reagendarSoEste = false;
  let reagendarAgendado = false; // Pacote 73: reagendar só um serviço que está agendado (e não cancelado)
  function apenasEste(linhas) {
    const so = consulta.get('so');
    const alvo = so ? linhas.find((l) => l.id === so && (l.status === STATUS.CANCELADO || l.status === STATUS.AGENDADO)) : null;
    // Pacote 73: "?so=ID&reagendar=1" (Reagendar do menu ⋮ de um serviço agendado) usa o mesmo fluxo do serviço cancelado:
    // calendário do mês, horário vago, técnicos livres; o serviço vai para um agendamento novo e os outros ficam onde estão.
    reagendarAgendado = Boolean(alvo) && alvo.status === STATUS.AGENDADO && consulta.get('reagendar') === '1';
    reagendarSoEste = Boolean(alvo) && (alvo.status === STATUS.CANCELADO || reagendarAgendado);
    soAgendado = Boolean(alvo) && alvo.status === STATUS.AGENDADO && !reagendarAgendado;
    alvoDoServico = alvo ? alvo.id : null;
    outrosAgendados = alvo ? linhas.filter((l) => l.status === STATUS.AGENDADO && l.id !== alvo.id).length : 0;
    aparelhosDosOutros = new Set(alvo ? linhas.filter((l) => l.status === STATUS.AGENDADO && l.id !== alvo.id).map((l) => l.aparelhoId).filter(Boolean) : []);
    aparelhoDoAlvo = alvo?.aparelhoId || '';
    topo = cabecalho({ titulo: reagendarSoEste ? 'Reagendar serviço' : (soAgendado ? 'Editar serviço' : 'Reagendar agendamento'), voltarPara: true });
    if (!alvo) return linhas;
    return linhas.filter((l) => l.id === alvo.id || l.status === STATUS.CONCLUIDO);
  }

  async function carregarParaEditar() {
    servico = await buscarServico(usuario.empresaId, params.id);
    if (!servico) { mostrarNaoEncontrado(raiz, 'Serviço não encontrado', 'Ele pode ter sido excluído.', '#/agenda'); return; }
    agendamentoId = chaveDoAgendamento(servico);
    linhasExistentes = apenasEste(await listarLinhasDoAgendamento(usuario.empresaId, servico));
    // Só dá para mexer em agendamento ainda agendado ou cancelado (aguardando reagendamento). Concluído, não.
    if (linhasEditaveis(linhasExistentes).length === 0) {
      servico = null;
      mostrarNaoEncontrado(raiz, 'Não dá para editar', 'Serviços concluídos não podem ser editados.', `#/servico/${encodeURIComponent(params.id)}`);
      return;
    }
    const cliente = todosClientes.find((c) => c.id === servico.clienteId) || await buscarCliente(usuario.empresaId, servico.clienteId);
    estado = estadoDeLinhas(linhasExistentes, {
      cliente, data: paraISO(servico.dataAgendada), hora: formatarHora(servico.dataAgendada),
      tipoExiste: (id) => sessao.tipos.some((t) => t.id === id),
    });
    if (estado.tecnicoUids.length === 0) estado.tecnicoUids = tecnicosDoServico(servico);
    sincronizarTecnicos();
    tecnicosOriginais = [...estado.tecnicoUids];
    quandoOriginal = `${estado.data} ${estado.hora}`;
  }

  /** Volta de "Editar cliente / aparelho / Novo aparelho": devolve o que já estava preenchido. */
  async function restaurarRascunho(rascunho) {
    estado = rascunho.estado;
    origemRetornoId = rascunho.extras.origemRetornoId || null;
    if (editando) {
      servico = await buscarServico(usuario.empresaId, params.id);
      if (!servico) { mostrarNaoEncontrado(raiz, 'Serviço não encontrado', 'Ele pode ter sido excluído.', '#/agenda'); return; }
      agendamentoId = chaveDoAgendamento(servico);
      linhasExistentes = apenasEste(await listarLinhasDoAgendamento(usuario.empresaId, servico));
    }
    if (estado.cliente) {
      // O cliente pode ter sido editado: pega a ficha atualizada.
      estado.cliente = await buscarCliente(usuario.empresaId, estado.cliente.id).catch(() => estado.cliente) || estado.cliente;
    }
    const conhecidos = new Set(rascunho.extras.aparelhosConhecidos || []);
    if (estado.cliente) {
      const atuais = await listarAparelhosDoCliente(usuario.empresaId, estado.cliente.id).catch(() => []);
      const idsAtuais = new Set(atuais.map((a) => a.id));
      // Aparelho excluído enquanto estava fora: sai dos cartões.
      estado.grupos = estado.grupos.filter((g) => g.aparelhoId === '' || idsAtuais.has(g.aparelhoId));
      // Aparelho recém-cadastrado: entra sozinho como cartão novo.
      for (const a of atuais) {
        if (!conhecidos.has(a.id) && !estado.grupos.some((g) => g.aparelhoId === a.id)) estado.grupos.push(novoGrupo(a.id));
      }
    }
  }

  /** Aplica ?cliente= &aparelho= &tipo= &data= &retorno= (cada um é opcional e conferido). */
  async function preencherPelaConsulta() {
    let origem = null;
    const retorno = consulta.get('retorno');
    if (retorno) {
      origem = await buscarServico(usuario.empresaId, retorno).catch(() => null);
      if (origem) origemRetornoId = origem.id;
    }
    const clienteId = consulta.get('cliente') || origem?.clienteId || '';
    if (clienteId) {
      estado.cliente = todosClientes.find((c) => c.id === clienteId) || await buscarCliente(usuario.empresaId, clienteId).catch(() => null);
    }
    if (estado.cliente) {
      estado.enderecoId = origem?.enderecoId || '';
      const aparelhoId = consulta.get('aparelho') || origem?.aparelhoId || '';
      const tipoId = consulta.get('tipo') || origem?.tipoServicoId || '';
      if (aparelhoId) {
        const lista = await listarAparelhosDoCliente(usuario.empresaId, estado.cliente.id).catch(() => []);
        if (lista.some((a) => a.id === aparelhoId)) {
          const g = novoGrupo(aparelhoId);
          if (tipoId && sessao.tipos.some((t) => t.id === tipoId)) g.servicos.push(novoServico({ tipoId }));
          estado.grupos.push(g);
        }
      }
    }
    const data = consulta.get('data');
    if (data && ehISOValido(data)) estado.data = data;
    // Veio da Agenda (+ Agendar): dia e hora já escolhidos na tela flutuante, com o(s) técnico(s).
    const hora = consulta.get('hora') || '';
    if (consulta.get('agenda') === '1' && !editando && estado.data && /^\d{2}:\d{2}$/.test(hora)) {
      daAgenda = true;
      estado.hora = hora;
      estado.tecnicoUids = (consulta.get('tecnicos') || '').split(',').filter((uid) => tecnicos.some((t) => t.uid === uid));
    }
    // Pedido de cliente (link de horários): dia e hora já preenchidos e cliente achado pelo WhatsApp.
    const pedido = lerPedidoDaConsulta(consulta);
    if (pedido) {
      pedidoDoCliente = pedido;
      // Pacote 90: orçamento aprovado não traz dia nem hora; o administrador escolhe em "Quando".
      if (!pedido.orcamento) { estado.data = pedido.data; estado.hora = pedido.hora; }
      buscaInicial = pedido.nome;
      if (!estado.cliente && pedido.whatsapp) {
        estado.cliente = todosClientes.find((c) => normalizarWhatsappBR(c.whatsapp) === pedido.whatsapp) || null;
      }
    }
  }

  /**
   * O horário que o cliente pediu pode já não servir (passou, ou outro agendamento tomou): avisa e deixa a hora
   * vazia para a pessoa escolher outra. Dia, nome e WhatsApp do pedido continuam.
   */
  function conferirPedidoDoCliente() {
    if (!pedidoDoCliente || editando || pedidoDoCliente.orcamento) return;
    const inicio = inicioDoEstado(estado);
    const livre = inicio && inicio.getTime() > Date.now() && tecnicosLivresParaAgendamento(contexto()).length > 0;
    if (livre) return;
    pedidoSemVaga = true;
    estado.hora = '';
    estado.tecnicoUids = [];
  }

  /** Endereço do cadastro de cliente novo, já com nome e WhatsApp do pedido (e a volta para cá com o pedido). */
  function enderecoDoClienteNovo() {
    if (daAgenda) {
      const q = new URLSearchParams({ agenda: '1', data: estado.data, hora: estado.hora, tecnicos: estado.tecnicoUids.join(',') });
      return `#/cliente/novo?${q.toString()}`;
    }
    if (!pedidoDoCliente) return '#/cliente/novo';
    const q = pedidoNaConsulta(pedidoDoCliente.orcamento ? new URLSearchParams({ pedido: '1', orc: '1' }) : new URLSearchParams({ pedido: '1', data: pedidoDoCliente.data, hora: pedidoDoCliente.hora }), pedidoDoCliente);
    return `#/cliente/novo?${q.toString()}`;
  }

  /** Busca os aparelhos do cliente escolhido e acerta o endereço. */
  async function carregarAparelhos() {
    aparelhos = estado.cliente ? await listarAparelhosDoCliente(usuario.empresaId, estado.cliente.id).catch(() => []) : [];
    const enderecos = estado.cliente?.enderecos || [];
    if (!enderecos.some((e) => e.id === estado.enderecoId)) {
      const doPrimeiro = estado.grupos.map((g) => aparelhos.find((a) => a.id === g.aparelhoId)?.enderecoId).find((id) => id && enderecos.some((e) => e.id === id));
      estado.enderecoId = doPrimeiro || enderecos[0]?.id || '';
    }
    // Serviços que apontavam para técnico/tipo inexistente não quebram a tela.
    estado.grupos = estado.grupos.filter((g) => g.aparelhoId === '' || aparelhos.some((a) => a.id === g.aparelhoId));
  }

  /**
   * Serviços agendados em volta do dia (para saber quem está ocupado). Pacote 38: ao reagendar um serviço só, os serviços do
   * MESMO cliente no MESMO endereço não contam como ocupação: o técnico que já estará lá pode atender os dois (se o horário
   * for exatamente o mesmo, o app pergunta se junta à visita; se só se sobrepõem, a conferência ao salvar avisa).
   */
  async function listarOcupacao(periodo) {
    const lista = await listarAgendados({ empresaId: usuario.empresaId, ...periodo });
    if (!modoServico() || !estado.cliente) return lista;
    // O próprio serviço (horário antigo) não ocupa ninguém; serviços do mesmo cliente e endereço de OUTROS agendamentos também não
    // (se o horário for exatamente o mesmo, o app pergunta se junta). Os outros serviços do agendamento de origem continuam contando.
    return lista.filter((l) => l.id !== alvoDoServico
      && !(l.clienteId === estado.cliente.id && (l.enderecoId || null) === (estado.enderecoId || null) && chaveDoAgendamento(l) !== agendamentoId));
  }

  /** Lê, no banco, quem já está ocupado em volta do dia escolhido. */
  async function carregarOcupacao({ avisar = true } = {}) {
    const inicio = inicioDoEstado(estado);
    if (!inicio) { ocupacao = []; return; }
    const meu = ++contadorOcupacao;
    const lista = await listarOcupacao({ de: new Date(inicio.getTime() - 24 * 3600000), ate: new Date(inicio.getTime() + 24 * 3600000) });
    if (meu !== contadorOcupacao) return; // chegou resposta mais nova
    ocupacao = lista;
    const perdidos = limparTecnicosOcupados(contexto());
    if (avisar && perdidos > 0) {
      toast(`${perdidos === 1 ? 'Um técnico já está' : `${perdidos} técnicos já estão`} ocupado${perdidos === 1 ? '' : 's'} nesse horário. Escolha de novo.`, 'erro');
    }
  }

  /** Agendamento novo sem técnico: já deixa o primeiro técnico livre escolhido (dá para trocar). */
  function sugerirTecnicoDoAgendamento() {
    if (estado.tecnicoUids.length > 0) return;
    const sugerido = escolherTecnicoEquilibrado({ livres: tecnicosLivresParaAgendamento(contexto()), agendados: ocupacao, iso: estado.data });
    estado.tecnicoUids = sugerido ? [sugerido.uid] : [];
  }

  // ---------------------------------------------------------------------------
  // Desenho
  // ---------------------------------------------------------------------------
  function limparLigacoes() {
    desligar();
    for (const [alvo, tipo, f] of ouvintes) alvo.removeEventListener(tipo, f);
    ouvintes = [];
  }

  function ouvir(alvo, tipo, f) {
    alvo.addEventListener(tipo, f);
    ouvintes.push([alvo, tipo, f]);
  }

  function desenhar() {
    limparLigacoes();
    if (todosClientes.length === 0 && !estado.cliente) {
      mostrar(raiz, html`${topo}${estadoVazio({
        icone: 'clientes', titulo: 'Cadastre um cliente primeiro', texto: 'Para agendar um serviço, o cliente precisa estar cadastrado.',
        acao: botao({ texto: 'Novo cliente', iconeNome: 'mais', href: '#/cliente/novo' }),
      })}`);
      return;
    }
    mostrar(raiz, html`
      ${topo}
      <form id="form-agendar" class="formulario" novalidate>
        <div data-erros-gerais></div>
        <div id="area-pedido" class="pilha pilha--pequena"></div>
        <div id="area-resumo"></div>
        <div id="area-cliente" class="pilha"></div>
        <div id="area-aparelhos" class="pilha"></div>
        <div id="area-quando"></div>
        <div id="area-obs-agendamento"></div>
        <div id="area-pendencias" class="pilha pilha--pequena"></div>
        <div class="barra-fixa">${botao({ texto: editando ? 'Salvar alterações' : 'Agendar', tipo: 'submit', bloco: true, id: 'botao-salvar' })}</div>
      </form>`);
    desenharPedido();
    desenharCliente();
    desenharAparelhos();
    desenharQuando();
    if (calCarregando && contadorCal === 0 && !daAgenda) {
      // O calendário abre no mês do dia que já veio escolhido (da Agenda, de um pedido ou da edição).
      if (ehISOValido(estado.data) && estado.data >= hojeDaTela) { calAno = Number(estado.data.slice(0, 4)); calMes = Number(estado.data.slice(5, 7)) - 1; }
      carregarMesDoCalendario();
    }
    desenharObsAgendamento();
    desenharPendencias();

    const form = raiz.querySelector('#form-agendar');
    aoEnviar(form, () => enviar(form));
    ligarEventosDoFormulario(form);
    // Pacote 100: "Editar" do cartão do serviço abre direto a lista de serviços (?trocar=1); escolher já salva.
    if (consulta.get('trocar') === '1' && soAgendado && !trocarUsado) {
      trocarUsado = true;
      const alvoS = todosOsServicos(estado).find((x) => x.id === alvoDoServico) || todosOsServicos(estado)[0];
      editarServico(alvoS?.chave).then((r) => {
        if (!ctx.ativo()) return;
        if (r === 'trocou') enviar(raiz.querySelector('#form-agendar'));
        else if (r === 'cancelou' || r === 'igual') ctx.ir(`/servico/${encodeURIComponent(alvoDoServico)}`, { substituir: true });
      });
    }
    // Pacote 99: o ícone dos técnicos (chave inglesa) abre direto a escolha de técnicos, uma vez só.
    if (consulta.get('foco') === 'tecnicos' && !focoUsado && estado.cliente && estado.hora && estado.data >= hojeDaTela) {
      focoUsado = true;
      abrirFolha(estado.data, 'folha', 'tecnicos');
    }
  }

  // ---- Observações recolhidas (abrem com um toque) ----
  /**
   * Observação que fica recolhida (só um botão) até o usuário tocar. Se já tem texto,
   * ela abre sozinha para ninguém esquecer que existe uma observação.
   */
  function observacaoRecolhivel({ nome, rotulo, valor, aberta, tipo, chave = '', maximo = 500, placeholder = '' }) {
    if (aberta) {
      return html`
        <div class="obs-recolhivel">
          ${campoTextoLongo({ nome, rotulo, opcional: true, valor, maximo, linhas: 2, placeholder })}
          ${botao({ texto: 'Recolher observação', variante: 'fantasma', pequeno: true, acao: 'alternar-obs', dados: { tipo, chave } })}
        </div>`;
    }
    return html`
      <div class="obs-recolhivel">
        <button type="button" class="obs-recolhivel__botao ${valor ? 'obs-recolhivel__botao--preenchida' : ''}" data-acao="alternar-obs" data-tipo="${tipo}" data-chave="${chave}">
          ${valor ? 'Observação (preenchida)' : '+ Observação'}
        </button>
      </div>`;
  }

  function desenharObsAgendamento() {
    const area = raiz.querySelector('#area-obs-agendamento');
    if (!area) return;
    // Editando só um serviço, a observação do agendamento (de todos) não muda por aqui.
    if (soAgendado) { mostrar(area, ''); return; }
    mostrar(area, observacaoRecolhivel({
      nome: 'observacao', rotulo: 'Observação para o técnico', valor: estado.observacao, aberta: estado.obsAberta,
      tipo: 'agendamento', maximo: 2000, placeholder: 'Ex.: levar escada, avisar antes de chegar',
    }));
  }

  /** Abre/recolhe uma observação e, ao abrir, já coloca o cursor nela. */
  function alternarObservacao(tipo, chave) {
    let alvo;
    let nome;
    if (tipo === 'agendamento') { alvo = estado; nome = 'observacao'; }
    else if (tipo === 'grupo') { alvo = acharGrupo(chave); nome = `obsAparelho-${chave}`; }
    else { alvo = acharServico(chave); nome = `obsServico-${chave}`; }
    if (!alvo) return;
    alvo.obsAberta = !alvo.obsAberta;
    if (tipo === 'agendamento') desenharObsAgendamento(); else desenharAparelhos();
    if (alvo.obsAberta) levarAte(raiz.querySelector(`textarea[name="${nome}"]`));
  }

  // ---- Pedido do cliente (veio do link de horários) ----
  function desenharPedido() {
    const area = raiz.querySelector('#area-pedido');
    if (!area) return;
    if (!pedidoDoCliente) { mostrar(area, ''); return; }
    const p = pedidoDoCliente;
    // Pacote 25: tocar no aviso preenche o agendamento (cliente, serviços pedidos sem aparelho). Dia, hora e endereço já vêm.
    mostrar(area, html`
      <div class="pilha pilha--pequena" data-acao="usar-pedido" role="button" tabindex="0" aria-label="Preencher o agendamento com o pedido do cliente">
        ${aviso({ tom: 'verde', titulo: p.orcamento ? 'Orçamento aprovado' : 'Pedido do cliente', texto: html`${p.nome || 'Cliente'} ${p.orcamento ? 'aprovou o orçamento. Escolha o dia e o horário.' : html`pediu ${formatarDiaExtenso(p.data)} às ${p.hora}.`}${p.whatsapp ? html` WhatsApp: ${formatarTelefone(p.whatsapp)}.` : ''}${p.aparelhos?.length ? html` Aparelhos: ${p.aparelhos.map(textoDoAparelhoDoPedido).join(' · ')}.` : p.servicos?.length ? html` Serviços pedidos: ${p.servicos.join(', ')}.` : ''}${p.endereco ? html` Endereço: ${linhaDoEndereco(p.endereco)}.` : ''}${p.referencia ? html` Referência: ${p.referencia}.` : ''}` })}
        ${botao({ texto: 'Preencher o agendamento com o pedido', iconeNome: 'check', bloco: true, acao: 'usar-pedido' })}
      </div>
      ${botao({ texto: 'Editar pedido', variante: 'secundario', bloco: true, acao: 'editar-pedido' })}
      ${pedidoSemVaga && aviso({ tom: 'amarelo', texto: `O horário pedido (${p.hora}) já não está livre. Escolha outro em "Quando" e avise o cliente.` })}`);
  }

  /**
   * Toque no aviso "Pedido do cliente": sem cliente escolhido, abre o cadastro novo já preenchido; com cliente, coloca
   * os serviços pedidos no agendamento SEM aparelho (o aparelho se informa depois, na página do agendamento; sem ele
   * não conclui). "Não sei ainda" não coloca nada: fica o "Serviço a definir".
   */
  function usarPedidoDoCliente() {
    const p = pedidoDoCliente;
    if (!p) return;
    if (p.aparelhos?.length) { confirmarPedidoPorAparelho(); return; } // Pacote 74: pedido feito por aparelho
    if (!estado.cliente) {
      toast('Primeiro escolha o cliente, ou cadastre um novo.', 'info');
      levarAte(raiz.querySelector('#area-cliente'));
      return;
    }
    const nomes = (p.servicos || []).filter((n) => n !== SERVICO_NAO_SEI);
    const tipos = nomes.map((n) => tiposAtivos().find((t) => t.nome === n)).filter(Boolean);
    if (tipos.length === 0) {
      toast(nomes.length > 0 ? 'Os serviços do pedido não existem mais nos seus tipos de serviço.' : 'O cliente não soube dizer o serviço: fica "Serviço a definir".', 'info');
      return;
    }
    let grupo = estado.grupos.find((g) => g.aparelhoId === '');
    if (!grupo) { grupo = novoGrupo(''); estado.grupos.push(grupo); }
    let novos = 0;
    for (const tipo of tipos) {
      if (grupo.servicos.some((x) => x.tipoId === tipo.id)) continue;
      const s = novoServico({ tipoId: tipo.id });
      grupo.servicos.push(s);
      s.tecnicoUids = tecnicosSugeridos({ ...contexto(), servico: s });
      novos += 1;
    }
    redesenharTudo();
    toast(novos > 0 ? `${novos === 1 ? 'Serviço colocado' : 'Serviços colocados'}. Informe o aparelho depois de salvar.` : 'Os serviços do pedido já estão no agendamento.', 'sucesso');
  }

  /**
   * Pacote 74: pedido por aparelho. Abre "Confirmar pedido": o administrador só confere o aparelho sugerido de cada item
   * (ou cria "Novo aparelho"; com cliente novo, cria também o cliente e o endereço com os dados do pedido). Depois os
   * cartões de aparelho e serviço já estão no agendamento; o que não tem tipo de serviço fica escrito na observação do aparelho.
   */
  async function confirmarPedidoPorAparelho() {
    const p = pedidoDoCliente;
    const r = await abrirConfirmarPedido({ pedido: p, cliente: estado.cliente, aparelhos, enderecoId: estado.enderecoId, empresaId: usuario.empresaId, uid: sessao.usuario.uid });
    if (!r || !ctx.ativo()) return;
    if (r.editar) { sairPara(enderecoDoClienteNovo().replace(/^#/, '')); return; } // cadastro completo, já preenchido; volta aqui com o pedido
    const cliente = r.usarCliente || r.cliente;
    if (!todosClientes.some((c) => c.id === cliente.id)) todosClientes.push(cliente);
    if (!estado.cliente || estado.cliente.id !== cliente.id) { estado.cliente = cliente; estado.grupos = []; estado.enderecoId = ''; }
    if (r.enderecoId) estado.enderecoId = r.enderecoId;
    try { await carregarAparelhos(); } catch (erro) { toast(traduzirErro(erro), 'erro'); }
    if (r.usarCliente) { desenharCliente(); redesenharTudo(); confirmarPedidoPorAparelho(); return; }
    // Pacote 77: serviço do pedido sem tipo na empresa vira tipo (sem retorno), para entrar já no aparelho.
    for (const { nome, equipamento } of servicosSemTipo(p.aparelhos, tiposAtivos())) {
      try { await criarTipo(usuario.empresaId, { nome, geraRetorno: false, retornoPadraoMeses: 0, equipamento }); } catch { /* sem permissão: fica na observação */ }
    }
    for (const gp of gruposDoPedido(p.aparelhos, r.aparelhoIds, tiposAtivos())) {
      let g = estado.grupos.find((x) => x.aparelhoId === gp.aparelhoId);
      if (!g) { g = novoGrupo(gp.aparelhoId); estado.grupos.push(g); }
      if (gp.obs && !g.obs.includes(gp.obs)) { g.obs = [g.obs, gp.obs].filter(Boolean).join('\n'); g.obsAberta = true; }
      for (const tipoId of gp.tipoIds) {
        if (g.servicos.some((x) => x.tipoId === tipoId)) continue;
        const s = novoServico({ tipoId });
        g.servicos.push(s);
        s.tecnicoUids = tecnicosSugeridos({ ...contexto(), servico: s });
      }
    }
    desenharCliente();
    redesenharTudo();
    toast('Aparelhos e serviços do pedido colocados.', 'sucesso');
  }

  // ---- Cliente ----
  function desenharCliente() {
    const area = raiz.querySelector('#area-cliente');
    const c = estado.cliente;
    if (!c && pedidoDoCliente && !buscandoPedido) {
      // Pedido de um cliente que ainda não escolhemos: duas saídas simples, sem lista de nomes na cara.
      mostrar(area, html`
        <div class="campo" data-campo="clienteId">
          <span class="campo__rotulo">Cliente</span>
          <div class="pilha pilha--pequena">
            ${botao({ texto: 'Cadastrar cliente novo', bloco: true, href: enderecoDoClienteNovo() })}
            ${botao({ texto: 'Buscar cliente já cadastrado', variante: 'secundario', bloco: true, acao: 'buscar-cliente-pedido' })}
          </div>
        </div>`);
      return;
    }
    if (!c) {
      mostrar(area, html`
        <div class="campo" data-campo="clienteId">
          <label class="campo__rotulo" for="campo-busca">Cliente</label>
          <input class="campo__entrada" id="campo-busca" type="search" placeholder="Digite nome, telefone ou rua" autocomplete="off" />
        </div>
        ${botao({ texto: 'Cadastrar cliente novo', variante: 'secundario', bloco: true, href: enderecoDoClienteNovo(), id: 'botao-cliente-novo' })}
        <div id="area-resultados" class="pilha pilha--pequena"></div>`);
      const entrada = area.querySelector('#campo-busca');
      if (buscaInicial) { entrada.value = buscaInicial; buscaInicial = ''; }
      desenharResultados(entrada.value);
      const filtrar = esperarDigitar(() => desenharResultados(entrada.value));
      ouvir(entrada, 'input', filtrar);
      return;
    }
    // Pacote 45/73: editando ou reagendando, o cliente não aparece (ele já é conhecido; se edita na página do agendamento).
    if (editando) { mostrar(area, ''); return; }
    const enderecos = c.enderecos || [];
    mostrar(area, html`
      <div class="campo" data-campo="clienteId">
        <span class="campo__rotulo">Cliente</span>
        <div class="cliente-escolhido">
          <div class="cliente-escolhido__topo">
            <div class="cliente-escolhido__nome">${c.nome}</div>
            ${botao({ texto: 'Editar', variante: 'secundario', iconeNome: 'editar', pequeno: true, acao: 'editar-cliente' })}
          </div>
          ${!editando && html`<button type="button" class="link-pequeno" data-acao="trocar-cliente">Não é o cliente?</button>`}
        </div>
      </div>
      ${enderecos.length > 1 && !soAgendado && campoPilulas({
    nome: 'enderecoId', rotulo: 'Endereço',
    opcoes: enderecos.map((e, i) => ({ valor: e.id, rotulo: [e.apelido || `Endereço ${i + 1}`, linhaCurtaDoEndereco(e)].filter(Boolean).join(' · ') })),
    valor: estado.enderecoId,
  })}`);
  }

  function desenharResultados(termo) {
    const area = raiz.querySelector('#area-resultados');
    if (!area) return;
    const lista = filtrarClientes(todosClientes, termo);
    if (lista.length === 0) {
      mostrar(area, html`<p class="texto-suave">Nenhum cliente encontrado.</p>`);
      return;
    }
    mostrar(area, html`
      ${lista.slice(0, MAXIMO_RESULTADOS).map((c) => html`
        <button type="button" class="cliente-resultado" data-acao="escolher-cliente" data-id="${c.id}">
          ${avatar(c.nome)}
          <span class="expande">
            <span class="item-lista__titulo">${c.nome}</span><br />
            <span class="item-lista__sub">${[formatarTelefone(c.whatsapp), linhaCurtaDoEndereco(c.enderecos?.[0])].filter(Boolean).join(' · ')}</span>
          </span>
        </button>`)}
      ${lista.length > MAXIMO_RESULTADOS && html`<p class="texto-suave texto-pequeno">Mostrando ${MAXIMO_RESULTADOS} de ${lista.length}. Digite mais letras para achar o cliente.</p>`}`);
  }

  // ---- Aparelhos e serviços (cartões) ----
  function desenharAparelhos() {
    const area = raiz.querySelector('#area-aparelhos');
    if (!area) return;
    // Pacote 39: reagendar o agendamento todo só mexe em dia, hora, técnicos, endereço e observação (os serviços não aparecem aqui:
    // para acrescentar serviço usa-se o botão da página do agendamento; para mudar um serviço, o Editar do cartão dele).
    if (!estado.cliente || (editando && !modoServico()) || reagendarAgendado) { mostrar(area, ''); return; } // Pacote 73: reagendar um serviço agendado é só dia, hora e técnicos
    const total = todosOsServicos(estado).length;
    const mapa = aparelhosPorId();
    mostrar(area, html`
      <div class="agenda-secao">
        <span class="campo__rotulo">Aparelhos e serviços <span class="campo__opcional">(opcional)</span></span>
        ${estado.grupos.length > 0 && html`<span class="agenda-secao__resumo">${estado.grupos.length} ${estado.grupos.length === 1 ? 'aparelho' : 'aparelhos'} · ${total} ${total === 1 ? 'serviço' : 'serviços'}</span>`}
      </div>
      ${estado.grupos.map((g) => cartaoDoAparelho(g, mapa[g.aparelhoId]))}
      ${!editando && html`<div class="acoes-cartao agenda-adicionar">
        ${botao({ texto: '+ Aparelho do cliente', variante: 'secundario', acao: 'adicionar-aparelho', pequeno: true })}
        ${botao({ texto: '+ Novo aparelho', variante: 'secundario', acao: 'novo-aparelho', pequeno: true })}
      </div>`}`);
  }

  function cartaoDoAparelho(g, aparelho) {
    const semCadastro = g.aparelhoId === '';
    return html`
      <section class="cartao agenda-aparelho" data-grupo="${g.chave}">
        <header class="agenda-aparelho__topo">
          <div class="expande">
            <div class="item-lista__titulo">${semCadastro ? 'Sem aparelho cadastrado' : tituloDoAparelho(aparelho)}</div>
            <div class="item-lista__sub">${semCadastro ? 'Informe o aparelho na página do agendamento, antes de concluir.' : descricaoTecnica(aparelho)}</div>
          </div>
          ${!editando && html`<div class="agenda-acoes">
            ${!semCadastro && botao({ texto: 'Editar', variante: 'secundario', pequeno: true, acao: 'editar-aparelho', dados: { grupo: g.chave } })}
            ${botao({ texto: 'Remover', variante: 'perigo', pequeno: true, acao: 'remover-aparelho', dados: { grupo: g.chave } })}
          </div>`}
        </header>
        <div class="pilha pilha--pequena">
          ${g.servicos.map((s) => cartaoDoServico(g, s))}
        </div>
        ${!editando && !semCadastro && botao({ texto: 'Adicionar serviço neste aparelho', variante: 'secundario', iconeNome: 'mais', bloco: true, acao: 'adicionar-servico', dados: { grupo: g.chave } })}
        ${observacaoRecolhivel({ nome: `obsAparelho-${g.chave}`, rotulo: 'Observações do aparelho', valor: g.obs, aberta: g.obsAberta, tipo: 'grupo', chave: g.chave })}
      </section>`;
  }

  function cartaoDoServico(g, s) {
    const tipo = tiposPorId()[s.tipoId];
    const duracao = duracaoDoServicoNaTela(s, tiposPorId());
    const ajustada = Boolean(s.duracaoMin) && s.duracaoMin !== duracaoDoTipo(tipo);
    return html`
      <div class="agenda-servico ${servicoComErro === s.chave ? 'agenda-servico--erro' : ''}" data-servico="${s.chave}">
        <div class="agenda-servico__topo">
          <div class="expande">
            <div class="agenda-servico__nome">
              <span class="item-lista__titulo">${tipo?.nome || 'Serviço'}</span>
            </div>
            <div class="item-lista__sub">${textoDaDuracao(duracao)}${ajustada ? ' (ajustada)' : ''}</div>
            <div class="agenda-servico__selos">${selo(textoDoRetorno(tipo), tipo?.geraRetorno ? 'azul' : '')}</div>
          </div>
          ${botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu-servico', dados: { servico: s.chave }, rotulo: 'Mais opções do serviço' })}
        </div>
        ${observacaoRecolhivel({ nome: `obsServico-${s.chave}`, rotulo: 'Observações do serviço', valor: s.obs, aberta: s.obsAberta, tipo: 'servico', chave: s.chave })}
      </div>`;
  }

  // ---- Quando (dia, hora e técnicos da visita): calendário aqui na tela + tela flutuante com horários e técnicos ----
  const baseDoCalendario = () => ({
    expediente: expedienteDaEmpresa(sessao.empresa),
    duracaoMin: duracaoNecessaria(estado, tiposPorId()),
    duracaoMinima: menorDuracaoDosTipos(sessao.tipos),
    regras: regrasDaEmpresa(sessao.empresa),
    tecnicos,
    agendamentoId: agendamentoParaChecar(),
  });

  /** Busca os agendados do mês do calendário (e guarda; só busca de novo se a pessoa mudar de mês). */
  async function carregarMesDoCalendario() {
    const chave = `${calAno}-${calMes}`;
    const meu = ++contadorCal;
    calErro = false;
    if (calGuardados.has(chave)) { calAgendados = calGuardados.get(chave); calCarregando = false; return; }
    calCarregando = true;
    desenharQuando();
    try {
      const lista = await listarOcupacao({ de: new Date(calAno, calMes, 0), ate: new Date(calAno, calMes + 1, 2) });
      if (meu !== contadorCal || !ctx.ativo()) return;
      calGuardados.set(chave, lista);
      calAgendados = lista;
    } catch {
      if (meu !== contadorCal || !ctx.ativo()) return;
      calAgendados = [];
      calErro = true;
    }
    calCarregando = false;
    desenharQuando();
  }

  /** Veio da Agenda: em vez do calendário, só o resumo (dia da Agenda, hora e técnico da tela flutuante) com "Alterar horário". */
  function desenharResumoDaAgenda() {
    const resumo = raiz.querySelector('#area-resumo');
    const quando = raiz.querySelector('#area-quando');
    if (quando) mostrar(quando, '');
    if (!resumo) return;
    const nomes = estado.tecnicoUids.map((uid) => tecnicosPorUid()[uid]?.nome).filter(Boolean);
    if (!estado.cliente && estado.hora) {
      // Escolhendo o cliente: só uma linha de texto com o dia, a hora e o técnico (sem cartão nem botão).
      // O cartão com "Alterar horário" aparece depois que o cliente é escolhido.
      mostrar(resumo, html`
        <p class="agendar-linha" id="linha-quando" data-campo="data">${formatarDiaExtenso(estado.data)} às ${estado.hora}${nomes.length > 0 ? ` · ${nomes.join(', ')}` : ''}</p>`);
      return;
    }
    mostrar(resumo, html`
      <div class="campo" data-campo="data">
        <span class="campo__rotulo">Quando</span>
        <div class="cartao agendar-resumo" id="resumo-quando">
          <div class="agendar-resumo__dia">${estado.hora ? `${formatarDiaExtenso(estado.data)} às ${estado.hora}` : formatarDiaExtenso(estado.data)}</div>
          <div class="agendar-resumo__sub">${estado.hora ? (nomes.length > 0 ? `${nomes.length > 1 ? 'Técnicos' : 'Técnico'}: ${nomes.join(', ')}` : 'Sem técnico escolhido') : 'Escolha o horário'}</div>
          ${botao({ texto: 'Alterar horário', variante: 'secundario', pequeno: true, acao: 'abrir-seletor', id: 'botao-quando' })}
        </div>
      </div>`);
  }

  function desenharQuando() {
    if (daAgenda) { desenharResumoDaAgenda(); return; }
    const area = raiz.querySelector('#area-quando');
    if (!area) return;
    if (quandoTravado()) {
      mostrar(area, aviso({ texto: 'Este aparelho tem outro serviço neste agendamento, então o dia, a hora e os técnicos mudam juntos. Para mudar, use Reagendar no topo da página do agendamento.' }));
      return;
    }
    const inicio = inicioDoEstado(estado);
    const nomes = estado.tecnicoUids.map((uid) => tecnicosPorUid()[uid]?.nome).filter(Boolean);
    if (soAgendado) {
      // Pacote 45: "Editar serviço" mostra só uma linha com o dia, a hora e os técnicos; o calendário completo abre em "Mudar data".
      mostrar(area, html`
        <div class="campo" data-campo="data">
          <span class="campo__rotulo">Quando</span>
          <div class="cartao agendar-resumo" id="resumo-quando">
            <div class="agendar-resumo__dia">${inicio ? `${formatarDataBR(inicio)} às ${formatarHora(inicio)}` : 'Escolha o dia e o horário'}</div>
            <div class="agendar-resumo__sub">${inicio ? (nomes.length > 0 ? `${nomes.length > 1 ? 'Técnicos' : 'Técnico'}: ${nomes.join(', ')}` : 'Sem técnico escolhido') : 'Toque em Mudar data'}</div>
            ${botao({ texto: 'Mudar data', variante: 'secundario', iconeNome: 'calendario', pequeno: true, acao: 'mudar-data', id: 'botao-quando' })}
          </div>
        </div>`);
      return;
    }
    const destaque = diaDestaque || (estado.data >= hojeDaTela ? estado.data : ''); // dia que já passou não fica em destaque
    const antesDeHoje = `${mesVizinho(calAno, calMes, -1).ano}-${String(mesVizinho(calAno, calMes, -1).mes + 1).padStart(2, '0')}` < hojeDaTela.slice(0, 7);
    mostrar(area, html`
      <div class="campo quando-calendario" data-campo="data">
        <span class="campo__rotulo">Quando</span>
        <div class="seletor__mes" data-ano-mes="${calAno}-${String(calMes + 1).padStart(2, '0')}">
          <button type="button" class="botao botao--secundario botao--pequeno" data-acao="quando-mes" data-passo="-1" aria-label="Mês anterior" ${antesDeHoje ? html`disabled` : ''}>‹</button>
          <strong>${formatarMesAno(calAno, calMes)}</strong>
          <button type="button" class="botao botao--secundario botao--pequeno" data-acao="quando-mes" data-passo="1" aria-label="Próximo mês">›</button>
        </div>
        ${calCarregando ? html`<p class="texto-suave" role="status">Carregando os horários livres…</p>` : ''}
        ${calErro ? html`<div class="aviso aviso--amarelo" role="alert">Não deu para ver os horários deste mês. Toque em ‹ ou › para tentar de novo.</div>` : ''}
        ${calendarioDeDisponibilidade({ ...baseDoCalendario(), ano: calAno, mes: calMes, hoje: hojeDaTela, escolhido: destaque, acao: 'quando-dia', pronto: !calCarregando && !calErro, agendados: calAgendados })}
        ${inicio || destaque
    ? html`<button type="button" class="quando-botao ${inicio ? '' : 'quando-botao--pendente'}" id="botao-quando" data-acao="abrir-seletor">
          <span class="quando-botao__principal">${inicio ? `${formatarDataBR(inicio)} às ${formatarHora(inicio)}` : html`Escolher o horário de ${formatarDataBR(new Date(`${destaque}T12:00:00`))} <span class="quando-botao__icone" aria-hidden="true">${icone('alerta', 20)}</span>`}</span>
          <span class="quando-botao__sub">${inicio ? (nomes.length > 0 ? `${nomes.join(', ')} · toque para mudar o horário` : 'Sem técnico escolhido') : 'Toque para ver os horários livres'}</span>
        </button>`
    : html`<div class="quando-botao quando-botao--pendente" id="botao-quando">
          <span class="quando-botao__principal">Escolher dia e horário <span class="quando-botao__icone" aria-hidden="true">${icone('alerta', 20)}</span></span>
          <span class="quando-botao__sub">Toque num dia do calendário</span>
        </div>`}
      </div>`);
  }

  /** Abre a tela flutuante com os horários e os técnicos livres do dia e aplica a escolha na tela. */
  async function abrirFolha(iso, modo = 'folha', foco = '') {
    if (!iso || iso < hojeDaTela) return;
    const mesmoDia = iso === estado.data;
    diaDestaque = iso;
    desenharQuando();
    const escolha = await abrirSeletorDeHorario({
      modo,
      foco,
      data: iso,
      hora: mesmoDia ? estado.hora : '',
      tecnicoUids: mesmoDia ? estado.tecnicoUids : [],
      expediente: expedienteDaEmpresa(sessao.empresa),
      duracaoMin: duracaoNecessaria(estado, tiposPorId()),
      duracaoMinima: menorDuracaoDosTipos(sessao.tipos),
      regras: regrasDaEmpresa(sessao.empresa),
      tecnicos,
      agendamentoId: agendamentoParaChecar(),
      // Só os agendados do mês do dia (com uma folga de 1 dia antes e 1 depois).
      carregarMes: (ano, mes) => listarOcupacao({ de: new Date(ano, mes, 0), ate: new Date(ano, mes + 1, 2) }),
    });
    if (!escolha || !ctx.ativo()) return;
    estado.data = escolha.data;
    estado.hora = escolha.hora;
    estado.tecnicoUids = [...escolha.tecnicoUids];
    sincronizarTecnicos(); // todos os serviços do agendamento têm os mesmos técnicos
    diaDestaque = escolha.data;
    try { await carregarOcupacao(); } catch (erro) { toast(traduzirErro(erro), 'erro'); }
    for (const s of todosOsServicos(estado)) {
      if (s.tecnicoUids.length === 0) s.tecnicoUids = tecnicosSugeridos({ ...contexto(), servico: s });
    }
    if (ctx.ativo()) redesenharTudo();
  }

  async function mudarMesDoCalendario(passo) {
    const v = mesVizinho(calAno, calMes, passo);
    calAno = v.ano;
    calMes = v.mes;
    await carregarMesDoCalendario();
  }

  /** O agendamento aberto está cancelado (salvar o reagenda)? */
  function estaReagendando() {
    const editaveis = linhasEditaveis(linhasExistentes);
    return editaveis.length > 0 && editaveis.every((l) => l.status === STATUS.CANCELADO);
  }

  function desenharPendencias() {
    const area = raiz.querySelector('#area-pendencias');
    if (!area) return;
    const editaveis = linhasEditaveis(linhasExistentes);
    const fechadas = linhasExistentes.filter((l) => !editaveis.includes(l)).length;
    const reagendando = estaReagendando();
    // "Escolha o cliente" e "Escolha o dia e a hora" já estão à vista no próprio campo (o do "Quando" fica amarelo):
    // repetir o aviso embaixo seria redundante. Eles aparecem como erro no campo só quando a pessoa toca em Agendar.
    const problemas = pendenciasDoAgendamento(estado, contexto()).filter((p) => !PENDENCIAS_JA_VISIVEIS.has(p));
    mostrar(area, html`
      ${linhasPreservadas.length > 0 && aviso({ texto: `${linhasPreservadas.length} ${linhasPreservadas.length === 1 ? 'serviço usa um aparelho ou tipo que foi excluído' : 'serviços usam aparelho ou tipo que foi excluído'}. ${linhasPreservadas.length === 1 ? 'Ele continua' : 'Eles continuam'} no agendamento e só muda${linhasPreservadas.length === 1 ? '' : 'm'} de dia/hora.` })}
      ${reagendando && aviso({ tom: 'amarelo', texto: 'Este agendamento está cancelado. Confira o dia e a hora (pode manter os mesmos).' })}
      ${fechadas > 0 && aviso({ texto: `${fechadas} ${fechadas === 1 ? 'serviço deste agendamento já foi concluído ou cancelado' : 'serviços deste agendamento já foram concluídos ou cancelados'} e não aparece${fechadas === 1 ? '' : 'm'} aqui.` })}
      ${problemas.map((p) => aviso({ tom: 'amarelo', texto: p }))}`);
  }

  function redesenharTudo() {
    desenharAparelhos();
    desenharQuando();
    desenharPendencias();
  }

  // ---------------------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------------------
  function acharGrupo(chave) { return estado.grupos.find((g) => g.chave === chave); }
  function acharServico(chave) { return todosOsServicos(estado).find((s) => s.chave === chave); }

  function ligarEventosDoFormulario(form) {
    // Textos digitados: só guardam (não redesenham, para não perder o cursor).
    ouvir(form, 'input', (e) => {
      const nome = e.target.name || '';
      if (nome === 'observacao') estado.observacao = e.target.value;
      else if (nome.startsWith('obsAparelho-')) { const g = acharGrupo(nome.slice(12)); if (g) g.obs = e.target.value; }
      else if (nome.startsWith('obsServico-')) { const s = acharServico(nome.slice(11)); if (s) s.obs = e.target.value; }
    });

    ouvir(form, 'change', (e) => {
      const nome = e.target.name || '';
      if (nome === 'enderecoId') {
        estado.enderecoId = e.target.value;
      }
    });

    desligar = aoClicar(raiz, {
      'abrir-seletor': () => abrirFolha(diaDestaque || estado.data),
      // Pacote 45: "Mudar data" (Editar serviço) abre o seletor completo que já existe: calendário, horários e técnicos.
      'mudar-data': () => abrirFolha(estado.data >= hojeDaTela ? estado.data : hojeDaTela, 'completo'),
      'quando-dia': (el) => abrirFolha(el.dataset.iso),
      'quando-mes': (el) => mudarMesDoCalendario(Number(el.dataset.passo)),
      'escolher-cliente': (el) => escolherCliente(el.dataset.id),
      'trocar-cliente': trocarCliente,
      'usar-pedido': usarPedidoDoCliente,
      'editar-pedido': () => ctx.ir(`/agendar/pedido-editar?${consulta.toString()}`),
      'buscar-cliente-pedido': () => {
        buscandoPedido = true;
        desenharCliente();
        raiz.querySelector('#campo-busca')?.focus();
      },
      'editar-cliente': () => sairPara(`/cliente/${encodeURIComponent(estado.cliente.id)}/editar?voltar=1`),
      'novo-aparelho': () => sairPara(`/cliente/${encodeURIComponent(estado.cliente.id)}/aparelho/novo?voltar=1&endereco=${encodeURIComponent(estado.enderecoId || '')}`),
      'editar-aparelho': (el) => {
        const g = acharGrupo(el.dataset.grupo);
        if (g?.aparelhoId) sairPara(`/aparelho/${encodeURIComponent(g.aparelhoId)}/editar?voltar=1`);
      },
      'adicionar-aparelho': adicionarAparelhoDoCliente,
      'remover-aparelho': (el) => {
        estado.grupos = estado.grupos.filter((g) => g.chave !== el.dataset.grupo);
        redesenharTudo();
      },
      'alternar-obs': (el) => alternarObservacao(el.dataset.tipo, el.dataset.chave),
      'adicionar-servico': (el) => adicionarServico(el.dataset.grupo),
      // Pacote 72: o lápis e o Remover do serviço viraram um só menu ⋮ (Trocar serviço / Remover serviço).
      'menu-servico': async (el) => {
        const chave = el.dataset.servico;
        const podeRemover = !editando || soAgendado;
        const escolha = await escolher({
          titulo: 'Serviço',
          opcoes: [{ id: 'trocar', rotulo: 'Trocar serviço' }, ...(podeRemover ? [{ id: 'remover', rotulo: 'Remover serviço', perigo: true }] : [])],
          cancelar: 'Fechar',
        });
        if (escolha === 'trocar') await editarServico(chave);
        if (escolha === 'remover') await removerServico(el, chave);
      },
    });
  }

  /** Vai para outra tela (editar cliente/aparelho, novo aparelho) guardando o que já foi preenchido. */
  function sairPara(caminho) {
    guardarRascunho(estado, {
      editandoId: params.id || null,
      endereco: location.hash,
      origemRetornoId,
      aparelhosConhecidos: aparelhos.map((a) => a.id),
    });
    ctx.ir(caminho);
  }

  async function escolherCliente(id) {
    const cliente = todosClientes.find((c) => c.id === id);
    if (!cliente) return;
    estado.cliente = cliente;
    estado.grupos = [];
    estado.enderecoId = '';
    try {
      await carregarAparelhos();
    } catch (erro) {
      toast(traduzirErro(erro), 'erro');
    }
    if (!ctx.ativo()) return;
    desenharCliente();
    redesenharTudo();
  }

  function trocarCliente() {
    estado.cliente = null;
    estado.grupos = [];
    estado.enderecoId = '';
    aparelhos = [];
    desenharCliente();
    redesenharTudo();
  }

  /** Aparelhos do endereço escolhido (aparelho sem endereço aparece em todos). */
  function aparelhosDoEndereco() {
    const varios = (estado.cliente?.enderecos?.length ?? 0) > 1;
    return aparelhos.filter((a) => !varios || !a.enderecoId || a.enderecoId === estado.enderecoId);
  }

  async function adicionarAparelhoDoCliente() {
    const livres = aparelhosDoEndereco().filter((a) => !estado.grupos.some((g) => g.aparelhoId === a.id));
    if (livres.length === 0) {
      toast(aparelhos.length === 0 ? 'Este cliente ainda não tem aparelho. Use "+ Novo aparelho".' : '⚠️ Cadastre outro aparelho.', 'info');
      return;
    }
    const id = await escolher({
      titulo: 'Qual aparelho?',
      opcoes: livres.map((a) => ({ id: a.id, rotulo: resumoDoAparelho(a) })),
    });
    if (!id) return;
    estado.grupos.push(novoGrupo(id));
    redesenharTudo();
  }

  async function adicionarServico(chaveGrupo) {
    const g = acharGrupo(chaveGrupo);
    if (!g || !g.aparelhoId) return;
    const todos = tiposAtivos();
    if (todos.length === 0) {
      toast('Cadastre um tipo de serviço em "Tipos de serviço" primeiro.', 'erro');
      return;
    }
    // O mesmo serviço não entra duas vezes no mesmo aparelho.
    // Pacote 82: só os serviços do equipamento do aparelho.
    const equipamento = equipamentoDoAparelho(aparelhosPorId()[g.aparelhoId]);
    const doEquipamento = tiposDoEquipamento(todos, equipamento);
    if (doEquipamento.length === 0) {
      toast(`Não há serviço de ${equipamento} ativo. Veja em Tipos de serviço.`, 'erro');
      return;
    }
    const tipos = doEquipamento.filter((t) => !g.servicos.some((x) => x.tipoId === t.id));
    if (tipos.length === 0) {
      toast('Este aparelho já tem todos os serviços disponíveis.', 'info');
      return;
    }
    const tipoId = await escolher({
      titulo: 'Qual serviço?',
      opcoes: opcoesDeServico(tipos, { equipamento }),
    });
    if (!tipoId) return;
    const s = novoServico({ tipoId });
    g.servicos.push(s);
    s.tecnicoUids = tecnicosSugeridos({ ...contexto(), servico: s });
    redesenharTudo();
  }

  /**
   * Remove o serviço. Agendando: tira da tela. Editando um serviço já marcado: o aparelho continua na visita, sem serviço
   * (para apagar a visita inteira, Excluir no menu ⋮ da página do agendamento).
   */
  async function removerServico(el, chaveServico) {
    if (!editando) {
      for (const g of estado.grupos) g.servicos = g.servicos.filter((s) => s.chave !== chaveServico);
      redesenharTudo();
      return;
    }
    const linha = linhasExistentes.find((l) => l.id === alvoDoServico);
    if (!linha) return;
    if (!await confirmar({ titulo: 'Remover o serviço?', mensagem: 'O aparelho continua nesta visita, sem serviço. Depois você escolhe outro serviço na página do agendamento.', confirmar: 'Remover serviço', cancelar: 'Voltar', perigo: true })) return;
    await comCarregando(el, async () => {
      try {
        await excluirServicoMantendoAgendamento(usuario.empresaId, linha);
        descartarRascunho();
        toast('Serviço removido.', 'sucesso');
        ctx.ir(`/servico/${encodeURIComponent(linha.id)}`, { substituir: true });
      } catch (erro) { mostrarErro(erro); }
    });
  }

  /** Edita o serviço: troca o tipo e/ou a duração só deste serviço (técnico e observações continuam). */
  async function editarServico(chaveServico) {
    const s = acharServico(chaveServico);
    if (!s) return;
    const grupo = estado.grupos.find((x) => x.servicos.includes(s));
    // Não dá para trocar por um serviço que o aparelho já tem.
    const equipamento = equipamentoDoAparelho(aparelhosPorId()[grupo?.aparelhoId]);
    const tipos = tiposDoEquipamento(tiposAtivos(), equipamento).filter((t) => !grupo?.servicos.some((x) => x !== s && x.tipoId === t.id));
    const atual = sessao.tipos.find((t) => t.id === s.tipoId);
    if (atual && !tipos.some((t) => t.id === atual.id)) tipos.push(atual);
    const tipoId = await escolher({
      titulo: 'Qual serviço?',
      mensagem: 'Toque no serviço. Técnico e observações continuam.',
      opcoes: opcoesDeServico(tipos, { equipamento, marcadoId: s.tipoId }),
    });
    if (!tipoId) return 'cancelou';
    // Pacote 45: sem a pergunta "Quanto tempo vai levar?": vale o tempo padrão do serviço escolhido.
    if (tipoId === s.tipoId) return 'igual';
    s.tipoId = tipoId;
    s.duracaoMin = null;
    const perdidos = limparTecnicosOcupados(contexto());
    if (perdidos > 0) toast('O técnico não está livre pelo tempo desse serviço. Escolha outro.', 'erro');
    redesenharTudo();
    return perdidos > 0 ? 'sem-tecnico' : 'trocou';
  }

  /** Mostra o problema, leva a tela até o item e coloca o cursor nele. */
  function mostrarProblema(form, problema) {
    const { alvo, texto } = problema;
    if (alvo.campo) {
      // Dia, hora e técnicos da visita ficam no mesmo campo "Quando".
      const campo = ['hora', 'tecnicoUids'].includes(alvo.campo) ? 'data' : alvo.campo;
      mostrarErrosNosCampos(form, { [campo]: texto });
      return;
    }
    if (alvo.servico) {
      servicoComErro = alvo.servico;
      desenharAparelhos();
      toast(texto, 'erro');
      const cartao = raiz.querySelector(`[data-servico="${alvo.servico}"]`);
      levarAte(cartao?.querySelector('input[type="checkbox"]') || cartao, { focar: Boolean(cartao?.querySelector('input[type="checkbox"]')) });
      return;
    }
    if (alvo.grupo) {
      toast(texto, 'erro');
      levarAte(raiz.querySelector(`[data-grupo="${alvo.grupo}"]`), { focar: false });
    }
  }

  // ---------------------------------------------------------------------------
  // Salvar
  // ---------------------------------------------------------------------------
  async function enviar(form) {
    const reagendouAgora = estaReagendando(); // antes de salvar: depois o agendamento já deixou de estar cancelado
    limparErrosGerais(form);
    const dados = lerCampos(form);
    estado.data = dados.data || estado.data;
    estado.hora = dados.hora || estado.hora;
    estado.observacao = dados.observacao ?? estado.observacao;
    const { valido, erros, dados: limpos } = validarAgendamento({
      clienteId: estado.cliente?.id || '',
      tipoServicoId: '',
      data: estado.data,
      hora: estado.hora,
      enderecoId: estado.enderecoId,
      descricao: estado.observacao,
    }, { hojeISO: hojeISO(), exigirFuturo: !editando, exigirTipo: false });
    if (!valido) {
      const { descricao, hora: erroHora, ...outros } = erros;
      if (erroHora && !outros.data) outros.data = erroHora; // dia e hora ficam no mesmo campo "Quando"
      mostrarErrosNosCampos(form, descricao ? { ...outros, observacao: descricao } : outros);
      return;
    }
    sincronizarTecnicos(); // um agendamento = os mesmos técnicos para todos os serviços
    const problemas = problemasDoAgendamento(estado, contexto());
    if (problemas.length > 0) {
      mostrarProblema(form, problemas[0]);
      return;
    }
    // Pacote 39: mudar dia, hora ou técnicos de UM serviço agendado separa ele do agendamento (os outros ficam onde estão).
    const mudouDiaHora = quandoOriginal !== `${limpos.data} ${limpos.hora}`;
    const mesmosTecnicos = tecnicosOriginais.length === estado.tecnicoUids.length && tecnicosOriginais.every((uid) => estado.tecnicoUids.includes(uid));
    const separarAgora = reagendarSoEste || (soAgendado && (mudouDiaHora || !mesmosTecnicos));

    if (reagendarAgendado && !mudouDiaHora && mesmosTecnicos) {
      toast('Nada mudou. Escolha outro dia, horário ou técnico.', 'info');
      return;
    }
    if ((soAgendado || reagendarAgendado) && separarAgora && outrosAgendados > 0) {
      const nome = linhasExistentes.find((l) => l.id === alvoDoServico)?.tipoServicoNome || 'O serviço';
      const quandoAntes = formatarDataHoraBR(new Date(`${quandoOriginal.replace(' ', 'T')}:00`));
      const quandoDepois = formatarDataHoraBR(new Date(`${limpos.data}T${limpos.hora}:00`));
      const mensagem = mudouDiaHora
        ? `Só ${nome} muda para ${quandoDepois}. Os outros ${outrosAgendados} ${outrosAgendados === 1 ? 'serviço continua' : 'serviços continuam'} em ${quandoAntes}.`
        : `Só ${nome} muda de técnico. Os outros ${outrosAgendados} ${outrosAgendados === 1 ? 'serviço continua' : 'serviços continuam'} com os técnicos de antes.`;
      if (!await confirmar({ titulo: mudouDiaHora ? 'Mudar o dia ou a hora?' : 'Mudar o técnico?', mensagem, confirmar: 'Salvar', cancelar: 'Voltar' })) return;
    }
    const linhas = montarLinhas(estado, { tiposPorId: tiposPorId(), aparelhosPorId: aparelhosPorId(), tecnicosPorUid: tecnicosPorUid() });
    const botaoSalvar = form.querySelector('#botao-salvar');
    await comCarregando(botaoSalvar, async () => {
      let id;
      try {
        // Pacote 38: reagendar um serviço só para o mesmo dia/hora/endereço/técnico de uma visita já marcada do mesmo cliente: pergunta se junta.
        let juntar = null;
        if (separarAgora && linhas[0]?.id) {
          const tecnicosEscolhidos = estado.tecnicoUids.map((uid) => tecnicosPorUid()[uid]).filter(Boolean);
          const visita = await acharVisitaParaJuntar({
            empresaId: usuario.empresaId, clienteId: estado.cliente?.id, enderecoId: limpos.enderecoId || null,
            inicio: new Date(`${limpos.data}T${limpos.hora}:00`), tecnicoUids: tecnicosEscolhidos.map((t) => t.uid), ignorarIds: [linhas[0].id],
          });
          if (visita) {
            const duracao = visita.filter((l) => l.status === STATUS.AGENDADO).length;
            const resposta = await escolher({
              titulo: 'Já existe um agendamento neste horário',
              mensagem: `Este cliente já tem um agendamento para esse dia e horário, no mesmo endereço e com o mesmo técnico (${duracao} ${duracao === 1 ? 'serviço' : 'serviços'}). Juntar este serviço a ele? O técnico fica ocupado o tempo de todos os serviços somados.`,
              opcoes: [{ id: 'juntar', rotulo: 'Juntar ao agendamento já marcado' }, { id: 'separado', rotulo: 'Marcar separado' }],
              cancelar: 'Voltar',
            });
            if (!resposta) return;
            if (resposta === 'juntar') juntar = { visita, tecnicos: tecnicosEscolhidos };
          }
        }
        if (juntar) {
          id = await juntarServicoNaVisita({ empresaId: usuario.empresaId, linha: linhasExistentes.find((l) => l.id === linhas[0].id), visita: juntar.visita, tecnicos: juntar.tecnicos, regras: regrasDaEmpresa(sessao.empresa) });
        } else id = await salvarAgendamento({
          empresaId: usuario.empresaId,
          agendamentoId,
          existentes: linhasExistentes,
          cliente: estado.cliente,
          endereco: enderecoDoCliente(estado.cliente, limpos.enderecoId),
          tecnicos: estado.tecnicoUids.map((uid) => tecnicosPorUid()[uid]).filter(Boolean),
          data: limpos.data,
          hora: limpos.hora,
          observacao: limpos.descricao,
          linhas,
          origemRetornoId,
          preservar: linhasPreservadas,
          separar: separarAgora, // reagendar (ou mudar dia/hora/técnicos de) um serviço só cria um agendamento novo para ele
          regras: regrasDaEmpresa(sessao.empresa),
        });
      } catch (erro) {
        // Um aparelho só tem um agendamento aberto: oferece abrir o que já existe (para acrescentar o serviço lá).
        if (erro?.codigo === 'aparelho-ocupado' && erro.servicoId) {
          const escolha = await escolher({ titulo: 'Este aparelho já tem agendamento', mensagem: erro.message, opcoes: [{ id: 'abrir', rotulo: 'Abrir agendamento' }], cancelar: 'Voltar' });
          if (escolha === 'abrir' && ctx.ativo()) ctx.ir(`/servico/${encodeURIComponent(erro.servicoId)}`);
          return;
        }
        throw erro;
      }
      // Pacote 96: serviço agendado a partir de um orçamento → o aviso "cliente aprovou" do Início some (reusa o campo `visto`).
      if (consulta.get('oid') && /^[\w-]{1,40}$/.test(consulta.get('oid'))) { try { await marcarVisto(usuario.empresaId, consulta.get('oid')); } catch { /* o aviso fica; não atrapalha o agendamento */ } }
      descartarRascunho();
      diaDeVolta.iso = '';
      // A linha aberta na URL pode ter sido removida da edição: vai para uma linha que existe.
      const restantes = await listarLinhasDoAgendamento(usuario.empresaId, { agendamentoId: id });
      const destino = restantes.find((l) => l.status === STATUS.AGENDADO) || restantes[0];
      if (reagendouAgora) toast('Agendamento reagendado.', 'sucesso');
      else if (soAgendado || reagendarAgendado) toast(separarAgora ? 'Serviço reagendado.' : 'Serviço atualizado.', 'sucesso');
      else if (editando) toast('Agendamento atualizado.', 'sucesso');
      else toast(`Agendado para ${formatarDataHoraBR(new Date(`${limpos.data}T${limpos.hora}:00`))}.`, 'sucesso');
      // Avisa cliente e técnicos (só administrador, e só quem tem WhatsApp): novo agendamento, ou mudou o dia/hora.
      const mudouQuando = quandoOriginal !== `${limpos.data} ${limpos.hora}`;
      const tipoDoAviso = reagendouAgora ? 'reagendado' : (!editando ? 'agendado' : (mudouQuando ? 'reagendado' : null));
      if (tipoDoAviso) {
        const abertas = restantes.filter((l) => l.status === STATUS.AGENDADO);
        await oferecerAviso(tipoDoAviso, abertas.length > 0 ? abertas : restantes, {
          anterior: tipoDoAviso === 'reagendado' && quandoOriginal ? new Date(`${quandoOriginal.replace(' ', 'T')}:00`) : null,
        });
      }
      ctx.ir(`/servico/${encodeURIComponent(destino?.id || params.id || id)}`, { substituir: true });
    });
    // Se falhou (ex.: técnico ocupado), atualiza a lista de livres e mostra o motivo já exibido pelo comCarregando.
    if (ctx.ativo() && raiz.contains(form)) {
      try { await carregarOcupacao({ avisar: false }); redesenharTudo(); } catch { /* segue com a lista antiga */ }
    }
  }


  // Pacote 105: o TÉCNICO BOT preenche o agendamento novo a partir de uma frase (cliente, dia, horário e técnico).
  // Só o que a frase diz com clareza e que está livre; nada é salvo (a pessoa confere e toca em "Agendar").
  let sairDoPreenchimento = () => {};
  let marcarPronto = () => {};
  const carregado = new Promise((resolver) => { marcarPronto = resolver; }); // Pacote 107: o robô só preenche depois de a tela carregar clientes e equipe
  if (!editando && !modoServico()) {
    sairDoPreenchimento = registrarPreenchedor({
      botao: '**Agendar**',
      async aplicar(frase) {
        await carregado;
        const d = interpretarFrase(frase, { hoje: hojeDaTela });
        const preenchidos = [];
        const avisos = [];
        const trechoTec = trechoDoTecnico(frase);
        const fraseCliente = semTrechoDoTecnico(frase);
        const cli = { achados: filtrarPorNomeDito(acharPessoas(fraseCliente, todosClientes.map((c) => ({ id: c.id, nome: c.nome }))).achados, interpretarNomeDoCliente(fraseCliente)) };
        const tec = trechoTec ? acharPessoas(trechoTec, tecnicos.map((t) => ({ id: t.uid, nome: t.nome }))) : { achados: [] };
        if (!d.data && !d.hora && cli.achados.length === 0 && tec.achados.length === 0 && !trechoTec) return { nada: true };
        if (cli.achados.length === 1) {
          if (estado.cliente?.id !== cli.achados[0].id) await escolherCliente(cli.achados[0].id);
          preenchidos.push(`Cliente: ${estado.cliente.nome}`);
        } else if (cli.achados.length > 1) avisos.push(`Há mais de um cliente com esse nome (${cli.achados.slice(0, 4).map((c) => c.nome).join(', ')}). Diga o nome completo.`);
        if (trechoTec && tec.achados.length > 1) avisos.push(`Há mais de um técnico com esse nome (${tec.achados.map((t) => t.nome).join(', ')}). Diga o nome completo.`);
        else if (trechoTec && tec.achados.length === 0) avisos.push('Não achei esse técnico na equipe.');
        if (d.data || d.hora) {
          const dia = d.data || estado.data;
          if (!dia) avisos.push('Para o horário, diga também o dia.');
          else if (dia < hojeDaTela) avisos.push('Esse dia já passou.');
          else {
            const base = new Date(`${dia}T12:00:00`);
            const lista = await listarOcupacao({ de: new Date(base.getTime() - 36 * 3600000), ate: new Date(base.getTime() + 36 * 3600000) });
            const livres = horariosLivresDoDia({
              expediente: expedienteDaEmpresa(sessao.empresa), iso: dia, duracaoMin: duracaoNecessaria(estado, tiposPorId()),
              tecnicos, agendados: lista, regras: regrasDaEmpresa(sessao.empresa),
            });
            const horaPedida = d.hora || (d.data ? '' : estado.hora);
            const pedidoTec = tec.achados.length === 1 ? tec.achados[0].id : '';
            const nomeDia = formatarDiaExtenso(dia);
            if (livres.length === 0) avisos.push(`${nomeDia} não tem horário livre.`);
            else if (!horaPedida) {
              estado.data = dia; estado.hora = ''; estado.tecnicoUids = []; diaDestaque = dia;
              preenchidos.push(`Dia: ${nomeDia}`);
              avisos.push(`Horários livres: ${livres.slice(0, 8).map((l) => l.hora).join(', ')}.`);
            } else {
              const slot = livres.find((l) => l.hora === horaPedida);
              if (!slot) avisos.push(`${horaPedida} não está livre em ${nomeDia}. Livres: ${livres.slice(0, 8).map((l) => l.hora).join(', ')}.`);
              else if (pedidoTec && !slot.tecnicos.some((t) => t.uid === pedidoTec)) avisos.push(`${tec.achados[0].nome} está ocupado às ${horaPedida}. Escolha outro horário ou outro técnico.`);
              else {
                const escolhido = pedidoTec || (estado.tecnicoUids.find((u) => slot.tecnicos.some((t) => t.uid === u)))
                  || escolherTecnicoEquilibrado({ livres: slot.tecnicos, agendados: lista, iso: dia })?.uid || slot.tecnicos[0].uid;
                estado.data = dia; estado.hora = horaPedida; estado.tecnicoUids = [escolhido]; diaDestaque = dia;
                preenchidos.push(`Dia: ${nomeDia}`, `Horário: ${horaPedida}`);
                if (pedidoTec) preenchidos.push(`Técnico: ${tec.achados[0].nome}`);
              }
            }
            if (estado.data) { calAno = Number(estado.data.slice(0, 4)); calMes = Number(estado.data.slice(5, 7)) - 1; }
          }
        } else if (tec.achados.length === 1) {
          estado.tecnicoUids = [tec.achados[0].id];
          preenchidos.push(`Técnico: ${tec.achados[0].nome}`);
        }
        if (preenchidos.length > 0) {
          sincronizarTecnicos();
          try { await carregarOcupacao({ avisar: false }); } catch { /* segue com a lista antiga */ }
          if (ctx.ativo()) { redesenharTudo(); carregarMesDoCalendario().catch(() => {}); }
        }
        const faltando = [];
        if (!estado.cliente) faltando.push('o cliente');
        if (!estado.data) faltando.push('o dia');
        else if (!estado.hora) faltando.push('o horário');
        return { preenchidos, faltando, avisos };
      },
    });
  }

  try { await carregar(); } finally { marcarPronto(); }
  return () => { sairDoPreenchimento(); limparLigacoes(); };
}
