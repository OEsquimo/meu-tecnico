// =============================================================================
// RASCUNHO DO CADASTRO DE CLIENTE (Pacote 88)
// =============================================================================
// O celular fecha o app quando a pessoa vai ao WhatsApp e, ao voltar, o app reinicia. Para não perder o que foi
// digitado, o cadastro de CLIENTE NOVO guarda um rascunho no celular (localStorage):
//   * guarda enquanto digita e ao sair do app;
//   * apaga ao tocar em "Cadastrar cliente" (depois de conferir os campos) e ao tocar em "Voltar" no cadastro;
//   * o Início mostra "Continuar cadastro de <nome>"; só o mesmo usuário e a mesma empresa veem o rascunho;
//   * vale por 7 dias; cadastro em branco não vira rascunho.
// Nada vai para o servidor.
// =============================================================================

const CHAVE = 'meu-tecnico:rascunho-cliente';
export const VALIDADE_DO_RASCUNHO_MS = 7 * 24 * 60 * 60 * 1000;
const CAMPOS_ENDERECO = ['id', 'apelido', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'lat', 'lng'];

const texto = (v, max) => String(v ?? '').slice(0, max);

/** Tem o que guardar? (nome, telefone, observações ou algum endereço preenchido) */
export function temConteudo(d) {
  if (!d) return false;
  if ((d.nome || '').trim() || (d.whatsapp || '').replace(/\D/g, '') || (d.observacoes || '').trim()) return true;
  return (d.enderecos || []).some((e) => ['apelido', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade'].some((k) => String(e[k] || '').trim()));
}

/** Limpa o que veio do formulário: só campos conhecidos, com tamanho limitado. */
export function limparRascunho(d) {
  const enderecos = (Array.isArray(d?.enderecos) ? d.enderecos : []).slice(0, 5).map((e) => {
    const s = {};
    for (const k of CAMPOS_ENDERECO) s[k] = texto(e?.[k], k === 'id' ? 30 : 120);
    return s;
  });
  return { nome: texto(d?.nome, 120), whatsapp: texto(d?.whatsapp, 20), observacoes: texto(d?.observacoes, 1000), enderecos };
}

/** Endereço do rascunho no formato do formulário (lat/lng viram número ou nulo). */
export function enderecoDoRascunho(e) {
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  return { ...e, lat: num(e.lat), lng: num(e.lng), id: e.id || undefined };
}

/** Guarda (ou apaga, se estiver em branco). */
export function guardarRascunho(usuario, dados, agora = Date.now()) {
  try {
    const limpo = limparRascunho(dados);
    if (!temConteudo(limpo)) { localStorage.removeItem(CHAVE); return; }
    localStorage.setItem(CHAVE, JSON.stringify({ uid: usuario.uid, empresaId: usuario.empresaId, em: agora, dados: limpo }));
  } catch { /* sem armazenamento: o app funciona sem rascunho */ }
}

/** Lê o rascunho deste usuário/empresa; null se não há, se venceu, se é de outra pessoa ou se estiver estragado. */
export function lerRascunho(usuario, agora = Date.now()) {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return null;
    const r = JSON.parse(bruto);
    if (r.uid !== usuario.uid || r.empresaId !== usuario.empresaId) return null;
    if (typeof r.em !== 'number' || agora - r.em > VALIDADE_DO_RASCUNHO_MS) { localStorage.removeItem(CHAVE); return null; }
    const dados = limparRascunho(r.dados);
    return temConteudo(dados) ? dados : null;
  } catch { return null; }
}

export function apagarRascunho() {
  try { localStorage.removeItem(CHAVE); } catch { /* nada */ }
}
