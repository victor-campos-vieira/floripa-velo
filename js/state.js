/**
 * ============================================================================
 * FLORIPA VELO - GERENCIADOR DE ESTADO & ARMAZENAMENTO LOCAL (LOCALSTORAGE)
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};

window.FloripaVelo.State = (() => {
  const STORAGE_KEYS = {
    CONFIG: 'fv2_cfg',
    COMPLETED: 'fv2_feitos',
    DESTINATIONS: 'fv2_destinos',
    SCHEDULE: 'fv2_agenda',
    BIKE: 'fv2_bike',
    WEATHER: 'fv3_wx',
    CHECKLIST: 'fv_checklist'
  };

  // Funções de leitura segura do LocalStorage
  const loadItem = (key, fallback) => {
    try {
      const data = localStorage.getItem(key);
      return data != null ? JSON.parse(data) : fallback;
    } catch (e) {
      console.error(`Erro ao carregar chave ${key}:`, e);
      return fallback;
    }
  };

  const saveItem = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error(`Erro ao salvar chave ${key}:`, e);
    }
  };

  // Carrega estado inicial
  const config = loadItem(STORAGE_KEYS.CONFIG, null);
  const completedRides = loadItem(STORAGE_KEYS.COMPLETED, []);
  let destinations = loadItem(STORAGE_KEYS.DESTINATIONS, []);
  let schedule = loadItem(STORAGE_KEYS.SCHEDULE, []);
  const bike = loadItem(STORAGE_KEYS.BIKE, {
    extra: 0,
    itens: window.FloripaVelo.Config.DEFAULT_BIKE_ITEMS
  });
  const checklist = loadItem(STORAGE_KEYS.CHECKLIST, {});

  // Filtra itens agendados no passado
  const today = window.FloripaVelo.Utils.todayDateString();
  schedule = schedule.filter(item => item.data >= today).map(item => ({
    tipo: 'leve',
    ...item
  }));

  // Enriquecer destinos salvos antigos com metadados atualizados dos presets (infra, movimento, iluminação)
  const presetsList = window.FloripaVelo.Config.PRESET_DESTINATIONS || [];
  const enrichFromPreset = dest => {
    const match = presetsList.find(p =>
      (dest.presetId && p.id === dest.presetId) ||
      (dest.nome && p.nome.toLowerCase().includes(dest.nome.split('(')[0].trim().toLowerCase())) ||
      (Math.abs((dest.lat || 0) - p.lat) < 0.015 && Math.abs((dest.lng || 0) - p.lng) < 0.015)
    );
    if (!match) return dest;
    return {
      ...dest,
      presetId: dest.presetId || match.id,
      infra: dest.infra || match.infra,
      movimento: dest.movimento || match.movimento,
      iluminada: dest.iluminada !== undefined ? dest.iluminada : match.iluminada,
      notaNoite: dest.notaNoite || match.notaNoite,
      notaDomingo: dest.notaDomingo || match.notaDomingo
    };
  };

  // Se destinos estiver vazio e já houver configuração, pré-carrega os 4 corredores seguros de Floripa
  if (destinations.length === 0 && config) {
    destinations = presetsList
      .filter(p => p.corredorSeguro)
      .map(p => ({
        id: window.FloripaVelo.Utils.uid(),
        presetId: p.id,
        nome: p.nome,
        lat: p.lat,
        lng: p.lng,
        ref: p.ref,
        infra: p.infra,
        movimento: p.movimento,
        iluminada: p.iluminada,
        notaNoite: p.notaNoite,
        notaDomingo: p.notaDomingo
      }));
  } else if (destinations.length > 0) {
    destinations = destinations.map(enrichFromPreset);
  }

  // Carrega cache do clima existente para abertura instantânea
  const weatherCache = loadItem(STORAGE_KEYS.WEATHER, null);
  const initialWeather = (weatherCache && weatherCache.d && config &&
    weatherCache.k === (config.lat.toFixed(2) + config.lng.toFixed(2)))
    ? weatherCache.d
    : null;

  // Objeto de estado reativo
  const state = {
    config,
    completedRides,
    destinations,
    schedule,
    bike,
    weather: initialWeather,
    weatherCache,
    checklist,

    // Salvar todo o estado no localStorage
    save() {
      saveItem(STORAGE_KEYS.CONFIG, this.config);
      saveItem(STORAGE_KEYS.COMPLETED, this.completedRides);
      saveItem(STORAGE_KEYS.DESTINATIONS, this.destinations);
      saveItem(STORAGE_KEYS.SCHEDULE, this.schedule);
      saveItem(STORAGE_KEYS.BIKE, this.bike);
      saveItem(STORAGE_KEYS.CHECKLIST, this.checklist);
    },

    // Total de quilometragem da bicicleta
    getTotalBikeKm() {
      const ridesTotal = this.completedRides.reduce((acc, ride) => acc + (+ride.km || 0), 0);
      return ridesTotal + (+this.bike.extra || 0);
    },

    // Apagar todos os dados e reiniciar
    resetAll() {
      Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
      // Limpeza de chaves legadas também
      localStorage.removeItem('fv2_wx');
      localStorage.removeItem('fv2_ck');
      location.reload();
    }
  };

  return state;
})();
