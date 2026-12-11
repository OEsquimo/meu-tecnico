// =============================================================================
// CAMPOS DO PERFIL DE PRESTADOR — usados pelo próprio prestador (#/prestadores/perfil) e pelo dono, ao cadastrar um
// prestador sem login (#/dono/prestadores/novo). Um formulário só (Pacote 59).
// =============================================================================

import { html, lerCampos } from '../nucleo/ui.js';
import { campoTexto, campoTextoLongo, campoPilulas, interruptor, aviso } from '../nucleo/componentes.js';
import { MAXIMO_NOME, MAXIMO_ATENDE, MAXIMO_SOBRE, AREAS_DE_ATUACAO, areasDoPrestador } from '../dominio/prestadores.js';
import { formatarTelefone, mascararTelefoneDigitando, normalizarWhatsappBR, somenteDigitos } from '../dominio/telefone.js';
import { avancarEntreCampos } from '../nucleo/ui.js';

/** Campos do perfil. `mostrarAtivo`: só o próprio prestador liga/pausa (o dono usa "Pausar" na página do prestador). */
export function camposDoPerfil({ perfil, nomePadrao = '', opcoesDeServico, mostrarAtivo = false, rotuloNome = 'Nome na rede', ajudaWhatsapp = 'É por ele que o dono do aplicativo fala com você.' }) {
  const marcados = perfil?.servicos || [];
  const todos = perfil?.todosServicos === true;
  return html`
    ${campoTexto({ nome: 'nome', rotulo: rotuloNome, valor: perfil?.nome ?? nomePadrao, maximo: MAXIMO_NOME, autocompletar: 'off' })}
    ${campoTexto({ nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'tel', modo: 'tel', valor: perfil?.whatsapp ? formatarTelefone(perfil.whatsapp) : '', placeholder: '(11) 91234-5678', ajuda: ajudaWhatsapp })}
    ${interruptor({ nome: 'todosServicos', titulo: 'Faz todos os serviços', descricao: 'Inclui os que não estão na lista.', marcado: todos })}
    <div data-bloco-servicos ${todos ? 'hidden' : ''}>
      ${opcoesDeServico.length > 0
        ? campoPilulas({ nome: 'servicos', rotulo: 'Serviços que faz', multiplo: true, valor: marcados, opcoes: opcoesDeServico.map((n) => ({ valor: n, rotulo: n })) })
        : html`${aviso({ tom: 'amarelo', titulo: 'Nenhum tipo de serviço cadastrado', texto: 'Cadastre em Administrativa → Tipos de serviço ou marque "Faz todos os serviços".' })}<div data-campo="servicos"></div>`}
    </div>
    ${campoPilulas({ nome: 'areas', rotulo: 'Área de atuação', multiplo: true, valor: areasDoPrestador(perfil), opcoes: Object.entries(AREAS_DE_ATUACAO).map(([valor, rotulo]) => ({ valor, rotulo })) })}
    ${campoTexto({ nome: 'atende', rotulo: 'Cidade e bairros atendidos', valor: perfil?.atende ?? '', maximo: MAXIMO_ATENDE, placeholder: 'Campinas — Centro, Taquaral', autocompletar: 'off' })}
    ${campoTextoLongo({ nome: 'sobre', rotulo: 'Sobre', opcional: true, valor: perfil?.sobre ?? '', maximo: MAXIMO_SOBRE, placeholder: 'Ex.: 12 anos de experiência com split e cassete.', linhas: 3 })}
    ${mostrarAtivo ? campoPilulas({ nome: 'ativo', rotulo: 'Receber indicações', valor: perfil?.ativo === false ? 'pausado' : 'ligado', opcoes: [{ valor: 'ligado', rotulo: 'Ligado' }, { valor: 'pausado', rotulo: 'Pausado' }] }) : ''}`;
}

/** Máscara do WhatsApp, avanço entre campos e o "Faz todos os serviços" escondendo a lista. */
export function ligarCamposDoPerfil(form) {
  avancarEntreCampos(form, { automatico: { whatsapp: (v) => somenteDigitos(v).length === 11 && Boolean(normalizarWhatsappBR(v)) }, validos: { whatsapp: (v) => Boolean(normalizarWhatsappBR(v)) } });
  form.elements.whatsapp.addEventListener('input', (e) => { e.target.value = mascararTelefoneDigitando(e.target.value); });
  const bloco = form.querySelector('[data-bloco-servicos]');
  form.elements.todosServicos.addEventListener('change', (e) => { bloco.hidden = e.target.checked; });
}

/** Lê o formulário no formato de validarPerfil. */
export function lerPerfilDoFormulario(form) {
  const campos = lerCampos(form);
  return {
    ...campos,
    servicos: [...form.querySelectorAll('input[name=servicos]:checked')].map((i) => i.value),
    areas: [...form.querySelectorAll('input[name=areas]:checked')].map((i) => i.value),
    todosServicos: form.elements.todosServicos.checked,
  };
}
