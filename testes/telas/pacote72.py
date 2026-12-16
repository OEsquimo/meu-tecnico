"""
PACOTE 72 (modo demonstração): título "Agendamento" sempre (nome do serviço dentro do bloco), "Reagendar" no menu ⋮ de UM serviço
(janela com dia e hora, aviso de técnico ocupado, serviço vai para visita nova), menu ⋮ do serviço na tela Editar serviço
(Trocar serviço / Remover serviço, no lugar do lápis) e menos espaço em branco no topo dessa tela.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote72.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from _local import clicar_acao, contar_acao, contar_menus, opcoes_do_menu, clicar_menu_servico, opcoes_menu_servico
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
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)
    ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(1200))
    texto = lambda: pag.inner_text("#conteudo")
    menu_agendado = lambda i=0: pag.locator("[data-acao=menu-linha][data-situacao=agendado]").nth(i)

    def abrir_janela(i=0):
        menu_agendado(i).click(); pag.wait_for_selector("dialog[open] .janela__opcao")
        pag.locator("dialog[open] .janela__opcao", has_text="Reagendar").first.click()
        pag.wait_for_selector("dialog[data-reagendar][open]")

    botao_sim = lambda: pag.locator("dialog[open] [data-resposta=sim]")

    # ---- 1) título e nome do serviço ----
    ir("/servico/s-hoje-1")
    ok(pag.inner_text(".titulo-tela").strip() == "Agendamento", "o título é sempre 'Agendamento' (mesmo com um serviço só)")
    ok(pag.locator(".visita-servico__nome").count() == 1 and texto().count(pag.locator(".visita-servico__nome").inner_text().strip()) == 1, "o nome do serviço aparece uma vez, dentro do bloco")
    ok(opcoes_do_menu(pag, menu_agendado()) == ["Editar", "Reagendar", "Cancelar serviço", "Excluir"], "menu ⋮ do serviço: Editar, Reagendar, Cancelar serviço, Excluir")

    # ---- 2) deixa a visita com 2 serviços de aparelhos diferentes ----
    atual = texto()
    pag.click("[data-acao=adicionar-servico]"); pag.wait_for_selector("dialog[open] .janela__opcao")
    opcoes = pag.locator("dialog[open] .janela__opcao")
    outro = next(i for i in range(opcoes.count()) if "Cadastrar" not in opcoes.nth(i).inner_text() and opcoes.nth(i).inner_text().split("\n")[0].split(" · ")[0] not in atual.split("Aparelhos e serviços")[1][:80])
    opcoes.nth(outro).click(); pag.wait_for_timeout(500)
    pag.locator("dialog[open] .janela__opcao").first.click(); pag.wait_for_timeout(1500)
    ok(contar_menus(pag, "agendado") == 2, "a visita agora tem 2 serviços (aparelhos diferentes)")
    url_visita = pag.url

    # ---- 3) janela: abre igual ao serviço atual, botão apagado ----
    abrir_janela(0)
    ok(botao_sim().is_disabled() and botao_sim().inner_text().strip() == "Reagendar", "abre com o dia e hora atuais e o botão Reagendar apagado")
    ok(pag.locator("dialog[open] [data-dia]").input_value() == "2026-12-16" and pag.locator("dialog[open] [data-hora]").input_value() == "14:00", "mostra o dia e a hora atuais do serviço (16/12 às 14:00)")
    ok(pag.locator("dialog[open] [data-conflito]").is_hidden(), "sem aviso quando nada mudou")
    # horário livre: o botão acende, sem aviso
    pag.fill("dialog[open] [data-dia]", "2026-12-19"); pag.fill("dialog[open] [data-hora]", "10:00"); pag.wait_for_timeout(1200)
    ok(not botao_sim().is_disabled() and botao_sim().inner_text().strip() == "Reagendar" and pag.locator("dialog[open] [data-conflito]").is_hidden(), "horário livre: o botão acende e não há aviso")
    # voltar ao horário original apaga o botão de novo
    pag.fill("dialog[open] [data-dia]", "2026-12-16"); pag.fill("dialog[open] [data-hora]", "14:00"); pag.wait_for_timeout(600)
    ok(botao_sim().is_disabled(), "voltando ao horário de antes, o botão apaga de novo")
    # técnico ocupado (Rafael Costa tem a instalação de 17/12 às 09:00; e o outro serviço desta visita, às 14:00 de hoje)
    pag.fill("dialog[open] [data-dia]", "2026-12-17"); pag.fill("dialog[open] [data-hora]", "09:00"); pag.wait_for_timeout(1500)
    aviso = pag.locator("dialog[open] [data-conflito]")
    ok(aviso.is_visible() and "Rafael Costa" in aviso.inner_text(), f"técnico ocupado: aparece o aviso ({aviso.inner_text()[:60]!r})")
    ok(botao_sim().inner_text().strip() == "Reagendar mesmo assim" and not botao_sim().is_disabled(), "o botão vira 'Reagendar mesmo assim'")
    ok(pag.locator("dialog[open]").inner_text().count("Escolher outro horário") == 0, "não existe o botão 'Escolher outro horário'")
    ok(pag.locator("dialog[open] [data-resposta=nao]").inner_text().strip() == "Fechar", "tem o botão Fechar")
    pag.click("dialog[open] [data-resposta=nao]"); pag.wait_for_timeout(500)
    ok("14:00" in texto() and pag.url == url_visita, "Fechar não muda nada")

    # ---- 4) reagendar mesmo assim: só este serviço vai para uma visita nova ----
    abrir_janela(1)
    pag.fill("dialog[open] [data-dia]", "2026-12-17"); pag.fill("dialog[open] [data-hora]", "09:00"); pag.wait_for_timeout(1500)
    pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(2200)
    ok(pag.locator(".titulo-tela").count() == 1 and "17/12/2026 às 09:00" in texto() and contar_menus(pag, "agendado") == 1, "o serviço foi para uma visita nova (17/12 às 09:00), sozinho")
    id_novo = pag.url
    ir(url_visita.split("#")[1])
    ok("16/12/2026 às 14:00" in texto() and contar_menus(pag, "agendado") == 1, "o outro serviço continua na visita antiga, no horário de antes")

    # ---- 5) visita com um serviço só: reagendar muda a própria visita ----
    ir("/servico/s-amanha")
    abrir_janela(0)
    pag.fill("dialog[open] [data-dia]", "2026-12-18"); pag.fill("dialog[open] [data-hora]", "10:30"); pag.wait_for_timeout(1200)
    ok(botao_sim().inner_text().strip() == "Reagendar", "dia livre: sem aviso")
    pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(2200)
    ok("18/12/2026 às 10:30" in texto(), "visita de um serviço só: a própria visita muda de dia e hora")

    # ---- 6) menu do serviço na tela Editar serviço ----
    ir("/servico/s-amanha/editar?so=s-amanha")
    ok(pag.locator("[data-acao=menu-servico]").count() == 1 and pag.locator("[data-acao=editar-servico], [data-acao=remover-servico]").count() == 0, "Editar serviço: o lápis virou o menu ⋮")
    ok(opcoes_menu_servico(pag) == ["Trocar serviço", "Remover serviço"], "o menu tem Trocar serviço e Remover serviço")
    larg = pag.evaluate("(() => { const t = document.querySelector('.cabecalho').getBoundingClientRect().bottom; const a = document.querySelector('#area-aparelhos').getBoundingClientRect().top; return a - t; })()")
    ok(larg <= 40, f"pouco espaço em branco entre o título e o primeiro bloco ({larg:.0f}px)")
    clicar_menu_servico(pag, "Trocar serviço"); pag.wait_for_selector("dialog[open] .janela__opcao")
    ok(pag.locator("dialog[open]").inner_text().startswith("Qual serviço?"), "Trocar serviço abre a lista de serviços")
    pag.keyboard.press("Escape"); pag.wait_for_selector("dialog[open]", state="detached")
    # remover serviço (visita fica com o aparelho, sem serviço)
    clicar_menu_servico(pag, "Remover serviço"); pag.wait_for_selector("dialog[open]")
    ok("Remover o serviço?" in pag.inner_text("dialog[open]"), "Remover serviço pede confirmação")
    pag.keyboard.press("Escape"); pag.wait_for_selector("dialog[open]", state="detached"); pag.wait_for_timeout(300)
    ok("/editar" in pag.url, "Voltar na confirmação não remove nada")
    clicar_menu_servico(pag, "Remover serviço"); pag.wait_for_selector("dialog[open]")
    pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(2000)
    ok("/editar" not in pag.url and "Informar o serviço" in texto() or "ainda não" in texto().lower() or "Serviço a definir" in texto(), "serviço removido: o aparelho continua na visita, sem serviço")

    ok(not erros, f"sem erros de JavaScript ({erros[:2]})")
    nav.close()

print("\n%d erros" % len(falhas))
raise SystemExit(1 if falhas else 0)
