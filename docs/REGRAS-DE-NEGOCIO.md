# Regras de negócio

## Perfis
- **Dono do app**: cria planos, regras globais e gerencia contas (ativar, trocar plano, estender teste, bloquear). Não vê clientes nem serviços das empresas.
- **Administrador**: dono da empresa; vê tudo da empresa, inclusive valores e Financeiro.
- **Técnico**: vê só os serviços em que é um dos técnicos; conclui serviço ("cliente pagou? sim/não" e, se quiser, o que foi feito); cadastra clientes só se o admin liberar. **Valores** dependem do cadastro dele (padrão: desligado): *Pode ver valores* (vê o valor, para responder o cliente) e *Pode alterar valor e extras* (muda valor, extras e desconto ao concluir; quem altera também vê). Nenhum técnico vê o Financeiro.

## Cliente, endereço e aparelho
Cliente tem **quantos endereços precisar** (limite técnico de 20, não mostrado) (CEP/ViaCEP, busca por rua, GPS ou manual) e vários aparelhos. Aparelho tem marca, modelo, número de série e data de instalação (opcionais). WhatsApp do cliente é a base do lembrete.

## Serviço
`agendado → concluído` (ou `cancelado`). Ao concluir: garantia de **90 dias** (CDC art. 26). Se o tipo "gera retorno" (limpeza, manutenção preventiva) o usuário escolhe **3, 4, 6 ou 12 meses** (já vem o padrão do tipo) e nasce um lembrete.

### Agendamento (visita) com vários aparelhos e serviços
- **Uma data e uma hora por agendamento** (editáveis). Cada serviço tem **um ou mais técnicos (pelo menos um)**; os livres aparecem como caixinhas.
- **Cartão por visita** na Agenda e no Início: cliente e endereço uma vez; serviços agrupados por aparelho, cada um com seus técnicos e o próprio "Concluir"; "Ir até o cliente" uma vez; "Editar" (só administrador) leva à edição. O técnico vê só os serviços dele na visita.
- Pode agendar só com **cliente, dia, hora e técnico**. Aparelhos e serviços são opcionais no agendamento.
- Tela em cartões: um cartão por aparelho e, dentro dele, um por serviço. **Só dá para adicionar serviço depois de escolher/cadastrar o aparelho.** Cada nível tem seu campo de observações (agendamento, aparelho, serviço); ficam recolhidas atrás de "+ Observação" e abrem sozinhas se já têm texto.
- Na lista de técnicos aparecem **só os livres** no dia/hora. Livre = nenhum outro serviço agendado dele se sobrepõe ao intervalo [hora, hora + duração]. O mesmo técnico pode fazer vários serviços da mesma visita (as durações se somam). Sem técnico livre: aviso e o botão Agendar fica bloqueado. A checagem é repetida na hora de salvar.
- **Duração padrão por tipo de serviço**, editável em Tipos de serviço (padrão 60 min).
- O serviço tem botão **Editar**: troca o tipo e a duração só daquele serviço (a duração padrão vem do tipo, editável na área administrativa). A disponibilidade do técnico usa a duração ajustada.
- **Erros**: qualquer pendência mostra a mensagem junto do item, rola a tela até ele e coloca o cursor; o botão Agendar nunca fica desativado. Avisos rápidos somem sozinhos (um toque fecha), sem botão de fechar.
- Cliente, aparelhos e serviços podem ser editados/removidos na tela de agendamento. "Remover" tira só do agendamento; excluir o cadastro é feito na ficha do cliente (com confirmação).
- **Conclusão**: cada serviço tem seu botão "Concluir serviço". **Não conclui sem aparelho** (o técnico escolhe um do cliente ou cadastra na hora). Se o agendamento foi feito sem serviço, o tipo é escolhido na conclusão. O técnico pode adicionar um serviço na visita (depois de escolher o aparelho).
- **Serviço com vários técnicos**: qualquer um deles pode concluir; a conclusão vale para o serviço inteiro. O Financeiro **não mostra mais "Por técnico"** (pacote 21: a empresa não paga por técnico). Na agenda, cada técnico fica ocupado pelo tempo dele na visita.
- Retornos continuam por aparelho × serviço (um lembrete por linha concluída que gera retorno).
- Serviços antigos (sem `agendamentoId`) continuam funcionando como uma visita de uma linha.

## Valores do serviço
- **Valor padrão** por tipo de serviço (opcional), em Tipos de serviço (criar, editar, remover; excluir o tipo apaga o preço).
- Ao concluir, o valor **já vem preenchido** com o padrão; dá para mudar, somar **extras** (descrição + valor, quantos precisar) e dar **desconto**. **Total = valor + extras − desconto** (nunca negativo), mostrado na hora e também no total da visita.
- "O que foi feito?" fica no fim da tela e é **opcional**.
- Técnico sem *alterar*: conclui sem valor e o administrador confirma depois (Financeiro > Concluídos sem valor, ou "Informar/Corrigir valor" no serviço). O administrador corrige valor, extras e desconto de serviço concluído quando quiser.
- Excluir o serviço ou o agendamento apaga também o valor e os extras. O Financeiro soma o total (valor + extras − desconto).

## Retornos
Estados: `pendente`, `agendado`, `recusado`, `feito`. Aparecem na tela Retornos quando `dataRetorno ≤ hoje + dias de aviso` (padrão **15**, configurável). Ações: **WhatsApp** (abre o app com a mensagem pronta; o envio é manual), **Agendar** (cria serviço com origem no retorno → `agendado`; ao concluir → `feito`; se cancelar volta a `pendente`), **Adiar** 7/15/30 dias, **Não quer mais** (`recusado`).
Mensagem editável com `{nome} {empresa} {servico} {aparelho}`.

## Planos e limites
- Conta nova = plano **Grátis** + **teste** (dias definidos pelo dono, padrão 7) com clientes ilimitados e Financeiro completo.
- Depois do teste: Grátis (limite do plano grátis, padrão 10; sem Financeiro completo).
- Plano pago **vigente** (`planoAte` no futuro): limite do plano. **Vencido**: não cadastra clientes novos (continua usando o resto e pode baixar o backup).
- **Bloqueada**: só backup e exclusão da conta.
- Tudo configurável pelo dono: preços, limites, Financeiro completo, dias de teste, desconto de lançamento, WhatsApp de vendas, instruções de pagamento.
- Pagamento v1: manual (Pix) + ativação pelo dono (+30 dias).
- A mesma lógica está em `dominio/planos.js` (mensagens) e em `firestore.rules` (que é quem vale).

## Financeiro
Períodos Hoje/Semana/Mês/Ano. Recebido = serviços pagos com valor; A receber = não pagos; serviços **sem valor** (feitos por técnicos) aparecem numa lista para o admin preencher. Plano sem Financeiro completo vê só o resumo do dia.

## Conta e dados (LGPD)
Backup JSON em todos os planos. Exclusão de conta apaga tudo (exige senha e digitar EXCLUIR). Textos legais em `textos-legais.js` são **modelo** — revisar com advogado.

## Comportamento técnico
Gravações recusadas offline e com limite de 15 s (nada fica "fantasma" na fila); leituras podem usar o cache; telas sempre com carregamento e botão "Tentar de novo"; barra de progresso ao abrir.

## Pacote 3 — status, botões e histórico

- **Status**: Agendado (azul), Reagendado (roxo), Concluído (verde), Atrasado (vermelho), Cancelado (amarelo). Pendente aparece como Cancelado com a linha "Motivo: …".
- **Reagendar** não é mais um botão: editar um Cancelado com nova data/hora o torna **Reagendado** (confere de novo se o técnico está livre); sem mudar data/hora continua Cancelado. Reagendado segue roxo até ser concluído ou cancelado de novo (campo `reagendado`).
- **Botões**: Agendado/Reagendado/Atrasado → Concluir (ao lado de cada serviço), Editar, Cancelar, Excluir; Cancelado → Editar, Excluir; técnico só conclui os próprios serviços.
- **Concluído**: só o administrador corrige (descrição, valor, extras, pago) ou exclui, com confirmação dupla. Excluir restaura o lembrete de retorno de origem para "pendente". As regras do banco ainda permitem ao admin alterar concluídos; a proteção é do app.
- **Aparelhos**: ficha do cliente mostra "Ver aparelhos (N)". "Novo aparelho" vindo de um agendamento já leva o endereço (não pergunta). Excluir aparelho: com agendamento aberto recusa; com histórico de serviços fica oculto (`ativo:false`); sem histórico apaga de vez.
- **Excluir cliente**: com serviços concluídos o cliente é **arquivado** (`arquivado:true`, some das listas; agendamentos abertos removidos; retornos pendentes viram "recusado"; histórico e financeiro preservados). Ele continua ocupando uma vaga do plano. Sem concluídos, apaga de vez e libera a vaga.

## Pacote 4 — técnico e WhatsApp
- Na tela do agendamento, quando já existe botão de **Cobrar** (admin), o botão "WhatsApp" simples sai (era duplicado). "Ir até o cliente" ocupa uma linha inteira.
- Serviço que o **técnico acrescenta em campo** recebe a marca `adicionadoPeloTecnico`. Enquanto estiver agendado, só esse técnico pode **Editar** (trocar o tipo de serviço) e **Excluir** (com confirmação). Serviço agendado pelo administrador ou já concluído, o técnico nunca altera (usa "Não deu para fazer"). O administrador continua podendo tudo.

## Pacote 5 — serviço incluído em campo fica visível ao administrador
- Todo serviço que o técnico acrescenta no local mostra o selo **"Incluído pelo técnico"** (Agenda, Início, detalhes, ficha do cliente) e, depois de concluído, a lista de Concluídos indica "incluído pelo técnico". O valor entra pelo preço padrão do tipo de serviço: o administrador deve conferir.
- O Início do administrador mostra o aviso "<Técnico> incluiu N serviço(s) em campo" enquanto o administrador não tiver aberto o agendamento (campo `vistoPeloAdmin`; o técnico cria sempre como `false`, só o administrador muda para `true`). Ao abrir o agendamento, o aviso some.

## Pacote 6 — informar aparelhos e serviços
- Em **Agendar**, o cartão do cliente mostra só o nome (largura toda) com **Editar** (ícone de lápis); abaixo, o link pequeno **"Não é o cliente?"** reabre a busca. Sem iniciais, telefone nem botão Trocar.
- Atendimento agendado **sem aparelho e/ou sem serviço** ("Serviço a definir"): o botão vira **"Informar serviço"** (cartões, ficha do cliente) ou "Informar aparelho e serviço" (detalhes). Tocar em Concluir nessa linha mostra aviso amigável e leva à tela **Aparelhos e serviços** (`#/informar/:id`).
- Ordem: 1) escolher o aparelho do cliente (um só já vem escolhido) ou cadastrar um novo; 2) marcar um ou mais serviços para ele; "+ Aparelho" repete. O 1º par preenche a linha "a definir"; os demais viram linhas novas na visita. Cada linha é concluída pelo Concluir de sempre (uma por vez).
- Se quem informa é o técnico, as linhas ficam marcadas **"Incluído pelo técnico"** (o administrador é avisado no Início) e ele pode editar/excluir o que informou, enquanto agendado. O único serviço aberto da visita não é excluído por ele (use "Não deu para fazer").

## Pacote 7 — depois de concluir
- Ao concluir um serviço, se a visita ainda tem serviço aberto (do técnico, se for técnico), o app volta para o detalhe da visita para concluir o resto. Se era o último (ou o resto ficou "pendente"), vai para o Início.

## Pacote 8 — ajustes
- Tela "Aparelhos e serviços": o botão "+ Cadastrar aparelho novo" tem espaço em cima e embaixo.
- Tela "Concluir serviço": mostra também o aparelho (sem endereço).
- Depois de excluir um serviço (concluído ou adicionado) ou um agendamento: se sobrou serviço na visita, o app continua nela; se não sobrou nenhum, vai para o Início.

## Pacote 9 — horário de funcionamento e seletor de dia, hora e técnicos
- **Horário de funcionamento (Administrativa):** para cada dia da semana, aberto/fechado e hora de abrir e fechar. Padrão: segunda a sábado, 07:00–18:00; domingo fechado. Guardado em `empresas/{id}.expediente`. Valem para todos os técnicos (horário e folga por técnico ficam para depois).
- **Seletor de dia, hora e técnicos (tela cheia):** calendário em cima (só dias com horário livre ficam ativos, com um ponto; dias passados e sem vaga ficam apagados), horários livres do dia no meio (de 30 em 30 minutos, dentro do expediente, sem passar do fechamento) e, embaixo, os técnicos livres naquele horário (um ou mais; o primeiro livre já vem marcado). Carrega só os agendamentos do mês que está na tela; trocar de mês limpa o dia escolhido.
- **Onde é usado:** Agendar, Editar agendamento e Reagendar. Nessas telas o campo "Quando" (botão) substitui os campos soltos de dia, hora e técnicos da visita. O técnico de cada serviço continua podendo ser trocado no cartão do serviço, só entre os livres.
- **Duração usada para achar vaga:** o serviço mais longo da visita (60 minutos se ainda não há serviço). A conferência por técnico e por serviço continua valendo ao salvar.
- **Reagendar um cancelado:** salvar reagenda (vira "Reagendado"), inclusive no mesmo dia e hora, desde que o técnico esteja livre. Se o técnico do serviço está ocupado nesse horário, outro técnico livre assume; se ninguém está livre, o app não salva e mostra o motivo.

## Pacote 10 — cartão da visita, avisos e dias lotados
- **Cartão da visita** (Início e Agenda): o nome do cliente fica em cima, à esquerda; à direita, o status e, logo abaixo, a hora numa caixinha azul (nas visitas atrasadas, a data vai junto). O endereço vem embaixo, com a largura toda do cartão.
- **Aviso do técnico:** enquanto o dia e a hora não foram escolhidos, o cartão do serviço mostra um aviso cinza ("Escolha o dia e o horário em 'Quando' para ver os técnicos livres."). O aviso amarelo "Nenhum técnico está livre nesse dia e horário" só aparece depois de escolher dia e hora e de fato não haver técnico livre.
- **Agendamento cancelado:** ao editar, o aviso diz "Este agendamento está cancelado. Confira o dia e a hora (pode manter os mesmos)." Depois de salvar, a mensagem é "Agendamento reagendado." e o status fica Reagendado. Edição comum continua com "Agendamento atualizado."
- **Um calendário só** (Agenda e seletor de dia/hora usam o mesmo componente). **Um ponto por dia:** **azul** = o dia tem agendamento (status agendado) e ainda cabe outro serviço; **vermelho** = dia lotado (aberto, ainda não acabou e não dá mais para COMEÇAR nenhum serviço: ver Pacote 10c). O vermelho substitui o azul. Dia sem agendamento não tem ponto. Sem legenda. Dia selecionado: ponto branco (azul) ou rosado (vermelho). Leitor de tela: "N visita(s)" e "dia lotado".
- **Seletor:** dia fechado e dia passado ficam apagados e desligados (mostram azul se tiverem visita). Dia lotado pode ser tocado e mostra "Nenhum horário livre neste dia." (Confirmar desligado). 
- **Agenda:** todos os dias são tocáveis (visitas passadas = atrasadas, continuam azuis). O **vermelho só aparece para o administrador**; técnico comum vê só o azul. Com o filtro de técnico ligado, os pontos falam só daquele técnico (azul = visitas dele; vermelho = dia lotado para ele). Se a lista de técnicos não carregar, não há vermelho. O mês é buscado com 1 dia de folga antes e depois.

## Pacote 10c — hora extra, vermelho único e limpeza de telas
- **Hora extra:** o serviço pode terminar depois do fechamento. Os horários de início vão do abrir até **30 minutos antes de fechar** (fechando às 17:00, o último início é 16:30), qualquer que seja a duração. O serviço não fica "pela metade".
- **Aviso discreto:** no seletor, ao escolher um horário cujo serviço termina depois do fechamento, uma linha pequena e cinza (sem fundo e sem ícone): "Termina às 20:00, depois do expediente." (ou "depois da meia-noite"). Não bloqueia nada.
- **Dia seguinte livre:** a ocupação do técnico vale só até a **meia-noite do dia em que o serviço começa**. Um serviço longo no fim do dia não deixa o técnico ocupado no dia seguinte.
- **Vermelho único:** dia lotado = dia aberto, que ainda não acabou, em que **nenhum horário de início** (até 30 min antes de fechar) tem técnico livre (conta com 30 minutos). A regra é a mesma na Agenda e no seletor, e **não depende** da duração do serviço em montagem; por isso os dois calendários nunca divergem. Vale também ao editar e reagendar (o seletor é o mesmo). Filtro de técnico, vermelho só para o administrador e "sem vermelho se os técnicos não carregarem" continuam como no Pacote 10b.
- **Dia azul sem vaga para este serviço:** num dia aberto, não lotado, onde o serviço em montagem não cabe, o dia pode ser tocado e o seletor diz "Nenhum horário livre neste dia para este serviço. Escolha outro dia."
- **Agenda:** título "Agenda" centralizado; um único botão "Agendar" (só administrador), dentro do cartão do calendário, embaixo dos dias; abre Agendar no dia escolhido. Dia sem serviço mostra só "Nenhum serviço neste dia.".
- **Agendar:** não há mais aviso amarelo embaixo repetindo "Escolha o cliente." / "Escolha o dia e a hora."; o cartão "Escolher dia e horário" fica amarelo, com ícone de aviso, até a escolha. Tocar em Agendar sem escolher mostra o erro no campo.
- **Detalhe da visita:** não repete o que o cabeçalho e o cartão de cima já dizem (nome do serviço e situação numa visita de um serviço só; técnicos quando todos os serviços têm os mesmos).
- **Equipe:** o texto agora diz que os valores só aparecem para quem o administrador liberar. **Termos de uso** e **Política de privacidade** ficam só em Minha conta. Configurações: "Voltar ao lembrete padrão" e "Voltar à cobrança padrão".

## Pacote 10d — dia vermelho pelo menor serviço e "Informar serviço" simples

- **Vermelho:** o dia fica vermelho quando não cabe nem o MENOR serviço cadastrado (ativo; 60 min se não há tipos). A mesma regra vale na Agenda e no seletor, e não depende do serviço que está sendo agendado. Hora extra continua permitida (o serviço pode começar até 30 min antes de fechar e terminar depois).
- **Informar serviço:** a visita sem aparelho/serviço mostra o texto "Aparelho e serviço ainda não foram informados" e o botão "Informar aparelho e serviço" (nos cartões da Agenda/Início e na ficha do cliente o botão segue "Informar serviço"), que abre as mesmas perguntas do "Adicionar aparelhos e serviços" ("Em qual aparelho?" → "Qual serviço?"). A tela antiga `/informar/:id` foi removida; o endereço redireciona para `#/servico/:id?informar=1`, que abre a primeira pergunta. A linha "Serviço a definir" é consumida (preenchida) pelo primeiro serviço informado.
- **"Adicionar aparelhos e serviços"** só aparece quando a visita já tem pelo menos um serviço de verdade.
- **Excluir serviço e aparelho** continua só no Editar do agendamento: não há botão "Excluir" dentro do serviço nem "Remover da visita" no aparelho.

## Pacote 11 — pausa de almoço e limite de horas por técnico

- **Onde se configura:** Administrativa > Horário de funcionamento (mesma tela dos dias e horários). Guardado em `empresas/{id}.almoco = { ativo, de, ate }` e `empresas/{id}.limiteHorasDia` (número; 0 = sem limite). Valem para todos os técnicos. Padrão: almoço 12:00–13:00, ligado, e 8 horas por dia.
- **Pausa de almoço:** o técnico fica indisponível nesse intervalo. Um serviço de até 4 horas não começa dentro do almoço nem o atravessa (encostar no 12:00 ou começar às 13:00 pode). Serviço maior que 4 horas pode atravessar (senão nunca caberia). Almoço desligado = sem pausa.
- **Limite diário:** soma do tempo que o técnico já tem no dia (uma vez por visita, sem contar o agendamento em edição). Se o novo serviço fizesse passar do limite, o técnico não aparece como livre naquele horário. Exatamente no limite cabe. Dia ainda vazio: um serviço maior que o limite pode ser feito.
- **Dia vermelho:** a regra é a mesma de antes (não cabe nem o menor serviço), mas agora considera almoço e limite. Ex.: instalações de 2h30 com limite de 8 h: 3 por dia, e o dia fica vermelho.
- **Ao salvar o agendamento** o app confere de novo e avisa: "estaria no horário de almoço" ou "passaria do limite de horas de serviço do dia".
- Serviços já agendados não mudam; as regras valem para novos agendamentos e edições.

