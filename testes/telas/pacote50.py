"""
PACOTE 50 (modo demonstração): pedidos de plano pagos por Pix e conferidos pelo dono.
Fluxo: administrador (Meu plano -> Renovar -> Já paguei) -> dono (lista -> pedido -> Confirmar e ativar / Recusar)
-> administrador de novo (cancelar / recusado). Uso: node scripts/servir-local.mjs &  python3 testes/telas/pacote50.py
"""
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email, esperar=".menu-topo__item"):
    pag = nav.new_page(viewport={"width": 390, "height": 844})
    pag.add_init_script(path='testes/telas/sem-aviso.js')
    erros = []
    pag.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(esperar); pag.wait_for_timeout(1200)
    return pag, erros


def ir(pag, h):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)


def trocar(pag, email):
    pag.evaluate("import('/js/nucleo/sessao.js').then((m) => m.sairDaSessao())"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)


def texto(pag):
    return pag.inner_text("#conteudo").replace("\xa0", " ")


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    a, erros = entrar(nav, "demo@meutecnico.app")

    # --- Meu plano: renovar o plano atual (Médio, vigente) ---
    ir(a, "/plano")
    t = texto(a)
    ok("Renovar plano Médio" in t, "plano atual tem o botão 'Renovar plano Médio'")
    ok("Quero o plano Básico" in t and "Quero o plano Ilimitado" in t, "os outros planos pagos têm 'Quero o plano X'")
    ok("Como pagar" not in t, "o cartão 'Como pagar' saiu (redundante)")
    ok("Contato de vendas indisponível" not in t, "sem o botão antigo de contato de vendas")
    a.click("a:has-text('Renovar plano Médio')"); a.wait_for_timeout(1200)
    t = texto(a)
    ok("#/plano/pedir/medio" in a.url, "Renovar abre a tela do pedido")
    ok("Renovar plano Médio" in t and "R$ 24,90" in t, "mostra o título e o valor")
    codigo = a.inner_text("[data-codigo]").strip()
    ok(len(codigo) == 9 and codigo.startswith("MT-"), f"código do pedido gerado ({codigo})")
    ok("12.345.678/0001-90" in t and a.locator("[data-acao=copiar-pix]").count() == 1, "mostra a chave Pix com o botão Copiar")
    ok("Pagar em nome de Meu Técnico" in t, "mostra as instruções de pagamento do dono")
    ok("Já paguei, avisar no WhatsApp" in t, "botão 'Já paguei, avisar no WhatsApp'")
    ok("Limite de clientes" not in t and "Troca de plano" not in t, "renovação do mesmo plano: sem avisos de limite nem de troca")

    # --- troca para o Básico (limite 20, empresa tem 4 clientes -> sem aviso de limite; mostra aviso de troca) ---
    ir(a, "/plano/pedir/basico")
    t = texto(a)
    ok("Troca de plano" in t and "não são somados" in t, "troca de plano mostra o aviso dos dias que sobraram")
    ir(a, "/plano/pedir/gratis")
    ok("Plano não encontrado" in texto(a), "plano Grátis não pode ser pedido")

    # --- Já paguei: registra o pedido e oferece o WhatsApp ---
    ir(a, "/plano/pedir/medio")
    codigo = a.inner_text("[data-codigo]").strip()
    a.click("[data-acao=ja-paguei]"); a.wait_for_timeout(1500)
    ok(a.locator("dialog[open] a:has-text('Abrir WhatsApp')").count() == 1, "depois de registrar, oferece abrir o WhatsApp")
    href = a.locator("dialog[open] a:has-text('Abrir WhatsApp')").get_attribute("href") or ""
    ok(href.startswith("https://wa.me/5511999990000?text=") and codigo in href, "o link do WhatsApp leva o código do pedido")
    a.locator("dialog[open] button:has-text('Agora não')").click(); a.wait_for_timeout(1200)
    t = texto(a)
    ok("#/plano" in a.url and "Aguardando confirmação" in t and codigo in t, "volta a Meu plano com o pedido aguardando")
    ok(a.locator("[data-acao=cancelar-pedido]").count() == 1, "há o botão 'Cancelar pedido'")
    ok("Pedido já enviado" in t and "Renovar plano Médio" not in t, "os botões dos planos ficam 'Pedido já enviado'")
    ok(a.locator("a:has-text('Enviar de novo no WhatsApp')").count() == 1, "há 'Enviar de novo no WhatsApp'")
    ir(a, "/plano/pedir/medio")
    ok("já tem um pedido aguardando" in texto(a), "não deixa abrir um segundo pedido")

    # --- dono: lista, pedido, confirmar (mesma página: a demonstração guarda os dados só na memória da página) ---
    d, e2 = a, []
    d.evaluate("import('/js/nucleo/sessao.js').then((m) => m.sairDaSessao())"); d.wait_for_selector("#form-entrar")
    d.fill("input[name=email]", "dono@meutecnico.app"); d.fill("input[name=senha]", "demo123")
    d.click("#form-entrar [type=submit]"); d.wait_for_selector(".menu-topo__item"); d.wait_for_timeout(1200)
    ir(d, "/dono")
    ok("1 pedido de plano aguardando" in texto(d), "o Resumo do dono avisa que há 1 pedido aguardando")
    ir(d, "/dono/pedidos")
    t = texto(d)
    ok("Abertos (1)" in t and "Frio Certo" in t and codigo in t, "lista Abertos mostra o pedido")
    d.click("[data-acao=aba][data-aba=encerrados]"); d.wait_for_timeout(300)
    ok("Nenhum pedido encerrado" in texto(d), "aba Encerrados vazia")
    d.click("[data-acao=aba][data-aba=abertos]"); d.wait_for_timeout(300)
    d.click("[data-acao=abrir]"); d.wait_for_timeout(1200)
    t = texto(d)
    ok("Ficará válido até" in t and "Validade atual" in t and "Renovação" in t, "detalhe mostra a validade atual e a nova")
    ok(d.locator("[data-acao=confirmar]").count() == 1 and d.locator("[data-acao=recusar]").count() == 1, "botões Confirmar e ativar / Recusar")
    d.click("[data-acao=confirmar]"); d.wait_for_timeout(600)
    ok("Recebeu R$ 24,90 de Frio Certo" in d.inner_text("dialog[open]").replace("\xa0", " "), "pede confirmação com o valor e a empresa")
    d.locator("dialog[open] button:has-text('Voltar')").click(); d.wait_for_timeout(400)
    ok("Aguardando" in texto(d), "Voltar não ativa nada")
    d.click("[data-acao=confirmar]"); d.wait_for_timeout(500)
    d.locator("dialog[open] button:has-text('Sim, ativar')").click(); d.wait_for_timeout(1800)
    t = texto(d)
    ok("Ativado" in t and "Plano ativo até" in t, "depois de confirmar o pedido fica Ativado com a validade")
    ok(d.locator("a:has-text('Avisar a empresa no WhatsApp')").count() == 1, "oferece 'Avisar a empresa no WhatsApp'")
    ok((d.locator("a:has-text('Avisar a empresa no WhatsApp')").get_attribute("href") or "").startswith("https://wa.me/?text="), "link do WhatsApp sem número (o dono escolhe o contato)")
    ok(d.locator("[data-acao=confirmar]").count() == 0, "não dá para confirmar de novo")
    ir(d, "/dono/pedidos")
    ok("Nenhum pedido aguardando" in texto(d), "o pedido saiu de Abertos")
    d.click("[data-acao=aba][data-aba=encerrados]"); d.wait_for_timeout(300)
    ok("Ativado" in texto(d), "e foi para Encerrados")
    ir(d, "/dono/contas")
    ok("Frio Certo" in texto(d), "contas continuam abrindo")

    # --- recusar com motivo; o administrador vê o motivo e faz novo pedido; cancelar ---
    trocar(d, "demo@meutecnico.app")
    ir(d, "/plano")
    ok("Último pedido" in texto(d) and "ativado em" in texto(d), "Meu plano mostra o último pedido ativado")
    ir(d, "/plano/pedir/basico")
    cod2 = d.inner_text("[data-codigo]").strip()
    d.click("[data-acao=ja-paguei]"); d.wait_for_timeout(1500)
    d.locator("dialog[open] button:has-text('Agora não')").click(); d.wait_for_timeout(1000)
    trocar(d, "dono@meutecnico.app")
    ir(d, "/dono/pedidos"); d.click("[data-acao=abrir]"); d.wait_for_timeout(1200)
    ok("Troca de plano" in texto(d), "o detalhe mostra que é troca de plano")
    d.click("[data-acao=recusar]"); d.wait_for_timeout(500)
    d.locator("dialog[open] button:has-text('Pix não localizado')").click(); d.wait_for_timeout(1500)
    t = texto(d)
    ok("Recusado" in t and "Pix não localizado" in t and d.locator("[data-acao=confirmar]").count() == 0, "pedido recusado com o motivo; sem botões")
    trocar(d, "demo@meutecnico.app")
    ir(d, "/plano")
    t = texto(d)
    ok("recusado" in t and "Pix não localizado" in t and cod2 in t, "o administrador vê 'recusado' e o motivo")
    ok("Renovar plano Médio" in t, "depois de recusado pode pedir de novo")
    ir(d, "/plano/pedir/ilimitado"); d.click("[data-acao=ja-paguei]"); d.wait_for_timeout(1500)
    d.locator("dialog[open] button:has-text('Agora não')").click(); d.wait_for_timeout(1000)
    d.click("[data-acao=cancelar-pedido]"); d.wait_for_timeout(500)
    ok("Cancelar o pedido?" in d.inner_text("dialog[open]"), "cancelar pede confirmação")
    d.locator("dialog[open] button:has-text('Cancelar pedido')").click(); d.wait_for_timeout(1500)
    t = texto(d)
    ok("Aguardando confirmação" not in t and "Quero o plano Básico" in t, "pedido cancelado libera os botões dos planos")

    # --- Chave Pix no painel do dono; sem chave nem instruções o pagamento fica indisponível ---
    trocar(d, "dono@meutecnico.app")
    ir(d, "/dono/planos")
    ok(d.locator("input[name=chavePix]").count() == 1 and d.input_value("input[name=chavePix]") == "12.345.678/0001-90", "Regras gerais têm o campo 'Chave Pix'")
    d.fill("input[name=chavePix]", ""); d.fill("textarea[name=instrucoesPagamento]", "")
    d.click("#form-regras [type=submit]"); d.wait_for_timeout(1200)
    trocar(d, "demo@meutecnico.app")
    ir(d, "/plano")
    t = texto(d)
    ok("Pagamento ainda não disponível" in t, "sem chave Pix e sem instruções o botão fica indisponível")
    ir(d, "/plano/pedir/medio")
    ok("Pagamento ainda não disponível" in texto(d), "e a tela do pedido avisa")
    erros += []
    # --- recusa / cancelamento ---
    erros += e2
    ok(not erros, f"sem erros de console ({erros[:2]})")
    nav.close()

print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
