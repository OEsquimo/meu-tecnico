// =============================================================================
// BIBLIOTECA DO TÉCNICO BOT — a única fonte das respostas do robô
// =============================================================================
// Cada entrada descreve UMA funcionalidade que existe no app. O robô nunca responde nada que não esteja aqui.
//
//   id        identificador do módulo (único)
//   modulo    categoria (aparece no teste de cobertura e nas sugestões)
//   titulo    nome da funcionalidade
//   tela      nome exato da tela no app (mostrado na resposta)
//   rotas     rotas (padrões de nucleo/rotas.js) em que esta entrada é prioridade; "/dono+" vale para /dono e todas as rotas abaixo dela
//   exclusivo true = só para quem NÃO é administrador (ex.: "o técnico não agenda")
//   perfis    quem pode receber a resposta: 'visitante' | 'tecnico' | 'admin' | 'dono' (administrador também recebe 'tecnico')
//   palavras  palavras-chave (sem acento, minúsculas)
//   perguntas perguntas equivalentes (ajudam a reconhecer a intenção)
//   resposta  texto curto; **negrito** marca o nome EXATO de botões e telas
//   passos    passo a passo (opcional)
//   versao    pacote em que a resposta foi conferida com o app (revisar quando a tela mudar)
//
// COMO ATUALIZAR (obrigatório a cada pacote que muda uma tela): veja docs/TECNICO-BOT.md.
// O teste testes/unitarios/robo.test.mjs falha se uma rota nova ficar sem entrada aqui.
// =============================================================================