## Pacote 12 — dados do administrador e "Eu atendo serviços"

- **Meus dados (`#/equipe/eu`):** o cartão "Você" da Equipe abre a edição de Nome (obrigatório) e WhatsApp (opcional, válido quando preenchido). O administrador não tem Bloquear nem Remover. Nome e WhatsApp ficam em `usuarios/{uid}` (as regras permitem ao próprio administrador mudar só `nome` e `telefone`).
- **Eu atendo serviços:** interruptor guardado em `empresas/{id}.adminAtende` (ligado quando não existe, para não mudar nada de quem já usa o app). Só muda quando o administrador mexe: nunca é ligado nem travado sozinho. Desligado, o administrador não aparece na lista de técnicos ao agendar nem na conta do dia vermelho; sem nenhum técnico a atender, o dia simplesmente não tem horários. Serviços já agendados com ele não mudam. A Equipe mostra "Administrador · não atende serviços".

## Pacote 13 — Ferramentas e link de horários para o cliente

- **Ferramentas:** quadrado "Ferramentas" no Início (mesma aparência dos outros) abre a lista de ferramentas. A lista fica em `nucleo/ferramentas.js`: cada ferramenta é uma linha com o `acesso` (`admin` ou `membro`). Para criar outra (ex.: calculadora de BTU) basta a tela, a rota e uma linha ali. O técnico só vê as ferramentas liberadas para ele (hoje nenhuma: o quadrado nem aparece para ele).
- **Enviar horários ao cliente** (`#/ferramentas/horarios`, só administrador): mensagem pronta, botão "Enviar pelo WhatsApp" (abre a lista de contatos do WhatsApp, sem escolher cliente) e "Copiar mensagem". Se o administrador não tem WhatsApp cadastrado, a tela pede o número na hora (o pedido do cliente chega nele).
- **O link:** `#/horarios?...` é uma página do próprio app, sem login e sem menu. Os horários livres dos **próximos 14 dias** vão compactados dentro do endereço (técnicos somados; valem as regras de expediente, almoço, limite de horas, horário passado e dia fechado). **Vale 7 dias** a partir do dia em que foi gerado. O link não guarda nenhum dado de cliente. Na etapa 1 o link não se atualiza: um horário que ficou ocupado depois só é percebido pelo administrador ao abrir o pedido.
- **Página do cliente:** uma tela só, com 3 passos: 1) dia (calendário; dias sem horário apagados), 2) horário (Manhã/Tarde), 3) dados: **Nome obrigatório**, **WhatsApp opcional** (se preenchido, precisa ser válido). Botão "Pedir este horário" (a página não diz que agendou). Depois aparece "Quase lá!": o cliente toca em "Enviar no WhatsApp" e aperta Enviar; o pedido vai para o WhatsApp do administrador. Não pergunta aparelho nem serviço (isso se combina na conversa). Link cortado, vencido ou sem horários mostra um texto simples e, quando dá, um botão para falar com o técnico no WhatsApp.
- **Pedido no WhatsApp do administrador:** traz dia, hora, nome (e WhatsApp, e serviço quando o administrador escolheu) e o botão "Técnico: abrir no app".
- **Agendar com o pedido** (`#/agendar?pedido=1&data=&hora=&nome=&whatsapp=`): dia e hora já vêm preenchidos e aparece o aviso verde "Pedido do cliente". O cliente é escolhido sozinho se existe um cadastro com o mesmo WhatsApp; senão aparecem dois botões: "Cadastrar cliente novo" (abre o cadastro com nome e WhatsApp preenchidos; o endereço o administrador completa e, depois de cadastrar, volta ao Agendar com o pedido) e "Buscar cliente já cadastrado" (só ao tocar abre a busca já com o nome do pedido e a lista dos cadastrados). A lista de nomes não aparece antes disso: cliente novo é o caso mais comum. Se o horário pedido já passou ou já foi ocupado, o aviso amarelo diz isso e a hora fica vazia para escolher outra. O agendamento pode ser salvo sem aparelho e sem serviço (informados depois).
- **Destino depois do login:** quem toca num link interno sem estar logado cai no login; depois de entrar vai para onde queria (guardado só na aba, por 30 minutos), **se o papel puder abrir a tela**. O técnico que entra pelo link do Agendar vai para o Início. Login normal continua indo para o Início.
- **Segurança:** o link só mostra horários livres. Para o administrador abrir o Agendar é preciso login de administrador (rota e regras do servidor). Nada é gravado quando o cliente usa a página.
- **Fica para a etapa 2 (precisa do Firebase de verdade):** link fixo para a mensagem automática do WhatsApp Business, horários sempre atualizados, pedido que chega ao app mesmo com o administrador offline, tela "Pedidos de horário" (Confirmar / Falar no WhatsApp / Escolher outro horário), validação e confirmação do número do cliente ("Corrigir número"). Esses pontos ainda não existem.

## Pacote 14 — duplicidades e avanço entre campos
- **Cliente duplicado (cadastro novo):** ao cadastrar, o app compara o WhatsApp (só números, com ou sem 55) e os endereços (rua + número + cidade, sem acento, maiúscula ou abreviação como "R."/"Av."; complemento diferente = endereço diferente) com os clientes já cadastrados. Se algo coincide, aparece "Já existe um cliente cadastrado com essas informações. Deseja consultar o cadastro existente?" com **Consultar o cadastro existente**, **Cadastrar mesmo assim** e **Voltar e conferir**. Nunca bloqueia nem junta clientes sozinho. Vindo de um pedido do cliente, "Consultar" volta ao Agendar já com esse cliente. Só vale para cliente novo (editar não avisa).
- **Agendamento duplicado:** (regra substituída no Pacote 15 — ver abaixo: um aparelho só tem um agendamento aberto.)
- **Informar serviço depois (administrador):** se o serviço aumenta o tempo da visita e o técnico fica ocupado em outro atendimento nesse período, o app avisa e manda editar o agendamento (trocar técnico ou horário). O técnico que já está no local não é barrado.
- **Avanço entre campos:** Enter num campo preenchido vai ao próximo (no último, ou com campo vazio/inválido, envia como antes); WhatsApp com 11 dígitos digitados passa sozinho ao próximo campo. Nunca apaga o que foi digitado nem pula para listas ou botões. Vale no cadastro de cliente e na página do cliente do link de horários.

## Pacote 15 — calendário único, técnico equilibrado, regra por aparelho e atraso do técnico
- **Fluxo pela Agenda (três páginas):** 1) Agenda: tocar no dia mostra os agendamentos dele; o botão embaixo do calendário acompanha o dia ("Agendar hoje" / "Agendar em dd/mm"; sem botão em dia que já passou). 2) **+ Agendar** abre a tela flutuante com os horários livres do dia e os técnicos livres naquele horário (o técnico com menos serviço já vem marcado; com um só técnico livre aparece só o nome; sem horário livre aparece "Ver próximo dia livre"). Confirmando, vai para a escolha do **cliente** (busca + botão "Cadastrar cliente novo"; depois de cadastrar volta com o dia, a hora e o técnico). 3) Tela de Agendar **sem calendário**: no alto o resumo (dia da Agenda, hora e técnico) com "Alterar horário" (reabre a tela flutuante do mesmo dia); depois endereço, aparelhos e serviços (opcionais), observação e Agendar. O botão voltar da tela de Agendar reabre a Agenda no dia escolhido (vale 10 minutos, e não vale depois de salvar). Horários livres calculados com 1 h (ainda não há serviço); se um serviço acrescentado depois aumentar o tempo e o técnico estiver ocupado, o app avisa ao salvar.
- **Outros caminhos** (ficha do cliente, pedido do cliente pelo link, Editar agendamento, Reagendar): não passam pela Agenda e mantêm o calendário dentro do card "Quando" + a tela flutuante com horários e técnicos. No link do cliente o técnico não aparece.
- **Técnico pré-selecionado:** entre os livres, o que tem menos serviço no dia; empate: menos visitas; depois ordem alfabética.
- **Agenda — histórico:** dias passados ficam cinza (ainda dá para tocar e consultar). Ponto verde = teve serviço concluído; amarelo = atrasado ou cancelado (os dois pontos se ocorreram os dois). Dia passado não tem botão Agendar. Azul/vermelho continuam só para hoje e futuro.
- **Um aparelho, um agendamento aberto:** enquanto o serviço de um aparelho não for concluído (ou cancelado), não se cria outro agendamento para ele; precisando de mais um serviço, edita-se o agendamento existente. O aviso oferece "Abrir agendamento". Outros aparelhos do mesmo cliente não são afetados; "Serviço a definir" não entra na regra. Substitui a regra de agendamento duplicado do Pacote 14. Trava definitiva no servidor fica para o Firebase.
- **Atraso do técnico:** se o técnico passou mais de 10 min do fim previsto e o próximo atendimento dele começa em até 30 min, o sistema passa o agendamento para outro técnico livre (o mais equilibrado). Sem técnico livre, o agendamento fica **Atrasado** (marca `atrasoPorTecnico`) para o administrador avisar o cliente e, se preciso, reagendar. Salvar o agendamento de novo limpa a marca. O administrador vê no Início "Agendamento de X passou para Y" e, no agendamento, "Passou de <técnico> (atraso)".
- **Limitação:** a conferência de atrasos roda quando o administrador abre o Início (não há servidor rodando sozinho ainda).

## Pacote 16 — página Serviços (só administrador)
- **Onde:** aba **Serviços** no menu, logo depois da Agenda (`#/servicos`). O técnico não vê a aba nem abre a página. Para o administrador, a aba **Concluídos** saiu do menu (os concluídos ficam em Serviços → Concluídos; a tela antiga continua no atalho "Concluídos" do Início). O técnico continua com a aba Concluídos.
- **Status em menu suspenso:** Agendados (padrão), Concluídos, Cancelados, Pendentes, Reagendados e Todos. **Excluídos não existem na lista:** excluir apaga o agendamento de vez e não sobra registro.
- **Agendados:** período "A partir de hoje" (sem filtro de mês), do que será feito primeiro para o mais distante (hoje antes de amanhã). Os **atrasados vêm primeiro**, com o selo vermelho "Atrasado" no lugar de "Agendado".
- **Demais status:** um mês de cada vez (setas), do mais recente para o mais antigo, pela data do agendamento. "Cancelados" inclui os pendentes (um pendente é um cancelado com a marca de pendente e aparece com o selo "Pendente"); "Reagendados" são os que ganharam nova data.
- **30 por vez:** abre com 30; "Ver mais 30" lê mais 30 e some quando não há mais.
- **Cartão:** cliente, serviço, técnico e data (sem hora, aparelho nem motivo); tocar abre o serviço completo. Sem contagens nos status (para a página ficar leve).
- **Índices novos (precisam ser publicados):** `status + dataAgendada (decrescente)` (Concluídos e Cancelados), `status + pendente + dataAgendada` e `reagendado + dataAgendada`. Comando: `npx firebase-tools@latest deploy --only firestore:indexes --project meu-tecnico-app-d2977`. Sem eles, Pendentes e Reagendados dão erro.

## Pacote 18 — escolher o cliente mais limpo e editar os meus dados
- **Escolher o cliente (fluxo pela Agenda):** enquanto o cliente não foi escolhido, o dia, a hora e o técnico aparecem só como **uma linha de texto** ("Quarta-feira, 16 de dezembro às 09:00 · Marcos"), sem cartão e sem botão. Depois de escolher o cliente, aparece o cartão **Quando** com o botão **Alterar horário**. "Não é o cliente?" volta para a linha de texto.
- **Minha conta (administrador):** botão **Editar meus dados**. Abre a tela de Meus dados (`#/equipe/eu?de=conta`) com **Nome**, **Nome da empresa** e **WhatsApp**, e ao salvar volta para Minha conta. O mesmo formulário continua acessível por Equipe → Você (e volta para a Equipe). A Minha conta passa a mostrar o telefone.
- **E-mail e papel** só aparecem; não se editam (trocar o e-mail do login ficou de fora de propósito).
- **Onde o nome fica salvo:** no vínculo do usuário (`usuarios/{uid}`: nome e telefone) e na empresa (`nome` e `nomeAdmin`, que o dono do app vê).
- **Regras do Firebase mudaram:** o administrador pode atualizar `nomeAdmin` da própria empresa (texto de 1 a 100 letras). **É preciso publicar as regras:** `npx firebase-tools@latest deploy --only firestore:rules --project meu-tecnico-app-d2977`.

## Pacote 19 — aviso ao cliente pelo WhatsApp (só administrador)
- **Quando oferece:** depois de **agendar** (novo agendamento), de **reagendar** (salvar um agendamento cancelado, ou mudar o dia ou a hora de um agendado) e de **cancelar** (nas telas Início, Agenda, Cliente e Agendamento). Editar sem mudar dia nem hora **não pergunta**.
- **Como funciona:** abre uma janela com a mensagem pronta e o botão **Avisar no WhatsApp** (abre o WhatsApp do cliente; o administrador só toca em enviar) ou **Agora não**. O app **não envia nada sozinho**. A tela só segue (ex.: vai para o agendamento) depois da resposta.
- **Sem telefone válido** no cliente, ou para quem **não é administrador**, a janela não aparece.
- **Mensagem:** variáveis `{nome}` (primeiro nome), `{servico}` (serviços da visita; "Serviço a definir" não entra), `{data}`, `{hora}` e `{empresa}`. **O endereço do cliente nunca entra.** Sem serviço, os parênteses vazios somem.
- **Textos editáveis** em Configurações → "Aviso ao cliente pelo WhatsApp" (agendado, cancelado, reagendado), com prévia e "Voltar ao aviso padrão". Texto vazio volta ao modelo pronto; máximo 600 letras. Ficam na empresa: `avisoAgendado`, `avisoCancelado`, `avisoReagendado`.
- **Regras do Firebase mudaram:** o administrador pode gravar esses 3 campos (texto, até 600 letras). **É preciso publicar as regras:** `npx firebase-tools@latest deploy --only firestore:rules --project meu-tecnico-app-d2977`.

## Pacote 20 — avisos por WhatsApp para cliente e técnicos, e avanço entre campos
- **Painel de avisos (só administrador):** depois de agendar, reagendar ou cancelar, abre um painel só com botões: **"Mensagem para <cliente>"** e **"Mensagem técnico <nome>"** (um por técnico da visita, menos o próprio administrador). Só aparece o botão de quem tem WhatsApp válido; sem nenhum, o painel não abre. O botão é cinza depois de tocado (só um sinal na tela; continua funcionando para enviar de novo; nada é salvo).
- **O app nunca envia sozinho:** o botão abre o WhatsApp com a mensagem pronta e a pessoa aperta enviar.
- **Mensagem do cliente:** formato com emojis (data, horário, serviços, técnico, endereço), editável em Configurações (variáveis `{nome} {servico} {data} {hora} {tecnico} {endereco} {empresa}` e `{link}` no cancelamento). Linha sem informação some. **Até 3 serviços diferentes** são listados; mais que isso a linha de serviços some (mensagem genérica). Modelos antigos do pacote 19 são trocados pelos novos. No **cancelamento** vai o link para o cliente escolher outro dia/hora (o mesmo de Ferramentas), se houver WhatsApp do administrador e horários livres.
- **Mensagem do técnico (texto fixo):** só os dados da visita dele: cliente, data, horário, endereço, link do WhatsApp do cliente, o número escrito (para ligar) e o link `#/servico/<id>` do app; **sem lista de serviços**. Reagendamento mostra data/horário anterior e novo. Cancelamento não leva link do app.
- **Avanço entre campos** (Aparelho, Concluir serviço, Funcionário, Configurações, além do cadastro de cliente do Pacote 14): Enter num campo preenchido leva o cursor ao próximo; campo vazio obrigatório não avança; WhatsApp completo passa sozinho; em texto longo o Enter continua sendo quebra de linha. As demais telas ficam para o Pacote 21.
- **As regras do Firebase não mudaram** neste pacote (não precisa publicar regras).

## Pacote 21 — atrasos, atualização do técnico, conta do técnico e ajustes
- **Atraso (técnico):** o técnico que abre o app e passou do tempo de um serviço só **marca** o próximo agendamento dele de hoje como atrasado (ele só vê os próprios serviços; não troca de técnico). O **administrador**, ao abrir o Início, troca o técnico dos agendamentos atrasados se houver alguém livre; sem ninguém livre, o agendamento continua marcado para ele avisar o cliente. Regras do Firebase: `tecnicoMarcaAtraso` (só `atrasoPorTecnico: true`, nome opcional e `atualizadoEm` = hora do servidor).
- **Atualização automática (só técnico):** Início e Agenda se atualizam ao voltar para o app e a cada 1 minuto (mínimo 20 s entre atualizações), sem piscar e mantendo a rolagem. Não atualiza com janela aberta nem com campo em uso. A conferência de atraso roda só ao abrir a tela, não a cada minuto.
- **Menu do técnico:** item **Conta** (rota `/conta`), onde ele troca a senha e **sai** do app.
- **Convite pendente:** o administrador pode **editar nome e WhatsApp** do técnico convidado (botão "Editar dados" na tela do convite). Sem Bloquear nem Remover enquanto o convite está pendente; o link do convite continua o mesmo.
- **Mensagem do técnico:** o endereço vai escrito e com links do **Google Maps** e do **Waze** (ponto exato quando o endereço tem coordenadas). No cancelamento não vão links.
- **Financeiro:** sem o card "Por técnico".
- **Avanço entre campos:** Enter leva ao próximo campo também em Entrar, Criar conta, Recuperar senha, Expediente, Tipo de serviço, Valor, Convite, Enviar horários, Meus dados e demais formulários.
- **Regras do Firebase mudaram** (`tecnicoMarcaAtraso`): publicar `npx firebase-tools@latest deploy --only firestore:rules --project meu-tecnico-app-d2977`.


## Pacote 22 — Cartões só com o resumo; tocar abre a página do agendamento

- Em toda lista de agendamentos (Início, Agenda, ficha do cliente, Serviços concluídos) cada agendamento é UM cartão só com o resumo, de qualquer status (Agendado, Reagendado, Atrasado, Cancelado, Concluído): cliente, status, hora (no concluído, o dia em que foi feito), endereço, serviço(s) e técnico(s). Mais de um serviço: todos, sem repetir o nome.
- Tocar no cartão abre a página do agendamento (`#/servico/<id>`), com o cliente, todos os aparelhos e serviços e todos os botões (Concluir, Informar, Editar, Cancelar, Excluir, Ir até o cliente, Ligar, WhatsApp, cobrança, pago...). Os botões do administrador NÃO ficam mais no cartão.
- Serviços concluídos: um cartão por agendamento (linhas da mesma visita juntas). Busca e filtros valem por linha: a visita aparece se alguma linha combina. "Carregar mais" reagrupa. O resumo não mostra valores.
- Técnico em campo: nas listas do dia continua vendo "Ir até o cliente" e "Concluir" no próprio cartão (com vários serviços abertos, "Concluir" abre a página para escolher).
- O destaque vermelho dos atrasados e os avisos "Passou de..." e "avisou atraso" continuam no cartão.
- Nada mudou nas regras do Firestore: não há deploy de regras neste pacote.

## Pacote 23 — "Informar o serviço" e dados completos na página do cliente

