// =============================================================================
// DADOS DO ROBÔ — executa as consultas (só leitura) com os MESMOS serviços do app (Pacote 108)
// =============================================================================
// Técnico: só os próprios serviços (igual à Agenda dele). Administrador: tudo. Cliente/visitante: nada (cai na biblioteca).
// Nada é gravado, nada é inventado: sem resultado, o robô diz que não encontrou.
// =============================================================================

import { sessao, empresaId, tiposAtivos } from '../nucleo/sessao.js';
import { listarAgendados, listarConcluidosECancelados, listarServicosDoCliente, buscarServico } from '../servicos/servicos.js';
import { listarClientes } from '../servicos/clientes.js';
import { listarAparelhosDoCliente } from '../servicos/aparelhos.js';
import { resumoDoAparelho, equipamentoDoAparelho } from '../dominio/aparelhos.js';
import { tiposDoEquipamento } from '../dominio/catalogo-servicos.js';
import { duracaoDoTipo } from '../telas/agendamento-comum.js';
import { tecnicosParaAtribuir } from '../servicos/equipe.js';
import { listarFolgas, criarFolga } from '../servicos/folgas.js';
import { horariosLivresDoDia } from '../dominio/disponibilidade.js';
import { expedienteDaEmpresa, regrasDaEmpresa } from '../dominio/expediente.js';
import { nomesDosTecnicos, servicoTemTecnico } from '../dominio/servicos.js';
import { perfisDoUsuario } from './busca.js';
import { acharPessoas, filtrarPorNomeDito, interpretarNomeDoCliente, interpretarTelefone } from './interpretar.js';
import { interpretarOperacao, escolherAlvo, rotuloDoAlvo, dataISO, TEXTOS } from './operacoes.js';
import { paginaAtual } from './contexto.js';
import { interpretarConsulta, filtrarLinhas, linhaDoServico } from './consultas.js';

const dois = (n) => String(n).padStart(2, '0');
const isoDe = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const dataDe = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
const MAX_LINHAS = 15;

export function hojeLocal(agora = new Date()) { return isoDe(agora); }

/** O robô pode consultar dados para esta pessoa? (administrador e técnico; o dono do app sem empresa não tem agenda) */
export function podeConsultar() {
  const p = perfisDoUsuario(sessao);
  return Boolean(empresaId()) && (p.has('admin') || p.has('tecnico'));
}
const ehAdmin = () => perfisDoUsuario(sessao).has('admin');

function botoesDosServicos(linhas) {
  return linhas.slice(0, MAX_LINHAS).map((l) => ({
    rotulo: `${dois(l.dataAgendada.getHours())}:${dois(l.dataAgendada.getMinutes())} ${String(l.clienteNome || '').split(' ')[0]}`.trim(),
    rota: `/servico/${l.id}`,
  }));
}

async function buscarLinhas(periodo, situacao) {
  const id = empresaId();
  const de = dataDe(periodo.de); const ate = dataDe(periodo.ate);
  const tecnicoUid = ehAdmin() ? null : sessao.usuario?.uid ?? null;
  const partes = [];
  if (!situacao || situacao === 'agendado' || situacao === 'todos') partes.push(listarAgendados({ empresaId: id, de, ate, tecnicoUid }));
  if (situacao === 'concluido' || situacao === 'cancelado' || situacao === 'todos' || !situacao) partes.push(listarConcluidosECancelados({ empresaId: id, de, ate, tecnicoUid }));
  const lotes = await Promise.all(partes);
  return lotes.flat();
}

