"""Ajuda dos testes (Pacote 64): escolhe Estado e Cidade nas listas, no lugar dos campos de texto antigos."""
ESTADOS = {"Campinas": "São Paulo (SP)", "Sorocaba": "São Paulo (SP)", "Recife": "Pernambuco (PE)", "Olinda": "Pernambuco (PE)"}


def _escolher(pag, campo, texto):
    pag.click("#campo-" + campo); pag.wait_for_selector("dialog[open] [data-busca]")
    pag.fill("dialog[open] [data-busca]", texto); pag.wait_for_timeout(150)
    pag.locator("dialog[open] .lista-opcoes__item[data-valor='%s']" % texto).first.click(); pag.wait_for_timeout(250)


def escolher_local(pag, cidade, estado=None):
    """Escolhe o estado e depois a cidade (os dois são listas com busca)."""
    _escolher(pag, "estado", estado or ESTADOS[cidade])
    _escolher(pag, "cidade", cidade)


# ---------------------------------------------------------------------------
# Pacote 71: as ações de cada serviço (Editar, Cancelar, Excluir, Reagendar) ficam no menu ⋮ do cartão.
# Os testes continuam usando o nome da ação antiga; o ajudante abre o menu certo e escolhe a opção.
# ---------------------------------------------------------------------------
ACAO_DO_MENU = {
    "cancelar-servico": ("agendado", "Cancelar serviço"),
    "excluir-servico": ("agendado", "Excluir"),
    "editar-adicionado": ("agendado", "Editar"),
    "excluir-adicionado": ("agendado", "Excluir"),
    "editar-agendado": ("agendado", "Mudar serviço"),
    "reagendar-agendado": ("agendado", "Reagendar"),
    "excluir-concluido": ("concluido", "Excluir"),
    "editar-menu": ("concluido", "Editar"),
    "excluir-cancelado": ("cancelado", "Excluir"),
    "reagendar-cancelado": ("cancelado", "Reagendar"),
}


def _botoes_do_menu(pag, situacao):
    return pag.locator("[data-acao=menu-linha][data-situacao=%s]" % situacao)


def _pg(x):
    """Aceita a página ou um trecho dela (locator) e devolve a página."""
    return getattr(x, "page", x)


def _abrir(pag, botao):
    botao.click(); _pg(pag).wait_for_selector("dialog[open] .janela__opcao")


def _fechar(pag):
    p = _pg(pag); p.keyboard.press("Escape"); p.wait_for_selector("dialog[open]", state="detached")


def opcoes_do_menu(pag, botao):
    """Abre o menu ⋮ do botão, devolve os textos das opções (sem 'Fechar') e fecha."""
    _abrir(pag, botao)
    textos = [t.strip().split("\n")[0].strip() for t in _pg(pag).locator("dialog[open] .janela__opcao").all_inner_texts()]
    _fechar(pag)
    return textos


def contar_menus(pag, situacao):
    """Quantos cartões de serviço têm menu ⋮ nessa situação (agendado, concluido ou cancelado)."""
    return _botoes_do_menu(pag, situacao).count()


def contar_acao(pag, acao):
    """Em quantos cartões o menu ⋮ oferece essa ação (nome da ação antiga)."""
    situacao, rotulo = ACAO_DO_MENU[acao]
    botoes = _botoes_do_menu(pag, situacao)
    return sum(1 for i in range(botoes.count()) if rotulo in opcoes_do_menu(pag, botoes.nth(i)))


def clicar_acao(pag, acao, indice=0):
    """Abre o menu ⋮ do (indice+1)-ésimo cartão que oferece a ação e escolhe a opção."""
    situacao, rotulo = ACAO_DO_MENU[acao]
    botoes = _botoes_do_menu(pag, situacao)
    visto = 0
    for i in range(botoes.count()):
        if rotulo in opcoes_do_menu(pag, botoes.nth(i)):
            if visto == indice:
                if acao == "editar-agendado":
                    # Pacote 100: o Editar do menu abre direto a lista de serviços; estes testes cobrem a tela
                    # "Editar serviço" (que continua existindo), então vão a ela pelo mesmo endereço.
                    sid = botoes.nth(i).get_attribute("data-id")
                    _pg(pag).evaluate("location.hash = '#/servico/%s/editar?so=%s'" % (sid, sid))
                    return
                _abrir(pag, botoes.nth(i))
                _pg(pag).locator("dialog[open] .janela__opcao", has_text=rotulo).first.click()
                return
            visto += 1
    raise AssertionError("nenhum menu ⋮ oferece '%s' (%s)" % (rotulo, acao))


