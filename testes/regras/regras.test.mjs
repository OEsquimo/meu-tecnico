// =============================================================================
// TESTES DAS REGRAS DE SEGURANÇA DO FIRESTORE (precisam do EMULADOR do Firebase)
// =============================================================================
// Como rodar (no seu computador, com Node 20+ e Java instalados):
//     npm install
//     npm run teste:regras
// O script sobe o emulador do Firestore, roda este arquivo e desliga o emulador.
//
// STATUS: escrito mas NUNCA EXECUTADO no ambiente de desenvolvimento do Claude
// (sem acesso ao npm). Se algum teste falhar, pode ser erro do teste OU da regra:
// leia a mensagem, compare com firestore.rules e corrija o lado errado.
// =============================================================================
import assert from 'node:assert/strict';
import test, { before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, writeBatch, serverTimestamp, Timestamp, increment } from 'firebase/firestore';

const E = 'emp1'; // id da empresa de teste (= uid do admin)
const ADMIN = 'emp1';
const TEC = 'tec1';
const TEC2 = 'tec2';
const DONO = 'dono1';
const OUTRO = 'outro-admin';
const dia = (n) => Timestamp.fromMillis(Date.now() + n * 86400000);

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'meu-tecnico-teste',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env.cleanup(); });

/** Estado inicial: empresa no plano médio vigente, admin, 2 técnicos, 1 cliente, 2 serviços. */
async function semear(extraEmpresa = {}) {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'donosApp', DONO), { criadoEm: dia(0) });
    await setDoc(doc(db, 'config/regras'), { diasTeste: 7, descontoLancamentoAtivo: false, descontoLancamentoPercentual: 0 });
    await setDoc(doc(db, 'planos/gratis'), { nome: 'Grátis', precoCentavos: 0, limiteClientes: 2, financeiroCompleto: false, ativo: true, ordem: 1 });
    await setDoc(doc(db, 'planos/medio'), { nome: 'Médio', precoCentavos: 2490, limiteClientes: 3, financeiroCompleto: true, ativo: true, ordem: 2 });
    await setDoc(doc(db, `empresas/${E}`), {
      nome: 'Frio', donoUid: ADMIN, emailAdmin: 'a@b.com', nomeAdmin: 'Admin', planoId: 'medio', planoAte: dia(10),
      testeEstendidoAte: null, bloqueada: false, contadorClientes: 1, ultimoClienteId: 'c1', permiteTecnicoCliente: false,
      diasAvisoRetorno: 15, mensagemWhatsapp: 'oi', criadoEm: dia(-60), ...extraEmpresa,
    });
    await setDoc(doc(db, `usuarios/${ADMIN}`), { empresaId: E, papel: 'admin', ativo: true, nome: 'Admin', criadoEm: dia(-60) });
    await setDoc(doc(db, `usuarios/${TEC}`), { empresaId: E, papel: 'tecnico', ativo: true, nome: 'Tec', equipeId: 'eq1', criadoEm: dia(-30) });
    await setDoc(doc(db, `usuarios/${TEC2}`), { empresaId: E, papel: 'tecnico', ativo: false, nome: 'Bloq', equipeId: 'eq2', criadoEm: dia(-30) });
    await setDoc(doc(db, `usuarios/${OUTRO}`), { empresaId: 'emp2', papel: 'admin', ativo: true, nome: 'Outro', criadoEm: dia(-30) });
    await setDoc(doc(db, 'empresas/emp2'), { nome: 'Outra', donoUid: OUTRO, planoId: 'gratis', contadorClientes: 0, criadoEm: dia(-60) });
    await setDoc(doc(db, `empresas/${E}/equipe/eq1`), { nome: 'Tec', telefone: '5511912345678', status: 'ativo', uid: TEC, criadoEm: dia(-30) });
    await setDoc(doc(db, `empresas/${E}/equipe/convite1`), { nome: 'Novo', telefone: '5511912345678', status: 'convite', uid: null, criadoEm: dia(-1) });
    await setDoc(doc(db, `empresas/${E}/clientes/c1`), { nome: 'Ana', whatsapp: '5511912345678', enderecos: [] });
    await setDoc(doc(db, `empresas/${E}/aparelhos/a1`), { clienteId: 'c1', tipo: 'split' });
    const servico = (status, tecnicoUid) => ({
      clienteId: 'c1', clienteNome: 'Ana', tipoServicoId: 't1', tipoServicoNome: 'Limpeza', status, dataAgendada: dia(1),
      tecnicoUid, tecnicoNome: 'Tec', pago: false, valorDefinido: false, geraRetorno: true,
    });
    await setDoc(doc(db, `empresas/${E}/servicos/s-tec`), servico('agendado', TEC));
    await setDoc(doc(db, `empresas/${E}/servicos/s-outro`), servico('agendado', 'outro-tecnico'));
    await setDoc(doc(db, `empresas/${E}/valores/s-tec`), { valorCentavos: 15000, tipoNome: 'Limpeza' });
  });
}
const como = (uid) => env.authenticatedContext(uid).firestore();
const anonimo = () => env.unauthenticatedContext().firestore();
beforeEach(() => semear());

const novoCliente = (nome = 'Novo') => ({ nome, whatsapp: '5511912345678', enderecos: [], criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), criadoPor: ADMIN });

test('sem login nada é lido nem gravado', async () => {
  const db = anonimo();
  await assertFails(getDoc(doc(db, `empresas/${E}`)));
  await assertFails(getDoc(doc(db, `empresas/${E}/clientes/c1`)));
  await assertFails(setDoc(doc(db, 'planos/hack'), { nome: 'x' }));
});

test('isolamento entre empresas: admin de outra empresa não lê nem grava aqui', async () => {
  const db = como(OUTRO);
  await assertFails(getDoc(doc(db, `empresas/${E}/clientes/c1`)));
  await assertFails(getDocs(collection(db, `empresas/${E}/servicos`)));
  await assertFails(setDoc(doc(db, `empresas/${E}/clientes/x`), novoCliente()));
});

test('valores: pagamentos parciais (Pacote 31) só o administrador grava, formato conferido', async () => {
  const ref = (u) => doc(como(u), `empresas/${E}/valores/s-tec`);
  const base = { valorCentavos: 15000, tipoNome: 'Limpeza' };
  await assertSucceeds(setDoc(ref(ADMIN), { ...base, pagamentos: [{ centavos: 5000, em: new Date() }], ultimoPagamentoEm: new Date() }));
  await assertSucceeds(setDoc(ref(ADMIN), { ...base, pagamentos: [], ultimoPagamentoEm: null }));
  await assertFails(setDoc(ref(ADMIN), { ...base, pagamentos: 'x' }));
  await assertFails(setDoc(ref(ADMIN), { ...base, pagamentos: Array.from({ length: 31 }, () => ({ centavos: 1, em: new Date() })) }));
  await assertFails(setDoc(ref(ADMIN), { ...base, ultimoPagamentoEm: 'ontem' }));
  await assertFails(setDoc(ref(TEC), { ...base, pagamentos: [{ centavos: 5000, em: new Date() }] }));
});

test('valores em dinheiro: só o administrador lê', async () => {
  await assertSucceeds(getDoc(doc(como(ADMIN), `empresas/${E}/valores/s-tec`)));
  await assertFails(getDoc(doc(como(TEC), `empresas/${E}/valores/s-tec`)));
  await assertFails(setDoc(doc(como(TEC), `empresas/${E}/valores/s-tec`), { valorCentavos: 1, tipoNome: 'x' }));
});

test('técnico lê só os serviços atribuídos a ele', async () => {
  const db = como(TEC);
  await assertSucceeds(getDoc(doc(db, `empresas/${E}/servicos/s-tec`)));
  await assertFails(getDoc(doc(db, `empresas/${E}/servicos/s-outro`)));
  await assertSucceeds(getDocs(query(collection(db, `empresas/${E}/servicos`), where('tecnicoUid', '==', TEC))));
  await assertFails(getDocs(collection(db, `empresas/${E}/servicos`)));
});

test('técnico bloqueado (ativo=false) perde o acesso', async () => {
  await assertFails(getDoc(doc(como(TEC2), `empresas/${E}`)));
});

test('técnico conclui o próprio serviço, mas não altera cliente nem valor nem serviço alheio', async () => {
  const db = como(TEC);
  const concluir = { status: 'concluido', descricao: 'feito', pago: true, dataConclusao: serverTimestamp(), concluidoPorNome: 'Tec', atualizadoEm: serverTimestamp(), retornoMeses: 6, dataRetorno: '2027-04-18', retornoSituacao: 'pendente', garantiaAte: '2027-01-18' };
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-outro`), concluir));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...concluir, clienteNome: 'Hacker' }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...concluir, valorDefinido: true }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...concluir, tecnicoUid: TEC2 }));
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), concluir));
  await assertFails(deleteDoc(doc(db, `empresas/${E}/servicos/s-tec`)));
});

test('administrador agenda serviço válido; status inválido é recusado', async () => {
  const db = como(ADMIN);
  const base = { clienteId: 'c1', tipoServicoId: 't1', tipoServicoNome: 'Limpeza', status: 'agendado', dataAgendada: dia(2), pago: false, valorDefinido: false };
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/servicos/novo`), base));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/ruim`), { ...base, status: 'qualquer' }));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/campo`), { ...base, campoInventado: 1 }));
});

test('cliente: criar exige subir o contador no mesmo lote', async () => {
  const db = como(ADMIN);
  const b = writeBatch(db);
  b.set(doc(db, `empresas/${E}/clientes/c2`), novoCliente());
  b.update(doc(db, `empresas/${E}`), { contadorClientes: 2, ultimoClienteId: 'c2' });
  await assertSucceeds(b.commit());
  // sem o contador: recusado
  await assertFails(setDoc(doc(db, `empresas/${E}/clientes/c3`), novoCliente()));
  // contador sem cliente: recusado
  await assertFails(updateDoc(doc(db, `empresas/${E}`), { contadorClientes: 0, ultimoClienteId: 'c1' }));
});

test('cliente: limite do plano é imposto pelo servidor', async () => {
  await semear({ planoId: 'gratis', planoAte: null, contadorClientes: 2, criadoEm: dia(-60) }); // grátis fora do teste: limite 2
  const db = como(ADMIN);
  const b = writeBatch(db);
  b.set(doc(db, `empresas/${E}/clientes/c9`), novoCliente());
  b.update(doc(db, `empresas/${E}`), { contadorClientes: 3, ultimoClienteId: 'c9' });
  await assertFails(b.commit());
});

test('cliente: plano pago vencido e conta bloqueada não cadastram', async () => {
  for (const extra of [{ planoAte: dia(-1) }, { bloqueada: true }]) {
    await semear(extra);
    const db = como(ADMIN);
    const b = writeBatch(db);
    b.set(doc(db, `empresas/${E}/clientes/cx`), novoCliente());
    b.update(doc(db, `empresas/${E}`), { contadorClientes: 2, ultimoClienteId: 'cx' });
    await assertFails(b.commit());
  }
});

test('cliente: técnico só cadastra se o administrador liberou', async () => {
  const tentar = async () => {
    const db = como(TEC);
    const b = writeBatch(db);
    b.set(doc(db, `empresas/${E}/clientes/ct`), { ...novoCliente(), criadoPor: TEC });
    b.update(doc(db, `empresas/${E}`), { contadorClientes: 2, ultimoClienteId: 'ct' });
    return b.commit();
  };
  await assertFails(tentar());
  await semear({ permiteTecnicoCliente: true });
  await assertSucceeds(tentar());
});

test('cliente: excluir exige descer o contador; técnico nunca exclui', async () => {
  const db = como(ADMIN);
  await assertFails(deleteDoc(doc(db, `empresas/${E}/clientes/c1`)));
  const b = writeBatch(db);
  b.delete(doc(db, `empresas/${E}/clientes/c1`));
  b.update(doc(db, `empresas/${E}`), { contadorClientes: 0, ultimoClienteId: 'c1' });
  await assertSucceeds(b.commit());
  await semear({ permiteTecnicoCliente: true });
  await assertFails(deleteDoc(doc(como(TEC), `empresas/${E}/clientes/c1`)));
});

test('pacote 18: o administrador muda o nome da empresa e o próprio nome (nomeAdmin), com limites', async () => {
  const admin = como(ADMIN);
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}`), { nome: 'Frio Novo', nomeAdmin: 'Novo Nome', adminAtende: true }));
  await assertSucceeds(updateDoc(doc(admin, `usuarios/${ADMIN}`), { nome: 'Novo Nome', telefone: '(81) 98325-9346' }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { nomeAdmin: '' }), 'nomeAdmin vazio');
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { nomeAdmin: 'x'.repeat(101) }), 'nomeAdmin longo demais');
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { nomeAdmin: 123 }), 'nomeAdmin não texto');
  await assertFails(updateDoc(doc(como(OUTRO), `empresas/${E}`), { nomeAdmin: 'Invasor' }), 'admin de outra empresa');
  await assertFails(updateDoc(doc(como(TEC), `empresas/${E}`), { nomeAdmin: 'Técnico' }), 'técnico não muda');
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { emailAdmin: 'outro@x.com' }), 'e-mail do login não muda por aqui');
});

test('pacote 19: o administrador edita os 3 avisos ao cliente (até 600 letras, só texto)', async () => {
  const admin = como(ADMIN);
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}`), { avisoAgendado: 'Olá {nome}', avisoCancelado: 'Cancelamos', avisoReagendado: 'Remarcamos' }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { avisoAgendado: 'x'.repeat(601) }), 'aviso longo demais');
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { avisoCancelado: 123 }), 'aviso não texto');
  await assertFails(updateDoc(doc(como(OUTRO), `empresas/${E}`), { avisoAgendado: 'Invasor' }), 'admin de outra empresa');
  await assertFails(updateDoc(doc(como(TEC), `empresas/${E}`), { avisoAgendado: 'Técnico' }), 'técnico não muda');
});

test('empresa: administrador não troca plano, validade nem bloqueio; dono do app troca', async () => {
  const admin = como(ADMIN);
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { planoId: 'ilimitado' }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { bloqueada: false, planoAte: dia(999) }));
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}`), { nome: 'Novo nome', diasAvisoRetorno: 10, mensagemWhatsapp: 'olá', permiteTecnicoCliente: true }));
  const dono = como(DONO);
  await assertSucceeds(updateDoc(doc(dono, `empresas/${E}`), { planoId: 'medio', planoAte: dia(30) }));
  await assertSucceeds(updateDoc(doc(dono, `empresas/${E}`), { bloqueada: true }));
  await assertFails(updateDoc(doc(dono, `empresas/${E}`), { nome: 'dono não edita nome' }));
});

test('planos e regras globais: só o dono do app grava', async () => {
  const plano = { nome: 'Novo', precoCentavos: 1000, limiteClientes: 5, financeiroCompleto: true, ativo: true, ordem: 9, descricao: '' };
  await assertFails(setDoc(doc(como(ADMIN), 'planos/novo'), plano));
  await assertSucceeds(setDoc(doc(como(DONO), 'planos/novo'), plano));
  await assertFails(deleteDoc(doc(como(DONO), 'planos/gratis')));
  await assertSucceeds(getDoc(doc(como(TEC), 'planos/medio')));
  await assertFails(setDoc(doc(como(ADMIN), 'config/regras'), { diasTeste: 999 }));
  await assertSucceeds(setDoc(doc(como(DONO), 'config/regras'), { diasTeste: 14, descontoLancamentoAtivo: false, descontoLancamentoPercentual: 0 }));
  await assertFails(setDoc(doc(como(DONO), 'donosApp/novo'), { x: 1 })); // ninguém cria dono pelo app
});

test('cadastro: nova conta cria empresa grátis + vínculo no mesmo lote; não escolhe plano', async () => {
  const uid = 'novo-usuario';
  const db = como(uid);
  const empresa = (extra = {}) => ({
    nome: 'Minha', donoUid: uid, emailAdmin: 'n@x.com', nomeAdmin: 'Novo', planoId: 'gratis', planoAte: null, testeEstendidoAte: null,
    bloqueada: false, contadorClientes: 0, permiteTecnicoCliente: false, diasAvisoRetorno: 15, mensagemWhatsapp: 'oi', criadoEm: serverTimestamp(), ...extra,
  });
  const vinculo = { empresaId: uid, papel: 'admin', ativo: true, nome: 'Novo', criadoEm: serverTimestamp() };
  // trapaça: plano ilimitado
  const ruim = writeBatch(db);
  ruim.set(doc(db, `empresas/${uid}`), empresa({ planoId: 'medio', planoAte: dia(365) }));
  ruim.set(doc(db, `usuarios/${uid}`), vinculo);
  await assertFails(ruim.commit());
  // correto
  const b = writeBatch(db);
  b.set(doc(db, `empresas/${uid}`), empresa());
  b.set(doc(db, `usuarios/${uid}`), vinculo);
  await assertSucceeds(b.commit());
  // depois do cadastro, os tipos padrão entram num segundo lote
  await assertSucceeds(setDoc(doc(db, `empresas/${uid}/tiposServico/t1`), { nome: 'Limpeza', geraRetorno: true, retornoPadraoMeses: 6, ativo: true, ordem: 1 }));
});

test('convite: técnico aceita com lote válido; uid de outra pessoa é recusado; técnico sozinho não vira admin', async () => {
  const uid = 'novo-tecnico';
  const db = como(uid);
  const vinculo = { empresaId: E, papel: 'tecnico', ativo: true, nome: 'Novo', equipeId: 'convite1', criadoEm: serverTimestamp() };
  const ruim = writeBatch(db);
  ruim.set(doc(db, `usuarios/${uid}`), vinculo);
  ruim.update(doc(db, `empresas/${E}/equipe/convite1`), { uid: 'outra-pessoa', status: 'ativo' });
  await assertFails(ruim.commit());
  await assertFails(setDoc(doc(db, `usuarios/${uid}`), { ...vinculo, papel: 'admin' }));
  const b = writeBatch(db);
  b.set(doc(db, `usuarios/${uid}`), vinculo);
  b.update(doc(db, `empresas/${E}/equipe/convite1`), { uid, status: 'ativo' });
  await assertSucceeds(b.commit());
});

test('equipe: só o administrador lista e cria convites', async () => {
  await assertSucceeds(getDocs(collection(como(ADMIN), `empresas/${E}/equipe`)));
  await assertFails(getDocs(collection(como(TEC), `empresas/${E}/equipe`)));
  const convite = { nome: 'X', telefone: '5511912345678', status: 'convite', uid: null, criadoEm: serverTimestamp() };
  await assertSucceeds(setDoc(doc(como(ADMIN), `empresas/${E}/equipe/novo`), convite));
  await assertFails(setDoc(doc(como(TEC), `empresas/${E}/equipe/novo2`), convite));
});

test('admin bloqueia técnico (usuarios.ativo) mas não muda o papel dele', async () => {
  const db = como(ADMIN);
  await assertSucceeds(updateDoc(doc(db, `usuarios/${TEC}`), { ativo: false }));
  await assertFails(updateDoc(doc(db, `usuarios/${TEC}`), { papel: 'admin' }));
  await assertFails(updateDoc(doc(como(TEC), `usuarios/${TEC}`), { ativo: true, papel: 'admin' }));
});

// -----------------------------------------------------------------------------
// AGENDAMENTO COM VÁRIOS APARELHOS/SERVIÇOS (campos novos e permissões do técnico)
// STATUS: escritos mas NÃO executados (sem emulador no ambiente de desenvolvimento).
// -----------------------------------------------------------------------------
const linhaNova = (extra = {}) => ({
  clienteId: 'c1', clienteNome: 'Ana', tipoServicoId: 't1', tipoServicoNome: 'Limpeza', geraRetorno: true, status: 'agendado',
  dataAgendada: dia(1), tecnicoUid: TEC, tecnicoNome: 'Tec', pago: false, valorDefinido: false, descricao: '',
  agendamentoId: 'v1', obsAgendamento: 'obs', obsAparelho: '', obsServico: '', duracaoMin: 60, ocupacaoMin: 60, ordem: 0, ...extra,
});

test('agendamento: administrador grava os campos novos e a linha "Serviço a definir"', async () => {
  const db = como(ADMIN);
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/servicos/n1`), linhaNova()));
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/servicos/n2`), linhaNova({ tipoServicoId: '', tipoServicoNome: 'Serviço a definir', geraRetorno: false, aparelhoId: null })));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/n3`), linhaNova({ duracaoMin: 5 })));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/n4`), linhaNova({ obsServico: 'x'.repeat(501) })));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/n5`), linhaNova({ campoInventado: 1 })));
});

