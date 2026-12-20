// =============================================================================
// PEDIDO DO CLIENTE POR APARELHO — ligar cada aparelho do pedido ao cadastro (Pacotes 74 e 75)
// =============================================================================
// Funções puras (sem tela, sem banco), testadas em testes/unitarios/pacote74.test.mjs e pacote75.test.mjs.
//
// O cliente descreve cada aparelho com equipamento, capacidade (se souber), serviços e dificuldade. O administrador liga cada
// item ao aparelho cadastrado do cliente (o app só SUGERE) ou cria um aparelho novo ("Aparelho 1", "Aparelho 2"...).
// =============================================================================

import { BTUS_COMUNS } from '../nucleo/constantes.js';
import { ACESSOS, ehAr, EQUIPAMENTO_OUTRO, SERVICO_OUTROS, nomesDosEquipamentos, servicosDoEquipamento, validarNomeDoServico, adicionarServico, todosOsServicos, equipamentoDoTipo, mesmoNome } from './catalogo-servicos.js';

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

import { equipamentoDoAparelho } from './aparelhos.js';

/** Aparelhos cadastrados que PODEM ser o do item: ar condicionado com a mesma capacidade (só ar; só se o cliente informou os BTUs). */
function candidatos(item, cadastrados) {
  if (!ehAr(item.equipamento) || !item.btus) return [];
  return cadastrados.filter((a) => ehAr(equipamentoDoAparelho(a)) && a.btus === item.btus);
}

/**
 * Sugere, para cada aparelho do pedido, o aparelho cadastrado (Pacote 76): só quando existe UM ÚNICO ar condicionado
 * cadastrado com a mesma capacidade em BTUs. Com dois ou mais iguais o administrador escolhe (veja `itensParaEscolher`).
 * Um aparelho cadastrado não é sugerido para dois itens.
 * @returns {string[]} um id por item do pedido ('' = nenhum sugerido: "Novo aparelho" ou "Escolha")
 */
export function sugerirAparelhos(itens, cadastrados) {
  const usados = new Set();
  return itens.map((item) => {
    const c = candidatos(item, cadastrados);
    if (c.length !== 1 || usados.has(c[0].id)) return '';
    usados.add(c[0].id);
    return c[0].id;
  });
}

/** Itens em que o app NÃO adivinha: há dois ou mais aparelhos de ar condicionado cadastrados com a mesma capacidade. */
export function itensParaEscolher(itens, cadastrados) {
  return itens.map((item) => candidatos(item, cadastrados).length >= 2);
}

const RAIZES = [['limpeza', 'limpeza'], ['instalacao', 'instala'], ['manutencao preventiva', 'manuten']];

/**
 * Tipo de serviço da empresa que corresponde ao serviço que o cliente marcou (pelo nome, sem acento): nome igual, ou
 * Limpeza / Instalação / Manutenção preventiva ligam ao tipo de nome parecido (a corretiva NÃO liga: Pacote 76). O resto (carga de gás,
 * troca de peça, "Outros"...) nunca liga a nada.
 */
export function tipoDoServicoDoCliente(nome, tipos, equipamento = 'Ar condicionado') {
  // Pacote 80: cada tipo é de um equipamento; "Limpeza" da geladeira não é a "Limpeza" do ar condicionado.
  const ativos = (tipos || []).filter((t) => t && t.ativo !== false && mesmoNome(equipamentoDoTipo(t), equipamento));
  const n = semAcento(nome);
  const igual = ativos.find((t) => semAcento(t.nome) === n);
  if (igual) return igual;
  const raiz = RAIZES.find(([inicio]) => n === inicio)?.[1];
  if (!raiz) return null;
  if (raiz === 'manuten') return ativos.find((t) => semAcento(t.nome).includes('preventiva')) || ativos.find((t) => semAcento(t.nome) === 'manutencao') || null;
  return ativos.find((t) => semAcento(t.nome).includes(raiz)) || null;
}

