"""
PACOTE 54 (modo demonstração): Prestadores — etapa 2 (oportunidades).
Administrador cria perfil -> dono cadastra oportunidade, vê sugestões, cria, vê links e contato -> administrador vê a
oportunidade (sem contato) -> dono cancela. Técnico não abre.
Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote54.py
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
    """Serviços pedidos: campo que abre a lista por cima; cada escolha entra como etiqueta (Pacote 57)."""
    pag.click("#campo-servico"); pag.wait_for_selector("dialog[open] [data-busca]")
    pag.fill("dialog[open] [data-busca]", texto); pag.press("dialog[open] [data-busca]", "Enter"); pag.wait_for_timeout(300)


def preencher_cliente(pag, nome="Maria Cliente", zap="19988887777", cidade="Campinas"):
    pag.wait_for_selector("input[name=clienteNome]")
    pag.fill("input[name=clienteNome]", nome); pag.fill("input[name=clienteWhatsapp]", zap)
    escolher_local(pag, cidade); pag.fill("input[name=bairro]", "Centro")
    pag.fill("input[name=rua]", "Rua das Flores"); pag.fill("input[name=numero]", "10")
    pag.locator("input[name=consentimento]").check(force=True)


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

    # --- administrador entra na rede ---
    ir(a, "/prestadores/perfil"); a.wait_for_selector("#form-prestador")
    a.fill("input[name=nome]", "Esquimó Refrigeração")
    a.locator("label.chip:has-text('Limpeza')").first.click()
    a.locator("label.chip:has-text('Residencial')").first.click()
    escolher_local(a, "Campinas")
    a.fill("input[name=whatsapp]", "19999990000")
    a.click("#form-prestador [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    ok("Oportunidades" in t and "Nenhuma oportunidade enviada" in t, "prestador sem oportunidades vê a seção vazia")

    # --- dono: lista e formulário ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/prestadores")
    ok(a.locator("a:has-text('Oportunidades')").count() >= 1, "lista de prestadores do dono leva às Oportunidades")
    ir(a, "/dono/oportunidades")
    ok("Nenhuma oportunidade ainda" in texto(a) and a.locator("a:has-text('Nova oportunidade')").count() == 1, "lista vazia com 'Nova oportunidade'")
    a.click("a:has-text('Nova oportunidade')"); a.wait_for_selector("#form-op"); a.wait_for_timeout(400)
    a.click("#campo-servico"); a.wait_for_selector("dialog[open] [data-busca]")
    ok(a.locator("dialog[open] .lista-opcoes__item[data-valor]").count() >= 1, "serviço pedido lista os serviços dos prestadores Ligados")
    a.keyboard.press("Escape"); a.wait_for_timeout(300)
    a.click("#form-op [type=submit]"); a.wait_for_timeout(500)
    ok("Escolha pelo menos um serviço" in texto(a), "passo 1: sem serviço avisa")
    escolher_servico(a, "Limpeza")
    ok(a.locator("[data-servicos-escolhidos] button:has-text('Limpeza')").count() == 1 and "1 prestador faz este equipamento" in texto(a), "serviço escolhido vira etiqueta e mostra quantos prestadores fazem")
    a.fill("textarea[name=descricao]", "Split 12000 BTU")
    a.click("#form-op [type=submit]"); a.wait_for_selector("input[name=clienteNome]"); a.wait_for_timeout(300)
    a.click("#form-op [type=submit]"); a.wait_for_timeout(500)
    t = texto(a)
    ok("Digite o nome do cliente" in t and "Informe o WhatsApp do cliente" in t and "Escolha o estado" in t and "Informe a rua" in t and "Informe o número" in t and "autorizou" in t, "passo 2: campos obrigatórios e a autorização avisam")
    preencher_cliente(a)
    ok(a.input_value("input[name=clienteWhatsapp]") == "(19) 98888-7777", "WhatsApp do cliente ganha máscara")
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(400)
    t = texto(a)
    ok("Esquimó Refrigeração" in t and "Faz os serviços pedidos" in t, "passo 3 lista o prestador que faz Limpeza")
    ok(a.locator("input[name=dest]:checked").count() == 0, "ninguém vem marcado")
    ok("Prévia da 1ª mensagem" in t and "(19) 9****-**77" in t and "Rua das Flores" not in a.inner_text("[data-previa]"), "prévia com telefone mascarado e sem a rua")
    a.click("#form-dest [type=submit]"); a.wait_for_timeout(500)
    ok("Marque pelo menos um prestador" in texto(a), "sem prestador marcado avisa")
    a.click("button:has-text('Voltar e editar')"); a.wait_for_selector("input[name=clienteNome]"); a.wait_for_timeout(300)
    ok(a.input_value("input[name=rua]") == "Rua das Flores" and a.locator("input[name=consentimento]").is_checked(), "voltar mantém o que foi digitado")
    escolher_local(a, "Sorocaba")
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(400)
    ok(a.locator("input[name=dest]").count() == 0 and "Ninguém atende esta cidade" in texto(a), "cidade fora do raio (Sorocaba): prestador escondido e aviso (Pacote 64)")
    a.click("button:has-text('Voltar e editar')"); a.wait_for_selector("input[name=clienteNome]"); a.wait_for_timeout(300)
    escolher_local(a, "Campinas")
    a.click("#form-op [type=submit]"); a.wait_for_selector("#form-dest"); a.wait_for_timeout(400)
    ok(a.locator("[data-regiao]").count() == 1 and a.locator("input[name=dest]:checked").count() == 0, "dentro do raio: aparece a distância, sem marcar")
    a.locator("input[name=dest]").first.check(); a.fill("input[name=valor]", "40")
    a.click("#form-dest [type=submit]"); a.wait_for_timeout(1500)
    t = texto(a)
    ok("/dono/oportunidades/" in a.url and "Limpeza" in t and "Campinas/SP — Centro" in t and "R$ 40,00" in t, "criada: abre o detalhe")
    ok("Maria Cliente" in t and "(19) 98888-7777" in t and "Rua das Flores, 10" in t and "autorizou" in t, "dono vê o contato completo e a autorização")
    a.evaluate("window.__abertos = []; window.open = (u) => { window.__abertos.push(u); return null; }")
    a.click("button:has-text('Abrir WhatsApp')"); a.wait_for_timeout(1200)
    abertos = [u for u in a.evaluate("window.__abertos") if u]
    ok(len(abertos) == 1, "um toque abre o WhatsApp uma vez")
    href = abertos[0] if abertos else ""
    ok("wa.me/5519999990000" in href and "%23%2Fo%2F" in href and "Maria%20Cliente" not in href and "Flores" not in href and "988887777" not in href and "9****-**77" in href, "WhatsApp vai ao prestador com o link curto, o primeiro nome e o telefone mascarado; nunca o cliente completo")
    codigo = a.url.split("/dono/oportunidades/")[1]
    ok(len(codigo) == 8, "código curto de 8 caracteres")
    ir(a, "/dono/oportunidades")
    ok("Limpeza" in texto(a) and "Aberta" in texto(a), "aparece na lista como Aberta")

    # --- administrador (prestador) ---
    trocar(a, "demo@meutecnico.app")
    ir(a, "/prestadores")
    t = texto(a)
    ok("Limpeza" in t and "Campinas/SP — Centro" in t and "R$ 40,00" in t, "prestador vê a oportunidade na lista")
    a.locator(".item-lista:has-text('Limpeza')").first.click(); a.wait_for_timeout(1200)
    t = texto(a)
    ok("#/o/" + codigo in a.url and "Split 12000 BTU" in t and "R$ 40,00" in t, "prestador abre o detalhe")
    ok("Maria" not in t and "98888" not in t and "depois do pagamento" in t, "contato do cliente NÃO aparece")
    ir(a, "/o/ZZZZZZZZ")
    ok("Oportunidade não encontrada" in texto(a), "código inexistente: mensagem clara")

    # --- técnico não abre ---
    trocar(a, "tecnico@meutecnico.app")
    ir(a, "/o/" + codigo)
    ok("Oportunidade não encontrada" not in texto(a) and "Split 12000 BTU" not in texto(a), "técnico não vê a oportunidade")

    # --- dono cancela ---
    trocar(a, "dono@meutecnico.app")
    ir(a, "/dono/oportunidades/" + codigo)
    a.click("button:has-text('Cancelar oportunidade')"); a.wait_for_timeout(600)
    dialogo(a, "Sim, cancelar")
    t = texto(a)
    ok("Cancelada" in t and a.locator("button:has-text('Abrir WhatsApp')").count() == 0 and a.locator("button:has-text('Cancelar oportunidade')").count() == 0, "cancelada: selo, sem envio e sem novo cancelar")

    ok(not erros, f"sem erros no console: {erros[:3]}")
    nav.close()

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n")
raise SystemExit(1 if falhas else 0)
