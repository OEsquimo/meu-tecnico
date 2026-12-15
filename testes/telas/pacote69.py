"""
PACOTE 69 (modo demonstração): listas do painel do dono sem texto espremido (selo abaixo do texto),
cartão da oportunidade sem iniciais/seta e com o menu ⋮ dentro, detalhe com o nome do serviço uma vez só.
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote69.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from _local import escolher_local
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def escolher_servico(pag, texto):
    """Serviços pedidos: campo que abre a lista por cima (Pacotes 56 e 57)."""
    pag.click("#campo-servico"); pag.wait_for_selector("dialog[open] [data-busca]")
    pag.fill("dialog[open] [data-busca]", texto); pag.press("dialog[open] [data-busca]", "Enter"); pag.wait_for_timeout(300)


def criar_oportunidade(pag, servico, valor, nome, zap, cidade="Campinas", vagas=None):
    """Passos 1 a 3 da nova oportunidade (Pacote 57); marca o primeiro prestador da lista."""
    pag.evaluate("location.hash='#/dono/oportunidades/nova'"); pag.wait_for_selector("#form-op")
    escolher_servico(pag, servico)
    pag.click("#form-op [type=submit]"); pag.wait_for_selector("input[name=clienteNome]")
    pag.fill("input[name=clienteNome]", nome); pag.fill("input[name=clienteWhatsapp]", zap)
    escolher_local(pag, cidade); pag.fill("input[name=bairro]", "Centro")
    pag.fill("input[name=rua]", "Rua das Flores"); pag.fill("input[name=numero]", "10")
    pag.locator("input[name=consentimento]").check(force=True)
    pag.click("#form-op [type=submit]"); pag.wait_for_selector("#form-dest"); pag.wait_for_timeout(300)
    pag.fill("input[name=valor]", valor)
    if vagas: pag.select_option("select[name=vagas]", str(vagas))
    pag.locator("input[name=dest]").first.check()
    pag.click("#form-dest [type=submit]"); pag.wait_for_timeout(1500)


def entrar(nav, email):
    pag = nav.new_page(viewport={"width": 390, "height": 844})
    pag.add_init_script(path='testes/telas/sem-aviso.js')
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    return pag, erros


def trocar(pag, email):
    pag.evaluate("import('/js/nucleo/sessao.js').then((m) => m.sairDaSessao())"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)


def ir(pag, h):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)



with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Manutenção')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Campinas"); a.fill("input[name=whatsapp]", "19999990000")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    trocar(a, "dono@meutecnico.app")
    criar_oportunidade(a, "Manutenção", "5", "Wellington Ferreira de Melo", "21982350241")
    a.set_viewport_size({"width": 360, "height": 800})

    ir(a, "/dono/oportunidades"); a.wait_for_selector("[data-oportunidade]")
    cartao = a.locator("[data-oportunidade]").first
    ok(cartao.locator(".avatar").count() == 0, "cartão da oportunidade sem círculo de iniciais")
    ok(cartao.locator(".item-lista__seta, .icone-seta").count() == 0 and "›" not in cartao.inner_text(), "cartão da oportunidade sem seta")
    ok(cartao.locator(".item-lista__abaixo .selo").count() == 1, "selo de status fica abaixo do texto")
    ok(cartao.locator("[data-acao=menu]").count() == 1 and cartao.evaluate("(c) => c.classList.contains('cartao-com-menu') && c.querySelector('[data-acao=menu]').closest('.cartao-com-menu') === c"), "menu ⋮ está dentro do cartão")
    larg = cartao.locator(".item-lista__titulo").evaluate("(t) => t.getBoundingClientRect().width / t.closest('.item-lista').getBoundingClientRect().width")
    ok(larg > 0.7, f"título usa a maior parte da largura do cartão ({larg:.2f})")

    cartao.locator(".item-lista").click(); a.wait_for_selector(".dados")
    titulo = a.locator("header.cabecalho h1, .cabecalho__titulo").first.inner_text().strip()
    corpo_txt = a.locator("main, #app, body").first.inner_text()
    ok(corpo_txt.count(titulo) == 1, f"nome do serviço aparece uma vez só no detalhe ({corpo_txt.count(titulo)})")
    altura = a.locator("section.cartao .selo").first.evaluate("(s) => s.getBoundingClientRect().height")
    ok(altura < 32, f"selo de status numa linha só ({altura:.0f}px)")
    ok(a.locator("dl.dados--empilhados").count() >= 2, "dados do detalhe em linhas largas (rótulo em cima, valor na largura toda)")

    for h, nome in [("/dono/contas", "Contas"), ("/dono/prestadores", "Prestadores")]:
        ir(a, h); a.wait_for_timeout(900)
        itens = a.locator(".item-lista")
        if itens.count():
            ok(a.locator(".item-lista > .selo").count() == 0 and a.locator(".item-lista__abaixo .selo").count() > 0, f"{nome}: selo abaixo do texto, não ao lado")
    nav.close()

print("\nTudo certo." if not falhas else f"\n{len(falhas)} falha(s).")
sys.exit(1 if falhas else 0)
