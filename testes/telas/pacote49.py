"""
PACOTE 49 (modo demonstração): concluir serviço — Valor pago em 3 opções (Ainda não pagou / Pagou tudo / Outro valor),
valor maior vira o extra "Ajuste de valor", e extras em cartão com atalhos (Material, Deslocamento, Outro).
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote49.py
"""
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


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


def ir(pag, h):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)


def texto(pag):
    return pag.inner_text("#conteudo").replace("\xa0", " ")


def chip(a, nome):
    a.click(f"label.chip:has-text('{nome}')"); a.wait_for_timeout(250)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")
    ir(a, "/concluir/s-amanha")

    # --- extras: atalhos e cartão ---
    ok(a.locator("[data-atalhos-extra] [data-acao=adicionar-extra]").count() == 3, "3 atalhos de extra (Material, Deslocamento, Outro)")
    ok(a.locator("[data-acao=pagou-tudo]").count() == 0, "botão 'Pagou tudo' saiu (sem redundância)")
    a.click("[data-atalhos-extra] [data-descricao=Material]"); a.wait_for_timeout(250)
    ok(a.input_value("input[name=extraDescricao]") == "Material", "atalho Material cria a linha já com o nome")
    ok(a.evaluate("document.activeElement.name") == "extraValor", "o cursor vai direto ao valor do extra")
    a.fill("input[name=extraValor]", "50,00"); a.wait_for_timeout(250)
    ok("Extras" in a.inner_text("[data-extras-subtotal]") and "50,00" in a.inner_text("[data-extras-subtotal]"), "subtotal dos extras aparece")
    a.click("[data-atalhos-extra] button:has-text('Outro')"); a.wait_for_timeout(250)
    ok(a.locator("input[name=extraDescricao]").count() == 2 and a.locator("input[name=extraDescricao]").nth(1).input_value() == "", "atalho Outro cria linha com descrição em branco")
    a.locator("[data-acao=remover-extra]").nth(1).click(); a.wait_for_timeout(250)
    ok(a.locator("input[name=extraDescricao]").count() == 1, "× remove a linha")
    total_txt = a.inner_text("#total-valores").replace("\xa0", " ")

    # --- valor pago em 3 opções ---
    ok(a.locator("input[name=formaPagamento]").count() == 3 and a.locator("input[name=formaPagamento]:checked").get_attribute("value") == "nao", "3 opções, padrão 'Ainda não pagou'")
    ok(not a.locator("[data-bloco=valor-pago]").is_visible(), "campo do valor só aparece em 'Outro valor'")
    ok("Concluído a receber" in texto(a), "padrão: aviso 'Concluído a receber'")
    chip(a, "Pagou tudo")
    ok("Nada a receber" in texto(a), "Pagou tudo: 'Nada a receber'")
    chip(a, "Outro valor")
    ok(a.locator("[data-bloco=valor-pago]").is_visible(), "Outro valor abre o campo")
    a.fill("input[name=valorPago]", "100"); a.wait_for_timeout(250)
    ok("Cliente fica devendo" in texto(a) and not a.locator("[data-bloco=ajuste]").is_visible(), "menor: cliente fica devendo, sem motivo de ajuste")
    a.fill("input[name=valorPago]", "9999"); a.wait_for_timeout(250)
    ok("a mais que o total" in texto(a) and a.locator("[data-bloco=ajuste]").is_visible(), "maior: aviso amarelo e campo de motivo")
    a.fill("input[name=valorPago]", ""); a.click("#form-concluir [type=submit]"); a.wait_for_timeout(500)
    ok("#/concluir/" in a.url and "Informe quanto" in texto(a), "Outro valor vazio é bloqueado")
    a.fill("input[name=valorPago]", "9999"); a.fill("input[name=ajusteMotivo]", "limpeza extra")
    if a.locator("select[name=aparelhoId]").count() and a.locator("select[name=aparelhoId]").input_value() == "":
        a.locator("select[name=aparelhoId]").select_option(index=1)
    a.click("#form-concluir [type=submit]"); a.wait_for_timeout(1500)
    if a.locator("dialog", has_text="pendente").count():
        a.locator("dialog button", has_text="Decidir depois").click(); a.wait_for_timeout(800)
    ir(a, "/servico/s-amanha")
    a.locator("summary").first.click(); a.wait_for_timeout(300)
    t = texto(a)
    ok("Ajuste de valor: limpeza extra" in t, "serviço concluído mostra o extra 'Ajuste de valor: limpeza extra'")
    ok("Concluído a receber" not in t and "Valor a pagar" not in t, "pago acima do total: quitado (nada a receber)")
    ok("9.999,00" in t, "total passou a ser o valor pago (R$ 9.999,00)")
    a.close()

    # técnico continua com o sim/não
    tec, e2 = entrar(nav, "tecnico@meutecnico.app")
    ir(tec, "/concluir/s-amanha")
    ok(tec.locator("input[name=formaPagamento]").count() == 0 and tec.locator("input[name=pago]").count() == 1, "técnico continua só com 'O cliente já pagou?'")
    erros += e2
    ok(not erros, f"sem erros de console ({erros[:2]})")
    nav.close()

print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
