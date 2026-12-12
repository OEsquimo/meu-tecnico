"""
PACOTE 60 (modo demonstração): serviços fixos + "Todos", "Outro serviço" só para quem faz todos, e a lista de oportunidades do dono com
UM botão por caso (Excluir sem pagamento confirmado; Arquivar com pagamento confirmado; nada se aberta com pagamento).
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote60.py
"""
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def escolher_servico(pag, texto):
    """Serviços pedidos: campo que abre a lista por cima (Pacotes 56 e 57)."""
    pag.click("#campo-servico"); pag.wait_for_selector("dialog[open] [data-busca]")
    pag.fill("dialog[open] [data-busca]", texto); pag.press("dialog[open] [data-busca]", "Enter"); pag.wait_for_timeout(300)


def criar_oportunidade(pag, servico, valor, nome, zap, cidade="Campinas", vagas=None):
    """Passos 1 a 3 da nova oportunidade (Pacote 57); marca o primeiro prestador da lista."""
    pag.evaluate("location.hash='#/dono/oportunidades/nova'"); pag.wait_for_selector("#form-op")
    escolher_servico(pag, servico)
    pag.click("#form-op [type=submit]"); pag.wait_for_selector("input[name=clienteNome]")
    pag.fill("input[name=clienteNome]", nome); pag.fill("input[name=clienteWhatsapp]", zap)
    pag.fill("input[name=cidade]", cidade); pag.fill("input[name=bairro]", "Centro")
    pag.fill("input[name=rua]", "Rua das Flores"); pag.fill("input[name=numero]", "10")
    pag.locator("input[name=consentimento]").check(force=True)
    pag.click("#form-op [type=submit]"); pag.wait_for_selector("#form-dest"); pag.wait_for_timeout(300)
    pag.fill("input[name=valor]", valor)
    if vagas: pag.select_option("select[name=vagas]", str(vagas))
    pag.locator("input[name=dest]").first.check()
    pag.click("#form-dest [type=submit]"); pag.wait_for_timeout(1500)


def entrar(nav, email):
    pag = nav.new_page(viewport={"width": 390, "height": 844})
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


