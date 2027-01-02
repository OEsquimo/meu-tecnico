"""
PACOTE 103 (demonstração): TÉCNICO BOT — robô flutuante, arrasto, posição salva, conversa, respostas, sem resposta, perfis.
"""
import re, sys, json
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




def texto(pag):
    return pag.inner_text("body")


def ir(pag, h, espera=1200):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(espera)


def arrastar(pag, de, para, passos=8):
    x0, y0 = de; x1, y1 = para
    pag.mouse.move(x0, y0); pag.mouse.down()
    for i in range(1, passos + 1):
        pag.mouse.move(x0 + (x1 - x0) * i / passos, y0 + (y1 - y0) * i / passos)
    pag.mouse.up(); pag.wait_for_timeout(500)


def centro(pag):
    b = pag.locator("#robo-botao").bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, b


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav, "demo@meutecnico.app")
    a.wait_for_selector("#robo-botao", timeout=8000)
    print("Robô na tela")
    ir(a, "/agenda")
    cx, cy, b = centro(a)
    ok(b["width"] >= 44 and b["height"] >= 44, f"botão com tamanho de toque ({b['width']}x{b['height']})")
    ok(b["x"] + b["width"] <= 360 and b["x"] > 200, "começa à direita")
    ok(b["y"] > 740 * 0.6 and b["y"] + b["height"] < 740 - 60, f"começa embaixo à direita, acima dos botões fixos ({b['y']:.0f})")
    for rota in ["/clientes", "/servicos", "/financeiro", "/ferramentas", "/agendar", "/"]:
        ir(a, rota, 900)
        ok(a.locator("#robo-botao").is_visible(), f"robô visível em {rota}")

    print("Arrastar sem abrir a conversa")
    ir(a, "/agenda")
    cx, cy, b = centro(a)
    arrastar(a, (cx, cy), (110, 400))
    ok(a.locator("#robo-janela").is_hidden(), "arrastar não abre a conversa")
    cx2, cy2, b2 = centro(a)
    ok(abs(cx2 - 110) < 6 and abs(cy2 - 400) < 6, f"soltou onde o dedo parou ({cx2:.0f},{cy2:.0f})")
    arrastar(a, (cx2, cy2), (-200, -200))
    _, _, b3 = centro(a)
    ok(b3["x"] >= 0 and b3["y"] >= 0, f"limitado à tela ({b3['x']:.0f},{b3['y']:.0f})")
    arrastar(a, (b3["x"] + 26, b3["y"] + 26), (900, 1500))
    _, _, b4 = centro(a)
    ok(b4["x"] + b4["width"] <= 360 and b4["y"] + b4["height"] <= 740, f"limitado embaixo/direita ({b4['x']:.0f},{b4['y']:.0f})")
    arrastar(a, (b4["x"] + 26, b4["y"] + 26), (110, 400))
    cxm, cym, bm = centro(a)

    print("Posição salva e corrigida ao girar a tela")
    ir(a, "/clientes")
    _, _, bp = centro(a)
    ok(abs(bp["x"] - bm["x"]) < 3 and abs(bp["y"] - bm["y"]) < 3, "mesma posição em outra tela")
    guardado = a.evaluate("localStorage.getItem('meu-tecnico-robo-posicao')")
    ok(guardado is not None and "fx" in guardado, "posição gravada no aparelho")
    a.set_viewport_size({"width": 740, "height": 360}); a.wait_for_timeout(500)
    _, _, bl = centro(a)
    ok(bl["x"] >= 0 and bl["x"] + bl["width"] <= 740 and bl["y"] + bl["height"] <= 360, f"girou a tela: continua dentro ({bl['x']:.0f},{bl['y']:.0f})")
    a.set_viewport_size({"width": 360, "height": 740}); a.wait_for_timeout(500)

    print("Abrir e fechar a conversa")
    ir(a, "/agendar", 1300)
    cx, cy, b = centro(a)
    a.click("#robo-botao"); a.wait_for_timeout(400)
    ok(a.locator("#robo-janela").is_visible(), "toque abre a conversa")
    j = a.inner_text("#robo-janela")
    ok("TÉCNICO BOT" in j and "Vamos agendar um serviço" in j and "Técnico" in j, "boas-vindas guiada da tela Agendar serviço")
    ok(a.locator("#robo-janela .robo-chip").count() >= 1, "sugestões de perguntas")
    ok(a.locator(".robo-campo").is_visible() and a.locator(".robo-enviar").is_visible(), "campo e botão enviar")
    ok(a.locator("#robo-fechar").is_visible() and a.locator("#robo-limpar").is_visible(), "botões fechar e limpar")
    caixa = a.locator("#robo-janela").bounding_box()
    ok(caixa["height"] < 740 * 0.85, f"não ocupa a tela inteira ({caixa['height']:.0f}px)")
    ok(a.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "sem rolagem horizontal")

    print("Perguntas")
    a.fill(".robo-campo", "Quero marcar uma limpeza"); a.press(".robo-campo", "Enter"); a.wait_for_timeout(400)
    j = a.inner_text("#robo-janela")
    ok("Quero marcar uma limpeza" in j and "Só o administrador agenda" in j and "Agendar serviço" in j, "pergunta de agendamento respondida com os botões reais")
    ok(a.evaluate("(()=>{const m=document.querySelector('.robo-janela__mensagens').getBoundingClientRect();const u=[...document.querySelectorAll('.robo-msg--bot')].pop().getBoundingClientRect();return u.top>=m.top-2&&u.top<=m.bottom-20})()"), "rola até a resposta mais recente (começo dela visível)")
    a.fill(".robo-campo", "como cadasrtar um cliente"); a.press(".robo-campo", "Enter"); a.wait_for_timeout(400)
    ok("Novo cliente" in a.inner_text("#robo-janela"), "erro de digitação reconhecido")
    a.click("#robo-janela .robo-janela__sugestoes .robo-chip >> nth=0"); a.wait_for_timeout(400)
    ok(a.locator(".robo-msg--eu").count() == 3, "toque na sugestão faz a pergunta")

    print("Sem resposta")
    a.fill(".robo-campo", "Como emitir nota fiscal?"); a.press(".robo-campo", "Enter"); a.wait_for_timeout(400)
    j = a.inner_text("#robo-janela")
    ok("Não encontrei essa informação na minha biblioteca de conhecimento. Posso orientar você sobre as funcionalidades disponíveis ou encaminhar essa dúvida ao administrador." in j, "frase combinada")
    href = a.locator(".robo-msg__zap").last.get_attribute("href")
    ok(href.startswith("https://wa.me/5581983259341?text=") and "nota%20fiscal" in href.lower() and "Agendar%20servi" in href, f"botão do WhatsApp com a pergunta e a tela ({href[:60]}...)")
    ok(a.locator(".robo-msg__zap").last.inner_text().strip() == "Enviar ao administrador", "texto do botão")

    print("Fechar mantém o robô; conversa continua; limpar")
    a.click("#robo-fechar"); a.wait_for_timeout(300)
    ok(a.locator("#robo-janela").is_hidden() and a.locator("#robo-botao").is_visible(), "fechar mantém o ícone")
    ir(a, "/clientes", 900)
    a.click("#robo-botao"); a.wait_for_timeout(300)
    ok("Quero marcar uma limpeza" in a.inner_text("#robo-janela"), "a conversa continua em outra tela")
    a.click("#robo-limpar"); a.wait_for_timeout(300)
    ok(a.locator(".robo-msg--eu").count() == 0 and "Você está em" in a.inner_text("#robo-janela"), "limpar começa uma conversa nova, com a tela atual")
    a.keyboard.press("Escape"); a.wait_for_timeout(200)
    ok(a.locator("#robo-janela").is_hidden(), "Esc fecha")

    print("Balão de ajuda nas telas com formulário")
    a.evaluate("sessionStorage.clear()")
    ir(a, "/agendar", 2200)
    ok(a.locator("#robo-balao").is_visible() and "Posso preencher falando" in a.inner_text("#robo-balao"), "balão aparece na tela de formulário")
    ir(a, "/agenda", 1500); ir(a, "/agendar", 2000)
    ok(a.locator("#robo-balao").is_hidden(), "o balão não volta na mesma sessão")

    print("Técnico: respostas só do perfil dele")
    a.close()
    t, et = entrar(nav, "tecnico@meutecnico.app")
    t.wait_for_selector("#robo-botao", timeout=8000)
    t.click("#robo-botao"); t.wait_for_timeout(300)
    t.fill(".robo-campo", "como agendar um serviço"); t.press(".robo-campo", "Enter"); t.wait_for_timeout(400)
    jt = t.inner_text("#robo-janela")
    ok("Quem agenda, reagenda e cancela serviços é o administrador" in jt, "técnico: só o administrador agenda")
    t.fill(".robo-campo", "como ver o lucro no financeiro"); t.press(".robo-campo", "Enter"); t.wait_for_timeout(400)
    ok("Não encontrei essa informação" in t.inner_text("#robo-janela") and "Recebido" not in t.inner_text("#robo-janela").split("lucro no financeiro")[-1].replace("Recebido e", ""), "técnico não recebe orientação do Financeiro")
    ok(not et and not ea, f"sem erros de JavaScript ({et} {ea})")
    t.close()

    print("Visitante (formulário público)")
    ctx = nav.new_context(viewport={"width": 360, "height": 740}, device_scale_factor=2)
    ctx.add_init_script(path="testes/telas/sem-aviso.js")
    v = ctx.new_page(); errosv = []
    v.on("pageerror", lambda e: errosv.append(str(e)))
    v.goto("http://localhost:5173/?demo=1#/horarios?e=Frio&w=5581983259341&g=2026-12-30&p=1_dc_zzzz-2_dc_zzzz"); v.wait_for_timeout(3500)
    ok(v.locator("#robo-botao").is_visible(), "robô aparece na página pública")
    v.click("#robo-botao"); v.wait_for_timeout(400)
    jv = v.inner_text("#robo-janela")
    ok("Vou ajudar no seu pedido" in jv and "Não precisa escolher técnico" in jv and "Técnico (" not in jv, "mensagem guiada do cliente, sem pedir técnico")
    v.fill(".robo-campo", "como agendar um serviço"); v.press(".robo-campo", "Enter"); v.wait_for_timeout(400)
    ok("Quero agendar um serviço" in v.inner_text("#robo-janela") and "Você não precisa escolher técnico" in v.inner_text("#robo-janela"), "visitante recebe a orientação do formulário")
    v.fill(".robo-campo", "como ver o financeiro e o backup"); v.press(".robo-campo", "Enter"); v.wait_for_timeout(400)
    ok("Não encontrei essa informação" in v.inner_text("#robo-janela"), "visitante não recebe respostas administrativas")
    zap = v.locator(".robo-msg__zap")
    ok(zap.count() == 1 and "wa.me/5581983259341" in zap.first.get_attribute("href"), "visitante: botão usa o WhatsApp da própria empresa (?w=)")
    ok(not errosv, f"sem erros de JavaScript no visitante ({errosv})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
