"""
PACOTE 44 (modo demonstração): Editar o aparelho dentro do agendamento (qualquer status), pergunta Sim/Não ao excluir o
último serviço (Sim = agendamento inteiro; Não = só o serviço, agendamento continua com o aparelho sem serviço),
seta de voltar nas telas internas. O cliente e os aparelhos do cadastro nunca são apagados.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote44.py
"""
from playwright.sync_api import sync_playwright
BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


with sync_playwright() as p:
    nav = p.chromium.launch()
    pag = nav.new_page(viewport={"width": 390, "height": 844}); pag.add_init_script(path='testes/telas/sem-aviso.js')
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(800)
    ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(900))
    texto = lambda: pag.inner_text("#conteudo")

    # ---- 1) Editar o aparelho pela página do agendamento ----
    ir("/agenda")
    pag.locator("#conteudo a[href^='#/servico/']").first.click(); pag.wait_for_timeout(900)
    url_servico = pag.url
    editar = pag.locator(".agenda-aparelho__topo a[aria-label='Editar o aparelho']")  # Pacote 45: o Editar do aparelho virou lápis
    ok(editar.count() >= 1, "o aparelho tem o botão Editar na página do agendamento")
    cliente_nome = texto().split("Cliente")[1].strip().split("\n")[0].replace("›", "").strip()
    editar.first.click(); pag.wait_for_timeout(1000)
    ok("/aparelho/" in pag.url and "/editar" in pag.url, "Editar abre a tela de editar aparelho que já existe")
    campo = pag.locator("input[name=nome]")
    ok(campo.count() == 1, "campo de local/cômodo presente")
    campo.fill("Suíte do casal")
    pag.locator("form [type=submit]").click(); pag.wait_for_timeout(1500)
    ok(pag.url == url_servico, "salvar volta para o agendamento")
    ok("Suíte do casal" in texto(), "o novo cômodo aparece no agendamento")

    # ---- 2) o nome novo vale também no concluído ----
    ir("/historico")
    n_antes = pag.locator("#resultado a[href^='#/servico/']").count()
    ok(n_antes >= 1, "há serviços concluídos")

    # ---- 3) Excluir o último serviço: Voltar não apaga nada ----
    ir("/agenda")
    pag.locator("#conteudo a[href^='#/servico/']").first.click(); pag.wait_for_timeout(900)
    url_servico = pag.url
    if pag.locator("[data-acao=excluir-servico]").count() == 1:
        pag.click("[data-acao=excluir-servico]"); pag.wait_for_timeout(400)
        d = pag.inner_text("dialog")
        ok("Excluir o último serviço" in d and "Deseja excluir também o agendamento" in d, "pergunta ao excluir o último serviço")
        ok(pag.locator("dialog [data-escolha=sim]").inner_text() == "Sim" and pag.locator("dialog [data-escolha=nao]").inner_text() == "Não", "botões Sim e Não")
        ok("nunca são apagados" in d, "diz que cliente e aparelhos do cadastro não são apagados")
        pag.locator("dialog [data-escolha='']").click(); pag.wait_for_timeout(500)
        ok(pag.url == url_servico and pag.locator("[data-acao=excluir-servico]").count() == 1, "Voltar cancela e fica no agendamento, sem apagar")

        # ---- 4) Não: só o serviço sai; agendamento fica com o aparelho sem serviço ----
        pag.click("[data-acao=excluir-servico]"); pag.wait_for_timeout(400)
        pag.click("dialog [data-escolha=nao]"); pag.wait_for_timeout(1500)
        t = texto()
        ok(pag.url == url_servico, "continua na página do agendamento")
        ok("Serviço a definir" in t or "Nenhum serviço informado" in t, "fica 'Serviço a definir'")
        ok(pag.locator("[data-acao=informar-servico]").count() == 1, "Informar o serviço disponível")
        ok(pag.locator("[data-acao=excluir-servico]").count() == 1, "Excluir (só aquele aparelho do agendamento) disponível")
        ok(pag.locator(".agenda-aparelho__topo a[aria-label='Editar o aparelho']").count() >= 1, "Editar do aparelho (lápis) continua (sem serviço também)")
        ok("Concluir serviço" not in t, "sem serviço não há Concluir")

        # o cliente e o aparelho do cadastro continuam
        ir("/clientes")
        ok(cliente_nome.split()[0] in pag.inner_text("#conteudo"), "o cliente continua cadastrado")
        pag.locator("#conteudo a", has_text=cliente_nome.split()[0]).first.click(); pag.wait_for_timeout(900)
        pag.locator("#conteudo :text('Ver aparelhos')").first.click(); pag.wait_for_timeout(700)
        ok("Suíte do casal" in pag.inner_text("#conteudo"), "o aparelho continua no cadastro do cliente")

        # ---- 5) Excluir o aparelho sem serviço (era a única linha): agendamento sai, cadastro fica ----
        ir(url_servico.split("#", 1)[1])
        pag.click("[data-acao=excluir-servico]"); pag.wait_for_timeout(400)
        ok("Excluir o agendamento?" in pag.inner_text("dialog"), "sem serviço e única linha: confirma que o agendamento todo sai")
        pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(1500)
        ok(pag.url.endswith("#/agenda"), "volta para a Agenda")
        ir("/clientes")
        pag.locator("#conteudo a", has_text=cliente_nome.split()[0]).first.click(); pag.wait_for_timeout(900)
        pag.locator("#conteudo :text('Ver aparelhos')").first.click(); pag.wait_for_timeout(700)
        ok("Suíte do casal" in pag.inner_text("#conteudo"), "o aparelho continua no cadastro depois de excluir o agendamento")
    else:
        ok(False, "agendamento de teste tem mais de um serviço (ajuste o teste)")

    # ---- 6) Setas de voltar ----
    ir("/administrativa")
    ok(pag.locator(".cabecalho__voltar").count() == 1, "Administrativa tem seta")
    ir("/ferramentas/btu")
    pag.fill("#campo-largura", "4"); pag.fill("#campo-comprimento", "5"); pag.wait_for_timeout(200)
    ok(pag.locator(".cabecalho__voltar").count() == 1, "calculadora de BTUs: seta no formulário")
    ok(len([e for e in erros if "favicon" not in e]) == 0, f"sem erros de console {erros[:2]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.")
for f in falhas:
    print(" -", f)
raise SystemExit(1 if falhas else 0)
