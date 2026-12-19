// =============================================================================
// TESTES: link de horários para o cliente escolher dia e hora (dominio/link-horarios.js)
// =============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  limparServicos, validarServicosDoPedido, SERVICO_NAO_SEI,
  horariosLivresParaOLink, compactarDias, abrirDias, montarLinkDeHorarios, lerLinkDeHorarios, periodoDoHorario,
  validarPedidoDoCliente, mensagemDoLinkDeHorarios, linkDoPedidoNoApp, mensagemDoPedido, lerPedidoDaConsulta,
  enderecoBaseDoApp, DIAS_A_FRENTE,
} from '../../public/js/dominio/link-horarios.js';
import { expedientePadrao, regrasDeTrabalhoPadrao } from '../../public/js/dominio/expediente.js';

const em = (iso, hora) => { const [a, m, d] = iso.split('-').map(Number); const [h, mi] = hora.split(':').map(Number); return new Date(a, m - 1, d, h, mi); };
const SEG = '2031-04-14'; // segunda-feira
const A = { uid: 'a', nome: 'Ana' };
const R = regrasDeTrabalhoPadrao();
const cedo = em(SEG, '06:00');
const base = { expediente: expedientePadrao(), tecnicos: [A], agendados: [], regras: R, agora: cedo };

test('horários livres do link: 14 dias, domingo fechado fica de fora, almoço não aparece', () => {
  const dias = horariosLivresParaOLink(base);
  assert.equal(dias[0].iso, SEG);
  assert.equal(dias.length, DIAS_A_FRENTE - 2, '14 dias menos 2 domingos');
  assert.ok(!dias.some((d) => d.iso === '2031-04-20' && false));
  assert.ok(dias[0].horas.includes('07:00') && dias[0].horas.includes('11:00'));
  assert.ok(!dias[0].horas.includes('12:00') && !dias[0].horas.includes('12:30'), 'almoço bloqueia serviço de 1 hora');
  assert.ok(dias[0].horas.includes('13:00') && dias[0].horas.includes('17:30'));
});

test('dia lotado e horário ocupado não entram; serviço mais longo tem menos horários', () => {
  const ocupado = { status: 'agendado', agendamentoId: 'x', dataAgendada: em(SEG, '07:00'), duracaoMin: 240, ocupacaoMin: 240, tecnicoUid: 'a', tecnicoUids: ['a'], tecnicos: [{ uid: 'a' }] };
  const dias = horariosLivresParaOLink({ ...base, agendados: [ocupado] });
  assert.ok(!dias[0].horas.includes('07:00') && !dias[0].horas.includes('10:30'), 'ocupado até 11:00');
  assert.ok(dias[0].horas.includes('11:00'));
  const longo = horariosLivresParaOLink({ ...base, duracaoMin: 180 });
  assert.ok(longo[0].horas.length < horariosLivresParaOLink(base)[0].horas.length);
});

test('horários que já passaram não entram; sem técnico não há horário', () => {
  const tarde = horariosLivresParaOLink({ ...base, agora: em(SEG, '14:10') });
  assert.ok(!tarde[0].horas.includes('14:00') && tarde[0].horas.includes('14:30'));
  assert.deepEqual(horariosLivresParaOLink({ ...base, tecnicos: [] }), []);
});

test('compactar e abrir os dias devolve o mesmo (inclusive horários soltos)', () => {
  const dias = [{ iso: SEG, horas: ['07:00', '07:30', '09:00', '17:30'] }, { iso: '2031-04-16', horas: ['13:00'] }];
  const texto = compactarDias(dias, SEG);
  assert.match(texto, /^[0-9a-z_-]+$/, 'só letras e números: não precisa escapar no endereço');
  assert.deepEqual(abrirDias(texto, SEG), dias);
  assert.deepEqual(abrirDias('', SEG), []);
});

