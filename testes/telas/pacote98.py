"""
PACOTE 98 (demonstração): custos por categoria — várias linhas (Material, Combustível, Ajudante, Outros), editar/remover linha,
linhas no serviço concluído (VALORES), Editar → Custos e 'Custos por categoria' no Financeiro.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote98.py
"""
import re, sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email):
    pag = nav.new_page(viewport={"width": 360, "height": 740})
    pag.add_init_script(path="testes/telas/sem-aviso.js")
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    return pag, erros


def ir(pag, h, espera=1200):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(espera)


def texto(pag):
    return pag.inner_text("body")


def aparelho(pag):
    sel = pag.locator("select[name=aparelhoId]")
    if sel.count() and sel.input_value() == "":
        sel.select_option(index=1)


def adicionar(pag, categoria, valor, descricao=""):
    pag.click("dialog [data-acao=adicionar-linha]"); pag.wait_for_timeout(150)
    pag.click(f"dialog [data-acao=categoria][data-id={categoria}]"); pag.wait_for_timeout(150)
    pag.fill("dialog #custo-valor", valor)
    if descricao:
        pag.fill("dialog #custo-descricao", descricao)
    pag.click("dialog [data-form-custo] [type=submit]"); pag.wait_for_timeout(200)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")

    print("Janela de custos")
    ir(a, "/concluir/s-semana"); a.wait_for_selector("#form-concluir")
    a.click("[data-acao=abrir-custo]"); a.wait_for_selector("dialog")
    a.click("dialog [data-acao=adicionar-linha]"); a.wait_for_timeout(150)
    ok([t.strip() for t in a.locator("dialog .janela__opcao").all_inner_texts()] == ["Material", "Combustível", "Ajudante", "Outros"], "menu de categorias: Material, Combustível, Ajudante, Outros")
    a.click("dialog [data-acao=voltar]"); a.wait_for_timeout(150)
    adicionar(a, "material", "120", "Tubo e suporte")
    adicionar(a, "combustivel", "40")
    adicionar(a, "ajudante", "150")
    adicionar(a, "outros", "7")
    j = a.inner_text("dialog")
    ok("Material · Tubo e suporte" in j and "Combustível" in j and "Ajudante" in j and "Outros" in j, "quatro linhas na lista (descrição só quando existe)")
    ok(re.search(r"Custo total\s+R\$\s*317,00", j) is not None, "Custo total = soma (317,00)")
    a.locator("dialog [data-acao=remover-linha]").nth(3).click(); a.wait_for_timeout(150)
    ok("Outros" not in a.inner_text("dialog") and re.search(r"Custo total\s+R\$\s*310,00", a.inner_text("dialog")) is not None, "× remove a linha e o total se ajusta (310,00)")
    a.locator("dialog [data-acao=editar-linha]").first.click(); a.wait_for_timeout(150)
    ok("Editar custo: Material" in a.inner_text("dialog") and a.input_value("dialog #custo-valor") == "120,00" and a.input_value("dialog #custo-descricao") == "Tubo e suporte", "tocar na linha abre o formulário preenchido")
    a.fill("dialog #custo-valor", "100"); a.click("dialog [data-form-custo] [type=submit]"); a.wait_for_timeout(200)
    ok(re.search(r"Custo total\s+R\$\s*290,00", a.inner_text("dialog")) is not None, "editar a linha atualiza o total (290,00)")
    a.click("dialog [data-acao=cancelar]"); a.wait_for_timeout(300)
    ok(not a.locator("[data-custo-resumo]").is_visible(), "Cancelar não guarda nada")
    a.click("[data-acao=abrir-custo]"); a.wait_for_selector("dialog")
    adicionar(a, "material", "100", "Tubo"); adicionar(a, "ajudante", "150"); adicionar(a, "combustivel", "40")
    a.click("dialog [data-acao=salvar]"); a.wait_for_timeout(300)
    aparelho(a)
    a.click("#form-concluir [type=submit]"); a.wait_for_timeout(1200)
    if a.locator("dialog", has_text="Guardar como custo padrão").count():
        a.locator("dialog [data-resposta=nao]").click(); a.wait_for_timeout(900)
    if a.locator("dialog", has_text="pendente").count():
        a.locator("dialog [data-resposta=nao]").click(); a.wait_for_timeout(800)

    print("Serviço concluído: VALORES e Editar → Custos")
    ir(a, "/servico/s-semana", 1500)
    a.locator("summary", has_text="Ver detalhes").first.click(); a.wait_for_timeout(300)
    v = a.locator("[data-bloco-detalhe=Valores]").inner_text()
    ok(all(x in v for x in ["Material", "Combustível", "Ajudante", "Custo total", "Lucro"]), f"VALORES mostra uma linha por categoria, Custo total e Lucro ({v!r})")
    ok(re.search(r"Custo total\s+R\$\s*290,00", v) is not None, "Custo total = 290,00")
    a.locator("[data-acao=menu-linha]").first.click(); a.wait_for_timeout(300)
    a.locator("dialog .janela__opcao", has_text="Editar").first.click(); a.wait_for_timeout(300)
    ok([t.strip() for t in a.locator("dialog .janela__opcao").all_inner_texts()].count("Custos") == 1, "menu Editar tem a opção 'Custos'")
    a.locator("dialog .janela__opcao", has_text="Custos").click(); a.wait_for_selector("dialog [data-acao=salvar]")
    ok("Lucro" in a.inner_text("dialog") and "Valor do serviço" in a.inner_text("dialog"), "administrador vê valor e lucro na janela")
    a.locator("dialog [data-acao=remover-linha]").nth(2).click(); a.wait_for_timeout(150)   # tira o Combustível
    a.click("dialog [data-acao=salvar]"); a.wait_for_timeout(1200)
    a.locator("summary", has_text="Ver detalhes").first.click(); a.wait_for_timeout(300)
    v = a.locator("[data-bloco-detalhe=Valores]").inner_text() if a.locator("[data-bloco-detalhe=Valores]").count() else ""
    if "Material" not in v:
        a.locator("summary", has_text="Ver detalhes").first.click(); a.wait_for_timeout(300)
        v = a.locator("[data-bloco-detalhe=Valores]").inner_text()
    ok("Combustível" not in v and re.search(r"Custo total\s+R\$\s*250,00", v) is not None, "depois de salvar, o serviço mostra o novo custo (250,00)")

    print("Financeiro por categoria")
    ir(a, "/financeiro"); a.wait_for_selector(".painel-numeros")
    a.locator("[data-acao=aba]").last.click(); a.wait_for_timeout(1200)
    cat = a.locator("[data-custos-categoria]")
    ok(cat.count() == 1, "bloco 'Custos por categoria' aparece")
    c = cat.inner_text()
    ok("Ajudante" in c and "Material" in c and "Combustível" not in c, "só as categorias usadas")
    ok(c.index("Ajudante") < c.index("Material"), "maior custo primeiro")
    ok(a.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "sem rolagem horizontal")
    ok(not ea, f"sem erros de JavaScript ({ea})")
    a.close(); nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
