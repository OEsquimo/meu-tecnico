// =============================================================================
// CATÁLOGO DE SERVIÇOS POR EQUIPAMENTO (Pacote 75) — funções puras, testadas em testes/unitarios/pacote75.test.mjs
// =============================================================================
// Uma lista só de equipamentos e dos serviços de cada um. Vale para:
//   * o formulário que o cliente preenche (administrador e dono);
//   * a nova oportunidade do dono (antes eram listas separadas, no código).
// Quem edita: o DONO edita a lista padrão do app; cada EMPRESA parte dela e pode mudar a sua cópia. Quem nunca
// editou acompanha a padrão. O serviço "Outros" não entra aqui: ele fica sempre por último, em toda lista, e o cliente
// escreve o que precisa. O ar condicionado tem 3 serviços que viram botões grandes (fixos) e os demais vão em "Outros serviços".
// =============================================================================

export const EQUIPAMENTO_AR = 'Ar condicionado';
export const EQUIPAMENTO_OUTRO = 'Outro';
export const SERVICO_OUTROS = 'Outros';
/** Serviços do ar condicionado que viram botões grandes no formulário (não se editam). */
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

/** Serviços comuns à maioria dos equipamentos (a base); cada equipamento acrescenta os seus. */
const BASE = ['Manutenção preventiva', 'Manutenção corretiva (conserto)', 'Carga de gás', 'Reparo de vazamento', 'Serviço elétrico', 'Retirada'];