export const BIBLIOTECA = [
  // ---------------------------------------------------------------- CLIENTES
  {
    id: 'clientes-cadastrar', modulo: 'Clientes', titulo: 'Cadastrar cliente', tela: 'Novo cliente',
    rotas: ['/cliente/novo'], perfis: ['tecnico', 'admin'],
    palavras: ['cliente', 'cadastrar', 'cadastro', 'novo', 'incluir', 'adicionar', 'registrar'],
    perguntas: ['como cadastrar um cliente', 'quero cadastrar um cliente novo', 'como adiciono um cliente', 'como incluir cliente'],
    resposta: 'Para cadastrar um cliente:',
    passos: ['Toque em **Clientes** no menu de cima.', 'Toque em **Novo cliente**.', 'Preencha os **Dados do cliente** (nome e WhatsApp) e o **Endereço**. Dá para usar **Buscar** (CEP), **Pegar minha localização** ou **Escolher dos contatos**.', 'Salve.'],
    nota: 'O técnico só cadastra cliente se o administrador liberar. O plano Grátis tem limite de clientes.',
    versao: 'p103',
  },
  {
    id: 'clientes-ficha', modulo: 'Clientes', titulo: 'Ficha do cliente e busca', tela: 'Clientes · Cliente',
    rotas: ['/clientes', '/cliente/:id'], perfis: ['tecnico', 'admin'],
    palavras: ['cliente', 'ficha', 'buscar', 'procurar', 'localizar', 'encontrar', 'achar', 'telefone', 'endereco', 'ligar', 'whatsapp'],
    perguntas: ['como encontrar um cliente', 'como procurar cliente', 'onde vejo os dados do cliente', 'como ligar para o cliente'],
    resposta: 'Em **Clientes** você vê a lista e pode procurar pelo nome. Ao tocar em um cliente abre a ficha, com **WhatsApp**, **Ligar**, **Ir até lá**, **Agendar serviço**, **Adicionar aparelho**, **Editar cliente** e **Excluir cliente**. Na ficha também ficam **Aparelhos** e **Agendamentos e serviços** daquele cliente.',
    versao: 'p103',
  },
  {
    id: 'clientes-editar', modulo: 'Clientes', titulo: 'Editar ou excluir cliente', tela: 'Editar cliente',
    rotas: ['/cliente/:id/editar'], perfis: ['tecnico', 'admin'],
    palavras: ['cliente', 'editar', 'alterar', 'mudar', 'corrigir', 'excluir', 'apagar', 'remover', 'endereco', 'outro endereco'],
    perguntas: ['como editar o cadastro do cliente', 'como mudar o endereço do cliente', 'como excluir cliente', 'cliente tem dois endereços'],
    resposta: 'Abra o cliente em **Clientes** e toque em **Editar cliente**. Lá você corrige nome e WhatsApp, e em **Endereço** pode usar **Adicionar outro endereço** (o cliente pode ter mais de um) ou **Remover**. Para apagar o cadastro, use **Excluir cliente** na ficha; o app pede confirmação.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- APARELHOS
  {
    id: 'aparelhos', modulo: 'Aparelhos', titulo: 'Cadastrar e editar aparelhos', tela: 'Novo aparelho · Aparelho',
    rotas: ['/cliente/:clienteId/aparelho/novo', '/aparelho/:id/editar'], perfis: ['tecnico', 'admin'],
    palavras: ['aparelho', 'ar condicionado', 'split', 'marca', 'modelo', 'serie', 'btu', 'instalacao', 'cadastrar', 'editar', 'adicionar'],
    perguntas: ['como cadastrar um aparelho', 'como adicionar aparelho ao cliente', 'como editar aparelho', 'cliente tem vários aparelhos'],
    resposta: 'Aparelhos ficam dentro do cliente. Abra o cliente em **Clientes** e toque em **Adicionar aparelho**. Marca, modelo, número de série e data de instalação são opcionais. Um cliente pode ter vários aparelhos. Para corrigir um aparelho, abra-o na seção **Aparelhos** da ficha do cliente.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- AGENDAMENTO
  {
    id: 'agenda-ver', modulo: 'Agendamentos', titulo: 'Agenda', tela: 'Agenda',
    rotas: ['/agenda'], perfis: ['tecnico', 'admin'],
    palavras: ['agenda', 'calendario', 'dia', 'hoje', 'amanha', 'ver', 'consultar', 'compromisso', 'disponibilidade', 'livre'],
    perguntas: ['onde vejo a agenda', 'como consultar o calendario', 'como ver os serviços de hoje', 'como ver os agendamentos do dia'],
    resposta: 'Toque em **Agenda** no menu de cima, escolha o dia no calendário e a lista mostra os serviços daquele dia. O técnico vê só os serviços em que ele é um dos técnicos. O administrador também vê o botão **Agendar hoje** (ou **Agendar em** e a data do dia escolhido).',
    versao: 'p103',
  },
  {
    id: 'agendar', modulo: 'Agendamentos', titulo: 'Agendar um serviço', tela: 'Agendar serviço',
    rotas: ['/agendar', '/agendar/pedido-editar'], perfis: ['admin'],
    palavras: ['agendar', 'agendamento', 'marcar', 'marcacao', 'servico', 'horario', 'limpeza', 'instalacao', 'visita', 'tecnico', 'cliente', 'data'],
    perguntas: ['como faço para marcar um serviço', 'quero agendar uma limpeza', 'como marcar um horário para o cliente', 'como criar um agendamento'],
    resposta: 'Só o administrador agenda. Caminho mais curto:',
    passos: [
      'Toque em **Agendar serviço** (no **Início** ou na ficha do cliente) ou, na **Agenda**, em **Agendar hoje** / **Agendar em** e a data.',
      'Em **Cliente**, digite nome, telefone ou rua e toque no cliente (ou **Cadastrar cliente novo**).',
      'Em **Aparelhos e serviços** (opcional), use **+ Aparelho do cliente** ou **+ Novo aparelho** e depois **Adicionar serviço neste aparelho**.',
      'Em **Quando**, toque no dia do calendário e escolha o horário. Aparecem só os técnicos livres naquele horário.',
      'Se quiser, abra **+ Observação**. Depois toque em **Agendar**.',
    ],
    nota: 'Se faltar alguma informação, o app mostra o aviso junto do item e leva você até ele.',
    versao: 'p103',
  },
  {
    id: 'tecnico-nao-agenda', exclusivo: true, modulo: 'Agendamentos', titulo: 'Quem agenda os serviços', tela: 'Agenda',
    rotas: ['/agenda'], perfis: ['tecnico'],
    palavras: ['agendar', 'marcar', 'agendamento', 'cadastrar', 'servico', 'horario', 'criar', 'reagendar', 'cancelar'],
    perguntas: ['como agendar um serviço', 'como marcar um horário', 'como criar um agendamento', 'como reagendar um serviço'],
    resposta: 'Quem agenda, reagenda e cancela serviços é o administrador da empresa. Você vê na **Agenda** e em **Meus serviços** os serviços em que é técnico, pode usar **Iniciar serviço** no dia e **Concluir serviço** ao terminar. Se precisar de um agendamento novo ou de uma mudança, fale com o administrador.',
    versao: 'p103',
  },
  {
    id: 'agendamento-pagina', modulo: 'Agendamentos', titulo: 'Página do agendamento', tela: 'Agendamento',
    rotas: ['/servico/:id', '/informar/:id'], perfis: ['tecnico', 'admin'],
    palavras: ['agendamento', 'servico', 'iniciar', 'situacao', 'status', 'agendado', 'ligar', 'mapa', 'navegar', 'trocar tecnico', 'icone', 'whatsapp', 'menu'],
    perguntas: ['o que posso fazer na página do agendamento', 'como iniciar o serviço', 'como trocar o técnico do serviço', 'como ir até o cliente', 'o que significam os ícones'],
    resposta: 'No topo aparece a situação da visita (por exemplo, Agendado). Nas linhas do cartão há ícones ao lado do texto: calendário (**Quando**, reagendar, só administrador), cliente (abre a ficha), telefone (liga), local (abre o mapa) e chave inglesa (trocar o técnico, só administrador). Os botões principais são **Iniciar serviço** (aparece no dia do serviço) e **WhatsApp**. Para concluir, use **Concluir serviço**. No menu ⋮ ficam as outras ações, como **Mudar serviço**.',
    versao: 'p103',
  },
  {
    id: 'agendamento-reagendar-cancelar', modulo: 'Agendamentos', titulo: 'Reagendar, cancelar e mudar serviço', tela: 'Agendamento · Editar agendamento',
    rotas: ['/servico/:id/editar'], perfis: ['admin'],
    palavras: ['reagendar', 'remarcar', 'cancelar', 'cancelamento', 'mudar', 'trocar', 'servico', 'data', 'horario', 'excluir', 'tecnico'],
    perguntas: ['como reagendar um serviço', 'como remarcar', 'como cancelar um agendamento', 'como mudar o serviço', 'como trocar a data'],
    resposta: 'Abra o serviço pela **Agenda**. Para mudar o dia ou a hora, toque no ícone de calendário da linha **Quando**. Para trocar o técnico, toque na chave inglesa. Para trocar o tipo de serviço, abra o menu ⋮ e escolha **Mudar serviço**, depois toque no serviço desejado em **Qual serviço?**. Para cancelar, use **Cancelar** no menu ⋮; o app pergunta antes de confirmar. Só o administrador faz essas mudanças.',
    versao: 'p103',
  },
  {
    id: 'concluir', modulo: 'Agendamentos', titulo: 'Concluir serviço', tela: 'Concluir serviço',
    rotas: ['/concluir/:id'], perfis: ['tecnico', 'admin'],
    palavras: ['concluir', 'finalizar', 'terminar', 'pago', 'pagamento', 'valor', 'cobrar', 'cobranca', 'desconto', 'material', 'retorno', 'garantia', 'custo', 'o que foi feito'],
    perguntas: ['como concluir um serviço', 'como finalizar o atendimento', 'como lançar o valor pago', 'como adicionar material ou desconto', 'como informar o custo'],
    resposta: 'Na página do agendamento, toque em **Concluir serviço**. Na tela **Concluir serviço**:',
    passos: [
      'Confira ou informe o valor pago (o valor padrão do serviço já vem preenchido, se existir).',
      'Para somar outro serviço, material ou desconto, toque em **+ Adicionar cobrança** e escolha o tipo.',
      'Se o serviço gera retorno (como limpeza), escolha em quantos meses o cliente deve voltar.',
      '**O que foi feito?** no fim da tela é opcional.',
      'No administrador, **Informar custo** registra o que você gastou (material, combustível, ajudante, outros). O cliente nunca vê o custo.',
    ],
    nota: 'O técnico só altera valores se o administrador liberar. Ao concluir, vale a garantia de 90 dias.',
    versao: 'p103',
  },
  {
    id: 'historico', modulo: 'Agendamentos', titulo: 'Histórico de serviços concluídos', tela: 'Serviços concluídos',
    rotas: ['/historico'], perfis: ['tecnico'],
    palavras: ['historico', 'concluidos', 'concluido', 'feitos', 'antigos', 'anteriores'],
    perguntas: ['onde vejo os serviços concluídos', 'como ver o histórico', 'onde ficam os serviços que já fiz'],
    resposta: 'O técnico vê os serviços já feitos em **Concluídos**, no menu de cima. O administrador encontra os concluídos em **Serviços**, com filtro por situação e período, e também na ficha de cada cliente.',
    versao: 'p103',
  },
  {
    id: 'servicos-lista', modulo: 'Agendamentos', titulo: 'Lista de Serviços e cobrança', tela: 'Serviços',
    rotas: ['/servicos', '/servico/:id/valor'], perfis: ['admin'],
    palavras: ['servicos', 'lista', 'situacao', 'periodo', 'devendo', 'receber', 'cobrar', 'recebi', 'valor', 'pendente', 'pagamento'],
    perguntas: ['quem está devendo', 'como ver os serviços por situação', 'como registrar que recebi', 'como cobrar o cliente'],
    resposta: 'Em **Serviços** (menu de cima) estão todos os serviços, por situação e período. Em cada cartão há **Abrir serviço**, **Cobrar cliente** (abre o WhatsApp com a mensagem pronta; você toca em enviar) e **Recebi** para registrar um pagamento.',
    versao: 'p103',
  },
  {
    id: 'esperando-conclusao', modulo: 'Agendamentos', titulo: 'Esperando conclusão', tela: 'Esperando conclusão',
    rotas: ['/esperando-conclusao'], perfis: ['admin'],
    palavras: ['esperando', 'conclusao', 'atrasado', 'passou', 'horario', 'pendente', 'nao concluido'],
    perguntas: ['o que é esperando conclusão', 'serviços que passaram do horário', 'serviço não concluído'],
    resposta: 'A tela **Esperando conclusão** lista as visitas que já passaram do horário previsto e ainda não foram concluídas, das mais antigas para as mais novas. Elas só entram no Financeiro depois de concluídas. **Concluir** abre a conclusão e **Ver serviço** abre o agendamento.',
    versao: 'p103',
  },
  {
    id: 'retornos', modulo: 'Agendamentos', titulo: 'Retornos', tela: 'Retornos',
    rotas: ['/retornos'], perfis: ['admin'],
    palavras: ['retorno', 'retornos', 'lembrete', 'voltar', 'manutencao', 'limpeza', 'adiar', 'nao quer mais'],
    perguntas: ['como funcionam os retornos', 'como lembrar o cliente de voltar', 'como adiar um retorno'],
    resposta: 'Ao concluir um serviço que gera retorno (como limpeza), o app cria um lembrete. Quando chega perto da data, o cliente aparece em **Retornos**, em "Clientes que já podem voltar". Em cada um você pode usar **WhatsApp** (abre a mensagem pronta), **Agendar**, **Adiar** ou **Não quer mais**.',
    versao: 'p103',
  },
  {
    id: 'desempenho', modulo: 'Administração', titulo: 'Desempenho da equipe', tela: 'Desempenho',
    rotas: ['/desempenho'], perfis: ['admin'],
    palavras: ['desempenho', 'tecnico', 'tempo', 'atraso', 'produtividade', 'media'],
    perguntas: ['como ver o desempenho dos técnicos', 'qual o tempo médio dos serviços'],
    resposta: 'A tela **Desempenho** mostra, por técnico, os serviços concluídos, o tempo médio, os atrasos, os retornos e o deslocamento médio. Tocando em um técnico você vê o desempenho por tipo de serviço.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- FINANCEIRO
  {
    id: 'financeiro', modulo: 'Financeiro', titulo: 'Financeiro, custo e lucro', tela: 'Financeiro',
    rotas: ['/financeiro'], perfis: ['admin'],
    palavras: ['financeiro', 'recebido', 'receber', 'lucro', 'custo', 'faturamento', 'periodo', 'mes', 'semana', 'ano', 'hoje', 'sem valor', 'dinheiro'],
    perguntas: ['o que é lucro', 'o que significa recebido e a receber', 'como ver quanto faturei', 'por que o lucro é menor que o recebido', 'como informar valor de serviço concluído'],
    resposta: 'Em **Financeiro** você escolhe o período (Hoje, Semana, Mês ou Ano). **Recebido** soma os serviços pagos; **A receber** os ainda não pagos. **Custo** e **Lucro** mostram "X de N serviços": só entram os serviços em que o custo foi informado, por isso o lucro pode parecer pequeno perto do Recebido. Serviços concluídos sem valor aparecem em **Concluídos sem valor** com o botão **Informar**. Planos sem Financeiro completo veem só o resumo do dia.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- ORÇAMENTOS / FERRAMENTAS
  {
    id: 'orcamento', modulo: 'Orçamentos', titulo: 'Orçamento', tela: 'Orçamento',
    rotas: ['/ferramentas/orcamento', '/ferramentas/orcamento/novo', '/ferramentas/orcamento/:id', '/ferramentas/orcamento/:id/previa', '/q/:codigo'], perfis: ['visitante', 'admin'],
    palavras: ['orcamento', 'orcar', 'proposta', 'materiais', 'mao de obra', 'aprovar', 'aprovado', 'perdido', 'link', 'preco'],
    perguntas: ['como fazer um orçamento', 'como enviar orçamento ao cliente', 'como o cliente aprova o orçamento'],
    resposta: 'O administrador cria e acompanha orçamentos em **Ferramentas** > **Orçamento**. A lista tem busca por cliente e os filtros **Em aberto**, **Aprovados**, **Perdidos** e **Todos**; cada cartão tem um menu ⋮. O cliente recebe um link com a prévia do orçamento e pode aprová-lo por lá. Para o cliente, a página mostra o orçamento da empresa e o botão para falar com ela no WhatsApp.',
    versao: 'p103',
  },
  {
    id: 'ferramentas', modulo: 'Ferramentas', titulo: 'Ferramentas', tela: 'Ferramentas',
    rotas: ['/ferramentas'], perfis: ['tecnico', 'admin'],
    palavras: ['ferramentas', 'calculadora', 'ferramenta', 'utilidades'],
    perguntas: ['quais ferramentas o app tem', 'onde ficam as ferramentas'],
    resposta: 'Em **Ferramentas** (atalho no **Início**) ficam: **Calculadora de BTUs**, **Superaquecimento e sub-resfriamento**, **Ajuda técnico**, **Conversor de unidades** e, para o administrador, **Orçamento** e **Enviar horários ao cliente**.',
    versao: 'p103',
  },
  {
    id: 'btu', modulo: 'Ferramentas', titulo: 'Calculadora de BTUs', tela: 'Calculadora de BTUs',
    rotas: ['/ferramentas/btu', '/btu', '/b/:codigo'], perfis: ['visitante', 'tecnico', 'admin'],
    palavras: ['btu', 'btus', 'capacidade', 'calcular', 'potencia', 'ambiente', 'tamanho', 'calculadora'],
    perguntas: ['como calcular os btus', 'qual aparelho comprar para o ambiente', 'calculadora de btu'],
    resposta: 'Use a **Calculadora de BTUs** em **Ferramentas**: informe os dados do ambiente e ela calcula a capacidade indicada. O administrador também pode mandar o link da calculadora ao cliente. Nada é gravado: é só uma conta.',
    versao: 'p103',
  },
  {
    id: 'ferramentas-tecnicas', modulo: 'Ferramentas', titulo: 'Superaquecimento, conversor e Ajuda técnico', tela: 'Ferramentas',
    rotas: ['/ferramentas/superaquecimento', '/ferramentas/conversor', '/ferramentas/ajuda'], perfis: ['tecnico', 'admin'],
    palavras: ['superaquecimento', 'subresfriamento', 'sub resfriamento', 'conversor', 'unidades', 'pressao', 'temperatura', 'codigo de erro', 'erro', 'marca', 'modelo', 'ajuda tecnico'],
    perguntas: ['como calcular o superaquecimento', 'como converter pressão', 'onde vejo código de erro do aparelho'],
    resposta: '**Superaquecimento e sub-resfriamento** calcula a partir das leituras que você digita. **Conversor de unidades** tem as abas Pressão, Temperatura e Capacidade, e mostra todos os resultados enquanto você digita. **Ajuda técnico** consulta códigos de erro, sensores e notas por marca (escolha a marca; o modelo é opcional). Nenhuma delas grava dados.',
    versao: 'p103',
  },
  {
    id: 'horarios-enviar', modulo: 'Ferramentas', titulo: 'Enviar horários ao cliente', tela: 'Enviar horários ao cliente',
    rotas: ['/ferramentas/horarios'], perfis: ['admin'],
    palavras: ['horarios', 'link', 'enviar', 'cliente', 'escolher', 'dia', 'whatsapp', 'pedido'],
    perguntas: ['como mandar horários livres para o cliente', 'como o cliente escolhe o horário', 'como enviar o link de agendamento'],
    resposta: 'Em **Ferramentas** > **Enviar horários ao cliente** você escolhe (se quiser) o serviço, vê a mensagem pronta e envia o link pelo WhatsApp. O link mostra os horários livres dos próximos dias e vale por poucos dias. O cliente escolhe dia e horário e responde pelo WhatsApp; o app não agenda sozinho.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- PÚBLICO (CLIENTE)
  {
    id: 'cliente-pedido', modulo: 'Formulário do cliente', titulo: 'Pedir atendimento ou orçamento', tela: 'Escolher dia e horário',
    rotas: ['/horarios', '/h/:codigo', '/m/:codigo'], perfis: ['visitante'],
    palavras: ['pedir', 'pedido', 'atendimento', 'agendar', 'servico', 'horario', 'dia', 'orcamento', 'enviar', 'nome', 'whatsapp', 'endereco', 'aparelho'],
    perguntas: ['como peço um atendimento', 'como escolho o dia e o horário', 'como enviar meu pedido', 'o que preencho nesta tela'],
    resposta: 'Siga os passos da tela. Primeiro escolha o que você precisa (**Quero agendar um serviço** ou **Quero um orçamento**). Depois informe o aparelho e o serviço, escolha o dia e o horário e preencha seus dados: nome, WhatsApp e endereço. Em **Conferir o pedido** você revisa tudo e toca em **Enviar pedido**; o pedido chega à empresa pelo WhatsApp. Você não precisa escolher técnico.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- ADMINISTRAÇÃO
  {
    id: 'administrativa', modulo: 'Administração', titulo: 'Administrativa', tela: 'Administrativa',
    rotas: ['/administrativa'], perfis: ['admin'],
    palavras: ['administrativa', 'administracao', 'ajustes', 'configurar', 'menu', 'equipe', 'plano', 'backup'],
    perguntas: ['onde ficam as configurações', 'o que tem na administrativa'],
    resposta: 'A tela **Administrativa** (atalho no **Início**) reúne: **Tipos de serviço**, **Equipe**, **Horário de funcionamento**, **Configurações**, **Meu plano**, **Backup** e **Desempenho**.',
    versao: 'p103',
  },
  {
    id: 'tipos-servico', modulo: 'Administração', titulo: 'Tipos de serviço', tela: 'Tipos de serviço',
    rotas: ['/tipos-servico', '/tipos-servico/area/:nome', '/tipos-servico/novo', '/tipos-servico/:id'], perfis: ['admin'],
    palavras: ['tipos de servico', 'servico', 'preco', 'valor padrao', 'duracao', 'novo servico', 'equipamento', 'retorno', 'catalogo'],
    perguntas: ['como cadastrar um novo tipo de serviço', 'como definir o preço de um serviço', 'como mudar a duração do serviço'],
    resposta: 'Em **Administrativa** > **Tipos de serviço** você escolhe o equipamento e vê os serviços dele. Em cada serviço dá para ajustar o valor padrão (que já vem preenchido ao concluir), a duração (usada para ver quais técnicos estão livres) e se o serviço gera retorno. Use o botão de novo serviço para criar outro.',
    versao: 'p103',
  },
  {
    id: 'equipe', modulo: 'Administração', titulo: 'Equipe e permissões', tela: 'Equipe',
    rotas: ['/equipe', '/equipe/novo', '/equipe/convite/:id', '/equipe/eu', '/equipe/:id', '/convite/:empresaId/:equipeId'], perfis: ['admin', 'visitante'],
    palavras: ['equipe', 'tecnico', 'funcionario', 'cadastrar', 'convite', 'permissao', 'valores', 'bloquear', 'acesso', 'especialidade'],
    perguntas: ['como cadastrar um técnico', 'como dar acesso ao técnico', 'como liberar valores para o técnico', 'como convidar funcionário'],
    resposta: 'Em **Administrativa** > **Equipe**, toque em **Novo funcionário**. Depois envie o convite para ele entrar no app. No cadastro do funcionário você define o que ele pode: ver valores, alterar valor e extras, e (em **Configurações**) cadastrar clientes. Em **Meus dados** você edita seus próprios dados.',
    versao: 'p103',
  },
  {
    id: 'folgas-expediente', modulo: 'Administração', titulo: 'Folgas e horário de funcionamento', tela: 'Folgas da equipe · Horário de funcionamento',
    rotas: ['/folgas', '/folgas/:id', '/expediente'], perfis: ['admin'],
    palavras: ['folga', 'folgas', 'ferias', 'feriado', 'expediente', 'horario de funcionamento', 'almoco', 'abre', 'fecha', 'disponibilidade'],
    perguntas: ['como marcar folga de um técnico', 'como definir o horário de funcionamento', 'como configurar a pausa do almoço'],
    resposta: 'Em **Horário de funcionamento** você marca, para cada dia da semana, se a empresa abre e em que horário. Ali ficam também a pausa de almoço e o limite de horas de serviço por técnico por dia. Em **Folgas da equipe** você marca as folgas de cada funcionário ou de toda a equipe (feriado, recesso). Quem está de folga deixa de aparecer ao agendar.',
    versao: 'p103',
  },
  {
    id: 'configuracoes', modulo: 'Administração', titulo: 'Configurações da empresa', tela: 'Configurações',
    rotas: ['/configuracoes'], perfis: ['admin'],
    palavras: ['configuracoes', 'empresa', 'nome', 'mensagem', 'lembrete', 'whatsapp', 'dias de aviso', 'logo', 'garantia', 'pix', 'validade'],
    perguntas: ['como mudar o nome da empresa', 'como editar a mensagem do whatsapp', 'como liberar o técnico para cadastrar cliente'],
    resposta: 'Em **Administrativa** > **Configurações** ficam o nome da empresa, quantos dias antes o app avisa do retorno, as mensagens de WhatsApp (lembrete e cobrança, com prévia) e se o técnico pode cadastrar clientes. Salve com **Salvar configurações**. Nas mensagens você pode usar {nome}, {empresa}, {servico} e {aparelho}.',
    versao: 'p103',
  },
  {
    id: 'plano', modulo: 'Administração', titulo: 'Meu plano', tela: 'Meu plano',
    rotas: ['/plano', '/plano/pedir/:planoId'], perfis: ['admin'],
    palavras: ['plano', 'planos', 'pagar', 'pix', 'limite', 'clientes', 'teste', 'gratis', 'renovar', 'assinatura', 'mensalidade'],
    perguntas: ['como mudar de plano', 'qual o limite de clientes', 'como renovar meu plano', 'como pagar o plano', 'quantos clientes posso ter'],
    resposta: 'Em **Administrativa** > **Meu plano** você vê o plano atual, quantos clientes já usou, a validade e os planos disponíveis. Ao escolher um plano, o app abre o pedido e envia o aviso pelo WhatsApp. O pagamento é por Pix e é conferido à mão pelo dono do aplicativo, que então ativa o plano.',
    versao: 'p103',
  },
  {
    id: 'backup', modulo: 'Administração', titulo: 'Backup', tela: 'Backup',
    rotas: ['/backup'], perfis: ['admin'],
    palavras: ['backup', 'copia', 'baixar', 'restaurar', 'exportar', 'importar', 'dados', 'seguranca'],
    perguntas: ['como fazer backup', 'como restaurar meus dados', 'como baixar uma cópia dos dados'],
    resposta: 'Em **Administrativa** > **Backup**, a seção **Salvar uma cópia** tem o botão **Baixar backup**, que baixa um arquivo com clientes, aparelhos, serviços e valores. Em **Restaurar de um arquivo** o app confere o arquivo, mostra o resumo e só grava depois da sua confirmação; a restauração não apaga nada, só atualiza ou cria registros.',
    versao: 'p103',
  },
  {
    id: 'conta', modulo: 'Conta', titulo: 'Minha conta', tela: 'Minha conta',
    rotas: ['/conta'], perfis: ['tecnico', 'admin'],
    palavras: ['conta', 'senha', 'sair', 'logout', 'meus dados', 'excluir conta', 'trocar senha', 'editar meus dados'],
    perguntas: ['como trocar a senha', 'como sair do app', 'como excluir minha conta'],
    resposta: 'Em **Conta** (técnico, no menu de cima) ou **Minha conta** você encontra **Editar meus dados**, **Trocar senha (enviar e-mail)**, **Fazer backup agora** e **Sair**. **Excluir minha conta para sempre** apaga tudo e pede confirmação.',
    versao: 'p103',
  },
  {
    id: 'prestadores', modulo: 'Prestadores', titulo: 'Prestadores (Beta)', tela: 'Prestadores',
    rotas: ['/prestadores', '/prestadores/perfil', '/o/:id'], perfis: ['admin'],
    palavras: ['prestador', 'prestadores', 'oportunidade', 'rede', 'perfil', 'beta', 'servico externo'],
    perguntas: ['o que são prestadores', 'como entrar na rede de prestadores', 'o que é oportunidade'],
    resposta: 'A tela **Prestadores** (Beta) explica como a rede funciona e leva ao cadastro do seu perfil. Com perfil criado você pode editá-lo ou sair da rede, e acompanhar as oportunidades que o dono do aplicativo repassa. O técnico comum não vê essa área.',
    versao: 'p103',
  },
  {
    id: 'pedido-cliente', modulo: 'Agendamentos', titulo: 'Pedido do cliente (link)', tela: 'Pedido do cliente',
    rotas: ['/p/:codigo'], perfis: ['admin'],
    palavras: ['pedido', 'cliente', 'link', 'whatsapp', 'abrir no app', 'preencher'],
    perguntas: ['o cliente mandou um pedido, e agora', 'como transformar o pedido do cliente em agendamento'],
    resposta: 'Quando o cliente envia o pedido, ele chega ao WhatsApp da empresa com um botão para abrir no app. A tela **Pedido do cliente** mostra o que ele pediu e leva ao **Agendar serviço** já preenchido (**Preencher o agendamento com o pedido**). Você confere e toca em **Agendar**.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- DONO DO APP
  {
    id: 'dono', modulo: 'Dono do aplicativo', titulo: 'Painel do dono', tela: 'Painel do dono',
    rotas: ['/dono+'], perfis: ['dono'],
    palavras: ['dono', 'painel', 'planos', 'contas', 'pedidos', 'propaganda', 'oportunidades', 'prestadores', 'empresas', 'bloquear', 'ativar'],
    perguntas: ['o que o dono do app faz', 'como ativar o plano de uma empresa', 'como cadastrar propaganda'],
    resposta: 'O painel do dono tem: **Resumo** (empresas por situação e plano), **Planos**, **Contas** (ativar, trocar plano, estender teste, bloquear), **Pedidos** (pedidos de plano pagos por Pix, conferidos à mão), **Prestadores**, **Propaganda** e **Oportunidades**. O dono não vê clientes nem serviços das empresas.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- ACESSO E LEGAL
  {
    id: 'acesso', modulo: 'Acesso', titulo: 'Entrar, criar conta e recuperar senha', tela: 'Entrar',
    rotas: ['/entrar', '/criar-conta', '/recuperar-senha', '/vinculo', '/acesso-bloqueado', '/conta-bloqueada'], perfis: ['visitante', 'tecnico', 'admin'],
    palavras: ['entrar', 'login', 'senha', 'esqueci', 'criar conta', 'cadastro', 'bloqueado', 'recuperar', 'acesso'],
    perguntas: ['esqueci minha senha', 'como criar uma conta', 'como entro no app', 'minha conta foi bloqueada'],
    resposta: 'Na tela **Entrar** use e-mail e senha. Se esqueceu a senha, abra **Esqueci a senha** e siga o e-mail que o app envia. Quem ainda não tem conta usa **Criar conta**. Se aparecer acesso bloqueado, fale com o administrador da empresa (técnico) ou com o suporte do app.',
    versao: 'p103',
  },
  {
    id: 'termos', modulo: 'Acesso', titulo: 'Termos e privacidade', tela: 'Termos de uso · Privacidade',
    rotas: ['/termos', '/privacidade'], perfis: ['visitante', 'tecnico', 'admin'],
    palavras: ['termos', 'privacidade', 'lgpd', 'dados', 'politica', 'uso'],
    perguntas: ['onde leio os termos de uso', 'como meus dados são usados'],
    resposta: 'Os textos ficam nas telas **Termos de uso** e **Privacidade**, que abrem pelos links da tela de entrada e do cadastro.',
    versao: 'p103',
  },
  // ---------------------------------------------------------------- GERAIS
  {
    id: 'robo-voz', modulo: 'Dúvidas gerais', titulo: 'Falar com o TÉCNICO BOT e ouvir a resposta', tela: 'TÉCNICO BOT',
    rotas: ['/'], perfis: ['visitante', 'tecnico', 'admin'],
    palavras: ['microfone', 'voz', 'falar', 'audio', 'ouvir', 'robo', 'bot', 'tecnico bot', 'som', 'ler'],
    perguntas: ['como falar com o robô', 'como usar o microfone', 'como ouvir a resposta', 'o robô fala'],
    resposta: 'Na conversa do TÉCNICO BOT, toque no **microfone** ao lado do campo e fale a pergunta; toque de novo no microfone vermelho para parar. Na primeira vez o robô mostra um aviso: a voz é transformada em texto pelo serviço de voz do celular (Google) e o Meu Técnico não guarda o áudio. O microfone precisa de internet e de permissão do navegador. Em cada resposta, o botão **Ouvir** lê a resposta em voz alta. Se preferir, digite a pergunta.',
    versao: 'p104',
  },
  {
    id: 'robo-preencher', modulo: 'Dúvidas gerais', titulo: 'Preencher falando com o TÉCNICO BOT', tela: 'TÉCNICO BOT',
    rotas: ['/agendar', '/horarios', '/h/:codigo', '/cliente/novo', '/ferramentas/orcamento/novo', '/ferramentas/orcamento/:id'], perfis: ['visitante', 'tecnico', 'admin'],
    palavras: ['preencher', 'falando', 'voz', 'microfone', 'falar', 'formulario', 'robo', 'bot', 'dados', 'automatico', 'agendar'],
    perguntas: ['posso falar para preencher', 'o robô preenche o formulário', 'como preencher falando', 'preencher por voz'],
    resposta: 'Nesta tela o robô preenche para você. Toque no robô, depois no **microfone** (ou escreva) e diga tudo numa frase, por exemplo: “cliente Maria, amanhã às 14h, com o técnico João” (administrador) ou “meu nome é Ana, WhatsApp 81 98325 9341, moro na rua das Flores número 12, bairro Centro, cidade Recife, estado PE” (cliente). No **Novo cliente**, diga o nome, WhatsApp e endereço; no orçamento, diga cliente, equipamento, serviços, desconto e condições. Em qualquer outra tela, escreva ou diga o pedido (por exemplo “novo cliente Maria Souza…”) e toque no botão “Abrir…” que aparece: o robô abre a tela e já preenche. O robô só preenche o que entendeu com certeza, deixa em branco o que ficou em dúvida e diz o que falta; você pode falar ou digitar o resto. Nada é salvo nem enviado: confira a tela e toque no botão final.',
    nota: 'No Agendar, aparelho e serviço são escolhidos na tela. O cliente nunca informa técnico.',
    versao: 'p105',
  },
  {
    id: 'inicio', modulo: 'Dúvidas gerais', titulo: 'Início e menu', tela: 'Início',
    rotas: ['/'], perfis: ['tecnico', 'admin'],
    palavras: ['inicio', 'menu', 'comecar', 'usar', 'app', 'aplicativo', 'telas', 'onde', 'encontrar', 'ajuda', 'como funciona'],
    perguntas: ['como usar o aplicativo', 'onde encontro as informações', 'como funciona o app', 'o que tem no menu'],
    resposta: 'O administrador usa o menu de cima: **Início**, **Agenda**, **Serviços**, **Clientes** e **Financeiro**. No **Início** há os atalhos **Agendar serviço**, **Abrir agenda**, **Administrativa** e **Ferramentas**. O técnico vê **Meus serviços**, **Agenda**, **Concluídos** (e **Clientes**, se liberado) e **Conta**. Pergunte ao robô sobre qualquer tela.',
    versao: 'p103',
  },
];

/** Resposta padrão quando nada na biblioteca serve. */
export const TEXTO_SEM_RESPOSTA = 'Não encontrei essa informação na minha biblioteca de conhecimento. Posso orientar você sobre as funcionalidades disponíveis ou encaminhar essa dúvida ao administrador.';
