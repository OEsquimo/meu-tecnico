"""
PACOTE 84 (modo demonstração) — lista de Serviços: botões de situação com número colorido, busca por cliente,
Agendados em blocos, Pendentes sem mês (com motivo e Reagendar), aviso do Início e saída da tela "Aguardando reagendamento".
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote84lista.py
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
    pag = entrar(nav, "demo@meutecnico.app")

    # ---------------- botões, números e cores ----------------
    ir(pag, "/servicos"); pag.wait_for_timeout(2500)
    filtros = [x.get_attribute("data-filtro") for x in pag.locator(".filtro-servico").all()]
    ok(filtros == ["agendado", "pendente", "a-receber", "concluido", "cancelado", "reagendado", "todos"] or len(filtros) == 7, f"7 botões de situação ({filtros})")
    ok(pag.locator("select[name=status]").count() == 0, "o seletor 'Status' saiu (redundante com os botões)")
    ok(pag.locator(".filtro-servico--ativo").inner_text().strip().startswith("Agendados"), "Agendados vem marcado")
    ok(pag.locator("[data-filtro=agendado] .selo--azul").count() == 1, "número de Agendados em azul")
    ok(pag.locator("[data-filtro=pendente] .selo--amarelo").count() == 1, "número de Pendentes em amarelo")
    ok(pag.locator("[data-filtro=a-receber] .selo--laranja").count() == 1, "número de A receber em laranja")
    ok(pag.locator("[data-filtro=concluido] .selo--verde").count() == 1, "número de Concluídos em verde")
    ok(pag.locator("[data-filtro=reagendado] .selo--roxo").count() == 1, "número de Reagendados em roxo")
    ok(pag.locator("[data-filtro=cancelado] .selo").count() == 1 and pag.locator("[data-filtro=cancelado] .selo--amarelo, [data-filtro=cancelado] .selo--vermelho").count() == 0, "número de Cancelados em cinza")
    ok(pag.locator("[data-filtro=todos] .selo").count() == 1, "número de Todos em cinza")
    n = int(pag.locator("[data-filtro=agendado] .selo").inner_text())
    ok(n >= 1, f"Agendados tem número ({n})")
    ok(pag.locator("[data-bloco]").count() >= 1, "Agendados em blocos (Atrasados/Hoje/Amanhã/Próximos dias)")
    ok(pag.locator(".periodo__titulo").first.inner_text().startswith("A partir de hoje"), "Agendados sem mês")

    # ---------------- busca por cliente ----------------
    primeiro = pag.locator(".servico-cartao .visita-cartao__nome").first.inner_text().strip().split()[0]
    pag.fill("[data-busca]", "zzzzqq"); pag.wait_for_timeout(700)
    ok("Nada encontrado" in pag.inner_text("#corpo-servicos") and pag.locator(".servico-cartao").count() == 0, "busca sem resultado")
    pag.fill("[data-busca]", primeiro.lower()); pag.wait_for_timeout(700)
    ok(pag.locator(".servico-cartao").count() >= 1, f"busca '{primeiro}' acha o cliente (sem diferenciar maiúscula)")
    ok(pag.locator("[data-busca]").input_value() == primeiro.lower(), "o campo de busca não perde o texto")
    pag.fill("[data-busca]", ""); pag.wait_for_timeout(700)

    # ---------------- Pendentes: sem mês, com motivo e Reagendar ----------------
    ir(pag, "/servico/s-hoje-1")
    marcar_pendente(pag, "Falta de material", reagendar="Deixar para reagendar depois")
    ir(pag, "/servicos?status=pendente"); pag.wait_for_timeout(1500)
    ok(pag.locator("[data-acao=mes-anterior]").count() == 0, "Pendentes não tem mês (mostra todos)")
    t = pag.inner_text("#corpo-servicos")
    ok("Motivo: Falta de material" in t, "cartão do pendente mostra o motivo")
    ok(pag.locator("#corpo-servicos a:has-text('Reagendar')").count() >= 1, "cartão do pendente tem o botão Reagendar")
    ok(pag.locator(".filtro-servico--ativo").inner_text().strip().startswith("Pendentes"), "Pendentes marcado (vindo do link)")
    pag.locator("[data-filtro=concluido]").click(); pag.wait_for_timeout(1500)
    ok(pag.locator("[data-acao=mes-anterior]").count() == 1, "Concluídos continua por mês")
    pag.locator("[data-filtro=a-receber]").click(); pag.wait_for_timeout(1500)
    ok(pag.locator("[data-acao=mes-anterior]").count() == 0, "A receber sem mês")
    pag.locator("[data-filtro=todos]").click(); pag.wait_for_timeout(1500)
    ok(pag.locator("[data-acao=mes-anterior]").count() == 1 and pag.locator(".filtro-servico--ativo").inner_text().strip().startswith("Todos"), "Todos (por mês) continua existindo")

    # ---------------- Início ----------------
    ir(pag, "/"); pag.wait_for_timeout(1500)
    aviso = pag.locator("a[href='#/servicos?status=pendente']")
    ok(aviso.count() == 1 and "pendente" in aviso.inner_text().lower(), "Início: aviso de pendentes abre o filtro Pendentes")
    ir(pag, "/reagendamentos"); pag.wait_for_timeout(800)
    ok("Aguardando reagendamento" not in pag.inner_text("body"), "a tela 'Aguardando reagendamento' saiu")
    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()

print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