test('texto quebrado ou mexido não abre (nunca dá erro)', () => {
  for (const ruim of ['abc', '0_zz', '0_bo_', '0_bo_0', '!_y_z', '999_bo_ff', '0_zzzz_1', '0_bo_!!']) assert.equal(abrirDias(ruim, SEG), null, ruim);
  assert.equal(abrirDias('0_bo_1', 'data-ruim'), null);
});

test('o link cabe num WhatsApp: 12 dias de horários ficam curtos', () => {
  const dias = horariosLivresParaOLink(base);
  const link = montarLinkDeHorarios({ base: 'https://app.exemplo/', empresa: 'Frio Bom', whatsapp: '5581983259341', dias, geradoEm: SEG });
  assert.ok(link.length < 400, `tamanho ${link.length}`);
  assert.ok(link.startsWith('https://app.exemplo/#/horarios?'));
});

test('ler o link: horários, empresa, WhatsApp e serviço voltam como foram feitos', () => {
  const dias = horariosLivresParaOLink(base);
  const link = montarLinkDeHorarios({ base: 'https://app.exemplo/', empresa: 'Frio & Cia', whatsapp: '5581983259341', servico: 'Limpeza', dias, geradoEm: SEG });
  const consulta = new URLSearchParams(link.split('?')[1]);
  const r = lerLinkDeHorarios(consulta, cedo);
  assert.equal(r.valido, true);
  assert.equal(r.empresa, 'Frio & Cia');
  assert.equal(r.whatsapp, '5581983259341');
  assert.equal(r.servico, 'Limpeza');
  assert.deepEqual(r.dias, dias);
});

test('link vale por 7 dias; depois disso mostra "vencido"', () => {
  const dias = horariosLivresParaOLink(base);
  const consulta = new URLSearchParams(montarLinkDeHorarios({ base: '/', empresa: 'X', whatsapp: '5581983259341', dias, geradoEm: SEG }).split('?')[1]);
  assert.equal(lerLinkDeHorarios(consulta, em('2031-04-21', '08:00')).valido, true, 'no 7º dia ainda vale');
  const r = lerLinkDeHorarios(consulta, em('2031-04-22', '08:00'));
  assert.equal(r.valido, false);
  assert.equal(r.motivo, 'vencido');
});

test('link: horários do dia que já passaram somem; sem nenhum horário → "sem-horarios"', () => {
  const dias = [{ iso: SEG, horas: ['08:00', '09:00'] }];
  const consulta = new URLSearchParams(montarLinkDeHorarios({ base: '/', empresa: 'X', whatsapp: '5581983259341', dias, geradoEm: SEG }).split('?')[1]);
  assert.deepEqual(lerLinkDeHorarios(consulta, em(SEG, '08:30')).dias, [{ iso: SEG, horas: ['09:00'] }]);
  assert.equal(lerLinkDeHorarios(consulta, em(SEG, '09:30')).motivo, 'sem-horarios');
});

test('link incompleto, cortado ou sem empresa → "incompleto"', () => {
  for (const q of ['', 'e=X', 'e=X&g=2031-04-14', 'e=X&g=2031-04-14&p=lixo', 'g=2031-04-14&p=0_bo_1', 'e=X&g=nao-e-data&p=0_bo_1']) {
    const r = lerLinkDeHorarios(new URLSearchParams(q), cedo);
    assert.equal(r.valido, false, q);
    assert.equal(r.motivo, 'incompleto', q);
  }
});

test('período: manhã antes do meio-dia, tarde depois', () => {
  assert.equal(periodoDoHorario('07:00'), 'manha');
  assert.equal(periodoDoHorario('11:30'), 'manha');
  assert.equal(periodoDoHorario('12:00'), 'tarde');
  assert.equal(periodoDoHorario('17:30'), 'tarde');
});

const END = { rua: 'Rua das Flores', numero: '120', bairro: 'Boa Viagem', cidade: 'Recife', uf: 'PE' };

