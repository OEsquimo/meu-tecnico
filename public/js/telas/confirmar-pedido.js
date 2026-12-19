// =============================================================================
// JANELA "Confirmar pedido" (Agendar, só administrador) — Pacote 74
// =============================================================================
// O pedido do cliente chega por aparelho ("Ar condicionado 12.000 BTUs: Limpeza, Carga de gás"). Aqui o administrador só CONFERE:
//   * cliente já cadastrado: cada item do pedido vem com o aparelho cadastrado de mesma capacidade (sugestão) ou "Novo aparelho";
//   * cliente novo (sem cadastro): cartão com os dados do pedido (nome, WhatsApp, endereço) e "Editar"; ao confirmar,
//     cria o cliente, o endereço e os aparelhos ("Aparelho 1", "Aparelho 2"... com nome editável; tipo "Outro", BTUs e o
//     equipamento na descrição: o técnico completa os dados na visita).
// Devolve: null (cancelou) | { editar: true } (abrir o cadastro completo) | { usarCliente } (já existia um parecido)
//          | { cliente, enderecoId, aparelhoIds } (pronto: o Agendar monta os cartões).
// =============================================================================

import { html, criarJanela, comCarregando, escolher } from '../nucleo/ui.js';
import { botao } from '../nucleo/componentes.js';
import { traduzirErro } from '../nucleo/erros.js';
import { criarCliente, buscarCliente, listarClientes } from '../servicos/clientes.js';
import { criarAparelho } from '../servicos/aparelhos.js';
import { validarCliente } from '../dominio/validacoes.js';
import { novoEndereco, linhaDoEndereco } from '../dominio/endereco.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { resumoDoAparelho } from '../dominio/aparelhos.js';
import { acharClientesParecidos, textoDoAvisoDeCliente } from '../dominio/duplicidade.js';
import { sugerirAparelhos, itensParaEscolher, descricaoDoAparelhoNovo } from '../dominio/pedido-aparelhos.js';
import { textoDosServicosDoAparelho, titulosDoAparelhoDoPedido, nomeSugeridoDoAparelho } from '../dominio/link-horarios.js';
import { ACESSOS } from '../dominio/catalogo-servicos.js';

/**
 * @param {object} o
 * @param {object} o.pedido    pedido lido do link (com `aparelhos`)
 * @param {object|null} o.cliente   cliente já escolhido (ou null: cliente novo)
 * @param {object[]} o.aparelhos    aparelhos cadastrados desse cliente
 * @param {string} o.enderecoId     endereço escolhido do cliente (para os aparelhos novos)
 * @param {string} o.empresaId
 * @param {string} o.uid
 */
