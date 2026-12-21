"""
PACOTE 78 — formulário do pedido em passos: "Editar pedido" do administrador e do dono + botão "Tipos de serviço" do dono.
 A) Administrador: aviso "Pedido do cliente" → "Editar pedido" abre os passos já preenchidos; muda capacidade, serviço, 2º aparelho e
    WhatsApp; "Salvar pedido" volta ao Agendar com o pedido corrigido no lugar do original. ✕ → "Sair do pedido?" mantém o original.
 B) Dono: nova oportunidade vinda do pedido → "Editar pedido" → muda a dificuldade → volta com o pedido corrigido.
 C) Dono: "Tipos de serviço" é botão com borda na tela de Oportunidades.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote78.py
"""
import urllib.parse
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def consulta(dono=False):
    q = [("pedido", "1")]
    if dono:
        q.append(("dono", "1"))
    else:
        q += [("data", "2031-06-09"), ("hora", "09:00")]
    q += [("nome", "Joana Edição"), ("whatsapp", "81988887766"), ("rua", "Rua A"), ("num", "10"), ("bai", "Centro"), ("cid", "Recife"), ("uf", "PE"),
          ("ap", "Ar condicionado|12000|medio|Limpeza|"), ("aut", "1")]
    return urllib.parse.urlencode(q)


def entrar(nav, email):
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(path="testes/telas/sem-aviso.js")
    pag = ctx.new_page()
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)
    return pag


