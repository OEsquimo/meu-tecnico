"""
PACOTE 91 (modo demonstração, com links curtos) — página pública do orçamento: o administrador envia (WhatsApp com LINK),
o cliente abre /q/código sem telefone nem endereço, aprova, o app traz a decisão e avisa no Início; recusar; link inválido.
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

    print("Envio com link")
    zap = novo_orcamento_enviado(pag, "Maria Souza", "11912345678", "450")
    ok("wa.me/5511912345678" in zap, "abre o WhatsApp do cliente")
    m = re.search(r"#/q/([a-z0-9]{10})", zap)
    ok(m is not None, "a mensagem leva o link curto do orçamento")
    ok("Total" in zap and "Instalação completa" not in zap, "mensagem curta: total e link, itens ficam na página")
    codigo = m.group(1)

    print("Página do cliente")
    ir(pag, f"#/q/{codigo}"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(500)
    t = pag.inner_text("body")
    ok("Instalação completa" in t and "R$\u00a0450,00" in t, "cliente vê item e total")
    ok("Maria Souza" in t, "cliente vê o próprio nome")
    ok("91234" not in t and "5511912345678" not in t and "(11)" not in t, "página pública sem telefone do cliente")
    ok(pag.locator("[data-acao=aprovar]").count() == 1 and pag.locator("[data-acao=recusar]").count() == 1, "botões Aprovar e Recusar")
    pag.click("[data-acao=aprovar]"); pag.wait_for_selector("dialog [data-resposta=sim]"); pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(900)
    ok("Orçamento aprovado!" in pag.inner_text("body") and pag.locator("[data-acao=aprovar]").count() == 0, "aprovado: mensagem e botões somem")
    ir(pag, "#/ferramentas", 800)
    ir(pag, f"#/q/{codigo}", 1200)
    ok(pag.locator("[data-acao=aprovar]").count() == 0, "abrir de novo: decisão já registrada, sem botões")
    ok(pag.locator("text=Orçamento aprovado!").count() == 1, "abrir de novo mostra o resultado")

    print("Aviso no Início e status")
    ir(pag, "#/", 800); pag.wait_for_selector(".atalhos", timeout=10000); pag.wait_for_timeout(1500)
    ok(pag.locator("a.aviso-link", has_text="aprovou o orçamento").count() == 1, "Início avisa: Maria Souza aprovou o orçamento")
    pag.click("a.aviso-link:has-text('aprovou o orçamento')"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(600)
    ok(pag.locator(".selo", has_text="Aprovado").count() >= 1 and "pelo cliente" in pag.inner_text("body"), "prévia: Aprovado pelo cliente")
    ok(pag.locator("[data-acao=agendar]").count() == 1, "orçamento aprovado oferece Agendar serviço")
    ir(pag, "#/", 800); pag.wait_for_selector(".atalhos", timeout=10000); pag.wait_for_timeout(1500)
    ok(pag.locator("a.aviso-link", has_text="aprovou o orçamento").count() == 0, "depois de abrir, o aviso some")

    print("Recusar")
    zap2 = novo_orcamento_enviado(pag, "João Lima", "21987654321", "300")
    c2 = re.search(r"#/q/([a-z0-9]{10})", zap2).group(1)
    ir(pag, f"#/q/{c2}"); pag.wait_for_selector("[data-acao=recusar]")
    pag.click("[data-acao=recusar]"); pag.wait_for_selector("dialog [data-resposta=sim]"); pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(900)
    ok("Você recusou este orçamento" in pag.inner_text("body"), "cliente recusa")
    ir(pag, "#/ferramentas/orcamento", 1500); pag.click("[data-acao=filtro][data-filtro=perdidos]"); pag.wait_for_timeout(300)
    ok(pag.locator(".cartao-com-menu", has_text="João Lima").count() == 1, "lista: o recusado vai para Perdidos")
    ir(pag, "#/", 800); pag.wait_for_selector(".atalhos", timeout=10000); pag.wait_for_timeout(1500)
    ok(pag.locator("a.aviso-link", has_text="recusou o orçamento").count() == 1, "Início avisa a recusa")

    print("Link inválido")
    ir(pag, "#/q/zzzzzzzzzz"); pag.wait_for_timeout(900)
    ok("Orçamento não encontrado" in pag.inner_text("body"), "link que não existe explica")
    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