export function abrirConfirmarPedido({ pedido, cliente, aparelhos, enderecoId, empresaId, uid }) {
  return new Promise((resolver) => {
    const itens = pedido.aparelhos;
    const sugeridos = cliente ? sugerirAparelhos(itens, aparelhos) : itens.map(() => '');
    const escolher_ = cliente ? itensParaEscolher(itens, aparelhos) : itens.map(() => false); // Pacote 76: dois ou mais iguais, o app não adivinha
    const janela = criarJanela();
    janela.classList.add('janela--lista');
    janela.setAttribute('aria-labelledby', 'janela-titulo');
    const e = pedido.endereco;
    janela.innerHTML = String(html`
      <h2 id="janela-titulo">Confirmar pedido</h2>
      <div class="lista-opcoes confirmar-pedido">
        ${cliente
          ? html`<p class="texto-suave">Cliente: <strong>${cliente.nome}</strong>. Confira o aparelho de cada item.</p>`
          : html`
            <div class="confirmar-pedido__cliente">
              <div class="confirmar-pedido__rotulo">Cliente novo (dados do pedido)</div>
              <div><strong>${pedido.nome || 'Sem nome'}</strong></div>
              ${pedido.whatsapp && html`<div>${formatarTelefone(pedido.whatsapp)}</div>`}
              ${e && html`<div class="texto-suave">${linhaDoEndereco(e)}</div>`}
              ${botao({ texto: 'Editar', variante: 'secundario', pequeno: true, acao: 'editar' })}
            </div>`}
        ${itens.map((item, i) => html`
          <div class="confirmar-pedido__item" data-item="${i}">
            <div class="item-lista__titulo">${nomeSugeridoDoAparelho(i)} · ${titulosDoAparelhoDoPedido(item)}</div>
            <div class="texto-suave texto-pequeno">${textoDosServicosDoAparelho(item)}${item.dificuldade ? ` · Dificuldade: ${ACESSOS[item.dificuldade]}` : ''}</div>
            ${cliente && aparelhos.length > 0 && html`
              <select class="campo__entrada" name="ap-${i}" aria-label="Aparelho cadastrado para o ${nomeSugeridoDoAparelho(i)}">
                ${escolher_[i] && html`<option value="?" selected>Escolha o aparelho</option>`}
                ${aparelhos.map((a) => html`<option value="${a.id}" ${a.id === sugeridos[i] ? html`selected` : ''}>${resumoDoAparelho(a) || 'Aparelho'}</option>`)}
                <option value="" ${sugeridos[i] || escolher_[i] ? '' : html`selected`}>Novo aparelho</option>
              </select>`}
            <input class="campo__entrada" name="nome-${i}" value="${nomeSugeridoDoAparelho(i)}" maxlength="80" aria-label="Nome do ${nomeSugeridoDoAparelho(i)}" ${sugeridos[i] || escolher_[i] ? html`hidden` : ''} />
          </div>`)}
      </div>
      <div data-erro-confirmar role="alert" class="campo__erro"></div>
      <div class="janela__acoes">
        ${botao({ texto: 'Confirmar', bloco: true, acao: 'confirmar' })}
        ${botao({ texto: 'Cancelar', variante: 'secundario', bloco: true, acao: 'cancelar' })}
      </div>`);

    let resultado = null;
    const mostrarErro = (texto) => { janela.querySelector('[data-erro-confirmar]').textContent = texto; };
    const escolhidos = () => itens.map((_, i) => janela.querySelector(`[name="ap-${i}"]`)?.value ?? '');
    // Aparelho cadastrado escolhido: o campo do nome (só para aparelho novo) some.
    janela.addEventListener('change', (ev) => {
      const m = /^ap-(\d+)$/.exec(ev.target.name || '');
      if (m) janela.querySelector(`[name="nome-${m[1]}"]`).hidden = ev.target.value !== '';
    // ("?" = ainda não escolheu: o campo do nome também fica escondido)
    });

    janela.addEventListener('click', async (ev) => {
      const alvo = ev.target.closest('[data-acao]');
      if (!alvo) return;
      if (alvo.dataset.acao === 'cancelar') { janela.close(); return; }
      if (alvo.dataset.acao === 'editar') { resultado = { editar: true }; janela.close(); return; }
      if (alvo.dataset.acao !== 'confirmar') return;
      mostrarErro('');
      const faltando = escolhidos().findIndex((v) => v === '?');
      if (faltando >= 0) { mostrarErro(`Escolha o aparelho do ${nomeSugeridoDoAparelho(faltando)}, ou "Novo aparelho".`); return; }
      await comCarregando(alvo, async () => {
        try {
          let dono = cliente;
          let idDoEndereco = enderecoId;
          if (!dono) {
            const r = validarCliente({
              nome: pedido.nome, whatsapp: pedido.whatsapp, observacoes: pedido.referencia ? `Referência: ${pedido.referencia}` : '',
              enderecos: [{ ...(pedido.endereco || {}), cep: '' }],
            });
            if (!r.valido) { mostrarErro(`Confira os dados do cliente: ${Object.values(r.erros)[0]} Toque em Editar.`); return; }
            const dados = { ...r.dados, enderecos: r.dados.enderecos.map((x) => ({ ...x, id: x.id || novoEndereco().id })) };
            const parecidos = await listarClientes(empresaId).then((lista) => acharClientesParecidos(lista, dados)).catch(() => []);
            if (parecidos.length > 0) {
              const { cliente: achado, motivos } = parecidos[0];
              const escolha = await escolher({
                titulo: 'Esse cliente já existe?',
                mensagem: `Já existe um cliente cadastrado com essas informações: ${achado.nome}. ${textoDoAvisoDeCliente(motivos)} Deseja usar o cadastro existente?`,
                opcoes: [{ id: 'usar', rotulo: 'Usar o cadastro existente' }, { id: 'mesmo', rotulo: 'Cadastrar mesmo assim' }],
                cancelar: 'Voltar e conferir',
              });
              if (!escolha) return;
              if (escolha === 'usar') { resultado = { usarCliente: achado }; janela.close(); return; }
            }
            const id = await criarCliente(empresaId, dados, uid);
            dono = await buscarCliente(empresaId, id);
            idDoEndereco = dados.enderecos[0].id;
          }
          const aparelhoIds = [];
          const doCliente = escolhidos();
          for (let i = 0; i < itens.length; i += 1) {
            if (doCliente[i]) aparelhoIds.push(doCliente[i]);
            else {
              const nomeDigitado = (janela.querySelector(`[name="nome-${i}"]`)?.value || '').trim().slice(0, 80) || nomeSugeridoDoAparelho(i);
              aparelhoIds.push(await criarAparelho(empresaId, dono.id, { tipo: 'outro', nome: nomeDigitado, btus: itens[i].btus, descricao: descricaoDoAparelhoNovo(itens[i]), enderecoId: idDoEndereco || null }));
            }
          }
          resultado = { cliente: dono, enderecoId: idDoEndereco, aparelhoIds };
          janela.close();
        } catch (erro) {
          mostrarErro(traduzirErro(erro));
        }
      });
    });
    janela.addEventListener('close', () => { janela.remove(); resolver(resultado); });
    janela.showModal();
  });
}