- **Botão da linha "Serviço a definir":** sem aparelho = "Informar aparelho e serviço" (pergunta os dois). Com aparelho e sem serviço = "Informar o serviço": não pergunta o aparelho e só oferece os serviços que ESSE aparelho ainda não tem na visita (os já informados saem da lista; vale por aparelho, cada aparelho tem o seu botão). Se todos já foram informados, o botão some e aparece o aviso. O mesmo vale para o técnico (o serviço continua "incluído pelo técnico"). Nas listas, o cartão do técnico usa os mesmos textos.
- **Página do cliente (link de horários), passo 3:** Nome, **WhatsApp** e **endereço** obrigatórios (rua, número e cidade); bairro, complemento, estado e **ponto de referência** opcionais. Botão "Usar minha localização": antes de pedir a permissão do aparelho, pergunta "Você está no local do atendimento?". Sim = GPS + Nominatim preenchem rua, bairro, cidade e estado (o número o cliente digita). Não = o botão some e o endereço é à mão. Falha do GPS ou da internet = mensagem e preenchimento à mão (o botão continua).
- **Ponto no mapa:** só vai na mensagem (link do Google Maps) se o endereço veio do GPS e o cliente NÃO mudou a rua nem a cidade depois.
- **Mensagem do pedido** ganha 📍 endereço, 📌 referência e 🗺️ mapa. O botão "Técnico: abrir no app" leva tudo no endereço do link; o Agendar mostra endereço e referência no aviso "Pedido do cliente", e "Cadastrar cliente novo" já vem com o endereço preenchido (a referência vai para as observações). Nada é guardado no banco pela página pública. Regras do Firestore não mudam.

## Pacote 24 — o cliente escolhe o serviço; Agenda mostra concluídos/cancelados de hoje

- **Enviar horários (administrador):** não escolhe mais o serviço. O link leva os nomes dos tipos de serviço cadastrados (`ts`), e o cliente escolhe na página.
- **Página do cliente (substituída pelos Pacotes 74 e 75, veja o fim):** antes era "Qual serviço você precisa?" com "Não sei ainda".
- **Mensagem do pedido:** linha 🔧 com os serviços (pedido antigo, sem aparelhos) logo após o WhatsApp; o link "Técnico: abrir no app" fica no fim, separado por uma linha em branco. O Agendar mostra "Serviços pedidos: …" no aviso "Pedido do cliente".
- **Agenda:** concluídos e cancelados aparecem também no dia de hoje, no dia em que estavam agendados.
- Regras do Firestore não mudam.

## Pacote 25 — links curtos, aviso que preenche o agendamento, "Informar o aparelho"

- **Links curtos:** o link de horários (e o do aviso de cancelamento ao cliente) vira `#/h/<código>`, e o "Técnico: abrir no app" do pedido vira `#/p/<código>` (10 letras/números). O texto longo fica guardado em `linksCurtos/{código}` no Firestore.
  - `horarios`: criado pelo administrador; qualquer pessoa com o código lê (não dá para listar); vale 8 dias.
  - `pedido`: criado pela página do cliente (sem login), só citando o código de um link de horários da MESMA empresa; só o administrador da empresa lê; vale 30 dias. Ninguém altera.
  - Se não der para gravar (sem internet, regras ainda não publicadas), o app usa o link comprido de antes. Links compridos antigos continuam funcionando. Na demonstração os links continuam compridos (teste com `?demo=1&curtos=1`).
  - Opcional: no console do Firebase, uma política de TTL em `linksCurtos` pelo campo `expiraEm` apaga os registros vencidos sozinha.
- **Mensagem do técnico:** só o link do Google Maps (sem Waze).
- **Aviso "Pedido do cliente" (Agendar):** tocar nele (ou no botão "Preencher o agendamento com o pedido") coloca os serviços pedidos no agendamento SEM aparelho. Sem cliente escolhido, pede para escolher/cadastrar. "Não sei ainda" não coloca nada ("Serviço a definir").
- **"Informar o aparelho":** linha com serviço e sem aparelho mostra esse botão (administrador e técnico). Pergunta só o aparelho; o mesmo serviço não entra duas vezes no mesmo aparelho; aparelho com outro agendamento aberto é recusado. Sem aparelho não conclui (regra que já existia).
- Regras do Firestore mudam (nova coleção `linksCurtos`): publicar as regras depois do merge.

## Pacote 26 — retorno, WhatsApp da equipe, Concluídos do técnico, backup

- **Selo de retorno do serviço concluído:** mostra o prazo realmente usado na conclusão (ex.: "Retorno em 12 meses"). Agendado e cancelado continuam mostrando o prazo padrão do tipo.
- **Mensagem de retorno (WhatsApp):** variáveis novas `{tempo}` (há quanto tempo foi o último serviço: "12 dias", "6 meses", "1 ano e 2 meses"; sem data: "algum tempo") e `{data}` (dia do último serviço). Texto padrão novo: "Já faz {tempo} da última {servico} do seu ar-condicionado ({aparelho}). Está na hora de fazer de novo…". Empresa que ainda tem guardado o texto padrão ANTIGO (nunca editou) passa a usar o novo; quem editou mantém o texto exatamente como escreveu.
- **Equipe:** a lista mostra o WhatsApp de cada funcionário ("sem WhatsApp" quando não há número válido); a tela do convite mostra o WhatsApp do convidado.
- **Concluídos (técnico):** a lista se atualiza sozinha (a cada minuto e ao voltar para o app), sem mexer nos filtros.
- **Backup:** passa a levar os campos que faltavam dos serviços (atraso avisado pelo técnico, troca de técnico) e as configurações da empresa (avisos ao cliente, expediente, almoço, limite de horas, administrador atende, técnico cadastra cliente). Essas configurações vão no arquivo, mas a restauração continua devolvendo só os dados (clientes, aparelhos, serviços, valores, preços), como antes. Um teste confere que os campos do backup são os mesmos que as regras do Firestore aceitam.
- Regras do Firestore não mudam neste pacote.

## Pacote 27 — iniciar serviço, avisos de atraso, horários e Desempenho

- **Iniciar serviço (técnico e administrador):** botão no cartão da visita (a partir de 1 h antes do horário marcado) e na página do serviço (administrador). Grava `iniciadoEm`. Enquanto há visita iniciada e não concluída, uma **barra fixa "Em serviço"** (com Concluir) aparece em todas as telas do técnico. O administrador vê "Em andamento desde HH:MM".
- **"Você já começou?"** (só dentro do horário previsto, depois de 10 min do horário marcado, sem início): "Sim, iniciar agora", "Comecei às…" (hora que já passou) ou "Ainda não cheguei" (um toque, sem motivo; a pergunta volta em 15 min).
- **"Serviço esperando concluir"** (depois do fim previsto + 10 min): "Já terminei" abre a conclusão; "Ainda estou no serviço" pede o motivo (obrigatório) e "Quanto tempo falta?" (15 min, 30 min, 1 hora, mais de 1 hora) e avisa o administrador. Vale o prazo informado; depois dele o aviso volta. Os dois avisos nunca aparecem juntos (só uma visita por vez mostra aviso).
- **Atraso automático:** só vale para quem tocou em Iniciar ou respondeu "Ainda estou no serviço". Sem isso o app NÃO troca o técnico nem marca o próximo agendamento sozinho (só avisa). Os horários livres para marcação não mudam.
- **Conclusão com horários:** o app sugere início (o mais tarde entre o horário marcado e o fim do serviço anterior, nunca depois da conclusão) e conclusão (agora; se já passou do prazo, início + duração prevista). Só é gravado o que a pessoa confirmar. Erros que bloqueiam: conclusão antes do início, horário no futuro, dia fora do intervalo. Pedem confirmação: menos de 5 min, mais de 12 h, sobreposição com o serviço anterior. Motivo do atraso é opcional (Trânsito, Serviço demorou mais, Falta de peça, Cliente atrasou, Outro + detalhe).
- **Financeiro:** o serviço entra no dia da conclusão informada. Serviços esperando conclusão NÃO entram nos totais; o Financeiro mostra um aviso amarelo com "Ver serviços" (tela Esperando conclusão, só administrador, com Concluir e Ver serviço).
- **Corrigir horários (administrador):** na página do serviço concluído: dia, início, conclusão e motivo. Mudar o dia da conclusão recalcula garantia e retorno e move o serviço de período no Financeiro.
- **Desempenho (Administrativa, só administrador):** por técnico (semana, mês, ano): concluídos, tempo médio, atrasos, retornos (serviços de retorno concluídos, isto é, com `origemRetornoId`) e deslocamento médio; por tipo de serviço com comparação com a equipe (só com 3+ serviços: "X% mais rápido / mais lento / na média"); motivos dos atrasos. Deslocamento = fim de uma visita → início da próxima no mesmo dia, descontando o almoço; o 1º do dia não tem; intervalos acima de 2 h ficam fora. Serviços sem início/conclusão confirmados ou com mais de 12 h ficam fora das médias (mas contam como concluídos). Sem GPS.
- Campos novos em `servicos`: `iniciadoEm`, `atrasoMotivo`, `atrasoDetalhe`, `atrasoFalta`, `atrasoInformadoEm`. **Regras do Firestore mudam: publicar as regras depois do merge.**

## Pacote 28 — retorno sem pergunta e "Próximo serviço"

- **Concluir não pergunta mais o prazo de retorno.** O serviço grava sempre o prazo configurado no tipo de serviço (3, 4, 6 ou 12 meses; sem prazo configurado vale 6). O selo "Retorno em X meses" e o aviso de retorno seguem esse prazo.
- **Meus serviços (técnico):** sem serviço aberto hoje, aparece "Próximo serviço": a próxima visita agendada dele, de qualquer dia futuro, com a data em cima. Sem Iniciar e sem Concluir (o Iniciar só existe no próprio dia); tocar no cartão abre o serviço. Sem nenhum serviço futuro, continua "Nada para hoje".

## Pacote 29 — Horário não conferido
- **Conferido ou não:** ao concluir, o horário vale como **conferido** se o técnico tocou em Iniciar, marcou **"Conferi os horários"** ou mudou algum horário sugerido (início, conclusão ou dia). Se concluiu aceitando os horários sugeridos sem conferir, o serviço é gravado com `horariosConferidos = false` e ganha o selo **"Horário não conferido"** (visto pelo administrador e pelo técnico). Corrigir horários (administrador) grava `horariosConferidos = true`.
- **Serviços antigos** (sem o campo): valem como conferidos se têm início registrado; sem início, a regra não se aplica (ficam fora da contagem).
- **Efeito:** serviço não conferido continua **concluído** e entra no **Financeiro**, mas fica fora do tempo médio, da comparação com a equipe e do deslocamento.
- **Indicador "Horários informados: X de Y serviços":** administrador no Desempenho (lista e detalhe do técnico, com aviso quando há não conferidos); técnico em Concluídos (só os dele). A correção de horários continua só com o administrador.
- **Limite:** o app registra o que a pessoa fez na tela (tocou Iniciar, marcou "Conferi", mudou um horário); não prova que o horário é real.
- Campo novo `horariosConferidos` (booleano) em `servicos`: regras do Firestore (técnico na conclusão e administrador) e backup.

## Pacote 30 — Mensagens e status do agendamento
- **Reagendamento ao técnico:** a mensagem mostra só **Nova data** e **Novo horário** (a data/horário anterior não vai).
- **Link curto do Google Maps (mensagem ao técnico):** `#/m/<código>`, que abre o Google Maps no endereço. O app guarda o endereço em `linksCurtos` (tipo `mapa`, vale **30 dias**, criado só pelo administrador; lido por quem tem o código). Se não der para gravar, a mensagem usa o link comprido do Google Maps de antes. Link vencido ou inexistente: a tela avisa e orienta usar "Ir até o cliente". Na demonstração só com `?demo=1&curtos=1`. O link "Ver no app" (`#/servico/<id>`) continua como está. Cancelamento não leva mapa.
- **Selo do agendamento:** *Agendado* (azul) antes do horário; *Atrasado* (vermelho) passou do horário **sem iniciar** (continua assim mesmo depois do tempo previsto); *Em andamento* (verde) depois de **Iniciar**; *Tempo excedido* (laranja) quando o serviço iniciado passa do **tempo previsto** + 10 min de tolerância. O tempo previsto é a soma dos serviços da visita (por técnico) e conta do **início real** (não do horário marcado). "Ainda estou no serviço" com prazo extra volta para *Em andamento* até o prazo acabar. Serviço iniciado não conta como "atrasado" nos avisos e contadores.
- **Aviso "Serviço esperando concluir" e lista do administrador:** também contam do início real quando o serviço foi iniciado (sem início, do horário marcado). Os horários livres para marcação continuam só horário marcado + duração.


## Pacote 31 — A receber e pagamento parcial

- **Lista "A receber"**: Serviços → status "A receber" (sem filtro de mês; atalho no Início com bolinha = número de visitas; no Financeiro, "Total geral a receber ›"). Um cartão por visita, do mais antigo ao mais novo: cliente, data ("há N dias"), serviços pendentes (parcial: "pagou R$ X · falta R$ Y"), dívida. Botões "Abrir serviço", "Cobrar cliente" (WhatsApp, só o saldo; registra "Cobrado em") e "Recebi".
- **Pagamento parcial** (só administrador): valor + dia (padrão hoje; não pode ser futuro), sem forma de pagamento. Registrado na visita ("Recebi um valor": o app abate dos serviços na ordem e mostra a divisão antes de confirmar) ou por serviço. Fica em `valores/{servicoId}.pagamentos` (até 30) e `ultimoPagamentoEm`; `servicos.pago` = quitado.
- Regras: (1) o "recebido" do Financeiro conta no dia de cada pagamento; (2) serviço antigo pago = um pagamento do valor todo na data de conclusão; (3) técnico "cliente pagou? sim" = pagamento total na conclusão; (4) administrador corrige ou apaga pagamento (com confirmação; o saldo recalcula); (5) pagamento maior que o saldo é bloqueado; (6) a cobrança leva só o saldo; (7) o valor do serviço não pode ficar abaixo do já pago.
- As regras do Firestore conferem só o formato (lista até 30, data); a soma é conferida pelo app. Depois de aprovar o pacote, rode `regras`.

## Pacote 32 — Serviço concluído mais enxuto (administrador)

- Cada serviço concluído mostra um resumo (concluído em, o que foi feito, valor, já pago / falta pagar, garantia, retorno) e "Ver detalhes" recolhido (início, horários, tempo no cliente, atraso, quem concluiu, composição do valor, cobrança). O técnico vê a tela de antes.
- Pagamentos são linhas tocáveis: tocar abre "Corrigir valor ou dia" / "Apagar pagamento". Os botões do serviço: Corrigir descrição (antigo Editar), Corrigir horários, Corrigir valor (ou Informar valor) e Excluir (confirmação dupla).
- A visita tem um bloco "Falta receber" com "Registrar pagamento" (um serviço) ou "Recebi um valor" (vários) e "Cobrar cliente" (só o saldo). Some quando tudo está pago. Saíram: Marcar como pago, Marcar como a receber e "Cobrar no WhatsApp" por serviço, "Cliente pagou?" (admin) e "Ir até o cliente" em visita concluída.
- Pagar, corrigir ou apagar um pagamento atualiza só o serviço alterado (sem recarregar a visita). As regras do Firestore não mudam.

## Pacote 33 — Serviço concluído: valores, Editar e status

- **Topo**: visita toda concluída não mostra Telefone nem Local (ficam no cadastro do cliente). Mantém Quando, Cliente e Técnicos.
- **Valores (administrador)**: "Valor do serviço" é sempre o valor integral e não cai com pagamento parcial. Com pagamento parcial aparecem "Valor pago" e "Valor a pagar"; nada pago mostra só "Valor a pagar"; quitado mostra só "Valor do serviço" (o histórico de pagamentos fica em "Ver detalhes"). "Valor a pagar" nunca é negativo.
- **Selo "Concluído a receber"**: calculado (serviço concluído, com valor definido e não quitado). Continua concluído para garantia, retorno e histórico; vira "Concluído" ao quitar. Serviço sem valor continua "Concluído".
- **Editar** (só administrador; antigo "Corrigir descrição"): Tipo de serviço (só os tipos cadastrados; não muda valor nem pagamentos; o Desempenho passa a contar no novo tipo), O que foi feito e Informar pagamento (só com saldo). Pagamento acima do saldo é bloqueado e cada pagamento é gravado com data e hora, preservando os anteriores. Registrar pagamento, Recebi, Cobrar cliente, Corrigir horários, Corrigir valor e Excluir continuam.
- **Excluir** serviço concluído pede uma confirmação (a segunda saiu).
- Renomear um tipo no cadastro não altera os serviços já concluídos (o nome fica gravado em cada serviço). As regras do Firestore não mudam.

## Pacote 34 — Concluir serviço: valor informativo e "Valor pago"

- **Valor do serviço** na tela de concluir vem do cadastro de Tipos de serviço e é somente informação (não editável). Se o tipo não tem preço cadastrado, o campo continua editável. Cobrança adicional vai em **Extras** (com descrição) e abatimento em **Desconto**; total = valor + extras − desconto.
- **Valor pago (R$)** (só administrador): em branco ou 0 = nada pago; botão "Pagou tudo" preenche o total; "Valor a pagar" aparece ao vivo quando há saldo. Não pode passar do total. O valor vira o primeiro pagamento, gravado na data/hora da conclusão. Com saldo o serviço fica "Concluído a receber".
- A caixa "O cliente já pagou?" saiu para o administrador; o técnico continua com sim/não. "Corrigir valor" depois de concluído continua editável. As regras do Firestore não mudam.

## Pacote 35 — Cliente clicável e valor como texto

- Nas telas do serviço e de concluir, o nome do cliente abre o cadastro dele (para editar), só para quem pode gerir clientes (administrador, ou técnico com essa permissão); sem permissão continua texto. A seta de voltar do cadastro retorna à tela de origem.
- Na tela de concluir, o "Valor do serviço" com preço cadastrado aparece só como texto (sem caixa de digitação); tipo sem preço continua com campo para digitar.

## Pacote 37 — Textos e "Ver detalhes"

- "Por" (quem concluiu) passou a "Técnico". "Total da visita" passou a "Valor dos serviços" (aparece só com mais de um serviço concluído com valor).
- "Ver detalhes" do administrador: blocos "Horários" (Início, Tempo no cliente, atraso, Técnico) e "Valores" (Valor do serviço, Extras, Desconto, Total em destaque, Cobrado em). O valor fica numa linha só e o rótulo longo quebra.

## Pacote 38 — Cancelado na visita, reagendar um de cada vez e juntar visitas

- Tela de concluir: saiu a frase de ajuda do valor (o "(opcional)" de Extras e Desconto fica) e há mais espaço entre os blocos.
- `pages.yml` ("Publicar site") passou a rodar só manualmente; a cada merge publica apenas o `static.yml`, o que evita o conflito de artifacts.
- Visita com serviço concluído e serviço(s) cancelado(s) (administrador; o técnico só vê informação): cada cartão cancelado tem **Reagendar** e **Excluir**. O Reagendar do cartão reagenda SÓ aquele serviço (`?so=ID`): ele sai da visita antiga e vira um agendamento novo; os outros cancelados continuam na visita antiga.
- Rodapé da visita com concluído: com **um** cancelado não há botões (os do cartão bastam); com **2 ou mais** só **Excluir todos** (sem Editar/Reagendar todos: cada serviço é reagendado pelo próprio cartão). Visita sem concluído mantém Editar/Excluir.
- Ao reagendar um serviço para o MESMO dia, horário, endereço e técnico(s) de uma visita já marcada do mesmo cliente, o app pergunta **"Juntar à visita já marcada"** ou **"Marcar separado"**. Juntando, o técnico fica ocupado a soma do tempo dos serviços e a visita mostra todos os serviços num cartão/aviso só. Em horário diferente no mesmo dia valem as regras normais de disponibilidade; nessa tela, visitas do mesmo cliente e endereço não contam como ocupação do técnico (a conferência ao salvar ainda avisa de conflitos).
- Regra geral: botões que repetem a mesma ação na mesma tela devem ser evitados.

## Pacote 39 — Botões no cartão de cada serviço e ações do agendamento inteiro

