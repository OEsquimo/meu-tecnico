"""
PACOTE 72 (modo demonstração): título "Agendamento" sempre (nome do serviço dentro do bloco), "Reagendar" no menu ⋮ de UM serviço
(mesmo fluxo do serviço cancelado: calendário, horário vago e técnicos livres, sem cliente; serviço vai para visita nova), menu ⋮ do serviço na tela Editar serviço
(Trocar serviço / Remover serviço, no lugar do lápis) e menos espaço em branco no topo dessa tela.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote72.py
"""
import sys, os, re
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from _quando import escolher_quando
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

    # ---- 1) título e nome do serviço ----
    ir("/servico/s-hoje-1")
    ok(pag.inner_text(".titulo-tela").strip() == "Agendamento", "o título é sempre 'Agendamento' (mesmo com um serviço só)")
    ok(pag.locator(".visita-servico__nome").count() == 1 and texto().count(pag.locator(".visita-servico__nome").inner_text().strip()) == 1, "o nome do serviço aparece uma vez, dentro do bloco")
    ok(opcoes_do_menu(pag, menu_agendado()) == ["Mudar serviço", "Observação", "Reagendar", "Marcar como pendente", "Cancelar serviço", "Excluir"], "menu ⋮ do serviço: Editar, Observação, Reagendar, Marcar como pendente, Cancelar serviço, Excluir")

    # ---- 2) deixa a visita com 2 serviços de aparelhos diferentes ----
    atual = texto()
    pag.click("[data-acao=adicionar-servico]"); pag.wait_for_selector("dialog[open] .janela__opcao")
    opcoes = pag.locator("dialog[open] .janela__opcao")
    outro = next(i for i in range(opcoes.count()) if "Cadastrar" not in opcoes.nth(i).inner_text() and opcoes.nth(i).inner_text().split("\n")[0].split(" · ")[0] not in atual.split("Aparelhos e serviços")[1][:80])
    opcoes.nth(outro).click(); pag.wait_for_timeout(500)
    pag.locator("dialog[open] .janela__opcao").first.click(); pag.wait_for_timeout(1500)
    ok(contar_menus(pag, "agendado") == 2, "a visita agora tem 2 serviços (aparelhos diferentes)")
    url_visita = pag.url
    quando_antigo = re.search(r"\d\d/\d\d/\d{4} às \d\d:\d\d", texto()).group(0)  # a visita de demonstração é marcada em relação a HOJE: não fixar a data

    # ---- 3) Reagendar abre o mesmo fluxo do serviço cancelado: calendário, horário vago e técnicos livres; sem cliente ----
    menu_agendado(1).click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Reagendar").first.click(); pag.wait_for_timeout(1500)
    ok("reagendar=1" in pag.url and pag.inner_text(".titulo-tela").strip() == "Reagendar serviço", "Reagendar abre a tela 'Reagendar serviço'")
    ok(pag.locator("#area-cliente").inner_text().strip() == "" and "Cliente" not in texto().split("Quando")[0], "a tela não mostra nem busca o cliente (ele já é conhecido)")
    ok("Aparelhos e serviços" not in texto(), "sem a lista de aparelhos e serviços (só dia, hora e técnicos)")
    ok(pag.locator("#area-quando .seletor__mes").count() == 1, "calendário do mês na tela")
    pag.click("#botao-salvar"); pag.wait_for_timeout(1000)
    ok("reagendar=1" in pag.url and "Nada mudou" in pag.inner_text("body"), "salvar sem mudar nada só avisa 'Nada mudou'")

    # ---- 4) dia com horário vago + técnico livre: só este serviço vai para uma visita nova ----
    escolher_quando(pag, "2031-07-10", "10:00", tecnico="Rafael"); pag.wait_for_timeout(500)
    pag.click("#botao-salvar"); pag.wait_for_selector("dialog[open]")
    ok("Só " in pag.inner_text("dialog[open]") and "continua" in pag.inner_text("dialog[open]"), "pergunta confirmando que só este serviço muda e o outro continua")
    pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(2200)
    ok("/editar" not in pag.url and "10/07/2031 às 10:00" in texto() and contar_menus(pag, "agendado") == 1, "o serviço foi para uma visita nova (21/12 às 10:00), sozinho")
    ir(url_visita.split("#")[1])
    ok(quando_antigo in texto() and contar_menus(pag, "agendado") == 1, "o outro serviço continua na visita antiga, no horário de antes")

    # ---- 5) visita com um serviço só: a própria visita muda de dia e hora ----
    ir("/servico/s-amanha")
    menu_agendado(0).click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Reagendar").first.click(); pag.wait_for_timeout(1500)
    escolher_quando(pag, "2031-07-11", "09:00", tecnico="Rafael"); pag.wait_for_timeout(500)
    pag.click("#botao-salvar"); pag.wait_for_timeout(2200)
    ok("/editar" not in pag.url and "11/07/2031 às 09:00" in texto(), "visita de um serviço só: muda de dia e hora, sem perguntar nada")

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
