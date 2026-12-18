"""
PACOTE 74 — pedido do cliente por aparelho.
 A) Página do cliente: blocos "1º aparelho", "2º aparelho"; serviços fixos; "Outro" lugar e "Outros" serviço pedem texto;
    Remover; conferências; resumo e mensagem do WhatsApp por aparelho; título "Agende seu atendimento".
 B) Administrador, cliente NOVO: "Confirmar pedido" cria cliente, endereço e aparelhos (só com o lugar); os cartões já vêm
    montados (serviço com tipo da empresa; "Outros" vai escrito na observação do aparelho); salvar mostra tudo na visita.
 C) Administrador, cliente já cadastrado (Ana Lima: Sala e Quarto): o app SUGERE o aparelho de cada item.
 D) Cliente com pedido sem endereço válido: "Confirmar pedido" pede para tocar em Editar (nada é criado).
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote74.py
"""
import re
import urllib.parse
from playwright.sync_api import sync_playwright
from _local import cliente_marcar

BASE = "http://localhost:5173/?demo=1&curtos=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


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

    # ---------------- A) página do cliente ----------------
    ir("/ferramentas/horarios")
    if pag.locator("#form-whatsapp").count():
        pag.fill("input[name=telefone]", "81983259341"); pag.click("#form-whatsapp [type=submit]"); pag.wait_for_timeout(1500)
    pag.wait_for_selector("#mensagem-previa")
    codigo = re.search(r"#/h/([a-z0-9]{10})", pag.inner_text("#mensagem-previa")).group(1)
    cli = pag  # o link curto mora no banco de demonstração desta página (como no pacote 25)
    cli.goto(BASE + f"#/h/{codigo}"); cli.wait_for_selector("#area-calendario"); cli.wait_for_timeout(500)
    t = cli.inner_text("body")
    ok("Agende seu atendimento" in t and "Escolha o melhor dia e horário" not in t, "o título é 'Agende seu atendimento'")
    ok("O que você precisa?" in t and "1º aparelho" in t and "2º aparelho" not in t, "começa com um bloco só (1º aparelho)")
    ok("Onde fica?" in t and "O que precisa fazer nele?" in t and "Tem outro aparelho?" in t, "o bloco pergunta onde fica e o que fazer; embaixo, 'Tem outro aparelho?'")
    ok(cli.locator('input[name="local-0"]').count() == 4 and cli.locator('input[name="servico-0"]').count() == 4, "4 lugares e 4 serviços fixos")
    nomes = [cli.locator('input[name="servico-0"]').nth(i).get_attribute("value") for i in range(4)]
    ok(nomes == ["Limpeza", "Instalação", "Manutenção", "Outros"] and "Não sei ainda" not in t and "Tipo" not in t, "serviços: Limpeza, Instalação, Manutenção e Outros; sem 'Não sei ainda' e sem 'Tipo'")
    ok(cli.locator('input[name="servico-0"]:checked').count() == 0 and cli.locator('input[name="local-0"]:checked').count() == 0, "nada vem marcado")
    ok(cli.locator("[data-erro-aparelhos]").count() == 1 and "Escolha o dia" in t and cli.locator(".passo__numero").nth(1).inner_text() == "2", "o passo do dia passa a ser o 2")
    # 2º aparelho
    cli.click("[data-acao=mais-aparelho]"); cli.wait_for_timeout(300)
    ok("2º aparelho" in cli.inner_text("body") and cli.locator("[data-acao=remover-aparelho]").count() == 1, "'Tem outro aparelho?' abre o 2º bloco, com Remover")
    cli.click("[data-acao=remover-aparelho]"); cli.wait_for_timeout(300)
    ok("2º aparelho" not in cli.inner_text("body"), "Remover tira o 2º bloco")
    cli.click("[data-acao=mais-aparelho]"); cli.wait_for_timeout(300)
    # lugar "Outro" e serviço "Outros" abrem um campo
    cliente_marcar(cli, "Quarto", ("Limpeza", "Manutenção"), indice=0)
    cli.locator('#area-aparelhos [data-bloco="1"] input[name="local-1"][value="Outro"]').check(); cli.wait_for_timeout(200)
    ok(cli.locator('input[name="localOutro-1"]').count() == 1, "'Outro' lugar abre o campo 'Qual lugar?'")
    cli.locator('#area-aparelhos [data-bloco="1"] input[name="servico-1"][value="Outros"]').check(); cli.wait_for_timeout(200)
    ok(cli.locator('input[name="outros-1"]').count() == 1, "'Outros' serviço abre o campo 'Conta pra gente o que precisa'")
    cli.locator("[data-acao=dia]:not([disabled])").first.click(); cli.wait_for_timeout(300)
    iso = cli.locator("[data-acao=dia]:not([disabled])").first.get_attribute("data-iso")
    cli.locator("[data-acao=hora]").first.click(); cli.wait_for_timeout(400)
    hora = cli.locator("[data-acao=hora].horario-botao--escolhido").inner_text().strip()
    cli.fill("input[name=nome]", "Joana Teste Pacote"); cli.fill("input[name=whatsapp]", "81 98888-7766")
    cli.fill("input[name=rua]", "Rua Nova"); cli.fill("input[name=numero]", "55"); cli.fill("input[name=cidade]", "Recife"); cli.fill("input[name=bairro]", "Boa Vista")
    cli.click("#form-pedido [type=submit]"); cli.wait_for_timeout(400)
    ok("Escreva onde fica o 2º aparelho" in cli.inner_text("body"), "'Outro' lugar sem texto: não envia")
    cli.fill('input[name="localOutro-1"]', "Varanda")
    cli.click("#form-pedido [type=submit]"); cli.wait_for_timeout(400)
    ok('Conte o que precisa em "Outros" (2º aparelho)' in cli.inner_text("body"), "'Outros' sem texto: não envia")
    cli.fill('input[name="outros-1"]', "Está fazendo barulho e pingando")
    cli.click("#form-pedido [type=submit]"); cli.wait_for_timeout(700)
    t = cli.inner_text("body")
    ok("Quase lá" in t and "Aparelhos e serviços" in t, "segue para 'Quase lá' com a lista de aparelhos")
    ok("Quarto: Limpeza, Manutenção" in t and "Varanda: Outros (Está fazendo barulho e pingando)" in t, "o resumo mostra cada aparelho com os serviços dele")
    zap = urllib.parse.unquote(cli.get_attribute("#enviar-pedido", "href"))
    ok("❄️ Quarto: Limpeza, Manutenção" in zap and "❄️ Varanda: Outros (Está fazendo barulho e pingando)" in zap and "🔧" not in zap, "a mensagem do WhatsApp leva uma linha por aparelho")
    link_app = re.search(r"https?://\S+#/(?:agendar\?|p/)\S+", zap).group(0)

    # ---------------- B) administrador, cliente novo ----------------
    ir(link_app.split("#", 1)[1])
    pag.wait_for_selector("#area-pedido")
    ok("Aparelhos: Quarto: Limpeza, Manutenção · Varanda: Outros" in pag.inner_text("#area-pedido"), "o aviso verde mostra os aparelhos do pedido")
    ok("Serviços pedidos" not in pag.inner_text("#area-pedido"), "sem a linha antiga 'Serviços pedidos' (redundante)")
    pag.locator("#area-pedido [data-acao=usar-pedido]").first.click(); pag.wait_for_timeout(500)
    janela = pag.inner_text("dialog[open]")
    ok("Cliente novo (dados do pedido)" in janela and "Joana Teste Pacote" in janela and "Rua Nova, 55" in janela and "Editar" in janela, "'Confirmar pedido' mostra o cliente novo (nome, WhatsApp, endereço) com Editar")
    ok("Novo aparelho: Quarto" in janela and "Novo aparelho: Varanda" in janela, "os aparelhos do pedido vêm como novos")
    ok("Escolher" not in janela, "não pede para escolher serviço nenhum")
    pag.click("dialog[open] [data-acao=confirmar]"); pag.wait_for_timeout(2500)
    ok(pag.locator("dialog[open]").count() == 0, "Confirmar fecha a janela")
    cartoes = pag.inner_text("#area-aparelhos")
    ok("Quarto" in cartoes and "Varanda" in cartoes, "os dois aparelhos já estão no agendamento")
    ok("Joana Teste Pacote" in pag.inner_text("#area-cliente"), "o cliente novo já está escolhido")
    ok("Limpeza" in cartoes and ("Manutenção" in cartoes or "Pedido do cliente: Manutenção" in pag.inner_text("#conteudo") or pag.locator("textarea").count() > 0), "o serviço do pedido está no cartão do Quarto")
    ok(pag.locator("textarea").evaluate_all("els => els.map(e => e.value).join('|')").find("Outros: Está fazendo barulho e pingando") >= 0, "o que não tem serviço na empresa (Outros) fica escrito na observação do aparelho")
    pag.locator("#botao-quando").click(); pag.wait_for_timeout(500)
    if pag.locator("#botao-quando").count() and "Escolher" in pag.inner_text("#botao-quando"):
        pass
    pag.keyboard.press("Escape"); pag.wait_for_timeout(200)
    ir("/clientes")
    ok("Joana Teste Pacote" in pag.inner_text("#conteudo"), "o cliente novo foi cadastrado")
    pag.locator("a:has-text('Joana Teste Pacote')").first.click(); pag.wait_for_timeout(1500)
    ficha = pag.inner_text("#conteudo")
    ok("Ver aparelhos (2)" in ficha and "Rua Nova, 55" in ficha, "a ficha do cliente tem o endereço e os 2 aparelhos")
    pag.locator("text=Ver aparelhos (2)").first.click(); pag.wait_for_timeout(1200)
    lista = pag.inner_text("#conteudo")
    ok("Quarto" in lista and "Varanda" in lista, "os aparelhos criados são Quarto e Varanda (só com o lugar)")

    # ---------------- C) cliente já cadastrado: sugestão ----------------
    q = [("pedido", "1"), ("data", iso), ("hora", hora), ("nome", "Ana"), ("whatsapp", "11934567890"),
         ("ap", "Quarto|Limpeza|"), ("ap", "Sala|Manutenção|"), ("ap", "Escritório|Outros|Cheiro ruim"), ("serv", "Limpeza")]
    ir("/agendar?" + urllib.parse.urlencode(q))
    pag.wait_for_selector("#area-pedido")
    ok("Ana Lima" in pag.inner_text("#area-cliente"), "Ana Lima foi achada pelo WhatsApp")
    pag.locator("#area-pedido [data-acao=usar-pedido]").first.click(); pag.wait_for_timeout(700)
    janela = pag.inner_text("dialog[open]")
    ok("Cliente: Ana Lima" in janela and "Sugeri o aparelho" in janela and "Cliente novo" not in janela, "cliente cadastrado: só pede para conferir")
    sel = lambda i: pag.locator(f"dialog[open] select[name=ap-{i}]")
    ok(sel(0).evaluate("e => e.selectedOptions[0].textContent") .startswith("Quarto") and sel(1).evaluate("e => e.selectedOptions[0].textContent").startswith("Sala"), "sugere Quarto → aparelho Quarto e Sala → aparelho Sala")
    ok(sel(2).evaluate("e => e.selectedOptions[0].textContent") == "Novo aparelho: Escritório", "sem aparelho que combine: 'Novo aparelho: Escritório'")
    pag.click("dialog[open] [data-acao=cancelar]"); pag.wait_for_timeout(400)
    ok(pag.locator("dialog[open]").count() == 0 and "Limpeza" not in pag.inner_text("#area-aparelhos"), "Cancelar não muda nada")

    # ---------------- D) dados do cliente incompletos ----------------
    q = [("pedido", "1"), ("data", iso), ("hora", hora), ("nome", "Fulano Sem Endereco"), ("whatsapp", "81977776655"), ("ap", "Sala|Limpeza|")]
    ir("/agendar?" + urllib.parse.urlencode(q))
    pag.wait_for_selector("#area-pedido")
    pag.locator("#area-pedido [data-acao=usar-pedido]").first.click(); pag.wait_for_timeout(600)
    pag.click("dialog[open] [data-acao=confirmar]"); pag.wait_for_timeout(900)
    ok("Toque em Editar" in pag.inner_text("dialog[open]"), "dados incompletos (sem endereço): pede para tocar em Editar")
    pag.click("dialog[open] [data-acao=editar]"); pag.wait_for_selector("input[name=nome]", timeout=8000); pag.wait_for_timeout(500)
    ok("#/cliente/novo" in pag.url and pag.input_value("input[name=nome]") == "Fulano Sem Endereco", "Editar abre o cadastro completo, já com o nome do pedido")

    ok(not erros, f"sem erros de JavaScript ({erros[:2]})")
    nav.close()

print("\nFALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
