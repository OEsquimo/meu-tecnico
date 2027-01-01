"""
PACOTE 109 (demonstração): TÉCNICO BOT agenda por conversa (uma pergunta por vez); no fim abre a tela Agendar preenchida.
"""
import sys, datetime
from playwright.sync_api import sync_playwright

exec(open("testes/telas/pacote107.py").read().split("with sync_playwright")[0])


def ultima(pag):
    return pag.locator(".robo-msg--bot").last


def chip(pag, texto):
    ultima(pag).locator("[data-pergunta]", has_text=texto).first.click(); pag.wait_for_timeout(900)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(2000)
    d = dia_util()

    print("Conversa completa")
    m = falar(a, "quero fazer um agendamento")
    ok("Para qual cliente" in m.inner_text(), "1ª pergunta: o cliente")
    m = falar(a, "Maria Souza")
    ok("Qual aparelho" in m.inner_text() and m.locator("[data-pergunta]").count() >= 2, "2ª pergunta: o aparelho, com botões")
    chip(a, "Sala")
    ok("Qual serviço" in ultima(a).inner_text(), "3ª pergunta: o serviço")
    chip(a, "Limpeza")
    ok("Para qual dia" in ultima(a).inner_text(), "4ª pergunta: o dia")
    m = falar(a, f"dia {d.day:02d}/{d.month:02d}")
    ok("horários livres" in m.inner_text() and m.locator("[data-pergunta]").count() >= 2, "5ª pergunta: o horário, só com horários livres")
    horas = [t for t in m.locator("[data-pergunta]").all_inner_texts() if ":" in t]
    ok(len(horas) >= 1, f"horários oferecidos: {horas[:4]}")
    escolhida = horas[0]
    chip(a, escolhida)
    txt = ultima(a).inner_text()
    if "Qual técnico" in txt:
        ok(True, "6ª pergunta: o técnico")
        ultima(a).locator("[data-pergunta]").first.click(); a.wait_for_timeout(900)
    ok("Confira o agendamento" in ultima(a).inner_text() and "Nada foi salvo" in ultima(a).inner_text(), "resumo com confirmação e aviso de que nada foi salvo")
    ok("Maria Souza" in ultima(a).inner_text() and escolhida in ultima(a).inner_text(), "resumo traz cliente e horário")
    a.click(".robo-msg--bot:last-child [data-pergunta='sim']"); a.wait_for_timeout(4000)
    ok(a.evaluate("location.hash").startswith("#/agendar?"), "abriu a tela Agendar")
    ok("Maria Souza" in a.inner_text("#area-cliente"), "cliente preenchido")
    ok(escolhida in a.inner_text("#area-quando"), "horário preenchido")
    ok(a.locator("#botao-salvar").count() == 1, "nada foi salvo: o botão Agendar está na tela para o usuário conferir")
    corpo = a.inner_text("body")
    ok("Limpeza" in corpo and "Sala" in corpo, "aparelho e serviço escolhidos aparecem na tela")
    ok("Preenchi a tela" in a.inner_text("#robo-balao") or "Preenchi" in a.evaluate("sessionStorage.getItem('meu-tecnico-robo-conversa')||''"), "o robô avisou que preencheu")
    ok(a.evaluate("sessionStorage.getItem('meu-tecnico-robo-fluxo')") is None, "o fluxo terminou (nada pendente)")

    print("Cliente e horário vindos da frase; cancelar; pergunta de ajuda")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(1500)
    a.click("#robo-botao"); a.click("#robo-limpar"); a.wait_for_timeout(300); a.click("#robo-fechar") if a.locator("#robo-fechar").count() else None
    m = falar(a, f"quero agendar para Maria Souza dia {d.day:02d}/{d.month:02d}")
    ok("Qual aparelho" in m.inner_text(), "já sabe cliente e dia: pergunta o aparelho")
    m = falar(a, "como escolho o técnico?")
    ok(a.evaluate("sessionStorage.getItem('meu-tecnico-robo-fluxo')") is not None, "a pergunta de ajuda não derrubou o fluxo")
    m = falar(a, "cancelar"); ok("não agendei nada" in m.inner_text(), "cancelar encerra")
    m = falar(a, "Maria Souza"); ok("Qual aparelho" not in m.inner_text(), "depois de cancelar, não continua o fluxo antigo")

    print("Cliente inexistente / técnico")
    falar(a, "quero fazer um agendamento")
    m = falar(a, "Fulano Inexistente"); ok("Não achei esse cliente" in m.inner_text(), "cliente que não existe: avisa e pergunta de novo")
    falar(a, "cancelar")
    ok(not ea, f"sem erros de script: {ea}")

    t2, et = entrar(nav, "tecnico@meutecnico.app")
    t2.evaluate("location.hash='#/agenda'"); t2.wait_for_timeout(2000)
    m = falar(t2, "quero fazer um agendamento"); ok("Para qual cliente" not in m.inner_text(), "técnico não agenda por conversa")
    nav.close()
print("\nFALHAS:", falhas) if falhas else print("\nTUDO OK")
sys.exit(1 if falhas else 0)
