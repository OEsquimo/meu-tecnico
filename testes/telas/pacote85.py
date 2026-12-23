"""
PACOTE 85 (modo demonstração) — período Dia / Semana / Mês / Tudo em qualquer situação da lista de Serviços.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote85.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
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
    pag.evaluate("location.hash='#/servicos'"); pag.wait_for_selector(".filtro-servico"); pag.wait_for_timeout(1200)

    def modo_ativo():
        return pag.locator(".chip-periodo--ativo").get_attribute("data-modo")

    def titulo():
        return pag.inner_text("#periodo-titulo")

    def status_ativo():
        return pag.locator(".filtro-servico--ativo").get_attribute("data-valor")

    def cartoes():
        return pag.locator("#itens .cartao")

    chips = [c.strip() for c in pag.locator(".chip-periodo").all_inner_texts()]
    ok(chips == ["Dia", "Semana", "Mês", "Tudo"], f"4 opções de período: {chips}")
    ok(modo_ativo() == "tudo" and titulo() == "A partir de hoje", "Agendados abre em Tudo ('A partir de hoje')")
    ok(pag.locator("[data-acao=mes-anterior]").count() == 0, "Tudo não tem setas")
    n_tudo = cartoes().count()
    ok(n_tudo > 0, f"Agendados em Tudo tem cartões ({n_tudo})")

    # Semana
    pag.click(".chip-periodo[data-modo=semana]"); pag.wait_for_timeout(900)
    t = titulo()
    ok(modo_ativo() == "semana" and " a " in t, f"Semana mostra o intervalo: {t}")
    ok(pag.locator("[data-acao=mes-anterior]").count() == 1 and pag.locator("[data-acao=mes-seguinte]").count() == 1, "Semana tem setas")
    pag.click("[data-acao=mes-seguinte]"); pag.wait_for_timeout(900)
    t2 = titulo()
    ok(t2 != t, f"seta anda uma semana: {t} -> {t2}")
    pag.click("[data-acao=mes-anterior]"); pag.wait_for_timeout(900)
    ok(titulo() == t, "a outra seta volta")

    # Dia: calendário
    pag.click(".chip-periodo[data-modo=dia]"); pag.wait_for_timeout(900)
    ok(modo_ativo() == "dia" and "/" in titulo() and "," in titulo(), f"Dia mostra a data: {titulo()}")
    ok(pag.locator("input[data-data]").count() == 1, "Dia tem o calendário sobre a data")
    pag.fill("input[data-data]", "2031-05-20"); pag.wait_for_timeout(900)
    ok(titulo() == "Ter, 20/05/2031", f"escolher no calendário muda o dia: {titulo()}")
    ok(cartoes().count() == 0 and "neste período" in pag.inner_text("#corpo-servicos"), "dia sem serviços mostra mensagem do período")

    # O período continua ao trocar de situação
    pag.click(".filtro-servico[data-valor=concluido]"); pag.wait_for_timeout(1000)
    ok(status_ativo() == "concluido" and modo_ativo() == "dia" and titulo() == "Ter, 20/05/2031", "trocar de situação mantém o período escolhido")

    # Mês em Pendentes e A receber (que antes não tinham mês)
    for st in ("pendente", "a-receber"):
        pag.click(f".filtro-servico[data-valor={st}]"); pag.wait_for_timeout(1000)
        pag.click(".chip-periodo[data-modo=mes]"); pag.wait_for_timeout(900)
        ok(status_ativo() == st and modo_ativo() == "mes" and pag.locator("[data-acao=mes-anterior]").count() == 1, f"{st} aceita Mês com setas")
        ok("Algo deu errado" not in pag.inner_text("#conteudo"), f"{st} por Mês abre sem erro")

    # Tudo volta a mostrar tudo
    pag.click(".chip-periodo[data-modo=tudo]"); pag.wait_for_timeout(900)
    ok(modo_ativo() == "tudo" and titulo() == "Todos os períodos", "Pendentes/A receber em Tudo: 'Todos os períodos'")

    ok(erros == [], f"sem erros no console: {erros[:1]}")
    nav.close()

print("\nFALHAS:", len(falhas))
sys.exit(1 if falhas else 0)
