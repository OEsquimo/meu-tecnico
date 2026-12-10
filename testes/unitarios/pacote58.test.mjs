import test from 'node:test';
import assert from 'node:assert/strict';
import { cartaoDoCliente, mensagemCompleta, enderecoDoCliente } from '../../public/js/dominio/oportunidades.js';

const op = { servico: 'Limpeza + Carga de gás', servicos: ['Limpeza', 'Carga de gás'], tipoAtendimento: 'residencial', aparelhos: 2, resumo: '', cidade: 'Recife', bairro: 'Boa Viagem' };
const contato = { nome: 'Mariana Souza', whatsapp: '5581988774321', rua: 'Av. Conselheiro Aguiar', numero: '1520', complemento: 'Apto 804', referencia: '', observacoes: '' };

test('cartão do cliente: vCard 3.0 com waid (botão "Conversar" do WhatsApp)', () => {
  const c = cartaoDoCliente({ contato, oportunidade: op });
  const linhas = c.texto.split('\r\n');
  assert.equal(linhas[0], 'BEGIN:VCARD'); assert.equal(linhas[1], 'VERSION:3.0');
  assert.ok(linhas.includes('FN:Mariana Souza'));
  assert.ok(linhas.includes('N:Souza;Mariana;;;'));
  assert.ok(linhas.includes('TEL;type=CELL;waid=5581988774321:+5581988774321'));
  assert.ok(linhas.some((l) => l.startsWith('NOTE:') && l.includes('Limpeza, Carga de gás'.replace(',', '\\,'))));
  assert.equal(linhas.at(-2), 'END:VCARD');
  assert.equal(c.nomeArquivo, 'Mariana Souza.vcf');
});

test('cartão do cliente: nome de uma palavra só, caracteres especiais e arquivo seguro', () => {
  const c = cartaoDoCliente({ contato: { ...contato, nome: 'Zé' }, oportunidade: op });
  assert.match(c.texto, /N:;Zé;;;/); assert.match(c.texto, /FN:Zé/);
  const d = cartaoDoCliente({ contato: { ...contato, nome: 'Ana; "A/B"\\C', complemento: 'a,b' }, oportunidade: op });
  assert.ok(d.texto.includes('FN:Ana\\; "A/B"\\\\C'), 'ponto e vírgula e barra escapados');
  assert.ok(d.texto.includes('a\\,b'), 'vírgula escapada');
  assert.doesNotMatch(d.nomeArquivo, /[\/\\";]/);
  assert.match(d.nomeArquivo, /\.vcf$/);
  assert.equal(cartaoDoCliente({ contato: { ...contato, nome: '///' }, oportunidade: op }).nomeArquivo, 'cliente.vcf');
});

test('endereço e dados completos: só o que existe, nunca "undefined"', () => {
  assert.equal(enderecoDoCliente(contato, op), 'Av. Conselheiro Aguiar, 1520 — Apto 804 · Recife — Boa Viagem');
  const antigo = { nome: 'Paulo', whatsapp: '5581983259341' };
  assert.equal(enderecoDoCliente(antigo, { cidade: 'São Lourenço da Mata', bairro: 'Parque Capibaribe' }), 'São Lourenço da Mata — Parque Capibaribe');
  const m = mensagemCompleta({ prestadorNome: 'Ana', oportunidade: { servico: 'Carga de gás', cidade: 'SLM', bairro: 'P' }, contato: antigo });
  assert.doesNotMatch(m, /undefined|null/);
  assert.match(m, /Paulo/); assert.match(m, /\(81\) 98325-9341/); assert.match(m, /1 aparelho · Residencial/);
  assert.equal(enderecoDoCliente({ rua: 'R. A', numero: '', complemento: '' }, { cidade: 'X', bairro: '' }), 'R. A · X');
});
