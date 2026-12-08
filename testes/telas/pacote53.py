"""
PACOTE 53 (modo demonstração): conta que é administrador E dono do aplicativo chega ao painel do dono por
Administrativa -> "Painel do dono" e volta pelo item "Meu app" do menu do dono. Quem é só dono não vê "Meu app".
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote53.py
"""
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def trocar(pag, email):
    pag.evaluate("import('/js/nucleo/sessao.js').then((m) => m.sairDaSessao())"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)


def ir(pag, h):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a = nav.new_page(viewport={"width": 390, "height": 844})
    a.add_init_script(path='testes/telas/sem-aviso.js')
    erros = []
    a.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    a.on("pageerror", lambda e: erros.append(str(e)))
    a.goto(BASE + "#/entrar"); a.wait_for_selector("#form-entrar")
    a.fill("input[name=email]", "demo@meutecnico.app"); a.fill("input[name=senha]", "demo123")
    a.click("#form-entrar [type=submit]"); a.wait_for_selector(".menu-topo__item"); a.wait_for_timeout(1200)

    # administrador comum: sem a linha
    ir(a, "/administrativa")
    ok("Painel do dono" not in a.inner_text("#conteudo"), "administrador comum não vê 'Painel do dono' em Administrativa")

    # a mesma conta passa a ser dono do app também (como no app real, documento donosApp/{uid})
    a.evaluate("""async () => {
      const b = await import('/js/nucleo/banco.js'); const d = await import('/js/nucleo/demonstracao.js'); const s = await import('/js/nucleo/sessao.js');
      await b.gravar([b.operacao.criar(`donosApp/${d.CONTAS_DEMO.admin.uid}`, { criadoEm: b.AGORA })]);
      await s.recarregarSessao();
    }""")
    a.wait_for_timeout(1500)
    ir(a, "/administrativa")
    ok(a.locator("a:has-text('Painel do dono')").count() == 1, "administrador que também é dono vê a linha 'Painel do dono'")
    ok(a.locator(".menu-topo__item:has-text('Meu app')").count() == 0, "menu do administrador não ganhou item extra")
    a.click("a:has-text('Painel do dono')"); a.wait_for_timeout(1500)
    ok("#/dono" in a.url and a.locator(".menu-topo__item:has-text('Prestadores')").count() == 1, "abre o painel do dono")
    ok(a.locator(".menu-topo__item:has-text('Meu app')").count() == 1, "menu do dono tem 'Meu app' para voltar")
    a.click(".menu-topo__item:has-text('Meu app')"); a.wait_for_timeout(1500)
    ok(a.url.rstrip("/").endswith("#") or a.url.endswith("#/") or a.url.endswith("/?demo=1") or "dono" not in a.url, "'Meu app' volta ao Início do administrador")
    ok(a.locator(".atalho:has-text('Agenda')").count() >= 1, "Início do administrador aparece")

    # só dono (sem empresa): sem 'Meu app'
    trocar(a, "dono@meutecnico.app")
    ok(a.locator(".menu-topo__item:has-text('Meu app')").count() == 0 and a.locator(".menu-topo__item:has-text('Prestadores')").count() == 1, "quem é só dono não vê 'Meu app'")
    ok(not erros, f"sem erros de console ({erros[:2]})")
    nav.close()

print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
