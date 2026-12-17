// =============================================================================
// PEDIDO DO CLIENTE POR APARELHO — ligar cada aparelho do pedido ao cadastro (Pacote 74)
// =============================================================================
// Funções puras (sem tela, sem banco), testadas em testes/unitarios/pacote74.test.mjs.
//
// O cliente descreve cada aparelho com palavras simples ("Quarto: Limpeza, Manutenção"). O administrador liga cada
// item ao aparelho cadastrado do cliente (o app só SUGERE) ou cria um aparelho novo só com o lugar.
// =============================================================================

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Sugere, para cada aparelho do pedido, o aparelho cadastrado que combina: o nome do cadastro contém o lugar
 * ("Quarto do Casal" combina com "Quarto"). Um aparelho cadastrado não é sugerido para dois itens se houver outro livre.
 * @returns {string[]} um id por item do pedido ('' = nenhum combina: fica "Novo aparelho")
 */
export function sugerirAparelhos(itens, cadastrados) {
  const usados = new Set();
  return itens.map((item) => {
    const lugar = semAcento(item.local);
    if (!lugar) return '';
    const combinam = cadastrados.filter((a) => semAcento(a.nome).includes(lugar) || (semAcento(a.nome) && lugar.includes(semAcento(a.nome))));
    const livre = combinam.find((a) => !usados.has(a.id));
    if (!livre) return '';
    usados.add(livre.id);
    return livre.id;
  });
}

/**
 * Tipo de serviço da empresa que corresponde ao serviço que o cliente marcou (pelo nome, sem acento):
 * Limpeza, Instalação e Manutenção ligam ao tipo de nome igual ou parecido; "Outros" nunca liga a nada.
 */
export function tipoDoServicoDoCliente(nome, tipos) {
  const raiz = { Limpeza: 'limpeza', 'Instalação': 'instala', 'Manutenção': 'manuten' }[nome];
  if (!raiz) return null;
  const ativos = (tipos || []).filter((t) => t && t.ativo !== false);
  return ativos.find((t) => semAcento(t.nome) === semAcento(nome)) || ativos.find((t) => semAcento(t.nome).includes(raiz)) || null;
}

/**
 * Monta os cartões de aparelho do agendamento a partir do pedido.
 * @param {Array<{local:string, servicos:string[], outros:string}>} itens
 * @param {string[]} aparelhoIds o aparelho (cadastrado ou recém-criado) de cada item, na mesma ordem
 * @returns {Array<{ aparelhoId: string, tipoIds: string[], obs: string }>} itens do mesmo aparelho viram um cartão só.
 *   O que não tem tipo de serviço na empresa (Outros, ou Manutenção sem tipo parecido) vai escrito em `obs`.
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
      const tipo = tipoDoServicoDoCliente(nome, tipos);
      if (tipo) { if (!g.tipoIds.includes(tipo.id)) g.tipoIds.push(tipo.id); } else escritos.push(nome === 'Outros' && item.outros ? `Outros: ${item.outros}` : nome);
    }
    if (escritos.length > 0) g.obs = [g.obs, `Pedido do cliente: ${escritos.join('; ')}`].filter(Boolean).join('\n');
  });
  return grupos;
}
