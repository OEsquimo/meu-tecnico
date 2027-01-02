# TÉCNICO BOT — assistente do Meu Técnico

Robô flutuante que responde dúvidas de uso **só com uma biblioteca local** (sem internet, sem IA paga, sem serviço externo).
É um **orientador**: não lê dados dos clientes e não altera nada no app.

## Onde fica o código
| Arquivo | Para que serve |
|---|---|
| `public/js/robo/biblioteca.js` | **Todas as respostas.** Um item por funcionalidade (módulo, tela, rotas, perfis, palavras-chave, perguntas, resposta, passos, versão). |
| `public/js/robo/busca.js` | Encontra a resposta: ignora acento/maiúscula, aceita erro de digitação e plural, sinônimos (marcar = agendar), peso maior para palavras raras. Abaixo da confiança mínima devolve "sem resposta". |
| `public/js/robo/contexto.js` | Rota atual, texto visível da tela e as mensagens de abertura guiadas por tela. |
| `public/js/robo/configuracao.js` | WhatsApp de reserva das dúvidas, chaves do armazenamento e a mensagem pronta. |
| `public/js/robo/robo.js` | O robô, o arrasto, o balão e a janela de conversa. Iniciado em `principal.js`. |
| `public/css/robo.css` | Aparência. |
| `testes/unitarios/robo.test.mjs`, `testes/telas/pacote103.py` | Testes. |

## Regras do robô
- Nunca inventa: sem resposta confiável, diz a frase combinada e oferece **Enviar ao administrador** (abre o WhatsApp com a pergunta e a tela; o usuário toca em enviar).
- Perfis: `visitante` (formulário público), `tecnico`, `admin` (recebe também o do técnico), `dono`. Uma entrada com `exclusivo: true` só vale para quem não é administrador.
- O cliente do formulário público nunca recebe resposta administrativa e **nunca é orientado a escolher técnico**.
- O destino da dúvida está em `configuracao.js` (`destinoDasDuvidas`): visitante → WhatsApp da empresa que vem no link (`?w=`); logado → `empresa.whatsappAdmin`, se existir, senão o número de reserva (`WHATSAPP_RESERVA`).
- Posição do robô e conversa ficam só no aparelho (`localStorage` / `sessionStorage`). A conversa some quando outra pessoa entra.

## PROCEDIMENTO: toda mudança no app atualiza a biblioteca
Ao mudar uma tela, botão, regra ou criar uma funcionalidade:
1. Abra `biblioteca.js`, ache a entrada da tela (campo `rotas`) e **revise** a resposta: nomes de botões, passos, perfis.
2. Rota nova: crie uma entrada nova (ou inclua a rota em uma existente). O teste `biblioteca: TODA rota do app tem uma entrada` **falha** se esquecer.
3. Botão renomeado ou removido: o teste `todo botão citado em **negrito** existe no código do app` **falha** se o texto não existir mais em nenhuma tela.
4. Atualize `versao` da entrada para o pacote atual.
5. Se a tela tem mensagem guiada (`ABERTURAS` em `contexto.js`), revise também.
6. Rode `npm run -s teste` e `python3 testes/telas/pacote103.py`.

O robô só conhece o que está na biblioteca: funcionalidade nova **não documentada ali** não é respondida (e ele diz isso).

## Voz (Pacote 104)

- Arquivo `public/js/robo/voz.js`: microfone (SpeechRecognition `pt-BR`) e leitura (speechSynthesis) via Web Speech API.
- O microfone precisa de internet (o áudio é processado pelo serviço de voz do aparelho/Google). O texto continua funcionando offline. O Meu Técnico não guarda o áudio.
- Na primeira vez aparece o aviso de privacidade ("Entendi, gravar" / "Agora não"); o aceite fica em `localStorage` (`meu-tecnico-robo-aviso-voz`).
- A fala reconhecida vira pergunta automaticamente. Respostas têm o botão 🔊 Ouvir/Parar (lê sem símbolos, "Passo N.", sem "Tela:").
- Sem suporte no navegador, o microfone não aparece. Visível também para o visitante do formulário público.
- Testes de tela simulam a voz; a voz real só se confere no celular.

