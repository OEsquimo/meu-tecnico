"""
PACOTE 62 (modo demonstração): equipamento por botão (um só), acesso ao equipamento (opcional), "Todos" fora do
perfil, e o prestador vê Equipamento e Acesso antes de pagar.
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




def texto(pag):
    return pag.inner_text("#conteudo").replace("\xa0", " ")


def preencher_cliente_e_enviar(a, valor="40"):
    a.click("#form-op [type=submit]"); a.wait_for_selector("input[name=clienteNome]")
    a.fill("input[name=clienteNome]", "Maria Cliente"); a.fill("input[name=clienteWhatsapp]", "19988887777")
    escolher_local(a, "Campinas"); a.fill("input[name=bairro]", "Centro")
    a.fill("input[name=rua]", "Rua das Flores"); a.fill("input[name=numero]", "10")
    a.locator("input[name=consentimento]").check(force=True)
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(300)
    a.fill("input[name=valor]", valor); a.locator("input[name=dest]").first.check()
    return a.inner_text("#form-dest")


def escolher(a, valor):
    """Abre 'Serviços pedidos' e escolhe um item da lista do equipamento."""
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] .lista-opcoes__item")
    a.locator(f"dialog[open] .lista-opcoes__item[data-valor='{valor}']").click(); a.wait_for_timeout(400)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, erros = entrar(nav, "demo@meutecnico.app")

    # --- prestador: sem "Todos"; um botão por equipamento em "Outros serviços" (recolhido) ---
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    rot = [x.strip() for x in a.locator("#form-prestador label.chip").all_inner_texts()]
    ok(not any("Todos os serviços" in r for r in rot), "perfil: sem a opção 'Todos os serviços de ar condicionado'")
    ok(a.locator("input[name=servicos]").count() == 3, "perfil: 3 serviços de ar condicionado")
    ok(a.get_attribute("[data-bloco-outros]", "open") is None, "'Outros serviços' recolhido")
    a.click("[data-resumo-outros]"); a.wait_for_timeout(300)
    rot = [x.strip() for x in a.locator("[data-bloco-outros] label.chip").all_inner_texts()]
    ok(rot == ["Geladeira", "Freezer", "Chopeira", "Câmara fria", "Balcão"], f"um botão por equipamento {rot}")
    a.fill("input[name=nome]", "Esquimó Refrigeração"); a.fill("input[name=whatsapp]", "19999990000"); escolher_local(a, "Campinas")
    for n in ("Instalação", "Limpeza", "Manutenção"):
        a.locator(f"#form-prestador label.chip:has-text('{n}')").first.click()
    ok(a.locator("input[name=servicos]:checked").count() == 3, "marcar os 3 serviços é permitido (= faz todos)")
    a.locator("[data-bloco-outros] label.chip:has-text('Geladeira')").first.click()
    a.locator("[data-bloco-outros] label.chip:has-text('Freezer')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click(); a.locator("label.chip:has-text('Comercial')").first.click()
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    ir(a, "/prestadores")
    ok("Todos os serviços de ar condicionado" in texto(a) and "Geladeira" in texto(a) and "Freezer" in texto(a), "o resumo do prestador mostra todos os serviços de ar e os equipamentos")

    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/planos")
    if a.locator("button:has-text('Criar planos e regras padrão')").count():
        a.click("button:has-text('Criar planos e regras padrão')"); a.wait_for_timeout(1500)
    a.wait_for_selector("#form-regras")
    a.fill("#form-regras input[name=minutosReserva]", "15"); a.fill("#form-regras input[name=chavePix]", "pix@meutecnico.app")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(1200)

    # --- nova oportunidade: um equipamento por botão ---
    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    rot = [x.strip() for x in a.locator("input[name=equipamento] + .chip__texto").all_inner_texts()]
    ok(rot == ["Ar condicionado", "Geladeira", "Freezer", "Chopeira", "Câmara fria", "Balcão", "Outro"], f"equipamentos {rot}")
    ok(a.locator("input[name=equipamento]:checked").count() == 1 and a.locator("input[name=equipamento][value='Ar condicionado']").is_checked(), "ar condicionado vem marcado e só um pode ser marcado")
    ok(a.locator("#campo-servico").count() == 1, "ar condicionado mostra 'Serviços pedidos'")
    ok("Dificuldade de acesso ao equipamento" in a.inner_text("#form-op") and a.locator("input[name=acesso]").count() == 3 and a.locator("input[name=acesso]:checked").count() == 0, "acesso: 3 botões, nenhum marcado (opcional)")
    ok(a.locator("[data-ajuda-acesso]").count() == 0 and "risco de queda" not in a.inner_text("#form-op"), "sem explicações do acesso (Pacote 65)")
    rot_ac = [x.strip() for x in a.locator("input[name=acesso] + .chip__texto").all_inner_texts()]
    ok(rot_ac == ["Fácil", "Médio", "Difícil"], f"3 botões: {rot_ac}")
    a.locator("label.chip:has-text('Médio')").first.click()
    ok(a.locator("input[name=acesso][value=medio]").is_checked(), "marcou 'Médio'")
    a.locator("label.chip:has-text('Médio')").first.click()
    ok(a.locator("input[name=acesso]:checked").count() == 0, "tocar de novo desmarca (acesso é opcional)")
    ok("Dificuldade de acesso" in a.inner_text("#form-op").split("Serviços pedidos")[1].split("Tipo de atendimento")[0], "acesso vem depois de 'Serviços pedidos'")

    # ar condicionado + acesso difícil + 1ª mensagem
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] [data-busca]")
    a.fill("dialog[open] [data-busca]", "Limpeza"); a.press("dialog[open] [data-busca]", "Enter"); a.wait_for_timeout(400)
    a.locator("label.chip:has-text('Difícil')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    destino = preencher_cliente_e_enviar(a)
    ok("🧊 Ar condicionado · " in destino and "Dificuldade de acesso: Difícil" in destino, "prévia da 1ª mensagem inclui Equipamento e Acesso")
    ok("🔧" not in destino.split("Surgiu um cliente")[1].split("Como garantir")[0], "na 1ª mensagem equipamento e serviço vão numa linha só, equipamento primeiro (Pacote 66)")
    ok("Esquimó Refrigeração" in destino, "o prestador de ar condicionado aparece em 'Quem recebe'")
    a.click("#form-dest [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    ok("Ar condicionado · " in t and "Dificuldade de acesso" in t and "Difícil" in t, "detalhe do dono mostra o equipamento (no título) e a dificuldade de acesso")

    # geladeira: lista própria de serviços (Pacote 63), descrição opcional, sem acesso
    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    a.locator("label.chip:has-text('Geladeira')").first.click(); a.wait_for_timeout(400)
    ok(a.locator("#campo-servico").count() == 1, "geladeira: tem 'Serviços pedidos'")
    ok("(opcional)" in a.inner_text("#form-op").split("Descrição do serviço")[1], "descrição do serviço é opcional")
    a.click("#form-op [type=submit]"); a.wait_for_timeout(400)
    ok("Escolha pelo menos um serviço" in a.inner_text("#form-op"), "geladeira sem serviço: avisa")
    escolher(a, "Carga de gás"); escolher(a, "Outros")
    ok(a.locator("[data-servicos-escolhidos] button").count() == 2, "dois serviços escolhidos")
    a.locator("label.chip:has-text('Freezer')").first.click(); a.wait_for_timeout(400)
    ok(a.locator("[data-servicos-escolhidos] button").count() == 0, "trocar de equipamento limpa os serviços")
    a.locator("label.chip:has-text('Geladeira')").first.click(); a.wait_for_timeout(400)
    escolher(a, "Carga de gás"); escolher(a, "Outros")
    a.locator("label.chip:has-text('Residencial')").first.click()
    preencher_cliente_e_enviar(a)
    a.click("#form-dest [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    ok("Geladeira · Carga de gás + Outros" in t, "oportunidade de geladeira: título com equipamento e serviços")
    ok("Dificuldade de acesso" not in t, "sem acesso informado, a linha não aparece")
    cod = a.url.split("/dono/oportunidades/")[1].split("?")[0]

    # prestador vê Equipamento (e Acesso quando houver) antes de pagar
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod); a.wait_for_timeout(1200)
    t = texto(a)
    ok("Geladeira · Carga de gás" in t and "Dificuldade de acesso" not in t, "prestador vê equipamento e serviços (sem acesso, sem a linha)")
    ok("Rua das Flores" not in t, "antes de pagar: sem rua")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
