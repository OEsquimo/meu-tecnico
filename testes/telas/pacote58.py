"""
PACOTE 58 (ajustado nos Pacotes 59 e 60): enviar o contato do cliente (nome + link do WhatsApp) na conversa do prestador, um botão só, e sem "undefined" em oportunidade antiga.
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote58.py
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

    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Campinas"); a.fill("input[name=whatsapp]", "19999990000")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    empresa = a.evaluate("import('/js/nucleo/sessao.js').then((m) => m.empresaId())")

    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/planos")
    if a.locator("button:has-text('Criar planos e regras padrão')").count():
        a.click("button:has-text('Criar planos e regras padrão')"); a.wait_for_timeout(1500)
    a.wait_for_selector("#form-regras")
    a.fill("#form-regras input[name=minutosReserva]", "15")
    a.fill("#form-regras input[name=chavePix]", "pix@meutecnico.app")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(1200)
    criar_oportunidade(a, "Limpeza", "40", "Maria Cliente", "19988887777")
    codigo = a.url.split("/dono/oportunidades/")[1]
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + codigo)
    a.click("button:has-text('Reservar por')"); a.wait_for_timeout(1500)
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600); dialogo(a, "Sim, já paguei")
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades"); ir(a, "/dono/oportunidades/" + codigo)
    a.wait_for_selector("[data-reserva]")
    a.locator("[data-reserva] button:has-text('Confirmar pagamento')").first.click(); a.wait_for_timeout(500); dialogo(a, "Sim, confirmar")

    t = texto(a)
    ok("Contato do cliente" in t and "Dados completos" not in t, "depois de confirmar: um só passo de envio (Pacote 59)")
    passo = "[data-passo='enviar-contato']"
    from urllib.parse import unquote
    ok("Não enviada" in a.inner_text(passo), "contato começa 'Não enviada'")
    ok("Compartilhar" not in texto(a), "sem menu de compartilhar nem arquivo (Pacote 60)")

    # --- um toque: abre o WhatsApp do prestador com nome e link do cliente e marca 'Enviada' ---
    a.evaluate("window.__abertos = []; window.open = (u) => { window.__abertos.push(u); return null; }")
    a.click(passo + " button:has-text('Enviar contato do cliente')"); a.wait_for_timeout(1200)
    ab = [unquote(u) for u in a.evaluate("window.__abertos") if u]
    ok(len(ab) == 1 and "wa.me/" in ab[0], f"abre a conversa do prestador: {ab[:1]}")
    ok("Maria Cliente" in ab[0] and "https://wa.me/5519988887777" in ab[0], "a mensagem leva o nome e o link do cliente")
    ok("Rua das Flores" not in ab[0], "sem endereço na mensagem (o prestador vê no app)")
    ok("Enviada" in a.inner_text(passo) and "Não enviada" not in a.inner_text(passo), "tocou: já fica 'Enviada'")
    ok(a.locator(passo + " button").count() == 1 and a.locator(passo + " button:has-text('Enviar de novo')").count() == 1, "o botão vira 'Enviar de novo'")
    ir(a, "/dono/oportunidades"); ir(a, "/dono/oportunidades/" + codigo)
    ok("Enviada" in a.inner_text(passo), "estado do contato fica guardado")

    # --- oportunidade antiga (sem endereço): nada de "undefined" ---
    a.evaluate("""(emp) => import('/js/nucleo/banco.js').then((m) => m.gravar([
      m.operacao.criar('oportunidades/ANTIGA23', { servico: 'Carga de gás', cidade: 'São Lourenço da Mata', bairro: 'Parque Capibaribe', resumo: '', valorCentavos: 1000, destinatarios: [emp], status: 'aberta', criadoEm: m.AGORA, atualizadoEm: m.AGORA }),
      m.operacao.criar('oportunidades/ANTIGA23/privado/contato', { nome: 'Paulo', whatsapp: '5581983259341', criadoEm: m.AGORA }),
      m.operacao.criar('reservas/MT-AAAAAA', { oportunidadeId: 'ANTIGA23', empresaId: emp, empresaNome: 'Esquimó', valorCentavos: 1000, status: 'confirmado', expiraEm: new Date(), criadoEm: m.AGORA, atualizadoEm: m.AGORA }),
    ]))""", empresa)
    ir(a, "/dono/oportunidades/ANTIGA23")
    a.evaluate("window.__abertos = []; window.open = (u) => { window.__abertos.push(u); return null; }")
    a.click("[data-passo='enviar-contato'] button:has-text('Enviar contato do cliente')"); a.wait_for_timeout(1200)
    ab = [unquote(u) for u in a.evaluate("window.__abertos") if u]
    ok(ab and "Paulo" in ab[0] and "undefined" not in ab[0] and "null" not in ab[0] and "https://wa.me/5581983259341" in ab[0], "oportunidade antiga: a mensagem sai certa, sem 'undefined'")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
