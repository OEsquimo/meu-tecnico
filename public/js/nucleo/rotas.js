// =============================================================================
// ROTAS — a lista de TODAS as telas do aplicativo e quem pode abrir cada uma
// =============================================================================
// O app usa endereços com "#" (ex.: #/clientes, #/cliente/abc123). Assim o
// Firebase Hosting serve sempre o mesmo index.html e nada quebra ao recarregar.
//
// Campos de cada rota:
//   padrao   : caminho; ":nome" é um parâmetro (ex.: '/cliente/:id')
//   carregar : abre o arquivo da tela só quando precisa (app abre mais rápido)
//   acesso   : 'publico' | 'logado' | 'membro' | 'admin' | 'clientes' | 'dono'
//   menu     : qual aba do menu do topo fica destacada (ou null)
//   titulo   : nome que aparece na aba do navegador
//   permiteLogado : rota pública que também funciona com login (termos, convite)
//   extras   : valores fixos enviados para a tela (ex.: qual documento legal)
//
// "decidirAcesso" é uma função pura (fácil de testar): diz se a tela pode abrir
// agora ou para onde redirecionar.
// =============================================================================

import { acessoPermitido, podeGerirClientes, ehAdmin, ehAdminMesmoBloqueado, ehTecnico } from './permissoes.js';