async function consultarAgenda(c) {
  const { periodo } = c;
  const situacao = c.situacao === 'todos' ? null : c.situacao;
  const todas = await buscarLinhas(periodo, c.situacao);
  const linhas = filtrarLinhas(todas, { hora: c.hora, parteDoDia: c.parteDoDia, situacao, tecnico: ehAdmin() ? c.tecnico : null, nomesDosTecnicos });
  const comData = periodo.tipo !== 'dia';
  const quando = c.hora ? ` às ${c.hora}` : c.parteDoDia ? ` (${{ manha: 'manhã', tarde: 'tarde', noite: 'noite' }[c.parteDoDia]})` : '';
  if (linhas.length === 0) {
    return { de: 'bot', titulo: `${periodo.rotulo}${quando}`, texto: 'Não encontrei agendamentos para essa data.' + (c.situacao ? '' : '') };
  }
  const mostradas = linhas.slice(0, MAX_LINHAS);
  const m = {
    de: 'bot', titulo: `${periodo.rotulo}${quando}`,
    texto: `${linhas.length} ${linhas.length === 1 ? 'serviço' : 'serviços'}:`,
    linhas: mostradas.map((l) => linhaDoServico(l, { comData, nomesDosTecnicos })),
    itens: botoesDosServicos(linhas), itensRotulo: 'Abrir serviço:',
  };
  if (linhas.length > MAX_LINHAS) m.nota = `Mostrei os primeiros ${MAX_LINHAS}. Peça por dia, manhã ou tarde para ver o resto.`;
  return m;
}

async function consultarLivres(c) {
  if (!ehAdmin()) return { de: 'bot', texto: 'Os horários livres da empresa só o administrador consulta. Você vê os seus serviços na Agenda.' };
  const { periodo } = c;
  if (periodo.tipo !== 'dia') return { de: 'bot', texto: 'Diga um dia só, por exemplo: "horários livres amanhã".' };
  const id = empresaId();
  const usuario = sessao.usuario;
  const [tecnicos, agendados] = await Promise.all([
    tecnicosParaAtribuir(id, { uid: usuario.uid, nome: usuario.nome, atende: sessao.empresa?.adminAtende !== false }),
    listarAgendados({ empresaId: id, de: dataDe(periodo.de), ate: dataDe(periodo.ate) }),
  ]);
  const livres = horariosLivresDoDia({ expediente: expedienteDaEmpresa(sessao.empresa), iso: periodo.de, duracaoMin: 60, tecnicos, agendados, regras: regrasDaEmpresa(sessao.empresa) });
  let horas = livres.map((l) => l.hora);
  if (c.parteDoDia) horas = horas.filter((h) => { const n = Number(h.slice(0, 2)); return c.parteDoDia === 'manha' ? n < 12 : c.parteDoDia === 'tarde' ? n >= 12 && n < 18 : n >= 18; });
  const ocupadas = filtrarLinhas(agendados, { nomesDosTecnicos });
  if (c.ocupados) {
    if (!ocupadas.length) return { de: 'bot', titulo: periodo.rotulo, texto: 'Nenhum horário ocupado nessa data.' };
    return { de: 'bot', titulo: `${periodo.rotulo} — ocupados`, linhas: ocupadas.slice(0, MAX_LINHAS).map((l) => linhaDoServico(l, { nomesDosTecnicos })), itens: botoesDosServicos(ocupadas), itensRotulo: 'Abrir serviço:' };
  }
  if (!horas.length) return { de: 'bot', titulo: periodo.rotulo, texto: 'Não encontrei horários livres nessa data (considerando serviço de 1 hora).' };
  return { de: 'bot', titulo: `${periodo.rotulo} — horários livres`, texto: horas.join(', '), nota: 'Considera serviço de 1 hora, o expediente e as folgas da equipe.', abrir: { rota: '/agendar', rotulo: 'Abrir Agendar', preenche: false } };
}

