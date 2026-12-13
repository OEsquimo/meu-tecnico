// =============================================================================
// TELA: Prestadores (Beta) — só administrador (#/prestadores) — Pacote 52
// =============================================================================
// Sem perfil (ou que saiu da rede): explica como a rede funciona e leva ao cadastro.
// Com perfil: mostra o perfil e deixa Editar ou Sair da rede (o perfil fica guardado).
// Liberado para todos os planos. O técnico comum não vê.
// =============================================================================

import { textoDoLocal, textoDoRaio } from '../dominio/local.js';
import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos, itemLista } from '../nucleo/componentes.js';
import { empresaId } from '../nucleo/sessao.js';
import { lerPerfil, sairDaRede } from '../servicos/prestadores.js';
import { situacaoDoPerfil, resumoDosServicos, ROTULOS_DA_SITUACAO, TONS_DA_SITUACAO } from '../dominio/prestadores.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { mostrarFalha, seta } from './_auxiliar-admin.js';
import { listarDaEmpresa } from '../servicos/oportunidades.js';
import { ROTULOS_STATUS, TONS_STATUS, localDaOportunidade, situacaoDaOportunidade } from '../dominio/oportunidades.js';
import { formatarReais } from '../dominio/dinheiro.js';

export default async function montar(ctx) {
  const { raiz } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Prestadores', voltarPara: '#/' })}${esqueletos(2)}`);
  let perfil;
  try {
    perfil = await lerPerfil(empresaId());
  } catch (erro) {
    if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar);
    return;
  }
  if (!ctx.ativo()) return;
  const situacao = situacaoDoPerfil(perfil);

  if (situacao === 'sem' || situacao === 'saiu') {
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Prestadores (Beta)', voltarPara: '#/' })}
      <div class="pilha">
        <section class="cartao pilha pilha--pequena">
          <h2>${situacao === 'saiu' ? 'Você saiu da rede' : 'Entre na rede de prestadores'}</h2>
          ${situacao === 'saiu' ? html`<p class="texto-suave">Seus dados ficam guardados. Quando quiser, volte para a rede.</p>` : html`
            <ol class="lista-passos">
              <li>O dono do aplicativo recebe pedidos de clientes.</li>
              <li>Você vê a oportunidade, sem o contato do cliente.</li>
              <li>Quem paga a indicação primeiro recebe o contato.</li>
              <li>Você negocia o serviço direto com o cliente.</li>
            </ol>`}
          ${botao({ texto: situacao === 'saiu' ? 'Voltar para a rede' : 'Criar meu perfil', href: '#/prestadores/perfil', bloco: true })}
        </section>
      </div>`);
    return;
  }

  let oportunidades = [];
  try { oportunidades = await listarDaEmpresa(empresaId()); } catch { oportunidades = []; }
  if (!ctx.ativo()) return;

  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Prestadores (Beta)', voltarPara: '#/' })}
    <div class="pilha">
      ${situacao === 'pausado-dono' && aviso({ tom: 'vermelho', titulo: 'Seu perfil foi pausado pelo dono do aplicativo', texto: 'Você não recebe indicações por enquanto. Fale com ele para voltar.' })}
      ${situacao === 'pausado' && aviso({ tom: 'amarelo', titulo: 'Você pausou as indicações', texto: 'Em "Editar perfil" você liga de novo.' })}
      <section class="cartao pilha pilha--pequena">
        <div class="linha linha--entre"><h2>${perfil.nome}</h2>${selo(ROTULOS_DA_SITUACAO[situacao], TONS_DA_SITUACAO[situacao])}</div>
        ${listaDeDados([
          ['Serviços', resumoDosServicos(perfil)],
          ['Atende', `${textoDoLocal(perfil)} · ${textoDoRaio(perfil)}`],
          ['WhatsApp', formatarTelefone(perfil.whatsapp)],
          ...(perfil.sobre ? [['Sobre', perfil.sobre]] : []),
        ], { empilhada: true })}
        ${botao({ texto: 'Editar perfil', variante: 'secundario', href: '#/prestadores/perfil', bloco: true })}
        ${botao({ texto: 'Sair da rede', variante: 'perigo', acao: 'sair', bloco: true })}
      </section>
      <section class="pilha pilha--pequena">
        <h3>Oportunidades</h3>
        ${oportunidades.length === 0 ? html`<p class="texto-suave">Nenhuma oportunidade enviada para você ainda.</p>` : oportunidades.map((o) => itemLista({
          acao: 'abrir-op', dados: { id: o.id }, avatarNome: o.servico, titulo: o.servico,
          sub: `${localDaOportunidade(o)} · ${formatarReais(o.valorCentavos)}`,
          direita: html`${selo(ROTULOS_STATUS[situacaoDaOportunidade(o)], TONS_STATUS[situacaoDaOportunidade(o)] || '')}${seta}`,
        }))}
      </section>
      <p class="texto-pequeno texto-suave">Ao sair da rede você deixa de receber indicações. O perfil e o histórico ficam guardados.</p>
    </div>`);

  aoClicar(raiz, {
    'abrir-op': (el) => { location.hash = `#/o/${el.dataset.id}`; },
    sair: async (el) => {
      const sim = await confirmar({
        titulo: 'Sair da rede de prestadores?', mensagem: 'Você deixa de receber indicações. Compras e avaliações já feitas ficam guardadas, e você pode voltar quando quiser.',
        confirmar: 'Sim, sair', cancelar: 'Voltar', perigo: true,
      });
      if (!sim) return;
      await comCarregando(el, async () => {
        try {
          await sairDaRede(empresaId());
          toast('Você saiu da rede.', 'sucesso');
          ctx.recarregar();
        } catch (erro) { mostrarErro(erro); }
      });
    },
  });
}
