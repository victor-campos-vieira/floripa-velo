/**
 * ============================================================================
 * FLORIPA VELO - CONFIGURAÇÕES, CORREDORES DE FLORIPA & PASSAPORTE DA ILHA
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};

window.FloripaVelo.Config = {
  // Servidor pessoal do Garmin (Cloudflare Worker + Intervals.icu)
  DEFAULT_GARMIN_WORKER_URL: 'https://floripa-velo-garmin.victor120702.workers.dev',

  // Configuração padrão do perfil
  DEFAULT_USER_CONFIG: {
    nome: 'Beira-Mar Norte',
    lat: -27.5865,
    lng: -48.5440,
    dias: 3,
    meta: 30,
    L: 10,
    vel: 18
  },

  // Destinos e corredores cicláveis de Floripa
  PRESET_DESTINATIONS: [
    {
      id: 'preset_bm_norte',
      nome: 'Beira-Mar Norte (Trapiche / Koxixo\'s)',
      lat: -27.5850,
      lng: -48.5300,
      ref: 'Avenida Beira-Mar Norte, Centro / Agronômica',
      desc: '100% plano, ciclovia contínua, ampla e segura.',
      dificuldade: 'Iniciante (Plano)',
      infra: '100% Ciclovia segregada',
      movimento: 'Vazia das 06h às 08h · Cheia após 09h aos domingos',
      iluminada: true,
      corredorSeguro: true,
      notaNoite: 'Bem iluminada e movimentada até 21h30',
      notaDomingo: 'Domingos 09h–12h: muita criança e pedestre na ciclovia'
    },
    {
      id: 'preset_ponte_hercilio',
      nome: 'Ponte Hercílio Luz (Mirante / Parque da Luz)',
      lat: -27.5939,
      lng: -48.5659,
      ref: 'Parque da Luz / Ponte Hercílio Luz',
      desc: 'Ciclovia na ponte. Atenção ao vento na travessia e pedestres.',
      dificuldade: 'Iniciante (Leve)',
      infra: 'Ciclovia + Passarela',
      movimento: 'Movimentada com pedestres nos fins de semana',
      iluminada: true,
      corredorSeguro: true,
      notaNoite: 'Ponte iluminada · cuidado com vento encanado no vão central',
      notaDomingo: 'Bastante pedestre tirando foto na passarela'
    },
    {
      id: 'preset_bm_continental',
      nome: 'Beira-Mar Continental (Estreito / Balneário)',
      lat: -27.5880,
      lng: -48.5830,
      ref: 'Beira-Mar Continental, Estreito',
      desc: 'Ciclovia larga, asfalto liso, plano e menos muvuca.',
      dificuldade: 'Iniciante (Plano)',
      infra: '100% Ciclovia segregada',
      movimento: 'Tranquila quase sempre · Movimento moderado no fim de tarde',
      iluminada: true,
      corredorSeguro: true,
      notaNoite: 'Orla bem iluminada e plana · ótima opção noturna',
      notaDomingo: 'Bem mais tranquila que a Beira-Mar Norte aos domingos'
    },
    {
      id: 'preset_via_expressa_sul',
      nome: 'Via Expressa Sul / Aeroporto (Boulevard 14/32)',
      lat: -27.6680,
      lng: -48.5440,
      ref: 'Via Expressa Sul / Carianos / Aeroporto Floripa',
      desc: 'Retão plano de longa extensão. Excelente para ritmo, descampado ao vento.',
      dificuldade: 'Moderado (Exposto ao vento)',
      infra: 'Ciclovia + Ciclofaixa',
      movimento: 'Livre e rápida · Pouquíssimos pedestres',
      iluminada: false,
      corredorSeguro: true,
      notaNoite: 'Trechos menos iluminados e isolados · evite sozinho à noite',
      notaDomingo: 'Livre de pedestres mesmo no domingo de manhã'
    },
    {
      id: 'preset_santo_antonio',
      nome: 'Santo Antônio de Lisboa (Freguesia)',
      lat: -27.5050,
      lng: -48.5190,
      ref: 'Santo Antônio de Lisboa, Norte da Ilha',
      desc: 'Trecho gastronômico e pôr do sol clássico. Asfalto compartilhado em partes.',
      dificuldade: 'Moderado (Tráfego)',
      infra: 'Ciclofaixa + Tráfego misto',
      movimento: 'Evite fins de semana à tarde (fila de carros)',
      iluminada: false,
      corredorSeguro: false,
      notaNoite: 'Tráfego compartilhado com pouca iluminação · prefira de dia'
    },
    {
      id: 'preset_campeche',
      nome: 'Praia do Campeche (Avenida Pequeno Príncipe)',
      lat: -27.6890,
      lng: -48.4820,
      ref: 'Campeche, Sul da Ilha',
      desc: 'Acesso pelo Sul. Cuidado com o retorno se bater Vento Sul.',
      dificuldade: 'Moderado / Longo',
      infra: 'Trecho rodoviário parcial',
      movimento: 'Tráfego intenso de carros em horário de pico',
      iluminada: false,
      corredorSeguro: false,
      notaNoite: 'Trecho rodoviário escuro · evite à noite'
    },
    {
      id: 'preset_lagoa',
      nome: 'Centrinho da Lagoa da Conceição',
      lat: -27.6040,
      lng: -48.4680,
      ref: 'Lagoa da Conceição',
      desc: 'Subir o Morro da Lagoa exige marcha muito leve.',
      dificuldade: 'Difícil (Subida forte)',
      infra: 'Atenção: Rodovia sem ciclovia',
      movimento: 'Trânsito pesado de veículos e curvas cegas',
      iluminada: false,
      corredorSeguro: false,
      notaNoite: 'Morro sem ciclovia e curvas cegas · perigoso à noite'
    }
  ],

  // Traduz direção e força do vento para a geografia prática de Florianópolis
  getFloripaWindStrategy(windSpeed, windDirDeg, context = {}) {
    const dirName = window.FloripaVelo.Utils.getWindDirectionName(windDirDeg);
    const { isNight = false, isSundayMorning = false } = context;

    if (windSpeed < 8) {
      if (isNight) {
        return {
          headline: 'Vento fraco.<br>Foque em <b>orla iluminada</b>.',
          detail: 'Sem vento relevante agora. Para pedalar à noite com segurança, prefira Beira-Mar Norte ou Beira-Mar Continental.'
        };
      }
      if (isSundayMorning) {
        return {
          headline: 'Vento fraco.<br>Fuja da <b>muvuca</b>.',
          detail: 'Clima livre para qualquer direção. Como é domingo de manhã, a Beira-Mar Continental e a Via Expressa Sul ficam bem mais livres que a Beira-Mar Norte.'
        };
      }
      return {
        headline: 'Vento fraco.<br>Vá para <b>qualquer lado</b>.',
        detail: `Apenas ${windSpeed} km/h agora: escolha pelo tempo disponível e pela segurança da ciclovia.`
      };
    }

    const norm = ((windDirDeg % 360) + 360) % 360;
    let corridorHint = '';

    if (norm >= 337.5 || norm < 67.5) {
      corridorHint = isNight
        ? 'Comece na Beira-Mar Norte sentido Koxixo\'s/Titri (contra o vento) e volte fácil para o Centro/Trapiche.'
        : 'Nordeste/Norte favorece sair sentido Koxixo\'s, Agronômica ou Norte da Ilha na ida para voltar empurrado.';
    } else if (norm >= 67.5 && norm < 135) {
      corridorHint = 'Vento entrando do Leste: na Beira-Mar Norte pega levemente de lado/frente sentido Agronômica; na Ponte Hercílio Luz, segure firme o guidão.';
    } else if (norm >= 135 && norm < 225) {
      corridorHint = isNight
        ? 'Vento Sul forte esfria rápido. Fique na Beira-Mar Norte (indo sentido Centro/Ponte na ida) e use corta-vento.'
        : 'Vento Sul favorece sair sentido Via Expressa Sul / Aeroporto na ida (contra o vento descansado) e voltar voando para o Centro.';
    } else {
      corridorHint = 'Vento de Oeste favorece cruzar a Ponte Hercílio Luz rumo à Beira-Mar Continental na ida e voltar para a Ilha com o vento nas costas.';
    }

    const strongWarning = windSpeed >= 24 ? ' Vento forte: encurte o trajeto e evite pontes expostas.' : '';

    return {
      headline: `Ida rumo ao <b>${dirName}</b>.<br>Volta com vento a favor.`,
      detail: `${corridorHint}${strongWarning}`
    };
  },

  // Gera rumos dinâmicos para a calculadora "Que horas dar meia-volta?" com base no bairro de origem
  getTurnaroundOptions(config, destinations) {
    const Utils = window.FloripaVelo.Utils;
    if (!config || !config.lat || !config.lng) {
      return [
        { id: 'dir_n', label: 'Rumo ao Norte (N)', bearing: 0 },
        { id: 'dir_l', label: 'Rumo ao Leste (L)', bearing: 90 },
        { id: 'dir_s', label: 'Rumo ao Sul (S)', bearing: 180 },
        { id: 'dir_o', label: 'Rumo ao Oeste (O)', bearing: 270 }
      ];
    }

    const origin = [config.lat, config.lng];
    const candidates = [
      ...(destinations || []),
      ...this.PRESET_DESTINATIONS.filter(p => p.corredorSeguro)
    ];

    const picked = [];
    for (const d of candidates) {
      const dist = Utils.distanceKm(origin, [d.lat, d.lng]);
      if (dist < 1.2) continue;
      const bearing = Math.round(Utils.bearingDegrees(origin, [d.lat, d.lng]));
      // Evita dois rumos praticamente na mesma direção (< 35°)
      if (picked.some(p => Utils.angleDiff(p.bearing, bearing) < 35)) continue;
      const shortName = d.nome.split('(')[0].trim();
      const dirShort = Utils.getWindDirectionShort(bearing);
      picked.push({
        id: d.presetId || d.id,
        label: `${shortName} (${dirShort})`,
        bearing
      });
      if (picked.length >= 3) break;
    }

    // Completa com rumo cardinal que dê boa cobertura (ex.: Norte ou oposto)
    const cardinals = [
      { id: 'dir_n', label: 'Rumo ao Norte (N)', bearing: 0 },
      { id: 'dir_s', label: 'Rumo ao Sul (S)', bearing: 180 },
      { id: 'dir_l', label: 'Rumo ao Leste (L)', bearing: 90 },
      { id: 'dir_o', label: 'Rumo ao Oeste (O)', bearing: 270 }
    ];
    for (const c of cardinals) {
      if (picked.length >= 4) break;
      if (!picked.some(p => Utils.angleDiff(p.bearing, c.bearing) < 35)) {
        picked.push(c);
      }
    }

    return picked;
  },

  // Rosa dos ventos (8 direções principais)
  DIRECOES_VENTO: ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'],

  // Vereditos visuais
  VEREDITO: {
    bom: 'Sim, bora pedalar!',
    ok: 'Dá para ir, com atenção',
    ruim: 'Melhor evitar agora'
  },

  // Tipos de treino (usados no exportador .ics opcional da Semana)
  TIPOS_TREINO: {
    longao: { nome: 'Longão', descricao: 'Pedal longo em ritmo de conversa.' },
    ritmo: { nome: 'Ritmo', descricao: 'Alternando blocos moderados e soltos.' },
    leve: { nome: 'Leve', descricao: 'Giro solto em marchas leves.' }
  },

  // Termômetro de Roupas & Equipamentos pré-pedal
  getOutfitTip(apparentTemp, windSpeed, uvIndex) {
    let roupa = '';
    let acessorios = [];

    if (apparentTemp < 17) {
      roupa = 'Manga longa ou manguito + corta-vento leve (o vento contra esfria o peito rápido).';
    } else if (apparentTemp <= 23) {
      roupa = 'Camiseta respirável; se estiver ventando na orla, leve um corta-vento compacto no bolso.';
    } else if (apparentTemp <= 28) {
      roupa = 'Bermuda leve e camiseta de tecido seco (dry-fit). Evite algodão pesado.';
    } else {
      roupa = 'Roupa super leve e ventilada. Pedale em ritmo suave para não superaquecer.';
    }

    if (uvIndex >= 3) acessorios.push('protetor solar no rosto/braços');
    if (uvIndex >= 5 || apparentTemp >= 22) acessorios.push('óculos escuros');
    if (windSpeed >= 20) acessorios.push('proteção no peito contra o vento');

    return {
      roupa,
      acessorios: acessorios.length ? acessorios.join(', ') : 'nenhum acessório extra necessário'
    };
  },

  // 7 regiões cicláveis de Floripa para o Radar de Microclimas & Vento no Mapa
  RADAR_REGIONS_FLORIPA: [
    { id: 'bm_norte', nome: 'Beira-Mar Norte', sub: 'Centro / Agronômica', lat: -27.5845, lng: -48.5405 },
    { id: 'bm_cont', nome: 'Beira-Mar Continental', sub: 'Estreito / Balneário', lat: -27.5865, lng: -48.5835 },
    { id: 'ponte', nome: 'Ponte Hercílio Luz', sub: 'Canal / Parque da Luz', lat: -27.5938, lng: -48.5700 },
    { id: 'expressa', nome: 'Expressa Sul / Aeroporto', sub: 'Saco dos Limões / Carianos', lat: -27.6480, lng: -48.5320 },
    { id: 'norte', nome: 'Santo Antônio / Norte', sub: 'Freguesia / Cacupé', lat: -27.5080, lng: -48.5180 },
    { id: 'lagoa', nome: 'Lagoa (Rendeiras)', sub: 'Leste da Ilha', lat: -27.6048, lng: -48.4580 },
    { id: 'sul', nome: 'Campeche / Sul', sub: 'Novo Campeche / Orla', lat: -27.6880, lng: -48.4850 }
  ],

  // 10 trechos icônicos do Passaporte Visual de Floripa + Comparador "Mesmo Trecho, Outro Você"
  // Coordenadas SVG normalizadas (viewBox 0 0 220 320) para o pôster minimalista da Ilha
  PASSPORT_SEGMENTS_FLORIPA: [
    { id: 'bm_norte', nome: 'Beira-Mar Norte', regiao: 'Centro / Agronômica', lat: -27.5836, lng: -48.5400, radiusKm: 1.4, x: 90, y: 158, x2: 112, y2: 151 },
    { id: 'ponte', nome: 'Ponte Hercílio Luz', regiao: 'Travessia Canal', lat: -27.5938, lng: -48.5700, radiusKm: 0.7, x: 76, y: 168, x2: 88, y2: 166 },
    { id: 'bm_cont', nome: 'Beira-Mar Continental', regiao: 'Estreito / Balneário', lat: -27.5850, lng: -48.5840, radiusKm: 1.2, x: 64, y: 152, x2: 74, y2: 166 },
    { id: 'coqueiros', nome: 'Coqueiros / Itaguaçu', regiao: 'Continente Sul', lat: -27.6085, lng: -48.5835, radiusKm: 1.3, x: 60, y: 175, x2: 72, y2: 186 },
    { id: 'sao_jose', nome: 'Beira-Mar São José', regiao: 'Continente', lat: -27.6050, lng: -48.6130, radiusKm: 1.5, x: 40, y: 168, x2: 52, y2: 188 },
    { id: 'expressa_sul', nome: 'Via Expressa Sul', regiao: 'Saco dos Limões → Seta', lat: -27.6280, lng: -48.5300, radiusKm: 1.8, x: 92, y: 178, x2: 103, y2: 210 },
    { id: 'aeroporto', nome: 'Boulevard 14/32 (Aeroporto)', regiao: 'Carianos / Sul', lat: -27.6700, lng: -48.5450, radiusKm: 1.4, x: 101, y: 216, x2: 95, y2: 234 },
    { id: 'santo_antonio', nome: 'Santo Antônio / Cacupé', regiao: 'Norte / Oeste', lat: -27.5080, lng: -48.5180, radiusKm: 1.8, x: 100, y: 92, x2: 112, y2: 118 },
    { id: 'lagoa', nome: 'Av. das Rendeiras (Lagoa)', regiao: 'Leste da Ilha', lat: -27.6048, lng: -48.4580, radiusKm: 1.5, x: 148, y: 172, x2: 164, y2: 175 },
    { id: 'campeche', nome: 'Campeche / Pequeno Príncipe', regiao: 'Sul da Ilha', lat: -27.6880, lng: -48.4860, radiusKm: 1.8, x: 132, y: 236, x2: 146, y2: 252 }
  ],

  // Base instantânea de ciclovias reais de Floripa (atualizada via Overpass OSM)
  CICLOVIAS_BASE_FLORIPA: [
    {
      nome: 'Ciclovia Beira-Mar Norte',
      tipo: 'segregada',
      coords: [
        [-27.5944, -48.5638], [-27.5924, -48.5594], [-27.5882, -48.5546],
        [-27.5849, -48.5495], [-27.5836, -48.5432], [-27.5832, -48.5364],
        [-27.5825, -48.5295], [-27.5818, -48.5228], [-27.5825, -48.5174]
      ]
    },
    {
      nome: 'Ponte Hercílio Luz (Passarela / Ciclovia)',
      tipo: 'mista',
      coords: [
        [-27.5940, -48.5656], [-27.5938, -48.5700], [-27.5935, -48.5744]
      ]
    },
    {
      nome: 'Ciclovia Beira-Mar Continental',
      tipo: 'segregada',
      coords: [
        [-27.5914, -48.5758], [-27.5888, -48.5812], [-27.5852, -48.5852],
        [-27.5802, -48.5865], [-27.5752, -48.5868]
      ]
    },
    {
      nome: 'Ciclovia Via Expressa Sul (100% Segregada)',
      tipo: 'segregada',
      coords: [
        [-27.6032, -48.5458], [-27.6115, -48.5398], [-27.6218, -48.5335],
        [-27.6322, -48.5280], [-27.6425, -48.5240], [-27.6545, -48.5278]
      ]
    },
    {
      nome: 'Transição Trevo da Seta / Carianos',
      tipo: 'mista',
      coords: [
        [-27.6545, -48.5278], [-27.6584, -48.5322], [-27.6615, -48.5360]
      ]
    },
    {
      nome: 'Ciclovia Novo Acesso Aeroporto (Boulevard 14/32)',
      tipo: 'segregada',
      coords: [
        [-27.6615, -48.5360], [-27.6656, -48.5404], [-27.6695, -48.5446], [-27.6710, -48.5472]
      ]
    },
    {
      nome: 'Ciclovia Beira-Mar de São José',
      tipo: 'segregada',
      coords: [
        [-27.5948, -48.6062], [-27.6015, -48.6105], [-27.6085, -48.6152], [-27.6152, -48.6222]
      ]
    },
    {
      nome: 'Av. das Rendeiras · Lagoa',
      tipo: 'mista',
      coords: [
        [-27.6042, -48.4665], [-27.6050, -48.4585], [-27.6054, -48.4508]
      ]
    },
    {
      nome: 'Av. Pequeno Príncipe · Campeche',
      tipo: 'mista',
      coords: [
        [-27.6852, -48.4988], [-27.6880, -48.4900], [-27.6902, -48.4810]
      ]
    }
  ],

  // Painel "Olho na Ilha" - Câmeras ao Vivo verificadas de Florianópolis
  CAMERAS_FLORIPA: [
    {
      nome: 'Maaxcam · Floripa Ao Vivo',
      regiao: 'Beira-Mar Norte, Koxixo\'s, Ponte Hercílio Luz e Praias',
      tipo: 'Portal 24h',
      url: 'https://maaxcam.com.br'
    },
    {
      nome: 'Clima ao Vivo · Florianópolis',
      regiao: 'Câmeras meteorológicas ao vivo 24h na capital',
      tipo: 'Clima 24h',
      url: 'https://www.climaaovivo.com.br/sc/florianopolis'
    },
    {
      nome: 'Windy Webcams · Mapa da Ilha',
      regiao: 'Snapshots recentes de câmeras em toda a Grande Floripa',
      tipo: 'Mapa Cams',
      url: 'https://www.windy.com/-Webcams/webcams?-27.595,-48.548,12'
    },
    {
      nome: 'YouTube Ao Vivo · Beira-Mar Norte',
      regiao: 'Transmissões ao vivo ativas na Beira-Mar',
      tipo: 'Live YT',
      url: 'https://www.youtube.com/results?search_query=camera+ao+vivo+beira+mar+norte+florianopolis&sp=EgJAAQ%253D%253D'
    },
    {
      nome: 'YouTube Ao Vivo · Ponte Hercílio Luz',
      regiao: 'Fluxo na ponte, céu e vento no canal',
      tipo: 'Live YT',
      url: 'https://www.youtube.com/results?search_query=camera+ao+vivo+ponte+hercilio+luz+florianopolis&sp=EgJAAQ%253D%253D'
    },
    {
      nome: 'YouTube Ao Vivo · Campeche / Lagoa',
      regiao: 'Condição real do Sul e Leste da Ilha',
      tipo: 'Live YT',
      url: 'https://www.youtube.com/results?search_query=camera+ao+vivo+campeche+florianopolis&sp=EgJAAQ%253D%253D'
    }
  ]
};
