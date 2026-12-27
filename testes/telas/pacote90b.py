"""
PACOTE 90 (parte 2, modo demonstração) — pedido de ORÇAMENTO pelo formulário do cliente:
 passo "O que você precisa?", sem dia e horário, sem orçamento estimado, mensagem de orçamento, abertura do pedido
 (/p/código) no editor já preenchido, aprovação e "Agendar serviço" (nada é cadastrado antes).
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote90b.py
"""
import re
from playwright.sync_api import sync_playwright
from _local import cliente_marcar, cliente_seguir

BASE = "http://localhost:5173/?demo=1&curtos=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844}); ctx.add_init_script(path="testes/telas/sem-aviso.js")
    pag = ctx.new_page(); erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)
    pag.evaluate("location.hash='#/ferramentas/horarios'"); pag.wait_for_timeout(1200)
    if pag.locator("#form-whatsapp").count():
        pag.fill("input[name=telefone]", "81983259341"); pag.click("#form-whatsapp [type=submit]"); pag.wait_for_timeout(1500)
    pag.wait_for_selector("#mensagem-previa")
    codigo = re.search(r"#/h/([a-z0-9]{10})", pag.inner_text("#mensagem-previa")).group(1)

    pag.goto(BASE + f"#/h/{codigo}"); pag.wait_for_selector("[data-acao=finalidade]"); pag.wait_for_timeout(400)
    t = pag.inner_text("body")
    ok("O que você precisa?" in t and "Quero agendar um serviço" in t and "Quero um orçamento" in t, "primeiro passo: agendar ou orçamento")
    ok(pag.locator("[data-avancar]").count() == 0, "sem botão 'Próximo': avança ao tocar")
    pag.click("[data-acao=finalidade][data-valor=orcamento]"); pag.wait_for_selector("#area-aparelhos")
    ok("1 de 4" in pag.inner_text(".folha__passo"), "orçamento: 4 passos (equipamento, serviços, seus dados, conferir)")
    cliente_marcar(pag, "Ar condicionado", ("Limpeza", "Instalação"), btus="12000")
    cliente_seguir(pag)
    ok("Seus dados" in pag.inner_text("h1") and "Dia" not in pag.inner_text("h1"), "depois dos serviços vem 'Seus dados' (sem dia e horário)")
    pag.fill("input[name=nome]", "Cliente Orçamento"); pag.fill("input[name=whatsapp]", "81 97777-1122")
    pag.fill("input[name=rua]", "Rua do Sol"); pag.fill("input[name=numero]", "7"); pag.fill("input[name=bairro]", "Madalena"); pag.fill("input[name=cidade]", "Recife"); pag.fill("input[name=uf]", "PE")
    pag.click("#form-pedido [type=submit]"); pag.wait_for_selector("#autorizo")
    t = pag.inner_text("body")
    ok("Orçamento estimado" not in t and "Quando" not in t, "conferência: sem 'Orçamento estimado' e sem 'Quando'")
    ok("preparar o orçamento" in t and "Enviar pedido de orçamento" in t, "textos de orçamento na conferência")
    pag.check("#autorizo"); pag.click("#botao-enviar-pedido"); pag.wait_for_selector("#enviar-pedido"); pag.wait_for_timeout(500)
    href = pag.get_attribute("#enviar-pedido", "href")
    from urllib.parse import unquote
    msg = unquote(href)
    ok("Quero um orçamento" in msg and "Aguardo o orçamento" in msg, "mensagem do WhatsApp é de orçamento")
    ok("Quase lá" in pag.inner_text("body") and "responde com o orçamento" in pag.inner_text("body"), "tela final explica a resposta pelo WhatsApp")
    link_app = re.search(r"https?://\S+#/p/[a-z0-9]+", msg)
    ok(link_app is not None, "a mensagem leva o link curto do pedido")

    # administrador abre o pedido
    pag.evaluate("location.hash='#/p/%s'" % link_app.group(0).split("#/p/")[1]); pag.wait_for_timeout(1500); print("URL", pag.url); pag.wait_for_selector(".orcamento-editor", timeout=10000); pag.wait_for_timeout(600)
    t = pag.inner_text("body")
    ok("/ferramentas/orcamento/novo" in pag.url, "o pedido abre o orçamento novo")
    ok("Preenchido com o pedido de Cliente Orçamento" in t, "aviso verde de preenchido com o pedido")
    ok("Cliente Orçamento" in t and "Ar condicionado · 12.000 BTUs" in t, "cliente e equipamento preenchidos")
    ok("Limpeza" in t and "Instalação" in t, "um item por serviço pedido")
    ok(pag.locator("text=cliente novo").count() >= 1, "cliente marcado como novo (nada cadastrado ainda)")
    # preencher valores que faltam (itens sem preço) e seguir
    while pag.locator(".orcamento-item__valor--falta").count():
        pag.locator(".orcamento-item").filter(has=pag.locator(".orcamento-item__valor--falta")).first.click()
        pag.wait_for_selector("input[name=valor]"); pag.fill("input[name=valor]", "100"); pag.click("dialog [type=submit]"); pag.wait_for_timeout(400)
    pag.click("[data-acao=previa]"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(400)
    pag.evaluate("window.open = (u) => { window.__aberto = u; return null; }")
    pag.click("[data-acao=enviar]"); pag.wait_for_timeout(1000)
    ok("wa.me/5581977771122" in pag.evaluate("window.__aberto || ''"), "envia ao WhatsApp do cliente do pedido")
    pag.click("[data-acao=menu]"); pag.wait_for_selector("[data-escolha=aprovado]"); pag.click("[data-escolha=aprovado]"); pag.wait_for_timeout(800)
    pag.click("[data-acao=agendar]"); pag.wait_for_selector("#area-pedido"); pag.wait_for_timeout(600)
    t = pag.inner_text("#area-pedido")
    ok("Orçamento aprovado" in t and "Cliente Orçamento" in t and "Aparelhos:" in t, "Agendar abre com o pedido aprovado (aparelhos do orçamento)")
    pag.click("[data-acao=usar-pedido]"); pag.wait_for_timeout(800)
    ok(pag.locator("dialog[open]").count() == 1, "'Preencher' abre a janela de confirmar o pedido (cadastro só agora)")
    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
raise SystemExit(1 if falhas else 0)
