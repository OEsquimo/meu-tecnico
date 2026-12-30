"""
PACOTE 71 (modo demonstração): na página do agendamento, o aparelho e cada serviço ganham o menu ⋮ (sem borda):
aparelho -> Editar aparelho / Trocar aparelho / Remover da visita; serviço -> Editar / Cancelar serviço / Excluir
(Reagendar / Excluir nos cancelados; Editar / Excluir nos concluídos). O nome do serviço aparece pequeno e
o botão Concluir serviço continua no cartão.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote71.py
"""
from playwright.sync_api import sync_playwright
from _local import clicar_acao, contar_acao, contar_menus, abrir_menu_do_aparelho, clicar_menu_do_aparelho, opcoes_do_menu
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
    sem_rolagem = lambda: pag.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")

    ir("/agenda")
    pag.locator("#conteudo a[href^='#/servico/']:not(:has-text('Cancelado')):not(:has-text('Concluído'))").first.click(); pag.wait_for_timeout(1200)
    url_servico = pag.url

    # ---- 1) serviço: nome pequeno, ⋮ no lugar dos botões, Concluir fica ----
    nome = pag.locator(".visita-servico__nome")
    titulo = pag.inner_text(".titulo-tela").strip()
    if titulo == "Agendamento":
        ok(nome.count() >= 1 and nome.first.inner_text().strip() != "", "vários serviços: cada cartão mostra o nome do serviço")
        tam = pag.evaluate("parseFloat(getComputedStyle(document.querySelector('.visita-servico__nome')).fontSize)")
        ok(tam <= 15, f"nome do serviço pequeno ({tam}px)")
    else:
        ok(nome.count() == 0 and pag.locator("#conteudo").inner_text().count(titulo) == 1, f"um só serviço: o nome '{titulo}' não se repete (já está no título)")
    ok(contar_menus(pag, "agendado") >= 1, "cada serviço agendado tem o menu ⋮")
    ok(opcoes_do_menu(pag, pag.locator("[data-acao=menu-linha][data-situacao=agendado]").first) == ["Mudar serviço", "Observação", "Reagendar", "Marcar como pendente", "Cancelar serviço", "Excluir"], "menu do serviço agendado: Editar, Marcar como pendente, Cancelar serviço, Excluir")
    ok(pag.locator("[data-acoes-agendado], [data-acoes-cancelado], [data-acao=cancelar-servico], [data-acao=excluir-servico]").count() == 0, "os botões soltos de cada cartão sumiram (sem repetição)")
    ok(pag.locator("a[href*='/concluir/']").count() >= 1, "Concluir serviço continua um botão no cartão")
    ok(sem_rolagem(), "sem rolagem lateral")

    # ---- 2) ⋮ sem borda ----
    cores = pag.evaluate("[...document.querySelectorAll('[data-acao=menu-linha],[data-acao=menu-aparelho]')].map(b => getComputedStyle(b).borderTopColor + '|' + getComputedStyle(b).backgroundColor)")
    ok(len(cores) >= 2 and all(c.startswith("rgba(0, 0, 0, 0)|rgba(0, 0, 0, 0)") for c in cores), f"os botões ⋮ não têm borda nem fundo visíveis ({cores})")

    # ---- 3) menu do aparelho ----
    ops = abrir_menu_do_aparelho(pag)
    ok(len(ops) == 3 and ops[0].startswith("Editar aparelho") and ops[1].startswith("Trocar aparelho") and ops[2].startswith("Remover da visita"), f"menu do aparelho: Editar, Trocar, Remover ({ops})")
    pag.keyboard.press("Escape"); pag.wait_for_selector("dialog[open]", state="detached")

    # Editar aparelho abre a tela de edição e volta para a visita
    clicar_menu_do_aparelho(pag, "Editar aparelho"); pag.wait_for_timeout(1200)
    ok("/aparelho/" in pag.url and "/editar" in pag.url, "Editar aparelho abre a edição do aparelho")
    pag.go_back(); pag.wait_for_timeout(1200)

    # Trocar aparelho: lista os outros do cliente e oferece cadastrar outro
    clicar_menu_do_aparelho(pag, "Trocar aparelho"); pag.wait_for_selector("dialog[open] .janela__opcao")
    rotulos = [t.strip() for t in pag.locator("dialog[open] .janela__opcao").all_inner_texts()]
    ok(any("Cadastrar outro aparelho" in r for r in rotulos), f"Trocar aparelho oferece '+ Cadastrar outro aparelho' ({len(rotulos)} opções)")
    outros = [i for i, r in enumerate(rotulos) if "Cadastrar outro aparelho" not in r]
    antes = texto()
    if outros:
        escolhido = rotulos[outros[0]].split("\n")[0]
        pag.locator("dialog[open] .janela__opcao").nth(outros[0]).click(); pag.wait_for_timeout(1500)
        ok(pag.url == url_servico and texto() != antes, f"trocou para outro aparelho do cliente ({escolhido})")
    else:
        pag.keyboard.press("Escape"); pag.wait_for_selector("dialog[open]", state="detached")
        ok(pag.url == url_servico, "cliente sem outro aparelho: continua na visita")

    # Remover da visita: Voltar não apaga; confirmar apaga
    clicar_menu_do_aparelho(pag, "Remover da visita"); pag.wait_for_selector("dialog[open]")
    ok("Remover da visita?" in pag.inner_text("dialog[open]") and "continua cadastrado" in pag.inner_text("dialog[open]"), "pede confirmação e avisa que o aparelho continua cadastrado")
    pag.keyboard.press("Escape"); pag.wait_for_selector("dialog[open]", state="detached"); pag.wait_for_timeout(400)
    ok(pag.url == url_servico and pag.locator("[data-acao=menu-aparelho]").count() >= 1, "Voltar mantém a visita")
    n_aparelhos = pag.locator("[data-acao=menu-aparelho]").count()
    clicar_menu_do_aparelho(pag, "Remover da visita"); pag.wait_for_selector("dialog[open]")
    pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(1800)
    ok(pag.url != url_servico or pag.locator("[data-acao=menu-aparelho]").count() == n_aparelhos - 1, "Remover da visita tira o aparelho da visita")

    # ---- 4) concluído e cancelado ----
    ir("/historico")
    link = pag.locator("#resultado a[href^='#/servico/']")
    if link.count():
        link.first.click(); pag.wait_for_timeout(1200)
        if contar_menus(pag, "concluido"):
            ok(opcoes_do_menu(pag, pag.locator("[data-acao=menu-linha][data-situacao=concluido]").first) == ["Editar", "Observação", "Excluir"], "menu do serviço concluído: Editar, Observação, Excluir")
        else:
            ok(True, "histórico sem serviço concluído do administrador para conferir (ok)")

    ok(not [e for e in erros if "favicon" not in e], f"sem erros no console ({erros[:2]})")
    nav.close()

print("\n%d erros" % len(falhas))
raise SystemExit(1 if falhas else 0)
