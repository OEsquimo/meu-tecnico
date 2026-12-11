// =============================================================================
// CAMPOS DO PERFIL DE PRESTADOR — usados pelo próprio prestador (#/prestadores/perfil) e pelo dono, ao cadastrar um
// prestador sem login (#/dono/prestadores/novo). Um formulário só (Pacotes 59 e 60).
// =============================================================================
// Serviços: os 3 fixos da rede + "Todos os serviços de ar condicionado" (um exclui os outros). Área de atuação:
// residencial, comercial, industrial. Nada vem marcado num cadastro novo: quem cadastra escolhe.
// =============================================================================

import { html, lerCampos, avancarEntreCampos } from '../nucleo/ui.js';
import { campoTexto, campoTextoLongo, campoPilulas } from '../nucleo/componentes.js';
import { MAXIMO_NOME, MAXIMO_ATENDE, MAXIMO_SOBRE, AREAS_DE_ATUACAO, SERVICOS_FIXOS, ROTULO_TODOS_OS_SERVICOS, areasDoPrestador } from '../dominio/prestadores.js';
import { formatarTelefone, mascararTelefoneDigitando, normalizarWhatsappBR, somenteDigitos } from '../dominio/telefone.js';

/** Campos do perfil. `mostrarAtivo`: só o próprio prestador liga/pausa (o dono usa "Pausar" na página do prestador). */
export function camposDoPerfil({ perfil, nomePadrao = '', mostrarAtivo = false, rotuloNome = 'Nome na rede', ajudaWhatsapp = 'É por ele que o dono do aplicativo fala com você.' }) {
  const servicosMarcados = perfil?.todosServicos === true ? [ROTULO_TODOS_OS_SERVICOS] : (perfil?.servicos || []);
  return html`
    ${campoTexto({ nome: 'nome', rotulo: rotuloNome, valor: perfil?.nome ?? nomePadrao, maximo: MAXIMO_NOME, autocompletar: 'off' })}
    ${campoTexto({ nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'tel', modo: 'tel', valor: perfil?.whatsapp ? formatarTelefone(perfil.whatsapp) : '', placeholder: '(11) 91234-5678', ajuda: ajudaWhatsapp })}
    ${campoPilulas({ nome: 'servicos', rotulo: 'Serviços que faz', multiplo: true, valor: servicosMarcados, opcoes: [...SERVICOS_FIXOS, ROTULO_TODOS_OS_SERVICOS].map((n) => ({ valor: n, rotulo: n })) })}
    ${campoPilulas({ nome: 'areas', rotulo: 'Área de atuação', multiplo: true, valor: perfil ? areasDoPrestador(perfil) : [], opcoes: Object.entries(AREAS_DE_ATUACAO).map(([valor, rotulo]) => ({ valor, rotulo })) })}
    ${campoTexto({ nome: 'atende', rotulo: 'Cidade e bairros atendidos', valor: perfil?.atende ?? '', maximo: MAXIMO_ATENDE, placeholder: 'Campinas — Centro, Taquaral', autocompletar: 'off' })}
    ${campoTextoLongo({ nome: 'sobre', rotulo: 'Sobre', opcional: true, valor: perfil?.sobre ?? '', maximo: MAXIMO_SOBRE, placeholder: 'Ex.: 12 anos de experiência com split e cassete.', linhas: 3 })}
    ${mostrarAtivo ? campoPilulas({ nome: 'ativo', rotulo: 'Receber indicações', valor: perfil?.ativo === false ? 'pausado' : 'ligado', opcoes: [{ valor: 'ligado', rotulo: 'Ligado' }, { valor: 'pausado', rotulo: 'Pausado' }] }) : ''}`;
}

/** Máscara do WhatsApp, avanço entre campos e a regra "Todos exclui os outros serviços". */
export function ligarCamposDoPerfil(form) {
  avancarEntreCampos(form, { automatico: { whatsapp: (v) => somenteDigitos(v).length === 11 && Boolean(normalizarWhatsappBR(v)) }, validos: { whatsapp: (v) => Boolean(normalizarWhatsappBR(v)) } });
  form.elements.whatsapp.addEventListener('input', (e) => { e.target.value = mascararTelefoneDigitando(e.target.value); });
  const marcas = [...form.querySelectorAll('input[name=servicos]')];
  marcas.forEach((m) => m.addEventListener('change', () => {
    if (!m.checked) return;
    // marcou "Todos": desmarca os 3; marcou um dos 3: desmarca "Todos"
    const todos = m.value === ROTULO_TODOS_OS_SERVICOS;
    marcas.forEach((o) => { if (o !== m && (todos || o.value === ROTULO_TODOS_OS_SERVICOS)) o.checked = false; });
  }));
}

/** Lê o formulário no formato de validarPerfil ("Todos" vira todosServicos e a lista de serviços fica vazia). */
export function lerPerfilDoFormulario(form) {
  const campos = lerCampos(form);
  const servicos = [...form.querySelectorAll('input[name=servicos]:checked')].map((i) => i.value);
  const todos = servicos.includes(ROTULO_TODOS_OS_SERVICOS);
  return {
    ...campos,
    servicos: todos ? [] : servicos,
    areas: [...form.querySelectorAll('input[name=areas]:checked')].map((i) => i.value),
    todosServicos: todos,
  };
}