test('tipos de serviço (Pacote 80): equipamento é texto de 1 a 40 letras; tipo antigo sem o campo continua válido', async () => {
  const db = como(ADMIN);
  const tipo = { nome: 'Teste', geraRetorno: false, retornoPadraoMeses: 0, ativo: true, ordem: 1, duracaoMin: 60 };
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/tiposServico/e1`), { ...tipo, equipamento: 'Geladeira' }));
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/tiposServico/e2`), tipo));
  await assertFails(setDoc(doc(db, `empresas/${E}/tiposServico/e3`), { ...tipo, equipamento: '' }));
  await assertFails(setDoc(doc(db, `empresas/${E}/tiposServico/e4`), { ...tipo, equipamento: 'x'.repeat(41) }));
  await assertFails(setDoc(doc(db, `empresas/${E}/tiposServico/e5`), { ...tipo, equipamento: 123 }));
});

test('tipos de serviço: duração entre 15 e 720 minutos', async () => {
  const db = como(ADMIN);
  const tipo = { nome: 'Teste', geraRetorno: false, retornoPadraoMeses: 0, ativo: true, ordem: 1 };
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/tiposServico/x1`), { ...tipo, duracaoMin: 90 }));
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/tiposServico/x2`), tipo)); // tipos antigos sem duração continuam válidos
  await assertFails(setDoc(doc(db, `empresas/${E}/tiposServico/x3`), { ...tipo, duracaoMin: 10 }));
  await assertFails(setDoc(doc(db, `empresas/${E}/tiposServico/x4`), { ...tipo, duracaoMin: 721 }));
});

test('folgas (Pacote 47): todo membro lê, só o administrador grava; formato validado', async () => {
  const folga = { tecnicoUid: TEC, tipo: 'ferias', de: '2031-04-14', ate: '2031-04-18' };
  const fixa = { tecnicoUid: TEC, tipo: 'fixa', dias: [6, 0], de: '2031-04-01', ate: '', excecoes: [] };
  const adm = como(ADMIN);
  await assertSucceeds(setDoc(doc(adm, `empresas/${E}/folgas/f1`), { ...folga, criadoEm: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(adm, `empresas/${E}/folgas/f2`), { ...fixa, criadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(adm, `empresas/${E}/folgas/f2`), { excecoes: ['2031-04-19'] }));
  await assertSucceeds(setDoc(doc(adm, `empresas/${E}/folgas/eq`), { tecnicoUid: '*', tipo: 'feriado', de: '2031-12-25', ate: '', criadoEm: serverTimestamp() })); // toda a equipe
  await assertFails(setDoc(doc(adm, `empresas/${E}/folgas/f3`), { ...folga, tipo: 'viagem' })); // tipo inválido
  await assertFails(setDoc(doc(adm, `empresas/${E}/folgas/f4`), { ...folga, de: '14/04/2031' })); // data fora do formato
  await assertFails(setDoc(doc(adm, `empresas/${E}/folgas/f5`), { ...fixa, dias: [] })); // fixa sem dia
  await assertFails(setDoc(doc(adm, `empresas/${E}/folgas/f6`), { ...folga, extra: 1 })); // campo desconhecido
  await assertSucceeds(getDoc(doc(como(TEC), `empresas/${E}/folgas/f1`))); // o técnico lê
  await assertFails(setDoc(doc(como(TEC), `empresas/${E}/folgas/f7`), folga)); // o técnico não grava
  await assertFails(deleteDoc(doc(como(TEC), `empresas/${E}/folgas/f1`)));
  await assertFails(getDoc(doc(como(OUTRO), `empresas/${E}/folgas/f1`))); // outra empresa não lê
  await assertSucceeds(deleteDoc(doc(adm, `empresas/${E}/folgas/f1`)));
});

test('compromissos da agenda (Pacote 87): todo membro lê e anota; só o autor ou o administrador edita e apaga', async () => {
  const c = { data: '2031-05-10', hora: '14:00', texto: 'Reunião com fornecedor', repete: '', feitos: [], autorUid: TEC, autorNome: 'Téc' };
  const adm = como(ADMIN); const tec = como(TEC);
  await assertSucceeds(setDoc(doc(tec, `empresas/${E}/compromissos/c1`), { ...c, criadoEm: serverTimestamp() })); // técnico anota
  await assertSucceeds(setDoc(doc(adm, `empresas/${E}/compromissos/c2`), { ...c, autorUid: ADMIN, repete: 'mensal', criadoEm: serverTimestamp() }));
  await assertFails(setDoc(doc(tec, `empresas/${E}/compromissos/c3`), { ...c, autorUid: ADMIN, criadoEm: serverTimestamp() })); // não anota em nome de outro
  await assertFails(setDoc(doc(tec, `empresas/${E}/compromissos/c4`), { ...c, texto: '', criadoEm: serverTimestamp() })); // texto vazio
  await assertFails(setDoc(doc(tec, `empresas/${E}/compromissos/c5`), { ...c, hora: '25:00', criadoEm: serverTimestamp() })); // hora inválida
  await assertFails(setDoc(doc(tec, `empresas/${E}/compromissos/c6`), { ...c, repete: 'semanal', criadoEm: serverTimestamp() })); // só mensal
  await assertFails(setDoc(doc(tec, `empresas/${E}/compromissos/c7`), { ...c, extra: 1, criadoEm: serverTimestamp() })); // campo desconhecido
  await assertSucceeds(getDoc(doc(tec, `empresas/${E}/compromissos/c2`))); // o técnico lê a do administrador
  await assertSucceeds(updateDoc(doc(tec, `empresas/${E}/compromissos/c1`), { feitos: ['2031-05-10'] })); // autor marca feito
  await assertFails(updateDoc(doc(tec, `empresas/${E}/compromissos/c2`), { feitos: ['2031-05-10'] })); // técnico não mexe na do administrador
  await assertFails(deleteDoc(doc(tec, `empresas/${E}/compromissos/c2`)));
  await assertSucceeds(updateDoc(doc(adm, `empresas/${E}/compromissos/c1`), { texto: 'Reunião às 15h' })); // administrador edita a do técnico
  await assertFails(updateDoc(doc(adm, `empresas/${E}/compromissos/c1`), { autorUid: ADMIN })); // autor não muda
  await assertFails(getDoc(doc(como(OUTRO), `empresas/${E}/compromissos/c1`))); // outra empresa não lê
  await assertSucceeds(deleteDoc(doc(tec, `empresas/${E}/compromissos/c1`))); // autor apaga
  await assertSucceeds(deleteDoc(doc(adm, `empresas/${E}/compromissos/c2`)));
});

test('técnico adiciona serviço na própria visita, mas não para outro técnico nem já concluído nem com valor', async () => {
  const db = como(TEC);
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/servicos/t1`), linhaNova({ adicionadoPeloTecnico: true, vistoPeloAdmin: false })));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/tv`), linhaNova({ adicionadoPeloTecnico: true, vistoPeloAdmin: true }))); // técnico não nasce "visto"
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/t0`), linhaNova())); // sem a marca de acrescentado em campo
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/t2`), linhaNova({ tecnicoUid: 'outro-tecnico' })));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/t3`), linhaNova({ status: 'concluido' })));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/t4`), linhaNova({ valorDefinido: true })));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/t5`), linhaNova({ tipoServicoId: '' })));
  await assertFails(setDoc(doc(db, `empresas/${E}/valores/t1`), { valorCentavos: 1, tipoNome: 'x' }));
});

test('técnico só escolhe o tipo ao concluir quando o serviço estava "a definir"', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `empresas/${E}/servicos/def`), linhaNova({ tipoServicoId: '', tipoServicoNome: 'Serviço a definir', geraRetorno: false }));
  });
  const db = como(TEC);
  const conclusao = { status: 'concluido', descricao: 'Feito', pago: false, dataConclusao: serverTimestamp(), aparelhoId: 'a1', aparelhoResumo: 'Split', concluidoPorNome: 'Tec', atualizadoEm: serverTimestamp() };
  // Serviço com tipo definido: trocar o tipo é recusado.
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...conclusao, tipoServicoId: 'outro', tipoServicoNome: 'Outro' }));
  // Serviço "a definir": escolher o tipo ao concluir é aceito.
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/def`), { ...conclusao, tipoServicoId: 't1', tipoServicoNome: 'Limpeza', geraRetorno: true, duracaoMin: 60 }));
});

// =============================================================================
// VALORES, PERMISSÕES DO TÉCNICO E VÁRIOS TÉCNICOS POR SERVIÇO
// =============================================================================
/** Libera (ou não) valores para o técnico `eq1` (cadastro em equipe/eq1). */
async function liberar({ verValores = false, alterarValores = false }) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), `empresas/${E}/equipe/eq1`), { verValores, alterarValores });
  });
}
const conclusao = (extra = {}) => ({ status: 'concluido', descricao: '', pago: false, dataConclusao: serverTimestamp(), concluidoPorNome: 'Tec', atualizadoEm: serverTimestamp(), retornoMeses: 6, dataRetorno: '2027-04-18', retornoSituacao: 'pendente', garantiaAte: '2027-01-18', ...extra });
const valorNovo = (extra = {}) => ({ valorCentavos: 18000, baseCentavos: 15000, extras: [{ descricao: 'Peça', valorCentavos: 5000 }], descontoCentavos: 2000, tipoNome: 'Limpeza', dataConclusao: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra });

test('valores: técnico sem permissão não lê valor nem preço padrão', async () => {
  const db = como(TEC);
  await assertFails(getDoc(doc(db, `empresas/${E}/valores/s-tec`)));
  await assertFails(getDocs(collection(db, `empresas/${E}/precos`)));
  await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), `empresas/${E}/precos/t1`), { valorCentavos: 15000 }); });
  await assertFails(getDoc(doc(db, `empresas/${E}/precos/t1`)));
});

test('valores: "pode ver" lê o valor do próprio serviço e os preços, mas não altera nada', async () => {
  await liberar({ verValores: true });
  await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), `empresas/${E}/precos/t1`), { valorCentavos: 15000 }); });
  const db = como(TEC);
  await assertSucceeds(getDoc(doc(db, `empresas/${E}/valores/s-tec`)));
  await assertFails(getDoc(doc(db, `empresas/${E}/valores/s-outro`))); // serviço de outro técnico
  await assertFails(getDocs(collection(db, `empresas/${E}/valores`))); // nunca a lista
  await assertSucceeds(getDocs(collection(db, `empresas/${E}/precos`)));
  await assertFails(setDoc(doc(db, `empresas/${E}/precos/t1`), { valorCentavos: 1 }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/valores/s-tec`), { valorCentavos: 1 }));
  // Concluir sem valor continua permitido; valorDefinido e valor não.
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), conclusao({ valorDefinido: true })));
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), conclusao()));
});

test('valores: "pode alterar" grava valor + extras ao concluir, uma vez, e só do próprio serviço', async () => {
  await liberar({ alterarValores: true });
  await env.withSecurityRulesDisabled(async (ctx) => { await deleteDoc(doc(ctx.firestore(), `empresas/${E}/valores/s-tec`)); });
  const db = como(TEC);
  // Gravar o valor sem concluir no mesmo lote: recusado.
  await assertFails(setDoc(doc(db, `empresas/${E}/valores/s-tec`), valorNovo()));
  // valorDefinido sem gravar o valor: recusado.
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), conclusao({ valorDefinido: true })));
  // Lote completo: conclui + grava valor.
  const b = writeBatch(db);
  b.update(doc(db, `empresas/${E}/servicos/s-tec`), conclusao({ valorDefinido: true }));
  b.set(doc(db, `empresas/${E}/valores/s-tec`), valorNovo());
  await assertSucceeds(b.commit());
  // Depois de concluído, o técnico não altera mais o valor; o administrador sim.
  await assertFails(updateDoc(doc(db, `empresas/${E}/valores/s-tec`), { valorCentavos: 1 }));
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/valores/s-tec`), valorNovo({ valorCentavos: 17000 })));
  // Valor de serviço de outro técnico: recusado.
  const c = writeBatch(db);
  c.update(doc(db, `empresas/${E}/servicos/s-outro`), conclusao({ valorDefinido: true }));
  c.set(doc(db, `empresas/${E}/valores/s-outro`), valorNovo());
  await assertFails(c.commit());
});

test('valores: formato inválido é recusado (negativo, campo estranho, extras demais)', async () => {
  const db = como(ADMIN);
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/valores/s-tec`), valorNovo()));
  await assertFails(setDoc(doc(db, `empresas/${E}/valores/s-tec`), valorNovo({ valorCentavos: -1 })));
  await assertFails(setDoc(doc(db, `empresas/${E}/valores/s-tec`), valorNovo({ campoInventado: 1 })));
  await assertFails(setDoc(doc(db, `empresas/${E}/valores/s-tec`), valorNovo({ extras: Array.from({ length: 21 }, () => ({ descricao: 'x', valorCentavos: 1 })) })));
  await assertFails(setDoc(doc(db, `empresas/${E}/valores/s-tec`), valorNovo({ descontoCentavos: 'dez' })));
});

test('preços padrão: administrador grava e apaga; valor inválido é recusado; outra empresa não lê', async () => {
  const db = como(ADMIN);
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/precos/t1`), { valorCentavos: 15000, atualizadoEm: serverTimestamp() }));
  await assertFails(setDoc(doc(db, `empresas/${E}/precos/t1`), { valorCentavos: -5 }));
  await assertFails(setDoc(doc(db, `empresas/${E}/precos/t1`), { valorCentavos: 100, outro: 1 }));
  await assertFails(getDoc(doc(como(OUTRO), `empresas/${E}/precos/t1`)));
  await assertSucceeds(deleteDoc(doc(db, `empresas/${E}/precos/t1`)));
});

test('equipe: técnico lê o próprio cadastro (permissões) mas não o de outro e não se libera sozinho', async () => {
  const db = como(TEC);
  await assertSucceeds(getDoc(doc(db, `empresas/${E}/equipe/eq1`)));
  await assertFails(getDoc(doc(db, `empresas/${E}/equipe/eq2`)));
  await assertFails(updateDoc(doc(db, `empresas/${E}/equipe/eq1`), { alterarValores: true }));
  const adm = como(ADMIN);
  await assertSucceeds(updateDoc(doc(adm, `empresas/${E}/equipe/eq1`), { nome: 'Tec', telefone: '5511912345678', status: 'ativo', verValores: true, alterarValores: false }));
  await assertFails(updateDoc(doc(adm, `empresas/${E}/equipe/eq1`), { verValores: 'sim' }));
});

