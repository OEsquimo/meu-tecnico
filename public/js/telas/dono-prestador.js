// =============================================================================
// TELA: Painel do dono — um prestador (#/dono/prestadores/ID) — Pacote 52
// =============================================================================
// O dono vê os dados, fala com o prestador pelo WhatsApp e PAUSA/LIGA. Não edita o perfil de quem tem login.
// Pacote 67: o prestador SEM LOGIN (cadastrado pelo dono) também pode ser excluído; o Histórico continua com o nome dele.
// =============================================================================

import { textoDoLocal, textoDoRaio } from '../dominio/local.js';
import { html, mostrar, aoClicar, confirmar, comCarregando, toast, mostrarErro } from '../nucleo/ui.js';
import { cabecalho, botao, aviso, selo, listaDeDados, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { lerPerfil, pausarPrestador, excluirPrestadorExterno } from '../servicos/prestadores.js';
import { situacaoDoPerfil, resumoDosServicos, areasDoPrestador, ehPrestadorExterno, AREAS_DE_ATUACAO, ROTULOS_DA_SITUACAO, TONS_DA_SITUACAO } from '../dominio/prestadores.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { linkWhatsapp } from '../dominio/whatsapp.js';

export default async function montar(ctx) {
  const { raiz, params } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Prestador', voltarPara: '#/dono/prestadores' })}${esqueletos(2)}`);
  let p;
  try {
    p = await lerPerfil(params.id);
  } catch (erro) {
    if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar);
    return;
  }
  if (!ctx.ativo()) return;
  if (!p) {
    mostrar(raiz, html`${cabecalho({ titulo: 'Prestador', voltarPara: '#/dono/prestadores' })}${estadoVazio({ icone: 'info', titulo: 'Prestador não encontrado', acao: botao({ texto: 'Voltar à lista', href: '#/dono/prestadores' }) })}`);
    return;
  }
  const sit = situacaoDoPerfil(p);
  const pausado = p.pausadoPeloDono === true;

  mostrar(raiz, html`
    ${cabecalho({ titulo: p.nome, voltarPara: '#/dono/prestadores' })}
    <div class="pilha">
      ${sit === 'saiu' && aviso({ tom: 'amarelo', texto: 'Este prestador saiu da rede. O perfil fica guardado.' })}
      ${sit === 'pausado' && aviso({ tom: 'amarelo', texto: 'O próprio prestador pausou as indicações.' })}
      <section class="cartao pilha pilha--pequena">
        <div class="linha linha--entre"><h2>${p.nome}</h2>${selo(ROTULOS_DA_SITUACAO[sit], TONS_DA_SITUACAO[sit])}</div>
        ${listaDeDados([
          ...(p.empresaNome && p.empresaNome !== p.nome ? [['Empresa', p.empresaNome]] : []),
          ...(ehPrestadorExterno(p) ? [['Cadastro', 'Feito por você · recebe só pelo WhatsApp']] : [['E-mail do administrador', p.emailAdmin]]),
          ['WhatsApp', formatarTelefone(p.whatsapp)],
          ['Atende', `${textoDoLocal(p)} · ${textoDoRaio(p)}`],
          ['Serviços', resumoDosServicos(p)],
          ['Área de atuação', areasDoPrestador(p).map((a) => AREAS_DE_ATUACAO[a]).join(', ')],
          ...(p.sobre ? [['Sobre', p.sobre]] : []),
        ], { empilhada: true })}
        ${botao({ texto: 'Abrir WhatsApp', href: linkWhatsapp(p.whatsapp, `Olá, ${p.nome}! Aqui é do Meu Técnico.`), externo: true, variante: 'whatsapp', iconeNome: 'whatsapp', bloco: true })}
        ${ehPrestadorExterno(p) && botao({ texto: 'Editar cadastro', variante: 'secundario', href: `#/dono/prestadores/${p.id}/editar`, bloco: true })}
        ${botao({ texto: pausado ? 'Ligar de novo' : 'Pausar prestador', variante: pausado ? 'primario' : 'perigo', acao: 'pausar', bloco: true })}
      </section>
      <p class="texto-pequeno texto-suave">${pausado ? 'Pausado por você: ele não recebe indicações e não consegue desfazer.' : 'Pausar tira o prestador das escolhas de indicação. O perfil continua dele.'}</p>
      ${ehPrestadorExterno(p) && botao({ texto: 'Excluir prestador', variante: 'perigo', acao: 'excluir', bloco: true })}
    </div>`);

  aoClicar(raiz, {
    excluir: async (el) => {
      const sim = await confirmar({ titulo: `Excluir "${p.nome}"?`, mensagem: 'O cadastro some e ele deixa de receber oportunidades. Os registros no Histórico continuam com o nome dele. Não dá para desfazer.', confirmar: 'Sim, excluir', cancelar: 'Voltar', perigo: true });
      if (!sim) return;
      await comCarregando(el, async () => {
        try { await excluirPrestadorExterno(p.id); toast('Prestador excluído.', 'sucesso'); location.hash = '#/dono/prestadores'; } catch (erro) { mostrarErro(erro); }
      });
    },
    pausar: async (el) => {
      if (!pausado) {
        const sim = await confirmar({ titulo: `Pausar ${p.nome}?`, mensagem: 'Ele deixa de receber indicações até você ligar de novo. Só você consegue desfazer.', confirmar: 'Sim, pausar', cancelar: 'Voltar', perigo: true });
        if (!sim) return;
      }
      await comCarregando(el, async () => {
        try {
          await pausarPrestador(p.id, !pausado);
          toast(pausado ? 'Prestador ligado de novo.' : 'Prestador pausado.', 'sucesso');
          ctx.recarregar();
        } catch (erro) { mostrarErro(erro); }
      });
    },
  });
}
