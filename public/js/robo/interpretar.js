// =============================================================================
// INTERPRETAR — transforma uma frase falada/escrita em dados de formulário (Pacote 105)
// =============================================================================
// Funções puras (sem tela, sem banco). Só devolvem o que a frase DIZ com clareza; na dúvida, não devolvem nada
// (o campo fica vazio e o robô pergunta). Quem aplica os dados na tela é cada formulário (preenchimento.js).
// =============================================================================

import { normalizar } from './busca.js';

const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const DIAS_SEMANA = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const MESES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };

const leve = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const dois = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
function deISO(s) { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); }
function somarDias(s, n) { const d = deISO(s); d.setDate(d.getDate() + n); return iso(d); }
function valido(a, m, d) { const x = new Date(a, m - 1, d); return x.getFullYear() === a && x.getMonth() === m - 1 && x.getDate() === d; }

/** Pergunta (e não pedido de preenchimento)? Perguntas vão para a biblioteca do robô. */
export function ehPergunta(texto) {
  const t = normalizar(texto);
  return /\?\s*$/.test(String(texto).trim()) || /^(como|onde|qual|quais|quando|por que|porque|o que|que |quanto|posso|pode|da para|tem como)\b/.test(t);
}

/** Dia dito na frase → "AAAA-MM-DD" ou null. `hoje` = "AAAA-MM-DD". */
export function interpretarData(texto, hoje) {
  const t = leve(texto);
  if (/\bdepois de amanha\b/.test(t)) return somarDias(hoje, 2);
  if (/\bamanha\b/.test(t)) return somarDias(hoje, 1);
  if (/\bhoje\b/.test(t)) return hoje;
  const base = deISO(hoje);
  // 15/01, 15/01/2027, 15-01
  let m = t.match(/\b(\d{1,2})\s*[\/-]\s*(\d{1,2})(?:\s*[\/-]\s*(\d{2,4}))?\b/);
  if (m) {
    const d = Number(m[1]); const mes = Number(m[2]);
    let a = m[3] ? Number(m[3]) : base.getFullYear();
    if (a < 100) a += 2000;
    if (valido(a, mes, d)) {
      const r = `${a}-${dois(mes)}-${dois(d)}`;
      if (!m[3] && r < hoje) return valido(a + 1, mes, d) ? `${a + 1}-${dois(mes)}-${dois(d)}` : null;
      return r;
    }
    return null;
  }
  // dia 15 de janeiro / 15 de janeiro
  m = t.match(/\b(\d{1,2})\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/);
  if (m) {
    const d = Number(m[1]); const mes = MESES[m[2]];
    let a = base.getFullYear();
    if (valido(a, mes, d) && `${a}-${dois(mes)}-${dois(d)}` < hoje) a += 1;
    return valido(a, mes, d) ? `${a}-${dois(mes)}-${dois(d)}` : null;
  }
  // dia 15
  m = t.match(/\bdia\s+(\d{1,2})\b/);
  if (m) {
    const d = Number(m[1]);
    let a = base.getFullYear(); let mes = base.getMonth() + 1;
    if (valido(a, mes, d) && `${a}-${dois(mes)}-${dois(d)}` >= hoje) return `${a}-${dois(mes)}-${dois(d)}`;
    mes += 1; if (mes > 12) { mes = 1; a += 1; }
    return valido(a, mes, d) ? `${a}-${dois(mes)}-${dois(d)}` : null;
  }
  // segunda, terça-feira, "próxima sexta"
  m = t.match(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/);
  if (m) {
    const alvo = DIAS_SEMANA[m[1]];
    let passo = (alvo - base.getDay() + 7) % 7;
    if (passo === 0) passo = 7;
    return somarDias(hoje, passo);
  }
  return null;
}

