// =============================================================================
// TELA: Painel do dono — cadastrar / editar prestador SEM LOGIN (#/dono/prestadores/novo, #/dono/prestadores/ID/editar)
// =============================================================================
// O dono cadastra quem recebe as oportunidades só pelo WhatsApp: nome da empresa, WhatsApp, serviços (ou "todos"),
// área de atuação (residencial, comercial, industrial) e cidade/bairros. Mesmo formulário do prestador com login (Pacote 59).
// =============================================================================

import { html, mostrar, aoEnviar, mostrarErrosNosCampos, limparErrosGerais, comCarregando, toast } from '../nucleo/ui.js';
import { cabecalho, botao, esqueletos, estadoVazio } from '../nucleo/componentes.js';
import { tiposAtivos } from '../nucleo/sessao.js';
import { listarPrestadores, criarPrestadorExterno, salvarPrestadorExterno } from '../servicos/prestadores.js';
import { validarPerfil, ehPrestadorExterno } from '../dominio/prestadores.js';
import { traduzirErro } from '../nucleo/erros.js';
import { mostrarFalha } from './_auxiliar-admin.js';
import { camposDoPerfil, ligarCamposDoPerfil, lerPerfilDoFormulario } from './_perfil-prestador.js';

export default async function montar(ctx) {
  const { raiz, params, ir } = ctx;
  const editando = Boolean(params.id);
  const titulo = editando ? 'Editar prestador' : 'Novo prestador';
  const volta = editando ? `#/dono/prestadores/${params.id}` : '#/dono/prestadores';
  mostrar(raiz, html`${cabecalho({ titulo, voltarPara: volta })}${esqueletos(2)}`);
  let todos;
  try { todos = await listarPrestadores(); } catch (erro) { if (ctx.ativo()) mostrarFalha(raiz, erro, ctx.recarregar); return; }
  if (!ctx.ativo()) return;
  const perfil = editando ? todos.find((p) => p.id === params.id) : null;
  if (editando && (!perfil || !ehPrestadorExterno(perfil))) {
    mostrar(raiz, html`${cabecalho({ titulo, voltarPara: '#/dono/prestadores' })}${estadoVazio({ icone: 'info', titulo: 'Só dá para editar prestador cadastrado por você', texto: 'Quem tem login edita o próprio perfil.', acao: botao({ texto: 'Voltar à lista', href: '#/dono/prestadores' }) })}`);
    return;
  }

  // Serviços: os tipos do dono + os que os outros prestadores já oferecem (para a lista ser a mesma em todo lugar).
  const opcoesDeServico = [...new Set([...tiposAtivos().map((t) => t.nome), ...todos.flatMap((p) => p.servicos || []), ...(perfil?.servicos || [])])]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  mostrar(raiz, html`
    ${cabecalho({ titulo, voltarPara: volta })}
    <form id="form-prestador" class="formulario" novalidate>
      <div data-erros-gerais></div>
      ${camposDoPerfil({ perfil, opcoesDeServico, rotuloNome: 'Nome da empresa', ajudaWhatsapp: 'É por ele que você manda as oportunidades.' })}
      ${botao({ texto: editando ? 'Salvar prestador' : 'Cadastrar prestador', tipo: 'submit', bloco: true })}
    </form>`);

  const form = raiz.querySelector('#form-prestador');
  ligarCamposDoPerfil(form);
  aoEnviar(form, async () => {
    limparErrosGerais(form);
    const r = validarPerfil({ ...lerPerfilDoFormulario(form), ativo: true });
    if (!r.valido) { mostrarErrosNosCampos(form, r.erros); return; }
    await comCarregando(form.querySelector('[type="submit"]'), async () => {
      try {
        // "ativo" não muda aqui: o dono liga/pausa pela página do prestador
        const { ativo, ...dados } = r.dados;
        let id = params.id;
        if (editando) await salvarPrestadorExterno(id, dados);
        else id = await criarPrestadorExterno({ ...dados, ativo: true });
        toast(editando ? 'Prestador salvo.' : 'Prestador cadastrado.', 'sucesso');
        ir(`/dono/prestadores/${id}`);
      } catch (erro) {
        mostrarErrosNosCampos(form, { geral: traduzirErro(erro) });
      }
    });
  });
}
