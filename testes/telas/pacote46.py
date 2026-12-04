"""
PACOTE 46 (modo demonstração): botão "Adicionar aparelhos e serviços" vira barra fixa no rodapé da página do agendamento
(só ali), sempre à vista ao rolar; mesma ação do botão de antes (sem botão duplicado).
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote46.py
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
    pag = nav.new_page(viewport={"width": 390, "height": 600}); pag.add_init_script(path='testes/telas/sem-aviso.js')
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(800)
    ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(900))

    ir("/agenda")
    ok(pag.locator(".barra-adicionar").count() == 0, "Agenda não tem a barra fixa")
    pag.locator("#conteudo a[href^='#/servico/']").first.click(); pag.wait_for_timeout(900)
    barra = pag.locator(".barra-adicionar")
    ok(barra.count() == 1, "página do agendamento tem a barra fixa")
    ok(pag.locator("[data-acao=adicionar-servico]:has-text('Adicionar aparelhos e serviços')").count() == 1, "um só botão Adicionar aparelhos e serviços (sem duplicar)")
    ok(pag.evaluate("getComputedStyle(document.querySelector('.barra-adicionar')).position") == "fixed", "barra é fixa")
    def na_base():
        r = pag.evaluate("(() => { const b = document.querySelector('.barra-adicionar').getBoundingClientRect(); return [b.bottom, innerHeight, b.width, innerWidth]; })()")
        return abs(r[0] - r[1]) < 2 and abs(r[2] - r[3]) < 2
    ok(na_base(), "barra de ponta a ponta colada no rodapé")
    pag.evaluate("window.scrollTo(0, document.body.scrollHeight)"); pag.wait_for_timeout(300)
    ok(na_base(), "continua à vista ao rolar para baixo")
    ultimo_fim = pag.evaluate("(() => { const s=[...document.querySelectorAll('#conteudo section')].pop(); return s ? s.getBoundingClientRect().bottom : 0; })()")
    topo_barra = pag.evaluate("document.querySelector('.barra-adicionar').getBoundingClientRect().top")
    ok(ultimo_fim <= topo_barra + 1, "último aparelho não fica escondido atrás da barra")
    pag.evaluate("window.scrollTo(0, 0)"); pag.wait_for_timeout(300)
    ok(na_base(), "continua à vista ao rolar para cima")
    pag.click("[data-acao=adicionar-servico]"); pag.wait_for_timeout(900)
    ok("/agendar" in pag.url or pag.locator("dialog").count() >= 1, "toque abre a mesma ação de antes")
    for h in ("/agenda", "/clientes", "/inicio"):
        ir(h); ok(pag.locator(".barra-adicionar").count() == 0, f"{h} sem a barra")
    ok(not erros, "sem erros no console: " + "; ".join(erros[:3]))
    nav.close()
print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
