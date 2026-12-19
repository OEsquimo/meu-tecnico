import test from 'node:test';
import assert from 'node:assert/strict';
import {
  servicosDisponiveis, prestadoresDosServicos, validarPassoServicos, validarPassoCliente, validarPassoEnvio, montarOportunidade,
  situacaoDaOportunidade, vagasRestantes, vagasDaOportunidade, mensagemParcial, dadosPix, primeiroNome,
} from '../../public/js/dominio/oportunidades.js';
import { mascararTelefoneParcial } from '../../public/js/dominio/telefone.js';
import { estadoDoPrestador } from '../../public/js/dominio/reservas.js';
import { validarRegrasGlobais } from '../../public/js/dominio/validacoes.js';

const L = 'Limpeza de ar condicionado'; const I = 'Instalação de ar condicionado'; const M = 'Manutenção de ar condicionado';
const RECIFE = { lat: -8.054, lng: -34.881 };
const P = (id, nome, servicos, local, extra = {}) => ({ id, nome, servicos, ...local, ativo: true, naRede: true, pausadoPeloDono: false, ...extra });
const lista = [
  P('a', 'Ana', [L, I], { cidade: 'Recife', estado: 'PE', ...RECIFE, raioKm: 30 }),
  P('b', 'Bia', [I, L, M], { cidade: 'Olinda', estado: 'PE', lat: -8.009, lng: -34.855, raioKm: 30 }),
  P('c', 'Caio', [L], { cidade: 'Caruaru', estado: 'PE', lat: -8.284, lng: -35.976, raioKm: 30 }), // ~130 km: fora do raio
  P('d', 'Dani', [M], { cidade: 'Recife', estado: 'PE', ...RECIFE, raioKm: 30 }, { ativo: false }),
  P('e', 'Edu', [M], { cidade: 'Recife', estado: 'PE', ...RECIFE, raioKm: 30 }, { pausadoPeloDono: true }),
  P('f', 'Fábio', [M], { cidade: 'Recife', estado: 'PE', ...RECIFE, raioKm: 30 }, { naRede: false }),
];

// Pacote 62: a lista de serviços do pedido é só a de ar condicionado; os outros equipamentos têm botão próprio.
// Pacote 65: ar condicionado tem lista completa, como os outros equipamentos, com "Outros" por último.
test('serviços disponíveis: lista completa de ar condicionado, "Outros" no fim (Pacote 65)', () => {
  const l = servicosDisponiveis();
  // Pacote 75: a lista vem do catálogo de serviços por equipamento (destaques primeiro).
  assert.equal(l.length, 11);
  assert.deepEqual(l.slice(0, 3), ['Limpeza', 'Instalação', 'Manutenção preventiva']);
  assert.ok(l.includes('Carga de gás') && l.includes('Reinstalação'));
  assert.equal(l.at(-1), 'Outros');
  assert.equal(new Set(l).size, l.length, 'sem repetidos');
});

// Pacote 64: quem está fora do raio fica escondido (antes só era marcado como "outra região").
test('quem recebe: só Ligados que fazem pelo menos um serviço e estão dentro do raio', () => {
  const r = prestadoresDosServicos(lista, { servicos: [L, 'Carga de gás'], ponto: RECIFE });
  assert.deepEqual(r.map((x) => x.prestador.id), ['a', 'b'], 'Caio (Caruaru) está fora do raio; qualquer prestador de ar condicionado recebe qualquer serviço (Pacote 65)');
  assert.deepEqual(r.map((x) => x.situacao), ['dentro', 'dentro']);
  assert.deepEqual(r.map((x) => x.fazTodos), [true, true]);
  assert.deepEqual(r[0].cobre, [L, 'Carga de gás']);
  assert.ok(r[0].km < 1 && r[1].km > 5 && r[1].km < 15, 'ordenados do mais perto');
  assert.deepEqual(prestadoresDosServicos(lista, { servicos: [L], ponto: RECIFE }).map((x) => x.prestador.id), ['a', 'b']);
  assert.equal(prestadoresDosServicos(lista, { servicos: [L, I], ponto: RECIFE })[0].fazTodos, true);
  assert.deepEqual(prestadoresDosServicos(lista, { servicos: ['Reparo'], ponto: RECIFE }).map((x) => x.prestador.id), ['a', 'b'], 'pausados e fora da rede não entram');
  assert.deepEqual(prestadoresDosServicos(lista, { servicos: [], ponto: RECIFE }), []);
  assert.deepEqual(prestadoresDosServicos(lista, { servicos: [L] }).map((x) => x.prestador.id), ['a', 'b', 'c'], 'sem o ponto da cidade (oportunidade antiga) não dá para esconder');
});

