import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ehPergunta, interpretarData, interpretarHora, interpretarTelefone, interpretarNome, interpretarEndereco,
  interpretarFinalidade, interpretarBtus, interpretarAparelho, acharPessoas, trechoDoTecnico, semTrechoDoTecnico, interpretarFrase,
} from '../../public/js/robo/interpretar.js';

const HOJE = '2026-12-31'; // quinta-feira

test('perguntas não são pedidos de preenchimento', () => {
  assert.equal(ehPergunta('como agendar um serviço'), true);
  assert.equal(ehPergunta('quero agendar amanhã às 14h?'), true);
  assert.equal(ehPergunta('cliente Maria amanhã às 14h'), false);
});

test('datas', () => {
  assert.equal(interpretarData('amanhã', HOJE), '2027-01-01');
  assert.equal(interpretarData('hoje', HOJE), HOJE);
  assert.equal(interpretarData('depois de amanhã', HOJE), '2027-01-02');
  assert.equal(interpretarData('dia 15', HOJE), '2027-01-15');
  assert.equal(interpretarData('dia 31', HOJE), HOJE);
  assert.equal(interpretarData('15/01', HOJE), '2027-01-15');
  assert.equal(interpretarData('15/01/2027', HOJE), '2027-01-15');
  assert.equal(interpretarData('3 de fevereiro', HOJE), '2027-02-03');
  assert.equal(interpretarData('segunda', HOJE), '2027-01-04');
  assert.equal(interpretarData('na quinta', HOJE), '2027-01-07');
  assert.equal(interpretarData('terça-feira', HOJE), '2027-01-05');
  assert.equal(interpretarData('dia 31/02', HOJE), null);
  assert.equal(interpretarData('sem data nenhuma', HOJE), null);
});

test('horas', () => {
  assert.equal(interpretarHora('às 14h'), '14:00');
  assert.equal(interpretarHora('14:30'), '14:30');
  assert.equal(interpretarHora('9h30'), '09:30');
  assert.equal(interpretarHora('às duas da tarde'), '14:00');
  assert.equal(interpretarHora('3 e meia da tarde'), '15:30');
  assert.equal(interpretarHora('9 da manhã'), '09:00');
  assert.equal(interpretarHora('meio-dia'), '12:00');
  assert.equal(interpretarHora('às 10'), '10:00');
  assert.equal(interpretarHora('às 3'), null, 'sem período, hora pequena fica em dúvida');
  assert.equal(interpretarHora('nada'), null);
});

test('telefone', () => {
  assert.equal(interpretarTelefone('meu whatsapp é 81 98325 9341'), '81983259341');
  assert.equal(interpretarTelefone('(81) 98325-9341'), '81983259341');
  assert.equal(interpretarTelefone('81983259341'), '81983259341');
  assert.equal(interpretarTelefone('8132259341'), '8132259341');
  assert.equal(interpretarTelefone('número 123'), null);
});

test('nome', () => {
  assert.equal(interpretarNome('meu nome é carlos souza, meu whatsapp 81 98325 9341'), 'Carlos Souza');
  assert.equal(interpretarNome('me chamo Ana Paula e moro na rua das flores'), 'Ana Paula');
  assert.equal(interpretarNome('sou a Maria da Silva'), 'Maria da Silva');
  assert.equal(interpretarNome('quero agendar amanhã'), null);
});

test('endereço', () => {
  const e = interpretarEndereco('moro na rua das flores, número 120, bairro boa viagem, cidade recife, estado PE, apartamento 302');
  assert.equal(e.rua, 'Rua das Flores');
  assert.equal(e.numero, '120');
  assert.equal(e.bairro, 'Boa Viagem');
  assert.equal(e.cidade, 'Recife');
  assert.equal(e.uf, 'PE');
  assert.equal(e.complemento, 'Apartamento 302');
  assert.deepEqual(interpretarEndereco('amanhã às 14h'), {});
  assert.equal(interpretarEndereco('avenida brasil 45, bairro centro').numero, '45');
});

test('finalidade, BTUs e aparelho', () => {
  assert.equal(interpretarFinalidade('quero um orçamento'), 'orcamento');
  assert.equal(interpretarFinalidade('quero agendar'), 'agendar');
  assert.equal(interpretarFinalidade('quero agendar ou um orçamento'), null);
  assert.equal(interpretarBtus('de 12 mil btus'), '12000');
  assert.equal(interpretarBtus('18000 btu'), '18000');
  assert.equal(interpretarBtus('doze mil'), '12000');
  const catalogo = [{ nome: 'Ar condicionado', servicos: ['Instalação', 'Limpeza', 'Carga de gás'] }, { nome: 'Geladeira', servicos: ['Conserto'] }];
  const a = interpretarAparelho('meu ar condicionado de 12 mil btus precisa de limpeza e carga de gás', catalogo);
  assert.equal(a.equipamento, 'Ar condicionado');
  assert.deepEqual(a.servicos, ['Limpeza', 'Carga de gás']);
  assert.equal(a.btus, '12000');
  assert.equal(interpretarAparelho('minha geladeira não gela', catalogo).equipamento, 'Geladeira');
  assert.equal(interpretarAparelho('quero agendar', catalogo).equipamento, null);
});

