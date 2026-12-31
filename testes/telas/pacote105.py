"""
PACOTE 105 (demonstração): TÉCNICO BOT preenche falando — Agendar serviço (administrador) e pedido do cliente (link público).
A voz é SIMULADA (como no pacote 104); aqui o que se testa é a frase virar campos preenchidos, sem salvar nada.
"""
import sys, json, subprocess, datetime
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/?demo=1"
falhas = []

FALSO = """
window.__fala = { falou: [], cancelou: 0, rec: null };
class Rec { constructor() { window.__fala.rec = this; } start() {} stop() { setTimeout(() => this.onend && this.onend(), 10); } }
window.webkitSpeechRecognition = Rec; window.SpeechRecognition = Rec;
window.SpeechSynthesisUtterance = function (t) { this.text = t; };
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak(u) { window.__fala.falou.push(u.text); }, cancel() {} } });
"""


def ok(c, m):
    print(("  ok  " if c else "  ERRO ") + m)
    if not c:
        falhas.append(m)


def consulta():
    hoje = datetime.date.today()
    dias = [{"iso": (hoje + datetime.timedelta(days=d)).isoformat(), "horas": ["09:00", "14:00"]} for d in (2, 3)]
    js = ("import('./public/js/dominio/link-horarios.js').then(m => console.log(m.consultaDoLinkDeHorarios("
          + json.dumps({"empresa": "Frio Certo", "whatsapp": "5581983259341", "dias": dias, "geradoEm": hoje.isoformat(), "modo": "agenda"}) + ")))")
    return subprocess.check_output(["node", "-e", js], text=True).strip(), hoje + datetime.timedelta(days=2)


def dia_util():
    d = datetime.date.today() + datetime.timedelta(days=3)
    while d.weekday() >= 5:
        d += datetime.timedelta(days=1)
    return d


def contexto(nav):
    ctx = nav.new_context(viewport={"width": 360, "height": 740}, device_scale_factor=2)
    ctx.add_init_script(path="testes/telas/sem-aviso.js"); ctx.add_init_script(FALSO)
    pag = ctx.new_page(); erros = []
    pag.on("pageerror", lambda e: erros.append(str(e)))
    return pag, erros


def falar_ao_robo(pag, frase):
    pag.fill(".robo-campo", frase); pag.press(".robo-campo", "Enter"); pag.wait_for_timeout(900)
    return pag.locator(".robo-msg--bot").last.inner_text()


def fechar(pag):
    pag.click("#robo-fechar"); pag.wait_for_timeout(200)