/** Hora dita na frase → "HH:MM" ou null. */
export function interpretarHora(texto) {
  const t = leve(texto).replace(/\bhoras\b/g, 'h').replace(/\bhora\b/g, 'h');
  if (/\bmeio[- ]?dia\b/.test(t)) return '12:00';
  const periodo = (t.match(/\b(manha|tarde|noite)\b/) || [])[1] || '';
  const ajustar = (h) => {
    if (periodo === 'tarde' || periodo === 'noite') return h < 12 ? h + 12 : h;
    if (periodo === 'manha' && h === 12) return 0;
    return h;
  };
  const fim = (h, min) => (h >= 0 && h <= 23 && min >= 0 && min <= 59 ? `${dois(h)}:${dois(min)}` : null);
  // 14:30, 14h30, 14 h, 9h
  let m = t.match(/\b(\d{1,2})\s*(?::|h)\s*(\d{2})?\b/);
  if (m && !/\b\d{1,2}\s*\/\s*\d{1,2}\b/.test(m[0])) return fim(ajustar(Number(m[1])), m[2] ? Number(m[2]) : 0);
  // "às 3 da tarde", "3 e meia da tarde"
  m = t.match(/\b(?:as|a)\s+(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?:\s+e\s+(meia|quinze|trinta|quarenta e cinco))?\b/);
  if (!m) m = t.match(/\b(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?:\s+e\s+(meia|quinze|trinta))?\s+da\s+(?:manha|tarde|noite)\b/);
  if (m) {
    const h = /^\d/.test(m[1]) ? Number(m[1]) : NUMEROS[m[1]];
    const min = { meia: 30, quinze: 15, trinta: 30, 'quarenta e cinco': 45 }[m[2]] || 0;
    if (!periodo && h < 7) return null; // "às 3" sem período: dúvida → campo vazio
    return fim(ajustar(h), min);
  }
  return null;
}

/** WhatsApp dito na frase → só dígitos (10 ou 11, sem 55) ou null. */
export function interpretarTelefone(texto) {
  const m = String(texto).match(/(?:\+?55[\s-]*)?\(?(\d{2})\)?[\s-]*(9?[\s-]?\d{4})[\s-]*(\d{4})\b/);
  if (!m) return null;
  const numero = `${m[1]}${m[2]}${m[3]}`.replace(/\D/g, '');
  return numero.length === 10 || numero.length === 11 ? numero : null;
}

