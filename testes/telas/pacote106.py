"""
PACOTE 106 (demonstração): TÉCNICO BOT preenche falando — Novo cliente e Orçamento. A voz é simulada; testa-se frase → campos, sem salvar.
"""
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email="demo@meutecnico.app"):
    ctx = nav.new_context(viewport={"width": 360, "height": 740}, device_scale_factor=2)
    ctx.add_init_script(path="testes/telas/sem-aviso.js")
    pag = ctx.new_page(); erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1500)
    return pag, erros


def falar(pag, frase):
    pag.click("#robo-botao") if pag.locator("#robo-janela").is_hidden() else None
    pag.wait_for_timeout(200)
    pag.fill(".robo-campo", frase); pag.press(".robo-campo", "Enter"); pag.wait_for_timeout(900)
    return pag.locator(".robo-msg--bot").last.inner_text()


def fechar(pag):
    pag.click("#robo-fechar"); pag.wait_for_timeout(200)


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = entrar(nav)

    print("Novo cliente")
    a.evaluate("location.hash='#/cliente/novo'"); a.wait_for_selector("#form-cliente"); a.wait_for_timeout(2200)
    ok("Posso preencher falando" in a.inner_text("#robo-balao"), "balão: 'Posso preencher falando'")
    a.click("#robo-botao"); a.wait_for_timeout(300)
    ok("Posso preencher falando" in a.inner_text("#robo-janela") and "Cadastrar cliente" in a.inner_text("#robo-janela"), "abertura explica e cita o botão")
    r = falar(a, "novo cliente Pedro Alves, whatsapp 81 98325 9341")
    ok("Nome: Pedro Alves" in r and "WhatsApp: (81) 98325-9341" in r and "Falta: a rua" in r, f"nome e WhatsApp; pergunta o endereço ({r[:130]!r})")
    r = falar(a, "rua das flores número 12, bairro centro, cidade recife, estado PE, apelido casa, observação portão azul")
    ok("Tudo certo" in r and "Cadastrar cliente" in r, f"endereço completo ({r[:150]!r})")
    fechar(a)
    v = a.evaluate("""() => ({ nome: document.querySelector('[name=nome]').value, zap: document.querySelector('[name=whatsapp]').value,
      rua: document.querySelector('[name=end1_rua]').value, num: document.querySelector('[name=end1_numero]').value,
      cid: document.querySelector('[name=end1_cidade]').value, uf: document.querySelector('[name=end1_uf]').value,
      ap: document.querySelector('[name=end1_apelido]').value, obs: document.querySelector('[name=observacoes]').value })""")
    ok(v["nome"] == "Pedro Alves" and v["zap"] == "(81) 98325-9341" and v["rua"] == "Rua das Flores" and v["num"] == "12" and v["cid"] == "Recife" and v["uf"] == "PE" and v["ap"] == "Casa" and v["obs"] == "Portão azul", f"campos na tela ({v})")
    ok(a.evaluate("location.hash") == "#/cliente/novo", "nada foi salvo: continua em Novo cliente")
    a.click("#robo-botao"); a.wait_for_timeout(200)
    r = falar(a, "como cadastrar um cliente")
    ok("Preenchi" not in r, "pergunta continua indo para a biblioteca")
    fechar(a)

    print("Orçamento")
    a.evaluate("location.hash='#/ferramentas/orcamento/novo'"); a.wait_for_timeout(2500)
    a.click("#robo-botao"); a.wait_for_timeout(300)
    a.click("#robo-limpar"); a.wait_for_timeout(300)
    ok("Ver prévia" in a.inner_text("#robo-janela") and "Posso preencher falando" in a.inner_text("#robo-janela"), "abertura do orçamento")
    r = falar(a, "cliente Maria Souza, ar condicionado de 12 mil btus, limpeza e carga de gás, desconto de 20 reais, garantia de 90 dias, validade de 10 dias")
    print("   ", r.replace("\n", " | ")[:420])
    ok("Cliente: Maria Souza" in r and "Equipamento: Ar condicionado" in r and "Serviço: Limpeza" in r and "Serviço: Carga de gás" in r, "cliente, equipamento e serviços")
    ok("Garantia: 90 dias" in r and "Validade: 10 dias" in r, "condições")
    fechar(a)
    corpo = a.inner_text("#conteudo")
    ok("Maria Souza" in corpo and "Limpeza" in corpo and "Carga de gás" in corpo and "Garantia: 90 dias" in corpo, "a tela do orçamento mostra tudo")
    ok(a.evaluate("location.hash") == "#/ferramentas/orcamento/novo", "ainda na edição, sem ir à prévia")
    a.click("#robo-botao"); a.wait_for_timeout(200)
    r = falar(a, "desconto de 99999 reais")
    ok("não pode ser maior" in r, f"desconto maior que o total é recusado ({r[:100]!r})")
    r = falar(a, "cliente novo Carlos Souza whatsapp 81 98325 9341")
    ok("Cliente novo: Carlos Souza" in r, f"cliente novo com WhatsApp ({r[:100]!r})")
    ok(not ea, f"sem erros de JavaScript ({ea})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