test('passo serviços: valida e limpa', () => {
  const ok = validarPassoServicos({ servicos: [L, ` ${L} `, 'Carga de gás'], tipoAtendimento: 'comercial', aparelhos: '2', descricao: ' 2 splits ' });
  assert.equal(ok.valido, true);
  assert.deepEqual(ok.dados, { equipamento: 'Ar condicionado', servicos: [L, 'Carga de gás'], tipoAtendimento: 'comercial', aparelhos: 2, resumo: '2 splits', acesso: '' });
  const e = (x) => validarPassoServicos({ servicos: [L], tipoAtendimento: 'residencial', aparelhos: 1, descricao: '', ...x }).erros;
  assert.ok(e({ servicos: [] }).servicos);
  assert.ok(e({ servicos: ['a', 'b', 'c', 'd', 'e', 'f'] }).servicos);
  assert.ok(e({ tipoAtendimento: 'x' }).tipoAtendimento);
  assert.ok(e({ aparelhos: 0 }).aparelhos);
  assert.ok(e({ aparelhos: 21 }).aparelhos);
  assert.ok(e({ aparelhos: '1,5' }).aparelhos);
  assert.ok(e({ descricao: 'x'.repeat(201) }).descricao);
});

const cliente = { clienteNome: 'Mariana Souza', clienteWhatsapp: '(81) 98877-4321', estado: 'PE', cidade: 'Recife', lat: -8.054, lng: -34.881, bairro: 'Boa Viagem', rua: 'Av. Conselheiro Aguiar', numero: '1520', complemento: 'Apto 804', referencia: 'Em frente ao Shopping', observacoes: 'Portaria até 17h', consentimento: true };

test('passo cliente: endereço completo e autorização obrigatória', () => {
  const ok = validarPassoCliente(cliente);
  assert.equal(ok.valido, true);
  assert.equal(ok.contato.whatsapp, '5581988774321');
  assert.equal(ok.contato.rua, 'Av. Conselheiro Aguiar');
  assert.equal(ok.contato.consentimento, true);
  assert.deepEqual(ok.dados, { estado: 'PE', cidade: 'Recife', lat: -8.054, lng: -34.881, bairro: 'Boa Viagem' });
  const e = (x) => validarPassoCliente({ ...cliente, ...x }).erros;
  assert.ok(e({ consentimento: false }).consentimento, 'sem autorização do cliente não cria');
  assert.ok(e({ consentimento: undefined }).consentimento);
  assert.ok(e({ clienteNome: '' }).clienteNome);
  assert.ok(e({ clienteWhatsapp: '123' }).clienteWhatsapp);
  assert.ok(e({ cidade: '' }).cidade);
  assert.ok(e({ estado: '' }).estado);
  assert.ok(e({ lat: '' }).cidade, 'sem o ponto da cidade');
  assert.ok(e({ bairro: '' }).bairro);
  assert.ok(e({ rua: '' }).rua);
  assert.ok(e({ numero: '' }).numero);
  assert.ok(e({ observacoes: 'x'.repeat(201) }).observacoes);
  assert.equal(validarPassoCliente({ ...cliente, complemento: '', referencia: '', observacoes: '' }).valido, true);
});

