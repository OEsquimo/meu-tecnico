"""
PACOTE 114 (demonstração): tutorial guiado passo a passo, trilha "Primeiros passos", ofertas na 1ª vez.
"""
import sys
from playwright.sync_api import sync_playwright

exec(open("testes/telas/pacote107.py").read().split("with sync_playwright")[0])

def abrir(a):
    if a.locator("#robo-janela").is_hidden():
        a.click("#robo-botao"); a.wait_for_timeout(400)

def ultimo(a): return a.locator(".robo-msg--bot").last.inner_text()

def tocar(a, texto, espera=900):
    abrir(a)
    a.locator(".robo-janela__sugestoes .robo-chip, .robo-msg--bot [data-pergunta]", has_text=texto).last.click(); a.wait_for_timeout(espera)

def chips(a): return [c.inner_text() for c in a.locator(".robo-janela__sugestoes .robo-chip").all()]

with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")

    print("Oferta na 1ª vez + passo a passo (Novo cliente)")
    a.evaluate("location.hash='#/cliente/novo'"); a.wait_for_timeout(2200)
    abrir(a)
    ok("Primeira vez nesta tela" in ultimo(a), "oferece o tutorial na 1ª vez")
    tocar(a, "Começar tutorial")
    ok("Passo 1 de 4" in ultimo(a), "mostra o passo 1 de 4")
    ok(a.locator(".robo-destaque").count() == 1 and "Nome" in a.evaluate("document.querySelector('.robo-destaque').closest('.campo, .campo-grupo').innerText"), "destaca o campo Nome")
    ok("robo-janela--tutorial" in a.locator("#robo-janela").get_attribute("class"), "janela compacta durante o tutorial")
    ok(chips(a)[:1] == ["Próximo"] and "Sair do tutorial" in chips(a), f"botões do passo: {chips(a)}")
    a.locator("#conteudo input").first.fill("Cliente Teste"); a.locator("#conteudo input").first.blur(); a.wait_for_timeout(1500)
    ok("Passo 2 de 4" in ultimo(a), "avança sozinho ao preencher o campo")
    tocar(a, "Próximo")
    ok("Passo 3 de 4" in ultimo(a), "Próximo avança")
    a.fill(".robo-campo", "como cadastrar um cliente"); a.press(".robo-campo", "Enter"); a.wait_for_timeout(900)
    ok("Passo 3 de 4" not in ultimo(a) and ultimo(a).strip() != "", "pergunta no meio do tutorial é respondida")
    ok("Próximo" in chips(a), "os botões do tutorial continuam depois da resposta")
    tocar(a, "Voltar")
    ok("Passo 2 de 4" in ultimo(a), "Voltar mostra o passo anterior")
    tocar(a, "Próximo"); tocar(a, "Próximo")
    ok("Passo 4 de 4" in ultimo(a) and a.locator(".robo-destaque").count() == 1, "último passo destaca Cadastrar cliente")
    ok("Terminei" in chips(a), "último passo tem 'Terminei'")
    tocar(a, "Terminei")
    ok("Tutorial concluído" in ultimo(a) and a.locator(".robo-destaque").count() == 0, "conclui e tira o destaque")
    ok("robo-janela--tutorial" not in a.locator("#robo-janela").get_attribute("class"), "janela volta ao normal")
    ok(chips(a)[0] == "Tutorial desta página", "botões normais voltam")

    print("Não repete a oferta")
    a.evaluate("location.hash='#/clientes'"); a.wait_for_timeout(1500)
    a.evaluate("location.hash='#/cliente/novo'"); a.wait_for_timeout(1500)
    abrir(a)
    ok(a.locator(".robo-msg--bot", has_text="Primeira vez nesta tela").count() == 1, "oferta aparece uma vez só por tela")

    print("Botão 'Tutorial desta página' inicia o guiado (Financeiro) e sair funciona")
    a.evaluate("location.hash='#/financeiro'"); a.wait_for_timeout(2200)
    tocar(a, "Tutorial desta página")
    ok("Passo 1 de" in ultimo(a), "Financeiro: tutorial guiado")
    tocar(a, "Sair do tutorial")
    ok(a.locator(".robo-destaque").count() == 0 and "Saí do tutorial" in ultimo(a), "Sair tira o destaque")

    print("Tela sem tutorial guiado continua com o passo a passo escrito")
    a.evaluate("location.hash='#/equipe'"); a.wait_for_timeout(2000)
    tocar(a, "Tutorial desta página")
    ok("Passo 1 de" not in ultimo(a), "Equipe: sem passo guiado")

    print("Sair da tela encerra o tutorial")
    a.evaluate("location.hash='#/cliente/novo'"); a.wait_for_timeout(1500)
    tocar(a, "Tutorial desta página")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(1500)
    abrir(a)
    ok("encerrei o tutorial" in a.locator(".robo-msg--bot", has_text="encerrei").last.inner_text(), "avisa que encerrou")
    a.context.close()

    print("Trilha Primeiros passos (administrador)")
    b, eb = entrar(nav, "demo@meutecnico.app")
    b.evaluate("location.hash='#/'"); b.wait_for_timeout(2200)
    abrir(b)
    ok("Primeiros passos" in chips(b), f"botão Primeiros passos no Início: {chips(b)}")
    tocar(b, "Começar Primeiros passos", 2800)
    ok("#/cliente/novo" in b.url and "tela 1 de 4" in b.locator(".robo-msg--bot").last.inner_text(), "vai ao Novo cliente e começa a trilha")
    for _ in range(3): tocar(b, "Próximo")
    ok("Próxima tela" in " ".join(chips(b)), "último passo oferece a próxima tela")
    tocar(b, "Próxima tela", 2500)
    ok("#/agendar" in b.url and "tela 2 de 4" in ultimo(b) and "Passo 1 de 4" in ultimo(b), "segue para Agendar")
    tocar(b, "Sair do tutorial")
    b.context.close()

    print("Técnico")
    c, ec = entrar(nav, "tecnico@meutecnico.app")
    c.evaluate("location.hash='#/agenda'"); c.wait_for_timeout(2200)
    abrir(c)
    ok("Primeira vez nesta tela" in ultimo(c), "técnico recebe a oferta na Agenda")
    tocar(c, "Começar tutorial")
    ok("Passo 1 de" in ultimo(c), "técnico: passo 1")
    txt = c.locator("#robo-janela").inner_text()
    ok("Agendar hoje" not in txt and "Técnico" not in ultimo(c), "técnico não vê passos do administrador")
    c.evaluate("location.hash='#/'"); c.wait_for_timeout(1500)
    c.evaluate("location.hash='#/'"); abrir(c)
    ok("Primeiros passos" not in chips(c), "técnico (trilha de 1 tela) não tem Primeiros passos")
    ok(not ea and not eb and not ec, f"sem erros de script: {ea} {eb} {ec}")
    nav.close()
print("\nFALHAS:", falhas) if falhas else print("\nTUDO OK")
sys.exit(1 if falhas else 0)
