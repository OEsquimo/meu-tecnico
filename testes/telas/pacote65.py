"""
PACOTE 65 (modo demonstração): ar condicionado com lista completa de serviços (como os outros equipamentos) e 'Dificuldade de acesso'.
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


def escolher(a, valor):
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    a.locator(f"dialog[open] .lista-opcoes__item[data-valor='{valor}']").click(); a.wait_for_timeout(400)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")
    # prestador de ar condicionado: marca só Limpeza (não precisa marcar os outros serviços da lista)
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Esquimó Refrigeração"); a.fill("input[name=whatsapp]", "19999990000"); escolher_local(a, "Campinas")
    a.locator("label.chip:has-text('Limpeza')").first.click(); a.locator("label.chip:has-text('Residencial')").first.click()
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)

    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/planos")
    if a.locator("button:has-text('Criar planos e regras padrão')").count():
        a.click("button:has-text('Criar planos e regras padrão')"); a.wait_for_timeout(1500)
    a.wait_for_selector("#form-regras")
    a.fill("#form-regras input[name=minutosReserva]", "15"); a.fill("#form-regras input[name=chavePix]", "pix@meutecnico.app")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(1200)

    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    ok("prestador faz este equipamento" in a.inner_text("#form-op"), "contagem aparece logo ao escolher o equipamento (como nos outros)")
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    itens = [x.strip() for x in a.locator("dialog[open] .lista-opcoes__item:not(.lista-opcoes__item--extra)").all_inner_texts()]
    ok(len(itens) == 17 and itens[0] == "Instalação" and itens[-1] == "Outros" and "Carga de gás (recarga)" in itens, f"lista completa de ar condicionado, 'Outros' no fim ({len(itens)} itens)")
    ok(a.locator("dialog[open] .lista-opcoes__item--extra").count() == 0 and "Outro serviço (digitar)" not in a.inner_text("dialog[open]"), "sem 'digitar' (igual à geladeira)")
    a.keyboard.press("Escape"); a.wait_for_timeout(300)
    escolher(a, "Carga de gás (recarga)"); escolher(a, "Troca de capacitor")
    ok(a.locator("[data-servicos-escolhidos] button").count() == 2, "dois serviços escolhidos")
    ok("prestador faz este equipamento" in a.inner_text("#form-op"), "o prestador que só marcou Limpeza recebe também Carga de gás")
    ok("Dificuldade de acesso ao equipamento (opcional)" in a.inner_text("#form-op") and a.locator("[data-ajuda-acesso]").count() == 0, "título novo e sem explicações")
    ok([x.strip() for x in a.locator("input[name=acesso] + .chip__texto").all_inner_texts()] == ["Fácil", "Médio", "Difícil"], "Fácil, Médio, Difícil")
    a.locator("label.chip:has-text('Médio')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    a.click("#form-op [type=submit]"); a.wait_for_selector("input[name=clienteNome]")
    a.fill("input[name=clienteNome]", "Maria Cliente"); a.fill("input[name=clienteWhatsapp]", "19988887777")
    escolher_local(a, "Campinas"); a.fill("input[name=bairro]", "Centro")
    a.fill("input[name=rua]", "Rua das Flores"); a.fill("input[name=numero]", "10")
    a.locator("input[name=consentimento]").check(force=True)
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(300)
    a.fill("input[name=valor]", "40"); a.locator("input[name=dest]").first.check()
    destino = a.inner_text("#form-dest")
    ok("Ar condicionado · Carga de gás (recarga) + Troca de capacitor" in destino, "título: equipamento · serviços")
    ok("Dificuldade de acesso: Médio" in destino and destino.index("🧊 Ar condicionado · ") < destino.index("Dificuldade de acesso"), "1ª mensagem: equipamento antes do serviço e dificuldade de acesso")
    a.click("#form-dest [type=submit]"); a.wait_for_timeout(1500)
    cod = a.url.split("/dono/oportunidades/")[1].split("?")[0]
    ok("Dificuldade de acesso" in texto(a) and "Médio" in texto(a), "detalhe do dono")
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod); a.wait_for_timeout(1200)
    t = texto(a)
    ok("Ar condicionado · Carga de gás (recarga)" in t and "Dificuldade de acesso" in t and "Rua das Flores" not in t, "prestador vê equipamento, serviços e dificuldade antes de pagar")
    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
