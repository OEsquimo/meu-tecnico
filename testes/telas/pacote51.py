"""
PACOTE 51 (modo demonstração): concluir serviço com um botão só "+ Adicionar cobrança" (cartão com tipo,
descrição e valor), lista de serviços SEM os já feitos no agendamento, e "Reagendar" no lugar de "Editar" em Aguardando reagendamento.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote51.py
"""
from playwright.sync_api import sync_playwright
from _local import clicar_acao, contar_acao, contar_menus, abrir_menu_do_aparelho, opcoes_do_menu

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


def total(pag):
    return pag.inner_text("#total-valores").replace("\xa0", " ")


def abrir_cartao(a, tipo):
    a.click("#botao-lancamento"); a.wait_for_timeout(200)
    a.click(f"[data-acao=tipo-lancamento][data-tipo={tipo}]"); a.wait_for_timeout(150)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")
    ir(a, "/concluir/s-amanha")

    # --- tela fechada: limpa ---
    t = texto(a)
    ok("Toque para adicionar" not in t and a.locator("[data-atalhos-extra]").count() == 0, "sumiram a legenda e os atalhos antigos")
    ok(a.locator("input[name=desconto]").count() == 0 and a.locator("input[name=extraDescricao]").count() == 0, "sumiram o campo de desconto e os campos de extra")
    ok(a.locator("#botao-lancamento").inner_text().strip() == "+ Adicionar cobrança", "botão com o nome combinado")
    ok(not a.locator("#cartao-lancamento").is_visible(), "o cartão começa fechado (opcional)")
    tops = a.evaluate("[...document.querySelectorAll('[name=formaPagamento]')].map(i => Math.round(i.closest('label').getBoundingClientRect().top))")
    ok(len(tops) == 3 and len(set(tops)) == 1, f"as 3 opções de Valor pago cabem numa linha ({tops})")
    ok(a.locator("[data-a-pagar]").count() == 1 and "Concluído a receber: R$ 600,00" in texto(a), "um aviso só de pagamento (R$ 600,00 a receber)")

    # --- cartão: campos vazios, lista de serviços sem o já feito ---
    a.click("#botao-lancamento"); a.wait_for_timeout(200)
    ok(a.locator("#cartao-lancamento").is_visible() and not a.locator("#botao-lancamento").is_visible(), "tocar abre o cartão")
    ok(a.input_value("#lanc-valor") == "" and a.input_value("#lanc-descricao") == "", "campos vêm vazios")
    a.click("#lanc-servico"); a.wait_for_selector("dialog .janela__opcao")
    ops = [o.replace("\n", " ") for o in a.locator("dialog .janela__opcao").all_inner_texts()]
    ok(any("Carga de gás" in o for o in ops), "lista traz serviços cadastrados (Carga de gás)")
    ok(not any(o.startswith("Instalação") for o in ops), f"NÃO traz o serviço que já está no agendamento (Instalação) ({ops})")
    a.locator("dialog .janela__opcao", has_text="Carga de gás").click(); a.wait_for_timeout(200)
    ok(a.input_value("#lanc-valor") == "250,00", "escolher o serviço preenche o valor do cadastro")
    a.click("[data-acao=adicionar-lancamento]"); a.wait_for_timeout(300)
    ok(not a.locator("#cartao-lancamento").is_visible() and a.locator(".lancamento").count() == 1, "adicionar fecha o cartão e cria uma linha")
    ok("Carga de gás" in a.inner_text(".lancamento") and "250,00" in a.inner_text(".lancamento"), "linha mostra nome e valor")
    ok("850,00" in total(a), f"total = 600 + 250 ({total(a)})")
    ok("Concluído a receber: R$ 850,00" in texto(a), "aviso de pagamento acompanha o novo total")
    a.click("#botao-lancamento"); a.wait_for_timeout(200)
    a.click("#lanc-servico"); a.wait_for_selector("dialog .janela__opcao")
    ops2 = [o.replace("\n", " ") for o in a.locator("dialog .janela__opcao").all_inner_texts()]
    a.locator("dialog [data-escolha='']").click(); a.wait_for_timeout(200)
    ok(not any("Carga de gás" in o for o in ops2), "serviço já lançado não aparece de novo")
    a.click("[data-acao=fechar-lancamento]"); a.wait_for_timeout(200)

    # --- material, outro, desconto ---
    abrir_cartao(a, "material"); a.fill("#lanc-valor", "45"); a.click("[data-acao=adicionar-lancamento]"); a.wait_for_timeout(250)
    ok(a.locator(".lancamento").nth(1).inner_text().startswith("Material"), "material sem descrição vira 'Material'")
    abrir_cartao(a, "outro"); a.fill("#lanc-valor", "30"); a.click("[data-acao=adicionar-lancamento]"); a.wait_for_timeout(250)
    ok(a.locator("[data-lanc-erro]").is_visible() and "Escreva o que é" in a.inner_text("[data-lanc-erro]"), "'Outro' sem descrição pede o nome")
    a.fill("#lanc-descricao", "Deslocamento"); a.press("#lanc-valor", "Enter"); a.wait_for_timeout(250)
    ok(a.locator(".lancamento").count() == 3, "Enter no valor adiciona")
    abrir_cartao(a, "desconto")
    ok(not a.locator("[data-lanc-campo=descricao]").is_visible() and not a.locator("[data-lanc-campo=servico]").is_visible(), "desconto pede só o valor")
    a.fill("#lanc-valor", "20"); a.click("[data-acao=adicionar-lancamento]"); a.wait_for_timeout(250)
    abrir_cartao(a, "desconto"); a.fill("#lanc-valor", "10"); a.click("[data-acao=adicionar-lancamento]"); a.wait_for_timeout(250)
    ok(a.locator(".lancamento--desconto").count() == 1 and "30,00" in a.inner_text(".lancamento--desconto") and "−" in a.inner_text(".lancamento--desconto"), "descontos somam numa linha só (− R$ 30,00)")
    # 600 + 250 + 45 + 30 - 30 = 895
    ok("895,00" in total(a), f"total = 895 ({total(a)})")
    a.locator(".lancamento").nth(2).locator("[data-acao=remover-extra]").click(); a.wait_for_timeout(250)
    ok(a.locator(".lancamento").count() == 3 and "865,00" in total(a), f"× remove e o total recalcula ({total(a)})")

    # --- cartão aberto com valor digitado bloqueia o envio ---
    abrir_cartao(a, "material"); a.fill("#lanc-valor", "10")
    a.click("#form-concluir [type=submit]"); a.wait_for_timeout(500)
    ok("#/concluir/" in a.url and "Toque em Adicionar" in a.inner_text("[data-lanc-erro]"), "cartão aberto com valor digitado não deixa concluir sem avisar")
    a.click("[data-acao=fechar-lancamento]"); a.wait_for_timeout(200)

    # --- concluir e conferir o que foi gravado ---
    a.click("label.chip:has-text('Pagou tudo')"); a.wait_for_timeout(200)
    if a.locator("select[name=aparelhoId]").count() and a.locator("select[name=aparelhoId]").input_value() == "":
        a.locator("select[name=aparelhoId]").select_option(index=1)
    a.click("#form-concluir [type=submit]"); a.wait_for_timeout(1500)
    if a.locator("dialog", has_text="pendente").count():
        a.locator("dialog [data-resposta=nao]").click(); a.wait_for_timeout(800)
    ir(a, "/servico/s-amanha")
    a.locator("summary").first.click(); a.wait_for_timeout(300)
    t = texto(a)
    ok("Carga de gás" in t and "Material" in t and "Desconto" in t and "865,00" in t, "detalhe mostra serviço extra, material, desconto e o total 865,00")

    # --- corrigir valor: mesmo bloco, sem lista de serviços ---
    clicar_acao(a, "editar-menu"); a.wait_for_selector("dialog[open]"); a.click("dialog[open] [data-escolha=valor]"); a.wait_for_timeout(900)
    ok(a.locator(".lancamento").count() == 3 and a.locator(".lancamento--desconto").count() == 1, "corrigir valor abre com as linhas gravadas")
    a.click("#botao-lancamento"); a.wait_for_timeout(200)
    ok(a.locator("[data-acao=tipo-lancamento][data-tipo=servico]").is_hidden(), "corrigir valor não oferece 'Serviço' (sem lista) e abre em Material")
    a.close()

    # --- Aguardando reagendamento: botão Reagendar ---
    b, e3 = entrar(nav, "demo@meutecnico.app")
    ir(b, "/servicos?status=cancelado")
    cartoes = b.locator(".servico-cartao")
    if cartoes.count() > 0:
        ok(b.locator(".servico-cartao a:has-text('Reagendar')").count() == cartoes.count() and b.locator(".servico-cartao a:has-text('Editar')").count() == 0, "Aguardando reagendamento: botão 'Reagendar' (não mais 'Editar')")
    else:
        print("  (demo sem cancelados: botão conferido só no código)")
    erros += e3
    ok(not erros, f"sem erros de console ({erros[:2]})")
    nav.close()

print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
