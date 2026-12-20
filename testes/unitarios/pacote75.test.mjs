import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOGO_PADRAO, DESTAQUES_AR, normalizarCatalogo, codificarCatalogo, decodificarCatalogo, catalogoPadraoEfetivo, servicosDoEquipamento,
  validarNomeDoEquipamento, validarNomeDoServico, adicionarEquipamento, renomearEquipamento, excluirEquipamento,
  adicionarServico, renomearServico, excluirServico, servicosExtrasDoAr,
} from '../../public/js/dominio/catalogo-servicos.js';
import {
  validarAparelhosDoPedido, limparAparelhosDoPedido, consultaDoPedido, lerPedidoDaConsulta, mensagemDoPedido, textoDoAparelhoDoPedido,
  servicosDosAparelhos, nomeSugeridoDoAparelho, montarLinkDeHorarios, lerLinkDeHorarios, linkDoPedidoNoApp, validarPedidoDoCliente,
} from '../../public/js/dominio/link-horarios.js';
import { equipamentoDoAparelho, resumoDoAparelho, descricaoTecnica, tituloDoAparelho } from '../../public/js/dominio/aparelhos.js';
import { sugerirAparelhos, itensParaEscolher, tipoDoServicoDoCliente, gruposDoPedido, gruposPorEquipamento, fichaDoPedido } from '../../public/js/dominio/pedido-aparelhos.js';

const copia = () => CATALOGO_PADRAO.map((i) => ({ nome: i.nome, servicos: [...i.servicos], inativos: [], precos: {} }));

test('catálogo: ar condicionado primeiro, serviços sem repetir e sem "Outros"; "Outros"/"Outro" não viram equipamento', () => {
  assert.equal(CATALOGO_PADRAO[0].nome, 'Ar condicionado');
  const n = normalizarCatalogo([{ nome: 'Ar condicionado', servicos: ['Limpeza', 'Carga de gás', 'carga de gas', 'Outros'] }, { nome: 'Outros', servicos: [] }, { nome: 'Outro', servicos: [] }, { nome: 'Geladeira', servicos: ['A', 'a'] }]);
  // Pacote 80: Limpeza/Instalação/Manutenção preventiva do ar condicionado são serviços comuns (antes eram botões fixos e eram recusados).
  assert.deepEqual(n, [{ nome: 'Ar condicionado', servicos: ['Limpeza', 'Carga de gás'], inativos: [], precos: {} }, { nome: 'Geladeira', servicos: ['A'], inativos: [], precos: {} }]);
});

test('catálogo: codificar e decodificar voltam iguais; texto vazio/quebrado = null; ar condicionado nunca some', () => {
  const c = copia();
  assert.deepEqual(decodificarCatalogo(codificarCatalogo(c)), normalizarCatalogo(c));
  assert.equal(decodificarCatalogo(''), null);
  assert.equal(decodificarCatalogo('x'.repeat(6001)), null);
  // Pacote 80: só a lista PADRÃO do dono garante o ar condicionado; a da empresa vem dos tipos e pode não ter.
  assert.equal(decodificarCatalogo('Geladeira~A|B')[0].nome, 'Geladeira');
  assert.equal(decodificarCatalogo('Geladeira~A|B', { padrao: true })[0].nome, 'Ar condicionado');
  assert.equal(decodificarCatalogo('Geladeira~A|B', { padrao: true })[1].nome, 'Geladeira');
});

test('lista padrão: a que o dono editou, senão a do código', () => {
  assert.deepEqual(servicosExtrasDoAr(catalogoPadraoEfetivo({ texto: 'Ar condicionado~Z' })), ['Limpeza', 'Instalação', 'Manutenção preventiva', 'Z'], 'lista antiga (sem os 3 em destaque) ganha os 3 de volta');
  assert.deepEqual(catalogoPadraoEfetivo(), copia());
});

