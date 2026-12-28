// =============================================================================
// PDF DO ORÇAMENTO (Pacote 90) — gerado no próprio celular, sem biblioteca e sem internet
// =============================================================================
// Escreve um PDF simples (A4, fontes Helvetica padrão, logo JPEG opcional) a partir do orçamento. Função pura: devolve os bytes.
// Testada em testes/unitarios/pacote90.test.mjs (estrutura) e conferida visualmente nos testes de tela.
// Texto em WinAnsi (acentos do português funcionam); caracteres fora dele viram parecidos (− vira -).
// =============================================================================

import { formatarReais } from './dinheiro.js';
import { formatarDataBR } from './datas.js';
import { formatarTelefone } from './telefone.js';
import { linhaDoEndereco } from './endereco.js';
import { totaisDoOrcamento, linhasDeCondicoes, milissegundos, gruposDoOrcamento } from './orcamento.js';

const A4 = { l: 595, a: 842 };
const MARGEM = 42;
const COR = { principal: [0.043, 0.431, 0.6], texto: [0.1, 0.14, 0.18], suave: [0.38, 0.45, 0.5], fundo: [0.9, 0.95, 0.98] };

// Larguras (em milésimos de pt) da Helvetica e da Helvetica-Bold para os caracteres ASCII 32..126.
const LARG = [
  [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
    667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
    556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584],
  [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975,
    722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333,
    556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584],
];

const semAcento = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Troca o que a Helvetica/WinAnsi não tem por algo parecido. */
function paraWinAnsi(t) {
  return String(t ?? '').replace(/[−–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/[^\n\x20-\x7E\u00A0-\u00FF•]/g, '?');
}
function larguraDoTexto(t, tamanho, negrito) {
  let soma = 0;
  for (const ch of paraWinAnsi(t)) {
    const base = semAcento(ch);
    const codigo = base.charCodeAt(0);
    soma += codigo >= 32 && codigo <= 126 ? LARG[negrito ? 1 : 0][codigo - 32] : ch === '•' ? 350 : ch === '×' ? 584 : ch === '·' ? 278 : 556;
  }
  return (soma * tamanho) / 1000;
}

/** Quebra o texto em linhas que cabem em `largura` pontos. */
export function quebrarTexto(t, largura, tamanho, negrito = false) {
  const linhas = [];
  for (const paragrafo of String(t ?? '').split('\n')) {
    let atual = '';
    for (const palavra of paragrafo.split(/\s+/).filter(Boolean)) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (larguraDoTexto(tentativa, tamanho, negrito) <= largura || !atual) atual = tentativa;
      else { linhas.push(atual); atual = palavra; }
    }
    linhas.push(atual);
  }
  return linhas;
}

// ---------------------------------------------------------------------------------------------------------------------
// Logo (JPEG)
// ---------------------------------------------------------------------------------------------------------------------

/** Lê "data:image/jpeg;base64,..." e devolve { bytes, largura, altura, componentes } ou null se não for JPEG válido. */
export function lerJpeg(dataUrl) {
  const m = /^data:image\/jpe?g;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ''));
  if (!m) return null;
  let bin;
  try { bin = atob(m[1]); } catch { return null; }
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) { i += 1; continue; }
    const marcador = bytes[i + 1];
    if (marcador === 0xff) { i += 1; continue; }
    if (marcador >= 0xc0 && marcador <= 0xc2) {
      return { bytes, altura: (bytes[i + 5] << 8) | bytes[i + 6], largura: (bytes[i + 7] << 8) | bytes[i + 8], componentes: bytes[i + 9] };
    }
    if (marcador === 0xd8 || (marcador >= 0xd0 && marcador <= 0xd7) || marcador === 0x01) { i += 2; continue; }
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// O documento
// ---------------------------------------------------------------------------------------------------------------------

const num = (n) => (Math.round(n * 100) / 100).toString();
const cor = (c) => c.map(num).join(' ');
const escapar = (t) => paraWinAnsi(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/\n/g, ' ').replace(/•/g, '\x95');

/**
 * @param {object} o orçamento (numero, cliente, equipamentoTexto, itens, descontoCentavos, condicoes, validoAte, criadoEm)
 * @param {{ empresa?: string, telefone?: string, logo?: string, emitidoEm?: string }} opcoes logo = data URL JPEG (opcional)
 * @returns {Uint8Array} bytes do PDF
 */
