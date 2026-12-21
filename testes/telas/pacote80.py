"""
PACOTE 80 — "Serviços por equipamento" e "Tipos de serviço" viraram uma tela só.
 A) Administrador: editar serviço (equipamento, Preço, retorno, duração, Ativado); quadrado ativa/desativa; ⋮ Editar/Excluir.
 B) Formulário do cliente: desativado não aparece; orçamento estimado (preço do serviço em CADA aparelho; "a combinar").
 C) Dono: mesma tela (Tipos de serviço), só nome/equipamento/status (sem preço); formulário do dono sem orçamento.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote80.py
"""
import re
from playwright.sync_api import sync_playwright
from _local import cliente_marcar, cliente_seguir, cliente_quando

BASE = "http://localhost:5173/?demo=1&curtos=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def menu(pag, botao, rotulo):
    botao.click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text=rotulo).first.click(); pag.wait_for_timeout(500)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(path='testes/telas/sem-aviso.js')
    pag = ctx.new_page()
    erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)

    def ir(h):
        pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)

    # ---------------- A) administrador ----------------
    from urllib.parse import quote
    area = lambda n: ir("/tipos-servico/area/" + quote(n))
    area("Ar condicionado")
    menu(pag, pag.locator('[data-grupo="Ar condicionado"][data-servico="Limpeza"] [data-acao=menu-servico]'), "Editar")
    pag.wait_for_selector("#form-tipo")
    rotulos = pag.inner_text("#form-tipo")
    ok("Área e equipamento" in rotulos and "Preço (R$)" in rotulos and "por aparelho" not in rotulos.lower() and "Ativado" in rotulos and "Gera retorno" in rotulos, "Editar serviço: Equipamento, 'Preço (R$)' (sem 'por aparelho'), Gera retorno e Ativado")
    ok(pag.input_value("input[name=equipamento]") == "Ar condicionado" and pag.input_value("input[name=preco]") == "150,00", "o tipo antigo abre como Ar condicionado, com o preço que já tinha")
    pag.click("a:has-text('Voltar'), [aria-label=Voltar]") if pag.locator("[aria-label=Voltar]").count() else pag.evaluate("history.back()"); pag.wait_for_timeout(800)

    ir("/tipos-servico")
    pag.click("text=+ Adicionar área ou equipamento"); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Geladeira").first.click(); pag.wait_for_timeout(4500)
    pag.locator('a:has-text("+ Serviço")').click(); pag.wait_for_selector("#form-tipo")
    ok(pag.input_value("input[name=equipamento]") == "Geladeira", "'+ Serviço' de um equipamento já abre o formulário com ele")
    pag.fill("input[name=nome]", "Limpeza"); pag.fill("input[name=preco]", "120,00"); pag.click("#form-tipo [type=submit]"); pag.wait_for_timeout(1200)
    ok(pag.locator('[data-grupo="Geladeira"][data-servico="Limpeza"]').count() == 1, "salvar volta para os serviços do equipamento, com o novo serviço")
    area("Ar condicionado")
    ok(pag.locator('[data-grupo="Ar condicionado"][data-servico="Limpeza"]').count() == 1, "mesmo nome em dois equipamentos = dois tipos separados")
    area("Geladeira")
    pag.locator('[data-grupo="Geladeira"][data-servico="Limpeza"] a').click(); pag.wait_for_selector("#form-tipo")
    pag.fill("input[name=nome]", "Limpeza"); pag.fill("input[name=equipamento]", "Geladeira")  # sem mudar: salvar de novo não conta como repetido
    pag.click("#form-tipo [type=submit]"); pag.wait_for_timeout(1000)
    ok("#/tipos-servico" in pag.url and pag.locator('[data-grupo="Geladeira"][data-servico="Limpeza"]').count() == 1, "salvar o mesmo serviço de novo não acusa 'já existe'")
    pag.locator('a:has-text("+ Serviço")').click(); pag.wait_for_selector("#form-tipo")
    pag.fill("input[name=nome]", "limpeza"); pag.click("#form-tipo [type=submit]"); pag.wait_for_timeout(500)
    ok("já está na lista" in pag.inner_text("#form-tipo"), "nome repetido no mesmo equipamento é recusado")
    area("Ar condicionado")
    pag.locator('[data-grupo="Ar condicionado"][data-servico="Instalação"] [data-acao=alternar]').click(); pag.wait_for_timeout(900)
    ok(pag.locator('.servico-linha--desativado[data-servico="Instalação"] [data-acao=alternar]').get_attribute("aria-checked") == "false", "Instalação desativada (continua visível, no fim, com o quadrado vazio)")
    area("Geladeira")
    menu(pag, pag.locator('[data-grupo="Geladeira"][data-servico="Troca de termostato"] [data-acao=menu-servico]'), "Excluir")
    pag.wait_for_selector("dialog[open] [data-resposta=sim]"); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(900)
    ok(pag.locator('[data-grupo="Geladeira"][data-servico="Troca de termostato"]').count() == 0, "⋮ → Excluir tira o serviço")

    # ---------------- B) formulário do cliente ----------------
    ir("/ferramentas/horarios")
    if pag.locator("#form-whatsapp").count():
        pag.fill("input[name=telefone]", "81983259341"); pag.click("#form-whatsapp [type=submit]"); pag.wait_for_timeout(1500)
    pag.wait_for_selector("#mensagem-previa")
    codigo = re.search(r"#/h/([a-z0-9]{10})", pag.inner_text("#mensagem-previa")).group(1)
    pag.goto(BASE + f"#/h/{codigo}"); pag.wait_for_selector("#area-aparelhos"); pag.wait_for_timeout(500)
    cliente_marcar(pag, "Ar condicionado", ("Limpeza",), indice=0, btus="12000")
    sv = [pag.locator('input[name="servico-0"]').nth(i).get_attribute("value") for i in range(pag.locator('input[name="servico-0"]').count())]
    ok("Instalação" not in sv and "Limpeza" in sv, f"serviço desativado não aparece para o cliente ({sv})")
    pag.click("[data-acao=mais-aparelho]"); pag.wait_for_timeout(250)
    cliente_marcar(pag, "Ar condicionado", ("Limpeza",), indice=1, btus="9000")
    pag.click("[data-acao=mais-aparelho]"); pag.wait_for_timeout(250)
    cliente_marcar(pag, "Geladeira", ("Limpeza", "Troca de compressor", "Outros"), indice=2, outros="faz barulho")
    cliente_seguir(pag)
    cliente_quando(pag)
    pag.fill("input[name=nome]", "Cliente Orçamento"); pag.fill("input[name=whatsapp]", "81 97777-1122")
    pag.fill("input[name=rua]", "Rua do Sol"); pag.fill("input[name=numero]", "7"); pag.fill("input[name=bairro]", "Madalena"); pag.fill("input[name=cidade]", "Recife"); pag.fill("input[name=uf]", "PE")
    pag.click("#form-pedido [type=submit]"); pag.wait_for_selector("#autorizo")
    t = pag.inner_text("body").replace("\xa0", " ")
    ok("Orçamento estimado" in t and "Aparelho 1 · Limpeza" in t and "R$ 150,00" in t, "conferência mostra o 'Orçamento estimado' com o preço da Limpeza")
    ok("R$ 120,00" in t and "a combinar" in t, "preço próprio da geladeira e 'a combinar' para o que não tem preço (e para 'Outros')")
    ok("Total" in t and "R$ 420,00 + a combinar" in t, "total = 150 + 150 + 120, mais 'a combinar' (a Limpeza vale em cada aparelho)")
    ok("O técnico confirma depois" in t, "aviso de que o valor é estimado")

    # ---------------- C) dono ----------------
    pag = ctx.new_page(); pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "dono@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)
    ir("/dono/oportunidades")
    pag.click("text=Tipos de serviço"); pag.wait_for_timeout(1500)
    t = pag.inner_text("#conteudo")
    ok("/dono/tipos-servico" in pag.url and "ar condicionado" in t.lower() and "Geladeira".lower() in t.lower(), "dono: mesma tela de Tipos de serviço (lista de equipamentos)")
    ir("/dono/tipos-servico/area/Geladeira")
    t = pag.inner_text("#conteudo")
    ok("R$" not in t and "min" not in t and "Troca de compressor" in t, "dono: serviços só com nomes (sem preço, retorno nem duração)")
    q = pag.locator('[data-grupo="Geladeira"][data-servico="Troca de compressor"] [data-acao=alternar]')
    q.click(); pag.wait_for_timeout(900)
    ok(pag.locator('[data-grupo="Geladeira"][data-servico="Troca de compressor"] [data-acao=alternar]').get_attribute("aria-checked") == "false" and pag.locator('.servico-linha--desativado[data-servico="Troca de compressor"]').count() == 1, "dono: o quadrado desativa e o serviço continua na lista")
    pag.locator('[data-grupo="Geladeira"][data-servico="Troca de compressor"] a').click(); pag.wait_for_selector("#form-tipo")
    ok(pag.locator("input[name=preco]").count() == 0 and pag.locator("input[name=duracaoMin]").count() == 0 and pag.locator("input[name=geraRetorno]").count() == 0 and pag.input_value("input[name=equipamento]") == "Geladeira", "dono: o formulário do serviço só tem nome, equipamento e Ativado")
    pag.fill("input[name=nome]", "Troca do compressor"); pag.click("#form-tipo [type=submit]"); pag.wait_for_timeout(1200)
    ok(pag.locator('[data-grupo="Geladeira"][data-servico="Troca do compressor"]').count() == 1 and pag.locator('[data-grupo="Geladeira"][data-servico="Troca de compressor"]').count() == 0 and pag.locator('.servico-linha--desativado[data-servico="Troca do compressor"]').count() == 1, "dono: renomear o serviço mantém o status (desativado)")
    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
raise SystemExit(1 if falhas else 0)