/**
 * Monta os cartões de aparelho do agendamento a partir do pedido.
 * @param {Array<{equipamento:string, btus:number|null, dificuldade:string, servicos:string[], outros:string}>} itens
 * @param {string[]} aparelhoIds o aparelho (cadastrado ou recém-criado) de cada item, na mesma ordem
 * @returns {Array<{ aparelhoId: string, tipoIds: string[], obs: string }>} itens do mesmo aparelho viram um cartão só.
 *   O que não tem tipo de serviço na empresa (carga de gás, "Outros"...) vai escrito em `obs`, junto com a dificuldade.
 */
export function gruposDoPedido(itens, aparelhoIds, tipos) {
  const grupos = [];
  itens.forEach((item, i) => {
    const aparelhoId = aparelhoIds[i];
    if (!aparelhoId) return;
    let g = grupos.find((x) => x.aparelhoId === aparelhoId);
    if (!g) { g = { aparelhoId, tipoIds: [], obs: '' }; grupos.push(g); }
    const escritos = [];
    for (const nome of item.servicos) {
      const tipo = tipoDoServicoDoCliente(nome, tipos, item.equipamento);
      const texto = nome === 'Outros' && item.outros ? `Outros: ${item.outros}` : nome;
      if (tipo) {
        if (!g.tipoIds.includes(tipo.id)) g.tipoIds.push(tipo.id);
        if (semAcento(nome) !== semAcento(tipo.nome) && semAcento(nome).startsWith('manutencao')) escritos.push(texto); // guarda "corretiva"/"preventiva"
      } else escritos.push(texto);
    }
    const linhas = [];
    if (escritos.length > 0) linhas.push(`Pedido do cliente: ${escritos.join('; ')}`);
    if (item.dificuldade && ACESSOS[item.dificuldade]) linhas.push(`Dificuldade de acesso: ${ACESSOS[item.dificuldade]}`);
    if (linhas.length > 0) g.obs = [g.obs, linhas.join('\n')].filter(Boolean).join('\n');
  });
  return grupos;
}

/**
 * Pacote 77 (por equipamento no Pacote 80): serviços do pedido que ainda não têm tipo de serviço na empresa, no equipamento do
 * aparelho (sem repetir; "Outros" é texto livre e não vira serviço; equipamento digitado em "Outro" também não).
 * O administrador cria esses tipos (sem retorno) ao confirmar o pedido.
 * @returns {{nome: string, equipamento: string}[]}
 */
export function servicosSemTipo(itens, tipos) {
  const vistos = new Set();
  const lista = [];
  for (const item of itens || []) {
    for (const nome of item.servicos || []) {
      const n = semAcento(nome);
      const chave = `${semAcento(item.equipamento)}|${n}`;
      if (!n || n === semAcento(SERVICO_OUTROS) || vistos.has(chave)) continue;
      vistos.add(chave);
      if (!tipoDoServicoDoCliente(nome, tipos, item.equipamento)) lista.push({ nome: String(nome).trim().slice(0, 60), equipamento: item.equipamento });
    }
  }
  return lista;
}

/**
 * Pacote 77 (dono): põe no catálogo padrão, no equipamento certo, os serviços do pedido que não estão na lista.
 * Equipamento fora do catálogo não recebe nada (esses serviços seguem na descrição).
 * @returns {{catalogo: Array, adicionados: string[]}}
 */
export function catalogoComServicosDoPedido(catalogo, grupo) {
  const nomes = nomesDosEquipamentos(catalogo);
  const equipamento = nomes.find((n) => semAcento(n) === semAcento(grupo.equipamento));
  if (!equipamento) return { catalogo, adicionados: [] };
  let atual = catalogo;
  const adicionados = [];
  for (const bruto of grupo.servicos) {
    const v = validarNomeDoServico(bruto, todosOsServicos(atual, equipamento));
    if (!v.valido) continue;
    atual = adicionarServico(atual, equipamento, v.dados);
    adicionados.push(v.dados);
  }
  return { catalogo: atual, adicionados };
}

/** Texto para o cadastro do aparelho novo: o equipamento (e a dificuldade) que o cliente informou. */
export function descricaoDoAparelhoNovo(item) {
  return [`Equipamento: ${item.equipamento}`, item.dificuldade && ACESSOS[item.dificuldade] ? `Dificuldade de acesso: ${ACESSOS[item.dificuldade]}` : ''].filter(Boolean).join('. ');
}

