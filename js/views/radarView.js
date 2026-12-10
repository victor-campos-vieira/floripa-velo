/**
 * ============================================================================
 * FLORIPA VELO - VIEW: RADAR (MAPA VIVO DA ILHA + MICROCLIMAS + OLHO NA ILHA)
 * - Radar de chuva animado real (RainViewer past 2h, esquema 2, maxNativeZoom: 7)
 * - Rede real de ciclovias de Floripa (base imediata + upgrade OpenStreetMap Overpass)
 * - Setas de vento ao vivo + ranking de microclimas nas 7 regiões de Floripa
 * - Painel "Olho na Ilha" com câmeras públicas ao vivo verificadas
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};
window.FloripaVelo.Views = window.FloripaVelo.Views || {};

window.FloripaVelo.Views.Radar = {
  map: null,
  layers: {
    rain: true,
    bikes: true,
    wind: true
  },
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

  // Chamado quando a aba Radar fica visível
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

  // Renderiza o layout da aba apenas uma vez para preservar a instância do Leaflet
  render() {
    const el = window.FloripaVelo.Utils.$('#v-radar');
    const config = window.FloripaVelo.State.config;
    const Config = window.FloripaVelo.Config;
    const { esc } = window.FloripaVelo.Utils;
    if (!el || !config) return;

    if (!el.querySelector('#radar-map')) {
      el.innerHTML = `
        <div class="top-bar">
          <div>
            <h1>Radar <b>Ilha</b></h1>
            <div class="sub">Chuva ao vivo, ciclovias reais e vento nas regiões de Floripa.</div>
          </div>
          <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.open()">Ajustes</button>
        </div>

        <!-- CARD DO MAPA VIVO -->
        <div class="card" style="margin-top:12px;padding:12px">
          <div class="radar-toggles" role="group" aria-label="Camadas do mapa">
            <button type="button" id="rt-rain" class="radar-toggle on" onclick="window.FloripaVelo.Views.Radar.toggleLayer('rain')">
              Chuva ao vivo
            </button>
            <button type="button" id="rt-bikes" class="radar-toggle on" onclick="window.FloripaVelo.Views.Radar.toggleLayer('bikes')">
              Ciclovias
            </button>
            <button type="button" id="rt-wind" class="radar-toggle on" onclick="window.FloripaVelo.Views.Radar.toggleLayer('wind')">
              Vento Ilha
            </button>
          </div>

          <div class="radar-map-wrap">
            <div id="radar-map" class="radar-map"></div>
            <button type="button" class="radar-center-btn" onclick="window.FloripaVelo.Views.Radar.centerOnUser()" title="Centralizar no meu ponto">
              Meu Local
            </button>
          </div>

          <!-- Controles de animação do Radar de Chuva (últimas 2h) -->
          <div id="radar-anim-bar" class="radar-anim-bar">
            <button type="button" id="radar-play-btn" class="btn k sm" onclick="window.FloripaVelo.Views.Radar.togglePlay()">
              Play
            </button>
            <input type="range" id="radar-slider" class="radar-slider" min="0" max="0" value="0"
                   oninput="window.FloripaVelo.Views.Radar.setFrame(+this.value)">
            <span id="radar-time-lbl" class="radar-time-lbl">Carregando…</span>
          </div>

          <div class="radar-legend">
            <span><i class="rl-line seg"></i> Ciclovia segregada</span>
            <span><i class="rl-line mix"></i> Ciclofaixa / mista</span>
            <span><i class="rl-dot rain"></i> Chuva (radar)</span>
          </div>
          <div id="radar-osm-status" class="sub" style="font-size:11px;margin-top:4px;color:var(--mut)">
            Mapa interativo pronto · arraste ou dê zoom para explorar Floripa.
          </div>
        </div>

        <!-- MICROCLIMAS DA ILHA AGORA -->
        <div class="card" id="radar-microclimates">
          <div class="lbl">Microclimas de Floripa · Agora</div>
          <div class="sub">Carregando vento e chuva das 7 regiões da Ilha…</div>
        </div>

        <!-- OLHO NA ILHA: CÂMERAS AO VIVO -->
        <div class="card">
          <div class="lbl">Olho na Ilha · Câmeras ao Vivo</div>
          <div class="sub" style="margin-bottom:10px">
            Confira com o próprio olho se o céu abriu, se o asfalto secou ou o movimento na orla:
          </div>
          <div class="cam-list">
            ${(Config.CAMERAS_FLORIPA || []).map(cam => `
              <a class="cam-item" href="${esc(cam.url)}" target="_blank" rel="noopener noreferrer">
                <div class="cam-info">
                  <b>${esc(cam.nome)}</b>
                  <span>${esc(cam.regiao)}</span>
                </div>
                <span class="tag" style="margin:0;flex:none">${esc(cam.tipo)}</span>
              </a>
            `).join('')}
          </div>
        </div>
      `;
    }

    this.renderMicroclimates();
    if (this.map && this.userMarker) {
      this.userMarker.setLatLng([config.lat, config.lng]);
    }
  },

  initMap() {
    if (typeof L === 'undefined') {
      const st = window.FloripaVelo.Utils.$('#radar-osm-status');
      if (st) st.textContent = 'Mapa indisponível offline. Conecte-se à internet para carregar o radar.';
      return;
    }

    const config = window.FloripaVelo.State.config || window.FloripaVelo.Config.DEFAULT_USER_CONFIG;
    this.map = L.map('radar-map', {
      center: [config.lat || -27.595, config.lng || -48.548],
      zoom: 12,
      minZoom: 9,
      maxZoom: 16,
      zoomControl: true,
      attributionControl: true
    });

    // Mapa base minimalista Carto Positron (combina com a estética papel/preto do Floripa Velo)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(this.map);

    this.bikeGroup = L.layerGroup().addTo(this.map);
    this.windGroup = L.layerGroup().addTo(this.map);

    // Marcador do ponto de partida do usuário
    const userIcon = L.divIcon({
      className: 'user-pin-wrap',
      html: `<div class="user-pin">VOCÊ</div>`,
      iconSize: [44, 20],
      iconAnchor: [22, 10]
    });
    this.userMarker = L.marker([config.lat, config.lng], { icon: userIcon, zIndexOffset: 800 }).addTo(this.map);

    // Carrega as 3 camadas ao vivo em paralelo
    this.drawBaseBikeLanes();
    this.loadOsmBikeLanes();
    this.refreshLiveLayers(false);
  },

  centerOnUser() {
    const config = window.FloripaVelo.State.config;
    if (this.map && config) {
      this.map.flyTo([config.lat, config.lng], 13, { duration: 0.6 });
    }
  },

  focusRegion(lat, lng) {
    if (this.map) {
      this.map.flyTo([lat, lng], 13, { duration: 0.6 });
      const view = window.FloripaVelo.Utils.$('#v-radar');
      if (view) view.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },

  toggleLayer(name) {
    this.layers[name] = !this.layers[name];
    const btn = window.FloripaVelo.Utils.$(`#rt-${name}`);
    if (btn) btn.classList.toggle('on', this.layers[name]);

    if (!this.map) return;

    if (name === 'rain') {
      const animBar = window.FloripaVelo.Utils.$('#radar-anim-bar');
      if (animBar) animBar.style.display = this.layers.rain ? 'flex' : 'none';
      if (!this.layers.rain) {
        this.stopPlay();
        Object.values(this.rainTileLayers).forEach(tl => tl.setOpacity(0));
      } else if (this.rainFrames.length) {
        this.setFrame(this.currentFrameIdx);
      } else {
        this.loadRainViewer();
      }
    } else if (name === 'bikes') {
      if (this.layers.bikes) this.bikeGroup.addTo(this.map);
      else this.map.removeLayer(this.bikeGroup);
    } else if (name === 'wind') {
      if (this.layers.wind) this.windGroup.addTo(this.map);
      else this.map.removeLayer(this.windGroup);
    }
  },

  async refreshLiveLayers(force = false) {
    await Promise.all([
      this.loadRainViewer(),
      this.loadIslandWind(force)
    ]);
  },

  // ==========================================================================
  // 1. RADAR DE CHUVA AO VIVO (RAINVIEWER FREE TIER 2026: past 2h, scheme 2, maxNativeZoom 7)
  // ==========================================================================
  async loadRainViewer() {
    const lbl = window.FloripaVelo.Utils.$('#radar-time-lbl');
    try {
      const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
      if (!res.ok) throw new Error('RainViewer indisponível');
      const data = await res.json();

      this.stopPlay();
      // Remove layers anteriores se existirem
      Object.values(this.rainTileLayers).forEach(tl => {
        if (this.map) this.map.removeLayer(tl);
      });
      this.rainTileLayers = {};

      this.rainHost = data.host || 'https://tilecache.rainviewer.com';
      const past = (data.radar && data.radar.past) || [];
      this.rainFrames = past.slice(-12); // últimas ~2 horas de 10 em 10 min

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
      console.warn('Erro ao carregar radar RainViewer:', e);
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

    if (!this.layers.rain) return;

    // Esconde os outros frames e exibe o atual (zero piscada!)
    Object.keys(this.rainTileLayers).forEach(k => {
      this.rainTileLayers[k].setOpacity(+k === safeIdx ? 0.65 : 0);
    });

    if (!this.rainTileLayers[safeIdx]) {
      // Esquema 2 (Universal Blue) + PNG + maxNativeZoom: 7 (regra gratuita RainViewer 2026)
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
      if (!this.layers.rain) this.toggleLayer('rain');
      this.isPlaying = true;
      const btn = window.FloripaVelo.Utils.$('#radar-play-btn');
      if (btn) btn.textContent = 'Pausar';

      // Começa do início das últimas 2h se estiver no último frame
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
  // 2. CICLOVIAS REAIS DE FLORIPA (BASE IMEDIATA + UPGRADE OVERPASS OSM)
  // ==========================================================================
  drawBikeSegments(segments) {
    if (!this.bikeGroup) return;
    this.bikeGroup.clearLayers();
    const esc = window.FloripaVelo.Utils.esc;

    segments.forEach(seg => {
      if (!seg.coords || seg.coords.length < 2) return;
      const isSeg = seg.tipo === 'segregada';

      if (isSeg) {
        // Borda escura para contraste suíço sobre o mapa claro
        L.polyline(seg.coords, {
          color: '#0B0B0B',
          weight: 6,
          opacity: 0.85,
          lineCap: 'round'
        }).addTo(this.bikeGroup);

        L.polyline(seg.coords, {
          color: '#A8E000',
          weight: 3.5,
          opacity: 1,
          lineCap: 'round'
        })
          .bindPopup(`<b>${esc(seg.nome || 'Ciclovia segregada')}</b><br>Pista dedicada para bicicletas`)
          .addTo(this.bikeGroup);
      } else {
        L.polyline(seg.coords, {
          color: '#FF4D00',
          weight: 3,
          opacity: 0.9,
          dashArray: '6, 5',
          lineCap: 'round'
        })
          .bindPopup(`<b>${esc(seg.nome || 'Ciclofaixa / Compartilhada')}</b><br>Atenção redobrada com trânsito`)
          .addTo(this.bikeGroup);
      }
    });
  },

  drawBaseBikeLanes() {
    const base = window.FloripaVelo.Config.CICLOVIAS_BASE_FLORIPA || [];
    this.drawBikeSegments(base);
  },

  async loadOsmBikeLanes() {
    const statusEl = window.FloripaVelo.Utils.$('#radar-osm-status');
    const CACHE_KEY = 'fv_osm_bikes_v1';

    // 1. Verifica cache local de 7 dias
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

    // 2. Consulta Overpass API em segundo plano (Florianópolis + São José)
    if (statusEl) statusEl.textContent = 'Carregando malha completa de ciclovias de Floripa (OpenStreetMap)…';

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
          // Compacta coordenadas mantendo precisão de ~11m (4 casas decimais)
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
          // Guarda contra limite do localStorage no Safari iOS (~5 MB)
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
      } else if (statusEl) {
        statusEl.textContent = 'Exibindo principais ciclovias de Floripa.';
      }
    } catch (e) {
      if (statusEl) statusEl.textContent = 'Exibindo principais corredores cicloviários de Floripa.';
    }
  },

  // ==========================================================================
  // 3. VENTO AO VIVO NA ILHA + RANKING DE MICROCLIMAS
  // ==========================================================================
  async loadIslandWind(force = false) {
    const items = await window.FloripaVelo.Weather.fetchIslandMicroclimates(force);
    this.islandData = items;
    this.renderWindMarkers();
    this.renderMicroclimates();
  },

  renderWindMarkers() {
    if (!this.map || !this.windGroup) return;
    this.windGroup.clearLayers();
    const Utils = window.FloripaVelo.Utils;

    this.islandData.forEach(reg => {
      const dirShort = Utils.getWindDirectionShort(reg.d);
      // Seta aponta para onde o vento está soprando (d + 180)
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
  },

  renderMicroclimates() {
    const box = window.FloripaVelo.Utils.$('#radar-microclimates');
    if (!box) return;
    const Utils = window.FloripaVelo.Utils;
    const { esc } = Utils;

    if (!this.islandData || !this.islandData.length) {
      box.innerHTML = `
        <div class="lbl">Microclimas de Floripa · Agora</div>
        <div class="sub">Carregando condições ao vivo das 7 regiões da Ilha…</div>
      `;
      return;
    }

    const sorted = [...this.islandData].sort((a, b) => a.score - b.score);
    const pillLbl = { bom: 'Bom', ok: 'Atenção', ruim: 'Evite' };

    box.innerHTML = `
      <div class="lbl">Onde na Ilha está melhor agora?</div>
      <div class="sub" style="margin-bottom:10px">
        Ranking ao vivo das 7 regiões de Floripa. Toque em uma região para focar no mapa acima:
      </div>
      ${sorted.map((reg, idx) => `
        <button type="button" class="micro-row" onclick="window.FloripaVelo.Views.Radar.focusRegion(${reg.lat}, ${reg.lng})">
          <div class="micro-left">
            <div class="micro-name">
              <span class="micro-rank">${idx + 1}</span>
              <b>${esc(reg.nome)}</b>
            </div>
            <div class="micro-meta">
              Vento <b>${reg.v} km/h ${Utils.getWindDirectionShort(reg.d)}</b>
              · Chuva ${reg.p}%
              · ${reg.sens}°
            </div>
          </div>
          <span class="pill ${reg.status}" style="margin:0;padding:4px 8px;font-size:9.5px">${pillLbl[reg.status]}</span>
        </button>
      `).join('')}
    `;
  }
};
