"""
PACOTE 52 (modo demonstração): Prestadores (Beta) — etapa 1 (perfil + lista do dono).
Administrador cria/edita/sai da rede; técnico não vê; dono lista, abre, pausa e liga.
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote52.py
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

    # --- Início -> Prestadores ---
    ok(a.locator(".atalho:has-text('Prestadores')").count() == 1, "Início do administrador tem o atalho Prestadores")
    a.locator(".atalho:has-text('Prestadores')").click(); a.wait_for_timeout(1200)
    t = texto(a)
    ok("Entre na rede de prestadores" in t and "Criar meu perfil" in t, "sem perfil: explica a rede e oferece 'Criar meu perfil'")
    ok("Indicações recebidas" not in t, "sem contadores de etapas futuras")

    # --- criar perfil: validações ---
    a.click("a:has-text('Criar meu perfil')"); a.wait_for_selector("#form-prestador"); a.wait_for_timeout(400)
    ok(a.input_value("input[name=nome]") != "", "nome sugerido: o da empresa")
    ok(a.locator("input[name=servicos]").count() == 3, "serviços: só os 3 fixos de ar condicionado (Pacote 62 tirou \"Todos\")")
    a.fill("input[name=nome]", "")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(500)
    t = texto(a)
    ok("#/prestadores/perfil" in a.url and "Digite o nome" in t and "Escolha ao menos um serviço" in t and "Escolha o estado" in t and "Informe seu WhatsApp" in t, "campos obrigatórios avisam")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Campinas")
    a.fill("input[name=whatsapp]", "123")
    a.fill("textarea[name=sobre]", "12 anos de experiência.")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(500)
    ok("WhatsApp" in texto(a) and "inválido" in texto(a).lower() and "#/prestadores/perfil" in a.url, "WhatsApp inválido bloqueia")
    a.fill("input[name=whatsapp]", "19999990000")
    ok(a.input_value("input[name=whatsapp]") == "(19) 99999-0000", "WhatsApp ganha máscara")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    ok(a.url.endswith("#/prestadores") and "Esquimó Refrigeração" in t and "Ligado" in t and "Limpeza" in t and "(19) 99999-0000" in t, "perfil criado aparece com selo Ligado")
    ok(a.locator("a:has-text('Editar perfil')").count() == 1 and a.locator("button:has-text('Sair da rede')").count() == 1, "Editar perfil e Sair da rede")

    # --- editar e pausar ---
    a.click("a:has-text('Editar perfil')"); a.wait_for_selector("#form-prestador"); a.wait_for_timeout(500)
    ok("Campinas" in a.inner_text("#campo-cidade") and a.input_value("input[name=raioKm]") == "30" and a.locator("input[name=servicos]:checked").count() == 1, "edição abre com os dados gravados")
    a.locator("label.chip:has-text('Pausado')").click()
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    ok("Você pausou as indicações" in t and "Pausado" in t, "pausar mostra aviso e selo")
    a.click("a:has-text('Editar perfil')"); a.wait_for_selector("#form-prestador"); a.wait_for_timeout(400)
    a.locator("label.chip:has-text('Ligado')").click()
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    ok("Você pausou" not in texto(a), "ligar de novo tira o aviso")

    # --- técnico não vê ---
    trocar(a, "tecnico@meutecnico.app")
    ok(a.locator(".atalho:has-text('Prestadores')").count() == 0, "técnico comum não tem o atalho")
    ir(a, "/prestadores")
    ok("#/prestadores" not in a.url and "Criar meu perfil" not in texto(a), "técnico não abre a tela por endereço")
    ok(a.locator(".menu-topo__item:has-text('Prestadores')").count() == 0, "menu do técnico sem Prestadores")

    # --- dono ---
    trocar(a, "dono@meutecnico.app")
    ok(a.locator(".menu-topo__item:has-text('Prestadores')").count() == 1, "menu do dono tem Prestadores")
    ir(a, "/dono/prestadores")
    t = texto(a)
    ok("Esquimó Refrigeração" in t and "Campinas/SP" in t and "raio 30 km" in t and "Ligado" in t, "dono vê o prestador na lista, com cidade e selo")
    ok("Todos (1)" in t and "Ligados (1)" in t and "Pausados (0)" in t, "contagens dos filtros")
    a.click("button:has-text('Pausados')"); a.wait_for_timeout(500)
    ok("Nada encontrado" in texto(a), "filtro Pausados sem ninguém")
    a.click("button:has-text('Todos')"); a.wait_for_timeout(400)
    a.fill("#busca-prestador", "xyz"); a.wait_for_timeout(600)
    ok("Nada encontrado" in texto(a), "busca sem resultado")
    a.fill("#busca-prestador", "campinas"); a.wait_for_timeout(600)
    ok("Esquimó Refrigeração" in texto(a), "busca por cidade acha")
    a.click("text=Esquimó Refrigeração"); a.wait_for_timeout(1200)
    t = texto(a)
    ok("/dono/prestadores/" in a.url and "Abrir WhatsApp" in t and "Pausar prestador" in t and "Limpeza" in t, "detalhe do prestador")
    ok("5519999990000" in (a.locator("a:has-text('Abrir WhatsApp')").get_attribute("href") or ""), "WhatsApp aponta para o número do prestador")
    ok(a.locator("a:has-text('Editar')").count() == 0, "dono não edita o perfil")
    a.click("button:has-text('Pausar prestador')"); a.wait_for_selector("dialog[open]")
    ok("Só você consegue desfazer" in a.inner_text("dialog[open]"), "pausar pede confirmação")
    dialogo(a, "Sim, pausar")
    t = texto(a)
    ok("Pausado pelo dono" in t and "Ligar de novo" in t, "pausado pelo dono: selo e botão Ligar de novo")

    # --- administrador vê a pausa do dono e não consegue desfazer ---
    trocar(a, "demo@meutecnico.app")
    ir(a, "/prestadores")
    t = texto(a)
    ok("pausado pelo dono do aplicativo" in t and "Pausado pelo dono" in t, "administrador vê que o dono pausou")
    a.click("a:has-text('Editar perfil')"); a.wait_for_selector("#form-prestador"); a.wait_for_timeout(400)
    a.fill("textarea[name=sobre]", "Atualizado.")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    ok("Atualizado." in t and "Pausado pelo dono" in t, "editar o perfil não desfaz a pausa do dono")

    # --- dono liga de novo ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/prestadores"); a.click("text=Esquimó Refrigeração"); a.wait_for_timeout(1200)
    a.click("button:has-text('Ligar de novo')"); a.wait_for_timeout(1200)
    ok("Pausar prestador" in texto(a) and "Pausado pelo dono" not in texto(a), "dono liga de novo (sem confirmação)")

    # --- administrador sai da rede e volta ---
    trocar(a, "demo@meutecnico.app")
    ir(a, "/prestadores")
    a.click("button:has-text('Sair da rede')"); a.wait_for_selector("dialog[open]")
    ok("ficam guardadas" in a.inner_text("dialog[open]"), "sair pede confirmação e avisa que o histórico fica")
    dialogo(a, "Sim, sair")
    t = texto(a)
    ok("Você saiu da rede" in t and "Voltar para a rede" in t, "depois de sair: 'Voltar para a rede'")
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/prestadores")
    ok("Nenhum prestador ainda" in texto(a), "quem saiu some da lista do dono")
    trocar(a, "demo@meutecnico.app")
    ir(a, "/prestadores"); a.click("a:has-text('Voltar para a rede')"); a.wait_for_selector("#form-prestador"); a.wait_for_timeout(400)
    ok(a.input_value("input[name=nome]") == "Esquimó Refrigeração" and a.locator("button:has-text('Entrar na rede')").count() + a.locator("[type=submit]:has-text('Entrar na rede')").count() >= 1, "voltar abre com os dados guardados e botão 'Entrar na rede'")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    ok("Ligado" in texto(a) and "Esquimó Refrigeração" in texto(a), "voltou para a rede")
    ok(not erros, f"sem erros de console ({erros[:2]})")
    a.close()
    nav.close()

print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
