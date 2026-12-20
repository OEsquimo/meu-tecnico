// =============================================================================
// TELA: Painel do dono — Nova oportunidade (#/dono/oportunidades/nova) — Pacotes 54 e 57
// =============================================================================
// Passo 1: equipamento (um só), serviços (ar condicionado) ou descrição (outros equipamentos), acesso (opcional), tipo de
//          atendimento, aparelhos e descrição.
// Passo 2: cliente e local, com a autorização do cliente (obrigatória).
// Passo 3: taxa, vagas, prazo e quem recebe — só aparecem prestadores Ligados que fazem os serviços do passo 1,
//          todos desmarcados. Ao criar, abre a oportunidade (onde o dono prepara e confere as mensagens de WhatsApp).
// =============================================================================
import { html, mostrar, aoClicar, aoEnviar, lerCampos, mostrarErrosNosCampos, limparErrosGerais, comCarregando } from '../nucleo/ui.js';
import { minutosDaReserva } from '../dominio/reservas.js';
import { cabecalho, campoTexto, campoTextoLongo, campoSelecao, campoPilulas, interruptor, botao, aviso, esqueletos } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { campoListaComBusca, ligarListaComBusca } from './_lista-com-busca.js';
import { listarPrestadores } from '../servicos/prestadores.js';
import { recebeIndicacoes } from '../dominio/prestadores.js';
import { lerRegras } from '../servicos/planos.js';
import { criarOportunidade } from '../servicos/oportunidades.js';
import {
  servicosDisponiveis, prestadoresDosServicos, EQUIPAMENTO_AR, EQUIPAMENTO_OUTRO, ACESSOS, ROTULO_ACESSO, validarPassoServicos, validarPassoCliente, validarPassoEnvio, montarOportunidade, mensagemParcial,
  dadosPix, localDaOportunidade, TIPOS_ATENDIMENTO, PRAZOS_EXPIRACAO, EXPIRACAO_PADRAO_HORAS, MAXIMO_SERVICO, MAXIMO_BAIRRO, MAXIMO_RESUMO,
  MAXIMO_RUA, MAXIMO_NUMERO, MAXIMO_COMPLEMENTO, MAXIMO_REFERENCIA, MAXIMO_OBSERVACOES, MAXIMO_NOME_CLIENTE, MAXIMO_VAGAS, MAXIMO_APARELHOS,
} from '../dominio/oportunidades.js';
import { formatarReais, centavosParaCampo } from '../dominio/dinheiro.js';
import { mascararTelefoneDigitando } from '../dominio/telefone.js';
import { camposDeLocal, ligarLocal, lerLocalDoFormulario } from './_local-mapa.js';
import { textoDoLocal, arredondarKm } from '../dominio/local.js';
import { traduzirErro } from '../nucleo/erros.js';
import { catalogoPadraoDoApp, gravarCatalogoPadrao } from '../servicos/catalogo.js';
import { nomesDosEquipamentos, paraOCliente, AJUDA_ACESSO } from '../dominio/catalogo-servicos.js';
import { lerPedidoDaConsulta } from '../dominio/link-horarios.js';
import { gruposPorEquipamento, fichaDoPedido, catalogoComServicosDoPedido } from '../dominio/pedido-aparelhos.js';
import { MUNICIPIOS } from '../dados/municipios.js';

const FICHA_VAZIA = {
  equipamento: EQUIPAMENTO_AR, equipamentoOutro: '', acesso: '', servicos: [], tipoAtendimento: 'residencial', aparelhos: '1', descricao: '',
  clienteNome: '', clienteWhatsapp: '', estado: '', cidade: '', lat: '', lng: '', bairro: '', rua: '', numero: '', complemento: '', referencia: '', observacoes: '', consentimento: false,
  valor: '', vagas: '1', expiraHoras: String(EXPIRACAO_PADRAO_HORAS),
};

