// =============================================================================
// PROPAGANDA NA ABERTURA (Pacote 89)
// =============================================================================
// Ao abrir o app (uma vez por abertura, para quem já está dentro da empresa) aparece
// UMA propaganda: a mais recente que está no ar. Botão verde -> WhatsApp da loja
// com a mensagem pronta. "Fechar e continuar" e o ✕ fecham e o app segue normal.
// Qualquer falha aqui é silenciosa: propaganda nunca atrapalha o uso do app.
// =============================================================================

import { html, criarJanela } from '../nucleo/ui.js';
import { icone } from '../nucleo/icones.js';
import { sessao, aoMudarSessao } from '../nucleo/sessao.js';
import { listarPropagandasAtivas, contarAbertura, contarToque } from '../servicos/propagandas.js';
import { escolherPropaganda, linkDaPropaganda } from '../dominio/propaganda.js';

let jaMostrou = false;

/** Desenha a propaganda. previa=true: é a pré-visualização do dono (não conta nada). */
export function mostrarPropaganda(p, { previa = false } = {}) {
  const link = linkDaPropaganda(p);
  const janela = criarJanela();
  janela.classList.add('propaganda');
  janela.setAttribute('aria-label', 'Propaganda de loja parceira');
  janela.innerHTML = String(html`
    <div class="propaganda__topo">
      <span class="propaganda__logo">${icone('floco', 40)}</span>
      <div class="propaganda__marca">
        <div class="propaganda__nome">Meu <span>Técnico</span></div>
        <div class="propaganda__lema">Seu parceiro em refrigeração</div>
      </div>
      <button type="button" class="propaganda__fechar-x" data-fechar aria-label="Fechar">${icone('x', 22)}</button>
    </div>
    <div class="propaganda__cartao">
      <div class="propaganda__foto">
        <img src="${p.imagem}" alt="" />
        <div class="propaganda__etiqueta">OFERTA DO<strong>PARCEIRO</strong></div>
      </div>
      <h2 class="propaganda__titulo">${p.titulo}</h2>
      <p class="propaganda__texto">${p.texto}</p>
      <a class="propaganda__botao" data-toque href="${link || '#'}" target="_blank" rel="noopener noreferrer">${icone('whatsapp', 30)}<span>CONHECER OFERTAS</span></a>
      <p class="propaganda__legenda">Publicidade · ${p.nomeLoja}</p>
    </div>
    <button type="button" class="propaganda__fechar" data-fechar>Fechar e continuar</button>`);
  janela.addEventListener('click', (e) => {
    if (e.target.closest('[data-fechar]')) { janela.close(); return; }
    if (e.target.closest('[data-toque]')) {
      if (!previa && p.id) contarToque(p.id);
      janela.close();
    }
  });
  janela.addEventListener('close', () => janela.remove());
  janela.showModal();
  if (!previa && p.id) contarAbertura(p.id);
  return janela;
}

async function tentarMostrar() {
  try {
    const propaganda = escolherPropaganda(await listarPropagandasAtivas());
    if (propaganda) mostrarPropaganda(propaganda);
  } catch { /* sem propaganda, o app segue */ }
}

/** Chamada uma vez na abertura. Espera a sessão estar pronta (conta com empresa) e mostra só uma vez. */
export function mostrarPropagandaDaAbertura() {
  const tentar = () => {
    if (jaMostrou || sessao.estado !== 'pronto') return false;
    jaMostrou = true;
    tentarMostrar();
    return true;
  };
  if (tentar()) return;
  const parar = aoMudarSessao(() => { if (tentar()) parar(); });
}