- Vocabulário: **agendamento** = o compromisso inteiro (dia, hora, endereço, técnicos); **serviço** = cada trabalho dentro dele. Todos os textos visíveis trocaram "visita" por "agendamento".
- Rodapé da página do agendamento: sem botões. Cada serviço agendado tem no próprio cartão **Editar / Cancelar / Excluir** (e Concluir em destaque). Agendamento ainda sem aparelho/serviço também tem os três botões.
- Cartão **cancelado** (administrador): sempre **Reagendar** e **Excluir** (mesmo sem concluído) e mostra o motivo, se informado. Cartão **concluído**: só **Editar** (menu: tipo, o que foi feito, horários, valor/informar valor, pagamento) e **Excluir**.
- Linha **"Todo o agendamento"** no cartão de cima (só administrador, só com 2+ serviços não concluídos): **Reagendar** e **Cancelar** (só com 2+ agendados) e **Excluir**. Com só cancelados, Excluir apaga todos os não concluídos; o concluído nunca é apagado. Em andamento mantém Reagendar/Cancelar/Excluir.
- **Um grupo de técnicos (1 ou mais) por agendamento**, igual para todos os serviços. Trocar técnico é pelo **Reagendar do topo**, que mostra numa tela só dia, hora, técnicos, endereço e observação (sem lista de aparelhos/serviços). Para incluir serviço, usar o botão "Adicionar aparelhos e serviços" da página.
- **Cancelar** (topo ou cartão) pergunta o **motivo, opcional**; ele aparece no cartão cancelado. Cancelar o último serviço agendado, ou excluir o último serviço, volta para a Agenda.
- **Editar** de um serviço (cartão): tipo, observação, dia e hora. Mudar dia/hora separa o serviço num agendamento próprio, com o aviso "Mudar o dia ou a hora?" (**Salvar** / **Voltar**). Se coincidir data, horário, endereço e técnicos com outro agendamento do cliente, pergunta "Juntar ao agendamento já marcado" ou "Marcar separado".
- Limite conhecido: como um aparelho só pode ter UM agendamento aberto, enquanto outro serviço do mesmo aparelho continuar no agendamento, o dia/hora/técnico do serviço fica travado no Editar do cartão, com aviso para usar o Reagendar do topo.
- Agendamentos antigos com técnicos diferentes por serviço passam a ter o grupo do primeiro serviço aberto ao serem editados. Sem mudança em regras do Firestore nem índices; service worker v49.

## Pacote 40 — Calculadora de BTUs (Ferramentas)

- Fica em **Ferramentas** (`#/ferramentas/btu`), liberada para **administrador e técnico** (o "Enviar horários ao cliente" continua só do administrador). Por isso o técnico passa a ver o quadrado "Ferramentas" no Início.
- É uma **estimativa simplificada** (regra prática de mercado), não o cálculo de carga térmica da NBR 16401. Regras em `public/js/dominio/btu.js`, com os fatores numa tabela só (para calibrar, mudar só os números):
  - base 600 BTU/h por m² (loja 700; cozinha +4.000); fatores de pé-direito, sol, o que fica acima, janelas; +600 por pessoa acima de 2; +600 por aparelho ligado;
  - base, ajuste de sol (±10%), 600 por pessoa e +4.000 da cozinha vêm de fontes populares; **os demais fatores são uma proposta a calibrar**.
- O resultado é a **menor capacidade comercial que cobre o necessário** (7,5k, 9k, 12k, 18k, 24k, 30k, 36k, 48k, 60k). Folga menor que 5% → alerta "No limite". Acima de 60.000 BTU/h → o app **não recomenda aparelho** (manda para projeto de carga térmica).
- Contra dado falso/absurdo: não existe campo de m² livre (área = largura × comprimento); medidas dentro de limites (lados de 1,5 a 30 m, pé-direito de 2,2 a 6 m, área até 200 m², no máximo 1 pessoa a cada 1,5 m², até 20 aparelhos); letra, zero, negativo e mais de 2 casas são recusados e **bloqueiam** o cálculo. Valor possível mas incomum (área maior que 60 m², pé-direito acima de 3,5 m, menos de 2 m² por pessoa, mais de 5 aparelhos, BTU por m² fora de 400–1.200) só calcula depois de marcar "Conferi as medidas e os números", e o resultado registra **quem conferiu, quando e o quê**.
- **Link para o cliente:** na calculadora, o botão **Enviar ao cliente** gera um link (`#/b/<código>`, curto, vale 1 ano; se não der para gravar, usa `#/btu?e=<empresa>&w=<whatsapp>`) e abre o WhatsApp com a mensagem pronta (ou copia). O cliente abre **sem login e sem menu**, vê a mesma calculadora (resultado, recomendação e a conta aberta) e pode tocar em **Enviar para a empresa pelo WhatsApp**: a mensagem leva as medidas que ele digitou, o resultado e o registro do que ele conferiu, para a empresa **conferir na visita**. O WhatsApp que recebe é o de quem gerou o link (se não tiver WhatsApp cadastrado, o app avisa e o link sai sem retorno; só "Compartilhar"). O nome da empresa que vem no link é sempre mostrado como texto (nunca como código) e limpo (60 letras).
- Link curto = nova coleção `linksCurtos` com `tipo: 'btu'` (criado por administrador **ou técnico** da empresa, até 366 dias, até 300 letras; qualquer pessoa com o código lê até vencer). **Muda as regras do Firestore: precisa rodar `regras` depois do merge.**
- Nada do que é digitado na calculadora é gravado. Não salva no cadastro do aparelho do cliente. Service worker v50 (Pacote 40; v51 no Pacote 41).

## Pacote 41 — ajustes da calculadora de BTUs
- Sem "Copiar mensagem": o envio é só pelo botão do WhatsApp.
- Tela do formulário: "Enviar calculadora ao cliente" (manda o link). Tela do resultado: "Enviar ao cliente" (manda o resultado curto); o "Compartilhar" saiu para o técnico. O cliente, na página pública, mantém "Enviar para a empresa pelo WhatsApp" (mensagem detalhada, com as medidas).
- Mensagem curta ao cliente: ❄️ + capacidade recomendada + "Valor estimado. O técnico confirma na visita." Sem NBR nem jargão; acima de 60.000 BTU/h diz que o técnico avalia na visita.
- O resultado abre no topo (foco nos dois números). No formulário o foco/rolagem vai para o próximo campo: botões de escolha avançam ao tocar; campos de número avançam no Enter/Próximo (nunca ao digitar) e não avançam se o valor está com erro.
- Não muda regras do Firestore. Service worker v51.

## Pacote 42 — mensagem do cliente para a empresa e rótulos
- A mensagem que o cliente manda à empresa (calculadora de BTUs) ficou curta: "❄️ Escritório, 10,0 m²: preciso de um aparelho de 12.000 BTUs.", medidas e pessoas/aparelhos numa linha, "Atenção: conferi os números fora do comum: …" só se houve confirmação, e "Podem confirmar na visita?". Sem códigos internos (nomes legíveis), sem NBR.
- Configurações: os 5 botões que desfazem a edição de um texto (lembrete, cobrança e 3 avisos) agora se chamam "Restaurar texto original".
- Não muda regras do Firestore. Service worker v52.

## Ferramentas: Superaquecimento e sub-resfriamento, Conversor de unidades (Pacote 43)

Visíveis para administrador e técnico (acesso `membro`). Nada é gravado; não mexe em regras do Firestore.

- **Conta**: SH = T do tubo de sucção − T de saturação do vapor (orvalho) na pressão de baixa. SC = T de saturação do líquido (bolha) na pressão de alta − T do tubo de líquido. Pressão sempre manométrica, nível do mar (altitude ignorada, ~0,3 K a 1.000 m).
- **Gases**: R-410A, R-32, R-22, R-134a, R-404A, R-407C, R-290, R-600a (R-32, R-290 e R-600a mostram aviso de inflamável). Dados: tabela P-T do CERN, conferida com a carta Arkema/Forane (NIST REFPROP 9.0) e cartas Hudson (R-290/R-600a); diferença entre fontes até ~0,5 K. Interpolação por spline cúbica de ln(P absoluta) × 1/T. Faixa aceita: −40 a 65,6 °C de saturação.
- **Faixas práticas** (sem meta do fabricante): SH com válvula (ou "Não sei", com aviso): normal 4–8 K, atenção 2–4 e 8–12, fora <2 ou >12. SH com capilar/pistão: sem veredito. SC: normal 4–10, atenção 2–4 e 10–14, fora <2 ou >14. Com meta do fabricante: normal até 2 K de diferença, atenção até 4, fora acima.
- **Bloqueios**: pressão fora da tabela; sucção com saturação >30 °C ou líquido com saturação <20 °C; temperatura do tubo fora de −50…120 °C; SH/SC negativo; acima de 40 K; meta fora de 0,5–30 K. **Pedem "Conferi as leituras"** (registrado no resultado, com quem e quando): sucção 22–30 °C, líquido 20–30 °C, SH/SC acima de 25 K.
- **Conversor**: pressão (psi, bar, kPa, kgf/cm², MPa; manométrica ou absoluta), temperatura (°C, °F, K; bloqueia abaixo do zero absoluto), capacidade (BTU/h, kW, TR, kcal/h). Resultados aparecem enquanto se digita.
- A ferramenta é ajuda de bancada, não diagnóstico: vale o manual do fabricante.

## Pacote 44: editar aparelho no agendamento, excluir o último serviço, setas de voltar

- **Editar o aparelho** (administrador): botão "Editar" no cabeçalho de cada aparelho na página do agendamento, em qualquer status e com ou sem serviço. Abre a tela de editar aparelho que já existe e, ao salvar, volta ao agendamento. O novo resumo do aparelho (ex.: cômodo) é copiado para os serviços dele, inclusive concluídos.
- **Excluir o último serviço** (agendado) de um agendamento: pergunta "Deseja excluir também o agendamento?". **Sim** apaga o serviço e o agendamento. **Não** apaga só o serviço: o agendamento continua com cliente, dia, hora, local, técnicos e o aparelho, que fica "Serviço a definir" (Informar o serviço, Editar e Excluir). **Voltar** não apaga nada. Aparelho sem serviço que é a única linha: o Excluir confirma que o agendamento todo sai.
- **Preservação**: excluir serviço ou agendamento nunca apaga o cliente nem os aparelhos do cadastro dele. Só "Excluir cliente" (em Editar cliente) e "Excluir aparelho" (em Editar aparelho) apagam cadastro, com confirmação.
- **Seta de voltar**: toda tela aberta a partir de outra tem seta; as telas do menu (Início, Agenda, Serviços, Clientes, Concluídos, painel do dono) não têm. Resultado e "Como calculamos" das calculadoras e o detalhe do técnico no Desempenho voltam à tela anterior da mesma página (a seta substitui os botões "Voltar ao resultado" e "Voltar para a equipe").

## Pacote 45: Editar serviço enxuto, lápis, Reagendar, endereço sem sugestão, telefone colado

- **Editar serviço** (botão Editar do cartão de um serviço agendado): sem o cartão do cliente (o cliente se edita na página do agendamento). Mostra o aparelho com a observação dele, o serviço com a observação dele e o **Quando** numa linha (dia, hora e técnicos) com o botão **Mudar data** (ícone de calendário). Mudar data abre o seletor "Escolher dia e horário" que já existia (calendário, horários e técnicos). "Reagendar agendamento", "Reagendar serviço" (cancelado) e "Agendar serviço" continuam com o calendário na tela.
- **Trocar o tipo de serviço**: lápis ao lado do nome do serviço (só ícone, com a descrição "Trocar o tipo de serviço"). Pergunta só "Qual serviço?". **Foi retirada a pergunta "Quanto tempo vai levar?"**: ao trocar o tipo vale o tempo padrão dele (o ajuste de duração por serviço deixou de existir nessa tela e na de agendar novo). Escolher o mesmo tipo não muda nada.
- **Editar o aparelho** na página do agendamento (administrador): virou lápis (só ícone, descrição "Editar o aparelho"), ao lado do nome do aparelho. Botões só com ícone têm área de toque de 44 px.
- **Aparelho sem serviço** ("Serviço a definir"): o botão do cartão que mudava dia, hora e técnico passou de "Editar" para **Reagendar** (ícone de relógio), para não haver dois "Editar". Abre a mesma tela "Editar serviço". Cancelar e Excluir continuam.
- **Endereço do cliente**: todos os campos de endereço (inclusive CEP e a busca por rua) pedem ao navegador para não sugerir endereços salvos (`autocomplete="off"`). O Android pode ignorar esse pedido; se continuar sugerindo, desligar em Chrome > Configurações > Preenchimento automático > Endereços.
- **Telefone colado** com código do país ("+55 81 99862-4380", "5581998624380"): a máscara tira o 55 quando há 12 ou 13 dígitos; o campo do cliente aceita até 20 caracteres para a colagem não ser cortada. Vale para todos os campos de telefone com a máscara.
- Não muda regras do Firestore. Service worker v55.

## Pacote 46 — barra fixa "Adicionar aparelhos e serviços"
- Na página do agendamento (só quando já existe serviço de verdade), o botão "Adicionar aparelhos e serviços" fica numa barra de ponta a ponta colada no rodapé, sempre à vista, com área segura do celular e espaço no fim da página para o último aparelho não ficar escondido.
- É o mesmo botão e a mesma ação de antes (sem botão duplicado). Não aparece na Agenda, no Agendar nem em outras páginas. Se a barra "Em serviço" estiver visível, a barra fica logo acima dela.

## Pacote 47 — Folgas da equipe
- Fica em **Administrativa → Equipe → Folgas da equipe** (botão logo abaixo de "Novo funcionário"; só administrador). **A Agenda não mostra nem marca folga**: ela só usa a informação na hora de agendar.
- **Tela da equipe:** calendário em que cada dia mostra um número vermelho (quantos funcionários estão de folga); tocar num dia lista quem não trabalha e o motivo (tocar na pessoa abre as folgas dela); cartão **Toda a equipe** (feriado, recesso, outro: ninguém é oferecido nesse período; remover pela lista ou pelo dia); lista de funcionários (Você + técnicos ativos) com "Trabalha hoje" / "De folga hoje" e a próxima folga.
- **Tela de um funcionário:** calendário com ponto vermelho nos dias de folga; dia tocado mostra o motivo e **Remover esta folga**; "Próximas folgas" lista com Remover; botão **Marcar folga**.
- **Marcar folga:** motivo (Folga, Férias, Licença, Atestado, Outro), primeiro dia e último dia (opcional; em branco = só o primeiro; não começa antes de hoje; máximo 550 dias). **Repetir toda semana** (interruptor): escolhe os dias da semana e "a partir de" (sem data final; não aceita os 7 dias). Folga fixa só conta nos dias em que a empresa abre; "Trabalhar só neste dia" abre uma exceção naquele dia; para mudar os dias de uma folga fixa, remove e marca de novo.
- A folga é sempre do **dia inteiro**. Folga de toda a equipe usa `tecnicoUid = '*'` (feriado, recesso, outro) e vale para todos.
- **Técnico de folga não é oferecido**: nem na lista de técnicos livres do seletor de dia e hora, nem nos horários do link enviado ao cliente (mesma regra), nem para assumir a visita de um colega atrasado. Se todos estiverem de folga num dia, o dia fica sem horários.
- **Agendamentos que já existem não são mexidos.** Ao salvar uma folga sobre dias com agendamento, o app lista (até 8, com "e mais N") e pergunta "Salvar mesmo assim" / "Voltar". Reagendar ou trocar o técnico fica com o administrador.
- Guardado em `empresas/{id}/folgas` (todo membro lê; só o administrador grava) → **muda as regras do Firestore (rodar `regras`)**. Fora deste pacote: backup/restauração não inclui folgas; o técnico ver as próprias folgas e o pedido de folga com aprovação ficam para depois.

## Pacote 49 — Concluir serviço: Valor pago em três opções e extras em cartão

- **Valor pago (administrador)** vira uma escolha de um toque: **Ainda não pagou** (padrão) | **Pagou tudo** | **Outro valor**. O botão "Pagou tudo" saiu (era redundante). Substitui a regra do Pacote 34 de "não pode passar do total".
- **Outro valor menor** que o total: o cliente fica devendo e o serviço fica "Concluído a receber". **Maior** que o total: não bloqueia; a diferença entra como o extra **"Ajuste de valor"** (com motivo opcional, até 40 letras: "Ajuste de valor: motivo"), o total sobe e o serviço fica quitado. Total continua = valor + extras − desconto. Vazio ou inválido em "Outro valor" é bloqueado.
- Um aviso ao vivo mostra o efeito (a receber / nada a receber / quanto fica devendo / ajuste). O técnico continua só com "O cliente já pagou?".
- **Extras** (concluir serviço e Corrigir valor): cada extra é um cartão de duas linhas (descrição; valor com R$) com "×" para remover; atalhos **Material**, **Deslocamento** e **Outro** (cria a linha já com o nome e o cursor no valor); subtotal "Extras". O botão "+ Adicionar extra" foi substituído pelos atalhos. Limite de 20 extras. As regras do Firestore não mudam.

## Pacote 50 — Pedidos de plano (Pix conferido à mão) e aviso de vencimento

- **Fluxo:** Meu plano → "Quero o plano X" (ou "Renovar plano X", que agora existe para o plano atual) → tela do pedido com o **código** (MT- e 6 letras/números sem confusão), a **chave Pix** com "Copiar", as instruções e os avisos → "Já paguei" REGISTRA o pedido e abre o WhatsApp do dono (número em Planos → Regras gerais). Se o número não estiver cadastrado, o pedido vale do mesmo jeito (o dono o vê na lista). **Não há verificação automática do Pix**: o dono confere no banco.
- **Um pedido aberto por empresa.** O administrador pode **cancelar** enquanto aberto; "Enviar de novo no WhatsApp" fica na tela Aguardando. Recusado mostra o motivo; depois dele (ou de cancelado/ativado) pode pedir de novo.
- **Dono:** menu "Pedidos" (abas Abertos | Encerrados, "há N dias" a partir de 7); o Resumo avisa quando há pedido aguardando. "Confirmar e ativar" pede confirmação ("Recebeu R$ X de EMPRESA?") e grava, num lote só (tudo ou nada), o plano/validade da empresa e o fechamento do pedido: repetir o toque não soma 30 dias de novo. "Recusar" pede um motivo (Pix não localizado, Valor diferente, outro). Depois de ativar, "Avisar a empresa no WhatsApp" (o WhatsApp pergunta o contato). Avisos na tela do dono: plano removido, empresa removida e valor do pedido diferente do preço de hoje.
- **Validade (30 dias):** renovação com plano vigente soma ao fim atual; **novo plano durante o teste** conta do fim do teste (não perde dias); **troca de plano**, plano vencido ou Grátis contam de hoje (os dias que sobravam do plano antigo NÃO são somados — a tela do pedido avisa).
- **Avisos ao administrador antes de pedir:** limite de clientes do plano menor que os clientes que a empresa já tem (continuam guardados; só não cadastra novos acima do limite) e troca de plano. Sem chave Pix e sem instruções, o botão fica "Pagamento ainda não disponível".
- **Aviso de vencimento** (já existia, 7 dias antes): o texto agora diz "vence hoje / amanhã / em N dias"; Meu plano mostra o mesmo aviso.
- **Redundância eliminada:** o cartão "Como pagar" de Meu plano e o botão "Contato de vendas indisponível" saíram (o pedido concentra tudo); "Trocar plano" + "Renovar +30 dias" em Contas ficam só para ajustes manuais e cortesias.
- **Chave Pix** é um campo novo em Regras gerais; "Instruções de pagamento" continua (texto livre). Muda as regras do Firestore (coleção `pedidosPlano`, campo `chavePix` em `config/regras`).

## Pacote 51 — Concluir serviço: um botão só para serviços, materiais e descontos