## Preencher falando (Pacote 105)

- `robo/interpretar.js` (puro, com testes): entende dia (hoje, amanhã, dia 15, 15/01, segunda), hora (14h, 14:30, duas da tarde), WhatsApp, nome ("meu nome é…"), endereço (rua, número, bairro, cidade, estado, complemento), pedido (agendar/orçamento), aparelho/BTUs/serviço do catálogo e cliente/técnico por nome.
- `robo/preenchimento.js`: cada tela com formulário se registra (`registrarPreenchedor`) e se remove ao sair. O robô chama `aplicar(frase)` quando a frase NÃO é pergunta; se a tela não entender nada, a frase vai para a biblioteca.
- Telas ligadas: **Agendar** do administrador (`telas/agendar.js`: cliente, dia, horário e técnico; só horários realmente livres; aparelho e serviço ficam na tela) e **pedido do cliente** (`telas/horarios-cliente.js` + `criarPassos.aplicarFala` em `_pedido-passos.js`: pedido, aparelho, serviço, dia, horário, nome, WhatsApp e endereço; a tela abre no primeiro passo que falta, ou na conferência).
- Regras: campo em dúvida fica vazio; o robô diz o que falta; nada é salvo/enviado; o cliente NUNCA informa técnico; depois que o robô pede o nome, basta dizer o nome.
- Para ligar uma nova tela: registre um preenchedor `{ botao, aplicar }` que devolva `{ preenchidos, faltando, avisos }` (ou `{ nada: true }`), inclua a rota em `ROTAS_PREENCHIVEIS` (`contexto.js`) e atualize a abertura.

## Preencher falando: cliente novo e orçamento (Pacote 106)

- **Novo cliente** (`telas/cliente-form.js`, só cadastro novo; "Editar cliente" não é preenchido por voz para não sobrescrever dados): nome, WhatsApp, rua, número, complemento, bairro, cidade, estado, CEP (só digita, não busca), apelido do endereço e observações no PRIMEIRO endereço.
- **Orçamento** (`telas/orcamento-editar.js`, novo e edição): cliente existente (por nome) ou novo (nome + WhatsApp), equipamento com BTUs (da lista), serviços com o preço de "Tipos de serviço", desconto e condições (validade, garantia, prazo, pagamento). Serviço sem preço entra com valor 0 e o robô avisa para informar o valor na tela. Nada vai para a prévia sozinho.
- `interpretar.js` ganhou `interpretarCliente`, `interpretarNomeDoCliente`, `interpretarDesconto`, `interpretarCondicoes` e `filtrarPorNomeDito` (um nome completo dito, como "Carlos Souza", nunca vira outro cliente só pelo primeiro nome; também vale no Agendar).

## Abrir a tela pedida e preencher sozinho (Pacote 107)

- `robo/navegacao.js` (puro, com testes): `DESTINOS` lista as telas que o robô sabe abrir (rotas reais; o teste confere), `interpretarDestino(frase)` entende "quero cadastrar um cliente", "agendamento para…", "orçamento…", "abrir a agenda"; `podeAbrir` respeita o perfil (visitante nunca; técnico não abre telas do administrador, ele continua recebendo a resposta da biblioteca).
- Perguntas ("como cadastrar um cliente?") e consultas ("quais os agendamentos do dia 2") NÃO abrem tela: vão para a biblioteca.
- A mensagem do robô traz o botão **Abrir …**. Ao tocar: o painel fecha, a tela abre e, se ela aceita preenchimento, o robô aplica a frase guardada (`sessionStorage`, vale 60 s); um balão avisa "Preenchi a tela. Toque para ver o resumo." (ou "Tela aberta…" se a frase não tinha dados). Nada é salvo: o usuário confere e toca no botão final.
- `preenchimento.js`: `avisarQuandoRegistrar` avisa o robô quando a tela nova se registra; `agendar.js` espera carregar clientes e equipe (`carregado`) antes de preencher.
- `contexto.js`: `paginaAtual()` devolve página e registro aberto (cliente, serviço, aparelho…), base das consultas do Pacote 108.
- Nova tela com formulário: acrescente em `DESTINOS` e registre um preenchedor (ver Pacote 105).

