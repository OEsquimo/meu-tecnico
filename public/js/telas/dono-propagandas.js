// =============================================================================
// TELA: Painel do dono — Propaganda (Pacote 89)
// =============================================================================
// O dono cadastra as propagandas das lojas parceiras (aparecem ao abrir o app):
// loja, foto (enviada do celular), título, texto, WhatsApp, período e ativar/desativar.
// Mostra também quantas vezes abriu e quantos toques teve o botão.
// =============================================================================

import { html, mostrar, aoClicar, aoEnviar, lerCampos, mostrarErrosNosCampos, limparErros, limparErrosGerais, comCarregando, toast, confirmar, mostrarErro, avancarEntreCampos } from '../nucleo/ui.js';
import { cabecalho, botao, campoTexto, campoTextoLongo, interruptor, itemLista, selo, estadoVazio, esqueletos } from '../nucleo/componentes.js';
import { listarPropagandas, salvarPropaganda, excluirPropaganda } from '../servicos/propagandas.js';
import { validarPropaganda, situacaoDaPropaganda, ROTULO_SITUACAO, LIMITE_IMAGEM, LIMITES } from '../dominio/propaganda.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { formatarDataBR, hojeISO, somarDias } from '../dominio/datas.js';
import { traduzirErro } from '../nucleo/erros.js';
import { mostrarFalha, seta } from './_auxiliar-admin.js';
import { mostrarPropaganda } from './propaganda-abertura.js';

const TOM = { 'no-ar': 'verde', agendada: 'azul', encerrada: '', desativada: '' };

/** Lê a foto escolhida e devolve um texto "data:image/jpeg;base64,..." pequeno o bastante para o cadastro. */
export async function reduzirFoto(arquivo, { lado: ladoInicial = 900, limite = LIMITE_IMAGEM - 2000 } = {}) {
  // Lê como "data:" (a política de segurança do app não deixa abrir imagem "blob:").
  const url = await new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result));
    leitor.onerror = () => rejeitar(new Error('foto-invalida'));
    leitor.readAsDataURL(arquivo);
  });
  {
    const img = await new Promise((resolver, rejeitar) => {
      const i = new Image();
      i.onload = () => resolver(i);
      i.onerror = () => rejeitar(new Error('foto-invalida'));
      i.src = url;
    });
    let lado = ladoInicial;
    for (let tentativa = 0; tentativa < 6; tentativa += 1) {
      const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const tela = document.createElement('canvas');
      tela.width = Math.max(1, Math.round(img.naturalWidth * escala));
      tela.height = Math.max(1, Math.round(img.naturalHeight * escala));
      const c = tela.getContext('2d');
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, tela.width, tela.height);
      c.drawImage(img, 0, 0, tela.width, tela.height);
      for (const qualidade of [0.82, 0.7, 0.58, 0.46]) {
        const texto = tela.toDataURL('image/jpeg', qualidade);
        if (texto.length <= limite) return texto;
      }
      lado = Math.round(lado * 0.75);
    }
    throw new Error('foto-grande');
  }
}