test('serviços com parênteses e prefixos parecidos', () => {
  const cat = [{ nome: 'Ar condicionado', servicos: ['Instalação', 'Reinstalação', 'Manutenção corretiva (conserto)', 'Retirada (desinstalação)', 'Limpeza'] }];
  assert.deepEqual(interpretarAparelho('ar condicionado precisa de conserto', cat).servicos, ['Manutenção corretiva (conserto)']);
  assert.deepEqual(interpretarAparelho('ar condicionado reinstalação', cat).servicos, ['Reinstalação']);
  assert.deepEqual(interpretarAparelho('ar condicionado instalação', cat).servicos, ['Instalação']);
  assert.deepEqual(interpretarAparelho('ar condicionado desinstalação e limpeza', cat).servicos, ['Retirada (desinstalação)', 'Limpeza']);
});

test('achar cliente e técnico por nome', () => {
  const clientes = [{ id: 1, nome: 'Maria Silva' }, { id: 2, nome: 'Maria Souza' }, { id: 3, nome: 'João Pereira' }];
  assert.deepEqual(acharPessoas('cliente joão amanhã', clientes).achados.map((x) => x.id), [3]);
  assert.deepEqual(acharPessoas('cliente maria silva', clientes).achados.map((x) => x.id), [1]);
  assert.deepEqual(acharPessoas('cliente maria', clientes).achados.map((x) => x.id).sort(), [1, 2], 'ambíguo: devolve os dois');
  assert.deepEqual(acharPessoas('cliente Pedro', clientes).achados, []);
  const frase = 'cliente maria silva amanhã às 14h com o técnico joão';
  assert.equal(trechoDoTecnico(frase), 'joão');
  assert.equal(semTrechoDoTecnico(frase).includes('joão'), false);
});

test('frase completa do cliente', () => {
  const d = interpretarFrase('quero agendar amanhã às 14h, meu nome é Carlos Souza, whatsapp 81 98325 9341, moro na rua das flores número 12 bairro centro cidade recife', { hoje: HOJE });
  assert.equal(d.finalidade, 'agendar');
  assert.equal(d.data, '2027-01-01');
  assert.equal(d.hora, '14:00');
  assert.equal(d.nome, 'Carlos Souza');
  assert.equal(d.whatsapp, '81983259341');
  assert.equal(d.endereco.cidade, 'Recife');
  assert.equal(d.endereco.numero, '12');
});

import { interpretarNomeDoCliente, interpretarCliente, interpretarDesconto, interpretarCondicoes } from '../../public/js/robo/interpretar.js';

test('cadastro de cliente por frase', () => {
  assert.equal(interpretarNomeDoCliente('novo cliente Maria Souza whatsapp 81 98325 9341'), 'Maria Souza');
  assert.equal(interpretarNomeDoCliente('cliente José da Silva, mora na rua das flores'), 'José da Silva');
  assert.equal(interpretarNomeDoCliente('o nome é Ana Lima'), 'Ana Lima');
  assert.equal(interpretarNomeDoCliente('amanhã às 14h'), null);
  assert.equal(interpretarNomeDoCliente('quero cadastrar um cliente'), null);
  assert.equal(interpretarNomeDoCliente('cadastrar um cliente novo'), null);
  assert.equal(interpretarNomeDoCliente('cadastrar um cliente Rosa Lima'), 'Rosa Lima');
  const d = interpretarCliente('novo cliente Maria Souza, whatsapp 81 98325 9341, rua das flores número 12, bairro centro, cidade recife, estado PE, cep 50000 000, apelido casa, observação portão azul e cachorro');
  assert.equal(d.nome, 'Maria Souza');
  assert.equal(d.whatsapp, '81983259341');
  assert.equal(d.endereco.rua, 'Rua das Flores');
  assert.equal(d.endereco.uf, 'PE');
  assert.equal(d.cep, '50000000');
  assert.equal(d.apelido, 'Casa');
  assert.equal(d.observacoes, 'Portão azul e cachorro');
});

test('desconto e condições do orçamento', () => {
  assert.equal(interpretarDesconto('desconto de 50 reais'), 5000);
  assert.equal(interpretarDesconto('desconto 12,50'), 1250);
  assert.equal(interpretarDesconto('sem desconto algum'), null);
  const c = interpretarCondicoes('validade de 15 dias, garantia de 90 dias, prazo de execução 2 dias, pagamento em 3 vezes no cartão');
  assert.equal(c.validadeDias, 15);
  assert.equal(c.garantia, '90 dias');
  assert.equal(c.prazo, '2 dias');
  assert.equal(c.pagamento, 'Em 3 vezes no cartão');
  assert.deepEqual(interpretarCondicoes('amanhã'), {});
});

import { filtrarPorNomeDito } from '../../public/js/robo/interpretar.js';
test('nome completo dito não vira outro cliente com o mesmo primeiro nome', () => {
  const lista = [{ id: 1, nome: 'Carlos Menezes' }, { id: 2, nome: 'Carlos Souza' }];
  assert.deepEqual(filtrarPorNomeDito(lista, 'Carlos Souza').map((x) => x.id), [2]);
  assert.deepEqual(filtrarPorNomeDito([lista[0]], 'Carlos Souza'), []);
  assert.deepEqual(filtrarPorNomeDito(lista, 'Carlos').map((x) => x.id), [1, 2], 'um nome só: não filtra');
  assert.deepEqual(filtrarPorNomeDito(lista, null).length, 2);
});
