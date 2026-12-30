"""
PACOTE 99 (demonstração): Agendamento com Local só da cidade (toca abre/fecha), 4 botões em grade do mesmo tamanho,
e aviso "a receber" em vermelho no Concluir.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote99.py
"""
import re, sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email):
    pag = nav.new_page(viewport={"width": 360, "height": 740})
    pag.add_init_script(path="testes/telas/sem-aviso.js")
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    return pag, erros


def ir(pag, h, espera=1200):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(espera)


def texto(pag):
    return pag.inner_text("body")


def aparelho(pag):
    sel = pag.locator("select[name=aparelhoId]")
    if sel.count() and sel.input_value() == "":
        sel.select_option(index=1)


def adicionar(pag, categoria, valor, descricao=""):
    pag.click("dialog [data-acao=adicionar-linha]"); pag.wait_for_timeout(150)
    pag.click(f"dialog [data-acao=categoria][data-id={categoria}]"); pag.wait_for_timeout(150)
    pag.fill("dialog #custo-valor", valor)
    if descricao:
        pag.fill("dialog #custo-descricao", descricao)
    pag.click("dialog [data-form-custo] [type=submit]"); pag.wait_for_timeout(200)


def aviso(a):
    a.wait_for_timeout(250)
    t = a.locator(".aviso-rapido--erro").last
    return t.inner_text() if t.count() else ""


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    ir(a, "/servico/s-semana", 1500)
    print("Linhas com ícone")
    ok(a.locator(".botao", has_text="Ligar").count() == 0 and a.locator(".botao", has_text="Ir até o cliente").count() == 0, "botões Ligar e Ir até o cliente não existem mais")
    for acao in ["icone-quando", "icone-cliente", "icone-telefone", "navegar", "icone-tecnicos"]:
        ok(a.locator(f".dado-icone[data-acao={acao}]").count() == 1, f"ícone {acao}")
    # alinhamento: texto e ícone da mesma linha no mesmo centro vertical; rótulo e valor na mesma linha
    dados = a.evaluate("""() => [...document.querySelectorAll('.cartao .dados dt')].map(dt => {
        const dd = dt.nextElementSibling; const t = dd.querySelector('.dado-com-icone__texto'); const i = dd.querySelector('.dado-icone');
        const r = (e) => { const b = e.getBoundingClientRect(); return b.top + b.height / 2; };
        return { rotulo: dt.textContent.trim(), dif: t && i ? Math.abs(r(t) - r(i)) : 0, difRotulo: t ? Math.abs(r(dt) - r(t)) : Math.abs(r(dt) - r(dd)) };
    })""")
    ok(all(d["dif"] < 2 for d in dados), f"texto e ícone alinhados em todas as linhas ({[round(d['dif'],1) for d in dados]})")
    ok(all(d["difRotulo"] < 2 for d in dados), f"rótulo e valor alinhados em todas as linhas ({[round(d['difRotulo'],1) for d in dados]})")
    ok(a.evaluate("document.querySelector('.dado-icone').getBoundingClientRect().width >= 44"), "área de toque do ícone com 44px")
    ok(a.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "sem rolagem horizontal")

    print("Local abre/fecha")
    b = a.locator("[data-acao=alternar-local]")
    cidade = b.inner_text()
    ok(cidade.endswith("›") and " · " not in cidade, f"fechado mostra só a cidade ({cidade!r})")
    b.click(); a.wait_for_timeout(150)
    ok(a.locator("[data-acao=alternar-local]").inner_text() == b.get_attribute("data-completo"), "tocar abre o endereço completo")
    a.locator("[data-acao=alternar-local]").click(); a.wait_for_timeout(150)
    ok(a.locator("[data-acao=alternar-local]").inner_text() == cidade, "tocar de novo fecha")

    print("Cliente e telefone")
    a.click(".dado-icone[data-acao=icone-cliente]"); a.wait_for_timeout(1200)
    ok("#/cliente/" in a.url, "ícone do cliente abre a ficha")
    ir(a, "/servico/s-semana", 1200)
    a.click(".dado-icone[data-acao=icone-telefone]"); a.wait_for_timeout(300)
    ok("/servico/" in a.url and aviso(a) == "", "telefone válido não mostra erro")

    print("Chave inglesa e calendário")
    ir(a, "/servico/s-amanha", 1500)
    a.click(".dado-icone[data-acao=icone-tecnicos]"); a.wait_for_selector("dialog [data-secao=tecnicos]", timeout=8000); a.wait_for_timeout(500)
    ok("foco=tecnicos" in a.url, "abre a edição com foco nos técnicos")
    ok(a.evaluate("(() => { const r = document.querySelector('dialog [data-secao=tecnicos]').getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; })()"), "bloco 'Técnicos' aparece na tela ao abrir")
    a.keyboard.press("Escape"); a.wait_for_timeout(300)
    ir(a, "/servico/s-amanha", 1200)
    a.click(".dado-icone[data-acao=icone-quando]"); a.wait_for_timeout(1500)
    ok("/editar" in a.url and "foco" not in a.url, "calendário abre a edição normal (sem foco)")

    print("Mensagens de erro")
    ir(a, "/servico/s-semana", 1200)
    a.context.set_offline(True)
    for acao, trecho in [("icone-cliente", "Sem internet"), ("navegar", "Sem internet"), ("icone-quando", "Sem internet"), ("icone-tecnicos", "Sem internet")]:
        a.click(f".dado-icone[data-acao={acao}]")
        m = aviso(a)
        ok(trecho in m, f"{acao} sem internet avisa ({m!r})")
        a.wait_for_timeout(300)
    a.context.set_offline(False)
    ok(not ea, f"sem erros de JavaScript ({ea})")

    print("Concluir")
    ir(a, "/concluir/s-semana"); a.wait_for_selector("#form-concluir")
    av = a.locator(".aviso-pagamento")
    ok("aviso--vermelho" in (av.get_attribute("class") or "") and "a receber" in av.inner_text(), "Não pagou: aviso vermelho")
    a.evaluate("document.querySelector(\"[name=formaPagamento][value=tudo]\").click()"); a.wait_for_timeout(250)
    ok("aviso--vermelho" not in (av.get_attribute("class") or ""), "Pagou tudo: sem vermelho")
    a.close(); nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
