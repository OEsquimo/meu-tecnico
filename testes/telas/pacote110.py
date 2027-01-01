"""
PACOTE 110 (demonstração): TÉCNICO BOT acha o serviço e ABRE a tela Concluir / o serviço (a pessoa confirma lá).
"""
import sys
from playwright.sync_api import sync_playwright

exec(open("testes/telas/pacote107.py").read().split("with sync_playwright")[0])

with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(2000)

    print("Administrador: concluir")
    m = falar(a, "concluir o serviço da Ana")
    ok("Ana Lima" in m.inner_text() and "Nada foi concluído ainda" in m.inner_text(), "acha o serviço da Ana e avisa que nada foi concluído")
    ok(m.locator("[data-abrir]").count() == 1 and "Abrir Concluir serviço" in m.inner_text(), "mostra o botão 'Abrir Concluir serviço'")
    m.locator("[data-abrir]").click(); a.wait_for_timeout(2500)
    ok(a.evaluate("location.hash").startswith("#/concluir/"), "o botão abre a tela Concluir")
    ok("Ana Lima" in a.inner_text("body"), "é o serviço certo (Ana Lima)")
    ok(a.locator("button[type=submit]:has-text('Concluir serviço')").count() == 1, "nada foi concluído: o botão Concluir serviço está na tela")

    print("Na tela do serviço: 'concluir este serviço'")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(1500)
    m = falar(a, "iniciar o serviço da Maria")
    ok("Maria Souza" in m.inner_text() and "Abrir o serviço" in m.inner_text() and "Nada foi iniciado" in m.inner_text(), "iniciar: acha o serviço da Maria e abre o serviço")
    m.locator("[data-abrir]").click(); a.wait_for_timeout(2500)
    ok(a.evaluate("location.hash").startswith("#/servico/"), "abriu o serviço")
    m = falar(a, "concluir este serviço")
    ok("Maria Souza" in m.inner_text() and m.locator("[data-abrir]").count() == 1, "'este serviço' usa o serviço aberto na tela")
    m = falar(a, "concluir o serviço da Carla Inexistente")
    ok("Não encontrei serviço agendado" in m.inner_text(), "cliente que não existe: avisa, não adivinha")

    print("Não atrapalha")
    m = falar(a, "como concluir um serviço?")
    ok("Abrir Concluir serviço" not in m.inner_text() and "Não encontrei serviço agendado" not in m.inner_text(), "'como concluir…' continua na biblioteca")
    m = falar(a, "quais os agendamentos de hoje"); ok("Maria Souza" in m.inner_text(), "consultas continuam funcionando")
    ok(not ea, f"sem erros de script: {ea}")

    print("Técnico: só os próprios serviços")
    t, et = entrar(nav, "tecnico@meutecnico.app")
    t.evaluate("location.hash='#/agenda'"); t.wait_for_timeout(2000)
    m = falar(t, "concluir o serviço da Ana"); ok("Não encontrei serviço agendado" in m.inner_text() and "entre os seus" in m.inner_text(), "não acha serviço de outro técnico")
    m = falar(t, "concluir o serviço da Maria"); ok("Maria Souza" in m.inner_text() and m.locator("[data-abrir]").count() == 1, "acha o próprio serviço")
    m.locator("[data-abrir]").click(); t.wait_for_timeout(2500)
    ok(t.evaluate("location.hash").startswith("#/concluir/"), "técnico abre a tela Concluir do próprio serviço")
    nav.close()
print("\nFALHAS:", falhas) if falhas else print("\nTUDO OK")
sys.exit(1 if falhas else 0)
