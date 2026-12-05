// =============================================================================
// TELA: Folgas da equipe (Administrativa → Equipe → Folgas da equipe) — só administrador — Pacote 47
// =============================================================================
// Duas visões na mesma tela:
//   #/folgas      calendário da EQUIPE (número vermelho = quantos estão de folga no dia), "Toda a equipe" (feriado,
//                 recesso) e a lista de funcionários com "Trabalha hoje" / "De folga hoje".
//   #/folgas/:id  um funcionário: calendário com ponto vermelho nos dias de folga, "Próximas folgas" e Marcar folga.
// A Agenda NÃO mostra folgas; ela só deixa de oferecer quem está de folga na hora de agendar (dominio/folgas.js).
// =============================================================================

import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, itemLista, aviso, selo } from '../nucleo/componentes.js';
import { icone } from '../nucleo/icones.js';
import { sessao, empresaId } from '../nucleo/sessao.js';
import { tecnicosParaAtribuir } from '../servicos/equipe.js';
import { listarFolgas, criarFolga, atualizarFolga, excluirFolga } from '../servicos/folgas.js';
import { listarAgendados } from '../servicos/servicos.js';
import { expedienteDaEmpresa } from '../dominio/expediente.js';
import { mesVizinho } from '../dominio/agenda.js';
import { formatarMesAno, formatarDiaExtenso, hojeISO, deISO, somarDias } from '../dominio/datas.js';
import {
  EQUIPE, ROTULOS_DOS_TIPOS, folgaDoDia, folgasDoTecnico, folgasDaEquipe, quemFolgaNoDia, periodoEmTexto,
} from '../dominio/folgas.js';
import { calendarioDoMes } from './calendario-comum.js';
import { abrirJanelaDeFolga } from './folga-janela.js';
import { carregarEstilos, tituloSecao, mostrarErroComTentar } from './servicos-comum.js';
import { seta } from './_auxiliar-admin.js';

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  const uidDaPessoa = params.id || '';
  const voltarPara = uidDaPessoa ? '#/folgas' : '#/equipe';
  const hoje = hojeISO();
  const expediente = expedienteDaEmpresa(sessao.empresa);
  const meuUid = sessao.usuario.uid;
  let pessoas = [];
  let folgas = [];
  let [ano, mes] = [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1];
  let diaEscolhido = hoje;

  mostrar(raiz, html`${cabecalho({ titulo: 'Folgas da equipe', voltarPara })}${esqueletos(3)}`);

  async function carregar() {
    await carregarEstilos();
    const [lista, todas] = await Promise.all([
      tecnicosParaAtribuir(empresaId(), { uid: meuUid, nome: sessao.vinculo?.nome || '', atende: sessao.empresa?.adminAtende !== false }),
      listarFolgas(empresaId()),
    ]);
    folgas = todas;
    // O administrador aparece como "Você" (sem o "(eu)" da lista de técnicos).
    pessoas = lista.map((p) => ({ uid: p.uid, nome: p.uid === meuUid ? 'Você' : p.nome }));
  }

  const pessoa = () => pessoas.find((p) => p.uid === uidDaPessoa) || null;

  /** O que o calendário marca: na visão da equipe o número de quem folga; na da pessoa, a bolinha dos dias de folga. */
  function marcaDoDia(iso) {
    if (uidDaPessoa) return folgaDoDia(folgasDoTecnico(folgas, uidDaPessoa), iso, expediente) ? '' : null;
    const n = quemFolgaNoDia(pessoas, folgas, iso, expediente).pessoas.length;
    return n > 0 ? String(n) : null;
  }

  function desenharCalendario() {
    return html`
      <div class="cartao pilha pilha--pequena">
        <div class="agenda-mes">
          <button type="button" class="agenda-mes__botao" data-acao="mes-anterior" aria-label="Mês anterior">${icone('voltar', 22)}</button>
          <div class="agenda-mes__titulo" aria-live="polite">${formatarMesAno(ano, mes)}</div>
          <button type="button" class="agenda-mes__botao agenda-mes__botao--proximo" data-acao="mes-seguinte" aria-label="Próximo mês">${icone('voltar', 22)}</button>
        </div>
        ${calendarioDoMes({ ano, mes, hoje, escolhido: diaEscolhido, pontos: new Map(), acao: 'dia', passado: (iso) => iso < hoje, folga: marcaDoDia })}
        <div class="folgas-legenda" aria-hidden="true">${uidDaPessoa ? html`<span class="folgas-legenda__amostra"></span> Dia de folga` : html`<span class="folgas-legenda__numero">2</span> funcionários de folga no dia`}</div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Visão da equipe
  // ---------------------------------------------------------------------------
  function statusDeHoje(p) {
    const { pessoas: quem } = quemFolgaNoDia([p], folgas, hoje, expediente);
    return quem.length ? selo('De folga hoje', 'vermelho') : selo('Trabalha hoje', 'verde');
  }

  /** Linha de baixo do funcionário: a folga de hoje ou a próxima que vem. */
  function subDaPessoa(p) {
    const proprias = folgasDoTecnico(folgas, p.uid, true);
    const hojeF = folgaDoDia(proprias, hoje, expediente);
    if (hojeF) return `${ROTULOS_DOS_TIPOS[hojeF.tipo]} · ${periodoEmTexto(hojeF)}`;
    const futuras = proprias.filter((f) => f.tipo === 'fixa' ? (!f.ate || f.ate >= hoje) : (f.ate || f.de) >= hoje).sort((a, b) => a.de.localeCompare(b.de));
    return futuras.length ? `${ROTULOS_DOS_TIPOS[futuras[0].tipo]}: ${periodoEmTexto(futuras[0])}` : 'Sem folga marcada';
  }

  function desenharDiaDaEquipe() {
    const { equipe, pessoas: quem } = quemFolgaNoDia(pessoas, folgas, diaEscolhido, expediente);
    let corpo;
    if (equipe) {
      corpo = html`<div class="folgas-faixa pilha pilha--pequena">
        <div><div class="folgas-faixa__titulo">${ROTULOS_DOS_TIPOS[equipe.tipo]} · toda a equipe</div>
        <div class="texto-suave texto-pequeno">${periodoEmTexto(equipe)} · ninguém atende</div></div>
        ${botao({ texto: `Remover ${ROTULOS_DOS_TIPOS[equipe.tipo].toLowerCase()}`, variante: 'secundario', acao: 'remover-folga', dados: { id: equipe.id }, bloco: true })}
      </div>`;
    } else if (quem.length === 0) {
      corpo = html`<div class="folgas-faixa">Todos trabalham neste dia.</div>`;
    } else {
      corpo = html`<div class="texto-suave texto-pequeno">${quem.length} de ${pessoas.length} não trabalham</div>
        <div class="lista pilha pilha--pequena">${quem.map(({ pessoa: p, folga }) => itemLista({
    href: `#/folgas/${p.uid}`, avatarNome: p.nome, titulo: p.nome, sub: `${ROTULOS_DOS_TIPOS[folga.tipo]} · ${periodoEmTexto(folga)}`, direita: seta,
  }))}</div>`;
    }
    return html`${tituloSecao(formatarDiaExtenso(diaEscolhido))}<div id="folgas-do-dia" class="pilha pilha--pequena">${corpo}</div>`;
  }

  function desenharEquipe() {
    const feriados = folgasDaEquipe(folgas).filter((f) => (f.ate || f.de) >= hoje).sort((a, b) => a.de.localeCompare(b.de));
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Folgas da equipe', voltarPara })}
      <div class="pilha">
        ${desenharCalendario()}
        ${desenharDiaDaEquipe()}
        ${tituloSecao('Toda a equipe')}
        <div class="cartao pilha pilha--pequena">
          <p class="texto-suave texto-pequeno">Feriado ou recesso: nesse período ninguém é oferecido para agendar.</p>
          ${feriados.map((f) => html`<div class="linha linha--entre"><div><strong>${ROTULOS_DOS_TIPOS[f.tipo]}</strong><div class="texto-suave texto-pequeno">${periodoEmTexto(f)}</div></div>
            ${botao({ texto: 'Remover', variante: 'fantasma', pequeno: true, acao: 'remover-folga', dados: { id: f.id } })}</div>`)}
          ${botao({ texto: 'Marcar para toda a equipe', variante: 'secundario', iconeNome: 'calendario', acao: 'marcar-equipe', bloco: true })}
        </div>
        ${tituloSecao('Funcionários')}
        <div class="lista pilha pilha--pequena">
          ${pessoas.map((p) => itemLista({ href: `#/folgas/${p.uid}`, avatarNome: p.nome, titulo: p.nome, sub: subDaPessoa(p), direita: html`${statusDeHoje(p)}${seta}` }))}
        </div>
      </div>`);
  }

  // ---------------------------------------------------------------------------
  // Visão de um funcionário
  // ---------------------------------------------------------------------------
  function desenharDiaDaPessoa(p) {
    const proprias = folgasDoTecnico(folgas, p.uid, true);
    const equipe = folgaDoDia(folgasDaEquipe(folgas), diaEscolhido, expediente);
    const f = folgaDoDia(proprias, diaEscolhido, expediente);
    let corpo;
    if (f && f.tipo === 'fixa') {
      corpo = html`<div class="folgas-faixa pilha pilha--pequena">
        <div><div class="folgas-faixa__titulo">${p.nome === 'Você' ? 'Você está' : `${p.nome} está`} de folga</div><div class="texto-suave texto-pequeno">${periodoEmTexto(f)}</div></div>
        ${diaEscolhido >= hoje ? botao({ texto: 'Trabalhar só neste dia', variante: 'secundario', acao: 'folga-excecao', dados: { id: f.id }, bloco: true }) : ''}
        ${botao({ texto: 'Remover folga fixa', variante: 'secundario', acao: 'remover-folga', dados: { id: f.id }, bloco: true })}
      </div>`;
    } else if (f) {
      corpo = html`<div class="folgas-faixa pilha pilha--pequena">
        <div><div class="folgas-faixa__titulo">${p.nome === 'Você' ? 'Você está' : `${p.nome} está`} de folga</div><div class="texto-suave texto-pequeno">${ROTULOS_DOS_TIPOS[f.tipo]} · ${periodoEmTexto(f)}</div></div>
        ${botao({ texto: 'Remover esta folga', variante: 'secundario', acao: 'remover-folga', dados: { id: f.id }, bloco: true })}
      </div>`;
    } else if (equipe) {
      corpo = html`<div class="folgas-faixa">${ROTULOS_DOS_TIPOS[equipe.tipo]} · toda a equipe (${periodoEmTexto(equipe)}). Para tirar, use "Toda a equipe" na tela anterior.</div>`;
    } else {
      corpo = html`<div class="folgas-faixa">${p.nome === 'Você' ? 'Você trabalha' : `${p.nome} trabalha`} neste dia.</div>`;
    }
    return html`${tituloSecao(formatarDiaExtenso(diaEscolhido))}<div id="folgas-do-dia" class="pilha pilha--pequena">${corpo}</div>`;
  }

  function desenharPessoa() {
    const p = pessoa();
    if (!p) { mostrar(raiz, html`${cabecalho({ titulo: 'Folgas da equipe', voltarPara })}${aviso({ texto: 'Funcionário não encontrado ou sem acesso ativo.' })}`); return; }
    const proprias = folgasDoTecnico(folgas, p.uid, true)
      .filter((f) => (f.tipo === 'fixa' ? (!f.ate || f.ate >= hoje) : (f.ate || f.de) >= hoje))
      .sort((a, b) => a.de.localeCompare(b.de));
    const hojeF = folgaDoDia(folgasDoTecnico(folgas, p.uid), hoje, expediente);
    mostrar(raiz, html`
      ${cabecalho({ titulo: p.nome, subtitulo: hojeF ? `De folga hoje · ${periodoEmTexto(hojeF)}` : 'Trabalha hoje', voltarPara })}
      <div class="pilha">
        ${desenharCalendario()}
        ${desenharDiaDaPessoa(p)}
        ${tituloSecao('Próximas folgas')}
        <div class="cartao pilha pilha--pequena">
          ${proprias.length === 0 ? html`<p class="texto-suave">Nenhuma folga marcada.</p>` : proprias.map((f) => html`<div class="linha linha--entre"><div><strong>${ROTULOS_DOS_TIPOS[f.tipo]}</strong><div class="texto-suave texto-pequeno">${periodoEmTexto(f)}</div></div>
            ${botao({ texto: 'Remover', variante: 'fantasma', pequeno: true, acao: 'remover-folga', dados: { id: f.id } })}</div>`)}
        </div>
        ${botao({ texto: 'Marcar folga', iconeNome: 'calendario', acao: 'marcar-folga', bloco: true, id: 'botao-marcar-folga' })}
      </div>`);
  }

  const desenhar = () => (uidDaPessoa ? desenharPessoa() : desenharEquipe());

  // ---------------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------------
  async function marcar(alvo) {
    const resposta = await abrirJanelaDeFolga({
      pessoa: alvo, data: diaEscolhido < hoje ? hoje : diaEscolhido, hoje, expediente,
      buscarAgendados: (de, ate) => listarAgendados({
        empresaId: empresaId(), de: deISO(de), ate: deISO(somarDias(ate, 1)), tecnicoUid: alvo.uid === EQUIPE ? undefined : alvo.uid, limite: 500,
      }),
    });
    if (!resposta || !ctx.ativo()) return;
    try {
      await criarFolga(empresaId(), resposta.dados);
      toast('Folga salva.', 'sucesso');
    } catch (erro) { mostrarErro(erro); }
    await recarregar();
  }

  async function recarregar() {
    try { await carregar(); } catch (erro) { mostrarErro(erro); }
    if (ctx.ativo()) desenhar();
  }

  const achar = (id) => folgas.find((f) => f.id === id);

  const desligar = aoClicar(raiz, {
    'mes-anterior': () => { ({ ano, mes } = mesVizinho(ano, mes, -1)); desenhar(); },
    'mes-seguinte': () => { ({ ano, mes } = mesVizinho(ano, mes, 1)); desenhar(); },
    dia: (el) => { diaEscolhido = el.dataset.dia; desenhar(); },
    'marcar-folga': () => { const p = pessoa(); if (p) marcar(p); },
    'marcar-equipe': () => marcar({ uid: EQUIPE, nome: 'Toda a equipe' }),
    'remover-folga': async (el) => {
      const f = achar(el.dataset.id);
      if (!f) return;
      const titulo = f.tipo === 'fixa' ? 'Remover a folga fixa?' : `Remover ${ROTULOS_DOS_TIPOS[f.tipo].toLowerCase()}?`;
      if (!await confirmar({ titulo, mensagem: `${periodoEmTexto(f)}. ${f.tecnicoUid === EQUIPE ? 'A equipe' : 'O funcionário'} volta a ser oferecido nesses dias.`, confirmar: 'Remover', cancelar: 'Voltar', perigo: true })) return;
      await comCarregando(el, async () => {
        try { await excluirFolga(empresaId(), f.id); toast('Folga removida.', 'sucesso'); } catch (erro) { mostrarErro(erro); return; }
        await recarregar();
      });
    },
    'folga-excecao': async (el) => {
      const f = achar(el.dataset.id);
      if (!f || f.tipo !== 'fixa') return;
      await comCarregando(el, async () => {
        try {
          await atualizarFolga(empresaId(), f.id, { excecoes: [...new Set([...(f.excecoes || []), diaEscolhido])].sort() });
          toast('Neste dia ele trabalha. A folga fixa continua nos outros dias.', 'sucesso');
        } catch (erro) { mostrarErro(erro); return; }
        await recarregar();
      });
    },
  });

  try {
    await carregar();
    if (!ctx.ativo()) { desligar(); return undefined; }
    desenhar();
  } catch (erro) {
    if (ctx.ativo()) mostrarErroComTentar(raiz, erro, ctx.recarregar, cabecalho({ titulo: 'Folgas da equipe', voltarPara }));
  }
  return desligar;
}
