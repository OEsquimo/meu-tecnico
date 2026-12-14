import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mensagemParcial, mensagemContato } from '../../public/js/dominio/oportunidades.js';

const o = { servico: 'Ar condicionado · Instalação', servicos: ['Instalação'], equipamento: 'Ar condicionado', acesso: 'medio', aparelhos: 1, tipoAtendimento: 'residencial', estado: 'PE', cidade: 'Recife', bairro: 'Madalena', valorCentavos: 500 };
const pix = { chave: '00777302403', tipoRotulo: 'CPF/CNPJ', titular: 'Wellington Ferreira', instituicao: 'Caixa Econômica' };
const base = { prestadorNome: 'Eletrical', oportunidade: o, clienteNome: 'Lady Silva', clienteWhatsapp: '5581991504285', pix, link: 'https://x.app/#/o/ABCD2345', minutos: 15 };

test('1ª mensagem vende o cliente, explica o que o Pix libera e termina em passos', () => {
  const m = mensagemParcial(base);
  assert.match(m, /^Olá, Eletrical! 👋 Surgiu um cliente para você na rede Meu Técnico\./);
  assert.doesNotMatch(m, /Nova oportunidade de serviço/);
  assert.match(m, /🧊 Ar condicionado · Instalação/);
  assert.match(m, /💰 Para receber este cliente, a indicação custa R\$\s?5,00\./);
  assert.match(m, /contato completo do cliente \(nome e WhatsApp\) é liberado assim que o Pix for confirmado/);
  assert.match(m, /Ao tocar no link, sua vaga fica reservada por 15 minutos\. Atende quem pagar primeiro\./);
  const i1 = m.indexOf('1️⃣ Pague o Pix:'); const i2 = m.indexOf('2️⃣ Responda *PAGUEI*'); const i3 = m.indexOf('3️⃣ Pronto');
  assert.ok(i1 > 0 && i1 < i2 && i2 < i3, 'passos em ordem');
  assert.ok(m.indexOf('Pix (CPF/CNPJ): 00777302403') > i1 && m.indexOf('Titular: Wellington Ferreira') < i2, 'dados do Pix dentro do passo 1');
  assert.match(m, /toque aqui: https:\/\/x\.app\/#\/o\/ABCD2345/);
  for (const segredo of ['Silva', '99150', '4285']) assert.doesNotMatch(m, new RegExp(segredo), `${segredo} fica de fora`);
});

test('vagas: 1 = "atende quem pagar primeiro"; 2 ou mais dizem quantas são', () => {
  assert.match(mensagemParcial(base), /Atende quem pagar primeiro/);
  assert.match(mensagemParcial({ ...base, oportunidade: { ...o, vagas: 3 } }), /São 3 vagas: atende quem pagar primeiro\./);
});

test('sem link (prestador sem login): sem reserva e sem link; sem Pix: passos renumerados', () => {
  const m = mensagemParcial({ ...base, link: '' });
  assert.doesNotMatch(m, /link|http|reservada/);
  assert.match(m, /⏳ Atende quem pagar primeiro\./);
  const semPix = mensagemParcial({ ...base, pix: null, link: '' });
  assert.doesNotMatch(semPix, /Pague o Pix|Pix \(/);
  assert.match(semPix, /1️⃣ Responda \*PAGUEI\*/); assert.match(semPix, /2️⃣ Pronto/);
});

test('oportunidade antiga (sem o campo equipamento): o equipamento é deduzido dos serviços', () => {
  const m = mensagemParcial({ ...base, oportunidade: { servico: 'Limpeza de ar condicionado', servicos: ['Limpeza de ar condicionado'], aparelhos: 1, tipoAtendimento: 'comercial', cidade: 'Recife', bairro: 'Boa Viagem', valorCentavos: 4000 } });
  assert.match(m, /🧊 Ar condicionado · Limpeza de ar condicionado/);
});

test('2ª mensagem: confirma, entrega o cliente e o link, com uma dica', () => {
  const m = mensagemContato({ prestadorNome: 'Eletrical clima', contato: { nome: 'Lady Silva', whatsapp: '5581991504285' } });
  assert.match(m, /^Olá, Eletrical! Pagamento confirmado\. ✅ Este cliente é seu\./);
  assert.match(m, /👤 Cliente: Lady Silva/);
  assert.match(m, /📲 Toque para chamar no WhatsApp:\nhttps:\/\/wa\.me\/5581991504285/);
  assert.match(m, /Quem responde rápido fecha mais serviços/);
  assert.doesNotMatch(m, /undefined|null|Rua|número/);
});