// -----------------------------------------------------------------------------
// Pedido do formulário do DONO → nova oportunidade (Pacote 75)
// -----------------------------------------------------------------------------

const PESO_ACESSO = { '': 0, facil: 1, medio: 2, dificil: 3 };

/** Um grupo por equipamento do pedido (a oportunidade é de UM equipamento): { equipamento, aparelhos, servicos, dificuldade (a maior) }. */
export function gruposPorEquipamento(aparelhos) {
  const grupos = [];
  for (const a of aparelhos || []) {
    let g = grupos.find((x) => semAcento(x.equipamento) === semAcento(a.equipamento));
    if (!g) { g = { equipamento: a.equipamento, aparelhos: [], servicos: [], dificuldade: '', outros: [] }; grupos.push(g); }
    g.aparelhos.push(a);
    for (const s of a.servicos) if (!g.servicos.includes(s)) g.servicos.push(s);
    if (a.outros && !g.outros.includes(a.outros)) g.outros.push(a.outros);
    if (PESO_ACESSO[a.dificuldade] > PESO_ACESSO[g.dificuldade]) g.dificuldade = a.dificuldade;
  }
  return grupos;
}

/**
 * Campos da "Nova oportunidade" já preenchidos com o pedido do cliente (o dono confere e ajusta; nada é criado sozinho).
 * `catalogo` = lista padrão do app; `acharMunicipio(uf, cidade)` devolve { nome, lat, lng } ou null (para escolher a cidade da lista).
 * Serviço do cliente que não existe na lista do equipamento vai escrito na descrição (e entra "Outros"), para nada se perder.
 */
export function fichaDoPedido(pedido, grupo, catalogo, acharMunicipio = () => null) {
  const nomes = nomesDosEquipamentos(catalogo);
  const noCatalogo = nomes.find((n) => semAcento(n) === semAcento(grupo.equipamento));
  const equipamento = noCatalogo || EQUIPAMENTO_OUTRO;
  const validos = noCatalogo ? servicosDoEquipamento(catalogo, noCatalogo) : [SERVICO_OUTROS];
  const servicos = grupo.servicos.filter((s) => validos.includes(s));
  const escritos = grupo.servicos.filter((s) => !validos.includes(s) && s !== SERVICO_OUTROS);
  if (grupo.outros.length > 0) escritos.unshift(...grupo.outros);
  if (servicos.length === 0 || (escritos.length > 0 && !servicos.includes(SERVICO_OUTROS))) servicos.push(SERVICO_OUTROS);
  const e = pedido.endereco || {};
  const m = e.uf && e.cidade ? acharMunicipio(e.uf, e.cidade) : null;
  return {
    equipamento, equipamentoOutro: noCatalogo ? '' : grupo.equipamento, servicos,
    acesso: grupo.dificuldade, aparelhos: String(Math.min(grupo.aparelhos.length, 20)),
    descricao: escritos.join('; ').slice(0, 300),
    clienteNome: pedido.nome || '', clienteWhatsapp: pedido.whatsapp || '',
    estado: e.uf || '', cidade: m ? m.nome : e.cidade || '', lat: m ? String(m.lat) : '', lng: m ? String(m.lng) : '',
    bairro: e.bairro || '', rua: e.rua || '', numero: e.numero || '', complemento: e.complemento || '', referencia: pedido.referencia || '',
    consentimento: pedido.autorizou === true,
  };
}

/** Aparelho do pedido → bloco do formulário em passos. */
export function blocoDoAparelho(a, equipamentos) {
  const conhecido = equipamentos.find((n) => n.toLowerCase() === String(a.equipamento).toLowerCase());
  const btus = Number(a.btus) || 0;
  return {
    equipamento: conhecido || EQUIPAMENTO_OUTRO,
    equipamentoOutro: conhecido ? '' : a.equipamento,
    btus: btus ? (BTUS_COMUNS.includes(btus) ? String(btus) : 'outra') : '',
    btusOutra: btus && !BTUS_COMUNS.includes(btus) ? String(btus) : '',
    servicos: [...a.servicos],
    outros: a.outros || '',
    dificuldade: a.dificuldade || '',
  };
}