export function gerarPdfDoOrcamento(o, { empresa = '', telefone = '', logo = '', emitidoEm = '' } = {}) {
  const imagem = lerJpeg(logo);
  const paginas = [[]]; // comandos de cada página
  let y = A4.a - MARGEM;
  const atual = () => paginas[paginas.length - 1];
  const emitir = (c) => atual().push(c);
  const texto = (t, x, yy, { tamanho = 10, negrito = false, cor: c = COR.texto, direita = false } = {}) => {
    const largura = larguraDoTexto(t, tamanho, negrito);
    emitir(`BT /${negrito ? 'F2' : 'F1'} ${tamanho} Tf ${cor(c)} rg ${num(direita ? x - largura : x)} ${num(yy)} Td (${escapar(t)}) Tj ET`);
  };
  const retangulo = (x, yy, l, a, c) => emitir(`${cor(c)} rg ${num(x)} ${num(yy)} ${num(l)} ${num(a)} re f`);
  const linha = (x1, y1, x2, y2, c = COR.principal, espessura = 1) => emitir(`${cor(c)} RG ${espessura} w ${num(x1)} ${num(y1)} m ${num(x2)} ${num(y2)} l S`);
  const novaPagina = () => { paginas.push([]); y = A4.a - MARGEM; };
  const garantir = (altura) => { if (y - altura < MARGEM + 20) novaPagina(); };
  const larguraUtil = A4.l - 2 * MARGEM;
  const direita = A4.l - MARGEM;

  // ---- Cabeçalho: logo + empresa à esquerda; "ORÇAMENTO" e número à direita ----
  let xTexto = MARGEM;
  if (imagem) {
    const caixa = 56;
    const escala = Math.min(caixa / imagem.largura, caixa / imagem.altura);
    const l = imagem.largura * escala;
    const a = imagem.altura * escala;
    emitir(`q ${num(l)} 0 0 ${num(a)} ${num(MARGEM)} ${num(y - a)} cm /Im1 Do Q`);
    xTexto = MARGEM + l + 12;
  }
  texto(empresa || 'Orçamento', xTexto, y - 18, { tamanho: 16, negrito: true, cor: COR.principal });
  if (telefone) texto(formatarTelefone(telefone) || telefone, xTexto, y - 34, { tamanho: 10, cor: COR.suave });
  texto('ORÇAMENTO', direita, y - 14, { tamanho: 14, negrito: true, direita: true });
  texto(o.numero || '', direita, y - 30, { tamanho: 10, direita: true, cor: COR.suave });
  const emitido = emitidoEm || (milissegundos(o.criadoEm) ? new Date(milissegundos(o.criadoEm)).toISOString().slice(0, 10) : '');
  if (emitido) texto(`Emitido em ${formatarDataBR(emitido)}`, direita, y - 43, { tamanho: 9, direita: true, cor: COR.suave });
  y -= 66;
  linha(MARGEM, y, direita, y, COR.principal, 1.5);
  y -= 22;

  // ---- Cliente e equipamento ----
  const bloco = (rotulo, t) => {
    if (!t) return;
    const linhas = quebrarTexto(t, larguraUtil - 110, 10);
    garantir(linhas.length * 14);
    texto(`${rotulo}:`, MARGEM, y, { negrito: true, tamanho: 10 });
    linhas.forEach((l, i) => texto(l, MARGEM + 110, y - i * 14, { tamanho: 10 }));
    y -= linhas.length * 14 + 2;
  };
  const cli = o.cliente || {};
  bloco('Cliente', [cli.nome, cli.whatsapp ? formatarTelefone(cli.whatsapp) : ''].filter(Boolean).join(' · '));
  bloco('Endereço', cli.endereco ? linhaDoEndereco(cli.endereco) : '');
  const grupos = gruposDoOrcamento(o);
  const varios = grupos.length > 1; // vários equipamentos: um título e um subtotal para cada um
  if (!varios) bloco('Área e equipamento', grupos[0]?.texto || '');
  y -= 10;

  // ---- Tabela de itens ----
  const colQtd = MARGEM + larguraUtil * 0.58;
  const colValor = MARGEM + larguraUtil * 0.8;
  const cabecalhoTabela = () => {
    retangulo(MARGEM, y - 6, larguraUtil, 22, COR.fundo);
    texto('Serviço', MARGEM + 6, y, { negrito: true, tamanho: 9.5 });
    texto('Qtd', colQtd, y, { negrito: true, tamanho: 9.5, direita: true });
    texto('Valor', colValor, y, { negrito: true, tamanho: 9.5, direita: true });
    texto('Total', direita - 6, y, { negrito: true, tamanho: 9.5, direita: true });
    y -= 24;
  };
  cabecalhoTabela();
  for (const g of grupos) {
    if (varios) {
      const titulo = quebrarTexto(g.texto || 'Serviços', larguraUtil - 12, 10.5);
      if (y - titulo.length * 14 < MARGEM + 60) { novaPagina(); cabecalhoTabela(); }
      titulo.forEach((l, k) => texto(l, MARGEM + 6, y - k * 14, { tamanho: 10.5, negrito: true, cor: COR.principal }));
      y -= titulo.length * 14 + 4;
    }
    for (const i of g.itens) {
      const linhas = quebrarTexto(i.descricao, colQtd - MARGEM - 40, 10);
      if (y - linhas.length * 13 < MARGEM + 40) { novaPagina(); cabecalhoTabela(); }
      linhas.forEach((l, k) => texto(l, MARGEM + 6, y - k * 13, { tamanho: 10 }));
      texto(String(i.quantidade), colQtd, y, { tamanho: 10, direita: true });
      texto(formatarReais(i.valorCentavos), colValor, y, { tamanho: 10, direita: true });
      texto(formatarReais(i.quantidade * i.valorCentavos), direita - 6, y, { tamanho: 10, direita: true });
      y -= linhas.length * 13 + 4;
      linha(MARGEM, y + 2, direita, y + 2, [0.85, 0.89, 0.92], 0.5);
      y -= 12;
    }
    if (varios) {
      garantir(24);
      texto('Subtotal', colValor, y, { tamanho: 10, direita: true, cor: COR.suave });
      texto(formatarReais(g.subtotalCentavos), direita - 6, y, { tamanho: 10, negrito: true, direita: true });
      y -= 22;
    }
  }

  // ---- Totais ----
  const t = totaisDoOrcamento(o.itens, o.descontoCentavos);
  garantir(70);
  y -= 4;
  if (t.descontoCentavos > 0) {
    texto('Subtotal', colValor, y, { tamanho: 10, direita: true, cor: COR.suave });
    texto(formatarReais(t.subtotalCentavos), direita - 6, y, { tamanho: 10, direita: true });
    y -= 16;
    texto('Desconto', colValor, y, { tamanho: 10, direita: true, cor: COR.suave });
    texto(`- ${formatarReais(t.descontoCentavos)}`, direita - 6, y, { tamanho: 10, direita: true });
    y -= 30;
  }
  retangulo(colValor - 90, y - 7, direita - colValor + 90, 26, COR.fundo);
  texto('TOTAL', colValor, y + 1, { tamanho: 12, negrito: true, direita: true });
  texto(formatarReais(t.totalCentavos), direita - 6, y + 1, { tamanho: 12, negrito: true, direita: true, cor: COR.principal });
  y -= 40;

  // ---- Condições ----
  const condicoes = linhasDeCondicoes(o);
  if (condicoes.length > 0) {
    garantir(30);
    texto('Condições', MARGEM, y, { tamanho: 11, negrito: true, cor: COR.principal });
    y -= 18;
    for (const c of condicoes) bloco(c.rotulo, c.texto);
  }

  // ---- Rodapé de cada página ----
  paginas.forEach((cmds, k) => {
    cmds.push(`BT /F1 8 Tf ${cor(COR.suave)} rg ${num(MARGEM)} ${num(MARGEM - 14)} Td (${escapar(`${o.numero || ''} · ${empresa || ''}`.replace(/^ · | · $/g, ''))}) Tj ET`);
    if (paginas.length > 1) cmds.push(`BT /F1 8 Tf ${cor(COR.suave)} rg ${num(direita - 40)} ${num(MARGEM - 14)} Td (Pagina ${k + 1} de ${paginas.length}) Tj ET`);
  });

  return montarArquivo(paginas, imagem);
}

