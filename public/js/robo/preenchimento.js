// =============================================================================
// PREENCHIMENTO — o robô preenche o formulário que está na tela (Pacote 105)
// =============================================================================
// Cada tela com formulário se REGISTRA aqui ao abrir (registrarPreenchedor) e se remove ao sair. O robô só chama
// `aplicar(frase)`: a tela interpreta a frase com interpretar.js, preenche o que tem certeza, deixa em branco o que
// está em dúvida e responde { preenchidos, faltando, avisos }. NADA é salvo: quem confirma é a pessoa, tocando no botão da tela.
// =============================================================================

let atual = null;
let aoRegistrar = null;

/** O robô pede para ser avisado quando uma tela passa a aceitar preenchimento (para preencher sozinho ao abrir). */
export function avisarQuandoRegistrar(fn) { aoRegistrar = fn; }

/** Registra o preenchedor da tela aberta. Devolve a função que remove (use no cleanup da tela). */
export function registrarPreenchedor(preenchedor) {
  atual = preenchedor;
  if (aoRegistrar) setTimeout(() => { if (atual === preenchedor) aoRegistrar(preenchedor); }, 0);
  return () => { if (atual === preenchedor) atual = null; };
}

export function preenchedorAtual() { return atual; }

/** Mensagem do robô com o resultado: o que foi preenchido, o que falta e avisos. */
export function mensagemDoPreenchimento(res, { nomeDoBotao = 'o botão da tela' } = {}) {
  const linhas = [];
  res.preenchidos.forEach((t) => linhas.push(`✔ ${t}`));
  const m = { de: 'bot', texto: res.preenchidos.length ? 'Preenchi para você:' : 'Não consegui preencher nada com segurança.', linhas };
  const notas = [...(res.avisos || [])];
  if (res.faltando.length) notas.push(`Falta: ${res.faltando.join(', ')}. Pode falar ou digitar o que falta.`);
  else if (res.preenchidos.length) notas.push(`Tudo certo por aqui. Confira a tela e toque em ${nomeDoBotao}. Nada foi salvo ainda.`);
  if (res.faltando.length && res.preenchidos.length) notas.push('Nada foi salvo ainda.');
  if (notas.length) m.nota = notas.join(' ');
  return m;
}
