"""
PACOTE 104 (demonstração): TÉCNICO BOT com voz — microfone (reconhecimento simulado), aviso antes de gravar, erros e botão Ouvir.
O Chromium sem cabeça não tem reconhecimento de voz de verdade: aqui ele é SIMULADO; a voz real só dá para conferir no celular.
"""
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []

FALSO = """
window.__fala = { falou: [], cancelou: 0, rec: null, online: true };
class Rec {
  constructor() { window.__fala.rec = this; this.iniciou = false; }
  start() { this.iniciou = true; window.__fala.iniciadas = (window.__fala.iniciadas || 0) + 1; }
  stop() { this.iniciou = false; setTimeout(() => this.onend && this.onend(), 10); }
}
window.webkitSpeechRecognition = Rec; window.SpeechRecognition = Rec;
window.SpeechSynthesisUtterance = function (t) { this.text = t; };
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
  speak(u) { window.__fala.falou.push(u.text); window.__fala.ultima = u; },
  cancel() { window.__fala.cancelou++; },
} });
"""


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def novo(nav, email, extra=""):
    ctx = nav.new_context(viewport={"width": 360, "height": 740}, device_scale_factor=2)
    ctx.add_init_script(path="testes/telas/sem-aviso.js")
    if extra:
        ctx.add_init_script(extra)
    pag = ctx.new_page(); erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    pag.goto(BASE + "#/entrar"); pag.wait_for_selector("#form-entrar")
    pag.fill("input[name=email]", email); pag.fill("input[name=senha]", "demo123")
    pag.click("#form-entrar [type=submit]"); pag.wait_for_selector(".menu-topo__item"); pag.wait_for_timeout(1500)
    return pag, erros


def resultado(pag, texto, final=True):
    pag.evaluate("""([t, f]) => { const r = window.__fala.rec; const res = [{ transcript: t }]; res.isFinal = f;
      r.onresult({ resultIndex: 0, results: [res] }); }""", [texto, final])


