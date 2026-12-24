"""
PACOTE 88 (modo demonstração) — rascunho do cadastro de cliente, abrir sempre no Início e aviso de compromisso.
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote88.py
"""
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []
erros = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def login(pag):
    pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", "demo@meutecnico.app"); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    pag = ctx.new_page()
    pag.add_init_script(path='testes/telas/sem-aviso.js')
    pag.on("pageerror", lambda e: erros.append(str(e)))
    # abrir o app numa tela interna: depois de entrar, cai no Início (e não na tela interna)
    pag.goto(BASE + "#/clientes"); login(pag)
    ok("Olá," in pag.inner_text("#conteudo"), "abriu numa tela interna: depois de entrar vai para o Início")
    ok("Continuar cadastro" not in pag.inner_text("#conteudo"), "sem rascunho: nenhum cartão 'Continuar cadastro'")
    # cadastro novo: digitar e sair do app
    pag.evaluate("location.hash='#/cliente/novo'"); pag.wait_for_selector("#form-cliente")
    pag.fill("input[name=nome]", "Maria Rascunho"); pag.fill("input[name=whatsapp]", "81991234567")
    pag.select_option("input[name=modo1][value=manual] >> xpath=..", []) if False else None
    pag.click("label.chip:has-text('Digitar à mão')"); pag.fill("input[name=end1_rua]", "Rua das Flores"); pag.fill("input[name=end1_numero]", "77")
    pag.wait_for_timeout(600)
    pag.evaluate("Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true}); document.dispatchEvent(new Event('visibilitychange'))")
    pag.wait_for_timeout(200)
    ok(pag.evaluate("!!localStorage.getItem('meu-tecnico:rascunho-cliente')"), "rascunho guardado no celular ao sair do app")
    # o app volta zerado (como o Android faz): abre o Início com o cartão
    pag.evaluate("location.hash='#/'"); pag.wait_for_timeout(1500)
    ok("Continuar cadastro de Maria Rascunho" in pag.inner_text("#conteudo"), "Início mostra 'Continuar cadastro de Maria Rascunho'")
    pag.click("a[href='#/cliente/novo?rascunho=1']"); pag.wait_for_selector("#form-cliente"); pag.wait_for_timeout(300)
    ok(pag.input_value("input[name=nome]") == "Maria Rascunho", "o nome volta preenchido")
    ok("991234567" in pag.input_value("input[name=whatsapp]").replace("-", "").replace(" ", ""), "o telefone volta preenchido")
    ok(pag.input_value("input[name=end1_rua]") == "Rua das Flores" and pag.input_value("input[name=end1_numero]") == "77", "o endereço volta preenchido")
    # cadastro novo normal começa vazio
    pag.evaluate("location.hash='#/cliente/novo'"); pag.wait_for_selector("#form-cliente"); pag.wait_for_timeout(300)
    ok(pag.input_value("input[name=nome]") == "", "'Novo cliente' pelo caminho normal começa em branco")
    # Voltar apaga
    pag.fill("input[name=nome]", "Outro Rascunho"); pag.wait_for_timeout(600)
    pag.click("[data-acao=voltar]"); pag.wait_for_timeout(500)
    ok(not pag.evaluate("!!localStorage.getItem('meu-tecnico:rascunho-cliente')"), "tocar em Voltar apaga o rascunho")
    # Cadastrar apaga
    pag.evaluate("location.hash='#/cliente/novo'"); pag.wait_for_selector("#form-cliente")
    pag.fill("input[name=nome]", "Cliente Salvo"); pag.fill("input[name=whatsapp]", "81988887777")
    pag.click("label.chip:has-text('Digitar à mão')"); pag.fill("input[name=end1_rua]", "Rua Um"); pag.fill("input[name=end1_numero]", "1"); pag.fill("input[name=end1_cidade]", "Recife")
    pag.wait_for_timeout(600)
    ok(pag.evaluate("!!localStorage.getItem('meu-tecnico:rascunho-cliente')"), "enquanto digita, o rascunho existe")
    pag.click("#form-cliente [type=submit]"); pag.wait_for_timeout(1500)
    ok(not pag.evaluate("!!localStorage.getItem('meu-tecnico:rascunho-cliente')"), "Cadastrar cliente apaga o rascunho")
    # aviso do compromisso: amanhã e atrasado aparecem no Início
    hoje = pag.evaluate("(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()")
    pag.evaluate("location.hash='#/agenda'"); pag.wait_for_selector(".calendario__dia[data-dia]"); pag.wait_for_timeout(500)
    ontem = pag.evaluate("(()=>{const d=new Date();d.setDate(d.getDate()-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()")
    if ontem[:7] == hoje[:7]:
        cx = pag.locator(f".calendario__dia[data-dia='{ontem}']").first.bounding_box()
        pag.mouse.move(cx["x"] + cx["width"] / 2, cx["y"] + cx["height"] / 2); pag.mouse.down(); pag.wait_for_timeout(750); pag.mouse.up(); pag.wait_for_timeout(300)
        pag.click("[data-escolha=anotar]"); pag.wait_for_selector("#form-compromisso")
        pag.fill("#comp-texto", "Pagar cartão"); pag.click("#form-compromisso [type=submit]"); pag.wait_for_timeout(700)
        pag.evaluate("location.hash='#/'"); pag.wait_for_timeout(1500)
        t = pag.inner_text("#conteudo")
        ok("Atrasado" in t and "Pagar cartão" in t, "compromisso de ontem, não feito, continua avisando no Início (Atrasado)")
        pag.evaluate("location.hash='#/agenda'"); pag.wait_for_selector(".calendario__dia[data-dia]"); pag.wait_for_timeout(400)
        pag.click(f".calendario__dia[data-dia='{ontem}']"); pag.wait_for_timeout(300)
        pag.click("[data-acao=comp-feito]"); pag.wait_for_timeout(500)
        pag.evaluate("location.hash='#/'"); pag.wait_for_timeout(1500)
        ok("Pagar cartão" not in pag.inner_text("#conteudo"), "marcou como feito: o aviso some do Início")
    nav.close()

ok(not erros, "sem erros de JavaScript " + str(erros))
print("\nFALHAS:", len(falhas))
sys.exit(1 if falhas else 0)
