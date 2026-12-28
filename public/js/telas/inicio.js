// =============================================================================
// TELA: Início
// =============================================================================
// ADMINISTRADOR: "próximo serviço" em destaque, 6 atalhos (Agenda, Clientes,
// Retornos com bolinha vermelha, Histórico, Financeiro, Administrativa) e uma
// faixa de avisos (plano/teste vencendo, serviços atrasados).
// TÉCNICO: "Meus serviços" de hoje e atrasados (só os dele, sem valores) e
// atalhos para Agenda, Histórico (e Clientes, se o administrador liberou).
//
// Padrão: mostra esqueleto ao carregar; se der erro, "Tentar de novo".
// =============================================================================

import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, estadoVazio, esqueletos } from '../nucleo/componentes.js';
import { tecnicosParaAtribuir } from '../servicos/equipe.js';
import { listarCompromissos } from '../servicos/compromissos.js';
import { decisoesNaoVistas, marcarVisto } from '../servicos/orcamentos.js';
import { pendentesDeHojeEAmanha } from '../dominio/compromissos.js';
import { lerRascunho } from '../dominio/rascunho-cliente.js';
import { regrasDaEmpresa } from '../dominio/expediente.js';
import { icone } from '../nucleo/icones.js';
import { sessao, situacaoAtual, resumoDoPlano } from '../nucleo/sessao.js';
import { podeGerirClientes } from '../nucleo/permissoes.js';
import { ferramentasDoUsuario } from '../nucleo/ferramentas.js';
import { DIAS_AVISO_RETORNO_PADRAO } from '../nucleo/constantes.js';
import { listarAgendados, listarAtrasados, contarRetornos, contarAReceber, listarAguardandoReagendamento, listarIncluidosNaoVistos, listarReatribuidosNaoVistos, conferirAtrasosDoDia, cancelarAgendamentoCompleto, excluirAgendamentoCompleto } from '../servicos/servicos.js';
import { inicioDoDia, inicioDoDiaSeguinte, formatarDiaExtenso, formatarDataBR, hojeISO, diasEntre, paraISO } from '../dominio/datas.js';
import { fimDoTeste } from '../dominio/planos.js';
import { textoDeDias } from '../dominio/pedidos-plano.js';
import { estaAtrasado, agruparAgendamentos, chaveDoAgendamento, nomesDosTecnicos } from '../dominio/servicos.js';
import { acoesDeTempo, visitaQuePrecisaDeResposta } from './tempo-comum.js';
import { carregarEstilos, contextoDoUsuario, primeiroNome, mostrarErroComTentar, cartaoDaVisita, abrirNavegacao, tituloSecao, oferecerAvisoDasLinhas } from './servicos-comum.js';

/** Quantos dias antes do fim do teste/plano o aviso aparece. */
const DIAS_AVISO_PLANO = 7;

