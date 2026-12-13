"""
PACOTE 59 (modo demonstração): área de atuação, "todos os serviços", tipo Industrial, prestador cadastrado pelo dono (sem login), registro do pagamento e um botão só para enviar o contato.
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote59.py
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


def criar_oportunidade(pag, servico, valor, nome, zap, tipo="Residencial", quem=None, cidade="Campinas"):
    """Passos 1 a 3 da nova oportunidade; escolhe o tipo e marca o prestador pelo nome."""
    pag.evaluate("location.hash='#/dono/oportunidades/nova'"); pag.wait_for_selector("#form-op")
    escolher_servico(pag, servico)
    pag.locator(f"label.chip:has-text('{tipo}')").first.click()
    pag.click("#form-op [type=submit]"); pag.wait_for_selector("input[name=clienteNome]")
    pag.fill("input[name=clienteNome]", nome); pag.fill("input[name=clienteWhatsapp]", zap)
    escolher_local(pag, cidade); pag.fill("input[name=bairro]", "Centro")
    pag.fill("input[name=rua]", "Rua das Flores"); pag.fill("input[name=numero]", "10")
    pag.locator("input[name=consentimento]").check(force=True)
    pag.click("#form-op [type=submit]"); pag.wait_for_selector("#form-dest"); pag.wait_for_timeout(300)
    pag.fill("input[name=valor]", valor)
    pag.locator(f"label:has-text('{quem}') input[name=dest]").first.check(force=True)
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

    # --- prestador com login: o perfil ganhou "todos os serviços" e a área de atuação ---
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    ok(a.locator("input[name=areas]").count() == 3 and a.locator("input[name=areas]:checked").count() == 0, "perfil: 3 áreas de atuação, nenhuma marcada por padrão (Pacote 60)")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()  # o prestador marca só a que atende
    escolher_local(a, "Recife"); a.fill("input[name=whatsapp]", "81999990000")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    ok(a.locator("input[name=areas]:checked").count() == 1 and a.locator("input[name=areas][value=residencial]:checked").count() == 1, "perfil: guardou só a área Residencial")
    a.locator("label.chip:has-text('Residencial')").first.click()   # desmarca
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(800)
    ok("Marque onde você atua" in a.inner_text("#form-prestador"), "perfil: sem nenhuma área o app avisa")
    a.locator("label.chip:has-text('Residencial')").first.click()
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1200)
    empresa = a.evaluate("import('/js/nucleo/sessao.js').then((m) => m.empresaId())")

    # --- dono cadastra um prestador sem login ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/planos")
    if a.locator("button:has-text('Criar planos e regras padrão')").count():
        a.click("button:has-text('Criar planos e regras padrão')"); a.wait_for_timeout(1500)
    a.wait_for_selector("#form-regras")
    a.fill("#form-regras input[name=minutosReserva]", "15")
    a.fill("#form-regras input[name=chavePix]", "pix@meutecnico.app")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(1200)

    ir(a, "/dono/prestadores")
    ok(a.locator("a:has-text('Novo prestador'), button:has-text('Novo prestador')").count() == 1, "a lista do dono tem 'Novo prestador'")
    a.click("a:has-text('Novo prestador')"); a.wait_for_selector("#form-prestador")
    ordem = [e.get_attribute("name") for e in a.query_selector_all("#form-prestador [name]") if e.get_attribute("name") in ("nome", "whatsapp", "servicos", "areas", "estado")]
    ok(ordem[:3] == ["nome", "whatsapp", "servicos"] and "areas" in ordem and ordem.index("areas") < ordem.index("estado"), "cadastro na ordem pedida: nome, WhatsApp, serviços, área e local")
    ok("Nome da empresa" in a.inner_text("#form-prestador") and a.locator("input[name=ativo]").count() == 0, "cadastro do dono: 'Nome da empresa' e sem 'Receber indicações'")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(600)
    ok(a.locator("[data-erro], .campo__erro").count() > 0, "cadastro vazio mostra os avisos")
    a.fill("input[name=nome]", "Gelo Norte"); a.fill("input[name=whatsapp]", "81988880000")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Instalação')").first.click(); a.locator("label.chip:has-text('Manutenção')").first.click()
    ok(a.locator("input[name=servicos]:checked").count() == 3, "marcar os 3 serviços de ar condicionado (Pacote 62: já quer dizer 'faz todos')")
    a.locator("label.chip:has-text('Comercial')").first.click(); a.locator("label.chip:has-text('Industrial')").first.click()
    escolher_local(a, "Recife")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1800)
    t = texto(a)
    idext = a.url.split("/dono/prestadores/")[1]
    ok(idext.startswith("ext-") and "Gelo Norte" in t and "Todos os serviços" in t and "Comercial, Industrial" in t and "recebe só pelo WhatsApp" in t, "detalhe: nome, 'Todos os serviços', áreas e 'só pelo WhatsApp'")
    ok("E-mail do administrador" not in t and a.locator("a:has-text('Editar cadastro')").count() == 1, "sem e-mail de administrador; com 'Editar cadastro'")
    ir(a, "/dono/prestadores")
    ok("só WhatsApp" in texto(a), "a lista marca quem recebe só pelo WhatsApp")

    ir(a, "/dono/prestadores/" + idext + "/editar"); a.wait_for_selector("#form-prestador")
    ok(a.input_value("input[name=nome]") == "Gelo Norte" and a.locator("input[name=servicos]:checked").count() == 3, "editar: traz o que foi cadastrado")
    a.fill("input[name=nome]", "Gelo Norte Ltda"); a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    ok("Gelo Norte Ltda" in texto(a), "editar: salvou o novo nome")
    ir(a, "/dono/prestadores/" + empresa + "/editar")
    ok("Só dá para editar prestador cadastrado por você" in texto(a), "quem tem login não é editado pelo dono")

    # --- nova oportunidade: tipo Industrial, filtro por área e 'todos' ---
    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    ok("Industrial" in a.inner_text("#form-op") and "Urgente" not in a.inner_text("#form-op"), "tipos de atendimento: Residencial, Comercial, Industrial (sem Urgente)")
    escolher_servico(a, "Limpeza")
    a.locator("label.chip:has-text('Industrial')").first.click()
    a.click("#form-op [type=submit]"); a.wait_for_selector("input[name=clienteNome]")
    a.fill("input[name=clienteNome]", "Maria Cliente"); a.fill("input[name=clienteWhatsapp]", "19988887777")
    escolher_local(a, "Recife"); a.fill("input[name=bairro]", "Boa Viagem")
    a.fill("input[name=rua]", "Rua das Flores"); a.fill("input[name=numero]", "10")
    a.locator("input[name=consentimento]").check(force=True)
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(300)
    t = a.inner_text("#form-dest")
    ok("Gelo Norte Ltda" in t and "só WhatsApp" in t, "industrial: aparece o prestador 'todos os serviços' que atua em industrial")
    ok("Esquimó" not in t, "industrial: não aparece quem atua só em residencial")

    ir(a, "/dono/oportunidades")
    criar_oportunidade(a, "Limpeza", "40", "Maria Cliente", "19988887777", tipo="Industrial", quem="Gelo Norte Ltda", cidade="Recife")
    codigo = a.url.split("/dono/oportunidades/")[1]
    t = texto(a)
    ok("Industrial" in t and "só WhatsApp" in t, "detalhe da oportunidade: tipo Industrial e prestador 'só WhatsApp'")

    # --- 1ª mensagem sem link para quem não tem login ---
    a.evaluate("window.__abertos = []; window.open = (u) => { window.__abertos.push(u); return null; }")
    a.click("[data-prestador] button:has-text('Abrir WhatsApp')"); a.wait_for_timeout(1200)
    from urllib.parse import unquote
    abertos = [u for u in a.evaluate("window.__abertos") if u]
    msg = unquote(abertos[0]) if abertos else ""
    ok("wa.me/5581988880000" in abertos[0] and "responda PAGUEI" in msg and "toque no link" not in msg and "http" not in msg.replace("https://wa.me", ""), "1ª mensagem do prestador sem login: sem link, só 'responda PAGUEI'")
    ok("Industrial" in msg and "pix@meutecnico.app" in msg, "1ª mensagem leva o tipo e o Pix")

    # --- o dono registra o pagamento; contato; uma vaga ---
    ok(a.locator("button:has-text('Registrar pagamento recebido')").count() == 1 and "Contato do cliente" not in texto(a), "antes do pagamento só há 'Registrar pagamento recebido'")
    a.click("button:has-text('Registrar pagamento recebido')"); a.wait_for_timeout(500)
    ok("O Pix já caiu na sua conta?" in a.inner_text("dialog[open]"), "pede confirmação antes de registrar")
    dialogo(a, "Sim, registrar")
    t = texto(a)
    ok("Confirmado" in t and "Contato do cliente" in t and "1 de 1 preenchidas" in t or "Vagas preenchidas" in t, "pagamento registrado: reserva confirmada e vaga contada")
    ok(a.locator("button:has-text('Registrar pagamento recebido')").count() == 0, "o botão de registrar some depois do pagamento")
    ok(a.locator("button:has-text('Enviar contato do cliente')").count() == 1, "agora aparece 'Enviar contato do cliente'")
    a.evaluate("window.__abertos = []; window.open = (u) => { window.__abertos.push(u); return null; }")
    a.click("button:has-text('Enviar contato do cliente')"); a.wait_for_timeout(1200)
    ab = [unquote(u) for u in a.evaluate("window.__abertos") if u]
    ok(ab and "wa.me/5581988880000" in ab[0] and "https://wa.me/5519988887777" in ab[0] and "Maria Cliente" in ab[0] and "Enviada" in texto(a), "abre o WhatsApp do prestador com o link do cliente e marca 'Enviada'")

    # --- prestador com login continua vendo o fluxo antigo; oportunidade antiga com 'urgente' abre ---
    a.evaluate("""(emp) => import('/js/nucleo/banco.js').then((m) => m.gravar([
      m.operacao.criar('oportunidades/URGENT23', { servico: 'Limpeza', servicos: ['Limpeza'], tipoAtendimento: 'urgente', aparelhos: 1, cidade: 'Recife', bairro: 'Boa Viagem', resumo: '', valorCentavos: 1000, vagas: 1, vagasPreenchidas: 0, destinatarios: [emp], status: 'aberta', criadoEm: m.AGORA, atualizadoEm: m.AGORA }),
    ]))""", empresa)
    ir(a, "/dono/oportunidades/URGENT23")
    ok("Urgente" in texto(a), "oportunidade antiga 'Urgente' continua abrindo com o rótulo antigo")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
