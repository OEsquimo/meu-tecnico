"""
PACOTE 113 (demonstração): botões do robô só da tela atual, Tutorial desta página e Outras dúvidas.
"""
import sys
from playwright.sync_api import sync_playwright

exec(open("testes/telas/pacote107.py").read().split("with sync_playwright")[0])

def chips(a):
    return [c.inner_text() for c in a.locator(".robo-janela__sugestoes .robo-chip").all()]

def abrir(a):
    if a.locator("#robo-janela").is_hidden():
        a.click("#robo-botao"); a.wait_for_timeout(300)

def tocar(a, texto):
    abrir(a)
    a.locator(".robo-janela__sugestoes .robo-chip, .robo-msg [data-pergunta]", has_text=texto).first.click(); a.wait_for_timeout(700)
    return a.locator(".robo-msg--bot").last

with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    a.evaluate("location.hash='#/financeiro'"); a.wait_for_timeout(2500)
    abrir(a)

    print("Financeiro: só botões do financeiro")
    c = chips(a)
    ok(c[0] == "Tutorial desta página" and c[-1] == "Outras dúvidas", "Tutorial primeiro e Outras dúvidas por último")
    ok(not any("cliente" in x.lower() or "agend" in x.lower() for x in c), f"nenhum botão de outra tela: {c}")
    ok(any("lucro" in x.lower() or "recebido" in x.lower() for x in c), "há perguntas do financeiro")
    m = tocar(a, "Lucro")
    ok("lucro" in m.inner_text().lower(), "pergunta de sugestão responde sobre a própria tela")

    print("Tutorial desta página")
    m = tocar(a, "Tutorial desta página")
    ok("Passo 1 de" in m.inner_text(), "mostra o tutorial (desde o Pacote 114, guiado passo a passo)")
    tocar(a, "Sair do tutorial")

    print("Outras dúvidas")
    m = tocar(a, "Outras dúvidas")
    ok(m.locator("[data-pergunta]").count() >= 3, "lista assuntos")
    m.locator("[data-pergunta]", has_text="Clientes").first.click(); a.wait_for_timeout(700)
    m = a.locator(".robo-msg--bot").last
    ok(m.locator("[data-pergunta]").count() >= 2, "assunto mostra suas perguntas")
    m.locator("[data-pergunta]").first.click(); a.wait_for_timeout(800)
    ok(a.locator(".robo-msg--bot").last.inner_text().strip() != "", "clicar numa pergunta do assunto responde")

    print("Outras telas")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(2000)
    c = chips(a)
    ok(not any("lucro" in x.lower() for x in c), f"agenda sem botões do financeiro: {c}")

    b, eb = entrar(nav, "tecnico@meutecnico.app")
    b.evaluate("location.hash='#/agenda'"); b.wait_for_timeout(2000)
    abrir(b)
    cb = chips(b)
    ok(cb[0] == "Tutorial desta página" and not any("lucro" in x.lower() for x in cb), f"técnico: botões do perfil: {cb}")
    ok(not ea and not eb, f"sem erros de script: {ea} {eb}")
    nav.close()
print("\nFALHAS:", falhas) if falhas else print("\nTUDO OK")
sys.exit(1 if falhas else 0)