test('servicosDoEquipamento: ar começa pelos 3 serviços principais, depois os outros e "Outros"; desconhecido só "Outros"', () => {
  const l = servicosDoEquipamento(CATALOGO_PADRAO, 'ar condicionado');
  assert.deepEqual(l.slice(0, 3), DESTAQUES_AR);
  assert.equal(l.at(-1), 'Outros');
  assert.deepEqual(servicosDoEquipamento(CATALOGO_PADRAO, 'Avião'), ['Outros']);
  assert.ok(servicosDoEquipamento(CATALOGO_PADRAO, 'Geladeira').includes('Troca de compressor'));
});

test('edição: adicionar, renomear e excluir equipamento e serviço (Pacote 80: o ar condicionado também se exclui)', () => {
  let c = adicionarEquipamento(copia(), 'Bebedouro');
  c = adicionarServico(c, 'Bebedouro', 'Troca de filtro');
  c = renomearServico(c, 'Bebedouro', 'Troca de filtro', 'Troca do filtro');
  assert.deepEqual(servicosDoEquipamento(c, 'Bebedouro'), ['Troca do filtro', 'Outros']);
  c = renomearEquipamento(c, 'Bebedouro', 'Purificador');
  assert.ok(servicosDoEquipamento(c, 'Purificador').includes('Troca do filtro'));
  c = excluirServico(c, 'Purificador', 'Troca do filtro');
  assert.deepEqual(servicosDoEquipamento(c, 'Purificador'), ['Outros']);
  c = excluirEquipamento(c, 'Purificador');
  assert.equal(c.some((i) => i.nome === 'Purificador'), false);
  assert.equal(excluirEquipamento(c, 'Ar condicionado').some((i) => i.nome === 'Ar condicionado'), false);
});

test('validar nomes: curto, repetido, "Outros" (Pacote 80: Limpeza no ar condicionado é um serviço comum)', () => {
  const c = copia();
  assert.equal(validarNomeDoEquipamento('A', c).valido, false);
  assert.equal(validarNomeDoEquipamento('geladeira', c).erro, 'Já existe um equipamento com esse nome.');
  assert.equal(validarNomeDoEquipamento('Geladeira', c, 'Geladeira').valido, true);
  assert.equal(validarNomeDoEquipamento('Outro', c).valido, false);
  assert.equal(validarNomeDoServico('Outros', []).valido, false);
  assert.equal(validarNomeDoServico('limpeza', ['Limpeza']).valido, false);
  assert.equal(validarNomeDoServico('Limpeza', []).valido, true);
  assert.equal(validarNomeDoServico('Carga', ['carga']).erro, 'Esse serviço já está na lista.');
});

const bloco = (o) => ({ equipamento: 'Ar condicionado', equipamentoOutro: '', btus: '12000', btusOutra: '', servicos: ['Limpeza'], outros: '', dificuldade: '', ...o });

test('validarAparelhosDoPedido: mensagens por pendência, na ordem dos blocos', () => {
  assert.equal(validarAparelhosDoPedido([]).valido, false);
  assert.equal(validarAparelhosDoPedido([bloco({ equipamento: '' })]).erro, 'Escolha o equipamento do Aparelho 1.');
  assert.equal(validarAparelhosDoPedido([bloco({ equipamento: 'Outro' })]).erro, 'Escreva qual é o equipamento do Aparelho 1.');
  assert.match(validarAparelhosDoPedido([bloco({ btus: 'outra', btusOutra: '5' })]).erro, /capacidade em BTUs do Aparelho 1/);
  assert.equal(validarAparelhosDoPedido([bloco({ servicos: [] })]).erro, 'Marque o que precisa fazer no Aparelho 1.');
  assert.equal(validarAparelhosDoPedido([bloco({ servicos: ['Outros'] })]).erro, 'Conte o que precisa em "Outros" (Aparelho 1).');
  const r = validarAparelhosDoPedido([bloco(), bloco({ equipamento: 'Geladeira', servicos: [] })]);
  assert.equal(r.erro, 'Marque o que precisa fazer no Aparelho 2.');
  assert.equal(r.bloco, 1);
});

