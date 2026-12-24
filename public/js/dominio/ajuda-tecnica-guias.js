// =============================================================================
// AJUDA TÉCNICO — GUIAS GERAIS DE BANCADA
// =============================================================================
// Cada teste tem 4 blocos: o que testar · instrumento e escala · resultado esperado · o que significa.
// Selos: 'confirmado' (escrito em manual — a fonte vai junto), 'aproximado' (manual de outra linha
// ou fonte que não é do fabricante), 'ilustrativo' (procedimento geral, sem valor de modelo).
// Valores de modelo ficam em ajuda-tecnica-dados.js; aqui só o método.
// =============================================================================

const SEGURANCA = 'Antes de tocar em qualquer fio: desligue o disjuntor e espere. Descarregue os capacitores e confira com o multímetro que não há tensão (os manuais pedem isso antes do teste do IPM). Em motor e compressor inverter existe tensão alta no circuito mesmo com o ventilador parado.';

export const GUIAS = [
  {
    id: 'compressor',
    titulo: 'Compressor',
    sub: 'Enrolamentos e isolamento: convencional e inverter.',
    aviso: SEGURANCA,
    testes: [
      {
        titulo: 'Inverter (3 fios: U, V, W)', selo: 'confirmado',
        fonte: 'Carrier, manual de serviço DLCSRB, pág. 40 (PDF)',
        testar: 'Resistência entre U-V, V-W e U-W, com o compressor desconectado da placa.',
        instrumento: 'Multímetro na menor escala de ohms (Ω). Medida de valor baixo: encoste bem as pontas.',
        esperado: 'Os três valores iguais entre si. O valor em si depende do modelo do compressor (exemplos do manual Carrier, tabela 14: 0,75 a 2,13 Ω; Fujitsu ASUG09/12LMAS: 1,975 Ω ±7 % a 25 °C).',
        significa: 'Valores diferentes entre si indicam enrolamento com problema. Valor igual mas fora do manual do modelo: compare com a tabela do modelo antes de concluir.',
      },
      {
        titulo: 'Isolamento (fio × carcaça/tubo)', selo: 'confirmado',
        fonte: 'LG, manual de serviço Multi Inverter L2L30A18180000, pág. 62 (PDF)',
        testar: 'Isolamento entre cada terminal (U, V, W) e o tubo/carcaça do compressor.',
        instrumento: 'Megôhmetro (500 V) quando o manual pedir. Com multímetro, escala mais alta de ohms.',
        esperado: 'Acima de 2 MΩ (valor do manual LG; outros fabricantes podem pedir mais).',
        significa: 'Valor baixo indica fuga para a carcaça. Não ligue o aparelho com isolamento ruim.',
      },
      {
        titulo: 'Convencional monofásico (C, S, R)', selo: 'ilustrativo',
        testar: 'Resistência C-S, C-R e R-S.',
        instrumento: 'Multímetro em ohms, escala baixa.',
        esperado: 'A maior medida (R-S) é aproximadamente a soma das outras duas (C-S + C-R). Compare com a plaqueta ou o manual do compressor.',
        significa: 'Qualquer par aberto (infinito) ou em curto (0 Ω) aponta enrolamento com defeito. Procedimento geral; não é valor de modelo.',
      },
    ],
  },
  {
    id: 'bldc',
    titulo: 'Motor do ventilador BLDC (DC)',
    sub: 'Existem 3 tipos de ligação. Primeiro descubra qual é o seu.',
    aviso: SEGURANCA,
    escolha: [
      { id: 'a', titulo: '5 fios, controle embutido', texto: 'Conector com Vm, GND, Vcc, Vsp e FG. A eletrônica fica dentro do motor.' },
      { id: 'b', titulo: '3 fios (U, V, W)', texto: 'Só os três fios de potência, sem eletrônica no motor. Parece o compressor inverter, em menor.' },
      { id: 'c', titulo: '3 fios de potência + 5 fios dos sensores Hall', texto: 'Dois conectores: um com U, V, W e outro com Hu, Hv, Hw, Vcc e GND.' },
    ],
    testes: [
      {
        tipo: 'a', titulo: 'Tipo 5 fios: tensões no conector', selo: 'aproximado',
        fonte: 'Fujitsu ASUG09/12LMAS (pinos, curto Vm–GND); TCL XA81I pág. 41 (Vm 310 V, Vcc 15 V); manual multisplit de loja, editor desconhecido (faixas)',
        testar: 'Com o ventilador ligado ao conector, as tensões Vm, Vcc e Vsp contra GND, e o pulso FG.',
        instrumento: 'Multímetro em DC. Vm é tensão alta: use a escala de 500 V DC ou mais e ponta isolada.',
        esperado: 'Vm: fica na casa das centenas de volts (o manual TCL cita 310 V; o manual multisplit cita de 140 a 380 V conforme o modelo). Vcc: cerca de 15 V (TCL; multisplit 13,5 a 17,5 V). Vsp: de 0 a cerca de 6,5 V (sobe com a velocidade pedida). FG: pulsos quando o motor gira.',
        significa: 'Sem Vm: problema na placa ou no cabo. Vm e Vcc bons, Vsp pedindo velocidade e o motor parado: motor com defeito. Fujitsu: Vm–GND em curto (abaixo de 300 kΩ) manda trocar motor e placa. As cores dos fios mudam de marca para marca; use o desenho do manual do modelo.',
        desenho: 'cinco',
      },
      {
        tipo: 'b', titulo: 'Tipo 3 fios: resistência entre as fases', selo: 'confirmado',
        fonte: 'Carrier, manual de serviço DLCSRB, pág. 32 (PDF)',
        testar: 'Com o conector UVW solto da placa, resistência U-V, U-W e V-W.',
        instrumento: 'Multímetro em ohms, escala mais baixa.',
        esperado: 'Os três valores iguais entre si.',
        significa: 'Valores diferentes: motor com defeito (segundo o manual Carrier). Iguais: o motor provavelmente está bom; siga para a placa.',
        desenho: 'tres',
      },
      {
        tipo: 'b', titulo: 'Tipo 3 fios: tensão na saída da placa', selo: 'confirmado',
        fonte: 'TCL XA81I, pág. 41',
        testar: 'Tensão entre U, V e W com o motor ligado à placa e funcionando.',
        instrumento: 'Multímetro em DC, escala de 200 V ou mais.',
        esperado: 'Normalmente de 20 a 200 V DC (manual TCL; é a tensão média, que varia com a velocidade).',
        significa: 'Sem tensão: placa. Com tensão e motor parado: motor (gire a hélice à mão antes: ela precisa girar solta).',
        desenho: 'tres',
      },
      {
        tipo: 'c', titulo: 'Tipo 3 + 5 fios: sensores Hall', selo: 'confirmado',
        fonte: 'Carrier, manual de serviço DLCSRB, pág. 32 (PDF)',
        testar: 'Com o aparelho em espera, tensão entre Vcc e GND no conector dos sensores (pinos 4 e 5). Depois, girando a hélice à mão, Hu, Hv e Hw contra GND.',
        instrumento: 'Multímetro em DC, escala de 20 V.',
        esperado: 'Vcc igual a 5 V. Ao girar a hélice, Hu, Hv e Hw (pinos 1-5, 2-5, 3-5) mostram variação de tensão positiva.',
        significa: 'Vcc diferente de 5 V: placa. Vcc certo e algum Hall sem variação: motor. As cores do manual Carrier (laranja Hu, cinza Hv, branco Hw, rosa Vcc, preto GND) valem para esse modelo.',
        desenho: 'cinco',
      },
    ],
  },
  {
    id: 'sensores',
    titulo: 'Sensores de temperatura (NTC)',
    sub: 'Como medir e comparar com a tabela da marca.',
    aviso: 'O valor do sensor muda de marca para marca (5, 10, 15, 20, 50 kΩ a 25 °C). Use a tabela da marca e do modelo, na tela "Consulta por marca".',
    testes: [
      {
        titulo: 'Medir o sensor', selo: 'confirmado',
        fonte: 'Daikin FTXB-B, pág. 89; TCL XA81I, pág. 70',
        testar: 'Resistência do sensor desconectado da placa, e a temperatura do ponto onde ele está.',
        instrumento: 'Multímetro em kΩ (escala de 200 kΩ). Termômetro de contato para saber a temperatura real.',
        esperado: 'O valor da tabela da marca para aquela temperatura (por exemplo: Daikin 10 kΩ a 25 °C no sensor interno; TCL 5 kΩ).',
        significa: 'Aberto (infinito) ou em curto (perto de 0 Ω): sensor ou cabo com defeito. Fora da tabela, mas sem estar aberto ou em curto: troque o sensor, que o manual manda trocar quando o valor não bate.',
      },
      {
        titulo: 'Conferir pela temperatura', selo: 'ilustrativo',
        testar: 'Compare com a temperatura ambiente medida.',
        instrumento: 'Multímetro e termômetro.',
        esperado: 'Quanto mais quente, menor a resistência (NTC). Na ambiente (perto de 25 °C) o valor fica perto do valor de 25 °C da tabela.',
        significa: 'Resistência subindo com o calor indica que não é NTC; confira o manual do modelo.',
      },
    ],
  },
];

