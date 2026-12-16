// Dados do complexo — usados pelo cliente e pela API do servidor.
// Fontes: Wikipédia (Cidade Administrativa de Minas Gerais) e Anual Design.

export const COMPLEX = {
  nome: 'Cidade Administrativa Presidente Tancredo Neves',
  sigla: 'CAMG',
  orgao: 'Governo do Estado de Minas Gerais',
  endereco: 'Rodovia Papa João Paulo II — Serra Verde, Belo Horizonte/MG',
  arquiteto: 'Oscar Niemeyer',
  inauguracao: '4 de março de 2010',
  terreno: '804.000 m²',
  areaConstruida: '265.000 m²',
  edificacoes: 7,
  servidores: '≈ 17.100',
  coordenadas: '19°47′00″S · 43°57′05″O',
  resumo:
    'Sede oficial do governo de Minas Gerais, projetada por Oscar Niemeyer e inaugurada em 2010 na região de Venda Nova, ' +
    'no encontro de Belo Horizonte, Vespasiano e Santa Luzia. Reúne a Governadoria, secretarias de estado, auditório, ' +
    'centro de convivência e áreas verdes em cerca de 804 mil m² de terreno.',
};

export const BUILDINGS = {
  palacio: {
    id: 'palacio',
    name: 'Palácio Tiradentes',
    role: 'Sede do Governo · Governadoria',
    color: '#e8b24a',
    description:
      'O maior prédio de concreto suspenso do mundo: uma caixa envidraçada de quatro pavimentos suspensa por 30 tirantes, ' +
      'com vão livre de 147 m de comprimento por 26 m de largura, apoiada em dois pórticos paralelos de concreto e 15 vigas ' +
      'transversais, senza pilares no vão central. O acesso é feito por uma rampa. Abriga a Governadoria e a Vice-Governadoria.',
    facts: [
      ['Arquiteto', 'Oscar Niemeyer'],
      ['Inauguração', '4 de março de 2010'],
      ['Pavimentos', '4 (corpo suspenso)'],
      ['Área', '≈ 21.000 m²'],
      ['Vão livre', '147 m × 26 m'],
      ['Estrutura', '2 pórticos · 15 vigas · 30 tirantes'],
      ['Acesso', 'Rampa monumental'],
      ['Localização', 'Rodovia João Paulo II · BH'],
    ],
  },
  minas: {
    id: 'minas',
    name: 'Edifício Minas',
    role: 'Secretarias de Estado',
    color: '#2c9c8c',
    description:
      'Um dos dois edifícios gêmeos das secretarias: subsolo, pilotis e 14 pavimentos com plantas livres de cerca de 7.000 m², ' +
      'fachadas curvas em vidro escuro e um pavimento vazado (9º andar) de convivência com restaurantes e salas de reunião. ' +
      'Abriga órgãos como Educação, Saúde, Segurança Pública, Meio Ambiente e Polícia Civil.',
    facts: [
      ['Pavimentos', '14 + pilotis e subsolo'],
      ['Área', '≈ 116.000 m²'],
      ['Por andar', '≈ 7.000 m²'],
      ['Fachada', 'Curva em vidro escuro'],
      ['9º andar', 'Pavimento vazado de convivência'],
      ['Órgãos', 'SEE · SES · SEJUSP · FEAM · IEF'],
      ['Estacionamento', 'Subsolo'],
    ],
  },
  gerais: {
    id: 'gerais',
    name: 'Edifício Gerais',
    role: 'Secretarias de Estado',
    color: '#3d8fd1',
    description:
      'Edifício gêmeo do Minas, voltado para o outro alinhamento do lote. Também com 14 pavimentos, fachada curva envidraçada ' +
      'e 9º andar vazado. Sedia a Casa Civil, Planejamento, Fazenda, Cultura, Agricultura, Turismo e órgãos como PRODEMGE e IPSEMG.',
    facts: [
      ['Pavimentos', '14 + pilotis e subsolo'],
      ['Área', '≈ 116.000 m²'],
      ['Por andar', '≈ 7.000 m²'],
      ['Fachada', 'Curva em vidro escuro'],
      ['9º andar', 'Pavimento vazado de convivência'],
      ['Órgãos', 'Casa Civil · SEPLAG · SEF · SEC'],
      ['Estacionamento', 'Subsolo'],
    ],
  },
  centro: {
    id: 'centro',
    name: 'Centro de Convivência',
    role: 'Praças de alimentação · Serviços',
    color: '#c76b9a',
    description:
      'Volume circular de três pavimentos entre os prédios Minas e Gerais, com cúpula de vidro central que ilumina o átrio. ' +
      'Reúne praças de alimentação, restaurantes, cafés, lojas, correios, bancos e farmácia — acesso livre a qualquer visitante.',
    facts: [
      ['Forma', 'Circular · cúpula de vidro'],
      ['Pavimentos', '3 (subsolo, térreo e 1º)'],
      ['Área', '≈ 7.000 m²'],
      ['Serviços', 'Restaurantes, bancos, lojas, correios'],
      ['Acesso', 'Livre para visitantes'],
    ],
  },
  auditorio: {
    id: 'auditorio',
    name: 'Auditório JK',
    role: 'Juscelino Kubitschek',
    color: '#d9744a',
    description:
      'Auditório em concreto com cobertura sinuosa, 4.000 m² e capacidade para 490 lugares. Recebe palestras, congressos ' +
      'oficiais e apresentações, e liga-se ao Palácio Tiradentes por um túnel subterrâneo.',
    facts: [
      ['Área', '≈ 4.000 m²'],
      ['Capacidade', '490 assentos'],
      ['Cobertura', 'Sinuosa, em concreto'],
      ['Ligação', 'Túnel para o Palácio Tiradentes'],
      ['Uso', 'Congressos e eventos oficiais'],
    ],
  },
  alterosas: {
    id: 'alterosas',
    name: 'Prédio Alterosas',
    role: 'Serviços · Segurança',
    color: '#7a86d6',
    description:
      'Antigo Prédio de Serviços, construído após a inauguração do complexo. Sedia o Batalhão de Polícia de Guardas (PMMG), ' +
      'o Centro Integrado de Comunicações Operacionais (CICOp) e uma unidade do Corpo de Bombeiros.',
    facts: [
      ['Função', 'Serviços e segurança'],
      ['Ocupantes', 'PMMG · Bombeiros · CICOp'],
      ['Construção', 'Posterior à inauguração'],
    ],
  },
  praca: {
    id: 'praca',
    name: 'Praça, lagos e entorno',
    role: 'Paisagismo · Rodovia João Paulo II',
    color: '#5aa657',
    description:
      'O eixo cívico do complexo: ampla praça com mastros de bandeiras, dois lagos alimentados por águas pluviais, jardins e ' +
      'estacionamentos. Todo o terreno tem cerca de 804.000 m², com acesso principal pela Rodovia Papa João Paulo II (MG-010), ' +
      'ligação com o Vetor Norte de Belo Horizonte e com o Aeroporto Internacional Tancredo Neves.',
    facts: [
      ['Terreno', '≈ 804.000 m²'],
      ['Lagos', '2 · abastecidos por chuva'],
      ['Acesso', 'Rodovia Papa João Paulo II'],
      ['Área verde', 'Jardins e Parque Serra Verde'],
      ['Sustentabilidade', 'Reúso de água · automação'],
    ],
  },
};

export const TOUR = ['geral', 'palacio', 'minas', 'gerais', 'centro', 'auditorio', 'praca', 'alterosas'];
