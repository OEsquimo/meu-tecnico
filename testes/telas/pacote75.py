"""
PACOTE 75 — catálogo de serviços por equipamento + formulário do cliente por aparelho (substitui o teste do Pacote 74).
 A) Administrador: "Serviços por equipamento" (adicionar/editar/excluir equipamento e serviço; ar condicionado fixo; voltar ao padrão).
 B) Página do cliente: equipamento → capacidade → serviços do equipamento (ar: 3 destaques + "Outros serviços" que abre ao tocar);
    dificuldade; "Conferir o pedido" → "Confirme seu pedido" (autorização) → "Quase lá!" com a mensagem do WhatsApp.
 C) Administrador, cliente NOVO: "Confirmar pedido" cria cliente e aparelhos "Aparelho 1", "Aparelho 2".
 D) Administrador, cliente já cadastrado: sugestão pelo BTU. E) dados incompletos: Editar.
 F) Dono: "Enviar formulário ao cliente" → página do cliente sem dia/horário → pedido abre a nova oportunidade preenchida.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote75.py
"""
import re
import urllib.parse
from playwright.sync_api import sync_playwright
from _local import cliente_marcar, cliente_enviar

BASE = "http://localhost:5173/?demo=1&curtos=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def responder(pag, texto):
    """Janela 'pedir texto': escreve e confirma."""
    pag.fill("dialog[open] [data-texto]", texto); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(700)


