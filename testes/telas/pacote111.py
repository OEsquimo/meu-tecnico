"""
PACOTE 111 (demonstração): TÉCNICO BOT bloqueia DIAS pelas Folgas da equipe; só grava com CONFIRMAR BLOQUEIO; horário solto é recusado.
"""
import sys, datetime
from playwright.sync_api import sync_playwright

exec(open("testes/telas/pacote107.py").read().split("with sync_playwright")[0])

alvo = datetime.date.today() + datetime.timedelta(days=40)
dia = f"{alvo.day:02d}/{alvo.month:02d}/{alvo.year}"

with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(2000)

    print("Horário solto: explica que não existe")
    m = falar(a, "bloquear amanhã das 13h às 15h")
    ok("DIAS inteiros" in m.inner_text() and "ainda não existe" in m.inner_text(), "recusa bloquear horário e explica")
    ok(a.evaluate("sessionStorage.getItem('meu-tecnico-robo-fluxo')") is None, "nada ficou pendente")

    print("Bloqueio da equipe")
    m = falar(a, f"quero bloquear o dia {dia} feriado")
    t = m.inner_text()
    ok("Toda a equipe" in t and "Feriado" in t and "CONFIRMAR BLOQUEIO" in t and "Nada foi gravado" in t, "resumo pede CONFIRMAR BLOQUEIO e diz que nada foi gravado")
    m = falar(a, "sim")
    ok("escreva exatamente CONFIRMAR BLOQUEIO" in m.inner_text(), "'sim' não grava")
    m = falar(a, "CONFIRMAR BLOQUEIO")
    ok("Bloqueio gravado" in m.inner_text() and "Abrir Folgas da equipe" in m.inner_text(), "confirmando: grava e mostra o botão Abrir Folgas da equipe")
    a.locator("[data-abrir]").last.click(); a.wait_for_timeout(2500)
    corpo = a.inner_text("body")
    ok(a.evaluate("location.hash") == "#/folgas" and "Feriado" in corpo, "a folga aparece na tela Folgas da equipe")

    print("Funcionário, período, aviso de agendamentos")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(1500)
    hoje = datetime.date.today()
    m = falar(a, f"bloquear o Rafael de {hoje.day:02d}/{hoje.month:02d}/{hoje.year} a {(hoje + datetime.timedelta(days=1)).day:02d}/{(hoje + datetime.timedelta(days=1)).month:02d}/{(hoje + datetime.timedelta(days=1)).year} folga")
    t = m.inner_text()
    ok("Rafael" in t and "agendamento" in t and "NÃO cancela nem muda" in t, "avisa dos agendamentos existentes e que não cancela")
    m = falar(a, "cancelar"); ok("nada foi bloqueado" in m.inner_text().lower(), "cancelar não grava")
    m = falar(a, "quais os agendamentos de hoje"); ok("Maria Souza" in m.inner_text(), "os agendamentos continuam intactos")

    print("Perguntas e permissões")
    m = falar(a, "como bloquear um dia?"); ok("CONFIRMAR BLOQUEIO" not in m.inner_text(), "'como bloquear…' continua na biblioteca")
    ok(not ea, f"sem erros de script: {ea}")
    t2, et = entrar(nav, "tecnico@meutecnico.app")
    t2.evaluate("location.hash='#/agenda'"); t2.wait_for_timeout(2000)
    m = falar(t2, "bloquear amanhã"); ok("Bloquear para quem" not in m.inner_text() and "CONFIRMAR BLOQUEIO" not in m.inner_text(), "técnico não bloqueia dias")
    nav.close()
print("\nFALHAS:", falhas) if falhas else print("\nTUDO OK")
sys.exit(1 if falhas else 0)