async function consultarCliente(c) {
  if (!ehAdmin()) return { de: 'bot', texto: 'A consulta de clientes é só do administrador. O técnico vê o cliente dentro de cada serviço dele.' };
  const id = empresaId();
  const clientes = await listarClientes(id);
  let achados = [];
  const fone = interpretarTelefone(c.texto);
  if (fone) {
    const digitos = String(fone).replace(/\D/g, '');
    achados = clientes.filter((x) => { const d = String(x.whatsapp || '').replace(/\D/g, ''); return d && (d.endsWith(digitos) || digitos.endsWith(d)); }).map((x) => ({ id: x.id, nome: x.nome }));
  }
  if (!achados.length) {
    const r = acharPessoas(c.texto, clientes.map((x) => ({ id: x.id, nome: x.nome })));
    achados = filtrarPorNomeDito(r.achados, interpretarNomeDoCliente(c.texto));
  }
  if (!achados.length) return { de: 'bot', texto: 'Não encontrei esse cliente. Confira o nome ou o telefone.' };
  if (achados.length > 1) return { de: 'bot', texto: 'Achei mais de um cliente com esse nome. Qual deles?', itens: achados.slice(0, MAX_LINHAS).map((a) => ({ rotulo: a.nome, rota: `/cliente/${a.id}` })), itensRotulo: 'Abrir cliente:' };
  const cli = clientes.find((x) => x.id === achados[0].id);
  const base = { de: 'bot', titulo: cli.nome, itens: [{ rotulo: 'Abrir cliente', rota: `/cliente/${cli.id}` }], itensRotulo: '' };
  const endereco = (cli.enderecos || [])[0];
  if (c.alvo === 'aparelhos') {
    const ap = await listarAparelhosDoCliente(id, cli.id);
    return { ...base, texto: ap.length ? `${ap.length} ${ap.length === 1 ? 'aparelho' : 'aparelhos'}:` : 'Esse cliente não tem aparelho cadastrado.', linhas: ap.slice(0, MAX_LINHAS).map((a) => [a.nome || a.tipo, a.btus ? `${a.btus} BTUs` : '', a.descricao].filter(Boolean).join(' · ')), itens: [...base.itens, ...ap.slice(0, 8).map((a) => ({ rotulo: a.nome || (a.btus ? `${a.btus} BTUs` : 'Aparelho'), rota: `/aparelho/${a.id}/editar` }))] };
  }
  if (c.alvo === 'historico') {
    const lista = (await listarServicosDoCliente(id, cli.id)).filter((s) => s.dataAgendada instanceof Date);
    return { ...base, texto: lista.length ? `${lista.length} ${lista.length === 1 ? 'serviço' : 'serviços'}, do mais recente:` : 'Esse cliente ainda não tem serviço.', linhas: lista.slice(0, MAX_LINHAS).map((s) => linhaDoServico(s, { comData: true, nomesDosTecnicos })), itens: [...base.itens, ...lista.slice(0, 8).map((s) => ({ rotulo: `${dois(s.dataAgendada.getDate())}/${dois(s.dataAgendada.getMonth() + 1)}`, rota: `/servico/${s.id}` }))], itensRotulo: 'Abrir:' };
  }
  const linhas = [cli.whatsapp ? `Telefone: ${cli.whatsapp}` : 'Sem telefone cadastrado.'];
  if (c.alvo !== 'telefone' && endereco) linhas.push(`Endereço: ${[endereco.rua, endereco.numero, endereco.bairro, endereco.cidade].filter(Boolean).join(', ')}`);
  return { ...base, linhas };
}

/**
 * Se a frase for uma consulta, executa e devolve a mensagem do robô; senão null (segue o fluxo normal).
 * { de:'bot', ..., itens:[{rotulo, rota}] } ou uma pergunta com chips quando o dia já passou.
 */
