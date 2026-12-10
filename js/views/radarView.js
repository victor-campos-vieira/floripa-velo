/**
 * ============================================================================
 * FLORIPA VELO - VIEW: RADAR (MAPA LIMPO EM 3 MODOS EXCLUSIVOS)
 * - 1 camada limpa por vez (sem poluição): Chuva ao vivo | Ciclovias | Vento
 * - Mapa base OpenStreetMap gratuito (sem API key)
 * - Sem câmeras externas e sem lista de 7 regiões sobrando
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};
window.FloripaVelo.Views = window.FloripaVelo.Views || {};

window.FloripaVelo.Views.Radar = {
  map: null,
  activeMode: 'rain', // 'rain' | 'bikes' | 'wind' (1 modo limpo por vez)
  rainHost: '',
  rainFrames: [],
  rainTileLayers: {},
  currentFrameIdx: 0,
  animTimer: null,
  isPlaying: false,

  bikeGroup: null,
  windGroup: null,
  userMarker: null,
  islandData: [],
  osmLoaded: false,
  osmWayCount: 0,

  onShow() {
    this.render();
    setTimeout(() => {
      if (!this.map) {
        this.initMap();
      } else {
        this.map.invalidateSize();
      }
    }, 60);
  },

  render() {
    const el = window.FloripaVelo.Utils.$('#v-radar');
    const config = window.FloripaVelo.State.config;
    if (!el || !config) return;

    if (!el.querySelector('#radar-map')) {
      el.innerHTML = `
        <div class="top-bar">
          <div>
            <h1>Radar <b>Ilha</b></h1>
            <div class="sub">Mapa limpo de Floripa: escolha uma camada por vez.</div>
          </div>
          <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.open()">Ajustes</button>
        </div>

        <div class="card" style="margin-top:12px;padding:12px">
          <div class="radar-toggles" role="tablist" aria-label="Modo do mapa">
            <button type="button" id="rt-rain" class="radar-toggle on" onclick="window.FloripaVelo.Views.Radar.setMode('rain')">
              Chuva
            </button>
            <button type="button" id="rt-bikes" class="radar-toggle" onclick="window.FloripaVelo.Views.Radar.setMode('bikes')">
              Ciclovias
            </button>
            <button type="button" id="rt-wind" class="radar-toggle" onclick="window.FloripaVelo.Views.Radar.setMode('wind')">
              Vento
            </button>
          </div>

          <div class="radar-map-wrap">
            <div id="radar-map" class="radar-map radar-map-tall"></div>
            <button type="button" class="radar-center-btn" onclick="window.FloripaVelo.Views.Radar.centerOnUser()" title="Centralizar no meu ponto">
              Meu Local
            </button>
          </div>

          <!-- Rodapé contextual do modo CHUVA -->
          <div id="radar-panel-rain">
            <div class="radar-anim-bar">
              <button type="button" id="radar-play-btn" class="btn k sm" onclick="window.FloripaVelo.Views.Radar.togglePlay()">
                Play
              </button>
              <input type="range" id="radar-slider" class="radar-slider" min="0" max="0" value="0"
                     oninput="window.FloripaVelo.Views.Radar.setFrame(+this.value)">
              <span id="radar-time-lbl" class="radar-time-lbl">Carregando…</span>
            </div>
            <div class="sub" style="font-size:11.5px;margin-top:8px;color:var(--mut)">
              Radar real das últimas 2h. Sem manchas azuis sobre Floripa = sem chuva detectada.
            </div>
          </div>

          <!-- Rodapé contextual do modo CICLOVIAS -->
          <div id="radar-panel-bikes" hidden>
            <div class="radar-legend">
              <span><i class="rl-line seg"></i> Ciclovia segregada</span>
              <span><i class="rl-line mix"></i> Ciclofaixa / mista</span>
            </div>
            <div id="radar-osm-status" class="sub" style="font-size:11.5px;margin-top:6px;color:var(--mut)">
              Toque em qualquer linha no mapa para ver o nome da via.
            </div>
          </div>

          <!-- Rodapé contextual do modo VENTO -->
          <div id="radar-panel-wind" hidden>
            <div class="chart-legend" style="margin-top:10px">
              <span><i class="lg-sq bom"></i> Calmo</span>
              <span><i class="lg-sq ok"></i> Atenção</span>
              <span><i class="lg-sq ruim"></i> Forte</span>
            </div>
            <div class="sub" style="font-size:11.5px;margin-top:6px;color:var(--mut)">
              Setas apontam para onde o vento sopra (km/h). Toque em uma seta para ver rajadas e chuva.
            </div>
          </div>
        </div>
      `;
    }

    if (this.map && this.userMarker) {
      this.userMarker.setLatLng([config.lat, config.lng]);
    }
  },

  initMap() {
    if (typeof L === 'undefined') return;

    const config = window.FloripaVelo.State.config || window.FloripaVelo.Config.DEFAULT_USER_CONFIG;
    this.map = L.map('radar-map', {
      center: [config.lat || -27.595, config.lng || -48.548],
      zoom: 12,
      minZoom: 9,
      maxZoom: 16,
      zoomControl: true,
      attributionControl: true
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
      className: 'base-tiles-mono'
    }).addTo(this.map);

    this.bikeGroup = L.layerGroup();
    this.windGroup = L.layerGroup();

    const userIcon = L.divIcon({
      className: 'user-pin-wrap',
      html: `<div class="user-pin">VOCÊ</div>`,
      iconSize: [44, 20],
      iconAnchor: [22, 10]
    });
    this.userMarker = L.marker([config.lat, config.lng], { icon: userIcon, zIndexOffset: 800 }).addTo(this.map);

    // Prepara ciclovias em background e aplica o modo ativo limpo
    this.drawBaseBikeLanes();
    this.applyActiveMode();
    this.refreshLiveLayers(false);
  },

  centerOnUser() {
    const config = window.FloripaVelo.State.config;
    if (this.map && config) {
      this.map.flyTo([config.lat, config.lng], 13, { duration: 0.6 });
    }
  },

  setMode(mode) {
    if (this.activeMode === mode) return;
    this.activeMode = mode;
    this.applyActiveMode();
  },

  applyActiveMode() {
    const Utils = window.FloripaVelo.Utils;
    ['rain', 'bikes', 'wind'].forEach(m => {
      const btn = Utils.$(`#rt-${m}`);
      const panel = Utils.$(`#radar-panel-${m}`);
      if (btn) btn.classList.toggle('on', m === this.activeMode);
      if (panel) panel.hidden = m !== this.activeMode;
    });

    if (!this.map) return;

    // 1. Limpa todas as camadas antes de exibir só a ativa
    this.stopPlay();
    Object.values(this.rainTileLayers).forEach(tl => tl.setOpacity(0));
    if (this.bikeGroup && this.map.hasLayer(this.bikeGroup)) this.map.removeLayer(this.bikeGroup);
    if (this.windGroup && this.map.hasLayer(this.windGroup)) this.map.removeLayer(this.windGroup);

    // 2. Exibe exclusivamente a camada escolhida
    if (this.activeMode === 'rain') {
      if (this.rainFrames.length) this.setFrame(this.currentFrameIdx);
      else this.loadRainViewer();
    } else if (this.activeMode === 'bikes') {
      this.bikeGroup.addTo(this.map);
      if (!this.osmLoaded) this.loadOsmBikeLanes();
    } else if (this.activeMode === 'wind') {
      this.windGroup.addTo(this.map);
      if (!this.islandData.length) this.loadIslandWind(false);
    }
  },

  async refreshLiveLayers(force = false) {
    if (this.activeMode === 'rain' || !this.rainFrames.length) {
      await this.loadRainViewer();
    }
    if (this.activeMode === 'wind' || force) {
      await this.loadIslandWind(force);
    }
  },

  // ==========================================================================
  // MODO 1: CHUVA AO VIVO (RAINVIEWER PAST 2H)
  // ==========================================================================
  async loadRainViewer() {
    const lbl = window.FloripaVelo.Utils.$('#radar-time-lbl');
    try {
      const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
      if (!res.ok) throw new Error('RainViewer indisponível');
      const data = await res.json();

      this.stopPlay();
      Object.values(this.rainTileLayers).forEach(tl => {
        if (this.map) this.map.removeLayer(tl);
      });
      this.rainTileLayers = {};

      this.rainHost = data.host || 'https://tilecache.rainviewer.com';
      const past = (data.radar && data.radar.past) || [];
      this.rainFrames = past.slice(-12);

      const slider = window.FloripaVelo.Utils.$('#radar-slider');
      if (!this.rainFrames.length) {
        if (lbl) lbl.textContent = 'Sem frames agora';
        return;
      }

      if (slider) {
        slider.min = 0;
        slider.max = this.rainFrames.length - 1;
        slider.value = this.rainFrames.length - 1;
      }

      this.setFrame(this.rainFrames.length - 1);
    } catch (e) {
      if (lbl) lbl.textContent = 'Radar offline';
    }
  },

  setFrame(idx) {
    if (!this.map || !this.rainFrames.length) return;
    const safeIdx = Math.max(0, Math.min(this.rainFrames.length - 1, idx));
    this.currentFrameIdx = safeIdx;

    const slider = window.FloripaVelo.Utils.$('#radar-slider');
    if (slider) slider.value = safeIdx;

    const frame = this.rainFrames[safeIdx];
    const dt = new Date(frame.time * 1000);
    const pad2 = window.FloripaVelo.Utils.pad2;
    const isLatest = safeIdx === this.rainFrames.length - 1;
    const lbl = window.FloripaVelo.Utils.$('#radar-time-lbl');
    if (lbl) {
      lbl.textContent = `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}${isLatest ? ' · AGORA' : ''}`;
    }

    if (this.activeMode !== 'rain') return;

    Object.keys(this.rainTileLayers).forEach(k => {
      this.rainTileLayers[k].setOpacity(+k === safeIdx ? 0.65 : 0);
    });

    if (!this.rainTileLayers[safeIdx]) {
      const tileUrl = `${this.rainHost}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;
      const tl = L.tileLayer(tileUrl, {
        tileSize: 256,
        maxNativeZoom: 7,
        maxZoom: 16,
        opacity: 0.65,
        zIndex: 400,
        attribution: 'Radar: RainViewer'
      });
      tl.addTo(this.map);
      this.rainTileLayers[safeIdx] = tl;
    }
  },

  togglePlay() {
    if (this.isPlaying) {
      this.stopPlay();
    } else {
      if (!this.rainFrames.length) return;
      if (this.activeMode !== 'rain') this.setMode('rain');
      this.isPlaying = true;
      const btn = window.FloripaVelo.Utils.$('#radar-play-btn');
      if (btn) btn.textContent = 'Pausar';

      if (this.currentFrameIdx >= this.rainFrames.length - 1) {
        this.setFrame(0);
      }

      this.animTimer = setInterval(() => {
        const next = (this.currentFrameIdx + 1) % this.rainFrames.length;
        this.setFrame(next);
      }, 750);
    }
  },

  stopPlay() {
    this.isPlaying = false;
    if (this.animTimer) {
      clearInterval(this.animTimer);
      this.animTimer = null;
    }
    const btn = window.FloripaVelo.Utils.$('#radar-play-btn');
    if (btn) btn.textContent = 'Play';
  },

  // ==========================================================================
  // MODO 2: CICLOVIAS REAIS DE FLORIPA (BASE + OVERPASS OSM)
  // ==========================================================================
  drawBikeSegments(segments) {
    if (!this.bikeGroup) return;
    this.bikeGroup.clearLayers();
    const esc = window.FloripaVelo.Utils.esc;

    segments.forEach(seg => {
      if (!seg.coords || seg.coords.length < 2) return;
      const isSeg = seg.tipo === 'segregada';

      if (isSeg) {
        L.polyline(seg.coords, { color: '#0B0B0B', weight: 6, opacity: 0.85, lineCap: 'round' }).addTo(this.bikeGroup);
        L.polyline(seg.coords, { color: '#A8E000', weight: 3.5, opacity: 1, lineCap: 'round' })
          .bindPopup(`<b>${esc(seg.nome || 'Ciclovia segregada')}</b><br>Pista dedicada para bicicletas`)
          .addTo(this.bikeGroup);
      } else {
        L.polyline(seg.coords, { color: '#FF4D00', weight: 3, opacity: 0.9, dashArray: '6, 5', lineCap: 'round' })
          .bindPopup(`<b>${esc(seg.nome || 'Ciclofaixa / Compartilhada')}</b><br>Atenção redobrada com trânsito`)
          .addTo(this.bikeGroup);
      }
    });
  },

  drawBaseBikeLanes() {
    this.drawBikeSegments(window.FloripaVelo.Config.CICLOVIAS_BASE_FLORIPA || []);
  },

  async loadOsmBikeLanes() {
    const statusEl = window.FloripaVelo.Utils.$('#radar-osm-status');
    const CACHE_KEY = 'fv_osm_bikes_v1';

    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.items && parsed.items.length && (Date.now() - parsed.t < 7 * 24 * 3600 * 1000)) {
          this.osmLoaded = true;
          this.osmWayCount = parsed.items.length;
          this.drawBikeSegments(parsed.items);
          if (statusEl) statusEl.textContent = `Malha cicloviária real de Floripa carregada (${parsed.items.length} trechos OSM).`;
          return;
        }
      }
    } catch (e) {}

    if (statusEl) statusEl.textContent = 'Carregando malha completa de ciclovias (OpenStreetMap)…';

    const query = `
      [out:json][timeout:18];
      (
        way["highway"="cycleway"](-27.72,-48.63,-27.42,-48.38);
        way["cycleway"~"^(track|lane|shared_lane|opposite_lane)$"](-27.72,-48.63,-27.42,-48.38);
      );
      out geom;
    `;

    try {
      const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query)
      });
      if (!res.ok) throw new Error('Overpass ocupado');

      const json = await res.json();
      const ways = (json.elements || [])
        .filter(el => el.type === 'way' && el.geometry && el.geometry.length >= 2)
        .map(el => {
          const tags = el.tags || {};
          const isSeg = tags.highway === 'cycleway' || tags.cycleway === 'track';
          const coords = el.geometry.map(pt => [+pt.lat.toFixed(4), +pt.lon.toFixed(4)]);
          return {
            nome: tags.name || (isSeg ? 'Ciclovia segregada' : 'Ciclofaixa'),
            tipo: isSeg ? 'segregada' : 'mista',
            coords
          };
        });

      if (ways.length > 10) {
        this.osmLoaded = true;
        this.osmWayCount = ways.length;
        this.drawBikeSegments(ways);
        try {
          let payload = JSON.stringify({ t: Date.now(), items: ways });
          if (payload.length > 650000) {
            const thinned = ways.map(w => ({
              ...w,
              coords: w.coords.filter((_, i) => i === 0 || i === w.coords.length - 1 || i % 2 === 0)
            }));
            payload = JSON.stringify({ t: Date.now(), items: thinned });
          }
          if (payload.length <= 850000) {
            localStorage.setItem(CACHE_KEY, payload);
          }
        } catch (e) {}
        if (statusEl) statusEl.textContent = `Malha cicloviária real de Floripa carregada (${ways.length} trechos OSM).`;
      }
    } catch (e) {
      if (statusEl) statusEl.textContent = 'Exibindo principais ciclovias de Floripa.';
    }
  },

  // ==========================================================================
  // MODO 3: VENTO AO VIVO NO MAPA
  // ==========================================================================
  async loadIslandWind(force = false) {
    const items = await window.FloripaVelo.Weather.fetchIslandMicroclimates(force);
    this.islandData = items;
    this.renderWindMarkers();
  },

  renderWindMarkers() {
    if (!this.map || !this.windGroup) return;
    this.windGroup.clearLayers();
    const Utils = window.FloripaVelo.Utils;

    this.islandData.forEach(reg => {
      const dirShort = Utils.getWindDirectionShort(reg.d);
      const iconHtml = `
        <div class="wind-badge ${reg.status}">
          <svg viewBox="0 0 24 24" class="wind-arr" style="transform:rotate(${reg.d + 180}deg)">
            <path d="M12 3 L17 15 L12 12.5 L7 15 Z" fill="currentColor"/>
            <line x1="12" y1="12" x2="12" y2="21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
          </svg>
          <span>${reg.v}</span>
        </div>
      `;

      const icon = L.divIcon({
        className: 'wind-marker-wrap',
        html: iconHtml,
        iconSize: [52, 24],
        iconAnchor: [26, 12]
      });

      L.marker([reg.lat, reg.lng], { icon, zIndexOffset: 600 })
        .bindPopup(
          `<b>${Utils.esc(reg.nome)}</b><br>` +
          `Vento: <b>${reg.v} km/h ${dirShort}</b> (rajada ${reg.r} km/h)<br>` +
          `Chuva: <b>${reg.p}%</b>${reg.mm > 0 ? ` (${reg.mm} mm)` : ''} · Sensação ${reg.sens}°`
        )
        .addTo(this.windGroup);
    });
  }
};