def abrir_menu_do_aparelho(pag, indice=0):
    """Abre o menu ⋮ do aparelho e devolve os textos das opções (o menu fica aberto)."""
    _abrir(pag, pag.locator("[data-acao=menu-aparelho]").nth(indice))
    return [t.strip().split("\n")[0].strip() for t in _pg(pag).locator("dialog[open] .janela__opcao").all_inner_texts()]


def clicar_menu_do_aparelho(pag, rotulo, indice=0):
    """Abre o menu ⋮ do aparelho e escolhe a opção pelo texto."""
    abrir_menu_do_aparelho(pag, indice)
    _pg(pag).locator("dialog[open] .janela__opcao", has_text=rotulo).first.click()


def clicar_menu_servico(pag, rotulo, indice=0):
    """Tela de agendar/editar (Pacote 72): abre o menu ⋮ do (indice+1)-ésimo serviço e escolhe a opção pelo texto."""
    _abrir(pag, pag.locator("[data-acao=menu-servico]").nth(indice))
    _pg(pag).locator("dialog[open] .janela__opcao", has_text=rotulo).first.click()


def opcoes_menu_servico(pag, indice=0):
    """Textos das opções do menu ⋮ do serviço (agendar/editar); o menu é fechado em seguida."""
    return opcoes_do_menu(pag, pag.locator("[data-acao=menu-servico]").nth(indice))


def cliente_agendar(pag):
    """Pacote 90: o formulário do cliente começa em "O que você precisa?". Escolhe "Quero agendar um serviço" (se a pergunta aparece)."""
    pag.wait_for_selector("[data-acao=finalidade], #area-aparelhos")
    if pag.locator("[data-acao=finalidade][data-valor=agendar]").count():
        pag.click("[data-acao=finalidade][data-valor=agendar]"); pag.wait_for_selector("#area-aparelhos"); pag.wait_for_timeout(200)


def cliente_marcar(pag, equipamento="Ar condicionado", servicos=("Limpeza",), indice=0, btus="", outros="", equip_outro="", dificuldade=""):
    """Página do cliente (Pacote 78, em passos): preenche o aparelho `indice` — passo 1 (equipamento e, no ar condicionado, BTUs)
    e passo 2 (serviços e dificuldade) — e PARA no passo de serviços ("Continuar" e "+ Outro aparelho" ficam por conta do teste)."""
    if indice == 0:
        cliente_agendar(pag)
    pag.locator(f'input[name="equipamento-{indice}"][value="{equipamento}"]').click(); pag.wait_for_timeout(250)  # click (não check): fora o ar, a tela já avança
    if equipamento == "Outro":
        pag.fill(f'input[name="equipamentoOutro-{indice}"]', equip_outro)
    if btus:
        pag.locator(f'input[name="btus-{indice}"][value="{btus}"]').check(); pag.wait_for_timeout(150)
    if equipamento == "Ar condicionado" or equipamento == "Outro":
        pag.click("[data-acao=passo-avancar]"); pag.wait_for_timeout(250)  # fora o ar condicionado, tocar no equipamento já avança
    for nome in servicos:
        pag.locator(f'input[name="servico-{indice}"][value="{nome}"]').check(); pag.wait_for_timeout(150)
    if "Outros" in servicos:
        pag.fill(f'input[name="outros-{indice}"]', outros)
    if dificuldade:
        pag.locator(f'input[name="dificuldade-{indice}"][value="{dificuldade}"]').check(); pag.wait_for_timeout(150)


def cliente_seguir(pag):
    """Passo de serviços → "Continuar" (próximo passo: dia e horário, ou seus dados no formulário do dono)."""
    pag.click("[data-acao=passo-avancar]"); pag.wait_for_timeout(300)


def cliente_quando(pag):
    """Passo "Dia e horário": primeiro dia livre e primeiro horário; devolve (iso, hora). Depois toca em "Próximo"."""
    dia = pag.locator("[data-acao=dia]:not([disabled])").first
    iso = dia.get_attribute("data-iso"); dia.click(); pag.wait_for_timeout(300)
    pag.locator("[data-acao=hora]").first.click(); pag.wait_for_timeout(300)
    hora = pag.locator("[data-acao=hora].horario-botao--escolhido").inner_text().strip()
    pag.click("[data-acao=passo-avancar]"); pag.wait_for_timeout(300)
    return iso, hora


def cliente_enviar(pag, autorizar=True):
    """Página do cliente (Pacote 78): "Próximo" em "Seus dados" → "Confirme seu pedido" → marca a autorização → "Enviar pedido"
    → "Quase lá!" (onde está o botão #enviar-pedido do WhatsApp)."""
    pag.click("#form-pedido [type=submit]"); pag.wait_for_selector("#autorizo", timeout=8000)
    if autorizar:
        pag.check("#autorizo"); pag.click("#botao-enviar-pedido"); pag.wait_for_selector("#enviar-pedido", timeout=8000)
    pag.wait_for_timeout(300)