## Consultas por conversa — só leitura (Pacote 108)
O robô responde perguntas sobre a agenda e os clientes usando os dados reais da empresa (mesmos serviços do app; nada é gravado).
- **Agenda:** "quais os agendamentos de hoje / amanhã / do dia 15 / desta semana / do próximo mês", por hora ("o que tenho às 14h?"), por período (manhã < 12h, tarde 12h–18h, noite ≥ 18h), por situação (concluídos, cancelados) e, para o administrador, por técnico. Cancelados só aparecem se forem pedidos.
- **Dia que já passou:** "dia 2" sem mês vale o mês corrente; se já passou, o robô pergunta (chips com o mês corrente e o próximo) em vez de adivinhar.
- **Horários livres/ocupados (só administrador):** mesma conta da tela Agendar (expediente, folgas, ocupação dos técnicos), para serviço de 1 hora.
- **Clientes (só administrador):** buscar por nome ou telefone, telefone, aparelhos e histórico de serviços. Mais de um cliente com o nome: o robô mostra botões para escolher.
- **Técnico:** só os próprios serviços (igual à Agenda dele); não consulta clientes nem horários da empresa. **Visitante/cliente:** nenhuma consulta (segue a biblioteca).
- **Botões "Abrir":** cada resultado traz botões que abrem o serviço, cliente ou aparelho certo (fecham o painel).
- **Não atrapalha o preenchimento:** numa tela de formulário, frase sem pedido claro ("agendamento para João amanhã 14h") continua preenchendo; "como agendar…" continua na biblioteca.
- Código: `robo/consultas.js` (frases e formatação, puro), `robo/dados.js` (leitura dos dados), `robo.js` (ordem: consulta → preenchedor → navegação → biblioteca).

## Agendar por conversa (Pacote 109)
Só administrador. "Quero fazer um agendamento" / "marcar um serviço" começa uma conversa, **uma pergunta por vez, na ordem da tela Agendar**: cliente → aparelho → serviço → dia → horário → técnico → conferir.
- O que a frase já disser (cliente, dia, hora, técnico) é aproveitado; o robô pergunta só o que falta. Cada resposta é conferida com a agenda real: dia sem vaga, horário ocupado e técnico ocupado são avisados e a pergunta é refeita. Só aparecem horários livres (mesma conta da tela Agendar, com a duração do serviço escolhido).
- Cliente sem aparelho cadastrado: aparelho e serviço ficam "a definir na tela". Serviços oferecidos = os do equipamento do aparelho. Só um técnico livre naquele horário: o robô escolhe e avisa. "Qualquer um": a tela escolhe o técnico mais equilibrado.
- **Confirmação obrigatória:** o robô mostra o resumo ("Nada foi salvo ainda"). Com "sim" ele abre a tela **Agendar** já preenchida (`?cliente=&aparelho=&tipo=&data=` + hora e técnico); quem grava é o botão **Agendar** da tela, com as conferências de sempre (aparelho já agendado, juntar visita etc.).
- "Cancelar" encerra a qualquer momento. Perguntas de ajuda ("como escolho o técnico?") são respondidas e a conversa continua. A conversa fica na sessão: continua se a pessoa trocar de tela.
- Código: `robo/agendar-conversa.js` (puro, testado com dados falsos), `robo/dados.js` (`dadosParaAgendar`), `robo.js`.

