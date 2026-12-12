// =============================================================================
// TELA: Painel do dono — Nova oportunidade (#/dono/oportunidades/nova) — Pacotes 54 e 57
// =============================================================================
// Passo 1: serviços (só os dos prestadores Ligados), tipo de atendimento, aparelhos e descrição.
// Passo 2: cliente e local, com a autorização do cliente (obrigatória).
// Passo 3: taxa, vagas, prazo e quem recebe — só aparecem prestadores Ligados que fazem os serviços do passo 1,
//          todos desmarcados. Ao criar, abre a oportunidade (onde o dono prepara e confere as mensagens de WhatsApp).
// =============================================================================
import { html, mostrar, aoClicar, aoEnviar, lerCampos, mostrarErrosNosCampos, limparErrosGerais, comCarregando } from '../nucleo/ui.js';
import { cabecalho, campoTexto, campoTextoLongo, campoSelecao, campoPilulas, interruptor, botao, aviso, esqueletos } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { campoListaComBusca, ligarListaComBusca } from './_lista-com-busca.js';
import { listarPrestadores } from '../servicos/prestadores.js';
import { recebeIndicacoes, ROTULO_TODOS_OS_SERVICOS } from '../dominio/prestadores.js';
import { lerRegras } from '../servicos/planos.js';
import { criarOportunidade } from '../servicos/oportunidades.js';
import {
  servicosDisponiveis, prestadoresDosServicos, validarPassoServicos, validarPassoCliente, validarPassoEnvio, montarOportunidade, mensagemParcial,
  dadosPix, localDaOportunidade, TIPOS_ATENDIMENTO, PRAZOS_EXPIRACAO, EXPIRACAO_PADRAO_HORAS, MAXIMO_SERVICO, MAXIMO_CIDADE, MAXIMO_BAIRRO, MAXIMO_RESUMO,
  MAXIMO_RUA, MAXIMO_NUMERO, MAXIMO_COMPLEMENTO, MAXIMO_REFERENCIA, MAXIMO_OBSERVACOES, MAXIMO_NOME_CLIENTE, MAXIMO_VAGAS, MAXIMO_APARELHOS,
} from '../dominio/oportunidades.js';
import { formatarReais, centavosParaCampo } from '../dominio/dinheiro.js';
import { mascararTelefoneDigitando } from '../dominio/telefone.js';
import { traduzirErro } from '../nucleo/erros.js';

const FICHA_VAZIA = {
  servicos: [], tipoAtendimento: 'residencial', aparelhos: '1', descricao: '',
  clienteNome: '', clienteWhatsapp: '', cidade: '', bairro: '', rua: '', numero: '', complemento: '', referencia: '', observacoes: '', consentimento: false,
  valor: '', vagas: '1', expiraHoras: String(EXPIRACAO_PADRAO_HORAS),
};

