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

import { html, mostrar, aoClicar, aoEnviar, lerCampos, mostrarErrosNosCampos, limparErrosGerais, levarAte, avancarEntreCampos, escolher, comCarregando } from '../nucleo/ui.js';
import { botao, aviso, estadoVazio, campoTexto } from '../nucleo/componentes.js';
import { icone } from '../nucleo/icones.js';
import { mesVizinho } from '../dominio/agenda.js';
import { calendarioDoMes } from './calendario-comum.js';
import { formatarDiaExtenso, formatarMesAno, hojeISO } from '../dominio/datas.js';
import { mascararTelefoneDigitando, formatarTelefone } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { linhaDoEndereco } from '../dominio/endereco.js';
import {
  lerLinkDeHorarios, periodoDoHorario, validarPedidoDoCliente, mensagemDoPedido, enderecoBaseDoApp,
  validarAparelhosDoPedido, servicosDosAparelhos, textoDoAparelhoDoPedido, textoDosServicosDoAparelho, titulosDoAparelhoDoPedido, nomeSugeridoDoAparelho, MAXIMO_APARELHOS_DO_PEDIDO,
} from '../dominio/link-horarios.js';
import {
  CATALOGO_PADRAO, decodificarCatalogo, nomesDosEquipamentos, servicosDoEquipamento, ehAr, DESTAQUES_AR, EQUIPAMENTO_OUTRO, SERVICO_OUTROS, ACESSOS, ROTULO_ACESSO,
} from '../dominio/catalogo-servicos.js';
import { BTUS_COMUNS } from '../nucleo/constantes.js';
import { obterLocalizacao, buscarPorCoordenadas } from '../servicos/cep.js';
import { carregarEstilos, mostrarErroComTentar } from './servicos-comum.js';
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
  let valores = { nome: '', whatsapp: '' }; // o que a pessoa já digitou em "Seus dados" (volta ao tocar em Editar)
  // O pedido é por aparelho (Pacote 74; equipamento, BTUs, serviços e dificuldade no Pacote 75). Link antigo já com um
  // serviço definido ("Atendimento: X") não pergunta nada disso e começa direto no dia.
  const pedeAparelhos = !link.servico;
  const equipamentos = nomesDosEquipamentos(catalogo);
  const novoBloco = () => ({ equipamento: '', equipamentoOutro: '', btus: '', btusOutra: '', servicos: [], outros: '', dificuldade: '', abertoOutros: false });
  let blocos = [novoBloco()];
  const deslocamento = pedeAparelhos ? 1 : 0; // com a pergunta dos aparelhos, os passos andam um número
  let semGps = false; // o cliente disse que NÃO está no local: o botão da localização some
  let coordenadas = null; // só existe se o endereço veio do GPS e a rua e a cidade não foram mexidas depois
  let origemGps = null; // rua e cidade que o GPS trouxe (para saber se o cliente mexeu)

  const temDiaNoMes = (a, m) => link.dias.some((d) => d.iso.startsWith(`${a}-${String(m + 1).padStart(2, '0')}-`));
  const numeroDados = (modoDono ? 1 : 3) + deslocamento;

  function desenharPagina() {
    mostrar(raiz, html`
      <div class="pagina-cliente">
        ${marca(link.empresa)}
        <h1 class="pagina-cliente__titulo" id="titulo-da-tela" tabindex="-1">${modoDono ? 'Peça seu atendimento' : 'Agende seu atendimento'}</h1>
        ${link.servico && html`<p class="texto-suave pagina-cliente__sub">Atendimento: ${link.servico}</p>`}
        ${pedeAparelhos && html`
          <section class="passo cartao" id="passo-servico" aria-labelledby="passo-0"><h2 class="passo__titulo" id="passo-0"><span class="passo__numero">1</span>O que você precisa?</h2>
            <div id="area-aparelhos" class="pilha"></div>
          </section>`}
        ${!modoDono && html`
          <section class="passo cartao" id="passo-dia" aria-labelledby="passo-1"><h2 class="passo__titulo" id="passo-1"><span class="passo__numero">${1 + deslocamento}</span>Escolha o dia</h2><div id="area-calendario"></div></section>
          <section class="passo cartao" id="passo-horario" aria-labelledby="passo-2" hidden><h2 class="passo__titulo" id="passo-2"><span class="passo__numero">${2 + deslocamento}</span>Escolha o horário</h2><div id="area-horarios"></div></section>`}
        <section class="passo cartao" id="passo-dados" aria-labelledby="passo-3" ${modoDono || (dia && hora) ? '' : html`hidden`}><h2 class="passo__titulo" id="passo-3"><span class="passo__numero">${numeroDados}</span>Seus dados</h2><div id="area-dados"></div></section>
      </div>`);
    desenharAparelhos();
    if (!modoDono) { desenharCalendario(); desenharHorarios(); }
    desenharDados();
    ligarAparelhos();
  }

  const quantosMarcados = (b) => b.servicos.filter((n) => (ehAr(b.equipamento) ? !DESTAQUES_AR.includes(n) : false)).length;

  /** Passo "O que você precisa?": um bloco por aparelho (equipamento, capacidade, serviços, dificuldade) e "Tem outro aparelho?". */
  function desenharAparelhos() {
    const area = raiz.querySelector('#area-aparelhos');
    if (!area) return;
    mostrar(area, html`
      ${blocos.map((b, i) => {
    const ar = ehAr(b.equipamento);
    const outroEquip = b.equipamento === EQUIPAMENTO_OUTRO;
    const todos = b.equipamento && !outroEquip ? servicosDoEquipamento(catalogo, b.equipamento) : [];
    return html`
        <div class="bloco-aparelho" data-bloco="${i}">
          <div class="linha linha--entre">
            <h3>Aparelho ${i + 1}</h3>
            ${i > 0 && botao({ texto: 'Remover', variante: 'fantasma', pequeno: true, acao: 'remover-aparelho', dados: { bloco: i } })}
          </div>
          <div class="campo">
            <span class="campo__rotulo" id="rot-equip-${i}">Qual equipamento?</span>
            <div class="chips" role="radiogroup" aria-labelledby="rot-equip-${i}">
              ${[...equipamentos, EQUIPAMENTO_OUTRO].map((n) => html`
                <label class="chip"><input type="radio" name="equipamento-${i}" value="${n}" data-bloco="${i}" ${b.equipamento === n ? html`checked` : ''} /><span class="chip__texto">${n}</span></label>`)}
            </div>
          </div>
          ${outroEquip && campoTexto({ nome: `equipamentoOutro-${i}`, rotulo: 'Qual equipamento?', valor: b.equipamentoOutro, maximo: 40, placeholder: 'Ex.: Bebedouro' })}
          ${ar && html`
            <div class="campo">
              <span class="campo__rotulo" id="rot-btus-${i}">Capacidade em BTUs <span class="campo__opcional">(se souber)</span></span>
              <div class="chips" role="radiogroup" aria-labelledby="rot-btus-${i}">
                ${BTUS_COMUNS.map((n) => html`
                  <label class="chip"><input type="radio" name="btus-${i}" value="${n}" data-bloco="${i}" ${b.btus === String(n) ? html`checked` : ''} /><span class="chip__texto">${new Intl.NumberFormat('pt-BR').format(n)}</span></label>`)}
                <label class="chip"><input type="radio" name="btus-${i}" value="naosei" data-bloco="${i}" ${b.btus === 'naosei' ? html`checked` : ''} /><span class="chip__texto">Não sei</span></label>
                <label class="chip"><input type="radio" name="btus-${i}" value="outra" data-bloco="${i}" ${b.btus === 'outra' ? html`checked` : ''} /><span class="chip__texto">Outra capacidade</span></label>
              </div>
            </div>
            ${b.btus === 'outra' && campoTexto({ nome: `btusOutra-${i}`, rotulo: 'Capacidade em BTUs', valor: b.btusOutra, modo: 'numeric', maximo: 7, placeholder: 'Ex.: 15000' })}`}
          ${b.equipamento && html`
            <div class="campo">
              <span class="campo__rotulo" id="rot-servico-${i}">O que precisa fazer?</span>
              ${ar
    ? html`
                <div class="chips" role="group" aria-labelledby="rot-servico-${i}">
                  ${DESTAQUES_AR.map((n) => html`
                    <label class="chip"><input type="checkbox" name="servico-${i}" value="${n}" data-bloco="${i}" ${b.servicos.includes(n) ? html`checked` : ''} /><span class="chip__texto">${n}</span></label>`)}
                </div>
                <button type="button" class="recolhivel" data-acao="alternar-outros" data-bloco="${i}" aria-expanded="${b.abertoOutros ? 'true' : 'false'}">
                  <span>Outros serviços${quantosMarcados(b) > 0 ? ` · ${quantosMarcados(b)} ${quantosMarcados(b) === 1 ? 'marcado' : 'marcados'}` : ''}</span><span aria-hidden="true">${b.abertoOutros ? '▴' : '▾'}</span>
                </button>
                ${b.abertoOutros && html`<div class="marcar-lista">${todos.filter((n) => !DESTAQUES_AR.includes(n)).map((n) => marcar(i, n, b))}</div>`}`
    : html`<div class="marcar-lista" role="group" aria-labelledby="rot-servico-${i}">${(outroEquip ? [SERVICO_OUTROS] : todos).map((n) => marcar(i, n, b))}</div>`}
            </div>
            ${b.servicos.includes(SERVICO_OUTROS) && campoTexto({ nome: `outros-${i}`, rotulo: 'Conte pra gente o que precisa', valor: b.outros, maximo: 100 })}
            <div class="campo">
              <span class="campo__rotulo" id="rot-dif-${i}">${ROTULO_ACESSO} <span class="campo__opcional">(opcional)</span></span>
              <div class="chips" role="radiogroup" aria-labelledby="rot-dif-${i}">
                ${Object.entries(ACESSOS).map(([k, r]) => html`
                  <label class="chip"><input type="radio" name="dificuldade-${i}" value="${k}" data-bloco="${i}" ${b.dificuldade === k ? html`checked` : ''} /><span class="chip__texto">${r}</span></label>`)}
              </div>
            </div>`}
        </div>`;
  })}
      ${blocos.length < MAXIMO_APARELHOS_DO_PEDIDO && botao({ texto: '+ Tem outro aparelho? Toque aqui', variante: 'secundario', bloco: true, acao: 'mais-aparelho' })}
      <div data-erro-aparelhos role="alert"></div>`);
  }

  /** Uma linha marcável de serviço (caixa + nome). */
  function marcar(i, n, b) {
    return html`<label class="marcar"><input type="checkbox" name="servico-${i}" value="${n}" data-bloco="${i}" ${b.servicos.includes(n) ? html`checked` : ''} /><span class="marcar__texto">${n}</span></label>`;
  }

  function ligarAparelhos() {
    const area = raiz.querySelector('#area-aparelhos');
    area?.addEventListener('change', (e) => {
      const i = Number(e.target.dataset.bloco);
      const b = blocos[i];
      if (!b) return;
      const campo = String(e.target.name || '').split('-')[0];
      if (campo === 'equipamento') {
        b.equipamento = e.target.value;
        // o que não existe no novo equipamento sai; capacidade só vale no ar condicionado
        const validos = b.equipamento === EQUIPAMENTO_OUTRO ? [SERVICO_OUTROS] : servicosDoEquipamento(catalogo, b.equipamento);
        b.servicos = b.servicos.filter((n) => validos.includes(n));
        if (!ehAr(b.equipamento)) { b.btus = ''; b.btusOutra = ''; b.abertoOutros = false; }
      } else if (campo === 'btus') b.btus = e.target.value;
      else if (campo === 'dificuldade') b.dificuldade = e.target.value;
      else if (campo === 'servico') b.servicos = e.target.checked ? [...b.servicos, e.target.value] : b.servicos.filter((n) => n !== e.target.value);
      else return;
      desenharAparelhos();
    });
    area?.addEventListener('input', (e) => { // textos digitados: sem redesenhar
      const [campo, indice] = String(e.target.name || '').split('-');
      const b = blocos[Number(indice)];
      if (!b) return;
      if (campo === 'equipamentoOutro') b.equipamentoOutro = e.target.value;
      else if (campo === 'outros') b.outros = e.target.value;
      else if (campo === 'btusOutra') b.btusOutra = e.target.value;
    });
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
    const passo = raiz.querySelector('#passo-horario');
    passo.hidden = !dia;
    if (!dia) return;
    const horas = diasComHorario.get(dia) || [];
    const grupos = ['manha', 'tarde'].map((p) => ({ p, horas: horas.filter((h) => periodoDoHorario(h) === p) })).filter((g) => g.horas.length > 0);
    mostrar(raiz.querySelector('#area-horarios'), html`
      <p class="texto-suave">${formatarDiaExtenso(dia)}</p>
      ${grupos.map((g) => html`
        <div class="horarios-grupo">
          <div class="horarios-grupo__titulo">${ROTULOS_PERIODO[g.p]}</div>
          <div class="horarios-grade">
            ${g.horas.map((h) => html`<button type="button" class="horario-botao ${h === hora ? 'horario-botao--escolhido' : ''}" data-acao="hora" data-hora="${h}" aria-pressed="${h === hora ? 'true' : 'false'}">${h}</button>`)}
          </div>
        </div>`)}`);
  }

  function desenharDados() {
    const passo = raiz.querySelector('#passo-dados');
    passo.hidden = !(modoDono || (dia && hora));
    if (passo.hidden || raiz.querySelector('#form-pedido')) return; // o formulário é desenhado uma vez; o que a pessoa digitou fica
    const v = valores;
    mostrar(raiz.querySelector('#area-dados'), html`
      <form id="form-pedido" class="formulario" novalidate>
        <div data-erros-gerais></div>
        ${campoTexto({ nome: 'nome', rotulo: 'Seu nome', valor: v.nome, maximo: 100, autocompletar: 'name' })}
        ${campoTexto({ nome: 'whatsapp', rotulo: 'Seu WhatsApp', tipo: 'tel', modo: 'tel', placeholder: '(11) 91234-5678', autocompletar: 'tel', valor: v.whatsapp })}
        <h3 class="passo__subtitulo">Onde será o atendimento?</h3>
        <div id="area-gps"></div>
        ${campoTexto({ nome: 'rua', rotulo: 'Rua ou avenida', valor: v.rua, maximo: 120, autocompletar: 'street-address' })}
        ${campoTexto({ nome: 'numero', rotulo: 'Número', valor: v.numero, maximo: 15, placeholder: 'Se não tiver, escreva S/N' })}
        ${campoTexto({ nome: 'complemento', rotulo: 'Complemento', valor: v.complemento, opcional: true, maximo: 60, placeholder: 'Apto, bloco, casa dos fundos...' })}
        ${campoTexto({ nome: 'bairro', rotulo: 'Bairro', valor: v.bairro, maximo: 80 })}
        ${campoTexto({ nome: 'cidade', rotulo: 'Cidade', valor: v.cidade, maximo: 80, autocompletar: 'address-level2' })}
        ${campoTexto({ nome: 'uf', rotulo: 'Estado (sigla)', valor: v.uf, maximo: 2, placeholder: 'Ex.: PE' })}
        ${campoTexto({ nome: 'referencia', rotulo: 'Ponto de referência', valor: v.referencia, opcional: true, maximo: 120, placeholder: 'Ex.: portão azul, em frente à padaria' })}
        ${botao({ texto: 'Conferir o pedido', tipo: 'submit', bloco: true })}
      </form>`);
    const form = raiz.querySelector('#form-pedido');
    form.elements.whatsapp.addEventListener('input', (e) => { e.target.value = mascararTelefoneDigitando(e.target.value); });
    desenharGps();
    // Mexer na rua ou na cidade depois do GPS: o ponto do mapa deixa de valer.
    form.addEventListener('input', (e) => {
      if (!coordenadas || !origemGps) return;
      if ((e.target.name === 'rua' && e.target.value.trim() !== origemGps.rua) || (e.target.name === 'cidade' && e.target.value.trim() !== origemGps.cidade)) coordenadas = null;
    });
    avancarEntreCampos(form); // Enter vai passando de campo em campo
    aoEnviar(form, () => enviar(form));
  }

  /** Botão "Usar minha localização" (some se o cliente disser que não está no local). */
  function desenharGps() {
    const area = raiz.querySelector('#area-gps');
    if (!area) return;
    mostrar(area, semGps ? '' : html`
      ${botao({ texto: 'Usar minha localização', variante: 'secundario', iconeNome: 'local', acao: 'usar-localizacao', bloco: true })}
      <p class="campo__ajuda">Ou preencha o endereço abaixo.</p>`);
  }

  async function usarLocalizacao(el) {
    const form = raiz.querySelector('#form-pedido');
    limparErrosGerais(form);
    const resposta = await escolher({
      titulo: 'Você está no local do atendimento?',
      mensagem: 'A localização só vale se você estiver agora no lugar onde o serviço será feito.',
      opcoes: [{ id: 'sim', rotulo: 'Sim, estou aqui' }, { id: 'nao', rotulo: 'Não, vou digitar o endereço' }],
      cancelar: 'Voltar',
    });
    if (resposta === 'nao') { semGps = true; desenharGps(); form.elements.rua.focus(); return; }
    if (resposta !== 'sim') return;
    await comCarregando(el, async () => {
      try {
        const achado = await buscarPorCoordenadas(await obterLocalizacao());
        for (const [campo, valor] of Object.entries({ rua: achado.rua, numero: achado.numero, bairro: achado.bairro, cidade: achado.cidade, uf: achado.uf })) {
          if (valor) form.elements[campo].value = valor;
        }
        coordenadas = { lat: achado.lat, lng: achado.lng };
        origemGps = { rua: (achado.rua || '').trim(), cidade: (achado.cidade || '').trim() };
        mostrarErrosNosCampos(form, {});
        (form.elements.numero.value ? form.elements.complemento : form.elements.numero).focus();
        const dica = raiz.querySelector('#area-gps');
        dica.insertAdjacentHTML('beforeend', '<p class="campo__ajuda" role="status">Confira o endereço e complete o número.</p>');
      } catch (erro) {
        mostrarErrosNosCampos(form, { geral: erro?.message || 'Não consegui pegar sua localização. Preencha o endereço à mão.' });
      }
    });
  }

  /** Confere tudo e mostra "Confirme seu pedido" (resumo + autorização). Nada é enviado ainda. */
  function enviar(form) {
    limparErrosGerais(form);
    let aparelhos = [];
    if (pedeAparelhos) {
      const conferido = validarAparelhosDoPedido(blocos, catalogo);
      if (!conferido.valido) {
        mostrar(raiz.querySelector('[data-erro-aparelhos]'), html`<p class="campo__erro">${conferido.erro}</p>`);
        levarAte(raiz.querySelector(`[data-bloco="${Math.max(conferido.bloco, 0)}"]`) || raiz.querySelector('#passo-servico'));
        return;
      }
      aparelhos = conferido.dados;
    }
    const campos = lerCampos(form);
    const r = validarPedidoDoCliente({ ...campos, lat: coordenadas?.lat, lng: coordenadas?.lng });
    if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
    valores = { ...campos };
    desenharConfirmar({ aparelhos, r });
  }

  /** Quarto passo: o cliente confere o resumo e marca "Autorizo o uso dos meus dados" (Pacote 75). */
  function desenharConfirmar({ aparelhos, r }) {
    const { nome: nomeCliente, whatsapp: whatsappCliente, endereco, referencia } = r.dados;
    const autorizo = modoDono
      ? 'Autorizo o Meu Técnico a compartilhar meus dados de contato com prestadores interessados, depois que eles liberarem o contato.'
      : `Autorizo ${link.empresa} a usar meus dados para agendar o atendimento.`;
    mostrar(raiz, html`
      <div class="pagina-cliente">
        ${marca(link.empresa)}
        <h1 class="pagina-cliente__titulo" id="titulo-da-tela" tabindex="-1">Confirme seu pedido</h1>
        <section class="cartao pilha" aria-label="Seu pedido">
          ${aparelhos.length > 0 && html`
            <div class="linha linha--entre"><h2 class="resumo-pedido__titulo">Aparelhos e serviços</h2>${botao({ texto: 'Editar', variante: 'fantasma', pequeno: true, acao: 'editar', dados: { para: 'passo-servico' } })}</div>
            ${aparelhos.map((a, i) => html`<div class="resumo-pedido__linha">${icone('aparelho', 20)}<span><strong>${nomeSugeridoDoAparelho(i)} · ${titulosDoAparelhoDoPedido(a)}</strong><br>${textoDosServicosDoAparelho(a)}${a.dificuldade ? ` · Dificuldade: ${ACESSOS[a.dificuldade]}` : ''}</span></div>`)}`}
          ${!modoDono && html`
            <div class="linha linha--entre"><h2 class="resumo-pedido__titulo">Quando</h2>${botao({ texto: 'Editar', variante: 'fantasma', pequeno: true, acao: 'editar', dados: { para: 'passo-dia' } })}</div>
            <div class="resumo-pedido__linha">${icone('agenda', 20)}<span>${formatarDiaExtenso(dia)} às ${hora}</span></div>`}
          <div class="linha linha--entre"><h2 class="resumo-pedido__titulo">Seus dados</h2>${botao({ texto: 'Editar', variante: 'fantasma', pequeno: true, acao: 'editar', dados: { para: 'passo-dados' } })}</div>
          <div class="resumo-pedido__linha">${icone('clientes', 20)}<span>${nomeCliente}</span></div>
          <div class="resumo-pedido__linha">${icone('whatsapp', 20)}<span>${formatarTelefone(whatsappCliente)}</span></div>
          <div class="resumo-pedido__linha">${icone('local', 20)}<span>${linhaDoEndereco(endereco)}${referencia ? ` · Ref.: ${referencia}` : ''}</span></div>
          <label class="marcar marcar--autorizo"><input type="checkbox" id="autorizo" /><span class="marcar__texto">${autorizo}</span></label>
          ${botao({ texto: 'Enviar pedido', bloco: true, acao: 'enviar-pedido', id: 'botao-enviar-pedido', desabilitado: true })}
          <p class="campo__ajuda">Depois de enviar, você toca no botão do WhatsApp para mandar o resumo ${modoDono ? 'ao Meu Técnico' : 'à empresa'}.</p>
        </section>
      </div>`);
    window.scrollTo(0, 0);
    const caixa = raiz.querySelector('#autorizo');
    const enviarBtn = raiz.querySelector('#botao-enviar-pedido');
    caixa.addEventListener('change', () => { enviarBtn.disabled = !caixa.checked; });
    pedidoConfirmando = { aparelhos, r };
  }

  /** Grava o pedido (link curto) e mostra o botão do WhatsApp. */
  async function enviarPedido(el) {
    const { aparelhos, r } = pedidoConfirmando;
    const servicos = servicosDosAparelhos(aparelhos);
    const base = enderecoBaseDoApp(window.location.href);
    let linkApp = '';
    await comCarregando(el, async () => {
      // Link curto do pedido (guardado no banco, só o administrador lê); se não der, vai o comprido.
      linkApp = await linkDoPedidoParaEnviar(base, { origem: codigoCurto, empresaId: empresaDoLink, data: dia, hora, nome: r.dados.nome, whatsapp: r.dados.whatsapp, endereco: r.dados.endereco, referencia: r.dados.referencia, servicos, aparelhos, autorizou: true, dono: modoDono });
    });
    const mensagem = mensagemDoPedido({ empresa: link.empresa, data: dia, hora, nome: r.dados.nome, whatsapp: r.dados.whatsapp, endereco: r.dados.endereco, referencia: r.dados.referencia, servico: link.servico, servicos, aparelhos, autorizou: true, dono: modoDono, linkApp });
    desenharQuaseLa({ nome: r.dados.nome, whatsappCliente: r.dados.whatsapp, endereco: r.dados.endereco, referencia: r.dados.referencia, servicos, aparelhos, mensagem });
  }

  function desenharQuaseLa({ nome: nomeCliente, whatsappCliente, endereco, referencia, servicos = [], aparelhos = [], mensagem }) {
    mostrar(raiz, html`
      <div class="pagina-cliente">
        ${marca(link.empresa)}
        <h1 class="pagina-cliente__titulo" id="titulo-da-tela" tabindex="-1">Quase lá!</h1>
        <section class="cartao pilha pilha--pequena" aria-label="Seu pedido">
          ${!modoDono && html`<div class="resumo-pedido__linha">${icone('agenda', 20)}<span>${formatarDiaExtenso(dia)} às ${hora}</span></div>`}
          <div class="resumo-pedido__linha">${icone('clientes', 20)}<span>${nomeCliente}</span></div>
          ${whatsappCliente && html`<div class="resumo-pedido__linha">${icone('whatsapp', 20)}<span>${formatarTelefone(whatsappCliente)}</span></div>`}
          ${endereco && html`<div class="resumo-pedido__linha">${icone('local', 20)}<span>${linhaDoEndereco(endereco)}${referencia ? ` · Ref.: ${referencia}` : ''}</span></div>`}
          ${aparelhos.length > 0 ? html`
            <h2 class="resumo-pedido__titulo">Aparelhos e serviços</h2>
            ${aparelhos.map((a) => html`<div class="resumo-pedido__linha">${icone('aparelho', 20)}<span>${textoDoAparelhoDoPedido(a)}</span></div>`)}`
            : servicos.length > 0 && html`<div class="resumo-pedido__linha">${icone('ferramenta', 20)}<span>${servicos.join(', ')}</span></div>`}
        </section>
        ${aviso({ titulo: 'Falta só um toque', texto: `Toque no botão abaixo e, no WhatsApp, aperte Enviar. É assim que ${modoDono ? 'o Meu Técnico recebe' : 'o técnico recebe'} o seu pedido${modoDono ? '' : ' e confirma o horário com você'}.` })}
        ${botao({ texto: 'Enviar no WhatsApp', variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true, externo: true, href: linkWhatsapp(link.whatsapp, mensagem), id: 'enviar-pedido' })}
        ${botao({ texto: modoDono ? 'Mudar o pedido' : 'Mudar o dia ou o horário', variante: 'fantasma', bloco: true, acao: 'mudar' })}
      </div>`);
    window.scrollTo(0, 0);
  }

  let pedidoConfirmando = null;
  desenharPagina();

  const desligar = aoClicar(raiz, {
    mes: (el) => {
      const v = mesVizinho(ano, mes, Number(el.dataset.passo));
      ano = v.ano; mes = v.mes;
      desenharCalendario();
    },
    dia: (el) => {
      dia = el.dataset.iso;
      hora = '';
      desenharCalendario();
      raiz.querySelector('#passo-dados').hidden = true; // volta a aparecer quando escolher o horário
      desenharHorarios();
      levarAte(raiz.querySelector('#passo-horario'), { focar: false });
    },
    hora: (el) => {
      const primeira = !hora;
      hora = el.dataset.hora;
      desenharHorarios();
      desenharDados();
      if (primeira) levarAte(raiz.querySelector('#passo-dados'), { focar: false });
    },
    'usar-localizacao': (el) => usarLocalizacao(el),
    'mais-aparelho': () => {
      blocos.push(novoBloco());
      desenharAparelhos();
      levarAte(raiz.querySelector(`[data-bloco="${blocos.length - 1}"]`), { focar: false });
    },
    'remover-aparelho': (el) => { blocos.splice(Number(el.dataset.bloco), 1); desenharAparelhos(); },
    'alternar-outros': (el) => { const b = blocos[Number(el.dataset.bloco)]; if (b) { b.abertoOutros = !b.abertoOutros; desenharAparelhos(); } },
    editar: (el) => { desenharPagina(); levarAte(raiz.querySelector(`#${el.dataset.para}`), { focar: false }); },
    'enviar-pedido': (el) => enviarPedido(el),
    mudar: () => ctx.recarregar(),
  });
  return desligar;
}

/** Nome da empresa no alto da página (a página não tem menu). */
function marca(empresa) {
  return html`<div class="pagina-cliente__marca">${empresa || 'Agendamento'}</div>`;
}
