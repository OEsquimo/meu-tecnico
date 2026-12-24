// =============================================================================
// TELA: Agenda
// =============================================================================
// Calendário do mês (de hoje em diante, um ponto por dia: azul = tem agendamento e ainda cabe mais; vermelho = lotado;
// dias que já passaram: verde = serviço concluído, amarelo = atrasado ou cancelado, e podem ser os dois)
// + lista dos serviços do dia escolhido.
//   * ADMINISTRADOR: vê os serviços de todos, com filtro por técnico, e tem o
//     botão "Agendar" (já abre a tela de agendar com o dia escolhido).
//   * TÉCNICO: vê só os serviços dele (a consulta já filtra no servidor) e só o ponto azul:
//     ele não enxerga a agenda da empresa, então não sabe se o dia está lotado.
//   * Com o filtro de técnico ligado, os pontos falam só daquele técnico (a disponibilidade dele).
// Mostra só serviços AGENDADOS (os concluídos ficam no Histórico).
// Cada VISITA vira um cartão só (cliente e endereço uma vez); os serviços ficam
// dentro, por aparelho, cada um com seu técnico e seu "Concluir".
// Padrão: esqueleto ao carregar; se falhar, "Tentar de novo".
// =============================================================================

import { html, mostrar, aoClicar, aoEnviar, confirmar, escolher, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, estadoVazio, esqueletos, campoSelecao } from '../nucleo/componentes.js';
import { icone } from '../nucleo/icones.js';
import { listarAgendados, listarConcluidosECancelados, cancelarAgendamentoCompleto, excluirAgendamentoCompleto } from '../servicos/servicos.js';
import { tecnicosParaAtribuir } from '../servicos/equipe.js';
import { agruparPorDia, mesVizinho } from '../dominio/agenda.js';
import { menorDuracaoDosTipos, pontosDoMes, pontosDoHistorico } from '../dominio/disponibilidade.js';
import { expedienteDaEmpresa, regrasDaEmpresa } from '../dominio/expediente.js';
import { sessao } from '../nucleo/sessao.js';
import { listarCompromissos, criarCompromisso, atualizarCompromisso, marcarFeito, excluirCompromisso } from '../servicos/compromissos.js';
import { doDia as compromissosDoDia, diasComCompromisso } from '../dominio/compromissos.js';
import { abrirCompromisso } from './compromisso-janela.js';
import { calendarioDoMes } from './calendario-comum.js';
import { formatarMesAno, formatarDiaExtenso, hojeISO, paraISO } from '../dominio/datas.js';
import { agruparAgendamentos, servicoTemTecnico, chaveDoAgendamento } from '../dominio/servicos.js';
import { abrirSeletorDeHorario } from './seletor-horario.js';
import { DURACAO_PADRAO_MIN } from '../nucleo/constantes.js';
import { acoesDeTempo, visitaQuePrecisaDeResposta } from './tempo-comum.js';
import { diaDeVolta, carregarEstilos, contextoDoUsuario, mostrarErroComTentar, cartaoDaVisita, abrirNavegacao, tituloSecao, oferecerAvisoDasLinhas } from './servicos-comum.js';

