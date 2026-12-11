/**
 * ============================================================================
 * FLORIPA VELO - CLIENTE GARMIN (VIA CLOUDFLARE WORKER + INTERVALS.ICU)
 * Gerencia conexão segura com PIN, cache local instantâneo e modo prévia
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};

window.FloripaVelo.Garmin = {
  isSyncing: false,
  lastError: '',

  getWorkerUrl() {
    const cfg = window.FloripaVelo.State.garminConfig;
    const def = window.FloripaVelo.Config.DEFAULT_GARMIN_WORKER_URL || '';
    return this.cleanUrl((cfg && cfg.workerUrl) || def);
  },

  isConfigured() {
    const cfg = window.FloripaVelo.State.garminConfig;
    const url = this.getWorkerUrl();
    return !!(url && url.startsWith('http') && cfg && cfg.pin && String(cfg.pin).trim().length > 0);
  },

  isPreview() {
    const cfg = window.FloripaVelo.State.garminConfig;
    return !!(cfg && cfg.previewMode && !this.isConfigured());
  },

  // Permite desbloquear em 1 toque via link privado (#pin=XXXXXX), limpando da barra de endereço
  tryUnlockFromUrl() {
    try {
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      const match = hash.match(/(?:^#|&)pin=([^&]+)/i) || search.match(/(?:^\?|&)pin=([^&]+)/i);
      if (!match || !match[1]) return false;

      const pin = decodeURIComponent(match[1]).trim();
      if (!pin) return false;

      window.FloripaVelo.State.garminConfig = {
        workerUrl: this.getWorkerUrl(),
        pin,
        previewMode: false
      };
      window.FloripaVelo.State.save();

      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
      return true;
    } catch (e) {
      return false;
    }
  },

  async unlockWithPin(pin) {
    const cleanPin = String(pin || '').trim();
    const url = this.getWorkerUrl();
    if (!cleanPin) {
      throw new Error('Digite seu PIN pessoal.');
    }
    const ping = await this.testConnection(url, cleanPin);
    window.FloripaVelo.State.garminConfig = {
      workerUrl: url,
      pin: cleanPin,
      previewMode: false
    };
    window.FloripaVelo.State.save();
    const synced = await this.sync(true);
    return { ping, synced };
  },

  getActiveData() {
    if (this.isConfigured()) {
      return window.FloripaVelo.State.garminData || null;
    }
    if (this.isPreview()) {
      return this.getPreviewDataset();
    }
    return null;
  },

  cleanUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  },

  async testConnection(workerUrl, pin) {
    const base = this.cleanUrl(workerUrl);
    if (!base.startsWith('http')) {
      throw new Error('Informe a URL completa do Worker (começando com https://).');
    }
    const res = await fetch(`${base}/ping`, {
      headers: pin ? { 'X-App-Pin': String(pin).trim() } : {}
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      throw new Error(json.error || `Falha HTTP ${res.status}`);
    }
    return json;
  },

  async sync(force = false) {
    if (!this.isConfigured()) return null;
    const cfg = window.FloripaVelo.State.garminConfig;
    const cached = window.FloripaVelo.State.garminData;

    // Cache de 10 minutos (ignora cache antigo sem periodStats/zonas novas do Worker)
    if (!force && cached && cached.syncedAt && cached.periodStats) {
      const ageMs = Date.now() - new Date(cached.syncedAt).getTime();
      if (ageMs < 10 * 60 * 1000) return cached;
    }

    this.isSyncing = true;
    this.lastError = '';
    try {
      const base = this.getWorkerUrl();
      const res = await fetch(`${base}/sync?days=365`, {
        headers: cfg.pin ? { 'X-App-Pin': String(cfg.pin).trim() } : {}
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `Erro HTTP ${res.status}`);
      }

      window.FloripaVelo.State.saveGarminData(json);

      // Calibra automaticamente config.vel se houver dados reais confiáveis
      if (json.calibration && json.calibration.baseSpeedKmh && window.FloripaVelo.State.config) {
        window.FloripaVelo.State.config.velReal = json.calibration.baseSpeedKmh;
      }

      return json;
    } catch (e) {
      this.lastError = e.message || 'Não foi possível sincronizar com o Worker.';
      console.warn('Erro ao sincronizar Garmin/Intervals:', e);
      return cached || null;
    } finally {
      this.isSyncing = false;
    }
  },

  // Retorna se determinado dia da semana + hora é um horário habitual aprendido do Garmin
  getHabitualMatch(dateStr, hour) {
    const data = this.getActiveData();
    if (!data || !data.habitualSlots || !data.habitualSlots.length) return null;
    const dow = new Date(`${dateStr}T12:00:00`).getDay();
    return data.habitualSlots.find(s => s.dow === dow && hour >= s.hour && hour < s.hour + 2) || null;
  },

  // Retorna slots habituais daquele dia específico (para destacar na aba Semana)
  getDayHabitualSlots(dateStr) {
    const data = this.getActiveData();
    if (!data || !data.habitualSlots || !data.habitualSlots.length) return [];
    const dow = new Date(`${dateStr}T12:00:00`).getDay();
    return data.habitualSlots.filter(s => s.dow === dow);
  },

  // Dataset realista de demonstração (baseado em um ciclista em Floripa chegando nos primeiros 40 km)
  getPreviewDataset() {
    const Utils = window.FloripaVelo.Utils;
    const dateOff = d => {
      const dt = new Date();
      dt.setDate(dt.getDate() - d);
      return Utils.dateToString(dt);
    };

    const days42 = [];
    const rideOffsets = {
      1: { km: 40.2, badge: 'empolgou' },
      4: { km: 16.5, badge: 'na_paz' },
      7: { km: 22.0, badge: 'na_paz' },
      10: { km: 14.2, badge: 'na_paz' },
      14: { km: 28.4, badge: 'empolgou' },
      18: { km: 15.0, badge: 'na_paz' },
      21: { km: 19.6, badge: 'na_paz' },
      25: { km: 12.8, badge: 'na_paz' },
      29: { km: 24.0, badge: 'no_talo' },
      34: { km: 14.0, badge: 'na_paz' },
      38: { km: 11.5, badge: 'na_paz' }
    };
    for (let i = 41; i >= 0; i--) {
      const hit = rideOffsets[i];
      days42.push({
        date: dateOff(i),
        km: hit ? hit.km : 0,
        badge: hit ? hit.badge : null
      });
    }

    const rides = [
      {
        id: 'demo_40k',
        name: 'Beira-Mar + Aeroporto (Primeiros 40 km)',
        date: dateOff(1),
        startLocal: `${dateOff(1)}T07:15:00`,
        startHour: 7,
        dow: new Date(`${dateOff(1)}T12:00:00`).getDay(),
        km: 40.2,
        movingMin: 124,
        elevGain: 92,
        avgSpeed: 19.4,
        adjSpeed: 21.3,
        windDelta: 1.9,
        avgHr: 154,
        maxHr: 176,
        weather: { wind: 17, maxWind: 21, dir: 185, dirShort: 'S', sens: 24, headwindPct: 46 },
        effort: { levePct: 36, modPct: 38, fortePct: 26, badge: 'empolgou', badgeLabel: 'Empolgou' },
        cardiacDrift: 9.4,
        motorEff: 13.8,
        quarters: [
          { label: 'Q1', speed: 21.2, adjSpeed: 22.0, hr: 146, windTag: 'neutro' },
          { label: 'Q2', speed: 18.6, adjSpeed: 21.4, hr: 152, windTag: 'contra' },
          { label: 'Q3', speed: 19.8, adjSpeed: 21.1, hr: 157, windTag: 'a favor' },
          { label: 'Q4', speed: 18.0, adjSpeed: 20.5, hr: 162, windTag: 'contra' }
        ],
        segments: [
          { id: 'bm_norte', nome: 'Beira-Mar Norte', speed: 20.4, adjSpeed: 21.8, hr: 146, wind: 16 },
          { id: 'expressa_sul', nome: 'Via Expressa Sul', speed: 19.1, adjSpeed: 21.5, hr: 156, wind: 21 },
          { id: 'aeroporto', nome: 'Boulevard 14/32 (Aeroporto)', speed: 18.8, adjSpeed: 20.9, hr: 159, wind: 21 }
        ],
        mapCoords: [
          [-27.5849, -48.5495], [-27.5836, -48.5432], [-27.5832, -48.5364], [-27.5825, -48.5295],
          [-27.5849, -48.5495], [-27.5924, -48.5594], [-27.6032, -48.5458], [-27.6218, -48.5335],
          [-27.6425, -48.5240], [-27.6545, -48.5278], [-27.6615, -48.5360], [-27.6708, -48.5472]
        ],
        chronicle: 'Passou por Beira-Mar Norte e Via Expressa Sul. O vento (21 km/h de S) segurou cerca de 1.9 km/h na média — ritmo real equivalente a 21.3 km/h sem vento. Ritmo empolgado com deriva cardíaca de +9.4% na 2ª metade — segurar um pouco mais no início deixa o final bem mais leve.'
      },
      {
        id: 'demo_bm',
        name: 'Giro Solto · Beira-Mar & Ponte',
        date: dateOff(4),
        startLocal: `${dateOff(4)}T18:20:00`,
        startHour: 18,
        dow: new Date(`${dateOff(4)}T12:00:00`).getDay(),
        km: 16.5,
        movingMin: 52,
        elevGain: 45,
        avgSpeed: 19.0,
        adjSpeed: 19.8,
        windDelta: 0.8,
        avgHr: 138,
        maxHr: 156,
        weather: { wind: 12, maxWind: 14, dir: 45, dirShort: 'NE', sens: 23, headwindPct: 38 },
        effort: { levePct: 74, modPct: 22, fortePct: 4, badge: 'na_paz', badgeLabel: 'Na Paz' },
        cardiacDrift: 3.2,
        motorEff: 14.3,
        quarters: [
          { label: 'Q1', speed: 18.2, adjSpeed: 19.5, hr: 134, windTag: 'contra' },
          { label: 'Q2', speed: 18.9, adjSpeed: 19.8, hr: 138, windTag: 'neutro' },
          { label: 'Q3', speed: 19.6, adjSpeed: 20.0, hr: 140, windTag: 'a favor' },
          { label: 'Q4', speed: 19.4, adjSpeed: 19.9, hr: 141, windTag: 'a favor' }
        ],
        segments: [
          { id: 'bm_norte', nome: 'Beira-Mar Norte', speed: 19.4, adjSpeed: 20.2, hr: 137, wind: 12 },
          { id: 'ponte', nome: 'Ponte Hercílio Luz', speed: 17.5, adjSpeed: 18.8, hr: 142, wind: 14 },
          { id: 'bm_cont', nome: 'Beira-Mar Continental', speed: 19.8, adjSpeed: 20.1, hr: 136, wind: 11 }
        ],
        mapCoords: [
          [-27.5825, -48.5295], [-27.5836, -48.5432], [-27.5882, -48.5546], [-27.5940, -48.5656],
          [-27.5935, -48.5744], [-27.5888, -48.5812], [-27.5802, -48.5865], [-27.5752, -48.5868]
        ],
        chronicle: 'Passou por Beira-Mar Norte e Ponte Hercílio Luz. Clima colaborou: vento calmo (12 km/h) e sensação de 23°. Fôlego sobrando até o fim (deriva de apenas 3.2%) — construção de base perfeita.'
      },
      {
        id: 'demo_cont',
        name: 'Manhã na Continental',
        date: dateOff(7),
        startLocal: `${dateOff(7)}T07:05:00`,
        startHour: 7,
        dow: new Date(`${dateOff(7)}T12:00:00`).getDay(),
        km: 22.0,
        movingMin: 71,
        elevGain: 58,
        avgSpeed: 18.6,
        adjSpeed: 19.5,
        windDelta: 0.9,
        avgHr: 144,
        maxHr: 162,
        weather: { wind: 14, maxWind: 16, dir: 35, dirShort: 'NE', sens: 21, headwindPct: 42 },
        effort: { levePct: 62, modPct: 30, fortePct: 8, badge: 'na_paz', badgeLabel: 'Na Paz' },
        cardiacDrift: 4.8,
        motorEff: 13.5,
        quarters: [
          { label: 'Q1', speed: 18.0, adjSpeed: 19.2, hr: 139, windTag: 'contra' },
          { label: 'Q2', speed: 18.4, adjSpeed: 19.5, hr: 143, windTag: 'neutro' },
          { label: 'Q3', speed: 19.1, adjSpeed: 19.7, hr: 146, windTag: 'a favor' },
          { label: 'Q4', speed: 18.9, adjSpeed: 19.6, hr: 148, windTag: 'a favor' }
        ],
        segments: [
          { id: 'bm_norte', nome: 'Beira-Mar Norte', speed: 18.6, adjSpeed: 19.4, hr: 145, wind: 14 },
          { id: 'ponte', nome: 'Ponte Hercílio Luz', speed: 17.2, adjSpeed: 18.1, hr: 148, wind: 16 },
          { id: 'bm_cont', nome: 'Beira-Mar Continental', speed: 19.1, adjSpeed: 19.8, hr: 143, wind: 13 }
        ],
        mapCoords: [
          [-27.5849, -48.5495], [-27.5940, -48.5656], [-27.5935, -48.5744], [-27.5888, -48.5812],
          [-27.5852, -48.5852], [-27.5752, -48.5868], [-27.5948, -48.6062], [-27.6085, -48.6152]
        ],
        chronicle: 'Passou por Beira-Mar Norte e Ponte Hercílio Luz. O vento (16 km/h de NE) segurou cerca de 0.9 km/h na média. Ritmo controlado na zona leve (62% base): é exatamente isso que faz evoluir sem desgaste.'
      }
    ];

    const unlockedMap = {
      bm_norte: {
        visits: 9, firstDate: dateOff(38),
        firstPass: { date: dateOff(38), speed: 18.1, adjSpeed: 18.5, hr: 154, wind: 10 },
        latestPass: { date: dateOff(1), speed: 20.4, adjSpeed: 21.8, hr: 146, wind: 16 },
        hrDelta: -8, windDelta: 6
      },
      ponte: {
        visits: 5, firstDate: dateOff(29),
        firstPass: { date: dateOff(29), speed: 16.4, adjSpeed: 17.0, hr: 158, wind: 12 },
        latestPass: { date: dateOff(4), speed: 17.5, adjSpeed: 18.8, hr: 142, wind: 14 },
        hrDelta: -16, windDelta: 2
      },
      bm_cont: {
        visits: 4, firstDate: dateOff(25),
        firstPass: { date: dateOff(25), speed: 17.8, adjSpeed: 18.2, hr: 151, wind: 9 },
        latestPass: { date: dateOff(4), speed: 19.8, adjSpeed: 20.1, hr: 136, wind: 11 },
        hrDelta: -15, windDelta: 2
      },
      expressa_sul: {
        visits: 2, firstDate: dateOff(14),
        firstPass: { date: dateOff(14), speed: 18.2, adjSpeed: 19.6, hr: 161, wind: 16 },
        latestPass: { date: dateOff(1), speed: 19.1, adjSpeed: 21.5, hr: 156, wind: 21 },
        hrDelta: -5, windDelta: 5
      },
      aeroporto: {
        visits: 1, firstDate: dateOff(1),
        firstPass: { date: dateOff(1), speed: 18.8, adjSpeed: 20.9, hr: 159, wind: 21 },
        latestPass: null, hrDelta: null, windDelta: null
      }
    };

    const passport = window.FloripaVelo.Config.PASSPORT_SEGMENTS_FLORIPA.map(seg => {
      const hit = unlockedMap[seg.id];
      return {
        id: seg.id,
        nome: seg.nome,
        regiao: seg.regiao,
        unlocked: !!hit,
        visits: hit ? hit.visits : 0,
        firstDate: hit ? hit.firstDate : null,
        firstPass: hit ? hit.firstPass : null,
        latestPass: hit ? hit.latestPass : null,
        hrDelta: hit ? hit.hrDelta : null,
        windDelta: hit ? hit.windDelta : null
      };
    });

    return {
      ok: true,
      isPreview: true,
      syncedAt: new Date().toISOString(),
      athlete: { name: 'Modo Prévia', maxHr: 188 },
      rides,
      totalRides90d: 11,
      consistency: { days42, activeDays: 11, naPazPct: 73, fortePct: 27 },
      efficiencyTrend: [
        { date: dateOff(34), km: 14.0, eff: 11.9, adjSpeed: 18.2, avgHr: 153, badge: 'na_paz' },
        { date: dateOff(25), km: 12.8, eff: 12.4, adjSpeed: 18.6, avgHr: 150, badge: 'na_paz' },
        { date: dateOff(14), km: 28.4, eff: 12.9, adjSpeed: 20.1, avgHr: 156, badge: 'empolgou' },
        { date: dateOff(7), km: 22.0, eff: 13.5, adjSpeed: 19.5, avgHr: 144, badge: 'na_paz' },
        { date: dateOff(4), km: 16.5, eff: 14.3, adjSpeed: 19.8, avgHr: 138, badge: 'na_paz' },
        { date: dateOff(1), km: 40.2, eff: 13.8, adjSpeed: 21.3, avgHr: 154, badge: 'empolgou' }
      ],
      passport,
      habitualSlots: [
        { dow: 6, hour: 6, count: 4 },
        { dow: 2, hour: 18, count: 3 },
        { dow: 4, hour: 18, count: 3 }
      ],
      calibration: { baseSpeedKmh: 20.2, sampleCount: 6 },
      recentLoad: {
        hasAlert: true,
        hoursAgo: 20,
        lastKm: 40.2,
        lastBadge: 'Empolgou',
        message: 'Último pedal recente (40.2 km · Empolgou): hoje vale um giro leve de 35–45 min solto para o corpo absorver o esforço.'
      },
      milestones: {
        maxKm: { km: 40.2, date: dateOff(1) },
        maxMin: { min: 124, date: dateOff(1) },
        maxWind: { wind: 21, date: dateOff(1) },
        bestDrift: { drift: 3.2, km: 16.5, date: dateOff(4) }
      }
    };
  }
};