with sync_playwright() as p:
    nav = p.chromium.launch()

    print("Administrador: Agendar serviço")
    a, ea = contexto(nav)
    a.goto(BASE + "#/entrar"); a.wait_for_selector("#form-entrar")
    a.fill("input[name=email]", "demo@meutecnico.app"); a.fill("input[name=senha]", "demo123")
    a.click("#form-entrar [type=submit]"); a.wait_for_selector(".menu-topo__item"); a.wait_for_timeout(1500)
    a.evaluate("location.hash='#/agendar'"); a.wait_for_timeout(2500)
    ok("Posso preencher falando" in a.inner_text("#robo-balao"), "balão diz 'Posso preencher falando'")
    a.click("#robo-botao"); a.wait_for_timeout(400)
    ok("Posso preencher falando" in a.inner_text("#robo-janela") and "Nada é salvo" in a.inner_text("#robo-janela"), "o robô abre explicando que preenche falando e que nada é salvo")

    r = falar_ao_robo(a, "cliente João Pereira")
    ok("Preenchi" in r and "Cliente: João Pereira" in r and "Falta: o dia" in r, f"cliente preenchido e pergunta o dia ({r[:90]!r})")
    fechar(a)
    ok("João Pereira" in a.inner_text("#area-cliente"), "o cliente aparece na tela")
    a.click("#robo-botao"); a.wait_for_timeout(200)

    d = dia_util()
    frase = f"dia {d.day:02d}/{d.month:02d} às 14h com o técnico Rafael"
    r = falar_ao_robo(a, frase)
    ok("Horário: 14:00" in r and "Técnico: Rafael Costa" in r and "Tudo certo" in r, f"dia, horário e técnico ({r[:120]!r})")
    fechar(a)
    quando = a.inner_text("#area-quando")
    ok("14:00" in quando and "Rafael" in quando, f"a tela mostra o horário e o técnico ({quando[:80]!r})")
    ok(a.evaluate("location.hash") == "#/agendar" and a.locator("#botao-salvar").count() == 1, "nada foi salvo: continua em Agendar, esperando o botão")
    a.click("#robo-botao"); a.wait_for_timeout(200)

    r = falar_ao_robo(a, f"dia {d.day:02d}/{d.month:02d} às 23h")
    ok("não está livre" in r, f"horário fora do expediente não é preenchido ({r[:100]!r})")
    r = falar_ao_robo(a, "com o técnico Zé")
    ok("Não achei esse técnico" in r or "nada" in r.lower() or "Não consegui" in r, f"técnico inexistente: avisa ({r[:100]!r})")
    r = falar_ao_robo(a, "como agendar um serviço")
    ok("Preenchi" not in r, "pergunta continua indo para a biblioteca")
    a.evaluate("window.__fala.rec = null")
    a.click("#robo-mic"); a.wait_for_timeout(200)
    if a.locator("#robo-aviso-sim").is_visible():
        a.click("#robo-aviso-sim"); a.wait_for_timeout(300)
    a.evaluate("""() => { const r = window.__fala.rec; const res = [{ transcript: 'cliente Ana Lima' }]; res.isFinal = true; r.onresult({ resultIndex: 0, results: [res] }); r.onend(); }""")
    a.wait_for_timeout(1200)
    ok("Cliente: Ana Lima" in a.locator(".robo-msg--bot").last.inner_text(), "por voz também preenche (cliente Ana Lima)")
    fechar(a)
    ok("Ana Lima" in a.inner_text("#area-cliente"), "o cliente trocou na tela")
    ok(not ea, f"sem erros de JavaScript ({ea})")
    a.context.close()

    print("Cliente: pedido pelo link")
    cons, d2 = consulta()
    v, ev = contexto(nav)
    v.goto(BASE + f"#/horarios?{cons}"); v.wait_for_selector(".folha"); v.wait_for_timeout(2500)
    ok("Posso preencher falando" in v.inner_text("#robo-balao"), "balão do cliente: 'Posso preencher falando'")
    v.click("#robo-botao"); v.wait_for_timeout(300)
    ok("Não precisa escolher técnico" in v.inner_text("#robo-janela"), "abertura do cliente: sem técnico")
    frase = f"quero agendar dia {d2.day:02d}/{d2.month:02d} às 14h, meu nome é Carlos Souza, whatsapp 81 98325 9341"
    r = falar_ao_robo(v, frase)
    ok("Nome: Carlos Souza" in r and "Horário: 14:00" in r and "WhatsApp: (81) 98325-9341" in r, f"dia, hora, nome e WhatsApp ({r[:140]!r})")
    ok("o aparelho" in r and "técnico" not in r.lower(), "pergunta o aparelho e nunca pergunta técnico")
    fechar(v)
    ok("Qual equipamento?" in v.inner_text("#conteudo"), "a tela vai para o primeiro passo que falta (equipamento)")
    v.click("#robo-botao"); v.wait_for_timeout(200)
    r = falar_ao_robo(v, "meu ar condicionado de 12 mil btus precisa de limpeza")
    ok("Aparelho: Ar condicionado · 12.000 BTUs" in r and "Serviço: Limpeza" in r, f"aparelho e serviço ({r[:140]!r})")
    ok("Falta: o endereço" in r, "falta só o endereço")
    r = falar_ao_robo(v, "dia 99")
    ok("Preenchi" not in r or "Dia" not in r, "dia inválido não preenche")
    r = falar_ao_robo(v, "moro na rua das flores número 12, bairro centro, cidade recife, estado PE")
    ok("Tudo certo" in r and "Enviar pedido" in r, f"endereço completa o pedido ({r[:120]!r})")
    fechar(v)
    corpo = v.inner_text("#conteudo")
    ok("Confirme seu pedido" in corpo and "Carlos Souza" in corpo and "Rua Das Flores" in corpo.replace("das Flores", "Das Flores") or "Rua das Flores" in corpo, "vai para a conferência com os dados")
    ok("Limpeza" in corpo and "Escolha o técnico" not in corpo, "conferência mostra o serviço e não pede técnico")
    ok(v.locator("[data-acao=enviar-pedido]").count() == 1, "nada foi enviado: só o botão 'Enviar pedido'")
    ok(not ev, f"sem erros de JavaScript ({ev})")
    v.context.close()

    print("Cliente: orçamento (sem dia e hora)")
    v2, ev2 = contexto(nav)
    v2.goto(BASE + f"#/horarios?{cons}"); v2.wait_for_selector(".folha"); v2.wait_for_timeout(2000)
    v2.click("#robo-botao"); v2.wait_for_timeout(300)
    r = falar_ao_robo(v2, "quero um orçamento")
    ok("orçamento" in r and "o dia" not in r, f"orçamento não pede dia ({r[:120]!r})")
    r = falar_ao_robo(v2, "Carlos Souza")
    ok("Nome: Carlos Souza" in r, "depois que o robô pede o nome, basta dizer o nome")
    ok(not ev2, f"sem erros de JavaScript ({ev2})")
    nav.close()

print("\n" + ("TUDO CERTO" if not falhas else f"{len(falhas)} ERRO(S)"))
sys.exit(1 if falhas else 0)