def dialogo(pag, botao):
    pag.locator("dialog[open] button", has_text=botao).first.click(); pag.wait_for_timeout(1000)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")

    # --- prestador: 3 serviços fixos + "Todos", áreas desmarcadas ---
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    rot = [x.strip() for x in a.locator("#form-prestador label.chip").all_inner_texts()]
    ok(a.locator("input[name=servicos]").count() == 4 and a.locator("input[name=servicos]:checked").count() == 0, "perfil: 4 opções de serviço, nenhuma marcada")
    ok(any("Instalação de ar condicionado" in r for r in rot) and any("Limpeza de ar condicionado" in r for r in rot) and any("Manutenção de ar condicionado" in r for r in rot) and any("Todos os serviços de ar condicionado" in r for r in rot), "perfil: os nomes dos 3 serviços e 'Todos os serviços de ar condicionado'")
    ok(a.locator("input[name=areas]:checked").count() == 0, "perfil: áreas todas desmarcadas")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Todos os serviços')").first.click()
    ok(a.locator("input[name=servicos]:checked").count() == 1, "marcar 'Todos' desmarca os outros")
    a.locator("label.chip:has-text('Manutenção')").first.click()
    ok(a.locator("input[name=servicos]:checked").count() == 1 and a.locator("input[name=servicos][value*='Todos']:checked").count() == 0, "marcar um serviço desmarca 'Todos'")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    a.fill("input[name=atende]", "Campinas"); a.fill("input[name=whatsapp]", "19999990000")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    empresa = a.evaluate("import('/js/nucleo/sessao.js').then((m) => m.empresaId())")

    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/planos")
    if a.locator("button:has-text('Criar planos e regras padrão')").count():
        a.click("button:has-text('Criar planos e regras padrão')"); a.wait_for_timeout(1500)
    a.wait_for_selector("#form-regras")
    a.fill("#form-regras input[name=minutosReserva]", "15")
    a.fill("#form-regras input[name=chavePix]", "pix@meutecnico.app")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(1200)

    # --- oportunidade: os 3 fixos + "Outro serviço"; fora da lista só chega a quem faz "Todos" ---
    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    itens = [x.strip() for x in a.locator("dialog[open] .lista-opcoes__item:not(.lista-opcoes__item--extra)").all_inner_texts()]
    ok(len(itens) == 5 and all("ar condicionado" in i for i in itens[:3]) and "Geladeira / freezer" in itens and "Chopeira / câmara fria / balcão" in itens, f"lista da oportunidade: 3 de ar condicionado + geladeira + chopeira {itens}")
    ok("Outro serviço" in a.inner_text("dialog[open]"), "lista da oportunidade tem 'Outro serviço (digitar)'")
    a.fill("dialog[open] [data-busca]", "Carga de gás"); a.press("dialog[open] [data-busca]", "Enter"); a.wait_for_timeout(400)
    ok("fora da lista" in a.inner_text("#form-op").lower() and "Todos os serviços de ar condicionado" in a.inner_text("#form-op"), "aviso: serviço fora da lista só chega a quem faz 'Todos'")
    ok("Nenhum prestador Ligado faz estes serviços" in a.inner_text("#form-op"), "o prestador só de Manutenção não recebe 'Carga de gás'")

    # --- sem pagamento: botão "Excluir" (e só ele) ---
    criar_oportunidade(a, "Manutenção", "40", "Maria Cliente", "19988887777")
    cod1 = a.url.split("/dono/oportunidades/")[1]
    ir(a, "/dono/oportunidades"); a.wait_for_selector("[data-oportunidade]")
    cx = f"[data-oportunidade='{cod1}']"
    ok(a.locator(cx + " button").count() == 1 and a.locator(cx + " button:has-text('Excluir')").count() == 1, "sem pagamento: um botão só, 'Excluir'")
    ok(a.locator("button:has-text('Arquivadas')").count() == 0, "sem arquivadas: não aparece a aba 'Arquivadas'")
    a.click(cx + " button:has-text('Excluir')"); a.wait_for_timeout(500)
    ok("não dá para desfazer" in a.inner_text("dialog[open]").lower(), "excluir pede confirmação")
    dialogo(a, "Voltar")
    ok(a.locator(cx).count() == 1, "'Voltar' não exclui")
    a.click(cx + " button:has-text('Excluir')"); a.wait_for_timeout(400); dialogo(a, "Sim, excluir"); a.wait_for_timeout(800)
    ok(a.locator(cx).count() == 0, "excluída: sai da lista")
    resto = a.evaluate("""(c) => import('/js/nucleo/banco.js').then(async (m) => [await m.ler('oportunidades/' + c), await m.ler('oportunidades/' + c + '/privado/contato')])""", cod1)
    ok(resto[0] is None and resto[1] is None, "excluída de vez: oportunidade e contato do cliente apagados")

    # --- com reserva ainda não paga: exclui junto com a reserva ---
    criar_oportunidade(a, "Manutenção", "40", "Paulo Cliente", "19977776666")
    cod2 = a.url.split("/dono/oportunidades/")[1]
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod2)
    a.click("button:has-text('Reservar por')"); a.wait_for_timeout(1500)
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades"); a.wait_for_selector(f"[data-oportunidade='{cod2}']")
    a.click(f"[data-oportunidade='{cod2}'] button:has-text('Excluir')"); a.wait_for_timeout(400); dialogo(a, "Sim, excluir"); a.wait_for_timeout(800)
    reservas = a.evaluate("""(c) => import('/js/nucleo/banco.js').then((m) => m.listar('reservas', { onde: [['oportunidadeId', '==', c]], limite: 10 }))""", cod2)
    ok(a.locator(f"[data-oportunidade='{cod2}']").count() == 0 and len(reservas) == 0, "reserva sem pagamento também foi apagada")

    # --- com pagamento confirmado e vagas preenchidas: "Arquivar" ---
    criar_oportunidade(a, "Manutenção", "40", "Ana Cliente", "19966665555")
    cod3 = a.url.split("/dono/oportunidades/")[1]
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod3)
    a.click("button:has-text('Reservar por')"); a.wait_for_timeout(1500)
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600); dialogo(a, "Sim, já paguei")
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades"); ir(a, "/dono/oportunidades/" + cod3)
    a.wait_for_selector("[data-reserva]")
    a.locator("[data-reserva] button:has-text('Confirmar pagamento')").first.click(); a.wait_for_timeout(500); dialogo(a, "Sim, confirmar")
    ir(a, "/dono/oportunidades"); a.wait_for_selector(f"[data-oportunidade='{cod3}']")
    c3 = f"[data-oportunidade='{cod3}']"
    ok(a.locator(c3 + " button").count() == 1 and a.locator(c3 + " button:has-text('Arquivar')").count() == 1 and a.locator(c3 + " button:has-text('Excluir')").count() == 0, "com pagamento confirmado: um botão só, 'Arquivar' (sem 'Excluir')")
    a.click(c3 + " button:has-text('Arquivar')"); a.wait_for_timeout(1000)
    ok(a.locator(c3).count() == 0 and "Arquivadas (1)" in texto(a) and "Ativas (0)" in texto(a), "arquivada: sai da lista principal e aparece a aba 'Arquivadas (1)'")
    a.click("button:has-text('Arquivadas')"); a.wait_for_timeout(400)
    ok(a.locator(c3).count() == 1 and a.locator(c3 + " button:has-text('Desarquivar')").count() == 1 and a.locator(c3 + " button").count() == 1, "aba 'Arquivadas': a oportunidade, com 'Desarquivar'")
    existe = a.evaluate("(c) => import('/js/nucleo/banco.js').then((m) => m.ler('oportunidades/' + c + '/privado/contato'))", cod3)
    ok(existe is not None, "arquivar não apaga nada (contato continua guardado)")
    a.click(c3 + " button:has-text('Desarquivar')"); a.wait_for_timeout(1000)
    ok(a.locator(c3).count() == 1 and a.locator("button:has-text('Arquivadas')").count() == 0, "desarquivada: volta para a lista")

    # --- aberta com pagamento e mais de uma vaga: sem botão (cancele antes) ---
    criar_oportunidade(a, "Manutenção", "40", "Rita Cliente", "19955554444", vagas=2)
    cod4 = a.url.split("/dono/oportunidades/")[1]
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod4)
    a.click("button:has-text('Reservar por')"); a.wait_for_timeout(1500)
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600); dialogo(a, "Sim, já paguei")
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades"); ir(a, "/dono/oportunidades/" + cod4)
    a.wait_for_selector("[data-reserva]")
    a.locator("[data-reserva] button:has-text('Confirmar pagamento')").first.click(); a.wait_for_timeout(500); dialogo(a, "Sim, confirmar")
    ir(a, "/dono/oportunidades"); a.wait_for_selector(f"[data-oportunidade='{cod4}']")
    ok(a.locator(f"[data-oportunidade='{cod4}'] button").count() == 0, "aberta com pagamento confirmado: sem botão (cancele antes)")
    ir(a, "/dono/oportunidades/" + cod4)
    a.click("button:has-text('Cancelar oportunidade')"); a.wait_for_timeout(500); dialogo(a, "Sim")
    ir(a, "/dono/oportunidades"); a.wait_for_selector(f"[data-oportunidade='{cod4}']")
    ok(a.locator(f"[data-oportunidade='{cod4}'] button:has-text('Arquivar')").count() == 1, "depois de cancelar aparece 'Arquivar'")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