test('passo envio: taxa, vagas (1 a 5), prazo e destinatários', () => {
  const ok = validarPassoEnvio({ valor: '40,50', vagas: '1', expiraHoras: '24', destinatarios: ['a', 'a', 'b'] });
  assert.equal(ok.valido, true);
  assert.deepEqual(ok.dados, { valorCentavos: 4050, vagas: 1, expiraHoras: 24 });
  assert.deepEqual(ok.destinatarios, ['a', 'b']);
  const e = (x) => validarPassoEnvio({ valor: '40', vagas: 1, expiraHoras: 24, destinatarios: ['a'], ...x }).erros;
  assert.ok(e({ valor: '' }).valor); assert.ok(e({ valor: '0' }).valor);
  assert.ok(e({ vagas: 0 }).vagas); assert.ok(e({ vagas: 6 }).vagas);
  assert.ok(e({ expiraHoras: 5 }).expiraHoras);
  assert.ok(e({ destinatarios: [] }).destinatarios, 'ninguém marcado não cria');
  assert.ok(e({ destinatarios: Array.from({ length: 31 }, (_, i) => `p${i}`) }).destinatarios);
});

test('montar: dados públicos sem cliente; contato separado; prazo a partir de agora', () => {
  const agora = new Date('2026-12-10T12:00:00Z');
  const m = montarOportunidade({
    servicos: validarPassoServicos({ servicos: ['Limpeza', 'Carga de gás'], tipoAtendimento: 'residencial', aparelhos: 2, descricao: '' }),
    cliente: validarPassoCliente(cliente), envio: validarPassoEnvio({ valor: '40', vagas: 2, expiraHoras: 48, destinatarios: ['a'] }), agora,
  });
  assert.equal(m.dados.servico, 'Ar condicionado · Limpeza + Carga de gás');
  assert.deepEqual(m.dados.servicos, ['Limpeza', 'Carga de gás']);
  assert.equal(m.dados.vagas, 2); assert.equal(m.dados.vagasPreenchidas, 0);
  assert.equal(m.dados.expiraEm.toISOString(), '2026-12-12T12:00:00.000Z');
  const publico = JSON.stringify(m.dados);
  for (const segredo of ['Mariana', '98877', 'Aguiar', '1520', 'Shopping', 'Portaria']) assert.doesNotMatch(publico, new RegExp(segredo), `${segredo} não vai no registro público`);
  assert.equal(m.contato.rua, 'Av. Conselheiro Aguiar');
  assert.deepEqual(m.destinatarios, ['a']);
});

test('situação: cancelada, vagas preenchidas, expirada, aberta', () => {
  const agora = new Date('2026-12-10T12:00:00Z');
  const base = { status: 'aberta', vagas: 2, vagasPreenchidas: 0, expiraEm: new Date('2026-12-11T12:00:00Z') };
  assert.equal(situacaoDaOportunidade(base, agora), 'aberta');
  assert.equal(situacaoDaOportunidade({ ...base, status: 'cancelada' }, agora), 'cancelada');
  assert.equal(situacaoDaOportunidade({ ...base, vagasPreenchidas: 2 }, agora), 'esgotada');
  assert.equal(situacaoDaOportunidade({ ...base, expiraEm: new Date('2026-12-10T11:00:00Z') }, agora), 'expirada');
  assert.equal(situacaoDaOportunidade({ status: 'aberta' }, agora), 'aberta', 'oportunidade antiga (sem prazo nem vagas)');
  assert.equal(vagasDaOportunidade({}), 1); assert.equal(vagasRestantes({ vagas: 3, vagasPreenchidas: 1 }), 2);
});

