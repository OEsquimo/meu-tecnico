// =============================================================================
// PEDIDOS DE PLANO (Pacote 50) — funções puras
// =============================================================================
// O administrador paga por Pix e avisa; o dono do app confere o Pix no banco e
// confirma. Aqui ficam as regras de código, tipo, validade, avisos e mensagens.
// =============================================================================

import { LIMITE_ILIMITADO } from '../nucleo/constantes.js';
import { situacaoConta, fimDoTeste, pagoVigente } from './planos.js';
import { paraISO, diasEntre, formatarDataBR } from './datas.js';
import { formatarReais } from './dinheiro.js';

const MS_DIA = 86400000;

export const STATUS_DO_PEDIDO = ['aberto', 'ativado', 'recusado', 'cancelado'];
export const ROTULOS_DO_STATUS = { aberto: 'Aguardando', ativado: 'Ativado', recusado: 'Recusado', cancelado: 'Cancelado' };
export const ROTULOS_DO_TIPO = { renovacao: 'Renovação', troca: 'Troca de plano', novo: 'Novo plano' };
export const DIAS_PEDIDO_ANTIGO = 7;
export const DIAS_AVISO_VENCIMENTO = 7;
export const DIAS_DE_PLANO = 30;
export const MOTIVOS_DE_RECUSA = ['Pix não localizado', 'Valor diferente'];

/** Letras e números sem confusão (sem 0, 1, I, L, O). Tem de bater com a regex das regras do Firestore. */
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Código do pedido: MT- e 6 caracteres (ex.: MT-7K3Q9X). "aleatorio" devolve um número de 0 a 1. */
export function gerarCodigo(aleatorio = Math.random) {
  let c = '';
  for (let i = 0; i < 6; i++) c += ALFABETO[Math.min(ALFABETO.length - 1, Math.floor(aleatorio() * ALFABETO.length))];
  return `MT-${c}`;
}

export function codigoValido(codigo) {
  return /^MT-[2-9A-HJKMNP-Z]{6}$/.test(String(codigo || ''));
}

/**
 * Tipo do pedido:
 *  - renovacao: mesmo plano que a empresa já tem (vigente ou vencido);
 *  - troca: plano pago vigente e o pedido é de OUTRO plano;
 *  - novo: vinha do teste, do Grátis ou de um plano vencido diferente.
 */
export function tipoDoPedido(empresa, regras, planoId, agora = new Date()) {
  const situacao = situacaoConta(empresa, regras, agora);
  if (empresa.planoId === planoId && empresa.planoId !== 'gratis' && (situacao === 'ativa' || situacao === 'vencida')) return 'renovacao';
  if (situacao === 'ativa') return 'troca';
  return 'novo';
}

/**
 * Até quando o plano fica válido depois da confirmação (30 dias):
 *  - renovação com plano vigente: soma ao fim atual;
 *  - novo plano durante o TESTE: conta a partir do fim do teste (a empresa não perde os dias que sobraram);
 *  - troca, vencido ou Grátis: conta a partir de hoje (os dias que sobravam do plano antigo não são somados).
 */
export function validadeDoPedido({ empresa, regras, tipo, agora = new Date() }) {
  let base = agora;
  if (tipo === 'renovacao' && pagoVigente(empresa, agora)) base = empresa.planoAte;
  else if (tipo === 'novo') {
    const fim = situacaoConta(empresa, regras, agora) === 'teste' ? fimDoTeste(empresa, regras) : null;
    if (fim && fim.getTime() > agora.getTime()) base = fim;
  }
  return new Date(base.getTime() + DIAS_DE_PLANO * MS_DIA);
}

/** Dias (de calendário) de hoje até a data. 0 = hoje, 1 = amanhã, negativo = já passou. */
export function diasParaData(data, agora = new Date()) {
  return diasEntre(paraISO(agora), paraISO(data));
}

/** "hoje", "amanhã" ou "em N dias". */
export function textoDeDias(dias) {
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'amanhã';
  return `em ${dias} dias`;
}

/**
 * Aviso de limite: se o plano pedido permite menos clientes do que a empresa já tem.
 * Devolve o texto ou '' quando está tudo certo.
 */
export function avisoDeLimite({ usados, limite, nomePlano }) {
  if (!Number.isFinite(limite) || limite >= LIMITE_ILIMITADO || usados <= limite) return '';
  return `Você tem ${usados} clientes. O plano ${nomePlano} permite até ${limite}: seus clientes continuam guardados, mas você só cadastra novos quando ficar abaixo do limite.`;
}

/** Pedido aberto há muito tempo (a lista do dono marca "há N dias"). */
export function ehAntigo(pedido, agora = new Date()) {
  return pedido?.status === 'aberto' && pedido.criadoEm instanceof Date
    && agora.getTime() - pedido.criadoEm.getTime() >= DIAS_PEDIDO_ANTIGO * MS_DIA;
}

export function diasDoPedido(pedido, agora = new Date()) {
  if (!(pedido?.criadoEm instanceof Date)) return 0;
  return Math.max(0, diasEntre(paraISO(pedido.criadoEm), paraISO(agora)));
}

/** Documento do pedido (sem criadoEm, que o servidor carimba). */
export function montarPedido({ empresaId, empresa, plano, valorCentavos, tipo, codigo, emailAdmin }) {
  return {
    empresaId,
    empresaNome: String(empresa.nome || '').slice(0, 100),
    emailAdmin: String(emailAdmin || empresa.emailAdmin || '').slice(0, 120),
    planoId: plano.id,
    planoNome: String(plano.nome || '').slice(0, 40),
    valorCentavos,
    tipo,
    codigo,
    status: 'aberto',
  };
}

/** Mensagem que o administrador manda ao dono ("Já paguei"). */
export function mensagemDoPedido(pedido) {
  return `Olá! Paguei o plano ${pedido.planoNome} (${formatarReais(pedido.valorCentavos)}) no Meu Técnico. `
    + `Código do pedido: ${pedido.codigo}. Empresa: ${pedido.empresaNome}. E-mail: ${pedido.emailAdmin}. `
    + 'Vou enviar o comprovante por aqui.';
}

/** Mensagem que o dono manda à empresa quando ativa o plano. */
export function mensagemDeAtivacao(pedido, ate) {
  return `Olá! Seu plano ${pedido.planoNome} está ativo até ${formatarDataBR(ate)}. Obrigado!`;
}

/** Link do WhatsApp sem número: o próprio WhatsApp pergunta para quem enviar. */
export function linkWhatsappSemNumero(texto) {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