test('vários técnicos: cada um lê, consulta e conclui o serviço; o administrador grava a lista', async () => {
  const lista = { tecnicoUid: 'outro-tecnico', tecnicoNome: 'Outro', tecnicoUids: ['outro-tecnico', TEC], tecnicosNomes: ['Outro', 'Tec'], ocupacaoPorTecnico: { 'outro-tecnico': 60, [TEC]: 60 } };
  const base = { clienteId: 'c1', clienteNome: 'Ana', tipoServicoId: 't1', tipoServicoNome: 'Limpeza', status: 'agendado', dataAgendada: dia(1), pago: false, valorDefinido: false, geraRetorno: true };
  await assertSucceeds(setDoc(doc(como(ADMIN), `empresas/${E}/servicos/multi`), { ...base, ...lista }));
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/servicos/multi2`), { ...base, ...lista, tecnicoUids: Array.from({ length: 21 }, (_, i) => `u${i}`) }));
  const db = como(TEC);
  await assertSucceeds(getDoc(doc(db, `empresas/${E}/servicos/multi`)));
  await assertSucceeds(getDocs(query(collection(db, `empresas/${E}/servicos`), where('tecnicoUids', 'array-contains', TEC))));
  await assertFails(getDocs(query(collection(db, `empresas/${E}/servicos`), where('tecnicoUids', 'array-contains', 'outro-tecnico'))));
  // O segundo técnico conclui; a conclusão vale para o serviço inteiro, mas ele não muda os técnicos.
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/multi`), conclusao({ tecnicoUids: [TEC] })));
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/multi`), conclusao()));
});

test('vários técnicos: técnico só adiciona serviço para si mesmo (lista com ele sozinho)', async () => {
  const db = como(TEC);
  await assertSucceeds(setDoc(doc(db, `empresas/${E}/servicos/m1`), linhaNova({ adicionadoPeloTecnico: true, vistoPeloAdmin: false, tecnicoUids: [TEC], tecnicosNomes: ['Tec'] })));
  await assertFails(setDoc(doc(db, `empresas/${E}/servicos/m2`), linhaNova({ tecnicoUids: [TEC, 'outro-tecnico'], tecnicosNomes: ['Tec', 'Outro'] })));
});

test('cobrança: só o administrador grava Pix, texto e tom; limites e tom inválido são recusados', async () => {
  const admin = como(ADMIN);
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}`), { chavePix: '11999998888', mensagemCobranca: 'Olá {nome}, {valor}', tomCobranca: 'formal' }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { tomCobranca: 'bravo' }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { chavePix: 'x'.repeat(101) }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { mensagemCobranca: 'x'.repeat(601) }));
  await assertFails(updateDoc(doc(como(TEC), `empresas/${E}`), { chavePix: 'meu pix' }));
});

test('cobrança: o administrador anota "cobrado em" no serviço concluído; o técnico não', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), `empresas/${E}/servicos/s-tec`), { status: 'concluido', dataConclusao: dia(0) });
  });
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/servicos/s-tec`), { cobradoEm: serverTimestamp(), atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(TEC), `empresas/${E}/servicos/s-tec`), { cobradoEm: serverTimestamp() }));
});

test('pendente: o técnico devolve o próprio serviço agendado com motivo, e nada além disso', async () => {
  const db = como(TEC);
  const pendente = { status: 'cancelado', pendente: true, motivoPendencia: 'Faltou peça', atualizadoEm: serverTimestamp() };
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-outro`), pendente)); // serviço de outro técnico
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...pendente, clienteNome: 'Hacker' }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...pendente, pendente: false }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...pendente, motivoPendencia: 'x'.repeat(201) }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...pendente, status: 'concluido' }));
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), pendente));
  // Já cancelado: o técnico não mexe de novo (só o administrador reagenda).
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...pendente, motivoPendencia: 'outro' }));
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/servicos/s-tec`), { status: 'agendado', pendente: false, motivoPendencia: '', atualizadoEm: serverTimestamp() }));
});

test('pacote 21: o técnico só MARCA o atraso no próprio serviço agendado', async () => {
  const db = como(TEC);
  const atraso = { atrasoPorTecnico: true, atrasoTecnicoNome: 'Tec', atualizadoEm: serverTimestamp() };
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-outro`), atraso)); // serviço de outro técnico
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, atrasoPorTecnico: false })); // não desmarca
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, status: 'concluido' })); // nada além do atraso
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, atrasoTecnicoNome: 'x'.repeat(121) }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { atrasoPorTecnico: true })); // sem a hora do servidor: não passa
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, atualizadoEm: new Date(2020, 0, 1) })); // hora inventada
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), atraso));
});

test('pacote 3: o administrador marca "reagendado" no serviço (só booleano)', async () => {
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/servicos/s-tec`), { reagendado: true, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), `empresas/${E}/servicos/s-tec`), { reagendado: 'sim', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(TEC), `empresas/${E}/servicos/s-tec`), { reagendado: true }));
});

test('pacote 4: o técnico corrige e exclui só o serviço que ele acrescentou, ainda agendado', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore(); // uma vez só: o emulador não aceita configurar de novo
    await setDoc(doc(f, `empresas/${E}/servicos/doadmin`), linhaNova());
    await setDoc(doc(f, `empresas/${E}/servicos/dele`), linhaNova({ adicionadoPeloTecnico: true, vistoPeloAdmin: false }));
    await setDoc(doc(f, `empresas/${E}/servicos/feito`), linhaNova({ adicionadoPeloTecnico: true, status: 'concluido', dataConclusao: dia(0) }));
  });
  const db = como(TEC);
  const troca = { tipoServicoId: 't2', tipoServicoNome: 'Instalação', geraRetorno: false, atualizadoEm: serverTimestamp() };
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/dele`), troca));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/dele`), { ...troca, dataAgendada: dia(5) })); // só tipo/aparelho
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/doadmin`), troca)); // marcado pelo administrador
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/feito`), troca)); // já concluído
  await assertFails(deleteDoc(doc(db, `empresas/${E}/servicos/doadmin`)));
  await assertFails(deleteDoc(doc(db, `empresas/${E}/servicos/feito`)));
  await assertSucceeds(deleteDoc(doc(db, `empresas/${E}/servicos/dele`)));
});

test('pacote 5: só o administrador marca o serviço incluído como visto', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `empresas/${E}/servicos/inc`), linhaNova({ adicionadoPeloTecnico: true, vistoPeloAdmin: false }));
  });
  await assertFails(updateDoc(doc(como(TEC), `empresas/${E}/servicos/inc`), { vistoPeloAdmin: true }));
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/servicos/inc`), { vistoPeloAdmin: true }));
  await assertFails(updateDoc(doc(como(ADMIN), `empresas/${E}/servicos/inc`), { vistoPeloAdmin: 'sim' }));
});

test('pacote 6: o técnico informa aparelho e serviço só na linha dele que está "a definir"', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore();
    await setDoc(doc(f, `empresas/${E}/servicos/adef`), linhaNova({ tipoServicoId: '', tipoServicoNome: 'Serviço a definir', geraRetorno: false, aparelhoId: null }));
    await setDoc(doc(f, `empresas/${E}/servicos/completa`), linhaNova({ aparelhoId: 'a1', aparelhoResumo: 'Split 12.000 BTUs' })); // já tem aparelho e serviço
    await setDoc(doc(f, `empresas/${E}/servicos/alheia`), linhaNova({ tipoServicoId: '', tipoServicoNome: 'Serviço a definir', aparelhoId: null, tecnicoUid: TEC2, tecnicoUids: [TEC2] }));
  });
  const db = como(TEC);
  const informa = { aparelhoId: 'a1', aparelhoResumo: 'Split 12.000 BTUs', tipoServicoId: 't1', tipoServicoNome: 'Limpeza', geraRetorno: true, adicionadoPeloTecnico: true, vistoPeloAdmin: false, atualizadoEm: serverTimestamp() };
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/adef`), { ...informa, adicionadoPeloTecnico: false })); // tem de ficar marcada
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/adef`), { ...informa, dataAgendada: dia(9) })); // só aparelho e serviço
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/completa`), informa)); // já tem aparelho e serviço
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/alheia`), informa)); // serviço de outro técnico
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/adef`), informa));
});

test('pacote 9: só o administrador grava o horário de funcionamento (mapa com no máximo os 7 dias)', async () => {
  await semear();
  const admin = como(ADMIN);
  const semana = Object.fromEntries(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'].map((d) => [d, { aberto: d !== 'dom', de: '07:00', ate: '18:00' }]));
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}`), { expediente: semana }));
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}`), { expediente: { ...semana, sab: { aberto: true, de: '08:00', ate: '12:00' } } }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { expediente: { ...semana, feriado: { aberto: true, de: '08:00', ate: '12:00' } } }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}`), { expediente: 'sempre aberto' }));
  await assertFails(updateDoc(doc(como(TEC), `empresas/${E}`), { expediente: semana }));
  await assertFails(updateDoc(doc(como(OUTRO), `empresas/${E}`), { expediente: semana }));
});

test('pacote 15: só o administrador grava atraso do técnico e a troca de técnico (campos com tipo certo)', async () => {
  await semear();
  const admin = como(ADMIN);
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}/servicos/s-tec`), { atrasoPorTecnico: true, atrasoTecnicoNome: 'Rafael Costa', atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}/servicos/s-tec`), { atrasoPorTecnico: false, reatribuidoDeNome: 'Rafael Costa', reatribuidoDeUid: TEC, reatribuicaoVista: false, atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(admin, `empresas/${E}/servicos/s-tec`), { reatribuicaoVista: true }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}/servicos/s-tec`), { atrasoPorTecnico: 'sim' }));
  await assertFails(updateDoc(doc(admin, `empresas/${E}/servicos/s-tec`), { reatribuicaoVista: 'sim' }));
  await assertFails(updateDoc(doc(como(TEC), `empresas/${E}/servicos/s-tec`), { atrasoPorTecnico: true }));
  await assertFails(updateDoc(doc(como(OUTRO), `empresas/${E}/servicos/s-tec`), { reatribuicaoVista: true }));
});

// ---------------------------------------------------------------------------------------------------------------
// PACOTE 25: links curtos (coleção linksCurtos)
// ---------------------------------------------------------------------------------------------------------------
const linkHorarios = (extra = {}) => ({ tipo: 'horarios', empresaId: E, consulta: 'e=Frio&w=5511912345678&g=2026-11-21&p=0_bo_3fff', criadoEm: serverTimestamp(), expiraEm: dia(8), ...extra });
const linkPedido = (extra = {}) => ({ tipo: 'pedido', empresaId: E, origem: 'abcdefghij', consulta: 'data=2026-11-25&hora=09:00&pedido=1&nome=Ana', criadoEm: serverTimestamp(), expiraEm: dia(30), ...extra });
async function semearLinkDeHorarios(extra = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'linksCurtos/abcdefghij'), { tipo: 'horarios', empresaId: E, consulta: 'e=Frio', criadoEm: dia(0), expiraEm: dia(8), ...extra });
  });
}

test('pacote 25: só o administrador cria o link de horários, da própria empresa, com validade limitada', async () => {
  await assertSucceeds(setDoc(doc(como(ADMIN), 'linksCurtos/k1k1k1k1k1'), linkHorarios()));
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/k2k2k2k2k2'), linkHorarios()));
  await assertFails(setDoc(doc(como(TEC), 'linksCurtos/k3k3k3k3k3'), linkHorarios()));
  await assertFails(setDoc(doc(como(OUTRO), 'linksCurtos/k4k4k4k4k4'), linkHorarios())); // de outra empresa
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/k5k5k5k5k5'), linkHorarios({ expiraEm: dia(40) })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/k6k6k6k6k6'), linkHorarios({ consulta: 'x'.repeat(3001) })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/k7k7k7k7k7'), linkHorarios({ campoExtra: 1 })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/k8k8k8k8k8'), linkHorarios({ criadoEm: dia(-3) })));
});

test('pacote 25: o link de horários é lido por qualquer pessoa com o código, até vencer; ninguém lista nem altera', async () => {
  await semearLinkDeHorarios();
  await assertSucceeds(getDoc(doc(anonimo(), 'linksCurtos/abcdefghij')));
  await assertFails(getDocs(collection(anonimo(), 'linksCurtos')));
  await assertFails(getDocs(collection(como(ADMIN), 'linksCurtos')));
  await assertFails(updateDoc(doc(como(ADMIN), 'linksCurtos/abcdefghij'), { consulta: 'outro' }));
  await assertFails(deleteDoc(doc(anonimo(), 'linksCurtos/abcdefghij')));
  await assertSucceeds(deleteDoc(doc(como(ADMIN), 'linksCurtos/abcdefghij')));
  await semearLinkDeHorarios({ expiraEm: dia(-1) });
  await assertFails(getDoc(doc(anonimo(), 'linksCurtos/abcdefghij'))); // venceu
});

test('pacote 25: a página do cliente cria o pedido só citando um link de horários da mesma empresa', async () => {
  await semearLinkDeHorarios();
  await assertSucceeds(setDoc(doc(anonimo(), 'linksCurtos/pedido0001'), linkPedido()));
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/pedido0002'), linkPedido({ origem: 'naoexiste1' })));
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/pedido0003'), linkPedido({ empresaId: 'emp2' }))); // empresa diferente da do link
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/pedido0004'), linkPedido({ consulta: 'x'.repeat(1501) })));
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/pedido0005'), linkPedido({ expiraEm: dia(60) })));
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/pedido0006'), linkPedido({ extra: 'x' })));
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/pedido0007'), linkPedido({ origem: 'pedido0001' }))); // origem precisa ser link de horários
});

test('pacote 25: o pedido só é lido (e apagado) pelo administrador da empresa', async () => {
  await semearLinkDeHorarios();
  await setDoc(doc(anonimo(), 'linksCurtos/pedido0001'), linkPedido());
  await assertFails(getDoc(doc(anonimo(), 'linksCurtos/pedido0001')));
  await assertFails(getDoc(doc(como(TEC), 'linksCurtos/pedido0001')));
  await assertFails(getDoc(doc(como(OUTRO), 'linksCurtos/pedido0001')));
  await assertSucceeds(getDoc(doc(como(ADMIN), 'linksCurtos/pedido0001')));
  await assertFails(updateDoc(doc(como(ADMIN), 'linksCurtos/pedido0001'), { consulta: 'x' }));
  await assertSucceeds(deleteDoc(doc(como(ADMIN), 'linksCurtos/pedido0001')));
});

// ---- Pacote 27: iniciar serviço, atraso com motivo e horários na conclusão ----
test('pacote 27: o técnico INICIA só o próprio serviço agendado, gravando apenas a hora de início', async () => {
  const db = como(TEC);
  const inicio = { iniciadoEm: Timestamp.fromMillis(Date.now() - 600000), atualizadoEm: serverTimestamp() };
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-outro`), inicio)); // serviço de outro técnico
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...inicio, status: 'cancelado' })); // nada além do início
  // (status 'concluido' junto com iniciadoEm é a CONCLUSÃO do técnico, que já era permitida e agora aceita a hora de início)
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...inicio, pago: true }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { iniciadoEm: inicio.iniciadoEm })); // sem a hora do servidor
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...inicio, atualizadoEm: new Date(2020, 0, 1) })); // hora inventada
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...inicio, iniciadoEm: Timestamp.fromMillis(Date.now() + 3 * 3600000) })); // início no futuro
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...inicio, iniciadoEm: 'agora' })); // tipo errado
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), inicio));
});

