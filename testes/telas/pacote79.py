"""
PACOTE 79 — conferência do pedido em blocos de largura inteira + contador corrido.
 A) Cliente (administrador): "1 de 5" ... "5 de 5"; "+ Outro aparelho" aumenta o total (+2); "Aparelho N" em letra pequena.
 B) Conferência: blocos sem texto cortado (nenhum bloco passa da largura da tela), "Editar" à direita, autorização depois dos dados.
 C) Link do dono: total uma unidade menor (sem dia e horário).
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote79.py
"""
import urllib.parse
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def consulta(dono=False):
    """Consulta do link do cliente, montada pelo próprio código do app (dias livres a partir de amanhã)."""
    import json, subprocess, datetime
    hoje = datetime.date.today()
    dias = [{"iso": (hoje + datetime.timedelta(days=d)).isoformat(), "horas": ["09:00", "14:00"]} for d in (2, 3)]
    js = ("import('./public/js/dominio/link-horarios.js').then(m => console.log(m.consultaDoLinkDeHorarios("
          + json.dumps({"empresa": "Frio Certo", "whatsapp": "5581983259341", "dias": dias, "geradoEm": hoje.isoformat(), "modo": "dono" if dono else "agenda"}) + ")))")
    return subprocess.check_output(["node", "-e", js], text=True).strip()


with sync_playwright() as p:
    b = p.chromium.launch()
    pag = b.new_page(viewport={"width": 360, "height": 740})
    pag.goto(f"{BASE}#/horarios?{consulta()}"); pag.wait_for_selector(".folha"); pag.wait_for_timeout(500)
    pag.click("[data-acao=finalidade][data-valor=agendar]"); pag.wait_for_selector("#area-aparelhos"); pag.wait_for_timeout(300)  # Pacote 90: primeiro passo "O que você precisa?"
    topo = lambda: pag.inner_text(".folha__passo")
    ok(topo() == "1 de 5" and "Aparelho 1" in pag.inner_text(".folha__aparelho"), "A) começa em '1 de 5' com 'Aparelho 1' embaixo")
    pag.locator('input[name="equipamento-0"][value="Geladeira"]').click(); pag.wait_for_timeout(400)
    ok(topo() == "2 de 5", "fora o ar condicionado, avança sozinho: '2 de 5'")
    pag.locator('input[name="servico-0"]').first.click(); pag.wait_for_timeout(200)
    pag.click("[data-acao=mais-aparelho]"); pag.wait_for_timeout(400)
    ok(topo() == "3 de 7" and "Aparelho 2" in pag.inner_text(".folha__aparelho"), "A) '+ Outro aparelho' soma 2 passos: '3 de 7' e 'Aparelho 2'")
    pag.locator('input[name="equipamento-1"][value="Freezer"]').click(); pag.wait_for_timeout(400)
    pag.locator('input[name="servico-1"]').first.click(); pag.wait_for_timeout(200)
    pag.click("[data-acao=passo-avancar]"); pag.wait_for_timeout(400)
    ok(topo() == "5 de 7", "dia e horário é o 5º de 7")
    pag.locator("[data-acao=dia]:not([disabled])").first.click(); pag.wait_for_timeout(300)
    pag.locator("[data-acao=hora]").first.click(); pag.wait_for_timeout(200)
    pag.click("[data-acao=passo-avancar]"); pag.wait_for_timeout(400)
    ok(topo() == "6 de 7", "seus dados é o 6º de 7")
    for nome, valor in [("nome", "Maria Souza com um nome bem comprido para testar quebra"), ("whatsapp", "81988887766"), ("rua", "Rua das Flores"), ("numero", "120"), ("bairro", "Boa Viagem"), ("cidade", "Recife"), ("uf", "PE")]:
        pag.fill(f'input[name="{nome}"]', valor)
    pag.wait_for_timeout(200)
    pag.click("[data-avancar]"); pag.wait_for_timeout(500)
    t = pag.inner_text("body")
    ok(topo() == "7 de 7" and "Confirme seu pedido" in t, "conferência é o último: '7 de 7'")
    ok(pag.locator(".resumo-bloco").count() == 4 and pag.locator(".resumo-bloco__editar").count() == 4, "B) 4 blocos (2 aparelhos, quando, dados), cada um com Editar")
    largura = pag.evaluate("document.documentElement.clientWidth")
    estouro = pag.evaluate("[...document.querySelectorAll('.resumo-bloco')].some(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1 || e.scrollWidth > e.clientWidth + 1)")
    ok(not estouro and pag.evaluate("document.documentElement.scrollWidth") <= largura, "B) nenhum bloco passa da largura (nada cortado) e a página não rola para o lado")
    ok(pag.locator("#autorizo").count() == 1 and pag.evaluate("document.querySelector('.resumo-bloco:last-of-type, .marcar--autorizo') !== null"), "B) autorização presente")
    ordem = pag.evaluate("[...document.querySelectorAll('.resumo-bloco, .marcar--autorizo')].map(e => e.className.includes('autorizo') ? 'aut' : 'bloco').join(',')")
    ok(ordem == "bloco,bloco,bloco,bloco,aut", "B) a autorização vem logo depois dos dados")
    ok(pag.locator("#botao-enviar-pedido").is_disabled(), "'Enviar pedido' começa desligado")
    pag.click("#autorizo"); pag.wait_for_timeout(200)
    ok(pag.locator("#botao-enviar-pedido").is_enabled(), "marcar a autorização liga o 'Enviar pedido'")
    pag.locator(".resumo-bloco__editar").nth(1).click(); pag.wait_for_timeout(400)
    ok(topo() == "3 de 7" and "Aparelho 2" in pag.inner_text(".folha__aparelho"), "Editar o 2º aparelho abre o passo dele com o contador certo")

    dono = b.new_page(viewport={"width": 360, "height": 740})
    dono.goto(f"{BASE}#/horarios?{consulta(True)}"); dono.wait_for_selector(".folha"); dono.wait_for_timeout(500)
    ok(dono.inner_text(".folha__passo") == "1 de 4", "C) link do dono: '1 de 4' (um passo a menos, sem dia e horário)")
    b.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
raise SystemExit(1 if falhas else 0)
