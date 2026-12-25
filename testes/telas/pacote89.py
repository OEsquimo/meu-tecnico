"""
PACOTE 89 (modo demonstração) — propaganda de loja parceira: cadastro do dono, aparece ao abrir o app, WhatsApp, contagem.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote89.py
"""
import sys, os
from urllib.parse import quote
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
FOTO = "/tmp/foto89-teste.png"
MSG = "Olá! Vi a propaganda da sua loja no aplicativo Meu Técnico e gostaria de conhecer as ofertas."
falhas = []
erros = []

im = Image.new("RGB", (1600, 1000), (230, 240, 250)); ImageDraw.Draw(im).ellipse((900, 200, 1400, 900), fill=(120, 180, 230)); im.save(FOTO)


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(pag, email):
    pag.goto(BASE); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1500)


def cadastrar(pag, loja, titulo, inicio, fim, ativa=True):
    pag.evaluate("location.hash='#/dono/propagandas'"); pag.wait_for_selector("[data-acao=nova]")
    pag.click("[data-acao=nova]"); pag.wait_for_selector("#form-propaganda")
    pag.fill("input[name=nomeLoja]", loja); pag.set_input_files("#campo-foto", FOTO)
    pag.wait_for_selector("[data-previa-foto] img")
    pag.fill("input[name=titulo]", titulo); pag.fill("textarea[name=texto]", "Tubos de cobre, ferramentas e peças.")
    pag.fill("input[name=whatsapp]", "81991112222"); pag.fill("input[name=inicio]", inicio); pag.fill("input[name=fim]", fim)
    if not ativa:
        pag.click("label.interruptor")
    pag.click("#form-propaganda [type=submit]"); pag.wait_for_selector("[data-acao=nova]"); pag.wait_for_timeout(400)


def dias(n):
    return pag_hoje(n)


