"""
PACOTE 100 (demonstração): Editar do serviço abre direto a lista de serviços (escolher já salva), WhatsApp no cartão todo
quando é o único botão, cidade do Local em preto negrito, opções de janela alinhadas à esquerda.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote100.py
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


def aviso(a):
    a.wait_for_timeout(250)
    t = a.locator(".aviso-rapido--erro").last
    return t.inner_text() if t.count() else ""


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    ir(a, "/servico/s-semana", 1500)
    print("Cartão")
    bts = a.locator(".acoes-cartao--grade > *")
    ok(bts.count() == 1, f"um botão só (WhatsApp) — {bts.count()}")
    cartao = a.locator(".cartao").first.bounding_box(); bt = bts.first.bounding_box()
    ok(bt["width"] > cartao["width"] - 50, f"WhatsApp ocupa o cartão todo ({round(bt['width'])} de {round(cartao['width'])})")
    cor = a.evaluate("(() => { const c = (e) => getComputedStyle(e).color; return [c(document.querySelector('[data-acao=alternar-local]')), c(document.querySelector('.dados dd'))]; })()")
    ok(cor[0] == cor[1], f"cidade na mesma cor das demais linhas ({cor})")
    ok(a.evaluate("getComputedStyle(document.querySelector('[data-acao=alternar-local]')).textDecorationLine") == "none", "cidade sem sublinhado")
    print("Editar do serviço")
    a.click("[data-acao=menu-servico], [data-acao=menu-linha]"); a.wait_for_timeout(400)
    ops = [t.strip() for t in a.locator("dialog .janela__opcao").all_inner_texts()]
    ok("Mudar serviço" in ops, f"menu do serviço tem Mudar serviço ({ops})")
    a.locator("dialog .janela__opcao", has_text="Mudar serviço").first.click(); a.wait_for_timeout(1500)
    ok(a.locator("dialog", has_text="Qual serviço?").count() == 1, "Editar abre direto a lista 'Qual serviço?'")
    ok("✓" in a.locator("dialog .janela__opcao", has_text="Manutenção preventiva").first.inner_text(), "serviço atual vem marcado")
    alinhado = a.evaluate("[...document.querySelectorAll('dialog .janela__opcao')].every(b => getComputedStyle(b).textAlign === 'left' || getComputedStyle(b).textAlign === 'start')")
    ok(alinhado, "opções alinhadas à esquerda")
    a.locator("dialog button", has_text="Cancelar").click(); a.wait_for_timeout(1200)
    ok("/servico/s-semana" in a.url and "/editar" not in a.url, "Cancelar volta ao Agendamento sem mudar nada")
    a.click("[data-acao=menu-servico], [data-acao=menu-linha]"); a.wait_for_timeout(400)
    a.locator("dialog .janela__opcao", has_text="Mudar serviço").first.click(); a.wait_for_timeout(1500)
    a.locator("dialog .janela__opcao", has_text="Limpeza").first.click(); a.wait_for_timeout(2500)
    ok("/servico/s-semana" in a.url and "/editar" not in a.url, "escolher um serviço salva e volta ao Agendamento")
    corpo = a.inner_text("body")
    ok("Limpeza" in corpo and "Manutenção preventiva" not in corpo, "o serviço foi trocado")
    ok(a.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "sem rolagem horizontal")
    ok(not ea, f"sem erros de JavaScript ({ea})")
    a.close(); nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
