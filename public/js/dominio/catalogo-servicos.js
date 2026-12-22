// =============================================================================
// CATÁLOGO DE SERVIÇOS POR EQUIPAMENTO (Pacote 75) — funções puras, testadas em testes/unitarios/pacote75.test.mjs
// =============================================================================
// Uma lista só de equipamentos e dos serviços de cada um. Vale para:
//   * o formulário que o cliente preenche (administrador e dono);
//   * a nova oportunidade do dono (antes eram listas separadas, no código).
// Pacote 80: "Serviços por equipamento" e "Tipos de serviço" viraram uma lista só.
//   * EMPRESA: o catálogo é montado a partir dos tipos de serviço dela (cada tipo tem equipamento, status e preço) —
//     `catalogoDosTipos`. O que o cliente vê são os tipos ATIVOS; os desativados continuam na tela do administrador.
//   * DONO: edita a lista padrão do app (nome, equipamento e status); serviço desativado fica em `inativos`.
// Cada item do catálogo: { nome, servicos: [ativos], inativos: [desativados], precos: { serviço: centavos } }.
// O serviço "Outros" não entra aqui: fica sempre por último, em toda lista, e o cliente escreve o que precisa.
// No ar condicionado, Limpeza, Instalação e Manutenção preventiva aparecem primeiro no formulário (DESTAQUES_AR).
// =============================================================================

export const EQUIPAMENTO_AR = 'Ar condicionado';
export const EQUIPAMENTO_OUTRO = 'Outro';
export const SERVICO_OUTROS = 'Outros';
/** Serviços do ar condicionado que aparecem primeiro no formulário (são serviços comuns: dá para editar, desativar e excluir). */
export const DESTAQUES_AR = ['Limpeza', 'Instalação', 'Manutenção preventiva'];

/** Dificuldade de acesso ao equipamento (Pacote 62; no formulário do cliente desde o Pacote 75). */
export const ACESSOS = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' };
export const ROTULO_ACESSO = 'Dificuldade de acesso ao equipamento';
export const AJUDA_ACESSO = 'Grau de dificuldade para chegar ao aparelho e realizar o serviço.';

export const MAXIMO_EQUIPAMENTOS = 15;
export const MAXIMO_SERVICOS_DO_EQUIPAMENTO = 30;
export const MAXIMO_NOME_EQUIPAMENTO = 40;
export const MAXIMO_NOME_SERVICO = 50;
export const MAXIMO_CATALOGO_TEXTO = 6000;
export const MAXIMO_PRECO_CENTAVOS = 100000000;

/** Serviços comuns à maioria dos equipamentos (a base); cada equipamento acrescenta os seus. */
const BASE = ['Manutenção preventiva', 'Manutenção corretiva (conserto)', 'Carga de gás', 'Reparo de vazamento', 'Serviço elétrico', 'Retirada'];

export const CATALOGO_PADRAO = Object.freeze([
  { nome: EQUIPAMENTO_AR, servicos: [...DESTAQUES_AR, 'Manutenção corretiva (conserto)', 'Carga de gás', 'Reparo de vazamento', 'Retirada (desinstalação)', 'Reinstalação', 'Remanejamento', 'Serviço elétrico'] },
  { nome: 'Geladeira', servicos: [...BASE, 'Troca de compressor', 'Troca de termostato', 'Troca de borracha da porta'] },
  { nome: 'Freezer', servicos: [...BASE, 'Troca de compressor', 'Troca de termostato', 'Troca de borracha da porta'] },
  { nome: 'Câmara fria', servicos: [...BASE, 'Instalação', 'Troca de compressor', 'Troca do evaporador', 'Troca do controlador', 'Degelo'] },
  { nome: 'Balcão', servicos: [...BASE, 'Troca de compressor', 'Troca de termostato', 'Troca de borracha da porta'] },
  { nome: 'Chopeira', servicos: [...BASE, 'Limpeza do sistema', 'Troca de mangueiras', 'Troca de compressor'] },
].map((i) => Object.freeze({ nome: i.nome, servicos: Object.freeze([...new Set(i.servicos)].filter((s) => s !== EQUIPAMENTO_AR)), inativos: Object.freeze([]), precos: Object.freeze({}) })));

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Tira os caracteres que separam campos no texto guardado e nos links, e aperta os espaços. */
export const limparNome = (t, max) => String(t ?? '').replace(/[|~,@\n\r;]/g, ' ').replace(/\s+/g, ' ').replace(/^!+/, '').trim().slice(0, max);
export const mesmoNome = (a, b) => semAcento(a) === semAcento(b);

