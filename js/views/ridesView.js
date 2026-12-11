/**
 * ============================================================================
 * FLORIPA VELO - VIEW: PEDAIS (PÓS-PEDAL TRADUZIDO + MAPA REAL DAS SUAS ROTAS)
 * - Linguagem traduzida e limpa (sem paredão de números)
 * - Detalhes técnicos (Pacing Q1–Q4 & barra de zonas) sob demanda
 * - Mapa real escuro (OSM sem API key) acendendo em Volt Neon APENAS suas rotas reais
 * - Comparador "Mesmo Lugar" exibido somente para trechos que você realmente repetiu
 * - Consistência Sem Culpa (6 semanas) + Eficiência Real do Motor
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};
window.FloripaVelo.Views = window.FloripaVelo.Views || {};

window.FloripaVelo.Views.Rides = {
  selectedRideIdx: 0,
  showTechDetails: false,
  mapScope: 'all', // 'all' | 'selected'
  map: null,
  tracksGroup: null,

  onShow() {
    this.render();
    setTimeout(() => {
      this.ensureMapAndTracks();
    }, 60);
  },

  selectRide(idx) {
    this.selectedRideIdx = idx;
    this.showTechDetails = false;
    this.renderContent();
    this.drawMapTracks();
  },

  toggleTechDetails() {
    this.showTechDetails = !this.showTechDetails;
    this.renderContent();
  },

  setRideFeel(rideId, feel) {
    const cur = window.FloripaVelo.State.getRideNote(rideId);
    const nextFeel = cur.feel === feel ? '' : feel;
    window.FloripaVelo.State.setRideNote(rideId, { feel: nextFeel });
    this.renderContent();
  },

  saveRideNoteInput(rideId, value) {
    window.FloripaVelo.State.setRideNote(rideId, { note: String(value || '').trim() });
    const savedEl = window.FloripaVelo.Utils.$('#diary-saved-tag');
    if (savedEl) {
      savedEl.textContent = 'Salvo no diário';
      setTimeout(() => {
        if (savedEl) savedEl.textContent = '';
      }, 1800);
    }
  },

  setMapScope(scope) {
    if (this.mapScope === scope) return;
    this.mapScope = scope;
    const allBtn = window.FloripaVelo.Utils.$('#rm-all');
    const selBtn = window.FloripaVelo.Utils.$('#rm-sel');
    if (allBtn) allBtn.classList.toggle('on', scope === 'all');
    if (selBtn) selBtn.classList.toggle('on', scope === 'selected');
    this.drawMapTracks();
  },

  enablePreview(flag) {
    window.FloripaVelo.State.garminConfig.previewMode = !!flag;
    window.FloripaVelo.State.save();
    this.selectedRideIdx = 0;
    this.showTechDetails = false;
    this.destroyMap();
    window.FloripaVelo.App.renderAll();
    if (flag) {
      setTimeout(() => this.ensureMapAndTracks(), 60);
    }
  },

  async unlockDirect() {
    const input = window.FloripaVelo.Utils.$('#rGarminPin');
    const msgEl = window.FloripaVelo.Utils.$('#rGarminMsg');
    const pin = input ? input.value.trim() : '';
    if (!pin) {
      if (msgEl) msgEl.textContent = 'Digite seu PIN de acesso.';
      return;
    }

    try {
      if (msgEl) msgEl.textContent = 'Conectando seu Garmin e puxando seus pedais…';
      await window.FloripaVelo.Garmin.unlockWithPin(pin);
      this.selectedRideIdx = 0;
      this.showTechDetails = false;
      this.destroyMap();
      window.FloripaVelo.App.renderAll();
      setTimeout(() => this.ensureMapAndTracks(), 60);
    } catch (e) {
      if (msgEl) msgEl.textContent = `Não foi possível conectar: ${e.message}`;
    }
  },

  async syncNow() {
    const btn = window.FloripaVelo.Utils.$('#btn-sync-garmin');
    if (btn) btn.textContent = 'Sincronizando…';
    await window.FloripaVelo.Garmin.sync(true);
    if (btn) btn.textContent = 'Sincronizar';
    this.selectedRideIdx = 0;
    window.FloripaVelo.App.renderAll();
    setTimeout(() => this.ensureMapAndTracks(), 60);
  },

  destroyMap() {
    if (this.map) {
      this.map.remove();
      this.map = null;
      this.tracksGroup = null;
    }
  },

  ensureMapAndTracks() {
    const mapEl = window.FloripaVelo.Utils.$('#rides-map');
    if (!mapEl || typeof L === 'undefined') return;

    if (!this.map) {
      const config = window.FloripaVelo.State.config || window.FloripaVelo.Config.DEFAULT_USER_CONFIG;
      this.map = L.map('rides-map', {
        center: [config.lat || -27.595, config.lng || -48.548],
        zoom: 12,
        minZoom: 10,
        maxZoom: 16,
        zoomControl: true,
        attributionControl: false
      });

      // OpenStreetMap 100% gratuito sem API key estilizado em modo escuro via CSS
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        className: 'base-tiles-dark'
      }).addTo(this.map);

      this.tracksGroup = L.layerGroup().addTo(this.map);
    } else {
      this.map.invalidateSize();
    }

    this.drawMapTracks();
  },

  drawMapTracks() {
    if (!this.map || !this.tracksGroup) return;
    this.tracksGroup.clearLayers();

    const data = window.FloripaVelo.Garmin.getActiveData();
    const rides = (data && data.rides) || [];
    if (!rides.length) return;

    const safeIdx = Math.min(this.selectedRideIdx, rides.length - 1);
    const allBounds = [];

    // 1. Se scope === 'all', desenha primeiro todos os outros pedais em neon suave
    if (this.mapScope === 'all') {
      rides.forEach((r, idx) => {
        if (idx === safeIdx || !r.mapCoords || r.mapCoords.length < 2) return;
        L.polyline(r.mapCoords, {
          color: '#D4FF3A',
          weight: 2.5,
          opacity: 0.38,
          lineCap: 'round',
          lineJoin: 'round'
        }).addTo(this.tracksGroup);
        r.mapCoords.forEach(c => allBounds.push(c));
      });
    }

    // 2. Desenha o pedal selecionado em destaque brilhante por cima
    const activeRide = rides[safeIdx];
    if (activeRide && activeRide.mapCoords && activeRide.mapCoords.length >= 2) {
      const coords = activeRide.mapCoords;
      L.polyline(coords, {
        color: '#0B0B0B',
        weight: 6.5,
        opacity: 0.8,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(this.tracksGroup);

      L.polyline(coords, {
        color: '#D4FF3A',
        weight: 3.8,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(this.tracksGroup);

      // Início (branco) e ponto mais distante/fim (laranja)
      L.circleMarker(coords[0], {
        radius: 5,
        color: '#0B0B0B',
        weight: 2,
        fillColor: '#FFFFFF',
        fillOpacity: 1
      }).addTo(this.tracksGroup);

      L.circleMarker(coords[coords.length - 1], {
        radius: 5,
        color: '#0B0B0B',
        weight: 2,
        fillColor: '#FF4D00',
        fillOpacity: 1
      }).addTo(this.tracksGroup);

      if (this.mapScope === 'selected' || !allBounds.length) {
        coords.forEach(c => allBounds.push(c));
      } else {
        coords.forEach(c => allBounds.push(c));
      }
    }

    if (allBounds.length >= 2) {
      try {
        this.map.fitBounds(allBounds, { padding: [24, 24], maxZoom: 14 });
      } catch (e) {}
    }
  },

  // Render principal: preserva o container #rides-map quando já existe
  render() {
    const el = window.FloripaVelo.Utils.$('#v-pedais');
    const config = window.FloripaVelo.State.config;
    const Garmin = window.FloripaVelo.Garmin;
    const { esc } = window.FloripaVelo.Utils;

    if (!el || !config) return;

    const data = Garmin.getActiveData();
    const isConnected = Garmin.isConfigured();
    const isPreview = Garmin.isPreview();

    // Estado sem dados locais: ou está sincronizando agora, ou aguardando PIN de desbloqueio (1x por aparelho)
    if (!data) {
      this.destroyMap();
      if (isConnected) {
        el.innerHTML = `
          <div class="top-bar">
            <div>
              <h1>Meus <b>Pedais</b></h1>
              <div class="sub">Garmin conectado · buscando seus pedais…</div>
            </div>
            <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.open()">Ajustes</button>
          </div>
          <div class="card" style="margin-top:12px">
            <div class="lbl">${Garmin.lastError ? 'Falha ao sincronizar' : 'Sincronizando Garmin'}</div>
            <div class="sub">${Garmin.lastError ? esc(Garmin.lastError) : 'Baixando seus pedais e cruzando com o vento real de Floripa…'}</div>
            <div class="f" style="margin-top:12px">
              <button type="button" id="btn-sync-garmin" class="btn p" onclick="window.FloripaVelo.Views.Rides.syncNow()">
                Sincronizar Agora
              </button>
            </div>
          </div>
        `;
        return;
      }

      el.innerHTML = `
        <div class="top-bar">
          <div>
            <h1>Meus <b>Pedais</b></h1>
            <div class="sub">Servidor Garmin já configurado · digite seu PIN uma única vez.</div>
          </div>
          <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.open()">Ajustes</button>
        </div>

        <div class="hero" style="margin-top:12px">
          <div class="lbl">Acesso Pessoal · Garmin</div>
          <div style="font:900 ultra-condensed 40px var(--fam);line-height:0.94;text-transform:uppercase;color:var(--volt);margin-top:4px">
            Desbloquear<br>seus pedais
          </div>
          <div class="sub" style="color:#C8C6BE;margin-top:8px;line-height:1.45">
            Digite seu PIN apenas uma vez neste aparelho para manter seus pedais sincronizados automaticamente.
          </div>
          <div class="f" style="margin-top:14px">
            <input id="rGarminPin" type="password" inputmode="numeric" autocomplete="one-time-code"
                   placeholder="Seu PIN"
                   style="flex:1;background:#161616;color:#FFF;border-color:#444"
                   onkeydown="if(event.key==='Enter'){window.FloripaVelo.Views.Rides.unlockDirect()}">
            <button type="button" class="btn p" onclick="window.FloripaVelo.Views.Rides.unlockDirect()">
              Desbloquear
            </button>
          </div>
          <div class="sub" id="rGarminMsg" style="color:var(--volt);margin-top:8px;font-weight:700"></div>
        </div>

        <div class="card">
          <div class="lbl">O que você vê aqui</div>
          <div class="garmin-feats" style="color:var(--ink);margin-top:6px">
            <div><b>Vento real descontado</b> · quanto o vento segurou sua média</div>
            <div><b>Esforço traduzido</b> · base leve, empolgado ou no limite</div>
            <div><b>Mapa vivo das suas rotas</b> · só os caminhos reais onde você pedalou</div>
            <div><b>Antes × Hoje</b> · compara trechos que você repete na Ilha</div>
          </div>
          <div style="margin-top:12px">
            <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Rides.enablePreview(true)">
              Ver Exemplo (40 km)
            </button>
          </div>
        </div>
      `;
      return;
    }

    // Cria esqueleto estável uma vez (preservando #rides-map vivo!)
    if (!el.querySelector('#rides-map')) {
      el.innerHTML = `
        <div class="top-bar">
          <div>
            <h1>Meus <b>Pedais</b></h1>
            <div class="sub" id="rides-subtitle"></div>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" id="btn-sync-garmin" class="btn k sm" ${isConnected ? '' : 'hidden'} onclick="window.FloripaVelo.Views.Rides.syncNow()">Sincronizar</button>
            <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.open()">Ajustes</button>
          </div>
        </div>

        <div id="rides-banner"></div>
        <div id="rides-hero-slot"></div>

        <!-- MAPA REAL DAS SUAS ROTAS DO GARMIN -->
        <div class="card" style="padding:12px">
          <div class="f" style="margin:0 0 8px;justify-content:space-between;align-items:center">
            <div class="lbl" style="margin:0;color:var(--ink)">Onde Você Já Pedalou</div>
            <div class="map-scope-tabs">
              <button type="button" id="rm-all" class="ms-tab ${this.mapScope === 'all' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Rides.setMapScope('all')">Todos</button>
              <button type="button" id="rm-sel" class="ms-tab ${this.mapScope === 'selected' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Rides.setMapScope('selected')">Só este</button>
            </div>
          </div>
          <div class="radar-map-wrap" style="background:#111">
            <div id="rides-map" class="rides-map"></div>
          </div>
          <div id="rides-map-footer"></div>
        </div>

        <!-- CONSISTÊNCIA + EFICIÊNCIA REAL -->
        <div id="rides-evolution-slot"></div>
      `;
    }

    this.renderContent();
    if (this.map) {
      this.drawMapTracks();
    } else if (!el.hidden) {
      setTimeout(() => this.ensureMapAndTracks(), 60);
    }
  },

  // Atualiza apenas os blocos de conteúdo sem recriar o Leaflet
  renderContent() {
    const Garmin = window.FloripaVelo.Garmin;
    const Utils = window.FloripaVelo.Utils;
    const { esc, formatMinutes, formatDateShort } = Utils;
    const data = Garmin.getActiveData();
    if (!data) return;

    const isPreview = Garmin.isPreview();
    const isConnected = Garmin.isConfigured();
    const syncBtn = Utils.$('#btn-sync-garmin');
    if (syncBtn) syncBtn.hidden = !isConnected;
    const subEl = Utils.$('#rides-subtitle');
    if (subEl) {
      subEl.textContent = isPreview
        ? 'Prévia de exemplo · conecte seu Garmin em Ajustes.'
        : 'Leitura traduzida do seu Garmin × vento real de Floripa.';
    }

    const bannerEl = Utils.$('#rides-banner');
    if (bannerEl) {
      if (isPreview) {
        bannerEl.innerHTML = `
          <div class="warn" style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:8px">
            <span><b>Exemplo:</b> toque em Ajustes para puxar seus pedais reais do Garmin.</span>
            <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Rides.enablePreview(false)">Sair</button>
          </div>
        `;
      } else if (Garmin.lastError) {
        bannerEl.innerHTML = `<div class="warn" style="margin-top:12px"><b>Sync pendente:</b> ${esc(Garmin.lastError)}</div>`;
      } else {
        bannerEl.innerHTML = '';
      }
    }

    const rides = data.rides || [];
    const heroSlot = Utils.$('#rides-hero-slot');
    const mapFooter = Utils.$('#rides-map-footer');
    const evoSlot = Utils.$('#rides-evolution-slot');

    if (!rides.length) {
      if (heroSlot) {
        heroSlot.innerHTML = `
          <div class="card" style="margin-top:12px">
            <div class="lbl">Nenhum pedal externo encontrado ainda</div>
            <div class="sub">Assim que um pedal gravado no Garmin sincronizar com o Intervals.icu, o resumo aparece automaticamente aqui.</div>
          </div>
        `;
      }
      if (mapFooter) mapFooter.innerHTML = '';
      if (evoSlot) evoSlot.innerHTML = '';
      return;
    }

    const safeIdx = Math.min(this.selectedRideIdx, rides.length - 1);
    const ride = rides[safeIdx];
    const badgeClass = ride.effort.badge;

    // 3 traduções humanas claras (em vez de um paredão de métricas)
    const windTranslation = ride.windDelta >= 0.5
      ? `Vento de ${ride.weather.maxWind} km/h (${ride.weather.dirShort}) segurou ~${ride.windDelta.toFixed(1)} km/h · seu ritmo real sem vento equivale a <b>${ride.adjSpeed} km/h</b>.`
      : ride.windDelta <= -0.5
        ? `Vento de ${ride.weather.maxWind} km/h (${ride.weather.dirShort}) ajudou na média · sem vento equivale a <b>${ride.adjSpeed} km/h</b>.`
        : `Vento leve (${ride.weather.wind} km/h) · média de <b>${ride.avgSpeed} km/h</b> reflete fielmente seu ritmo.`;

    const z2Cap = ride.effort.z2Ceiling || ride.z2Ceiling || null;
    const z2Text = z2Cap ? `Z1–Z2 até ${z2Cap} bpm` : 'Z1–Z2';
    const aboveEasyPct = Math.min(100, (ride.effort.modPct || 0) + (ride.effort.fortePct || 0));
    const heartTranslation = badgeClass === 'na_paz'
      ? `<b>${ride.effort.levePct}% na base (${z2Text})</b>${ride.avgHr ? ` · média ${ride.avgHr} bpm` : ''} · excelente disciplina para ganhar fôlego sem desgaste.`
      : badgeClass === 'empolgou'
        ? (ride.effort.fortePct >= 15
            ? `<b>${ride.effort.fortePct}% no forte (Z4+)</b>${ride.avgHr ? ` · média ${ride.avgHr} bpm` : ''} · ritmo acima da base; no próximo pedal vale soltar a marcha.`
            : `<b>${aboveEasyPct}% acima da base (${z2Text})</b>${ride.avgHr ? ` · ${ride.avgHr} bpm` : ''} · ritmo animado; no próximo vale segurar um pouco mais leve.`)
        : `<b>${ride.effort.fortePct}% no forte (Z4+)</b>${ride.avgHr ? ` · média ${ride.avgHr} bpm` : ''} · esforço pesado; dê folga ou faça o próximo giro bem solto em Z2.`;

    const driftTxt = ride.cardiacDrift != null
      ? (ride.cardiacDrift > 0 ? `+${ride.cardiacDrift}%` : `${ride.cardiacDrift}%`)
      : '';
    const energyTranslation = ride.cardiacDrift == null
      ? `Pedal abaixo de 40 min — análise de queda de fôlego (deriva) entra em pedais mais longos.`
      : ride.cardiacDrift <= 0
        ? `<b>Terminou ainda mais inteiro (${driftTxt} deriva)</b> · segurou o ritmo até o fim sem o coração disparar.`
        : ride.cardiacDrift <= 5
          ? `<b>Terminou inteiro (${driftTxt} deriva)</b> · seu corpo aguentou a distância com folga do início ao fim.`
          : ride.cardiacDrift <= 8.5
            ? `<b>Cansaço moderado no final (${driftTxt} deriva)</b> · normal em pedais mais longos; mantenha água e ritmo calmo no início.`
            : `<b>Cansaço cobrou na 2ª metade (${driftTxt} deriva)</b> · sinal de saída forte demais ou pouca água/carbo após a 1ª hora.`;

    const diary = window.FloripaVelo.State.getRideNote(ride.id);
    const ps = data.periodStats || null;

    // 1. HERO TRADUZIDO + FILME EM 3 ATOS + DIÁRIO DE 1 TOQUE + DETALHES TÉCNICOS OPCIONAIS
    if (heroSlot) {
      heroSlot.innerHTML = `
        ${rides.length > 1 ? `
          <div class="ride-selector" style="margin-top:12px">
            ${rides.slice(0, 8).map((r, i) => `
              <button type="button" class="ride-pill ${i === safeIdx ? 'on' : ''}"
                      onclick="window.FloripaVelo.Views.Rides.selectRide(${i})">
                <b>${formatDateShort(r.date).split(',')[1]?.trim() || r.date.slice(5)}</b>
                <span>${r.km} km</span>
              </button>
            `).join('')}
          </div>
        ` : ''}

        <div class="hero" style="margin-top:10px">
          <div class="ride-hero-top">
            <div>
              <div class="lbl">${formatDateShort(ride.date)} · ${String(ride.startHour).padStart(2, '0')}h${ride.deviceTemp != null ? ` · ${ride.deviceTemp}° no Garmin` : ''}</div>
              <div class="ride-title">${esc(ride.name)}</div>
            </div>
            <span class="effort-badge ${badgeClass}">${esc(ride.effort.badgeLabel)}</span>
          </div>

          <div class="ride-summary-line">
            <span class="ride-big-km">${ride.km} <span>km</span></span>
            <div class="ride-quick-meta">
              <div><b>${formatMinutes(ride.movingMin)}</b> pedalando${ride.calories ? ` · <b>${ride.calories}</b> kcal` : ''}</div>
              <div><b>${ride.avgSpeed} km/h</b> média${ride.avgHr ? ` · <b>${ride.avgHr}</b> bpm` : ''}</div>
            </div>
          </div>

          <!-- 3 Traduções Diretas -->
          <div class="ride-takeaways">
            <div class="rt-row">
              <span class="rt-tag">Vento</span>
              <div>${windTranslation}</div>
            </div>
            <div class="rt-row">
              <span class="rt-tag ${badgeClass === 'na_paz' ? '' : 'warn'}">Esforço</span>
              <div>${heartTranslation}</div>
            </div>
            <div class="rt-row">
              <span class="rt-tag ${ride.cardiacDrift != null && ride.cardiacDrift > 8.5 ? 'warn' : ''}">Energia</span>
              <div>${energyTranslation}</div>
            </div>
          </div>

          <!-- Filme do Pedal em 3 Atos (Começo · Meio · Final) -->
          ${ride.acts ? `
            <div class="ride-acts">
              <div class="lbl" style="color:#A8A8A0;margin-bottom:6px">Filme do Pedal · 3 Atos</div>
              <div class="act-row"><span>Começo</span><div>${esc(ride.acts.start)}</div></div>
              <div class="act-row"><span>Meio</span><div>${esc(ride.acts.middle)}</div></div>
              <div class="act-row"><span>Final</span><div>${esc(ride.acts.finish)}</div></div>
            </div>
          ` : ''}

          <!-- Diário de 1 Toque (Sensação real + 1 nota curta) -->
          <div class="diary-box">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div class="lbl" style="color:#A8A8A0;margin:0">Diário · Como você se sentiu?</div>
              <span id="diary-saved-tag" class="diary-saved-tag"></span>
            </div>
            <div class="feel-row">
              <button type="button" class="feel-btn ${diary.feel === 'facil' ? 'on' : ''}"
                      onclick="window.FloripaVelo.Views.Rides.setRideFeel('${esc(ride.id)}','facil')">Fácil</button>
              <button type="button" class="feel-btn ${diary.feel === 'medida' ? 'on' : ''}"
                      onclick="window.FloripaVelo.Views.Rides.setRideFeel('${esc(ride.id)}','medida')">Na medida</button>
              <button type="button" class="feel-btn warn ${diary.feel === 'pesou' ? 'on' : ''}"
                      onclick="window.FloripaVelo.Views.Rides.setRideFeel('${esc(ride.id)}','pesou')">Pesou</button>
            </div>
            <input type="text" class="diary-input" value="${esc(diary.note || '')}"
                   placeholder="Nota rápida (ex: fui com meu pai, faltou água no km 30…)"
                   onchange="window.FloripaVelo.Views.Rides.saveRideNoteInput('${esc(ride.id)}', this.value)"
                   onkeydown="if(event.key==='Enter'){this.blur()}">
          </div>

          <!-- Detalhes Técnicos Opcionais (Pacing Q1–Q4 + Zonas Reais Garmin + Motor) -->
          <button type="button" class="tech-toggle-btn" onclick="window.FloripaVelo.Views.Rides.toggleTechDetails()">
            ${this.showTechDetails ? 'Ocultar pacing & zonas ▲' : 'Ver pacing (Q1–Q4) & zonas ▼'}
          </button>

          ${this.showTechDetails ? `
            <div class="tech-details-panel">
              <div class="lbl" style="margin-top:4px">Zonas Reais do Garmin (${z2Text})</div>
              <div class="effort-bar">
                ${ride.effort.levePct > 0 ? `<div class="eb-leve" style="width:${ride.effort.levePct}%">${ride.effort.levePct >= 14 ? ride.effort.levePct + '%' : ''}</div>` : ''}
                ${ride.effort.modPct > 0 ? `<div class="eb-mod" style="width:${ride.effort.modPct}%">${ride.effort.modPct >= 14 ? ride.effort.modPct + '%' : ''}</div>` : ''}
                ${ride.effort.fortePct > 0 ? `<div class="eb-forte" style="width:${ride.effort.fortePct}%">${ride.effort.fortePct >= 14 ? ride.effort.fortePct + '%' : ''}</div>` : ''}
              </div>
              <div class="effort-legend">
                <span><i class="lg-sq bom"></i> Z1–Z2 Base ${ride.effort.levePct}%</span>
                <span><i class="lg-sq mod"></i> Z3 Ritmo ${ride.effort.modPct}%</span>
                <span><i class="lg-sq ok"></i> Z4+ Forte ${ride.effort.fortePct}%</span>
              </div>

              ${ride.quarters && ride.quarters.length === 4 ? `
                <div class="lbl" style="margin-top:12px">Ritmo por Quarto (Q1 Início → Q4 Final)</div>
                <div class="sub" style="color:#8D8D85;font-size:11px;margin-bottom:6px">
                  Etiqueta inferior indica a direção do vento naquele trecho (contra, a favor ou neutro).
                </div>
                <div class="quarter-grid">
                  ${ride.quarters.map(q => `
                    <div class="q-cell">
                      <div class="q-lbl">${q.label}</div>
                      <div class="q-spd">${q.speed}<span>k</span></div>
                      <div class="q-hr">${q.hr ? q.hr + ' bpm' : '--'}</div>
                      <div class="q-w ${q.windTag === 'contra' ? 'contra' : ''}">${q.windTag}</div>
                    </div>
                  `).join('')}
                </div>
              ` : ''}

              ${ride.motorEff != null ? `
                <div class="sub" style="color:#A8A8A0;font-family:var(--mono);font-size:11px;margin-top:10px">
                  Índice de eficiência do motor: <b style="color:var(--volt)">${ride.motorEff}</b> (km/h reais por 100 bpm)
                </div>
              ` : ''}
            </div>
          ` : ''}
        </div>

        ${ps ? `
          <div class="card" style="margin-top:12px">
            <div class="lbl">Seu Diário em Números</div>
            <div class="period-grid">
              <div class="period-box">
                <div class="period-lbl">${esc(ps.monthLabel)}</div>
                <div class="period-val">${ps.monthKm} <span>km</span></div>
                <div class="period-sub">${ps.monthRides} pedal(is) · ${formatMinutes(ps.monthMin)}</div>
              </div>
              <div class="period-box dark">
                <div class="period-lbl">Ano ${esc(ps.year)}</div>
                <div class="period-val">${ps.yearKm} <span>km</span></div>
                <div class="period-sub">${ps.yearRides} pedal(is) · ${ps.yearNaPazPct}% na paz</div>
              </div>
            </div>
          </div>
        ` : ''}
      `;
    }

    // 2. RODAPÉ DO MAPA REAL + SOMENTE TRECHOS REALMENTE REPETIDOS (ZERO LISTA FIXA ARTIFICIAL)
    if (mapFooter) {
      const ms = data.milestones || {};
      const repeated = (data.passport || []).filter(p => p.visits >= 2 && p.firstPass && p.latestPass);

      mapFooter.innerHTML = `
        <div class="map-stats-line">
          <span><b>${data.totalRides90d || rides.length}</b> pedais (90d)</span>
          ${ms.maxKm ? `<span>Maior: <b>${ms.maxKm.km} km</b></span>` : ''}
          ${ms.maxWind ? `<span>Maior vento: <b>${ms.maxWind.wind} km/h</b></span>` : ''}
        </div>

        ${repeated.length ? `
          <div style="margin-top:12px;border-top:1px solid var(--ln);padding-top:10px">
            <div class="lbl" style="color:var(--ink)">Trechos que Você Repetiu (Antes × Hoje)</div>
            ${repeated.map(seg => `
              <div class="seg-compare" style="margin-top:6px">
                <div style="display:flex;justify-content:space-between;align-items:baseline">
                  <b style="color:var(--ink);margin:0;font-size:12.5px">${esc(seg.nome)}</b>
                  <span>${seg.visits}x</span>
                </div>
                <span>1ª vez: ${seg.firstPass.hr ? seg.firstPass.hr + ' bpm' : seg.firstPass.speed + ' km/h'} (${seg.firstPass.wind} km/h vento) → Última: ${seg.latestPass.hr ? seg.latestPass.hr + ' bpm' : seg.latestPass.speed + ' km/h'} (${seg.latestPass.wind} km/h)</span>
                ${seg.hrDelta != null ? `
                  <b class="${seg.hrDelta <= 0 ? 'good' : ''}">
                    ${seg.hrDelta < 0
                      ? `${seg.hrDelta} bpm a menos${seg.windDelta > 0 ? ` mesmo com +${seg.windDelta} km/h de vento` : ''}`
                      : seg.hrDelta === 0 ? 'Mesmo esforço cardíaco' : `+${seg.hrDelta} bpm (ritmo mais forte)`}
                  </b>
                ` : ''}
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="sub" style="font-size:11.5px;margin-top:8px">
            Assim que você repetir algum trecho 2 ou mais vezes, o comparativo automático <b>Antes × Hoje</b> aparece aqui.
          </div>
        `}
      `;
    }

    // 3. CARD ÚNICO E LIMPO: CONSISTÊNCIA SEM CULPA + EFICIÊNCIA DO MOTOR
    if (evoSlot) {
      const cons = data.consistency;
      const effs = data.efficiencyTrend || [];
      let effBlock = '';

      if (effs.length >= 2) {
        const minEff = Math.min(...effs.map(e => e.eff)) - 1.2;
        const maxEff = Math.max(...effs.map(e => e.eff)) + 0.5;
        const diffPct = Math.round(((effs[effs.length - 1].eff - effs[0].eff) / Math.max(1, effs[0].eff)) * 100);
        const effMsg = diffPct >= 3
          ? `Seu motor rendeu <b>+${diffPct}% mais eficiência</b> entre o primeiro e o último pedal (mesmo descontando vento).`
          : diffPct <= -3
            ? `Eficiência oscilou ${diffPct}% — normal quando há pedais mais longos ou cansaço acumulado.`
            : 'Eficiência estável — ótima consistência de base.';

        effBlock = `
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--ln)">
            <div class="lbl">Eficiência Real do Motor</div>
            <div class="sub">${effMsg}</div>
            <div class="eff-chart">
              ${effs.map(pt => {
                const hPx = Math.max(18, Math.round(((pt.eff - minEff) / Math.max(1, maxEff - minEff)) * 70));
                const cls = pt.badge === 'na_paz' ? 'bom' : 'ok';
                return `
                  <div class="eff-col ${cls}">
                    <span class="eff-val">${pt.eff}</span>
                    <i style="height:${hPx}px"></i>
                    <span class="eff-dt">${pt.date.slice(8, 10)}/${pt.date.slice(5, 7)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      evoSlot.innerHTML = `
        <div class="card">
          <div class="lbl">Consistência & Equilíbrio · Últimas 6 Semanas</div>
          <div class="sub">
            <b>${cons ? cons.activeDays : rides.length} pedais</b> no período ·
            <b>${cons ? cons.naPazPct : 100}%</b> na paz ·
            <b>${cons ? cons.fortePct : 0}%</b> moderado/forte
          </div>
          ${cons && cons.days42 ? `
            <div class="anti-streak-grid">
              ${cons.days42.map(day => `
                <div class="as-cell ${day.badge || 'empty'}" title="${day.date}${day.km ? ` · ${day.km} km` : ''}"></div>
              `).join('')}
            </div>
            <div class="chart-legend" style="margin-top:8px">
              <span><i class="lg-sq bom"></i> Na Paz (base)</span>
              <span><i class="lg-sq ok"></i> Empolgou / No Talo</span>
            </div>
          ` : ''}
          ${effBlock}
        </div>
      `;
    }
  }
};