export default async function montar(ctx) {
  const { raiz } = ctx;
  const usuario = contextoDoUsuario();
  const topo = cabecalho({ titulo: `Olá, ${primeiroNome(usuario.nome) || 'bem-vindo'}`, subtitulo: formatarDiaExtenso(new Date()) });
  let servicosNaTela = []; // serviços desenhados (para o botão "Ir até o cliente")

  // Os cliques são ligados UMA vez; os dados são redesenhados a cada carga.
  const desligar = aoClicar(raiz, {
    ...acoesDeTempo({
      usuario, ir: ctx.ir, recarregar: () => { carregar({ silencioso: true }).catch(() => {}); },
      achar: (chave) => servicosNaTela.filter((s) => chaveDoAgendamento(s) === chave),
    }),
    'dispensar-aviso': async (el) => {
      const caixa = el.closest('.aviso-dispensavel');
      try {
        await Promise.all(String(el.dataset.ids || '').split(',').filter(Boolean).map((id) => marcarVisto(usuario.empresaId, id)));
        caixa?.remove();
      } catch (e) { mostrarErro(e); }
    },
    navegar: (el) => {
      const servico = servicosNaTela.find((s) => s.id === el.dataset.id);
      if (servico) abrirNavegacao(servico);
    },
    // Cancelar e Excluir agem só nos serviços ainda abertos da visita; concluídos ficam guardados.
    'cancelar-visita': async (el) => {
      const linhasDaVisita = servicosNaTela.filter((s) => chaveDoAgendamento(s) === el.dataset.chave);
      if (linhasDaVisita.length === 0) return;
      if (!await confirmar({ titulo: 'Cancelar este agendamento?', mensagem: 'Ele fica "aguardando reagendamento" para você marcar outra data. O cliente não será avisado automaticamente.', confirmar: 'Cancelar agendamento', cancelar: 'Voltar', perigo: true })) return;
      await comCarregando(el, async () => {
        try {
          await cancelarAgendamentoCompleto(usuario.empresaId, linhasDaVisita);
          toast('Agendamento cancelado. Ele aguarda reagendamento.', 'sucesso');
          ctx.recarregar();
          await oferecerAvisoDasLinhas('cancelado', linhasDaVisita);
        } catch (e) { mostrarErro(e); }
      });
    },
    'excluir-visita': async (el) => {
      const linhasDaVisita = servicosNaTela.filter((s) => chaveDoAgendamento(s) === el.dataset.chave);
      if (linhasDaVisita.length === 0) return;
      if (!await confirmar({ titulo: 'Excluir este agendamento?', mensagem: 'Apaga os dados deste agendamento. Não apaga o cliente nem os aparelhos dele. Não dá para desfazer.', confirmar: 'Excluir agendamento', cancelar: 'Voltar', perigo: true })) return;
      await comCarregando(el, async () => {
        try {
          await excluirAgendamentoCompleto(usuario.empresaId, linhasDaVisita);
          toast('Agendamento excluído.', 'sucesso');
          ctx.recarregar();
        } catch (e) { mostrarErro(e); }
      });
    },
  });

  async function carregar({ silencioso = false } = {}) {
    if (!silencioso) mostrar(raiz, html`${topo}${esqueletos(3)}`);
    try {
      await carregarEstilos();
      if (usuario.admin) await carregarAdmin();
      else await carregarTecnico({ silencioso });
    } catch (erro) {
      if (silencioso) throw erro; // atualização automática que falhou: mantém a tela como está
      if (ctx.ativo()) mostrarErroComTentar(raiz, erro, carregar, topo);
    }
  }

  // ---------------------------------------------------------------------------
  // ADMINISTRADOR
  // ---------------------------------------------------------------------------
  let reatribuidos = []; // serviços que passaram de um técnico para outro por atraso e o administrador ainda não viu
  let incluidos = []; // serviços que o técnico acrescentou em campo e o administrador ainda não viu
  let totalAguardando = 0; // agendamentos pendentes esperando nova data (lembrete de reagendamento)

  /** Pacote 88: cadastro de cliente que ficou pela metade (o celular fechou o app, por exemplo). */
  function cartaoDoRascunho() {
    if (!podeGerirClientes(sessao)) return '';
    const r = lerRascunho({ uid: usuario.uid, empresaId: usuario.empresaId });
    if (!r) return '';
    return avisoLink('#/cliente/novo?rascunho=1', 'amarelo', `Continuar cadastro${r.nome.trim() ? ` de ${r.nome.trim()}` : ' de cliente'}`, 'Você parou no meio do cadastro. Toque para continuar de onde parou.');
  }

  /** Pacote 87: compromissos de hoje e de amanhã que ainda não foram feitos (uma faixa só; se falhar, some). */
  async function faixaDeCompromissos(agora) {
    try {
      const todos = await listarCompromissos(usuario.empresaId);
      const { atrasados, hoje, amanha } = pendentesDeHojeEAmanha(todos, hojeISO(agora), paraISO(inicioDoDiaSeguinte(agora)));
      const total = atrasados.length + hoje.length + amanha.length;
      if (total === 0) return '';
      const linha = (x) => `${x.hora ? `${x.hora} ` : ''}${x.texto}`;
      const parte = (rotulo, lista) => (lista.length ? `${rotulo}: ${lista.slice(0, 2).map(linha).join('; ')}${lista.length > 2 ? ` e mais ${lista.length - 2}` : ''}.` : '');
      const partes = [parte('Atrasado', atrasados.map((x) => ({ ...x, texto: `${x.texto} (${formatarDataBR(x.iso)})`, hora: '' }))), parte('Hoje', hoje), parte('Amanhã', amanha)].filter(Boolean);
      return avisoLink('#/agenda', atrasados.length ? 'vermelho' : 'amarelo', total === 1 ? '1 compromisso anotado' : `${total} compromissos anotados`, partes.join(' '));
    } catch { return ''; }
  }

  /** Pacote 91: orçamentos que o cliente aprovou ou recusou pelo link e o administrador ainda não abriu (se falhar, some). */
  async function faixaDeOrcamentos() {
    try {
      const novos = await decisoesNaoVistas(usuario.empresaId);
      if (novos.length === 0) return '';
      const aprovados = novos.filter((o) => o.status === 'aprovado');
      const alvo = novos.length === 1 ? `#/ferramentas/orcamento/${novos[0].id}/previa` : '#/ferramentas/orcamento?filtro=todos';
      const titulo = novos.length === 1
        ? `${novos[0].cliente?.nome || 'O cliente'} ${novos[0].status === 'aprovado' ? 'aprovou' : 'recusou'} o orçamento`
        : `${novos.length} orçamentos respondidos pelos clientes`;
      const texto = novos.length === 1 ? `${novos[0].numero}. Toque para abrir${novos[0].status === 'aprovado' ? ' e agendar o serviço' : ''}.` : `${aprovados.length} aprovado${aprovados.length === 1 ? '' : 's'}, ${novos.length - aprovados.length} recusado${novos.length - aprovados.length === 1 ? '' : 's'}. Toque para ver.`;
      // Pacote 96: o "×" dispensa o aviso (marca como visto); ele também some sozinho quando o serviço é agendado a partir do orçamento.
      const ids = novos.map((o) => o.id).join(',');
      return html`<div class="aviso-dispensavel">${avisoLink(alvo, aprovados.length ? 'verde' : 'amarelo', titulo, texto)}${botao({ soIcone: true, iconeNome: 'x', rotulo: 'Dispensar aviso', variante: 'fantasma', pequeno: true, acao: 'dispensar-aviso', dados: { ids } })}</div>`;
    } catch { return ''; }
  }

  async function carregarAdmin() {
    const agora = new Date();
    const hoje = inicioDoDia(agora);
    const diasAviso = sessao.empresa?.diasAvisoRetorno ?? DIAS_AVISO_RETORNO_PADRAO;

    // Técnico que passou do tempo: o próximo agendamento dele vai para outro técnico livre, ou fica Atrasado.
    // Confere antes de ler o dia, para a tela já mostrar o resultado. Se falhar, a tela segue sem o ajuste.
    try {
      const equipe = await tecnicosParaAtribuir(usuario.empresaId, { uid: usuario.uid, nome: usuario.nome, atende: sessao.empresa?.adminAtende !== false });
      await conferirAtrasosDoDia({ empresaId: usuario.empresaId, tecnicos: equipe, regras: regrasDaEmpresa(sessao.empresa), agora });
    } catch { /* sem ajuste desta vez */ }

    // Retornos e atrasados não podem derrubar a tela inteira: se falharem, só somem.
    const [doDia, atrasados, retornos, aguardando, naoVistos, trocas, visitasAReceber] = await Promise.all([
      listarAgendados({ empresaId: usuario.empresaId, de: hoje, ate: inicioDoDiaSeguinte(agora) }),
      listarAtrasados({ empresaId: usuario.empresaId, agora }).catch(() => []),
      contarRetornos({ empresaId: usuario.empresaId, hojeISO: hojeISO(agora), diasAviso }).catch(() => 0),
      listarAguardandoReagendamento({ empresaId: usuario.empresaId }).catch(() => []),
      listarIncluidosNaoVistos({ empresaId: usuario.empresaId }).catch(() => []),
      listarReatribuidosNaoVistos({ empresaId: usuario.empresaId }).catch(() => []),
      contarAReceber({ empresaId: usuario.empresaId }).catch(() => 0),
    ]);
    incluidos = naoVistos;
    reatribuidos = trocas;
    totalAguardando = agruparAgendamentos(aguardando).length;

    // Próxima visita: a primeira de hoje que ainda não passou; senão, a primeira dos próximos dias.
    // (Todos os serviços da mesma visita vêm juntos no cartão.)
    let origem = doDia;
    let primeiro = doDia.find((s) => s.dataAgendada.getTime() >= agora.getTime()) || null;
    if (!primeiro) {
      origem = await listarAgendados({ empresaId: usuario.empresaId, de: inicioDoDiaSeguinte(agora) }).catch(() => []);
      primeiro = origem[0] || null;
    }
    if (!ctx.ativo()) return;
    const proximo = primeiro
      ? agruparAgendamentos(origem.filter((l) => chaveDoAgendamento(l) === chaveDoAgendamento(primeiro)))[0]
      : null;
    const visitasHoje = agruparAgendamentos(doDia).length;

    servicosNaTela = proximo ? proximo.linhas : [];
    // Atrasados = antes de hoje OU hoje com horário que já passou.
    const totalAtrasados = atrasados.length + doDia.filter((s) => estaAtrasado(s, agora)).length;

    const [faixaCompromissos, faixaOrcamentos] = await Promise.all([faixaDeCompromissos(agora), faixaDeOrcamentos()]);
    if (!ctx.ativo()) return;
    mostrar(raiz, html`
      ${topo}
      <div class="pilha">
        ${avisosDoAdmin(totalAtrasados)}
        ${faixaOrcamentos}
        ${cartaoDoRascunho()}
        ${faixaCompromissos}
        ${blocoProximo(proximo, visitasHoje)}
        <div class="atalhos">
          ${atalho('#/agenda', 'agenda', 'Agenda', 'Calendário e serviços')}
          ${atalho('#/clientes', 'clientes', 'Clientes', 'Cadastro e aparelhos')}
          ${atalho('#/retornos', 'sino', 'Retornos', 'Quem já deve voltar', retornos)}
          ${atalho('#/historico', 'relogio', 'Concluídos', 'Serviços concluídos')}
          ${atalho('#/financeiro', 'grafico', 'Financeiro', 'Quanto você ganhou')}
          ${atalho('#/servicos?status=a-receber', 'dinheiro', 'A receber', 'Quem ainda deve', visitasAReceber)}
          ${atalho('#/prestadores', 'estrela', 'Prestadores', 'Rede de indicações (Beta)')}
          ${atalho('#/administrativa', 'ajustes', 'Administrativa', 'Equipe, plano e mais')}
          ${ferramentasDoUsuario(sessao).length > 0 ? atalho('#/ferramentas', 'ferramenta', 'Ferramentas', 'Horários ao cliente e mais') : ''}
        </div>
      </div>`);
  }

  /** Faixa de avisos: plano/teste vencendo e serviços atrasados. */
  function avisosDoAdmin(totalAtrasados) {
    const avisos = [];
    const situacao = situacaoAtual();
    const empresa = sessao.empresa;
    const agora = new Date();
    const resumo = resumoDoPlano();
    if (situacao === 'vencida') {
      avisos.push(avisoLink('#/plano', 'vermelho', 'Seu plano venceu', 'Renove para voltar a cadastrar clientes. Seus dados continuam guardados.'));
    } else if (situacao === 'teste') {
      const dias = diasEntre(paraISO(agora), paraISO(fimDoTeste(empresa, sessao.regras)));
      if (dias <= DIAS_AVISO_PLANO) {
        avisos.push(avisoLink('#/plano', 'amarelo', 'Seu teste grátis está acabando', dias <= 0 ? 'Termina hoje. Toque para ver os planos.' : `Faltam ${dias} ${dias === 1 ? 'dia' : 'dias'}. Toque para ver os planos.`));
      }
    } else if (situacao === 'ativa' && empresa.planoAte instanceof Date) {
      const dias = diasEntre(paraISO(agora), paraISO(empresa.planoAte));
      if (dias <= DIAS_AVISO_PLANO) {
        avisos.push(avisoLink('#/plano', 'amarelo', `Seu plano ${resumo?.plano?.nome || ''} vence ${textoDeDias(dias)}`, `Válido até ${formatarDataBR(empresa.planoAte)}. Toque para renovar.`));
      }
    }
    if (incluidos.length > 0) {
      const nomes = [...new Set(incluidos.map((l) => (nomesDosTecnicos(l)[0] || 'O técnico').split(' ')[0]))];
      const quem = nomes.length === 1 ? nomes[0] : 'Técnicos';
      avisos.push(avisoLink(`#/servico/${incluidos[0].id}`, 'amarelo', incluidos.length === 1 ? `${quem} incluiu 1 serviço em campo` : `${quem} incluíram ${incluidos.length} serviços em campo`, 'Confira o serviço e o valor. Toque para abrir.'));
    }
    if (reatribuidos.length > 0) {
      const r = reatribuidos[0];
      const visitas = agruparAgendamentos(reatribuidos).length;
      avisos.push(avisoLink(`#/servico/${r.id}`, 'amarelo',
        visitas === 1 ? `Agendamento de ${r.clienteNome} passou para ${nomesDosTecnicos(r)[0] || 'outro técnico'}` : `${visitas} agendamentos passaram para outro técnico`,
        visitas === 1 ? `${r.reatribuidoDeNome || 'O técnico'} ainda está em outro serviço. Toque para abrir.` : 'Os técnicos anteriores ainda estão em outro serviço. Toque para abrir.'));
    }
    if (totalAguardando > 0) {
      avisos.push(avisoLink('#/servicos?status=pendente', 'amarelo', totalAguardando === 1 ? '1 agendamento pendente' : `${totalAguardando} agendamentos pendentes`, 'Aguardando uma nova data. Toque para ver e reagendar.'));
    }
    if (totalAtrasados > 0) {
      avisos.push(avisoLink('#/agenda', 'vermelho', totalAtrasados === 1 ? '1 serviço atrasado' : `${totalAtrasados} serviços atrasados`, 'O horário já passou e ainda não foram concluídos.'));
    }
    return avisos;
  }

  /** "Próximo agendamento" em destaque (ou convite para agendar). */
  function blocoProximo(visita, totalHoje) {
    if (!visita) {
      return html`<div class="cartao">
        ${estadoVazio({
          icone: 'agenda',
          titulo: 'Nenhum serviço agendado',
          texto: 'Quando você agendar um serviço, ele aparece aqui.',
          acao: botao({ texto: 'Agendar serviço', iconeNome: 'mais', href: '#/agendar' }),
        })}
      </div>`;
    }
    const dia = visita.linhas[0].dataAgendada;
    const ehHoje = paraISO(dia) === hojeISO();
    return html`
      <section class="pilha pilha--pequena" aria-label="Próximo agendamento">
        <div class="texto-suave texto-pequeno negrito">
          Próximo agendamento · ${ehHoje ? 'hoje' : formatarDiaExtenso(dia)}${totalHoje > 1 && ehHoje ? ` (${totalHoje} hoje)` : ''}
        </div>
        ${cartaoDaVisita(visita, { mostrarTecnico: true, acoes: true, editar: true })}
      </section>`;
  }

  // ---------------------------------------------------------------------------
  // TÉCNICO
  // ---------------------------------------------------------------------------
  async function carregarTecnico({ silencioso = false } = {}) {
    const agora = new Date();
    // Se ele passou do tempo em um serviço, o próximo agendamento dele de hoje é MARCADO como atrasado
    // (só marca; o administrador avisa o cliente e troca o técnico se houver alguém livre). Falha em silêncio.
    try {
      if (!silencioso) await conferirAtrasosDoDia({
        empresaId: usuario.empresaId, tecnicos: [{ uid: usuario.uid, nome: usuario.nome }], regras: regrasDaEmpresa(sessao.empresa),
        agora, soMarcar: true, tecnicoUid: usuario.uid,
      });
    } catch { /* sem marcação desta vez */ }
    // Uma consulta só: tudo dele que está agendado até o fim de hoje (atrasados + hoje).
    const lista = await listarAgendados({ empresaId: usuario.empresaId, ate: inicioDoDiaSeguinte(agora), tecnicoUid: usuario.uid });
    if (!ctx.ativo()) return;
    servicosNaTela = lista;
    const rolagem = window.scrollY;
    const inicioHoje = inicioDoDia(agora).getTime();
    const antigos = lista.filter((s) => s.dataAgendada.getTime() < inicioHoje);
    const hoje = lista.filter((s) => s.dataAgendada.getTime() >= inicioHoje);
    // Pacote 27: só uma visita por vez mostra aviso de início/conclusão (a mais antiga que precisa de resposta).
    const visitasAbertas = agruparAgendamentos(lista);
    const chaveAviso = visitaQuePrecisaDeResposta(visitasAbertas, usuario.uid, agora);
    const tempo = { uid: usuario.uid, agora, chaveAviso };
    // Pacote 28: sem serviço aberto hoje, mostra o PRÓXIMO serviço dele (qualquer dia futuro), com a data em cima.
    let proximoServico = null;
    if (hoje.length === 0) {
      try {
        const futuros = await listarAgendados({ empresaId: usuario.empresaId, de: inicioDoDiaSeguinte(agora), tecnicoUid: usuario.uid, limite: 20 });
        proximoServico = agruparAgendamentos(futuros)[0] || null;
      } catch { /* sem o próximo desta vez: fica o aviso "Nada para hoje" */ }
      if (!ctx.ativo()) return;
    }

    const faixaCompromissos = await faixaDeCompromissos(agora);
    if (!ctx.ativo()) return;
    mostrar(raiz, html`
      ${topo}
      <div class="pilha">
        ${cartaoDoRascunho()}
        ${faixaCompromissos}
        ${antigos.length > 0 && html`
          <section class="pilha pilha--pequena" aria-label="Serviços atrasados">
            ${tituloSecao('Atrasados')}
            ${agruparAgendamentos(antigos).map((v) => cartaoDaVisita(v, { mostrarData: true, acoes: true, tempo }))}
          </section>`}
        ${hoje.length === 0 && proximoServico
    ? html`<section class="pilha pilha--pequena" aria-label="Próximo serviço">
          ${tituloSecao('Próximo serviço')}
          <p class="texto-suave" data-proximo-data>${formatarDiaExtenso(proximoServico.linhas[0].dataAgendada)}</p>
          ${cartaoDaVisita(proximoServico, { acoes: true, proximo: true })}
        </section>`
    : html`<section class="pilha pilha--pequena" aria-label="Serviços de hoje">
          ${tituloSecao('Hoje')}
          ${hoje.length === 0
    ? html`<div class="cartao">${estadoVazio({ icone: 'agenda', titulo: 'Nada para hoje', texto: 'Você não tem serviços agendados para hoje. Veja a agenda para os próximos dias.', acao: botao({ texto: 'Abrir agenda', variante: 'secundario', href: '#/agenda' }) })}</div>`
    : agruparAgendamentos(hoje).map((v) => cartaoDaVisita(v, { acoes: true, tempo }))}
        </section>`}
        <div class="atalhos">
          ${atalho('#/agenda', 'agenda', 'Agenda', 'Meus próximos serviços')}
          ${atalho('#/historico', 'relogio', 'Concluídos', 'O que já concluí')}
          ${podeGerirClientes(sessao) ? atalho('#/clientes', 'clientes', 'Clientes', 'Cadastro e aparelhos') : ''}
          ${ferramentasDoUsuario(sessao).length > 0 ? atalho('#/ferramentas', 'ferramenta', 'Ferramentas', 'Ferramentas do dia a dia') : ''}
        </div>
      </div>`);
    if (silencioso) window.scrollTo(0, rolagem);
  }

  await carregar();
  // Técnico: a tela se atualiza ao voltar para o app e a cada minuto (sem piscar e sem voltar ao topo).
  if (!usuario.admin) ctx.aoAtualizar?.(() => carregar({ silencioso: true }));
  return desligar;
}

// -----------------------------------------------------------------------------
// PEDAÇOS DE TELA
// -----------------------------------------------------------------------------

/** Atalho quadrado. "contagem" > 0 mostra a bolinha vermelha. */
function atalho(href, nomeIcone, titulo, sub, contagem = 0) {
  return html`
    <a class="atalho" href="${href}">
      <span class="atalho__icone">${icone(nomeIcone, 22)}</span>
      <span class="atalho__titulo">${titulo}</span>
      <span class="atalho__sub">${sub}</span>
      ${contagem > 0 && html`<span class="bolinha" aria-label="${contagem} pendentes">${contagem > 99 ? '99+' : contagem}</span>`}
    </a>`;
}

/** Aviso inteiro clicável. */
function avisoLink(href, tom, titulo, texto) {
  return html`<a class="aviso-link" href="${href}">${aviso({ tom, titulo, texto })}</a>`;
}