test('pacote 27: "Ainda estou no serviço" grava só o motivo do atraso e quanto tempo falta', async () => {
  const db = como(TEC);
  const atraso = { atrasoMotivo: 'Falta de peça', atrasoDetalhe: 'Capacitor', atrasoFalta: '30', atrasoInformadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() };
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-outro`), atraso)); // serviço de outro técnico
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, status: 'concluido' }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, valorDefinido: true }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, atrasoMotivo: '' })); // motivo é obrigatório
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, atrasoMotivo: 'x'.repeat(61) }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, atrasoDetalhe: 'x'.repeat(301) }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, atrasoFalta: '7' }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...atraso, atrasoInformadoEm: new Date(2020, 0, 1) })); // hora inventada
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), atraso));
});

test('pacote 27: o técnico conclui informando o início e o motivo do atraso (início nunca depois da conclusão)', async () => {
  const db = como(TEC);
  const fim = Timestamp.fromMillis(Date.now() - 60000);
  const base = { ...conclusao(), dataConclusao: fim };
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...base, iniciadoEm: Timestamp.fromMillis(Date.now() + 600000) })); // início depois da conclusão
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...base, iniciadoEm: 'x' }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...base, atrasoMotivo: 'x'.repeat(61) }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...base, atrasoFalta: '30' })); // só o motivo e o detalhe vão na conclusão
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...base, iniciadoEm: Timestamp.fromMillis(Date.now() - 3600000), atrasoMotivo: 'Trânsito', atrasoDetalhe: 'Chuva forte' }));
});

test('pacote 27: o administrador corrige início, conclusão e motivo (tipos certos)', async () => {
  const adm = como(ADMIN);
  const ref = doc(adm, `empresas/${E}/servicos/s-tec`);
  await assertSucceeds(updateDoc(ref, { iniciadoEm: Timestamp.fromMillis(Date.now() - 7200000), atrasoMotivo: 'Falta de peça', atrasoFalta: 'mais', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref, { iniciadoEm: 'ontem', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref, { atrasoFalta: '7', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref, { atrasoMotivo: 'x'.repeat(61), atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref, { campoInventado: 1, atualizadoEm: serverTimestamp() }));
});

// ---- Pacote 29: horário conferido ----
test('pacote 29: o técnico conclui informando se conferiu os horários (só booleano)', async () => {
  const db = como(TEC);
  const base = { ...conclusao(), dataConclusao: Timestamp.fromMillis(Date.now() - 60000), iniciadoEm: Timestamp.fromMillis(Date.now() - 3600000) };
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...base, horariosConferidos: 'sim' }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...base, horariosConferidos: 1 }));
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...base, horariosConferidos: false }));
});

test('pacote 29: o administrador grava horariosConferidos (booleano) ao corrigir horários', async () => {
  const adm = como(ADMIN);
  const ref = doc(adm, `empresas/${E}/servicos/s-tec`);
  await assertFails(updateDoc(ref, { horariosConferidos: 'sim', atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { horariosConferidos: true, atualizadoEm: serverTimestamp() }));
});

// ---- Pacote 30: link curto do mapa ----
const linkMapa = (extra = {}) => ({ tipo: 'mapa', empresaId: E, consulta: 'Rua A, 1, Brasil', criadoEm: serverTimestamp(), expiraEm: dia(30), ...extra });

test('pacote 30: só o administrador cria o link curto do mapa, da própria empresa, com validade limitada', async () => {
  await assertSucceeds(setDoc(doc(como(ADMIN), 'linksCurtos/mapa000001'), linkMapa()));
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/mapa000002'), linkMapa()));
  await assertFails(setDoc(doc(como(TEC), 'linksCurtos/mapa000003'), linkMapa()));
  await assertFails(setDoc(doc(como(OUTRO), 'linksCurtos/mapa000004'), linkMapa())); // de outra empresa
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/mapa000005'), linkMapa({ expiraEm: dia(40) })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/mapa000006'), linkMapa({ consulta: 'x'.repeat(601) })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/mapa000007'), linkMapa({ origem: 'abcdefghij' }))); // campo que não existe no mapa
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/mapa000008'), linkMapa({ criadoEm: dia(-3) })));
});

test('pacote 30: o link curto do mapa é lido por quem tem o código, até vencer; ninguém lista nem altera', async () => {
  await setDoc(doc(como(ADMIN), 'linksCurtos/mapa000001'), linkMapa());
  await assertSucceeds(getDoc(doc(anonimo(), 'linksCurtos/mapa000001')));
  await assertFails(getDocs(collection(anonimo(), 'linksCurtos')));
  await assertFails(updateDoc(doc(como(ADMIN), 'linksCurtos/mapa000001'), { consulta: 'outro' }));
  await assertFails(deleteDoc(doc(anonimo(), 'linksCurtos/mapa000001')));
  await assertSucceeds(deleteDoc(doc(como(ADMIN), 'linksCurtos/mapa000001')));
});

// ---- Pacote 40: link curto da calculadora de BTUs ----
const linkBtu = (extra = {}) => ({ tipo: 'btu', empresaId: E, consulta: 'e=Frio+Certo&w=5581999990000', criadoEm: serverTimestamp(), expiraEm: dia(365), ...extra });

test('pacote 40: administrador e técnico da empresa criam o link da calculadora de BTUs; os demais não', async () => {
  await assertSucceeds(setDoc(doc(como(ADMIN), 'linksCurtos/btu0000001'), linkBtu()));
  await assertSucceeds(setDoc(doc(como(TEC), 'linksCurtos/btu0000002'), linkBtu()));
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/btu0000003'), linkBtu()));
  await assertFails(setDoc(doc(como(OUTRO), 'linksCurtos/btu0000004'), linkBtu())); // de outra empresa
});

test('pacote 40: o link da calculadora tem validade e tamanho limitados e só os campos esperados', async () => {
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/btu0000005'), linkBtu({ expiraEm: dia(400) })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/btu0000006'), linkBtu({ consulta: 'x'.repeat(301) })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/btu0000007'), linkBtu({ origem: 'abcdefghij' })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/btu0000008'), linkBtu({ criadoEm: dia(-3) })));
});

test('pacote 40: o link da calculadora é lido por quem tem o código, até vencer; ninguém lista nem altera', async () => {
  await setDoc(doc(como(ADMIN), 'linksCurtos/btu0000001'), linkBtu());
  await assertSucceeds(getDoc(doc(anonimo(), 'linksCurtos/btu0000001')));
  await assertFails(updateDoc(doc(como(ADMIN), 'linksCurtos/btu0000001'), { consulta: 'outro' }));
  await assertFails(deleteDoc(doc(anonimo(), 'linksCurtos/btu0000001')));
  await assertSucceeds(deleteDoc(doc(como(ADMIN), 'linksCurtos/btu0000001')));
});

// ---- Pacote 50: pedidos de plano (Pix conferido à mão pelo dono do app) ----
const pedidoDoc = (extra = {}) => ({
  empresaId: E, empresaNome: 'Frio', emailAdmin: 'a@b.com', planoId: 'medio', planoNome: 'Médio', valorCentavos: 2490,
  tipo: 'renovacao', codigo: 'MT-7K3Q9X', status: 'aberto', criadoEm: serverTimestamp(), ...extra,
});
async function semearPedido(id = 'p1', extra = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `pedidosPlano/${id}`), pedidoDoc({ criadoEm: dia(-1), ...extra }));
  });
}

test('pacote 50: só o administrador da empresa cria o pedido dela (técnico, outra empresa, dono e anônimo não)', async () => {
  await assertSucceeds(setDoc(doc(como(ADMIN), 'pedidosPlano/p1'), pedidoDoc()));
  await assertFails(setDoc(doc(como(TEC), 'pedidosPlano/p2'), pedidoDoc()));
  await assertFails(setDoc(doc(como(OUTRO), 'pedidosPlano/p3'), pedidoDoc())); // admin de OUTRA empresa
  await assertFails(setDoc(doc(como(DONO), 'pedidosPlano/p4'), pedidoDoc()));
  await assertFails(setDoc(doc(anonimo(), 'pedidosPlano/p5'), pedidoDoc()));
});

test('pacote 50: o pedido só nasce aberto, com plano pago existente, código no formato e valor válido', async () => {
  const falha = (extra, id) => assertFails(setDoc(doc(como(ADMIN), `pedidosPlano/${id}`), pedidoDoc(extra)));
  await falha({ status: 'ativado' }, 'v1');
  await falha({ planoId: 'gratis' }, 'v2');
  await falha({ planoId: 'nao-existe' }, 'v3');
  await falha({ codigo: 'MT-ABC' }, 'v4');
  await falha({ codigo: 'MT-ABCDE0' }, 'v5'); // 0 não faz parte do alfabeto
  await falha({ valorCentavos: -1 }, 'v6');
  await falha({ valorCentavos: 12.5 }, 'v7');
  await falha({ tipo: 'outro' }, 'v8');
  await falha({ extra: 'x' }, 'v9'); // campo que não existe
  await falha({ criadoEm: dia(-5) }, 'v10'); // data precisa ser a do servidor
  await falha({ empresaNome: 'x'.repeat(101) }, 'v11');
});

test('pacote 50: leitura — o administrador lê os pedidos da própria empresa, o dono lê todos, ninguém mais', async () => {
  await semearPedido('p1');
  await assertSucceeds(getDoc(doc(como(ADMIN), 'pedidosPlano/p1')));
  await assertSucceeds(getDocs(query(collection(como(ADMIN), 'pedidosPlano'), where('empresaId', '==', E))));
  await assertSucceeds(getDoc(doc(como(DONO), 'pedidosPlano/p1')));
  await assertSucceeds(getDocs(collection(como(DONO), 'pedidosPlano')));
  await assertFails(getDoc(doc(como(OUTRO), 'pedidosPlano/p1')));
  await assertFails(getDocs(query(collection(como(OUTRO), 'pedidosPlano'), where('empresaId', '==', E))));
  await assertFails(getDoc(doc(como(TEC), 'pedidosPlano/p1')));
  await assertFails(getDoc(doc(anonimo(), 'pedidosPlano/p1')));
  await assertFails(getDocs(collection(como(ADMIN), 'pedidosPlano'))); // sem filtrar pela própria empresa
});

test('pacote 50: o administrador só cancela o pedido aberto da própria empresa', async () => {
  await semearPedido('p1');
  await assertFails(updateDoc(doc(como(ADMIN), 'pedidosPlano/p1'), { status: 'ativado', decididoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), 'pedidosPlano/p1'), { status: 'cancelado', decididoEm: serverTimestamp(), valorCentavos: 1 }));
  await assertFails(updateDoc(doc(como(OUTRO), 'pedidosPlano/p1'), { status: 'cancelado', decididoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(TEC), 'pedidosPlano/p1'), { status: 'cancelado', decididoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(como(ADMIN), 'pedidosPlano/p1'), { status: 'cancelado', decididoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), 'pedidosPlano/p1'), { status: 'cancelado', decididoEm: serverTimestamp() })); // já encerrado
});

test('pacote 50: só o dono confirma ou recusa, uma vez, sem mexer no valor', async () => {
  await semearPedido('p1');
  await semearPedido('p2');
  await assertFails(updateDoc(doc(como(DONO), 'pedidosPlano/p1'), { status: 'ativado', decididoEm: serverTimestamp(), valorCentavos: 1, ativoAte: dia(30) }));
  await assertFails(updateDoc(doc(como(DONO), 'pedidosPlano/p1'), { status: 'cancelado', decididoEm: serverTimestamp() })); // dono não "cancela"
  await assertFails(updateDoc(doc(como(DONO), 'pedidosPlano/p1'), { status: 'recusado', decididoEm: serverTimestamp(), motivo: 'x'.repeat(61) }));
  await assertSucceeds(updateDoc(doc(como(DONO), 'pedidosPlano/p1'), { status: 'ativado', decididoEm: serverTimestamp(), ativoAte: dia(30) }));
  await assertFails(updateDoc(doc(como(DONO), 'pedidosPlano/p1'), { status: 'recusado', decididoEm: serverTimestamp() })); // já ativado
  await assertSucceeds(updateDoc(doc(como(DONO), 'pedidosPlano/p2'), { status: 'recusado', decididoEm: serverTimestamp(), motivo: 'Pix não localizado' }));
});

test('pacote 50: ninguém apaga pedidos', async () => {
  await semearPedido('p1');
  await assertFails(deleteDoc(doc(como(DONO), 'pedidosPlano/p1')));
  await assertFails(deleteDoc(doc(como(ADMIN), 'pedidosPlano/p1')));
});

test('pacote 50: ativar = lote com a empresa e o pedido juntos; repetir o lote falha inteiro (não soma 30 dias de novo)', async () => {
  await semearPedido('p1');
  const ativar = () => {
    const db = como(DONO);
    const lote = writeBatch(db);
    lote.update(doc(db, `empresas/${E}`), { planoId: 'medio', planoAte: dia(40) });
    lote.update(doc(db, 'pedidosPlano/p1'), { status: 'ativado', decididoEm: serverTimestamp(), ativoAte: dia(40) });
    return lote.commit();
  };
  await assertSucceeds(ativar());
  await assertFails(ativar());
});

test('pacote 50: o dono guarda a chave Pix nas regras gerais (até 100 letras)', async () => {
  const regras = (extra) => ({ diasTeste: 7, descontoLancamentoAtivo: false, descontoLancamentoPercentual: 0, ...extra });
  await assertSucceeds(setDoc(doc(como(DONO), 'config/regras'), regras({ chavePix: '12.345.678/0001-90' })));
  await assertFails(setDoc(doc(como(DONO), 'config/regras'), regras({ chavePix: 'x'.repeat(101) })));
  await assertFails(setDoc(doc(como(ADMIN), 'config/regras'), regras({ chavePix: 'abc' })));
});

// ---------------------------------------------------------------------------
// Pacote 52 — Prestadores (Beta): prestadores/{empresaId}
// ---------------------------------------------------------------------------
const perfilDoc = (extra = {}) => ({
  empresaId: E, empresaNome: 'Frio Certo', emailAdmin: 'admin@x.com', nome: 'Frio Certo', servicos: ['Limpeza'], atende: 'Campinas',
  whatsapp: '5519999990000', sobre: '', ativo: true, naRede: true, pausadoPeloDono: false, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
});
async function semearPerfil(extra = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `prestadores/${E}`), perfilDoc({ criadoEm: dia(-1), atualizadoEm: dia(-1), ...extra }));
  });
}

test('pacote 52: só o administrador cria o perfil da PRÓPRIA empresa (id do documento = id da empresa)', async () => {
  await assertSucceeds(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc()));
});
test('pacote 52: técnico, administrador de outra empresa, dono e anônimo não criam', async () => {
  await assertFails(setDoc(doc(como(TEC), `prestadores/${E}`), perfilDoc()));
  await assertFails(setDoc(doc(como(OUTRO), `prestadores/${E}`), perfilDoc()));
  await assertFails(setDoc(doc(como(DONO), `prestadores/${E}`), perfilDoc()));
  await assertFails(setDoc(doc(anonimo(), `prestadores/${E}`), perfilDoc()));
  await assertFails(setDoc(doc(como(ADMIN), 'prestadores/outra-empresa'), perfilDoc({ empresaId: 'outra-empresa' }))); // id que não é o da empresa dele
  await assertFails(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc({ empresaId: 'outra-empresa' })));
});
test('pacote 52: formato do perfil (nome, serviços, WhatsApp, tamanhos, campos extras, nasce na rede e sem pausa do dono)', async () => {
  const falha = (extra, i) => assertFails(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc(extra)));
  await falha({ nome: 'A' });
  await falha({ nome: 'x'.repeat(61) });
  await falha({ servicos: [] });
  await falha({ servicos: Array.from({ length: 11 }, (_, i) => `S${i}`) });
  await falha({ servicos: 'Limpeza' });
  await falha({ atende: '' });
  await falha({ whatsapp: '14/04/2031' }); // formato, não só tamanho
  await falha({ whatsapp: '5519999' });
  await falha({ whatsapp: '(19) 99999-0000' });
  await falha({ sobre: 'x'.repeat(201) });
  await falha({ ativo: 'sim' });
  await falha({ naRede: false });
  await falha({ pausadoPeloDono: true });
  await falha({ extra: 'x' });
  await falha({ criadoEm: dia(-5) });
  await falha({ empresaNome: 'x'.repeat(101) });
});
test('pacote 52: leitura — administrador da empresa e dono; técnico, outra empresa e anônimo não', async () => {
  await semearPerfil();
  await assertSucceeds(getDoc(doc(como(ADMIN), `prestadores/${E}`)));
  await assertSucceeds(getDoc(doc(como(DONO), `prestadores/${E}`)));
  await assertSucceeds(getDocs(collection(como(DONO), 'prestadores')));
  await assertFails(getDoc(doc(como(OUTRO), `prestadores/${E}`)));
  await assertFails(getDoc(doc(como(TEC), `prestadores/${E}`)));
  await assertFails(getDoc(doc(anonimo(), `prestadores/${E}`)));
  await assertFails(getDocs(collection(como(ADMIN), 'prestadores'))); // administrador não lista a rede
});
test('pacote 52: o administrador edita o perfil, pausa, sai e volta da rede; não mexe na pausa do dono nem na identidade', async () => {
  await semearPerfil();
  const ref = () => doc(como(ADMIN), `prestadores/${E}`);
  await assertSucceeds(updateDoc(ref(), { nome: 'Novo nome', sobre: 'Oi', ativo: false, atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref(), { naRede: false, atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref(), { naRede: true, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(), { pausadoPeloDono: true, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(), { empresaId: 'outra', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(), { emailAdmin: 'x@y.com', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(), { whatsapp: 'abc', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(), { servicos: [], atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(), { nome: 'Sem data' })); // atualizadoEm precisa ser a hora do servidor
  await assertFails(updateDoc(doc(como(OUTRO), `prestadores/${E}`), { nome: 'Invasor', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(TEC), `prestadores/${E}`), { nome: 'Invasor', atualizadoEm: serverTimestamp() }));
});
test('pacote 52: o dono só pausa/liga (não edita o perfil) e o administrador não desfaz a pausa', async () => {
  await semearPerfil();
  await assertSucceeds(updateDoc(doc(como(DONO), `prestadores/${E}`), { pausadoPeloDono: true, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(DONO), `prestadores/${E}`), { nome: 'Mudou', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(DONO), `prestadores/${E}`), { pausadoPeloDono: 'sim', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), `prestadores/${E}`), { pausadoPeloDono: false, atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(como(ADMIN), `prestadores/${E}`), { sobre: 'Editar não desfaz a pausa', atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(como(DONO), `prestadores/${E}`), { pausadoPeloDono: false, atualizadoEm: serverTimestamp() }));
});
test('pacote 52: ninguém apaga perfis (sair da rede só marca naRede=false)', async () => {
  await semearPerfil();
  await assertFails(deleteDoc(doc(como(ADMIN), `prestadores/${E}`)));
  await assertFails(deleteDoc(doc(como(DONO), `prestadores/${E}`)));
});

// ---------------------------------------------------------------------------
// Pacote 54 — Oportunidades (Beta): oportunidades/{codigo} e oportunidades/{codigo}/privado/contato
// ---------------------------------------------------------------------------
const COD = 'ABCD2345';
const opDoc = (extra = {}) => ({
  servico: 'Instalação de split', servicos: ['Instalação de split'], tipoAtendimento: 'residencial', aparelhos: 1,
  cidade: 'Campinas', bairro: 'Centro', resumo: 'Split 12000 BTU', valorCentavos: 4000,
  vagas: 1, vagasPreenchidas: 0, expiraEm: dia(1),
  destinatarios: [E], status: 'aberta', criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
});
const contatoDoc = (extra = {}) => ({
  nome: 'Maria', whatsapp: '5519999990000', rua: 'Rua das Flores', numero: '10', complemento: '', referencia: '', observacoes: '',
  consentimento: true, criadoEm: serverTimestamp(), ...extra,
});
async function semearOportunidade(extra = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `oportunidades/${COD}`), opDoc({ criadoEm: dia(-1), atualizadoEm: dia(-1), ...extra }));
    await setDoc(doc(db, `oportunidades/${COD}/privado/contato`), contatoDoc({ criadoEm: dia(-1) }));
  });
}

test('pacote 54: só o dono cria a oportunidade (com código válido e campos corretos)', async () => {
  await assertSucceeds(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc()));
  await assertFails(setDoc(doc(como(ADMIN), `oportunidades/${COD}`), opDoc()));
  await assertFails(setDoc(doc(como(TEC), `oportunidades/${COD}`), opDoc()));
  await assertFails(setDoc(doc(como(DONO), 'oportunidades/abc'), opDoc()), 'código fora do formato');
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc({ valorCentavos: 0 })));
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc({ valorCentavos: 40.5 })));
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc({ destinatarios: [] })));
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc({ status: 'cancelada' })));
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc({ servico: 'x' })));
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc({ resumo: 'x'.repeat(201) })));
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc({ nomeCliente: 'Maria' })), 'dado do cliente não vai aqui');
});

test('pacote 54: só o administrador de uma empresa escolhida lê a oportunidade', async () => {
  await semearOportunidade();
  await assertSucceeds(getDoc(doc(como(DONO), `oportunidades/${COD}`)));
  await assertSucceeds(getDoc(doc(como(ADMIN), `oportunidades/${COD}`)));
  await assertFails(getDoc(doc(como(OUTRO), `oportunidades/${COD}`)), 'admin de empresa não escolhida');
  await assertFails(getDoc(doc(como(TEC), `oportunidades/${COD}`)), 'técnico não lê');
});

test('pacote 54: o prestador lista só as oportunidades enviadas à empresa dele', async () => {
  await semearOportunidade();
  const q = (emp) => query(collection(como(emp === E ? ADMIN : OUTRO), 'oportunidades'), where('destinatarios', 'array-contains', emp));
  const r = await assertSucceeds(getDocs(q(E)));
  assert.equal(r.size, 1);
  assert.equal((await assertSucceeds(getDocs(q('emp2')))).size, 0);
  await assertFails(getDocs(collection(como(ADMIN), 'oportunidades')), 'lista sem filtro não é permitida');
});

test('pacote 54: o dono só cancela; só o dono apaga, e sem pagamento confirmado (Pacote 60)', async () => {
  await semearOportunidade();
  const ref = (u) => doc(como(u), `oportunidades/${COD}`);
  await assertFails(updateDoc(ref(ADMIN), { status: 'cancelada', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(DONO), { valorCentavos: 1, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(DONO), { destinatarios: [E, 'emp2'], atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(DONO), { status: 'paga', atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref(DONO), { status: 'cancelada', atualizadoEm: serverTimestamp() }));
  await assertFails(deleteDoc(ref(ADMIN)), 'prestador não apaga');
  await assertFails(deleteDoc(ref(TEC)), 'técnico não apaga');
  await assertSucceeds(deleteDoc(ref(DONO)), 'o dono apaga o que não rendeu pagamento (Pacote 60)');
});

test('pacote 54: o contato do cliente é só do dono (criar e ler)', async () => {
  await assertSucceeds(setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc()));
  await assertSucceeds(setDoc(doc(como(DONO), `oportunidades/${COD}/privado/contato`), contatoDoc()));
  await assertFails(setDoc(doc(como(ADMIN), `oportunidades/${COD}/privado/contato`), contatoDoc()));
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}/privado/outro`), contatoDoc()));
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}/privado/contato`), contatoDoc({ whatsapp: 'abc' })));
  await assertSucceeds(getDoc(doc(como(DONO), `oportunidades/${COD}/privado/contato`)));
  await assertFails(getDoc(doc(como(ADMIN), `oportunidades/${COD}/privado/contato`)), 'nem o prestador escolhido lê antes de pagar');
  await assertFails(getDoc(doc(como(OUTRO), `oportunidades/${COD}/privado/contato`)));
  await assertFails(updateDoc(doc(como(DONO), `oportunidades/${COD}/privado/contato`), { nome: 'Outro' }));
  await assertFails(deleteDoc(doc(como(ADMIN), `oportunidades/${COD}/privado/contato`)), 'prestador não apaga (o dono apaga só pelo Pacote 60)');
});

// ---------------------------------------------------------------------------
// Pacote 55 — Reservas de oportunidade: oportunidades/{id}/reserva/atual e reservas/{MT-xxxxxx}
// ---------------------------------------------------------------------------
const MT1 = 'MT-AAAAAA';
const MT2 = 'MT-BBBBBB';
const emMin = (m) => Timestamp.fromMillis(Date.now() + m * 60000);
const vagaDoc = (extra = {}) => ({ empresaId: E, codigo: MT1, expiraEm: emMin(10), informado: false, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra });
const reservaDoc = (extra = {}) => ({
  oportunidadeId: COD, empresaId: E, empresaNome: 'Frio', valorCentavos: 4000, status: 'reservada',
  expiraEm: emMin(10), criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
});
// Pacote 57: quem decidiu (confirmar ou devolver) e quando
const decisaoDoDono = (extra = {}) => ({ decididoPor: DONO, decididoPorNome: 'Dono', decididoEm: serverTimestamp(), ...extra });
const vagaRef = (db) => doc(db, `oportunidades/${COD}/reserva/atual`);
const loteReserva = (u, { cod = MT1, empresa = E, vaga = {}, reserva = {}, existente = false } = {}) => {
  const db = como(u); // UMA instância por lote (o Firestore recusa referências de instâncias diferentes)
  const b = writeBatch(db);
  if (existente) b.update(vagaRef(db), { empresaId: empresa, codigo: cod, expiraEm: emMin(10), informado: false, atualizadoEm: serverTimestamp(), ...vaga });
  else b.set(vagaRef(db), vagaDoc({ empresaId: empresa, codigo: cod, ...vaga }));
  b.set(doc(db, `reservas/${cod}`), reservaDoc({ empresaId: empresa, ...reserva }));
  return b.commit();
};
async function semearVaga({ vaga = {}, reserva = {}, cod = MT1, empresa = E } = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `oportunidades/${COD}/reserva/atual`), vagaDoc({ empresaId: empresa, codigo: cod, criadoEm: dia(-1), atualizadoEm: dia(-1), ...vaga }));
    await setDoc(doc(db, `reservas/${cod}`), reservaDoc({ empresaId: empresa, criadoEm: dia(-1), atualizadoEm: dia(-1), ...reserva }));
  });
}

test('pacote 55: o prestador escolhido reserva (vaga + reserva no mesmo lote); outros não', async () => {
  await semearOportunidade({ destinatarios: [E, 'emp2'] });
  await assertSucceeds(loteReserva(ADMIN));
  await env.clearFirestore(); await semear(); await semearOportunidade({ destinatarios: ['emp2'] });
  await assertFails(loteReserva(ADMIN), 'empresa não escolhida');
  await assertFails(loteReserva(TEC), 'técnico não reserva');
});

test('pacote 55: a reserva recusa dados fora do padrão', async () => {
  await semearOportunidade();
  await assertFails(loteReserva(ADMIN, { vaga: { expiraEm: emMin(60) } }), 'prazo maior que o permitido');
  await assertFails(loteReserva(ADMIN, { vaga: { expiraEm: emMin(-1) } }), 'prazo no passado');
  await assertFails(loteReserva(ADMIN, { reserva: { valorCentavos: 1 } }), 'valor diferente da oportunidade');
  await assertFails(loteReserva(ADMIN, { cod: 'MT-123' }), 'código inválido');
  await assertFails(loteReserva(ADMIN, { empresa: 'emp2' }), 'em nome de outra empresa');
  await assertFails(loteReserva(ADMIN, { reserva: { status: 'confirmado' } }), 'nasce reservada');
  await assertFails(loteReserva(ADMIN, { reserva: { extra: 1 } }), 'campo a mais');
});

test('pacote 55: o prazo da reserva segue os minutos definidos pelo dono', async () => {
  await semearOportunidade();
  await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'config/regras'), { diasTeste: 7, descontoLancamentoAtivo: false, descontoLancamentoPercentual: 0, minutosReserva: 30 }); });
  await assertSucceeds(loteReserva(ADMIN, { vaga: { expiraEm: emMin(30) }, reserva: { expiraEm: emMin(30) } }));
});

test('pacote 55: com a reserva valendo, outro prestador não assume; depois de acabar, assume', async () => {
  await semearOportunidade({ destinatarios: [E, 'emp2'] });
  await semearVaga();
  await assertFails(loteReserva(OUTRO, { cod: MT2, empresa: 'emp2', existente: true, reserva: { empresaId: 'emp2' } }), 'reserva ainda vale');
  await env.clearFirestore(); await semear(); await semearOportunidade({ destinatarios: [E, 'emp2'] });
  await semearVaga({ vaga: { expiraEm: Timestamp.fromMillis(Date.now() - 60000) } });
  await assertSucceeds(loteReserva(OUTRO, { cod: MT2, empresa: 'emp2', existente: true }));
});

test('pacote 55: com pagamento informado a vaga fica travada mesmo vencida', async () => {
  await semearOportunidade({ destinatarios: [E, 'emp2'] });
  await semearVaga({ vaga: { expiraEm: Timestamp.fromMillis(Date.now() - 60000), informado: true } });
  await assertFails(loteReserva(OUTRO, { cod: MT2, empresa: 'emp2', existente: true }));
});

test('pacote 55: "já paguei" é só de quem tem a reserva e só uma vez', async () => {
  await semearOportunidade({ destinatarios: [E, 'emp2'] });
  await semearVaga();
  const lote = (u) => { const db = como(u); const b = writeBatch(db); b.update(doc(db, `reservas/${MT1}`), { status: 'informado', informadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() }); b.update(vagaRef(db), { informado: true, atualizadoEm: serverTimestamp() }); return b.commit(); };
  await assertFails(lote(OUTRO));
  await assertSucceeds(lote(ADMIN));
  await assertFails(updateDoc(doc(como(ADMIN), `reservas/${MT1}`), { status: 'confirmado', atualizadoEm: serverTimestamp() }), 'prestador não se confirma');
  await assertFails(updateDoc(doc(como(ADMIN), `reservas/${MT1}`), { status: 'informado', informadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() }), 'já informado');
});

test('pacote 55: o dono confirma e só então o prestador lê o contato do cliente', async () => {
  await semearOportunidade({ destinatarios: [E, 'emp2'] });
  await semearVaga({ vaga: { informado: true }, reserva: { status: 'informado' } });
  const contato = (u) => getDoc(doc(como(u), `oportunidades/${COD}/privado/contato`));
  await assertFails(contato(ADMIN), 'antes da confirmação');
  const db = como(DONO);
  const b = writeBatch(db);
  b.update(doc(db, `reservas/${MT1}`), { status: 'confirmado', atualizadoEm: serverTimestamp(), ...decisaoDoDono() });
  b.update(vagaRef(db), { empresaId: E, codigo: MT1, informado: true, atualizadoEm: serverTimestamp() });
  await assertSucceeds(b.commit());
  await assertSucceeds(contato(ADMIN));
  await assertFails(contato(OUTRO), 'outro prestador continua sem ver');
  await assertFails(contato(TEC));
  await assertSucceeds(contato(DONO));
});

test('pacote 55: o dono devolve e a vaga fica livre; só o dono apaga a devolvida (Pacote 60)', async () => {
  await semearOportunidade({ destinatarios: [E, 'emp2'] });
  await semearVaga({ vaga: { informado: true }, reserva: { status: 'informado' } });
  const db = como(DONO);
  const b = writeBatch(db);
  b.update(doc(db, `reservas/${MT1}`), { status: 'devolvido', atualizadoEm: serverTimestamp(), ...decisaoDoDono() });
  b.update(vagaRef(db), { informado: false, expiraEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
  await assertSucceeds(b.commit());
  await assertFails(getDoc(doc(como(ADMIN), `oportunidades/${COD}/privado/contato`)));
  await assertFails(updateDoc(doc(como(DONO), `reservas/${MT1}`), { status: 'confirmado', atualizadoEm: serverTimestamp() }), 'devolvida não volta');
  await assertFails(deleteDoc(doc(como(ADMIN), `reservas/${MT1}`)), 'prestador não apaga');
  await assertSucceeds(deleteDoc(doc(como(DONO), `reservas/${MT1}`)));
  await assertFails(deleteDoc(vagaRef(como(ADMIN))), 'prestador não apaga a vaga');
  await assertSucceeds(deleteDoc(vagaRef(como(DONO))), 'o dono apaga a vaga de oportunidade sem pagamento (Pacote 60)');
});

test('pacote 55: cada empresa lê só as próprias reservas; o dono lê todas', async () => {
  await semearOportunidade({ destinatarios: [E, 'emp2'] });
  await semearVaga();
  await assertSucceeds(getDoc(doc(como(ADMIN), `reservas/${MT1}`)));
  await assertFails(getDoc(doc(como(OUTRO), `reservas/${MT1}`)));
  await assertSucceeds(getDoc(doc(como(DONO), `reservas/${MT1}`)));
  const q = (u, emp) => getDocs(query(collection(como(u), 'reservas'), where('empresaId', '==', emp), where('oportunidadeId', '==', COD)));
  assert.equal((await assertSucceeds(q(ADMIN, E))).size, 1);
  await assertSucceeds(getDocs(query(collection(como(DONO), 'reservas'), where('status', '==', 'informado'))));
  await assertSucceeds(getDoc(vagaRef(como(OUTRO))), 'destinatário vê quem está com a vaga');
  await assertFails(getDoc(vagaRef(como(TEC))));
});

test('pacote 55: o dono altera os minutos de reserva nas regras gerais (1 a 60)', async () => {
  const base = { diasTeste: 7, descontoLancamentoAtivo: false, descontoLancamentoPercentual: 0, atualizadoEm: serverTimestamp() };
  await assertSucceeds(setDoc(doc(como(DONO), 'config/regras'), { ...base, minutosReserva: 15 }));
  await assertFails(setDoc(doc(como(DONO), 'config/regras'), { ...base, minutosReserva: 0 }));
  await assertFails(setDoc(doc(como(DONO), 'config/regras'), { ...base, minutosReserva: 61 }));
  await assertFails(setDoc(doc(como(ADMIN), 'config/regras'), { ...base, minutosReserva: 15 }));
});

// ---------------------------------------------------------------------------
// Pacote 57 — Oportunidade completa: vagas, prazo, endereço do cliente, liberados, envios, Pix completo
// ---------------------------------------------------------------------------
const criarOp = (extra = {}) => setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc(extra));
const criarContato = (extra = {}) => setDoc(doc(como(DONO), `oportunidades/${COD}/privado/contato`), contatoDoc(extra));

test('pacote 57: a oportunidade exige serviços, tipo, aparelhos, vagas (1 a 5) e prazo', async () => {
  await semear();
  await assertSucceeds(criarOp());
  await semear();
  await assertSucceeds(criarOp({ vagas: 5, aparelhos: 20, tipoAtendimento: 'industrial', servicos: ['A', 'B'], servico: 'A + B' }));
  for (const [extra, motivo] of [
    [{ servicos: [] }, 'sem serviço'],
    [{ servicos: ['a', 'b', 'c', 'd', 'e', 'f'] }, 'mais de 5 serviços'],
    [{ tipoAtendimento: 'x' }, 'tipo inválido'],
    [{ tipoAtendimento: 'urgente' }, 'urgente deixou de existir (Pacote 59)'],
    [{ aparelhos: 0 }, 'zero aparelhos'],
    [{ aparelhos: 21 }, 'aparelhos demais'],
    [{ vagas: 0 }, 'zero vagas'],
    [{ vagas: 6 }, 'vagas demais'],
    [{ vagasPreenchidas: 1 }, 'já nasce com vaga preenchida'],
    [{ expiraEm: dia(-1) }, 'prazo no passado'],
    [{ expiraEm: dia(40) }, 'prazo longo demais'],
    [{ expiraEm: 'amanhã' }, 'prazo que não é data'],
  ]) {
    await semear();
    await assertFails(criarOp(extra), motivo);
  }
  await semear();
  const { vagas, ...semVagas } = opDoc();
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}`), semVagas), 'sem o campo vagas');
});

