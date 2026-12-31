"""
PACOTE 107 (demonstração): TÉCNICO BOT abre a tela pedida (botão "Abrir…") e preenche sozinho; o usuário confere.
"""
import sys, datetime
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email):
    ctx = nav.new_context(viewport={"width": 360, "height": 740}, device_scale_factor=2)
    ctx.add_init_script(path="testes/telas/sem-aviso.js")
    pag = ctx.new_page(); erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1500)
    return pag, erros


def dia_util():
    d = datetime.date.today() + datetime.timedelta(days=3)
    while d.weekday() >= 5:
        d += datetime.timedelta(days=1)
    return d


def falar(pag, frase):
    if pag.locator("#robo-janela").is_hidden():
        pag.click("#robo-botao"); pag.wait_for_timeout(250)
    pag.fill(".robo-campo", frase); pag.press(".robo-campo", "Enter"); pag.wait_for_timeout(700)
    return pag.locator(".robo-msg--bot").last


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(2000)

    print("Administrador: Agenda → Agendar serviço, preenchendo sozinho")
    d = dia_util()
    m = falar(a, f"agendamento para João Pereira dia {d.day:02d}/{d.month:02d} às 14h")
    ok(m.locator("[data-abrir]").count() == 1 and "Abrir Agendar serviço" in m.inner_text(), "mostra o botão 'Abrir Agendar serviço'")
    m.locator("[data-abrir]").click(); a.wait_for_timeout(3500)
    ok(a.evaluate("location.hash") == "#/agendar", "abriu a tela Agendar serviço")
    ok(a.locator("#robo-janela").is_hidden(), "o painel do robô fechou para mostrar a tela")
    ok("João Pereira" in a.inner_text("#area-cliente"), "o cliente já veio preenchido")
    quando = a.inner_text("#area-quando")
    ok("14:00" in quando, f"o horário já veio preenchido ({quando[:60]!r})")
    ok("Preenchi a tela" in a.inner_text("#robo-balao"), "o balão avisa que preencheu")
    a.click("#robo-balao"); a.wait_for_timeout(300)
    ok("Preenchi para você" in a.locator(".robo-msg--bot").last.inner_text() and "Agendar" in a.locator(".robo-msg--bot").last.inner_text(), "o resumo mostra o que foi preenchido e o botão final")
    ok(a.locator("#botao-salvar").count() == 1 and a.evaluate("location.hash") == "#/agendar", "nada foi salvo")

    print("Administrador: pedido sem dados → tela aberta com orientação")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(1500)
    m = falar(a, "quero cadastrar um cliente")
    ok("Abrir Novo cliente" in m.inner_text(), "botão 'Abrir Novo cliente'")
    m.locator("[data-abrir]").click(); a.wait_for_timeout(2500)
    ok(a.evaluate("location.hash") == "#/cliente/novo", "abriu Novo cliente")
    ok("Tela aberta" in a.inner_text("#robo-balao"), "balão: 'Tela aberta…'")
    a.click("#robo-balao"); a.wait_for_timeout(300)
    ok("Cadastrar cliente" in a.locator(".robo-msg--bot").last.inner_text(), "mostra como preencher")
    a.click("#robo-fechar")

    print("Administrador: Novo cliente com dados")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(1500)
    m = falar(a, "novo cliente Pedro Alves whatsapp 81 98325 9341")
    m.locator("[data-abrir]").click(); a.wait_for_timeout(2500)
    ok(a.input_value("[name=nome]") == "Pedro Alves" and a.input_value("[name=whatsapp]") == "(81) 98325-9341", "nome e WhatsApp já preenchidos")

    print("Navegação simples e perguntas")
    a.evaluate("location.hash='#/'"); a.wait_for_timeout(1500)
    m = falar(a, "abrir a agenda")
    ok("Abrir Agenda" in m.inner_text(), "botão 'Abrir Agenda'")
    m.locator("[data-abrir]").click(); a.wait_for_timeout(1500)
    ok(a.evaluate("location.hash") == "#/agenda", "abriu a Agenda")
    ok(a.evaluate("sessionStorage.getItem('meu-tecnico-robo-pendente')") is None, "nada ficou pendente")
    m = falar(a, "como cadastrar um cliente")
    ok(m.locator("[data-abrir]").count() == 0, "pergunta continua indo para a biblioteca (sem botão)")
    pag = a.evaluate("""async () => { location.hash = '#/cliente/abc123'; await new Promise(r => setTimeout(r, 300)); const m = await import('./js/robo/contexto.js'); return m.paginaAtual().registro; }""")
    ok(pag == {"tipo": "cliente", "id": "abc123"}, f"o robô sabe qual registro está aberto ({pag})")
    ok(not ea, f"sem erros de JavaScript ({ea})")
    a.context.close()

    print("Técnico")
    t, et = entrar(nav, "tecnico@meutecnico.app")
    m = falar(t, "quero agendar um serviço amanhã")
    ok(m.locator("[data-abrir]").count() == 0, "técnico não recebe botão para a tela do administrador")
    m = falar(t, "novo cliente Ana Lima")
    ok("Abrir Novo cliente" in m.inner_text(), "técnico pode abrir Novo cliente")
    ok(not et, f"sem erros de JavaScript ({et})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
