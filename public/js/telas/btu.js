// =============================================================================
// TELA: Calculadora de BTUs — Ferramentas (administrador e técnico) e link para o CLIENTE (#/btu e #/b/<código>)
// =============================================================================
// Três visões na mesma tela: formulário → resultado → "Como calculamos".
// O formulário valida enquanto se digita (regras em dominio/btu.js):
//   * valor impossível  → mensagem no campo e o botão "Calcular" fica desligado;
//   * valor incomum     → aviso no campo; só calcula depois de marcar "Conferi as medidas e os números",
//                         e o resultado registra quem conferiu, quando e o quê.
// Nada do que se digita é gravado: é só uma conta. Compartilhar abre o WhatsApp com o texto pronto.
// Modo CLIENTE (rota pública, sem login, sem menu): mesma calculadora; no fim o cliente pode enviar as medidas e o resultado
// para o WhatsApp da empresa (que confere na visita). No modo interno há o botão "Enviar ao cliente", que gera o link.
// =============================================================================

import { html, mostrar, aoClicar, aoEnviar, toast } from '../nucleo/ui.js';
import { cabecalho, campoTexto, campoPilulas, botao } from '../nucleo/componentes.js';
import { sessao } from '../nucleo/sessao.js';
import { contextoDoUsuario, carregarEstilos } from './servicos-comum.js';
import { linkDoBtuParaEnviar, lerLinkCurto } from '../servicos/links-curtos.js';
import { lerLinkBtu, mensagemDoLinkBtu, mensagemParaAEmpresa } from '../dominio/link-btu.js';
import { enderecoBaseDoApp } from '../dominio/link-horarios.js';
import { normalizarWhatsappBR } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { formatarDataBR, formatarHora } from '../dominio/datas.js';
import {
  TIPOS, SOLS, ACIMAS, JANELAS, PAREDES, FAIXAS_PE_DIREITO, CAPACIDADES, LIMITES,
  BTU_POR_PESSOA_EXTRA, PESSOAS_JA_CONTADAS, BTU_POR_APARELHO, FOLGA_MINIMA,
  lerMedida, validarEntradas, calcular, descreverAvisos, mensagemDoResultado, mensagemCurtaParaOCliente, formatarMetros, formatarBtu,
} from '../dominio/btu.js';

const opcoes = (lista) => lista.map((o) => ({ valor: o.valor, rotulo: o.rotulo }));
const fator2 = (n) => Number(n).toFixed(2).replace('.', ',');
const VAZIO = { tipo: '', largura: '', comprimento: '', peDireito: '', sol: '', acima: '', janelas: '', paredes: '', pessoas: '', aparelhos: '' };