- **Tela limpa.** Em Concluir serviço (e em Corrigir valor) o bloco de valores mostra só o valor do serviço, os lançamentos já feitos (linhas pequenas com ×), o botão **"+ Serviços / materiais / descontos"** e o total. Saíram: a legenda "Toque para adicionar:", os atalhos Material/Deslocamento/Outro, os cartões de extra com dois campos, o campo "Desconto" separado e o subtotal "Extras". É opcional: o cartão só abre ao tocar.
- **Cartão do lançamento** (campos vazios): tipo **Serviço | Material | Desconto | Outro**. Serviço = lista dos serviços cadastrados; ao escolher, o valor do cadastro entra (dá para mudar). Material = descrição opcional (sem texto vira "Material"; com texto, "Material: capacitor"). Outro = descrição obrigatória (ex.: Deslocamento). Desconto = só o valor; vários descontos somam numa linha só. Valor maior que zero. Cartão aberto com valor digitado e não adicionado bloqueia o envio com aviso.
- **A lista de serviços não traz os que já estão no agendamento** (qualquer serviço do mesmo agendamento que não foi cancelado, concluído ou ainda aberto): o valor deles já está no total e um serviço feito não se repete. Também não repete um serviço já lançado no mesmo cartão. Em Corrigir valor não há lista de serviços (sem o contexto do agendamento): ficam Material, Desconto e Outro.
- **Dados gravados não mudam:** serviços, materiais e outros continuam sendo "extras" (descrição + valor, até 20) e os descontos somam no desconto único. As regras do Firestore não mudam.
- **Valor pago:** os três botões cabem numa linha ("Não pagou" | "Pagou tudo" | "Outro valor").
- **Aguardando reagendamento:** o botão "Editar" passou a **"Reagendar"** (a tela já se chamava Reagendar agendamento).

## Pacote 52 — Prestadores (Beta), etapa 1: perfil e lista do dono

- **Quem usa:** o administrador de qualquer empresa, em **todos os planos** (inclusive o Grátis). Técnico comum não vê (nem o atalho do Início, nem a tela por endereço). O dono do aplicativo tem o item **Prestadores** no menu dele.
- **Um perfil por empresa** (o administrador é o prestador). Dados: nome na rede, serviços (escolhidos entre os **tipos de serviço da própria empresa**, até 10, sem outro cadastro), cidade e bairros atendidos, WhatsApp (obrigatório, com DDD), "Sobre você" (opcional, até 200 letras) e **Ligado/Pausado**. Sem fotos.
- **Situações:** Ligado (recebe indicações), Pausado (o administrador pausou), Pausado pelo dono (só o dono desfaz; o administrador pode editar o perfil, mas a pausa do dono continua) e Saiu da rede.
- **Sair da rede** pede confirmação e **não apaga nada**: o perfil fica guardado (compras e avaliações das próximas etapas) e some da lista do dono. "Voltar para a rede" reabre o formulário com os dados guardados.
- **Dono:** lista (Todos | Ligados | Pausados, busca por nome ou cidade), detalhe com WhatsApp do prestador e **Pausar / Ligar de novo**. O dono não edita o perfil do prestador.
- **Fora desta etapa (próximas):** oportunidades e link curto, reserva de 10 minutos, Pix com confirmação do dono, liberação do contato, avaliações e nota. Nenhum contador dessas etapas aparece ainda.
- **Regras do Firestore:** nova coleção `prestadores/{empresaId}` (WhatsApp validado por formato `55` + 10 ou 11 dígitos; ninguém apaga). Precisa publicar as regras (`regras`) depois do merge.

## Pacote 53 — Conta que é administrador e dono do aplicativo

- Se a MESMA conta é administradora de uma empresa e dona do aplicativo (documento `donosApp/{uid}`), o app abre como administrador. Antes, o painel do dono só abria digitando o endereço.
- **Administrativa** ganha a linha **"Painel do dono"** (só para quem é dono do app). No painel do dono, o menu ganha **"Meu app"** (só para quem também tem empresa) para voltar ao Início. Quem é só dono não vê "Meu app"; administrador comum não vê "Painel do dono". Nenhuma regra do Firestore muda.

## Pacote 54 — Prestadores (Beta), etapa 2: oportunidades

- **Fluxo:** o cliente pede o serviço ao dono do app (fora do app, por WhatsApp). O **dono** abre *Prestadores → Oportunidades → Nova oportunidade*, informa serviço, cidade, bairro (opcional), resumo (opcional, até 200 letras), **valor da indicação (definido pelo dono em cada oportunidade)** e o contato do cliente (nome e WhatsApp).
- **Sugestão automática:** o app lista só prestadores **Ligados** (na rede, não pausados por si nem pelo dono). Vêm **marcados** os que fazem o serviço (algum serviço do perfil contém o pedido ou o contrário, sem acento nem maiúsculas) **e** atendem a cidade (o texto "atende" contém a cidade). Os demais vêm desmarcados, com o motivo. O dono ajusta e confirma; mínimo 1, máximo 30 prestadores.
- **Envio:** a oportunidade recebe um **código de 8 caracteres** e um link curto `#/o/CÓDIGO`. Na tela da oportunidade, cada prestador escolhido tem o botão "Enviar no WhatsApp" (mensagem curta, sem dado do cliente).
- **O prestador** (administrador) vê a lista em *Prestadores → Oportunidades* e abre o detalhe: serviço, local, resumo e valor. O **contato do cliente não aparece** — só depois do pagamento (etapa 55). Quem não foi escolhido (ou técnico) recebe "Oportunidade não encontrada".
- **Cancelar:** só o dono; a oportunidade fica "Cancelada" e some o envio. Ninguém apaga.
- **Dados do cliente:** ficam em `oportunidades/{código}/privado/contato`, lido só pelo dono (nesta etapa).
- **Regras do Firestore:** novas coleções; precisa publicar as regras (`regras`) depois do merge.
- **Ainda não existe:** reserva, Pix, liberação do contato e avaliações (etapas 55 e 56).

## Pacote 55 — Prestadores (Beta), etapa 3: reserva, Pix e liberação do contato

- **Reservar:** na oportunidade, o prestador toca em "Reservar por N minutos". Só **uma** reserva vale por vez; enquanto vale, os outros prestadores veem "Outro prestador está com esta oportunidade". **N é definido pelo dono** em Planos → Regras gerais ("Minutos de reserva", de 1 a 60; padrão 10).
- **Pagar:** o app mostra o valor, um código **MT-xxxxxx** e a **chave Pix do dono** (a mesma de Regras gerais, usada nos planos), com "Copiar chave Pix". O prestador escreve o código na mensagem do Pix e toca em **"Já paguei"**.
- **Conferir:** a oportunidade aparece no Painel do dono com o selo "Conferir pagamento". Na tela dela há a lista de reservas; o dono confere o Pix no banco e escolhe **"Confirmar pagamento e liberar contato"** ou **"Devolver / não confirmar"**. Não há verificação automática de Pix.
- **Contato:** só depois de confirmado o prestador vê nome e WhatsApp do cliente e o botão "Abrir WhatsApp" (mensagem pronta). Quem não pagou nunca vê.
- **Tempo acabou:** sem "Já paguei", a vaga volta a ficar livre e outro prestador pode reservar. Quem perdeu a vaga mas já pagou toca em "Já paguei" mesmo assim: o dono vê **"pagou fora do prazo"** e decide (confirmar, se a vaga estiver livre, ou devolver o Pix por fora do app).
- **Pagamento informado trava a vaga** até o dono decidir. Se o dono devolve, a vaga fica livre. Se outro prestador já está com a indicação travada, o app não deixa confirmar um segundo.
- **Ainda não existe:** avaliações (etapa 56).
- **Regras do Firestore:** novas regras para `reservas/{MT-xxxxxx}`, `oportunidades/{id}/reserva/atual`, leitura do contato pelo comprador e o campo `minutosReserva` em `config/regras`. Precisa publicar as regras (`regras`).

## Pacote 56 — Prestadores (Beta): ajustes de tela

- **Painel do dono → Prestadores:** os filtros Todos, Ligados e Pausados ficam **numa linha só**, com a mesma largura.
- **Detalhe do prestador** (dono e o próprio prestador): o nome do campo fica **acima** do valor, na largura toda. A linha "Empresa" só aparece quando o nome do prestador é **diferente** do nome da empresa.
- **Serviço pedido** (Nova oportunidade): vira um campo de seleção. Ao tocar, a lista **sobe de baixo** com busca (sem acento nem maiúscula), o serviço escolhido marcado e a saída "+ Usar “texto”" (ou "+ Outro serviço (digitar)") para um serviço que não está na lista. A lista vem dos serviços dos prestadores na rede.
- **Não há botão Excluir** para o prestador: o dono só pausa (decisão do dono do aplicativo).
- Não muda regras do Firestore.

## Pacote 57 — Prestadores (Beta): oportunidade completa

- **Quem cria:** só o dono do aplicativo cria oportunidade e cadastra o que vale para ela. O prestador (administrador com login) só recebe; não cria oportunidade nem cadastra outro prestador (as regras do Firestore garantem).
- **Nova oportunidade em 3 passos:** (1) serviços, tipo de atendimento (residencial, comercial, urgente), quantidade de aparelhos e descrição; (2) cliente e local (nome, WhatsApp, cidade, bairro, rua, número, complemento, referência, observações) com a **autorização do cliente obrigatória** (LGPD); (3) taxa, vagas, prazo e quem recebe.
- **Serviços:** vêm só dos prestadores **Ligados** (sem repetir). O dono escolhe um ou mais, só da lista (não existe mais "Outro serviço (digitar)"). Abaixo mostra quantos prestadores fazem os serviços; se nenhum, não continua.
- **Quem recebe:** só aparecem prestadores Ligados que fazem **pelo menos um** dos serviços; cada um mostra o que cobre. **Ninguém vem marcado**; "Marcar todos" é um atalho (só com mais de um). Outra região só ganha a etiqueta "Outra região" (não esconde).
- **Taxa:** a taxa padrão (Planos e regras) já vem preenchida; o dono muda em cada oportunidade.
- **Vagas (1 a 5, padrão 1):** com 1 vaga vale a trava do Pacote 55 (reserva exclusiva por alguns minutos). Com mais vagas não há trava: todos podem pagar ao mesmo tempo e o dono confirma os primeiros; os demais ele devolve. O dono só consegue confirmar enquanto houver vaga (o app e as regras recusam além do limite). Quando todas estão confirmadas a oportunidade fica "Vagas preenchidas".
- **Prazo (6 h, 24 h, 48 h, 7 dias; padrão 24 h):** depois dele ninguém reserva ("Expirada"). Quem já informou o pagamento continua aguardando o dono.
- **Pix completo (Planos e regras):** tipo da chave, chave, titular, instituição e taxa padrão. A mesma chave serve aos pedidos de plano; não há campo duplicado.
- **1ª mensagem de WhatsApp (dados parciais):** serviços, bairro e cidade, aparelhos, **primeiro nome** e **telefone com o meio escondido** `(81) 9****-**21`, taxa, Pix (chave, tipo, titular, instituição) e o link da oportunidade. Não leva rua, número nem telefone completo. O código MT-… é gerado quando o prestador reserva, por isso não vai nesta mensagem.
- **2ª mensagem (dados completos):** só depois do pagamento confirmado: nome, telefone, endereço completo, referência, observações.
- **Estado do envio:** o app **não envia** sozinho. "Abrir WhatsApp" só marca **Preparada**; só o dono, ao tocar em "Marcar enviada", muda para **Enviada** (nunca volta). Por prestador e por mensagem (1ª e 2ª).
- **Quem confirmou:** a confirmação ou devolução guarda o responsável e a data/hora.
- **Liberação do contato:** ao confirmar, o dono grava `liberados/{empresaId}`; é o que dá ao prestador acesso ao contato (vale para 1 ou mais vagas).
- **Regras do Firestore:** mudam (oportunidade completa, contato com endereço e consentimento, `liberados`, `envios`, `vagasPreenchidas`, decisão registrada, Pix completo). Precisa publicar com `regras` depois do `pacote`.
- **Fica para os próximos pacotes:** prestador só com WhatsApp (sem login) cadastrado pelo dono, acompanhamento dos 9 estados por prestador, lista de pagamentos, cartão de contato pela API oficial do WhatsApp.


## Pacote 58 — Prestadores (Beta): cartão de contato do cliente
- Depois de confirmar o pagamento, o dono vê "Enviar ao prestador" em 2 passos, cada um com o seu estado (Não enviada, Preparada, Enviada): "1. Dados completos" (texto pelo WhatsApp) e "2. Contato do cliente" (cartão).
- "Compartilhar contato" monta um cartão vCard (.vcf) com nome e telefone (`waid`), para o WhatsApp mostrar o botão "Conversar" e o prestador não digitar o número. O celular abre o menu de compartilhar; o dono escolhe o WhatsApp e a conversa do prestador (o app não escolhe a conversa).
- Plano B: se o aparelho não compartilha arquivos, o cartão é baixado e o app avisa para enviar em Anexar → Contato.
- Compartilhar marca só "Preparada"; "Enviada" só quando o dono confirma em "Marcar enviado" (rótulo único em todos os envios).
- Correção: oportunidade antiga sem rua/número não mostra mais "undefined" no endereço; só aparecem as partes que existem.
- Envio automático do cartão pela API oficial do WhatsApp fica para o Pacote 60 (exige conta Meta).

## Pacote 59 — Prestadores (Beta): um botão para enviar, área de atuação e prestador sem login
- **Envio ao prestador, um botão por passo.** Saíram o texto de "dados completos" e o "Marcar enviado". Na 1ª mensagem o botão é "Abrir WhatsApp" e, depois de confirmado o pagamento, o único botão é "Compartilhar contato" (cartão do cliente). Tocar já marca "Enviada" e o botão passa a "Enviar de novo". Se o dono fechar o menu de compartilhar sem escolher, nada é marcado. O prestador vê só cidade e bairro antes de pagar e só o contato depois.
- **Tipo de atendimento:** Residencial, Comercial ou Industrial. "Urgente" saiu; oportunidades antigas continuam abrindo com o rótulo antigo.
- **Área de atuação do prestador:** residencial, comercial e/ou industrial (marca um, dois ou os três). Cadastros antigos atuam em todas. A lista "Quem recebe" mostra só quem atua no tipo escolhido e faz os serviços pedidos.
- **"Faz todos os serviços":** cobre qualquer serviço, até os que não estão na lista. Quem marca "Todos" aparece em toda oportunidade (respeitando a área).
- **Prestador sem login:** o dono cadastra em Prestadores → "Novo prestador" (nome da empresa, WhatsApp, serviços, área, cidade e bairros) e edita pelo "Editar cadastro". Ele recebe só pelo WhatsApp: a 1ª mensagem não tem link, só "responda PAGUEI". Quando o Pix cair, o dono toca em "Registrar pagamento recebido": a reserva já nasce confirmada, a vaga é contada, o contato fica liberado e o dono envia o cartão. O prestador com login continua reservando e informando o pagamento pelo app.
- **Formulário único:** o perfil do prestador com login e o cadastro feito pelo dono usam os mesmos campos (um formulário só).
- **Regras do Firestore:** novos campos do perfil (`areas`, `todosServicos`, `externo`), criação e edição do prestador sem login só pelo dono, `industrial` no lugar de `urgente` e reserva confirmada criada pelo dono para prestador sem login. Precisa publicar as regras (`regras`) depois do merge.
- **Fica para depois:** lista de pagamentos e acompanhamento por prestador, cartão automático pela API oficial do WhatsApp, mapa com raio de atuação (Pacote 61).


## Pacote 60 — Prestadores (Beta): serviços fixos, contato pelo WhatsApp e excluir/arquivar oportunidades

- **Área de atuação**: no cadastro novo vem tudo desmarcado; o prestador marca uma, duas ou as três (precisa marcar ao menos uma). Quem já estava cadastrado sem o campo continua atendendo as três.
- **Serviços que o prestador faz**: só **Instalação de ar condicionado**, **Limpeza de ar condicionado**, **Manutenção de ar condicionado** e **Todos os serviços de ar condicionado** (inclui os três e qualquer outro, como carga de gás). Marcar "Todos" desmarca os três; marcar um dos três desmarca "Todos". Nada vem marcado. Cadastros antigos: nomes de instalação/limpeza/manutenção viram os fixos; qualquer outro serviço (ex.: "Carga de gás") vira "Todos".
- **Oportunidade**: o dono escolhe entre os três fixos ou digita um **outro serviço**. Serviço fora dos três só é indicado a prestador que faz "Todos". A lista de serviços não depende mais do que o administrador cadastrou em tipos de serviço.
- **Contato do cliente**: depois do pagamento confirmado há um botão, **"Enviar contato do cliente"**, que abre a conversa do WhatsApp do prestador com o nome do cliente e o link `wa.me` dele; tocar marca "Enviada" e o botão vira "Enviar de novo". Acabaram o cartão .vcf, o menu de compartilhar e o arquivo baixado.
- **Lista de oportunidades (dono)**: um botão só por caso. **Excluir** quando nenhum pagamento foi confirmado (apaga a oportunidade, o contato do cliente, os envios, a vaga e as reservas não pagas; pede confirmação e avisa se há pagamento esperando conferência). **Arquivar** quando houve pagamento confirmado e a oportunidade já não está aberta (cancelada, expirada ou com vagas preenchidas); fica na aba **Arquivadas**, de onde se **Desarquivar**. Aberta com pagamento confirmado: sem botão (cancele antes). Regras do Firestore: o dono só apaga se `vagasPreenchidas == 0`; reserva confirmada nunca é apagada; arquivar muda só `arquivada`.


## Pacote 61 — Prestadores (Beta): "Outros serviços"

- No cadastro do prestador (o próprio e o feito pelo dono) entra o bloco **"Outros serviços"**, **recolhido por padrão**: toca no título para abrir. Dentro: **Geladeira / freezer**, **Chopeira / câmara fria / balcão** e **Outro (digitar)** (nomes separados por vírgula, até 5). Fechado, o título mostra quantos itens há ("Outros serviços (2)"); ao editar quem já tem itens, vem aberto. Nada vem marcado.
- "Serviços que faz" (ar condicionado) não muda. Basta ter **um** serviço de ar condicionado, "Todos" **ou** algum item de "Outros serviços".
- **Oportunidade**: a lista de serviços tem os 3 de ar condicionado, Geladeira / freezer e Chopeira / câmara fria / balcão, mais "Outro serviço (digitar)".
- **Quem recebe**: geladeira e chopeira só chegam a quem marcou esse item em "Outros serviços" ("Todos os serviços de ar condicionado" **não** cobre). Serviço digitado chega a quem faz "Todos" ou digitou algo parecido em "Outros serviços". Os de ar condicionado seguem como no Pacote 60.
- Cadastros antigos não mudam (sem o campo `outros`).

## Pacote 62 — Equipamento, serviços e acesso

- **Perfil do prestador:** sai "Todos os serviços de ar condicionado"; marcar Instalação, Limpeza e Manutenção já quer dizer que faz todos. "Outros serviços" (recolhido) tem um botão por equipamento — Geladeira, Freezer, Chopeira, Câmara fria, Balcão — mais o campo para digitar outros. Cadastros antigos são lidos no formato novo, sem reescrever o banco.
- **Nova oportunidade:** um equipamento por oportunidade (Ar condicionado, Geladeira, Freezer, Chopeira, Câmara fria, Balcão ou Outro, que o dono digita). Só ar condicionado tem a lista de serviços (3 fixos + "Outro serviço"); nos demais o dono descreve o serviço (obrigatório) e o serviço da oportunidade é o próprio equipamento. Cliente com ar condicionado e geladeira = duas oportunidades.
- **Acesso ao equipamento (opcional):** Fácil (ao alcance, sem escada), Médio (escada pequena), Difícil (escada grande, andaime ou risco de queda). Sem escolha, a linha não aparece. O prestador vê Equipamento e Acesso antes de pagar; a localização continua só cidade e bairro.
- **Quem recebe:** ar condicionado = quem marcou o serviço (serviço digitado = quem marcou os três); outro equipamento = quem marcou esse equipamento (ou digitou algo parecido). O raio de atuação (esconder quem está fora) é do Pacote 64.

## Pacote 63 — Serviços por equipamento

- **Nova oportunidade:** todo equipamento tem "Serviços pedidos" (vários), com a lista própria dele. Ar condicionado: os 3 fixos + "Outro serviço (digitar)". Geladeira, Freezer, Chopeira, Câmara fria e Balcão: lista própria (carga de gás, troca do compressor etc.) terminando em "Outros", para quando o cliente não sabe informar; sem digitar. Equipamento "Outro" (digitado): só "Outros" ou o serviço digitado. Trocar de equipamento limpa os serviços escolhidos. A descrição voltou a ser opcional em todos.
- **Só da oportunidade:** o cadastro do prestador continua marcando apenas o equipamento; quem faz o equipamento recebe qualquer serviço dele.
- **Dados:** `servicos` = serviços escolhidos; `servico` (título) = "Geladeira · Carga de gás + Outros" nos outros equipamentos; `equipamento` separado.
- **Mensagem e telas:** o equipamento vem antes do serviço; a linha "Equipamento" só aparece na página quando o título ainda não o traz (ar condicionado).

