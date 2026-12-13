"""
PACOTE 55 (modo demonstração): Prestadores — etapa 3 (reserva, Pix, confirmação do dono e liberação do contato).
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote55.py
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

    # --- perfil do prestador ---
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Instalação')").first.click()  # a lista de serviços da oportunidade vem dos prestadores Ligados (Pacote 57)
    a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Campinas")
    a.fill("input[name=whatsapp]", "19999990000")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)

    # --- dono: minutos de reserva (editável) e chave Pix; cria a oportunidade ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/planos")
    if a.locator("button:has-text('Criar planos e regras padrão')").count():
        a.click("button:has-text('Criar planos e regras padrão')"); a.wait_for_timeout(1500)
    a.wait_for_selector("#form-regras")
    ok(a.input_value("#form-regras input[name=minutosReserva]") == "10", "regras gerais: reserva de 10 minutos por padrão")
    a.fill("#form-regras input[name=minutosReserva]", "0")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(600)
    ok("Use de 1 a 60 minutos" in texto(a), "minutos inválidos avisam")
    a.fill("#form-regras input[name=minutosReserva]", "15")
    a.fill("#form-regras input[name=chavePix]", "pix@meutecnico.app")
    a.click("#form-regras [type=submit]"); a.wait_for_timeout(1200)
    criar_oportunidade(a, "Limpeza", "40", "Maria Cliente", "19988887777")
    codigo = a.url.split("/dono/oportunidades/")[1]
    ok("Nenhum prestador reservou ainda" in texto(a), "dono: detalhe sem reservas")

    # --- prestador reserva ---
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + codigo)
    t = texto(a)
    ok("Reservar por 15 minutos" in t and "Maria" not in t, "prestador vê 'Reservar por 15 minutos' (tempo definido pelo dono), sem cliente")
    a.click("button:has-text('Reservar por 15 minutos')"); a.wait_for_timeout(1500)
    t = texto(a)
    cod_mt = a.inner_text("[data-codigo]").strip()
    ok(cod_mt.startswith("MT-") and len(cod_mt) == 9, "mostra o código MT-xxxxxx")
    ok("pix@meutecnico.app" in t and "R$ 40,00" in t and "Oportunidade reservada para você" in t, "mostra a chave Pix do dono, o valor e o aviso de reserva")
    ok(a.locator("[data-contagem]").count() == 1 and a.inner_text("[data-contagem]").startswith("14:") or a.inner_text("[data-contagem]").startswith("15:"), "contagem regressiva de ~15 minutos")
    ok("Maria" not in t, "contato ainda escondido")

    # --- outro prestador (mesma empresa demo não serve): a vaga está ocupada para quem não é dono dela ---
    # --- já paguei ---
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600)
    dialogo(a, "Sim, já paguei")
    t = texto(a)
    ok("Pagamento informado" in t and "Maria" not in t, "após 'Já paguei': aguardando o dono, sem contato")

    # --- dono confere ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades")
    ok("Conferir pagamento" in texto(a), "lista do dono destaca 'Conferir pagamento'")
    ir(a, "/dono/oportunidades/" + codigo)
    t = texto(a)
    ok(cod_mt in t and "Pagamento informado" in t and "Esquimó" in t, "dono vê a reserva com o código MT")
    a.click("button:has-text('Devolver / não confirmar')"); a.wait_for_timeout(500)
    dialogo(a, "Sim, devolver")
    ok("Devolvido" in texto(a), "dono pode devolver")

    # prestador: devolvido -> pode reservar de novo
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + codigo)
    ok("não confirmou o seu pagamento" in texto(a) and a.locator("button:has-text('Reservar por 15 minutos')").count() == 1, "após devolução o prestador pode reservar de novo")
    a.click("button:has-text('Reservar por 15 minutos')"); a.wait_for_timeout(1500)
    novo_mt = a.inner_text("[data-codigo]").strip()
    ok(novo_mt != cod_mt, "nova reserva gera outro código")
    a.click("button:has-text('Já paguei')"); a.wait_for_timeout(600); dialogo(a, "Sim, já paguei")

    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades/" + codigo)
    a.locator(f"[data-reserva='{novo_mt}'] button:has-text('Confirmar pagamento')").click(); a.wait_for_timeout(500)
    dialogo(a, "Sim, confirmar")
    ok("Confirmado" in texto(a) and a.locator(f"[data-reserva='{novo_mt}'] button:has-text('Confirmar pagamento'), [data-reserva='{novo_mt}'] button:has-text('Devolver')").count() == 0 and "Confirmado por" in texto(a), "dono confirma: reserva fica Confirmada, sem Confirmar/Devolver, com quem confirmou (Pacote 57)")

    # --- contato liberado ---
    trocar(a, "demo@meutecnico.app")
    ir(a, "/o/" + codigo)
    t = texto(a)
    ok("Maria Cliente" in t and "(19) 98888-7777" in t, "contato do cliente aparece depois da confirmação")
    href = a.locator("a:has-text('Abrir WhatsApp')").first.get_attribute("href")
    ok(href is not None and "wa.me/5519988887777" in href, "botão abre o WhatsApp do cliente")

    # --- tempo acabou (reserva já vencida) ---
    trocar(a, "dono@meutecnico.app")
    criar_oportunidade(a, "Instalação", "30", "Joao Cliente", "19977776666")
    cod2 = a.url.split("/dono/oportunidades/")[1]
    trocar(a, "demo@meutecnico.app")
    a.evaluate("""async (c) => {
      const o = await import('/js/servicos/oportunidades.js'); const r = await import('/js/servicos/reservas.js');
      const op = await o.lerOportunidade(c);
      await r.reservarOportunidade({ oportunidade: op, empresaId: (await import('/js/nucleo/sessao.js')).empresaId(), empresaNome: 'Esquimó', minutos: -1 });
    }""", cod2)
    ir(a, "/o/" + cod2)
    t = texto(a)
    ok("O tempo da reserva acabou" in t and a.locator("button:has-text('Reservar de novo')").count() == 1 and a.locator("button:has-text('Já paguei')").count() == 1, "reserva vencida: avisa, permite 'Já paguei' ou reservar de novo")
    a.click("button:has-text('Reservar de novo')"); a.wait_for_timeout(1500)
    ok("Oportunidade reservada para você" in texto(a), "reservar de novo funciona")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
