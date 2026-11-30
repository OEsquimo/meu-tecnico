"""
PACOTE 41 (modo demonstração): calculadora de BTUs — o foco e a rolagem seguem o preenchimento.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote41btu.py
"""
import re
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    pag = ctx.new_page()
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)
    pag.evaluate("location.hash='#/ferramentas/btu'"); pag.wait_for_selector("#form-btu"); pag.wait_for_timeout(600)

    def ativo():
        return pag.evaluate("(document.activeElement && (document.activeElement.name || document.activeElement.id)) || ''")

    def pilula(campo, rotulo):
        pag.locator(f"[data-campo={campo}] label.chip").filter(has_text=re.compile(rf"^\s*{re.escape(rotulo)}\s*$")).click(); pag.wait_for_timeout(450)

    def digitar(campo, valor):
        pag.fill(f"#campo-{campo}", valor); pag.press(f"#campo-{campo}", "Enter"); pag.wait_for_timeout(450)

    ok(pag.locator("input[name=largura]").get_attribute("enterkeyhint") == "next", "campos de número mostram 'Próximo' no teclado")
    pilula("tipo", "Sala")
    ok(ativo() == "largura", f"depois do tipo, o foco vai para a Largura ({ativo()})")
    ok(pag.locator("[data-campo=largura].campo--proximo").count() == 1, "o próximo campo fica destacado")
    pag.fill("#campo-largura", "3")
    ok(ativo() == "largura", "digitando, o foco não pula sozinho")
    pag.press("#campo-largura", "Enter"); pag.wait_for_timeout(450)
    ok(ativo() == "comprimento", f"Enter na Largura leva ao Comprimento ({ativo()})")
    digitar("comprimento", "6")
    ok(ativo() == "peDireito", f"depois vai ao Pé-direito ({ativo()})")
    pag.fill("#campo-peDireito", "50"); pag.press("#campo-peDireito", "Enter"); pag.wait_for_timeout(450)
    ok(ativo() == "peDireito", "valor com erro: o foco não avança")
    digitar("peDireito", "2,8")
    ok(ativo() == "sol", f"depois vai ao Sol ({ativo()})")
    pilula("sol", "Tarde"); ok(ativo() == "acima", "Sol → O que fica acima")
    pilula("acima", "Laje exposta"); ok(ativo() == "janelas", "Acima → Janelas")
    pilula("janelas", "Pequenas"); ok(ativo() == "paredes", "Janelas → Paredes")
    pilula("paredes", "1"); ok(ativo() == "pessoas", f"Paredes → Pessoas ({ativo()})")
    digitar("pessoas", "3"); ok(ativo() == "aparelhos", "Pessoas → Aparelhos")
    digitar("aparelhos", "1")
    ok(ativo() in ("btu-calcular", "confirmou"), f"no fim, o foco chega ao Calcular ou à conferência ({ativo()})")
    # voltar e mudar uma resposta já dada: só avança para o que falta
    pilula("tipo", "Quarto")
    ok(ativo() in ("btu-calcular", "confirmou"), "mudar uma resposta já dada não manda de volta ao começo")
    # resultado abre no topo mesmo com a tela rolada
    pag.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    if pag.locator("#btu-confirmar:not([hidden])").count():
        pag.check("input[name=confirmou]")
    pag.click("#btu-calcular"); pag.wait_for_selector("#btu-total"); pag.wait_for_timeout(500)
    ok(pag.evaluate("window.scrollY") < 5, "o resultado abre no topo")
    ok(pag.locator("#btu-total").is_visible() and pag.locator("#btu-recomendado").is_visible(), "os dois números aparecem sem rolar")
    box = pag.locator("#btu-recomendado").bounding_box()
    ok(box is not None and box["y"] + box["height"] < 844, "o aparelho recomendado cabe na primeira tela")
    nav.close()

print("\n%d erros" % len(falhas))
raise SystemExit(1 if falhas else 0)
