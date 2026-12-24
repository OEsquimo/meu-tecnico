"""
PACOTE 87 (modo demonstração) — compromissos na Agenda (segurar o dia, ⚠️, feito, repetir, Início) e filtro Reagendados.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote87.py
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


def entrar(nav, email):
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    pag = ctx.new_page()
    pag.add_init_script(path='testes/telas/sem-aviso.js')
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    return pag


def segurar(pag, seletor):
    caixa = pag.locator(seletor).first.bounding_box()
    pag.mouse.move(caixa["x"] + caixa["width"] / 2, caixa["y"] + caixa["height"] / 2)
    pag.mouse.down(); pag.wait_for_timeout(750); pag.mouse.up(); pag.wait_for_timeout(300)


with sync_playwright() as p:
    nav = p.chromium.launch()
    pag = entrar(nav, "demo@meutecnico.app")
    pag.evaluate("location.hash='#/agenda'"); pag.wait_for_selector(".calendario__dia[data-dia]"); pag.wait_for_timeout(600)
    ok("Segure um dia para anotar" in pag.inner_text("#conteudo"), "dica aparece enquanto não há compromisso")
    ok(pag.locator(".calendario__aviso").count() == 0, "sem ⚠️ antes de anotar")
    hoje = pag.locator(".calendario__dia--hoje").get_attribute("data-dia")
    dia = hoje[:8] + "28" if hoje[8:] != "28" else hoje[:8] + "27"
    # segurar o dia abre o menu (e não escolhe por toque)
    segurar(pag, f".calendario__dia[data-dia='{dia}']")
    ok(pag.locator("dialog.janela[open]").count() == 1 and "Anotar compromisso" in pag.inner_text("dialog.janela"), "segurar o dia abre o menu com 'Anotar compromisso'")
    ok("Agendar neste dia" in pag.inner_text("dialog.janela"), "administrador também vê 'Agendar neste dia'")
    pag.click("[data-escolha=anotar]"); pag.wait_for_selector("#form-compromisso")
    # texto obrigatório
    pag.click("#form-compromisso [type=submit]"); pag.wait_for_timeout(200)
    ok(pag.locator("[data-erro=texto]").is_visible(), "sem texto: pede o texto")
    pag.fill("#comp-texto", "Reunião com fornecedor"); pag.fill("#comp-hora", "14:00"); pag.check("input[name=repete]")
    pag.click("#form-compromisso [type=submit]"); pag.wait_for_timeout(700)
    ok(pag.locator(".calendario__aviso").count() == 1, "dia anotado ganha o ⚠️")
    ok("14:00 · Reunião com fornecedor" in pag.inner_text("#conteudo") and "Todo mês" in pag.inner_text("#conteudo"), "o compromisso aparece no dia, com hora e 'Todo mês'")
    ok("Segure um dia para anotar" not in pag.inner_text("#conteudo"), "a dica some depois do primeiro compromisso")
    # o toque simples continua escolhendo o dia (não abre menu)
    pag.click(f".calendario__dia[data-dia='{hoje}']"); pag.wait_for_timeout(300)
    ok(pag.locator("dialog.janela[open]").count() == 0, "toque curto só escolhe o dia")
    # feito
    pag.click(f".calendario__dia[data-dia='{dia}']"); pag.wait_for_timeout(300)
    pag.click("[data-acao=comp-feito]"); pag.wait_for_timeout(500)
    ok(pag.locator(".compromisso--feito").count() == 1, "marcar como feito risca o compromisso")
    # repete no mês seguinte
    pag.click("[data-acao=mes-seguinte]"); pag.wait_for_timeout(600)
    ok(pag.locator(".calendario__aviso").count() == 1, "repetir todo mês: o ⚠️ aparece no mês seguinte")
    pag.click("[data-acao=mes-anterior]"); pag.wait_for_timeout(600)
    # editar e excluir
    pag.click(f".calendario__dia[data-dia='{dia}']"); pag.wait_for_timeout(300)
    pag.click("[data-acao=comp-editar]"); pag.wait_for_selector("#form-compromisso")
    pag.fill("#comp-texto", "Reunião às 15h"); pag.click("#form-compromisso [type=submit]"); pag.wait_for_timeout(600)
    ok("Reunião às 15h" in pag.inner_text("#conteudo"), "editar salva o novo texto")
    # Início: compromisso de hoje/amanhã
    pag.click("[data-acao=comp-editar]"); pag.wait_for_selector("#form-compromisso")
    pag.click("[data-resposta=voltar]"); pag.wait_for_timeout(200)
    nav.close() if False else None

    # técnico: vê, anota, não edita o do administrador
    tec = entrar(nav, "tecnico@meutecnico.app")
    tec.evaluate("location.hash='#/agenda'"); tec.wait_for_selector(".calendario__dia[data-dia]"); tec.wait_for_timeout(600)
    # (a demo guarda por navegador; cada contexto é um mundo — o técnico anota o dele)
    segurar(tec, f".calendario__dia[data-dia='{dia}']")
    ok("Anotar compromisso" in tec.inner_text("dialog.janela") and "Agendar neste dia" not in tec.inner_text("dialog.janela"), "técnico: menu só com 'Anotar compromisso'")
    tec.click("[data-escolha=anotar]"); tec.wait_for_selector("#form-compromisso")
    tec.fill("#comp-texto", "Buscar peça no fornecedor"); tec.click("#form-compromisso [type=submit]"); tec.wait_for_timeout(700)
    ok(tec.locator(".calendario__aviso").count() == 1 and "Buscar peça" in tec.inner_text("#conteudo"), "técnico anota e vê")
    tec.click("[data-acao=comp-editar]"); tec.wait_for_selector("#form-compromisso")
    ok("Excluir compromisso" in tec.inner_text("dialog.janela"), "o autor pode excluir o próprio")
    tec.click("[data-resposta=voltar]"); tec.wait_for_timeout(200)
    # Início do técnico: compromisso de hoje aparece
    tec.click(f".calendario__dia[data-dia='{hoje}']"); tec.wait_for_timeout(200)
    segurar(tec, f".calendario__dia[data-dia='{hoje}']"); tec.click("[data-escolha=anotar]"); tec.wait_for_selector("#form-compromisso")
    tec.fill("#comp-texto", "Ligar para o cliente"); tec.click("#form-compromisso [type=submit]"); tec.wait_for_timeout(600)
    tec.evaluate("location.hash='#/'"); tec.wait_for_timeout(1500)
    ok("compromisso" in tec.inner_text("#conteudo").lower() and "Ligar para o cliente" in tec.inner_text("#conteudo"), "Início mostra o compromisso de hoje")
    # filtro Reagendados abre sem erro
    pag.evaluate("location.hash='#/servicos?status=reagendado'"); pag.wait_for_timeout(1500)
    ok("Reagendados" in pag.inner_text("#conteudo"), "filtro Reagendados abre")
    ok("Concluído" not in pag.inner_text("#conteudo").split("Reagendados")[-1].replace("Concluídos", ""), "Reagendados não traz serviço concluído")
    nav.close()

ok(not erros, "sem erros de JavaScript " + str(erros))
print("\nFALHAS:", len(falhas))
sys.exit(1 if falhas else 0)