with sync_playwright() as p:
    nav = p.chromium.launch()
    a, ea = novo(nav, "demo@meutecnico.app", FALSO)
    a.evaluate("localStorage.clear(); sessionStorage.clear()")
    a.evaluate("location.hash='#/agenda'"); a.wait_for_timeout(1200)
    a.click("#robo-botao"); a.wait_for_timeout(300)
    print("Microfone e aviso")
    ok(a.locator("#robo-mic").is_visible(), "microfone aparece (o navegador tem reconhecimento de voz)")
    a.click("#robo-mic"); a.wait_for_timeout(300)
    av = a.inner_text(".robo-aviso")
    ok("Antes de gravar" in av and "Google" in av and "não guarda o áudio" in av, "aviso de privacidade antes da primeira gravação")
    ok(a.evaluate("window.__fala.iniciadas || 0") == 0, "ainda não gravou")
    a.click("#robo-aviso-nao"); a.wait_for_timeout(200)
    ok(a.locator(".robo-aviso").is_hidden() and a.evaluate("window.__fala.iniciadas || 0") == 0, "Agora não: fecha o aviso e não grava")
    a.click("#robo-mic"); a.click("#robo-aviso-sim"); a.wait_for_timeout(300)
    ok(a.evaluate("window.__fala.iniciadas") == 1 and a.evaluate("window.__fala.rec.lang") == "pt-BR", "Entendi, gravar: começa a ouvir em português")
    ok(a.locator(".robo-ouvindo").is_visible() and "Ouvindo… fale sua pergunta" in a.inner_text(".robo-ouvindo"), "tela 'Ouvindo…'")
    ok("robo-mic--gravando" in a.get_attribute("#robo-mic", "class"), "microfone vermelho")
    resultado(a, "como marcar uma limpeza", False); a.wait_for_timeout(100)
    ok(a.input_value(".robo-campo") == "como marcar uma limpeza", "texto parcial aparece no campo")
    resultado(a, "como marcar uma limpeza", True)
    a.evaluate("window.__fala.rec.onend()"); a.wait_for_timeout(400)
    ok(a.locator(".robo-ouvindo").is_hidden(), "volta ao normal depois de ouvir")
    ok("como marcar uma limpeza" in a.inner_text(".robo-janela__mensagens") and "Agendar serviço" in a.inner_text(".robo-janela__mensagens"), "a fala vira pergunta e é respondida")
    a.click("#robo-mic"); a.wait_for_timeout(300)
    ok(a.locator(".robo-aviso").is_hidden() and a.evaluate("window.__fala.iniciadas") == 2, "o aviso aparece só na primeira vez")
    a.click("#robo-mic"); a.wait_for_timeout(300)  # toque no microfone vermelho = parar
    ok(a.locator(".robo-ouvindo").is_hidden(), "tocar no microfone vermelho para de ouvir")

    print("Erros do microfone")
    a.click("#robo-mic"); a.wait_for_timeout(200)
    a.evaluate("(() => { const r = window.__fala.rec; r.onerror({ error: 'network' }); r.onend(); })()"); a.wait_for_timeout(300)
    ok("precisa de internet" in a.inner_text(".robo-janela__mensagens"), "sem internet: mensagem clara")
    a.click("#robo-mic"); a.wait_for_timeout(200)
    a.evaluate("(() => { const r = window.__fala.rec; r.onerror({ error: 'not-allowed' }); r.onend(); })()"); a.wait_for_timeout(300)
    ok("Permita o microfone" in a.inner_text(".robo-janela__mensagens"), "permissão negada: mensagem clara")
    a.click("#robo-mic"); a.wait_for_timeout(200)
    a.evaluate("window.__fala.rec.onend()"); a.wait_for_timeout(300)
    ok("Não ouvi nada" in a.inner_text(".robo-janela__mensagens"), "silêncio: 'Não ouvi nada'")
    a.context.set_offline(True); a.evaluate("Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true })")
    n0 = a.evaluate("window.__fala.iniciadas")
    a.click("#robo-mic"); a.wait_for_timeout(300)
    ok(a.evaluate("window.__fala.iniciadas") == n0 and a.inner_text(".robo-janela__mensagens").count("precisa de internet") == 2, "offline: nem tenta gravar e avisa")
    a.context.set_offline(False); a.evaluate("Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true })")

    print("Ouvir a resposta")
    a.click("#robo-limpar"); a.wait_for_timeout(200)
    a.fill(".robo-campo", "como agendar um serviço"); a.press(".robo-campo", "Enter"); a.wait_for_timeout(400)
    ok(a.locator(".robo-ouvir").count() >= 1, "botão Ouvir nas respostas")
    a.locator(".robo-ouvir").last.click(); a.wait_for_timeout(300)
    falou = a.evaluate("window.__fala.falou")
    ok(len(falou) == 1 and "Passo 1." in falou[0] and "**" not in falou[0] and "Tela:" not in falou[0], f"lê a resposta com passos, sem símbolos ({falou[0][:70] if falou else ''}...)")
    ok(a.evaluate("window.__fala.ultima.lang") == "pt-BR", "voz em português")
    ok(a.locator(".robo-ouvir").last.inner_text().strip() == "Parar", "o botão vira 'Parar' enquanto lê")
    a.locator(".robo-ouvir").last.click(); a.wait_for_timeout(200)
    ok(a.locator(".robo-ouvir").last.inner_text().strip() == "Ouvir", "Parar interrompe a leitura")
    a.locator(".robo-ouvir").last.click(); a.wait_for_timeout(200)
    c0 = a.evaluate("window.__fala.cancelou")
    a.click("#robo-fechar"); a.wait_for_timeout(200)
    ok(a.evaluate("window.__fala.cancelou") > c0, "fechar a conversa para a leitura")
    ok(not ea, f"sem erros de JavaScript ({ea})")
    a.context.close()

    print("Navegador sem voz")
    b, eb = novo(nav, "demo@meutecnico.app")
    b.evaluate("delete window.webkitSpeechRecognition; delete window.SpeechRecognition")
    b.click("#robo-botao"); b.wait_for_timeout(300)
    # o microfone é decidido ao montar; aqui só conferimos que o robô funciona normalmente e não quebra
    b.fill(".robo-campo", "como cadastrar um cliente"); b.press(".robo-campo", "Enter"); b.wait_for_timeout(300)
    ok("Novo cliente" in b.inner_text(".robo-janela__mensagens"), "o texto continua funcionando")
    ok(not eb, f"sem erros de JavaScript ({eb})")
    b.context.close()

    print("Visitante: voz também")
    ctx = nav.new_context(viewport={"width": 360, "height": 740}, device_scale_factor=2)
    ctx.add_init_script(path="testes/telas/sem-aviso.js"); ctx.add_init_script(FALSO)
    v = ctx.new_page(); ev = []
    v.on("pageerror", lambda e: ev.append(str(e)))
    v.goto("http://localhost:5173/?demo=1#/horarios?e=Frio&w=5581983259341&g=2026-12-31&p=1_dc_zzzz-2_dc_zzzz"); v.wait_for_timeout(3500)
    v.click("#robo-botao"); v.wait_for_timeout(300)
    ok(v.locator("#robo-mic").is_visible(), "microfone no formulário público")
    v.click("#robo-mic"); v.click("#robo-aviso-sim"); v.wait_for_timeout(300)
    resultado(v, "como enviar meu pedido", True); v.evaluate("window.__fala.rec.onend()"); v.wait_for_timeout(400)
    ok("Enviar pedido" in v.inner_text(".robo-janela__mensagens"), "visitante: fala vira pergunta e recebe a orientação do formulário")
    ok(not ev, f"sem erros de JavaScript ({ev})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