def menu(pag, botao, rotulo):
    botao.click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text=rotulo).first.click(); pag.wait_for_timeout(500)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(path='testes/telas/sem-aviso.js')
    pag = ctx.new_page()
    erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)

    def ir(h):
        pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)

    # ---------------- A) administrador: Serviços por equipamento ----------------
    ir("/administrativa")
    ok("Serviços por equipamento" in pag.inner_text("#conteudo"), "Administrativa tem a entrada 'Serviços por equipamento'")
    ir("/servicos-equipamento")
    t = pag.inner_text("#conteudo")
    ok("Ar condicionado" in t and "Geladeira" in t and "Chopeira" in t and "lista padrão do Meu Técnico" in t, "a lista mostra os equipamentos e avisa que usa a lista padrão")
    ok(pag.locator('[data-equipamento="Ar condicionado"] [data-acao=menu-equipamento]').count() == 0, "ar condicionado não tem menu ⋮ (não se renomeia nem exclui)")
    pag.click("text=+ Adicionar equipamento"); pag.wait_for_selector("dialog[open] [data-texto]")
    responder(pag, "A")
    ok("Escreva o nome do equipamento" in pag.inner_text("dialog[open]"), "nome curto demais: a janela explica e continua aberta")
    responder(pag, "geladeira")
    ok("Já existe um equipamento com esse nome" in pag.inner_text("dialog[open]"), "nome repetido (sem ligar para maiúscula): recusado")
    responder(pag, "Bebedouro")
    ok("/servicos-equipamento/Bebedouro" in pag.url and "Outros" in pag.inner_text("#conteudo"), "equipamento novo abre na própria página, só com o 'Outros' fixo")
    pag.click("text=+ Adicionar serviço"); pag.wait_for_selector("dialog[open] [data-texto]")
    responder(pag, "Outros")
    ok('"Outros" já existe' in pag.inner_text("dialog[open]"), "'Outros' não pode ser criado: já é fixo no fim")
    responder(pag, "Troca de filtro")
    pag.click("text=+ Adicionar serviço"); pag.wait_for_selector("dialog[open] [data-texto]")
    responder(pag, "Limpeza do reservatório")
    t = pag.inner_text("#conteudo")
    ok("Troca de filtro" in t and "Limpeza do reservatório" in t and t.rindex("Outros") > t.index("Limpeza do reservatório"), "serviços adicionados, com 'Outros' sempre por último")
    menu(pag, pag.locator('[data-servico="Troca de filtro"] [data-acao=menu-servico]'), "Editar")
    pag.wait_for_selector("dialog[open] [data-texto]"); responder(pag, "Troca do filtro")
    ok("Troca do filtro" in pag.inner_text("#conteudo") and "Troca de filtro" not in pag.inner_text("#conteudo"), "Editar renomeia o serviço")
    menu(pag, pag.locator('[data-servico="Limpeza do reservatório"] [data-acao=menu-servico]'), "Excluir")
    pag.wait_for_selector("dialog[open] [data-resposta=sim]"); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(700)
    ok("Limpeza do reservatório" not in pag.inner_text("#conteudo"), "Excluir tira o serviço da lista")
    ir("/servicos-equipamento/Ar%20condicionado")
    ok("Botões fixos do formulário: Limpeza, Instalação, Manutenção preventiva" in pag.inner_text("#conteudo") and "Carga de gás" in pag.inner_text("#conteudo"), "ar condicionado: avisa dos 3 botões fixos e lista os outros serviços")
    ir("/servicos-equipamento")
    ok("Bebedouro" in pag.inner_text("#conteudo") and "lista da sua empresa" in pag.inner_text("#conteudo") and pag.locator("text=Voltar à lista padrão").count() == 1, "depois de mudar, a lista passa a ser da empresa (com 'Voltar à lista padrão')")
    menu(pag, pag.locator('[data-equipamento="Balcão"] [data-acao=menu-equipamento]'), "Excluir")
    pag.wait_for_selector("dialog[open] [data-resposta=sim]"); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(700)
    ok("Balcão" not in pag.inner_text("#conteudo"), "Excluir equipamento: sai da lista")
    menu(pag, pag.locator('[data-equipamento="Freezer"] [data-acao=menu-equipamento]'), "Editar nome")
    pag.wait_for_selector("dialog[open] [data-texto]"); responder(pag, "Freezer horizontal")
    ok("Freezer horizontal" in pag.inner_text("#conteudo"), "Editar nome: renomeia o equipamento")

    # ---------------- B) página do cliente ----------------
    ir("/ferramentas/horarios")
    if pag.locator("#form-whatsapp").count():
        pag.fill("input[name=telefone]", "81983259341"); pag.click("#form-whatsapp [type=submit]"); pag.wait_for_timeout(1500)
    pag.wait_for_selector("#mensagem-previa")
    codigo = re.search(r"#/h/([a-z0-9]{10})", pag.inner_text("#mensagem-previa")).group(1)
    cli = pag  # o link curto mora no banco de demonstração desta página (como no pacote 25)
    cli.goto(BASE + f"#/h/{codigo}"); cli.wait_for_selector("#area-calendario"); cli.wait_for_timeout(500)
    t = cli.inner_text("body")
    ok("Agende seu atendimento" in t and "O que você precisa?" in t and "Aparelho 1" in t and "Aparelho 2" not in t, "título 'Agende seu atendimento'; começa com um bloco só (Aparelho 1)")
    nomes = [cli.locator('input[name="equipamento-0"]').nth(i).get_attribute("value") for i in range(cli.locator('input[name="equipamento-0"]').count())]
    ok(nomes[0] == "Ar condicionado" and "Bebedouro" in nomes and "Balcão" not in nomes and "Freezer horizontal" in nomes and nomes[-1] == "Outro", f"os botões de equipamento vêm do catálogo da empresa, com 'Outro' no fim ({nomes})")
    ok(cli.locator('input[name="servico-0"]').count() == 0 and "O que precisa fazer?" not in t, "antes de escolher o equipamento não há lista de serviços")
    cli.locator('#area-aparelhos input[name="equipamento-0"][value="Ar condicionado"]').check(); cli.wait_for_timeout(300)
    t = cli.inner_text("#area-aparelhos")
    ok("Capacidade em BTUs" in t and "(se souber)" in t and "Capacidade em BTUs" in t, "ar condicionado: pergunta 'Capacidade em BTUs'")
    btus = [cli.locator('input[name="btus-0"]').nth(i).get_attribute("value") for i in range(cli.locator('input[name="btus-0"]').count())]
    ok(btus[:3] == ["7000", "7500", "9000"] and btus[-2:] == ["naosei", "outra"], f"capacidades comuns, 'Não sei' e 'Outra capacidade' ({btus})")
    sv = [cli.locator('input[name="servico-0"]').nth(i).get_attribute("value") for i in range(cli.locator('input[name="servico-0"]').count())]
    ok(sv == ["Limpeza", "Instalação", "Manutenção preventiva"] and "Outros serviços" in t, "ar condicionado: 3 serviços em destaque e 'Outros serviços' recolhido")
    ok(cli.locator('input[name="servico-0"][value="Carga de gás"]').count() == 0, "a lista completa só aparece ao tocar em 'Outros serviços'")
    cli.click("[data-acao=alternar-outros]"); cli.wait_for_timeout(250)
    ok(cli.locator('input[name="servico-0"][value="Carga de gás"]').count() == 1 and cli.locator('input[name="servico-0"][value="Reinstalação"]').count() == 1, "tocar em 'Outros serviços' abre a lista completa")
    cli.locator('#area-aparelhos input[name="servico-0"][value="Carga de gás"]').check(); cli.wait_for_timeout(250)
    cli.locator('#area-aparelhos input[name="btus-0"][value="12000"]').check(); cli.wait_for_timeout(250)
    ok("Outros serviços · 1 marcado" in cli.inner_text("#area-aparelhos"), "o título mostra quantos foram marcados ('Outros serviços · 1 marcado')")
    cli.click("[data-acao=alternar-outros]"); cli.wait_for_timeout(250)
    ok(cli.locator('input[name="servico-0"][value="Carga de gás"]').count() == 0 and "Outros serviços · 1 marcado" in cli.inner_text("#area-aparelhos"), "fechar recolhe a lista e a marcação continua")
    ok("Dificuldade de acesso ao equipamento" in cli.inner_text("#area-aparelhos") and cli.locator('input[name="dificuldade-0"]').count() == 3, "dificuldade: Fácil, Médio, Difícil (opcional)")
    # 2º aparelho: Bebedouro (equipamento que o administrador criou)
    cli.click("[data-acao=mais-aparelho]"); cli.wait_for_timeout(300)
    ok("Aparelho 2" in cli.inner_text("body") and cli.locator("[data-acao=remover-aparelho]").count() == 1, "'+ Tem outro aparelho? Toque aqui' abre o Aparelho 2, com Remover")
    cli.click("[data-acao=remover-aparelho]"); cli.wait_for_timeout(300)
    ok("Aparelho 2" not in cli.inner_text("body"), "Remover tira o Aparelho 2")
    cli.click("[data-acao=mais-aparelho]"); cli.wait_for_timeout(300)
    cliente_marcar(cli, "Bebedouro", ("Troca do filtro",), indice=1)
    ok(cli.locator('#area-aparelhos [data-bloco="1"] input[name="btus-1"]').count() == 0, "equipamento que não é ar condicionado não pergunta BTUs")
    cli.locator('#area-aparelhos [data-bloco="1"] input[name="servico-1"][value="Outros"]').check(); cli.wait_for_timeout(250)
    ok(cli.locator('input[name="outros-1"]').count() == 1, "'Outros' abre o campo 'Conte pra gente o que precisa'")
    cli.locator("[data-acao=dia]:not([disabled])").first.click(); cli.wait_for_timeout(300)
    iso = cli.locator("[data-acao=dia]:not([disabled])").first.get_attribute("data-iso")
    cli.locator("[data-acao=hora]").first.click(); cli.wait_for_timeout(400)
    hora = cli.locator("[data-acao=hora].horario-botao--escolhido").inner_text().strip()
    cli.fill("input[name=nome]", "Joana Teste Pacote"); cli.fill("input[name=whatsapp]", "81 98888-7766")
    cli.fill("input[name=rua]", "Rua Nova"); cli.fill("input[name=numero]", "55"); cli.fill("input[name=cidade]", "Recife")
    cli.click("#form-pedido [type=submit]"); cli.wait_for_timeout(400)
    ok('Escolha a capacidade' not in cli.inner_text("body") and 'Conte o que precisa em "Outros" (Aparelho 2)' in cli.inner_text("body"), "'Outros' sem texto: não segue")
    cli.fill('input[name="outros-1"]', "Está pingando")
    cli.click("#form-pedido [type=submit]"); cli.wait_for_timeout(400)
    ok("Digite o bairro" in cli.inner_text("body") and "Digite o estado" in cli.inner_text("body"), "bairro e estado são obrigatórios")
    cli.fill("input[name=bairro]", "Boa Vista"); cli.fill("input[name=uf]", "PE")
    cli.locator('#area-aparelhos input[name="dificuldade-0"][value="medio"]').check(); cli.wait_for_timeout(200)
    cli.click("#form-pedido [type=submit]"); cli.wait_for_selector("#autorizo")
    t = cli.inner_text("body")
    ok("Confirme seu pedido" in t and "Aparelho 1 · Ar condicionado" in t and "Aparelho 2 · Bebedouro" in t and "Dificuldade: Médio" in t and "Joana Teste Pacote" in t and "Rua Nova, 55" in t, "'Confirme seu pedido' resume aparelhos, serviços, dificuldade, dia e dados")
    ok("Autorizo Frio Certo Refrigeração a usar meus dados" in t, "o texto de autorização cita a empresa")
    ok(cli.locator("#botao-enviar-pedido").is_disabled() and cli.locator("[data-acao=editar]").count() == 3, "'Enviar pedido' começa desligado; Editar em aparelhos, dia e dados")
    cli.locator("[data-acao=editar][data-para=passo-dados]").click(); cli.wait_for_timeout(500)
    ok(cli.locator("#form-pedido").count() == 1 and cli.input_value("input[name=nome]") == "Joana Teste Pacote", "Editar volta ao formulário com tudo preenchido")
    cli.click("#form-pedido [type=submit]"); cli.wait_for_selector("#autorizo")
    cli.check("#autorizo"); ok(not cli.locator("#botao-enviar-pedido").is_disabled(), "marcar a autorização liga o 'Enviar pedido'")
    cli.uncheck("#autorizo"); ok(cli.locator("#botao-enviar-pedido").is_disabled(), "desmarcar desliga de novo")
    cli.check("#autorizo"); cli.click("#botao-enviar-pedido"); cli.wait_for_selector("#enviar-pedido"); cli.wait_for_timeout(300)
    t = cli.inner_text("body")
    ok("Quase lá" in t and "Aparelhos e serviços" in t and "Dificuldade: Médio" in t, "segue para 'Quase lá' com a lista de aparelhos")
    zap = urllib.parse.unquote(cli.get_attribute("#enviar-pedido", "href"))
    ok("Ar condicionado 12.000 BTUs: Carga de gás" in zap and "Dificuldade: Médio" in zap, "a linha do ar leva a capacidade, o serviço e a dificuldade")
    ok("Carga de gás" in zap and "Bebedouro: Troca do filtro, Outros (Está pingando)" in zap and "Autorizou o uso dos dados" in zap, "a mensagem leva um aparelho por linha e a autorização")
    link_app = re.search(r"https?://\S+#/(?:agendar\?|p/)\S+", zap).group(0)

    # ---------------- C) administrador, cliente novo ----------------
    ir(link_app.split("#", 1)[1])
    pag.wait_for_selector("#area-pedido")
    ok("Aparelhos:" in pag.inner_text("#area-pedido") and "Bebedouro: Troca do filtro" in pag.inner_text("#area-pedido"), "o aviso do pedido mostra os aparelhos")
    pag.locator("#area-pedido [data-acao=usar-pedido]").first.click(); pag.wait_for_timeout(500)
    janela = pag.inner_text("dialog[open]")
    ok("Cliente novo (dados do pedido)" in janela and "Joana Teste Pacote" in janela and "Rua Nova, 55" in janela, "'Confirmar pedido' mostra o cliente novo")
    ok("Aparelho 1 · Ar condicionado" in janela and "Aparelho 2 · Bebedouro" in janela, "os itens se chamam Aparelho 1 e Aparelho 2")
    ok(pag.locator("dialog[open] input[name=nome-0]").input_value() == "Aparelho 1" and pag.locator("dialog[open] input[name=nome-1]").input_value() == "Aparelho 2", "o nome sugerido pode ser trocado (campo já preenchido)")
    pag.fill("dialog[open] input[name=nome-1]", "Bebedouro da copa")
    pag.click("dialog[open] [data-acao=confirmar]"); pag.wait_for_timeout(2500)
    ok(pag.locator("dialog[open]").count() == 0, "Confirmar fecha a janela")
    cartoes = pag.inner_text("#area-aparelhos")
    ok("Aparelho 1" in cartoes and "Bebedouro da copa" in cartoes, "os dois aparelhos já estão no agendamento (com o nome trocado)")
    ok("Ar condicionado · 12.000 BTUs" in cartoes and "Outro" not in cartoes and "Bebedouro" in cartoes, "Pacote 76: o cartão mostra o equipamento (Ar condicionado · 12.000 BTUs) e não 'Outro'")
    obs = pag.locator("textarea").evaluate_all("els => els.map(e => e.value).join('|')")
    ok("Carga de gás" in cartoes and "Dificuldade de acesso: Médio" in obs, "'Carga de gás' vira serviço do cartão (a empresa tem esse tipo) e a dificuldade fica escrita na observação")
    ok("Outros: Está pingando" in obs, "'Outros' (texto livre) do cliente continua escrito na observação")
    ok("Troca do filtro" in cartoes and "Serviço a definir" not in cartoes and "Troca do filtro" not in obs, "Pacote 77: 'Troca do filtro' (sem tipo na empresa) virou serviço do cartão, sem 'Serviço a definir'")
    ir("/clientes")
    pag.locator("a:has-text('Joana Teste Pacote')").first.click(); pag.wait_for_timeout(1500)
    ok("Ver aparelhos (2)" in pag.inner_text("#conteudo") and "Rua Nova, 55" in pag.inner_text("#conteudo"), "a ficha do cliente tem o endereço e os 2 aparelhos")
    pag.locator("text=Ver aparelhos (2)").first.click(); pag.wait_for_timeout(1200)
    lista = pag.inner_text("#conteudo")
    ok("Aparelho 1" in lista and "Bebedouro da copa" in lista and "12.000" in lista, "aparelhos criados: Aparelho 1 (12.000 BTUs) e Bebedouro da copa")

    # ---------------- D) cliente já cadastrado: sugestão pela capacidade ----------------
    q = [("pedido", "1"), ("data", iso), ("hora", hora), ("nome", "Ana"), ("whatsapp", "11934567890"),
         ("ap", "Ar condicionado|9000||Limpeza|"), ("ap", "Ar condicionado|12000||Instalação|"), ("ap", "Ar condicionado|12000|dificil|Limpeza|"),
         ("ap", "Geladeira|||Outros|não gela"), ("serv", "Limpeza"), ("aut", "1")]
    ir("/agendar?" + urllib.parse.urlencode(q))
    pag.wait_for_selector("#area-pedido")
    ok("Ana Lima" in pag.inner_text("#area-cliente"), "Ana Lima foi achada pelo WhatsApp")
    pag.locator("#area-pedido [data-acao=usar-pedido]").first.click(); pag.wait_for_timeout(700)
    janela = pag.inner_text("dialog[open]")
    ok("Cliente: Ana Lima" in janela and "Confira o aparelho de cada item" in janela and "Cliente novo" not in janela, "cliente cadastrado: só pede para conferir")
    sel = lambda i: pag.locator(f"dialog[open] select[name=ap-{i}]").evaluate("e => e.selectedOptions[0].textContent")
    ok(sel(0).startswith("Quarto") and sel(1).startswith("Sala"), "sugere pela capacidade: 9.000 → Quarto, 12.000 → Sala")
    ok(sel(2) == "Novo aparelho" and sel(3) == "Novo aparelho", "sem aparelho de mesma capacidade (ou não é ar): 'Novo aparelho'")
    pag.click("dialog[open] [data-acao=cancelar]"); pag.wait_for_timeout(400)
    ok(pag.locator("dialog[open]").count() == 0 and "Limpeza" not in pag.inner_text("#area-aparelhos"), "Cancelar não muda nada")

    # ---------------- D2) Pacote 76: dois aparelhos iguais → o app não adivinha ----------------
    def pedido_joana(*aps):
        q = [("pedido", "1"), ("data", iso), ("hora", hora), ("nome", "Joana Teste Pacote"), ("whatsapp", "81988887766")] + [("ap", a) for a in aps] + [("aut", "1")]
        ir("/agendar?" + urllib.parse.urlencode(q)); pag.wait_for_selector("#area-pedido")
        pag.locator("#area-pedido button[data-acao=usar-pedido]").click(); pag.wait_for_selector("dialog[open] select[name=ap-0]"); pag.wait_for_timeout(400)
    pedido_joana("Ar condicionado|12000||Limpeza|", "Ar condicionado|12000||Instalação|")
    ok(sel(0).startswith("Aparelho 1") and sel(1) == "Novo aparelho", "um único ar de 12.000 BTUs cadastrado: sugere para o 1º item; o 2º fica 'Novo aparelho'")
    pag.click("dialog[open] [data-acao=confirmar]"); pag.wait_for_timeout(2500)
    pedido_joana("Ar condicionado|12000||Limpeza|")
    ok(sel(0) == "Escolha o aparelho", "dois ares de 12.000 BTUs: começa em 'Escolha o aparelho' (o app não adivinha)")
    pag.click("dialog[open] [data-acao=confirmar]"); pag.wait_for_timeout(500)
    ok("Escolha o aparelho do Aparelho 1" in pag.inner_text("dialog[open]"), "sem escolher, o Confirmar recusa e explica")
    pag.locator("dialog[open] select[name=ap-0]").select_option(index=1); pag.wait_for_timeout(200)
    pag.click("dialog[open] [data-acao=confirmar]"); pag.wait_for_timeout(2000)
    ok(pag.locator("dialog[open]").count() == 0 and "Limpeza" in pag.inner_text("#area-aparelhos"), "escolhendo o aparelho, confirma e coloca o serviço")

    # ---------------- E) dados do cliente incompletos ----------------
    q = [("pedido", "1"), ("data", iso), ("hora", hora), ("nome", "Fulano Sem Endereco"), ("whatsapp", "81977776655"), ("ap", "Geladeira|||Degelo|")]
    ir("/agendar?" + urllib.parse.urlencode(q))
    pag.wait_for_selector("#area-pedido")
    pag.locator("#area-pedido [data-acao=usar-pedido]").first.click(); pag.wait_for_timeout(600)
    pag.click("dialog[open] [data-acao=confirmar]"); pag.wait_for_timeout(900)
    ok("Toque em Editar" in pag.inner_text("dialog[open]"), "dados incompletos (sem endereço): pede para tocar em Editar")
    pag.click("dialog[open] [data-acao=editar]"); pag.wait_for_selector("input[name=nome]", timeout=8000); pag.wait_for_timeout(500)
    ok("#/cliente/novo" in pag.url and pag.input_value("input[name=nome]") == "Fulano Sem Endereco", "Editar abre o cadastro completo, já com o nome do pedido")

    # ---------------- F) dono: formulário para o cliente → nova oportunidade preenchida ----------------
    pag.evaluate("import('/js/nucleo/sessao.js').then((m) => m.sairDaSessao())"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "dono@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)
    ir("/dono/oportunidades")
    ok(pag.locator("text=Enviar formulário ao cliente").count() == 1 and pag.locator("text=Serviços por equipamento").count() == 1, "dono: botões 'Enviar formulário ao cliente' e 'Serviços por equipamento'")
    pag.click("text=Enviar formulário ao cliente"); pag.wait_for_timeout(1200)
    ok("WhatsApp" in pag.inner_text("body") and pag.locator("dialog[open]").count() == 0, "dono sem WhatsApp cadastrado: avisa onde cadastrar (nada é gerado)")
    pag.evaluate("import('/js/nucleo/sessao.js').then((m) => { m.sessao.vinculo = { ...(m.sessao.vinculo || {}), telefone: '81983259341' }; })"); pag.wait_for_timeout(300)
    pag.click("text=Enviar formulário ao cliente"); pag.wait_for_selector("dialog[open] .mensagem-previa")
    msg = pag.inner_text("dialog[open] .mensagem-previa")
    ok("Formulário pronto" in pag.inner_text("dialog[open]") and "preencha o formulário" in msg, "dono: a janela mostra a mensagem pronta para o WhatsApp")
    lk = re.search(r"https?://\S+#/(?:horarios\?|h/)\S+", msg).group(0)
    pag.goto(lk); pag.wait_for_selector("#area-aparelhos"); pag.wait_for_timeout(600)
    t = pag.inner_text("body")
    ok("Peça seu atendimento" in t and "Escolha o dia" not in t and "Escolha o horário" not in t, "página do dono: 'Peça seu atendimento', sem passos de dia e horário")
    cliente_marcar(pag, "Ar condicionado", ("Limpeza", "Carga de gás"), indice=0, btus="12000", dificuldade="dificil")
    pag.click("[data-acao=mais-aparelho]"); pag.wait_for_timeout(250)
    cliente_marcar(pag, "Ar condicionado", ("Instalação",), indice=1, btus="9000")
    pag.click("[data-acao=mais-aparelho]"); pag.wait_for_timeout(250)
    cliente_marcar(pag, "Geladeira", ("Troca de compressor",), indice=2)
    pag.fill("input[name=nome]", "Cliente do Dono"); pag.fill("input[name=whatsapp]", "81 97777-1122")
    pag.fill("input[name=rua]", "Rua do Sol"); pag.fill("input[name=numero]", "7"); pag.fill("input[name=bairro]", "Madalena"); pag.fill("input[name=cidade]", "Recife"); pag.fill("input[name=uf]", "PE")
    pag.click("#form-pedido [type=submit]"); pag.wait_for_selector("#autorizo")
    t = pag.inner_text("body")
    ok("Autorizo o Meu Técnico a compartilhar meus dados de contato" in t and "Quando" not in t, "dono: o texto de autorização é o do Meu Técnico e não há 'Quando'")
    pag.check("#autorizo"); pag.click("#botao-enviar-pedido"); pag.wait_for_selector("#enviar-pedido"); pag.wait_for_timeout(300)
    zap = urllib.parse.unquote(pag.get_attribute("#enviar-pedido", "href"))
    ok(zap.startswith("https://wa.me/5581983259341?text=") and "Dono: abrir no app" in zap and "Autorizou o uso dos dados" in zap, "o pedido vai para o WhatsApp do dono, com 'Dono: abrir no app'")
    link_dono = re.search(r"https?://\S+#/(?:dono/oportunidades/nova\?|p/)\S+", zap).group(0)
    ir(link_dono.split("#", 1)[1])
    if pag.locator("#form-entrar").count():  # o link abriu a página do cliente em outra carga: entra de novo como dono
        pag.fill("input[name=email]", "dono@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
        pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)
        ir(link_dono.split("#", 1)[1])
    pag.wait_for_selector("#form-op"); pag.wait_for_timeout(500)
    t = pag.inner_text("#conteudo")
    ok("/dono/oportunidades/nova" in pag.url and "Pedido do cliente" in t, "o link do pedido abre a 'Nova oportunidade' com o aviso do pedido")
    ok(pag.locator("input[name=equipamento][value='Ar condicionado']").is_checked(), "equipamento já escolhido: Ar condicionado")
    marcados = pag.locator("[data-servicos-escolhidos] button").all_inner_texts()
    ok(len(marcados) == 3 and any("Limpeza" in m for m in marcados) and any("Carga de gás" in m for m in marcados) and any("Instalação" in m for m in marcados), f"serviços dos dois aparelhos de ar já marcados ({marcados})")
    ok(pag.input_value("input[name=aparelhos]") == "2" and pag.locator("input[name=acesso][value=dificil]").is_checked(), "quantidade de aparelhos (2) e a maior dificuldade (Difícil) preenchidas")
    ir(link_dono.split("#", 1)[1] + "&eq=1")
    pag.wait_for_selector("#form-op"); pag.wait_for_timeout(500)
    ok(pag.locator("input[name=equipamento][value='Geladeira']").is_checked() and any("Troca de compressor" in m for m in pag.locator("[data-servicos-escolhidos] button").all_inner_texts()), "?eq=1 abre o próximo equipamento do pedido (Geladeira)")

    ok(not erros, f"sem erros de JavaScript ({erros[:2]})")
    nav.close()

print("\nFALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