test('validarAparelhosDoPedido: BTUs só no ar; "Não sei" = sem BTUs; serviço fora do catálogo é ignorado; "Outro" só "Outros"', () => {
  const r = validarAparelhosDoPedido([
    bloco({ btus: 'outra', btusOutra: '13.000', servicos: ['Carga de gás', 'Limpeza'], dificuldade: 'dificil' }),
    bloco({ equipamento: 'Geladeira', btus: '9000', servicos: ['Troca de compressor', 'Instalação'] }),
    bloco({ btus: 'naosei' }),
    bloco({ equipamento: 'Outro', equipamentoOutro: 'Adega', servicos: ['Limpeza', 'Outros'], outros: 'não gela | nada' }),
  ]);
  assert.equal(r.valido, true);
  assert.deepEqual(r.dados[0], { equipamento: 'Ar condicionado', btus: 13000, dificuldade: 'dificil', servicos: ['Limpeza', 'Carga de gás'], outros: '' });
  assert.deepEqual(r.dados[1], { equipamento: 'Geladeira', btus: null, dificuldade: '', servicos: ['Troca de compressor'], outros: '' });
  assert.equal(r.dados[2].btus, null);
  assert.deepEqual(r.dados[3], { equipamento: 'Adega', btus: null, dificuldade: '', servicos: ['Outros'], outros: 'não gela nada' });
});

test('limparAparelhosDoPedido: tira sem equipamento/serviço, dificuldade inválida e passa de 5', () => {
  const l = limparAparelhosDoPedido([{ equipamento: '', servicos: ['Limpeza'] }, { equipamento: 'Freezer', servicos: [] }, { equipamento: 'Freezer', servicos: ['Degelo'], dificuldade: 'x', btus: 5 }]);
  assert.deepEqual(l, [{ equipamento: 'Freezer', btus: null, dificuldade: '', servicos: ['Degelo'], outros: '' }]);
  const muitos = Array.from({ length: 8 }, () => ({ equipamento: 'Freezer', servicos: ['Degelo'] }));
  assert.equal(limparAparelhosDoPedido(muitos).length, 5);
});

const aparelhos = [
  { equipamento: 'Ar condicionado', btus: 12000, dificuldade: 'medio', servicos: ['Limpeza', 'Manutenção preventiva'], outros: '' },
  { equipamento: 'Geladeira', btus: null, dificuldade: '', servicos: ['Outros'], outros: 'barulho' },
];
const END = { rua: 'Rua A', numero: '1', bairro: 'Centro', cidade: 'Recife', uf: 'PE' };

test('pedido: aparelhos e autorização vão no link e voltam iguais; nomes sugeridos "Aparelho N"', () => {
  const c = new URLSearchParams(consultaDoPedido({ data: '2031-04-14', hora: '09:00', nome: 'Ana', whatsapp: '5581983259341', endereco: END, servicos: servicosDosAparelhos(aparelhos), aparelhos, autorizou: true }));
  assert.equal(c.getAll('ap').length, 2);
  const v = lerPedidoDaConsulta(c);
  assert.deepEqual(v.aparelhos, aparelhos);
  assert.equal(v.autorizou, true);
  assert.equal(v.endereco.bairro, 'Centro');
  assert.equal(nomeSugeridoDoAparelho(1), 'Aparelho 2');
});

test('pedido: link do Pacote 74 (ap com 3 partes) é ignorado, sem quebrar', () => {
  const v = lerPedidoDaConsulta(new URLSearchParams('pedido=1&data=2031-04-14&hora=09:00&nome=Ana&whatsapp=5581983259341&ap=Sala|Limpeza|x'));
  assert.equal('aparelhos' in v, false);
});