/** Lista de equipamentos limpa: nomes sem repetir, serviços sem repetir e sem "Outros" (que é fixo), nos limites. */
export function normalizarCatalogo(itens) {
  const saida = [];
  for (const item of Array.isArray(itens) ? itens : []) {
    const nome = limparNome(item?.nome, MAXIMO_NOME_EQUIPAMENTO);
    if (!nome || mesmoNome(nome, SERVICO_OUTROS) || mesmoNome(nome, EQUIPAMENTO_OUTRO) || saida.some((x) => mesmoNome(x.nome, nome))) continue;
    const servicos = [];
    const inativos = [];
    const precos = {};
    const ja = (n) => servicos.some((x) => mesmoNome(x, n)) || inativos.some((x) => mesmoNome(x, n));
    const aceitar = (bruto, lista) => {
      const n = limparNome(bruto, MAXIMO_NOME_SERVICO);
      if (n && !mesmoNome(n, SERVICO_OUTROS) && !ja(n) && servicos.length + inativos.length < MAXIMO_SERVICOS_DO_EQUIPAMENTO) { lista.push(n); return n; }
      return '';
    };
    for (const s of Array.isArray(item?.servicos) ? item.servicos : []) {
      const n = aceitar(s, servicos);
      const centavos = n ? item?.precos?.[s] ?? item?.precos?.[n] : undefined;
      if (n && Number.isInteger(centavos) && centavos >= 0 && centavos <= MAXIMO_PRECO_CENTAVOS) precos[n] = centavos;
    }
    for (const s of Array.isArray(item?.inativos) ? item.inativos : []) aceitar(s, inativos);
    saida.push({ nome, servicos, inativos, precos });
  }
  return saida.slice(0, MAXIMO_EQUIPAMENTOS);
}

/**
 * Só na lista PADRÃO do app (dono): o ar condicionado sempre existe e, em lista guardada antes do Pacote 80 (quando os 3
 * serviços em destaque eram implícitos), eles voltam ao começo da lista.
 */
export function garantirAr(itens) {
  const lista = normalizarCatalogo(itens);
  const i = lista.findIndex((x) => mesmoNome(x.nome, EQUIPAMENTO_AR));
  if (i < 0) return [{ nome: EQUIPAMENTO_AR, servicos: [...CATALOGO_PADRAO[0].servicos], inativos: [], precos: {} }, ...lista].slice(0, MAXIMO_EQUIPAMENTOS);
  const ar = lista[i];
  const tem = (n) => [...ar.servicos, ...ar.inativos].some((x) => mesmoNome(x, n));
  if (DESTAQUES_AR.some(tem)) return lista;
  lista[i] = { ...ar, servicos: [...DESTAQUES_AR, ...ar.servicos] };
  return lista;
}

/**
 * Catálogo em texto (guardado no banco e dentro do link curto): uma linha por equipamento, "Nome~serviço@centavos|serviço|!desativado".
 * `paraCliente` leva só o que o cliente vê (sem os desativados).
 */
export function codificarCatalogo(itens, { paraCliente = false } = {}) {
  return normalizarCatalogo(itens).map((i) => {
    const ativos = i.servicos.map((s) => (Number.isInteger(i.precos[s]) ? `${s}@${i.precos[s]}` : s));
    const off = paraCliente ? [] : i.inativos.map((s) => `!${s}`);
    return `${i.nome}~${[...ativos, ...off].join('|')}`;
  }).join('\n');
}

/** Desfaz `codificarCatalogo`. Devolve null se o texto estiver vazio ou quebrado. `padrao`: lista do dono (garante o ar condicionado). */
export function decodificarCatalogo(texto, { padrao = false } = {}) {
  const t = String(texto ?? '');
  if (!t.trim() || t.length > MAXIMO_CATALOGO_TEXTO) return null;
  const itens = t.split('\n').map((linha) => {
    const [nome = '', lista = ''] = linha.split('~');
    const servicos = [];
    const inativos = [];
    const precos = {};
    for (const parte of lista.split('|')) {
      if (parte.startsWith('!')) { inativos.push(parte.slice(1)); continue; }
      const [n, centavos] = parte.split('@');
      servicos.push(n);
      if (centavos !== undefined && /^\d{1,9}$/.test(centavos)) precos[n] = Number(centavos);
    }
    return { nome, servicos, inativos, precos };
  });
  const limpo = padrao ? garantirAr(itens) : normalizarCatalogo(itens);
  return limpo.length > 0 ? limpo : null;
}