test('pacote 57: o contato do cliente exige endereço e a autorização (consentimento)', async () => {
  await semear();
  await assertSucceeds(criarOp());
  await assertSucceeds(criarContato({ complemento: 'Apto 1', referencia: 'Perto do mercado', observacoes: 'Portaria até 17h' }));
  for (const [extra, motivo] of [
    [{ consentimento: false }, 'sem autorização do cliente'],
    [{ rua: '' }, 'sem rua'],
    [{ numero: '' }, 'sem número'],
    [{ observacoes: 'x'.repeat(201) }, 'observação longa'],
    [{ extra: 1 }, 'campo a mais'],
  ]) {
    await semear();
    await assertSucceeds(criarOp());
    await assertFails(criarContato(extra), motivo);
  }
  await semear();
  await assertSucceeds(criarOp());
  const { consentimento, ...semConsentimento } = contatoDoc();
  await assertFails(setDoc(doc(como(DONO), `oportunidades/${COD}/privado/contato`), semConsentimento), 'campo de autorização ausente');
});

test('pacote 57: com mais de uma vaga todos reservam sem trava; com 1 vaga a trava continua', async () => {
  await semearOportunidade({ vagas: 2, destinatarios: [E, 'emp2'] });
  const sozinha = (u, cod, empresa) => setDoc(doc(como(u), `reservas/${cod}`), reservaDoc({ empresaId: empresa }));
  await assertSucceeds(sozinha(ADMIN, MT1, E));
  await assertSucceeds(sozinha(OUTRO, MT2, 'emp2'));
  await assertFails(sozinha(TEC, 'MT-CCCCCC', E), 'técnico não reserva');
  await semearOportunidade({ vagas: 1 });
  await assertFails(sozinha(ADMIN, MT1, E), 'com 1 vaga precisa travar a vaga no mesmo lote');
});