## Pacote 64 — Estado, cidade e raio de atuação
- **Prestador:** escolhe Estado e depois Cidade em listas com busca (sem digitar) e o **raio de atuação** de 5 a 100 km (padrão 30) num controle, com o círculo desenhado no mapa. Não existe "atende todo o Brasil".
- **Oportunidade (dono):** Estado e Cidade do cliente também em listas; o bairro continua digitado.
- **Quem recebe:** só aparece o prestador cuja cidade-base está a até o raio dele da cidade do cliente (distância em linha reta entre os centros das cidades). **Fora do raio fica escondido**; se ninguém sobra, aparece o aviso "Ninguém atende esta cidade".
- **Prestadores antigos (sem raio):** continuam aparecendo, com o aviso **"sem raio definido"**, até configurarem Estado, Cidade e raio no perfil.
- O texto antigo `atende` passa a ser derivado ("Cidade/UF") e só continua sendo mostrado nos cadastros antigos.
- Dados das cidades: 5.571 municípios (nome e coordenadas do centro) embutidos no app, de https://github.com/kelvins/municipios-brasileiros (MIT, a partir do IBGE); gerados por `scripts/gerar-municipios.py`.
- Mapa: OpenStreetMap (ladrilhos de `tile.openstreetmap.org`, com crédito "© OpenStreetMap"); o CSP libera só esse endereço para imagens.

## Pacote 65 — Ar condicionado com lista completa e "Dificuldade de acesso"
- **Nova oportunidade:** ar condicionado passa a se comportar como os outros equipamentos: lista própria de serviços (Instalação, Limpeza (higienização), Manutenção preventiva e corretiva, Carga de gás, trocas de capacitor, compressor, placa, motor do ventilador e sensor, desentupimento do dreno, reparo de vazamento/solda, tubulação, desinstalação, mudança, visita técnica) com **"Outros"** no fim. Sem "Outro serviço (digitar)": quem não sabe informar escolhe "Outros".
- **Quem recebe:** todo prestador de ar condicionado (marcou ao menos um dos 3 serviços do perfil) recebe qualquer serviço da lista. O perfil do prestador não muda. A contagem "N prestadores fazem este equipamento" aparece ao escolher o equipamento, como nos outros.
- **Título da oportunidade:** sempre "Equipamento · serviços" (ex.: "Ar condicionado · Carga de gás (recarga)"). Oportunidades antigas continuam como estavam.
- **Dificuldade de acesso ao equipamento (opcional):** só os três botões Fácil, Médio e Difícil, sem as explicações. Aparece como "Dificuldade de acesso" no detalhe do dono, na página do prestador e na 1ª mensagem.

## Pacote 66 — Mensagens de WhatsApp que vendem o serviço
- **1ª mensagem (antes do Pix):** abre com "Surgiu um cliente para você na rede Meu Técnico"; equipamento e serviços numa linha só ("🧊 Ar condicionado · Instalação"); explica que a indicação custa R$ X e que **o contato completo do cliente é liberado assim que o Pix for confirmado**; diz a regra das vagas ("Atende quem pagar primeiro" com 1 vaga; "São N vagas: atende quem pagar primeiro" com 2 ou mais); e termina em **"Como garantir"** com passos numerados: 1) pagar o Pix (chave, titular, instituição), 2) responder PAGUEI (ou tocar no link), 3) receber o contato.
- **Reserva:** "Ao tocar no link, sua vaga fica reservada por N minutos" (N vem das regras globais) só aparece quando a mensagem leva o link, porque a reserva começa ao abrir a página. Prestador sem login não recebe link nem aviso de reserva.
- **2ª mensagem (Pix confirmado):** "Pagamento confirmado. Este cliente é seu.", nome do cliente, link do WhatsApp e uma dica de responder rápido. Continua sem endereço.
- Sem chave Pix configurada, o passo do Pix some e os passos se renumeram.

## Pacote 67 — Excluir oportunidades e prestadores sem login
- **Lista de oportunidades limpa:** cada cartão tem um menu ⋮ (Arquivar/Desarquivar, Excluir, Selecionar). Os botões soltos por cartão foram removidos.
- **Oportunidade aberta com pagamento** não pode ser arquivada nem excluída ("Cancele antes"). Aberta sem pagamento pode ser excluída como antes.
- **Selecionar:** "Selecionar todas" marca só as oportunidades aptas da aba atual; barra fixa embaixo com "N selecionadas", Arquivar (Desarquivar nas Arquivadas) e Excluir.
- **Confirmação única** para 1 ou várias: diz quantas deixam um registro no Histórico e quantas somem; dados do cliente são apagados; não dá para desfazer; devolução de Pix é feita fora do app.
- **Histórico:** excluir uma oportunidade que teve pagamento apaga contato, envios, liberações e reservas e grava `historico/{código}` só em texto: data, serviço, cidade, valor (valor × pagantes) e quem pagou. Nunca guarda dados do cliente. É somente leitura, só o dono vê; aba "Histórico" aparece só quando há registros.
- **Prestador sem login (externo):** o dono pode editar e excluir ("Excluir prestador", com confirmação; o Histórico mantém o nome). Prestador com login não é editado nem excluído pelo dono.

## Pacote 69 — Listas e detalhe sem texto espremido
- **Cartão de oportunidade:** título na linha inteira; local, valor e nº de prestadores embaixo; selo de status abaixo do texto; menu ⋮ dentro do cartão no canto; sem círculo de iniciais e sem seta (o cartão inteiro abre o detalhe).
- **Contas, Prestadores e Pedidos (painel do dono):** o selo de situação passa para baixo do texto (antes ficava ao lado e esmagava nome e e-mail). Avatar e seta continuam nessas listas.
- **Detalhe da oportunidade:** o nome do serviço aparece só no título da página; o cartão começa pelo selo de status (numa linha); dados do cartão e do cliente com o rótulo em cima e o valor na largura toda.

## Pacote 70 — Prestador sem título repetido e "Marcar/Desmarcar todos"
- **Oportunidade vista pelo prestador:** o nome do serviço aparece só no título da página; o cartão começa pelo selo de status (numa linha); dados com o rótulo em cima e o valor na largura toda (igual à tela do dono).
- **Nova oportunidade, "Quem recebe":** o botão **Marcar todos** vira **Desmarcar todos** quando todos estão marcados; ao tocar, desmarca todos. Marcar ou desmarcar um à mão atualiza o texto do botão.

## Pacote 71 — Menus ⋮ na página do agendamento
- **Aparelho:** o lápis virou o menu ⋮ (sem borda, só o ícone): **Editar aparelho**, **Trocar aparelho** e **Remover da visita** (em vermelho).
- **Trocar aparelho:** passa os serviços ABERTOS (agendados) desta visita para outro aparelho do mesmo cliente (lista só os que ainda não têm o mesmo serviço nesta visita) ou leva a "+ Cadastrar outro aparelho". Serviço concluído não muda de aparelho (opção desativada, com explicação). O aparelho antigo continua cadastrado.
- **Remover da visita:** tira da visita o aparelho e os serviços não concluídos dele, com confirmação. O aparelho continua cadastrado no cliente ("Excluir aparelho" fica só na tela de edição do aparelho). Se for o único aparelho da visita, o agendamento inteiro é apagado (a confirmação avisa). Concluído fica no registro (opção desativada se só houver concluídos).
- **Serviço:** o cartão mostra o nome do serviço pequeno; os botões Editar/Cancelar/Excluir/Reagendar viraram um único menu ⋮ por serviço. Agendado: Editar (Reagendar se o aparelho ainda não tem serviço), Cancelar serviço, Excluir. Cancelado: Reagendar, Excluir. Concluído (administrador): Editar, Excluir. Técnico: Editar/Excluir só no serviço que ele mesmo adicionou.
- **Concluir serviço** continua um botão no cartão. Botões ⋮ são só ícone, sem borda e sem fundo.
- Regras de dados não mudaram (as mesmas exclusões, cancelamentos e conferências de aparelho livre); não há mudança nas regras do Firestore.

## Pacote 72 — Reagendar um serviço, título fixo e menu ⋮ no Editar serviço
- **Título:** a página do agendamento se chama sempre "Agendamento" (um ou vários serviços). O nome do serviço fica dentro do bloco do serviço, uma vez só.
- **Reagendar (menu ⋮ do serviço, só administrador):** abre uma janelinha com o dia e a hora atuais; o botão Reagendar só acende quando algo muda. Os técnicos e o endereço continuam os mesmos.
  - Se um técnico do serviço já estiver ocupado (outro serviço, almoço ou limite de horas do dia), aparece o aviso e o botão vira "Reagendar mesmo assim"; "Fechar" desiste. Não há "Escolher outro horário": o campo de hora já serve.
  - Visita com um serviço só: a própria visita muda de dia e hora. Visita com outros serviços (concluídos, cancelados ou ainda agendados): só este serviço ganha uma visita nova, e os outros ficam como estão.
  - Se outro serviço agendado da visita é do mesmo aparelho, a opção fica desativada (um aparelho só tem uma visita aberta): use o Reagendar do agendamento inteiro.
  - Depois de reagendar, abre o mesmo painel de avisos do WhatsApp usado ao editar (mensagem pronta; nada é enviado sozinho).
  - Serviço sem serviço informado e serviço cancelado continuam reagendando pela tela de edição (visita inteira / só este serviço).
- **Editar serviço / Novo agendamento:** o lápis e o botão Remover de cada serviço viraram um menu ⋮ (sem borda) com **Trocar serviço** e **Remover serviço**. Ao editar um serviço já marcado, Remover serviço deixa o aparelho na visita sem serviço (para apagar a visita, use Excluir no menu do serviço). Em serviço cancelado só há Trocar serviço.
- Áreas vazias do formulário (cliente, pedido, resumo) não ocupam mais espaço: o topo da tela Editar serviço ficou com o espaçamento normal.
- Não há mudança nas regras do Firestore.

## Pacote 73 — Reagendar um serviço pelo mesmo fluxo do cancelado
- **Substitui a janelinha de Dia e Hora do Pacote 72.** O Reagendar do menu ⋮ de um serviço agendado abre a tela "Reagendar serviço" (a mesma do serviço cancelado): calendário do mês com os dias de horário vago, folha de horários do dia e "Técnicos livres às HH:MM" (marcar mais de um se forem juntos), depois Salvar alterações.
- **O cliente não aparece nem é buscado** em nenhuma tela de edição ou reagendamento (Reagendar serviço, Reagendar agendamento, Editar serviço): ele é o cliente do próprio agendamento. A tela de reagendar um serviço agendado também não mostra a lista de aparelhos e serviços (só dia, hora e técnicos); a do cancelado continua mostrando.
- Salvar sem mudar dia, hora nem técnico só avisa "Nada mudou" (não grava).
- Visita com outros serviços agendados: pergunta "Só <serviço> muda para <data>. Os outros N continuam em <data>." e o serviço vai para uma visita nova (concluídos e cancelados ficam como estão). Visita de um serviço só: muda a própria visita. Depois de salvar, abre o painel de avisos do WhatsApp (cliente e técnicos), como em toda mudança de dia ou hora.
- Aparelho com outro serviço agendado na mesma visita: o Reagendar do menu continua desativado (um aparelho só tem uma visita aberta); use o Reagendar do agendamento inteiro. Serviço sem serviço informado segue reagendando a visita inteira.
- Correção: abrir a edição a partir de um serviço adicionado depois agora também enxerga o serviço antigo (sem agendamentoId) da mesma visita (antes ele podia ficar de fora, e a pergunta "só este muda" não aparecia).
- Não há mudança nas regras do Firestore.

## Pacote 74 — pedido do cliente por aparelho
- **Página do cliente** (título "Agende seu atendimento"): passo 1 "O que você precisa?" tem um bloco por aparelho ("1º aparelho"): "Onde fica?" (Quarto, Sala, Escritório ou Outro; "Outro" abre "Qual lugar?") e "O que precisa fazer nele?" (Limpeza, Instalação, Manutenção ou Outros; "Outros" abre "Conta pra gente o que precisa"). Tudo começa desmarcado. Embaixo, "+ Tem outro aparelho?" abre o 2º bloco (até 5; o 2º em diante tem "Remover"). Todo serviço pertence a um aparelho. Os serviços são fixos para toda empresa e não vão mais no link de horários (o link ficou mais curto). Link antigo já com um serviço definido ("Atendimento: X") pula esse passo. Depois: dia, horário e dados, como antes.
- **Conferência ao enviar:** diz onde fica cada aparelho, marca ao menos um serviço em cada um e escreve o texto de "Outro"/"Outros" quando marcados. A primeira pendência vira o aviso.
- **No pedido:** cada aparelho vai no link como `ap=lugar|Serviço,Serviço|texto de Outros` (mais o `serv` com todos os nomes, como nos pedidos antigos). Resumo "Quase lá!" e mensagem do WhatsApp mostram uma linha por aparelho (❄️ Quarto: Limpeza, Manutenção) no lugar da linha 🔧. O aviso verde do Agendar mostra "Aparelhos: …".
- **Administrador — "Confirmar pedido"** (botão "Preencher o agendamento com o pedido", só quando o pedido tem aparelhos): janela única, antes de salvar. Cliente já cadastrado (escolhido ou achado pelo WhatsApp): cada item vem com o aparelho cadastrado que combina (o nome do cadastro contém o lugar; só SUGESTÃO) ou "Novo aparelho: <lugar>"; é só conferir e tocar em Confirmar. Cliente novo: cartão com nome, WhatsApp e endereço do pedido e botão Editar (abre o cadastro completo já preenchido); Confirmar cria o cliente, o endereço e os aparelhos (só com o lugar, tipo "Outro"; o técnico completa na visita). Se já existir cliente parecido, pergunta se usa o cadastro existente. Dados incompletos: pede para tocar em Editar e não cria nada.
- **O que entra no agendamento:** um cartão por aparelho (itens do mesmo aparelho se juntam). Limpeza, Instalação e Manutenção viram o serviço da empresa de nome igual ou parecido; o que não tem serviço parecido ("Outros", ou Manutenção sem serviço parecido) fica escrito na observação do aparelho ("Pedido do cliente: …"), e o administrador troca depois pelo "Trocar serviço" se quiser. O agendamento só é gravado no Salvar de sempre (técnico e horário seguem como já estavam).
- **Pedido antigo** (sem aparelhos no link) continua como antes: serviços pedidos sem aparelho, e "Informar o aparelho" na visita.
- Não há mudança nas regras do Firestore (o pedido continua cabendo no texto do link curto).

## Pacote 75 — catálogo de serviços por equipamento e formulário do cliente

- **Catálogo único** (`dominio/catalogo-servicos.js`): lista de equipamentos e, em cada um, seus serviços. Serve ao formulário do cliente **e** à "Nova oportunidade" do dono (a antiga lista fixa de serviços foi removida).
- Três níveis: lista da empresa (`empresas/{id}/catalogo/servicos`) → padrão do dono (`config/catalogoServicos`) → padrão do código. "Voltar à lista padrão" apaga a da empresa.
- Administrador edita o da empresa (a partir do Pacote 80, em "Tipos de serviço", em Administrativa); dono edita o padrão (botão "Tipos de serviço" em Oportunidades). Pode adicionar/renomear/excluir equipamento e serviço. **Ar condicionado** não se renomeia nem exclui; **"Outros"** é fixo no fim de todas as listas.
- Ar condicionado: 3 serviços em destaque (Limpeza, Instalação, Manutenção preventiva) + os demais em "Outros serviços", que abre ao tocar.
- **Formulário do cliente**: por aparelho (Aparelho 1, 2… até 5): equipamento, capacidade em BTUs (só ar), serviços do equipamento, "Outros" (texto), dificuldade (Fácil/Médio/Difícil, opcional). Bairro e estado agora são obrigatórios.
- **Confirmação**: "Conferir o pedido" → "Confirme seu pedido" (resumo, botões Editar) → o cliente marca "Autorizo o uso dos meus dados" → "Enviar pedido" → "Quase lá" (WhatsApp). A autorização vai na mensagem e no pedido.
- **Administrador**: "Confirmar pedido" cria cliente e aparelhos chamados "Aparelho N" (nome editável; aparelho do cliente sugerido pela capacidade). Serviço sem tipo na empresa e a dificuldade vão escritos na observação.
- **Dono**: "Enviar formulário ao cliente" gera um link sem dia/hora (pode ser repassado por prestador sem login); o pedido chega no WhatsApp do dono e o link abre a "Nova oportunidade" já preenchida (`?eq=N` troca de equipamento quando o pedido tem mais de um).
- Link do Pacote 74 com `ap` de 3 campos não é mais lido (o formulário mudou).

## Pacote 76 — ajustes do pedido do cliente
- Aparelho criado pelo pedido mostra o **equipamento** no lugar de "Outro" (Aparelho 1 · Ar condicionado · 9.000 BTUs; Aparelho 2 · Geladeira). O equipamento vem da descrição do aparelho ("Equipamento: X"); **BTUs só aparecem no ar condicionado**.
- "Confirmar pedido": o app só sugere o aparelho cadastrado quando existe **um único** ar condicionado com a mesma capacidade. Com dois ou mais iguais começa em "Escolha o aparelho" e o Confirmar recusa até escolher (ou "Novo aparelho"). Geladeira e outros: "Novo aparelho".
- "Manutenção corretiva" do cliente não liga mais ao tipo "Manutenção preventiva": vai escrita na observação (como Carga de gás).

## Pacote 77 — serviço do pedido nasce sozinho
- **Administrador (Confirmar pedido):** serviço do pedido sem tipo de serviço na empresa (ex.: "Troca de compressor", "Manutenção corretiva (conserto)") é **criado como tipo, sem retorno**, e já entra no aparelho (some o "Serviço a definir"). Mesmo nome = reaproveita o tipo existente. "Outros" (texto livre) continua na observação. Sem permissão: volta a escrever na observação. O tipo criado se edita em Serviços.
- **Dono (Nova oportunidade):** serviço do pedido fora da lista do equipamento é **acrescentado ao catálogo padrão**, nesse equipamento, e vem marcado. Equipamento fora do catálogo continua indo para a descrição. O dono edita/exclui depois em "Tipos de serviço". O formulário do dono gera só a oportunidade (nunca agendamento).

## Pacote 78 — formulário do pedido em passos
- **Cliente:** o formulário abre em "folhas" (uma por passo), com Voltar, contador, ✕ e barra de progresso (contador corrido a partir do Pacote 79). Por aparelho: 1) equipamento e, só no ar condicionado, capacidade em BTUs (mesma tela; fora o ar, tocar no equipamento já avança); 2) serviços numa lista única (Limpeza, Instalação e Manutenção preventiva no começo) e dificuldade de acesso (opcional, com texto explicativo); "+ Outro aparelho" e "Continuar". Depois: dia e horário (não no formulário do dono), seus dados e a conferência (cada bloco com "Editar", que volta direto à conferência).
- O "Próximo" só acende com o passo completo; a linha vermelha embaixo diz o que falta. Sem rascunho: ✕ → "Sair do pedido?" e, se sair, nada fica guardado. O cliente digita os dados sempre (nada fica no celular).
- **BTUs:** 10.000 saiu da lista (a lista é a mesma do cadastro de aparelho).
- **Editar pedido (administrador e dono):** botão no aviso "Pedido do cliente" (Agendar) e na Nova oportunidade abre o MESMO formulário em passos, já preenchido (aparelhos, serviços, dificuldade e contato). "Salvar pedido" volta à tela de origem com o pedido corrigido no lugar do original (o original não é guardado). A autorização do cliente continua valendo em qualquer edição. Dia e horário não mudam aí.
- Painel do dono: botão com borda em Oportunidades (no Pacote 80 passou a se chamar "Tipos de serviço").

