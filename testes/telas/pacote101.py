"""
PACOTE 101 (demonstração): situação da visita centralizada no topo (sem título visível) e "Editar" → "Mudar serviço".
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote101.py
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
    for sid, esperado in [("s-amanha", "Agendado"), ("s-c5", "Concluído")]:
        ir(a, f"/servico/{sid}", 1500)
        s = a.locator("[data-situacao-da-visita]")
        ok(s.count() == 1 and s.inner_text().strip() == esperado, f"{sid}: situação '{esperado}' no topo")
        h1 = a.locator("#titulo-da-tela")
        ok(h1.count() == 1 and h1.bounding_box()["width"] <= 2 and h1.inner_text() == "Agendamento", "título 'Agendamento' só para leitor de tela (invisível)")
        b = s.bounding_box(); largura = a.evaluate("window.innerWidth")
        ok(abs((b["x"] + b["width"] / 2) - largura / 2) <= 12, f"situação no centro da tela (centro {round(b['x'] + b['width'] / 2)} de {largura})")
        ok(a.evaluate("parseFloat(getComputedStyle(document.querySelector('[data-situacao-da-visita]')).fontSize)") > 14, "um pouco maior que o selo comum")
        ok(a.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "sem rolagem horizontal")
    print("Menu do serviço")
    ir(a, "/servico/s-amanha", 1500)
    a.click("[data-acao=menu-linha]"); a.wait_for_timeout(400)
    ops = [t.strip() for t in a.locator("dialog .janela__opcao").all_inner_texts()]
    ok(ops[0] == "Mudar serviço" and "Editar" not in ops, f"menu: 'Mudar serviço' no lugar de 'Editar' ({ops})")
    a.locator("dialog .janela__opcao", has_text="Mudar serviço").first.click(); a.wait_for_timeout(1500)
    ok(a.locator("dialog", has_text="Qual serviço?").count() == 1, "abre a lista 'Qual serviço?'")
    ok(not ea, f"sem erros de JavaScript ({ea})")
    a.close(); nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