const copiaPadrao = () => CATALOGO_PADRAO.map((i) => ({ nome: i.nome, servicos: [...i.servicos], inativos: [], precos: {} }));

/** A lista padrão do app: a que o dono editou, senão a do código. */
export const catalogoPadraoEfetivo = (padrao = null) => decodificarCatalogo(padrao?.texto, { padrao: true }) || copiaPadrao();

/** O que o cliente vê de uma lista: só os serviços ativos, e só os equipamentos que têm ao menos um (preços de volta nos itens). */
export const paraOCliente = (itens) => normalizarCatalogo(itens).filter((i) => i.servicos.length > 0);

// -----------------------------------------------------------------------------
// Catálogo da EMPRESA = os tipos de serviço dela (Pacote 80)
// -----------------------------------------------------------------------------

/** Tipos antigos (criados antes do Pacote 80) não têm equipamento: são de ar condicionado. */
export const equipamentoDoTipo = (t) => limparNome(t?.equipamento, MAXIMO_NOME_EQUIPAMENTO) || EQUIPAMENTO_AR;

/** Nome do tipo nas listas de escolha: fora do ar condicionado leva o equipamento ("Limpeza (Geladeira)"), porque o nome se repete. */
export const rotuloDoTipo = (t) => (ehAr(equipamentoDoTipo(t)) ? t.nome : `${t.nome} (${equipamentoDoTipo(t)})`);

/**
 * Monta o catálogo da empresa a partir dos tipos. `precos` = { tipoId: centavos }. Equipamento: ar condicionado primeiro,
 * os demais na ordem em que aparecem. Dois tipos com o mesmo nome no mesmo equipamento contam como um só (vale o primeiro).
 */
export function catalogoDosTipos(tipos, precos = {}) {
  const itens = [];
  const ordenados = [...(tipos || [])].filter((t) => t && String(t.nome || '').trim()).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  for (const t of ordenados) {
    const equipamento = equipamentoDoTipo(t);
    let item = itens.find((i) => mesmoNome(i.nome, equipamento));
    if (!item) { item = { nome: equipamento, servicos: [], inativos: [], precos: {} }; itens.push(item); }
    const nome = limparNome(t.nome, MAXIMO_NOME_SERVICO);
    if (!nome || [...item.servicos, ...item.inativos].some((x) => mesmoNome(x, nome))) continue;
    if (t.ativo === false) item.inativos.push(nome);
    else {
      item.servicos.push(nome);
      if (Number.isInteger(precos[t.id])) item.precos[nome] = precos[t.id];
    }
  }
  const ar = itens.findIndex((i) => ehAr(i.nome));
  if (ar >= 0) {
    // No formulário, Limpeza, Instalação e Manutenção preventiva vêm primeiro (nessa ordem); o resto segue a ordem dos tipos.
    const noInicio = DESTAQUES_AR.map((d) => itens[ar].servicos.find((n) => mesmoNome(n, d))).filter(Boolean);
    itens[ar].servicos = [...noInicio, ...itens[ar].servicos.filter((n) => !noInicio.includes(n))];
  }
  if (ar > 0) itens.unshift(...itens.splice(ar, 1));
  return normalizarCatalogo(itens);
}

/** O catálogo do cliente de uma empresa: o dos tipos ativos; empresa sem tipo nenhum usa a lista padrão (nunca fica vazio). */
export function catalogoDaEmpresaPorTipos(tipos, precos, padrao = null) {
  const lista = paraOCliente(catalogoDosTipos(tipos, precos));
  return lista.length > 0 ? lista : paraOCliente(catalogoPadraoEfetivo(padrao));
}

export const nomesDosEquipamentos = (catalogo) => normalizarCatalogo(catalogo).map((i) => i.nome);
export const ehAr = (nome) => mesmoNome(nome, EQUIPAMENTO_AR);

/** Serviços ATIVOS de um equipamento do catálogo, na ordem do catálogo. */
export function servicosExtrasDoAr(catalogo) {
  return (normalizarCatalogo(catalogo).find((i) => ehAr(i.nome))?.servicos) || [];
}

/**
 * Lista completa de serviços (ativos) de um equipamento, na ordem em que aparece: os do catálogo + "Outros" por último.
 * Equipamento que não está no catálogo ("Outro" digitado): só "Outros".
 */
