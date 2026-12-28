// =============================================================================
// ROTEADOR — troca de tela conforme o endereço (#/...) e protege as rotas
// =============================================================================
// Para cada navegação:
//   1. descobre a rota e confere se o usuário pode abrir (decidirAcesso);
//   2. mostra "esqueletos" de carregamento;
//   3. carrega o arquivo da tela e chama a função padrão dela com um "contexto";
//   4. se algo falhar, mostra uma tela de erro COM botão — o app nunca trava.
// =============================================================================

import { resolverRota, decidirAcesso, itensDoMenu } from './rotas.js';
import { sessao, aoMudarSessao, recarregarSessao } from './sessao.js';
import { ehTecnico } from './permissoes.js';
import { mostrar, html, toast, limparCliques } from './ui.js';
import { esqueletos, menuSuperior, estadoVazio, botao } from './componentes.js';
import { traduzirErro, ehErroDeRede } from './erros.js';
import { NOME_APP } from './constantes.js';
import { guardarDestino, pegarDestino } from './destino.js';

let elementos = null; // { raiz, menu }
let token = 0; // identifica a navegação atual (descarta respostas atrasadas)
let limparTelaAtual = null;
let estadoAnterior = null;

/** Lê o "#/caminho?consulta" atual. */
export function lerEndereco() {
  const bruto = (typeof location !== 'undefined' ? location.hash : '').replace(/^#/, '') || '/';
  const indice = bruto.indexOf('?');
  const caminho = (indice === -1 ? bruto : bruto.slice(0, indice)) || '/';
  const consulta = new URLSearchParams(indice === -1 ? '' : bruto.slice(indice + 1));
  return { caminho: caminho.startsWith('/') ? caminho : `/${caminho}`, consulta };
}

/** Vai para outra tela. substituir=true não deixa a tela anterior no histórico. */
export function ir(destino, { substituir = false } = {}) {
  const novo = `#${destino.startsWith('/') ? destino : `/${destino}`}`;
  if (location.hash === novo) {
    navegar();
    return;
  }
  if (substituir) location.replace(novo);
  else location.hash = novo;
}

/** Volta uma tela (ou vai ao "plano B" se não houver histórico). */
export function voltar(planoB = '/') {
  if (typeof history !== 'undefined' && history.length > 1) history.back();
  else ir(planoB, { substituir: true });
}

/** Desenha de novo a tela atual (depois de salvar algo, por exemplo). */
export function recarregarTela() {
  return navegar();
}

function desenharMenu(rota) {
  const { menu } = elementos;
  const itens = itensDoMenu(sessao, rota.menuTipo || 'principal');
  const mostrarMenu = itens.length > 0 && sessao.estado !== 'visitante' && rota.acesso !== 'publico'
    && rota.padrao !== '/vinculo' && !rota.padrao.endsWith('-bloqueado') && rota.padrao !== '/conta-bloqueada';
  menu.hidden = !mostrarMenu;
  if (mostrarMenu) mostrar(menu, menuSuperior(itens, rota.menu));
}

function telaDeErro(erro, { recarregar = navegar } = {}) {
  console.error(erro); // fica no console para o suporte; o usuário vê só a mensagem amigável
  const rede = ehErroDeRede(erro);
  mostrar(elementos.raiz, estadoVazio({
    icone: rede ? 'alerta' : 'info',
    titulo: rede ? 'Sem conexão' : 'Algo deu errado',
    texto: rede
      ? 'Não conseguimos falar com o servidor. Confira a internet e tente de novo. Seus dados não foram perdidos.'
      : traduzirErro(erro),
    acao: html`<div class="pilha pilha--pequena">
      ${botao({ texto: 'Tentar de novo', acao: 'tentar-de-novo' })}
      ${botao({ texto: 'Ir para o início', variante: 'secundario', href: '#/' })}
    </div>`,
  }));
  elementos.raiz.querySelector('[data-acao="tentar-de-novo"]')?.addEventListener('click', () => recarregar());
}

// Atualização automática da tela do TÉCNICO (ele não tem tempo real): ao voltar para o app e a cada minuto,
// a tela aberta pode registrar uma função com ctx.aoAtualizar. Nunca atualiza com janela aberta ou campo em uso.
let atualizarTela = null;
let atualizando = false;
let ultimaAtualizacao = Date.now();
const INTERVALO_ATUALIZACAO_MS = 60000;
const ATUALIZACAO_MINIMA_MS = 20000;

async function tentarAtualizarTela() {
  if (!atualizarTela || atualizando || !ehTecnico(sessao)) return;
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
  if (Date.now() - ultimaAtualizacao < ATUALIZACAO_MINIMA_MS) return;
  if (document.querySelector('dialog[open]')) return;
  const ativo = document.activeElement;
  if (ativo && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ativo.tagName)) return;
  atualizando = true;
  try { await atualizarTela(); } catch { /* tenta de novo no próximo minuto */ } finally {
    atualizando = false;
    ultimaAtualizacao = Date.now();
  }
}