def pag_hoje(n):
    from datetime import date, timedelta
    return (date.today() + timedelta(days=n)).isoformat()


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    pag = ctx.new_page()
    pag.add_init_script(path='testes/telas/sem-aviso.js')
    pag.on("pageerror", lambda e: erros.append(str(e)))

    # ---- dono cadastra ----
    entrar(pag, "dono@meutecnico.app")
    ok(pag.locator("a.menu-topo__item:has-text('Propaganda')").count() > 0, "menu do dono tem 'Propaganda'")
    pag.evaluate("location.hash='#/dono/propagandas'"); pag.wait_for_selector("[data-acao=nova]")
    ok("Nenhuma propaganda" in pag.inner_text("#conteudo"), "começa sem propaganda")
    pag.click("[data-acao=nova]"); pag.wait_for_selector("#form-propaganda")
    pag.click("#form-propaganda [type=submit]"); pag.wait_for_timeout(300)
    t = pag.inner_text("#form-propaganda")
    ok("Digite o nome da loja" in t and "Escolha a foto" in t and "Digite um WhatsApp válido" in t, "formulário vazio mostra o que falta")
    pag.click("[data-acao=voltar-lista]")
    cadastrar(pag, "Gelo Frio Materiais", "Tudo para refrigeração!", dias(-2), dias(10))
    t = pag.inner_text("#conteudo")
    ok("Tudo para refrigeração!" in t and "Gelo Frio Materiais" in t and "No ar" in t, "lista mostra a propaganda 'No ar'")
    ok("Abriu 0 vezes · 0 toques no botão" in t, "mostra a contagem zerada")
    # ver como fica
    pag.click("[data-acao=editar]"); pag.wait_for_selector("#form-propaganda")
    pag.click("[data-acao=previa]"); pag.wait_for_selector("dialog.propaganda[open]")
    d = pag.inner_text("dialog.propaganda")
    ok("Meu Técnico" in d and "Seu parceiro em refrigeração" in d and "CONHECER OFERTAS" in d and "Publicidade · Gelo Frio Materiais" in d and "Fechar e continuar" in d and "OFERTA DO" in d, "pré-visualização tem o modelo completo")
    ok(pag.locator("dialog.propaganda img").evaluate("i => i.naturalWidth > 0 && i.src.startsWith('data:image/jpeg')"), "a foto foi reduzida e aparece")
    tam = pag.locator("dialog.propaganda img").evaluate("i => i.src.length")
    ok(tam < 240000, f"foto cabe no limite ({tam} caracteres)")
    pag.click("dialog.propaganda [data-fechar] >> nth=1"); pag.wait_for_timeout(300)
    ok(pag.locator("dialog.propaganda").count() == 0, "'Fechar e continuar' fecha")
    pag.click("[data-acao=voltar-lista]"); pag.wait_for_selector("[data-acao=nova]")
    ok("Abriu 0 vezes" in pag.inner_text("#conteudo"), "a pré-visualização não conta")

    # ---- administrador abre o app: a propaganda aparece ----
    entrar(pag, "demo@meutecnico.app")
    pag.wait_for_selector("dialog.propaganda[open]", timeout=6000)
    d = pag.inner_text("dialog.propaganda")
    ok("Tudo para refrigeração!" in d and "Publicidade · Gelo Frio Materiais" in d, "ao abrir o app, o administrador vê a propaganda")
    href = pag.locator("dialog.propaganda a[data-toque]").get_attribute("href")
    ok(href == f"https://wa.me/5581991112222?text={quote(MSG, safe="!'()*")}", "o botão abre o WhatsApp da loja com a mensagem pronta")
    ok(pag.locator("dialog.propaganda [data-fechar]").count() == 2, "tem o ✕ e o 'Fechar e continuar'")
    pag.click("dialog.propaganda .propaganda__fechar-x"); pag.wait_for_timeout(300)
    ok(pag.locator("dialog.propaganda").count() == 0, "o ✕ fecha e o app segue")
    ok("Olá," in pag.inner_text("#conteudo"), "o app continua normal no Início")
    pag.evaluate("location.hash='#/agenda'"); pag.wait_for_timeout(1500)
    ok(pag.locator("dialog.propaganda").count() == 0, "não reaparece ao navegar (só uma vez por abertura)")

    # ---- técnico abre o app e toca no botão ----
    entrar(pag, "tecnico@meutecnico.app")
    pag.wait_for_selector("dialog.propaganda[open]", timeout=6000)
    ok(True, "o técnico também vê a propaganda")
    with ctx.expect_page() as nova:
        pag.click("dialog.propaganda a[data-toque]")
    nova.value.close(); pag.wait_for_timeout(500)
    ok(pag.locator("dialog.propaganda").count() == 0, "tocar em CONHECER OFERTAS abre o WhatsApp e fecha a propaganda")

    # ---- dono confere a contagem; cria outras (desativada, vencida, mais nova) ----
    entrar(pag, "dono@meutecnico.app")
    pag.evaluate("location.hash='#/dono/propagandas'"); pag.wait_for_selector("[data-acao=nova]")
    t = pag.inner_text("#conteudo")
    ok("Abriu 2 vezes · 1 toque no botão" in t, "contagem: 2 aberturas (administrador e técnico) e 1 toque")
    ok(pag.locator("dialog.propaganda").count() == 0, "o dono (sem empresa) não recebe a propaganda")
    cadastrar(pag, "Loja Desativada", "Propaganda desligada", dias(-1), dias(5), ativa=False)
    cadastrar(pag, "Loja Vencida", "Propaganda vencida", dias(-20), dias(-5))
    ok("Desativada" in pag.inner_text("#conteudo") and "Encerrada" in pag.inner_text("#conteudo"), "lista mostra Desativada e Encerrada")
    entrar(pag, "demo@meutecnico.app"); pag.wait_for_timeout(2500)
    ok(pag.locator("dialog.propaganda").count() == 1 and "Gelo Frio Materiais" in pag.inner_text("dialog.propaganda"), "desativada e vencida não aparecem; segue a que está no ar")
    pag.click("dialog.propaganda [data-fechar] >> nth=1")
    entrar(pag, "dono@meutecnico.app")
    cadastrar(pag, "Loja Nova", "Oferta mais recente", dias(0), dias(7))
    entrar(pag, "demo@meutecnico.app")
    pag.wait_for_selector("dialog.propaganda[open]", timeout=6000)
    ok("Loja Nova" in pag.inner_text("dialog.propaganda"), "com duas no ar, aparece a MAIS RECENTE")
    pag.click("dialog.propaganda [data-fechar] >> nth=1")

    # ---- dono desativa e exclui ----
    entrar(pag, "dono@meutecnico.app")
    pag.evaluate("location.hash='#/dono/propagandas'"); pag.wait_for_selector("[data-acao=nova]")
    pag.locator("[data-acao=editar]:has-text('Oferta mais recente')").click(); pag.wait_for_selector("#form-propaganda")
    pag.click("label.interruptor"); pag.click("#form-propaganda [type=submit]"); pag.wait_for_selector("[data-acao=nova]"); pag.wait_for_timeout(400)
    entrar(pag, "demo@meutecnico.app")
    pag.wait_for_selector("dialog.propaganda[open]", timeout=6000)
    ok("Gelo Frio Materiais" in pag.inner_text("dialog.propaganda"), "desativar uma faz voltar a anterior")
    pag.click("dialog.propaganda [data-fechar] >> nth=1")
    entrar(pag, "dono@meutecnico.app")
    pag.evaluate("location.hash='#/dono/propagandas'"); pag.wait_for_selector("[data-acao=nova]")
    pag.locator("[data-acao=editar]:has-text('Tudo para refrigeração!')").click(); pag.wait_for_selector("#form-propaganda")
    pag.click("[data-acao=excluir]"); pag.wait_for_selector("dialog[open] [data-resposta=sim]"); pag.click("[data-resposta=sim]"); pag.wait_for_timeout(700)
    ok("Tudo para refrigeração!" not in pag.inner_text("#conteudo"), "excluir tira da lista")
    nav.close()

ok(not erros, "sem erros de JavaScript " + str(erros))
print("\nFALHAS:", len(falhas))
sys.exit(1 if falhas else 0)