const PARE_NOME = '(?:,|\\.|;|\\be\\b|\\bmeu\\b|\\bminha\\b|\\bwhats|\\btelefone\\b|\\bcelular\\b|\\bmoro\\b|\\bmora\\b|\\brua\\b|\\bavenida\\b|\\bendereco\\b|\\bendereço\\b|\\bpreciso\\b|\\bquero\\b|\\bgostaria\\b|\\bdia\\b|\\bamanha\\b|\\bhoje\\b|\\bas\\b|\\bàs\\b|\\bpara\\b|\\bpra\\b|\\d|$)';
function capitalizar(s) {
  return s.trim().split(/\s+/).map((p, i) => (['da', 'de', 'do', 'das', 'dos', 'e'].includes(p.toLowerCase()) && i > 0 ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(' ');
}

/** Nome da pessoa ("meu nome é…", "me chamo…", "aqui é…", "sou o/a…") ou null. */
export function interpretarNome(texto) {
  const re = new RegExp(`(?:meu nome (?:é|e)|me chamo|aqui (?:é|e) (?:o |a )?|(?:eu )?sou (?:o |a )|nome (?:é|e)|cliente (?:é|e))\\s*(?:o |a )?([A-Za-zÀ-ÿ' ]{2,60}?)\\s*${PARE_NOME}`, 'i');
  const m = String(texto).match(re);
  if (!m) return null;
  const nome = m[1].trim();
  return nome.length >= 2 ? capitalizar(nome) : null;
}

/** Endereço dito na frase: { rua, numero, bairro, cidade, uf, complemento } (só o que apareceu). */
export function interpretarEndereco(texto) {
  const t = String(texto);
  const fora = {};
  const rua = t.match(/\b((?:rua|avenida|av\.?|travessa|alameda|estrada|rodovia|praça|praca)\s+[A-Za-zÀ-ÿ0-9'. ]+?)(?=\s*(?:,|\.\s|;|\bn[úu]mero\b|\bn[ºo°]\b|\bbairro\b|\bcidade\b|\bcomplemento\b|\bapartamento\b|\bapto\b|\bbloco\b|\bcasa\b|\bestado\b|\buf\b|\b\d|$))/i);
  if (rua) fora.rua = capitalizar(rua[1].replace(/^av\.?\s/i, 'Avenida '));
  const numero = t.match(/\b(?:n[úu]mero|n[ºo°]\.?)\s*(\d{1,5}\s?[A-Za-z]?)\b/i) || (rua && t.match(/(?:rua|avenida|av\.?|travessa|alameda|estrada|rodovia|praça|praca)\s+[A-Za-zÀ-ÿ'. ]+?,?\s+(\d{1,5})\b/i));
  if (numero) fora.numero = numero[1].replace(/\s/g, '');
  else if (/\bsem n[úu]mero\b|\bs\/n\b/i.test(t)) fora.numero = 'S/N';
  const bairro = t.match(/\bbairro\s+(?:de\s+|do\s+|da\s+)?([A-Za-zÀ-ÿ' ]+?)(?=\s*(?:,|\.|;|\bcidade\b|\bestado\b|\buf\b|\bcomplemento\b|$))/i);
  if (bairro) fora.bairro = capitalizar(bairro[1]);
  const cidade = t.match(/\bcidade\s+(?:de\s+|do\s+|da\s+)?([A-Za-zÀ-ÿ' ]+?)(?=\s*(?:,|\.|;|\bestado\b|\buf\b|\bcomplemento\b|\bbairro\b|$))/i);
  if (cidade) fora.cidade = capitalizar(cidade[1]);
  const uf = t.match(/\b(?:estado|uf)\s+(?:de\s+|do\s+|da\s+)?([A-Za-z]{2})\b/i);
  if (uf) fora.uf = uf[1].toUpperCase();
  const comp = t.match(/\b((?:apartamento|apto|bloco|casa dos fundos|casa)\s+[A-Za-z0-9 ]{1,20}?)(?=\s*(?:,|\.|;|\bbairro\b|\bcidade\b|$))/i);
  if (comp) fora.complemento = capitalizar(comp[1].replace(/^apto\b/i, 'Apartamento'));
  return fora;
}

/** "orçamento" ou "agendar" quando a frase diz com clareza; senão null. */
export function interpretarFinalidade(texto) {
  const t = normalizar(texto);
  const orc = /\borcamento\b/.test(t);
  const ag = /\b(agendar|agendamento|marcar|marcacao)\b/.test(t);
  if (orc && !ag) return 'orcamento';
  if (ag && !orc) return 'agendar';
  return null;
}

/** Capacidade em BTUs dita ("12 mil btus", "12000 btu", "doze mil"). */
export function interpretarBtus(texto) {
  const t = normalizar(texto);
  const mil = t.match(/\b(\d{1,2}|sete|nove|doze|dezoito|vinte e quatro|trinta)\s*(?:mil|\.000)\s*(?:btus?)?\b/);
  const falado = { sete: 7, nove: 9, doze: 12, dezoito: 18, 'vinte e quatro': 24, trinta: 30 };
  if (mil) return String((falado[mil[1]] ?? Number(mil[1])) * 1000);
  const cheio = t.match(/\b(\d{4,5})\s*btus?\b/);
  return cheio ? cheio[1] : null;
}

const SINONIMOS_EQUIPAMENTO = { 'ar condicionado': ['ar condicionado', 'ar-condicionado', 'split', 'ar'], geladeira: ['geladeira', 'refrigerador'], freezer: ['freezer'], 'maquina de lavar': ['maquina de lavar', 'lavadora'] };

/** Acha, no catálogo [{nome, servicos[]}], o equipamento e os serviços citados. */
export function interpretarAparelho(texto, catalogo = []) {
  const t = ` ${normalizar(texto)} `;
  let equipamento = null;
  for (const item of catalogo) {
    const nome = normalizar(item.nome);
    const apelidos = [nome, ...(Object.entries(SINONIMOS_EQUIPAMENTO).find(([k]) => k === nome)?.[1] || [])].map(normalizar);
    if (apelidos.some((a) => t.includes(` ${a} `) || t.includes(` ${a}s `))) { equipamento = item; break; }
  }
  if (!equipamento) return { equipamento: null, servicos: [], btus: interpretarBtus(texto) };
  const radical = (p) => p.slice(0, Math.max(4, p.length - 2));
  const tokens = (x) => normalizar(x).split(' ').filter((p) => p.length >= 4 && !['para', 'de'].includes(p));
  const acha = (x) => { const ts = tokens(x); return ts.length > 0 && ts.every((p) => t.includes(` ${radical(p)}`)); };
  const servicos = equipamento.servicos.filter((s) => {
    const m = String(s).match(/^(.*?)\s*\((.*)\)\s*$/); // "Manutenção corretiva (conserto)": vale o nome ou só o que está entre parênteses
    return m ? (acha(m[1]) || acha(m[2])) : acha(s);
  });
  return { equipamento: equipamento.nome, servicos, btus: ehAr(equipamento.nome) ? interpretarBtus(texto) : null };
}
const ehAr = (nome) => /\bar\b/.test(normalizar(nome));

/**
 * Procura, numa lista de { id, nome }, quem a frase cita. Devolve { achados: [...] }: 1 = certo; 2+ = dúvida; 0 = ninguém.
 * Regra: o primeiro nome precisa aparecer e, se o nome tem mais partes, pelo menos metade delas.
 */
export function acharPessoas(texto, lista = []) {
  const palavras = new Set(normalizar(texto).split(' '));
  const pontuados = [];
  for (const p of lista) {
    const partes = normalizar(p.nome).split(' ').filter((x) => x.length >= 3 && !['dos', 'das', 'del'].includes(x));
    if (partes.length === 0 || !palavras.has(partes[0])) continue;
    const certas = partes.filter((x) => palavras.has(x)).length;
    const nota = certas / partes.length;
    if (partes.length === 1 || nota >= 0.5) pontuados.push({ p, nota, certas });
  }
  if (pontuados.length === 0) return { achados: [] };
  const melhor = Math.max(...pontuados.map((x) => x.nota + x.certas / 100));
  return { achados: pontuados.filter((x) => x.nota + x.certas / 100 === melhor).map((x) => x.p) };
}

/** Parte da frase depois de "técnico" (para não confundir com o nome do cliente). */
export function trechoDoTecnico(texto) {
  const m = String(texto).match(/\b(?:com\s+(?:o|a)\s+)?t[ée]cnic[oa]s?\s+(.+)$/i);
  return m ? m[1] : '';
}
/** Frase sem o trecho do técnico (para achar o cliente). */
export function semTrechoDoTecnico(texto) {
  return String(texto).replace(/\b(?:com\s+(?:o|a)\s+)?t[ée]cnic[oa]s?\s+.+$/i, '');
}

/** Tudo que a frase diz, de uma vez. `catalogo` é opcional (formulário do cliente). */
export function interpretarFrase(texto, { hoje, catalogo = null } = {}) {
  const dados = {};
  const data = interpretarData(texto, hoje); if (data) dados.data = data;
  const hora = interpretarHora(texto); if (hora) dados.hora = hora;
  const telefone = interpretarTelefone(texto); if (telefone) dados.whatsapp = telefone;
  const nome = interpretarNome(texto); if (nome) dados.nome = nome;
  const endereco = interpretarEndereco(texto); if (Object.keys(endereco).length) dados.endereco = endereco;
  const finalidade = interpretarFinalidade(texto); if (finalidade) dados.finalidade = finalidade;
  if (catalogo) {
    const ap = interpretarAparelho(texto, catalogo);
    if (ap.equipamento) dados.aparelho = ap;
  }
  return dados;
}

// -----------------------------------------------------------------------------
// Pacote 106: cadastro de cliente e orçamento
// -----------------------------------------------------------------------------
const PARE_CLIENTE = '(?:,|\\.|;|\\bwhats|\\btelefone\\b|\\bcelular\\b|\\bmoro\\b|\\bmora\\b|\\brua\\b|\\bavenida\\b|\\bendereco\\b|\\bendereço\\b|\\bcep\\b|\\bapelido\\b|\\bobserva|\\bbairro\\b|\\bcidade\\b|\\bdesconto\\b|\\bgarantia\\b|\\bprazo\\b|\\bpagamento\\b|\\bvalidade\\b|\\bcom\\b|\\bpara\\b|\\bpra\\b|\\bde\\s+\\d|\\d|$)';

/** Nome do cliente dito por quem cadastra: "novo cliente X", "cliente X", "nome X", "cadastrar X". */
export function interpretarNomeDoCliente(texto) {
  const direto = interpretarNome(texto);
  if (direto) return direto;
  const re = new RegExp(`(?:novo cliente|cliente novo|cadastrar(?: (?:o|a|um|uma))?(?: (?:novo|nova))?(?: cliente)?|nome|cliente)\\s+(?!(?:é|e|novo|nova|um|uma|o|a|cliente|para|pra|de)\\b)([A-Za-zÀ-ÿ' ]{2,60}?)\\s*${PARE_CLIENTE}`, 'i');
  const m = String(texto).match(re);
  if (!m) return null;
  const nome = m[1].trim();
  return nome.length >= 2 ? capitalizar(nome) : null;
}

/** Tudo que a frase diz para o cadastro de cliente. */
export function interpretarCliente(texto) {
  const dados = {};
  const nome = interpretarNomeDoCliente(texto); if (nome) dados.nome = nome;
  const whatsapp = interpretarTelefone(texto); if (whatsapp) dados.whatsapp = whatsapp;
  const endereco = interpretarEndereco(texto); if (Object.keys(endereco).length) dados.endereco = endereco;
  const cep = String(texto).match(/\bcep\s*(?:é|e)?\s*(\d{5})[\s-]*(\d{3})\b/i);
  if (cep) dados.cep = `${cep[1]}${cep[2]}`;
  const apelido = String(texto).match(/\bapelido\s+(?:do endere[çc]o\s+)?(?:é\s+)?([A-Za-zÀ-ÿ' ]{2,30}?)\s*(?:,|\.|;|$|\bobserva)/i);
  if (apelido) dados.apelido = capitalizar(apelido[1]);
  const obs = String(texto).match(/\bobserva(?:ç|c)(?:ão|ao|ões|oes)\s*(?:é|:)?\s*(.+)$/i);
  if (obs && obs[1].trim().length >= 2) dados.observacoes = obs[1].trim().replace(/^./, (c) => c.toUpperCase());
  return dados;
}

/** Valor em reais dito depois de uma palavra-chave ("desconto de 50 reais", "150,50") → centavos ou null. */
export function interpretarDesconto(texto) {
  const m = leve(texto).match(/\bdesconto\s*(?:de|:)?\s*(?:r\$\s*)?(\d{1,6}(?:[.,]\d{1,2})?)\b/);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** Condições do orçamento: validade (dias), garantia, prazo de execução e forma de pagamento. */
export function interpretarCondicoes(texto) {
  const fora = {};
  const t = String(texto);
  const validade = leve(t).match(/\bvalidade\s*(?:de|:)?\s*(\d{1,3})\s*dias?\b/);
  if (validade) fora.validadeDias = Number(validade[1]);
  const trecho = (palavra) => {
    const m = t.match(new RegExp(`\\b${palavra}\\s*(?:de execu[çc][ãa]o\\s*)?(?:de|é|:)?\\s*([^,.;]+?)(?=\\s*(?:,|\\.|;|\\bgarantia\\b|\\bprazo\\b|\\bpagamento\\b|\\bvalidade\\b|\\bdesconto\\b|\\bobserva|$))`, 'i'));
    return m ? m[1].trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 80) : '';
  };
  const garantia = trecho('garantia'); if (garantia.length >= 2) fora.garantia = garantia;
  const prazo = trecho('prazo'); if (prazo.length >= 2) fora.prazo = prazo;
  const pagamento = trecho('pagamento'); if (pagamento.length >= 2) fora.pagamento = pagamento;
  return fora;
}

/**
 * Se a frase trouxe um nome COMPLETO (2+ palavras), só vale o cliente que tem todas essas palavras:
 * "Carlos Souza" não pode virar "Carlos Menezes".
 */
export function filtrarPorNomeDito(achados, nomeDito) {
  const tokens = normalizar(nomeDito || '').split(' ').filter((x) => x.length >= 3);
  if (tokens.length < 2) return achados;
  return achados.filter((p) => { const n = new Set(normalizar(p.nome).split(' ')); return tokens.every((t) => n.has(t)); });
}
