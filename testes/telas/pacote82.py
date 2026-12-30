"""
PACOTE 82 (modo demonstração):
 A) "Observação" no menu ⋮ do serviço (administrador e técnico) — o mesmo campo "Observações do serviço";
 B) pendência até concluir: reagendar NÃO tira a pendência ("Reagendado e pendente"), concluir tira;
 C) lista "Qual serviço?" só com os serviços do equipamento do aparelho e sem "Sem retorno".
Uso: node scripts/servir-local.mjs &   python3 testes/telas/pacote82.py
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


with sync_playwright() as p:
    nav = p.chromium.launch()

    # ---------------- A) Observação — administrador ----------------
    pag = entrar(nav, "demo@meutecnico.app")
    ir(pag, "/servico/s-hoje-1")
    ops = opcoes_do_menu(pag, menu_agendado(pag))
    ok(ops == ["Mudar serviço", "Observação", "Reagendar", "Marcar como pendente", "Cancelar serviço", "Excluir"], f"administrador: 'Observação' logo depois de Editar ({ops})")
    menu_agendado(pag).click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Observação").first.click(); pag.wait_for_selector("dialog[open] textarea[data-texto]")
    ok(pag.input_value("dialog[open] textarea[data-texto]") == "", "janelinha abre vazia quando ainda não há observação")
    pag.fill("dialog[open] textarea[data-texto]", "Cliente pediu para ligar antes"); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(1500)
    ok("Cliente pediu para ligar antes" in pag.inner_text("#conteudo"), "a observação aparece no cartão do serviço")
    ops = opcoes_do_menu(pag, menu_agendado(pag))
    ok("Editar observação" in ops and "Observação" not in ops, "com texto, o item vira 'Editar observação'")
    # é o MESMO campo da tela Editar (Observações do serviço): lá o botão aparece como "preenchida" e abre o mesmo texto
    clicar_acao(pag, "editar-agendado"); pag.wait_for_timeout(1500)
    valores = pag.locator("textarea").evaluate_all("els => els.map(e => e.value)")
    ok("Cliente pediu para ligar antes" in valores, "a tela Editar mostra a mesma observação no campo 'Observações do serviço' (campo único)")
    ir(pag, "/servico/s-hoje-1")
    menu_agendado(pag).click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Editar observação").first.click(); pag.wait_for_selector("dialog[open] textarea[data-texto]")
    ok(pag.input_value("dialog[open] textarea[data-texto]") == "Cliente pediu para ligar antes", "a janelinha abre com o texto atual")
    pag.fill("dialog[open] textarea[data-texto]", ""); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(1500)
    ok("Cliente pediu para ligar antes" not in pag.inner_text("#conteudo"), "texto vazio apaga a observação")
    pag.close()

    # ---------------- A2) Observação — técnico (só esse item) ----------------
    pag = entrar(nav, "tecnico@meutecnico.app")
    ir(pag, "/servico/s-hoje-1")
    ok(pag.locator("[data-acao=menu-linha]").count() >= 1, "técnico vê o ⋮ no serviço dele")
    ops = opcoes_do_menu(pag, pag.locator("[data-acao=menu-linha]").first)
    ok(ops == ["Observação", "Marcar como pendente"], f"técnico: só Observação e Marcar como pendente (sem Editar, Cancelar nem Excluir) ({ops})")
    pag.locator("[data-acao=menu-linha]").first.click(); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Observação").first.click(); pag.wait_for_selector("dialog[open] textarea[data-texto]")
    pag.fill("dialog[open] textarea[data-texto]", "Cano obstruído"); pag.click("dialog[open] [data-resposta=sim]"); pag.wait_for_timeout(1500)
    ok("Cano obstruído" in pag.inner_text("#conteudo"), "técnico grava a observação e ela aparece")
    pag.close()

    # ---------------- B) Pendência até concluir ----------------
    pag = entrar(nav, "demo@meutecnico.app")
    ir(pag, "/agenda"); pag.locator("#conteudo a[href^='#/servico/']:not(:has-text('Cancelado')):not(:has-text('Concluído'))").first.click(); pag.wait_for_timeout(900)
    pag.click("[data-acao=adicionar-servico]"); pag.wait_for_timeout(500)
    pag.locator("dialog .janela__opcao").first.click(); pag.wait_for_timeout(500)
    pag.locator("dialog .janela__opcao").first.click(); pag.wait_for_timeout(1200)
    pag.locator("a[href*='/concluir/']").first.click(); pag.wait_for_timeout(900)
    v = pag.locator("input[name=valor]")
    if v.count() and not v.input_value(): v.fill("100")
    pag.click("#form-concluir [type=submit]"); pag.wait_for_timeout(1200)
    pag.locator("dialog [data-resposta=sim]").click(); pag.wait_for_timeout(500)  # Pacote 84: "Sim" marca como pendente
    pag.locator("dialog [data-escolha=Outros]").click(); pag.wait_for_timeout(500)
    pag.fill("dialog [data-texto]", "faltou gás R410"); pag.click("dialog [data-resposta=sim]"); pag.wait_for_timeout(1800)
    ir(pag, "/servicos?status=pendente")
    pag.locator("#conteudo a[href^='#/servico/']").first.click(); pag.wait_for_timeout(1200)
    url_visita = pag.url
    ok("1 concluído · 1 pendente" in pag.inner_text("#conteudo"), "visita: '1 concluído · 1 pendente'")
    clicar_acao(pag, "reagendar-cancelado"); pag.wait_for_timeout(1200)
    escolher_quando(pag, "2031-07-10", "11:00")
    pag.click("#botao-salvar"); pag.wait_for_timeout(2500)
    t = pag.inner_text("#conteudo")
    ok(pag.locator(".selo--amarelo:has-text('Reagendado e pendente')").count() >= 1, "depois de reagendar: selo amarelo 'Reagendado e pendente'")
    ok("faltou gás R410" in t, "o motivo da pendência continua visível no cartão")
    pag.close()

    # ---------------- C) "Qual serviço?" só do equipamento ----------------
    pag = entrar(nav, "demo@meutecnico.app")
    ir(pag, "/tipos-servico")
    pag.click("text=+ Adicionar área ou equipamento"); pag.wait_for_selector("dialog[open] .janela__opcao")
    pag.locator("dialog[open] .janela__opcao", has_text="Geladeira").first.click(); pag.wait_for_timeout(4500)
    ir(pag, "/servico/s-hoje-1")
    pag.click("[data-acao=adicionar-servico]"); pag.wait_for_selector("dialog[open] .janela__opcao")
    escolha = pag.locator("dialog[open] .janela__opcao")
    outro = next(i for i in range(escolha.count()) if "Sala" in escolha.nth(i).inner_text())
    escolha.nth(outro).click(); pag.wait_for_timeout(800)
    if pag.locator("dialog[open] .janela__opcao", has_text="Qual serviço").count() == 0 and pag.locator("dialog[open]:has-text('Qual serviço?')").count() == 0:
        pag.wait_for_timeout(600)
    janela = pag.inner_text("dialog[open]") if pag.locator("dialog[open]").count() else ""
    if "Qual serviço?" in janela:
        ok("Geladeira" not in janela and "Troca de termostato" not in janela, "aparelho de ar condicionado: nenhum serviço de geladeira na lista")
        ok("Sem retorno" not in janela, "a lista de escolha não traz o texto 'Sem retorno'")
        ok("Retorno em" in janela, "quem tem retorno mostra 'Retorno em N meses'")
    else:
        ok(False, f"não abriu 'Qual serviço?' ({janela[:80]!r})")
    ok(not erros, f"sem erros de JavaScript ({erros})")
    nav.close()

print("FALHAS:", len(falhas))
raise SystemExit(1 if falhas else 0)
