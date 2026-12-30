"""
PACOTE 83/84 (modo demonstração):
 A) reagendar serviço de tipo apagado não cria "Serviço a definir" (testado nos unitários);
 B) "Marcar como pendente" no menu ⋮ (administrador e técnico), com 5 motivos, Reagendar agora/depois;
 C) pergunta dos serviços restantes na conclusão (Sim/Não).
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote84.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from urllib.parse import quote
from playwright.sync_api import sync_playwright
from _quando import escolher_quando
from _local import clicar_acao, contar_acao, contar_menus, opcoes_do_menu

BASE = "http://localhost:5173/?demo=1"
falhas = []
erros = []


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def entrar(nav, email):
    pag = nav.new_page(viewport={"width": 390, "height": 844})
    pag.add_init_script(path='testes/telas/sem-aviso.js')
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1200)
    return pag


def ir(pag, h):
    pag.evaluate(f"location.hash='#{h}'"); pag.wait_for_timeout(1200)


def menu_agendado(pag, i=0):
    return pag.locator("[data-acao=menu-linha][data-situacao=agendado]").nth(i)


def marcar_pendente(pag, motivo, texto=None, reagendar=None):
    menu_agendado(pag).click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Marcar como pendente").first.click(); pag.wait_for_selector("dialog[open] [data-resposta=sim]")
    pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text=motivo).first.click(); pag.wait_for_timeout(500)
    if texto:
        pag.fill("dialog[open] [data-texto]", texto); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(500)
    if reagendar:
        pag.wait_for_selector("dialog[open] .janela__opcao")
        pag.locator("dialog[open] .janela__opcao", has_text=reagendar).first.click()
    pag.wait_for_timeout(1500)


with sync_playwright() as p:
    nav = p.chromium.launch()

    # ---------------- técnico: só Observação e Marcar como pendente ----------------
    pag = entrar(nav, "tecnico@meutecnico.app")
    ir(pag, "/servico/s-hoje-1")
    ops = opcoes_do_menu(pag, menu_agendado(pag))
    ok(ops == ["Observação", "Marcar como pendente"], f"técnico: Observação e Marcar como pendente ({ops})")
    menu_agendado(pag).click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Marcar como pendente").first.click(); pag.wait_for_selector("dialog[open] [data-resposta=sim]")
    t = pag.inner_text("dialog[open]")
    ok("Este serviço não foi concluído. Deseja deixá-lo pendente?" in t, "pergunta de confirmação com o texto combinado")
    pag.click("dialog[open] [data-resposta=nao]"); pag.wait_for_timeout(600)
    ok(menu_agendado(pag).count() == 1, "'Não' não muda nada: o serviço continua agendado")
    menu_agendado(pag).click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Marcar como pendente").first.click(); pag.wait_for_selector("dialog[open] [data-resposta=sim]")
    pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_selector("dialog[open] .janela__opcao")
    motivos = [x.strip() for x in pag.locator("dialog[open] .janela__opcao").all_inner_texts()]
    ok(motivos == ["Falta de tempo", "Falta de material", "Problema técnico não resolvido", "Cliente solicitou interrupção", "Outros"], f"5 motivos ({motivos})")
    pag.locator("dialog[open] .janela__opcao", has_text="Falta de material").first.click(); pag.wait_for_timeout(1800)
    ok(pag.locator("dialog[open]").count() == 0, "técnico não recebe a pergunta de reagendar")
    pag.close()

    # ---------------- administrador ----------------
    pag = entrar(nav, "demo@meutecnico.app")
    ir(pag, "/servico/s-hoje-1")
    marcar_pendente(pag, "Falta de material", reagendar="Deixar para reagendar depois")
    ir(pag, "/servicos?status=pendente")
    t = pag.inner_text("#conteudo")
    ok("Falta de material" in t and "Pendente" in t, "'Deixar para depois': aparece em Aguardando reagendamento, com o motivo e o selo Pendente")
    ir(pag, "/servico/s-hoje-2")
    ops = opcoes_do_menu(pag, menu_agendado(pag))
    ok(ops == ["Mudar serviço", "Observação", "Reagendar", "Marcar como pendente", "Cancelar serviço", "Excluir"], f"administrador: Marcar como pendente antes de Cancelar ({ops})")
    marcar_pendente(pag, "Outros", texto="Cliente viajou", reagendar="Reagendar agora")
    ok("/editar" in pag.url, f"'Reagendar agora' abre o reagendamento ({pag.url})")
    ir(pag, "/servicos?status=pendente")
    t = pag.inner_text("#conteudo")
    ok("Cliente viajou" in t, "motivo escrito em 'Outros' vira o motivo")
    ok(pag.locator(".selo--amarelo:has-text('Pendente')").count() >= 2, "os dois serviços aparecem como Pendente")
    pag.close()

    # ---------------- conclusão: pergunta dos serviços restantes ----------------
    pag = entrar(nav, "demo@meutecnico.app")
    ir(pag, "/agenda"); pag.locator("#conteudo a[href^='#/servico/']:not(:has-text('Cancelado')):not(:has-text('Concluído')):not(:has-text('Pendente'))").first.click(); pag.wait_for_timeout(900)
    for _ in range(2):
        pag.click("[data-acao=adicionar-servico]"); pag.wait_for_timeout(500)
        pag.locator("dialog .janela__opcao").first.click(); pag.wait_for_timeout(500)
        pag.locator("dialog .janela__opcao").first.click(); pag.wait_for_timeout(1200)
    url = pag.url
    pag.locator("a[href*='/concluir/']").first.click(); pag.wait_for_timeout(900)
    v = pag.locator("input[name=valor]")
    if v.count() and not v.input_value(): v.fill("100")
    pag.click("#form-concluir [type=submit]"); pag.wait_for_timeout(1200)
    t = pag.inner_text("dialog[open]")
    ok("Os outros serviços deste agendamento não foram realizados. Deseja marcar todos como pendentes?" in t, "vários restantes: pergunta coletiva")
    pag.click("dialog[open] [data-resposta=nao]"); pag.wait_for_timeout(1500)
    ok("/servico/" in pag.url and "/concluir/" not in pag.url, "'Não' volta à visita com os serviços como estavam")
    ok(menu_agendado(pag).count() >= 1, "os serviços restantes continuam agendados")
    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()

print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