export function servicosDoEquipamento(catalogo, equipamento) {
  const item = normalizarCatalogo(catalogo).find((i) => mesmoNome(i.nome, equipamento));
  if (!item) return [SERVICO_OUTROS];
  return [...item.servicos, SERVICO_OUTROS];
}

/** Preço (centavos) do serviço no equipamento, ou null (sem preço = "a combinar"; "Outros" é sempre a combinar). */
export function precoDoServico(catalogo, equipamento, servico) {
  if (mesmoNome(servico, SERVICO_OUTROS)) return null;
  const item = normalizarCatalogo(catalogo).find((i) => mesmoNome(i.nome, equipamento));
  const chave = item?.servicos.find((s) => mesmoNome(s, servico));
  return chave !== undefined && Number.isInteger(item.precos[chave]) ? item.precos[chave] : null;
}

/**
 * Orçamento estimado do pedido (Pacote 80): o preço de cada serviço em CADA aparelho em que ele aparece (2 aparelhos com
 * Limpeza = 2 × o preço). Sem preço, e "Outros", ficam "a combinar".
 * @returns {{ linhas: {aparelho:number, servico:string, centavos:number|null}[], totalCentavos:number, temACombinar:boolean, temPreco:boolean }}
 */
export function orcamentoDoPedido(aparelhos, catalogo) {
  const linhas = [];
  (aparelhos || []).forEach((a, i) => {
    for (const servico of a.servicos || []) linhas.push({ aparelho: i, servico, centavos: precoDoServico(catalogo, a.equipamento, servico) });
  });
  const totalCentavos = linhas.reduce((t, l) => t + (l.centavos ?? 0), 0);
  return { linhas, totalCentavos, temACombinar: linhas.some((l) => l.centavos === null), temPreco: linhas.some((l) => l.centavos !== null) };
}

// -----------------------------------------------------------------------------
// Edição (lista padrão do dono e a tela "Tipos de serviço"): devolvem { valido, erro, dados }
// -----------------------------------------------------------------------------

export function validarNomeDoEquipamento(nome, catalogo, atual = '') {
  const n = limparNome(nome, MAXIMO_NOME_EQUIPAMENTO);
  if (n.length < 2) return { valido: false, erro: 'Escreva o nome do equipamento.', dados: '' };
  if (mesmoNome(n, SERVICO_OUTROS) || mesmoNome(n, EQUIPAMENTO_OUTRO)) return { valido: false, erro: `"${n}" já existe: é uma opção fixa.`, dados: '' };
  if (normalizarCatalogo(catalogo).some((i) => mesmoNome(i.nome, n) && !mesmoNome(i.nome, atual))) return { valido: false, erro: 'Já existe um equipamento com esse nome.', dados: '' };
  return { valido: true, erro: '', dados: n };
}

/** `lista` = todos os serviços do equipamento (ativos e desativados). */
export function validarNomeDoServico(nome, lista, atual = '') {
  const n = limparNome(nome, MAXIMO_NOME_SERVICO);
  if (n.length < 2) return { valido: false, erro: 'Escreva o nome do serviço.', dados: '' };
  if (mesmoNome(n, SERVICO_OUTROS)) return { valido: false, erro: '"Outros" já existe: fica sempre no fim da lista.', dados: '' };
  if ((lista || []).some((s) => mesmoNome(s, n) && !mesmoNome(s, atual))) return { valido: false, erro: 'Esse serviço já está na lista.', dados: '' };
  return { valido: true, erro: '', dados: n };
}

/** Todos os serviços do equipamento (ativos e desativados), para checar nome repetido. */
export const todosOsServicos = (catalogo, equipamento) => {
  const item = normalizarCatalogo(catalogo).find((i) => mesmoNome(i.nome, equipamento));
  return item ? [...item.servicos, ...item.inativos] : [];
};

const noItem = (catalogo, equipamento, mudar) => normalizarCatalogo(catalogo).map((i) => (mesmoNome(i.nome, equipamento) ? mudar(i) : i));