export default async function montar(ctx) {
  const { raiz } = ctx;
  const usuario = contextoDoUsuario();
  const hoje = hojeISO();

  // Estado da tela: mês mostrado, dia escolhido e (admin) técnico do filtro.
  const [anoHoje, mesHoje] = hoje.split('-').map(Number);
  let ano = anoHoje;
  let mes = mesHoje - 1;
  let diaEscolhido = hoje;
  if (diaDeVolta.iso && Date.now() - diaDeVolta.quando < 10 * 60000 && diaDeVolta.iso >= hoje) {
    diaEscolhido = diaDeVolta.iso;
    ano = Number(diaEscolhido.slice(0, 4));
    mes = Number(diaEscolhido.slice(5, 7)) - 1;
  }
  diaDeVolta.iso = '';
  let filtroTecnico = ''; // '' = todos
  let servicosDoMes = []; // todos os agendados do mês (sem filtro de técnico)
  let fechadosDoMes = []; // concluídos e cancelados do mês (só para os pontos verde e amarelo dos dias que já passaram)
  let tecnicos = []; // opções do filtro (só admin)
  let compromissos = []; // Pacote 87: anotações do calendário (todos veem)

  const topo = () => cabecalho({ titulo: 'Agenda', centralizado: true });

  // ---------------------------------------------------------------------------
  // Carregar o mês
  // ---------------------------------------------------------------------------
  async function carregarMes({ silencioso = false } = {}) {
    if (!silencioso) mostrar(raiz, html`${topo()}${esqueletos(3)}`);
    const rolagem = window.scrollY;
    try {
      await carregarEstilos();
      const tarefas = [listarAgendados({
        empresaId: usuario.empresaId,
        // Com um dia de margem de cada lado: um serviço que começa no fim de um dia e invade o seguinte
        // também entra na conta do ponto vermelho.
        de: new Date(ano, mes, 0),
        ate: new Date(ano, mes + 1, 2),
        tecnicoUid: usuario.admin ? null : usuario.uid,
      }), listarConcluidosECancelados({
        empresaId: usuario.empresaId, de: new Date(ano, mes, 1), ate: new Date(ano, mes + 1, 1), tecnicoUid: usuario.admin ? null : usuario.uid,
      }).catch(() => [])]; // o histórico não pode derrubar a Agenda: se falhar, só some o verde
      // A lista de técnicos só é buscada uma vez; se falhar, o filtro simplesmente some.
      if (usuario.admin && tecnicos.length === 0) {
        tarefas.push(tecnicosParaAtribuir(usuario.empresaId, { uid: usuario.uid, nome: usuario.nome, atende: sessao.empresa?.adminAtende !== false }).catch(() => []));
      }
      const anotacoesPromessa = listarCompromissos(usuario.empresaId).catch(() => compromissos); // a Agenda não depende das anotações
      const [lista, fechados, equipe] = await Promise.all(tarefas);
      compromissos = await anotacoesPromessa;
      if (!ctx.ativo()) return;
      servicosDoMes = lista;
      fechadosDoMes = fechados;
      if (equipe) tecnicos = equipe;
      desenhar();
      if (silencioso) window.scrollTo(0, rolagem);
    } catch (erro) {
      if (silencioso) throw erro;
      if (ctx.ativo()) mostrarErroComTentar(raiz, erro, carregarMes, topo());
    }
  }

  /** Serviços do mês já com o filtro de técnico aplicado. */
  const visiveis = () => (filtroTecnico ? servicosDoMes.filter((s) => servicoTemTecnico(s, filtroTecnico)) : servicosDoMes);

  // ---------------------------------------------------------------------------
  // Desenhar
  // ---------------------------------------------------------------------------
  /** Cartões do dia. Só o TÉCNICO, e só em hoje, vê Iniciar, "Em serviço" e os avisos de início/conclusão (Pacote 27). */
  function cartoesDoDia(doDia) {
    const visitas = agruparAgendamentos(doDia);
    const agora = new Date();
    const comTempo = !usuario.admin && diaEscolhido === hoje;
    const chaveAviso = comTempo ? visitaQuePrecisaDeResposta(visitas, usuario.uid, agora) : null;
    return visitas.map((v) => cartaoDaVisita(v, {
      mostrarTecnico: usuario.admin, acoes: true, editar: usuario.admin,
      tempo: comTempo ? { uid: usuario.uid, agora, chaveAviso } : null,
    }));
  }

  function desenhar() {
    // Dias que já passaram, e o dia de HOJE (pacote 24), também mostram o que foi concluído ou cancelado (é o que os pontos verde e amarelo indicam).
    const doHistorico = fechadosDoMes.filter((s) => s.dataAgendada instanceof Date && paraISO(s.dataAgendada) <= hoje && (!filtroTecnico || servicoTemTecnico(s, filtroTecnico)));
    const grupos = agruparPorDia([...visiveis(), ...doHistorico]);
    const doDia = grupos[diaEscolhido] || [];
    const diasAvisos = diasComCompromisso(compromissos, ano, mes);
    const anotacoesDoDia = compromissosDoDia(compromissos, diaEscolhido);

    mostrar(raiz, html`
      ${topo()}
      <div class="pilha">
        ${usuario.admin && tecnicos.length > 1 && html`
          <form id="form-filtro" novalidate>
            ${campoSelecao({
    nome: 'filtro', rotulo: 'Técnico', valor: filtroTecnico, vazio: 'Todos os técnicos',
    opcoes: tecnicos.map((t) => ({ valor: t.uid, rotulo: t.nome })),
  })}
          </form>`}

        <section class="cartao pilha pilha--pequena" aria-label="Calendário">
          <div class="agenda-mes">
            <button type="button" class="agenda-mes__botao" data-acao="mes-anterior" aria-label="Mês anterior">${icone('voltar', 22)}</button>
            <div class="agenda-mes__titulo" aria-live="polite">${formatarMesAno(ano, mes)}</div>
            <button type="button" class="agenda-mes__botao agenda-mes__botao--proximo" data-acao="mes-seguinte" aria-label="Próximo mês">${icone('voltar', 22)}</button>
          </div>
          ${calendarioDoMes({
    ano, mes, hoje, escolhido: diaEscolhido, acao: 'dia', pontos: pontosDoCalendario(), passado: (iso) => iso < hoje, aviso: (iso) => diasAvisos.has(iso),
    complemento: (iso, ponto) => `${grupos[iso] ? `, ${agruparAgendamentos(grupos[iso]).length} agendamento(s)` : ''}${ponto === 'vermelho' ? ', dia lotado' : ''}`,
  })}
          ${compromissos.length === 0 && html`<p class="campo__ajuda agenda__dica">Segure um dia para anotar um compromisso.</p>`}
          ${usuario.admin && diaEscolhido >= hoje && botao({ texto: diaEscolhido === hoje ? 'Agendar hoje' : `Agendar em ${diaEscolhido.slice(8, 10)}/${diaEscolhido.slice(5, 7)}`, iconeNome: 'mais', acao: 'agendar-dia', bloco: true, id: 'botao-agendar' })}
        </section>

        <section class="pilha pilha--pequena" aria-label="Serviços do dia">
          ${tituloSecao(formatarDiaExtenso(diaEscolhido))}
          ${anotacoesDoDia.map((a) => blocoCompromisso(a))}
          ${doDia.length === 0
    ? html`<div class="cartao">${estadoVazio({
      icone: 'agenda',
      titulo: 'Nenhum serviço neste dia.',
      texto: usuario.admin ? '' : 'Você não tem serviços neste dia.',
    })}</div>`
    : cartoesDoDia(doDia)}
        </section>
      </div>`);

    const filtro = raiz.querySelector('#form-filtro');
    if (filtro) aoEnviar(filtro, () => {});
  }

  /** Uma anotação do dia: toque no quadrado marca "feito" (risca); toque no texto edita ou exclui. */
  function blocoCompromisso(a) {
    return html`
      <div class="compromisso ${a.feito ? 'compromisso--feito' : ''}">
        <button type="button" class="compromisso__marca" data-acao="comp-feito" data-id="${a.id}" data-iso="${a.iso}" aria-pressed="${a.feito ? 'true' : 'false'}" aria-label="${a.feito ? 'Desmarcar como feito' : 'Marcar como feito'}">${a.feito ? icone('check', 18) : ''}</button>
        <button type="button" class="compromisso__texto" data-acao="comp-editar" data-id="${a.id}" data-iso="${a.iso}">
          <span class="compromisso__titulo">${a.hora ? `${a.hora} · ` : ''}${a.texto}</span>
          <span class="compromisso__sub">${a.repete ? 'Todo mês · ' : ''}${a.autorNome ? `Anotado por ${a.autorNome}` : 'Compromisso'}</span>
        </button>
      </div>`;
  }

  /** Anotar (ou editar) um compromisso e gravar. */
  async function anotar(iso, existente = null) {
    const r = await abrirCompromisso({ data: existente?.data || iso, compromisso: existente });
    if (!r || !ctx.ativo()) return;
    try {
      if (r.acao === 'excluir') {
        if (!await confirmar({ titulo: 'Excluir este compromisso?', mensagem: existente.repete ? 'Ele deixa de aparecer em todos os meses.' : '', confirmar: 'Excluir', cancelar: 'Voltar', perigo: true })) return;
        await excluirCompromisso(usuario.empresaId, existente.id);
        toast('Compromisso excluído.', 'sucesso');
      } else if (existente) {
        await atualizarCompromisso(usuario.empresaId, existente.id, { texto: r.dados.texto, hora: r.dados.hora, repete: r.dados.repete });
        toast('Compromisso salvo.', 'sucesso');
      } else {
        await criarCompromisso(usuario.empresaId, r.dados, { uid: usuario.uid, nome: usuario.nome });
        toast('Compromisso anotado.', 'sucesso');
      }
      await carregarMes({ silencioso: true });
    } catch (e) { mostrarErro(e); }
  }

  /** Segurar um dia: escolhe o dia e abre o menu (Anotar / Agendar). */
  async function menuDoDia(iso) {
    diaEscolhido = iso;
    desenhar();
    const opcoes = [{ id: 'anotar', rotulo: 'Anotar compromisso' }];
    if (usuario.admin && iso >= hoje) opcoes.push({ id: 'agendar', rotulo: 'Agendar neste dia' });
    const escolha = await escolher({ titulo: formatarDiaExtenso(iso), opcoes, cancelar: 'Voltar' });
    if (escolha === 'anotar') anotar(iso);
    else if (escolha === 'agendar') agendarNoDia(iso);
  }

  /**
   * Os pontos do mês. O vermelho (dia lotado) é calculado só para o administrador e só com a lista de
   * técnicos carregada; é o dia em que não dá mais para começar nenhum serviço (a mesma regra do seletor
   * de dia e hora). Com o filtro de técnico ligado,
   * vale só para aquele técnico. Visitas de qualquer técnico entram na conta de quem está ocupado.
   */
  function pontosDoCalendario() {
    const pontos = pontosDoMes({
      expediente: expedienteDaEmpresa(sessao.empresa),
      ano,
      mes,
      duracaoMinima: menorDuracaoDosTipos(sessao.tipos),
      regras: regrasDaEmpresa(sessao.empresa),
      tecnicos,
      agendados: servicosDoMes,
      filtroTecnico,
      mostrarLotado: usuario.admin,
    });
    // Dias que já passaram contam o HISTÓRICO: verde = concluído; amarelo = atrasado ou cancelado (podem ser os dois).
    for (const iso of [...pontos.keys()]) if (iso < hoje) pontos.delete(iso);
    const historico = pontosDoHistorico({
      servicos: [...servicosDoMes, ...fechadosDoMes].filter((s) => !filtroTecnico || servicoTemTecnico(s, filtroTecnico)),
      ano, mes, hoje,
    });
    for (const [iso, cores] of historico) pontos.set(iso, cores);
    return pontos;
  }

  /** Muda de mês: escolhe hoje (se for o mês atual) ou o dia 1, e busca os dados. */
  function irParaMes(passo) {
    const novo = mesVizinho(ano, mes, passo);
    ano = novo.ano;
    mes = novo.mes;
    const p = (n) => String(n).padStart(2, '0');
    diaEscolhido = (ano === anoHoje && mes === mesHoje - 1) ? hoje : `${ano}-${p(mes + 1)}-01`;
    carregarMes();
  }

  /** + Agendar: tela flutuante com os horários e técnicos livres do dia; depois segue para escolher o cliente. */
  async function agendarNoDia(iso) {
    if (!iso || iso < hoje) return;
    const escolha = await abrirSeletorDeHorario({
      modo: 'folha', data: iso, hora: '', tecnicoUids: [],
      expediente: expedienteDaEmpresa(sessao.empresa),
      duracaoMin: DURACAO_PADRAO_MIN,
      duracaoMinima: menorDuracaoDosTipos(sessao.tipos),
      regras: regrasDaEmpresa(sessao.empresa),
      tecnicos,
      agendamentoId: null,
      carregarMes: (a, m) => listarAgendados({ empresaId: usuario.empresaId, de: new Date(a, m, 0), ate: new Date(a, m + 1, 2) }),
    });
    if (!escolha || !ctx.ativo()) return;
    diaDeVolta.iso = diaEscolhido; diaDeVolta.quando = Date.now();
    const q = new URLSearchParams({ agenda: '1', data: escolha.data, hora: escolha.hora, tecnicos: escolha.tecnicoUids.join(',') });
    ctx.ir(`/agendar?${q.toString()}`);
  }

  const desligar = aoClicar(raiz, {
    ...acoesDeTempo({
      usuario, ir: ctx.ir, recarregar: () => { carregarMes({ silencioso: true }).catch(() => {}); },
      achar: (chave) => servicosDoMes.filter((s) => chaveDoAgendamento(s) === chave),
    }),
    dia: (el) => {
      diaEscolhido = el.dataset.dia;
      desenhar();
    },
    'agendar-dia': () => agendarNoDia(diaEscolhido),
    'comp-feito': async (el) => {
      const c = compromissos.find((x) => x.id === el.dataset.id);
      if (!c) return;
      try { await marcarFeito(usuario.empresaId, c, el.dataset.iso); await carregarMes({ silencioso: true }); } catch (e) { mostrarErro(e); }
    },
    'comp-editar': (el) => {
      const c = compromissos.find((x) => x.id === el.dataset.id);
      if (!c) return;
      const pode = usuario.admin || c.autorUid === usuario.uid;
      if (!pode) { toast(`Anotado por ${c.autorNome || 'outra pessoa'}. Só ela ou o administrador edita.`, 'info'); return; }
      anotar(el.dataset.iso, c);
    },
    'mes-anterior': () => irParaMes(-1),
    'mes-seguinte': () => irParaMes(1),
    navegar: (el) => {
      const servico = servicosDoMes.find((s) => s.id === el.dataset.id);
      if (servico) abrirNavegacao(servico);
    },
    // O administrador cancela (fica aguardando reagendamento) ou exclui a visita.
    'cancelar-visita': async (el) => {
      const linhas = servicosDoMes.filter((s) => chaveDoAgendamento(s) === el.dataset.chave);
      if (linhas.length === 0) return;
      if (!await confirmar({ titulo: 'Cancelar este agendamento?', mensagem: 'Ele fica "aguardando reagendamento" para você marcar outra data.', confirmar: 'Cancelar agendamento', cancelar: 'Voltar', perigo: true })) return;
      await comCarregando(el, async () => {
        try {
          await cancelarAgendamentoCompleto(usuario.empresaId, linhas);
          toast('Agendamento cancelado. Ele aguarda reagendamento.', 'sucesso');
          carregarMes();
          await oferecerAvisoDasLinhas('cancelado', linhas);
        } catch (e) { mostrarErro(e); }
      });
    },
    'excluir-visita': async (el) => {
      const linhas = servicosDoMes.filter((s) => chaveDoAgendamento(s) === el.dataset.chave);
      if (linhas.length === 0) return;
      if (!await confirmar({ titulo: 'Excluir este agendamento?', mensagem: 'Apaga os dados deste agendamento. Não apaga o cliente, os aparelhos dele nem serviços já concluídos. Não dá para desfazer.', confirmar: 'Excluir agendamento', cancelar: 'Voltar', perigo: true })) return;
      await comCarregando(el, async () => {
        try {
          await excluirAgendamentoCompleto(usuario.empresaId, linhas);
          toast('Agendamento excluído.', 'sucesso');
          carregarMes();
        } catch (e) { mostrarErro(e); }
      });
    },
  });

  // Pacote 87: segurar um dia (meio segundo, sem arrastar) abre o menu; o toque que vem depois do "segurar" é ignorado.
  let segurando = null;
  let segurou = false;
  const cancelarSegurar = () => { if (segurando) { clearTimeout(segurando.timer); segurando = null; } };
  const aoApertar = (e) => {
    segurou = false; // um novo toque começa limpo (o "engolir" vale só para o clique logo depois de segurar)
    const dia = e.target.closest?.('.calendario__dia[data-dia]');
    if (!dia || dia.disabled) return;
    cancelarSegurar();
    segurando = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { segurou = true; segurando = null; menuDoDia(dia.dataset.dia); }, 500) };
  };
  const aoMover = (e) => { if (segurando && Math.hypot(e.clientX - segurando.x, e.clientY - segurando.y) > 10) cancelarSegurar(); };
  const engolirToque = (e) => { if (segurou) { segurou = false; e.stopPropagation(); e.preventDefault(); } };
  const semMenuDoSistema = (e) => { if (e.target.closest?.('.calendario__dia')) e.preventDefault(); };
  raiz.addEventListener('pointerdown', aoApertar);
  raiz.addEventListener('pointermove', aoMover);
  raiz.addEventListener('pointerup', cancelarSegurar);
  raiz.addEventListener('pointercancel', cancelarSegurar);
  raiz.addEventListener('click', engolirToque, true);
  raiz.addEventListener('contextmenu', semMenuDoSistema);

  // O filtro de técnico (select) muda sem enviar formulário.
  const aoMudar = (evento) => {
    if (evento.target?.name !== 'filtro') return;
    filtroTecnico = evento.target.value;
    desenhar();
    raiz.querySelector('select[name="filtro"]')?.focus();
  };
  raiz.addEventListener('change', aoMudar);

  await carregarMes();
  // Técnico: atualiza o mês aberto ao voltar para o app e a cada minuto, sem mudar o dia escolhido.
  if (!usuario.admin) ctx.aoAtualizar?.(() => carregarMes({ silencioso: true }));
  return () => {
    desligar();
    raiz.removeEventListener('change', aoMudar);
    cancelarSegurar();
    raiz.removeEventListener('pointerdown', aoApertar);
    raiz.removeEventListener('pointermove', aoMover);
    raiz.removeEventListener('pointerup', cancelarSegurar);
    raiz.removeEventListener('pointercancel', cancelarSegurar);
    raiz.removeEventListener('click', engolirToque, true);
    raiz.removeEventListener('contextmenu', semMenuDoSistema);
  };
}
