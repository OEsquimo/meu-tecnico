"""
PACOTE 56 (modo demonstração): Prestadores — ajustes de tela.
Filtros numa linha, detalhe empilhado (sem "Empresa" repetida), "Serviço pedido" como campo que abre a lista por cima.
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote56.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from _local import escolher_local
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email):
    pag = nav.new_page(viewport={"width": 360, "height": 740})
    pag.add_init_script(path='testes/telas/sem-aviso.js')
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    return pag, erros


def trocar(pag, email):
    pag.evaluate("import('/js/nucleo/sessao.js').then((m) => m.sairDaSessao())"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)


def ir(pag, h):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)


def texto(pag):
    return pag.inner_text("#conteudo").replace("\xa0", " ")


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Instalação')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Campinas")
    a.fill("input[name=whatsapp]", "19999990000")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)

    # tela do próprio prestador: dados empilhados
    ok(a.locator(".dados--empilhados").count() == 1, "tela do prestador usa a lista empilhada")
    caixa = a.locator(".dados--empilhados dd").first.bounding_box()
    ok(caixa is not None and caixa["width"] > 250, f"valor ocupa a largura toda (largura {caixa and round(caixa['width'])})")

    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/prestadores")
    caixas = [a.locator(".chips--linha .botao").nth(i).bounding_box() for i in range(3)]
    ok(all(c is not None for c in caixas) and len({round(c["y"]) for c in caixas}) == 1, "Todos, Ligados e Pausados na mesma linha (360 px)")
    ok(max(c["width"] for c in caixas) - min(c["width"] for c in caixas) < 3, "os 3 botões têm a mesma largura")
    ok(a.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "sem rolagem para o lado")
    a.locator(".item-lista").first.click(); a.wait_for_timeout(1200)
    ok(a.locator(".dados--empilhados").count() == 1, "detalhe do dono usa a lista empilhada")
    nomes = [n.strip() for n in a.locator(".dados--empilhados dt").all_inner_texts()]
    ok("Empresa" in nomes, "nome do prestador diferente da empresa: mostra a linha Empresa")
    empresa = a.locator(".dados--empilhados dt:has-text('Empresa') + dd").inner_text().strip()
    # o prestador passa a usar o próprio nome da empresa: a linha repetida some
    trocar(a, "demo@meutecnico.app")
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", empresa)
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/prestadores"); a.locator(".item-lista").first.click(); a.wait_for_timeout(1200)
    nomes = [n.strip() for n in a.locator(".dados--empilhados dt").all_inner_texts()]
    ok("Empresa" not in nomes and "E-mail do administrador" in nomes, "nome igual ao da empresa: a linha Empresa some e o resto continua")

    # seleção do serviço (Pacote 56; desde o Pacote 57 escolhe vários e só da lista dos prestadores Ligados)
    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    ok(a.locator("#form-op select[name=servico], #form-op input[name=servico][type=text]").count() == 0, "serviço não é campo de digitar com sugestão embaixo")
    ok(a.inner_text("#texto-servico").strip() == "+ Adicionar serviço", "campo fechado mostra '+ Adicionar serviço'")
    a.click("#form-op [type=submit]"); a.wait_for_timeout(500)
    ok("Escolha pelo menos um serviço" in texto(a), "sem escolher, avisa no campo")
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] [data-busca]"); a.wait_for_timeout(300)
    itens = a.locator("dialog[open] .lista-opcoes__item[data-valor]").all_inner_texts()
    ok("Limpeza de ar condicionado" in [i.strip() for i in itens] and "Instalação de ar condicionado" in [i.strip() for i in itens] and len(itens) == 3, f"lista mostra os 3 serviços fixos de ar condicionado (Pacote 62 tirou os outros equipamentos) ({len(itens)})")
    caixa = a.locator("dialog[open]").bounding_box()
    ok(caixa["y"] + caixa["height"] >= 735 and caixa["width"] >= 358, "lista sobe de baixo, na largura da tela")
    a.fill("dialog[open] [data-busca]", "inst"); a.wait_for_timeout(200)
    itens = [i.strip() for i in a.locator("dialog[open] .lista-opcoes__item[data-valor]").all_inner_texts()]
    ok(any(i.startswith("Instalação") for i in itens) and "Limpeza de ar condicionado" not in itens, "busca filtra sem acento nem maiúscula")
    a.fill("dialog[open] [data-busca]", "Troca de capacitor"); a.wait_for_timeout(200)
    ok(a.locator("dialog[open] .lista-opcoes__item--extra").count() == 1 and a.locator("dialog[open] .lista-opcoes__item[data-valor]:not(.lista-opcoes__item--extra)").count() == 0, "serviço fora da lista pode ser digitado como 'Outro serviço' (Pacote 60)")
    a.fill("dialog[open] [data-busca]", ""); a.wait_for_timeout(200)
    a.locator("dialog[open] .lista-opcoes__item[data-valor='Limpeza de ar condicionado']").click(); a.wait_for_timeout(400)
    ok(a.locator("dialog[open]").count() == 0 and a.locator("[data-servicos-escolhidos] button:has-text('Limpeza')").count() == 1, "escolher fecha a lista e mostra o serviço como etiqueta")
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] [data-busca]")
    itens = [i.strip() for i in a.locator("dialog[open] .lista-opcoes__item[data-valor]").all_inner_texts()]
    ok("Limpeza de ar condicionado" not in itens, "serviço já escolhido sai da lista")
    a.keyboard.press("Escape"); a.wait_for_timeout(300)
    a.click("[data-servicos-escolhidos] button:has-text('Limpeza')"); a.wait_for_timeout(300)
    ok(a.locator("[data-servicos-escolhidos]").count() == 0, "tocar na etiqueta tira o serviço")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
