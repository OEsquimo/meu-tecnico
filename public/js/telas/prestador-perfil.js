// =============================================================================
// TELA: Meu perfil de prestador — criar/editar (#/prestadores/perfil) — Pacote 52
// =============================================================================
// Nome na rede, serviços (os tipos de serviço que a empresa já tem — sem outro cadastro),
// cidade/bairros, WhatsApp, "Sobre" curto e Ligado/Pausado. Sem fotos.
// =============================================================================

import { html, mostrar, aoEnviar, mostrarErrosNosCampos, limparErrosGerais, comCarregando, toast } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos } from '../nucleo/componentes.js';
import { empresaId, tiposAtivos } from '../nucleo/sessao.js';
import { lerPerfil, criarPerfil, salvarPerfil } from '../servicos/prestadores.js';
import { validarPerfil } from '../dominio/prestadores.js';
import { traduzirErro } from '../nucleo/erros.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { camposDoPerfil, ligarCamposDoPerfil, lerPerfilDoFormulario } from './_perfil-prestador.js';

export default async function montar(ctx) {
  const { raiz, sessao, ir } = ctx;
  mostrar(raiz, html`${cabecalho({ titulo: 'Meu perfil de prestador', voltarPara: '#/prestadores' })}${esqueletos(2)}`);
  let perfil;
  try {
    perfil = await lerPerfil(empresaId());
  } catch (erro) {
    if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar);
    return;
  }
  if (!ctx.ativo()) return;

  // Serviços: os tipos que a empresa tem + os já guardados no perfil (mesmo que o tipo tenha sido apagado depois).
  const opcoesDeServico = [...new Set([...tiposAtivos().map((t) => t.nome), ...(perfil?.servicos || [])])];

  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Meu perfil de prestador', voltarPara: '#/prestadores' })}
    <form id="form-prestador" class="formulario" novalidate>
      <div data-erros-gerais></div>
      ${camposDoPerfil({ perfil, nomePadrao: sessao.empresa?.nome ?? '', opcoesDeServico, mostrarAtivo: true })}
      ${botao({ texto: perfil && perfil.naRede !== false ? 'Salvar perfil' : 'Entrar na rede', tipo: 'submit', bloco: true })}
    </form>`);

  const form = raiz.querySelector('#form-prestador');
  ligarCamposDoPerfil(form);

  aoEnviar(form, async () => {
    limparErrosGerais(form);
    const r = validarPerfil(lerPerfilDoFormulario(form));
    if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
    await comCarregando(form.querySelector('[type="submit"]'), async () => {
      try {
        if (perfil) await salvarPerfil(empresaId(), r.dados);
        else await criarPerfil(empresaId(), r.dados, { empresaNome: sessao.empresa?.nome, emailAdmin: sessao.empresa?.emailAdmin || sessao.usuario?.email });
        toast(perfil ? 'Perfil salvo.' : 'Você entrou na rede.', 'sucesso');
        ir('/prestadores');
      } catch (erro) {
        mostrarErrosNosCampos(form, { geral: traduzirErro(erro) });
      }
    });
  });
}