async function navegar() {
  if (!elementos) return;
  const meu = ++token;
  atualizarTela = null;
  if (limparTelaAtual) {
    try { limparTelaAtual(); } catch (e) { console.error(e); }
    limparTelaAtual = null;
  }
  limparCliques(elementos.raiz); // nenhum clique da tela anterior sobrevive

  const { caminho, consulta } = lerEndereco();
  const { rota, params } = resolverRota(caminho);
  const decisao = decidirAcesso(rota, sessao);
  estadoAnterior = sessao.estado;

  if (decisao.tipo === 'aguardar') return; // a tela de abertura ainda está visível
  if (decisao.tipo === 'erro') {
    elementos.menu.hidden = true;
    mostrar(elementos.raiz, estadoVazio({
      icone: sessao.erro?.rede ? 'alerta' : 'info',
      titulo: sessao.erro?.rede ? 'Sem conexão' : 'Não foi possível carregar',
      texto: sessao.erro?.mensagem || 'Tente de novo em instantes.',
      acao: botao({ texto: 'Tentar de novo', acao: 'recarregar-sessao' }),
    }));
    elementos.raiz.querySelector('[data-acao="recarregar-sessao"]')?.addEventListener('click', () => recarregarSessao());
    return;
  }
  if (decisao.tipo === 'redirecionar') {
    // Visitante que tocou num link interno (ex.: "Técnico: abrir no app"): guarda o destino para depois do login.
    if (sessao.estado === 'visitante' && decisao.para === '/entrar' && rota.acesso !== 'publico') {
      guardarDestino(`${caminho}${consulta.toString() ? `?${consulta.toString()}` : ''}`);
    }
    // Acabou de entrar e vai para o Início: se havia um destino guardado e este papel pode abri-lo, vai para lá.
    if (decisao.para === '/' && sessao.estado === 'pronto') {
      const destino = pegarDestino();
      if (destino) {
        const dentro = destino.indexOf('?');
        const { rota: rotaDestino } = resolverRota(dentro === -1 ? destino : destino.slice(0, dentro));
        if (decidirAcesso(rotaDestino, sessao).tipo === 'ok') {
          ir(destino, { substituir: true });
          return;
        }
      }
    }
    if (decisao.aviso) toast(decisao.aviso, 'erro');
    ir(decisao.para, { substituir: true });
    return;
  }

  // Pacote 95: administrador que abriu um link público (orçamento, horários...) logo ao abrir o app: o "voltar" do celular
  // não pode fechar o app, e ao reabrir ele deve cair no Início, não nessa página.
  if (!voltaGarantida && precisaDeVoltaParaOInicio({ rota, caminho, logado: Boolean(sessao.usuario), tamanhoHistorico: history.length })) {
    voltaGarantida = true;
    const atual = location.hash;
    history.replaceState(null, '', '#/');
    history.pushState(null, '', atual);
  }
  desenharMenu(rota);
  document.title = `${rota.titulo} · ${NOME_APP}`;
  mostrar(elementos.raiz, esqueletos(3));

  try {
    const modulo = await rota.carregar();
    if (meu !== token) return;
    const contexto = {
      raiz: elementos.raiz,
      params,
      consulta,
      extras: rota.extras || {},
      rota,
      sessao,
      ir,
      voltar,
      recarregar: recarregarTela,
      aoAtualizar: (fn) => { if (meu === token) { atualizarTela = fn; ultimaAtualizacao = Date.now(); } },
      ativo: () => meu === token, // a tela pode conferir se o usuário já saiu dela
    };
    const resultado = await modulo.default(contexto);
    if (meu !== token) {
      if (typeof resultado === 'function') resultado();
      return;
    }
    if (typeof resultado === 'function') limparTelaAtual = resultado;
    window.scrollTo(0, 0);
    elementos.raiz.querySelector('#titulo-da-tela')?.focus({ preventScroll: true });
  } catch (erro) {
    if (meu === token) telaDeErro(erro);
  }
}

/** Liga o roteador. raiz = <main>, menu = <nav>. */
/**
 * Pacote 88: o app SEMPRE abre no Início. Quando o celular reabre o app (ou recarrega a página), o endereço da última
 * tela volta junto; aqui trocamos por "#/" — menos para páginas públicas (links do cliente) e para links com
 * parâmetros (ex.: "Técnico: abrir no app", "Continuar cadastro"), que precisam abrir onde foram pedidos.
 */
export function enderecoDeAbertura(caminho, consulta, rota) {
  if (caminho === '/') return null;
  if (rota?.acesso === 'publico') return null;
  if (consulta && [...consulta.keys()].length > 0) return null;
  return '/';
}

let voltaGarantida = false;

/**
 * Pacote 95: o app foi aberto direto numa página pública (histórico com 1 entrada só) por quem está logado — o "voltar" do
 * celular fecharia o app, e reabrir devolveria à mesma página. Então se coloca o Início "por baixo" da página.
 * Visitante (o cliente do link) não muda: para ele a página pública é o app inteiro.
 */
export function precisaDeVoltaParaOInicio({ rota, caminho, logado, tamanhoHistorico }) {
  return Boolean(logado) && caminho !== '/' && rota?.acesso === 'publico' && rota.permiteLogado === true && tamanhoHistorico <= 1;
}

export function iniciarRoteador({ raiz, menu }) {
  elementos = { raiz, menu };
  {
    const { caminho, consulta } = lerEndereco();
    const abrir = enderecoDeAbertura(caminho, consulta, resolverRota(caminho).rota);
    if (abrir && typeof location !== 'undefined') location.replace(`#${abrir}`);
  }
  window.addEventListener('hashchange', navegar);
  document.addEventListener('visibilitychange', tentarAtualizarTela);
  window.addEventListener('focus', tentarAtualizarTela);
  setInterval(tentarAtualizarTela, INTERVALO_ATUALIZACAO_MS);
  // Se o estado da sessão mudar (saiu, foi bloqueado...), reavalia a tela.
  // Mudanças pequenas (contador de clientes) NÃO redesenham a tela aberta.
  aoMudarSessao(() => {
    if (sessao.estado !== estadoAnterior) navegar();
  });
  return navegar();
}
