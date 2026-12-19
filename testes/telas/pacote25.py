"""
PACOTE 25 (modo demonstração com links curtos: ?demo=1&curtos=1):
 A) Enviar horários gera o link CURTO (#/h/código) e a página do cliente abre por ele.
 B) O pedido do cliente vira link curto (#/p/código); o administrador abre e cai no Agendar preenchido.
 C) Pacote 74: "Preencher o agendamento com o pedido" abre "Confirmar pedido" (aparelhos); pedido antigo continua sem aparelho.
 D) Links inexistentes mostram aviso claro.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote25.py
"""
import re
import urllib.parse
from playwright.sync_api import sync_playwright
from _local import cliente_marcar, cliente_enviar

BASE = "http://localhost:5173/?demo=1&curtos=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(path='testes/telas/sem-aviso.js')
    pag = ctx.new_page()
    erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)

    def ir(h):
        pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)

    # A) link curto de horários
    ir("/ferramentas/horarios")
    if pag.locator("#form-whatsapp").count():
        pag.fill("input[name=telefone]", "81983259341"); pag.click("#form-whatsapp [type=submit]"); pag.wait_for_timeout(1500)
    pag.wait_for_selector("#mensagem-previa")
    msg = pag.inner_text("#mensagem-previa")
    achado = re.search(r"#/h/([a-z0-9]{10})", msg)
    ok(achado is not None, "a mensagem leva o link curto #/h/código")
    ok("#/horarios?" not in msg and len(msg) < 400, f"a mensagem não tem mais o link comprido ({len(msg)} letras)")
    codigo = achado.group(1)
    ir(f"/h/{codigo}")
    pag.wait_for_selector("#area-calendario"); pag.wait_for_timeout(400)
    ok("O que você precisa?" in pag.inner_text("body"), "o cliente abre pelo link curto e vê os aparelhos e serviços")
    cliente_marcar(pag, "Ar condicionado", ("Limpeza",), btus="12000")
    dia_btn = pag.locator("[data-acao=dia]:not([disabled])").first
    iso = dia_btn.get_attribute("data-iso"); dia_btn.click(); pag.wait_for_timeout(300)
    hora_btn = pag.locator("[data-acao=hora]").first
    hora = hora_btn.inner_text().strip(); hora_btn.click(); pag.wait_for_timeout(400)
    pag.fill("input[name=nome]", "Cláudia Nogueira"); pag.fill("input[name=whatsapp]", "81 99999-1234")
    pag.fill("input[name=rua]", "Rua A"); pag.fill("input[name=numero]", "10"); pag.fill("input[name=bairro]", "Centro"); pag.fill("input[name=cidade]", "Recife"); pag.fill("input[name=uf]", "PE")
    cliente_enviar(pag); pag.wait_for_timeout(600)
    zap = urllib.parse.unquote(pag.get_attribute("#enviar-pedido", "href"))

    # B) link curto do pedido
    achado_p = re.search(r"#/p/([a-z0-9]{10})", zap)
    ok(achado_p is not None and "#/agendar?" not in zap, "o pedido leva o link curto #/p/código")
    ok("— Técnico: abrir no app\n\nhttp" in zap, "o link do app continua separado por uma linha em branco")
    ir(f"/p/{achado_p.group(1)}")
    pag.wait_for_selector("#area-pedido")
    ok("/agendar" in pag.url and "Pedido do cliente" in pag.inner_text("body"), "o link curto do pedido abre o Agendar com o aviso do pedido")
    ok("Aparelhos: Ar condicionado 12.000 BTUs: Limpeza" in pag.inner_text("body"), "o aviso mostra os aparelhos e serviços pedidos")

    # C) "Preencher o agendamento com o pedido" abre "Confirmar pedido" (Pacote 74)
    #    C1) sem cliente escolhido: mostra o cliente novo (dados do pedido) e os aparelhos novos; Cancelar não coloca nada
    pag.locator("#area-pedido [data-acao=usar-pedido]").first.click(); pag.wait_for_timeout(500)
    janela = pag.inner_text("dialog[open]")
    ok("Confirmar pedido" in janela and "Cliente novo (dados do pedido)" in janela and "Cláudia Nogueira" in janela and "Rua A, 10" in janela, "sem cliente: 'Confirmar pedido' mostra o cliente novo com os dados do pedido")
    ok("Aparelho 1 · Ar condicionado 12.000 BTUs" in janela and "Limpeza" in janela and pag.locator("dialog[open] input[name=nome-0]").input_value() == "Aparelho 1", "sem cliente: o aparelho do pedido vem como 'Aparelho 1' (o nome pode ser trocado)")
    pag.click("dialog[open] [data-acao=cancelar]"); pag.wait_for_timeout(400)
    ok(pag.locator("dialog[open]").count() == 0 and "Limpeza" not in pag.inner_text("#area-aparelhos"), "Cancelar não coloca nada no agendamento")
    #    C2) com cliente já cadastrado: sugere o aparelho; confirmar coloca aparelho e serviço no agendamento
    pag.click("[data-acao=buscar-cliente-pedido]"); pag.wait_for_timeout(400)
    pag.fill("#campo-busca", "Ana"); pag.wait_for_timeout(600)
    pag.locator("[data-acao=escolher-cliente]", has_text="Ana Lima").click(); pag.wait_for_timeout(900)
    pag.locator("#area-pedido button[data-acao=usar-pedido]").click(); pag.wait_for_timeout(700)
    janela = pag.inner_text("dialog[open]")
    ok("Cliente: Ana Lima" in janela and "Confira o aparelho de cada item" in janela, "com cliente: 'Confirmar pedido' pede só para conferir os aparelhos")
    if pag.locator("dialog[open] select[name=ap-0]").count():
        pag.select_option("dialog[open] select[name=ap-0]", value="")  # força 'Novo aparelho' (um aparelho com outro agendamento aberto seria recusado)
    pag.click("dialog[open] [data-acao=confirmar]"); pag.wait_for_timeout(1500)
    ok(pag.locator("dialog[open]").count() == 0 and "Aparelho 1" in pag.inner_text("#area-aparelhos") and "Limpeza" in pag.inner_text("#area-aparelhos"), "Confirmar coloca o aparelho (Aparelho 1) e o serviço (Limpeza) no agendamento")
    ok("Sem aparelho cadastrado" not in pag.inner_text("#conteudo"), "todo serviço já está num aparelho")
    pag.click("#botao-salvar"); pag.wait_for_timeout(1800)
    ok("/servico/" in pag.url, "agendamento salvo")
    ok(pag.locator("button:has-text('Informar o aparelho')").count() == 0 and pag.locator("a:has-text('Concluir serviço')").count() == 1, "nada de 'Informar o aparelho': o serviço já tem aparelho e pode ser concluído")

    # C3) pedido ANTIGO (sem aparelhos no link): continua como antes (serviço sem aparelho, informado depois)
    antigo = urllib.parse.urlencode({"pedido": "1", "data": iso, "hora": hora, "nome": "Cláudia Nogueira", "whatsapp": "81999991234", "serv": "Limpeza"})
    ir("/agendar?" + antigo)
    pag.wait_for_selector("#area-pedido")
    ok("Serviços pedidos: Limpeza" in pag.inner_text("body"), "pedido antigo: o aviso mostra os serviços pedidos")
    pag.click("[data-acao=buscar-cliente-pedido]"); pag.wait_for_timeout(400)
    pag.fill("#campo-busca", "Ana"); pag.wait_for_timeout(600)
    pag.locator("[data-acao=escolher-cliente]", has_text="Ana Lima").click(); pag.wait_for_timeout(900)
    pag.locator("#area-pedido button[data-acao=usar-pedido]").click(); pag.wait_for_timeout(700)
    ok("Sem aparelho cadastrado" in pag.inner_text("#conteudo") and "Limpeza" in pag.inner_text("#conteudo"), "pedido antigo: coloca o serviço pedido, sem aparelho")
    pag.click("#botao-salvar"); pag.wait_for_timeout(1800)
    ok("/servico/" in pag.url, "pedido antigo: agendamento salvo mesmo sem aparelho")
    ok(pag.locator("button:has-text('Informar o aparelho')").count() == 1, "pedido antigo: a página mostra 'Informar o aparelho'")

    # D) links que não existem
    ir("/p/aaaaaaaaaa")
    ok("Pedido não encontrado" in pag.inner_text("body"), "pedido inexistente: aviso claro")
    ir("/h/zzzzzzzzzz")
    ok("Este link venceu" in pag.inner_text("body"), "link de horários inexistente: aviso claro")

    ok(not erros, f"sem erros de JavaScript ({erros[:2]})")
    nav.close()

print("\nFALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