export async function responderConsulta(texto, { hoje = hojeLocal() } = {}) {
  if (!podeConsultar()) return null;
  const c = interpretarConsulta(texto, hoje);
  if (!c) return null;
  try {
    if (c.periodo?.passada) {
      return { de: 'bot', texto: `O dia ${c.periodo.dia} já passou neste mês. Qual você quer ver?`, sugestoes: c.periodo.opcoes };
    }
    if (c.tipo === 'agenda') return await consultarAgenda(c);
    if (c.tipo === 'livres') return await consultarLivres(c);
    if (c.tipo === 'cliente') return await consultarCliente(c);
  } catch (erro) {
    console.error('[robo] consulta falhou:', erro);
    return { de: 'bot', texto: 'Não consegui consultar agora. Tente de novo em instantes.' };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// Agendar por conversa (Pacote 109): os dados reais que o fluxo precisa. Só leitura.
// ---------------------------------------------------------------------------------------------------------------
export function podeAgendarPorConversa() { return podeConsultar() && ehAdmin(); }

export function dadosParaAgendar() {
  const id = empresaId();
  const usuario = sessao.usuario;
  let clientes = null; let equipe = null;
  const listaClientes = async () => (clientes ||= await listarClientes(id));
  const listaEquipe = async () => (equipe ||= await tecnicosParaAtribuir(id, { uid: usuario.uid, nome: usuario.nome, atende: sessao.empresa?.adminAtende !== false }));
  return {
    clientes: async () => (await listaClientes()).map((c) => ({ id: c.id, nome: c.nome })),
    tecnicos: async () => (await listaEquipe()).map((t) => ({ id: t.uid, nome: t.nome })),
    aparelhos: async (clienteId) => (await listarAparelhosDoCliente(id, clienteId)).map((a) => ({ id: a.id, rotulo: resumoDoAparelho(a), equipamento: equipamentoDoAparelho(a) })),
    tipos: async (aparelhoId, equipamento = '') => tiposDoEquipamento(tiposAtivos(), aparelhoId ? equipamento : '').map((t) => ({ id: t.id, nome: t.nome, duracaoMin: duracaoDoTipo(t) })),
    livres: async (iso, duracaoMin) => {
      const base = new Date(`${iso}T12:00:00`);
      const [tecnicos, agendados] = await Promise.all([
        listaEquipe(),
        listarAgendados({ empresaId: id, de: new Date(base.getTime() - 36 * 3600000), ate: new Date(base.getTime() + 36 * 3600000) }),
      ]);
      return horariosLivresDoDia({ expediente: expedienteDaEmpresa(sessao.empresa), iso, duracaoMin, tecnicos, agendados, regras: regrasDaEmpresa(sessao.empresa) })
        .map((l) => ({ hora: l.hora, tecnicos: l.tecnicos.map((t) => ({ uid: t.uid, nome: t.nome })) }));
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Concluir / iniciar serviço (Pacote 110): o robô acha o serviço certo e ABRE a tela; quem confirma é a pessoa.
// ---------------------------------------------------------------------------------------------------------------
function mensagemDoAlvo(acao, l, hoje) {
  const T = TEXTOS[acao];
  return {
    de: 'bot', titulo: T.titulo, texto: rotuloDoAlvo(l, hoje), nota: T.nota,
    abrir: { rota: T.rota(l.id), rotulo: T.botao, preenche: false },
  };
}

export async function responderOperacao(texto, { hoje = hojeLocal() } = {}) {
  if (!podeConsultar()) return null;
  const op = interpretarOperacao(texto);
  if (!op) return null;
  const { acao } = op;
  const T = TEXTOS[acao];
  try {
    const id = empresaId();
    const uid = sessao.usuario?.uid ?? null;
    const admin = ehAdmin();
    const verbo = acao === 'concluir' ? 'concluir' : 'iniciar';
    // 1) "este serviço": o que está aberto na tela
    const reg = paginaAtual().registro;
    const nomeouAlgo = interpretarNomeMarcador(texto);
    if (reg?.tipo === 'servico' && (op.este || !nomeouAlgo)) {
      const s = await buscarServico(id, reg.id);
      if (!s) return { de: 'bot', texto: 'Não achei esse serviço.' };
      if (!admin && !servicoTemTecnico(s, uid)) return { de: 'bot', texto: 'Esse serviço não é seu.' };
      if (s.status === 'concluido') return { de: 'bot', texto: 'Esse serviço já está concluído.' };
      if (s.status === 'cancelado') return { de: 'bot', texto: 'Esse serviço está cancelado.' };
      if (acao === 'iniciar' && s.iniciadoEm instanceof Date) return { de: 'bot', texto: 'Esse serviço já foi iniciado.' };
      if (acao === 'iniciar' && dataISO(s.dataAgendada) !== hoje) return { de: 'bot', texto: 'O serviço só pode ser iniciado no dia dele.' };
      return mensagemDoAlvo(acao, s, hoje);
    }
    // 2) procura nos agendados (técnico: só os dele)
    const fimDeHoje = new Date(`${hoje}T00:00:00`); fimDeHoje.setDate(fimDeHoje.getDate() + 1);
    const candidatos = await listarAgendados({ empresaId: id, ate: fimDeHoje, tecnicoUid: admin ? null : uid });
    let lista = candidatos.filter((l) => l.dataAgendada instanceof Date);
    if (acao === 'iniciar') lista = lista.filter((l) => dataISO(l.dataAgendada) === hoje && !(l.iniciadoEm instanceof Date));
    const r = escolherAlvo(lista, texto, hoje);
    if (r.tipo === 'nenhum') return { de: 'bot', texto: `Não encontrei serviço agendado para ${verbo}${acao === 'iniciar' ? ' hoje' : ''}${admin ? '' : ' entre os seus'}. Confira o nome do cliente.` };
    if (r.tipo === 'um') return mensagemDoAlvo(acao, r.linhas[0], hoje);
    if (r.tipo === 'perguntar') return { de: 'bot', texto: `Tem ${r.linhas.length} serviços. De qual cliente?` };
    return {
      de: 'bot', titulo: T.titulo, texto: 'Qual destes?',
      itens: r.linhas.slice(0, MAX_LINHAS).map((l) => ({ rotulo: rotuloDoAlvo(l, hoje), rota: T.rota(l.id) })), itensRotulo: 'Abrir:',
      nota: acao === 'concluir' ? 'Toque no serviço para abrir a tela Concluir. Nada foi concluído ainda.' : 'Toque no serviço para abrir. Lá toque em **Iniciar serviço**. Nada foi iniciado ainda.',
    };
  } catch (erro) {
    console.error('[robo] operação falhou:', erro);
    return { de: 'bot', texto: 'Não consegui procurar o serviço agora. Tente de novo em instantes.' };
  }
}
// a frase nomeia cliente, hora ou dia? (então não é "este serviço")
function interpretarNomeMarcador(texto) { return /\b(da|do|de|para|cliente)\s+[A-Za-zÀ-ÿ]{3,}|\b\d{1,2}\s*(h|:)|\bamanha\b|\bontem\b/i.test(String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '')) && !/\b(servico|atendimento|visita)\s*$/i.test(texto); }

// ---------------------------------------------------------------------------------------------------------------
// Bloquear dias (Pacote 111): usa as Folgas da equipe. Só administrador; grava só depois de CONFIRMAR BLOQUEIO.
// ---------------------------------------------------------------------------------------------------------------
export function dadosParaBloquear() {
  const id = empresaId();
  const usuario = sessao.usuario;
  return {
    tecnicos: async () => (await tecnicosParaAtribuir(id, { uid: usuario.uid, nome: usuario.nome, atende: sessao.empresa?.adminAtende !== false })).map((t) => ({ id: t.uid, nome: t.nome })),
    folgas: () => listarFolgas(id),
    expediente: async () => expedienteDaEmpresa(sessao.empresa),
    agendados: (de, ate) => listarAgendados({ empresaId: id, de: dataDe(de), ate: dataDe(isoMais(ate, 1)) }),
    salvar: (dados) => criarFolga(id, dados),
  };
}
function isoMais(iso, n) { const d = dataDe(iso); d.setDate(d.getDate() + n); return isoDe(d); }
