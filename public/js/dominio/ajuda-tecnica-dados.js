// =============================================================================
// AJUDA TÉCNICO — DADOS (somente o que foi lido nos manuais dos fabricantes)
// =============================================================================
// Regras desta base:
//   * não existe tabela "universal": cada dado pertence a marca → linha → modelo/manual;
//   * cada dado traz a FONTE (manual, modelo, página) e um selo:
//       'confirmado'  = está escrito no manual do fabricante, para o modelo/linha indicado;
//       'aproximado'  = vale para outra linha/modelo da mesma marca, ou veio de fonte que não é do fabricante;
//       'ilustrativo' = procedimento geral de bancada (não é valor de nenhum modelo);
//   * modelo que não está aqui → a tela diz "Informação técnica não confirmada para este modelo";
//   * o app orienta, não condena peça: confirme sempre no manual do modelo.
// Páginas: as do próprio manual (impressas) quando existem; "PDF" = página do arquivo PDF.
// Resistências em kΩ medidas com o sensor desconectado da placa.
// =============================================================================


const f = (manual, modelo, pagina) => ({ manual, modelo, pagina });
const c = (codigo, texto, fonte, selo = 'confirmado') => ({ codigo, texto, fonte, selo });

// ----- Fontes ----------------------------------------------------------------
const F = {
  lgMulti: f('LG — Manual de serviço Multi Inverter (©2017)', 'L2L30A18180000', 'pág. 42-43'),
  lgMultiSens: f('LG — Manual de serviço Multi Inverter (©2017)', 'L2L30A18180000', 'pág. 78 (PDF)'),
  lgOut: f('LG — Manual de serviço unidade externa', 'MFL67103714 (Multi V)', 'pág. 84 (PDF)'),
  daikinCod: f('Daikin — Manual de serviço', 'FTXB-B (DAMA-SM-23-004)', 'pág. 54'),
  daikinSens: f('Daikin — Manual de serviço', 'FTXB-B (DAMA-SM-23-004)', 'pág. 89'),
  daikinFan: f('Daikin — Manual de serviço', 'FTXB-B (DAMA-SM-23-004)', 'pág. 59 e 73'),
  tclCod: f('TCL — Manual de serviço', 'TAC-09/12/18CSD/XA81I', 'pág. 33'),
  tclSens: f('TCL — Manual de serviço', 'TAC-09/12/18CSD/XA81I', 'pág. 70-71'),
  tclFan: f('TCL — Manual de serviço', 'TAC-09/12/18CSD/XA81I', 'pág. 41'),
  greeCod: f('Gree — Manual do proprietário e técnico', 'GWC24QE-D3DNB8M', 'pág. 45'),
  greeSens: f('Gree — Manual do proprietário e técnico', 'GWC24QE-D3DNB8M', 'pág. 41-42'),
  philco: f('Philco — Manual do usuário Split Hi-Wall Inverter', 'M15 R32', 'pág. 13 (tabela "Erros no display")'),
  carrier: f('Carrier — Manual de serviço', 'unidades externas DLCSRB (06 a 36)', 'pág. 32 (PDF)'),
  carrierSens: f('Carrier — Manual de serviço', 'unidades externas DLCSRB (06 a 36)', 'pág. 80 (PDF)'),
  carrierComp: f('Carrier — Manual de serviço', 'unidades externas DLCSRB (06 a 36)', 'pág. 40 e 48 (PDF)'),
  fujitsu: f('Fujitsu — Manual de serviço', 'ASUG09/12LMAS (2020.03.25)', 'motor do ventilador e compressor'),
};

const GREE_15K = [[0, 49.02], [5, 38.15], [10, 29.9], [15, 23.6], [20, 18.75], [25, 15.0], [30, 12.07], [35, 9.779], [40, 7.967], [45, 6.529], [50, 5.379], [55, 4.456]];
const GREE_20K = [[0, 65.37], [5, 50.87], [10, 39.87], [15, 31.47], [20, 25.01], [25, 20.0], [30, 16.1], [35, 13.04], [40, 10.62], [45, 8.705], [50, 7.173], [55, 5.942]];
const GREE_50K = [[0, 161.0], [5, 125.1], [10, 98.0], [15, 77.35], [20, 61.48], [25, 49.19], [30, 39.61], [35, 32.09], [40, 26.15], [45, 21.43], [50, 17.65], [55, 14.62]];
const TCL_5K = [[0, 14.212], [5, 11.378], [10, 9.174], [15, 7.447], [20, 6.084], [25, 5.0], [30, 4.133], [35, 3.435], [40, 2.87], [45, 2.41], [50, 2.032], [55, 1.721], [60, 1.464]];
const TCL_20K = [[0, 63.8], [5, 49.97], [10, 39.39], [15, 31.24], [20, 24.93], [25, 20.0], [30, 16.1], [35, 13.05], [40, 10.63], [45, 8.714], [50, 7.18], [55, 5.947], [60, 4.949]];
const DAIKIN_10K = [[0, 28.2], [10, 18.3], [20, 12.1], [25, 10.0], [30, 8.2], [40, 5.8], [50, 4.1]];
const DAIKIN_20K = [[0, 65.93], [10, 39.99], [20, 25.02], [25, 20.0], [30, 16.1], [40, 10.62], [50, 7.176]];

