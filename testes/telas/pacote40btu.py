"""
PACOTE 40 (modo demonstração): Calculadora de BTUs em Ferramentas (administrador e técnico).
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote40btu.py
"""
import re
import urllib.parse
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(pag, email):
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1000)


with sync_playwright() as p:
    nav = p.chromium.launch()
    erros = []

    def nova():
        c = nav.new_context(viewport={"width": 390, "height": 844})
        pg = c.new_page(); pg.add_init_script(path='testes/telas/sem-aviso.js')
        pg.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: erros.append(str(e)))
        return c, pg

    def montar_helpers(pag):
        def ir(h):
            pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(900)

        def texto():
            return pag.inner_text("#conteudo")

        def pilula(campo, rotulo):
            pag.locator(f"[data-campo={campo}] label.chip").filter(has_text=re.compile(rf"^\s*{re.escape(rotulo)}\s*$")).click()

        def preencher(**v):
            for k, val in v.items():
                pag.fill(f"#campo-{k}", val)
            pag.wait_for_timeout(150)

        def exemplo():
            pilula("tipo", "Sala"); pilula("sol", "Tarde"); pilula("acima", "Outro andar")
            pilula("janelas", "Grandes com cortina"); pilula("paredes", "1")
            preencher(largura="4,0", comprimento="5,0", peDireito="2,8", pessoas="4", aparelhos="1")

        return ir, texto, pilula, preencher, exemplo

    # ---------------- Administrador ----------------
    ctx, pag = nova()
    ir, texto, pilula, preencher, exemplo = montar_helpers(pag)
    entrar(pag, "demo@meutecnico.app")
    ir("/ferramentas")
    ok(pag.locator("a.ferramenta").count() == 4 and "Calculadora de BTUs" in texto(), "Ferramentas do administrador: Enviar horários + 3 calculadoras (BTUs, superaquecimento, conversor)")
    ok("Enviar horários ao cliente" in pag.locator("a.ferramenta").first.inner_text(), "a lista mantém 'Enviar horários' primeiro")
    pag.locator("a.ferramenta:has-text('Calculadora de BTUs')").click(); pag.wait_for_timeout(900)
    ok(pag.url.endswith("#/ferramentas/btu"), "abre a calculadora")
    ok(pag.locator("#btu-calcular").is_disabled(), "formulário vazio: Calcular desligado")
    ok(pag.locator(".campo__erro").count() == 0, "formulário vazio não mostra erro (só espera o preenchimento)")
    ok(pag.locator("[data-campo=area]").count() == 0 and pag.locator("input[name=area]").count() == 0, "não existe campo de m² livre (a área sai de largura × comprimento)")

    # ---- exemplo da tela: 16.353 → 18.000
    exemplo()
    ok("Área calculada: 20,0 m²" in texto(), "mostra a área calculada sozinha (20,0 m²)")
    ok(pag.locator("#btu-calcular").is_enabled(), "tudo certo: Calcular liga")
    pag.click("#btu-calcular"); pag.wait_for_timeout(500)
    ok("16.353 BTU/h" in pag.inner_text("#btu-total"), "necessário: 16.353 BTU/h")
    ok("18.000 BTU/h" in pag.inner_text("#btu-recomendado"), "recomendado: 18.000 BTU/h")
    conta = pag.inner_text("#btu-conta")
    ok("14.553" in conta and "+1.200" in conta and "+600" in conta and "12.000" in conta, "a conta aparece linha a linha")
    ok("Folga de 1.647" in pag.inner_text("#btu-folga"), "mostra a folga")
    # Pacote 41: no resultado, o técnico tem só "Enviar ao cliente", com a mensagem curta (sem Compartilhar nem Copiar)
    ok(pag.locator("#btu-compartilhar").count() == 0 and pag.locator("#btu-enviar-resultado").count() == 1, "resultado: só 'Enviar ao cliente' (sem Compartilhar)")
    ok("Copiar mensagem" not in texto(), "não existe 'Copiar mensagem'")
    href = pag.locator("#btu-enviar-resultado").get_attribute("href")
    curta = urllib.parse.unquote(href.split("text=", 1)[1])
    ok(href.startswith("https://wa.me/?text=") and "❄️ 18.000 BTUs ❄️" in curta and "NBR" not in curta and "Valor estimado" in curta, f"mensagem curta ao cliente ({curta[:60]!r})")
    ok(pag.evaluate("window.scrollY") < 5 and pag.evaluate("document.activeElement && document.activeElement.id") == "btu-topo", "o resultado abre no topo, com o foco nos números")
    ok("NBR 16401" in texto(), "avisa que é estimativa e não substitui a carga térmica")
    ok(pag.locator("#btu-conferido").count() == 0, "sem valor incomum, não há registro de conferência")

    # ---- Como calculamos / voltar / refazer
    pag.click("[data-acao=como]"); pag.wait_for_timeout(400)
    ok("Como calculamos" in texto() and "600 BTU/h" in pag.inner_text("#btu-como") and "×1,10" in pag.inner_text("#btu-como"), "'Como calculamos' lista os fatores")
    pag.click("[data-acao=voltar-resultado]"); pag.wait_for_timeout(400)
    ok("16.353 BTU/h" in pag.inner_text("#btu-total"), "volta para o mesmo resultado")
    pag.click("[data-acao=refazer]"); pag.wait_for_timeout(400)
    ok(pag.input_value("#campo-largura") == "4,0" and pag.input_value("#campo-pessoas") == "4", "Refazer mantém o que foi digitado")
    ok(pag.locator("[data-campo=sol] input:checked").get_attribute("value") == "tarde", "Refazer mantém as escolhas")

    # ---- valor impossível bloqueia
    preencher(largura="400")
    ok(pag.locator("[data-campo=largura] .campo__erro").count() == 1 and "Medida impossível" in texto(), "largura 400 m: erro no campo")
    ok(pag.locator("#btu-calcular").is_disabled(), "com erro, Calcular fica desligado")
    for ruim in ["abc", "-3", "0", "1,4", "4,555"]:
        preencher(largura=ruim)
        ok(pag.locator("[data-campo=largura] .campo__erro").count() == 1 and pag.locator("#btu-calcular").is_disabled(), f"largura '{ruim}' é recusada")
    preencher(largura="4,0")
    preencher(peDireito="9,5")
    ok("entre 2,2 e 6,0 m" in texto() and pag.locator("#btu-calcular").is_disabled(), "pé-direito 9,5 m: erro")
    preencher(peDireito="2,8", pessoas="40")
    ok("Cabem no máximo 13 pessoas" in texto() and pag.locator("#btu-calcular").is_disabled(), "40 pessoas em 20 m²: erro")
    preencher(pessoas="4")
    ok(pag.locator(".campo__erro").count() == 0 and pag.locator("#btu-calcular").is_enabled(), "corrigido, o erro some e Calcular liga")

    # ---- valor estranho: pede confirmação e registra
    preencher(pessoas="12", aparelhos="8")
    ok(pag.locator("[data-campo=pessoas] .campo__aviso").count() == 1 and pag.locator("[data-campo=aparelhos] .campo__aviso").count() == 1, "12 pessoas e 8 aparelhos: aviso nos dois campos")
    ok(pag.locator("#btu-confirmar").is_visible() and pag.locator("#btu-calcular").is_disabled(), "aparece 'Conferi as medidas' e Calcular segue desligado")
    pag.check("input[name=confirmou]"); pag.wait_for_timeout(200)
    ok(pag.locator("#btu-calcular").is_enabled(), "depois de conferir, Calcular liga")
    pag.click("#btu-calcular"); pag.wait_for_timeout(500)
    reg = pag.inner_text("#btu-conferido")
    ok("12 pessoas" in reg and "8 aparelhos" in reg and "foram marcados como corretos em" in reg, f"o resultado registra o que foi conferido ({reg[:90]!r})")
    ok("30.000 BTU/h" in pag.inner_text("#btu-recomendado") and "25.353" in pag.inner_text("#btu-total"), "12 pessoas e 8 aparelhos: 25.353 → 30.000 BTU/h")
    pag.click("[data-acao=refazer]"); pag.wait_for_timeout(300)
    ok(pag.locator("input[name=confirmou]").is_checked() is False, "ao refazer, a confirmação precisa ser dada de novo")

    # ---- acima de 60.000: não recomenda aparelho
    pilula("tipo", "Loja"); pilula("sol", "O dia todo"); pilula("acima", "Telhado sem forro")
    pilula("janelas", "Grandes sem proteção"); pilula("paredes", "2 ou mais")
    preencher(largura="12", comprimento="12", peDireito="4,0", pessoas="20", aparelhos="10")
    pag.check("input[name=confirmou]") if pag.locator("#btu-confirmar").is_visible() else None
    pag.wait_for_timeout(200)
    pag.click("#btu-calcular"); pag.wait_for_timeout(500)
    ok(pag.locator("#btu-alcance").count() == 1 and pag.locator("#btu-recomendado").count() == 0, "acima de 60.000 BTU/h: não recomenda aparelho")

    # ---- no limite (folga < 5%)
    pag.click("[data-acao=refazer]"); pag.wait_for_timeout(300)
    pilula("tipo", "Quarto"); pilula("sol", "Manhã"); pilula("acima", "Outro andar"); pilula("janelas", "Pequenas"); pilula("paredes", "1")
    preencher(largura="4,0", comprimento="5,0", peDireito="2,5", pessoas="2", aparelhos="0")
    ok(pag.locator("#btu-calcular").is_enabled(), "quarto simples liga o Calcular")
    pag.click("#btu-calcular"); pag.wait_for_timeout(400)
    ok(pag.locator("#btu-limite").count() == 1 and "12.000 BTU/h" in pag.inner_text("#btu-recomendado") and "18.000" in pag.inner_text("#btu-limite"), "folga menor que 5%: avisa 'No limite' e sugere o próximo tamanho")
    # ---- sem WhatsApp cadastrado: o link sai sem retorno e a mensagem não promete resposta ----
    pag.click("[data-acao=refazer]"); pag.wait_for_timeout(300)
    pag.click("#btu-enviar-cliente"); pag.wait_for_selector("#btu-enviar-whatsapp")
    sem = urllib.parse.unquote(pag.locator("#btu-enviar-whatsapp").get_attribute("href").split("text=", 1)[1])
    ok("WhatsApp não está cadastrado" in pag.inner_text("#btu-link-pronto") and "w=" not in sem and "enviar o resultado" not in sem, "administrador sem WhatsApp: avisa e o link sai sem retorno")
    # cadastra o WhatsApp (mesma tela do 'Enviar horários') e volta
    ir("/ferramentas/horarios")
    pag.fill("input[name=telefone]", "(81) 99999-0000"); pag.click("#form-whatsapp [type=submit]"); pag.wait_for_timeout(1200)
    ir("/ferramentas/btu")
    # ---- botão "Enviar ao cliente" (gera o link) ----
    ok(pag.locator("#btu-enviar-cliente").count() == 1 and "Enviar calculadora ao cliente" in pag.inner_text("#btu-enviar-cliente"), "a calculadora tem o botão 'Enviar calculadora ao cliente'")
    pag.click("#btu-enviar-cliente"); pag.wait_for_selector("#btu-enviar-whatsapp")
    href_envio = pag.locator("#btu-enviar-whatsapp").get_attribute("href")
    msg = urllib.parse.unquote(href_envio.split("text=", 1)[1])
    ok("calculadora" in msg and "#/btu" in msg and "e=" in msg, f"mensagem ao cliente leva o link da calculadora ({msg[:70]!r})")
    ok("Copiar mensagem" not in texto() and pag.locator("[data-acao=copiar-link]").count() == 0, "link pronto: sem 'Copiar mensagem'")
    link_cliente = re.search(r"(http\S+#/btu\S*)", msg).group(1)
    ctx.close()

    # ---------------- Cliente (sem login) abre o link ----------------
    ctxc, cli = nova()
    ir_c, texto_c, pilula_c, preencher_c, exemplo_c = montar_helpers(cli)
    cli.goto(link_cliente); cli.wait_for_selector("#form-btu"); cli.wait_for_timeout(600)
    ok(cli.locator(".menu-topo__item").count() == 0, "página do cliente não tem menu do app")
    ok(cli.locator(".pagina-cliente__marca").count() == 1 and "Calculadora de BTUs" in cli.inner_text("body"), "tem a marca e o título")
    ok(cli.locator("#btu-enviar-cliente").count() == 0, "cliente não vê 'Enviar ao cliente'")
    exemplo_c()
    cli.click("#btu-calcular"); cli.wait_for_timeout(500)
    ok("16.353 BTU/h" in cli.inner_text("#btu-total") and "18.000 BTU/h" in cli.inner_text("#btu-recomendado") and "Como chegamos" in cli.inner_text("body"), "cliente vê tudo, igual ao técnico (resultado, recomendação e conta)")
    if cli.locator("#btu-enviar-empresa").count():
        cli.fill("#campo-nomeCliente", "Maria")
        h = urllib.parse.unquote(cli.locator("#btu-enviar-empresa").get_attribute("href"))
        ok(h.startswith("https://wa.me/55") and "Aqui é Maria" in h and "18.000 BTUs" in h and "4,0 × 5,0 m" in h and "Podem confirmar na visita" in h and "NBR" not in h and not re.search(r"[a-z]+-[a-z]+", h.split("Medidas")[0].split("calculadora")[1]), "botão 'Enviar para a empresa' leva a mensagem curta (versão B) ao WhatsApp da empresa")
    else:
        ok(False, "cliente deveria ver 'Enviar para a empresa' (o link leva o WhatsApp)")
    ctxc.close()

    # link sem WhatsApp: não há envio à empresa, só compartilhar; nome malicioso não vira código
    ctxs, cs = nova()
    ir_s, texto_s, pilula_s, preencher_s, exemplo_s = montar_helpers(cs)
    cs.goto(BASE + "#/btu?e=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E%20Frio"); cs.wait_for_selector("#form-btu"); cs.wait_for_timeout(500)
    ok(cs.locator("img[src=x]").count() == 0 and "<img src=x" in cs.inner_text(".pagina-cliente__marca"), "nome da empresa vindo do link aparece como texto (nunca como código)")
    exemplo_s(); cs.click("#btu-calcular"); cs.wait_for_timeout(400)
    ok(cs.locator("#btu-enviar-empresa").count() == 0 and cs.locator("#btu-compartilhar").count() == 1, "link sem WhatsApp: só 'Compartilhar pelo WhatsApp'")
    ctxs.close()

    # link curto (#/b/código) na demonstração (?curtos=1): gera e abre no mesmo aparelho
    ctxk = nav.new_context(viewport={"width": 390, "height": 844}); ck = ctxk.new_page(); ck.add_init_script(path='testes/telas/sem-aviso.js')
    ck.on("pageerror", lambda e: erros.append(str(e)))
    ck.goto("http://localhost:5173/?demo=1&curtos=1#/entrar"); ck.wait_for_selector("#form-entrar")
    ck.fill("input[name=email]", "demo@meutecnico.app"); ck.fill("input[name=senha]", "demo123")
    ck.click("#form-entrar [type=submit]"); ck.wait_for_selector(".menu-topo__item"); ck.wait_for_timeout(800)
    ck.evaluate("location.hash='#/ferramentas/btu'"); ck.wait_for_selector("#btu-enviar-cliente")
    ck.click("#btu-enviar-cliente"); ck.wait_for_selector("#btu-enviar-whatsapp")
    msgk = urllib.parse.unquote(ck.locator("#btu-enviar-whatsapp").get_attribute("href").split("text=", 1)[1])
    mk = re.search(r"#/b/([a-z0-9]{10})", msgk)
    ok(mk is not None and "e=" not in msgk, f"com link curto a mensagem leva só o código ({mk.group(0) if mk else msgk[:60]!r})")
    if mk:
        ck.evaluate(f"location.hash='#/b/{mk.group(1)}'"); ck.wait_for_selector("#form-btu"); ck.wait_for_timeout(700)
        ok(ck.locator(".pagina-cliente__marca").count() == 1 and ck.locator("#btu-aviso-link").count() == 0, "link curto abre a calculadora do cliente com os dados da empresa")
        ck.evaluate("location.hash='#/b/zzzzzzzzzz'"); ck.wait_for_selector("#form-btu"); ck.wait_for_timeout(700)
        ok(ck.locator("#btu-aviso-link").count() == 1 and ck.locator("#btu-calcular").count() == 1, "código que não existe: avisa, mas a calculadora funciona")
    ctxk.close()

    # ---------------- Técnico ----------------
    ctx2, pt = nova()
    ir2, texto2, pilula2, preencher2, exemplo2 = montar_helpers(pt)
    entrar(pt, "tecnico@meutecnico.app")
    ok(pt.locator("a.atalho:has-text('Ferramentas')").count() == 1, "Início do técnico passa a ter o quadrado 'Ferramentas' (por causa da calculadora)")
    ir2("/ferramentas")
    ok(pt.locator("a.ferramenta").count() == 3 and "Calculadora de BTUs" in texto2() and "Enviar horários" not in texto2(), "o técnico vê as 3 calculadoras e nada do administrador")
    pt.locator("a.ferramenta:has-text('Calculadora de BTUs')").click(); pt.wait_for_timeout(900)
    exemplo2()
    pt.click("#btu-calcular"); pt.wait_for_timeout(400)
    ok("18.000 BTU/h" in pt.inner_text("#btu-recomendado"), "o técnico calcula normalmente")
    ir2("/ferramentas/horarios")
    ok("#/ferramentas/horarios" not in pt.url, "o técnico continua sem acesso a 'Enviar horários'")
    ctx2.close()

    ok(not [e for e in erros if "favicon" not in e], f"sem erros no console ({[e for e in erros][:3]})")
    nav.close()

print("\nFALHAS:", falhas if falhas else "nenhuma")
raise SystemExit(1 if falhas else 0)