export const CATALOGO_PADRAO = Object.freeze([
  { nome: EQUIPAMENTO_AR, servicos: ['Manutenção corretiva (conserto)', 'Carga de gás', 'Reparo de vazamento', 'Retirada (desinstalação)', 'Reinstalação', 'Remanejamento', 'Serviço elétrico'] },
  { nome: 'Geladeira', servicos: [...BASE, 'Troca de compressor', 'Troca de termostato', 'Troca de borracha da porta'] },
  { nome: 'Freezer', servicos: [...BASE, 'Troca de compressor', 'Troca de termostato', 'Troca de borracha da porta'] },
  { nome: 'Câmara fria', servicos: [...BASE, 'Instalação', 'Troca de compressor', 'Troca do evaporador', 'Troca do controlador', 'Degelo'] },
  { nome: 'Balcão', servicos: [...BASE, 'Troca de compressor', 'Troca de termostato', 'Troca de borracha da porta'] },
  { nome: 'Chopeira', servicos: [...BASE, 'Limpeza do sistema', 'Troca de mangueiras', 'Troca de compressor'] },
].map((i) => Object.freeze({ nome: i.nome, servicos: Object.freeze([...new Set(i.servicos)].filter((s) => s !== EQUIPAMENTO_AR)) })));

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Tira os caracteres que separam campos no texto guardado e nos links, e aperta os espaços. */
export const limparNome = (t, max) => String(t ?? '').replace(/[|~,\n\r;]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const mesmoNome = (a, b) => semAcento(a) === semAcento(b);

/** Lista de equipamentos limpa: nomes sem repetir, serviços sem repetir e sem "Outros" (que é fixo), nos limites. */
export function normalizarCatalogo(itens) {
  const saida = [];
  for (const item of Array.isArray(itens) ? itens : []) {
    const nome = limparNome(item?.nome, MAXIMO_NOME_EQUIPAMENTO);
    if (!nome || mesmoNome(nome, SERVICO_OUTROS) || mesmoNome(nome, EQUIPAMENTO_OUTRO) || saida.some((x) => mesmoNome(x.nome, nome))) continue;
    const servicos = [];
    const proibidos = mesmoNome(nome, EQUIPAMENTO_AR) ? DESTAQUES_AR : [];
    for (const s of Array.isArray(item?.servicos) ? item.servicos : []) {
      const n = limparNome(s, MAXIMO_NOME_SERVICO);
      if (n && !mesmoNome(n, SERVICO_OUTROS) && !proibidos.some((p) => mesmoNome(p, n)) && !servicos.some((x) => mesmoNome(x, n))) servicos.push(n);
    }
    saida.push({ nome, servicos: servicos.slice(0, MAXIMO_SERVICOS_DO_EQUIPAMENTO) });
  }
  return saida.slice(0, MAXIMO_EQUIPAMENTOS);
}

/** O ar condicionado sempre existe (tem os botões fixos): se faltar, volta com a lista padrão dele. */
export function garantirAr(itens) {
  const lista = normalizarCatalogo(itens);
  if (lista.some((i) => mesmoNome(i.nome, EQUIPAMENTO_AR))) return lista;
  return [{ nome: EQUIPAMENTO_AR, servicos: [...CATALOGO_PADRAO[0].servicos] }, ...lista].slice(0, MAXIMO_EQUIPAMENTOS);
}

/** Catálogo em texto (guardado no banco e dentro do link curto): uma linha por equipamento, "Nome~serviço|serviço". */
export function codificarCatalogo(itens) {
  return normalizarCatalogo(itens).map((i) => `${i.nome}~${i.servicos.join('|')}`).join('\n');
}

/** Desfaz `codificarCatalogo`. Devolve null se o texto estiver vazio ou quebrado. */
export function decodificarCatalogo(texto) {
  const t = String(texto ?? '');
  if (!t.trim() || t.length > MAXIMO_CATALOGO_TEXTO) return null;
  const itens = t.split('\n').map((linha) => {
    const [nome = '', lista = ''] = linha.split('~');
    return { nome, servicos: lista.split('|') };
  });
  const limpo = garantirAr(itens);
  return limpo.length > 0 ? limpo : null;
}

/** O catálogo que vale: o da empresa (se ela editou), senão o padrão do app (se o dono editou), senão o do código. */
export function catalogoEfetivo({ empresa = null, padrao = null } = {}) {
  const daEmpresa = decodificarCatalogo(empresa?.texto);
  if (daEmpresa) return daEmpresa;
  return decodificarCatalogo(padrao?.texto) || CATALOGO_PADRAO.map((i) => ({ nome: i.nome, servicos: [...i.servicos] }));
}

export const nomesDosEquipamentos = (catalogo) => normalizarCatalogo(catalogo).map((i) => i.nome);
export const ehAr = (nome) => mesmoNome(nome, EQUIPAMENTO_AR);

/** Serviços que o ar condicionado mostra em "Outros serviços" (sem os botões fixos e sem "Outros"). */
export function servicosExtrasDoAr(catalogo) {
  return (normalizarCatalogo(catalogo).find((i) => ehAr(i.nome))?.servicos) || [];
}

/**
 * Lista completa de serviços de um equipamento, na ordem em que aparece: (ar condicionado: os 3 botões fixos) + os do
 * catálogo + "Outros" por último. Equipamento que não está no catálogo ("Outro" digitado): só "Outros".
 */
export function servicosDoEquipamento(catalogo, equipamento) {
  const item = normalizarCatalogo(catalogo).find((i) => mesmoNome(i.nome, equipamento));
  if (!item) return [SERVICO_OUTROS];
  return [...(ehAr(item.nome) ? DESTAQUES_AR : []), ...item.servicos, SERVICO_OUTROS];
}

// -----------------------------------------------------------------------------
// Edição (usada pela tela "Serviços por equipamento"): devolvem { valido, erro, dados }
// -----------------------------------------------------------------------------

export function validarNomeDoEquipamento(nome, catalogo, atual = '') {
  const n = limparNome(nome, MAXIMO_NOME_EQUIPAMENTO);
  if (n.length < 2) return { valido: false, erro: 'Escreva o nome do equipamento.', dados: '' };
  if (mesmoNome(n, SERVICO_OUTROS) || mesmoNome(n, EQUIPAMENTO_OUTRO)) return { valido: false, erro: `"${n}" já existe: é uma opção fixa.`, dados: '' };
  if (normalizarCatalogo(catalogo).some((i) => mesmoNome(i.nome, n) && !mesmoNome(i.nome, atual))) return { valido: false, erro: 'Já existe um equipamento com esse nome.', dados: '' };
  return { valido: true, erro: '', dados: n };
}

export function validarNomeDoServico(nome, lista, atual = '', equipamento = '') {
  const n = limparNome(nome, MAXIMO_NOME_SERVICO);
  if (n.length < 2) return { valido: false, erro: 'Escreva o nome do serviço.', dados: '' };
  if (mesmoNome(n, SERVICO_OUTROS)) return { valido: false, erro: '"Outros" já existe: fica sempre no fim da lista.', dados: '' };
  if (ehAr(equipamento) && DESTAQUES_AR.some((d) => mesmoNome(d, n))) return { valido: false, erro: `"${n}" já é um botão fixo do ar condicionado.`, dados: '' };
  if ((lista || []).some((s) => mesmoNome(s, n) && !mesmoNome(s, atual))) return { valido: false, erro: 'Esse serviço já está na lista.', dados: '' };
  return { valido: true, erro: '', dados: n };
}

export function adicionarEquipamento(catalogo, nome) {
  return [...normalizarCatalogo(catalogo), { nome, servicos: [] }];
}
export function renomearEquipamento(catalogo, atual, novo) {
  return normalizarCatalogo(catalogo).map((i) => (mesmoNome(i.nome, atual) ? { ...i, nome: novo } : i));
}
/** O ar condicionado não se exclui (tem os botões fixos do formulário). */
export function excluirEquipamento(catalogo, nome) {
  return normalizarCatalogo(catalogo).filter((i) => ehAr(i.nome) || !mesmoNome(i.nome, nome));
}
export function adicionarServico(catalogo, equipamento, nome) {
  return normalizarCatalogo(catalogo).map((i) => (mesmoNome(i.nome, equipamento) ? { ...i, servicos: [...i.servicos, nome] } : i));
}
export function renomearServico(catalogo, equipamento, atual, novo) {
  return normalizarCatalogo(catalogo).map((i) => (mesmoNome(i.nome, equipamento) ? { ...i, servicos: i.servicos.map((s) => (mesmoNome(s, atual) ? novo : s)) } : i));
}
export function excluirServico(catalogo, equipamento, nome) {
  return normalizarCatalogo(catalogo).map((i) => (mesmoNome(i.nome, equipamento) ? { ...i, servicos: i.servicos.filter((s) => !mesmoNome(s, nome)) } : i));
}
