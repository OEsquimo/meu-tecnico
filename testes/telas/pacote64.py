"""
PACOTE 64 (modo demonstração): estado/cidade em listas e raio de atuação com mapa; fora do raio fica escondido.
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



def trocar(pag, email):
    pag.evaluate("import('/js/nucleo/sessao.js').then((m) => m.sairDaSessao())"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)


def ir(pag, h):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)


def texto(pag):
    return pag.inner_text("#conteudo").replace("\xa0", " ")


def largura_circulo(pag):
    return pag.evaluate("parseFloat(document.querySelector('[data-circulo]').style.width)")


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")

    # --- perfil do prestador: estado, cidade, raio e mapa ---
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    ok(a.locator("input[name=atende]").count() == 0, "sem o campo de texto 'atende'")
    ok(a.locator("#campo-estado").count() == 1 and a.locator("#campo-cidade").count() == 1, "Estado e Cidade são listas")
    ok(a.locator("input[name=raioKm]").get_attribute("min") == "5" and a.locator("input[name=raioKm]").get_attribute("max") == "100", "raio de 5 a 100 km")
    ok("Escolha a cidade para ver o raio no mapa" in a.inner_text("[data-mapa]"), "mapa vazio pede a cidade")
    ok("todo o Brasil" not in texto(a).lower(), "não existe 'atende todo o Brasil'")
    # cidade sem estado leva à lista de estados
    a.click("#campo-cidade"); a.wait_for_selector("dialog[open] [data-busca]")
    ok("Estado" in a.inner_text("dialog[open]"), "clicar na cidade sem estado abre a lista de estados")
    a.keyboard.press("Escape"); a.wait_for_timeout(300)
    # estado -> cidade
    a.click("#campo-estado"); a.wait_for_selector("dialog[open] [data-busca]")
    ok(a.locator("dialog[open] .lista-opcoes__item").count() == 27, "27 estados")
    a.fill("dialog[open] [data-busca]", "pernam"); a.wait_for_timeout(200)
    ok(a.locator("dialog[open] .lista-opcoes__item").count() == 1, "busca de estado sem acento/maiúscula")
    a.locator("dialog[open] .lista-opcoes__item").first.click(); a.wait_for_timeout(300)
    a.click("#campo-cidade"); a.wait_for_selector("dialog[open] [data-busca]")
    ok(a.locator("dialog[open] .lista-opcoes__item").count() > 150, "cidades de Pernambuco (185)")
    a.fill("dialog[open] [data-busca]", "sao lourenco"); a.wait_for_timeout(200)
    ok("São Lourenço da Mata" in a.inner_text("dialog[open]"), "busca de cidade sem acento")
    a.fill("dialog[open] [data-busca]", "Recife"); a.wait_for_timeout(200)
    a.locator("dialog[open] .lista-opcoes__item[data-valor='Recife']").click(); a.wait_for_timeout(400)
    ok(a.locator("[data-circulo]").count() == 1, "cidade escolhida: círculo no mapa")
    l30 = largura_circulo(a)
    a.locator("input[name=raioKm]").fill("60"); a.wait_for_timeout(300)
    ok("60 km" in a.inner_text("[data-raio-texto]"), "texto do raio acompanha o controle")
    ok(0 < largura_circulo(a) <= 192, "círculo sempre cabe no quadro (o mapa se aproxima ou afasta sozinho)")
    a.locator("input[name=raioKm]").fill("5"); a.wait_for_timeout(300)
    ok(largura_circulo(a) > 0, "raio mínimo ainda desenha")
    # trocar de estado limpa a cidade
    escolher_local(a, "Campinas")
    ok("Campinas" in a.inner_text("#campo-cidade"), "trocar o estado deixa escolher outra cidade")
    a.locator("input[name=raioKm]").fill("30"); a.wait_for_timeout(200)
    a.fill("input[name=nome]", "Esquimó Refrigeração"); a.fill("input[name=whatsapp]", "19999990000")
    a.locator("label.chip:has-text('Limpeza')").first.click(); a.locator("label.chip:has-text('Residencial')").first.click()
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    ok("Campinas/SP" in t and "raio 30 km" in t, "perfil mostra Campinas/SP e raio 30 km")

    # --- oportunidade: estado e cidade em listas ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    a.locator("button:has-text('Ar condicionado'), label:has-text('Ar condicionado')").first.click()
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    a.locator("dialog[open] .lista-opcoes__item[data-valor='Limpeza de ar condicionado']").click(); a.wait_for_timeout(400)
    a.click("#form-op [type=submit]"); a.wait_for_selector("input[name=clienteNome]")
    ok(a.locator("input[name=cidade][type=text]").count() == 0 and a.locator("#campo-cidade").count() == 1, "passo 2: cidade é lista (sem texto livre)")
    ok(a.locator("input[name=raioKm]").count() == 0, "passo 2: sem raio")
    a.fill("input[name=clienteNome]", "Maria Cliente"); a.fill("input[name=clienteWhatsapp]", "19988887777")
    escolher_local(a, "Sorocaba"); a.fill("input[name=bairro]", "Centro")
    a.fill("input[name=rua]", "Rua das Flores"); a.fill("input[name=numero]", "10")
    a.locator("input[name=consentimento]").check(force=True)
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(400)
    ok(a.locator("input[name=dest]").count() == 0 and "Ninguém atende esta cidade" in texto(a), "Sorocaba (~80 km) fora do raio de 30 km: escondido")
    a.click("button:has-text('Voltar e editar')"); a.wait_for_selector("input[name=clienteNome]"); a.wait_for_timeout(300)
    escolher_local(a, "Campinas")
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(400)
    ok(a.locator("input[name=dest]").count() == 1 and "km da cidade do cliente" in texto(a), "Campinas: aparece, com a distância")
    ok("Campinas/SP — Centro" in a.inner_text("#form-dest"), "local mostra Cidade/UF — bairro")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
