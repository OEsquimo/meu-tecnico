// =============================================================================
// CAMPOS DO PERFIL DE PRESTADOR — usados pelo próprio prestador (#/prestadores/perfil) e pelo dono, ao cadastrar um
// prestador sem login (#/dono/prestadores/novo). Um formulário só (Pacotes 59 e 60).
// =============================================================================
// Serviços: os 3 fixos da rede + "Todos os serviços de ar condicionado" (um exclui os outros). Área de atuação:
// residencial, comercial, industrial. Nada vem marcado num cadastro novo: quem cadastra escolhe.
// "Outros serviços" (Pacote 61): bloco recolhido (geladeira, chopeira e um campo para digitar outros).
// =============================================================================

import { html, lerCampos, avancarEntreCampos } from '../nucleo/ui.js';
import { campoTexto, campoTextoLongo, campoPilulas } from '../nucleo/componentes.js';
import { MAXIMO_NOME, MAXIMO_ATENDE, MAXIMO_SOBRE, AREAS_DE_ATUACAO, SERVICOS_FIXOS, ROTULO_TODOS_OS_SERVICOS, OUTROS_SERVICOS_FIXOS, areasDoPrestador } from '../dominio/prestadores.js';
import { formatarTelefone, mascararTelefoneDigitando, normalizarWhatsappBR, somenteDigitos } from '../dominio/telefone.js';

/** Campos do perfil. `mostrarAtivo`: só o próprio prestador liga/pausa (o dono usa "Pausar" na página do prestador). */
export function camposDoPerfil({ perfil, nomePadrao = '', mostrarAtivo = false, rotuloNome = 'Nome na rede', ajudaWhatsapp = 'É por ele que o dono do aplicativo fala com você.' }) {
  const servicosMarcados = perfil?.todosServicos === true ? [ROTULO_TODOS_OS_SERVICOS] : (perfil?.servicos || []);
  const outros = perfil?.outros || [];
  const digitados = outros.filter((o) => !OUTROS_SERVICOS_FIXOS.includes(o));
  return html`
    ${campoTexto({ nome: 'nome', rotulo: rotuloNome, valor: perfil?.nome ?? nomePadrao, maximo: MAXIMO_NOME, autocompletar: 'off' })}
    ${campoTexto({ nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'tel', modo: 'tel', valor: perfil?.whatsapp ? formatarTelefone(perfil.whatsapp) : '', placeholder: '(11) 91234-5678', ajuda: ajudaWhatsapp })}
    ${campoPilulas({ nome: 'servicos', rotulo: 'Serviços que faz', multiplo: true, valor: servicosMarcados, opcoes: [...SERVICOS_FIXOS, ROTULO_TODOS_OS_SERVICOS].map((n) => ({ valor: n, rotulo: n })) })}
    <details class="detalhes" data-bloco-outros ${outros.length > 0 ? html`open` : ''}>
      <summary data-resumo-outros>${outros.length > 0 ? `Outros serviços (${outros.length})` : 'Outros serviços'}</summary>
      ${campoPilulas({ nome: 'outros', rotulo: 'Equipamentos', multiplo: true, valor: outros.filter((o) => OUTROS_SERVICOS_FIXOS.includes(o)), opcoes: OUTROS_SERVICOS_FIXOS.map((n) => ({ valor: n, rotulo: n })) })}
      ${campoTexto({ nome: 'outroTexto', rotulo: 'Outro (digitar)', opcional: true, valor: digitados.join(', '), maximo: 120, placeholder: 'Ex.: bebedouro, máquina de gelo', ajuda: 'Separe por vírgula.', autocompletar: 'off' })}
    </details>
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
  // o título do bloco "Outros serviços" mostra quantos itens estão marcados, mesmo recolhido
  const atualizarResumo = () => {
    const n = form.querySelectorAll('input[name=outros]:checked').length + (form.elements.outroTexto?.value.split(/[,;]/).filter((x) => x.trim()).length || 0);
    form.querySelector('[data-resumo-outros]').textContent = n > 0 ? `Outros serviços (${n})` : 'Outros serviços';
  };
  form.querySelectorAll('input[name=outros]').forEach((m) => m.addEventListener('change', atualizarResumo));
  form.elements.outroTexto?.addEventListener('input', atualizarResumo);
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
    outros: [...form.querySelectorAll('input[name=outros]:checked')].map((i) => i.value),
  };
}
