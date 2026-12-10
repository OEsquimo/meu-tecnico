"""
PACOTE 58 (modo demonstração): compartilhar o contato do cliente (vCard) com o prestador, plano B e sem "undefined" em oportunidade antiga.
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote58.py
"""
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
    pag.fill("input[name=cidade]", cidade); pag.fill("input[name=bairro]", "Centro")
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
    a.fill("input[name=atende]", "Campinas"); a.fill("input[name=whatsapp]", "19999990000")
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
    ok("1. Dados completos" in t and "2. Contato do cliente" in t, "depois de confirmar: 2 passos de envio")
    passo = "[data-passo='compartilhar-contato']"
    ok("Não enviada" in a.inner_text(passo), "cartão começa 'Não enviada'")

    # --- celular que compartilha: o menu abre com o arquivo .vcf ---
    a.evaluate("""() => {
      window.__share = null;
      navigator.canShare = () => true;
      navigator.share = async (d) => { window.__share = { nome: d.files[0].name, tipo: d.files[0].type, texto: await d.files[0].text() }; };
    }""")
    a.click(passo + " button:has-text('Compartilhar contato')"); a.wait_for_timeout(1200)
    s = a.evaluate("window.__share")
    ok(s and s["nome"] == "Maria Cliente.vcf" and s["tipo"].startswith("text/vcard"), "abre o menu de compartilhar com o arquivo 'Maria Cliente.vcf'")
    ok(s and "FN:Maria Cliente" in s["texto"] and "waid=5519988887777" in s["texto"] and "TEL;type=CELL" in s["texto"], "o cartão leva nome e telefone com waid (botão Conversar)")
    ok("Preparada, falta enviar" in a.inner_text(passo), "compartilhou: fica 'Preparada', nunca 'Enviada'")
    a.click(passo + " button:has-text('Marcar enviado')"); a.wait_for_timeout(1200)
    ok("Enviada" in a.inner_text(passo) and a.locator(passo + " button").count() == 0, "dono confirma: 'Enviada' e somem os botões")

    # --- dono fecha o menu sem escolher: nada muda ---
    ir(a, "/dono/oportunidades"); ir(a, "/dono/oportunidades/" + codigo)
    ok("Enviada" in a.inner_text(passo), "estado do cartão fica guardado")

    # --- cancelou o menu (AbortError) ---
    cod2 = None
    trocar(a, "dono@meutecnico.app")
    criar_oportunidade(a, "Limpeza", "30", "Joao Cliente", "19977776666")
    cod2 = a.url.split("/dono/oportunidades/")[1]
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod2)
    a.click("button:has-text('Reservar por')"); a.wait_for_timeout(1500)
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600); dialogo(a, "Sim, já paguei")
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades/" + cod2)

    a.locator("[data-reserva] button:has-text('Confirmar pagamento')").first.click(); a.wait_for_timeout(500); dialogo(a, "Sim, confirmar")
    a.evaluate("""() => {
      navigator.canShare = () => true;
      navigator.share = async () => { const e = new Error('cancelado'); e.name = 'AbortError'; throw e; };
    }""")
    a.click(passo + " button:has-text('Compartilhar contato')"); a.wait_for_timeout(1000)
    ok("Não enviada" in a.inner_text(passo), "fechar o menu sem escolher não marca nada")

    # --- celular sem suporte: baixa o arquivo (plano B) ---
    a.evaluate("() => { navigator.canShare = undefined; }")
    with a.expect_download() as dl:
        a.click(passo + " button:has-text('Compartilhar contato')")
    ok(dl.value.suggested_filename == "Joao Cliente.vcf", "sem suporte: baixa 'Joao Cliente.vcf'")
    a.wait_for_timeout(300)
    ok("Contato baixado" in a.inner_text("body"), "plano B: avisa o que fazer (aviso na tela)")
    a.wait_for_timeout(900)
    ok("Preparada, falta enviar" in a.inner_text(passo), "plano B: avisa o que fazer e marca 'Preparada'")

    # --- oportunidade antiga (sem endereço): nada de "undefined" ---
    a.evaluate("""(emp) => import('/js/nucleo/banco.js').then((m) => m.gravar([
      m.operacao.criar('oportunidades/ANTIGA23', { servico: 'Carga de gás', cidade: 'São Lourenço da Mata', bairro: 'Parque Capibaribe', resumo: '', valorCentavos: 1000, destinatarios: [emp], status: 'aberta', criadoEm: m.AGORA, atualizadoEm: m.AGORA }),
      m.operacao.criar('oportunidades/ANTIGA23/privado/contato', { nome: 'Paulo', whatsapp: '5581983259341', criadoEm: m.AGORA }),
      m.operacao.criar('reservas/MT-AAAAAA', { oportunidadeId: 'ANTIGA23', empresaId: emp, empresaNome: 'Esquimó', valorCentavos: 1000, status: 'confirmado', expiraEm: new Date(), criadoEm: m.AGORA, atualizadoEm: m.AGORA }),
    ]))""", empresa)
    ir(a, "/dono/oportunidades/ANTIGA23")
    a.evaluate("window.__abertos = []; window.open = (u) => { window.__abertos.push(u); return null; }")
    a.click("[data-passo='abrir-segunda'] button:has-text('Abrir WhatsApp')"); a.wait_for_timeout(1200)
    from urllib.parse import unquote
    abertos = [u for u in a.evaluate("window.__abertos") if u]
    msg = unquote(abertos[0]) if abertos else ""
    ok("Paulo" in msg and "(81) 98325-9341" in msg and "São Lourenço da Mata — Parque Capibaribe" in msg and "undefined" not in msg and "null" not in msg, "oportunidade antiga: a mensagem não tem 'undefined'")
    a.evaluate("""() => { navigator.canShare = () => true; window.__c = null; navigator.share = async (d) => { window.__c = await d.files[0].text(); }; }""")
    a.click("[data-passo='compartilhar-contato'] button:has-text('Compartilhar contato')"); a.wait_for_timeout(1200)
    c = a.evaluate("window.__c") or ""
    ok("FN:Paulo" in c and "undefined" not in c and "waid=5581983259341" in c, "cartão da oportunidade antiga também sai certo")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
