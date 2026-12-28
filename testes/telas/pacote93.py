"""
PACOTE 93 (modo demonstração) — orçamento com vários equipamentos, cada um com seus serviços e subtotal:
editor (cartões, + Serviço, ⋮ remover), prévia, página do cliente (sem telefone) e o aparelho de cada equipamento no Agendar.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote93.py
"""
import re
import sys
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1&curtos=1"
falhas = []
erros = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def ir(pag, h, espera=900):
    pag.evaluate(f"location.hash='{h}'"); pag.wait_for_timeout(espera)


def servico_digitado(pag, nome, valor):
    pag.wait_for_selector("[data-escolha=__outro]"); pag.click("[data-escolha=__outro]")
    pag.wait_for_selector("input[name=descricao]"); pag.fill("input[name=descricao]", nome); pag.fill("input[name=valor]", valor)
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(400)


def equipamento_novo(pag, tipo):
    pag.click("[data-acao=adicionar-equipamento]"); pag.wait_for_selector("select[name=equipamento]")
    pag.select_option("select[name=equipamento]", label=tipo)
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(300)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 360, "height": 740}); ctx.add_init_script(path="testes/telas/sem-aviso.js")
    pag = ctx.new_page()
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)

    print("Editor: dois equipamentos")
    ir(pag, "#/ferramentas/orcamento/novo"); pag.wait_for_selector("[data-acao=cliente]")
    ok(pag.locator("[data-acao=adicionar-equipamento]").count() == 1, "começa com '+ Adicionar equipamento' (sem lista de botões)")
    pag.click("[data-acao=cliente]"); pag.wait_for_selector("[data-novo]"); pag.click("[data-novo]")
    pag.wait_for_selector("input[name=nome]"); pag.fill("input[name=nome]", "Ferreira T"); pag.fill("input[name=whatsapp]", "81983259341")
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(400)
    equipamento_novo(pag, "Ar condicionado")
    servico_digitado(pag, "Limpeza completa", "180")
    pag.click("[data-acao=adicionar-servico][data-g='0']"); servico_digitado(pag, "Carga de gás", "250")
    equipamento_novo(pag, "Ar condicionado")
    servico_digitado(pag, "Instalação de split", "670")
    cartoes = pag.locator(".orcamento-equip-cartao")
    ok(cartoes.count() == 2, "dois cartões de equipamento")
    ok("Limpeza completa" in cartoes.nth(0).inner_text() and "Carga de gás" in cartoes.nth(0).inner_text(), "o primeiro tem 2 serviços")
    ok("R$\u00a0430,00" in cartoes.nth(0).inner_text(), "subtotal do primeiro = R$ 430,00")
    ok("Instalação de split" in cartoes.nth(1).inner_text() and "R$\u00a0670,00" in cartoes.nth(1).inner_text(), "o segundo tem o serviço e subtotal R$ 670,00")
    ok("R$\u00a01.100,00" in pag.inner_text("[data-total]"), "total geral = R$ 1.100,00")
    ok(pag.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "a tela cabe na janela")

    print("Remover equipamento")
    pag.click("[data-acao=adicionar-equipamento]"); pag.wait_for_selector("select[name=equipamento]"); pag.click("dialog [type=submit]"); pag.wait_for_selector("[data-escolha=__outro]")
    pag.keyboard.press("Escape"); pag.wait_for_timeout(300)
    ok(pag.locator(".orcamento-equip-cartao").count() == 3, "terceiro equipamento criado (sem serviço ainda)")
    pag.click("[data-acao=menu-equipamento][data-g='2']"); pag.wait_for_selector("[data-escolha=remover]"); pag.click("[data-escolha=remover]"); pag.wait_for_timeout(500)
    ok(pag.locator(".orcamento-equip-cartao").count() == 2, "equipamento vazio removido sem pergunta")
    pag.click("[data-acao=menu-equipamento][data-g='0']"); pag.wait_for_selector("[data-escolha=remover]"); pag.click("[data-escolha=remover]")
    pag.wait_for_selector("[data-resposta=nao]"); pag.click("[data-resposta=nao]"); pag.wait_for_timeout(300)
    ok(pag.locator(".orcamento-equip-cartao").count() == 2, "remover com serviços pede confirmação (Cancelar mantém)")

    print("Prévia e link")
    pag.click("[data-acao=previa]"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(500)
    f = pag.inner_text(".orcamento-folha")
    ok(pag.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "prévia: a folha cabe na largura do celular (sem rolar para o lado)")
    ok(f.count("Subtotal") == 2 and "R$\u00a0430,00" in f and "R$\u00a0670,00" in f and "R$\u00a01.100,00" in f, "prévia: título, subtotal de cada equipamento e total")
    pag.evaluate("window.open = (u) => { window.__aberto = u; return null; }")
    pag.click("[data-acao=enviar]"); pag.wait_for_timeout(1500)
    zap = unquote(pag.evaluate("window.__aberto || ''"))
    m = re.search(r"#/q/([a-z0-9]{10})", zap)
    ok(m is not None, "a mensagem leva o link do orçamento")
    ir(pag, f"#/q/{m.group(1)}"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(500)
    t = pag.inner_text("body")
    ok(pag.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "página do cliente: a folha cabe na largura do celular")
    ok(t.count("Subtotal") == 2 and "Limpeza completa" in t and "Instalação de split" in t, "página do cliente mostra os dois equipamentos com subtotais")
    ok("83259341" not in t and "(81)" not in t, "página do cliente sem telefone do cliente")

    print("Lista")
    ir(pag, "#/ferramentas/orcamento"); pag.wait_for_selector(".cartao-com-menu")
    ok("Limpeza completa + 2 serviços" in pag.inner_text(".cartao-com-menu"), "lista: '+ 2 serviços'")

    ok(not erros, "sem erros de JavaScript " + "; ".join(erros)[:200])
    nav.close()

print("\nTUDO CERTO" if not falhas else f"\n{len(falhas)} FALHA(S)")
sys.exit(1 if falhas else 0)
