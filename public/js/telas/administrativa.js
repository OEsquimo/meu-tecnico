// =============================================================================
// TELA: Administrativa (menu de linhas do administrador)
// =============================================================================
// Reúne tudo que não é o dia a dia: equipe, tipos de serviço, configurações,
// plano, backup, conta e documentos legais. Só texto curto e linhas grandes.
// =============================================================================

import { html, mostrar } from '../nucleo/ui.js';
import { cabecalho, itemLista } from '../nucleo/componentes.js';
import { resumoDoPlano } from '../nucleo/sessao.js';
import { rotuloSituacao } from '../dominio/planos.js';
import { seta } from './_auxiliar-admin.js';
import { ehDonoDoApp } from '../nucleo/permissoes.js';

export default async function montar({ raiz, sessao }) {
  const resumo = resumoDoPlano();
  const textoPlano = resumo ? `${resumo.plano.nome} · ${rotuloSituacao(resumo.situacao)}` : '';

  // Cada linha: título, explicação curta e para onde vai.
  const linhas = [
    { titulo: 'Equipe', sub: 'Funcionários e convites', href: '#/equipe' },
    { titulo: 'Desempenho', sub: 'Tempo, atrasos e deslocamento da equipe', href: '#/desempenho' },
    { titulo: 'Tipos de serviço', sub: 'Limpeza, instalação, retorno...', href: '#/tipos-servico' },
    { titulo: 'Serviços por equipamento', sub: 'O que o cliente escolhe no formulário', href: '#/servicos-equipamento' },
    { titulo: 'Horário de funcionamento', sub: 'Dias, horários, almoço e limite de horas', href: '#/expediente' },
    { titulo: 'Configurações', sub: 'Empresa, aviso de retorno e mensagem', href: '#/configuracoes' },
    { titulo: 'Meu plano', sub: textoPlano || 'Plano, limite e pagamento', href: '#/plano' },
    { titulo: 'Backup', sub: 'Salvar ou restaurar seus dados', href: '#/backup' },
    // Pacote 53: quem é administrador E dono do aplicativo (mesma conta) chega ao painel do dono por aqui.
    ...(ehDonoDoApp(sessao) ? [{ titulo: 'Painel do dono', sub: 'Planos, contas, pedidos e prestadores', href: '#/dono' }] : []),
    { titulo: 'Minha conta', sub: 'Login, senha e exclusão da conta', href: '#/conta' },
  ];

  mostrar(raiz, html`
    ${cabecalho({ titulo: 'Administrativa', subtitulo: sessao.empresa?.nome || '', voltarPara: '#/' })}
    <div class="lista pilha pilha--pequena">
      ${linhas.map((l) => itemLista({ href: l.href, titulo: l.titulo, sub: l.sub, direita: seta }))}
    </div>`);
}
