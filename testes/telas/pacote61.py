"""
PACOTE 61 (modo demonstração): "Outros serviços" (geladeira, chopeira e digitar), recolhido por padrão no cadastro do prestador,
e usado na oportunidade ("marcar os três serviços de ar condicionado não cobre geladeira).
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote61.py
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


def dialogo(pag, botao):
    pag.locator("dialog[open] button", has_text=botao).first.click(); pag.wait_for_timeout(1000)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")

    # --- perfil: "Outros serviços" fica recolhido; o resto da tela continua igual ---
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    ok(a.locator("input[name=servicos]").count() == 3, "serviços de ar condicionado: os 3 fixos (Pacote 62 tirou 'Todos')")
    ok(a.locator("[data-bloco-outros]").count() == 1 and a.get_attribute("[data-bloco-outros]", "open") is None, "'Outros serviços' começa recolhido")
    ok(a.inner_text("[data-resumo-outros]").strip() == "Outros serviços", "recolhido: só o título 'Outros serviços'")
    ok(not a.locator("[data-bloco-outros] label.chip:has-text('Geladeira')").first.is_visible(), "recolhido: os botões não aparecem")
    a.click("[data-resumo-outros]"); a.wait_for_timeout(300)
    rot = [x.strip() for x in a.locator("[data-bloco-outros] label.chip").all_inner_texts()]
    ok(rot == ["Geladeira", "Freezer", "Chopeira", "Câmara fria", "Balcão"], f"aberto: um botão por equipamento (Pacote 62) {rot}")
    ok(a.locator("[data-bloco-outros] input[name=outroTexto]").count() == 1, "aberto: campo 'Outro (digitar)'")
    a.fill("input[name=nome]", "Esquimó Refrigeração"); a.fill("input[name=whatsapp]", "19999990000"); escolher_local(a, "Campinas")
    a.locator("label.chip:has-text('Residencial')").first.click()
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(700)
    ok("Escolha ao menos um serviço" in a.inner_text("#form-prestador"), "sem nenhum serviço o app avisa")
    a.locator("[data-bloco-outros] label.chip:has-text('Geladeira')").first.click()
    ok(a.inner_text("[data-resumo-outros]").strip() == "Outros serviços (1)", "o título conta o que está marcado")
    a.fill("input[name=outroTexto]", "bebedouro, máquina de gelo")
    ok(a.inner_text("[data-resumo-outros]").strip() == "Outros serviços (3)", "o título conta também o que foi digitado")
    a.click("[data-resumo-outros]"); a.wait_for_timeout(300)
    ok(a.inner_text("[data-resumo-outros]").strip() == "Outros serviços (3)", "recolhido: o título mostra a quantidade")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)   # só "Outros serviços": já vale como serviço
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    ok(a.locator("[data-bloco-outros]").get_attribute("open") is not None, "ao editar, 'Outros serviços' já vem aberto (tem itens)")
    ok(a.locator("[data-bloco-outros] input[name=outros]:checked").count() == 1 and "bebedouro" in a.input_value("input[name=outroTexto]") and a.locator("input[name=servicos]:checked").count() == 0, "salvou: geladeira marcada, texto digitado, nenhum serviço de ar condicionado")

    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/planos")
    if a.locator("button:has-text('Criar planos e regras padrão')").count():
        a.click("button:has-text('Criar planos e regras padrão')"); a.wait_for_timeout(1500)
    a.wait_for_selector("#form-regras")
    a.fill("#form-regras input[name=minutosReserva]", "15")
    a.fill("#form-regras input[name=chavePix]", "pix@meutecnico.app")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(1200)

    # --- prestador sem login (dono): só chopeira ---
    ir(a, "/dono/prestadores"); a.click("a:has-text('Novo prestador')"); a.wait_for_selector("#form-prestador")
    ok(a.get_attribute("[data-bloco-outros]", "open") is None, "cadastro do dono: 'Outros serviços' também recolhido")
    a.fill("input[name=nome]", "Chope Gelado"); a.fill("input[name=whatsapp]", "81988880000")
    a.click("[data-resumo-outros]"); a.wait_for_timeout(300)
    a.locator("[data-bloco-outros] label.chip:has-text('Chopeira')").first.click()
    a.locator("label.chip:has-text('Comercial')").first.click()
    escolher_local(a, "Campinas")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1800)
    ok("Chopeira" in texto(a), "detalhe do prestador mostra o serviço de chopeira")

    # --- oportunidade (Pacote 62): um botão por equipamento; quem recebe respeita ---
    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    itens = [x.strip() for x in a.locator("dialog[open] .lista-opcoes__item:not(.lista-opcoes__item--extra)").all_inner_texts()]
    ok(len(itens) == 17 and itens[-1] == "Outros", f"lista da oportunidade: ar condicionado com lista completa (Pacote 65) {len(itens)}")
    a.keyboard.press("Escape"); a.wait_for_timeout(300)
    a.locator("label.chip:has-text('Geladeira')").first.click(); a.wait_for_timeout(500)
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    itens = [x.strip() for x in a.locator("dialog[open] .lista-opcoes__item:not(.lista-opcoes__item--extra)").all_inner_texts()]
    ok("Carga de gás" in itens and itens[-1] == "Outros" and not any("ar condicionado" in i for i in itens), f"geladeira: lista própria, com 'Outros' no fim {itens}")
    a.keyboard.press("Escape"); a.wait_for_timeout(300)
    ok("1 prestador faz este equipamento" in a.inner_text("#form-op"), "geladeira: só o prestador que marcou geladeira")
    a.locator("label.chip:has-text('Comercial')").first.click()   # o prestador da chopeira atende só comercial
    a.locator("label.chip:has-text('Chopeira')").first.click(); a.wait_for_timeout(500)
    ok("1 prestador faz este equipamento" in a.inner_text("#form-op"), "chopeira: só o prestador que marcou chopeira")
    a.locator("label.chip:has-text('Balcão')").first.click(); a.wait_for_timeout(500)
    ok("Nenhum prestador Ligado faz este equipamento" in a.inner_text("#form-op"), "balcão: ninguém marcou")
    a.locator("label.chip:has-text('Outro')").first.click(); a.wait_for_timeout(400)
    a.fill("input[name=equipamentoOutro]", "Bebedouro industrial"); a.fill("input[name=aparelhos]", "1"); a.wait_for_timeout(200)
    a.locator("label.chip:has-text('Ar condicionado')").first.click(); a.wait_for_timeout(400)
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    a.locator("dialog[open] .lista-opcoes__item[data-valor='Limpeza (higienização)']").click(); a.wait_for_timeout(500)
    ok("Nenhum prestador Ligado faz este equipamento" in a.inner_text("#form-op"), "limpeza de ar condicionado: ninguém (os dois prestadores só fazem outros equipamentos)")

    # --- fluxo completo com geladeira ---
    a.evaluate("location.hash='#/dono/oportunidades/nova'"); a.wait_for_selector("#form-op")
    a.locator("label.chip:has-text('Geladeira')").first.click(); a.wait_for_timeout(400)
    a.locator("label.chip:has-text('Residencial')").first.click()
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    a.locator("dialog[open] .lista-opcoes__item[data-valor='Carga de gás']").click(); a.wait_for_timeout(400)
    a.fill("textarea[name=descricao]", "Não está gelando")
    a.click("#form-op [type=submit]"); a.wait_for_selector("input[name=clienteNome]")
    a.fill("input[name=clienteNome]", "Maria Cliente"); a.fill("input[name=clienteWhatsapp]", "19988887777")
    escolher_local(a, "Campinas"); a.fill("input[name=bairro]", "Centro")
    a.fill("input[name=rua]", "Rua das Flores"); a.fill("input[name=numero]", "10")
    a.locator("input[name=consentimento]").check(force=True)
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(300)
    a.fill("input[name=valor]", "40"); a.locator("input[name=dest]").first.check()
    a.click("#form-dest [type=submit]"); a.wait_for_timeout(1500)
    ok("Geladeira · Carga de gás" in texto(a) and "Não está gelando" in texto(a), "oportunidade de geladeira criada")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