test('estado do prestador com várias vagas: sem trava; vencida e esgotada', () => {
  const agora = new Date('2026-12-10T12:00:00Z');
  const em = (min) => new Date(agora.getTime() + min * 60000);
  const op = { id: 'ABCD2345', status: 'aberta', vagas: 2, vagasPreenchidas: 0, expiraEm: em(600) };
  const res = (x) => ({ id: 'MT-AAAAAA', empresaId: 'e1', status: 'reservada', expiraEm: em(5), criadoEm: em(-5), ...x });
  const est = (o, minhas, vaga = null) => estadoDoPrestador({ oportunidade: o, vaga, minhas, empresaId: 'e1', agora }).tipo;
  assert.equal(est(op, []), 'reservar');
  assert.equal(est(op, [], { empresaId: 'outra', codigo: 'MT-BBBBBB', expiraEm: em(5), informado: true }), 'reservar', 'com 2 vagas ninguém trava a vaga');
  assert.equal(est(op, [res()]), 'ativa');
  assert.equal(est(op, [res({ expiraEm: em(-1) })]), 'expirada');
  assert.equal(est({ ...op, vagasPreenchidas: 2 }, []), 'esgotada');
  assert.equal(est({ ...op, expiraEm: em(-1) }, []), 'vencida');
  assert.equal(est({ ...op, vagasPreenchidas: 2 }, [res({ status: 'confirmado' })]), 'confirmado');
  assert.equal(est({ ...op, expiraEm: em(-1) }, [res({ status: 'informado' })]), 'informado', 'quem já informou o pagamento espera o dono');
});

test('telefone parcial e primeiro nome', () => {
  assert.equal(mascararTelefoneParcial('5581988774321'), '(81) 9****-**21');
  assert.equal(mascararTelefoneParcial('(81) 98877-4321'), '(81) 9****-**21');
  assert.equal(mascararTelefoneParcial('558133334444'), '(81) ****-**44');
  assert.equal(mascararTelefoneParcial('abc'), '');
  assert.equal(primeiroNome('  Mariana Souza '), 'Mariana');
});

const op1 = { servico: 'Limpeza + Carga de gás', servicos: ['Limpeza', 'Carga de gás'], tipoAtendimento: 'residencial', aparelhos: 2, resumo: '2 splits', cidade: 'Recife', bairro: 'Boa Viagem', valorCentavos: 4000 };
const pix = dadosPix({ chavePix: 'financeiro@empresa.com.br', tipoChavePix: 'email', titularPix: 'O Esquimó LTDA', instituicaoPix: 'Banco Inter' });

test('1ª mensagem: só dados parciais (nome, telefone mascarado, bairro) e o Pix', () => {
  const m = mensagemParcial({ prestadorNome: 'Ana', oportunidade: op1, clienteNome: 'Mariana Souza', clienteWhatsapp: '5581988774321', pix, link: 'https://x.app/#/o/ABCD2345' });
  assert.match(m, /Ana/); assert.match(m, /Mariana/); assert.match(m, /\(81\) 9\*\*\*\*-\*\*21/);
  assert.match(m, /Boa Viagem/); assert.match(m, /Limpeza, Carga de gás/); assert.match(m, /2 aparelhos/); assert.match(m, /R\$\s?40,00/);
  assert.match(m, /Pix \(E-mail\): financeiro@empresa.com.br/); assert.match(m, /Titular: O Esquimó LTDA/); assert.match(m, /Banco Inter/);
  assert.match(m, /#\/o\/ABCD2345/);
  for (const segredo of ['Souza', '98877', '4321', 'Aguiar', '1520']) assert.doesNotMatch(m, new RegExp(segredo), `${segredo} fica de fora`);
});

test('regras globais: Pix completo e taxa padrão', () => {
  const base = { diasTeste: 7, descontoAtivo: false, descontoPercentual: 0 };
  const r = validarRegrasGlobais({ ...base, chavePix: 'a@b.com', tipoChavePix: 'email', titularPix: ' O Esquimó ', instituicaoPix: 'Inter', taxaPadrao: '40,50' });
  assert.equal(r.valido, true);
  assert.deepEqual([r.dados.tipoChavePix, r.dados.titularPix, r.dados.instituicaoPix, r.dados.taxaPadraoCentavos], ['email', 'O Esquimó', 'Inter', 4050]);
  assert.equal(validarRegrasGlobais(base).dados.taxaPadraoCentavos, 0);
  assert.ok(validarRegrasGlobais({ ...base, tipoChavePix: 'x' }).erros.tipoChavePix);
  assert.ok(validarRegrasGlobais({ ...base, taxaPadrao: 'abc' }).erros.taxaPadrao);
  assert.ok(validarRegrasGlobais({ ...base, titularPix: 'x'.repeat(101) }).erros.titularPix);
});
