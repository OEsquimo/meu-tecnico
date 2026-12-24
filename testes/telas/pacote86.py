"""
PACOTE 86 (modo demonstração) — Ajuda técnico (marca obrigatória, modelo opcional) e BTU sem "Paredes externas".
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote86.py
"""
import sys, os
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []
erros = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


with sync_playwright() as p:
    nav = p.chromium.launch()
    pag = nav.new_page(viewport={"width": 390, "height": 844})
    pag.add_init_script(path='testes/telas/sem-aviso.js')
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    pag.evaluate("location.hash='#/ferramentas'"); pag.wait_for_selector(".ferramenta"); pag.wait_for_timeout(500)
    ok("Ajuda técnico" in pag.inner_text("#conteudo"), "Ferramentas lista o Ajuda técnico")
    pag.click("a[href='#/ferramentas/ajuda']"); pag.wait_for_selector("#form-ajuda")
    ok(pag.locator("select[name=marca] option").count() >= 8, "a marca é uma lista com as marcas")
    # marca é obrigatória
    pag.click("#form-ajuda [type=submit]"); pag.wait_for_timeout(300)
    ok(pag.locator("#ajuda-erro").is_visible(), "sem marca: pede a marca e não avança")
    # só a marca
    pag.select_option("select[name=marca]", "tcl"); pag.click("#form-ajuda [type=submit]"); pag.wait_for_timeout(400)
    t = pag.inner_text("#conteudo")
    ok("E6" in t and "5 kΩ" in t and "pág. 33" in t, "TCL: códigos, sensor de 5 kΩ e a página da fonte")
    ok("Confirmado" in t, "dados com selo Confirmado")
    # busca por código
    pag.fill("#campo-codigo", "EF"); pag.click("#form-codigo [type=submit]"); pag.wait_for_timeout(300)
    ok("ventilador externo" in pag.inner_text("#conteudo").lower(), "busca EF acha o motor do ventilador externo")
    pag.click("[data-acao=limpar]"); pag.wait_for_timeout(200)
    pag.click("[data-acao=voltar]"); pag.wait_for_selector("#form-ajuda")
    # modelo desconhecido
    pag.select_option("select[name=marca]", "tcl"); pag.fill("#campo-modelo", "T-Pro 9999"); pag.click("#form-ajuda [type=submit]"); pag.wait_for_timeout(400)
    t = pag.inner_text("#conteudo")
    ok("Informação técnica não confirmada para este modelo" in t, "modelo desconhecido: avisa que não está confirmado")
    ok("Aproximado" in t and "Confirmado" not in t, "dados de outra linha aparecem como Aproximado, nunca Confirmado")
    pag.click("[data-acao=voltar]"); pag.wait_for_selector("#form-ajuda")
    # modelo conhecido
    pag.select_option("select[name=marca]", "tcl"); pag.fill("#campo-modelo", "xa81i"); pag.click("#form-ajuda [type=submit]"); pag.wait_for_timeout(400)
    ok("Modelo reconhecido" in pag.inner_text("#conteudo"), "modelo conhecido é reconhecido")
    pag.click("[data-acao=voltar]"); pag.wait_for_selector("#form-ajuda")
    # marca sem manual técnico
    pag.select_option("select[name=marca]", "samsung"); pag.fill("#campo-modelo", ""); pag.click("#form-ajuda [type=submit]"); pag.wait_for_timeout(400)
    ok("Informação técnica não confirmada" in pag.inner_text("#conteudo") and pag.locator("#form-codigo").count() == 0, "Samsung: sem manual técnico, não inventa dado")
    pag.click("[data-acao=voltar]"); pag.wait_for_selector("#form-ajuda")
    # guia BLDC
    pag.click("[data-guia=bldc]"); pag.wait_for_timeout(300)
    ok("Segurança" in pag.inner_text("#conteudo"), "guia mostra o aviso de segurança")
    ok(pag.locator("[data-acao=tipo]").count() == 3, "BLDC: 3 tipos para escolher")
    pag.click("[data-tipo=a]"); pag.wait_for_timeout(300)
    ok(pag.locator("svg.ajuda__svg").count() == 1, "tipo 5 fios mostra o desenho")
    t = pag.inner_text("#conteudo")
    for r in ("O que testar", "Instrumento e escala", "Resultado esperado", "O que significa"):
        ok(r.lower() in t.lower(), f"bloco '{r}'")
    pag.click("[data-tipo=b]"); pag.wait_for_timeout(300)
    ok("U-V" in pag.inner_text("#conteudo"), "tipo 3 fios: U-V, U-W, V-W")
    pag.screenshot(path="/tmp/claude-0/work/p86-bldc.png")
    # BTU sem paredes
    pag.evaluate("location.hash='#/ferramentas/btu'"); pag.wait_for_selector("[data-campo=janelas]"); pag.wait_for_timeout(300)
    ok(pag.locator("[data-campo=paredes]").count() == 0 and "Paredes externas" not in pag.inner_text("#conteudo"), "BTU: sem 'Paredes externas'")
    nav.close()

ok(not erros, "sem erros de JavaScript " + str(erros))
print("\nFALHAS:", len(falhas))
sys.exit(1 if falhas else 0)