test('pacote 57: o dono confirma e conta a vaga; liberados dá acesso ao contato (qualquer número de vagas)', async () => {
  await semearOportunidade({ vagas: 2, destinatarios: [E, 'emp2'] });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `reservas/${MT1}`), reservaDoc({ status: 'informado', criadoEm: dia(-1), atualizadoEm: dia(-1) }));
  });
  const contato = (u) => getDoc(doc(como(u), `oportunidades/${COD}/privado/contato`));
  await assertFails(contato(ADMIN), 'antes da confirmação');
  // confirmação sem registrar quem decidiu é recusada
  const sem = como(DONO);
  await assertFails(updateDoc(doc(sem, `reservas/${MT1}`), { status: 'confirmado', atualizadoEm: serverTimestamp() }), 'sem quem decidiu');
  await assertFails(updateDoc(doc(sem, `reservas/${MT1}`), { status: 'confirmado', atualizadoEm: serverTimestamp(), ...decisaoDoDono({ decididoPor: 'outro-uid' }) }), 'decidiu em nome de outro');
  const db = como(DONO);
  const b = writeBatch(db);
  b.update(doc(db, `reservas/${MT1}`), { status: 'confirmado', atualizadoEm: serverTimestamp(), ...decisaoDoDono() });
  b.set(doc(db, `oportunidades/${COD}/liberados/${E}`), { codigo: MT1, criadoEm: serverTimestamp() });
  b.update(doc(db, `oportunidades/${COD}`), { vagasPreenchidas: 1, atualizadoEm: serverTimestamp() });
  await assertSucceeds(b.commit());
  await assertSucceeds(contato(ADMIN));
  await assertFails(contato(OUTRO), 'quem não pagou continua sem ver');
  await assertSucceeds(getDoc(doc(como(ADMIN), `oportunidades/${COD}/liberados/${E}`)));
  await assertFails(getDoc(doc(como(OUTRO), `oportunidades/${COD}/liberados/${E}`)));
  await assertFails(setDoc(doc(como(ADMIN), `oportunidades/${COD}/liberados/${E}`), { codigo: MT1, criadoEm: serverTimestamp() }), 'prestador não se libera');
  await assertFails(setDoc(doc(como(OUTRO), `oportunidades/${COD}/liberados/emp2`), { codigo: MT2, criadoEm: serverTimestamp() }), 'nem o outro');
  await assertFails(deleteDoc(doc(como(DONO), `oportunidades/${COD}/liberados/${E}`)), 'ninguém apaga');
});

test('pacote 57: o contador de vagas só sobe até o limite e só o dono mexe', async () => {
  await semearOportunidade({ vagas: 2 });
  const ref = (u) => doc(como(u), `oportunidades/${COD}`);
  await assertSucceeds(updateDoc(ref(DONO), { vagasPreenchidas: 1, atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref(DONO), { vagasPreenchidas: 2, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(DONO), { vagasPreenchidas: 3, atualizadoEm: serverTimestamp() }), 'mais que as vagas');
  await assertFails(updateDoc(ref(DONO), { vagasPreenchidas: -1, atualizadoEm: serverTimestamp() }), 'negativo');
  await assertFails(updateDoc(ref(DONO), { vagas: 5, atualizadoEm: serverTimestamp() }), 'vagas não mudam depois');
  await assertFails(updateDoc(ref(ADMIN), { vagasPreenchidas: 0, atualizadoEm: serverTimestamp() }), 'prestador não mexe');
});

test('pacote 57: sem vagas livres ou depois do prazo ninguém reserva', async () => {
  const reservar = (u) => setDoc(doc(como(u), `reservas/${MT1}`), reservaDoc());
  await semearOportunidade({ vagas: 2, vagasPreenchidas: 2 });
  await assertFails(reservar(ADMIN), 'vagas preenchidas');
  await semearOportunidade({ vagas: 2, expiraEm: dia(-1) });
  await assertFails(reservar(ADMIN), 'prazo vencido');
  await semearOportunidade({ vagas: 2, expiraEm: dia(1) });
  await assertSucceeds(reservar(ADMIN));
});

test('pacote 57: o acompanhamento do envio das mensagens é só do dono', async () => {
  await semearOportunidade();
  const envio = (u, extra = {}) => setDoc(doc(como(u), `oportunidades/${COD}/envios/${E}`), { primeira: 'preparada', segunda: 'nenhuma', atualizadoEm: serverTimestamp(), ...extra });
  await assertSucceeds(envio(DONO));
  await assertSucceeds(envio(DONO, { primeira: 'enviada' }));
  await assertSucceeds(envio(DONO, { contato: 'preparada' }));
  await assertSucceeds(envio(DONO, { contato: 'enviada' }));
  await assertFails(envio(DONO, { contato: 'talvez' }), 'estado do cartão inválido');
  await assertFails(envio(ADMIN, { contato: 'enviada' }), 'prestador não grava o cartão');
  await assertFails(envio(DONO, { primeira: 'talvez' }), 'estado inválido');
  await assertFails(envio(DONO, { extra: 1 }), 'campo a mais');
  await assertFails(envio(ADMIN), 'prestador não grava');
  await assertFails(getDoc(doc(como(ADMIN), `oportunidades/${COD}/envios/${E}`)), 'prestador não lê');
  await assertSucceeds(getDoc(doc(como(DONO), `oportunidades/${COD}/envios/${E}`)));
  await assertFails(deleteDoc(doc(como(ADMIN), `oportunidades/${COD}/envios/${E}`)), 'prestador não apaga');
});

test('pacote 57: o dono grava o Pix completo e a taxa padrão (com limites)', async () => {
  const base = { diasTeste: 7, descontoLancamentoAtivo: false, descontoLancamentoPercentual: 0, atualizadoEm: serverTimestamp() };
  const pix = { chavePix: 'a@b.com', tipoChavePix: 'email', titularPix: 'O Esquimó', instituicaoPix: 'Inter', taxaPadraoCentavos: 4000 };
  await assertSucceeds(setDoc(doc(como(DONO), 'config/regras'), { ...base, ...pix }));
  await assertSucceeds(setDoc(doc(como(DONO), 'config/regras'), { ...base, ...pix, tipoChavePix: '' }));
  await assertFails(setDoc(doc(como(DONO), 'config/regras'), { ...base, ...pix, tipoChavePix: 'telepatia' }), 'tipo inválido');
  await assertFails(setDoc(doc(como(DONO), 'config/regras'), { ...base, ...pix, titularPix: 'x'.repeat(101) }), 'titular longo');
  await assertFails(setDoc(doc(como(DONO), 'config/regras'), { ...base, ...pix, taxaPadraoCentavos: -1 }), 'taxa negativa');
  await assertFails(setDoc(doc(como(DONO), 'config/regras'), { ...base, ...pix, taxaPadraoCentavos: 40.5 }), 'taxa fracionada');
  await assertFails(setDoc(doc(como(ADMIN), 'config/regras'), { ...base, ...pix }), 'só o dono grava');
});

// ---------------------------------------------------------------------------
// Pacote 59 — área de atuação, "todos os serviços" e prestador cadastrado pelo dono (sem login)
// ---------------------------------------------------------------------------
const EXT = 'ext-abcd23456789';
const externoDoc = (extra = {}) => ({
  empresaId: EXT, empresaNome: 'Gelo Norte', emailAdmin: '', nome: 'Gelo Norte', servicos: ['Limpeza'], todosServicos: false, areas: ['residencial', 'comercial'],
  atende: 'Recife', whatsapp: '5581999990000', sobre: '', ativo: true, naRede: true, pausadoPeloDono: false, externo: true,
  criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
});
async function semearExterno(extra = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `prestadores/${EXT}`), externoDoc({ criadoEm: dia(-1), atualizadoEm: dia(-1), ...extra }));
  });
}

test('pacote 59: o perfil aceita "todos os serviços" e as áreas de atuação, e recusa valores inválidos', async () => {
  await semear();
  await assertSucceeds(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc({ servicos: [], todosServicos: true, areas: ['industrial'] })));
  for (const [extra, motivo] of [
    [{ servicos: [] }, 'sem serviço e sem "todos"'],
    [{ todosServicos: 'sim' }, 'todosServicos que não é verdadeiro/falso'],
    [{ areas: [] }, 'nenhuma área'],
    [{ areas: ['rural'] }, 'área que não existe'],
    [{ areas: 'residencial' }, 'área que não é lista'],
    [{ areas: ['residencial', 'comercial', 'industrial', 'residencial'] }, 'áreas demais'],
  ]) {
    await semear();
    await assertFails(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc(extra)), motivo);
  }
  await semear();
  await assertSucceeds(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc())); // cadastro sem os campos novos continua valendo
});

test('pacote 59: o administrador edita área e "todos os serviços" do próprio perfil', async () => {
  await semear(); await semearPerfil();
  await assertSucceeds(updateDoc(doc(como(ADMIN), `prestadores/${E}`), { todosServicos: true, areas: ['comercial', 'industrial'], atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), `prestadores/${E}`), { areas: [], atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), `prestadores/${E}`), { externo: true, atualizadoEm: serverTimestamp() }), 'não vira "sem login" sozinho');
});

test('pacote 59: só o dono cria o prestador sem login (id "ext-…") e ele não tem e-mail nem empresa', async () => {
  await semear();
  await assertSucceeds(setDoc(doc(como(DONO), `prestadores/${EXT}`), externoDoc()));
  await semear();
  await assertSucceeds(setDoc(doc(como(DONO), `prestadores/${EXT}`), externoDoc({ servicos: [], todosServicos: true, areas: ['industrial'] })));
  for (const [extra, id, motivo] of [
    [{}, 'sem-prefixo-123', 'id que não começa com ext-'],
    [{}, 'ext-curto', 'id curto demais'],
    [{ empresaId: 'ext-zzzzzzzzzzzz' }, EXT, 'empresaId diferente do id'],
    [{ externo: false }, EXT, 'externo falso'],
    [{ emailAdmin: 'a@b.com' }, EXT, 'e-mail de administrador'],
    [{ empresaNome: 'Outro nome' }, EXT, 'nome da empresa diferente do nome'],
    [{ naRede: false }, EXT, 'já nasce fora da rede'],
    [{ pausadoPeloDono: true }, EXT, 'já nasce pausado'],
    [{ areas: [] }, EXT, 'sem área'],
    [{ servicos: [], todosServicos: false }, EXT, 'sem serviço'],
  ]) {
    await semear();
    await assertFails(setDoc(doc(como(DONO), `prestadores/${id}`), externoDoc({ ...extra, ...(id === EXT ? {} : { empresaId: id }) })), motivo);
  }
  await semear();
  await assertFails(setDoc(doc(como(ADMIN), `prestadores/${EXT}`), externoDoc()), 'administrador não cria prestador sem login');
  await assertFails(setDoc(doc(como(OUTRO), `prestadores/${EXT}`), externoDoc()));
  await assertFails(setDoc(doc(anonimo(), `prestadores/${EXT}`), externoDoc()));
  await assertFails(setDoc(doc(como(DONO), `prestadores/${EXT}`), { ...externoDoc(), extra: 1 }), 'campo a mais');
});

test('pacote 59: o dono edita e pausa o prestador sem login; ninguém mais mexe', async () => {
  await semear(); await semearExterno();
  const ref = (u) => doc(como(u), `prestadores/${EXT}`);
  await assertSucceeds(updateDoc(ref(DONO), { nome: 'Gelo Norte 2', empresaNome: 'Gelo Norte 2', areas: ['industrial'], todosServicos: true, servicos: [], atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(DONO), { nome: 'Outro', atualizadoEm: serverTimestamp() }), 'nome sem acompanhar empresaNome');
  await assertFails(updateDoc(ref(DONO), { areas: [], atualizadoEm: serverTimestamp() }), 'sem área');
  await assertFails(updateDoc(ref(DONO), { externo: false, atualizadoEm: serverTimestamp() }), 'não deixa de ser sem login');
  await assertFails(updateDoc(ref(DONO), { emailAdmin: 'a@b.com', atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref(DONO), { pausadoPeloDono: true, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(ADMIN), { nome: 'Invasor', empresaNome: 'Invasor', atualizadoEm: serverTimestamp() }));
  await assertFails(deleteDoc(ref(ADMIN)), 'o prestador sem login não é apagado por quem não é o dono (o dono pode, desde o Pacote 67: teste próprio abaixo)');
  await assertSucceeds(getDoc(ref(DONO)));
  await assertFails(getDoc(ref(ADMIN)), 'outro administrador não lê');
});

test('pacote 59: o dono registra o pagamento de prestador sem login (reserva já confirmada); o prestador com login não pode', async () => {
  const reservaExterna = (extra = {}) => reservaDoc({ empresaId: EXT, empresaNome: 'Gelo Norte', status: 'confirmado', externo: true, expiraEm: undefined, ...decisaoDoDono(), ...extra });
  const limpa = (d) => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
  const registrar = (u, extra = {}) => setDoc(doc(como(u), `reservas/${MT1}`), limpa(reservaExterna(extra)));
  await semear(); await semearExterno(); await semearOportunidade({ destinatarios: [EXT] });
  await assertSucceeds(registrar(DONO));
  for (const [extra, motivo] of [
    [{ status: 'informado' }, 'só nasce confirmada'],
    [{ status: 'reservada' }, 'só nasce confirmada'],
    [{ externo: false }, 'precisa ser externo'],
    [{ valorCentavos: 1 }, 'valor diferente do da oportunidade'],
    [{ empresaId: 'ext-zzzzzzzzzzzz' }, 'prestador sem login que não existe'],
    [{ decididoPor: 'outro-uid' }, 'decidiu em nome de outro'],
    [{ oportunidadeId: 'ZZZZ2345' }, 'oportunidade que não existe'],
    [{ extra: 1 }, 'campo a mais'],
  ]) {
    await semear(); await semearExterno(); await semearOportunidade({ destinatarios: [EXT] });
    await assertFails(registrar(DONO, extra), motivo);
  }
  await semear(); await semearExterno(); await semearOportunidade({ destinatarios: [E] });
  await assertFails(registrar(DONO), 'prestador sem login que não foi escolhido na oportunidade');
  await semear(); await semearExterno(); await semearOportunidade({ destinatarios: [EXT], status: 'cancelada' });
  await assertFails(registrar(DONO), 'oportunidade cancelada');
  await semear(); await semearExterno(); await semearOportunidade({ destinatarios: [EXT], vagasPreenchidas: 1 });
  await assertFails(registrar(DONO), 'sem vaga');
  await semear(); await semearExterno(); await semearOportunidade({ destinatarios: [EXT] });
  await assertFails(registrar(ADMIN), 'administrador não registra pagamento');
  await semear(); await semearOportunidade({ destinatarios: [E] });
  await assertFails(setDoc(doc(como(DONO), `reservas/${MT1}`), limpa(reservaExterna({ empresaId: E }))), 'empresa com login não é "sem login"');
});

// ---------------------------------------------------------------------------
// Pacote 60 — Excluir (sem pagamento confirmado) e Arquivar (com pagamento confirmado)
// ---------------------------------------------------------------------------
test('pacote 60: o dono exclui a oportunidade sem pagamento confirmado, com tudo o que é dela, num lote só', async () => {
  await semear(); await semearOportunidade({ destinatarios: [E] });
  await semearVaga({ vaga: { informado: false }, reserva: { status: 'reservada' } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `oportunidades/${COD}/envios/${E}`), { primeira: 'enviada', segunda: 'nenhuma', contato: 'nenhuma', atualizadoEm: dia(-1) });
  });
  const lote = (u) => {
    const db = como(u); const b = writeBatch(db);
    b.delete(doc(db, `reservas/${MT1}`));
    b.delete(doc(db, `oportunidades/${COD}/envios/${E}`));
    b.delete(doc(db, `oportunidades/${COD}/reserva/atual`));
    b.delete(doc(db, `oportunidades/${COD}/privado/contato`));
    b.delete(doc(db, `oportunidades/${COD}`));
    return b.commit();
  };
  await assertFails(lote(ADMIN), 'prestador não exclui');
  await assertFails(lote(TEC), 'técnico não exclui');
  await assertSucceeds(lote(DONO));
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    assert.equal((await getDoc(doc(db, `oportunidades/${COD}`))).exists(), false);
    assert.equal((await getDoc(doc(db, `reservas/${MT1}`))).exists(), false);
  });
});

// Pacote 67: apagar item solto de uma oportunidade paga continua proibido; só vale junto com o registro no Histórico (testes abaixo)
test('pacote 60: com pagamento confirmado nada é excluído sem o registro no Histórico', async () => {
  await semear(); await semearOportunidade({ destinatarios: [E], vagasPreenchidas: 1 });
  await semearVaga({ reserva: { status: 'confirmado', decididoPor: DONO, decididoPorNome: 'Dono', decididoEm: dia(-1) } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `oportunidades/${COD}/liberados/${E}`), { codigo: MT1, criadoEm: dia(-1) });
  });
  await assertFails(deleteDoc(doc(como(DONO), `oportunidades/${COD}`)));
  await assertFails(deleteDoc(doc(como(DONO), `oportunidades/${COD}/privado/contato`)));
  await assertFails(deleteDoc(doc(como(DONO), `oportunidades/${COD}/liberados/${E}`)));
  await assertFails(deleteDoc(doc(como(DONO), `oportunidades/${COD}/reserva/atual`)));
  await assertFails(deleteDoc(doc(como(DONO), `reservas/${MT1}`)), 'a reserva confirmada fica como registro');
});

