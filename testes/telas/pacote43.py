"""
PACOTE 43 (modo demonstração): Superaquecimento/sub-resfriamento e Conversor de unidades (administrador e técnico).
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote43.py
"""
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(pag, email):
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)


def escolher(pag, nome, valor):
    pag.locator(f"input[name={nome}][value='{valor}']").evaluate("e => e.closest('label').click()")


with sync_playwright() as p:
    nav = p.chromium.launch()
    erros = []
    for email, quem in (("demo@meutecnico.app", "administrador"), ("tecnico@meutecnico.app", "técnico")):
        c = nav.new_context(viewport={"width": 390, "height": 844})
        pag = c.new_page(); pag.add_init_script(path='testes/telas/sem-aviso.js')
        pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
        pag.on("pageerror", lambda e: erros.append(str(e)))
        entrar(pag, email)
        ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(900))
        txt = lambda: pag.inner_text("#conteudo")

        ir("/ferramentas")
        ok("Superaquecimento e sub-resfriamento" in txt() and "Conversor de unidades" in txt() and "Calculadora de BTUs" in txt(), f"{quem}: Ferramentas lista as 3 calculadoras")
        if quem == "técnico":
            ok("Enviar horários ao cliente" not in txt(), "técnico não vê o envio de horários")

        # --- Superaquecimento ---
        ir("/ferramentas/superaquecimento")
        ok(pag.locator("#sh-calcular").is_disabled(), f"{quem}: Calcular começa desligado")
        ok(pag.locator("input[name=unidade][value=psi]").is_checked(), "psi vem marcado")
        escolher(pag, "gas", "R-410A")
        pag.fill("input[name=pressao]", "118,8"); pag.fill("input[name=temperatura]", "10")
        escolher(pag, "dispositivo", "valvula")
        pag.wait_for_timeout(200)
        ok(not pag.locator("#sh-calcular").is_disabled(), "com tudo preenchido, Calcular liga")
        pag.click("#sh-calcular"); pag.wait_for_timeout(500)
        ok("5,6 K" in pag.inner_text("#sh-valor") and "Dentro da faixa" in pag.inner_text("#sh-nivel"), "resultado 5,6 K dentro da faixa")
        ok(pag.evaluate("window.scrollY") == 0, "resultado abre no topo")
        ok(pag.locator(".sh__marca").count() == 1, "barra com marcador")
        ok(pag.evaluate("document.querySelector('.sh__marca').style.left") not in ("", None), "marcador posicionado")
        pag.click("[data-acao=como]"); pag.wait_for_timeout(400)
        ok("temperatura de saturação do vapor" in pag.inner_text("#sh-como"), "Como calculamos abre")
        pag.click("[data-acao=voltar-resultado]"); pag.wait_for_timeout(300)
        pag.click("[data-acao=refazer]"); pag.wait_for_timeout(300)

        # fora da faixa (laranja/vermelho) e bloqueios
        escolher(pag, "gas", "R-410A")
        pag.fill("input[name=pressao]", "350"); pag.fill("input[name=temperatura]", "35"); pag.wait_for_timeout(200)
        ok(pag.locator("#sh-calcular").is_disabled() and "linha de líquido" in pag.inner_text("form"), "pressão de alta em modo sucção bloqueia")
        escolher(pag, "modo", "sc"); pag.wait_for_timeout(200)
        ok(not pag.locator("#sh-calcular").is_disabled(), "modo sub-resfriamento aceita a mesma pressão")
        ok(pag.locator("#sh-dispositivo").is_hidden(), "dispositivo some no sub-resfriamento")
        pag.fill("input[name=temperatura]", "45"); pag.wait_for_timeout(200)
        ok(pag.locator("#sh-calcular").is_disabled() and "negativo" in pag.inner_text("#sh-geral"), "sub-resfriamento negativo bloqueia")
        pag.fill("input[name=pressao]", "900"); pag.wait_for_timeout(200)
        ok("Fora do que a tabela" in pag.inner_text("form"), "pressão fora da tabela mostra a faixa")
        escolher(pag, "gas", "R-290"); pag.wait_for_timeout(200)
        ok(pag.locator("#sh-flamavel").is_visible(), "R-290 mostra aviso de gás inflamável")
        # valor estranho (>25 K) pede conferência
        escolher(pag, "modo", "sh"); escolher(pag, "gas", "R-410A"); escolher(pag, "dispositivo", "valvula")
        pag.fill("input[name=pressao]", "118,8"); pag.fill("input[name=temperatura]", "40"); pag.wait_for_timeout(200)
        ok(pag.locator("#sh-confirmar").is_visible() and pag.locator("#sh-calcular").is_disabled(), ">25 K pede 'Conferi as leituras'")
        pag.check("#sh-confirmar input"); pag.wait_for_timeout(200)
        pag.click("#sh-calcular"); pag.wait_for_timeout(500)
        ok("Fora da faixa" in pag.inner_text("#sh-nivel") and "conferidas" in pag.inner_text("#sh-conferido"), "resultado fora da faixa registra a conferência")
        ok("wa.me" in (pag.get_attribute("#sh-enviar", "href") or ""), "botão de WhatsApp presente")

        # --- Conversor ---
        ir("/ferramentas/conversor")
        pag.fill("input[name=valor]", "100"); pag.wait_for_timeout(300)
        t = pag.inner_text("#conv-resultados")
        ok("bar" in t and "6,89" in t, "100 psi → 6,89 bar na hora, sem botão")
        pag.click("[data-aba=temperatura]"); pag.wait_for_timeout(300)
        pag.fill("input[name=valor]", "100"); pag.wait_for_timeout(300)
        ok("212,0" in pag.inner_text("#conv-resultados"), "100 °C → 212,0 °F")
        pag.fill("input[name=valor]", "-300"); pag.wait_for_timeout(300)
        ok("zero absoluto" in pag.inner_text("#conv-erro"), "abaixo do zero absoluto avisa")
        pag.click("[data-aba=capacidade]"); pag.wait_for_timeout(300)
        pag.fill("input[name=valor]", "12000"); pag.wait_for_timeout(300)
        ok("3,52" in pag.inner_text("#conv-resultados") and "1,00" in pag.inner_text("#conv-resultados"), "12.000 BTU/h → 3,52 kW e 1,00 TR")
        c.close()
    ok(not [e for e in erros if "favicon" not in e], f"sem erros no console {erros[:2]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.")
for f in falhas:
    print(" -", f)
raise SystemExit(1 if falhas else 0)
