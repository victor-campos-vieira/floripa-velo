/**
 * ============================================================================
 * FLORIPA VELO - GERENCIADOR DE ESTADO & ARMAZENAMENTO LOCAL (LOCALSTORAGE)
 * Enxuto e focado: Perfil/Local, Destinos, Agenda opcional, Cache Clima e Garmin/Intervals.icu
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};

window.FloripaVelo.State = (() => {
  const STORAGE_KEYS = {
    CONFIG: 'fv2_cfg',
    DESTINATIONS: 'fv2_destinos',
    SCHEDULE: 'fv2_agenda',
    WEATHER: 'fv3_wx',
    GARMIN_CFG: 'fv_garmin_cfg',
    GARMIN_DATA: 'fv_garmin_data',
    RIDE_NOTES: 'fv_ride_notes',
    TURN_MINS: 'fv_turn_mins'
  };

  const loadItem = (key, fallback) => {
    try {
      const data = localStorage.getItem(key);
      return data != null ? JSON.parse(data) : fallback;
    } catch (e) {
      return fallback;
    }
  };

  const saveItem = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  };

  const config = loadItem(STORAGE_KEYS.CONFIG, null);
  let destinations = loadItem(STORAGE_KEYS.DESTINATIONS, []);
  let schedule = loadItem(STORAGE_KEYS.SCHEDULE, []);
  const defaultWorkerUrl = window.FloripaVelo.Config.DEFAULT_GARMIN_WORKER_URL || '';
  const garminConfig = loadItem(STORAGE_KEYS.GARMIN_CFG, {
    workerUrl: defaultWorkerUrl,
    pin: '',
    previewMode: false
  });
  if (!garminConfig.workerUrl && defaultWorkerUrl) {
    garminConfig.workerUrl = defaultWorkerUrl;
  }
  const garminData = loadItem(STORAGE_KEYS.GARMIN_DATA, null);
  const rideNotes = loadItem(STORAGE_KEYS.RIDE_NOTES, {});
  const savedTurnMins = loadItem(STORAGE_KEYS.TURN_MINS, 60);

  // Filtra itens agendados no passado
  const today = window.FloripaVelo.Utils.todayDateString();
  schedule = schedule.filter(item => item.data >= today).map(item => ({
    tipo: 'leve',
    ...item
  }));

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

  const buildDefaultCorridors = () => presetsList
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

  if (destinations.length === 0 && config) {
    destinations = buildDefaultCorridors();
  } else if (destinations.length > 0) {
    destinations = destinations.map(enrichFromPreset);
  }

  // Hidrata cache local do clima para abertura instantânea
  const weatherCache = loadItem(STORAGE_KEYS.WEATHER, null);
  const initialWeather = (weatherCache && weatherCache.d && config &&
    weatherCache.k === (config.lat.toFixed(2) + config.lng.toFixed(2)))
    ? weatherCache.d
    : null;

  return {
    config,
    completedRides: [], // mantido vazio p/ compatibilidade com Training.suggestWeeklyPlan
    destinations,
    schedule,
    weather: initialWeather,
    weatherCache,
    garminConfig,
    garminData,
    rideNotes,
    savedTurnMins,

    getRideNote(rideId) {
      if (!rideId) return { feel: '', note: '' };
      return (this.rideNotes && this.rideNotes[rideId]) || { feel: '', note: '' };
    },

    setRideNote(rideId, patch) {
      if (!rideId) return;
      if (!this.rideNotes) this.rideNotes = {};
      this.rideNotes[rideId] = {
        ...this.getRideNote(rideId),
        ...patch,
        updatedAt: new Date().toISOString()
      };
      saveItem(STORAGE_KEYS.RIDE_NOTES, this.rideNotes);
    },

    saveTurnMins(val) {
      this.savedTurnMins = val;
      saveItem(STORAGE_KEYS.TURN_MINS, val);
    },

    ensureDefaultDestinations() {
      if (!this.destinations || this.destinations.length === 0) {
        this.destinations = buildDefaultCorridors();
      }
    },

    save() {
      saveItem(STORAGE_KEYS.CONFIG, this.config);
      saveItem(STORAGE_KEYS.DESTINATIONS, this.destinations);
      saveItem(STORAGE_KEYS.SCHEDULE, this.schedule);
      saveItem(STORAGE_KEYS.GARMIN_CFG, this.garminConfig);
    },

    saveGarminData(data) {
      this.garminData = data;
      saveItem(STORAGE_KEYS.GARMIN_DATA, data);
    },

    resetAll() {
      Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
      ['fv2_feitos', 'fv2_bike', 'fv_checklist', 'fv2_wx', 'fv2_ck', 'fv_osm_bikes_v1'].forEach(k => {
        localStorage.removeItem(k);
      });
      location.reload();
    }
  };
})();