## Pacote 79 — conferência em blocos e contador corrido
- **Contador:** um número só do começo ao fim ("1 de 5", "2 de 5"…). "+ Outro aparelho" soma 2 passos ao total. Nos passos de aparelho aparece "Aparelho 2" em letra pequena sob a barra. No formulário do dono o total é um passo menor (sem dia e horário); na edição do pedido não há conferência.
- **Confirme seu pedido:** um bloco de largura inteira por aparelho, por "Quando" e por "Seus dados": título em negrito, "Editar" à direita, serviços numa linha, "Dificuldade" pequena embaixo. Sem ícone e sem texto quebrando em coluna estreita. A autorização vem logo depois dos dados; "Enviar pedido" fica fixo embaixo.

## Pacote 80 — Tipos de serviço unificado (equipamento, status, preço, orçamento)
- **Uma lista só:** "Serviços por equipamento" saiu; tudo está em **Tipos de serviço** (Administrativa; no dono, botão em Oportunidades). Agrupado por equipamento; cada serviço tem ⋮ (Editar, Excluir) e um **quadrado no fim**: marcado = ativado (o cliente vê); vazio = desativado (continua na lista do administrador e do dono, apagado, e some para o cliente e na hora de agendar). "+ Serviço" em cada equipamento; ⋮ do equipamento (Editar nome, Excluir equipamento); "+ Adicionar equipamento" (da lista padrão do app, já com os serviços sem preço/retorno, ou outro digitado).
- **Tipo de serviço:** ganhou `equipamento` (tipo antigo sem o campo = Ar condicionado). O mesmo nome pode existir em equipamentos diferentes (são tipos separados, cada um com seu preço, retorno, duração e status). Formulário: Nome, Equipamento, **Preço** (o mesmo "valor padrão" de antes; vazio = "a combinar"), Duração, Gera retorno/prazo, Ativado, Excluir. Nas listas de escolha (agendar, trocar serviço, concluir) o tipo fora do ar condicionado aparece como "Limpeza (Geladeira)".
- **Formulário do cliente (administrador):** vem dos tipos ATIVOS da empresa (Limpeza, Instalação e Manutenção preventiva do ar condicionado ficam sempre no começo). Equipamento sem nenhum serviço ativo não aparece; empresa sem nenhum tipo usa a lista padrão do app. O preço viaja no link curto (quem tem o link vê os preços).
- **Orçamento estimado** (só na conferência do cliente, só no formulário do administrador): cada serviço escolhido soma o preço **uma vez em cada aparelho** em que aparece (Limpeza em 2 aparelhos = 2×). Sem preço e "Outros" = "a combinar"; total "R$ X + a combinar". Aviso: "Valor estimado. O técnico confirma depois de avaliar o aparelho." Não entra no pedido enviado nem vira valor sugerido no agendamento. O formulário do dono não mostra orçamento nem valores.
- **Dono:** mesma tela, só Nome, Equipamento e Ativado (sem preço, retorno ou duração); edita a lista padrão do app. Serviço desativado fica na lista e some do formulário do dono e da Nova oportunidade.
- **Migração:** a lista antiga da empresa ("Serviços por equipamento" do Pacote 75) vira tipos (sem retorno, no equipamento certo) na primeira abertura e o documento antigo é apagado. A empresa que nunca editou aquela lista NÃO ganha mais, sozinha, Geladeira/Freezer etc.: adiciona pelo "+ Adicionar equipamento".
- **Regras do Firestore:** `tiposServico` aceita `equipamento` (texto de 1 a 40; opcional). Precisa rodar `regras`.

## Pacote 81 — Tipos de serviço em duas telas (área/equipamento → serviços)
- A tela única do Pacote 80 ficava poluída com muitos equipamentos e serviços. Agora são duas telas no mesmo arquivo (`telas/tipos-servico.js`):
  1. `#/tipos-servico` (dono: `#/dono/tipos-servico`): só as **áreas/equipamentos**, cada um com "N serviços · M desativados" e ›; botão "+ Adicionar área ou equipamento" fixo embaixo.
  2. `#/tipos-servico/area/:nome` (dono: `#/dono/tipos-servico/area/:nome`): os serviços do equipamento, uma linha cada ("Nome · preço"; sem preço = "a combinar"), com ⋮ (Editar, Excluir) e o quadrado de ativar. Os **desativados** ficam no fim, sob o título "Desativados". Retorno e duração só aparecem em ⋮ → Editar (nota na própria tela, só para o administrador). O ⋮ do topo edita o nome ou exclui o equipamento; "+ Serviço" fica fixo embaixo.
- Rótulo do nível de cima: **"Área e equipamento"** (formulário do serviço e janelas). É só texto: a estrutura é a mesma e qualquer área (ex.: Elétrica) funciona como um grupo; retorno continua opcional. Abrir o app para outras áreas de verdade (formulários próprios) fica para depois.
- Navegação: adicionar, renomear, salvar e excluir levam ao equipamento certo; excluir o último serviço de um equipamento (administrador) volta à lista.
- Nenhuma mudança de dados nem de regras do Firestore. Removido o grupo-com-cabeçalho da tela antiga (redundância).

## Pacote 82 — Observação no menu, pendência até concluir, "Qual serviço?" por equipamento
- **Observação no menu ⋮ do serviço**: item "Observação" (ou "Editar observação" quando já há texto) abre uma janelinha com o texto atual; é o MESMO campo `obsServico` de "Observações do serviço" da tela Editar (campo único, até 500 caracteres; texto vazio apaga). Administrador: em qualquer situação (agendado, concluído, cancelado). Técnico: só nos serviços AGENDADOS dele (no ⋮ aparece só esse item, a menos que ele tenha incluído o serviço, caso em que também edita/exclui). Regra do Firestore `tecnicoAnotaObservacao`: o técnico grava só `obsServico` (+ `atualizadoEm` com a hora do servidor) em serviço agendado dele.
- **Pendência até concluir**: reagendar (ou cancelar de novo) NÃO tira `pendente` nem `motivoPendencia`; a pendência só deixa de valer quando o serviço é concluído (`estaPendente` = pendente e não concluído; a marca fica gravada como histórico). Serviço reagendado e pendente mostra o selo amarelo "Reagendado e pendente" e o motivo no cartão; o resumo da visita ("N pendentes") e o filtro "Pendentes" da lista de serviços incluem cancelados e reagendados pendentes (`status in [cancelado, agendado]` + `pendente == true`, mesmo índice de antes).
- **"Qual serviço?"**: só os serviços do equipamento do aparelho (Split e semelhantes = ar condicionado; aparelho do pedido traz o equipamento). Equipamento desconhecido ("Outro" sem informação) mostra todos. Filtrado, o nome vem sem "(Geladeira)". Texto do retorno só quando existe ("Retorno em 3 meses"); sem retorno não mostra "Sem retorno" na lista de escolha (o selo do cartão do serviço continua igual). Uma função só (`tiposDoEquipamento` + `opcoesDeServico`, em `dominio/catalogo-servicos.js`) monta a lista nos lugares onde ela aparece (agendar: adicionar e trocar serviço; tela do serviço: adicionar, informar, trocar e tipo do concluído).

## Pacote 83 (junto com o 84): pendências por serviço
- **Reagendar serviço cujo tipo foi apagado/desativado** (ou de aparelho excluído): a tela não cria mais uma linha nova "Serviço a definir" para o aparelho; fica só a linha original, com a data nova.
- **Marcar como pendente** (menu ⋮ de qualquer serviço agendado; administrador e técnico): pergunta "Este serviço não foi concluído. Deseja deixá-lo pendente?" (Sim/Não), depois o motivo. O serviço fica `status = cancelado` + `pendente = true` (a tela mostra o selo "Pendente") e aparece em Aguardando reagendamento. Só o administrador vê "Reagendar agora" / "Deixar para reagendar depois"; o técnico só deixa pendente. Não cancela os outros serviços da visita.
- **Motivos** (uma só lista, `MOTIVOS_PENDENCIA` + `MOTIVO_OUTROS`): Falta de tempo, Falta de material (inclui peça/componente), Problema técnico não resolvido, Cliente solicitou interrupção, Outros (o texto escrito vira o motivo). Detalhes (ex.: qual peça) vão na Observação do serviço, que já existe. Motivos já gravados continuam como estão.
- **Ao concluir um serviço e sobrar outros na visita**: com um restante, pergunta direto se marca como pendente; com vários, "Os outros serviços deste agendamento não foram realizados. Deseja marcar todos como pendentes?". "Sim" pede o motivo uma vez e marca todos; "Não" mantém todos como estão (cada um pode ser deixado pendente depois, pelo ⋮).
- Um serviço concluído nunca volta a pendente. Sem mudança nas regras do Firestore (o técnico já podia marcar pendente o serviço agendado dele).

## Pacote 84: lista de Serviços
- Botões de situação com número colorido: Agendados (azul), Pendentes (amarelo), A receber (laranja), Concluídos (verde), Cancelados (cinza), Reagendados (roxo), Todos (cinza). Os números são contagens de serviços (não de cartões) feitas no servidor depois de a lista aparecer; se falharem, o botão fica sem número.
- Agendados, Pendentes e A receber não usam filtro de mês; os demais seguem o mês escolhido.
- Agendados aparece em blocos: Atrasados, Hoje, Amanhã e Próximos dias.
- "Reagendado e pendente" aparece em Agendados e em Pendentes. Cartão do pendente mostra o motivo e o botão Reagendar.
- Busca por cliente (sem acento, também pelo local).
- A tela "Aguardando reagendamento" (/reagendamentos) foi removida. O aviso de pendentes no Início abre o filtro Pendentes e conta só pendentes (cancelados de vez não geram aviso).

## Pacote 85: período na lista de Serviços
- Abaixo da busca, a escolha de período Dia | Semana | Mês | Tudo vale para QUALQUER situação (Agendados, Pendentes, A receber, Concluídos, Cancelados, Reagendados e Todos).
- Dia: setas andam um dia; tocar na data abre o calendário. Semana: segunda a domingo, setas andam uma semana. Mês: setas andam um mês. Tudo: sem filtro de data.
- Antes de a pessoa escolher, cada situação abre como antes: Agendados, Pendentes e A receber em Tudo (Agendados: "A partir de hoje"); as demais em Mês. Depois de escolher, o período continua ao trocar de situação.
- O filtro usa a data do agendamento; em A receber, a data da conclusão. Os números dos botões seguem o período escolhido.
- Atrasados continua sendo um bloco de Agendados, só com os atrasados que caem no período.

## Pacote 86: Ajuda técnico e BTU sem "Paredes externas"

- **BTU:** a pergunta "Paredes externas" (e o fator 1,05) saiu da calculadora, da tela "Como calculamos" e dos testes.
- **Ajuda técnico** (Ferramentas → `#/ferramentas/ajuda`, administrador e técnico, só ar-condicionado):
  - busca: **marca obrigatória**, **modelo opcional**; depois a consulta por marca (códigos de erro, sensores a 25 °C com tabela, anotações) e a busca por código ou palavra dentro da marca;
  - **não existe tabela universal**: cada dado é de uma marca → linha → modelo/manual, com **fonte (manual, modelo, página)** e selo **Confirmado** (escrito no manual do fabricante para aquele modelo), **Aproximado** (outra linha da mesma marca ou fonte que não é do fabricante) ou **Ilustrativo** (procedimento geral);
  - modelo não reconhecido: "Informação técnica não confirmada para este modelo"; os dados de outras linhas aparecem como Aproximado, nunca Confirmado;
  - marcas sem manual técnico recebido (Midea, Springer, Samsung, Hitachi) mostram o aviso e nenhum dado inventado;
  - guias de bancada: compressor (inverter e convencional), motor BLDC (3 tipos: 5 fios com controle embutido; 3 fios U/V/W; 3 fios + 5 fios Hall) e sensores NTC, cada teste com 4 blocos (o que testar, instrumento e escala, resultado esperado, o que significa), aviso de segurança e desenho ilustrativo;
  - dados em `dominio/ajuda-tecnica-dados.js`; guias em `dominio/ajuda-tecnica-guias.js`. Para acrescentar um manual: nova linha em `MARCAS` com `fonte` completa em cada dado.

## Pacote 87: Reagendados e compromissos na Agenda

- **Reagendados** (lista de Serviços): só os que AINDA estão reagendados (agendados). Concluído e cancelado saem do filtro e do número roxo. Novo índice `servicos (status, reagendado, dataAgendada)` em `firestore.indexes.json`.
- **Compromissos** (`empresas/{id}/compromissos`): anotação no calendário da Agenda, com dia, hora (opcional), texto (até 140 letras) e "repetir todo mês" (mesmo dia; mês curto cai no último dia).
  - Segurar um dia (meio segundo) abre o menu: "Anotar compromisso" (e, para o administrador em dia que não passou, "Agendar neste dia"). Toque curto continua só escolhendo o dia.
  - O dia anotado mostra o ⚠️ no canto do número, sem esconder os pontos. A dica "Segure um dia para anotar" some depois do primeiro compromisso.
  - Administrador e técnico anotam, e todos veem todas. Só o autor ou o administrador edita, marca como feito e exclui (regras do Firestore).
  - "Feito" é por dia: toque no quadrado e o compromisso é riscado; a anotação que repete tem uma marca por mês.
  - Início (administrador e técnico): uma faixa com o que falta fazer hoje e amanhã; toque abre a Agenda.

## Pacote 88: abrir no Início, rascunho do cliente e aviso do compromisso

- **Abrir sempre no Início:** ao reabrir ou recarregar o app (o celular fecha o app em segundo plano), o endereço da última tela é trocado por `#/`. Não vale para páginas públicas (links do cliente) nem para links com parâmetros (ex.: "Técnico: abrir no app", "Continuar cadastro").
- **Rascunho do cadastro de cliente novo** (só no celular, `localStorage`, por usuário e empresa, vale 7 dias; cadastro em branco não vira rascunho): guarda enquanto digita e ao sair do app. O Início mostra "Continuar cadastro de <nome>". **Apaga** ao tocar em "Cadastrar cliente" (depois de conferir os campos) e ao tocar em "Voltar" no cadastro. Se o cadastro falhar ou a pessoa escolher "Voltar e conferir", o rascunho volta. Editar cliente, pedido do cliente e cadastro vindo da Agenda não usam rascunho.
- **Aviso do compromisso no Início:** aparece 1 dia antes, no dia e continua depois da data até marcar como feito (olha os últimos 30 dias). Atrasados deixam a faixa vermelha.

## Pacote 89 — Propaganda de lojas parceiras

- **Quem cadastra:** só o dono do aplicativo, em Painel do dono → Propaganda (`/dono/propagandas`). Campos: nome da loja, foto (enviada do celular), título, texto promocional, WhatsApp da loja, primeiro e último dia no ar e "Propaganda ativada".
- **Foto:** o app reduz a foto escolhida (até 900 px, JPEG) e a guarda dentro do próprio cadastro (texto `data:image/jpeg;base64,…`, no máximo 240.000 caracteres). Não usa Firebase Storage. A foto deve ser só a imagem dos produtos: título e texto vêm dos campos.
- **Quando aparece:** em TODA abertura do app, uma vez, para quem está dentro de uma empresa (administrador e técnico), depois que a sessão fica pronta. Não aparece em páginas públicas do cliente nem no painel do dono sem empresa. Não reaparece ao navegar.
- **Qual aparece:** só uma, a MAIS RECENTE (última cadastrada) entre as que estão no ar. No ar = ativada e hoje entre o primeiro e o último dia (inclusive), com foto e WhatsApp válidos. Desativada, agendada ou encerrada nunca aparece.
- **Botão verde "CONHECER OFERTAS":** abre `wa.me/<número da loja>` com a mensagem fixa "Olá! Vi a propaganda da sua loja no aplicativo Meu Técnico e gostaria de conhecer as ofertas." e fecha a propaganda. "Fechar e continuar" e o ✕ só fecham.
- **Contagem:** cada propaganda guarda `aberturas` (vezes que foi mostrada) e `toques` (vezes que o botão foi tocado). Só somam 1 por vez, por qualquer pessoa logada; nenhum dado de quem viu ou tocou é guardado. A pré-visualização do dono ("Ver como fica") não conta. Editar a propaganda não zera os números. Falha na contagem nunca atrapalha o app.
- **Regras do Firestore:** coleção `propagandas`; todo logado lê; só o dono cria/edita/apaga; qualquer logado só soma exatamente 1 em `aberturas` ou em `toques` (um por vez, sem mudar mais nada).
- **Banco:** novo valor especial `somar(n)` em `banco-comum.js` (vira `increment(n)` no Firestore e soma no adaptador de memória).

## Pacote 90 — Orçamento (Etapa 1)

- **Onde:** Ferramentas → Orçamento (`/ferramentas/orcamento`). Só o administrador (rotas `admin`; regras do Firestore: só administrador lê/grava).
- **Lista:** busca por cliente e 4 filtros com contagem: Em aberto (rascunho + enviado), Aprovados, Perdidos (recusado + vencido), Todos. ⋮ do cartão: Editar, Ver prévia, PDF, Duplicar, Renovar validade e Marcar como aprovado/recusado (só enviado/vencido), Excluir.
- **Editor de tela única:** Cliente (cadastrado ou "+ Novo cliente" só com nome e WhatsApp), Área e equipamento (OPCIONAL; aparelhos do cliente como botões; "+ Novo equipamento" pede só o equipamento e os BTUs, com "Não sei"; fora o ar condicionado vira "Detalhe"), Itens (serviços dos Tipos de serviço com o preço, ou "Material ou outro item"; o valor editado vale só para este orçamento), Desconto (só em reais, nunca maior que os itens), Total e Condições. Cada mudança grava o rascunho; não há botão "salvar rascunho".
- **Número:** `ORC-AAMMDD-XX` (data + 2 letras sem I, L, O), sorteado: dois administradores nunca repetem.
- **Estado:** rascunho → enviado (ao tocar em "Enviar pelo WhatsApp": guarda `enviadoEm` e `validoAte` = hoje + validade) → aprovado/recusado (marcado pelo administrador na Etapa 1). "Vencido" não é gravado: é enviado com `validoAte` passada. Renovar validade conta de novo a partir de hoje e volta a "enviado".
- **Envio (Etapa 1):** "Enviar pelo WhatsApp" manda o orçamento em TEXTO (itens, total, condições; desde o Pacote 92 SEM a chave Pix) para o WhatsApp do cliente. O PDF é gerado no celular (`dominio/pdf-orcamento.js`, sem biblioteca) e vai pela folha de compartilhar (ou baixa). O link com "Aprovar/Recusar" do cliente é a Etapa 2 (Pacote 91).
- **Configurações → Orçamento:** logo (JPEG reduzido a ~400 px, até 90.000 caracteres), validade (dias), pagamento, prazo e garantia padrão (`empresas/{id}/orcamentoConfig/padrao`; a logo NÃO fica no documento da empresa, que todo membro lê).
- **Pedido de orçamento pelo cliente:** o formulário do cliente começa com "O que você precisa?" (Quero agendar um serviço / Quero um orçamento; não entra na contagem de passos). Orçamento não tem "Dia e horário" nem "Orçamento estimado". O pedido vai pelo link curto existente com `orc=1`; o administrador abre `/p/código` e cai no orçamento novo já preenchido (cliente, equipamento e um item por serviço, com o preço dos Tipos de serviço).
- **Cadastro só na aprovação:** nenhum cliente nem aparelho é criado ao fazer o orçamento. Com o orçamento aprovado, "Agendar serviço" abre o Agendar com o pedido (`orc=1`, sem dia e hora, "Orçamento aprovado") e o cadastro acontece no "Confirmar pedido" de sempre.

## Pacote 91 — Orçamento (Etapa 2): o cliente aprova pelo link

