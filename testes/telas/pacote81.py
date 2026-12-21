"""
PACOTE 81 — Tipos de serviço em duas telas: 1) só as áreas/equipamentos; 2) ao tocar, os serviços dele (linhas compactas).
 A) Administrador: lista só com equipamentos e contagens; tela do equipamento ("Nome · preço", ⋮, quadrado, Desativados no fim,
    "+ Serviço", ⋮ do topo); voltar/salvar/excluir voltam para o equipamento; rótulo "Área e equipamento".
 B) Dono: mesma navegação, sem preço.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote81.py
"""
from urllib.parse import quote
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1&curtos=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def menu(pag, botao, rotulo):
    botao.click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text=rotulo).first.click(); pag.wait_for_timeout(500)


def entrar(nav, email):
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(path='testes/telas/sem-aviso.js')
    pag = ctx.new_page(); pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)
    return pag


erros = []
with sync_playwright() as p:
    nav = p.chromium.launch()
    pag = entrar(nav, "demo@meutecnico.app")
    ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(1200))

    # ---------------- A) administrador ----------------
    ir("/tipos-servico")
    # Geladeira com 1 serviço desativado, para ver a contagem
    pag.click("text=+ Adicionar área ou equipamento"); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Geladeira").first.click(); pag.wait_for_timeout(4500)
    ok("#/tipos-servico/area/Geladeira" in pag.url and pag.inner_text("#titulo-da-tela") == "Geladeira", "adicionar equipamento abre os serviços dele")
    pag.locator('[data-servico="Troca de compressor"] [data-acao=alternar]').click(); pag.wait_for_timeout(900)
    ir("/tipos-servico")
    t = pag.inner_text("#conteudo")
    ok(pag.locator(".item-lista").count() >= 2 and "Limpeza" not in t and "R$" not in t, "tela principal: só equipamentos, nenhum serviço nem preço")
    ok(pag.locator(".item-lista", has_text="Geladeira").inner_text().count("desativado") == 1 and "1 desativado" in t, "cada equipamento mostra 'N serviços · M desativado(s)'")
    ok(pag.locator("text=+ Adicionar área ou equipamento").count() == 1 and pag.locator("text=Serviços por equipamento").count() == 0, "botão '+ Adicionar área ou equipamento' (e nada de tela duplicada)")
    pag.locator(".item-lista", has_text="Ar condicionado").click(); pag.wait_for_timeout(1200)
    t = pag.inner_text("#conteudo").replace("\xa0", " ")
    ok(pag.inner_text("#titulo-da-tela") == "Ar condicionado" and "Limpeza · R$ 150,00" in t, "tocar no equipamento: serviços em uma linha 'Nome · preço'")
    ok("Retorno" not in t.split("Retorno e duração")[0] and "min" not in t.split("Retorno e duração")[0], "as linhas não trazem retorno nem duração")
    ok("Retorno e duração de cada serviço aparecem ao tocar em ⋮ → Editar." in t, "nota explica onde ver retorno e duração")
    ok(pag.locator('[data-acao=menu-equipamento]').count() == 1 and pag.locator('a:has-text("+ Serviço")').count() == 1, "⋮ do topo (equipamento) e '+ Serviço' fixo embaixo")
    # desativar Instalação -> vai para o fim, sob "Desativados"
    pag.locator('[data-servico="Instalação"] [data-acao=alternar]').click(); pag.wait_for_timeout(900)
    nomes = pag.locator(".servico-linha").evaluate_all("els => els.map(e => e.dataset.servico + (e.classList.contains('servico-linha--desativado') ? '#off' : ''))")
    ok(nomes[-1] == "Instalação#off" and "DESATIVADOS" in pag.inner_text("#conteudo").upper(), f"desativado vai para o fim, sob 'Desativados' ({nomes})")
    pag.locator('[data-servico="Instalação"] [data-acao=alternar]').click(); pag.wait_for_timeout(900)
    # Editar: rótulo, voltar e salvar voltam ao equipamento
    menu(pag, pag.locator('[data-servico="Limpeza"] [data-acao=menu-servico]'), "Editar"); pag.wait_for_selector("#form-tipo")
    ok("Área e equipamento" in pag.inner_text("#form-tipo") and "Gera retorno" in pag.inner_text("#form-tipo"), "Editar serviço: campo 'Área e equipamento' e retorno/duração aqui")
    ok(pag.get_attribute("[aria-label=Voltar]", "href").endswith("#/tipos-servico/area/Ar%20condicionado"), "Voltar do formulário leva ao equipamento")
    pag.click("#form-tipo [type=submit]"); pag.wait_for_timeout(1200)
    ok("/area/Ar%20condicionado" in pag.url and pag.inner_text("#titulo-da-tela") == "Ar condicionado", "salvar volta para os serviços do equipamento")
    # equipamento com 1 serviço: excluir o último volta à lista
    ir("/tipos-servico")
    pag.click("text=+ Adicionar área ou equipamento"); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Outra área").first.click(); pag.wait_for_selector("dialog[open] [data-texto]")
    pag.fill("dialog[open] [data-texto]", "Elétrica"); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_selector("#form-tipo")
    ok(pag.input_value("input[name=equipamento]") == "Elétrica", "área nova (ex.: Elétrica) abre o formulário do primeiro serviço")
    pag.fill("input[name=nome]", "Troca de disjuntor"); pag.click("#form-tipo [type=submit]"); pag.wait_for_timeout(1500)
    ok(pag.inner_text("#titulo-da-tela") == "Elétrica" and "Troca de disjuntor · a combinar" in pag.inner_text("#conteudo"), "serviço sem preço aparece 'a combinar'")
    pag.locator('[data-servico="Troca de disjuntor"] a').click(); pag.wait_for_selector("#form-tipo")
    pag.click("[data-acao=excluir]"); pag.wait_for_selector("dialog[open] [data-resposta=sim]"); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(1500)
    ok(pag.url.endswith("#/tipos-servico") and pag.locator(".item-lista", has_text="Elétrica").count() == 0, "excluir o último serviço do equipamento volta à lista")

    # ---------------- B) dono ----------------
    pag = entrar(nav, "dono@meutecnico.app")
    ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(1200))
    ir("/dono/tipos-servico")
    t = pag.inner_text("#conteudo")
    ok(pag.locator(".item-lista", has_text="Ar condicionado").count() == 1 and "Limpeza" not in t, "dono: lista só de equipamentos")
    pag.locator(".item-lista", has_text="Geladeira").click(); pag.wait_for_timeout(1200)
    t = pag.inner_text("#conteudo")
    ok(pag.inner_text("#titulo-da-tela") == "Geladeira" and "R$" not in t and "Retorno e duração" not in t and "Troca de compressor" in t, "dono: serviços do equipamento, só nomes (sem preço nem nota de retorno)")
    pag.locator('[data-servico="Troca de compressor"] [data-acao=alternar]').click(); pag.wait_for_timeout(900)
    ok(pag.locator('.servico-linha--desativado[data-servico="Troca de compressor"]').count() == 1, "dono: desativar manda para 'Desativados'")
    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
raise SystemExit(1 if falhas else 0)