test('pacote 60: o dono arquiva e desarquiva; só muda o aviso "arquivada"', async () => {
  await semear(); await semearOportunidade({ destinatarios: [E], vagasPreenchidas: 1 });
  const ref = (u) => doc(como(u), `oportunidades/${COD}`);
  await assertSucceeds(updateDoc(ref(DONO), { arquivada: true, atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref(DONO), { arquivada: false, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(ref(ADMIN), { arquivada: true, atualizadoEm: serverTimestamp() }), 'prestador não arquiva');
  await assertFails(updateDoc(ref(DONO), { arquivada: 'sim', atualizadoEm: serverTimestamp() }), 'tem que ser verdadeiro/falso');
  await assertFails(updateDoc(ref(DONO), { arquivada: true, valorCentavos: 1, atualizadoEm: serverTimestamp() }), 'não aproveita para mudar o valor');
  await assertFails(updateDoc(ref(DONO), { arquivada: true }), 'sem atualizadoEm');
});

// ---------------------------------------------------------------------------
// Pacote 61 — "Outros serviços" (geladeira, chopeira e os que a pessoa digita)
// ---------------------------------------------------------------------------
test('pacote 61: o perfil aceita "outros serviços" (sozinhos ou junto com ar condicionado) e recusa lista inválida', async () => {
  await env.clearFirestore(); await semear();
  await assertSucceeds(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc({ servicos: [], todosServicos: false, outros: ['Geladeira / freezer', 'bebedouro'] })), 'só outros serviços já vale como serviço');
  await env.clearFirestore(); await semear();
  await assertSucceeds(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc({ servicos: ['Limpeza de ar condicionado'], outros: ['Chopeira / câmara fria / balcão'] })));
  await env.clearFirestore(); await semear();
  await assertSucceeds(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc()), 'cadastro sem o campo continua valendo');
  await env.clearFirestore(); await semear();
  await assertFails(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc({ servicos: [], outros: [] })), 'sem nenhum serviço');
  await env.clearFirestore(); await semear();
  await assertFails(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc({ outros: 'geladeira' })), 'tem que ser lista');
  await env.clearFirestore(); await semear();
  await assertFails(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc({ outros: Array.from({ length: 11 }, (_, i) => `x${i}`) })), 'lista grande demais');
});

test('pacote 61: o administrador e o dono (prestador sem login) editam "outros serviços"; outro dado não passa', async () => {
  await semearPerfil();
  await assertSucceeds(updateDoc(doc(como(ADMIN), `prestadores/${E}`), { outros: ['Geladeira / freezer'], atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(OUTRO), `prestadores/${E}`), { outros: ['Geladeira / freezer'], atualizadoEm: serverTimestamp() }), 'outra empresa não edita');
  await semearExterno();
  await assertSucceeds(updateDoc(doc(como(DONO), `prestadores/${EXT}`), { outros: ['Chopeira / câmara fria / balcão'], atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(DONO), `prestadores/${EXT}`), { outros: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'], atualizadoEm: serverTimestamp() }), 'lista grande demais');
  await assertSucceeds(setDoc(doc(como(DONO), `prestadores/ext-bbbbbbbbbbbb`), externoDoc({ empresaId: 'ext-bbbbbbbbbbbb', servicos: [], outros: ['Geladeira / freezer'] })), 'o dono cadastra prestador só de geladeira');
});

// ---------------------------------------------------------------------------
// Pacote 62 — equipamento e acesso da oportunidade
// ---------------------------------------------------------------------------
test('pacote 62: o dono cria oportunidade com equipamento e acesso; valores inválidos e outros perfis não passam', async () => {
  const c = (extra) => setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc(extra));
  await assertSucceeds(c({ equipamento: 'Geladeira', acesso: 'dificil' }));
  await env.clearFirestore(); await semear();
  await assertSucceeds(c({ equipamento: 'Ar condicionado', acesso: 'facil' }));
  await env.clearFirestore(); await semear();
  await assertSucceeds(c({ equipamento: 'Bebedouro' }), 'acesso é opcional');
  await env.clearFirestore(); await semear();
  await assertSucceeds(c({}), 'oportunidade sem os campos novos continua valendo');
  await env.clearFirestore(); await semear();
  await assertFails(c({ acesso: 'impossivel' }), 'acesso fora de fácil/médio/difícil');
  await assertFails(c({ equipamento: 'x' }), 'equipamento curto demais');
  await assertFails(c({ equipamento: 'x'.repeat(61) }), 'equipamento longo demais');
  await assertFails(c({ equipamento: 123 }), 'equipamento tem que ser texto');
  await assertFails(c({ equipamento: 'Geladeira', segredo: 1 }), 'campo desconhecido');
  await assertFails(setDoc(doc(como(ADMIN), `oportunidades/${COD}`), opDoc({ equipamento: 'Geladeira', acesso: 'facil' })), 'só o dono cria');
});

// Pacote 64 — estado, cidade, ponto e raio de atuação
const LOCAL_OK = { estado: 'SP', cidade: 'Campinas', lat: -22.905, lng: -47.066, raioKm: 30 };
test('pacote 64: o perfil do prestador aceita estado/cidade/ponto/raio válidos e recusa os inválidos', async () => {
  const c = (extra) => setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc({ ...LOCAL_OK, ...extra }));
  await assertSucceeds(c({}));
  await env.clearFirestore(); await semear();
  await assertSucceeds(c({ raioKm: 5 }), 'raio mínimo');
  await env.clearFirestore(); await semear();
  await assertSucceeds(c({ raioKm: 100 }), 'raio máximo');
  await env.clearFirestore(); await semear();
  await assertSucceeds(setDoc(doc(como(ADMIN), `prestadores/${E}`), perfilDoc()), 'perfil antigo (só "atende") continua valendo');
  await env.clearFirestore(); await semear();
  await assertFails(c({ raioKm: 4 }), 'raio abaixo de 5');
  await assertFails(c({ raioKm: 101 }), 'raio acima de 100');
  await assertFails(c({ raioKm: 30.5 }), 'raio não inteiro');
  await assertFails(c({ estado: 'sp' }), 'sigla em minúscula');
  await assertFails(c({ estado: 'SPP' }), 'sigla grande');
  await assertFails(c({ cidade: 'x'.repeat(81) }), 'cidade longa');
  await assertFails(c({ lat: 50 }), 'latitude fora do Brasil');
  await assertFails(c({ lng: -10 }), 'longitude fora do Brasil');
  await assertFails(c({ lat: '1' }), 'latitude tem que ser número');
});

test('pacote 64: a oportunidade aceita estado e ponto da cidade do cliente; valores inválidos não passam', async () => {
  const c = (extra) => setDoc(doc(como(DONO), `oportunidades/${COD}`), opDoc(extra));
  await assertSucceeds(c({ estado: 'SP', lat: -22.905, lng: -47.066 }));
  await env.clearFirestore(); await semear();
  await assertSucceeds(c({}), 'oportunidade antiga sem estado/ponto continua valendo');
  await env.clearFirestore(); await semear();
  await assertFails(c({ estado: 'Sao Paulo' }), 'estado tem que ser a sigla');
  await assertFails(c({ estado: 'SP', lat: 99, lng: -47 }), 'latitude fora do Brasil');
  await assertFails(c({ estado: 'SP', lat: -22.9, lng: 10 }), 'longitude fora do Brasil');
});

// ---------------------------------------------------------------------------
// Pacote 67 — Excluir oportunidade paga (com registro em texto no Histórico) e excluir prestador sem login
// ---------------------------------------------------------------------------
const historicoDoc = (extra = {}) => ({ oportunidadeId: COD, servico: 'Ar condicionado · Instalação', local: 'Recife/PE — Madalena', valorCentavos: 500, pagoPor: ['Eletrical clima'], criadaEm: dia(-3), excluidaEm: serverTimestamp(), ...extra });

async function semearPaga() {
  await semear(); await semearOportunidade({ destinatarios: [E], vagasPreenchidas: 1 });
  await semearVaga({ reserva: { status: 'confirmado', decididoPor: DONO, decididoPorNome: 'Dono', decididoEm: dia(-1) } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `oportunidades/${COD}/liberados/${E}`), { codigo: MT1, criadoEm: dia(-1) });
  });
}

test('pacote 67: o dono exclui a oportunidade PAGA num lote que cria o registro em texto no Histórico', async () => {
  const lote = (u, { comHistorico = true, extra = {} } = {}) => {
    const db = como(u); const b = writeBatch(db);
    if (comHistorico) b.set(doc(db, `historico/${COD}`), historicoDoc(extra));
    b.delete(doc(db, `reservas/${MT1}`));
    b.delete(doc(db, `oportunidades/${COD}/liberados/${E}`));
    b.delete(doc(db, `oportunidades/${COD}/reserva/atual`));
    b.delete(doc(db, `oportunidades/${COD}/privado/contato`));
    b.delete(doc(db, `oportunidades/${COD}`));
    return b.commit();
  };
  await semearPaga(); await assertFails(lote(DONO, { comHistorico: false }), 'sem o registro no mesmo lote não apaga');
  await semearPaga(); await assertFails(lote(ADMIN), 'prestador não exclui');
  await semearPaga(); await assertFails(lote(TEC), 'técnico não exclui');
  await semearPaga(); await assertFails(lote(DONO, { extra: { clienteNome: 'Maria' } }), 'o registro não pode levar dado do cliente');
  await semearPaga(); await assertSucceeds(lote(DONO));
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    assert.equal((await getDoc(doc(db, `oportunidades/${COD}`))).exists(), false);
    assert.equal((await getDoc(doc(db, `oportunidades/${COD}/privado/contato`))).exists(), false);
    assert.equal((await getDoc(doc(db, `reservas/${MT1}`))).exists(), false);
    assert.equal((await getDoc(doc(db, `historico/${COD}`))).exists(), true);
  });
});

test('pacote 67: Histórico — só o dono lê e cria; valores válidos; nunca muda nem some', async () => {
  const criar = (u, extra) => setDoc(doc(como(u), `historico/${COD}`), historicoDoc(extra));
  await semear(); await assertFails(criar(ADMIN), 'prestador não cria');
  await semear(); await assertFails(criar(TEC), 'técnico não cria');
  await semear(); await assertFails(criar(DONO, { oportunidadeId: 'OUTRO2345' }), 'código diferente do documento');
  await semear(); await assertFails(criar(DONO, { valorCentavos: 5.5 }), 'valor não inteiro');
  await semear(); await assertFails(criar(DONO, { valorCentavos: -1 }), 'valor negativo');
  await semear(); await assertFails(criar(DONO, { servico: 'x'.repeat(201) }), 'serviço longo');
  await semear(); await assertFails(criar(DONO, { pagoPor: 'Eletrical' }), 'pagoPor tem que ser lista');
  await semear(); await assertFails(criar(DONO, { excluidaEm: dia(-1) }), 'data da exclusão tem que ser a do servidor');
  await semear(); await assertFails(criar(DONO, { telefone: '5581999999999' }), 'campo a mais');
  await semear(); await assertSucceeds(criar(DONO));
  await assertFails(criar(DONO), 'não recria nem sobrescreve');
  await assertSucceeds(getDoc(doc(como(DONO), `historico/${COD}`)));
  await assertFails(getDoc(doc(como(ADMIN), `historico/${COD}`)), 'prestador não lê o Histórico');
  await assertFails(updateDoc(doc(como(DONO), `historico/${COD}`), { servico: 'outro' }), 'não edita');
  await assertFails(deleteDoc(doc(como(DONO), `historico/${COD}`)), 'não apaga');
});

test('pacote 67: o dono exclui só o prestador SEM LOGIN; quem tem login não é excluído por ninguém', async () => {
  await semear(); await semearExterno();
  await assertFails(deleteDoc(doc(como(ADMIN), `prestadores/${EXT}`)), 'prestador não exclui o sem login');
  await assertSucceeds(deleteDoc(doc(como(DONO), `prestadores/${EXT}`)));
  await semear();
  await assertFails(deleteDoc(doc(como(DONO), `prestadores/${E}`)), 'o dono não exclui prestador com login');
  await assertFails(deleteDoc(doc(como(ADMIN), `prestadores/${E}`)), 'nem o próprio prestador (ele só sai da rede ou pausa)');
});

// PACOTE 75: catálogo de serviços por equipamento + link de horários com catálogo
// ---------------------------------------------------------------------------------------------------------------
test('pacote 75: o link de horários pode levar o catálogo (texto até 6000), e só ele', async () => {
  await semear();
  await assertSucceeds(setDoc(doc(como(ADMIN), 'linksCurtos/c1c1c1c1c1'), linkHorarios({ catalogo: 'Ar condicionado~Carga de gás\nGeladeira~Degelo' })));
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/c2c2c2c2c2'), linkHorarios({ catalogo: 'x'.repeat(6001) })), 'catálogo grande demais');
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/c3c3c3c3c3'), linkHorarios({ catalogo: 5 })), 'catálogo tem que ser texto');
  await assertFails(setDoc(doc(como(TEC), 'linksCurtos/c4c4c4c4c4'), linkHorarios({ catalogo: 'a~b' })), 'técnico não cria link');
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/c5c5c5c5c5'), { ...linkPedido(), catalogo: 'a~b' }), 'pedido não leva catálogo');
});

test('pacote 75: catálogo da empresa — administrador grava, membros leem, mais ninguém', async () => {
  const caminho = `empresas/${E}/catalogo/servicos`;
  const dados = (extra = {}) => ({ texto: 'Ar condicionado~Carga de gás|Degelo', atualizadoEm: serverTimestamp(), ...extra });
  await semear();
  await assertSucceeds(setDoc(doc(como(ADMIN), caminho), dados()));
  await assertSucceeds(getDoc(doc(como(TEC), caminho)), 'técnico da empresa lê');
  await assertFails(setDoc(doc(como(TEC), caminho), dados()), 'técnico não grava');
  await assertFails(getDoc(doc(como(OUTRO), caminho)), 'outra empresa não lê');
  await assertFails(setDoc(doc(como(OUTRO), caminho), dados()), 'outra empresa não grava');
  await assertFails(setDoc(doc(como(ADMIN), caminho), dados({ texto: '' })), 'texto vazio');
  await assertFails(setDoc(doc(como(ADMIN), caminho), dados({ texto: 'x'.repeat(6001) })), 'texto grande demais');
  await assertFails(setDoc(doc(como(ADMIN), caminho), dados({ extra: 1 })), 'campo a mais');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/catalogo/outro`), dados()), 'só o documento "servicos"');
  await assertSucceeds(deleteDoc(doc(como(ADMIN), caminho)), 'voltar à lista padrão');
});

test('pacote 75: lista padrão do app — todo logado lê, só o dono grava', async () => {
  const dados = (extra = {}) => ({ texto: 'Ar condicionado~Carga de gás', atualizadoEm: serverTimestamp(), ...extra });
  await semear();
  await assertSucceeds(setDoc(doc(como(DONO), 'config/catalogoServicos'), dados()));
  await assertSucceeds(getDoc(doc(como(ADMIN), 'config/catalogoServicos')));
  await assertSucceeds(getDoc(doc(como(TEC), 'config/catalogoServicos')));
  await assertFails(getDoc(doc(anonimo(), 'config/catalogoServicos')), 'sem login não lê');
  await assertFails(setDoc(doc(como(ADMIN), 'config/catalogoServicos'), dados()), 'administrador comum não grava a lista padrão');
  await assertFails(setDoc(doc(como(DONO), 'config/catalogoServicos'), dados({ texto: 'x'.repeat(6001) })), 'texto grande demais');
  await assertFails(setDoc(doc(como(DONO), 'config/catalogoServicos'), dados({ extra: 1 })), 'campo a mais');
});

// ---------------------------------------------------------------------------
// Pacote 82 — "Observação" no menu do serviço
// ---------------------------------------------------------------------------
test('pacote 82: o técnico anota a observação só no serviço AGENDADO dele; o administrador em qualquer um', async () => {
  const obs = (texto = 'Cliente pediu para ligar antes') => ({ obsServico: texto, atualizadoEm: serverTimestamp() });
  const db = como(TEC);
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), obs()));
  await assertSucceeds(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), obs(''))); // apagar a observação
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-outro`), obs())); // serviço de outro técnico
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), obs('x'.repeat(501)))); // texto grande demais
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...obs(), obsServico: 123 })); // não é texto
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...obs(), status: 'concluido' })); // nada além da observação
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...obs(), pago: true }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { obsServico: 'sem hora do servidor' }));
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-tec`), { ...obs(), atualizadoEm: new Date(2020, 0, 1) })); // hora inventada
  // serviço já concluído: o técnico não mexe mais; o administrador sim
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `empresas/${E}/servicos/s-fim`), {
      clienteId: 'c1', clienteNome: 'Ana', tipoServicoId: 't1', tipoServicoNome: 'Limpeza', status: 'concluido', dataAgendada: dia(-1),
      tecnicoUid: TEC, tecnicoNome: 'Tec', pago: false, valorDefinido: false, geraRetorno: true,
    });
  });
  await assertFails(updateDoc(doc(db, `empresas/${E}/servicos/s-fim`), obs()));
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/servicos/s-fim`), obs()));
});