## Concluir e iniciar serviço por conversa (Pacote 110)
"Concluir o serviço da Maria", "terminei o atendimento do Carlos", "iniciar o serviço da Ana", "concluir este serviço".
- O robô **não conclui nem inicia sozinho**: acha o serviço certo nos dados reais e mostra o botão que **abre a tela que já existe** — **Concluir serviço** (`/concluir/:id`) ou o Agendamento (`/servico/:id`, onde fica o botão **Iniciar serviço**). A pessoa confere lá e toca no botão da tela. A resposta sempre diz "Nada foi concluído/iniciado ainda".
- Como escolhe o serviço: "este serviço" (ou frase sem cliente/hora/dia) usa o serviço aberto na tela; senão procura entre os agendados (atrasados e de hoje) pelo cliente, hora e dia ditos. Vários: botões para escolher. Nenhum (ou cliente citado que não existe): avisa, nunca adivinha. Mais de 6 sem nada que identifique: pergunta o cliente.
- Regras: técnico só acha os próprios serviços; administrador todos. Iniciar só no dia do serviço e se ainda não foi iniciado; concluído e cancelado são avisados.
- Perguntas ("como concluir um serviço?") continuam indo para a biblioteca. Código: `robo/operacoes.js` (puro) e `responderOperacao` em `robo/dados.js`.

## Bloquear dias por conversa (Pacote 111)
Só administrador. "Bloquear amanhã", "bloquear de 20/01 a 25/01", "marcar feriado dia 25/12", "Rafael vai de férias de … a …", "não vou atender sexta".
- **Análise (o que o app já tem):** bloqueio de **dias inteiros** = Folgas da equipe (toda a equipe: feriado/recesso/outro; ou um funcionário: folga/férias/licença/atestado/outro). Já é respeitado ao agendar e no link de horários do cliente. **Bloquear só horários** (ex.: 13h–15h) **não existe**: compromissos são lembretes e não tiram horário da agenda.
- Por isso o robô **recusa horário solto, explica** e oferece bloquear o dia inteiro (mantendo a data dita). Nunca finge.
- Conversa (uma pergunta por vez, aproveitando o que a frase já disse): quem (toda a equipe ou funcionário) → dia ou período → motivo → resumo.
- **Confirmação obrigatória:** só grava se a pessoa escrever **CONFIRMAR BLOQUEIO** (ou tocar no botão). "Sim" não basta; "cancelar" encerra. Grava com a mesma regra e o mesmo código da tela Folgas da equipe (`validarFolgaPeriodo` + `criarFolga`).
- **Agendamentos que já existem no período NUNCA são cancelados nem mudados:** o resumo avisa quantos são e quais (até 5), dizendo que é preciso reagendá-los. Dias já bloqueados são avisados; período todo já bloqueado não grava duplicado. Dia passado é recusado.
- Depois de gravar aparece o botão "Abrir Folgas da equipe"; para desfazer, exclui-se a folga lá. Código: `robo/bloqueio-conversa.js` (puro) e `dadosParaBloquear` em `robo/dados.js`.

## Destaque guiado, CLAUDE.md e alerta de inconsistência (Pacote 112)
- **Destaque guiado:** "onde preencho o campo Quando?", "onde informo o WhatsApp", "mostre o botão Agendar". O robô acha o campo/botão pelo texto visível na tela atual e o destaca (contorno pulsando e rolagem até ele); fecha a janela para a pessoa ver e registra na conversa. Não preenche, não clica, não salva. Se o nome não existe na tela, não destaca e a pergunta segue para a biblioteca. "Mostre a agenda…", "onde vejo a agenda?" continuam sendo consulta/biblioteca (o destaque exige "campo/botão" ou um verbo de preencher). Código: `robo/destaque.js` e classe `.robo-destaque` em `robo.css`.
- **CLAUDE.md (raiz do repositório):** guia de quem mexe no código, com a regra de sincronização: toda mudança de tela/botão/rota/regra atualiza `biblioteca.js`, `contexto.js`, `navegacao.js` e estes documentos no mesmo pacote. Um teste garante que o arquivo existe e cita essas peças.
- **Alerta de inconsistência (só administrador e dono):** quando o robô responde sobre a tela em que a pessoa está, confere se os nomes em **negrito** da resposta aparecem mesmo nessa tela. Se metade ou mais sumiu, acrescenta "Aviso ao administrador: a ajuda cita … e não achei nesta tela" (e registra no console). Para evitar falso alarme, só confere entradas de uma única rota, só o texto da resposta (não os passos) e ignora tela ainda carregando. Código: `robo/consistencia.js`.