export function acharGuia(id) { return GUIAS.find((g) => g.id === id) || null; }

/** Desenhos ilustrativos (não são de nenhum modelo). Texto SVG sem estilos embutidos (CSP). */
export const DESENHOS = {
  cinco: `<svg viewBox="0 0 260 120" role="img" aria-label="Conector de 5 pinos: Vm, GND, Vcc, Vsp, FG" class="ajuda__svg">
<rect x="10" y="30" width="240" height="60" rx="8" class="svg-corpo"/>
<g class="svg-texto" text-anchor="middle"><text x="40" y="22">1</text><text x="85" y="22">2</text><text x="130" y="22">3</text><text x="175" y="22">4</text><text x="220" y="22">5</text></g>
<g class="svg-pino"><circle cx="40" cy="60" r="9"/><circle cx="85" cy="60" r="9"/><circle cx="130" cy="60" r="9"/><circle cx="175" cy="60" r="9"/><circle cx="220" cy="60" r="9"/></g>
<g class="svg-texto" text-anchor="middle"><text x="40" y="112">Vm</text><text x="85" y="112">GND</text><text x="130" y="112">Vcc</text><text x="175" y="112">Vsp</text><text x="220" y="112">FG</text></g>
</svg>`,
  tres: `<svg viewBox="0 0 260 130" role="img" aria-label="Motor de 3 fios: medir U-V, U-W e V-W" class="ajuda__svg">
<circle cx="190" cy="65" r="42" class="svg-corpo"/><text x="190" y="71" text-anchor="middle" class="svg-texto">M</text>
<g class="svg-linha"><path d="M20 30 H148"/><path d="M20 65 H148"/><path d="M20 100 H148"/></g>
<g class="svg-texto"><text x="6" y="34">U</text><text x="6" y="69">V</text><text x="6" y="104">W</text></g>
<g class="svg-seta"><path d="M60 30 V65"/><path d="M90 30 V100"/><path d="M120 65 V100"/></g>
<g class="svg-texto" text-anchor="middle"><text x="48" y="52">U-V</text><text x="102" y="52">U-W</text><text x="132" y="86">V-W</text></g>
</svg>`,
};
