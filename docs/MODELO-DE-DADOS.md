# Modelo de dados (Firestore)

Datas "de dia" são texto `AAAA-MM-DD`; momentos são `Timestamp`; dinheiro é **centavos inteiros**.

| Caminho | Quem lê | Quem grava | Campos principais |
|---|---|---|---|
| `donosApp/{uid}` | o próprio uid | **ninguém** (só no Console) | marca quem é dono do app |
| `config/regras` | logados | dono do app | diasTeste, descontoLancamentoAtivo/Percentual, whatsappVendas, instrucoesPagamento, chavePix (Pacote 50) |
| `pedidosPlano/{id}` | dono do app; o administrador da própria empresa | administrador cria/cancela o da própria empresa; só o dono confirma/recusa; ninguém apaga | Pacote 50. empresaId, empresaNome, emailAdmin, planoId, planoNome, valorCentavos (valor da hora do pedido), tipo (renovacao/troca/novo), codigo (MT-XXXXXX), status (aberto/ativado/recusado/cancelado), criadoEm, decididoEm, motivo (recusa, até 60), ativoAte. Um aberto por empresa (conferido no app) |
| `prestadores/{empresaId}` | dono do app; o administrador da própria empresa | administrador cria, edita e "sai da rede" (naRede=false); o dono só pausa/liga (pausadoPeloDono); ninguém apaga | Pacote 52 (Beta). Um perfil por empresa (id do documento = id da empresa). empresaId, empresaNome, emailAdmin, nome (2–60), servicos (lista de nomes, 1–10), atende (2–120), whatsapp (55+DDD+número), sobre (até 200), ativo (liga/pausa do administrador), naRede, pausadoPeloDono, criadoEm, atualizadoEm. Aparece nas indicações só quem está na rede, ligado e não pausado pelo dono |
| `oportunidades/{codigo}` | dono do app; administradores das empresas em `destinatarios` | só o dono cria e cancela (status aberta/cancelada); ninguém apaga | Pacote 54 (Beta). Id = código de 8 caracteres. servico (2–60), cidade (2–60), bairro (≤60), resumo (≤200), valorCentavos (inteiro > 0), destinatarios (lista de empresaIds, 1–30), status, criadoEm, atualizadoEm |
| `oportunidades/{codigo}/privado/contato` | só o dono do app | dono cria uma vez; ninguém altera ou apaga | Pacote 54. nome (2–60), whatsapp (55+DDD+número), criadoEm. Dado do cliente: o prestador só receberá depois do pagamento (etapa 55) |
| `planos/{id}` | logados | dono | nome, precoCentavos, limiteClientes (999999 = ilimitado), financeiroCompleto, ativo, ordem, descricao |
| `usuarios/{uid}` | o próprio | cria o próprio (cadastro/convite); admin bloqueia técnico | empresaId, papel `admin`\|`tecnico`, ativo, nome, equipeId? |
| `empresas/{empresaId}` (id = uid do admin) | membros ativos e dono | admin (config), contador (acoplado ao cliente), dono (plano/validade/bloqueio) | nome, donoUid, emailAdmin, nomeAdmin, planoId, planoAte, testeEstendidoAte, bloqueada, contadorClientes, ultimoClienteId, permiteTecnicoCliente, diasAvisoRetorno, mensagemWhatsapp, criadoEm |
| `…/equipe/{id}` | admin (lista); convite por link; **o técnico lê o próprio cadastro** | admin; técnico aceita convite | nome, telefone, status `convite`\|`ativo`\|`bloqueado`, uid, **verValores**, **alterarValores** (booleanos; padrão falso; alterar implica ver) |
| `…/tiposServico/{id}` | membros | admin | nome, geraRetorno, retornoPadraoMeses (0/3/4/6/12), duracaoMin (15–720, padrão 60; tipos antigos sem o campo usam 60), ativo, ordem |
| `…/folgas/{id}` | membros | admin | Pacote 47. Período: tecnicoUid ('*' = toda a equipe), tipo (folga/ferias/licenca/atestado/outro; da equipe: feriado/recesso/outro), de, ate ("AAAA-MM-DD"; ate vazio = só o dia). Fixa semanal: tipo 'fixa', dias (0 = domingo… 6), de, ate (vazio = sem fim), excecoes (dias em que trabalha). Tira o técnico da agenda no dia inteiro |
| `…/clientes/{id}` | admin (e técnico se liberado) | idem; criar/excluir só junto do contador | nome, whatsapp, observacoes, enderecos[≤20], criadoPor |
| `…/aparelhos/{id}` | membros | membros (criar/editar); admin exclui | clienteId, enderecoId, tipo, btus, nome, descricao, ativo |
| `…/servicos/{id}` | admin; técnico só os dele (qualquer um dos técnicos do serviço) | admin; técnico só conclui o serviço onde é um dos técnicos | dados copiados (clienteNome, clienteWhatsapp, local, aparelhoResumo, tipoServicoNome, tecnicoNome…), status `agendado`\|`concluido`\|`cancelado`, dataAgendada, descricao, pago, valorDefinido, dataConclusao, garantiaAte, retornoMeses, dataRetorno, retornoSituacao, ultimoAvisoEm, origemRetornoId, **tecnicoUids / tecnicosNomes** (lista de técnicos; ≥1) e **ocupacaoPorTecnico** `{uid: minutos}`; `tecnicoUid`/`tecnicoNome` = o primeiro (compatibilidade e consultas; serviço antigo só tem estes), **agendamentoId** (liga as linhas da mesma visita; serviço antigo = ele mesmo), **obsAgendamento / obsAparelho / obsServico** (observações), **duracaoMin**, **ocupacaoMin** (tempo total do técnico na visita; usado na checagem de horário), **ordem**. Cada linha = 1 serviço de 1 aparelho; `tipoServicoId` vazio = "Serviço a definir" |
| `…/valores/{servicoId}` | admin; técnico liberado lê só o dos serviços dele (um por vez) | admin; técnico com `alterarValores` só **cria**, no lote em que conclui o próprio serviço | **valorCentavos** (= total = base + extras − desconto), baseCentavos, extras[{descricao, valorCentavos}] (≤20), descontoCentavos, tipoNome, dataConclusao |
| `…/precos/{tipoId}` | admin; técnico liberado (ver/alterar) | admin | valorCentavos (valor padrão do tipo de serviço; sem documento = sem preço padrão) |

## Decisões importantes
- **Valores e preços padrão em coleções separadas**: o Firestore não esconde campos dentro de um documento; assim o técnico só lê dinheiro se o administrador liberou (`verValores`/`alterarValores` no cadastro dele). O preço padrão fica fora de `tiposServico` porque todo técnico lê os tipos.
- **Vários técnicos por serviço**: as consultas do técnico rodam duas buscas (`tecnicoUids array-contains` e `tecnicoUid ==`) e unem o resultado, porque serviços antigos não têm a lista. Índices novos em `firestore.indexes.json`.
- As regras não somam listas: conferem só o formato do valor; o total é calculado pelo app (e o administrador pode corrigir).
- **Contador de clientes** (`contadorClientes`) é alterado no **mesmo lote** que cria/exclui o cliente; as regras conferem isso (não dá para burlar o limite do plano).
- **Dados copiados no serviço**: o técnico não lê a ficha do cliente; o histórico fica fiel à época; economiza leituras.
- **Tipos padrão** são criados num segundo lote (as regras só reconhecem o admin depois do primeiro lote).
- Índices: `firestore.indexes.json`.
- Backup JSON inclui clientes, aparelhos, serviços, tipos e valores (valores só no backup do admin).
