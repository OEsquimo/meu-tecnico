// =============================================================================
// TELA: Meu perfil de prestador — criar/editar (#/prestadores/perfil) — Pacote 52
// =============================================================================
// Nome na rede, serviços (os tipos de serviço que a empresa já tem — sem outro cadastro),
// cidade/bairros, WhatsApp, "Sobre" curto e Ligado/Pausado. Sem fotos.
// =============================================================================

import { html, mostrar, aoEnviar, lerCampos, mostrarErrosNosCampos, limparErrosGerais, comCarregando, avancarEntreCampos, toast } from '../nucleo/ui.js';
import { cabecalho, campoTexto, campoTextoLongo, campoPilulas, botao, aviso, esqueletos } from '../nucleo/componentes.js';
import { empresaId, tiposAtivos } from '../nucleo/sessao.js';
import { lerPerfil, criarPerfil, salvarPerfil } from '../servicos/prestadores.js';
import { validarPerfil, MAXIMO_NOME, MAXIMO_ATENDE, MAXIMO_SOBRE } from '../dominio/prestadores.js';
import { formatarTelefone, mascararTelefoneDigitando, normalizarWhatsappBR, somenteDigitos } from '../dominio/telefone.js';
import { traduzirErro } from '../nucleo/erros.js';
import { mostrarFalha } from './_auxiliar-admin.js';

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
  const nomesDosTipos = tiposAtivos().map((t) => t.nome);
  const marcados = perfil?.servicos || [];
  const opcoes = [...new Set([...nomesDosTipos, ...marcados])].map((n) => ({ valor: n, rotulo: n }));

  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Meu perfil de prestador', voltarPara: '#/prestadores' })}
    <form id="form-prestador" class="formulario" novalidate>
      <div data-erros-gerais></div>
      ${campoTexto({ nome: 'nome', rotulo: 'Nome na rede', valor: perfil?.nome ?? sessao.empresa?.nome ?? '', maximo: MAXIMO_NOME, autocompletar: 'off' })}
      ${opcoes.length > 0
        ? campoPilulas({ nome: 'servicos', rotulo: 'Serviços que você faz', multiplo: true, valor: marcados, opcoes })
        : html`${aviso({ tom: 'amarelo', titulo: 'Você ainda não tem tipos de serviço', texto: 'Cadastre-os em Administrativa → Tipos de serviço e volte aqui.' })}<div data-campo="servicos"></div>`}
      ${campoTexto({ nome: 'atende', rotulo: 'Cidade e bairros atendidos', valor: perfil?.atende ?? '', maximo: MAXIMO_ATENDE, placeholder: 'Campinas — Centro, Taquaral', autocompletar: 'off' })}
      ${campoTexto({ nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'tel', modo: 'tel', valor: perfil?.whatsapp ? formatarTelefone(perfil.whatsapp) : '', placeholder: '(11) 91234-5678', ajuda: 'É por ele que o dono do aplicativo fala com você.' })}
      ${campoTextoLongo({ nome: 'sobre', rotulo: 'Sobre você', opcional: true, valor: perfil?.sobre ?? '', maximo: MAXIMO_SOBRE, placeholder: 'Ex.: 12 anos de experiência com split e cassete.', linhas: 3 })}
      ${campoPilulas({ nome: 'ativo', rotulo: 'Receber indicações', valor: perfil?.ativo === false ? 'pausado' : 'ligado', opcoes: [{ valor: 'ligado', rotulo: 'Ligado' }, { valor: 'pausado', rotulo: 'Pausado' }] })}
      ${botao({ texto: perfil && perfil.naRede !== false ? 'Salvar perfil' : 'Entrar na rede', tipo: 'submit', bloco: true })}
    </form>`);

  const form = raiz.querySelector('#form-prestador');
  avancarEntreCampos(form, { automatico: { whatsapp: (v) => somenteDigitos(v).length === 11 && Boolean(normalizarWhatsappBR(v)) }, validos: { whatsapp: (v) => Boolean(normalizarWhatsappBR(v)) } });
  form.elements.whatsapp.addEventListener('input', (e) => { e.target.value = mascararTelefoneDigitando(e.target.value); });

  aoEnviar(form, async () => {
    limparErrosGerais(form);
    const campos = lerCampos(form);
    const servicos = [...form.querySelectorAll('input[name=servicos]:checked')].map((i) => i.value);
    const r = validarPerfil({ ...campos, servicos });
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