erros = []
with sync_playwright() as p:
    nav = p.chromium.launch()

    # ---------------- A) administrador ----------------
    pag = entrar(nav, "demo@meutecnico.app")
    ir = lambda h: (pag.evaluate(f"location.hash='#{h}'"), pag.wait_for_timeout(1500))
    # Pacote 80: o formulário do administrador só tem os equipamentos que ele cadastrou em "Tipos de serviço"; este teste usa a Geladeira.
    ir("/tipos-servico"); pag.click("text=+ Adicionar área ou equipamento"); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Geladeira").first.click(); pag.wait_for_timeout(4500)
    ir("/agendar?" + consulta())
    pag.wait_for_selector("#area-pedido")
    ok("Editar pedido" in pag.inner_text("#area-pedido") or pag.locator("[data-acao=editar-pedido]").count() == 1, "o aviso do pedido tem o botão 'Editar pedido'")
    ok("12.000 BTUs: Limpeza" in pag.inner_text("#area-pedido"), "o aviso mostra o pedido original (12.000 BTUs, Limpeza)")
    pag.click("[data-acao=editar-pedido]"); pag.wait_for_selector(".folha"); pag.wait_for_timeout(400)
    t = pag.inner_text("body")
    ok("Editar pedido do cliente" in t and "1 de 3" in t and "Aparelho 1" in t and pag.locator("[data-acao=passo-voltar]").count() == 0, "abre os passos, no primeiro (sem 'Voltar')")
    ok(pag.locator('input[name="equipamento-0"][value="Ar condicionado"]').is_checked() and pag.locator('input[name="btus-0"][value="12000"]').is_checked(), "equipamento e capacidade já vêm marcados")
    # ✕ mantém o original
    pag.click("[data-acao=passo-fechar]"); pag.wait_for_selector("dialog[open]")
    ok("Sair do pedido?" in pag.inner_text("dialog[open]") and "mudanças" in pag.inner_text("dialog[open]"), "✕ pergunta 'Sair do pedido?'")
    pag.click("dialog[open] [data-escolha=sair]"); pag.wait_for_selector("#area-pedido"); pag.wait_for_timeout(600)
    ok("12.000 BTUs: Limpeza" in pag.inner_text("#area-pedido") and "/agendar" in pag.url, "sair não muda nada: volta com o pedido original")
    # editar de verdade
    pag.click("[data-acao=editar-pedido]"); pag.wait_for_selector(".folha"); pag.wait_for_timeout(300)
    pag.locator('input[name="btus-0"][value="18000"]').click(); pag.wait_for_timeout(200)
    pag.click("[data-acao=passo-avancar]"); pag.wait_for_timeout(300)
    ok(pag.locator('input[name="servico-0"][value="Limpeza"]').is_checked() and pag.locator('input[name="dificuldade-0"][value="medio"]').is_checked(), "serviço e dificuldade vêm marcados")
    pag.locator('input[name="servico-0"][value="Carga de gás"]').check(); pag.wait_for_timeout(200)
    pag.click("[data-acao=mais-aparelho]"); pag.wait_for_timeout(300)
    pag.locator('input[name="equipamento-1"][value="Geladeira"]').click(); pag.wait_for_timeout(300)
    pag.locator('input[name="servico-1"][value="Troca de compressor"]').check(); pag.wait_for_timeout(200)
    pag.click("[data-acao=passo-avancar]"); pag.wait_for_timeout(400)
    ok("Seus dados" in pag.inner_text("body") and pag.input_value("input[name=nome]") == "Joana Edição" and pag.input_value("input[name=whatsapp]") == "(81) 98888-7766" and pag.input_value("input[name=rua]") == "Rua A", "'Seus dados' vem preenchido com o contato do cliente")
    ok("Salvar pedido" in pag.inner_text("#form-pedido [data-avancar]") and pag.locator("#form-pedido [data-avancar]").is_enabled(), "o botão é 'Salvar pedido' e já está aceso")
    pag.fill("input[name=whatsapp]", "81 97777-1122")
    pag.click("#form-pedido [type=submit]"); pag.wait_for_selector("#area-pedido"); pag.wait_for_timeout(800)
    a = pag.inner_text("#area-pedido")
    ok("18.000 BTUs" in a and "Carga de gás" in a and "Geladeira: Troca de compressor" in a and "12.000" not in a, "o pedido corrigido substitui o original (capacidade, serviço e 2º aparelho)")
    ok("(81) 97777-1122" in a and "Joana Edição" in a, "o contato corrigido aparece no aviso")
    ok("aut=1" in pag.url and "/agendar" in pag.url, "a autorização do cliente continua valendo")
    pag.go_back(); pag.wait_for_timeout(800)
    ok("pedido-editar" not in pag.url, "Voltar não reabre a edição")

    # ---------------- B) dono ----------------
    dono = entrar(nav, "dono@meutecnico.app")
    dono.evaluate("location.hash='#/dono/oportunidades/nova?" + consulta(dono=True) + "'"); dono.wait_for_selector("#form-op"); dono.wait_for_timeout(800)
    ok(dono.locator("[data-acao=editar-pedido]").count() == 1, "dono: a nova oportunidade do pedido tem 'Editar pedido'")
    ok("Dificuldade de acesso" in dono.inner_text("#form-op") and "Grau de dificuldade para chegar ao aparelho e realizar o serviço" in dono.inner_text("#form-op"), "dono: a dificuldade tem o texto explicativo")
    dono.click("[data-acao=editar-pedido]"); dono.wait_for_selector(".folha"); dono.wait_for_timeout(300)
    dono.click("[data-acao=passo-avancar]"); dono.wait_for_timeout(300)
    dono.locator('input[name="dificuldade-0"][value="dificil"]').click(); dono.wait_for_timeout(200)
    dono.click("[data-acao=passo-avancar]"); dono.wait_for_timeout(400)
    ok("Salvar pedido" in dono.inner_text("#form-pedido [data-avancar]"), "dono: o último passo é 'Salvar pedido' (sem dia nem horário)")
    dono.click("#form-pedido [type=submit]"); dono.wait_for_selector("#form-op"); dono.wait_for_timeout(800)
    ok("dono/oportunidades/nova" in dono.url and dono.locator('input[name=acesso][value=dificil]').is_checked(), "dono: volta à nova oportunidade com a dificuldade corrigida")

    # ---------------- C) botão "Tipos de serviço" ----------------
    dono.evaluate("location.hash='#/dono/oportunidades'"); dono.wait_for_timeout(1500)
    b = dono.locator("a:has-text('Tipos de serviço'), button:has-text('Tipos de serviço')").first
    ok("botao--secundario" in (b.get_attribute("class") or "") and "botao--fantasma" not in (b.get_attribute("class") or ""), "dono: 'Tipos de serviço' é um botão com borda (não texto solto)")

    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()
print("\nFALHAS:", len(falhas) or "nenhuma")
