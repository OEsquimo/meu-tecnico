"""
PACOTE 96 (demo, links curtos) — tabela do orçamento sem coluna Total (Valor = quantidade × unitário) e aviso do Início com "×".
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote91.py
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


def novo_orcamento_enviado(pag, nome, zap, valor):
    ir(pag, "#/ferramentas/orcamento/novo"); pag.wait_for_selector("[data-acao=cliente]")
    pag.click("[data-acao=cliente]"); pag.wait_for_selector("[data-novo]"); pag.click("[data-novo]")
    pag.wait_for_selector("input[name=nome]"); pag.fill("input[name=nome]", nome); pag.fill("input[name=whatsapp]", zap)
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(400)
    pag.click("[data-acao=adicionar-equipamento]"); pag.wait_for_selector("select[name=equipamento]"); pag.click("dialog [type=submit]"); pag.wait_for_selector("[data-escolha=__outro]"); pag.wait_for_timeout(300); pag.click("[data-escolha=__outro]")
    pag.wait_for_selector("input[name=descricao]"); pag.fill("input[name=descricao]", "Instalação completa"); pag.fill("input[name=valor]", valor)
    if pag.locator("dialog input[name=quantidade]").count(): pag.fill("dialog input[name=quantidade]", "2")
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(400)
    pag.click("[data-acao=previa]"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(400)
    pag.evaluate("window.open = (u) => { window.__aberto = u; return null; }")
    pag.click("[data-acao=enviar]"); pag.wait_for_timeout(1500)
    return unquote(pag.evaluate("window.__aberto || ''"))


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844}); ctx.add_init_script(path="testes/telas/sem-aviso.js")
    pag = ctx.new_page()
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)

    print("Tabela")
    zap = novo_orcamento_enviado(pag, "Maria Souza", "11912345678", "100")
    codigo = re.search(r"#/q/([a-z0-9]{10})", zap).group(1)
    ir(pag, f"#/q/{codigo}"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(500)
    ths = [t.strip() for t in pag.locator(".orcamento-tabela thead th").all_inner_texts()]
    ok(ths == ["Serviço", "Qtd", "Valor"], f"colunas: Serviço, Qtd, Valor ({ths})")
    t = pag.inner_text(".orcamento-tabela")
    ok(re.search(r"2\s+R\$\s*200,00", t) is not None, f"Valor mostra a soma (2 x 100 = 200) ({t!r})")
    ok(pag.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "sem rolagem horizontal")
    pag.click("[data-acao=aprovar]"); pag.wait_for_selector("dialog [data-resposta=sim]"); pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(900)

    print("Aviso com ×")
    ir(pag, "#/", 800); pag.wait_for_selector(".atalhos", timeout=10000); pag.wait_for_timeout(1500)
    ok(pag.locator("a.aviso-link", has_text="aprovou o orçamento").count() == 1, "aviso aparece")
    ok(pag.locator("[data-acao=dispensar-aviso]").count() == 1, "aviso tem o botão ×")
    pag.click("[data-acao=dispensar-aviso]"); pag.wait_for_timeout(700)
    ok(pag.locator("a.aviso-link", has_text="aprovou o orçamento").count() == 0, "× tira o aviso")
    ir(pag, "#/ferramentas", 600); ir(pag, "#/", 800); pag.wait_for_selector(".atalhos", timeout=10000); pag.wait_for_timeout(1500)
    ok(pag.locator("a.aviso-link", has_text="aprovou o orçamento").count() == 0, "continua sem o aviso ao voltar")
    ir(pag, "#/ferramentas/orcamento?filtro=todos", 1500)
    ok(pag.locator(".cartao-com-menu", has_text="Maria Souza").count() == 1, "o orçamento continua na lista (Aprovado)")
    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