export default async function montar(ctx) {
  const { raiz, ir } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Nova oportunidade', voltarPara: '#/dono/oportunidades' })}${esqueletos(3)}`);
  let prestadores; let regras; let catalogo;
  
  try { [prestadores, regras, catalogo] = await Promise.all([listarPrestadores(), lerRegras().catch(() => null), catalogoPadraoDoApp()]); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  const opcoesDeServico = () => servicosDisponiveis(ficha.equipamento, catalogo);
  const haPrestadorLigado = prestadores.some((p) => recebeIndicacoes(p));
  const pix = dadosPix(regras);
  let ficha = { ...FICHA_VAZIA, valor: regras?.taxaPadraoCentavos ? centavosParaCampo(regras.taxaPadraoCentavos) : '' };
  let destinatarios = [];

  // Pacote 75: pedido que o cliente mandou pelo formulário do dono. A oportunidade é de UM equipamento: se o pedido tem
  // mais de um, abre o primeiro e mostra o link do próximo (?eq=1). Tudo vem preenchido para o dono conferir.
  const pedido = lerPedidoDaConsulta(ctx.consulta);
  const gruposDoPedido = pedido?.dono && pedido.aparelhos ? gruposPorEquipamento(pedido.aparelhos) : [];
  const grupoAtual = Math.min(Math.max(Number(ctx.consulta.get('eq')) || 0, 0), Math.max(gruposDoPedido.length - 1, 0));
  const semAcentoMin = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (gruposDoPedido.length > 0) {
    const acharMunicipio = (uf, cidade) => {
      const m = MUNICIPIOS[uf]?.find((x) => semAcentoMin(x[0]) === semAcentoMin(cidade));
      return m ? { nome: m[0], lat: m[1], lng: m[2] } : null;
    };
    // Pacote 77: serviço pedido que não está na lista do equipamento entra sozinho no catálogo padrão (o dono edita depois).
    const novo = catalogoComServicosDoPedido(catalogo, gruposDoPedido[grupoAtual]);
    if (novo.adicionados.length > 0) {
      try { await gravarCatalogoPadrao(novo.catalogo); catalogo = novo.catalogo; } catch { /* sem permissão: segue na descrição */ }
    }
    ficha = { ...ficha, ...fichaDoPedido(pedido, gruposDoPedido[grupoAtual], catalogo, acharMunicipio) };
  }
  /** Endereço da mesma tela para o outro equipamento do pedido. */
  const enderecoDoGrupo = (i) => {
    const q = new URLSearchParams([...ctx.consulta.entries()].filter(([k]) => k !== 'eq'));
    q.set('eq', String(i));
    return `#/dono/oportunidades/nova?${q.toString()}`;
  };

  // ---------------------------------------------------------------- passo 1: equipamento e serviços
  const ehAr = () => ficha.equipamento === EQUIPAMENTO_AR;
  const nomeEquip = () => (ficha.equipamento === EQUIPAMENTO_OUTRO ? ficha.equipamentoOutro.trim() : ficha.equipamento);
  /** Para achar quem faz: os serviços de ar condicionado ou, nos outros equipamentos, o próprio equipamento (o prestador marca só ele). */
  const pedidos = () => {
    return nomeEquip().length >= 2 ? [nomeEquip()] : [];
  };
  const quemFaz = () => prestadoresDosServicos(prestadores, { servicos: pedidos(), equipamento: ehAr() ? EQUIPAMENTO_AR : 'outro', tipoAtendimento: ficha.tipoAtendimento });
  const textoQuem = () => { const quem = quemFaz(); return quem.length === 1 ? '1 prestador faz' : `${quem.length} prestadores fazem`; };

  function passo1() {
    const ar = ehAr();
    const quem = quemFaz();
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Nova oportunidade', voltarPara: '#/dono/oportunidades' })}
      <form id="form-op" class="formulario" novalidate>
        <p class="texto-suave">Passo 1 de 3 · Serviços</p>
        ${gruposDoPedido.length > 0 && aviso({ tom: 'verde', titulo: 'Pedido do cliente', texto: html`${pedido.nome || 'Cliente'} pediu ${gruposDoPedido.length === 1 ? 'um equipamento' : `${gruposDoPedido.length} equipamentos`}. Confira os campos, que já vieram preenchidos.${gruposDoPedido.length > 1 ? html` Esta oportunidade é de ${gruposDoPedido[grupoAtual].equipamento}. Para os outros equipamentos: ${gruposDoPedido.map((g, i) => (i === grupoAtual ? '' : html`<a href="${enderecoDoGrupo(i)}">${g.equipamento}</a> `))}` : ''}` })}
        ${gruposDoPedido.length > 0 && botao({ texto: 'Editar pedido', variante: 'secundario', bloco: true, acao: 'editar-pedido' })}
        <div data-erros-gerais></div>
        ${campoPilulas({ nome: 'equipamento', rotulo: 'Equipamento', opcoes: [...nomesDosEquipamentos(paraOCliente(catalogo)), EQUIPAMENTO_OUTRO].map((e) => ({ valor: e, rotulo: e })), valor: ficha.equipamento })}
        ${ficha.equipamento === EQUIPAMENTO_OUTRO && campoTexto({ nome: 'equipamentoOutro', rotulo: 'Qual equipamento?', valor: ficha.equipamentoOutro, maximo: MAXIMO_SERVICO, autocompletar: 'off' })}
        <div class="campo" data-campo="servicos">
          ${ficha.servicos.length > 0 && html`<div class="chips" data-servicos-escolhidos>${ficha.servicos.map((s) => html`<button type="button" class="chip chip--marcado" data-acao="tirar-servico" data-servico="${s}" aria-label="Tirar ${s}">${s} ✕</button>`)}</div>`}
          ${campoListaComBusca({ nome: 'servico', rotulo: 'Serviços pedidos', valor: '', vazio: '+ Adicionar serviço' })}
          ${!haPrestadorLigado && aviso({ tom: 'amarelo', titulo: 'Nenhum prestador Ligado', texto: 'Ligue ou cadastre um prestador primeiro.' })}
        </div>
        ${pedidos().length > 0 && (quem.length > 0
          ? html`<p class="texto-suave" data-quantos>${textoQuem()} este equipamento.</p>`
          : aviso({ tom: 'amarelo', texto: 'Nenhum prestador Ligado faz este equipamento.' }))}
        <p class="campo__ajuda">${AJUDA_ACESSO}</p>
        ${campoPilulas({ nome: 'acesso', rotulo: `${ROTULO_ACESSO} (opcional)`, opcoes: Object.entries(ACESSOS).map(([valor, rotulo]) => ({ valor, rotulo })), valor: ficha.acesso })}
        ${campoPilulas({ nome: 'tipoAtendimento', rotulo: 'Tipo de atendimento', opcoes: Object.entries(TIPOS_ATENDIMENTO).map(([valor, rotulo]) => ({ valor, rotulo })), valor: ficha.tipoAtendimento })}
        ${campoTexto({ nome: 'aparelhos', rotulo: 'Quantidade de aparelhos', tipo: 'number', modo: 'numeric', valor: ficha.aparelhos, minimo: 1, maximo: MAXIMO_APARELHOS })}
        ${campoTextoLongo({ nome: 'descricao', rotulo: 'Descrição do serviço', opcional: true, valor: ficha.descricao, maximo: MAXIMO_RESUMO, linhas: 3, placeholder: 'Sem dados pessoais do cliente.' })}
        ${botao({ texto: 'Continuar', tipo: 'submit', bloco: true })}
      </form>`);
    const form = raiz.querySelector('#form-op');
    const guardar = () => {
      const c = lerCampos(form);
      ficha = { ...ficha, equipamento: c.equipamento || ficha.equipamento, equipamentoOutro: c.equipamentoOutro ?? ficha.equipamentoOutro, acesso: c.acesso || '',
        tipoAtendimento: c.tipoAtendimento || ficha.tipoAtendimento, aparelhos: c.aparelhos ?? ficha.aparelhos, descricao: c.descricao ?? ficha.descricao };
    };
    // um equipamento por vez: trocar refaz o formulário (ar condicionado mostra os serviços; os outros pedem a descrição)
    form.querySelectorAll('input[name=equipamento]').forEach((i) => i.addEventListener('change', () => { guardar(); ficha = { ...ficha, servicos: [] }; passo1(); }));
    // acesso é opcional: tocar de novo no botão marcado desmarca
    form.querySelectorAll('input[name=acesso]').forEach((i) => {
      i.addEventListener('pointerdown', () => { i.dataset.estava = i.checked ? '1' : ''; });
      i.addEventListener('click', () => { if (i.dataset.estava === '1') i.checked = false; i.dataset.estava = ''; });
    });
    aoClicar(raiz, { 'editar-pedido': () => ctx.ir(`/dono/oportunidades/pedido-editar?${ctx.consulta.toString()}`) });
    ligarListaComBusca(form, 'servico', {
      opcoes: () => opcoesDeServico().filter((s) => !ficha.servicos.includes(s)), titulo: `Serviço pedido · ${ar ? 'Ar condicionado' : nomeEquip() || 'Equipamento'}`, vazio: '+ Adicionar serviço', maximo: MAXIMO_SERVICO,
      outro: 'Outro serviço (digitar)', livre: ficha.equipamento === EQUIPAMENTO_OUTRO,
      aoEscolher: (s) => { guardar(); if (!ficha.servicos.includes(s)) ficha = { ...ficha, servicos: [...ficha.servicos, s] }; passo1(); },
    });
    aoClicar(form, { 'tirar-servico': (el) => { guardar(); ficha = { ...ficha, servicos: ficha.servicos.filter((s) => s !== el.dataset.servico) }; passo1(); } });
    aoEnviar(form, async () => {
      limparErrosGerais(form); guardar();
      const r = validarPassoServicos(ficha, catalogo);
      if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
      if (prestadoresDosServicos(prestadores, { servicos: pedidos(), equipamento: ehAr() ? EQUIPAMENTO_AR : 'outro', tipoAtendimento: ficha.tipoAtendimento }).length === 0) { mostrarErrosNosCampos(form, { equipamento: 'Nenhum prestador Ligado faz este equipamento neste tipo de atendimento.' }); return; }
      ficha = { ...ficha, servicos: r.dados.servicos };
      passo2();
    });
  }

  // ---------------------------------------------------------------- passo 2: cliente e local
  function passo2() {
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Cliente e local', voltarPara: '#/dono/oportunidades/nova' })}
      <form id="form-op" class="formulario" novalidate>
        <p class="texto-suave">Passo 2 de 3 · Cliente e local</p>
        <div data-erros-gerais></div>
        ${campoTexto({ nome: 'clienteNome', rotulo: 'Nome do cliente', valor: ficha.clienteNome, maximo: MAXIMO_NOME_CLIENTE, autocompletar: 'off' })}
        ${campoTexto({ nome: 'clienteWhatsapp', rotulo: 'WhatsApp do cliente', tipo: 'tel', modo: 'tel', valor: ficha.clienteWhatsapp, placeholder: '(11) 91234-5678', ajuda: 'O prestador só recebe o número completo depois do Pix confirmado.' })}
        ${camposDeLocal({ valor: { estado: ficha.estado, cidade: ficha.cidade, lat: ficha.lat, lng: ficha.lng }, rotuloCidade: 'Cidade do cliente' })}
        ${campoTexto({ nome: 'bairro', rotulo: 'Bairro', valor: ficha.bairro, maximo: MAXIMO_BAIRRO, autocompletar: 'off' })}
        ${campoTexto({ nome: 'rua', rotulo: 'Rua ou avenida', valor: ficha.rua, maximo: MAXIMO_RUA, autocompletar: 'off' })}
        <div class="linha-campos">
          ${campoTexto({ nome: 'numero', rotulo: 'Número', valor: ficha.numero, maximo: MAXIMO_NUMERO, autocompletar: 'off' })}
          ${campoTexto({ nome: 'complemento', rotulo: 'Complemento', opcional: true, valor: ficha.complemento, maximo: MAXIMO_COMPLEMENTO, autocompletar: 'off' })}
        </div>
        ${campoTexto({ nome: 'referencia', rotulo: 'Ponto de referência', opcional: true, valor: ficha.referencia, maximo: MAXIMO_REFERENCIA, autocompletar: 'off' })}
        ${campoTextoLongo({ nome: 'observacoes', rotulo: 'Observações', opcional: true, valor: ficha.observacoes, maximo: MAXIMO_OBSERVACOES, linhas: 2 })}
        <div data-campo="consentimento">${interruptor({ nome: 'consentimento', titulo: 'O cliente autorizou compartilhar o contato e o endereço com prestadores', descricao: 'Obrigatório.', marcado: ficha.consentimento === true })}</div>
        ${botao({ texto: 'Continuar', tipo: 'submit', bloco: true })}
        ${botao({ texto: 'Voltar e editar', variante: 'secundario', acao: 'voltar-ao-passo-1', bloco: true })}
      </form>`);
    const form = raiz.querySelector('#form-op');
    const guardar = () => { const c = lerCampos(form); ficha = { ...ficha, ...c, ...lerLocalDoFormulario(form), consentimento: c.consentimento === true || c.consentimento === 'on' }; };
    ligarLocal(form);
    form.elements.clienteWhatsapp.addEventListener('input', (e) => { e.target.value = mascararTelefoneDigitando(e.target.value); });
    aoClicar(raiz, { 'voltar-ao-passo-1': () => { guardar(); passo1(); } });
    aoEnviar(form, async () => {
      limparErrosGerais(form); guardar();
      const r = validarPassoCliente(ficha);
      if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
      passo3();
    });
  }

  // ---------------------------------------------------------------- passo 3: taxa, vagas, prazo e quem recebe
  function passo3() {
    const itens = prestadoresDosServicos(prestadores, { servicos: pedidos(), equipamento: ehAr() ? EQUIPAMENTO_AR : 'outro', ponto: { lat: Number(ficha.lat), lng: Number(ficha.lng) }, tipoAtendimento: ficha.tipoAtendimento });
    const cli = validarPassoCliente(ficha);
    const base = location.origin + location.pathname;
    const previa = (valor) => {
      const p1 = validarPassoServicos(ficha, catalogo); const p3 = validarPassoEnvio({ valor, vagas: ficha.vagas, expiraHoras: ficha.expiraHoras, destinatarios: ['x'] });
      const o = { servico: p1.dados.servicos.join(' + '), servicos: p1.dados.servicos, equipamento: p1.dados.equipamento, acesso: p1.dados.acesso, tipoAtendimento: p1.dados.tipoAtendimento, aparelhos: p1.dados.aparelhos, resumo: p1.dados.resumo, estado: cli.dados.estado, cidade: cli.dados.cidade, bairro: cli.dados.bairro, valorCentavos: p3.dados.valorCentavos };
      return mensagemParcial({ prestadorNome: 'NOME DO PRESTADOR', oportunidade: o, clienteNome: cli.contato.nome, clienteWhatsapp: cli.contato.whatsapp, pix, minutos: minutosDaReserva(regras), link: `${base}#/o/CÓDIGO` });
    };
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Quem recebe?', voltarPara: '#/dono/oportunidades/nova' })}
      <form id="form-dest" class="formulario" novalidate>
        <p class="texto-suave">Passo 3 de 3 · Taxa e prestadores</p>
        <div data-erros-gerais></div>
        <section class="cartao pilha pilha--pequena">
          <strong>${nomeEquip()} · ${ficha.servicos.join(' + ')}</strong>
          <span class="texto-suave">${localDaOportunidade(cli.dados)}</span>
        </section>
        ${campoTexto({ nome: 'valor', rotulo: 'Taxa de indicação (R$)', valor: ficha.valor, modo: 'decimal', placeholder: '40,00', ajuda: regras?.taxaPadraoCentavos ? 'Já vem a taxa padrão. Mude se precisar.' : 'O prestador paga este valor para receber o contato do cliente.' })}
        <div class="linha-campos">
          ${campoSelecao({ nome: 'vagas', rotulo: 'Vagas', opcoes: Array.from({ length: MAXIMO_VAGAS }, (_, i) => ({ valor: i + 1, rotulo: String(i + 1) })), valor: ficha.vagas, ajuda: '1 = exclusivo.' })}
          ${campoSelecao({ nome: 'expiraHoras', rotulo: 'Expira em', opcoes: PRAZOS_EXPIRACAO.map((p) => ({ valor: p.horas, rotulo: p.rotulo })), valor: ficha.expiraHoras })}
        </div>
        ${!pix.chave && aviso({ tom: 'amarelo', titulo: 'Chave Pix não configurada', texto: html`A mensagem sai sem o Pix. Configure em <a href="#/dono/planos">Planos e regras</a>.` })}
        <div class="campo" data-campo="destinatarios">
          <div class="linha linha--entre"><span class="campo__rotulo">Quem recebe</span>${itens.length > 1 ? botao({ texto: itens.every((i) => destinatarios.includes(i.prestador.id)) ? 'Desmarcar todos' : 'Marcar todos', variante: 'secundario', acao: 'marcar-todos' }) : ''}</div>
          ${itens.length === 0 && aviso({ tom: 'amarelo', titulo: 'Ninguém atende esta cidade', texto: 'Nenhum prestador Ligado tem esta cidade no raio. Volte e escolha outra cidade.' })}
          <div class="pilha">${itens.map((i) => html`
            <label class="cartao linha linha--entre">
              <span class="pilha pilha--pequena">
                <strong>${i.prestador.nome}</strong>
                <span class="texto-pequeno texto-suave">${i.fazTodos ? 'Faz os serviços pedidos' : `Faz só: ${i.cobre.join(', ')}`} · ${textoDoLocal(i.prestador)}${i.prestador.externo === true ? ' · só WhatsApp' : ''}</span>
                ${i.situacao === 'sem-raio' ? html`<span class="texto-pequeno texto-suave" data-regiao>sem raio definido</span>` : i.km !== null ? html`<span class="texto-pequeno texto-suave" data-regiao>a ${arredondarKm(i.km)} km da cidade do cliente</span>` : ''}
              </span>
              <input type="checkbox" name="dest" value="${i.prestador.id}" ${destinatarios.includes(i.prestador.id) ? 'checked' : ''} aria-label="Enviar para ${i.prestador.nome}" />
            </label>`)}</div>
        </div>
        <section class="cartao pilha pilha--pequena" data-bloco="previa">
          <strong>Prévia da 1ª mensagem</strong>
          <p class="texto-pequeno texto-suave">Só dados parciais. Endereço e telefone completo vão depois do Pix confirmado.</p>
          <div class="mensagem-previa" data-previa>${previa(ficha.valor)}</div>
        </section>
        ${botao({ texto: 'Criar oportunidade', tipo: 'submit', bloco: true })}
        ${botao({ texto: 'Voltar e editar', variante: 'secundario', acao: 'voltar-ao-passo-2', bloco: true })}
      </form>`);
    const form = raiz.querySelector('#form-dest');
    const guardar = () => { const c = lerCampos(form); ficha = { ...ficha, valor: c.valor ?? ficha.valor, vagas: c.vagas ?? ficha.vagas, expiraHoras: c.expiraHoras ?? ficha.expiraHoras }; destinatarios = [...form.querySelectorAll('input[name=dest]:checked')].map((i) => i.value); };
    // "Marcar todos" vira "Desmarcar todos" quando todos estão marcados (e volta se alguém for desmarcado).
    const atualizarBotaoDeTodos = () => {
      const botaoTodos = form.querySelector('[data-acao=marcar-todos]');
      if (botaoTodos) botaoTodos.textContent = [...form.querySelectorAll('input[name=dest]')].every((i) => i.checked) ? 'Desmarcar todos' : 'Marcar todos';
    };
    form.addEventListener('change', (e) => { if (e.target.name === 'dest') atualizarBotaoDeTodos(); });
    form.elements.valor.addEventListener('input', () => { raiz.querySelector('[data-previa]').textContent = previa(form.elements.valor.value); });
    aoClicar(raiz, {
      'voltar-ao-passo-2': () => { guardar(); passo2(); },
      'marcar-todos': () => {
        const caixas = [...form.querySelectorAll('input[name=dest]')];
        const marcar = !caixas.every((i) => i.checked);
        caixas.forEach((i) => { i.checked = marcar; });
        atualizarBotaoDeTodos();
      },
    });
    aoEnviar(form, async () => {
      limparErrosGerais(form); guardar();
      const r = validarPassoEnvio({ valor: ficha.valor, vagas: ficha.vagas, expiraHoras: ficha.expiraHoras, destinatarios });
      if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
      const pronta = montarOportunidade({ servicos: validarPassoServicos(ficha, catalogo), cliente: cli, envio: r });
      await comCarregando(form.querySelector('[type="submit"]'), async () => {
        try {
          const id = await criarOportunidade(pronta.dados, pronta.contato, pronta.destinatarios);
          ir(`/dono/oportunidades/${id}`);
        } catch (erro) { mostrarErrosNosCampos(form, { geral: traduzirErro(erro) }); }
      });
    });
  }
  passo1();
}
