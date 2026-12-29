// =============================================================================
// TELA: Tipo de serviço (novo e editar) — rotas /tipos-servico/novo e /tipos-servico/:id (administrador)
//                                         e /dono/tipos-servico/novo e /dono/tipos-servico/:id (dono)
// =============================================================================
// Administrador: nome, equipamento, preço (opcional), duração, "gera retorno" (+ prazo) e ativado.
// Dono (lista padrão do app): só nome, equipamento e ativado (sem preço, retorno nem duração).
// Excluir um tipo não altera o histórico: o nome fica copiado em cada serviço. Desativado = some para o cliente, continua na lista.
// =============================================================================

import { html, mostrar, aoEnviar, aoClicar, lerCampos, mostrarErrosNosCampos, limparErrosGerais, comCarregando, confirmar, toast, avancarEntreCampos } from '../nucleo/ui.js';
import { cabecalho, campoTexto, campoPilulas, interruptor, botao, estadoVazio } from '../nucleo/componentes.js';
import { traduzirErro } from '../nucleo/erros.js';
import { empresaId } from '../nucleo/sessao.js';
import { criarTipo, atualizarTipo, excluirTipo } from '../servicos/tiposServico.js';
import { catalogoPadraoDoApp, gravarCatalogoPadrao } from '../servicos/catalogo.js';
import { validarTipoServico } from '../dominio/validacoes.js';
import { listarPrecos, definirPreco } from '../servicos/precos.js';
import { listarCustosPadrao, definirCustoPadrao } from '../servicos/custos.js';
import { reaisParaCentavos, centavosParaCampo } from '../dominio/dinheiro.js';
import { MAXIMO_CENTAVOS } from '../dominio/valores.js';
import {
  EQUIPAMENTO_AR, equipamentoDoTipo, mesmoNome, normalizarCatalogo, nomesDosEquipamentos, validarNomeDoServico, todosOsServicos,
  adicionarEquipamento, adicionarServico, excluirServico, editarServicoDoCatalogo, MAXIMO_NOME_EQUIPAMENTO, MAXIMO_NOME_SERVICO,
} from '../dominio/catalogo-servicos.js';
import { PRAZOS_RETORNO_MESES, DURACAO_PADRAO_MIN } from '../nucleo/constantes.js';

