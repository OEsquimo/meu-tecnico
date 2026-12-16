"""
PACOTE 70 (modo demonstração): "Marcar todos" vira "Desmarcar todos" na nova oportunidade e a tela da
oportunidade vista pelo prestador não repete o nome do serviço (selo numa linha, dados empilhados).
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote70.py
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


def texto(pag):
    return pag.inner_text("#conteudo").replace("\xa0", " ")


def novo_id(a):
    return a.url.split("/dono/oportunidades/")[1]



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
    ir(a, "/dono/prestadores"); a.click("a:has-text('Novo prestador')"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Gelo Norte"); a.fill("input[name=whatsapp]", "19988880000")
    a.locator("label.chip:has-text('Manutenção')").first.click(); a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Campinas")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1800)

    a.evaluate("location.hash='#/dono/oportunidades/nova'"); a.wait_for_selector("#form-op")
    escolher_servico(a, "Manutenção")
    a.click("#form-op [type=submit]"); a.wait_for_selector("input[name=clienteNome]")
    a.fill("input[name=clienteNome]", "Maria Cliente"); a.fill("input[name=clienteWhatsapp]", "19977776666")
    escolher_local(a, "Campinas"); a.fill("input[name=bairro]", "Centro")
    a.fill("input[name=rua]", "Rua das Flores"); a.fill("input[name=numero]", "10")
    a.locator("input[name=consentimento]").check(force=True)
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(400)

    caixas = a.locator("input[name=dest]"); n = caixas.count()
    botao = lambda: a.locator("#form-dest [data-acao=marcar-todos]").inner_text().strip()
    ok(n == 2, f"a lista tem 2 prestadores ({n})")
    ok(botao() == "Marcar todos", "nenhum marcado: botão 'Marcar todos'")
    a.click("#form-dest [data-acao=marcar-todos]"); a.wait_for_timeout(200)
    ok(all(caixas.nth(i).is_checked() for i in range(n)) and botao() == "Desmarcar todos", "depois de marcar todos o botão vira 'Desmarcar todos'")
    a.click("#form-dest [data-acao=marcar-todos]"); a.wait_for_timeout(200)
    ok(not any(caixas.nth(i).is_checked() for i in range(n)) and botao() == "Marcar todos", "'Desmarcar todos' desmarca todos e volta a 'Marcar todos'")
    caixas.nth(0).check(); a.wait_for_timeout(150)
    ok(botao() == "Marcar todos", "só um marcado: continua 'Marcar todos'")
    caixas.nth(1).check(); a.wait_for_timeout(150)
    ok(botao() == "Desmarcar todos", "marcar o último à mão muda para 'Desmarcar todos'")
    caixas.nth(1).uncheck(); a.wait_for_timeout(150)
    ok(botao() == "Marcar todos", "desmarcar um à mão volta para 'Marcar todos'")
    a.click("#form-dest [data-acao=marcar-todos]"); a.click("#form-dest [data-acao=voltar-ao-passo-2]"); a.wait_for_timeout(300)
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(300)
    ok(botao() == "Desmarcar todos" and all(a.locator("input[name=dest]").nth(i).is_checked() for i in range(n)), "voltar e avançar mantém todos marcados e o texto certo")
    a.fill("input[name=valor]", "5")
    a.click("#form-dest [type=submit]"); a.wait_for_timeout(1500)
    cod = novo_id(a)

    # --- o prestador (com login) vê a oportunidade ---
    trocar(a, "demo@meutecnico.app")
    a.set_viewport_size({"width": 360, "height": 800})
    ir(a, f"/o/{cod}"); a.wait_for_selector(".dados")
    titulo = a.locator("header.cabecalho h1, .cabecalho__titulo").first.inner_text().strip()
    ok(texto(a).count(titulo) == 1, f"prestador: nome do serviço aparece uma vez só ({texto(a).count(titulo)})")
    altura = a.locator("section.cartao .selo").first.evaluate("(s) => s.getBoundingClientRect().height")
    ok(altura < 32, f"prestador: selo de status numa linha só ({altura:.0f}px)")
    ok(a.locator("dl.dados--empilhados").count() >= 1, "prestador: dados com o rótulo em cima e o valor na largura toda")
    nav.close()

print("\nTudo certo." if not falhas else f"\n{len(falhas)} falha(s).")
sys.exit(1 if falhas else 0)
