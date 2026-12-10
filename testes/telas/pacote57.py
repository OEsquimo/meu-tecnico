"""
PACOTE 57 (modo demonstração): Prestadores — oportunidade completa (Pix completo, vários serviços, vagas, prazo, mensagens e quem confirmou).
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote57.py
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

    # --- perfil do prestador (Limpeza + Instalação) ---
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Instalação')").first.click()
    a.fill("input[name=atende]", "Campinas")
    a.fill("input[name=whatsapp]", "19999990000")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)

    # --- dono: Pix completo e taxa padrão ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/planos")
    a.wait_for_selector("#form-regras")
    a.fill("#form-regras input[name=chavePix]", "financeiro@empresa.com.br")
    a.select_option("#form-regras select[name=tipoChavePix]", "email")
    a.fill("#form-regras input[name=titularPix]", "O Esquimó Climatização LTDA")
    a.fill("#form-regras input[name=instituicaoPix]", "Banco Inter")
    a.fill("#form-regras input[name=taxaPadrao]", "40")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(1200)
    ir(a, "/dono/planos"); a.wait_for_selector("#form-regras")
    ok(a.input_value("#form-regras input[name=titularPix]") == "O Esquimó Climatização LTDA" and a.input_value("#form-regras select[name=tipoChavePix]") == "email" and a.input_value("#form-regras input[name=taxaPadrao]") == "40,00", "Pix completo e taxa padrão ficam salvos")
    a.fill("#form-regras input[name=taxaPadrao]", "abc")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(600)
    ok("Valor inválido" in texto(a), "taxa padrão inválida avisa")
    a.fill("#form-regras input[name=taxaPadrao]", "40")

    # --- nova oportunidade: vários serviços, taxa padrão, vagas, prazo ---
    ir(a, "/dono/oportunidades/nova"); a.wait_for_selector("#form-op")
    escolher_servico(a, "Limpeza"); escolher_servico(a, "Instalação")
    ok(a.locator("[data-servicos-escolhidos] button").count() == 2, "dois serviços escolhidos")
    a.locator("label.chip:has-text('Comercial')").first.click()
    a.fill("input[name=aparelhos]", "3"); a.fill("textarea[name=descricao]", "3 splits do escritório")
    a.click("#form-op [type=submit]"); a.wait_for_selector("input[name=clienteNome]")
    a.fill("input[name=clienteNome]", "Mariana Souza"); a.fill("input[name=clienteWhatsapp]", "81988774321")
    a.fill("input[name=cidade]", "Campinas"); a.fill("input[name=bairro]", "Taquaral")
    a.fill("input[name=rua]", "Av. Norte-Sul"); a.fill("input[name=numero]", "1520"); a.fill("input[name=complemento]", "Sala 804")
    a.fill("input[name=referencia]", "Em frente ao shopping"); a.fill("textarea[name=observacoes]", "Portaria até 17h")
    a.locator("input[name=consentimento]").check(force=True)
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(300)
    ok(a.input_value("input[name=valor]") == "40,00", "a taxa padrão já vem preenchida")
    ok(a.input_value("select[name=vagas]") == "1" and a.locator("select[name=vagas] option").count() == 5, "vagas: padrão 1, de 1 a 5")
    ok(a.input_value("select[name=expiraHoras]") == "24", "prazo padrão 24 horas")
    prev = a.inner_text("[data-previa]")
    ok("Pix (E-mail): financeiro@empresa.com.br" in prev and "Titular: O Esquimó Climatização LTDA" in prev and "Banco Inter" in prev, "a prévia leva o Pix completo")
    ok("(81) 9****-**21" in prev and "Mariana" in prev and "Souza" not in prev and "Norte-Sul" not in prev and "Taquaral" in prev and "3 aparelhos · Comercial" in prev, "a prévia leva só dados parciais")
    a.fill("input[name=valor]", "50")
    ok("R$ 50,00" in a.inner_text("[data-previa]").replace("\xa0", " "), "a prévia acompanha a taxa digitada")
    ok("Marcar todos" not in texto(a), "com um só prestador não mostra 'Marcar todos'")
    a.select_option("select[name=vagas]", "2")
    a.locator("input[name=dest]").first.check()
    a.click("#form-dest [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    codigo = a.url.split("/dono/oportunidades/")[1]
    ok("Limpeza + Instalação" in t and "Comercial · 3 aparelhos" in t and "0 de 2 preenchidas" in t and "Expira em" in t and "Av. Norte-Sul, 1520 — Sala 804" in t and "Em frente ao shopping" in t, "detalhe do dono mostra pedido, vagas, prazo e endereço completo")

    # --- 1ª mensagem: preparada x enviada ---
    a.evaluate("window.__abertos = []; window.open = (u) => { window.__abertos.push(u); return null; }")
    ok("Não enviada" in texto(a), "antes de abrir: 'Não enviada'")
    a.click("[data-prestador] button:has-text('Abrir WhatsApp')"); a.wait_for_timeout(1200)
    ok("Preparada, falta enviar" in texto(a) and "Enviada" not in texto(a).replace("Preparada, falta enviar", ""), "abrir o WhatsApp só marca 'Preparada', nunca 'Enviada'")
    a.click("[data-prestador] button:has-text('Abrir WhatsApp')"); a.wait_for_timeout(1000)
    ok("Preparada, falta enviar" in texto(a), "abrir de novo continua 'Preparada'")
    a.click("[data-prestador] button:has-text('Marcar enviado')"); a.wait_for_timeout(1200)
    t = texto(a)
    ok("Enviada" in t and a.locator("[data-prestador] button:has-text('Abrir WhatsApp')").count() == 0, "dono confirma: 'Enviada' e some o botão")

    # --- prestador: vê o pedido (sem cliente), Pix completo, 2 vagas, reserva sem trava ---
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + codigo)
    t = texto(a)
    ok("Comercial · 3 aparelhos" in t and "3 splits do escritório" in t and "2 de 2 livres" in t and "Vale até" in t, "prestador vê atendimento, aparelhos, descrição, vagas e prazo")
    ok("Mariana" not in t and "Norte-Sul" not in t and "98877" not in t, "o cliente continua escondido")
    a.click("button:has-text('Reservar por')"); a.wait_for_timeout(1500)
    t = texto(a)
    ok("financeiro@empresa.com.br" in t and "O Esquimó Climatização LTDA" in t and "Banco Inter" in t and "E-mail" in t, "prestador vê chave, tipo, titular e instituição")
    cod_mt = a.inner_text("[data-codigo]").strip()
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600); dialogo(a, "Sim, já paguei")
    ok("Pagamento informado" in texto(a), "com 2 vagas reserva e informa o pagamento normalmente (sem trava)")

    # --- dono confirma: quem e quando; 2ª mensagem ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades/" + codigo)
    a.locator(f"[data-reserva='{cod_mt}'] button:has-text('Confirmar pagamento')").click(); a.wait_for_timeout(500)
    dialogo(a, "Sim, confirmar")
    t = texto(a)
    ok("1 de 2 preenchidas" in t, "confirmar conta uma vaga: 1 de 2")
    ok(a.locator("[data-decisao]").count() == 1 and "Confirmado por" in a.inner_text("[data-decisao]") and " em " in a.inner_text("[data-decisao]"), "registra quem confirmou e quando")
    a.evaluate("window.__abertos = []; window.open = (u) => { window.__abertos.push(u); return null; }")
    ok("1. Dados completos" in t and "2. Contato do cliente" in t and "Não enviada" in t, "depois de confirmar aparecem os 2 passos de envio, não enviados")
    a.click("[data-passo='abrir-segunda'] button:has-text('Abrir WhatsApp')"); a.wait_for_timeout(1200)
    abertos = [u for u in a.evaluate("window.__abertos") if u]
    from urllib.parse import unquote
    msg = unquote(abertos[0]) if abertos else ""
    ok("wa.me/5519999990000" in abertos[0] and "Mariana Souza" in msg and "(81) 98877-4321" in msg and "Av. Norte-Sul, 1520" in msg and "Sala 804" in msg and "Em frente ao shopping" in msg and "Portaria até 17h" in msg, "2ª mensagem leva os dados completos do cliente")
    ok("Preparada, falta enviar" in texto(a), "dados completos ficam 'Preparados' até o dono confirmar")
    a.click("[data-passo='abrir-segunda'] button:has-text('Marcar enviado')"); a.wait_for_timeout(1200)
    ok(a.locator("[data-passo='abrir-segunda'] button").count() == 0, "dados completos marcados como enviados")

    # --- prestador vê o contato completo (liberado) ---
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + codigo)
    t = texto(a)
    ok("Mariana Souza" in t and "(81) 98877-4321" in t, "prestador com pagamento confirmado vê o cliente")

    # --- 1 vaga: confirmar esgota; prazo vencido ---
    trocar(a, "dono@meutecnico.app")
    criar_oportunidade(a, "Limpeza", "30", "Joao Cliente", "19977776666")
    cod1 = a.url.split("/dono/oportunidades/")[1]
    ok("0 de 1 preenchidas" in texto(a), "padrão: 1 vaga")
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod1)
    a.click("button:has-text('Reservar por')"); a.wait_for_timeout(1500)
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600); dialogo(a, "Sim, já paguei")
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades/" + cod1)
    a.locator("[data-reserva] button:has-text('Confirmar pagamento')").first.click(); a.wait_for_timeout(500); dialogo(a, "Sim, confirmar")
    t = texto(a)
    ok("1 de 1 preenchidas" in t and "Vagas preenchidas" in t, "1 vaga confirmada: a oportunidade passa a 'Vagas preenchidas'")

    criar_oportunidade(a, "Instalação", "30", "Ana Cliente", "19966665555")
    cod2 = a.url.split("/dono/oportunidades/")[1]
    a.evaluate("(c) => import('/js/nucleo/banco.js').then((m) => m.gravar([m.operacao.atualizar('oportunidades/' + c, { expiraEm: new Date(Date.now() - 60000) })]))", cod2)
    ir(a, "/dono/oportunidades"); ir(a, "/dono/oportunidades/" + cod2)
    ok("Expirada" in texto(a) and "prazo desta oportunidade acabou" in texto(a), "dono vê a oportunidade vencida")
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + cod2)
    t = texto(a)
    ok("O prazo desta oportunidade acabou" in t and a.locator("button:has-text('Reservar')").count() == 0, "prestador não consegue reservar depois do prazo")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
