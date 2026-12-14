"""
PACOTE 67 (modo demonstração): excluir oportunidade (com Histórico em texto), selecionar várias (excluir/arquivar em lote),
excluir prestador sem login; prestador com login não tem Editar nem Excluir.
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote67.py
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
    escolher_local(pag, cidade); pag.fill("input[name=bairro]", "Centro")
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


def abrir_menu(pag, cx):
    pag.click(cx + " button[aria-label='Mais opções']"); pag.wait_for_selector("dialog[open] .janela__opcao")
    return [x.strip().replace("\n", " ") for x in pag.locator("dialog[open] .janela__opcao").all_inner_texts()]


def no_menu(pag, cx, texto):
    abrir_menu(pag, cx); pag.locator(f"dialog[open] button.janela__opcao:has-text('{texto}')").first.click(); pag.wait_for_timeout(500)


def dialogo(pag, botao):
    pag.locator("dialog[open] button", has_text=botao).first.click(); pag.wait_for_timeout(1000)


def marcar_pago(a, cod, vagas=None):
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod)
    a.click("button:has-text('Reservar por')"); a.wait_for_timeout(1500)
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600); dialogo(a, "Sim, já paguei")
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades"); ir(a, "/dono/oportunidades/" + cod)
    a.wait_for_selector("[data-reserva]")
    a.locator("[data-reserva] button:has-text('Confirmar pagamento')").first.click(); a.wait_for_timeout(500); dialogo(a, "Sim, confirmar")


def novo_id(a):
    return a.url.split("/dono/oportunidades/")[1]


def ler(a, caminho):
    return a.evaluate("(c) => import('/js/nucleo/banco.js').then((m) => m.ler(c))", caminho)


def listar_reservas(a, cod):
    return a.evaluate("(c) => import('/js/nucleo/banco.js').then((m) => m.listar('reservas', { onde: [['oportunidadeId', '==', c]], limite: 10 }))", cod)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Manutenção')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Campinas"); a.fill("input[name=whatsapp]", "19999990000")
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

    # --- excluir uma oportunidade PAGA: some tudo e fica só a linha em texto no Histórico ---
    criar_oportunidade(a, "Manutenção", "40", "Maria Cliente", "19988887777"); codA = novo_id(a)
    marcar_pago(a, codA)
    criar_oportunidade(a, "Manutenção", "40", "Paulo Cliente", "19977776666"); codB = novo_id(a)
    criar_oportunidade(a, "Manutenção", "40", "Rita Cliente", "19955554444"); codC = novo_id(a)
    ir(a, "/dono/oportunidades"); a.wait_for_selector(f"[data-oportunidade='{codA}']")
    ok(a.locator("button:has-text('Histórico')").count() == 0, "sem registros: não aparece a aba 'Histórico'")
    cA = f"[data-oportunidade='{codA}']"
    no_menu(a, cA, "Excluir")
    msg = a.inner_text("dialog[open]")
    ok("Fica só a linha no Histórico" in msg and "Não dá para desfazer" in msg, f"confirmação de oportunidade paga explica o Histórico: {msg[:140]!r}")
    dialogo(a, "Sim, excluir"); a.wait_for_timeout(1000)
    ok(a.locator(cA).count() == 0, "paga excluída: sai da lista")
    ok(ler(a, "oportunidades/" + codA) is None and ler(a, "oportunidades/" + codA + "/privado/contato") is None and len(listar_reservas(a, codA)) == 0, "apagou oportunidade, contato do cliente e reservas")
    h = ler(a, "historico/" + codA)
    ok(h is not None and h["pagoPor"] == ["Frio Certo Refrigeração"] and "Maria" not in str(h) and "19988887777" not in str(h) and "Rua das Flores" not in str(h), "registro no Histórico: sem dados do cliente")
    ok("Histórico (1)" in texto(a), "aparece a aba 'Histórico (1)'")
    a.click("button:has-text('Histórico')"); a.wait_for_timeout(400)
    t = texto(a)
    ok("Registro em texto, sem dados do cliente" in t and "Ar condicionado · Manutenção" in t and "pago por Frio Certo Refrigeração" in t and "Campinas/SP" in t and a.locator("[data-oportunidade]").count() == 0 and a.locator("button[aria-label='Mais opções']").count() == 0, "aba Histórico: só texto, sem botões")
    a.click("button:has-text('Ativas')"); a.wait_for_timeout(400)

    # --- selecionar: pelo menu ⋮, todas, cancelar ---
    cB, cC = f"[data-oportunidade='{codB}']", f"[data-oportunidade='{codC}']"
    no_menu(a, cB, "Selecionar")
    ok(a.locator(cB + " input[type=checkbox]").is_checked() and "1 selecionada" in texto(a), "Selecionar no menu liga o modo e já marca o cartão")
    ok(a.locator("button:has-text('Nova oportunidade')").count() == 0 and a.locator("button[aria-label='Mais opções']").count() == 0, "no modo de seleção: sem ⋮ e sem 'Nova oportunidade'")
    a.locator("input[data-acao=todas]").check(); a.wait_for_timeout(300)
    ok("2 selecionadas" in texto(a) and a.locator("input[data-acao=marcar]:checked").count() == 2, "Selecionar todas marca as duas")
    a.locator("input[data-acao=todas]").uncheck(); a.wait_for_timeout(300)
    ok("Nenhuma selecionada" in texto(a) and a.locator(".barra-selecao button[disabled]").count() == 2, "sem marcadas: Arquivar e Excluir desativados")
    a.click("button:has-text('Cancelar')"); a.wait_for_timeout(300)
    ok(a.locator("input[type=checkbox]").count() == 0 and a.locator(cB + " button[aria-label='Mais opções']").count() == 1, "Cancelar volta ao modo normal")

    # --- excluir em lote (sem pagamento: some por completo) ---
    no_menu(a, cB, "Selecionar"); a.locator(cC + " input[type=checkbox]").check(); a.wait_for_timeout(300)
    a.click(".barra-selecao button:has-text('Excluir')"); a.wait_for_timeout(500)
    msg = a.inner_text("dialog[open]")
    ok("Excluir 2 oportunidades?" in msg and "Somem por completo" in msg, f"confirmação em lote: {msg[:120]!r}")
    dialogo(a, "Sim, excluir 2"); a.wait_for_timeout(1000)
    ok(a.locator(cB).count() == 0 and a.locator(cC).count() == 0 and ler(a, "oportunidades/" + codB) is None and ler(a, "historico/" + codB) is None, "2 excluídas por completo, sem registro no Histórico")

    # --- arquivar em lote e desarquivar em lote ---
    criar_oportunidade(a, "Manutenção", "40", "Ana Cliente", "19966665555"); codD = novo_id(a)
    criar_oportunidade(a, "Manutenção", "40", "Lia Cliente", "19944443333"); codE = novo_id(a)
    ir(a, "/dono/oportunidades"); a.wait_for_selector(f"[data-oportunidade='{codD}']")
    no_menu(a, f"[data-oportunidade='{codD}']", "Selecionar"); a.locator("input[data-acao=todas]").check(); a.wait_for_timeout(300)
    a.click(".barra-selecao button:has-text('Arquivar')"); a.wait_for_timeout(1200)
    ok("Arquivadas (2)" in texto(a) and "Ativas (0)" in texto(a), "arquivar em lote: 'Arquivadas (2)'")
    a.click("button:has-text('Arquivadas')"); a.wait_for_timeout(400)
    no_menu(a, f"[data-oportunidade='{codD}']", "Selecionar"); a.locator("input[data-acao=todas]").check(); a.wait_for_timeout(300)
    ok(a.locator(".barra-selecao button:has-text('Desarquivar')").count() == 1, "na aba Arquivadas a barra mostra 'Desarquivar'")
    a.click(".barra-selecao button:has-text('Desarquivar')"); a.wait_for_timeout(1200)
    ok("Arquivadas" not in texto(a) and a.locator(f"[data-oportunidade='{codD}']").count() == 1, "desarquivar em lote: voltam para a lista")

    # --- aberta com pagamento: não dá para marcar ---
    criar_oportunidade(a, "Manutenção", "40", "Rui Cliente", "19933332222", vagas=2); codF = novo_id(a)
    marcar_pago(a, codF)
    ir(a, "/dono/oportunidades"); a.wait_for_selector(f"[data-oportunidade='{codF}']")
    no_menu(a, f"[data-oportunidade='{codD}']", "Selecionar")
    ok(a.locator(f"[data-oportunidade='{codF}'] input[type=checkbox]").is_disabled(), "aberta com pagamento: caixa desativada")
    a.locator("input[data-acao=todas]").check(); a.wait_for_timeout(300)
    ok(a.locator(f"[data-oportunidade='{codF}'] input[type=checkbox]").is_checked() is False, "'Selecionar todas' não marca a aberta com pagamento")
    a.click("button:has-text('Cancelar')"); a.wait_for_timeout(300)

    # --- prestador sem login: excluir; com login: sem Editar e sem Excluir ---
    ir(a, "/dono/prestadores"); a.click("a:has-text('Novo prestador')"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Gelo Norte"); a.fill("input[name=whatsapp]", "81988880000")
    a.locator("label.chip:has-text('Limpeza')").first.click(); a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Recife")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1800)
    idext = a.url.split("/dono/prestadores/")[1]
    ok(a.locator("button:has-text('Excluir prestador')").count() == 1 and a.locator("a:has-text('Editar cadastro')").count() == 1, "sem login: tem 'Editar cadastro' e 'Excluir prestador'")
    a.click("button:has-text('Excluir prestador')"); a.wait_for_timeout(500)
    ok("Histórico continuam com o nome dele" in a.inner_text("dialog[open]"), "confirmação do prestador explica o Histórico")
    dialogo(a, "Voltar")
    ok(ler(a, "prestadores/" + idext) is not None, "'Voltar' não exclui")
    a.click("button:has-text('Excluir prestador')"); a.wait_for_timeout(400); dialogo(a, "Sim, excluir"); a.wait_for_timeout(1200)
    ok(ler(a, "prestadores/" + idext) is None and "Gelo Norte" not in texto(a), "prestador sem login excluído e fora da lista")
    ir(a, "/dono/prestadores/" + empresa)
    ok("Frio Certo" in texto(a) and a.locator("button:has-text('Excluir prestador')").count() == 0 and a.locator("a:has-text('Editar cadastro')").count() == 0, "com login: sem 'Editar cadastro' e sem 'Excluir prestador'")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
