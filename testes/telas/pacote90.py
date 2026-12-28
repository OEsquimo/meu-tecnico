"""
PACOTE 90 (modo demonstração) — Orçamento: lista, editor de tela única, prévia, WhatsApp, PDF, Configurações e formulário do cliente.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote90.py
"""
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []
erros = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(pag, email="demo@meutecnico.app"):
    pag.goto(BASE); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1500)


def ir(pag, hash_):
    pag.evaluate(f"location.hash='{hash_}'"); pag.wait_for_timeout(700)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 800}, accept_downloads=True)
    ctx.add_init_script(path="testes/telas/sem-aviso.js")
    pag = ctx.new_page()
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" and "favicon" not in m.text else None)
    entrar(pag)

    print("Ferramentas e lista vazia")
    ir(pag, "#/ferramentas")
    ok(pag.locator("a.ferramenta", has_text="Orçamento").count() == 1, "Ferramentas mostra Orçamento")
    ir(pag, "#/ferramentas/orcamento")
    ok(pag.locator("text=Nenhum orçamento ainda").count() == 1, "lista vazia com orientação")

    print("Editor: cliente novo, item digitado, desconto")
    pag.click("text=Novo orçamento"); pag.wait_for_selector("[data-acao=cliente]")
    pag.click("[data-acao=cliente]"); pag.wait_for_selector("[data-novo]"); pag.click("[data-novo]")
    pag.wait_for_selector("input[name=nome]")
    pag.fill("input[name=nome]", "Maria Souza"); pag.fill("input[name=whatsapp]", "11912345678")
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(500)
    ok(pag.locator("text=Maria Souza").count() >= 1, "cliente novo escolhido")
    pag.click("[data-acao=adicionar-equipamento]"); pag.wait_for_selector("select[name=equipamento]"); pag.click("dialog [type=submit]"); pag.wait_for_selector("[data-escolha=__outro]"); pag.wait_for_timeout(300)
    pag.click("[data-escolha=__outro]"); pag.wait_for_selector("input[name=descricao]")
    pag.fill("input[name=descricao]", "Cano de cobre"); pag.fill("input[name=quantidade]", "3"); pag.fill("input[name=valor]", "20")
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(500)
    ok("R$\u00a060,00" in pag.inner_text(".orcamento-itens"), "item com quantidade × valor = R$ 60,00")
    pag.click("[data-acao=desconto]"); pag.wait_for_selector("input[name=desconto]")
    pag.fill("input[name=desconto]", "10"); pag.click("dialog [type=submit]"); pag.wait_for_timeout(400)
    ok("R$\u00a050,00" in pag.inner_text("[data-total]"), "total = R$ 50,00")

    print("Equipamento 'Não sei' (Pacote 93: o equipamento vem antes do serviço)")
    ok("Ar condicionado" in pag.inner_text(".orcamento-equip-cartao"), "equipamento sem BTUs aceito (Não sei)")

    print("Prévia e WhatsApp")
    pag.click("[data-acao=previa]"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(500)
    ok("ORC-" in pag.inner_text(".orcamento-folha"), "prévia mostra o número")
    ok("Cano de cobre" in pag.inner_text(".orcamento-folha"), "prévia mostra o item")
    urls = []
    pag.context.on("page", lambda n: urls.append(n.url))
    pag.evaluate("window.open = (u) => { window.__aberto = u; return null; }")
    pag.click("[data-acao=enviar]"); pag.wait_for_timeout(1200)
    aberto = pag.evaluate("window.__aberto || ''")
    ok("wa.me/5511912345678" in aberto and "Total" in aberto, "abre o WhatsApp do cliente com o texto")
    ok(pag.locator(".selo", has_text="Enviado").count() >= 1, "situação vira Enviado")

    print("PDF")
    pag.click("[data-acao=menu]"); pag.wait_for_selector("[data-escolha=pdf]")
    with pag.expect_download() as d:
        pag.click("[data-escolha=pdf]")
    ok(d.value.suggested_filename.startswith("Orcamento-ORC-") and d.value.suggested_filename.endswith(".pdf"), "baixa o PDF com o nome certo")

    print("Marcar aprovado e agendar")
    pag.click("[data-acao=menu]"); pag.wait_for_selector("[data-escolha=aprovado]"); pag.click("[data-escolha=aprovado]"); pag.wait_for_timeout(800)
    pag.click("[data-acao=agendar]"); pag.wait_for_selector("#area-pedido"); pag.wait_for_timeout(500)
    ok("Orçamento aprovado" in pag.inner_text("#area-pedido"), "Agendar mostra 'Orçamento aprovado'")
    ok("pediu" not in pag.inner_text("#area-pedido"), "sem dia/hora do pedido")

    print("Lista, filtros e menu")
    ir(pag, "#/ferramentas/orcamento")
    pag.wait_for_selector("[data-acao=filtro]")
    ok(pag.locator("[data-acao=filtro]", has_text="Aprovados 1").count() == 1, "filtro Aprovados 1")
    pag.click("[data-acao=filtro][data-filtro=todos]"); pag.wait_for_selector(".cartao-com-menu")
    pag.fill("[data-busca]", "zzz"); pag.wait_for_timeout(300)
    ok(pag.locator(".cartao-com-menu").count() == 0, "busca sem resultado")
    pag.fill("[data-busca]", ""); pag.click("[data-acao=filtro][data-filtro=todos]"); pag.wait_for_timeout(300)
    pag.click("[data-acao=menu]"); pag.wait_for_selector("[data-escolha=duplicar]"); pag.click("[data-escolha=duplicar]")
    pag.wait_for_selector("[data-acao=cliente]"); pag.wait_for_timeout(500)
    ok("Maria Souza" in pag.inner_text("body"), "duplicar abre a cópia no editor")

    print("Configurações")
    ir(pag, "#/configuracoes")
    pag.wait_for_selector("input[name=orcValidadeDias]")
    pag.fill("input[name=orcValidadeDias]", "10"); pag.fill("input[name=orcGarantia]", "90 dias")
    pag.click("#form-config [type=submit]"); pag.wait_for_timeout(1000)
    ir(pag, "#/configuracoes"); pag.wait_for_selector("input[name=orcValidadeDias]")
    ok(pag.input_value("input[name=orcValidadeDias]") == "10" and pag.input_value("input[name=orcGarantia]") == "90 dias", "padrões do orçamento salvos")

    print("Técnico não vê a ferramenta")
    nav.close()

    nav2 = p.chromium.launch()
    c2 = nav2.new_context(viewport={"width": 390, "height": 800}); c2.add_init_script(path="testes/telas/sem-aviso.js")
    t = c2.new_page(); entrar(t, "tecnico@meutecnico.app"); ir(t, "#/ferramentas")
    ok(t.locator("a.ferramenta", has_text="Orçamento").count() == 0, "técnico não vê Orçamento")
    nav2.close()

print("\nErros de console:", erros[:5])
ok(len(erros) == 0, "sem erros no console")
print("\nFALHAS:" if falhas else "\nTUDO OK", falhas or "")
sys.exit(1 if falhas else 0)
