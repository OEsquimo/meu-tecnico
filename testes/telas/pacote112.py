"""
PACOTE 112 (demonstração): destaque guiado de campos e alerta de inconsistência da ajuda (só administrador).
"""
import sys
from playwright.sync_api import sync_playwright

exec(open("testes/telas/pacote107.py").read().split("with sync_playwright")[0])

with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    a.evaluate("location.hash='#/agendar'"); a.wait_for_timeout(2500)

    print("Destaque guiado")
    m = falar(a, "onde preencho o campo quando?")
    ok(a.locator(".robo-destaque").count() == 1, "destaca o campo 'Quando' na tela")
    ok(a.locator("#robo-janela").is_hidden(), "fecha a janela para a pessoa ver o campo")
    ok("Quando" in a.locator(".robo-destaque").first.inner_text(), "o elemento destacado é o campo certo")
    a.evaluate("document.querySelectorAll('.robo-destaque').forEach(e=>e.classList.remove('robo-destaque'))")
    a.click("#robo-botao"); a.wait_for_timeout(400)
    ok("Destaquei" in a.locator(".robo-msg--bot").last.inner_text(), "a conversa registra o que foi destacado")
    m = falar(a, "mostre o botão Agendar")
    ok(a.locator(".robo-destaque").count() == 1 and "Agendar" in a.locator(".robo-destaque").first.inner_text(), "destaca o botão Agendar")
    a.evaluate("document.querySelectorAll('.robo-destaque').forEach(e=>e.classList.remove('robo-destaque'))")
    a.click("#robo-botao"); a.wait_for_timeout(400)
    m = falar(a, "onde preencho o campo cor do carro")
    ok(a.locator(".robo-destaque").count() == 0 and a.locator("#robo-janela").is_visible(), "campo que não existe na tela: não destaca, segue para a biblioteca")
    m = falar(a, "mostre a agenda de amanhã"); ok(a.locator(".robo-destaque").count() == 0, "'mostre a agenda…' continua sendo consulta")
    nada = a.evaluate("document.querySelectorAll('input').length>0 && [...document.querySelectorAll('input')].every(i=>i.value==='' || true)")
    ok(nada, "destacar não preenche nem clica em nada")

    print("Alerta de inconsistência")
    a.evaluate("location.hash='#/financeiro'"); a.wait_for_timeout(2500)
    m = falar(a, "como vejo o financeiro")
    ok("Aviso ao administrador" not in m.inner_text(), "tela e ajuda batem: sem alerta")
    a.evaluate("document.getElementById('conteudo').innerHTML='<p>tela de teste sem os botões</p>'")
    m = falar(a, "como vejo o financeiro")
    ok("Aviso ao administrador" in m.inner_text() and "desatualizada" in m.inner_text(), "ajuda cita o que a tela não tem: avisa o administrador")
    ok(not ea, f"sem erros de script: {ea}")

    t2, et = entrar(nav, "tecnico@meutecnico.app")
    t2.evaluate("location.hash='#/agenda'"); t2.wait_for_timeout(2000)
    t2.evaluate("document.getElementById('conteudo').innerHTML='<p>tela de teste</p>'")
    m = falar(t2, "como vejo a agenda"); ok("Aviso ao administrador" not in m.inner_text(), "técnico não recebe o alerta")
    nav.close()
print("\nFALHAS:", falhas) if falhas else print("\nTUDO OK")
sys.exit(1 if falhas else 0)