export function adicionarEquipamento(catalogo, nome) {
  return [...normalizarCatalogo(catalogo), { nome, servicos: [], inativos: [], precos: {} }];
}
export function renomearEquipamento(catalogo, atual, novo) {
  return normalizarCatalogo(catalogo).map((i) => (mesmoNome(i.nome, atual) ? { ...i, nome: novo } : i));
}
export function excluirEquipamento(catalogo, nome) {
  return normalizarCatalogo(catalogo).filter((i) => !mesmoNome(i.nome, nome));
}
export function adicionarServico(catalogo, equipamento, nome, ativo = true) {
  return noItem(catalogo, equipamento, (i) => (ativo ? { ...i, servicos: [...i.servicos, nome] } : { ...i, inativos: [...i.inativos, nome] }));
}
export function renomearServico(catalogo, equipamento, atual, novo) {
  const trocar = (lista) => lista.map((s) => (mesmoNome(s, atual) ? novo : s));
  return noItem(catalogo, equipamento, (i) => {
    const precos = { ...i.precos };
    const antigo = i.servicos.find((s) => mesmoNome(s, atual));
    if (antigo !== undefined && precos[antigo] !== undefined) { precos[novo] = precos[antigo]; delete precos[antigo]; }
    return { ...i, servicos: trocar(i.servicos), inativos: trocar(i.inativos), precos };
  });
}
export function excluirServico(catalogo, equipamento, nome) {
  const sem = (lista) => lista.filter((s) => !mesmoNome(s, nome));
  return noItem(catalogo, equipamento, (i) => ({ ...i, servicos: sem(i.servicos), inativos: sem(i.inativos) }));
}
/** Liga ou desliga o serviço (ativo ↔ desativado). */
export function alternarServico(catalogo, equipamento, nome) {
  return noItem(catalogo, equipamento, (i) => {
    const ativo = i.servicos.find((s) => mesmoNome(s, nome));
    if (ativo !== undefined) return { ...i, servicos: i.servicos.filter((s) => s !== ativo), inativos: [...i.inativos, ativo] };
    const off = i.inativos.find((s) => mesmoNome(s, nome));
    return off === undefined ? i : { ...i, servicos: [...i.servicos, off], inativos: i.inativos.filter((s) => s !== off) };
  });
}
/** Muda nome, equipamento e status de um serviço da lista do dono (move de equipamento se preciso). */
export function editarServicoDoCatalogo(catalogo, { equipamento, nome, novoEquipamento, novoNome, ativo }) {
  const ehAtivo = normalizarCatalogo(catalogo).find((i) => mesmoNome(i.nome, equipamento))?.servicos.some((s) => mesmoNome(s, nome));
  let atual = excluirServico(catalogo, equipamento, nome);
  if (!normalizarCatalogo(atual).some((i) => mesmoNome(i.nome, novoEquipamento))) atual = adicionarEquipamento(atual, novoEquipamento);
  atual = adicionarServico(atual, novoEquipamento, novoNome, ativo ?? ehAtivo);
  return atual;
}

// -----------------------------------------------------------------------------
// Pacote 82 — lista "Qual serviço?" só com os serviços do equipamento do aparelho
// -----------------------------------------------------------------------------
const chaveDoNome = (n) => String(n ?? '').trim().toLocaleLowerCase('pt-BR');

/**
 * Só os tipos de serviço do equipamento do aparelho (ar condicionado vê só os de ar condicionado, geladeira só os de geladeira).
 * Equipamento desconhecido ('' — ex.: aparelho "Outro" sem equipamento): não dá para filtrar, devolve todos.
 */
export function tiposDoEquipamento(tipos, equipamento) {
  const chave = chaveDoNome(equipamento);
  if (!chave) return tipos;
  return tipos.filter((t) => chaveDoNome(equipamentoDoTipo(t)) === chave);
}

/**
 * Opções de "Qual serviço?": "Limpeza · Retorno em 3 meses"; sem retorno fica só "Limpeza" (sem o texto "Sem retorno").
 * Com a lista já filtrada por equipamento o nome basta (sem "(Geladeira)"); sem filtro mantém o rótulo com o equipamento.
 */
export function opcoesDeServico(tipos, { equipamento = '', marcadoId = null, comRetorno = true } = {}) {
  const filtrado = chaveDoNome(equipamento) !== '';
  return tipos.map((t) => {
    const retorno = comRetorno && t.geraRetorno === true && t.retornoPadraoMeses ? `Retorno em ${t.retornoPadraoMeses} ${t.retornoPadraoMeses === 1 ? 'mês' : 'meses'}` : '';
    return { id: t.id, rotulo: `${t.id === marcadoId ? '✓ ' : ''}${[filtrado ? t.nome : rotuloDoTipo(t), retorno].filter(Boolean).join(' · ')}` };
  });
}
