"""
PACOTE 24 (modo demonstração):
 A) Enviar horários (administrador): não escolhe mais o serviço; o link oferece os tipos de serviço ao cliente.
 B) Página do cliente: escolhe o(s) serviço(s) (nome só), "Não sei ainda" vale sozinho; mensagem com 🔧 e link do app separado.
 C) Agendar: aviso "Serviços pedidos" (só informativo).
 D) Agenda: cancelado de hoje continua aparecendo no dia de hoje.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote24.py
"""
import re
import urllib.parse
from playwright.sync_api import sync_playwright
from _local import clicar_acao, contar_acao, contar_menus, abrir_menu_do_aparelho, opcoes_do_menu, cliente_marcar, cliente_enviar, cliente_seguir, cliente_quando
from _quando import _abrir_dia, _abrir_no_mes, CALENDARIO, SELETOR

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(path='testes/telas/sem-aviso.js')
    pag = ctx.new_page()
    erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)

    # A) administrador
    pag.evaluate("location.hash='#/ferramentas/horarios'"); pag.wait_for_timeout(1500)
    if pag.locator("#form-whatsapp").count():
        pag.fill("input[name=telefone]", "81983259341"); pag.click("#form-whatsapp [type=submit]"); pag.wait_for_timeout(1500)
    ok(pag.locator("label.chip").count() == 0 and "Qual serviço" not in pag.inner_text("body"), "o administrador não escolhe serviço ao enviar os horários")
    link = re.search(r"https?://\S+#/horarios\?\S+", pag.inner_text("#mensagem-previa")).group(0)
    ok("ts=" not in link, "pacote 74: o link não leva mais os tipos de serviço (a lista do cliente é fixa)")

    # B) cliente
    ctx2 = nav.new_context(viewport={"width": 390, "height": 844})
    cli = ctx2.new_page()
    cli.on("pageerror", lambda e: erros.append(str(e)))
    cli.goto(link); cli.wait_for_selector("#area-aparelhos"); cli.wait_for_timeout(500)
    ok("Qual equipamento?" in cli.inner_text("body"), "o cliente vê 'Qual equipamento?' (primeiro passo)")
    cliente_marcar(cli, "Ar condicionado", ("Instalação", "Limpeza"), btus="12000")
    nomes = cli.locator('#area-aparelhos input[name="servico-0"]').evaluate_all("els => els.map(e => e.value)")
    ok(nomes[:3] == ["Limpeza", "Instalação", "Manutenção preventiva"] and len(nomes) > 3, "ar condicionado: lista única, com Limpeza, Instalação e Manutenção preventiva no começo")
    ok(cli.locator('#area-aparelhos input[name="servico-0"]:checked').count() == 2, "pode marcar vários serviços no mesmo aparelho")
    cliente_seguir(cli); cliente_quando(cli)
    cli.fill("input[name=nome]", "Cláudia"); cli.fill("input[name=whatsapp]", "81 99999-1234")
    cli.fill("input[name=rua]", "Rua A"); cli.fill("input[name=numero]", "10"); cli.fill("input[name=bairro]", "Centro"); cli.fill("input[name=cidade]", "Recife"); cli.fill("input[name=uf]", "PE")
    cliente_enviar(cli)
    zap = urllib.parse.unquote(cli.get_attribute("#enviar-pedido", "href"))
    ok("❄️ Ar condicionado 12.000 BTUs: Limpeza, Instalação" in zap, "a mensagem leva o aparelho e os serviços dele (❄️)")
    ok(zap.index("📱") < zap.index("❄️"), "❄️ vem depois do WhatsApp")
    ok("— Técnico: abrir no app\n\nhttp" in zap, "o link do app fica separado, no fim, por uma linha em branco")
    link_app = re.search(r"https?://\S+#/agendar\?\S+", zap).group(0)

    # C) Agendar
    pag.goto(link_app); pag.wait_for_timeout(2500)
    ok("Aparelhos: Ar condicionado 12.000 BTUs: Limpeza, Instalação" in pag.inner_text("body"), "Agendar mostra os aparelhos do pedido no aviso")

    # D) cancelado de hoje aparece na Agenda de hoje
    pag.evaluate("location.hash='#/agendar'"); pag.wait_for_timeout(900)
    pag.locator("[data-acao=escolher-cliente]", has_text="Ana Lima").click(); pag.wait_for_timeout(600)
    from datetime import date
    hoje = date.today().isoformat()
    _abrir_no_mes(pag, hoje)
    botao_hoje = pag.locator(f"{CALENDARIO} [data-acao=quando-dia][data-iso='{hoje}']")
    if not botao_hoje.is_enabled():
        # Fora do expediente (ex.: madrugada) hoje não tem horário livre: não dá para agendar hoje nem cancelar hoje.
        print("  (hoje sem horário livre: parte D ignorada)")
    else:
        _abrir_dia(pag, hoje)
        horas = pag.locator(f"{SELETOR} [data-acao=seletor-hora]:not([disabled])")
        horas.last.click(); pag.click(f"{SELETOR} [data-acao=seletor-confirmar]"); pag.wait_for_timeout(300)
        pag.click("#botao-salvar"); pag.wait_for_timeout(1500)
        clicar_acao(pag, "cancelar-servico"); pag.wait_for_timeout(400)
        pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(1200)
        pag.evaluate("location.hash='#/agenda'"); pag.wait_for_timeout(1500)
        ok("Cancelado" in pag.inner_text("#conteudo").split("Agendar hoje")[-1], "Agenda: o cancelado de hoje aparece no dia de hoje")

    ok(not erros, f"sem erros de JavaScript ({erros[:2]})")
    nav.close()

print("\nFALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
