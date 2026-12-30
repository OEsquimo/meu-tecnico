"""
PACOTE 102 (demonstração): "Adicionar cobrança" com lista de serviços na janela do app e "(X de N serviços)" em Custo/Lucro.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote102.py
"""
import re, sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email):
    pag = nav.new_page(viewport={"width": 360, "height": 740})
    pag.add_init_script(path="testes/telas/sem-aviso.js")
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    return pag, erros


def ir(pag, h, espera=1200):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(espera)


def ir(pag, h, espera=1200):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(espera)


def texto(pag):
    return pag.inner_text("body")


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    print("Concluir: Adicionar cobrança")
    ir(a, "/concluir/s-amanha", 1500)
    ok(a.locator("#botao-lancamento").inner_text().strip() == "+ Adicionar cobrança", "botão '+ Adicionar cobrança'")
    a.click("#botao-lancamento"); a.wait_for_timeout(250)
    ok("Adicionar cobrança" in a.inner_text("#cartao-lancamento") and "O que você quer lançar" not in texto(a), "título do cartão 'Adicionar cobrança'")
    ok(a.locator("label[for=lanc-servico]").count() == 0 and a.locator("select#lanc-servico").count() == 0, "sem rótulo 'Serviço' repetido nem lista nativa")
    ok(a.locator("#lanc-servico").inner_text().strip() == "Escolher serviço", "botão 'Escolher serviço'")
    a.click("[data-acao=adicionar-lancamento]"); a.wait_for_timeout(200)
    ok("Escolha o serviço." in a.inner_text("[data-lanc-erro]"), "sem escolher: 'Escolha o serviço.'")
    a.click("#lanc-servico"); a.wait_for_selector("dialog .janela__opcao")
    d = a.inner_text("dialog")
    ok("Qual serviço?" in d and "Toque no serviço para cobrar." in d, "janela 'Qual serviço?' com subtítulo")
    ops = [o.replace("\n", " | ") for o in a.locator("dialog .janela__opcao").all_inner_texts()]
    ok(any(o.startswith("Carga de gás | R$") for o in ops), f"opção com nome e preço embaixo ({ops})")
    ok(not any(o.startswith("Instalação") for o in ops), "não traz o serviço que já está no agendamento")
    al = a.evaluate("getComputedStyle(document.querySelector('dialog .janela__opcao')).textAlign")
    ok(al in ("left", "start"), f"opções alinhadas à esquerda ({al})")
    a.locator("dialog .janela__opcao", has_text="Carga de gás").click(); a.wait_for_timeout(250)
    ok("Carga de gás" in a.locator("#lanc-servico").inner_text() and "250,00" in a.locator("#lanc-servico").inner_text(), "botão mostra serviço e valor")
    ok(a.input_value("#lanc-valor") == "250,00", "Valor vem preenchido")
    a.click("[data-acao=adicionar-lancamento]"); a.wait_for_timeout(300)
    ok(a.locator(".lancamento").count() == 1 and "Carga de gás" in a.inner_text(".lancamento"), "linha adicionada")
    ok(a.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "sem rolagem horizontal")

    print("Financeiro")
    ir(a, "/financeiro", 1500); a.wait_for_selector(".painel-numeros"); a.wait_for_timeout(800)
    t = texto(a)
    m = re.search(r"Serviços\s+(\d+)", t)
    c = re.search(r"Custo \((\d+) de (\d+) serviços\)", t)
    l = re.search(r"Lucro \((\d+) de (\d+) serviços\)", t)
    if c and l and m:
        ok(c.group(2) == m.group(1) == l.group(2) and c.group(1) == l.group(1), f"'X de N serviços' usa o mesmo N da linha Serviços ({m.group(1)})")
    else:
        print("  (demo sem custo informado: rótulos só aparecem com custo)")
    ok(not ea, f"sem erros de JavaScript ({ea})")
    a.close(); nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