/** Junta objetos, tabela de referências e fim do arquivo. Tudo em "texto binário" (1 caractere = 1 byte). */
function montarArquivo(paginas, imagem) {
  const objetos = []; // texto de cada objeto (índice + 1 = número)
  const reservar = () => { objetos.push(''); return objetos.length; };
  const catalogo = reservar();
  const arvore = reservar();
  const f1 = reservar();
  const f2 = reservar();
  const img = imagem ? reservar() : 0;
  const idsPagina = [];
  const idsConteudo = [];
  for (let k = 0; k < paginas.length; k += 1) { idsPagina.push(reservar()); idsConteudo.push(reservar()); }

  objetos[catalogo - 1] = `<< /Type /Catalog /Pages ${arvore} 0 R >>`;
  objetos[arvore - 1] = `<< /Type /Pages /Kids [${idsPagina.map((i) => `${i} 0 R`).join(' ')}] /Count ${paginas.length} >>`;
  objetos[f1 - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objetos[f2 - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  if (imagem) {
    const espaco = imagem.componentes === 1 ? '/DeviceGray' : imagem.componentes === 4 ? '/DeviceCMYK' : '/DeviceRGB';
    const dados = Array.from(imagem.bytes, (b) => String.fromCharCode(b)).join('');
    objetos[img - 1] = `<< /Type /XObject /Subtype /Image /Width ${imagem.largura} /Height ${imagem.altura} /ColorSpace ${espaco} /BitsPerComponent 8 /Filter /DCTDecode${imagem.componentes === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : ''} /Length ${dados.length} >>\nstream\n${dados}\nendstream`;
  }
  paginas.forEach((cmds, k) => {
    const fluxo = cmds.join('\n');
    objetos[idsConteudo[k] - 1] = `<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`;
    objetos[idsPagina[k] - 1] = `<< /Type /Page /Parent ${arvore} 0 R /MediaBox [0 0 ${A4.l} ${A4.a}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${imagem ? ` /XObject << /Im1 ${img} 0 R >>` : ''} >> /Contents ${idsConteudo[k]} 0 R >>`;
  });

  let saida = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n';
  const posicoes = [];
  objetos.forEach((corpo, i) => { posicoes.push(saida.length); saida += `${i + 1} 0 obj\n${corpo}\nendobj\n`; });
  const inicioXref = saida.length;
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogo} 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Uint8Array.from(saida, (c) => c.charCodeAt(0));
}
