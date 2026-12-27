"""
PACOTE 92 (modo demonstração) — botão principal fixo no rodapé nas telas de formulário (celular, tela rolada),
filtros do Orçamento sem nome espremido e mensagem do orçamento sem Pix.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote92.py
"""
import sys
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1&curtos=1"
falhas = []
erros = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def ir(pag, h, espera=1000):
    pag.evaluate(f"location.hash='{h}'"); pag.wait_for_timeout(espera)


def barra_visivel_no_rodape(pag, seletor):
    """Com a página rolada ao topo, o botão está dentro da janela (colado embaixo)?"""
    pag.evaluate("window.scrollTo(0, 0)"); pag.wait_for_timeout(200)
    r = pag.evaluate("""(s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect();
      return { fundo: b.bottom, altura: window.innerHeight, alto: document.documentElement.scrollHeight > window.innerHeight + 50 }; }""", seletor)
    return r


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 700}); ctx.add_init_script(path="testes/telas/sem-aviso.js")
    pag = ctx.new_page()
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)

    for nome, h, sel in [
        ("Cadastrar cliente", "#/cliente/novo", "#form-cliente .barra-fixa [type=submit]"),
        ("Agendar", "#/agendar", "form .barra-fixa [type=submit]"),
        ("Novo orçamento (Ver prévia)", "#/ferramentas/orcamento/novo", ".barra-fixa [data-acao=previa]"),
    ]:
        print(nome)
        ir(pag, h, 1500)
        r = barra_visivel_no_rodape(pag, sel)
        ok(r is not None, "o botão principal está dentro da barra fixa")
        if r:
            ok(r["alto"], "a tela é mais alta que a janela (precisa rolar)")
            ok(r["fundo"] <= r["altura"] + 1 and r["fundo"] > r["altura"] - 40, f"no topo da página o botão já aparece colado no rodapé (fundo={r['fundo']:.0f} de {r['altura']})")

    print("Orçamento: filtros")
    # cria um rascunho para a lista ter filtros
    ir(pag, "#/ferramentas/orcamento/novo"); pag.wait_for_selector("[data-acao=cliente]")
    pag.click("[data-acao=cliente]"); pag.wait_for_selector("[data-novo]"); pag.click("[data-novo]")
    pag.wait_for_selector("input[name=nome]"); pag.fill("input[name=nome]", "Bruna"); pag.fill("input[name=whatsapp]", "11912345678")
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(400)
    pag.click("[data-acao=adicionar-item]"); pag.wait_for_selector("[data-escolha=__outro]"); pag.click("[data-escolha=__outro]")
    pag.wait_for_selector("input[name=descricao]"); pag.fill("input[name=descricao]", "Troca de compressor"); pag.fill("input[name=valor]", "670")
    pag.click("dialog [type=submit]"); pag.wait_for_timeout(400)
    pag.evaluate("""() => { const c = document.querySelector('.chips'); for (const t of ['Ar condicionado split', 'Ar condicionado janela', 'Câmara fria', 'Geladeira', 'Máquina de lavar roupa', 'Bebedouro industrial', 'Outro equipamento']) { const b = document.createElement('button'); b.className = 'botao botao--secundario botao--pequeno'; b.type = 'button'; b.textContent = t; c.prepend(b); } }""")
    ch = pag.evaluate("""() => { const b = [...document.querySelectorAll('.chips .botao, .chips .chip')]; return { n: b.length, cortado: b.filter(x => x.scrollWidth > x.clientWidth + 1).length,
      largura: document.documentElement.scrollWidth, janela: window.innerWidth }; }""")
    ok(ch["n"] > 0 and ch["cortado"] == 0, f"editor: os botões de equipamento mostram o nome inteiro ({ch['n']} botões, com nomes longos)")
    ok(ch["largura"] <= ch["janela"], f"editor: a tela não passa da largura da janela ({ch['largura']} x {ch['janela']})")
    pag.click("[data-acao=previa]"); pag.wait_for_selector(".orcamento-folha"); pag.wait_for_timeout(400)
    print("Mensagem do orçamento sem Pix")
    pag.evaluate("window.open = (u) => { window.__aberto = u; return null; }")
    pag.click("[data-acao=enviar]"); pag.wait_for_timeout(1500)
    zap = unquote(pag.evaluate("window.__aberto || ''"))
    ok("wa.me" in zap and "Pix" not in zap, "o WhatsApp do orçamento não leva a chave Pix")

    ir(pag, "#/ferramentas/orcamento", 1500); pag.wait_for_selector("[data-acao=filtro]")
    info = pag.evaluate("""() => [...document.querySelectorAll('[data-acao=filtro]')].map(b => ({t: b.textContent.trim(), cortado: b.scrollWidth > b.clientWidth + 1, sobrepoe: false}))""")
    ok(len(info) == 4 and all(not i["cortado"] for i in info), "os 4 filtros mostram o nome inteiro: " + ", ".join(i["t"] for i in info))
    cx = pag.evaluate("""() => { const r = [...document.querySelectorAll('[data-acao=filtro]')].map(b => b.getBoundingClientRect()); return r.every((b, i) => i === 0 || b.left >= r[i-1].right - 0.5); }""")
    ok(cx, "os filtros não se sobrepõem")

    ok(not erros, "sem erros de JavaScript " + "; ".join(erros)[:200])
    nav.close()

print("\nTUDO CERTO" if not falhas else f"\n{len(falhas)} FALHA(S)")
sys.exit(1 if falhas else 0)