// ----- Marcas ----------------------------------------------------------------
// `modelos` = o que a base conhece (para mostrar "confirmado para este modelo").
export const MARCAS = [
  {
    id: 'lg', nome: 'LG',
    linhas: [
      {
        id: 'multi', nome: 'Multi Inverter / Multi V', modelos: ['L2L30A18180000', 'MFL67103714'],
        codigos: [
          c('CH01', 'Sensor de temperatura ambiente (interna)', F.lgMulti),
          c('CH02', 'Sensor do tubo de entrada da evaporadora', F.lgMulti),
          c('CH03', 'Controle remoto', F.lgMulti),
          c('CH04', 'Bomba de dreno', F.lgMulti),
          c('CH05', 'Comunicação entre interna e externa', F.lgMulti),
          c('CH06', 'Sensor do tubo de saída da evaporadora', F.lgMulti),
          c('CH07', 'Modos de operação diferentes entre as internas', F.lgMulti),
          c('CH09', 'EEPROM (checksum)', F.lgMulti),
          c('CH10', 'Motor BLDC da interna travado', F.lgMulti),
          c('CH21', 'Pico de corrente no barramento DC (falha do IPM)', F.lgMulti),
          c('CH22', 'Sobrecorrente de entrada (CT máximo)', F.lgMulti),
          c('CH23', 'Tensão do barramento DC baixa (<140 Vdc) ou alta (>420 Vdc)', F.lgMulti),
          c('CH25', 'Tensão de entrada CA baixa/alta', F.lgMulti),
          c('CH26', 'Posição do compressor DC (falha de partida)', F.lgMulti),
          c('CH29', 'Sobrecorrente do compressor inverter', F.lgMulti),
          c('CH32', 'Temperatura de descarga alta', F.lgMulti),
          c('CH35', 'Pressão de baixa muito baixa', F.lgMulti),
          c('CH40', 'Sensor de corrente (CT) aberto/curto', F.lgMulti),
          c('CH41', 'Sensor de descarga (inverter) aberto/curto', F.lgMulti),
          c('CH43', 'Sensor de alta pressão aberto/curto', F.lgMulti),
          c('CH44', 'Sensor de ar externo aberto/curto', F.lgMulti),
          c('CH45', 'Sensor do meio do condensador aberto/curto', F.lgMulti),
          c('CH46', 'Sensor de sucção aberto/curto', F.lgMulti),
          c('CH48', 'Sensor da saída do condensador aberto/curto', F.lgMulti),
          c('CH53', 'Comunicação interna ↔ externa', F.lgMulti),
          c('CH54', 'Ligação trifásica errada (fase invertida/faltando)', F.lgMulti),
          c('CH60', 'EEPROM da externa (checksum)', F.lgMulti),
          c('CH61', 'Temperatura do condensador alta', F.lgMulti),
          c('CH62', 'Temperatura do dissipador alta', F.lgMulti),
          c('CH65', 'Sensor do dissipador aberto/curto', F.lgMulti),
          c('CH67', 'Motor BLDC do ventilador externo travado', F.lgMulti),
        ],
        sensores: [
          { nome: 'Sensor de ar (interna)', kohm25: 10, nota: 'Desconectado da placa. Outros valores por temperatura: 20,7 kΩ a 10 °C e 3,4 kΩ a 50 °C (unidade externa Multi V).', fonte: F.lgMultiSens, selo: 'confirmado' },
          { nome: 'Sensor de tubo (condensador, sucção, saída)', kohm25: 5, nota: '10 kΩ a 10 °C e 1,8 kΩ a 50 °C (Multi V).', fonte: F.lgOut, selo: 'confirmado' },
          { nome: 'Sensor de descarga (D-pipe)', kohm25: 200, nota: 'Valor normal a 25 °C.', fonte: F.lgMultiSens, selo: 'confirmado' },
        ],
        notas: [
          'Os códigos variam de modelo para modelo: este manual é de Multi Inverter. Em split Hi-Wall LG confirme no manual do modelo.',
          'Isolamento (megôhmetro) entre terminais do inverter e carcaça/tubo: acima de 2 MΩ (manual L2L30A18180000, pág. 62 PDF).',
        ],
      },
    ],
  },
  {
    id: 'daikin', nome: 'Daikin',
    linhas: [{
      id: 'ftxb', nome: 'Split Inverter FTXB-B', modelos: ['FTXB-B', 'DAMA-SM-23-004'],
      codigos: [
        c('U2', 'Tensão baixa ou alta (barramento DC)', F.daikinCod), c('U4', 'Comunicação interna ↔ externa', F.daikinCod),
        c('UA', 'Erro de instalação (interna ↔ externa)', F.daikinCod), c('A1', 'Placa da interna', F.daikinCod),
        c('A5', 'Proteção contra congelamento', F.daikinCod), c('A6', 'Motor do ventilador interno (DC) ou relacionado', F.daikinCod),
        c('C4', 'Termistor do trocador de calor interno', F.daikinCod), c('C9', 'Termistor de ambiente', F.daikinCod),
        c('E1', 'Placa da externa', F.daikinCod), c('E3', 'Pressostato de alta atuou', F.daikinCod),
        c('E5', 'Protetor do compressor (OL) ou pressostato de alta', F.daikinCod), c('E6', 'Compressor travado', F.daikinCod),
        c('E7', 'Ventilador DC externo travado', F.daikinCod), c('E8', 'Sobrecorrente de entrada', F.daikinCod),
        c('F3', 'Temperatura do tubo de descarga alta', F.daikinCod), c('F6', 'Alta pressão em refrigeração', F.daikinCod),
        c('EA', 'Válvula de 4 vias', F.daikinCod), c('H0', 'Sistema de sensor do compressor', F.daikinCod),
        c('H6', 'Sensor de posição do compressor', F.daikinCod), c('H9', 'Termistor de temperatura externa', F.daikinCod),
        c('J3', 'Termistor do tubo de descarga', F.daikinCod), c('J6', 'Termistor do trocador de calor externo', F.daikinCod),
        c('L3', 'Temperatura da caixa elétrica alta', F.daikinCod), c('L4', 'Temperatura da aleta de radiação alta', F.daikinCod),
        c('L5', 'Sobrecorrente de saída (IPM)', F.daikinCod), c('P5', 'Termistor da aleta de radiação', F.daikinCod),
      ],
      sensores: [
        { nome: 'Termistor interno (ambiente e trocador)', kohm25: 10, tabela: DAIKIN_10K, nota: 'Tipo B, tolerância ±2 %.', fonte: F.daikinSens, selo: 'confirmado' },
        { nome: 'Termistor externo (ar, trocador, descarga)', kohm25: 20, tabela: DAIKIN_20K, nota: 'Tipo A, tolerância ±5 %.', fonte: F.daikinSens, selo: 'confirmado' },
      ],
      notas: [
        'Ventilador interno (A6): com tudo desligado, gire a hélice à mão. Se não girar, troque o motor. Se girar, confira o conector (manual, pág. 59).',
        'Ventilador externo (E7): conector solto, objeto na hélice, hélice sem girar solta; depois o pulso de rotação na placa (manual, pág. 73).',
        'Desligue a energia antes de conectar ou desconectar conectores (aviso do manual).',
      ],
    }],
  },
  {
    id: 'tcl', nome: 'TCL',
    linhas: [{
      id: 'xa81i', nome: 'Split Inverter (XA81I)', modelos: ['TAC-09CSD/XA81I', 'TAC-12CSD/XA81I', 'TAC-18CSD/XA81I', 'XA81I'],
      codigos: [
        c('E0', 'Comunicação interna ↔ externa (confira a fiação)', F.tclCod), c('E1', 'Sensor de temperatura ambiente (interna)', F.tclCod),
        c('E2', 'Sensor de temperatura da serpentina interna', F.tclCod), c('E3', 'Sensor da serpentina externa', F.tclCod),
        c('E4', 'Sistema de refrigeração anormal (vazamento? válvula 2/3 vias fechada?)', F.tclCod),
        c('E5', 'Interna/externa incompatíveis', F.tclCod), c('E6', 'Motor do ventilador interno (confira motor, hélice e placa)', F.tclCod),
        c('E7', 'Sensor de ambiente externo', F.tclCod), c('E8', 'Sensor de descarga', F.tclCod),
        c('E9', 'IPM / controle de acionamento do compressor', F.tclCod), c('EA', 'Circuito de teste de corrente da externa', F.tclCod),
        c('Eb', 'Comunicação entre placa principal e display', F.tclCod), c('EE', 'EEPROM da externa', F.tclCod),
        c('EF', 'Motor DC do ventilador externo', F.tclCod), c('EU', 'Circuito de teste de tensão da externa', F.tclCod),
        c('P0', 'Proteção do módulo IPM', F.tclCod), c('P1', 'Proteção de sobre/subtensão', F.tclCod), c('P2', 'Proteção de sobrecorrente', F.tclCod),
      ],
      sensores: [
        { nome: 'Sensores de ambiente e de serpentina (TH1/TH2)', kohm25: 5, tabela: TCL_5K, nota: 'Desconecte os conectores antes de medir.', fonte: F.tclSens, selo: 'confirmado' },
        { nome: 'Sensor da unidade externa (tabela "Outdoor unit sensor")', kohm25: 20, tabela: TCL_20K, nota: 'Valor típico R(t) da tabela; o manual dá também mínimo e máximo.', fonte: F.tclSens, selo: 'confirmado' },
      ],
      notas: [
        'EF (pág. 41): gire a hélice à mão; confira o conector. Motor com controle embutido (5 pinos): o fluxograma pede conferir Vm = 310 V e Vcc = 15 V. Motor com controle externo (3 pinos): tensão entre U/V/W normalmente de 20 a 200 V DC.',
        'O manual não traz resistência de enrolamento para o motor.',
      ],
    }],
  },
  {
    id: 'gree', nome: 'Gree',
    linhas: [{
      id: 'gwc', nome: 'Split Hi-Wall (GWC24QE)', modelos: ['GWC24QE-D3DNB8M', 'GWC24QE'],
      codigos: [
        c('E1', 'Proteção de alta pressão do refrigerante', F.greeCod), c('E2', 'Proteção anticongelamento da interna', F.greeCod),
        c('E4', 'Proteção de alta temperatura de descarga', F.greeCod), c('E5', 'Tensão baixa/alta ou temperatura ambiente fora da faixa', F.greeCod),
        c('C5', 'Jumper da placa principal com problema ou faltando', F.greeCod), c('E6', 'Falha de comunicação evaporadora ↔ condensadora', F.greeCod),
        c('H3', 'Proteção do compressor (corrente alta / tensão baixa)', F.greeCod), c('H4', 'Proteção por corrente alta', F.greeCod),
        c('H5', 'Proteção do módulo IPM', F.greeCod), c('F1', 'Sensor de temperatura interno', F.greeCod),
        c('F2', 'Sensor de imersão (tubo) interno', F.greeCod), c('F3', 'Sensor de temperatura ambiente da externa', F.greeCod),
        c('F4', 'Sensor de imersão (tubo) da externa', F.greeCod), c('F5', 'Sensor de temperatura da unidade externa', F.greeCod),
        c('H1', 'Degelo automático (não é falha)', F.greeCod),
      ],
      sensores: [
        { nome: 'Sensor de temperatura ambiente', kohm25: 15, tabela: GREE_15K, nota: 'Variação de ±3 %.', fonte: F.greeSens, selo: 'confirmado' },
        { nome: 'Sensor de tubo', kohm25: 20, tabela: GREE_20K, nota: 'Variação de ±3 %.', fonte: F.greeSens, selo: 'confirmado' },
        { nome: 'Sensor de descarga', kohm25: 49.19, tabela: GREE_50K, nota: 'Chamado "50K" no manual; a 25 °C a tabela dá 49,19 kΩ.', fonte: F.greeSens, selo: 'confirmado' },
      ],
      notas: ['Este manual não traz resistência de enrolamento do compressor nem teste de motor BLDC.'],
    }],
  },
  {
    id: 'philco', nome: 'Philco',
    linhas: [{
      id: 'm15', nome: 'Split Hi-Wall Inverter (M15 R32)', modelos: ['M15 R32', 'M15'],
      codigos: [
        c('E1', 'Sensor de temperatura ambiente interno', F.philco), c('E2', 'Sensor de temperatura do tubo interno', F.philco),
        c('E3', 'Sensor de temperatura do tubo externo', F.philco), c('E4', 'Vazamento ou falha no sistema de refrigerante', F.philco),
        c('E6', 'Mau funcionamento do motor do ventilador interno', F.philco), c('E7', 'Sensor de temperatura ambiente externo', F.philco),
        c('E0', 'Falha de comunicação interior e exterior', F.philco), c('E8', 'Sensor de temperatura de descarga externa', F.philco),
        c('E9', 'Módulo IPM externo', F.philco), c('EA', 'Detecção de corrente externa', F.philco),
        c('EE', 'EEPROM da placa externa', F.philco), c('EF', 'Motor do ventilador externo', F.philco),
        c('EH', 'Sensor de temperatura de sucção externa', F.philco),
      ],
      sensores: [],
      notas: ['O manual do usuário não traz valores de sensores. O manual diz para chamar a assistência autorizada se houver erro.'],
    }],
  },
  { id: 'midea', nome: 'Midea', linhas: [], semManual: 'Os manuais recebidos (Springer Midea Hi-Wall convencional e Multisplit Inverter) são de usuário e não trazem códigos de erro nem valores de sensores.' },
  { id: 'springer', nome: 'Springer', linhas: [], semManual: 'Springer e Midea são do mesmo grupo (Springer Midea). Os manuais recebidos são de usuário e não trazem códigos de erro nem valores de sensores.' },
  { id: 'samsung', nome: 'Samsung', linhas: [], semManual: 'O manual recebido (Digital Inverter, DB68-06211) é de usuário e não traz códigos de erro nem valores de sensores.' },
  { id: 'hitachi', nome: 'Hitachi', linhas: [], semManual: 'Ainda não recebemos manual Hitachi.' },
  {
    id: 'carrier', nome: 'Carrier',
    linhas: [{
      id: 'dlcsrb', nome: 'Unidades externas DLCSRB (06 a 36)', modelos: ['DLCSRB'],
      codigos: [],
      sensores: [
        { nome: 'Sensores T1 a T4', kohm25: 10, nota: 'Valor a 25 °C (desconectado da placa).', fonte: F.carrierSens, selo: 'confirmado' },
        { nome: 'Sensor de descarga T5', kohm25: 54.89, nota: 'Valor a 25 °C da tabela do manual.', fonte: F.carrierSens, selo: 'confirmado' },
      ],
      notas: [
        'Compressor: U-V, V-W e U-W precisam dar o mesmo valor; o valor depende do modelo do compressor (tabela 14 do manual: exemplos 2,13 / 1,03 / 1,82 / 0,75 Ω).',
        'Antes de testar o IPM, descarregue os capacitores.',
      ],
    }],
  },
  {
    id: 'fujitsu', nome: 'Fujitsu',
    linhas: [{
      id: 'asug', nome: 'Split Inverter ASUG09/12LMAS', modelos: ['ASUG09LMAS', 'ASUG12LMAS'],
      codigos: [],
      sensores: [],
      notas: [
        'Motor do ventilador externo (pinos do conector): 1 vermelho Vm, 4 preto GND, 5 branco Vcc, 6 amarelo Vsp, 7 marrom FG. Vm–GND em curto (menos de 300 kΩ): troque motor e placa.',
        'Compressor: 1,975 Ω ±7 % a 25 °C. Válvula de expansão (EEV): 46 Ω ±4.',
      ],
    }],
  },
];

export const SELOS = {
  confirmado: { texto: 'Confirmado', tom: 'verde' },
  aproximado: { texto: 'Aproximado', tom: 'amarelo' },
  ilustrativo: { texto: 'Ilustrativo', tom: 'amarelo' },
};

export const SEM_DADO = 'Informação técnica não confirmada para este modelo.';

export function normalizar(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

export function acharMarca(id) { return MARCAS.find((m) => m.id === id) || null; }

/** Dos modelos digitados, diz se algum é conhecido da marca. */
export function acharLinhaDoModelo(marca, textoModelo) {
  const q = normalizar(textoModelo);
  if (!q || !marca) return null;
  return marca.linhas.find((l) => (l.modelos || []).some((m) => {
    const n = normalizar(m);
    return n.includes(q) || q.includes(n);
  })) || null;
}

/** Códigos de erro (de qualquer linha da marca) que combinam com a busca. */
export function buscarCodigo(marca, texto) {
  const q = normalizar(texto);
  if (!q || !marca) return [];
  const saida = [];
  for (const l of marca.linhas) for (const x of l.codigos) {
    if (normalizar(x.codigo) === q || normalizar(x.texto).includes(q)) saida.push({ ...x, linha: l.nome });
  }
  return saida;
}