export default async function montar(ctx) {
  const { raiz } = ctx;
  const topo = cabecalho({ titulo: 'Propaganda', subtitulo: 'Lojas parceiras na abertura do app' });
  let lista = [];
  let aberto = null; // formulário aberto: { novo, p, form, dadosDaTela, imagem() }

  async function carregar() {
    mostrar(raiz, html`${topo}${esqueletos(3)}`);
    try {
      lista = await listarPropagandas();
      if (!ctx.ativo()) return;
      desenharLista();
    } catch (erro) {
      if (ctx.ativo()) mostrarFalha(raiz, erro, carregar);
    }
  }

  function desenharLista() {
    const hoje = hojeISO();
    mostrar(raiz, html`
      ${topo}
      <div class="pilha">
        ${botao({ texto: 'Nova propaganda', iconeNome: 'mais', acao: 'nova', bloco: true })}
        ${lista.length === 0 ? estadoVazio({ icone: 'estrela', titulo: 'Nenhuma propaganda', texto: 'Cadastre a primeira. Quem estiver no ar aparece ao abrir o app (a mais recente).' }) : html`
          <div class="lista pilha pilha--pequena">
            ${lista.map((p) => {
              const s = situacaoDaPropaganda(p, hoje);
              return itemLista({
                acao: 'editar', dados: { id: p.id },
                titulo: p.titulo, sub: `${p.nomeLoja} · ${formatarDataBR(p.inicio)} a ${formatarDataBR(p.fim)}`,
                abaixo: html`<span class="propaganda-numeros">Abriu ${p.aberturas || 0} ${(p.aberturas || 0) === 1 ? 'vez' : 'vezes'} · ${p.toques || 0} ${(p.toques || 0) === 1 ? 'toque' : 'toques'} no botão</span>`,
                inativo: s !== 'no-ar', direita: html`${selo(ROTULO_SITUACAO[s], TOM[s])}${seta}`,
              });
            })}
          </div>`}
      </div>`);
  }

  function desenharFormulario(propaganda) {
    const novo = !propaganda;
    const hoje = hojeISO();
    const p = propaganda || { nomeLoja: '', titulo: '', texto: '', whatsapp: '', inicio: hoje, fim: somarDias(hoje, 30), ativa: true, imagem: '' };
    let imagem = p.imagem || '';
    mostrar(raiz, html`
      <header class="cabecalho"><button type="button" class="cabecalho__voltar" data-acao="voltar-lista" aria-label="Voltar">‹</button>
        <div class="cabecalho__textos"><h1 class="titulo-tela" tabindex="-1" id="titulo-da-tela">${novo ? 'Nova propaganda' : p.titulo}</h1></div></header>
      <form id="form-propaganda" class="formulario" novalidate>
        <div data-erros-gerais></div>
        ${campoTexto({ nome: 'nomeLoja', rotulo: 'Nome da loja', valor: p.nomeLoja, maximo: LIMITES.nomeLoja })}
        <div class="campo" data-campo="imagem">
          <label class="campo__rotulo" for="campo-foto">Foto da propaganda</label>
          <div data-previa-foto>${imagem ? html`<img class="propaganda-previa" src="${imagem}" alt="Foto escolhida" />` : ''}</div>
          <input class="campo__entrada" id="campo-foto" type="file" accept="image/*" />
          <p class="campo__ajuda">Escolha da galeria só a foto dos produtos. O título e o texto vêm dos campos abaixo.</p>
        </div>
        ${campoTexto({ nome: 'titulo', rotulo: 'Título', valor: p.titulo, maximo: LIMITES.titulo, placeholder: 'Tudo para refrigeração!' })}
        ${campoTextoLongo({ nome: 'texto', rotulo: 'Texto promocional', valor: p.texto, maximo: LIMITES.texto, linhas: 3 })}
        ${campoTexto({ nome: 'whatsapp', rotulo: 'WhatsApp da loja', tipo: 'tel', modo: 'tel', valor: p.whatsapp ? formatarTelefone(p.whatsapp) : '', placeholder: '(11) 91234-5678' })}
        ${campoTexto({ nome: 'inicio', rotulo: 'Primeiro dia no ar', tipo: 'date', valor: p.inicio })}
        ${campoTexto({ nome: 'fim', rotulo: 'Último dia no ar', tipo: 'date', valor: p.fim })}
        ${interruptor({ nome: 'ativa', titulo: 'Propaganda ativada', descricao: 'Desativada, não aparece para ninguém, mesmo dentro do período.', marcado: p.ativa === true })}
        ${botao({ texto: 'Salvar propaganda', tipo: 'submit', bloco: true })}
        ${botao({ texto: 'Ver como fica', variante: 'secundario', acao: 'previa', bloco: true })}
        ${!novo ? botao({ texto: 'Excluir propaganda', variante: 'perigo', iconeNome: 'lixeira', acao: 'excluir', bloco: true }) : ''}
      </form>`);

    const form = raiz.querySelector('#form-propaganda');
    avancarEntreCampos(form);
    const dadosDaTela = () => {
      const c = lerCampos(form);
      return { ...c, ativa: c.ativa === true || c.ativa === 'on' };
    };

    form.querySelector('#campo-foto').addEventListener('change', async (e) => {
      const arquivo = e.target.files && e.target.files[0];
      if (!arquivo) return;
      try {
        imagem = await reduzirFoto(arquivo);
        form.querySelector('[data-previa-foto]').innerHTML = String(html`<img class="propaganda-previa" src="${imagem}" alt="Foto escolhida" />`);
        limparErros(form);
      } catch {
        mostrarErrosNosCampos(form, { imagem: 'Não consegui usar essa foto. Escolha outra.' });
      }
    });

    aoEnviar(form, async () => {
      limparErrosGerais(form);
      const r = validarPropaganda(dadosDaTela(), imagem);
      if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
      await comCarregando(form.querySelector('[type="submit"]'), async () => {
        try {
          await salvarPropaganda(novo ? null : p.id, r.dados);
          toast('Propaganda salva.', 'sucesso');
          await carregar();
        } catch (erro) { mostrarErrosNosCampos(form, { geral: traduzirErro(erro) }); }
      });
    });

    aberto = { novo, p, form, dadosDaTela, imagem: () => imagem };
  }

  aoClicar(raiz, {
    nova: () => desenharFormulario(null),
    editar: (el) => desenharFormulario(lista.find((x) => x.id === el.dataset.id)),
    'voltar-lista': () => desenharLista(),
    previa: () => {
      const { novo, p, form, dadosDaTela, imagem } = aberto;
      const r = validarPropaganda(dadosDaTela(), imagem());
      if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
      mostrarPropaganda({ ...r.dados, id: novo ? null : p.id }, { previa: true });
    },
    excluir: async (el) => {
      if (!await confirmar({ titulo: 'Excluir esta propaganda?', mensagem: 'Ela some do app e os números de abertura e toques se perdem. Para só tirar do ar, use "Propaganda ativada".', confirmar: 'Excluir', perigo: true })) return;
      await comCarregando(el, async () => {
        try { await excluirPropaganda(aberto.p.id); toast('Propaganda excluída.', 'sucesso'); await carregar(); } catch (e) { mostrarErro(e); }
      });
    },
  });

  await carregar();
}
