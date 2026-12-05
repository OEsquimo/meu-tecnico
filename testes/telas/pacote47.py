"""
PACOTE 47 (modo demonstração): Folgas da equipe (Administrativa > Equipe > Folgas da equipe).
Calendário da equipe (número), lista de funcionários, tela de uma pessoa (ponto vermelho), marcar folga (período e toda semana),
aviso de agendamentos, toda a equipe (feriado), remover, "trabalhar só neste dia"; a Agenda não mostra folga; técnico de folga
não é oferecido no seletor de horário.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote47.py
"""
from datetime import date, timedelta
from playwright.sync_api import sync_playwright
BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


hoje = date.today()
iso = lambda d: d.isoformat()

with sync_playwright() as p:
    nav = p.chromium.launch()
    pag = nav.new_page(viewport={"width": 390, "height": 844}); pag.add_init_script(path='testes/telas/sem-aviso.js')
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(800)
    ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(1200))
    def dia(d): return pag.locator(f"#conteudo .calendario__dia[data-iso='{iso(d)}']")
    def ao_mes(d):
        for _ in range(3):
            if dia(d).count() == 1: return
            pag.click("[data-acao=mes-seguinte]"); pag.wait_for_timeout(700)
    def fechar_aviso_se_houver():
        if pag.locator("dialog:has-text('Já há')").count():
            pag.click("dialog:has-text('Já há') [data-resposta=sim]"); pag.wait_for_timeout(1500)

    # ---- 1) a Agenda não tem nada de folga ----
    ir("/agenda")
    ok(pag.locator("#botao-marcar-folga").count() == 0 and pag.locator(".calendario .calendario__folga").count() == 0, "Agenda: sem botão de folga e sem marca de folga")
    ok("folga" not in pag.inner_text("#conteudo").lower(), "Agenda: nenhuma menção a folga")

    # ---- 2) Equipe: botão novo abaixo de Novo funcionário ----
    ir("/equipe")
    textos = [b.inner_text().strip() for b in pag.locator("#conteudo a.botao").all()]
    ok(textos[:2] == ["Novo funcionário", "Folgas da equipe"], f"Equipe: 'Folgas da equipe' logo abaixo de 'Novo funcionário' ({textos[:2]})")
    pag.click("a.botao:has-text('Folgas da equipe')"); pag.wait_for_timeout(1500)
    ok(pag.url.endswith("#/folgas"), "o botão abre a tela Folgas da equipe")

    # ---- 3) tela da equipe ----
    t = pag.inner_text("#conteudo")
    ok(pag.locator("#conteudo .calendario").count() == 1, "tem o calendário")
    ok("Toda a equipe" in t and "Marcar para toda a equipe" in t, "cartão 'Toda a equipe' com o botão")
    ok("Funcionários" in t and "Você" in t and "Rafael Costa" in t, "lista de funcionários: Você e os técnicos")
    ok(t.count("Trabalha hoje") >= 2, "todos 'Trabalha hoje' no começo")
    ok(pag.locator(".calendario .calendario__folga").count() == 0, "sem folgas: calendário sem marcas")
    ok("Todos trabalham neste dia" in t, "dia escolhido sem folga: 'Todos trabalham neste dia'")

    # ---- 4) uma pessoa: marcar férias de hoje até hoje+6 (Rafael tem agendamento hoje) ----
    fim = hoje + timedelta(days=6)
    pag.click("a.item-lista:has-text('Rafael Costa')"); pag.wait_for_timeout(1500)
    ok("#/folgas/" in pag.url and pag.locator("h1:has-text('Rafael Costa')").count() >= 1, "tocar na pessoa abre as folgas dela")
    ok("Nenhuma folga marcada" in pag.inner_text("#conteudo") and "Rafael Costa trabalha neste dia" in pag.inner_text("#conteudo"), "sem folga: 'Nenhuma folga marcada' e 'trabalha neste dia'")
    pag.click("#botao-marcar-folga"); pag.wait_for_selector("dialog.janela--folga[open]")
    d = pag.inner_text("dialog")
    ok("Folga de Rafael Costa" in d and all(x in d for x in ("Folga", "Férias", "Licença", "Atestado", "Outro")), "janela: Folga de Rafael Costa, com os motivos")
    ok("Repetir toda semana" in d and "Primeiro dia" in d and "Último dia" in d, "janela: primeiro dia, último dia e 'Repetir toda semana'")
    ok(pag.input_value("dialog input[name=de]") == iso(hoje), "primeiro dia = dia escolhido")
    ok(pag.locator("dialog [data-parte=dias]").is_hidden(), "dias da semana escondidos")
    pag.locator("dialog input[name=tipo][value=ferias]").check(force=True)
    pag.fill("dialog input[name=ate]", iso(fim))
    pag.click("dialog button[type=submit]"); pag.wait_for_timeout(900)
    d = pag.inner_text("dialog:has-text('Já há')") if pag.locator("dialog:has-text('Já há')").count() else ""
    ok("Rafael Costa tem" in d and "Maria Souza" in d and "não muda esses agendamentos" in d, "aviso lista os agendamentos do técnico no período")
    pag.click("dialog:has-text('Já há') [data-resposta=nao]"); pag.wait_for_timeout(500)
    ok(pag.locator("dialog.janela--folga[open]").count() == 1 and pag.locator(".calendario .calendario__folga").count() == 0, "Voltar no aviso: nada salvo, janela continua")
    pag.click("dialog.janela--folga button[type=submit]"); pag.wait_for_timeout(700)
    pag.click("dialog:has-text('Já há') [data-resposta=sim]"); pag.wait_for_timeout(1800)
    ok(pag.locator("dialog").count() == 0, "Salvar mesmo assim fecha tudo")
    ok(pag.locator(".calendario .calendario__folga:empty").count() >= 1 and "calendario__dia" in (dia(hoje).get_attribute("class") or "") and dia(hoje).locator(".calendario__folga").count() == 1, "dias de folga com ponto vermelho (hoje incluído)")
    t = pag.inner_text("#conteudo")
    ok("Rafael Costa está de folga" in t and "Férias" in t, "dia tocado mostra 'está de folga' e o motivo")
    ok("Próximas folgas" in t and "Remover" in t, "Próximas folgas lista a folga com Remover")
    ok("De folga hoje" in pag.inner_text("h1 + *, .cabecalho"), "cabeçalho diz 'De folga hoje'")
    pag.screenshot(path="/tmp/p47-pessoa.png")

    # ---- 5) visão da equipe: número, lista de quem não trabalha, status ----
    pag.click("a.cabecalho__voltar, [aria-label=Voltar]"); pag.wait_for_timeout(1500)
    ok(pag.url.endswith("#/folgas"), "voltar leva à tela da equipe")
    ok(dia(hoje).locator(".calendario__folga").inner_text() == "1", "o dia mostra o número 1 (um funcionário de folga)")
    t = pag.inner_text("#conteudo")
    ok("1 de" in t and "não trabalham" in t and "Rafael Costa" in t, "dia tocado: 'N de M não trabalham' e a lista de quem folga")
    ok("De folga hoje" in t, "na lista, Rafael aparece 'De folga hoje'")
    pag.screenshot(path="/tmp/p47-equipe.png")

    # ---- 6) técnico de folga não é oferecido no seletor de horário ----
    alvo = hoje + timedelta(days=2)
    while alvo.weekday() > 4: alvo += timedelta(days=1)
    assert alvo <= fim
    ir("/agenda"); ao_mes(alvo); dia(alvo).click(); pag.wait_for_timeout(500)
    ok(pag.locator(".calendario .calendario__folga").count() == 0, "Agenda continua sem marca de folga")
    pag.click("#botao-agendar"); pag.wait_for_selector("dialog.seletor[open]")
    pag.wait_for_function("!document.querySelector('dialog.seletor')?.innerText.includes('Carregando')", timeout=8000)
    pag.locator("dialog.seletor [data-acao=seletor-hora]").first.click(); pag.wait_for_timeout(500)
    s = pag.inner_text("dialog.seletor")
    ok("Rafael" not in s and "Marcos" in s, "seletor: Rafael (de folga) não aparece; Marcos continua")
    pag.click("dialog.seletor [data-acao=seletor-fechar]"); pag.wait_for_timeout(400)

    # ---- 7) remover a folga pela pessoa ----
    ir("/folgas"); pag.click("a.item-lista:has-text('Rafael Costa')"); pag.wait_for_timeout(1500)
    pag.click("#conteudo .cartao >> text=Remover"); pag.wait_for_timeout(500)
    ok("Remover férias?" in pag.inner_text("dialog"), "remover pede confirmação")
    pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(1800)
    ok(pag.locator(".calendario .calendario__folga").count() == 0 and "Nenhuma folga marcada" in pag.inner_text("#conteudo"), "folga removida: sem pontos e sem folgas na lista")
    pag.click("#botao-agendar") if False else None
    ir("/agenda"); ao_mes(alvo); dia(alvo).click(); pag.wait_for_timeout(400)
    pag.click("#botao-agendar"); pag.wait_for_selector("dialog.seletor[open]")
    pag.wait_for_function("!document.querySelector('dialog.seletor')?.innerText.includes('Carregando')", timeout=8000)
    pag.locator("dialog.seletor [data-acao=seletor-hora]").first.click(); pag.wait_for_timeout(500)
    ok("Rafael" in pag.inner_text("dialog.seletor"), "sem a folga, Rafael volta a ser oferecido")
    pag.click("dialog.seletor [data-acao=seletor-fechar]"); pag.wait_for_timeout(400)

    # ---- 8) toda a equipe: feriado ----
    feriado = alvo
    ir("/folgas"); pag.click("[data-acao=marcar-equipe]"); pag.wait_for_selector("dialog.janela--folga[open]")
    d = pag.inner_text("dialog")
    ok("Toda a equipe" in d and "Feriado" in d and "Recesso" in d and "Férias" not in d and "Repetir toda semana" not in d, "janela da equipe: Feriado/Recesso/Outro, sem 'Repetir toda semana'")
    pag.fill("dialog input[name=de]", iso(feriado))
    pag.click("dialog button[type=submit]"); pag.wait_for_timeout(900)
    fechar_aviso_se_houver(); pag.wait_for_timeout(500)
    ok(pag.locator("dialog").count() == 0, "feriado salvo")
    ao_mes(feriado); dia(feriado).click(); pag.wait_for_timeout(500)
    t = pag.inner_text("#conteudo")
    n = dia(feriado).locator(".calendario__folga").inner_text()
    ok(int(n) >= 2, f"o dia do feriado mostra o número de todos ({n})")
    ok("Feriado · toda a equipe" in t and "ninguém atende" in t and "Remover feriado" in t, "dia tocado: 'Feriado · toda a equipe' com Remover feriado")
    ok(t.count("De folga hoje") == (len(pag.locator('.item-lista').all()) if feriado == hoje else 0), "status de hoje não muda por feriado futuro")
    ir("/agenda"); ao_mes(feriado); dia(feriado).click(); pag.wait_for_timeout(400)
    pag.click("#botao-agendar"); pag.wait_for_selector("dialog.seletor[open]")
    pag.wait_for_function("!document.querySelector('dialog.seletor')?.innerText.includes('Carregando')", timeout=8000)
    ok(pag.locator("dialog.seletor [data-acao=seletor-hora]").count() == 0, "feriado: nenhum horário é oferecido")
    pag.click("dialog.seletor [data-acao=seletor-fechar]"); pag.wait_for_timeout(400)
    ir("/folgas"); ao_mes(feriado); dia(feriado).click(); pag.wait_for_timeout(500)
    pag.click("[data-acao=remover-folga]:has-text('Remover feriado')"); pag.wait_for_timeout(500)
    pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(1800)
    ok(pag.locator(".calendario .calendario__folga").count() == 0, "feriado removido")

    # ---- 9) folga fixa (toda semana): sábado e domingo ----
    pag.click("a.item-lista:has-text('Rafael Costa')"); pag.wait_for_timeout(1500)
    sab = next(hoje + timedelta(days=i) for i in range(1, 15) if (hoje + timedelta(days=i)).weekday() == 5)
    ao_mes(sab); dia(sab).click(); pag.wait_for_timeout(400)
    pag.click("#botao-marcar-folga"); pag.wait_for_selector("dialog.janela--folga[open]")
    pag.locator("dialog input[name=repetir]").check(force=True); pag.wait_for_timeout(300)
    ok(pag.locator("dialog [data-parte=dias]").is_visible() and pag.locator("dialog [data-parte=periodo]").is_hidden() and pag.locator("dialog [data-parte=ultimo]").is_hidden(), "ligou 'Repetir toda semana': aparecem os dias; somem motivo e último dia")
    ok("A partir de" in pag.inner_text("dialog"), "o primeiro dia vira 'A partir de'")
    pag.click("dialog button[type=submit]"); pag.wait_for_timeout(500)
    ok("Marque pelo menos um dia da semana" in pag.inner_text("dialog"), "sem dia da semana marcado: avisa")
    pag.locator("dialog input[name=dias][value='6']").check(force=True); pag.locator("dialog input[name=dias][value='0']").check(force=True)
    pag.click("dialog button[type=submit]"); pag.wait_for_timeout(900)
    fechar_aviso_se_houver(); pag.wait_for_timeout(500)
    ao_mes(sab)
    ok(dia(sab).locator(".calendario__folga").count() == 1, "sábado marcado")
    domingo = sab + timedelta(days=1)
    ao_mes(domingo)
    ok(dia(domingo).locator(".calendario__folga").count() == 0, "domingo (empresa fechada) não é marcado")
    ao_mes(sab); dia(sab).click(); pag.wait_for_timeout(500)
    ok("Sábado e domingo, toda semana" in pag.inner_text("#conteudo") and "Trabalhar só neste dia" in pag.inner_text("#conteudo"), "sábado tocado: folga fixa com 'Trabalhar só neste dia'")
    pag.click("[data-acao=folga-excecao]"); pag.wait_for_timeout(1800)
    ao_mes(sab)
    ok(dia(sab).locator(".calendario__folga").count() == 0, "'Trabalhar só neste dia' tira só esse sábado")
    outro = sab + timedelta(days=7); ao_mes(outro)
    ok(dia(outro).locator(".calendario__folga").count() == 1, "o sábado seguinte continua de folga")
    dia(outro).click(); pag.wait_for_timeout(400)
    pag.click("[data-acao=remover-folga]:has-text('Remover folga fixa')"); pag.wait_for_timeout(500)
    ok("Remover a folga fixa?" in pag.inner_text("dialog"), "remover a fixa pede confirmação")
    pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(1800)
    ok(pag.locator(".calendario .calendario__folga").count() == 0, "folga fixa removida")

    # ---- 10) validações ----
    pag.click("#botao-marcar-folga"); pag.wait_for_selector("dialog.janela--folga[open]")
    pag.fill("dialog input[name=de]", iso(hoje + timedelta(days=5))); pag.fill("dialog input[name=ate]", iso(hoje + timedelta(days=2)))
    pag.click("dialog button[type=submit]"); pag.wait_for_timeout(500)
    ok("não pode ser antes do primeiro" in pag.inner_text("dialog"), "último dia antes do primeiro: mensagem")
    pag.click("dialog [data-resposta=voltar]"); pag.wait_for_timeout(400)
    ok(pag.locator(".calendario .calendario__folga").count() == 0, "nada salvo ao voltar")
    ok(not erros, "sem erros no console: " + "; ".join(erros[:3]))
    nav.close()
print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