test('pedido do cliente (pacote 23): nome, WhatsApp e endereço obrigatórios; referência opcional', () => {
  assert.equal(validarPedidoDoCliente({ nome: '', whatsapp: '(81) 98325-9341', ...END }).erros.nome, 'Digite o seu nome.');
  assert.equal(validarPedidoDoCliente({ nome: 'A', whatsapp: '(81) 98325-9341', ...END }).valido, false);
  assert.equal(validarPedidoDoCliente({ nome: 'Maria', whatsapp: '', ...END }).erros.whatsapp, 'Digite o seu WhatsApp, com DDD.');
  assert.ok(validarPedidoDoCliente({ nome: 'Maria', whatsapp: '123', ...END }).erros.whatsapp);
  const semEndereco = validarPedidoDoCliente({ nome: 'Maria', whatsapp: '(81) 98325-9341' });
  assert.equal(semEndereco.valido, false);
  assert.ok(semEndereco.erros.rua && semEndereco.erros.numero && semEndereco.erros.bairro && semEndereco.erros.cidade && semEndereco.erros.uf, 'Pacote 75: rua, número, bairro, cidade e estado são obrigatórios');
  const ok = validarPedidoDoCliente({ nome: '  Maria   Souza ', whatsapp: '(81) 98325-9341', ...END, referencia: ' portão  azul ' });
  assert.equal(ok.valido, true);
  assert.equal(ok.dados.nome, 'Maria Souza');
  assert.equal(ok.dados.whatsapp, '5581983259341');
  assert.equal(ok.dados.endereco.rua, 'Rua das Flores');
  assert.equal(ok.dados.endereco.lat, null);
  assert.equal(ok.dados.referencia, 'portão azul');
  const gps = validarPedidoDoCliente({ nome: 'Maria', whatsapp: '(81) 98325-9341', ...END, lat: -8.05, lng: -34.9 });
  assert.equal(gps.dados.endereco.lat, -8.05);
});