export default async function montar(ctx) {
  const { raiz, params, sessao, ir, consulta } = ctx;
  const doDono = ctx.extras?.escopo === 'dono';
  const lista = doDono ? '/dono/tipos-servico' : '/tipos-servico';
  const novo = !params.id;

  // ---- O que está sendo editado -------------------------------------------------
  let catalogo = [];
  let tipo = null; // administrador: o tipo
  let servicoDono = null; // dono: { equipamento, nome, ativo }
  if (doDono) {
    catalogo = await catalogoPadraoDoApp();
    if (!novo) {
      const [equipamento, ...resto] = decodeURIComponent(params.id).split('~');
      const nome = resto.join('~');
      const item = catalogo.find((i) => mesmoNome(i.nome, equipamento));
      const ativo = item?.servicos.find((s) => mesmoNome(s, nome));
      const off = item?.inativos.find((s) => mesmoNome(s, nome));
      if (item && (ativo !== undefined || off !== undefined)) servicoDono = { equipamento: item.nome, nome: ativo ?? off, ativo: ativo !== undefined };
    }
  } else if (!novo) tipo = sessao.tipos.find((t) => t.id === params.id) || null;

  // Endereço de um serviço que não existe (apagado em outro aparelho, por exemplo).
  if (!novo && !tipo && !servicoDono) {
    mostrar(raiz, html`
      ${cabecalho({ titulo: 'Tipo de serviço', voltarPara: `#${lista}` })}
      ${estadoVazio({ icone: 'info', titulo: 'Serviço não encontrado', texto: 'Ele pode ter sido excluído.', acao: botao({ texto: 'Ver todos os serviços', href: `#${lista}` }) })}`);
    return undefined;
  }

  // Preço (opcional; só administrador). Se não der para ler, o campo abre vazio e o resto continua funcionando.
  const precoAtual = doDono || novo ? null : ((await listarPrecos(empresaId()).catch(() => ({})))[tipo.id] ?? null);
  const custoPadraoAtual = doDono || novo ? null : ((await listarCustosPadrao(empresaId()).catch(() => ({})))[tipo.id] ?? null);
  const geraRetorno = novo ? true : doDono ? false : tipo.geraRetorno === true;
  const prazo = tipo && PRAZOS_RETORNO_MESES.includes(tipo.retornoPadraoMeses) ? tipo.retornoPadraoMeses : 6;
  const equipamentos = doDono ? nomesDosEquipamentos(catalogo) : [...new Set(sessao.tipos.map(equipamentoDoTipo))];
  const equipamentoInicial = doDono ? (servicoDono?.equipamento ?? (consulta?.get?.('equipamento') || EQUIPAMENTO_AR)) : (tipo ? equipamentoDoTipo(tipo) : (consulta?.get?.('equipamento') || EQUIPAMENTO_AR));
  const daArea = (n) => `${lista}/area/${encodeURIComponent(n)}`;
  const voltar = equipamentos.some((e) => mesmoNome(e, equipamentoInicial)) ? daArea(equipamentoInicial) : lista;
  const ativoInicial = doDono ? (servicoDono ? servicoDono.ativo : true) : (tipo ? tipo.ativo !== false : true);

  mostrar(raiz, html`
    ${cabecalho({ titulo: novo ? 'Novo serviço' : 'Editar serviço', voltarPara: `#${voltar}` })}
    <form id="form-tipo" class="formulario" novalidate>
      <div data-erros-gerais></div>
      ${campoTexto({ nome: 'nome', rotulo: 'Nome', valor: servicoDono?.nome ?? tipo?.nome ?? '', maximo: doDono ? MAXIMO_NOME_SERVICO : 60 })}
      ${campoTexto({ nome: 'equipamento', rotulo: 'Área e equipamento', valor: equipamentoInicial, maximo: MAXIMO_NOME_EQUIPAMENTO, placeholder: 'Ex.: Geladeira' })}
      <datalist id="lista-equipamentos">${equipamentos.map((e) => html`<option value="${e}"></option>`)}</datalist>
      ${!doDono && html`
        ${campoTexto({
    nome: 'preco', rotulo: 'Preço (R$)', valor: precoAtual === null ? '' : centavosParaCampo(precoAtual), modo: 'decimal', opcional: true, maximo: 12, placeholder: '150,00',
    ajuda: 'O cliente vê no orçamento do formulário e ele já vem preenchido ao concluir o serviço. Deixe vazio para "a combinar".',
  })}
        ${campoTexto({
    nome: 'custoPadrao', rotulo: 'Custo do material padrão (R$)', valor: custoPadraoAtual === null ? '' : centavosParaCampo(custoPadraoAtual), modo: 'decimal', opcional: true, maximo: 12, placeholder: '100,00',
    ajuda: 'Só você vê. Já vem preenchido ao concluir este serviço (dá para mudar lá). Deixe vazio se não tiver custo fixo.',
  })}
        ${campoTexto({
    nome: 'duracaoMin', rotulo: 'Duração padrão (minutos)', valor: tipo?.duracaoMin ?? DURACAO_PADRAO_MIN, modo: 'numeric', maximo: 3,
    ajuda: 'Usada no agendamento para saber quando o técnico fica livre. Dá para mudar sempre que quiser.',
  })}
        ${interruptor({ nome: 'geraRetorno', titulo: 'Gera retorno', descricao: 'O app avisa quando o cliente precisar repetir o serviço (ex.: limpeza).', marcado: geraRetorno })}
        <div id="bloco-prazo" ${geraRetorno ? '' : html`hidden`}>
          ${campoPilulas({ nome: 'retornoPadraoMeses', rotulo: 'Prazo padrão do retorno', opcoes: PRAZOS_RETORNO_MESES.map((m) => ({ valor: m, rotulo: `${m} meses` })), valor: prazo })}
        </div>`}
      ${interruptor({ nome: 'ativo', titulo: 'Ativado', descricao: 'Desativado: some para o cliente e na hora de agendar, mas continua na lista para você ativar quando quiser.', marcado: ativoInicial })}
      ${botao({ texto: 'Salvar', tipo: 'submit', bloco: true })}
      ${!novo && botao({ texto: 'Excluir serviço', variante: 'perigo', acao: 'excluir', bloco: true, iconeNome: 'lixeira' })}
    </form>`);

  const form = raiz.querySelector('#form-tipo');
  form.elements.equipamento.setAttribute('list', 'lista-equipamentos');
  avancarEntreCampos(form); // Enter vai ao próximo campo
  const blocoPrazo = raiz.querySelector('#bloco-prazo');
  form.elements.geraRetorno?.addEventListener('change', (e) => { blocoPrazo.hidden = !e.target.checked; });

  aoEnviar(form, async () => {
    limparErrosGerais(form);
    const campos = lerCampos(form);
    const r = validarTipoServico({ ...campos, geraRetorno: doDono ? false : campos.geraRetorno });
    const erros = { ...r.erros };
    const equipamento = r.dados.equipamento;
    // Mesmo nome no mesmo equipamento não pode repetir.
    const outros = doDono
      ? todosOsServicos(catalogo, equipamento).filter((s) => !(servicoDono && mesmoNome(servicoDono.equipamento, equipamento) && mesmoNome(s, servicoDono.nome)))
      : sessao.tipos.filter((t) => t.id !== tipo?.id && mesmoNome(equipamentoDoTipo(t), equipamento)).map((t) => t.nome);
    if (!erros.nome) { const v = validarNomeDoServico(r.dados.nome, outros); if (!v.valido) erros.nome = v.erro; }
    if (Object.keys(erros).length > 0) { mostrarErrosNosCampos(form, erros); return; }
    let preco = null;
    if (!doDono && campos.preco !== '') {
      preco = reaisParaCentavos(campos.preco);
      if (preco === null || preco > MAXIMO_CENTAVOS) { mostrarErrosNosCampos(form, { preco: 'Valor inválido. Exemplo: 150 ou 150,50' }); return; }
    }
    let custoPadrao = null;
    if (!doDono && campos.custoPadrao !== '') {
      custoPadrao = reaisParaCentavos(campos.custoPadrao);
      if (custoPadrao === null || custoPadrao > MAXIMO_CENTAVOS) { mostrarErrosNosCampos(form, { custoPadrao: 'Valor inválido. Exemplo: 100 ou 100,50' }); return; }
    }
    const ativo = campos.ativo === true || campos.ativo === 'on';
    await comCarregando(form.querySelector('[type="submit"]'), async () => {
      try {
        if (doDono) {
          let novos;
          if (servicoDono) novos = editarServicoDoCatalogo(catalogo, { equipamento: servicoDono.equipamento, nome: servicoDono.nome, novoEquipamento: equipamento, novoNome: r.dados.nome, ativo });
          else {
            novos = normalizarCatalogo(catalogo).some((i) => mesmoNome(i.nome, equipamento)) ? catalogo : adicionarEquipamento(catalogo, equipamento);
            novos = adicionarServico(novos, equipamento, r.dados.nome, ativo);
          }
          await gravarCatalogoPadrao(novos);
        } else {
          let id = tipo?.id;
          if (novo) id = await criarTipo(empresaId(), { ...r.dados, ativo });
          else await atualizarTipo(empresaId(), tipo, { ...r.dados, ativo });
          if (preco !== precoAtual) await definirPreco(empresaId(), id, preco);
          if (custoPadrao !== custoPadraoAtual) await definirCustoPadrao(empresaId(), id, custoPadrao);
        }
        toast('Serviço salvo.', 'sucesso');
        ir(daArea(equipamento));
      } catch (erro) {
        mostrarErrosNosCampos(form, { geral: traduzirErro(erro) });
      }
    });
  });

  return aoClicar(raiz, {
    excluir: async (botaoEl) => {
      const nome = servicoDono?.nome ?? tipo.nome;
      const sim = await confirmar({
        titulo: `Excluir "${nome}"?`,
        mensagem: 'Os serviços já feitos continuam no histórico com este nome. Se só quer esconder do cliente, desative em vez de excluir. Não dá para desfazer.',
        confirmar: 'Excluir',
        perigo: true,
      });
      if (!sim) return;
      await comCarregando(botaoEl, async () => {
        try {
          if (doDono) await gravarCatalogoPadrao(excluirServico(catalogo, servicoDono.equipamento, servicoDono.nome));
          else await excluirTipo(empresaId(), tipo.id);
          toast('Serviço excluído.', 'sucesso');
          const restam = doDono || sessao.tipos.some((t) => t.id !== tipo.id && mesmoNome(equipamentoDoTipo(t), equipamentoInicial));
          ir(restam ? daArea(equipamentoInicial) : lista);
        } catch (erro) { toast(traduzirErro(erro), 'erro'); }
      });
    },
  });
}