export default async function montar(ctx) {
  const { raiz, ir } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Nova oportunidade', voltarPara: '#/dono/oportunidades' })}${esqueletos(3)}`);
  let prestadores; let regras;
  try { [prestadores, regras] = await Promise.all([listarPrestadores(), lerRegras().catch(() => null)]); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  const opcoesDeServico = servicosDisponiveis();
  const haPrestadorLigado = prestadores.some((p) => recebeIndicacoes(p));
  const pix = dadosPix(regras);
  let ficha = { ...FICHA_VAZIA, valor: regras?.taxaPadraoCentavos ? centavosParaCampo(regras.taxaPadraoCentavos) : '' };
  let destinatarios = [];

  // ---------------------------------------------------------------- passo 1: serviços
  function passo1() {
    const quem = prestadoresDosServicos(prestadores, { servicos: ficha.servicos, tipoAtendimento: ficha.tipoAtendimento });
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Nova oportunidade', voltarPara: '#/dono/oportunidades' })}
      <form id="form-op" class="formulario" novalidate>
        <p class="texto-suave">Passo 1 de 3 · Serviços</p>
        <div data-erros-gerais></div>
        <div class="campo" data-campo="servicos">
          ${ficha.servicos.length > 0 && html`<div class="chips" data-servicos-escolhidos>${ficha.servicos.map((s) => html`<button type="button" class="chip chip--marcado" data-acao="tirar-servico" data-servico="${s}" aria-label="Tirar ${s}">${s} ✕</button>`)}</div>`}
          ${campoListaComBusca({ nome: 'servico', rotulo: 'Serviços pedidos', valor: '', vazio: '+ Adicionar serviço' })}
          ${!haPrestadorLigado && aviso({ tom: 'amarelo', titulo: 'Nenhum prestador Ligado', texto: 'Ligue ou cadastre um prestador primeiro.' })}
        </div>
        ${ficha.servicos.some((s) => !opcoesDeServico.includes(s)) && html`<p class="texto-suave" data-aviso-outro>Serviço fora da lista chega a quem faz "${ROTULO_TODOS_OS_SERVICOS}" ou cadastrou esse serviço em "Outros serviços".</p>`}
        ${ficha.servicos.length > 0 && (quem.length > 0
          ? html`<p class="texto-suave" data-quantos>${quem.length === 1 ? '1 prestador faz' : `${quem.length} prestadores fazem`} estes serviços.</p>`
          : aviso({ tom: 'amarelo', texto: 'Nenhum prestador Ligado faz estes serviços.' }))}
        ${campoPilulas({ nome: 'tipoAtendimento', rotulo: 'Tipo de atendimento', opcoes: Object.entries(TIPOS_ATENDIMENTO).map(([valor, rotulo]) => ({ valor, rotulo })), valor: ficha.tipoAtendimento })}
        ${campoTexto({ nome: 'aparelhos', rotulo: 'Quantidade de aparelhos', tipo: 'number', modo: 'numeric', valor: ficha.aparelhos, minimo: 1, maximo: MAXIMO_APARELHOS })}
        ${campoTextoLongo({ nome: 'descricao', rotulo: 'Descrição do serviço', opcional: true, valor: ficha.descricao, maximo: MAXIMO_RESUMO, linhas: 3, placeholder: 'Sem dados pessoais do cliente.' })}
        ${botao({ texto: 'Continuar', tipo: 'submit', bloco: true })}
      </form>`);
    const form = raiz.querySelector('#form-op');
    const guardar = () => { const c = lerCampos(form); ficha = { ...ficha, tipoAtendimento: c.tipoAtendimento || ficha.tipoAtendimento, aparelhos: c.aparelhos ?? ficha.aparelhos, descricao: c.descricao ?? ficha.descricao }; };
    ligarListaComBusca(form, 'servico', {
      opcoes: () => opcoesDeServico.filter((s) => !ficha.servicos.includes(s)), titulo: 'Serviço pedido', vazio: '+ Adicionar serviço', maximo: MAXIMO_SERVICO, outro: 'Outro serviço (digitar)',
      aoEscolher: (s) => { guardar(); if (!ficha.servicos.includes(s)) ficha = { ...ficha, servicos: [...ficha.servicos, s] }; passo1(); },
    });
    aoClicar(form, { 'tirar-servico': (el) => { guardar(); ficha = { ...ficha, servicos: ficha.servicos.filter((s) => s !== el.dataset.servico) }; passo1(); } });
    aoEnviar(form, async () => {
      limparErrosGerais(form); guardar();
      const r = validarPassoServicos(ficha);
      if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
      if (prestadoresDosServicos(prestadores, { servicos: ficha.servicos, tipoAtendimento: ficha.tipoAtendimento }).length === 0) { mostrarErrosNosCampos(form, { servicos: 'Nenhum prestador Ligado faz estes serviços neste tipo de atendimento.' }); return; }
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
        ${campoTexto({ nome: 'cidade', rotulo: 'Cidade', valor: ficha.cidade, maximo: MAXIMO_CIDADE, autocompletar: 'off' })}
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
    const guardar = () => { const c = lerCampos(form); ficha = { ...ficha, ...c, consentimento: c.consentimento === true || c.consentimento === 'on' }; };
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
    const itens = prestadoresDosServicos(prestadores, { servicos: ficha.servicos, cidade: ficha.cidade, tipoAtendimento: ficha.tipoAtendimento });
    const cli = validarPassoCliente(ficha);
    const base = location.origin + location.pathname;
    const previa = (valor) => {
      const p1 = validarPassoServicos(ficha); const p3 = validarPassoEnvio({ valor, vagas: ficha.vagas, expiraHoras: ficha.expiraHoras, destinatarios: ['x'] });
      const o = { servico: p1.dados.servicos.join(' + '), servicos: p1.dados.servicos, tipoAtendimento: p1.dados.tipoAtendimento, aparelhos: p1.dados.aparelhos, resumo: p1.dados.resumo, cidade: cli.dados.cidade, bairro: cli.dados.bairro, valorCentavos: p3.dados.valorCentavos };
      return mensagemParcial({ prestadorNome: 'NOME DO PRESTADOR', oportunidade: o, clienteNome: cli.contato.nome, clienteWhatsapp: cli.contato.whatsapp, pix, link: `${base}#/o/CÓDIGO` });
    };
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Quem recebe?', voltarPara: '#/dono/oportunidades/nova' })}
      <form id="form-dest" class="formulario" novalidate>
        <p class="texto-suave">Passo 3 de 3 · Taxa e prestadores</p>
        <div data-erros-gerais></div>
        <section class="cartao pilha pilha--pequena">
          <strong>${ficha.servicos.join(' + ')}</strong>
          <span class="texto-suave">${localDaOportunidade({ cidade: cli.dados.cidade, bairro: cli.dados.bairro })}</span>
        </section>
        ${campoTexto({ nome: 'valor', rotulo: 'Taxa de indicação (R$)', valor: ficha.valor, modo: 'decimal', placeholder: '40,00', ajuda: regras?.taxaPadraoCentavos ? 'Já vem a taxa padrão. Mude se precisar.' : 'O prestador paga este valor para receber o contato do cliente.' })}
        <div class="linha-campos">
          ${campoSelecao({ nome: 'vagas', rotulo: 'Vagas', opcoes: Array.from({ length: MAXIMO_VAGAS }, (_, i) => ({ valor: i + 1, rotulo: String(i + 1) })), valor: ficha.vagas, ajuda: '1 = exclusivo.' })}
          ${campoSelecao({ nome: 'expiraHoras', rotulo: 'Expira em', opcoes: PRAZOS_EXPIRACAO.map((p) => ({ valor: p.horas, rotulo: p.rotulo })), valor: ficha.expiraHoras })}
        </div>
        ${!pix.chave && aviso({ tom: 'amarelo', titulo: 'Chave Pix não configurada', texto: html`A mensagem sai sem o Pix. Configure em <a href="#/dono/planos">Planos e regras</a>.` })}
        <div class="campo" data-campo="destinatarios">
          <div class="linha linha--entre"><span class="campo__rotulo">Quem recebe</span>${itens.length > 1 ? botao({ texto: 'Marcar todos', variante: 'secundario', acao: 'marcar-todos' }) : ''}</div>
          <div class="pilha">${itens.map((i) => html`
            <label class="cartao linha linha--entre">
              <span class="pilha pilha--pequena">
                <strong>${i.prestador.nome}</strong>
                <span class="texto-pequeno texto-suave">${i.fazTodos ? 'Faz os serviços pedidos' : `Faz só: ${i.cobre.join(', ')}`} · ${i.prestador.atende}${i.prestador.externo === true ? ' · só WhatsApp' : ''}</span>
                ${i.outraRegiao ? html`<span class="texto-pequeno texto-suave" data-regiao>Outra região</span>` : ''}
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
    form.elements.valor.addEventListener('input', () => { raiz.querySelector('[data-previa]').textContent = previa(form.elements.valor.value); });
    aoClicar(raiz, {
      'voltar-ao-passo-2': () => { guardar(); passo2(); },
      'marcar-todos': () => form.querySelectorAll('input[name=dest]').forEach((i) => { i.checked = true; }),
    });
    aoEnviar(form, async () => {
      limparErrosGerais(form); guardar();
      const r = validarPassoEnvio({ valor: ficha.valor, vagas: ficha.vagas, expiraHoras: ficha.expiraHoras, destinatarios });
      if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
      const pronta = montarOportunidade({ servicos: validarPassoServicos(ficha), cliente: cli, envio: r });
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
