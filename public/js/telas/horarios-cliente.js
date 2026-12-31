// =============================================================================
// TELA PÚBLICA: o cliente escolhe dia e horário (/horarios?...) — sem login, sem menu
// =============================================================================
// É a página que o cliente abre pelo link que o administrador (ou o dono) mandou no WhatsApp. Uma tela só,
// de cima para baixo:
//   1) O que você precisa? Um bloco por aparelho (Aparelho 1, 2...): equipamento (botões do catálogo da empresa + "Outro"),
//      capacidade em BTUs (só ar condicionado), serviços do equipamento (ar: 3 em destaque + "Outros serviços" que abre ao tocar),
//      "Outros" com texto livre e dificuldade de acesso (opcional). "Tem outro aparelho?" abre outro bloco.
//   2) Escolha o dia   3) Escolha o horário   4) Seus dados (nome, WhatsApp e endereço completo; referência é opcional)
//   Link do dono (modo "dono"): só o passo 1 e os dados, sem dia nem horário.
// "Conferir o pedido" mostra "Confirme seu pedido" (resumo + autorização de uso dos dados); "Enviar pedido" leva ao
// "Quase lá": o cliente toca em enviar no WhatsApp e o pedido chega ao administrador/dono (com "abrir no app").
// A página NÃO agenda nada sozinha.
//
// Os horários vêm dentro do próprio link (dominio/link-horarios.js): nada é lido do banco, e o link não
// guarda dado nenhum de cliente. Linguagem simples, botões grandes, nunca fica sem saída.
// =============================================================================

import { html, mostrar, aoClicar, levarAte, comCarregando } from '../nucleo/ui.js';
import { botao, aviso, estadoVazio } from '../nucleo/componentes.js';
import { criarPassos, resumoBloco } from './_pedido-passos.js';
import { icone } from '../nucleo/icones.js';
import { mesVizinho } from '../dominio/agenda.js';
import { calendarioDoMes } from './calendario-comum.js';
import { formatarDiaExtenso, formatarMesAno, hojeISO } from '../dominio/datas.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { linhaDoEndereco } from '../dominio/endereco.js';
import {
  lerLinkDeHorarios, periodoDoHorario, mensagemDoPedido, enderecoBaseDoApp,
  servicosDosAparelhos, textoDoAparelhoDoPedido, textoDosServicosDoAparelho, titulosDoAparelhoDoPedido, nomeSugeridoDoAparelho,
} from '../dominio/link-horarios.js';
import { CATALOGO_PADRAO, decodificarCatalogo, ACESSOS, orcamentoDoPedido } from '../dominio/catalogo-servicos.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { carregarEstilos, mostrarErroComTentar } from './servicos-comum.js';
import { registrarPreenchedor } from '../robo/preenchimento.js';
import { interpretarFrase, ehPergunta } from '../robo/interpretar.js';
import { lerLinkCurto, linkDoPedidoParaEnviar } from '../servicos/links-curtos.js';

