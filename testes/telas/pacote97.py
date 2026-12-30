"""
PACOTE 97 (demonstração, atualizado no Pacote 98): custo do material em Concluir (botão 'Informar custo' + janela de custos), custo padrão, Custo/Lucro no Financeiro, técnico sem lucro.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote97.py
"""
import re, sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email):
    pag = nav.new_page(viewport={"width": 360, "height": 740})
    pag.add_init_script(path="testes/telas/sem-aviso.js")
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    return pag, erros


def ir(pag, h, espera=1200):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(espera)


def texto(pag):
    return pag.inner_text("body")


def aparelho(pag):
    sel = pag.locator("select[name=aparelhoId]")
    if sel.count() and sel.input_value() == "":
        sel.select_option(index=1)


def adicionar(pag, categoria, valor, descricao=""):
    pag.click("dialog [data-acao=adicionar-linha]"); pag.wait_for_timeout(150)
    pag.click(f"dialog [data-acao=categoria][data-id={categoria}]"); pag.wait_for_timeout(150)
    pag.fill("dialog #custo-valor", valor)
    if descricao:
        pag.fill("dialog #custo-descricao", descricao)
    pag.click("dialog [data-form-custo] [type=submit]"); pag.wait_for_timeout(200)


with sync_playwright() as p:
    nav = p.chromium.launch()
    print("Administrador: Concluir serviço")
    a, ea = entrar(nav, "demo@meutecnico.app")
    ir(a, "/concluir/s-semana"); a.wait_for_selector("#form-concluir")
    ok(a.locator("[data-acao=abrir-custo]").inner_text().strip() == "Informar custo", "botão 'Informar custo'")
    ok(a.locator("[data-acao=abrir-custo]").count() == 1, "um botão só")
    ok(not a.locator("[data-custo-resumo]").is_visible(), "sem custo, sem linha de resumo")
    ok(a.locator("input[name=custo]").count() == 0, "nenhum campo de custo aberto na tela")
    a.click("[data-acao=abrir-custo]"); a.wait_for_selector("dialog")
    adicionar(a, "material", "abc")
    ok("Informe o valor" in a.inner_text("dialog"), "valor inválido é recusado na janela")
    a.fill("dialog #custo-valor", "10"); a.click("dialog [data-form-custo] [type=submit]"); a.wait_for_timeout(200)
    ok(re.search(r"Custo total\s+R\$\s*10,00", a.inner_text("dialog")) is not None and "Lucro" in a.inner_text("dialog"), "lista mostra Custo total e Lucro para o administrador")
    a.click("dialog [data-acao=salvar]"); a.wait_for_timeout(300)
    ok(a.locator("[data-custo-resumo]").is_visible() and re.search(r"Custo: R\$\s*10,00 · Lucro R\$\s*[\d.]+,\d\d", texto(a)) is not None, "linha 'Custo · Lucro' aparece depois de salvar")
    aparelho(a)
    a.click("#form-concluir [type=submit]"); a.wait_for_timeout(1200)
    ok(a.locator("dialog", has_text="Guardar como custo padrão").count() == 1, "pergunta se guarda como custo padrão (Material)")
    a.locator("dialog [data-resposta=sim]").click(); a.wait_for_timeout(900)
    if a.locator("dialog", has_text="pendente").count():
        a.locator("dialog [data-resposta=nao]").click(); a.wait_for_timeout(800)

    print("Administrador: Financeiro")
    ir(a, "/financeiro"); a.wait_for_selector(".painel-numeros"); a.wait_for_timeout(800)
    ok(a.locator("[data-custo]").count() == 1 and a.locator("[data-lucro]").count() == 1, "Financeiro mostra Custo e Lucro")
    ok(re.search(r"Custo \(\d+ de \d+ serviços\)\s+R\$\s*10,00", texto(a)) is not None, "custo do período = R$ 10,00")
    ok(a.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Financeiro sem rolagem horizontal")

    print("Administrador: custo padrão em Editar serviço")
    ir(a, "/tipos-servico/area/Ar%20condicionado")
    a.locator("[data-servico]", has_text="Manutenção preventiva").first.locator("[data-acao=menu-servico]").click(); a.wait_for_timeout(400)
    a.locator("dialog .janela__opcao", has_text="Editar").click(); a.wait_for_selector("#form-tipo"); a.wait_for_timeout(500)
    ok(a.locator("input[name=custoPadrao]").input_value() == "10,00", "custo padrão guardado aparece no Editar serviço (10,00)")
    a.fill("input[name=custoPadrao]", "xx"); a.click("#form-tipo [type=submit]"); a.wait_for_timeout(500)
    ok("#/tipos-servico/" in a.url and a.locator("#form-tipo").count() == 1 and "Valor inválido" in texto(a), "custo padrão inválido é bloqueado")
    a.fill("input[name=custoPadrao]", "25"); a.click("#form-tipo [type=submit]"); a.wait_for_timeout(1200)
    ir(a, "/concluir/s-hoje-1"); a.wait_for_selector("#form-concluir")
    ok(not a.locator("[data-custo-resumo]").is_visible(), "tipo sem custo padrão abre sem custo")
    a.close()

    print("Técnico")
    tec, et = entrar(nav, "tecnico@meutecnico.app")
    ir(tec, "/concluir/s-hoje-1"); tec.wait_for_selector("#form-concluir")
    ok(tec.locator("[data-acao=abrir-custo]").count() == 1, "técnico também tem o botão")
    tec.click("[data-acao=abrir-custo]"); tec.wait_for_selector("dialog")
    adicionar(tec, "combustivel", "30")
    j = tec.inner_text("dialog")
    ok("Custo total" in j and "Lucro" not in j and "Valor do serviço" not in j, "técnico vê o custo total, sem lucro nem valor do serviço")
    tec.click("dialog [data-acao=salvar]"); tec.wait_for_timeout(300)
    ok("Custo: R$" in texto(tec) and "Lucro" not in texto(tec), "técnico vê só 'Custo: R$ 30,00' na tela")
    aparelho(tec)
    tec.click("#form-concluir [type=submit]"); tec.wait_for_timeout(1500)
    ok("Guardar como custo padrão" not in texto(tec), "técnico não recebe a pergunta de custo padrão")
    ok(not et and not ea, f"sem erros de JavaScript ({et + ea})")
    tec.close()
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
