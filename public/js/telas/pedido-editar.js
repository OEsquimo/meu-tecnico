// =============================================================================
// /agendar/pedido-editar e /dono/oportunidades/pedido-editar — "Editar pedido" do cliente (Pacote 78)
// =============================================================================
// O pedido que o cliente mandou pode ser corrigido por quem o recebe: o administrador (antes de agendar) e o dono (antes
// de criar a oportunidade). É o MESMO formulário em passos da página do cliente: aparelhos, serviços, dificuldade e dados de
// contato, já preenchidos. Ao terminar ("Salvar pedido") o pedido corrigido SUBSTITUI o original: volta para a tela de
// onde veio com o pedido novo. A autorização do cliente continua valendo. Dia e horário não mudam aqui (o administrador
// escolhe em "Quando"). Sem rascunho: sair perde as mudanças.
// =============================================================================

import { contextoDoUsuario } from './servicos-comum.js';
import { catalogoDaEmpresa, catalogoPadraoDoApp } from '../servicos/catalogo.js';
import { lerPedidoDaConsulta, consultaDoPedido, servicosDosAparelhos } from '../dominio/link-horarios.js';
import { blocoDoAparelho } from '../dominio/pedido-aparelhos.js';
import { nomesDosEquipamentos, paraOCliente } from '../dominio/catalogo-servicos.js';
import { formatarTelefone } from '../dominio/telefone.js';
import { html, mostrar, aoClicar } from '../nucleo/ui.js';
import { estadoVazio } from '../nucleo/componentes.js';
import { criarPassos } from './_pedido-passos.js';

export default async function montar(ctx) {
  const { raiz, consulta } = ctx;
  const pedido = lerPedidoDaConsulta(consulta);
  const dono = consulta.get('dono') === '1';
  const origem = dono ? '/dono/oportunidades/nova' : '/agendar';
  if (!pedido) {
    mostrar(raiz, estadoVazio({ icone: 'alerta', titulo: 'Pedido não encontrado', texto: 'Volte e abra o pedido do cliente de novo.' }));
    return undefined;
  }
  mostrar(raiz, html`<p class="texto-suave" role="status">Abrindo o pedido…</p>`);
  let catalogo;
  try {
    catalogo = dono ? paraOCliente(await catalogoPadraoDoApp()) : (await catalogoDaEmpresa(contextoDoUsuario().empresaId)).efetivo;
  } catch (erro) {
    mostrar(raiz, estadoVazio({ icone: 'alerta', titulo: 'Não consegui abrir o pedido', texto: 'Tente de novo em instantes.' }));
    return undefined;
  }
  if (!ctx.ativo()) return undefined;

  const voltar = (p) => {
    const q = consultaDoPedido({ data: p.data, hora: p.hora, nome: p.nome, whatsapp: p.whatsapp, endereco: p.endereco, referencia: p.referencia, servicos: p.servicos, aparelhos: p.aparelhos, autorizou: p.autorizou, dono });
    ctx.ir(`${origem}?${q}`, { substituir: true }); // o pedido corrigido substitui o original (Voltar não reabre a edição)
  };
  const e = pedido.endereco || {};
  const equipamentos = nomesDosEquipamentos(catalogo);
  const passos = criarPassos({
    raiz, catalogo, modoDono: dono, pedeAparelhos: Boolean(pedido.aparelhos?.length), quando: null, temConferir: false, rotuloFinal: 'Salvar pedido',
    marca: 'Editar pedido do cliente',
    mensagemSair: 'Se sair, as mudanças no pedido se perdem.',
    blocos: (pedido.aparelhos || []).map((a) => blocoDoAparelho(a, equipamentos)),
    valores: {
      nome: pedido.nome, whatsapp: formatarTelefone(pedido.whatsapp), rua: e.rua || '', numero: e.numero || '', complemento: e.complemento || '',
      bairro: e.bairro || '', cidade: e.cidade || '', uf: e.uf || '', referencia: pedido.referencia || '',
    },
    coordenadas: Number.isFinite(e.lat) && Number.isFinite(e.lng) ? { lat: e.lat, lng: e.lng } : null,
    desenharConferir: ({ aparelhos, r }) => {
      voltar({
        ...pedido, nome: r.dados.nome, whatsapp: r.dados.whatsapp, endereco: r.dados.endereco, referencia: r.dados.referencia,
        aparelhos: aparelhos.length ? aparelhos : pedido.aparelhos, servicos: aparelhos.length ? servicosDosAparelhos(aparelhos) : pedido.servicos,
      });
    },
    aoSair: () => voltar(pedido),
  });
  passos.iniciar();
  const desligarCampos = passos.ligar();
  const desligar = aoClicar(raiz, { ...passos.acoes });
  return () => { desligar(); desligarCampos(); };
}
