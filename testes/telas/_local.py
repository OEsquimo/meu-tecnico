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