- **Envio:** "Enviar pelo WhatsApp" agora manda uma mensagem CURTA (total, validade e link; sem Pix desde o Pacote 92). Os itens ficam na página do link; o PDF continua no ⋮. Se não der para publicar a página (sem internet, regras ainda não publicadas, link curto desligado na demonstração), vai o texto completo, como na Etapa 1.
- **Página do cliente (`#/q/<código>`, sem login):** mostra empresa, logo, número, nome do cliente, equipamento, itens, total e condições, com os botões **Aprovar orçamento** e **Recusar** (cada um pede uma confirmação). NUNCA mostra o telefone nem o endereço do cliente. Há um botão para falar com a empresa (WhatsApp da empresa).
- **Decisão:** vale UMA vez e só até o fim do dia da validade. Orçamento vencido mostra "Este orçamento venceu" e o botão de falar com a empresa; link que não existe/desativou mostra "Orçamento não encontrado". A página fica aberta 30 dias depois da validade.
- **Onde fica:** documento `linksCurtos/<código>` tipo `orcamento` (código de 10 letras/números, impossível de adivinhar): cópia do orçamento com chaves curtas (até 8.000 letras), logo opcional, `validade`, `expiraEm`, e depois `decisao` + `decididoEm`. Cópia e orçamento original são separados: o original (com telefone e endereço) continua só do administrador.
- **Regras do Firestore:** administrador cria e atualiza (conteúdo, validade, logo) enquanto não houver decisão; qualquer pessoa lê pelo código (sem listar); o cliente só grava `decisao` e `decididoEm`, uma vez, até a validade. Os outros tipos de link não mudaram.
- **Como o app fica sabendo:** ao abrir a lista de Orçamento e ao abrir o Início, o app confere a página dos orçamentos "enviados"; se o cliente decidiu, o orçamento vira Aprovado/Recusado (`decididoPor: 'cliente'`) e entra no aviso do Início ("Maria aprovou o orçamento", verde; recusa em amarelo). O aviso some quando o administrador abre o orçamento (`visto`). Aprovado pelo cliente mostra "pelo cliente em dd/mm" e oferece "Agendar serviço" (cadastro só aí, como no Pacote 90).
- **Reenviar / Renovar validade:** usam a MESMA página (mesmo link): o conteúdo e a validade são atualizados. Depois que o cliente decide, a página não muda mais.
- **Marcar à mão** (aprovado/recusado, para respostas por fora do link) continua no ⋮, só para orçamentos enviados ou vencidos.

## Pacote 92 — Botão principal fixo no rodapé e Pix só na cobrança

- **Botão fixo (`.barra-fixa`):** nas telas Concluir serviço, Agendar (e editar agendamento), Cadastrar/Editar cliente, Cadastrar/Editar aparelho e Editar orçamento ("Ver prévia"), o botão principal fica colado no rodapé enquanto a tela rola. Uma única classe CSS para todas (substituiu `.orcamento-barra`). Com a barra verde "Em serviço" visível, a barra fixa sobe 68px para não ficar escondida. Janelas (folhas) e telas curtas não mudam.
- **Pix:** os serviços são pagos DEPOIS de realizados. A mensagem de WhatsApp do orçamento (curta, com link, ou texto completo) NÃO leva mais a chave Pix. O Pix continua indo só na mensagem de cobrança (`dominio/cobranca.js`), depois do serviço concluído. A forma de pagamento escrita nas "Condições" do orçamento (ex.: "Pix") é texto livre e continua.
- **Botões que não espremem (Pacote 92):** em "Área e equipamento" do orçamento os botões quebram de linha (`.chips` comum) em vez de ficar espremidos e alargar a tela. Os filtros do Orçamento usam os mesmos botões de filtro da lista de Serviços (uma linha que rola). `.chips--linha` (até 3 filtros de mesma largura em Prestadores/Oportunidades) não mudou.

## Pacote 93 — Orçamento com vários equipamentos

- **Estrutura:** o orçamento tem de 1 a 5 **equipamentos** (`equipamentos`: título, aparelho cadastrado se for, nome do equipamento e BTUs) e cada **serviço** (`itens`) pertence a um deles (`g` = posição do equipamento). Não existe serviço solto: todo serviço fica dentro do seu equipamento. O texto "Área e equipamento" (`equipamentoTexto`) passa a ser os títulos juntos (` + `), usado na lista.
- **Editor:** um cartão por equipamento (título, ⋮ "Trocar equipamento"/"Remover equipamento e seus serviços", os serviços, "+ Serviço" e o **subtotal**); embaixo "+ Adicionar equipamento", desconto e **total geral**. "+ Adicionar equipamento" abre a lista dos aparelhos cadastrados do cliente que ainda não estão no orçamento (ou "+ Outro equipamento (novo)"); logo depois já abre os serviços do equipamento. "+ Serviço" mostra os tipos de serviço daquele equipamento com preço, ou "+ Outro serviço (digitar)". Cliente com um só aparelho já começa com ele. Trocar o cliente mantém os equipamentos (só solta o vínculo com o aparelho cadastrado). Remover equipamento com serviços pede confirmação.
- **Enviar:** pelo menos um serviço, todos com valor, e todo equipamento com pelo menos um serviço (rascunho aceita equipamento vazio).
- **Prévia, PDF, página do cliente e texto do WhatsApp:** com mais de um equipamento mostram o título de cada um, seus serviços e o subtotal, e depois o total; com um só ficam como antes ("Área e equipamento" no topo, sem subtotal). Tabela e PDF chamam a coluna de "Serviço" (não mais "Item").
- **Orçamentos antigos** (sem `equipamentos`) continuam abrindo: viram um equipamento só com todos os serviços (o texto antigo vira o título). A cópia pública antiga também continua abrindo. A cópia nova leva `g` (títulos) e o número do equipamento em cada serviço, sem telefone nem endereço do cliente.
- **Do pedido do cliente:** cada aparelho pedido vira um equipamento com os serviços escolhidos (sem o prefixo "Aparelho 1 ·" nos serviços). **Agendar:** um aparelho por equipamento, com os serviços dele que existem nos tipos de serviço (e a dificuldade do pedido, se houve).
- **Textos:** "Adicionar item" virou "+ Serviço"; "Itens" virou "Serviços" (título e mensagens de erro); a lista mostra "Troca de compressor + 1 serviço".
- **Regras do Firestore:** `orcamentoValido` aceita `equipamentos` (lista de até 5). Precisa de `regras` depois do deploy.
- **Pacote 94 (correção):** a tabela da prévia/página do cliente herdava `min-width: 520px` da tabela comum e alargava a tela do celular (página cortada para a direita). Agora `.orcamento-tabela` tem largura mínima 0 e o nome do serviço quebra de linha. O teste de tela confere que a prévia e a página do cliente cabem na largura de 360px.

## Pacote 95 — "Voltar" não fecha o app em página pública

- **Problema:** o administrador (logado) abriu um link público (por exemplo, o orçamento que ele mesmo enviou) direto no app instalado. O histórico tinha uma entrada só: o "voltar" do celular fechava o app e, ao reabrir, o celular devolvia à mesma página (as páginas públicas são exceção da regra "o app sempre abre no Início").
- **Regra:** se a pessoa está **logada**, a rota é pública com `permiteLogado` e o histórico tem 1 entrada, o roteador coloca o Início "por baixo" da página (`precisaDeVoltaParaOInicio`). "Voltar" leva ao Início, e a reabertura seguinte já abre no Início. **Visitante** (o cliente que abriu o link) não muda: para ele a página pública continua sendo o app inteiro.
- **Limite:** só vale para quem está logado no app; o cliente que abre o link no navegador mantém o comportamento normal do navegador.

## Pacote 96 — Orçamento: tabela sem "Total" e aviso dispensável

- Tabela do orçamento (página do cliente, prévia e PDF): colunas **Serviço, Qtd, Valor**. O **Valor** da linha já é a soma (quantidade × valor unitário); não há coluna "Total" por linha. Subtotal por equipamento e total geral continuam.
- Aviso verde/amarelo "o cliente aprovou/recusou o orçamento" (Início): tem um **×** que o dispensa (marca como visto; o orçamento continua na lista com o status). Também some ao salvar um agendamento criado a partir do orçamento (o Agendar recebe `oid` e marca `visto`). Sem mudança nas regras do Firestore.

## Pacote 97 — Custo do material e lucro

- **Concluir serviço:** botão **"Informar custo com material"** (administrador e técnico). Abre o campo "Custo do material (R$)", opcional. Se o tipo de serviço tem custo padrão, o campo já vem preenchido (e fechado) e o administrador vê a linha "Custo do material: R$ X · Lucro R$ Y". O custo é **por serviço** e **não entra na cobrança** do cliente.
- **Lucro = valor do serviço (total) − custo.** Custo maior que o valor mostra o aviso "Esse serviço dá prejuízo" (não bloqueia).
- **Quem vê:** só o administrador vê custo, custo padrão e lucro. O técnico informa o custo ao concluir, mas não vê lucro nem custo padrão e não lê o custo depois. O cliente nunca vê (o orçamento não tem custo).
- **Custo padrão:** em Editar serviço (Tipos de serviço), abaixo do Preço. Se o administrador conclui com um custo diferente do padrão, o app pergunta "Guardar como custo padrão?" (Sim, guardar / Só desta vez).
- **Financeiro:** "Custo do material" e "Lucro" aparecem só quando algum serviço do período tem custo (somam só serviços com valor E custo); "Por tipo de serviço" mostra o lucro do tipo. Serviços antigos ficam sem custo.
- **Dados:** `custos/{servicoId}` (leitura só do administrador; o técnico só CRIA no lote em que conclui o próprio serviço) e `custosPadrao/{tipoId}` (só administrador). Fora de `valores` para o técnico não ler nenhum dinheiro. Não entram no backup/restauração desta versão.

## Pacote 98 — Custos por categoria (substitui o campo único do Pacote 97)

- **Concluir serviço:** um único botão **"Informar custo"** (opcional; administrador e técnico). Abre uma janela com a lista de custos; **"+ Adicionar custo"** oferece o menu **Material, Combustível, Ajudante, Outros**; depois, **Valor** e **Descrição (opcional)**. Pode haver **várias linhas por categoria** (até 20; descrição até 60 caracteres). Tocar na linha edita; **×** remove; "Salvar custos" confirma, "Cancelar" descarta.
- **Resumo na tela:** só quando há custo, uma linha "Custo: R$ X · Lucro R$ Y" (técnico vê só "Custo: R$ X").
- **Custo padrão do tipo** = uma linha **Material** (pré-preenchida para o administrador; pergunta "Guardar como custo padrão?" quando o total de Material difere).
- **Serviço concluído:** em VALORES (administrador) aparece uma linha por categoria, **Custo total** e **Lucro**. **Editar → Custos** reabre a janela e salva (vazio = apaga o custo).
- **Quem vê:** igual ao Pacote 97 — só o administrador vê valor, lucro e custo padrão; o técnico vê só as linhas e o Custo total na janela; o cliente nunca vê.
- **Financeiro:** painel "Custo"/"Lucro" e, na visão completa, o bloco **"Custos por categoria"** (maior primeiro, só categorias usadas).
- **Dados:** `custos/{servicoId}` = `{custoCentavos (total), itens:[{c,v,d?}], dataConclusao, atualizadoEm}`. Documentos do Pacote 97 (só `custoCentavos`) são lidos como uma linha Material. As regras limitam `itens` a lista de até 20 itens (o formato de cada linha é validado pelo app, não pelas regras). Fora do backup/restauração.

## Pacote 99 — Agendamento mais leve

- **Linhas do cartão com ícone no fim** (área de toque de 44px, texto e ícone alinhados): **Quando** (calendário, só administrador = reagendar), **Cliente** (ícone clientes = abre a ficha; nome também abre), **Telefone** (telefone = liga), **Local** (navegação = abre o mapa) e **Técnicos** (chave inglesa, só administrador = trocar técnico).
- **Local:** mostra só a **cidade** (último trecho do endereço) com ›; tocar abre o endereço completo, tocar de novo fecha (sem texto "Esconder"). Endereço de um trecho só aparece como texto simples. Sem dado: "Não cadastrado".
- **Botões do cartão:** só **Iniciar serviço** (administrador, serviço de hoje) e **WhatsApp**, na mesma grade (mesmo tamanho, sem ícones). Saíram os botões Ligar, Ir até o cliente e o "Reagendar" da visita (o calendário faz o mesmo).
- **Calendário e chave inglesa** abrem a mesma tela de edição de hoje (uma visita com 2+ serviços abertos = reagendar o agendamento; 1 serviço aberto = reagendar só o dia/hora/técnico). A chave inglesa acrescenta `foco=tecnicos`: a janela de horário abre já rolada até "Técnicos". Se o dia não tem horário livre, abre sem o bloco.
- **Mensagens quando o ícone não funciona** (aviso curto): sem telefone, telefone inválido, sem endereço, cliente não cadastrado, sem internet (mapa, ficha, reagendar), serviço já concluído/cancelado, e "Não foi possível abrir. Tente de novo." para falha inesperada.
- **Concluir serviço:** "Concluído a receber" (Não pagou) e "Cliente fica devendo" (Outro valor com saldo) ficam em **vermelho** (`aviso--vermelho`); "Pagou tudo" continua verde.

## Pacote 100 — Editar serviço direto na lista

- **Editar** (⋮ do serviço agendado) abre **direto a lista "Qual serviço?"** (serviço atual marcado, só os do equipamento). Escolher outro salva na hora e volta ao Agendamento; técnico, observações, dia e hora continuam. Cancelar (ou escolher o mesmo) volta sem mudar. Se o novo serviço deixa o técnico sem horário livre, a tela de edição abre com o aviso para escolher outro técnico antes de salvar. (Query interna: `?so=ID&trocar=1`.)
- **Cartão do agendamento:** botão único (WhatsApp ou Iniciar serviço) ocupa a linha toda; cidade do Local em preto negrito, igual às demais linhas, com "›".
- **Janelas de opções:** texto de várias linhas alinhado à esquerda.

## Pacote 101 — Situação no topo e "Mudar serviço"

- **Tela do Agendamento:** o título visível "Agendamento" sai; a **situação da visita** (Agendado, Reagendado, Atrasado, Em andamento, Pendente, Concluído, Cancelado…) fica **no centro do topo**, um pouco maior (selo `selo--grande`, 17px), com a cor de sempre. O título continua na página só para leitor de tela. Vale para todos os estados e para administrador e técnico. A regra de qual situação mostrar não mudou (a do serviço que ainda falta fazer; sem aberto, a do cancelado/concluído).
- **Menu ⋮ do serviço agendado:** "Editar" passou a **"Mudar serviço"** (abre a lista "Qual serviço?" do Pacote 100). O "Editar" do serviço concluído (valores e custos) e o do serviço incluído pelo técnico continuam com esse nome.
- `cabecalho()` ganhou a opção `seloCentral`.

## Pacote 102 — Adicionar cobrança e Lucro "X de N serviços"
- Concluir serviço: o botão passa a se chamar "+ Adicionar cobrança" e o cartão também ("Adicionar cobrança"). "Cobrança" é o que o cliente paga (entra no Total); "Informar custo" é o que o técnico gastou (só administrador, nunca aparece para o cliente).
- Tipo "Serviço": a lista nativa foi trocada pelo botão "Escolher serviço", que abre a janela do app ("Qual serviço?", "Toque no serviço para cobrar."), com o mesmo visual de "Mudar serviço": nome e, embaixo, o preço. Só aparecem serviços que ainda não estão no agendamento. Ao escolher, o botão mostra serviço e valor e o campo Valor vem preenchido (dá para mudar). O rótulo "Serviço" repetido acima do campo foi removido.
- Financeiro: "Custo (X de N serviços)" e "Lucro (X de N serviços)". X = serviços com valor e custo informados; N = o mesmo número da linha "Serviços" do período. Lucro e custo só cobrem os serviços com custo informado; o Recebido cobre todos.
- Service worker v111.

## Pacote 103 — TÉCNICO BOT (parte 1)
- Robô flutuante em todas as telas (inclusive o formulário público), para todos os perfis. Arrasta com o dedo sem abrir a conversa, fica dentro da tela e lembra a posição neste aparelho.
- Responde só pela biblioteca local (`public/js/robo/biblioteca.js`). Sem resposta: "Não encontrei essa informação na minha biblioteca de conhecimento…" e o botão **Enviar ao administrador** (WhatsApp).
- Cada perfil só recebe respostas do seu nível. No formulário público o cliente nunca é orientado a escolher técnico.
- Procedimento de manutenção da biblioteca: `docs/TECNICO-BOT.md`.
- Service worker v112.

## Pacote 104 — TÉCNICO BOT com voz

- Microfone no chat do robô (todos os perfis e formulário público): fala vira pergunta; aviso de privacidade na primeira vez.
- Precisa de internet; sem internet o robô avisa e pede para digitar.
- Respostas escritas por padrão, com botão 🔊 Ouvir para ler em voz alta.
- Nada é salvo por voz; preenchimento de formulários falando fica para o Pacote 105.

## Pacote 105 — TÉCNICO BOT preenche falando

- Agendar (administrador): a frase preenche cliente, dia, horário e técnico, só com horário realmente livre; aparelho e serviço continuam na tela. O administrador confere e toca em Agendar.
- Pedido do cliente (link): a frase preenche pedido (agendar/orçamento), aparelho, serviço, dia, horário, nome, WhatsApp e endereço. O cliente nunca informa técnico. Nada é enviado até tocar em Enviar pedido.
- Em dúvida, o campo fica vazio e o robô diz o que falta (por voz ou texto). Perguntas continuam indo para a biblioteca.

## Pacote 106 — TÉCNICO BOT preenche cliente novo e orçamento

- Novo cliente: a frase preenche nome, WhatsApp, endereço, CEP, apelido e observações; o cliente só é cadastrado ao tocar em Cadastrar cliente.
- Orçamento: a frase monta cliente, equipamento, serviços (com preço cadastrado), desconto e condições; o administrador confere e toca em Ver prévia. O desconto nunca passa do total dos serviços.

## Pacote 107 — TÉCNICO BOT abre a tela pedida

- Pedidos como "novo cliente…", "agendamento para…", "orçamento…" mostram o botão **Abrir …**; a tela abre já preenchida e a pessoa confere. Nada é gravado sem ela tocar no botão final da tela.
- Cada perfil só recebe botões de telas que pode abrir (técnico não abre Agendar nem Orçamento; visitante nenhum).

## Pacote 108 — TÉCNICO BOT consulta agenda e clientes (só leitura)
- Consulta usa `listarAgendados`, `listarConcluidosECancelados`, `listarClientes`, `listarAparelhosDoCliente`, `listarServicosDoCliente` e `horariosLivresDoDia`; nenhuma gravação.
- Permissão: técnico só os serviços em que é um dos técnicos; administrador e dono-administrador tudo; visitante nada.
- Data sem mês que já passou: o robô pergunta o mês; nunca escolhe sozinho.
- Sem resultado: "Não encontrei agendamentos para essa data." / "Não encontrei esse cliente." Nunca inventa dados.

## Pacote 109 — TÉCNICO BOT agenda por conversa
- Só administrador. O robô nunca grava o agendamento: abre a tela Agendar preenchida e o administrador toca em Agendar.
- Horários oferecidos = `horariosLivresDoDia` (expediente, folgas, ocupação) com a duração do serviço escolhido; nada fora disso é aceito.
- Dia passado, dia lotado, horário ocupado e técnico ocupado nunca chegam ao resumo.

## Pacote 110 — TÉCNICO BOT abre Concluir / Iniciar serviço
- O robô só abre a tela; concluir e iniciar continuam sendo gravados pelos botões da própria tela (mesmas regras, valores, pagamento e custos).
- Técnico só encontra serviços em que é um dos técnicos. Iniciar: só no dia do serviço e sem início anterior.

## Pacote 111 — TÉCNICO BOT bloqueia dias (Folgas)
- Só administrador; grava folga de período (`tecnicoUid` do funcionário ou `*` para toda a equipe) igual à tela Folgas da equipe; exige a frase CONFIRMAR BLOQUEIO.
- Bloqueio por horário não existe e o robô não o simula. Agendamentos existentes no período são só avisados (igual ao aviso da tela de folgas), nunca cancelados.

## Pacote 112 — destaque guiado e conferência da ajuda
- Destacar um campo nunca altera dados. O alerta de inconsistência é só informativo e só aparece para administrador/dono; técnico e visitante não o veem.

## Pacote 113 — Robô: sugestões por tela
Sem regra de negócio nova; muda apenas a ajuda do robô (botões por tela, Tutorial desta página, Outras dúvidas).

## Pacote 114 — Robô: tutorial guiado
Sem regra de negócio nova; o tutorial só destaca e explica, nunca preenche, clica ou salva.

## Pacote 115 — Robô: correções de interface
Sem regra de negócio nova.
