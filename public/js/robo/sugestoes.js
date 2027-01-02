// =============================================================================
// SUGESTÕES DE PERGUNTAS POR TELA (Pacote 113)
// =============================================================================
// Os botões de pergunta do robô mostram SÓ o que pertence à tela em que a pessoa está (e ao perfil dela). Nunca enchimento.
// Chave = id da entrada em biblioteca.js; valor = perguntas curtas e úteis, escritas com os nomes reais da tela.
// Entrada sem lista aqui usa as 2 primeiras `perguntas` dela. Teste (robo.test.mjs) garante que cada sugestão leva à resposta da própria tela.
// COMO ATUALIZAR: mudou ou criou uma tela/funcionalidade → revise esta lista junto com a biblioteca (CLAUDE.md).
// =============================================================================

export const SUGESTOES = {
  'clientes-cadastrar': ['Como cadastrar um cliente?', 'Posso cadastrar falando?'],
  'clientes-ficha': ['Como encontrar um cliente?', 'Como ligar para o cliente?'],
  'clientes-editar': ['Como editar o cadastro do cliente?', 'Como mudar o endereço do cliente?', 'Como excluir cliente?'],
  aparelhos: ['Como cadastrar um aparelho?', 'Como editar aparelho?'],
  'agenda-ver': ['Onde vejo a agenda?', 'Como ver os serviços de hoje?'],
  agendar: ['Como criar um agendamento?', 'Como marcar um horário para o cliente?'],
  'tecnico-nao-agenda': ['Como agendar um serviço?', 'Como reagendar um serviço?'],
  'agendamento-pagina': ['O que posso fazer na página do agendamento?', 'Como iniciar o serviço?', 'Como trocar o técnico do serviço?'],
  'agendamento-reagendar-cancelar': ['Como reagendar um serviço?', 'Como cancelar um agendamento?'],
  concluir: ['Como concluir um serviço?', 'Como lançar o valor pago?', 'Como adicionar material ou desconto?'],
  historico: ['Onde vejo os serviços concluídos?'],
  'servicos-lista': ['Como ver os serviços por situação?', 'Quem está devendo?', 'Como registrar que recebi?'],
  'esperando-conclusao': ['O que é esperando conclusão?'],
  retornos: ['Como funcionam os retornos?', 'Como adiar um retorno?'],
  desempenho: ['Como vejo o desempenho dos técnicos?'],
  financeiro: ['O que é Recebido e A receber?', 'O que é Custo e Lucro?', 'Por que o lucro é menor que o recebido?'],
  orcamento: ['Como fazer um orçamento?', 'Como enviar orçamento ao cliente?'],
  ferramentas: ['Quais ferramentas o app tem?'],
  btu: ['Como calcular os BTUs?'],
  'ferramentas-tecnicas': ['Como calcular o superaquecimento?', 'Como converter pressão?'],
  'horarios-enviar': ['Como mandar horários livres para o cliente?'],
  'cliente-pedido': ['Como peço um atendimento?', 'Como enviar meu pedido?'],
  administrativa: ['O que tem na Administrativa?'],
  'tipos-servico': ['Como cadastrar um novo tipo de serviço?', 'Como definir o preço de um serviço?'],
  equipe: ['Como cadastro um técnico?', 'Como libero valores para o técnico?'],
  'folgas-expediente': ['Como marcar folga de um técnico?', 'Como definir o horário de funcionamento?'],
  configuracoes: ['Como mudo o nome da empresa?', 'Como edito a mensagem do WhatsApp?'],
  plano: ['Qual o limite de clientes?', 'Como mudar de plano?'],
  backup: ['Como fazer backup?', 'Como restaurar meus dados?'],
  conta: ['Como trocar a senha?', 'Como sair do app?'],
  prestadores: ['O que são prestadores?', 'O que é oportunidade?'],
  'pedido-cliente': ['O cliente mandou um pedido, e agora?'],
  dono: ['O que o dono do app faz?', 'Como ativar o plano de uma empresa?'],
  acesso: ['Esqueci minha senha', 'Como criar uma conta?'],
  termos: ['Onde leio os termos de uso?'],
  'robo-preencher': ['Posso preencher falando?'],
  inicio: ['Como uso o aplicativo?', 'O que tem no menu?'],
};

/** Entradas que não entram nos botões da tela (ficam só em "Outras dúvidas"): dúvidas sobre o próprio robô. */
export const SEM_BOTAO_NA_TELA = new Set(['robo-voz']);
