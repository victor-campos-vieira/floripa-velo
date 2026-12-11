/**
 * ============================================================================
 * FLORIPA VELO - VIEW: HOJE (COCKPIT ENXUTO EM 4 BLOCOS)
 * 1. Hero (Veredito + Motivo + Vento + Grid 2x2)
 * 2. Janela Ideal de Saída · Hoje
 * 3. Previsão 24h Interativa (Geral / Vento / Chuva / Temp)
 * 4. Rumo & Meia-Volta (Estratégia do vento + Calculadora de retorno unificadas)
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};
window.FloripaVelo.Views = window.FloripaVelo.Views || {};

window.FloripaVelo.Views.Today = {
  chartMode: 'geral',
  selectedHourIdx: null,
  turnDuration: (window.FloripaVelo.State && window.FloripaVelo.State.savedTurnMins) || 60,
  turnCorridor: null,
  _ctx: null,

  setChartMode(mode) {
    if (this.chartMode === mode) return;
    const chartEl = window.FloripaVelo.Utils.$('#today-24h-card .chart');
    const savedScroll = chartEl ? chartEl.scrollLeft : 0;

    this.chartMode = mode;
    if (!this.update24hCardPartial()) this.render();

    const newChartEl = window.FloripaVelo.Utils.$('#today-24h-card .chart');
    if (newChartEl) newChartEl.scrollLeft = savedScroll;
  },

  selectHour(idx) {
    const chartEl = window.FloripaVelo.Utils.$('#today-24h-card .chart');
    const savedScroll = chartEl ? chartEl.scrollLeft : 0;

    this.selectedHourIdx = this.selectedHourIdx === idx ? null : idx;
    if (!this.update24hCardPartial()) this.render();

    const newChartEl = window.FloripaVelo.Utils.$('#today-24h-card .chart');
    if (newChartEl) newChartEl.scrollLeft = savedScroll;
  },

  formatDurationLabel(val) {
    if (val === 'sunset') return 'Até o sol';
    const mins = Math.max(30, Math.min(240, +val || 60));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m} min`;
    return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h} hora${h > 1 ? 's' : ''}`;
  },

  setTurnDuration(val, liveDrag = false) {
    const next = val === 'sunset' ? 'sunset' : Math.max(30, Math.min(240, Math.round((+val || 60) / 10) * 10));
    this.turnDuration = next;
    if (window.FloripaVelo.State && window.FloripaVelo.State.saveTurnMins) {
      window.FloripaVelo.State.saveTurnMins(next);
    }

    if (liveDrag && this._ctx) {
      // Atualiza só o rótulo e o resultado sem recriar o slider (mantém arrasto 60fps no iOS)
      const valEl = window.FloripaVelo.Utils.$('#turn-time-display');
      const slotEl = window.FloripaVelo.Utils.$('#turn-result-slot');
      const sunBtn = window.FloripaVelo.Utils.$('#turn-sunset-btn');
      if (valEl) valEl.textContent = this.formatDurationLabel(next);
      if (sunBtn) sunBtn.classList.toggle('on', next === 'sunset');
      if (slotEl) slotEl.innerHTML = this.buildTurnResultHtml(this._ctx);
      return;
    }

    if (!this.updateTurnCardPartial()) this.render();
  },

  stepTurnDuration(delta) {
    const base = this.turnDuration === 'sunset' ? 60 : (+this.turnDuration || 60);
    this.setTurnDuration(Math.max(30, Math.min(240, base + delta)), false);
  },

  setTurnCorridor(id) {
    this.turnCorridor = id;
    if (!this.updateTurnCardPartial()) this.render();
  },

  update24hCardPartial() {
    const card = window.FloripaVelo.Utils.$('#today-24h-card');
    if (!card || !this._ctx) return false;
    card.innerHTML = this.build24hCardInner(this._ctx);
    return true;
  },

  updateTurnCardPartial() {
    const card = window.FloripaVelo.Utils.$('#today-turn-card');
    if (!card || !this._ctx) return false;
    card.innerHTML = this.buildTurnCardInner(this._ctx);
    return true;
  },

  build24hCardInner(ctx) {
    const { weather, currentIdx, todayStr } = ctx;
    const Utils = window.FloripaVelo.Utils;
    const { esc, pad2 } = Utils;
    const Weather = window.FloripaVelo.Weather;

    const next24 = weather.hs.slice(currentIdx, currentIdx + 24);
    const mode = this.chartMode;
    const maxWind24 = Math.max(20, ...next24.map(x => x.v));
    const minTemp24 = Math.min(...next24.map(x => x.sens));
    const maxTemp24 = Math.max(minTemp24 + 5, ...next24.map(x => x.sens));

    const modeLabels = {
      geral: 'Geral (Vento + Chuva + Calor)',
      vento: 'Vento & Direção (km/h)',
      chuva: 'Probabilidade de Chuva (%)',
      temp: 'Sensação Térmica (°C)'
    };

    const barsHtml = next24.map((h, i) => {
      const status = Weather.classifyHourByMode(h, mode);
      const isNightHr = Utils.isNightHour(h.dia, h.h, weather);
      const isSelected = this.selectedHourIdx === i;
      const limitInfo = Weather.getHourLimitInfo(h);

      let barHeight = 20;
      let topLabel = '';
      let subCode = '';

      if (mode === 'vento') {
        barHeight = Math.max(8, Math.round((h.v / maxWind24) * 76));
        topLabel = `${h.v}`;
        subCode = Utils.getWindDirectionShort(h.d);
      } else if (mode === 'chuva') {
        barHeight = Math.max(6, Math.round((h.p / 100) * 76));
        topLabel = `${h.p}%`;
        subCode = h.mm >= 0.2 ? `${h.mm.toFixed(1)}` : '';
      } else if (mode === 'temp') {
        const normTemp = (h.sens - minTemp24) / Math.max(1, maxTemp24 - minTemp24);
        barHeight = Math.max(14, Math.round(14 + normTemp * 62));
        topLabel = `${h.sens}°`;
        subCode = h.uv >= 6 ? `UV${Math.round(h.uv)}` : '';
      } else {
        const sev = Weather.getHourSeverityScore(h);
        barHeight = Math.max(10, Math.round((sev / 100) * 76));
        topLabel = limitInfo.val;
        subCode = status !== 'bom' ? limitInfo.code : '';
      }

      return `
        <button type="button"
                class="bar1 ${status} ${isSelected ? 'selected' : ''}"
                onclick="window.FloripaVelo.Views.Today.selectHour(${i})"
                aria-label="${pad2(h.h)} horas">
          <span class="bar-val">${topLabel}</span>
          ${subCode ? `<span class="bar-code">${subCode}</span>` : '<span class="bar-code">&nbsp;</span>'}
          <i style="height:${barHeight}px"></i>
          <span class="bar-hr ${isNightHr ? 'night-hr' : ''}">${pad2(h.h)}h</span>
        </button>
      `;
    }).join('');

    let detailBoxHtml = `
      <div class="sub" style="margin-top:8px;font-size:11.5px;color:var(--mut)">
        Toque em qualquer barra acima para ver vento, rajada, chuva e sensação daquele horário.
      </div>
    `;

    if (this.selectedHourIdx !== null && next24[this.selectedHourIdx]) {
      const sh = next24[this.selectedHourIdx];
      const shStatus = Weather.classifyHourByMode(sh, mode);
      const shNight = Utils.isNightHour(sh.dia, sh.h, weather);
      const shLimit = Weather.getHourLimitInfo(sh);
      const shDayLabel = sh.dia === todayStr ? 'HOJE' : Utils.formatDateShort(sh.dia).toUpperCase();
      const statusTextMap = { bom: 'Bom', ok: 'Atenção', ruim: 'Evite' };

      detailBoxHtml = `
        <div class="hour-detail-box">
          <div class="hour-detail-top">
            <div>
              <b>${shDayLabel} · ${pad2(sh.h)}h</b>
              ${shNight ? '<span class="night-pill">NOITE</span>' : ''}
            </div>
            <span class="tag ${shStatus === 'bom' ? '' : 'o'}" style="margin:0">${statusTextMap[shStatus]}</span>
          </div>
          <div class="hour-detail-grid">
            <div><span>Vento</span><b>${sh.v} km/h ${Utils.getWindDirectionShort(sh.d)}</b></div>
            <div><span>Rajada</span><b>${sh.r || sh.v} km/h</b></div>
            <div><span>Chuva</span><b>${sh.p}%${sh.mm >= 0.1 ? ` (${sh.mm.toFixed(1)}mm)` : ''}</b></div>
            <div><span>Sensação</span><b>${sh.sens}° · UV ${Math.round(sh.uv)}</b></div>
          </div>
          ${shStatus !== 'bom' ? `<div class="hour-detail-note">Ponto de atenção: ${esc(shLimit.reason)}${shNight ? ' · Use farol e luz traseira' : ''}.</div>` : (shNight ? `<div class="hour-detail-note">Clima bom para pedal noturno · use farol e luz traseira.</div>` : '')}
        </div>
      `;
    }

    return `
      <div class="lbl">Previsão · Próximas 24 horas</div>
      <div class="filter-tabs" role="tablist" aria-label="Filtro da previsão 24h">
        <button type="button" class="filter-tab ${mode === 'geral' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Today.setChartMode('geral')">Geral</button>
        <button type="button" class="filter-tab ${mode === 'vento' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Today.setChartMode('vento')">Vento</button>
        <button type="button" class="filter-tab ${mode === 'chuva' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Today.setChartMode('chuva')">Chuva</button>
        <button type="button" class="filter-tab ${mode === 'temp' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Today.setChartMode('temp')">Temp</button>
      </div>
      <div class="sub" style="font-size:11.5px;margin-bottom:4px">${modeLabels[mode]}</div>

      <div class="chart chart-interactive">
        ${barsHtml}
      </div>

      <div class="chart-legend">
        <span><i class="lg-sq bom"></i> Bom</span>
        <span><i class="lg-sq ok"></i> Atenção</span>
        <span><i class="lg-sq ruim"></i> Evite</span>
        <span class="lg-night"><i class="lg-night-mk"></i> Noite</span>
      </div>

      ${detailBoxHtml}
    `;
  },

  // Calcula apenas o bloco de resultado da Meia-Volta (usado também no arrasto ao vivo do slider)
  buildTurnResultHtml(ctx) {
    const { config, destinations, weather, currentIdx, currentHourData, m, now, garminData } = ctx;
    const Utils = window.FloripaVelo.Utils;
    const { pad2 } = Utils;
    const Config = window.FloripaVelo.Config;
    const Weather = window.FloripaVelo.Weather;

    const rawOpts = Config.getTurnaroundOptions(config, destinations);
    const turnOpts = rawOpts.map(opt => {
      const hw = currentHourData.v * Math.cos((opt.bearing - currentHourData.d) * Math.PI / 180);
      return { ...opt, hw, ideal: currentHourData.v >= 8 && hw >= 4 };
    }).sort((a, b) => b.hw - a.hw);

    const activeCorridor = turnOpts.find(c => c.id === this.turnCorridor) || turnOpts[0];
    this.turnCorridor = activeCorridor.id;

    const sunsetBudget = m.isDaylight && m.minsUntilSunset >= 25 ? (m.minsUntilSunset - 10) : null;
    const isSunsetMode = this.turnDuration === 'sunset';
    const effectiveTotalMins = isSunsetMode
      ? (sunsetBudget ? Math.min(240, sunsetBudget) : 60)
      : (+this.turnDuration || 60);

    const returnHourOffset = Math.max(1, Math.round((effectiveTotalMins / 60) * 0.75));
    const windBackForTurn = weather.hs[Math.min(weather.hs.length - 1, currentIdx + returnHourOffset)] || currentHourData;

    const calibratedSpeed = garminData && garminData.calibration && garminData.calibration.baseSpeedKmh;
    const effectiveSpeed = calibratedSpeed || config.vel || 18;

    const turn = Weather.calculateTurnaround({
      baseSpeedKmh: effectiveSpeed,
      outboundBearingDeg: activeCorridor.bearing,
      windOut: currentHourData,
      windBack: windBackForTurn,
      totalMinutes: effectiveTotalMins,
      startDate: now
    });

    const turnTimeStr = `${pad2(turn.turnaroundDate.getHours())}h${pad2(turn.turnaroundDate.getMinutes())}`;
    const arrTimeStr = `${pad2(turn.arrivalDate.getHours())}h${pad2(turn.arrivalDate.getMinutes())}`;
    const outPct = Math.round((turn.outMinutes / turn.totalMinutes) * 100);
    const backPct = 100 - outPct;

    return `
      ${isSunsetMode && !sunsetBudget ? `
        <div class="sub" style="margin-top:8px;color:var(--ac);font-weight:700">
          Já escureceu (ou falta menos de 25 min pro pôr do sol às ${m.sunsetTime}) · simulando 1 hora de pedal noturno.
        </div>
      ` : ''}

      <div class="turn-result">
        <div class="turn-hero-row">
          <div>
            <div class="lbl" style="color:#A8A8A0">Faça meia-volta às</div>
            <div class="turn-clock">${turnTimeStr}</div>
          </div>
          <div class="turn-meta-right">
            <div>Chegada: <b>${arrTimeStr}</b></div>
            <div>Alcance: <b>~${turn.oneWayKm} km</b> ida</div>
            <div>Total: <b>~${turn.totalKm} km</b></div>
          </div>
        </div>

        <div class="turn-split-bar">
          <div class="turn-seg-out" style="width:${outPct}%">Ida ${turn.outMinutes}m</div>
          <div class="turn-seg-back" style="width:${backPct}%">Volta ${turn.backMinutes}m</div>
        </div>

        <div class="turn-legs">
          <div><b>Ida (${turn.outMinutes} min):</b> ~${turn.speedOut} km/h (${turn.outDesc})</div>
          <div><b>Volta (${turn.backMinutes} min):</b> ~${turn.speedBack} km/h (${turn.backDesc})</div>
        </div>

        ${effectiveTotalMins >= 90 ? `
          <div class="sub" style="margin-top:8px;color:#C8C6BE;font-size:11.5px;border-top:1px solid #2A2A2A;padding-top:7px">
            <b style="color:var(--volt)">Pedal longo (${this.formatDurationLabel(effectiveTotalMins)}):</b> leve 2 garrafas e um carbo simples (banana, paçoca ou gel) para não quebrar na volta.
          </div>
        ` : ''}

        ${turn.naiveLateMins >= 4 ? `
          <div class="turn-warn">
            Se você virasse na metade do tempo (50/50), chegaria <b>${turn.naiveLateMins} min atrasado</b> por causa do vento contra na volta.
          </div>
        ` : ''}
      </div>
    `;
  },

  // Card unificado: Rumo do Vento + Calculadora de Meia-Volta
  buildTurnCardInner(ctx) {
    const { config, destinations, currentHourData, m, now, garminData } = ctx;
    const { esc } = window.FloripaVelo.Utils;
    const Config = window.FloripaVelo.Config;

    const isNightNow = !m.isDaylight;
    const isSundayMorning = now.getDay() === 0 && now.getHours() >= 8 && now.getHours() <= 12;
    const windStrategy = Config.getFloripaWindStrategy(currentHourData.v, currentHourData.d, {
      isNight: isNightNow,
      isSundayMorning
    });

    const rawOpts = Config.getTurnaroundOptions(config, destinations);
    const turnOpts = rawOpts.map(opt => {
      const hw = currentHourData.v * Math.cos((opt.bearing - currentHourData.d) * Math.PI / 180);
      return { ...opt, hw, ideal: currentHourData.v >= 8 && hw >= 4 };
    }).sort((a, b) => b.hw - a.hw);

    const activeCorridor = turnOpts.find(c => c.id === this.turnCorridor) || turnOpts[0];
    this.turnCorridor = activeCorridor.id;

    const isSunsetMode = this.turnDuration === 'sunset';
    const sliderVal = isSunsetMode ? 60 : Math.max(30, Math.min(240, +this.turnDuration || 60));
    const calibratedSpeed = garminData && garminData.calibration && garminData.calibration.baseSpeedKmh;

    return `
      <div class="f" style="margin:0;justify-content:space-between;align-items:center">
        <div class="lbl" style="margin:0">Rumo & Meia-Volta</div>
        ${calibratedSpeed ? `<span class="tag" style="margin:0">Garmin · ${calibratedSpeed} km/h</span>` : ''}
      </div>

      <div class="go" style="margin-top:6px">${windStrategy.headline}</div>
      <div class="sub" style="margin-top:5px">${esc(windStrategy.detail)}</div>

      <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--ln)">
        <div class="lbl" style="font-size:9px">Quanto tempo você tem (saindo agora)</div>

        <div class="turn-time-bar">
          <div class="turn-time-stepper">
            <button type="button" class="turn-step-btn" onclick="window.FloripaVelo.Views.Today.stepTurnDuration(-10)" aria-label="Menos 10 minutos">-10</button>
            <div id="turn-time-display" class="turn-time-val">${this.formatDurationLabel(this.turnDuration)}</div>
            <button type="button" class="turn-step-btn" onclick="window.FloripaVelo.Views.Today.stepTurnDuration(10)" aria-label="Mais 10 minutos">+10</button>
          </div>
          <button type="button" id="turn-sunset-btn" class="turn-sunset-btn ${isSunsetMode ? 'on' : ''}"
                  onclick="window.FloripaVelo.Views.Today.setTurnDuration('sunset')">
            Até o sol
          </button>
        </div>

        <input type="range" class="turn-slider" min="30" max="240" step="10" value="${sliderVal}"
               aria-label="Tempo disponível de pedal em minutos"
               oninput="window.FloripaVelo.Views.Today.setTurnDuration(this.value, true)">
        <div class="turn-slider-marks">
          <span>30m</span><span>1h</span><span>2h</span><span>3h</span><span>4h</span>
        </div>

        <div class="lbl" style="font-size:9px;margin-top:10px">Rumo da sua ida</div>
        <div class="turn-chips">
          ${turnOpts.map(opt => `
            <button type="button" class="turn-chip ${opt.id === activeCorridor.id ? 'on' : ''}"
                    onclick="window.FloripaVelo.Views.Today.setTurnCorridor('${opt.id}')">
              ${esc(opt.label)}${opt.ideal ? ' · Ideal' : ''}
            </button>
          `).join('')}
        </div>

        <div id="turn-result-slot">
          ${this.buildTurnResultHtml(ctx)}
        </div>
      </div>
    `;
  },

  render() {
    const el = window.FloripaVelo.Utils.$('#v-hoje');
    const { config, weather, destinations } = window.FloripaVelo.State;
    const Utils = window.FloripaVelo.Utils;
    const { esc, pad2, todayDateString } = Utils;
    const Weather = window.FloripaVelo.Weather;
    const Garmin = window.FloripaVelo.Garmin;

    if (!config) {
      el.innerHTML = '';
      return;
    }

    let html = `
      <div class="top-bar">
        <div>
          <div class="brand">FLORIPA<b>VELO</b></div>
          <div class="loc">${esc(config.nome)}</div>
        </div>
        <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.open()">Ajustes</button>
      </div>
    `;

    if (!weather || !weather.hs) {
      html += `<div class="hero">Carregando vento e previsão…</div>`;
      el.innerHTML = html;
      return;
    }

    const todayStr = todayDateString();
    const now = new Date();
    const currentHour = now.getHours();
    let currentIdx = weather.hs.findIndex(x => x.dia === todayStr && x.h === currentHour);
    if (currentIdx < 0) currentIdx = 0;

    const currentHourData = weather.hs[currentIdx];
    const decision = Weather.evaluateCurrentDecision(currentIdx, weather);
    const m = decision.metrics;
    const st = decision.statuses;
    const garminData = Garmin ? Garmin.getActiveData() : null;

    this._ctx = { config, destinations, weather, currentIdx, currentHourData, m, now, todayStr, garminData };

    const verdictTitles = {
      bom: 'Sim, bora',
      ok: 'Dá, com atenção',
      ruim: 'Melhor não agora'
    };

    if (garminData && garminData.recentLoad && garminData.recentLoad.hasAlert) {
      html += `
        <div class="load-banner" onclick="window.FloripaVelo.App.switchTab('pedais')">
          <div class="lbl" style="color:var(--ink);margin-bottom:2px">Corpo & Carga · Garmin</div>
          <div>${esc(garminData.recentLoad.message)}</div>
        </div>
      `;
    }

    if (weather.velha) {
      html += `<div class="warn"><b>Modo offline:</b> exibindo última previsão salva. Puxe para atualizar.</div>`;
    }

    if (decision.recentRain && decision.recentRain.wet) {
      html += `
        <div class="warn">
          <b>Pista molhada pós-chuva:</b> choveu ${decision.recentRain.recentMm} mm recentemente. Redobre atenção em faixas pintadas e curvas.
        </div>
      `;
    }

    const isVentoSul = currentHourData.d >= 135 && currentHourData.d <= 225;
    if (isVentoSul && currentHourData.v >= 20) {
      html += `
        <div class="warn">
          <b>Vento Sul forte (${currentHourData.v} km/h):</b> rajadas frias em pontes e orlas. Use corta-vento.
        </div>
      `;
    } else if (decision.windShift) {
      html += `
        <div class="warn">
          <b>Mudança de vento:</b> ${esc(decision.windShift.text)}
        </div>
      `;
    }

    const windDirName = Utils.getWindDirectionName(currentHourData.d);
    const goldenWindow = Weather.getGoldenWindow(weather, todayStr);

    let lightVal = '';
    let lightSub = '';
    if (!m.isDaylight) {
      lightVal = 'Noite';
      lightSub = 'Farol e luz traseira';
    } else if (m.minsUntilSunset <= 60) {
      lightVal = `${Math.max(1, m.minsUntilSunset)} min`;
      lightSub = `Pôr às ${m.sunsetTime}`;
    } else {
      const hLight = Math.floor(m.minsUntilSunset / 60);
      const mLight = m.minsUntilSunset % 60;
      lightVal = mLight > 0 ? `${hLight}h${pad2(mLight)}` : `${hLight}h`;
      lightSub = `Pôr do sol ${m.sunsetTime}`;
    }

    const gustSub = m.maxGust >= 45 ? 'Rajadas perigosas' : m.maxGust >= 32 ? 'Atenção em pontes' : 'Vento estável';
    const rainSub = m.maxRainProb >= 50 || m.sumRainMm >= 1.0
      ? 'Risco pista molhada'
      : decision.recentRain.wet
        ? 'Choveu há pouco'
        : m.maxRainProb >= 25 ? 'Possível garoa' : 'Pista seca';

    html += `
      <!-- 1. HERO -->
      <div class="hero">
        <div class="lbl">Dá para pedalar agora?</div>
        <div class="ver ${decision.verdict}">${verdictTitles[decision.verdict]}</div>
        <div class="ver-reason ${decision.verdict}">${esc(decision.reason)}</div>
        <div class="sub" style="color:#8D8D85;margin:4px 0 14px;font-size:12px">
          ${esc(Weather.getNextGoodWindow(currentIdx, weather))}
        </div>

        <div class="hrow">
          <div>
            <span class="num">${m.wind}</span>
            <span class="un">km/h</span>
            <div class="from">vindo do ${windDirName}</div>
          </div>
          <svg class="comp" viewBox="0 0 120 120" aria-label="Bússola de vento">
            <circle cx="60" cy="60" r="54" fill="none" stroke="#3A3A3A" stroke-width="2"/>
            <text x="60" y="15">N</text>
            <text x="108" y="64">L</text>
            <text x="60" y="114">S</text>
            <text x="12" y="64">O</text>
            <g transform="rotate(${currentHourData.d + 180} 60 60)">
              <path d="M60 22 L76 60 L60 52 L44 60 Z" fill="#D4FF3A"/>
              <line x1="60" y1="54" x2="60" y2="96" stroke="#D4FF3A" stroke-width="5" stroke-linecap="round"/>
            </g>
          </svg>
        </div>

        <div class="cond-grid cond-grid-4">
          <div class="cond-item ${st.wind !== 'bom' ? 'warn' : ''}">
            <div class="cond-lbl">Rajadas</div>
            <div class="cond-val">${m.gust} <span class="cond-unit">km/h</span></div>
            <div class="cond-sub">${gustSub}</div>
          </div>
          <div class="cond-item ${st.rain !== 'bom' || decision.recentRain.wet ? 'warn' : ''}">
            <div class="cond-lbl">Chuva</div>
            <div class="cond-val">${m.rainProb}%</div>
            <div class="cond-sub">${rainSub}</div>
          </div>
          <div class="cond-item ${st.temp !== 'bom' ? 'warn' : ''}">
            <div class="cond-lbl">Sensação & UV</div>
            <div class="cond-val">${m.sens}°</div>
            <div class="cond-sub">UV ${m.uv} · ${Weather.getUvLabel(m.uv)}</div>
          </div>
          <div class="cond-item ${m.isNightOrDusk ? 'warn' : ''}">
            <div class="cond-lbl">Luz Solar</div>
            <div class="cond-val">${lightVal}</div>
            <div class="cond-sub">${lightSub}</div>
          </div>
        </div>
      </div>

      <!-- 2. JANELA IDEAL DE SAÍDA -->
      ${goldenWindow ? `
        <div class="card" style="border-left:6px solid var(--volt)">
          <div class="lbl" style="color:var(--ink)">Janela Ideal de Saída · Hoje</div>
          <div style="font:900 ultra-condensed 38px var(--fam);line-height:0.95;text-transform:uppercase;color:var(--ink)">
            ${goldenWindow.horario}
          </div>
          <div class="sub" style="margin-top:6px;font-weight:700;color:var(--ink)">
            ${esc(goldenWindow.statusText)}
          </div>
          <div class="sub" style="margin-top:2px">
            ${esc(goldenWindow.detailText)}
          </div>
        </div>
      ` : ''}

      <!-- 3. PREVISÃO 24H -->
      <div class="card" id="today-24h-card">
        ${this.build24hCardInner(this._ctx)}
      </div>

      <!-- 4. RUMO & MEIA-VOLTA UNIFICADOS -->
      <div class="card" id="today-turn-card">
        ${this.buildTurnCardInner(this._ctx)}
      </div>
    `;

    el.innerHTML = html;
  }
};
