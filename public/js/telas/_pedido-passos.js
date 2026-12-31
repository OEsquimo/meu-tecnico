// =============================================================================
// COMPONENTE: formulário do pedido em passos (Pacote 78)
// =============================================================================
// Um passo por tela, em "folha" que ocupa a página inteira: Voltar, contador corrido ("3 de 5"), ✕ e barra de progresso;
// nos passos de aparelho aparece também "Aparelho 2" em letra pequena.
// O "Próximo" só acende com o passo completo; a linha vermelha embaixo diz o que falta.
//   Por aparelho (2 passos): 1) equipamento (+ capacidade em BTUs, só ar condicionado)  2) serviços (lista única) + dificuldade
//                            de acesso (opcional) + "+ Outro aparelho" e "Continuar".
//   Depois: [dia e horário — só quem passa `quando`], seus dados e, se `temConferir`, a conferência (desenhada por quem usa).
// É o MESMO componente na página do cliente, no "Editar pedido" do administrador e no do dono.
// Sem rascunho: ao tocar em ✕ pergunta "Sair do pedido?" e, se sair, nada fica guardado.
// =============================================================================

import { html, mostrar, aoEnviar, lerCampos, mostrarErrosNosCampos, limparErrosGerais, avancarEntreCampos, escolher, comCarregando } from '../nucleo/ui.js';
import { botao, campoTexto } from '../nucleo/componentes.js';
import { mascararTelefoneDigitando } from '../dominio/telefone.js';
import { validarAparelhosDoPedido, validarPedidoDoCliente, MAXIMO_APARELHOS_DO_PEDIDO } from '../dominio/link-horarios.js';
import {
  nomesDosEquipamentos, servicosDoEquipamento, ehAr, DESTAQUES_AR, EQUIPAMENTO_OUTRO, SERVICO_OUTROS, ACESSOS, ROTULO_ACESSO, AJUDA_ACESSO,
} from '../dominio/catalogo-servicos.js';
import { BTUS_COMUNS } from '../nucleo/constantes.js';
import { obterLocalizacao, buscarPorCoordenadas } from '../servicos/cep.js';

/** Bloco da conferência (Pacote 79): título em negrito com "Editar" à direita, texto e linha pequena, em largura inteira. */
export function resumoBloco({ titulo, texto = '', sub = '', editar = null }) {
  return html`
    <section class="resumo-bloco">
      <div class="resumo-bloco__topo">
        <h2 class="resumo-bloco__titulo">${titulo}</h2>
        ${editar && html`<button type="button" class="resumo-bloco__editar" data-acao="editar" data-para="${editar.para}" data-aparelho="${editar.aparelho ?? ''}" aria-label="Editar: ${editar.rotulo || titulo}">Editar</button>`}
      </div>
      ${texto && html`<p class="resumo-bloco__texto">${texto}</p>`}
      ${sub && html`<p class="resumo-bloco__sub">${sub}</p>`}
    </section>`;
}

export const novoBloco = () => ({ equipamento: '', equipamentoOutro: '', btus: '', btusOutra: '', servicos: [], outros: '', dificuldade: '' });

/** Cabeçalho comum de todas as telas em passos (também usado pela conferência). */
export function moldura({ topo, progresso, titulo, corpo, rodape, formulario = false, voltar = true, marca = '', aparelho = '' }) {
  const miolo = html`<div class="folha__corpo pilha">${corpo}</div><div class="folha__rodape">${rodape}</div>`;
  return html`
    <div class="folha">
      <div class="folha__topo">
        ${voltar ? botao({ texto: '‹ Voltar', variante: 'fantasma', pequeno: true, acao: 'passo-voltar' }) : html`<span></span>`}
        <span class="folha__passo">${topo}</span>
        ${botao({ texto: '✕', variante: 'fantasma', pequeno: true, acao: 'passo-fechar', rotulo: 'Sair do pedido' })}
      </div>
      <div class="folha__barra" role="progressbar" aria-valuenow="${Math.round(progresso)}" aria-valuemin="0" aria-valuemax="100"><i data-progresso="${Math.round(progresso)}"></i></div>
      ${marca && html`<p class="folha__marca">${marca}</p>`}
      ${aparelho && html`<p class="folha__aparelho">${aparelho}</p>`}
      <h1 class="folha__titulo" id="titulo-da-tela" tabindex="-1">${titulo}</h1>
      ${formulario
    ? html`<form id="form-pedido" class="folha__form" novalidate><div data-erros-gerais></div>${miolo}</form>`
    : html`<div class="folha__form">${miolo}</div>`}
    </div>`;
}

