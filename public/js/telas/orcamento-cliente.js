// =============================================================================
// TELA PÚBLICA: orçamento do cliente (#/q/<código>) — Pacote 91
// =============================================================================
// O cliente abre o link do WhatsApp (sem login), vê o orçamento e toca Aprovar ou Recusar (uma vez). Não aparece telefone nem
// endereço do cliente. Orçamento vencido: explica e oferece falar com a empresa. Depois da decisão mostra o resultado.
// =============================================================================

import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { botao, estadoVazio, esqueletos } from '../nucleo/componentes.js';
import { lerLinkDoOrcamento, decidirNoLinkDoOrcamento } from '../servicos/links-curtos.js';
import { orcamentoDaCopiaPublica, situacaoParaOCliente } from '../dominio/orcamento.js';
import { normalizarWhatsappBR } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';
import { formatarDataBR } from '../dominio/datas.js';
import { folhaDoOrcamento } from './_orcamento-folha.js';

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  mostrar(raiz, html`<div class="pagina-cliente">${esqueletos(2)}</div>`);
  let achado;
  try { achado = await lerLinkDoOrcamento(params.codigo); } catch (erro) {
    if (!ctx.ativo()) return;
    mostrar(raiz, html`<div class="pagina-cliente">${estadoVazio({ icone: 'alerta', titulo: 'Não foi possível abrir', texto: 'A conexão falhou. Verifique a internet e tente de novo.', acao: botao({ texto: 'Tentar de novo', bloco: true, acao: 'de-novo' }) })}</div>`);
    aoClicar(raiz, { 'de-novo': () => ctx.recarregar() });
    return;
  }
  if (!ctx.ativo()) return;
  const o = achado ? orcamentoDaCopiaPublica(achado.copia) : null;
  if (!o) {
    mostrar(raiz, html`<div class="pagina-cliente">${estadoVazio({ icone: 'alerta', titulo: 'Orçamento não encontrado', texto: 'Este link não existe ou já foi desativado. Peça um novo link à empresa que enviou.' })}</div>`);
    return;
  }

  let decisao = achado.decisao;
  const whatsappDaEmpresa = o.telefone ? normalizarWhatsappBR(o.telefone) : '';
  const falar = whatsappDaEmpresa ? botao({ texto: `Falar com ${o.empresa || 'a empresa'}`, iconeNome: 'whatsapp', variante: 'secundario', bloco: true, href: linkWhatsapp(whatsappDaEmpresa, `Olá! Sobre o orçamento ${o.numero}.`), externo: true }) : '';

  function desenhar() {
    const s = situacaoParaOCliente({ validoAte: o.validoAte, decisao });
    const avisoFinal = {
      aprovado: html`<div class="aviso aviso--verde"><strong>Orçamento aprovado!</strong><br />${o.empresa || 'A empresa'} foi avisada e vai combinar o dia e o horário com você.</div>`,
      recusado: html`<div class="aviso"><strong>Você recusou este orçamento.</strong><br />Se mudar de ideia, fale com ${o.empresa || 'a empresa'}.</div>`,
      vencido: html`<div class="aviso aviso--amarelo"><strong>Este orçamento venceu${o.validoAte ? ` em ${formatarDataBR(o.validoAte)}` : ''}.</strong><br />Peça à empresa para renová-lo: os valores podem ser mantidos.</div>`,
    }[s] || '';
    mostrar(raiz, html`
      <div class="pagina-cliente">
        <div class="pagina-cliente__marca">${o.empresa}</div>
        <h1 class="pagina-cliente__titulo">Seu orçamento</h1>
        ${folhaDoOrcamento(o, { empresa: o.empresa, logo: achado.logo, emitido: o.emitidoEm ? formatarDataBR(o.emitidoEm) : '' })}
        ${s === 'aberto' && o.validoAte ? html`<p class="texto-suave">Válido até ${formatarDataBR(o.validoAte)}.</p>` : ''}
        ${avisoFinal}
        ${s === 'aberto' ? html`<div class="pilha">
          ${botao({ texto: 'Aprovar orçamento', iconeNome: 'check', bloco: true, acao: 'aprovar' })}
          ${botao({ texto: 'Recusar', variante: 'secundario', bloco: true, acao: 'recusar' })}
        </div>` : ''}
        ${falar}
      </div>`);
  }

  async function decidir(el, valor) {
    const sim = await confirmar({
      titulo: valor === 'aprovado' ? 'Aprovar este orçamento?' : 'Recusar este orçamento?',
      mensagem: valor === 'aprovado' ? `${o.empresa || 'A empresa'} será avisada. Você não poderá mudar depois por aqui.` : 'A empresa será avisada. Você não poderá mudar depois por aqui.',
      confirmar: valor === 'aprovado' ? 'Sim, aprovar' : 'Sim, recusar', cancelar: 'Voltar', perigo: valor === 'recusado',
    });
    if (!sim) return;
    await comCarregando(el, async () => {
      try { await decidirNoLinkDoOrcamento(params.codigo, valor); } catch (erro) { mostrarErro(erro); return; }
      decisao = valor;
      toast(valor === 'aprovado' ? 'Orçamento aprovado.' : 'Resposta enviada.', 'sucesso');
      desenhar();
    });
  }

  desenhar();
  aoClicar(raiz, { aprovar: (el) => decidir(el, 'aprovado'), recusar: (el) => decidir(el, 'recusado') });
}