export default async function montar(ctx) {
  const { raiz } = ctx;
  const cliente = ctx.extras?.cliente === true;
  const nome = cliente ? '' : (sessao.vinculo?.nome || '');
  let empresaDoLink = '';
  let whatsappDaEmpresa = '';
  let avisoDoLink = '';
  let valores = { ...VAZIO };
  let confirmou = false;
  let desligar = () => {};

  /** Cabeçalho: no app, o de sempre; para o cliente, a marca da empresa e o título (sem menu, sem login). */
  function topo(titulo, voltarPara) {
    if (!cliente) return cabecalho({ titulo, voltarPara });
    return html`<div class="pagina-cliente__marca">${empresaDoLink || 'Calculadora de BTUs'}</div><h1 class="pagina-cliente__titulo">${titulo}</h1>`;
  }
  const embrulhar = (conteudo) => (cliente ? html`<div class="pagina-cliente">${conteudo}</div>` : conteudo);

  function trocarVisao(conteudo, ligar) {
    desligar();
    mostrar(raiz, embrulhar(conteudo));
    desligar = ligar();
  }

  // ---------------------------------------------------------------------------
  // Formulário
  // ---------------------------------------------------------------------------
  function desenharFormulario() {
    trocarVisao(html`
 ${topo('Calculadora de BTUs', '#/ferramentas')}
      ${cliente
    ? html`<p class="pagina-cliente__sub texto-suave">Descubra qual ar-condicionado serve para o seu ambiente. Leva um minuto.</p>${avisoDoLink && html`<div class="aviso aviso--amarelo" id="btu-aviso-link">${avisoDoLink}</div>`}`
    : html`${botao({ texto: 'Enviar calculadora ao cliente', variante: 'secundario', iconeNome: 'whatsapp', bloco: true, acao: 'enviar-cliente', id: 'btu-enviar-cliente' })}<div id="btu-link-pronto"></div>`}
      <form id="form-btu" class="pilha" novalidate autocomplete="off">
        <section class="cartao pilha pilha--pequena">
          <h2 class="btu__secao">1 · O ambiente</h2>
          ${campoPilulas({ nome: 'tipo', rotulo: 'Tipo de ambiente', opcoes: opcoes(TIPOS), valor: valores.tipo })}
          <div class="btu__linha">
            ${campoTexto({ nome: 'largura', rotulo: 'Largura (m)', valor: valores.largura, modo: 'decimal', maximo: 6, placeholder: 'Ex.: 4,0' })}
            ${campoTexto({ nome: 'comprimento', rotulo: 'Comprimento (m)', valor: valores.comprimento, modo: 'decimal', maximo: 6, placeholder: 'Ex.: 5,0' })}
          </div>
          ${campoTexto({ nome: 'peDireito', rotulo: 'Pé-direito (m)', valor: valores.peDireito, modo: 'decimal', maximo: 6, placeholder: 'Ex.: 2,8', ajuda: 'Altura do chão ao teto.' })}
          <p class="btu__area" id="btu-area" aria-live="polite"></p>

          <h2 class="btu__secao">2 · Calor que entra</h2>
          ${campoPilulas({ nome: 'sol', rotulo: 'Sol no ambiente', opcoes: opcoes(SOLS), valor: valores.sol })}
          ${campoPilulas({ nome: 'acima', rotulo: 'O que fica acima do teto', opcoes: opcoes(ACIMAS), valor: valores.acima })}
          ${campoPilulas({ nome: 'janelas', rotulo: 'Janelas', opcoes: opcoes(JANELAS), valor: valores.janelas })}
          ${campoPilulas({ nome: 'paredes', rotulo: 'Paredes externas', opcoes: opcoes(PAREDES), valor: valores.paredes })}

          <h2 class="btu__secao">3 · Dentro do ambiente</h2>
          <div class="btu__linha">
            ${campoTexto({ nome: 'pessoas', rotulo: 'Pessoas', valor: valores.pessoas, modo: 'numeric', maximo: 2, placeholder: 'Ex.: 4' })}
            ${campoTexto({ nome: 'aparelhos', rotulo: 'Aparelhos ligados', valor: valores.aparelhos, modo: 'numeric', maximo: 2, placeholder: 'Ex.: 1' })}
          </div>
          <p class="campo__ajuda">Pessoas no ambiente ao mesmo tempo. Aparelhos: TV, computador, frigobar…</p>
        </section>

        <div class="aviso aviso--amarelo" id="btu-geral" hidden></div>
        <label class="interruptor" id="btu-confirmar" hidden>
          <input type="checkbox" name="confirmou" />
          <span class="interruptor__texto"><span class="interruptor__titulo">Conferi as medidas e os números acima</span></span>
        </label>
        ${botao({ texto: 'Calcular', tipo: 'submit', bloco: true, id: 'btu-calcular', desabilitado: true })}
      </form>`, () => {
      const form = raiz.querySelector('#form-btu');
      const ler = () => {
        const dados = new FormData(form);
        const v = {};
        for (const k of Object.keys(VAZIO)) v[k] = String(dados.get(k) ?? '');
        return v;
      };
      const marcarCampo = (nomeCampo, mensagem, tipo) => {
        const campo = form.querySelector(`[data-campo="${nomeCampo}"]`);
        if (!campo) return;
        const p = document.createElement('p');
        p.className = tipo === 'erro' ? 'campo__erro' : 'campo__aviso';
        p.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
        p.dataset.btuMsg = '';
        p.textContent = mensagem;
        campo.appendChild(p);
        if (tipo === 'erro') campo.classList.add('campo--erro');
      };

      function atualizar() {
        valores = ler();
        confirmou = form.elements.confirmou.checked;
        form.querySelectorAll('[data-btu-msg]').forEach((e) => e.remove());
        form.querySelectorAll('.campo--erro').forEach((e) => e.classList.remove('campo--erro'));
        const { erros, avisos } = validarEntradas(valores);

        // Mostra erro só do que já foi digitado (campo vazio apenas mantém o botão desligado).
        const digitados = ['largura', 'comprimento', 'peDireito', 'pessoas', 'aparelhos'];
        for (const [campo, msg] of Object.entries(erros)) {
          if (digitados.includes(campo) && valores[campo].trim() !== '') marcarCampo(campo, msg, 'erro');
        }
        const semErro = Object.keys(erros).length === 0;
        if (semErro) for (const campo of digitados) if (avisos[campo]) marcarCampo(campo, avisos[campo], 'aviso');

        const largura = lerMedida(valores.largura);
        const comprimento = lerMedida(valores.comprimento);
        const area = largura !== null && comprimento !== null ? largura * comprimento : null;
        raiz.querySelector('#btu-area').textContent = area !== null && !erros.largura && !erros.comprimento
          ? `Área calculada: ${formatarMetros(area)} m²` : '';

        const geral = raiz.querySelector('#btu-geral');
        geral.hidden = !(semErro && avisos.geral);
        geral.textContent = semErro && avisos.geral ? avisos.geral : '';
        const precisaConfirmar = semErro && Object.keys(avisos).length > 0;
        raiz.querySelector('#btu-confirmar').hidden = !precisaConfirmar;
        if (!precisaConfirmar) { form.elements.confirmou.checked = false; confirmou = false; }
        raiz.querySelector('#btu-calcular').disabled = !semErro || (precisaConfirmar && !confirmou);
      }

      // Foco e rolagem seguem o preenchimento: depois de cada resposta o cursor vai para o próximo campo.
      // Botões de escolha avançam ao tocar; campos de número avançam no Enter/Próximo do teclado (nunca ao digitar,
      // senão "3,5" pularia depois do "3").
      const ORDEM = ['tipo', 'largura', 'comprimento', 'peDireito', 'sol', 'acima', 'janelas', 'paredes', 'pessoas', 'aparelhos'];
      form.querySelectorAll('input.campo__entrada').forEach((e) => e.setAttribute('enterkeyhint', 'next'));
      const irPara = (alvo) => {
        form.querySelectorAll('.campo--proximo').forEach((e) => e.classList.remove('campo--proximo'));
        if (!alvo) return;
        const campo = alvo.closest('[data-campo]');
        if (campo) campo.classList.add('campo--proximo');
        try { alvo.focus({ preventScroll: true }); } catch { /* sem foco: só rola */ }
        (campo || alvo).scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      };
      const proximoDe = (nomeCampo) => {
        const resto = ORDEM.slice(ORDEM.indexOf(nomeCampo) + 1);
        for (const n of resto) {
          const c = form.querySelector(`[data-campo="${n}"]`);
          if (!c) continue;
          if (c.querySelector('input[type="radio"]')) {
            if (!c.querySelector('input[type="radio"]:checked')) return c.querySelector('input[type="radio"]');
            continue;
          }
          const e = c.querySelector('input.campo__entrada');
          if (e && e.value.trim() === '') return e;
        }
        // Tudo respondido: vai para a conferência (se pedida) ou para o botão Calcular.
        const conf = raiz.querySelector('#btu-confirmar');
        if (conf && !conf.hidden) return conf.querySelector('input');
        const calc = raiz.querySelector('#btu-calcular');
        return calc && !calc.disabled ? calc : null;
      };
      form.addEventListener('change', (ev) => {
        const alvo = ev.target;
        if (alvo?.type === 'radio') setTimeout(() => irPara(proximoDe(alvo.name)), 0);
      });
      form.addEventListener('keydown', (ev) => {
        const alvo = ev.target;
        if (ev.key !== 'Enter' || !alvo?.classList?.contains('campo__entrada')) return;
        ev.preventDefault();
        const campo = alvo.closest('[data-campo]');
        if (alvo.value.trim() === '' || campo?.classList.contains('campo--erro')) return;
        setTimeout(() => irPara(proximoDe(alvo.name)), 0);
      });
      form.addEventListener('input', atualizar);
      form.addEventListener('change', atualizar);
      aoEnviar(form, () => {
        const { erros, avisos, entrada } = validarEntradas(ler());
        if (Object.keys(erros).length > 0 || !entrada) { atualizar(); return; }
        const precisa = Object.keys(avisos).length > 0;
        if (precisa && !form.elements.confirmou.checked) { atualizar(); return; }
        const agora = new Date();
        const conferido = precisa
          ? `Dados conferidos pelo usuário: ${descreverAvisos(avisos, entrada)} foram marcados como corretos em ${formatarDataBR(agora)}, ${formatarHora(agora)}${nome ? `, por ${nome}` : ''}.`
          : '';
        desenharResultado(entrada, conferido, precisa ? descreverAvisos(avisos, entrada) : '');
      });
      atualizar();
      let mensagemDoLink = '';
      const desligarCliques = cliente ? () => {} : aoClicar(raiz, {
        'enviar-cliente': async () => {
          const botaoEnviar = raiz.querySelector('#btu-enviar-cliente');
          botaoEnviar.disabled = true;
          try {
            const usuario = contextoDoUsuario();
            const whatsapp = normalizarWhatsappBR(sessao.vinculo?.telefone || '') || '';
            const empresa = sessao.empresa?.nome || '';
            const link = await linkDoBtuParaEnviar(enderecoBaseDoApp(window.location.href), { empresaId: usuario.empresaId, empresa, whatsapp });
            mensagemDoLink = mensagemDoLinkBtu({ empresa, link, podeResponder: !!whatsapp });
            mostrar(raiz.querySelector('#btu-link-pronto'), html`
              <section class="cartao pilha pilha--pequena">
                <p class="campo__ajuda">Link pronto. O cliente abre sem precisar de login e pode enviar o resultado de volta para ${whatsapp ? 'o seu WhatsApp' : 'você'}.</p>
                ${whatsapp ? '' : html`<div class="aviso aviso--amarelo">Seu WhatsApp não está cadastrado, então o cliente não conseguirá enviar o resultado de volta. Cadastre em Configurações.</div>`}
                <a class="botao botao--whatsapp botao--bloco" id="btu-enviar-whatsapp" href="${linkWhatsapp('', mensagemDoLink)}" target="_blank" rel="noopener noreferrer">Enviar pelo WhatsApp</a>
              </section>`);
          } catch {
            toast('Não deu para gerar o link agora. Tente de novo.', 'erro');
          } finally {
            botaoEnviar.disabled = false;
          }
        },
      });
      return desligarCliques;
    });
  }

  // ---------------------------------------------------------------------------
  // Resultado
  // ---------------------------------------------------------------------------
  function desenharResultado(entrada, conferido, resumoConferido = '') {
    const r = calcular(entrada);
    const faixas = CAPACIDADES.filter((c) => c >= 9000 && c <= 36000);
    const texto = mensagemDoResultado(entrada, r, { confirmou: conferido });
    const textoCurto = mensagemCurtaParaOCliente(r);
    const folgaTexto = r.recomendado === null ? '' : `Folga de ${formatarBtu(r.folga)} BTU/h (${Math.round(r.folgaPct * 100)}%).`;
    trocarVisao(html`
      ${topo('Resultado', true)}
      <div class="pilha">
        <section class="cartao pilha pilha--pequena" id="btu-topo" tabindex="-1">
          <p class="campo__ajuda">Ambiente precisa de cerca de</p>
          <p class="btu__grande ${r.acimaDoAlcance ? 'btu__grande--erro' : ''}" id="btu-total">${formatarBtu(r.total)} BTU/h</p>
          ${r.acimaDoAlcance
    ? html`<div class="aviso aviso--vermelho" id="btu-alcance"><strong>Acima do que um split comum atende (${formatarBtu(CAPACIDADES[CAPACIDADES.length - 1])}).</strong> Para esse tamanho precisa de projeto de carga térmica (NBR 16401), vários aparelhos ou sistema central. A calculadora não recomenda um aparelho.</div>`
    : html`
            <p class="campo__ajuda">Aparelho recomendado (capacidade comercial acima do necessário):</p>
            <p class="btu__recomendado" id="btu-recomendado">${formatarBtu(r.recomendado)} BTU/h</p>
            <div class="btu__capacidades" aria-hidden="true">${faixas.map((c) => html`<span class="btu__cap ${c === r.recomendado ? 'btu__cap--sel' : (c < r.recomendado ? 'btu__cap--menor' : '')}">${c / 1000}k</span>`)}</div>
            ${r.noLimite
    ? html`<div class="aviso aviso--amarelo" id="btu-limite"><strong>No limite:</strong> a folga é de menos de ${Math.round(FOLGA_MINIMA * 100)}%. Em dias muito quentes pode faltar. Considere o próximo tamanho${r.recomendado < CAPACIDADES[CAPACIDADES.length - 1] ? ` (${formatarBtu(CAPACIDADES[CAPACIDADES.indexOf(r.recomendado) + 1])})` : ''} ou dividir em dois aparelhos.</div>`
    : html`<div class="aviso aviso--verde" id="btu-folga">${folgaTexto} Boa margem.</div>`}`}
          ${conferido && html`<div class="aviso aviso--amarelo" id="btu-conferido">${conferido}</div>`}
        </section>

        <section class="cartao pilha pilha--pequena">
          <h2 class="btu__secao btu__secao--titulo">Como chegamos nesse número</h2>
          <table class="btu__tabela" id="btu-conta">
            <tr><td>Área ${formatarMetros(entrada.largura)} × ${formatarMetros(entrada.comprimento)} m = ${formatarMetros(r.area)} m² × ${r.porM2} BTU/h</td><td>${formatarBtu(r.baseM2)}</td></tr>
            ${r.extraCozinha > 0 && html`<tr><td>Cozinha (geladeira e fogão)</td><td>+${formatarBtu(r.extraCozinha)}</td></tr>`}
            ${r.fatores.map((f) => html`<tr><td>${f.texto} (×${fator2(f.fator)})</td><td>${f.fator === 1 ? '—' : `${f.fator > 1 ? '+' : '−'}${Math.round(Math.abs(f.fator - 1) * 100)}%`}</td></tr>`)}
            <tr><td>Subtotal depois dos ajustes</td><td>${formatarBtu(r.subtotal)}</td></tr>
            <tr><td>Pessoas: ${entrada.pessoas} (${PESSOAS_JA_CONTADAS} já contam) +${r.pessoasExtras} × ${BTU_POR_PESSOA_EXTRA}</td><td>+${formatarBtu(r.pessoasBtu)}</td></tr>
            <tr><td>Aparelhos: ${entrada.aparelhos} × ${BTU_POR_APARELHO}</td><td>+${formatarBtu(r.aparelhosBtu)}</td></tr>
            <tr><td><strong>Total necessário</strong></td><td><strong>${formatarBtu(r.total)}</strong></td></tr>
          </table>
        </section>

        <p class="campo__ajuda">Estimativa simplificada. Não substitui o cálculo de carga térmica (NBR 16401) nem a visita técnica.</p>
        ${cliente && whatsappDaEmpresa
    ? html`${campoTexto({ nome: 'nomeCliente', rotulo: 'Seu nome (opcional)', maximo: 60, placeholder: 'Para a empresa saber quem é' })}
        <a class="botao botao--whatsapp botao--bloco" id="btu-enviar-empresa" href="${linkWhatsapp(whatsappDaEmpresa, mensagemParaAEmpresa({ entrada, resultado: r, resumoConferido }))}" target="_blank" rel="noopener noreferrer">Enviar para ${empresaDoLink || 'a empresa'} pelo WhatsApp</a>`
    : cliente
      ? botao({ texto: 'Compartilhar pelo WhatsApp', variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true, href: linkWhatsapp('', texto), externo: true, id: 'btu-compartilhar' })
      : botao({ texto: 'Enviar ao cliente', variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true, href: linkWhatsapp('', textoCurto), externo: true, id: 'btu-enviar-resultado' })}
        <div class="btu__linha">
          ${botao({ texto: 'Refazer', variante: 'secundario', bloco: true, acao: 'refazer' })}
          ${botao({ texto: 'Como calculamos', variante: 'secundario', bloco: true, acao: 'como' })}
        </div>
      </div>`, () => {
      const desligarCliques = aoClicar(raiz, { voltar: desenharFormulario, refazer: desenharFormulario, como: () => desenharComo(() => desenharResultado(entrada, conferido, resumoConferido)) });
      // O resultado abre no topo, onde estão os dois números em BTU/h.
      const topoDoResultado = raiz.querySelector('#btu-topo');
      try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); topoDoResultado?.focus({ preventScroll: true }); } catch { /* sem rolagem */ }
      const campoNome = raiz.querySelector('#campo-nomeCliente');
      const envio = raiz.querySelector('#btu-enviar-empresa');
      if (campoNome && envio) {
        campoNome.addEventListener('input', () => {
          envio.href = linkWhatsapp(whatsappDaEmpresa, mensagemParaAEmpresa({ nomeCliente: campoNome.value, entrada, resultado: r, resumoConferido }));
        });
      }
      return desligarCliques;
    });
  }

  // ---------------------------------------------------------------------------
  // Como calculamos
  // ---------------------------------------------------------------------------
  function desenharComo(voltar) {
    const x = (n) => `×${fator2(n)}`;
    trocarVisao(html`
      ${topo('Como calculamos', true)}
      <div class="pilha">
        <section class="cartao pilha pilha--pequena">
          <p class="campo__ajuda">É uma estimativa de mercado (regra prática). A base de 600 BTU/h por m², o ajuste de sol de ±10%, os 600 por pessoa acima de 2 e os 4.000 da cozinha aparecem em fontes populares; os demais fatores são uma proposta a calibrar.</p>
          <table class="btu__tabela" id="btu-como">
            <tr><td>Base</td><td>área × 600 BTU/h (loja 700; cozinha +4.000)</td></tr>
            <tr><td>Pé-direito</td><td>${FAIXAS_PE_DIREITO.map((f) => `${f.texto} ${x(f.fator)}`).join(' · ')}</td></tr>
            <tr><td>Sol</td><td>${SOLS.map((o) => `${o.rotulo.toLowerCase()} ${x(o.fator)}`).join(' · ')}</td></tr>
            <tr><td>Acima do teto</td><td>${ACIMAS.map((o) => `${o.rotulo.toLowerCase()} ${x(o.fator)}`).join(' · ')}</td></tr>
            <tr><td>Janelas</td><td>${JANELAS.map((o) => `${o.rotulo.toLowerCase()} ${x(o.fator)}`).join(' · ')}</td></tr>
            <tr><td>Paredes externas</td><td>${PAREDES.map((o) => `${o.rotulo} ${x(o.fator)}`).join(' · ')}</td></tr>
            <tr><td>Pessoas</td><td>+${BTU_POR_PESSOA_EXTRA} por pessoa acima de ${PESSOAS_JA_CONTADAS}</td></tr>
            <tr><td>Aparelhos</td><td>+${BTU_POR_APARELHO} cada</td></tr>
            <tr><td>Capacidades</td><td>${CAPACIDADES.map((c) => formatarBtu(c)).join(' · ')}</td></tr>
            <tr><td>Limites</td><td>lados de ${formatarMetros(LIMITES.lado.min)} a ${LIMITES.lado.max} m, pé-direito de ${formatarMetros(LIMITES.peDireito.min)} a ${formatarMetros(LIMITES.peDireito.max)} m; valores incomuns pedem conferência.</td></tr>
          </table>
        </section>
        ${cliente ? botao({ texto: 'Voltar ao resultado', variante: 'secundario', bloco: true, acao: 'voltar-resultado' }) : ''}
      </div>`, () => aoClicar(raiz, { 'voltar-resultado': voltar, voltar }));
  }

  await carregarEstilos();
  if (cliente) {
    // Link curto "#/b/<código>" guarda o nome da empresa e o WhatsApp; link comprido "#/btu?e=...&w=..." traz no endereço.
    let consultaDoLink = ctx.consulta;
    if (ctx.params?.codigo) {
      mostrar(raiz, embrulhar(html`<p class="texto-suave" role="status">Abrindo a calculadora…</p>`));
      try {
        const achado = await lerLinkCurto(ctx.params.codigo);
        if (!ctx.ativo()) return undefined;
        if (achado && achado.tipo === 'btu' && !achado.vencido) consultaDoLink = achado.consulta;
        else { consultaDoLink = ''; avisoDoLink = 'Este link da calculadora não vale mais, mas você pode usá-la normalmente. Para falar com a empresa, peça um link novo.'; }
      } catch {
        consultaDoLink = '';
        avisoDoLink = 'Não deu para abrir os dados da empresa agora. A calculadora funciona normalmente.';
      }
    }
    ({ empresa: empresaDoLink, whatsapp: whatsappDaEmpresa } = lerLinkBtu(consultaDoLink));
  }
  desenharFormulario();
  return () => { desligar(); };
}
