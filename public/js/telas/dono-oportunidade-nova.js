// =============================================================================
// TELA: Painel do dono — Nova oportunidade (#/dono/oportunidades/nova) — Pacote 54
// =============================================================================
// Passo 1: o que o cliente pediu (+ contato dele, que só o dono vê). Passo 2: o app SUGERE os prestadores Ligados que
// fazem o serviço e atendem a cidade; o dono confirma/ajusta. Ao criar, abre a oportunidade (onde estão os links).
// =============================================================================
import { html, mostrar, aoClicar, aoEnviar, lerCampos, mostrarErrosNosCampos, limparErrosGerais, comCarregando } from '../nucleo/ui.js';
import { cabecalho, campoTexto, campoTextoLongo, botao, aviso, esqueletos, selo } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { listarPrestadores } from '../servicos/prestadores.js';
import { criarOportunidade } from '../servicos/oportunidades.js';
import { validarOportunidade, sugerirPrestadores, localDaOportunidade, MAXIMO_SERVICO, MAXIMO_CIDADE, MAXIMO_BAIRRO, MAXIMO_RESUMO, MAXIMO_DESTINATARIOS } from '../dominio/oportunidades.js';
import { formatarReais } from '../dominio/dinheiro.js';
import { mascararTelefoneDigitando } from '../dominio/telefone.js';
import { traduzirErro } from '../nucleo/erros.js';

export default async function montar(ctx) {
  const { raiz, ir } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Nova oportunidade', voltarPara: '#/dono/oportunidades' })}${esqueletos(3)}`);
  let prestadores;
  try { prestadores = await listarPrestadores(); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  const servicosConhecidos = [...new Set(prestadores.filter((p) => p.naRede !== false).flatMap((p) => p.servicos))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  let ficha = { servico: '', cidade: '', bairro: '', resumo: '', valor: '', clienteNome: '', clienteWhatsapp: '' };

  function passo1() {
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Nova oportunidade', voltarPara: '#/dono/oportunidades' })}
      <form id="form-op" class="formulario" novalidate>
        <div data-erros-gerais></div>
        <div class="campo" data-campo="servico">
          <label class="campo__rotulo" for="campo-servico">Serviço pedido</label>
          <input class="campo__entrada" id="campo-servico" name="servico" list="lista-servicos-op" value="${ficha.servico}" maxlength="${MAXIMO_SERVICO}" autocomplete="off" placeholder="Instalação de split" />
          <datalist id="lista-servicos-op">${servicosConhecidos.map((s) => html`<option value="${s}"></option>`)}</datalist>
        </div>
        ${campoTexto({ nome: 'cidade', rotulo: 'Cidade', valor: ficha.cidade, maximo: MAXIMO_CIDADE, autocompletar: 'off' })}
        ${campoTexto({ nome: 'bairro', rotulo: 'Bairro', opcional: true, valor: ficha.bairro, maximo: MAXIMO_BAIRRO, autocompletar: 'off' })}
        ${campoTextoLongo({ nome: 'resumo', rotulo: 'Resumo do pedido', opcional: true, valor: ficha.resumo, maximo: MAXIMO_RESUMO, linhas: 3, placeholder: 'Sem dados pessoais do cliente.' })}
        ${campoTexto({ nome: 'valor', rotulo: 'Valor da indicação (R$)', valor: ficha.valor, modo: 'decimal', placeholder: '40,00', ajuda: 'O prestador paga este valor para receber o contato do cliente.' })}
        <h3>Contato do cliente</h3>
        ${campoTexto({ nome: 'clienteNome', rotulo: 'Nome do cliente', valor: ficha.clienteNome, autocompletar: 'off' })}
        ${campoTexto({ nome: 'clienteWhatsapp', rotulo: 'WhatsApp do cliente', tipo: 'tel', modo: 'tel', valor: ficha.clienteWhatsapp, placeholder: '(11) 91234-5678', ajuda: 'Só você vê. O prestador recebe depois do pagamento.' })}
        ${botao({ texto: 'Ver prestadores sugeridos', tipo: 'submit', bloco: true })}
      </form>`);
    const form = raiz.querySelector('#form-op');
    form.elements.clienteWhatsapp.addEventListener('input', (e) => { e.target.value = mascararTelefoneDigitando(e.target.value); });
    aoEnviar(form, async () => {
      limparErrosGerais(form);
      ficha = lerCampos(form);
      const r = validarOportunidade(ficha);
      if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
      passo2(r);
    });
  }

  function passo2(r) {
    const itens = sugerirPrestadores(prestadores, r.dados);
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Quem recebe?', voltarPara: '#/dono/oportunidades/nova' })}
      <form id="form-dest" class="formulario" novalidate>
        <div data-erros-gerais></div>
        <section class="cartao pilha pilha--pequena">
          <strong>${r.dados.servico}</strong>
          <span class="texto-suave">${localDaOportunidade(r.dados)} · indicação ${formatarReais(r.dados.valorCentavos)}</span>
        </section>
        ${itens.length === 0
          ? aviso({ tom: 'amarelo', titulo: 'Nenhum prestador Ligado na rede', texto: 'Quando houver prestadores ligados, eles aparecem aqui.' })
          : html`<p class="texto-suave">Marquei quem faz o serviço e atende a cidade. Ajuste se quiser.</p>
            <div class="pilha" data-campo="destinatarios">${itens.map((i) => html`
              <label class="cartao linha linha--entre">
                <span class="pilha pilha--pequena">
                  <strong>${i.prestador.nome}</strong>
                  <span class="texto-pequeno texto-suave">${i.prestador.atende} · ${i.prestador.servicos.join(', ')}</span>
                  ${i.sugerido ? selo('Sugerido', 'verde') : selo(i.motivo, '')}
                </span>
                <input type="checkbox" name="dest" value="${i.prestador.id}" ${i.sugerido ? 'checked' : ''} aria-label="Enviar para ${i.prestador.nome}" />
              </label>`)}</div>`}
        ${botao({ texto: 'Criar oportunidade', tipo: 'submit', bloco: true })}
        ${botao({ texto: 'Voltar e editar', variante: 'secundario', acao: 'voltar', bloco: true })}
      </form>`);
    const form = raiz.querySelector('#form-dest');
    aoClicar(raiz, { voltar: () => passo1() });
    aoEnviar(form, async () => {
      limparErrosGerais(form);
      const escolhidos = [...form.querySelectorAll('input[name=dest]:checked')].map((i) => i.value);
      if (escolhidos.length === 0) { mostrarErrosNosCampos(form, { destinatarios: 'Marque pelo menos um prestador.' }); return; }
      if (escolhidos.length > MAXIMO_DESTINATARIOS) { mostrarErrosNosCampos(form, { destinatarios: `No máximo ${MAXIMO_DESTINATARIOS} prestadores por oportunidade.` }); return; }
      await comCarregando(form.querySelector('[type="submit"]'), async () => {
        try {
          const id = await criarOportunidade(r.dados, r.contato, escolhidos);
          ir(`/dono/oportunidades/${id}`);
        } catch (erro) { mostrarErrosNosCampos(form, { geral: traduzirErro(erro) }); }
      });
    });
  }
  passo1();
}