const ROTULOS_PERIODO = { manha: 'Manhã', tarde: 'Tarde' };

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  let { consulta } = ctx;
  await carregarEstilos();
  // Pacote 25: link curto "#/h/<código>": os horários estão guardados no banco; o resto da página é igual.
  const codigoCurto = params?.codigo || '';
  let empresaDoLink = '';
  let linkVencido = false;
  let catalogo = CATALOGO_PADRAO.map((i) => ({ nome: i.nome, servicos: [...i.servicos] })); // Pacote 75: o link curto traz o catálogo da empresa
  if (codigoCurto) {
    mostrar(raiz, html`<div class="pagina-cliente">${marca('')}<p class="texto-suave" role="status">Abrindo os horários…</p></div>`);
    let achado = null;
    try {
      achado = await lerLinkCurto(codigoCurto);
    } catch (erro) {
      if (ctx.ativo()) mostrarErroComTentar(raiz, erro, () => ctx.recarregar(), html`<div class="pagina-cliente">${marca('')}</div>`);
      return undefined;
    }
    if (!ctx.ativo()) return undefined;
    if (achado && achado.tipo === 'horarios' && !achado.vencido) {
      consulta = new URLSearchParams(achado.consulta);
      empresaDoLink = achado.empresaId;
      catalogo = decodificarCatalogo(achado.catalogo) || catalogo;
    } else {
      consulta = new URLSearchParams();
      linkVencido = true;
    }
  }
  const link = linkVencido ? { valido: false, motivo: 'vencido', empresa: '', whatsapp: '', servicos: [], dias: [] } : lerLinkDeHorarios(consulta);
  const hoje = hojeISO();

  // ---- Link com problema: explica e dá uma saída (nunca fica sem resposta) ----
  if (!link.valido || !link.whatsapp) {
    const motivo = link.valido ? 'incompleto' : link.motivo;
    const textos = {
      incompleto: ['Link incompleto', 'Este link parece estar cortado. Peça um novo link ao técnico, pelo WhatsApp.'],
      vencido: ['Este link venceu', 'Os horários mudam todos os dias, por isso cada link vale por poucos dias. Peça um novo link ao técnico.'],
      'sem-horarios': ['Não há horário livre agora', 'Os horários deste link já passaram ou foram preenchidos. Fale com o técnico para combinar outro.'],
    }[motivo];
    const falar = link.whatsapp
      ? botao({ texto: 'Falar com o técnico no WhatsApp', variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true, externo: true, href: linkWhatsapp(link.whatsapp, `Olá! Abri o link de horários da ${link.empresa}, mas ${motivo === 'vencido' ? 'ele venceu' : 'não encontrei horário livre'}. Pode me ajudar?`) })
      : '';
    mostrar(raiz, html`
      <div class="pagina-cliente">
        ${marca(link.empresa)}
        ${estadoVazio({ icone: 'alerta', titulo: textos[0], texto: textos[1], acao: falar })}
      </div>`);
    return undefined;
  }

  // ---- Estado da escolha ----
  const modoDono = link.modo === 'dono'; // Pacote 75: formulário do dono (oportunidade): sem dia e horário
  const diasComHorario = new Map(link.dias.map((d) => [d.iso, d.horas]));
  const [anoInicial, mesInicial] = (link.dias[0]?.iso || hoje).split('-').map(Number);
  let ano = anoInicial;
  let mes = mesInicial - 1;
  let dia = '';
  let hora = '';
  // O pedido é por aparelho (Pacote 74; equipamento, BTUs, serviços e dificuldade no Pacote 75). Link antigo já com um
  // serviço definido ("Atendimento: X") não pergunta nada disso e começa direto no dia.
  const pedeAparelhos = !link.servico;
  const temDiaNoMes = (a, m) => link.dias.some((d) => d.iso.startsWith(`${a}-${String(m + 1).padStart(2, '0')}-`));

  // Pacote 78: o pedido é preenchido em passos (componente _pedido-passos.js).
  const quando = modoDono ? null : {
    rotulo: 'Dia e horário',
    titulo: 'Escolha o dia e o horário',
    dica: 'Escolha o dia e o horário para continuar',
    valido: () => Boolean(dia && hora),
    corpo: () => html`<div id="area-calendario"></div><div id="area-horarios"></div>`,
    aoMontar: () => { desenharCalendario(); desenharHorarios(); },
  };
  const passos = criarPassos({
    raiz, catalogo, modoDono, pedeAparelhos, quando, temConferir: true, pedeFinalidade: !modoDono && pedeAparelhos,
    marca: `${link.empresa || 'Agendamento'} · ${modoDono ? 'Peça seu atendimento' : 'Agende seu atendimento'}`,
    desenharConferir: ({ aparelhos, r }) => desenharConfirmar({ aparelhos, r }),
    aoSair: () => desenharInicio(),
  });

  /** Depois de "Sair do pedido?": nada foi guardado; recomeça do zero. */
  function desenharInicio() {
    mostrar(raiz, html`
      <div class="pagina-cliente">
        ${marca(link.empresa)}
        <h1 class="pagina-cliente__titulo" id="titulo-da-tela" tabindex="-1">${modoDono ? 'Peça seu atendimento' : 'Agende seu atendimento'}</h1>
        <p class="texto-suave">Você saiu do pedido. Para pedir, é só recomeçar: leva poucos passos.</p>
        ${botao({ texto: 'Fazer o pedido', bloco: true, acao: 'recomecar' })}
      </div>`);
    window.scrollTo(0, 0);
  }

  function desenharCalendario() {
    const anterior = mesVizinho(ano, mes, -1);
    const proximo = mesVizinho(ano, mes, 1);
    const podeVoltar = temDiaNoMes(anterior.ano, anterior.mes);
    const podeAvancar = temDiaNoMes(proximo.ano, proximo.mes);
    mostrar(raiz.querySelector('#area-calendario'), html`
      <div class="seletor__mes">
        <button type="button" class="botao botao--secundario botao--pequeno" data-acao="mes" data-passo="-1" aria-label="Mês anterior" ${podeVoltar ? '' : html`disabled`}>‹</button>
        <strong>${formatarMesAno(ano, mes)}</strong>
        <button type="button" class="botao botao--secundario botao--pequeno" data-acao="mes" data-passo="1" aria-label="Próximo mês" ${podeAvancar ? '' : html`disabled`}>›</button>
      </div>
      ${calendarioDoMes({
    ano, mes, hoje, escolhido: dia, pontos: new Map(), acao: 'dia',
    desligado: (iso) => !diasComHorario.has(iso),
    complemento: (iso) => (diasComHorario.has(iso) ? ', com horário livre' : ', sem horário livre'),
  })}
      <p class="campo__ajuda">Os dias apagados não têm horário livre.</p>`);
  }

  function desenharHorarios() {
    const area = raiz.querySelector('#area-horarios');
    if (!area) return;
    if (!dia) { mostrar(area, ''); return; }
    const horas = diasComHorario.get(dia) || [];
    const grupos = ['manha', 'tarde'].map((p) => ({ p, horas: horas.filter((h) => periodoDoHorario(h) === p) })).filter((g) => g.horas.length > 0);
    mostrar(area, html`
      <h3 class="passo__subtitulo">Horários de ${formatarDiaExtenso(dia)}</h3>
      ${grupos.map((g) => html`
        <div class="horarios-grupo">
          <div class="horarios-grupo__titulo">${ROTULOS_PERIODO[g.p]}</div>
          <div class="horarios-grade">
            ${g.horas.map((h) => html`<button type="button" class="horario-botao ${h === hora ? 'horario-botao--escolhido' : ''}" data-acao="hora" data-hora="${h}" aria-pressed="${h === hora ? 'true' : 'false'}">${h}</button>`)}
          </div>
        </div>`)}`);
  }

  /** Quarto passo: o cliente confere o resumo e marca "Autorizo o uso dos meus dados" (Pacote 75). */
  function desenharConfirmar({ aparelhos, r }) {
    const { nome: nomeCliente, whatsapp: whatsappCliente, endereco, referencia } = r.dados;
    const orc = ehOrcamento();
    const autorizo = modoDono
      ? 'Autorizo o Meu Técnico a compartilhar meus dados de contato com prestadores interessados, depois que eles liberarem o contato.'
      : `Autorizo ${link.empresa} a usar meus dados para ${orc ? 'preparar o orçamento' : 'agendar o atendimento'}.`;
    mostrar(raiz, passos.molduraDaConferencia({
      titulo: 'Confirme seu pedido',
      corpo: html`
        ${aparelhos.map((a, i) => resumoBloco({
    titulo: `${nomeSugeridoDoAparelho(i)} · ${titulosDoAparelhoDoPedido(a)}`,
    texto: textoDosServicosDoAparelho(a),
    sub: a.dificuldade ? `Dificuldade: ${ACESSOS[a.dificuldade]}` : '',
    editar: { para: 'passo-servico', aparelho: i, rotulo: nomeSugeridoDoAparelho(i) },
  }))}
        ${!modoDono && !orc && resumoBloco({ titulo: 'Quando', texto: `${formatarDiaExtenso(dia)} às ${hora}`, editar: { para: 'passo-dia' } })}
        ${resumoBloco({
    titulo: 'Seus dados',
    texto: `${nomeCliente} · ${formatarTelefone(whatsappCliente)}`,
    sub: `${linhaDoEndereco(endereco)}${referencia ? ` · Ref.: ${referencia}` : ''}`,
    editar: { para: 'passo-dados' },
  })}
        ${!modoDono && !orc && orcamentoHtml(aparelhos)}
        <label class="marcar marcar--autorizo"><input type="checkbox" id="autorizo" /><span class="marcar__texto">${autorizo}</span></label>
        <p class="campo__ajuda">Depois de enviar, você toca no botão do WhatsApp para mandar o resumo ${modoDono ? 'ao Meu Técnico' : 'à empresa'}.</p>`,
      rodape: botao({ texto: orc ? 'Enviar pedido de orçamento' : 'Enviar pedido', bloco: true, acao: 'enviar-pedido', id: 'botao-enviar-pedido', desabilitado: true }),
    }));
    window.scrollTo(0, 0);
    const caixa = raiz.querySelector('#autorizo');
    const enviarBtn = raiz.querySelector('#botao-enviar-pedido');
    caixa.addEventListener('change', () => { enviarBtn.disabled = !caixa.checked; });
    pedidoConfirmando = { aparelhos, r };
  }

  /** Pacote 90: o cliente escolheu "Quero um orçamento" (sem dia e horário). */
  const ehOrcamento = () => !modoDono && passos.finalidade() === 'orcamento';

  /** Orçamento estimado (Pacote 80): só o cliente vê; o preço de cada serviço em cada aparelho; sem preço = "a combinar". */
  function orcamentoHtml(aparelhos) {
    const o = orcamentoDoPedido(aparelhos, catalogo);
    const valor = (centavos) => (centavos === null ? 'a combinar' : formatarReais(centavos));
    const total = !o.temPreco ? 'a combinar' : `${formatarReais(o.totalCentavos)}${o.temACombinar ? ' + a combinar' : ''}`;
    return html`
      <section class="orcamento" aria-label="Orçamento estimado">
        <h2 class="orcamento__titulo">Orçamento estimado</h2>
        ${o.linhas.map((l) => html`<div class="orcamento__linha"><span>${nomeSugeridoDoAparelho(l.aparelho)} · ${l.servico === 'Outros' ? 'Outros' : l.servico}</span><span class="orcamento__valor">${valor(l.centavos)}</span></div>`)}
        <div class="orcamento__linha orcamento__linha--total"><span>Total</span><span class="orcamento__valor">${total}</span></div>
        <p class="orcamento__aviso">Valor estimado. O técnico confirma depois de avaliar o aparelho.</p>
      </section>`;
  }

  /** Grava o pedido (link curto) e mostra o botão do WhatsApp. */
  async function enviarPedido(el) {
    const { aparelhos, r } = pedidoConfirmando;
    const servicos = servicosDosAparelhos(aparelhos);
    const base = enderecoBaseDoApp(window.location.href);
    const orc = ehOrcamento();
    let linkApp = '';
    await comCarregando(el, async () => {
      // Link curto do pedido (guardado no banco, só o administrador lê); se não der, vai o comprido.
      linkApp = await linkDoPedidoParaEnviar(base, { origem: codigoCurto, empresaId: empresaDoLink, data: orc ? '' : dia, hora: orc ? '' : hora, nome: r.dados.nome, whatsapp: r.dados.whatsapp, endereco: r.dados.endereco, referencia: r.dados.referencia, servicos, aparelhos, autorizou: true, dono: modoDono, orcamento: orc });
    });
    const mensagem = mensagemDoPedido({ empresa: link.empresa, data: orc ? '' : dia, hora: orc ? '' : hora, nome: r.dados.nome, whatsapp: r.dados.whatsapp, endereco: r.dados.endereco, referencia: r.dados.referencia, servico: link.servico, servicos, aparelhos, autorizou: true, dono: modoDono, orcamento: orc, linkApp });
    desenharQuaseLa({ orc, nome: r.dados.nome, whatsappCliente: r.dados.whatsapp, endereco: r.dados.endereco, referencia: r.dados.referencia, servicos, aparelhos, mensagem });
  }

  function desenharQuaseLa({ orc = false, nome: nomeCliente, whatsappCliente, endereco, referencia, servicos = [], aparelhos = [], mensagem }) {
    mostrar(raiz, html`
      <div class="pagina-cliente">
        ${marca(link.empresa)}
        <h1 class="pagina-cliente__titulo" id="titulo-da-tela" tabindex="-1">Quase lá!</h1>
        <section class="cartao pilha pilha--pequena" aria-label="Seu pedido">
          ${!modoDono && !orc && html`<div class="resumo-pedido__linha">${icone('agenda', 20)}<span>${formatarDiaExtenso(dia)} às ${hora}</span></div>`}
          <div class="resumo-pedido__linha">${icone('clientes', 20)}<span>${nomeCliente}</span></div>
          ${whatsappCliente && html`<div class="resumo-pedido__linha">${icone('whatsapp', 20)}<span>${formatarTelefone(whatsappCliente)}</span></div>`}
          ${endereco && html`<div class="resumo-pedido__linha">${icone('local', 20)}<span>${linhaDoEndereco(endereco)}${referencia ? ` · Ref.: ${referencia}` : ''}</span></div>`}
          ${aparelhos.length > 0 ? html`
            <h2 class="resumo-pedido__titulo">Aparelhos e serviços</h2>
            ${aparelhos.map((a) => html`<div class="resumo-pedido__linha">${icone('aparelho', 20)}<span>${textoDoAparelhoDoPedido(a)}</span></div>`)}`
            : servicos.length > 0 && html`<div class="resumo-pedido__linha">${icone('ferramenta', 20)}<span>${servicos.join(', ')}</span></div>`}
        </section>
        ${aviso({ titulo: 'Falta só um toque', texto: `Toque no botão abaixo e, no WhatsApp, aperte Enviar. É assim que ${modoDono ? 'o Meu Técnico recebe' : 'o técnico recebe'} o seu pedido${modoDono ? '' : orc ? ' e responde com o orçamento pelo WhatsApp' : ' e confirma o horário com você'}.` })}
        ${botao({ texto: 'Enviar no WhatsApp', variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true, externo: true, href: linkWhatsapp(link.whatsapp, mensagem), id: 'enviar-pedido' })}
        ${botao({ texto: modoDono || orc ? 'Mudar o pedido' : 'Mudar o dia ou o horário', variante: 'fantasma', bloco: true, acao: 'mudar' })}
      </div>`);
    window.scrollTo(0, 0);
  }

  let pedidoConfirmando = null;
  passos.iniciar();
  const desligarCampos = passos.ligar();

  // Pacote 105: o TÉCNICO BOT preenche este pedido a partir de uma frase. Só o que a frase diz com clareza; nada é enviado
  // e o técnico NUNCA é perguntado nem preenchido aqui (o cliente não sabe quem é).
  let esperandoNome = false;
  const sairDoPreenchimento = registrarPreenchedor({
    botao: '**Enviar pedido**',
    async aplicar(frase) {
      const d = interpretarFrase(frase, { hoje, catalogo });
      const palavras = String(frase).trim().split(/\s+/);
      if (esperandoNome && Object.keys(d).length === 0 && palavras.length <= 5 && /^[A-Za-zÀ-ÿ' ]+$/.test(frase.trim()) && !ehPergunta(frase)) {
        d.nome = frase.trim().split(/\s+/).map((x) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()).join(' ');
      }
      if (Object.keys(d).length === 0) return { nada: true };
      const preenchidos = [];
      const avisos = [];
      const valoresNovos = {};
      let finalidadeNova = null;
      if (d.finalidade && !modoDono && pedeAparelhos) { finalidadeNova = d.finalidade; preenchidos.push(`Pedido: ${d.finalidade === 'orcamento' ? 'orçamento' : 'agendar um serviço'}`); }
      const ap = d.aparelho;
      if (ap && pedeAparelhos) {
        preenchidos.push(`Aparelho: ${ap.equipamento}${ap.btus ? ` · ${new Intl.NumberFormat('pt-BR').format(Number(ap.btus))} BTUs` : ''}`);
        if (ap.servicos.length) preenchidos.push(`Serviço: ${ap.servicos.join(', ')}`);
      }
      const orcamentoAgora = (finalidadeNova || passos.estado().finalidade) === 'orcamento';
      if (!modoDono && !orcamentoAgora && (d.data || d.hora)) {
        if (d.data) {
          if (diasComHorario.has(d.data)) {
            if (dia !== d.data) { dia = d.data; hora = ''; }
            const [a, m] = d.data.split('-').map(Number); ano = a; mes = m - 1;
            preenchidos.push(`Dia: ${formatarDiaExtenso(d.data)}`);
          } else avisos.push(`${formatarDiaExtenso(d.data)} não tem horário livre.`);
        }
        if (d.hora) {
          if (!dia) avisos.push('Para o horário, diga também o dia.');
          else if ((diasComHorario.get(dia) || []).includes(d.hora)) { hora = d.hora; preenchidos.push(`Horário: ${d.hora}`); }
          else avisos.push(`${d.hora} não está livre em ${formatarDiaExtenso(dia)}. Livres: ${(diasComHorario.get(dia) || []).slice(0, 8).join(', ')}.`);
        }
      }
      if (d.nome) { valoresNovos.nome = d.nome; preenchidos.push(`Nome: ${d.nome}`); }
      if (d.whatsapp) { valoresNovos.whatsapp = d.whatsapp; preenchidos.push(`WhatsApp: ${formatarTelefone(d.whatsapp)}`); }
      if (d.endereco) {
        Object.assign(valoresNovos, d.endereco);
        const e = d.endereco;
        preenchidos.push(`Endereço: ${[e.rua && `${e.rua}${e.numero ? `, ${e.numero}` : ''}`, e.bairro, e.cidade, e.uf].filter(Boolean).join(' · ')}`);
      }
      passos.aplicarFala({ finalidade: finalidadeNova, aparelho: ap && pedeAparelhos ? ap : null, valores: valoresNovos });
      const { blocos: bl, valores: v, finalidade: fin } = passos.estado();
      const atual = { ...v, ...passos.valoresAtuais() };
      const faltando = [];
      if (pedeAparelhos && !modoDono && !fin) faltando.push('se é agendamento ou orçamento');
      if (pedeAparelhos && !bl[0].equipamento) faltando.push('o aparelho');
      else if (pedeAparelhos && bl[0].servicos.length === 0) faltando.push('o serviço');
      if (!modoDono && fin !== 'orcamento') { if (!dia) faltando.push('o dia'); if (dia && !hora) faltando.push('o horário'); }
      if (!atual.nome) faltando.push('seu nome');
      if (!atual.whatsapp) faltando.push('seu WhatsApp');
      if (!(atual.rua && atual.numero && atual.bairro && atual.cidade && atual.uf)) faltando.push('o endereço (rua, número, bairro, cidade e estado)');
      esperandoNome = faltando.includes('seu nome');
      return { preenchidos, faltando, avisos };
    },
  });

  const desligar = aoClicar(raiz, {
    ...passos.acoes,
    mes: (el) => {
      const v = mesVizinho(ano, mes, Number(el.dataset.passo));
      ano = v.ano; mes = v.mes;
      desenharCalendario();
    },
    dia: (el) => {
      dia = el.dataset.iso;
      hora = '';
      desenharCalendario();
      desenharHorarios();
      passos.atualizarBotao();
      levarAte(raiz.querySelector('#area-horarios'), { focar: false });
    },
    hora: (el) => {
      hora = el.dataset.hora;
      desenharHorarios();
      passos.atualizarBotao();
    },
    editar: (el) => {
      if (el.dataset.para === 'passo-servico') passos.editar('eq', Number(el.dataset.aparelho) || 0);
      else if (el.dataset.para === 'passo-dia') passos.editar('qd');
      else passos.editar('dd');
    },
    'enviar-pedido': (el) => enviarPedido(el),
    recomecar: () => ctx.recarregar(),
    mudar: () => ctx.recarregar(),
  });
  return () => { desligar(); desligarCampos(); sairDoPreenchimento(); };
}

/** Nome da empresa no alto da página (a página não tem menu). */
function marca(empresa) {
  return html`<div class="pagina-cliente__marca">${empresa || 'Agendamento'}</div>`;
}
