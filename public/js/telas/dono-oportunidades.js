// =============================================================================
// TELA: Painel do dono — Oportunidades (lista) — Pacote 54
// =============================================================================
import { html, mostrar, aoClicar, confirmar, escolher, comCarregando, toast, mostrarErro, criarJanela } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, estadoVazio, selo, itemLista } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { listarOportunidades, excluirOportunidades, arquivarOportunidades, listarHistorico } from '../servicos/oportunidades.js';
import { ROTULOS_STATUS, TONS_STATUS, localDaOportunidade, situacaoDaOportunidade, acoesDaOportunidade, resumoDaExclusao, linhasDoHistorico } from '../dominio/oportunidades.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { listarReservasInformadas } from '../servicos/reservas.js';
import { sessao, empresaId } from '../nucleo/sessao.js';
import { catalogoPadraoDoApp, textoDoCatalogo } from '../servicos/catalogo.js';
import { linkDeHorariosParaEnviar } from '../servicos/links-curtos.js';
import { enderecoBaseDoApp, mensagemDoFormularioDoDono } from '../dominio/link-horarios.js';
import { normalizarWhatsappBR } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { hojeISO } from '../dominio/datas.js';

// Pacote 67: cartões limpos com menu ⋮ (Arquivar/Desarquivar, Excluir, Selecionar); modo de seleção com barra fixa
// (Arquivar e Excluir em lote); aba Histórico (só leitura) com o registro em texto das pagas que foram excluídas.
export default async function montar(ctx) {
  const { raiz } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidades', voltarPara: '#/dono/prestadores' })}${esqueletos(3)}`);
  let lista; let informadas; let historico;
  try { [lista, informadas, historico] = await Promise.all([listarOportunidades(), listarReservasInformadas(), listarHistorico()]); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  const conferir = new Set(informadas.map((r) => r.oportunidadeId));
  lista = [...lista].sort((a, b) => Number(conferir.has(b.id)) - Number(conferir.has(a.id)));
  const arquivadas = lista.filter((o) => o.arquivada === true);
  let aba = 'ativas'; // 'ativas' | 'arquivadas' | 'historico'
  let selecionando = false;
  let marcadas = new Set();
  const chip = (id, texto) => botao({ texto, pequeno: true, acao: 'aba', dados: { aba: id }, variante: id === aba ? 'primario' : 'secundario' });
  const itensDaAba = () => lista.filter((o) => (o.arquivada === true) === (aba === 'arquivadas'));
  const doItem = (id) => lista.find((o) => o.id === id);

  const cartao = (o) => {
    const situacao = situacaoDaOportunidade(o);
    const estado = conferir.has(o.id) ? selo('Conferir pagamento', 'amarelo') : selo(ROTULOS_STATUS[situacao], TONS_STATUS[situacao] || '');
    const a = acoesDaOportunidade(o);
    const podeMarcar = a.excluir || a.desarquivar; // aberta com pagamento: cancele antes
    const item = itemLista({ acao: selecionando ? (podeMarcar ? 'marcar' : '') : 'abrir', dados: { id: o.id }, titulo: o.servico, sub: `${localDaOportunidade(o)} · ${formatarReais(o.valorCentavos)} · ${o.destinatarios.length} prestador(es)`, abaixo: estado });
    if (selecionando) {
      return html`<div class="item-selecionavel" data-oportunidade="${o.id}"><input type="checkbox" data-acao="marcar" data-id="${o.id}" ${marcadas.has(o.id) ? 'checked' : ''} ${podeMarcar ? '' : 'disabled'} aria-label="Selecionar ${o.servico}">${item}</div>`;
    }
    return html`<div class="cartao-com-menu" data-oportunidade="${o.id}">${item}${botao({ soIcone: true, iconeNome: 'mais-opcoes', variante: 'fantasma', acao: 'menu', dados: { id: o.id }, rotulo: 'Mais opções' })}</div>`;
  };

  function desenhar() {
    const chips = [['ativas', `Ativas (${lista.length - arquivadas.length})`], ...(arquivadas.length ? [['arquivadas', `Arquivadas (${arquivadas.length})`]] : []), ...(historico.length ? [['historico', `Histórico (${historico.length})`]] : [])];
    const itens = aba === 'historico' ? [] : itensDaAba();
    const aptas = itens.filter((o) => acoesDaOportunidade(o).excluir); // aberta com pagamento não entra
    const todasMarcadas = aptas.length > 0 && aptas.every((o) => marcadas.has(o.id));
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Oportunidades', voltarPara: '#/dono/prestadores' })}
      <div class="pilha">
        ${!selecionando && botao({ texto: 'Nova oportunidade', href: '#/dono/oportunidades/nova', bloco: true })}
        ${!selecionando && botao({ texto: 'Enviar formulário ao cliente', variante: 'secundario', bloco: true, acao: 'formulario' })}
        ${!selecionando && botao({ texto: 'Serviços por equipamento', variante: 'secundario', bloco: true, href: '#/dono/servicos-equipamento' })}
        ${chips.length > 1 && !selecionando && html`<div class="chips chips--linha" role="tablist">${chips.map(([id, texto]) => chip(id, texto))}</div>`}
        ${aba === 'historico'
          ? html`<p class="texto-suave">Registro em texto, sem dados do cliente.</p><div class="pilha">${historico.map((h) => { const l = linhasDoHistorico(h); return itemLista({ titulo: l.titulo, sub: l.sub }); })}</div>`
          : itens.length === 0
            ? estadoVazio({ icone: 'info', titulo: aba === 'arquivadas' ? 'Nenhuma arquivada' : 'Nenhuma oportunidade ainda', texto: aba === 'arquivadas' ? 'As oportunidades que você arquivar aparecem aqui.' : 'Quando um cliente pedir um serviço, cadastre aqui e escolha quem recebe.' })
            : html`
              ${selecionando && html`<div class="linha-cartao"><label class="item-selecionavel"><input type="checkbox" data-acao="todas" ${todasMarcadas ? 'checked' : ''}><strong>Selecionar todas</strong></label>${botao({ texto: 'Cancelar', pequeno: true, variante: 'secundario', acao: 'cancelar-selecao' })}</div>`}
              <div class="pilha">${itens.map(cartao)}</div>`}
        ${selecionando && html`<div class="barra-selecao"><strong>${marcadas.size === 0 ? 'Nenhuma selecionada' : marcadas.size === 1 ? '1 selecionada' : `${marcadas.size} selecionadas`}</strong>
          <div class="barra-selecao__botoes">${botao({ texto: aba === 'arquivadas' ? 'Desarquivar' : 'Arquivar', variante: 'secundario', acao: 'lote-arquivar', desabilitado: marcadas.size === 0 })}${botao({ texto: 'Excluir', variante: 'perigo', acao: 'lote-excluir', desabilitado: marcadas.size === 0 })}</div></div>`}
      </div>`);
  }
  desenhar();

  // --- ações (um cartão ou várias) ---
  async function arquivarLote(ids, arquivar, el) {
    await comCarregando(el, async () => {
      try {
        await arquivarOportunidades(ids, arquivar);
        toast(arquivar ? (ids.length > 1 ? `${ids.length} arquivadas. Veja em "Arquivadas".` : 'Arquivada. Veja em "Arquivadas".') : (ids.length > 1 ? 'Voltaram para a lista.' : 'Voltou para a lista.'), 'sucesso');
        ctx.recarregar();
      } catch (erro) { mostrarErro(erro); }
    });
  }
  async function excluirLote(ids, el) {
    const alvos = ids.map(doItem).filter(Boolean);
    const { comRegistro, completas } = resumoDaExclusao(alvos);
    const pendentes = alvos.filter((o) => conferir.has(o.id)).length;
    const linhas = [
      comRegistro > 0 && (completas > 0 ? `${comRegistro} deixa${comRegistro > 1 ? 'm' : ''} uma linha no Histórico. ${completas} some${completas > 1 ? 'm' : ''} por completo.` : `${comRegistro > 1 ? 'Ficam' : 'Fica'} só ${comRegistro > 1 ? 'as linhas' : 'a linha'} no Histórico.`),
      comRegistro === 0 && (alvos.length > 1 ? 'Somem por completo.' : 'Some por completo.'),
      'Os dados do cliente são apagados. Não dá para desfazer.',
      pendentes > 0 && 'Atenção: há pagamento esperando conferência. Se o prestador já pagou, devolva o Pix por fora do app.',
    ].filter(Boolean).join(' ');
    const sim = await confirmar({ titulo: alvos.length === 1 ? 'Excluir esta oportunidade?' : `Excluir ${alvos.length} oportunidades?`, mensagem: linhas, confirmar: alvos.length === 1 ? 'Sim, excluir' : `Sim, excluir ${alvos.length}`, cancelar: 'Voltar', perigo: true });
    if (!sim) return;
    await comCarregando(el, async () => {
      try {
        const r = await excluirOportunidades(ids);
        const partes = [r.excluidas === 1 ? '1 excluída' : `${r.excluidas} excluídas`, r.noHistorico > 0 && `${r.noHistorico} ${r.noHistorico === 1 ? 'ficou' : 'ficaram'} no Histórico`].filter(Boolean).join(' · ');
        if (r.falhas.length) mostrarErro(r.falhas[0].erro); else toast(`${partes}.`, 'sucesso');
        ctx.recarregar();
      } catch (erro) { mostrarErro(erro); }
    });
  }

  /** Formulário do dono (Pacote 75): gera o link, que o dono manda ao cliente ou a um prestador sem login (que repassa ao cliente). */
  async function enviarFormulario(el) {
    const whatsapp = normalizarWhatsappBR(sessao.vinculo?.telefone || '');
    if (!whatsapp) { toast('Cadastre o seu WhatsApp em Ferramentas > Enviar horários ao cliente. É nele que o pedido chega.', 'erro'); return; }
    await comCarregando(el, async () => {
      try {
        const link = await linkDeHorariosParaEnviar({
          base: enderecoBaseDoApp(window.location.href), empresaId: empresaId(), empresa: 'Meu Técnico', whatsapp, dias: [], geradoEm: hojeISO(new Date()),
          modo: 'dono', catalogo: textoDoCatalogo(await catalogoPadraoDoApp()),
        });
        const mensagem = mensagemDoFormularioDoDono({ link });
        const janela = criarJanela();
        janela.setAttribute('aria-labelledby', 'janela-titulo');
        janela.innerHTML = String(html`
          <h2 id="janela-titulo">Formulário pronto</h2>
          <p class="texto-suave">Mande ao cliente, ou a um prestador (mesmo sem login) para ele repassar ao cliente. O pedido preenchido chega no seu WhatsApp e abre a nova oportunidade já preenchida.</p>
          <div class="mensagem-previa">${mensagem}</div>
          <div class="janela__acoes">
            ${botao({ texto: 'Enviar no WhatsApp', variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true, externo: true, href: linkWhatsapp('', mensagem) })}
            <button type="button" class="botao botao--bloco botao--secundario" data-fechar>Fechar</button>
          </div>`);
        janela.addEventListener('click', (e) => { if (e.target.closest('[data-fechar]')) janela.close(); });
        janela.addEventListener('close', () => janela.remove());
        janela.showModal();
      } catch (erro) { mostrarErro(erro); }
    });
  }

  aoClicar(raiz, {
    formulario: (el) => enviarFormulario(el),
    abrir: (el) => { location.hash = `#/dono/oportunidades/${el.dataset.id}`; },
    aba: (el) => { aba = el.dataset.aba; marcadas = new Set(); desenhar(); },
    menu: async (el) => {
      const o = doItem(el.dataset.id);
      const a = acoesDaOportunidade(o);
      const dica = a.motivo;
      const escolha = await escolher({ titulo: o.servico, opcoes: [
        ...(a.arquivar ? [{ id: 'arquivar', rotulo: 'Arquivar' }] : []),
        ...(a.desarquivar ? [{ id: 'desarquivar', rotulo: 'Desarquivar' }] : []),
        ...(!a.arquivar && !a.desarquivar ? [{ id: 'x1', rotulo: 'Arquivar', desativado: true, dica }] : []),
        a.excluir ? { id: 'excluir', rotulo: 'Excluir', perigo: true } : { id: 'x2', rotulo: 'Excluir', desativado: true, dica },
        { id: 'selecionar', rotulo: 'Selecionar' },
      ], cancelar: 'Fechar' });
      if (escolha === 'arquivar') arquivarLote([o.id], true, el);
      else if (escolha === 'desarquivar') arquivarLote([o.id], false, el);
      else if (escolha === 'excluir') excluirLote([o.id], el);
      else if (escolha === 'selecionar') { selecionando = true; marcadas = new Set(acoesDaOportunidade(o).excluir || acoesDaOportunidade(o).desarquivar ? [o.id] : []); desenhar(); }
    },
    marcar: (el) => { const id = el.dataset.id; const liga = el.tagName === 'INPUT' ? el.checked : !marcadas.has(id); if (liga) marcadas.add(id); else marcadas.delete(id); desenhar(); },
    todas: (el) => { marcadas = el.checked ? new Set(itensDaAba().filter((o) => acoesDaOportunidade(o).excluir).map((o) => o.id)) : new Set(); desenhar(); },
    'cancelar-selecao': () => { selecionando = false; marcadas = new Set(); desenhar(); },
    'lote-arquivar': (el) => arquivarLote([...marcadas], aba !== 'arquivadas', el),
    'lote-excluir': (el) => excluirLote([...marcadas], el),
  });
}