/**
 * @param {object} cfg
 * @param {Element} cfg.raiz
 * @param {Array} cfg.catalogo catálogo de equipamentos e serviços
 * @param {boolean} cfg.modoDono
 * @param {string} cfg.marca texto pequeno do alto (empresa · "Agende seu atendimento")
 * @param {boolean} cfg.pedeAparelhos false em link antigo (serviço já definido)
 * @param {boolean} [cfg.temConferir] depois de "Seus dados" vem a conferência (quem usa desenha em `desenharConferir`)
 * @param {object|null} [cfg.quando] passo "Dia e horário": { rotulo, titulo, corpo(): html, aoMontar(), valido(): boolean, dica: string }
 * @param {string} [cfg.rotuloFinal] texto do botão de "Seus dados" quando não há conferência (ex.: "Salvar pedido")
 * @param {Array} [cfg.blocos] aparelhos já preenchidos (edição)
 * @param {object} [cfg.valores] dados do cliente já preenchidos (edição)
 * @param {Function} cfg.desenharConferir ({ aparelhos, r }) => void  (ou, sem conferência, recebe o mesmo ao concluir)
 * @param {Function} cfg.aoSair () => void  (depois de confirmar "Sair do pedido?")
 */
export function criarPassos(cfg) {
  const { raiz, catalogo, modoDono, marca, pedeAparelhos, quando: quandoDoPedido = null, pedeFinalidade = false, temConferir = true, rotuloFinal = 'Próximo', mensagemSair = 'Se sair, você perde o que preencheu.' } = cfg;
  const equipamentos = nomesDosEquipamentos(catalogo);
  let blocos = cfg.blocos?.length ? cfg.blocos.map((b) => ({ ...novoBloco(), ...b, servicos: [...(b.servicos || [])] })) : [novoBloco()];
  let valores = { ...(cfg.valores || {}) };
  let coordenadas = cfg.coordenadas || null; // só vale se o endereço veio do GPS e a rua e a cidade não foram mexidas depois
  let origemGps = null;
  let semGps = false;
  // Pacote 90: primeiro passo "O que você precisa?" (agendar ou orçamento). Orçamento não tem "Dia e horário".
  let finalidade = cfg.finalidade || (pedeFinalidade ? '' : 'agendar');
  const quandoAtivo = () => (finalidade === 'orcamento' ? null : quandoDoPedido);
  const quando = new Proxy({}, { get: (_, k) => quandoDoPedido?.[k] });
  let passo = { t: pedeFinalidade && !finalidade ? 'fn' : (pedeAparelhos ? 'eq' : (quandoDoPedido ? 'qd' : 'dd')), i: 0 };
  let editando = false; // veio de "Editar" na conferência: ao terminar volta direto para ela

  // ------------------------------------------------------------------ sequência e contador
  const geral = () => [...(quandoAtivo() ? [{ t: 'qd', rotulo: quando.rotulo }] : []), { t: 'dd', rotulo: 'Seus dados' }, ...(temConferir ? [{ t: 'cf', rotulo: 'Conferir' }] : [])];
  function sequencia() {
    const lista = [];
    if (pedeAparelhos) blocos.forEach((_, i) => { lista.push({ t: 'eq', i }, { t: 'sv', i }); });
    geral().forEach((g) => lista.push({ t: g.t, i: 0 }));
    return lista;
  }
  const mesmo = (a, b) => a.t === b.t && (a.i || 0) === (b.i || 0);
  /** Contador corrido: "3 de 5". O total cresce quando o cliente adiciona outro aparelho (+2 passos). */
  function rotuloDoPasso(p) {
    if (p.t === 'fn') return '';
    const lista = sequencia();
    const k = lista.findIndex((x) => mesmo(x, p));
    return `${Math.max(k, 0) + 1} de ${lista.length}`;
  }
  /** Linha pequena sob a barra nos passos de aparelho: "Aparelho 2". */
  const aparelhoDoPasso = (p) => (p.t === 'eq' || p.t === 'sv' ? `Aparelho ${p.i + 1}` : '');
  function progresso(p) {
    if (p.t === 'fn') return 0;
    const lista = sequencia();
    const k = lista.findIndex((x) => mesmo(x, p));
    return ((Math.max(k, 0) + 1) / lista.length) * 100;
  }
  function anterior() {
    const lista = pedeFinalidade ? [{ t: 'fn', i: 0 }, ...sequencia()] : sequencia(); // o passo "O que você precisa?" não entra na contagem, mas dá para voltar a ele
    const k = lista.findIndex((x) => mesmo(x, passo));
    return k > 0 ? lista[k - 1] : null;
  }

  // ------------------------------------------------------------------ validade de cada passo
  const bloco = () => blocos[passo.i];
  const aparelhoValido = (b) => validarAparelhosDoPedido([b], catalogo).valido;
  function faltaNoEquipamento(b) {
    if (!b.equipamento) return 'Escolha o equipamento para continuar';
    if (b.equipamento === EQUIPAMENTO_OUTRO && b.equipamentoOutro.trim().length < 2) return 'Escreva qual é o equipamento';
    if (ehAr(b.equipamento) && b.btus === 'outra' && !String(b.btusOutra).trim()) return 'Escreva a capacidade em BTUs ou escolha "Não sei"';
    return '';
  }
  function faltaNosServicos(b) {
    const permitidos = b.equipamento === EQUIPAMENTO_OUTRO ? [SERVICO_OUTROS] : servicosDoEquipamento(catalogo, b.equipamento);
    const marcados = permitidos.filter((s) => b.servicos.includes(s));
    if (marcados.length === 0) return 'Escolha ao menos um serviço';
    if (marcados.includes(SERVICO_OUTROS) && !String(b.outros).trim()) return 'Conte o que precisa em "Outros"';
    return aparelhoValido(b) ? '' : 'Confira o aparelho';
  }
  function faltaNosDados(form) {
    if (!form) return 'Preencha os dados';
    const r = validarPedidoDoCliente({ ...lerCampos(form), lat: coordenadas?.lat, lng: coordenadas?.lng });
    if (r.valido) return '';
    return Object.values(r.erros).find((e) => typeof e === 'string' && e) || 'Confira os dados';
  }
  function faltaAgora() {
    if (passo.t === 'fn') return finalidade ? '' : 'Escolha uma opção para continuar';
    if (passo.t === 'eq') return faltaNoEquipamento(bloco());
    if (passo.t === 'sv') return faltaNosServicos(bloco());
    if (passo.t === 'qd') return quando.valido() ? '' : quando.dica;
    if (passo.t === 'dd') return faltaNosDados(raiz.querySelector('#form-pedido'));
    return '';
  }
  /** Acende ou apaga o botão do passo e mostra o que falta. */
  function atualizarBotao() {
    const falta = faltaAgora();
    const botaoAvancar = raiz.querySelector('[data-avancar]');
    if (botaoAvancar) botaoAvancar.disabled = Boolean(falta);
    const dica = raiz.querySelector('[data-dica]');
    if (dica) dica.textContent = falta;
  }

  // ------------------------------------------------------------------ telas
  function chips(nome, itens, marcado, i, tipo = 'radio') {
    return html`<div class="chips" role="${tipo === 'radio' ? 'radiogroup' : 'group'}">${itens.map(([valor, texto]) => html`
      <label class="chip"><input type="${tipo}" name="${nome}-${i}" value="${valor}" data-bloco="${i}" ${marcado(valor) ? html`checked` : ''} /><span class="chip__texto">${texto}</span></label>`)}</div>`;
  }

  function telaEquipamento() {
    const i = passo.i;
    const b = blocos[i];
    const ar = ehAr(b.equipamento);
    return {
      titulo: 'Qual equipamento?',
      corpo: html`
        <div id="area-aparelhos" class="pilha">
          <div class="bloco-aparelho" data-bloco="${i}">
            ${chips('equipamento', [...equipamentos, EQUIPAMENTO_OUTRO].map((n) => [n, n]), (v) => b.equipamento === v, i)}
            ${b.equipamento === EQUIPAMENTO_OUTRO && campoTexto({ nome: `equipamentoOutro-${i}`, rotulo: 'Qual equipamento?', valor: b.equipamentoOutro, maximo: 40, placeholder: 'Ex.: Bebedouro' })}
            ${ar && html`
              <div class="campo">
                <span class="campo__rotulo" id="rot-btus-${i}">Capacidade em BTUs <span class="campo__opcional">(se souber)</span></span>
                ${chips('btus', [...BTUS_COMUNS.map((n) => [String(n), new Intl.NumberFormat('pt-BR').format(n)]), ['naosei', 'Não sei'], ['outra', 'Outra capacidade']], (v) => b.btus === v, i)}
              </div>
              ${b.btus === 'outra' && campoTexto({ nome: `btusOutra-${i}`, rotulo: 'Capacidade em BTUs', valor: b.btusOutra, modo: 'numeric', maximo: 7, placeholder: 'Ex.: 15000' })}`}
          </div>
        </div>`,
      proximoTexto: 'Próximo',
    };
  }

  function telaServicos() {
    const i = passo.i;
    const b = blocos[i];
    const ar = ehAr(b.equipamento);
    const todos = b.equipamento === EQUIPAMENTO_OUTRO ? [SERVICO_OUTROS] : servicosDoEquipamento(catalogo, b.equipamento);
    const lista = ar ? [...DESTAQUES_AR.filter((n) => todos.includes(n)), ...todos.filter((n) => !DESTAQUES_AR.includes(n))] : todos;
    return {
      titulo: 'O que precisa fazer?',
      corpo: html`
        <div id="area-aparelhos" class="pilha">
          <div class="bloco-aparelho" data-bloco="${i}">
            <div class="marcar-lista" role="group">${lista.map((n) => html`<label class="marcar"><input type="checkbox" name="servico-${i}" value="${n}" data-bloco="${i}" ${b.servicos.includes(n) ? html`checked` : ''} /><span class="marcar__texto">${n}</span></label>`)}</div>
            ${b.servicos.includes(SERVICO_OUTROS) && campoTexto({ nome: `outros-${i}`, rotulo: 'Conte pra gente o que precisa', valor: b.outros, maximo: 100 })}
            <div class="campo">
              <span class="campo__rotulo" id="rot-dif-${i}">${ROTULO_ACESSO} <span class="campo__opcional">(opcional)</span></span>
              <p class="campo__ajuda">${AJUDA_ACESSO}</p>
              ${chips('dificuldade', Object.entries(ACESSOS), (v) => b.dificuldade === v, i)}
            </div>
          </div>
        </div>`,
      secundario: blocos.length < MAXIMO_APARELHOS_DO_PEDIDO ? botao({ texto: '+ Outro aparelho', variante: 'secundario', bloco: true, acao: 'mais-aparelho' }) : '',
      proximoTexto: 'Continuar',
    };
  }

  function telaFinalidade() {
    return {
      titulo: 'O que você precisa?',
      corpo: html`<div class="pilha">
        ${botao({ texto: 'Quero agendar um serviço', bloco: true, acao: 'finalidade', dados: { valor: 'agendar' } })}
        ${botao({ texto: 'Quero um orçamento', bloco: true, variante: 'secundario', acao: 'finalidade', dados: { valor: 'orcamento' } })}
      </div>`,
      semBotao: true,
    };
  }

  function telaQuando() {
    return { titulo: quando.titulo, corpo: quando.corpo(), proximoTexto: 'Próximo' };
  }

  function telaDados() {
    const v = valores;
    return {
      titulo: 'Seus dados',
      formulario: true,
      corpo: html`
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
        ${campoTexto({ nome: 'referencia', rotulo: 'Ponto de referência', valor: v.referencia, opcional: true, maximo: 120, placeholder: 'Ex.: portão azul, em frente à padaria' })}`,
      proximoTexto: temConferir ? 'Próximo' : rotuloFinal,
      enviar: true,
    };
  }

  /** Desenha o passo atual. */
  function desenhar() {
    const tela = { fn: telaFinalidade, eq: telaEquipamento, sv: telaServicos, qd: telaQuando, dd: telaDados }[passo.t]();
    const rodape = html`<p class="folha__dica" data-dica role="status"></p>
      ${passo.t === 'eq' && passo.i > 0 && botao({ texto: 'Remover este aparelho', variante: 'fantasma', bloco: true, acao: 'remover-aparelho', dados: { bloco: passo.i } })}
      ${tela.secundario || ''}
      ${tela.semBotao ? '' : tela.enviar
    ? html`<button class="botao botao--bloco" type="submit" data-avancar disabled>${tela.proximoTexto}</button>`
    : html`<button class="botao botao--bloco" type="button" data-acao="passo-avancar" data-avancar disabled>${tela.proximoTexto}</button>`}`;
    mostrar(raiz, moldura({
      topo: rotuloDoPasso(passo), progresso: progresso(passo), titulo: tela.titulo, corpo: tela.corpo, rodape, formulario: Boolean(tela.enviar),
      voltar: anterior() !== null, marca, aparelho: aparelhoDoPasso(passo),
    }));
    raiz.querySelector('.folha__barra i')?.style.setProperty('width', `${Math.round(progresso(passo))}%`);
    if (passo.t === 'qd') quando.aoMontar?.();
    if (passo.t === 'dd') montarDados();
    atualizarBotao();
    window.scrollTo(0, 0);
    raiz.querySelector('#titulo-da-tela')?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------ "Seus dados"
  function montarDados() {
    const form = raiz.querySelector('#form-pedido');
    form.elements.whatsapp.addEventListener('input', (e) => { e.target.value = mascararTelefoneDigitando(e.target.value); });
    desenharGps();
    form.addEventListener('input', (e) => {
      valores = { ...valores, ...lerCampos(form) };
      // Mexer na rua ou na cidade depois do GPS: o ponto do mapa deixa de valer.
      if (coordenadas && origemGps && ((e.target.name === 'rua' && e.target.value.trim() !== origemGps.rua) || (e.target.name === 'cidade' && e.target.value.trim() !== origemGps.cidade))) coordenadas = null;
      atualizarBotao();
    });
    avancarEntreCampos(form);
    aoEnviar(form, () => concluirDados(form));
  }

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
        valores = { ...valores, ...lerCampos(form) };
        mostrarErrosNosCampos(form, {});
        (form.elements.numero.value ? form.elements.complemento : form.elements.numero).focus();
        raiz.querySelector('#area-gps').insertAdjacentHTML('beforeend', '<p class="campo__ajuda" role="status">Confira o endereço e complete o número.</p>');
        atualizarBotao();
      } catch (erro) {
        mostrarErrosNosCampos(form, { geral: erro?.message || 'Não consegui pegar sua localização. Preencha o endereço à mão.' });
      }
    });
  }

  function concluirDados(form) {
    limparErrosGerais(form);
    const campos = lerCampos(form);
    const r = validarPedidoDoCliente({ ...campos, lat: coordenadas?.lat, lng: coordenadas?.lng });
    if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
    valores = { ...campos };
    editando = false;
    if (temConferir) { conferir(); return; }
    cfg.desenharConferir({ aparelhos: pedeAparelhos ? validarAparelhosDoPedido(blocos, catalogo).dados : [], r });
  }

  // ------------------------------------------------------------------ conferência
  /** Confere tudo e entrega à tela de conferência; se algo faltar, volta ao passo certo. */
  function conferir() {
    let aparelhos = [];
    if (pedeAparelhos) {
      const c = validarAparelhosDoPedido(blocos, catalogo);
      if (!c.valido) { editando = true; ir({ t: 'eq', i: Math.max(c.bloco, 0) }); return; }
      aparelhos = c.dados;
    }
    const r = validarPedidoDoCliente({ ...valores, lat: coordenadas?.lat, lng: coordenadas?.lng });
    if (!r.valido) { editando = true; ir({ t: 'dd', i: 0 }); return; }
    passo = { t: 'cf', i: 0 };
    cfg.desenharConferir({ aparelhos, r });
  }

  function ir(p) { passo = p; desenhar(); }

  // ------------------------------------------------------------------ Pacote 105: o robô preenche falando
  /** Primeiro passo ainda incompleto (ou null se o pedido já está completo). */
  function primeiroPassoIncompleto() {
    if (pedeFinalidade && !finalidade) return { t: 'fn', i: 0 };
    for (const p of sequencia()) {
      if (p.t === 'eq' && faltaNoEquipamento(blocos[p.i])) return p;
      if (p.t === 'sv' && faltaNosServicos(blocos[p.i])) return p;
      if (p.t === 'qd' && !quando.valido()) return p;
      if (p.t === 'dd' && !validarPedidoDoCliente({ ...valores, lat: coordenadas?.lat, lng: coordenadas?.lng }).valido) return p;
    }
    return null;
  }
  /**
   * Aplica o que o robô entendeu: { finalidade, aparelho: { equipamento, servicos, btus }, valores: {nome, whatsapp, rua...} }.
   * Só mexe no que veio; depois abre o primeiro passo que ainda falta (ou a conferência). Nada é enviado.
   */
  function aplicarFala({ finalidade: f = null, aparelho = null, valores: v = null } = {}) {
    const form = raiz.querySelector('#form-pedido');
    if (passo.t === 'dd' && form?.elements?.nome) valores = { ...valores, ...lerCampos(form) };
    if (f && pedeFinalidade) finalidade = f;
    if (aparelho?.equipamento && pedeAparelhos) {
      const b = blocos[0];
      b.equipamento = aparelho.equipamento;
      if (aparelho.servicos?.length) b.servicos = [...aparelho.servicos];
      if (aparelho.btus && ehAr(b.equipamento)) {
        if (BTUS_COMUNS.map(String).includes(aparelho.btus)) { b.btus = aparelho.btus; b.btusOutra = ''; } else { b.btus = 'outra'; b.btusOutra = aparelho.btus; }
      }
    }
    if (v) {
      const limpo = Object.fromEntries(Object.entries(v).filter(([, x]) => x));
      if (limpo.whatsapp) limpo.whatsapp = mascararTelefoneDigitando(limpo.whatsapp);
      valores = { ...valores, ...limpo };
    }
    const faltando = primeiroPassoIncompleto();
    if (!faltando) { editando = false; if (temConferir) conferir(); else ir({ t: 'dd', i: 0 }); } else ir(faltando);
    return faltando;
  }

  function avancar() {
    if (faltaAgora()) return;
    const lista = sequencia();
    const k = lista.findIndex((x) => mesmo(x, passo));
    if (passo.t === 'sv' && editando) { editando = false; conferir(); return; }
    if (passo.t === 'qd' && editando) { editando = false; conferir(); return; }
    const proximo = lista[k + 1];
    if (!proximo || proximo.t === 'cf') { conferir(); return; }
    ir(proximo);
  }

  // ------------------------------------------------------------------ eventos
  function aoMudar(e) {
    if (passo.t !== 'eq' && passo.t !== 'sv') return;
    const i = Number(e.target.dataset.bloco);
    const b = blocos[i];
    if (!b) return;
    const campo = String(e.target.name || '').split('-')[0];
    if (campo === 'equipamento') {
      b.equipamento = e.target.value;
      const validos = b.equipamento === EQUIPAMENTO_OUTRO ? [SERVICO_OUTROS] : servicosDoEquipamento(catalogo, b.equipamento);
      b.servicos = b.servicos.filter((n) => validos.includes(n));
      if (!ehAr(b.equipamento)) { b.btus = ''; b.btusOutra = ''; }
      if (b.equipamento !== EQUIPAMENTO_OUTRO && !ehAr(b.equipamento)) { ir({ t: 'sv', i }); return; } // fora o ar condicionado: tocou, avança
      desenhar();
      return;
    }
    if (campo === 'btus') b.btus = e.target.value;
    else if (campo === 'dificuldade') b.dificuldade = e.target.value;
    else if (campo === 'servico') b.servicos = e.target.checked ? [...b.servicos, e.target.value] : b.servicos.filter((n) => n !== e.target.value);
    else return;
    if (passo.t === 'eq') desenhar(); else { atualizarBotaoSoServicos(b); desenharSoOutros(b, i); }
  }
  /** Marcar/desmarcar serviço: só redesenha se "Outros" mudou (para mostrar ou esconder o texto). */
  function desenharSoOutros(b, i) {
    const tem = Boolean(raiz.querySelector(`input[name="outros-${i}"]`));
    if (tem !== b.servicos.includes(SERVICO_OUTROS)) { const y = window.scrollY; desenhar(); window.scrollTo(0, y); }
  }
  const atualizarBotaoSoServicos = () => atualizarBotao();
  function aoDigitar(e) {
    if (passo.t !== 'eq' && passo.t !== 'sv') return;
    const [campo, indice] = String(e.target.name || '').split('-');
    const b = blocos[Number(indice)];
    if (!b) return;
    if (campo === 'equipamentoOutro') b.equipamentoOutro = e.target.value;
    else if (campo === 'outros') b.outros = e.target.value;
    else if (campo === 'btusOutra') b.btusOutra = e.target.value;
    else return;
    atualizarBotao();
  }

  async function sair() {
    const resposta = await escolher({
      titulo: 'Sair do pedido?',
      mensagem: mensagemSair,
      opcoes: [{ id: 'sair', rotulo: 'Sair', perigo: true }],
      cancelar: 'Continuar preenchendo',
    });
    if (resposta === 'sair') cfg.aoSair();
  }

  const acoes = {
    'passo-avancar': () => avancar(),
    'passo-voltar': () => {
      if (passo.t === 'cf') { editando = false; ir({ t: 'dd', i: 0 }); return; }
      const a = anterior();
      editando = false;
      if (a) ir(a);
    },
    'passo-fechar': () => sair(),
    finalidade: (el) => { finalidade = el.dataset.valor; ir({ t: pedeAparelhos ? 'eq' : (quandoAtivo() ? 'qd' : 'dd'), i: 0 }); },
    'mais-aparelho': () => {
      if (faltaAgora()) return;
      blocos.push(novoBloco());
      ir({ t: 'eq', i: blocos.length - 1 });
    },
    'remover-aparelho': (el) => {
      const i = Number(el.dataset.bloco);
      blocos.splice(i, 1);
      ir({ t: 'sv', i: Math.max(i - 1, 0) });
    },
    'usar-localizacao': (el) => usarLocalizacao(el),
  };

  return {
    acoes,
    /** Liga os campos da folha (uma vez; vale para todos os passos). */
    ligar() {
      raiz.addEventListener('change', aoMudar);
      raiz.addEventListener('input', aoDigitar);
      return () => { raiz.removeEventListener('change', aoMudar); raiz.removeEventListener('input', aoDigitar); };
    },
    iniciar() { ir(passo); },
    /** "Editar" na conferência: abre o passo e, ao terminar, volta direto para a conferência. */
    editar(tipo, i = 0) { editando = true; ir({ t: tipo, i }); },
    atualizarBotao,
    /** Moldura da conferência com o contador certo. */
    molduraDaConferencia(opcoes) {
      return moldura({ topo: rotuloDoPasso({ t: 'cf', i: 0 }), progresso: 100, voltar: true, marca, ...opcoes });
    },
    aplicarFala,
    valoresAtuais: () => ({ ...valores, ...(passo.t === 'dd' && raiz.querySelector('#form-pedido')?.elements?.nome ? lerCampos(raiz.querySelector('#form-pedido')) : {}) }),
    finalidade: () => finalidade || 'agendar',
    estado: () => ({ blocos, valores, coordenadas, finalidade }),
  };
}
