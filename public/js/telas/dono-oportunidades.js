// =============================================================================
// TELA: Painel do dono — Oportunidades (lista) — Pacote 54
// =============================================================================
import { html, mostrar, aoClicar } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, estadoVazio, selo, itemLista } from '../nucleo/componentes.js';
import { mostrarFalha, seta } from './_auxiliar-admin.js';
import { listarOportunidades } from '../servicos/oportunidades.js';
import { ROTULOS_STATUS, TONS_STATUS, localDaOportunidade } from '../dominio/oportunidades.js';
import { formatarReais } from '../dominio/dinheiro.js';

export default async function montar(ctx) {
  const { raiz } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Oportunidades', voltarPara: '#/dono/prestadores' })}${esqueletos(3)}`);
  let lista;
  try { lista = await listarOportunidades(); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Oportunidades', voltarPara: '#/dono/prestadores' })}
    <div class="pilha">
      ${botao({ texto: 'Nova oportunidade', href: '#/dono/oportunidades/nova', bloco: true })}
      ${lista.length === 0
        ? estadoVazio({ icone: 'info', titulo: 'Nenhuma oportunidade ainda', texto: 'Quando um cliente pedir um serviço, cadastre aqui e envie aos prestadores.' })
        : html`<div class="pilha">${lista.map((o) => itemLista({
          acao: 'abrir', dados: { id: o.id }, avatarNome: o.servico, titulo: o.servico,
          sub: `${localDaOportunidade(o)} · ${formatarReais(o.valorCentavos)} · ${o.destinatarios.length} prestador(es)`,
          direita: html`${selo(ROTULOS_STATUS[o.status] || o.status, TONS_STATUS[o.status] || '')}${seta}`,
        }))}</div>`}
    </div>`);
  aoClicar(raiz, { abrir: (el) => { location.hash = `#/dono/oportunidades/${el.dataset.id}`; } });
}
