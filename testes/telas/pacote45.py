"""
PACOTE 45 (modo demonstração): "Editar serviço" sem o cartão do cliente, lápis ao lado do nome do serviço (trocar o tipo, sem a
pergunta do tempo), "Quando" numa linha com "Mudar data" (abre o seletor completo), lápis para editar o aparelho, "Reagendar" no
aparelho sem serviço e campos de endereço do cliente pedindo ao navegador para não sugerir.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote45.py
"""
from playwright.sync_api import sync_playwright
BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, permissions=["clipboard-read", "clipboard-write"])
    pag = ctx.new_page(); pag.add_init_script(path='testes/telas/sem-aviso.js')
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(800)
    ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(900))
    texto = lambda: pag.inner_text("#conteudo")

    # ---- 1) Página do agendamento: lápis do aparelho; Editar do serviço continua com texto ----
    ir("/agenda")
    pag.locator("#conteudo a[href^='#/servico/']").first.click(); pag.wait_for_timeout(900)
    url_servico = pag.url
    lapis = pag.locator(".agenda-aparelho__topo a[aria-label='Editar o aparelho']")
    ok(lapis.count() >= 1, "o aparelho tem o lápis (Editar o aparelho)")
    ok(lapis.first.inner_text().strip() == "", "o lápis do aparelho não tem texto, só o ícone")
    ok((lapis.first.get_attribute("title") or "") == "Editar o aparelho", "o lápis tem descrição para o toque longo")
    box = lapis.first.bounding_box()
    ok(box and box["width"] >= 40 and box["height"] >= 40, f"área de toque do lápis grande ({box})")
    editar_servico = pag.locator("[data-acoes-agendado] a:has-text('Editar')")
    ok(editar_servico.count() >= 1, "o cartão do serviço continua com o Editar que abre 'Editar serviço'")

    # ---- 2) Editar serviço: sem cliente, lápis ao lado do nome, Quando numa linha ----
    editar_servico.first.click(); pag.wait_for_timeout(1500)
    ok("Editar serviço" in pag.inner_text(".cabecalho"), "título 'Editar serviço'")
    ok(pag.locator(".cliente-escolhido").count() == 0 and pag.locator("[data-acao=editar-cliente]").count() == 0, "sem o cartão do cliente")
    ok("Cliente" not in pag.inner_text("#area-cliente") and pag.inner_text("#area-cliente").strip() == "", "área do cliente vazia")
    ok(pag.locator("[data-acao=editar-servico][aria-label='Trocar o tipo de serviço']").count() == 1, "lápis 'Trocar o tipo de serviço' ao lado do nome")
    ok(pag.locator(".agenda-servico__nome [data-acao=editar-servico]").count() == 1, "o lápis fica na linha do nome do serviço")
    ok(pag.locator(".agenda-servico [data-acao=editar-servico]:has-text('Editar')").count() == 0, "não existe mais o botão Editar com texto no serviço")
    ok(pag.locator("#resumo-quando").count() == 1 and pag.locator("[data-acao=mudar-data]").count() == 1, "Quando é uma linha com o botão Mudar data")
    ok(pag.locator("#area-quando .seletor__mes").count() == 0 and pag.locator("#area-quando [data-acao=quando-dia]").count() == 0, "o calendário completo não aparece na tela")
    ok("às" in pag.inner_text("#resumo-quando"), "a linha mostra dia e hora")
    ok(pag.locator("[data-acao=mudar-data] svg").count() == 1, "Mudar data tem o ícone de calendário")
    ok(pag.locator("#area-obs-agendamento, .agenda-servico").count() >= 1 and pag.locator("[data-acao=alternar-obs]").count() >= 1, "as observações continuam")

    # ---- 3) Trocar o tipo: uma pergunta só (sem 'Quanto tempo vai levar?') ----
    nome_antes = pag.locator(".agenda-servico__nome .item-lista__titulo").inner_text().strip()
    pag.click("[data-acao=editar-servico]"); pag.wait_for_timeout(500)
    ok("Qual serviço?" in pag.inner_text("dialog"), "abre 'Qual serviço?'")
    outras = pag.locator("dialog [data-escolha]:not([data-escolha=''])")
    ok(outras.count() >= 2, "lista os tipos de serviço")
    # escolhe um tipo diferente do atual
    alvo = None
    for i in range(outras.count()):
        if not outras.nth(i).inner_text().startswith("✓"):
            alvo = outras.nth(i); break
    nome_novo = alvo.inner_text().split("·")[0].strip()
    alvo.click(); pag.wait_for_timeout(600)
    ok(pag.locator("dialog[open]").count() == 0, "não aparece a pergunta do tempo: a troca acaba aqui")
    ok(pag.locator(".agenda-servico__nome .item-lista__titulo").inner_text().strip() == nome_novo != nome_antes, f"o serviço passou de '{nome_antes}' para '{nome_novo}'")
    # mesma escolha de novo = nada muda
    pag.click("[data-acao=editar-servico]"); pag.wait_for_timeout(400)
    pag.locator("dialog [data-escolha]", has_text="✓").first.click(); pag.wait_for_timeout(400)
    ok(pag.locator(".agenda-servico__nome .item-lista__titulo").inner_text().strip() == nome_novo, "escolher o mesmo serviço não muda nada")

    # ---- 4) Mudar data abre o seletor completo que já existia ----
    pag.click("[data-acao=mudar-data]"); pag.wait_for_timeout(900)
    ok(pag.locator("dialog.seletor[open]").count() == 1 and "Escolher dia e horário" in pag.inner_text("dialog.seletor"), "Mudar data abre 'Escolher dia e horário'")
    ok(pag.locator("dialog.seletor [data-acao=seletor-dia]").count() > 0, "o seletor tem o calendário")
    pag.click("dialog.seletor [data-acao=seletor-fechar]"); pag.wait_for_timeout(400)
    ok(pag.locator("dialog[open]").count() == 0, "fechar não muda nada")

    # ---- 5) Salvar guarda o novo tipo e volta ----
    pag.locator("form [type=submit]").click(); pag.wait_for_timeout(1500)
    ok(nome_novo in texto(), "depois de salvar, o agendamento mostra o novo serviço")

    # ---- 6) Aparelho sem serviço: Reagendar no lugar do Editar do cartão ----
    ir("/agenda")
    pag.locator("#conteudo a[href^='#/servico/']").first.click(); pag.wait_for_timeout(900)
    url_servico = pag.url
    if pag.locator("[data-acao=excluir-servico]").count() == 1:
        pag.click("[data-acao=excluir-servico]"); pag.wait_for_timeout(400)
        pag.click("dialog [data-escolha=nao]"); pag.wait_for_timeout(1500)
        ok("Serviço a definir" in texto() or "Nenhum serviço informado" in texto(), "ficou 'Serviço a definir'")
        cartao = pag.locator("[data-acoes-agendado]")
        ok(cartao.locator("a:has-text('Reagendar')").count() == 1, "o cartão tem Reagendar")
        ok(cartao.locator("a:has-text('Reagendar') svg").count() == 1, "Reagendar tem ícone")
        ok(cartao.locator("a:has-text('Editar')").count() == 0, "o cartão não tem mais um segundo Editar")
        ok(pag.locator(".agenda-aparelho__topo a[aria-label='Editar o aparelho']").count() >= 1, "o lápis do aparelho está no cabeçalho")
        ok(pag.locator("[data-acao=cancelar-servico]").count() == 1 and pag.locator("[data-acao=excluir-servico]").count() == 1, "Cancelar e Excluir continuam")
        cartao.locator("a:has-text('Reagendar')").click(); pag.wait_for_timeout(1500)
        ok("Editar serviço" in pag.inner_text(".cabecalho"), "Reagendar abre a mesma tela (título continua 'Editar serviço')")
        ok(pag.locator("[data-acao=mudar-data]").count() == 1, "com Mudar data")
        ok(pag.locator("[data-acao=editar-servico]").count() == 0, "sem serviço não há lápis de trocar o tipo")
    else:
        ok(False, "agendamento de teste tem mais de um serviço (ajuste o teste)")

    # ---- 7) Reagendar o agendamento todo e agendar novo continuam como eram (calendário na tela) ----
    ir("/agendar")
    ok(pag.locator("[data-acao=mudar-data]").count() == 0, "agendar novo não usa Mudar data")

    # ---- 8) Cliente novo: campos de endereço pedem para não sugerir; telefone colado ----
    ir("/cliente/novo")
    for nome in ["end1_rua", "end1_numero", "end1_complemento", "end1_bairro", "end1_cidade", "end1_uf", "end1_apelido", "end1_cep"]:
        el = pag.locator(f"[name={nome}]")
        ok(el.count() == 1 and el.get_attribute("autocomplete") == "off", f"{nome}: autocomplete=off")
    ok(pag.locator("[autocomplete=postal-code]").count() == 0, "o CEP não convida mais ao preenchimento de endereço")
    for txt in ["(81) 99862-4380", "+55 81 99862-4380", "5581998624380", "81998624380"]:
        pag.fill("input[name=whatsapp]", "")
        pag.click("input[name=whatsapp]")
        pag.evaluate("t=>navigator.clipboard.writeText(t)", txt)
        pag.keyboard.press("Control+V"); pag.wait_for_timeout(300)
        ok(pag.input_value("input[name=whatsapp]") == "(81) 99862-4380" and pag.url.endswith("#/cliente/novo"), f"colar {txt!r} dá (81) 99862-4380 e fica na tela")

    ok(len([e for e in erros if "favicon" not in e]) == 0, f"sem erros de console {erros[:2]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.")
for f in falhas:
    print(" -", f)
raise SystemExit(1 if falhas else 0)