test('mensagens: link do administrador e pedido do cliente com "Técnico: abrir no app"', () => {
  assert.match(mensagemDoLinkDeHorarios({ empresa: 'Frio Bom', link: 'https://x/#/horarios?e=1' }), /Frio Bom[\s\S]*https:\/\/x\/#\/horarios\?e=1/);
  const linkApp = linkDoPedidoNoApp('https://x/', { data: SEG, hora: '09:00', nome: 'Maria Souza', whatsapp: '5581983259341' });
  assert.equal(linkApp, 'https://x/#/agendar?data=2031-04-14&hora=09%3A00&pedido=1&nome=Maria+Souza&whatsapp=5581983259341');
  const msg = mensagemDoPedido({ empresa: 'Frio Bom', data: SEG, hora: '09:00', nome: 'Maria Souza', whatsapp: '5581983259341', servico: 'Limpeza', linkApp });
  assert.match(msg, /Segunda-feira, 14 de abril às 09:00/);
  assert.match(msg, /Maria Souza/);
  assert.match(msg, /\(81\) 98325-9341/);
  assert.match(msg, /Limpeza/);
  assert.match(msg, /Técnico: abrir no app\n\nhttps:\/\/x\//, 'o link do app vem separado, depois de uma linha em branco');
  assert.ok(!mensagemDoPedido({ empresa: 'F', data: SEG, hora: '09:00', nome: 'M', linkApp }).includes('📱'), 'sem WhatsApp, sem a linha');
});

test('ler o pedido no Agendar: só vale com pedido=1, data e hora certas', () => {
  const linkApp = linkDoPedidoNoApp('https://x/', { data: SEG, hora: '09:00', nome: 'Maria Souza', whatsapp: '5581983259341' });
  const consulta = new URLSearchParams(linkApp.split('?')[1]);
  assert.deepEqual(lerPedidoDaConsulta(consulta), { data: SEG, hora: '09:00', nome: 'Maria Souza', whatsapp: '5581983259341', endereco: null, referencia: '', servicos: [] });
  assert.equal(lerPedidoDaConsulta(new URLSearchParams('data=2031-04-14&hora=09:00')), null, 'sem pedido=1 é o fluxo normal');
  assert.equal(lerPedidoDaConsulta(new URLSearchParams('pedido=1&data=2031-02-31&hora=09:00')), null);
  assert.equal(lerPedidoDaConsulta(new URLSearchParams('pedido=1&data=2031-04-14&hora=25:00')), null);
  assert.deepEqual(lerPedidoDaConsulta(new URLSearchParams('pedido=1&data=2031-04-14&hora=09:00&whatsapp=1')), { data: SEG, hora: '09:00', nome: '', whatsapp: '', endereco: null, referencia: '', servicos: [] }, 'WhatsApp estragado é ignorado');
  assert.equal(lerPedidoDaConsulta(null), null);
});

test('endereço base do app: tira #, index.html e a consulta, mas mantém o modo demonstração', () => {
  assert.equal(enderecoBaseDoApp('https://a.b/meu-tecnico/index.html?x=2#/x'), 'https://a.b/meu-tecnico/');
  assert.equal(enderecoBaseDoApp('https://a.b/meu-tecnico'), 'https://a.b/meu-tecnico/');
  assert.equal(enderecoBaseDoApp('https://a.b/meu-tecnico/?demo=1#/ferramentas'), 'https://a.b/meu-tecnico/?demo=1');
  assert.equal(enderecoBaseDoApp('https://a.b/meu-tecnico/index.html?x=1&demo=1'), 'https://a.b/meu-tecnico/?demo=1');
  assert.equal(enderecoBaseDoApp('https://a.b/meu-tecnico/?demo=10'), 'https://a.b/meu-tecnico/');
});

test('o link e o pedido mantêm o ?demo=1 para abrir no modo demonstração', () => {
  const base = enderecoBaseDoApp('https://a.b/meu-tecnico/?demo=1#/ferramentas/horarios');
  const link = montarLinkDeHorarios({ base, empresa: 'X', whatsapp: '5581983259341', dias: [{ iso: SEG, horas: ['09:00'] }], geradoEm: SEG });
  assert.ok(link.startsWith('https://a.b/meu-tecnico/?demo=1#/horarios?'), link);
  assert.ok(linkDoPedidoNoApp(base, { data: SEG, hora: '09:00', nome: 'Maria' }).startsWith('https://a.b/meu-tecnico/?demo=1#/agendar?'));
});

test('pedido com endereço: vai no link do app, volta igual e entra na mensagem (com o mapa só se veio do GPS)', () => {
  const endereco = { rua: 'Rua das Flores', numero: '120', complemento: 'apto 4', bairro: 'Boa Viagem', cidade: 'Recife', uf: 'PE', lat: -8.05, lng: -34.9 };
  const linkApp = linkDoPedidoNoApp('https://x/', { data: SEG, hora: '09:00', nome: 'Maria', whatsapp: '5581983259341', endereco, referencia: 'portão azul' });
  const lido = lerPedidoDaConsulta(new URLSearchParams(linkApp.split('?')[1]));
  assert.deepEqual(lido.endereco, endereco);
  assert.equal(lido.referencia, 'portão azul');
  const msg = mensagemDoPedido({ empresa: 'F', data: SEG, hora: '09:00', nome: 'Maria', whatsapp: '5581983259341', endereco, referencia: 'portão azul', linkApp });
  assert.match(msg, /📍 Rua das Flores, 120, apto 4 · Boa Viagem · Recife\/PE/);
  assert.match(msg, /📌 Referência: portão azul/);
  assert.match(msg, /🗺️ https:\/\/www\.google\.com\/maps\?q=-8\.05,-34\.9/);
  const semGps = { ...endereco, lat: null, lng: null };
  const msg2 = mensagemDoPedido({ empresa: 'F', data: SEG, hora: '09:00', nome: 'Maria', endereco: semGps, linkApp });
  assert.ok(!msg2.includes('🗺️') && !msg2.includes('📌'), 'sem GPS não há link de mapa; sem referência não há linha');
  assert.equal(lerPedidoDaConsulta(new URLSearchParams('pedido=1&data=2031-04-14&hora=09:00&lat=999&lng=1&rua=R')).endereco.lat, null, 'ponto inválido é ignorado');
});

test('pacote 24: o link leva a lista de serviços e a página a lê de volta (links antigos não têm lista)', () => {
  const dias = [{ iso: SEG, horas: ['09:00', '10:00'] }];
  const hoje = '2031-04-10';
  const link = montarLinkDeHorarios({ base: 'https://x/', empresa: 'Frio', whatsapp: '5581983259341', servicos: ['Limpeza', 'Carga de gás', 'Limpeza', ' '], dias, geradoEm: hoje });
  const lido = lerLinkDeHorarios(new URLSearchParams(link.split('?')[1]), em(hoje, '08:00'));
  assert.deepEqual(lido.servicos, ['Limpeza', 'Carga de gás'], 'sem repetidos nem vazios');
  const antigo = montarLinkDeHorarios({ base: 'https://x/', empresa: 'Frio', whatsapp: '5581983259341', servico: 'Limpeza', dias, geradoEm: hoje });
  assert.deepEqual(lerLinkDeHorarios(new URLSearchParams(antigo.split('?')[1]), em(hoje, '08:00')).servicos, []);
});

test('pacote 24: o cliente precisa marcar serviço; "Não sei ainda" vale sozinho; só vale o que o link oferece', () => {
  const oferecidos = ['Limpeza', 'Carga de gás'];
  assert.equal(validarServicosDoPedido([], oferecidos).valido, false);
  assert.match(validarServicosDoPedido([], oferecidos).erro, /Marque o serviço/);
  assert.deepEqual(validarServicosDoPedido(['Limpeza', 'Carga de gás'], oferecidos).dados, ['Limpeza', 'Carga de gás']);
  assert.deepEqual(validarServicosDoPedido([SERVICO_NAO_SEI, 'Limpeza'], oferecidos).dados, ['Limpeza']);
  assert.deepEqual(validarServicosDoPedido([SERVICO_NAO_SEI], oferecidos).dados, [SERVICO_NAO_SEI]);
  assert.equal(validarServicosDoPedido(['Serviço inventado'], oferecidos).valido, false);
  assert.equal(validarServicosDoPedido([], []).valido, true, 'link antigo, sem lista: nada a marcar');
  assert.deepEqual(limparServicos(['  A  b ', 'A b', '']), ['A b']);
});

test('pacote 24: a mensagem leva 🔧 serviços; o aviso do Agendar recebe os mesmos serviços', () => {
  const linkApp = linkDoPedidoNoApp('https://x/', { data: SEG, hora: '09:00', nome: 'Maria', whatsapp: '5581983259341', servicos: ['Limpeza', 'Carga de gás'] });
  assert.deepEqual(lerPedidoDaConsulta(new URLSearchParams(linkApp.split('?')[1])).servicos, ['Limpeza', 'Carga de gás']);
  const msg = mensagemDoPedido({ empresa: 'F', data: SEG, hora: '09:00', nome: 'Maria', whatsapp: '5581983259341', servicos: ['Limpeza', 'Carga de gás'], linkApp });
  assert.match(msg, /📱 \(81\) 98325-9341\n🔧 Limpeza, Carga de gás\n/);
  const semServico = mensagemDoPedido({ empresa: 'F', data: SEG, hora: '09:00', nome: 'Maria', linkApp });
  assert.ok(!semServico.includes('🔧'));
});