## Sugestões por tela, Tutorial e Outras dúvidas (Pacote 113)
- Os botões abaixo da conversa mostram **só perguntas da tela atual** (`sugestoesDaRota` em `busca.js`, frases curadas em `sugestoes.js`). Não há mais "preenchimento" com perguntas gerais.
- Botão fixo **Tutorial desta página**: mostra, em mensagens, o passo a passo das entradas da biblioteca daquela rota (`atalhos.js`).
- Botão fixo **Outras dúvidas**: lista os assuntos (módulos) do perfil; cada assunto mostra suas perguntas.
- Tocar numa sugestão leva direto à resposta da entrada dona da frase (`entradaDaSugestao`); frase digitada segue pela busca.
- Regra de manutenção: ao mudar uma tela, atualizar `biblioteca.js` **e** `sugestoes.js` (um teste confere que cada sugestão leva à entrada certa).

## Tutorial guiado passo a passo (Pacote 114)
- **Tutorial desta página**: nas telas com passos (`tutorial.js`: Novo cliente, Agendar, Agenda, Serviço, Concluir, Financeiro) o botão inicia o guia; nas outras continua o passo a passo escrito do Pacote 113.
- Cada passo destaca o campo/botão real da tela (mesmo destaque do Pacote 112, achado pelo texto visível). Passo marcado `opcional` só aparece se o alvo existir na tela naquele momento.
- Avanço: botão **Próximo** ou sozinho quando a pessoa mexe no campo / toca no botão do passo (nunca no último passo). **Voltar**, **Repetir passo** e **Sair do tutorial** sempre disponíveis. Perguntas digitadas no meio são respondidas e o tutorial continua.
- **Oferta na 1ª vez**: ao abrir o robô numa tela com tutorial, uma vez por pessoa e por tela neste aparelho (localStorage `meu-tecnico-tutorial-visto`).
- **Primeiros passos** (botão no Início): administrador = Novo cliente → Agendar → Agenda → Financeiro; técnico = só Agenda (sem trilha). Serviço e Concluir têm tutorial próprio (precisam de um serviço aberto).
- Sair da tela por conta própria encerra o tutorial (com aviso). O estado fica em sessionStorage (`meu-tecnico-robo-tutorial`).
- Manutenção: mudou o nome de um campo/botão? Atualize o `alvo` e o texto em `tutorial.js` (um teste confere os nomes em negrito; o teste de tela confere os destaques).

## Correções do tutorial e dos botões de ajuda (Pacote 115)
- Azul = **só o botão selecionado**: os botões de ajuda começam todos brancos (inclusive "Tutorial desta página" e "Primeiros passos"); ao tocar em um ele fica azul e o anterior volta a branco. A seleção zera quando a lista de botões muda.
- Botões de mensagens antigas do tutorial (Próximo, Voltar, Sair, ofertas) ficam **desativados** (visíveis, cinza); só os da mensagem atual e da barra de baixo funcionam.
- O passo **Endereço** acompanha a escolha de "Como quer preencher?" (CEP, rua, localização, à mão): o texto e o destaque mudam (`modos` em `tutorial.js`).
- Janela do tutorial maior (mensagem legível) e aviso curto ao sair da tela.
