// =============================================================================
// TIPOS DE SERVIÇO — Limpeza, Instalação, Carga de gás... (editáveis)
// =============================================================================
// O administrador pode criar outros tipos. Cada tipo diz se "gera retorno"
// (lembrete de limpeza/manutenção) e qual o prazo padrão sugerido.
// Pacote 80: cada tipo pertence a um equipamento (Ar condicionado, Geladeira...) e pode estar ativado ou desativado.
// O nome do tipo é COPIADO para cada serviço: apagar ou renomear um tipo não
// altera o histórico.
// =============================================================================

import { gravar, operacao as op, novoId } from '../nucleo/banco.js';
import { DURACAO_PADRAO_MIN } from '../nucleo/constantes.js';
import { recarregarTipos, sessao } from '../nucleo/sessao.js';
import { invalidarCache } from '../nucleo/cache.js';
import { EQUIPAMENTO_AR, equipamentoDoTipo } from '../dominio/catalogo-servicos.js';

const caminho = (empresaId) => `empresas/${empresaId}/tiposServico`;

export async function criarTipo(empresaId, { nome, geraRetorno, retornoPadraoMeses, duracaoMin = DURACAO_PADRAO_MIN, equipamento = EQUIPAMENTO_AR, ativo = true }) {
  const maior = Math.max(0, ...sessao.tipos.map((t) => t.ordem ?? 0));
  const id = novoId(caminho(empresaId));
  await gravar([op.criar(`${caminho(empresaId)}/${id}`, { nome, geraRetorno, retornoPadraoMeses, duracaoMin, ativo, ordem: maior + 1, equipamento })]);
  await recarregarTipos();
  return id;
}

export async function atualizarTipo(empresaId, tipo, { nome, geraRetorno, retornoPadraoMeses, duracaoMin, ativo, equipamento }) {
  await gravar([op.definir(`${caminho(empresaId)}/${tipo.id}`, {
    nome, geraRetorno, retornoPadraoMeses, duracaoMin: duracaoMin ?? tipo.duracaoMin ?? DURACAO_PADRAO_MIN, ativo: ativo ?? tipo.ativo ?? true, ordem: tipo.ordem ?? 0, equipamento: equipamento ?? equipamentoDoTipo(tipo),
  })]);
  await recarregarTipos();
}

export async function excluirTipo(empresaId, id) {
  // O preço padrão vai junto (serviços já feitos guardam o próprio valor).
  await gravar([op.apagar(`${caminho(empresaId)}/${id}`), op.apagar(`empresas/${empresaId}/precos/${id}`)]);
  invalidarCache(`${empresaId}:precos`);
  
  await recarregarTipos();
}
