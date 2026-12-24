// =============================================================================
// COMPROMISSOS DA AGENDA — regras (Pacote 87)
// =============================================================================
// Anotação pessoal no calendário: dia + hora (opcional) + texto. Administrador e técnico anotam; todos veem.
// Repetição: só "todo mês" (mesmo número do dia; mês curto cai no último dia). "Feito" é por dia:
// `feitos` guarda as datas já marcadas (a anotação que repete tem uma marca por mês).
// Documento: { data, hora, texto, repete: '' | 'mensal', feitos: [AAAA-MM-DD], autorUid, autorNome }.
// =============================================================================

export const MAX_TEXTO = 140;
export const MAX_FEITOS = 120;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Valida e normaliza o que o usuário digitou. Devolve { erros, dados }. */
export function validarCompromisso({ data, hora = '', texto = '', repete = false }) {
  const erros = {};
  const t = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!DATA.test(String(data || ''))) erros.data = 'Escolha o dia.';
  if (!t) erros.texto = 'Escreva o compromisso.';
  else if (t.length > MAX_TEXTO) erros.texto = `Use até ${MAX_TEXTO} letras.`;
  const h = String(hora || '').trim();
  if (h && !HORA.test(h)) erros.hora = 'Hora inválida.';
  return { erros, dados: { data, hora: h, texto: t, repete: repete ? 'mensal' : '' } };
}

const p2 = (n) => String(n).padStart(2, '0');
const ultimoDia = (ano, mes) => new Date(ano, mes + 1, 0).getDate();

/** Esta anotação cai em `iso`? (o dia dela, ou, se repete todo mês, o mesmo dia dos meses seguintes) */
export function caiNoDia(c, iso) {
  if (!c || !DATA.test(c.data || '')) return false;
  if (iso === c.data) return true;
  if (c.repete !== 'mensal' || iso < c.data) return false;
  const [a, m, d] = iso.split('-').map(Number);
  const dia = Number(c.data.slice(8, 10));
  return d === Math.min(dia, ultimoDia(a, m - 1));
}

/** Ocorrências em um dia, em ordem de hora (sem hora, antes). */
export function doDia(compromissos, iso) {
  return (compromissos || []).filter((c) => caiNoDia(c, iso)).map((c) => ({
    id: c.id, texto: c.texto, hora: c.hora || '', repete: c.repete || '', data: c.data, iso,
    feito: (c.feitos || []).includes(iso), autorNome: c.autorNome || '', autorUid: c.autorUid || '',
  })).sort((a, b) => (a.hora || '').localeCompare(b.hora || '') || a.texto.localeCompare(b.texto, 'pt-BR'));
}

/** Dias do mês (AAAA-MM-DD) que têm pelo menos uma anotação ainda não feita ou feita (para o ⚠️). */
export function diasComCompromisso(compromissos, ano, mes) {
  const dias = new Set();
  for (let d = 1; d <= ultimoDia(ano, mes); d += 1) {
    const iso = `${ano}-${p2(mes + 1)}-${p2(d)}`;
    if ((compromissos || []).some((c) => caiNoDia(c, iso))) dias.add(iso);
  }
  return dias;
}

/** Marca ou desmarca "feito" em um dia. Devolve a nova lista (limitada). */
export function alternarFeito(c, iso) {
  const lista = c.feitos || [];
  if (lista.includes(iso)) return lista.filter((x) => x !== iso);
  return [...lista, iso].sort().slice(-MAX_FEITOS);
}

/** Do Início: o que falta fazer hoje e amanhã. */
export function pendentesDeHojeEAmanha(compromissos, hojeISO, amanhaISO) {
  return {
    hoje: doDia(compromissos, hojeISO).filter((x) => !x.feito),
    amanha: doDia(compromissos, amanhaISO).filter((x) => !x.feito),
  };
}
