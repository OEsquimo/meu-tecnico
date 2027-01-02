# Meu Técnico — guia para quem mexe no código (Claude Code e pessoas)

PWA para técnicos de ar-condicionado (clientes, aparelhos, agendamentos, serviços, financeiro, orçamentos). JavaScript puro com módulos ES (sem build), Firebase (Auth + Firestore), multi-empresa. Site publicado pelo GitHub Pages. Tudo em português.

## Estrutura
- `public/js/nucleo/` sessão, rotas (`rotas.js`, hash `#/...`), roteador, banco, permissões, UI.
- `public/js/telas/` uma tela por arquivo; `servicos/` acesso ao Firestore; `dominio/` regras puras (testáveis).
- `public/js/robo/` **TÉCNICO BOT** (ver abaixo). `public/service-worker.js` cache `meu-tecnico-vNNN`.
- `firestore.rules` / `firestore.indexes.json` (só mudam quando o pacote pede; depois do deploy rodar `regras`).
- `docs/` documentação; `testes/unitarios` (node) e `testes/telas` (playwright, modo demonstração `?demo=1`).

## Comandos
- `node --test testes/unitarios/*.test.mjs` — testes unitários.
- `node scripts/verificar-projeto.mjs` — consistência dos arquivos JS.
- `node scripts/servir-local.mjs 5173` e `python3 testes/telas/pacoteNNN.py` — testes de tela (demonstração; o Firestore real e as regras só testam no CI do GitHub).

## Regras que valem sempre
- **CSP:** nada de `style=` inline no código do app; use classes CSS.
- Eliminar redundância (botões, textos, caminhos repetidos) e dizer o que foi evitado. Reaproveitar o que já funciona.
- Não mudar o que não foi pedido. Nunca afrouxar teste só para passar (só mudança de desenho deliberada, avisada).
- Todo pacote: subir a versão do cache em `service-worker.js`, rodar unitários + `verificar-projeto` + testes de tela + bateria completa, entregar zip só com os arquivos mudados (`meu-tecnico-pacote-NNN.zip`).
- Segredos (tokens, senhas, chaves) nunca no código nem no chat.

## TÉCNICO BOT — sincronização obrigatória
O robô responde só com o que existe no app. **Toda mudança de tela, botão, rota ou regra de negócio atualiza, no mesmo pacote:**
1. `public/js/robo/biblioteca.js` — a resposta da funcionalidade (negrito só com nomes EXATOS de botões/telas; campo `versao` com o pacote) e, se for rota nova, uma entrada com `rotas` (o teste `robo.test.mjs` falha se faltar).
2. `public/js/robo/contexto.js` — abertura guiada e listas de rotas preenchíveis/com formulário, se a tela tiver formulário.
3. `public/js/robo/navegacao.js` — se for uma tela que o robô pode abrir ("Abrir…").
4. `docs/TECNICO-BOT.md` e `docs/REGRAS-DE-NEGOCIO.md` — o que o robô faz e as regras.
Proteções automáticas: teste "todo botão citado em negrito existe no código" e, em uso, o **alerta de inconsistência** (o robô avisa o administrador quando a ajuda cita algo que não aparece na tela).

Regras do robô (decididas pelo dono do app): resposta escrita por padrão com botão 🔊 Ouvir (sem leitura automática); voz só com internet; robô visível a todos os perfis e no formulário público (visitante, nunca pede técnico); consultas só leem; o técnico vê só os próprios serviços; **nunca grava sem confirmação** (agendar e concluir abrem a tela para a pessoa confirmar; bloqueio de dia exige `CONFIRMAR BLOQUEIO`); não usa a API oficial do WhatsApp; dúvidas sem resposta vão por WhatsApp ao administrador.

- Sugestões do robô: ao mudar uma tela, atualize também `public/js/robo/sugestoes.js` (botões da tela, Tutorial e Outras dúvidas) e `public/js/robo/tutorial.js` (passos guiados: nomes dos campos/botões).
