// =============================================================================
// CAMPOS DO PERFIL DE PRESTADOR — usados pelo próprio prestador (#/prestadores/perfil) e pelo dono, ao cadastrar um
// prestador sem login (#/dono/prestadores/novo). Um formulário só (Pacotes 59 e 60).
// =============================================================================
// Serviços: os 3 fixos de ar condicionado (marcar os três = faz todos). Área de atuação: residencial, comercial,
// industrial. Nada vem marcado num cadastro novo: quem cadastra escolhe.
// Local de atuação (Pacote 64): estado, cidade e raio no mapa, no lugar do texto livre "cidade e bairros".
// "Outros serviços" (Pacotes 61 e 62): bloco recolhido, um botão por equipamento (geladeira, freezer, chopeira, câmara
// fria, balcão) e um campo para digitar outros.
// =============================================================================

import { html, lerCampos, avancarEntreCampos } from '../nucleo/ui.js';
import { campoTexto, campoTextoLongo, campoPilulas } from '../nucleo/componentes.js';
import { camposDeLocal, ligarLocal, lerLocalDoFormulario } from './_local-mapa.js';
import { MAXIMO_NOME, MAXIMO_SOBRE, AREAS_DE_ATUACAO, SERVICOS_FIXOS, OUTROS_EQUIPAMENTOS, areasDoPrestador } from '../dominio/prestadores.js';
import { formatarTelefone, mascararTelefoneDigitando, normalizarWhatsappBR, somenteDigitos } from '../dominio/telefone.js';

/** Campos do perfil. `mostrarAtivo`: só o próprio prestador liga/pausa (o dono usa "Pausar" na página do prestador). */
export function camposDoPerfil({ perfil, nomePadrao = '', mostrarAtivo = false, rotuloNome = 'Nome na rede', ajudaWhatsapp = 'É por ele que o dono do aplicativo fala com você.' }) {
  const outros = perfil?.outros || [];
  const digitados = outros.filter((o) => !OUTROS_EQUIPAMENTOS.includes(o));
  return html`
    ${campoTexto({ nome: 'nome', rotulo: rotuloNome, valor: perfil?.nome ?? nomePadrao, maximo: MAXIMO_NOME, autocompletar: 'off' })}
    ${campoTexto({ nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'tel', modo: 'tel', valor: perfil?.whatsapp ? formatarTelefone(perfil.whatsapp) : '', placeholder: '(11) 91234-5678', ajuda: ajudaWhatsapp })}
    ${campoPilulas({ nome: 'servicos', rotulo: 'Serviços que faz', multiplo: true, valor: perfil?.servicos || [], opcoes: SERVICOS_FIXOS.map((n) => ({ valor: n, rotulo: n })) })}
    <details class="detalhes" data-bloco-outros ${outros.length > 0 ? html`open` : ''}>
      <summary data-resumo-outros>${outros.length > 0 ? `Outros serviços (${outros.length})` : 'Outros serviços'}</summary>
      ${campoPilulas({ nome: 'outros', rotulo: 'Equipamentos', multiplo: true, valor: outros.filter((o) => OUTROS_EQUIPAMENTOS.includes(o)), opcoes: OUTROS_EQUIPAMENTOS.map((n) => ({ valor: n, rotulo: n })) })}
      ${campoTexto({ nome: 'outroTexto', rotulo: 'Outro (digitar)', opcional: true, valor: digitados.join(', '), maximo: 120, placeholder: 'Ex.: bebedouro, máquina de gelo', ajuda: 'Separe por vírgula.', autocompletar: 'off' })}
    </details>
    ${campoPilulas({ nome: 'areas', rotulo: 'Área de atuação', multiplo: true, valor: perfil ? areasDoPrestador(perfil) : [], opcoes: Object.entries(AREAS_DE_ATUACAO).map(([valor, rotulo]) => ({ valor, rotulo })) })}
    ${camposDeLocal({ valor: perfil || {}, comRaio: true, rotuloCidade: 'Cidade onde atende' })}
    ${campoTextoLongo({ nome: 'sobre', rotulo: 'Sobre', opcional: true, valor: perfil?.sobre ?? '', maximo: MAXIMO_SOBRE, placeholder: 'Ex.: 12 anos de experiência com split e cassete.', linhas: 3 })}
    ${mostrarAtivo ? campoPilulas({ nome: 'ativo', rotulo: 'Receber indicações', valor: perfil?.ativo === false ? 'pausado' : 'ligado', opcoes: [{ valor: 'ligado', rotulo: 'Ligado' }, { valor: 'pausado', rotulo: 'Pausado' }] }) : ''}`;
}

/** Máscara do WhatsApp, avanço entre campos e o título do bloco "Outros serviços". */
export function ligarCamposDoPerfil(form) {
  avancarEntreCampos(form, { automatico: { whatsapp: (v) => somenteDigitos(v).length === 11 && Boolean(normalizarWhatsappBR(v)) }, validos: { whatsapp: (v) => Boolean(normalizarWhatsappBR(v)) } });
  form.elements.whatsapp.addEventListener('input', (e) => { e.target.value = mascararTelefoneDigitando(e.target.value); });
  // o título do bloco "Outros serviços" mostra quantos itens estão marcados, mesmo recolhido
  const atualizarResumo = () => {
    const n = form.querySelectorAll('input[name=outros]:checked').length + (form.elements.outroTexto?.value.split(/[,;]/).filter((x) => x.trim()).length || 0);
    form.querySelector('[data-resumo-outros]').textContent = n > 0 ? `Outros serviços (${n})` : 'Outros serviços';
  };
  form.querySelectorAll('input[name=outros]').forEach((m) => m.addEventListener('change', atualizarResumo));
  form.elements.outroTexto?.addEventListener('input', atualizarResumo);
  // estado, cidade e raio no mapa (Pacote 64)
  ligarLocal(form, { comRaio: true });
}

/** Lê o formulário no formato de validarPerfil. */
export function lerPerfilDoFormulario(form) {
  const campos = lerCampos(form);
  return {
    ...campos,
    ...lerLocalDoFormulario(form),
    servicos: [...form.querySelectorAll('input[name=servicos]:checked')].map((i) => i.value),
    areas: [...form.querySelectorAll('input[name=areas]:checked')].map((i) => i.value),
    outros: [...form.querySelectorAll('input[name=outros]:checked')].map((i) => i.value),
  };
}