export const ROTAS = [
  // ---- Sem login ----
  { padrao: '/entrar', carregar: () => import('../telas/entrar.js'), acesso: 'publico', menu: null, titulo: 'Entrar' },
  { padrao: '/criar-conta', carregar: () => import('../telas/criar-conta.js'), acesso: 'publico', menu: null, titulo: 'Criar conta' },
  { padrao: '/recuperar-senha', carregar: () => import('../telas/recuperar-senha.js'), acesso: 'publico', menu: null, titulo: 'Recuperar senha' },
  { padrao: '/convite/:empresaId/:equipeId', carregar: () => import('../telas/convite.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Convite' },
  { padrao: '/termos', carregar: () => import('../telas/documento-legal.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Termos de uso', extras: { documento: 'termos' } },
  { padrao: '/horarios', carregar: () => import('../telas/horarios-cliente.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Escolher dia e horário' },
  { padrao: '/h/:codigo', carregar: () => import('../telas/horarios-cliente.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Escolher dia e horário' },
  { padrao: '/btu', carregar: () => import('../telas/btu.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Calculadora de BTUs', extras: { cliente: true } },
  { padrao: '/q/:codigo', carregar: () => import('../telas/orcamento-cliente.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Seu orçamento' },
  { padrao: '/b/:codigo', carregar: () => import('../telas/btu.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Calculadora de BTUs', extras: { cliente: true } },
  { padrao: '/m/:codigo', carregar: () => import('../telas/mapa-curto.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Abrir o mapa' },
  { padrao: '/privacidade', carregar: () => import('../telas/documento-legal.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Privacidade', extras: { documento: 'privacidade' } },

  // ---- Logado, mas sem empresa / bloqueado ----
  { padrao: '/vinculo', carregar: () => import('../telas/sem-vinculo.js'), acesso: 'logado', menu: null, titulo: 'Concluir cadastro' },
  { padrao: '/acesso-bloqueado', carregar: () => import('../telas/aviso-conta.js'), acesso: 'logado', menu: null, titulo: 'Acesso bloqueado', extras: { tipo: 'usuario' } },
  { padrao: '/conta-bloqueada', carregar: () => import('../telas/aviso-conta.js'), acesso: 'logado', menu: null, titulo: 'Conta bloqueada', extras: { tipo: 'conta' } },

  // ---- Administrador e técnico ----
  { padrao: '/', carregar: () => import('../telas/inicio.js'), acesso: 'membro', menu: 'inicio', titulo: 'Início' },
  { padrao: '/agenda', carregar: () => import('../telas/agenda.js'), acesso: 'membro', menu: 'agenda', titulo: 'Agenda' },
  { padrao: '/servico/:id', carregar: () => import('../telas/servico.js'), acesso: 'membro', menu: 'agenda', titulo: 'Serviço' },
  { padrao: '/servico/:id/valor', carregar: () => import('../telas/valor-servico.js'), acesso: 'admin', menu: 'agenda', titulo: 'Valor do serviço' },
  { padrao: '/informar/:id', carregar: () => import('../telas/informar-redirecionar.js'), acesso: 'membro', menu: 'agenda', titulo: 'Aparelhos e serviços' },
  { padrao: '/concluir/:id', carregar: () => import('../telas/concluir-servico.js'), acesso: 'membro', menu: 'agenda', titulo: 'Concluir serviço' },
  { padrao: '/historico', carregar: () => import('../telas/historico.js'), acesso: 'membro', menu: 'historico', titulo: 'Serviços concluídos' },
  { padrao: '/aparelho/:id/editar', carregar: () => import('../telas/aparelho-form.js'), acesso: 'membro', menu: null, titulo: 'Aparelho' },
  { padrao: '/cliente/:clienteId/aparelho/novo', carregar: () => import('../telas/aparelho-form.js'), acesso: 'membro', menu: null, titulo: 'Novo aparelho' },
  { padrao: '/conta', carregar: () => import('../telas/conta.js'), acesso: 'membro', menu: 'conta', titulo: 'Minha conta' },
  { padrao: '/ferramentas', carregar: () => import('../telas/ferramentas.js'), acesso: 'membro', menu: null, titulo: 'Ferramentas' },

  // ---- Clientes (administrador; técnico só se liberado) ----
  { padrao: '/clientes', carregar: () => import('../telas/clientes.js'), acesso: 'clientes', menu: 'clientes', titulo: 'Clientes' },
  { padrao: '/cliente/novo', carregar: () => import('../telas/cliente-form.js'), acesso: 'clientes', menu: 'clientes', titulo: 'Novo cliente' },
  { padrao: '/cliente/:id', carregar: () => import('../telas/cliente.js'), acesso: 'clientes', menu: 'clientes', titulo: 'Cliente' },
  { padrao: '/cliente/:id/editar', carregar: () => import('../telas/cliente-form.js'), acesso: 'clientes', menu: 'clientes', titulo: 'Editar cliente' },

  // ---- Só administrador ----
  { padrao: '/agendar', carregar: () => import('../telas/agendar.js'), acesso: 'admin', menu: 'agenda', titulo: 'Agendar serviço' },
  { padrao: '/agendar/pedido-editar', carregar: () => import('../telas/pedido-editar.js'), acesso: 'admin', menu: 'agenda', titulo: 'Editar pedido' },
  { padrao: '/servico/:id/editar', carregar: () => import('../telas/agendar.js'), acesso: 'admin', menu: 'agenda', titulo: 'Editar agendamento' },
  { padrao: '/servicos', carregar: () => import('../telas/servicos-lista.js'), acesso: 'admin', menu: 'servicos', titulo: 'Serviços' },
  { padrao: '/retornos', carregar: () => import('../telas/retornos.js'), acesso: 'admin', menu: null, titulo: 'Retornos' },
  { padrao: '/financeiro', carregar: () => import('../telas/financeiro.js'), acesso: 'admin', menu: 'financeiro', titulo: 'Financeiro' },
  { padrao: '/esperando-conclusao', carregar: () => import('../telas/esperando-conclusao.js'), acesso: 'admin', menu: null, titulo: 'Esperando conclusão' },
  { padrao: '/desempenho', carregar: () => import('../telas/desempenho.js'), acesso: 'admin', menu: null, titulo: 'Desempenho' },
  { padrao: '/p/:codigo', carregar: () => import('../telas/pedido-curto.js'), acesso: 'admin', menu: null, titulo: 'Pedido do cliente' },
  { padrao: '/ferramentas/btu', carregar: () => import('../telas/btu.js'), acesso: 'membro', menu: null, titulo: 'Calculadora de BTUs' },
  { padrao: '/ferramentas/superaquecimento', carregar: () => import('../telas/superaquecimento.js'), acesso: 'membro', menu: null, titulo: 'Superaquecimento e sub-resfriamento' },
  { padrao: '/ferramentas/ajuda', carregar: () => import('../telas/ajuda-tecnica.js'), acesso: 'membro', menu: null, titulo: 'Ajuda técnico' },
  { padrao: '/ferramentas/conversor', carregar: () => import('../telas/conversor.js'), acesso: 'membro', menu: null, titulo: 'Conversor de unidades' },
  { padrao: '/ferramentas/orcamento', carregar: () => import('../telas/orcamentos.js'), acesso: 'admin', menu: null, titulo: 'Orçamento' },
  { padrao: '/ferramentas/orcamento/novo', carregar: () => import('../telas/orcamento-editar.js'), acesso: 'admin', menu: null, titulo: 'Novo orçamento' },
  { padrao: '/ferramentas/orcamento/:id', carregar: () => import('../telas/orcamento-editar.js'), acesso: 'admin', menu: null, titulo: 'Editar orçamento' },
  { padrao: '/ferramentas/orcamento/:id/previa', carregar: () => import('../telas/orcamento-previa.js'), acesso: 'admin', menu: null, titulo: 'Prévia do orçamento' },
  { padrao: '/ferramentas/horarios', carregar: () => import('../telas/enviar-horarios.js'), acesso: 'admin', menu: null, titulo: 'Enviar horários ao cliente' },
  { padrao: '/administrativa', carregar: () => import('../telas/administrativa.js'), acesso: 'admin', menu: null, titulo: 'Administrativa' },
  { padrao: '/tipos-servico', carregar: () => import('../telas/tipos-servico.js'), acesso: 'admin', menu: null, titulo: 'Tipos de serviço' },
  { padrao: '/tipos-servico/area/:nome', carregar: () => import('../telas/tipos-servico.js'), acesso: 'admin', menu: null, titulo: 'Serviços do equipamento' },
  { padrao: '/tipos-servico/novo', carregar: () => import('../telas/tipo-servico-form.js'), acesso: 'admin', menu: null, titulo: 'Novo tipo de serviço' },
  { padrao: '/tipos-servico/:id', carregar: () => import('../telas/tipo-servico-form.js'), acesso: 'admin', menu: null, titulo: 'Tipo de serviço' },
  { padrao: '/equipe', carregar: () => import('../telas/equipe.js'), acesso: 'admin', menu: null, titulo: 'Equipe' },
  { padrao: '/equipe/novo', carregar: () => import('../telas/funcionario-form.js'), acesso: 'admin', menu: null, titulo: 'Novo funcionário' },
  { padrao: '/equipe/convite/:id', carregar: () => import('../telas/convite-criado.js'), acesso: 'admin', menu: null, titulo: 'Convite' },
  { padrao: '/equipe/eu', carregar: () => import('../telas/administrador.js'), acesso: 'admin', menu: null, titulo: 'Meus dados' },
  { padrao: '/equipe/:id', carregar: () => import('../telas/funcionario.js'), acesso: 'admin', menu: null, titulo: 'Funcionário' },
  { padrao: '/folgas', carregar: () => import('../telas/folgas-equipe.js'), acesso: 'admin', menu: null, titulo: 'Folgas da equipe' },
  { padrao: '/folgas/:id', carregar: () => import('../telas/folgas-equipe.js'), acesso: 'admin', menu: null, titulo: 'Folgas da equipe' },
  { padrao: '/expediente', carregar: () => import('../telas/expediente.js'), acesso: 'admin', menu: null, titulo: 'Horário de funcionamento' },
  { padrao: '/configuracoes', carregar: () => import('../telas/configuracoes.js'), acesso: 'admin', menu: null, titulo: 'Configurações' },
  { padrao: '/plano', carregar: () => import('../telas/meu-plano.js'), acesso: 'admin', menu: null, titulo: 'Meu plano' },
  { padrao: '/plano/pedir/:planoId', carregar: () => import('../telas/pedido-plano.js'), acesso: 'admin', menu: null, titulo: 'Pedido de plano' },
  { padrao: '/backup', carregar: () => import('../telas/backup.js'), acesso: 'admin', menu: null, titulo: 'Backup' },

  // ---- Prestadores (Beta, Pacote 52): só o administrador; liberado para todos os planos ----
  { padrao: '/prestadores', carregar: () => import('../telas/prestadores.js'), acesso: 'admin', menu: null, titulo: 'Prestadores' },
  { padrao: '/o/:id', carregar: () => import('../telas/oportunidade.js'), acesso: 'admin', menu: null, titulo: 'Oportunidade' },
  { padrao: '/prestadores/perfil', carregar: () => import('../telas/prestador-perfil.js'), acesso: 'admin', menu: null, titulo: 'Meu perfil de prestador' },

  // ---- Painel do dono do aplicativo ----
  { padrao: '/dono', carregar: () => import('../telas/dono-resumo.js'), acesso: 'dono', menu: 'resumo', menuTipo: 'dono', titulo: 'Painel do dono' },
  { padrao: '/dono/planos', carregar: () => import('../telas/dono-planos.js'), acesso: 'dono', menu: 'planos', menuTipo: 'dono', titulo: 'Planos' },
  { padrao: '/dono/contas', carregar: () => import('../telas/dono-contas.js'), acesso: 'dono', menu: 'contas', menuTipo: 'dono', titulo: 'Contas' },
  { padrao: '/dono/pedidos', carregar: () => import('../telas/dono-pedidos.js'), acesso: 'dono', menu: 'pedidos', menuTipo: 'dono', titulo: 'Pedidos de plano' },
  { padrao: '/dono/pedidos/:id', carregar: () => import('../telas/dono-pedido.js'), acesso: 'dono', menu: 'pedidos', menuTipo: 'dono', titulo: 'Pedido de plano' },
  { padrao: '/dono/prestadores', carregar: () => import('../telas/dono-prestadores.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Prestadores' },
  { padrao: '/dono/propagandas', carregar: () => import('../telas/dono-propagandas.js'), acesso: 'dono', menu: 'propagandas', menuTipo: 'dono', titulo: 'Propaganda' },
  { padrao: '/dono/oportunidades', carregar: () => import('../telas/dono-oportunidades.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Oportunidades' },
  { padrao: '/dono/tipos-servico', carregar: () => import('../telas/tipos-servico.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Tipos de serviço', extras: { escopo: 'dono' } },
  { padrao: '/dono/tipos-servico/area/:nome', carregar: () => import('../telas/tipos-servico.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Serviços do equipamento', extras: { escopo: 'dono' } },
  { padrao: '/dono/tipos-servico/novo', carregar: () => import('../telas/tipo-servico-form.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Novo serviço', extras: { escopo: 'dono' } },
  { padrao: '/dono/tipos-servico/:id', carregar: () => import('../telas/tipo-servico-form.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Editar serviço', extras: { escopo: 'dono' } },
  { padrao: '/dono/oportunidades/pedido-editar', carregar: () => import('../telas/pedido-editar.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Editar pedido' },
  { padrao: '/dono/oportunidades/nova', carregar: () => import('../telas/dono-oportunidade-nova.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Nova oportunidade' },
  { padrao: '/dono/oportunidades/:id', carregar: () => import('../telas/dono-oportunidade.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Oportunidade' },
  { padrao: '/dono/prestadores/novo', carregar: () => import('../telas/dono-prestador-form.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Novo prestador' },
  { padrao: '/dono/prestadores/:id/editar', carregar: () => import('../telas/dono-prestador-form.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Editar prestador' },
  { padrao: '/dono/prestadores/:id', carregar: () => import('../telas/dono-prestador.js'), acesso: 'dono', menu: 'prestadores', menuTipo: 'dono', titulo: 'Prestador' },
];

/** Tela para endereços que não existem. */
export const ROTA_NAO_ENCONTRADA = {
  padrao: '*', carregar: () => import('../telas/nao-encontrada.js'), acesso: 'publico', permiteLogado: true, menu: null, titulo: 'Página não encontrada',
};

/** Compara "/cliente/abc" com "/cliente/:id" e devolve { id: 'abc' } (ou null se não bate). */
export function casarPadrao(padrao, caminho) {
  const a = padrao.split('/').filter(Boolean);
  const b = caminho.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].startsWith(':')) {
      try {
        params[a[i].slice(1)] = decodeURIComponent(b[i]);
      } catch {
        return null;
      }
    } else if (a[i] !== b[i]) {
      return null;
    }
  }
  return params;
}

/** Acha a rota do caminho. Rotas fixas ('/cliente/novo') vencem as com parâmetro ('/cliente/:id'). */
export function resolverRota(caminho) {
  const candidatas = [];
  for (const rota of ROTAS) {
    const params = casarPadrao(rota.padrao, caminho);
    if (params) candidatas.push({ rota, params });
  }
  candidatas.sort((x, y) => Object.keys(x.params).length - Object.keys(y.params).length);
  return candidatas[0] || { rota: ROTA_NAO_ENCONTRADA, params: {} };
}

/**
 * Decide se a rota pode abrir agora.
 * Retorna { tipo: 'ok' } | { tipo: 'aguardar' } | { tipo: 'erro' }
 *       | { tipo: 'redirecionar', para, aviso? }
 */
export function decidirAcesso(rota, s) {
  const estado = s.estado;
  if (estado === 'iniciando' || estado === 'carregando') return { tipo: 'aguardar' };
  if (estado === 'erro') return { tipo: 'erro' };

  const aberta = rota.acesso === 'publico' && rota.permiteLogado;

  if (estado === 'visitante') {
    return rota.acesso === 'publico' ? { tipo: 'ok' } : { tipo: 'redirecionar', para: '/entrar' };
  }
  if (estado === 'sem-vinculo') {
    return aberta || rota.padrao === '/vinculo' ? { tipo: 'ok' } : { tipo: 'redirecionar', para: '/vinculo' };
  }
  if (estado === 'dono') {
    if (aberta || rota.acesso === 'dono' || rota.padrao === '/vinculo') return { tipo: 'ok' };
    return { tipo: 'redirecionar', para: '/dono' };
  }
  if (estado === 'usuario-bloqueado') {
    return aberta || rota.padrao === '/acesso-bloqueado' ? { tipo: 'ok' } : { tipo: 'redirecionar', para: '/acesso-bloqueado' };
  }
  if (estado === 'conta-bloqueada') {
    // Mesmo bloqueada, a empresa pode baixar seus dados (direito de portabilidade — LGPD).
    const liberada = aberta || rota.padrao === '/conta-bloqueada'
      || (ehAdminMesmoBloqueado(s) && (rota.padrao === '/backup' || rota.padrao === '/conta'));
    return liberada ? { tipo: 'ok' } : { tipo: 'redirecionar', para: '/conta-bloqueada' };
  }

  // estado === 'pronto'
  if (rota.acesso === 'publico' && !rota.permiteLogado) {
    return { tipo: 'redirecionar', para: s.papel ? '/' : '/entrar' };
  }
  if (rota.acesso === 'logado') return { tipo: 'redirecionar', para: '/' };
  if (!acessoPermitido(rota.acesso, s)) {
    return { tipo: 'redirecionar', para: '/', aviso: 'Você não tem acesso a esta tela.' };
  }
  return { tipo: 'ok' };
}

/** Itens do menu do topo conforme o papel. */
export function itensDoMenu(s, tipo = 'principal') {
  if (tipo === 'dono') {
    return [
      { id: 'resumo', rotulo: 'Resumo', href: '#/dono' },
      { id: 'planos', rotulo: 'Planos', href: '#/dono/planos' },
      { id: 'contas', rotulo: 'Contas', href: '#/dono/contas' },
      { id: 'pedidos', rotulo: 'Pedidos', href: '#/dono/pedidos' },
      { id: 'prestadores', rotulo: 'Prestadores', href: '#/dono/prestadores' },
      { id: 'propagandas', rotulo: 'Propaganda', href: '#/dono/propagandas' },
      // Pacote 53: conta que também tem empresa (administrador e dono) volta ao app dela por aqui.
      ...(s?.papel ? [{ id: 'meu-app', rotulo: 'Meu app', href: '#/' }] : []),
    ];
  }
  if (ehAdmin(s)) {
    return [
      { id: 'inicio', rotulo: 'Início', href: '#/' },
      { id: 'agenda', rotulo: 'Agenda', href: '#/agenda' },
      { id: 'servicos', rotulo: 'Serviços', href: '#/servicos' },
      { id: 'clientes', rotulo: 'Clientes', href: '#/clientes' },
      { id: 'financeiro', rotulo: 'Financeiro', href: '#/financeiro' },
    ];
  }
  if (ehTecnico(s)) {
    const itens = [
      { id: 'inicio', rotulo: 'Meus serviços', href: '#/' },
      { id: 'agenda', rotulo: 'Agenda', href: '#/agenda' },
      { id: 'historico', rotulo: 'Concluídos', href: '#/historico' },
    ];
    if (podeGerirClientes(s)) itens.splice(2, 0, { id: 'clientes', rotulo: 'Clientes', href: '#/clientes' });
    itens.push({ id: 'conta', rotulo: 'Conta', href: '#/conta' }); // onde o técnico sai do app
    return itens;
  }
  return [];
}