// ---------------------------------------------------------------------------
// Pacote 89 — propagandas das lojas parceiras
// ---------------------------------------------------------------------------
test('pacote 89: propagandas — todo logado lê, só o dono grava, qualquer logado só soma 1 nos contadores', async () => {
  const foto = 'data:image/jpeg;base64,' + 'A'.repeat(200);
  const dados = (extra = {}) => ({
    nomeLoja: 'Gelo Frio', titulo: 'Tudo para refrigeração!', texto: 'Tubos de cobre, ferramentas e peças.', whatsapp: '5511912345678',
    inicio: '2026-12-01', fim: '2026-12-31', ativa: true, imagem: foto, aberturas: 0, toques: 0,
    criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
  });
  const caminho = 'propagandas/p1';
  await semear();
  await assertSucceeds(setDoc(doc(como(DONO), caminho), dados()));
  await assertSucceeds(getDoc(doc(como(ADMIN), caminho)), 'administrador lê');
  await assertSucceeds(getDoc(doc(como(TEC), caminho)), 'técnico lê');
  await assertFails(getDoc(doc(anonimo(), caminho)), 'sem login não lê');
  await assertFails(setDoc(doc(como(ADMIN), 'propagandas/p2'), dados()), 'administrador comum não cadastra');
  await assertFails(setDoc(doc(como(DONO), 'propagandas/p3'), dados({ extra: 1 })), 'campo a mais');
  await assertFails(setDoc(doc(como(DONO), 'propagandas/p3'), dados({ whatsapp: '123' })), 'WhatsApp inválido');
  await assertFails(setDoc(doc(como(DONO), 'propagandas/p3'), dados({ imagem: 'http://site.com/a.jpg' })), 'foto precisa ser data:image');
  await assertFails(setDoc(doc(como(DONO), 'propagandas/p3'), dados({ texto: 'x'.repeat(161) })), 'texto grande demais');
  await assertFails(setDoc(doc(como(DONO), 'propagandas/p3'), dados({ aberturas: 50 })), 'nasce com contadores zerados');
  // contadores: qualquer logado soma 1 (e só 1), sem mudar mais nada
  await assertSucceeds(updateDoc(doc(como(TEC), caminho), { aberturas: increment(1) }));
  await assertSucceeds(updateDoc(doc(como(ADMIN), caminho), { toques: increment(1) }));
  await assertFails(updateDoc(doc(como(TEC), caminho), { aberturas: increment(5) }), 'só soma 1');
  await assertFails(updateDoc(doc(como(TEC), caminho), { aberturas: increment(-1) }), 'não diminui');
  await assertFails(updateDoc(doc(como(TEC), caminho), { aberturas: increment(1), toques: increment(1) }), 'um contador por vez');
  await assertFails(updateDoc(doc(como(TEC), caminho), { aberturas: increment(1), titulo: 'Hackeado' }), 'não muda o resto');
  await assertFails(updateDoc(doc(como(TEC), caminho), { titulo: 'Hackeado' }), 'técnico não edita');
  await assertFails(updateDoc(doc(anonimo(), caminho), { aberturas: increment(1) }), 'sem login não conta');
  await assertFails(deleteDoc(doc(como(TEC), caminho)), 'técnico não apaga');
  // dono edita sem mexer nos contadores
  await assertSucceeds(updateDoc(doc(como(DONO), caminho), { titulo: 'Novo título', ativa: false, atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(DONO), caminho), { aberturas: 0, atualizadoEm: serverTimestamp() }), 'dono não zera a contagem');
  await assertSucceeds(deleteDoc(doc(como(DONO), caminho)));
});

// ---------------------------------------------------------------------------
// Pacote 90 — orçamentos (só o administrador) e logo/textos padrão
// ---------------------------------------------------------------------------
test('pacote 90: orçamentos — só o administrador da empresa lê e grava; formato conferido; logo só JPEG pequeno', async () => {
  const orc = (extra = {}) => ({
    numero: 'ORC-261226-AB', status: 'rascunho', cliente: { id: '', nome: 'Maria Souza', whatsapp: '5511988881234', endereco: null, referencia: '' },
    equipamentoTexto: 'Ar condicionado · 12.000 BTUs', aparelhoId: '', aparelhosPedido: [],
    itens: [{ descricao: 'Instalação', quantidade: 1, valorCentavos: 45000 }], descontoCentavos: 0, totalCentavos: 45000,
    condicoes: { validadeDias: 7, pagamento: 'A combinar', prazo: 'A combinar', garantia: '', observacoes: '' },
    validoAte: '', autorizou: false, autorUid: ADMIN, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), ...extra,
  });
  await semear();
  const caminho = `empresas/${E}/orcamentos/o1`;
  await assertSucceeds(setDoc(doc(como(ADMIN), caminho), orc()));
  await assertSucceeds(getDoc(doc(como(ADMIN), caminho)), 'administrador lê');
  await assertFails(getDoc(doc(como(TEC), caminho)), 'técnico não lê');
  await assertFails(getDoc(doc(como(OUTRO), caminho)), 'outra empresa não lê');
  await assertFails(getDoc(doc(anonimo(), caminho)), 'sem login não lê');
  await assertFails(setDoc(doc(como(TEC), `empresas/${E}/orcamentos/o2`), orc({ autorUid: TEC })), 'técnico não cria');
  await assertFails(setDoc(doc(como(OUTRO), `empresas/${E}/orcamentos/o2`), orc({ autorUid: OUTRO })), 'outra empresa não cria');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o2`), orc({ extra: 1 })), 'campo a mais');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o2`), orc({ status: 'pago' })), 'status inválido');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o2`), orc({ numero: 'ORC-1' })), 'número inválido');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o2`), orc({ totalCentavos: -5 })), 'total negativo');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o2`), orc({ itens: Array.from({ length: 41 }, () => ({ descricao: 'x', quantidade: 1, valorCentavos: 1 })) })), 'itens demais');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o2`), orc({ autorUid: 'outro' })), 'autor precisa ser quem grava');
  // editar e marcar enviado; o número e a data de criação não mudam
  await assertSucceeds(updateDoc(doc(como(ADMIN), caminho), { status: 'enviado', validoAte: '2027-01-02', enviadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), caminho), { numero: 'ORC-261226-ZZ', atualizadoEm: serverTimestamp() }), 'número fixo');
  await assertFails(updateDoc(doc(como(TEC), caminho), { status: 'aprovado' }), 'técnico não edita');
  await assertSucceeds(deleteDoc(doc(como(ADMIN), caminho)));

  // logo e textos padrão
  const cfg = (extra = {}) => ({ validadeDias: 7, pagamento: 'Pix', prazo: '3 dias', garantia: '90 dias', logo: '', atualizadoEm: serverTimestamp(), ...extra });
  const logo = 'data:image/jpeg;base64,' + 'A'.repeat(500);
  await assertSucceeds(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentoConfig/padrao`), cfg({ logo })));
  await assertSucceeds(getDoc(doc(como(ADMIN), `empresas/${E}/orcamentoConfig/padrao`)));
  await assertFails(getDoc(doc(como(TEC), `empresas/${E}/orcamentoConfig/padrao`)), 'técnico não lê');
  await assertFails(setDoc(doc(como(TEC), `empresas/${E}/orcamentoConfig/padrao`), cfg()), 'técnico não grava');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentoConfig/outro`), cfg()), 'só o documento "padrao"');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentoConfig/padrao`), cfg({ logo: 'http://site.com/a.png' })), 'logo precisa ser JPEG em texto');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentoConfig/padrao`), cfg({ logo: 'data:image/jpeg;base64,' + 'A'.repeat(90001) })), 'logo grande demais');
  await assertFails(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentoConfig/padrao`), cfg({ validadeDias: 0 })), 'validade mínima 1 dia');
});

// ---------------------------------------------------------------------------
// Pacote 91 — página pública do orçamento (linksCurtos, tipo 'orcamento')
// ---------------------------------------------------------------------------
test('pacote 91: página pública do orçamento — administrador cria, qualquer um lê, cliente decide uma vez até a validade', async () => {
  const pagina = (extra = {}) => ({ tipo: 'orcamento', empresaId: E, consulta: '{"v":1,"n":"ORC-261226-AB"}', logo: '', validade: dia(7), criadoEm: serverTimestamp(), expiraEm: dia(37), ...extra });
  const caminho = 'linksCurtos/q1q1q1q1q1';
  await assertSucceeds(setDoc(doc(como(ADMIN), caminho), pagina()));
  await assertFails(setDoc(doc(como(TEC), 'linksCurtos/q2q2q2q2q2'), pagina()), 'técnico não cria');
  await assertFails(setDoc(doc(anonimo(), 'linksCurtos/q3q3q3q3q3'), pagina()), 'sem login não cria');
  await assertFails(setDoc(doc(como(OUTRO), 'linksCurtos/q4q4q4q4q4'), pagina()), 'outra empresa não cria');
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/q5q5q5q5q5'), pagina({ consulta: 'x'.repeat(8001) })), 'texto grande demais');
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/q6q6q6q6q6'), pagina({ expiraEm: dia(200) })), 'vale no máximo 130 dias');
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/q7q7q7q7q7'), pagina({ decisao: 'aprovado' })), 'não nasce decidida');
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/q8q8q8q8q8'), pagina({ logo: 'http://x.com/a.png' })), 'logo só JPEG em texto');
  await assertFails(setDoc(doc(como(ADMIN), 'linksCurtos/q9q9q9q9q9'), pagina({ validade: 'amanhã' })), 'validade é data');
  // leitura pública (por código), sem listar
  await assertSucceeds(getDoc(doc(anonimo(), caminho)));
  await assertFails(getDocs(collection(anonimo(), 'linksCurtos')));
  // o cliente (sem login) decide UMA vez, só com decisao + decididoEm
  await assertFails(updateDoc(doc(anonimo(), caminho), { decisao: 'talvez', decididoEm: serverTimestamp() }), 'valor inválido');
  await assertFails(updateDoc(doc(anonimo(), caminho), { decisao: 'aprovado' }), 'precisa da hora do servidor');
  await assertFails(updateDoc(doc(anonimo(), caminho), { decisao: 'aprovado', decididoEm: serverTimestamp(), consulta: 'outro' }), 'não muda o conteúdo');
  await assertFails(updateDoc(doc(anonimo(), caminho), { consulta: 'outro' }), 'cliente não muda o conteúdo');
  await assertSucceeds(updateDoc(doc(anonimo(), caminho), { decisao: 'aprovado', decididoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(anonimo(), caminho), { decisao: 'recusado', decididoEm: serverTimestamp() }), 'só uma vez');
  await assertFails(updateDoc(doc(como(ADMIN), caminho), { consulta: '{"v":1}', validade: dia(9), expiraEm: dia(39) }), 'decidida: nem o administrador altera');
  // administrador atualiza o conteúdo e a validade enquanto não houve decisão
  const outra = 'linksCurtos/r1r1r1r1r1';
  await assertSucceeds(setDoc(doc(como(ADMIN), outra), pagina()));
  await assertSucceeds(updateDoc(doc(como(ADMIN), outra), { consulta: '{"v":1,"n":"ORC-261226-AC"}', validade: dia(9), expiraEm: dia(39) }));
  await assertFails(updateDoc(doc(como(TEC), outra), { consulta: 'x', validade: dia(9), expiraEm: dia(39) }), 'técnico não atualiza');
  await assertFails(updateDoc(doc(como(OUTRO), outra), { consulta: 'x', validade: dia(9), expiraEm: dia(39) }), 'outra empresa não atualiza');
  await assertFails(updateDoc(doc(como(ADMIN), outra), { empresaId: 'outra', validade: dia(9), expiraEm: dia(39) }), 'não troca a empresa');
  // vencida: o cliente não decide
  await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'linksCurtos/v1v1v1v1v1'), { tipo: 'orcamento', empresaId: E, consulta: '{}', validade: dia(-1), criadoEm: dia(-8), expiraEm: dia(20) }); });
  await assertSucceeds(getDoc(doc(anonimo(), 'linksCurtos/v1v1v1v1v1')));
  await assertFails(updateDoc(doc(anonimo(), 'linksCurtos/v1v1v1v1v1'), { decisao: 'aprovado', decididoEm: serverTimestamp() }), 'passou da validade');
  // página que deixou de abrir
  await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'linksCurtos/v2v2v2v2v2'), { tipo: 'orcamento', empresaId: E, consulta: '{}', validade: dia(-40), criadoEm: dia(-50), expiraEm: dia(-10) }); });
  await assertFails(getDoc(doc(anonimo(), 'linksCurtos/v2v2v2v2v2')), 'depois de expiraEm não abre');
  // os outros tipos de link continuam sem alteração
  await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'linksCurtos/h2h2h2h2h2'), { tipo: 'horarios', empresaId: E, consulta: 'e=Frio', criadoEm: dia(0), expiraEm: dia(8) }); });
  await assertFails(updateDoc(doc(anonimo(), 'linksCurtos/h2h2h2h2h2'), { decisao: 'aprovado', decididoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), 'linksCurtos/h2h2h2h2h2'), { consulta: 'outra' }));

  // orçamento do administrador aceita os campos novos
  const orc = { numero: 'ORC-261226-AB', status: 'enviado', cliente: { id: '', nome: 'Maria', whatsapp: '5511988881234', endereco: null, referencia: '' }, equipamentoTexto: '', aparelhoId: '', aparelhosPedido: [], itens: [{ descricao: 'X', quantidade: 1, valorCentavos: 100 }], descontoCentavos: 0, totalCentavos: 100, condicoes: { validadeDias: 7, pagamento: '', prazo: '', garantia: '', observacoes: '' }, validoAte: '2027-01-02', autorizou: false, autorUid: ADMIN, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), codigoLink: 'q1q1q1q1q1' };
  await assertSucceeds(setDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o91`), orc));
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o91`), { status: 'aprovado', decididoPor: 'cliente', visto: false, decididoEm: serverTimestamp(), atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o91`), { decididoPor: 'robô' }));
  await assertFails(updateDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o91`), { visto: 'sim' }));
  await assertFails(updateDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o91`), { codigoLink: 'longo-demais-para-ser-um-codigo' }));
  // Pacote 93: vários equipamentos (lista de até 5)
  const eq = (n) => Array.from({ length: n }, (_, k) => ({ texto: `Equipamento ${k}`, aparelhoId: '', equipamento: 'Geladeira', btus: null }));
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o91`), { equipamentos: eq(2), itens: [{ descricao: 'X', quantidade: 1, valorCentavos: 100, g: 1 }] }));
  await assertFails(updateDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o91`), { equipamentos: eq(6) }), 'no máximo 5 equipamentos');
  await assertFails(updateDoc(doc(como(ADMIN), `empresas/${E}/orcamentos/o91`), { equipamentos: 'um' }), 'equipamentos precisa ser lista');
});

// Pacote 97 — custo do material: só o administrador LÊ; o técnico só CRIA ao concluir o próprio serviço
test('pacote 97: custos — técnico cria só ao concluir o próprio serviço e nunca lê; custo padrão só do administrador', async () => {
  const custo = (extra = {}) => ({ custoCentavos: 10000, dataConclusao: dia(0), atualizadoEm: serverTimestamp(), ...extra });
  const db = como(TEC);
  // sem concluir no mesmo lote: recusado
  await assertFails(setDoc(doc(db, `empresas/${E}/custos/s-tec`), custo()));
  // lote completo (conclui o serviço dele + grava o custo), mesmo SEM permissão de valores
  const b = writeBatch(db);
  b.update(doc(db, `empresas/${E}/servicos/s-tec`), conclusao());
  b.set(doc(db, `empresas/${E}/custos/s-tec`), custo());
  await assertSucceeds(b.commit());
  // serviço de outro técnico: recusado
  const c = writeBatch(db);
  c.update(doc(db, `empresas/${E}/servicos/s-outro`), conclusao());
  c.set(doc(db, `empresas/${E}/custos/s-outro`), custo());
  await assertFails(c.commit());
  // técnico não lê nem altera depois; o administrador lê e altera
  await assertFails(getDoc(doc(db, `empresas/${E}/custos/s-tec`)));
  await assertFails(updateDoc(doc(db, `empresas/${E}/custos/s-tec`), { custoCentavos: 1 }));
  await assertSucceeds(getDoc(doc(como(ADMIN), `empresas/${E}/custos/s-tec`)));
  await assertSucceeds(updateDoc(doc(como(ADMIN), `empresas/${E}/custos/s-tec`), custo({ custoCentavos: 12000 })));
  await assertFails(getDoc(doc(como(OUTRO), `empresas/${E}/custos/s-tec`)));
  // formato
  const adm = como(ADMIN);
  await assertFails(setDoc(doc(adm, `empresas/${E}/custos/s-x`), custo({ custoCentavos: -1 })));
  await assertFails(setDoc(doc(adm, `empresas/${E}/custos/s-x`), custo({ campoInventado: 1 })));
  await assertFails(setDoc(doc(adm, `empresas/${E}/custos/s-x`), custo({ custoCentavos: 1.5 })));
  // Pacote 98: linhas de custo por categoria (até 20) — lista maior ou tipo errado é recusado
  await assertSucceeds(setDoc(doc(adm, `empresas/${E}/custos/s-y`), custo({ itens: [{ c: 'material', v: 10000, d: 'tubo' }, { c: 'ajudante', v: 5000 }] })));
  await assertFails(setDoc(doc(adm, `empresas/${E}/custos/s-y`), custo({ itens: Array.from({ length: 21 }, () => ({ c: 'material', v: 1 })) })));
  await assertFails(setDoc(doc(adm, `empresas/${E}/custos/s-y`), custo({ itens: 'x' })));
  // custo padrão: só administrador
  await assertSucceeds(setDoc(doc(adm, `empresas/${E}/custosPadrao/t1`), { custoCentavos: 10000, atualizadoEm: serverTimestamp() }));
  await assertFails(setDoc(doc(adm, `empresas/${E}/custosPadrao/t1`), { custoCentavos: -5 }));
  await assertFails(setDoc(doc(adm, `empresas/${E}/custosPadrao/t1`), { custoCentavos: 1, outro: 1 }));
  await assertFails(getDoc(doc(db, `empresas/${E}/custosPadrao/t1`)));
  await assertFails(setDoc(doc(db, `empresas/${E}/custosPadrao/t1`), { custoCentavos: 1, atualizadoEm: serverTimestamp() }));
  await assertFails(getDoc(doc(como(OUTRO), `empresas/${E}/custosPadrao/t1`)));
  await assertSucceeds(deleteDoc(doc(adm, `empresas/${E}/custosPadrao/t1`)));
});