test('mensagem do pedido: uma linha por aparelho com dificuldade e a linha de autorização', () => {
  const m = mensagemDoPedido({ empresa: 'Frio Certo', data: '2031-04-14', hora: '09:00', nome: 'Ana', whatsapp: '5581983259341', aparelhos, autorizou: true, linkApp: 'https://x.app/#/p/abc' });
  assert.match(m, /Ar condicionado 12\.000 BTUs: Limpeza, Manutenção preventiva · Dificuldade: Médio/);
  assert.match(m, /Geladeira: Outros \(barulho\)/);
  assert.match(m, /Autorizou o uso dos dados/);
  assert.equal(textoDoAparelhoDoPedido(aparelhos[1]), 'Geladeira: Outros (barulho)');
});

test('formulário do dono: link sem horários, pedido sem dia/hora que abre a nova oportunidade', () => {
  const link = montarLinkDeHorarios({ base: 'https://x/', empresa: 'Meu Técnico', whatsapp: '5581983259341', geradoEm: '2031-04-10', modo: 'dono' });
  const url = new URL(link.replace('#/', ''));
  const l = lerLinkDeHorarios(new URLSearchParams(link.split('?')[1]), new Date('2031-04-11T10:00:00'));
  assert.equal(l.valido, true);
  assert.equal(l.modo, 'dono');
  assert.equal(lerLinkDeHorarios(new URLSearchParams(link.split('?')[1]), new Date('2031-05-11T10:00:00')).motivo, 'vencido');
  assert.ok(url);
  const dados = { nome: 'Ana', whatsapp: '5581983259341', endereco: END, aparelhos, dono: true, autorizou: true };
  const app = linkDoPedidoNoApp('https://x/', dados);
  assert.match(app, /#\/dono\/oportunidades\/nova\?pedido=1&dono=1/);
  const v = lerPedidoDaConsulta(new URLSearchParams(app.split('?')[1]));
  assert.equal(v.dono, true);
  assert.equal(v.data, '');
  assert.match(mensagemDoPedido({ empresa: 'Meu Técnico', nome: 'Ana', whatsapp: '5581983259341', aparelhos, dono: true, linkApp: 'https://x/p' }), /Dono: abrir no app/);
});

test('cliente: bairro e estado são obrigatórios', () => {
  const r = validarPedidoDoCliente({ nome: 'Maria', whatsapp: '(81) 98325-9341', rua: 'Rua A', numero: '1', cidade: 'Recife' });
  assert.equal(r.erros.bairro, 'Digite o bairro.');
  assert.equal(r.erros.uf, 'Digite o estado (sigla), por exemplo SP.');
});

const cadastrados = [{ id: 'a1', nome: 'Quarto', tipo: 'split', btus: 12000 }, { id: 'a2', nome: 'Sala', tipo: 'split', btus: 9000 }, { id: 'a3', nome: 'X', tipo: 'janela', btus: 18000 }];

test('sugerirAparelhos (Pacote 76): só quando há UM ar condicionado cadastrado com aquela capacidade; sem repetir', () => {
  const itens = [{ equipamento: 'Ar condicionado', btus: 12000 }, { equipamento: 'Ar condicionado', btus: 12000 }, { equipamento: 'Ar condicionado', btus: 9000 }, { equipamento: 'Geladeira', btus: null }, { equipamento: 'Ar condicionado', btus: null }];
  assert.deepEqual(sugerirAparelhos(itens, cadastrados), ['a1', '', 'a2', '', '']);
  assert.deepEqual(itensParaEscolher(itens, cadastrados), [false, false, false, false, false]);
});

test('Pacote 76: dois ou mais aparelhos iguais → o app não adivinha (o administrador escolhe)', () => {
  const dois = [...cadastrados, { id: 'a4', nome: 'Quarto do casal', tipo: 'split', btus: 12000 }];
  const itens = [{ equipamento: 'Ar condicionado', btus: 12000 }, { equipamento: 'Ar condicionado', btus: 9000 }];
  assert.deepEqual(sugerirAparelhos(itens, dois), ['', 'a2']);
  assert.deepEqual(itensParaEscolher(itens, dois), [true, false]);
});

test('Pacote 76: aparelho criado pelo pedido mostra o equipamento no lugar de "Outro"; BTUs só no ar condicionado', () => {
  const ar = { nome: 'Aparelho 1', tipo: 'outro', btus: 9000, descricao: 'Equipamento: Ar condicionado. Dificuldade de acesso: Médio' };
  const gel = { nome: 'Aparelho 2', tipo: 'outro', btus: 7000, descricao: 'Equipamento: Geladeira' };
  assert.equal(equipamentoDoAparelho(ar), 'Ar condicionado');
  assert.equal(equipamentoDoAparelho(gel), 'Geladeira');
  assert.equal(equipamentoDoAparelho({ tipo: 'split' }), 'Ar condicionado');
  assert.equal(equipamentoDoAparelho({ tipo: 'outro', descricao: '' }), '');
  assert.equal(resumoDoAparelho(ar), 'Aparelho 1 · Ar condicionado · 9.000 BTUs');
  assert.equal(resumoDoAparelho(gel), 'Aparelho 2 · Geladeira');
  assert.equal(descricaoTecnica(gel), 'Geladeira');
  assert.equal(tituloDoAparelho({ ...gel, nome: '' }), 'Geladeira');
  assert.equal(resumoDoAparelho({ nome: 'Sala', tipo: 'split', btus: 12000 }), 'Sala · Split (parede) · 12.000 BTUs');
  assert.equal(resumoDoAparelho({ nome: 'X', tipo: 'outro', btus: null, descricao: '' }), 'X · Outro');
});

test('Pacote 76: Manutenção corretiva não liga à Manutenção preventiva da empresa', () => {
  const t2 = [{ id: 'p', nome: 'Manutenção preventiva' }, { id: 'c', nome: 'Manutenção corretiva' }];
  assert.equal(tipoDoServicoDoCliente('Manutenção preventiva', t2).id, 'p');
  assert.equal(tipoDoServicoDoCliente('Manutenção corretiva (conserto)', [t2[0]]), null);
  assert.equal(tipoDoServicoDoCliente('Manutenção corretiva (conserto)', t2), null);
});

const tipos = [{ id: 't1', nome: 'Limpeza' }, { id: 't2', nome: 'Instalação de split' }, { id: 't3', nome: 'Manutenção preventiva', ativo: false }, { id: 't4', nome: 'Carga de gás' }];

test('tipoDoServicoDoCliente: nome igual ou Limpeza/Instalação/Manutenção parecida; Outros nunca; inativo não vale', () => {
  assert.equal(tipoDoServicoDoCliente('Limpeza', tipos).id, 't1');
  assert.equal(tipoDoServicoDoCliente('Instalação', tipos).id, 't2');
  assert.equal(tipoDoServicoDoCliente('Carga de gás', tipos).id, 't4');
  assert.equal(tipoDoServicoDoCliente('Manutenção preventiva', tipos), null);
  assert.equal(tipoDoServicoDoCliente('Outros', tipos), null);
});

test('gruposDoPedido: junta o mesmo aparelho; o que não tem tipo e a dificuldade vão escritos', () => {
  const itens = [
    { equipamento: 'Ar condicionado', servicos: ['Limpeza', 'Reinstalação'], outros: '', dificuldade: 'dificil' },
    { equipamento: 'Geladeira', servicos: ['Outros'], outros: 'barulho', dificuldade: '' },
    { equipamento: 'Ar condicionado', servicos: ['Instalação'], outros: '', dificuldade: '' },
  ];
  assert.deepEqual(gruposDoPedido(itens, ['a1', 'a2', 'a1'], tipos), [
    { aparelhoId: 'a1', tipoIds: ['t1', 't2'], obs: 'Pedido do cliente: Reinstalação\nDificuldade de acesso: Difícil' },
    { aparelhoId: 'a2', tipoIds: [], obs: 'Pedido do cliente: Outros: barulho' },
  ]);
});

test('gruposPorEquipamento e fichaDoPedido: nova oportunidade já preenchida; serviço fora da lista vai na descrição', () => {
  const ap = [...aparelhos, { equipamento: 'Ar condicionado', btus: null, dificuldade: 'dificil', servicos: ['Limpeza', 'Troca de capacitor'], outros: '' }];
  const g = gruposPorEquipamento(ap);
  assert.equal(g.length, 2);
  assert.equal(g[0].aparelhos.length, 2);
  assert.equal(g[0].dificuldade, 'dificil');
  const pedido = { nome: 'Ana', whatsapp: '5581983259341', endereco: END, referencia: 'portão', autorizou: true };
  const f = fichaDoPedido(pedido, g[0], CATALOGO_PADRAO, () => ({ nome: 'Recife', lat: -8.05, lng: -34.9 }));
  assert.equal(f.equipamento, 'Ar condicionado');
  assert.deepEqual(f.servicos, ['Limpeza', 'Manutenção preventiva', 'Outros']);
  assert.equal(f.descricao, 'Troca de capacitor');
  assert.equal(f.aparelhos, '2');
  assert.equal(f.acesso, 'dificil');
  assert.equal(f.cidade, 'Recife');
  assert.equal(f.lat, '-8.05');
  assert.equal(f.consentimento, true);
  const o = fichaDoPedido(pedido, { equipamento: 'Adega', aparelhos: [{}], servicos: ['Outros'], dificuldade: '', outros: ['não gela'] }, CATALOGO_PADRAO);
  assert.equal(o.equipamento, 'Outro');
  assert.equal(o.equipamentoOutro, 'Adega');
  assert.equal(o.descricao, 'não gela');
});

import { servicosSemTipo, catalogoComServicosDoPedido } from '../../public/js/dominio/pedido-aparelhos.js';
import { CATALOGO_PADRAO as CAT77, servicosDoEquipamento as sde77 } from '../../public/js/dominio/catalogo-servicos.js';
test('Pacote 77/80: servicosSemTipo lista só o que não tem tipo NO EQUIPAMENTO do aparelho, sem repetir nem "Outros"', () => {
  const tipos = [{ id: 'l', nome: 'Limpeza' }];
  const ar = 'Ar condicionado';
  const itens = [{ equipamento: ar, servicos: ['Limpeza', 'Troca de compressor', 'Outros'] }, { equipamento: ar, servicos: ['troca de compressor', 'Manutenção corretiva (conserto)'] }];
  assert.deepEqual(servicosSemTipo(itens, tipos), [{ nome: 'Troca de compressor', equipamento: ar }, { nome: 'Manutenção corretiva (conserto)', equipamento: ar }]);
  assert.deepEqual(servicosSemTipo(itens, [...tipos, { id: 'c', nome: 'Troca de compressor' }, { id: 'm', nome: 'Manutenção corretiva (conserto)' }]), []);
  // Pacote 80: a "Limpeza" do ar condicionado não vale para a geladeira.
  assert.deepEqual(servicosSemTipo([{ equipamento: 'Geladeira', servicos: ['Limpeza'] }], tipos), [{ nome: 'Limpeza', equipamento: 'Geladeira' }]);
  assert.deepEqual(servicosSemTipo([{ equipamento: 'Geladeira', servicos: ['Limpeza'] }], [{ id: 'g', nome: 'Limpeza', equipamento: 'Geladeira' }]), []);
});
test('Pacote 77: dono — serviço novo entra no equipamento do catálogo; equipamento desconhecido não', () => {
  const eq = CAT77.find((i) => i.nome !== 'Ar condicionado').nome;
  const r = catalogoComServicosDoPedido(CAT77, { equipamento: eq, servicos: ['Troca de placa especial'] });
  assert.deepEqual(r.adicionados, ['Troca de placa especial']);
  assert.ok(sde77(r.catalogo, eq).includes('Troca de placa especial'));
  assert.equal(catalogoComServicosDoPedido(r.catalogo, { equipamento: eq, servicos: ['Troca de placa especial'] }).adicionados.length, 0);
  assert.equal(catalogoComServicosDoPedido(CAT77, { equipamento: 'Fogão', servicos: ['X1'] }).adicionados.length, 0);
});
