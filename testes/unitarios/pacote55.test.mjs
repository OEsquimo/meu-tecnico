import test from 'node:test';
import assert from 'node:assert/strict';
import { minutosDaReserva, vagaOcupada, pagouForaDoPrazo, estadoDoPrestador, tempoRestante, mensagemParaCliente } from '../../public/js/dominio/reservas.js';
import { validarRegrasGlobais } from '../../public/js/dominio/validacoes.js';

const agora = new Date('2026-12-08T12:00:00Z');
const em = (min) => new Date(agora.getTime() + min * 60000);
const op = { id: 'ABCD2345', status: 'aberta' };
const E = 'emp1';
const res = (extra) => ({ id: 'MT-AAAAAA', oportunidadeId: op.id, empresaId: E, status: 'reservada', expiraEm: em(5), criadoEm: em(-5), ...extra });
const vagaDe = (extra) => ({ empresaId: E, codigo: 'MT-AAAAAA', expiraEm: em(5), informado: false, ...extra });
const estado = (x) => estadoDoPrestador({ oportunidade: op, empresaId: E, agora, ...x }).tipo;

test('minutos da reserva: padrão 10, aceita 1 a 60', () => {
  assert.equal(minutosDaReserva(undefined), 10);
  assert.equal(minutosDaReserva({ minutosReserva: 15 }), 15);
  assert.equal(minutosDaReserva({ minutosReserva: 0 }), 10);
  assert.equal(minutosDaReserva({ minutosReserva: 90 }), 10);
});

test('regras globais validam os minutos da reserva', () => {
  const base = { diasTeste: 7, descontoAtivo: false, descontoPercentual: 0 };
  assert.equal(validarRegrasGlobais({ ...base, minutosReserva: '15' }).dados.minutosReserva, 15);
  assert.equal(validarRegrasGlobais({ ...base }).dados.minutosReserva, 10);
  assert.ok(validarRegrasGlobais({ ...base, minutosReserva: '0' }).erros.minutosReserva);
  assert.ok(validarRegrasGlobais({ ...base, minutosReserva: '61' }).erros.minutosReserva);
  assert.ok(validarRegrasGlobais({ ...base, minutosReserva: '2,5' }).erros.minutosReserva);
});

test('vaga ocupada: reserva valendo ou pagamento informado', () => {
  assert.equal(vagaOcupada(null, agora), false);
  assert.equal(vagaOcupada(vagaDe(), agora), true);
  assert.equal(vagaOcupada(vagaDe({ expiraEm: em(-1) }), agora), false);
  assert.equal(vagaOcupada(vagaDe({ expiraEm: em(-1), informado: true }), agora), true);
});

test('estado do prestador', () => {
  assert.equal(estado({ vaga: null, minhas: [] }), 'reservar');
  assert.equal(estado({ vaga: vagaDe(), minhas: [res()] }), 'ativa');
  assert.equal(estado({ vaga: vagaDe({ expiraEm: em(-1) }), minhas: [res({ expiraEm: em(-1) })] }), 'expirada');
  assert.equal(estado({ vaga: vagaDe({ informado: true }), minhas: [res({ status: 'informado' })] }), 'informado');
  assert.equal(estado({ vaga: vagaDe({ informado: true }), minhas: [res({ status: 'confirmado' })] }), 'confirmado');
  assert.equal(estado({ vaga: vagaDe({ empresaId: 'outra', codigo: 'MT-BBBBBB' }), minhas: [] }), 'ocupada');
  assert.equal(estado({ vaga: vagaDe({ empresaId: 'outra', codigo: 'MT-BBBBBB', expiraEm: em(-1) }), minhas: [] }), 'reservar', 'reserva do outro acabou');
  assert.equal(estado({ vaga: vagaDe({ empresaId: 'outra', codigo: 'MT-BBBBBB' }), minhas: [res({ expiraEm: em(-1) })] }), 'ocupada', 'perdi a vez');
  assert.equal(estado({ vaga: vagaDe({ expiraEm: em(-1), informado: false }), minhas: [res({ status: 'devolvido' })] }), 'reservar');
  assert.equal(estadoDoPrestador({ oportunidade: { ...op, status: 'cancelada' }, vaga: null, minhas: [], empresaId: E, agora }).tipo, 'cancelada');
  assert.equal(estadoDoPrestador({ oportunidade: { ...op, status: 'cancelada' }, vaga: null, minhas: [res({ status: 'confirmado' })], empresaId: E, agora }).tipo, 'confirmado', 'quem já pagou continua vendo o cliente');
});

test('pagou fora do prazo', () => {
  assert.equal(pagouForaDoPrazo(res({ informadoEm: em(3) })), false);
  assert.equal(pagouForaDoPrazo(res({ informadoEm: em(8) })), true);
  assert.equal(pagouForaDoPrazo(res()), false);
});

test('tempo restante e mensagem ao cliente', () => {
  assert.equal(tempoRestante(em(9.5), agora), '09:30');
  assert.equal(tempoRestante(em(-3), agora), '00:00');
  assert.match(mensagemParaCliente({ clienteNome: 'Maria', empresaNome: 'Frio Certo', servico: 'Limpeza' }), /Maria.*Frio Certo.*Limpeza/s);
});
