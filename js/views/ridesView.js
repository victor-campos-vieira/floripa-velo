/**
 * ============================================================================
 * FLORIPA VELO - VIEW: PEDAIS (PÓS-PEDAL GARMIN + EVOLUÇÃO + PASSAPORTE DA ILHA)
 * - Raio-X do Pedal: Ritmo sem Vento, Esforço 3 faixas + Selo, Deriva Cardíaca,
 *   Pacing em 4 Blocos, Traço Minimalista e Crônica Real de 3 linhas
 * - Consistência sem Culpa (Anti-Streak 6 semanas)
 * - Eficiência do Motor ao Longo do Tempo (km/h real ÷ bpm)
 * - Passaporte Visual de Floripa (Pôster SVG da Ilha) + Mesmo Trecho, Outro Você
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};
window.FloripaVelo.Views = window.FloripaVelo.Views || {};

window.FloripaVelo.Views.Rides = {
  selectedRideIdx: 0,

  selectRide(idx) {
    const viewEl = window.FloripaVelo.Utils.$('#v-pedais');
    const savedScroll = viewEl ? viewEl.scrollTop : 0;
    this.selectedRideIdx = idx;
    this.render();
    if (viewEl) viewEl.scrollTop = savedScroll;
  },

  enablePreview(flag) {
    window.FloripaVelo.State.garminConfig.previewMode = !!flag;
    window.FloripaVelo.State.save();
    this.selectedRideIdx = 0;
    window.FloripaVelo.App.renderAll();
  },

  async syncNow() {
    const btn = window.FloripaVelo.Utils.$('#btn-sync-garmin');
    if (btn) btn.textContent = 'Sincronizando…';
    await window.FloripaVelo.Garmin.sync(true);
    this.selectedRideIdx = 0;
    window.FloripaVelo.App.renderAll();
  },

  renderPassportSvg(passportList) {
    const segments = window.FloripaVelo.Config.PASSPORT_SEGMENTS_FLORIPA || [];
    const byId = Object.fromEntries((passportList || []).map(p => [p.id, p]));

    const segLines = segments.map(seg => {
      const st = byId[seg.id];
      const unlocked = st && st.unlocked;
      return `
        <line x1="${seg.x}" y1="${seg.y}" x2="${seg.x2}" y2="${seg.y2}"
              stroke="${unlocked ? '#D4FF3A' : '#404040'}"
              stroke-width="${unlocked ? '4.5' : '2.2'}"
              stroke-linecap="round"
              ${unlocked ? '' : 'stroke-dasharray="3 4"'} />
        <circle cx="${seg.x}" cy="${seg.y}" r="${unlocked ? '3.5' : '2'}"
                fill="${unlocked ? '#D4FF3A' : '#555555'}" />
      `;
    }).join('');

    return `
      <svg class="passport-svg" viewBox="0 0 220 310" aria-label="Silhueta de Florianópolis e trechos conquistados">
        <!-- Continente estilizado -->
        <path d="M0 70 L56 96 L72 142 L76 168 L66 196 L52 246 L0 278 Z"
              fill="#151515" stroke="#2D2D2D" stroke-width="1.5"/>
        <!-- Ilha de Santa Catarina estilizada -->
        <path d="M126 18 L152 28 L166 56 L176 92 L172 138 L182 168 L174 202 L156 244 L132 292 L114 282 L106 246 L94 218 L86 184 L86 164 L106 146 L102 104 L112 62 Z"
              fill="#1B1B1B" stroke="#3E3E3E" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- Lagoa da Conceição (detalhe) -->
        <path d="M148 142 Q156 164 150 184 Q142 174 148 142 Z"
              fill="#0B0B0B" stroke="#2F2F2F" stroke-width="1"/>
        <!-- Trechos do Passaporte -->
        ${segLines}
      </svg>
    `;
  },

  renderMiniTrackSvg(track) {
    if (!track || track.length < 3) return '';
    const pts = track.map(p => `${p[0]},${p[1]}`).join(' ');
    const start = track[0];
    const end = track[track.length - 1];
    return `
      <svg class="mini-track-svg" viewBox="0 0 100 64" aria-hidden="true">
        <polyline points="${pts}" fill="none" stroke="#D4FF3A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${start[0]}" cy="${start[1]}" r="3" fill="#FFF"/>
        <circle cx="${end[0]}" cy="${end[1]}" r="3" fill="#FF4D00"/>
      </svg>
    `;
  },

  render() {
    const el = window.FloripaVelo.Utils.$('#v-pedais');
    const config = window.FloripaVelo.State.config;
    const Garmin = window.FloripaVelo.Garmin;
    const Utils = window.FloripaVelo.Utils;
    const { esc, formatMinutes, formatDateShort } = Utils;

    if (!el || !config) return;

    const data = Garmin.getActiveData();
    const isConnected = Garmin.isConfigured();
    const isPreview = Garmin.isPreview();

    let html = `
      <div class="top-bar">
        <div>
          <h1>Meus <b>Pedais</b></h1>
          <div class="sub">
            ${isConnected
              ? 'Análise pós-pedal Garmin × vento real de Floripa.'
              : isPreview
                ? 'Visualizando prévia interativa (exemplo 40 km).'
                : 'Conecte seu Garmin via Intervals.icu para destravar esta aba.'}
          </div>
        </div>
        <div style="display:flex;gap:6px">
          ${isConnected ? `<button type="button" id="btn-sync-garmin" class="btn k sm" onclick="window.FloripaVelo.Views.Rides.syncNow()">Sincronizar</button>` : ''}
          <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.open()">Ajustes</button>
        </div>
      </div>
    `;

    // ESTADO 1: AINDA NÃO CONECTADO (e fora da prévia)
    if (!data) {
      html += `
        <div class="hero" style="margin-top:12px">
          <div class="lbl">Pós-Pedal Inteligente · Garmin</div>
          <div style="font:900 ultra-condensed 42px var(--fam);line-height:0.92;text-transform:uppercase;color:var(--volt);margin-top:4px">
            O que o Strava<br>não te mostra
          </div>
          <div class="sub" style="color:#C8C6BE;margin-top:10px;line-height:1.45">
            Ao conectar seu Garmin (via Intervals.icu gratuito), cada pedal gera automaticamente:
          </div>
          <div class="garmin-feats">
            <div><b>Ritmo Real sem Vento</b> · desconta o vento exato daquela hora em Floripa</div>
            <div><b>Freio de Mão & Deriva</b> · mostra se você foi leve ou forçou demais no início</div>
            <div><b>Eficiência do Motor</b> · prova evolução mesmo pedalando devagar na Zona 2</div>
            <div><b>Passaporte da Ilha</b> · acende os trechos de Floripa e compara seu coração antes vs. hoje</div>
          </div>
          <div class="f" style="margin-top:16px">
            <button type="button" class="btn p full" onclick="window.FloripaVelo.Views.Settings.open()">
              Conectar Garmin em Ajustes
            </button>
            <button type="button" class="btn full" style="background:#1C1C1C;color:#FFF;border-color:#444"
                    onclick="window.FloripaVelo.Views.Rides.enablePreview(true)">
              Ver Prévia Interativa (Exemplo 40 km)
            </button>
          </div>
        </div>

        <div class="card">
          <div class="lbl">Como ligar em 5 minutos (100% grátis)</div>
          <div class="pt"><b>1. Intervals.icu (grátis)</b><div class="sub">Crie conta em intervals.icu, conecte seu Garmin Connect e copie sua API Key em Developer Settings.</div></div>
          <div class="pt"><b>2. Cloudflare Worker (grátis)</b><div class="sub">Cole o arquivo <code>worker/index.js</code> do projeto na Cloudflare e adicione <code>INTERVALS_API_KEY</code> e <code>APP_PIN</code>.</div></div>
          <div class="pt"><b>3. Colar em Ajustes</b><div class="sub">Informe a URL do Worker + seu PIN em <b>Ajustes</b> e toque em Sincronizar.</div></div>
        </div>
      `;
      el.innerHTML = html;
      return;
    }

    // Banner discreto se estiver em Modo Prévia ou se houver erro de sync
    if (isPreview) {
      html += `
        <div class="warn" style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span><b>Prévia de exemplo:</b> conecte seu Garmin em Ajustes para ver seus pedais reais.</span>
          <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Rides.enablePreview(false)">Sair</button>
        </div>
      `;
    } else if (Garmin.lastError) {
      html += `
        <div class="warn" style="margin-top:12px">
          <b>Sync pendente:</b> ${esc(Garmin.lastError)}
        </div>
      `;
    }

    const rides = data.rides || [];
    if (!rides.length) {
      html += `
        <div class="card" style="margin-top:12px">
          <div class="lbl">Nenhum pedal externo nos últimos 90 dias</div>
          <div class="sub">Assim que você gravar um pedal ao ar livre no Garmin e sincronizar, o Raio-X aparece automaticamente aqui.</div>
        </div>
      `;
      el.innerHTML = html;
      return;
    }

    const safeIdx = Math.min(this.selectedRideIdx, rides.length - 1);
    const ride = rides[safeIdx];
    const badgeClass = ride.effort.badge; // 'na_paz' | 'empolgou' | 'no_talo'

    // Seletor rápido dos pedais recentes
    if (rides.length > 1) {
      html += `
        <div class="ride-selector" style="margin-top:12px">
          ${rides.slice(0, 8).map((r, i) => `
            <button type="button" class="ride-pill ${i === safeIdx ? 'on' : ''}"
                    onclick="window.FloripaVelo.Views.Rides.selectRide(${i})">
              <b>${formatDateShort(r.date).split(',')[1]?.trim() || r.date.slice(5)}</b>
              <span>${r.km} km</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    // 1. RAIO-X DO PEDAL SELECIONADO (HERO CARD)
    const driftText = ride.cardiacDrift == null
      ? 'Pedal < 40 min'
      : ride.cardiacDrift <= 5
        ? 'Fôlego sobrando até o fim'
        : ride.cardiacDrift <= 8.5
          ? 'Queda leve na 2ª metade'
          : 'Cansaço ou falta de água no fim';

    const windSub = ride.windDelta >= 0.4
      ? `+${ride.windDelta.toFixed(1)} km/h segurados pelo vento`
      : ride.windDelta <= -0.4
        ? `Vento ajudou ~${Math.abs(ride.windDelta).toFixed(1)} km/h`
        : 'Impacto mínimo do vento';

    html += `
      <div class="hero" style="margin-top:10px">
        <div class="ride-hero-top">
          <div>
            <div class="lbl">${formatDateShort(ride.date)} · ${String(ride.startHour).padStart(2, '0')}h</div>
            <div class="ride-title">${esc(ride.name)}</div>
          </div>
          <span class="effort-badge ${badgeClass}">${esc(ride.effort.badgeLabel)}</span>
        </div>

        <div class="ride-postal-row">
          <div>
            <div class="ride-big-km">${ride.km} <span>km</span></div>
            <div class="sub" style="color:#A8A8A0;font-family:var(--mono);font-size:12px;margin-top:4px">
              ${formatMinutes(ride.movingMin)}${ride.elevGain ? ` · +${ride.elevGain}m` : ''}${ride.avgHr ? ` · ${ride.avgHr} bpm` : ''}
            </div>
          </div>
          ${this.renderMiniTrackSvg(ride.miniTrack)}
        </div>

        <!-- Crônica Real de 3 linhas -->
        <div class="ver-reason ${badgeClass === 'na_paz' ? 'bom' : badgeClass === 'empolgou' ? 'ok' : 'ruim'}" style="margin-top:12px">
          ${esc(ride.chronicle)}
        </div>

        <!-- Velocidade Garmin x Ritmo Real sem Vento + Deriva + Motor -->
        <div class="cond-grid cond-grid-4">
          <div class="cond-item">
            <div class="cond-lbl">Média Garmin</div>
            <div class="cond-val">${ride.avgSpeed} <span class="cond-unit">km/h</span></div>
            <div class="cond-sub">Vento ${ride.weather.maxWind} km/h ${ride.weather.dirShort}</div>
          </div>
          <div class="cond-item" style="border-color:#D4FF3A66">
            <div class="cond-lbl" style="color:var(--volt)">Ritmo sem Vento</div>
            <div class="cond-val" style="color:var(--volt)">${ride.adjSpeed} <span class="cond-unit">km/h</span></div>
            <div class="cond-sub">${windSub}</div>
          </div>
          <div class="cond-item ${ride.cardiacDrift != null && ride.cardiacDrift >= 8.5 ? 'warn' : ''}">
            <div class="cond-lbl">Deriva Cardíaca</div>
            <div class="cond-val">${ride.cardiacDrift != null ? `${ride.cardiacDrift > 0 ? '+' : ''}${ride.cardiacDrift}%` : '--'}</div>
            <div class="cond-sub">${driftText}</div>
          </div>
          <div class="cond-item">
            <div class="cond-lbl">Motor (Eficiência)</div>
            <div class="cond-val">${ride.motorEff != null ? ride.motorEff : '--'}</div>
            <div class="cond-sub">km/h reais / 100 bpm</div>
          </div>
        </div>

        <!-- Esforço em 3 Faixas (Freio de Mão) -->
        <div class="lbl" style="margin-top:14px">Equilíbrio de Esforço neste Pedal</div>
        <div class="effort-bar">
          ${ride.effort.levePct > 0 ? `<div class="eb-leve" style="width:${ride.effort.levePct}%">${ride.effort.levePct >= 14 ? ride.effort.levePct + '%' : ''}</div>` : ''}
          ${ride.effort.modPct > 0 ? `<div class="eb-mod" style="width:${ride.effort.modPct}%">${ride.effort.modPct >= 14 ? ride.effort.modPct + '%' : ''}</div>` : ''}
          ${ride.effort.fortePct > 0 ? `<div class="eb-forte" style="width:${ride.effort.fortePct}%">${ride.effort.fortePct >= 14 ? ride.effort.fortePct + '%' : ''}</div>` : ''}
        </div>
        <div class="effort-legend">
          <span><i class="lg-sq bom"></i> Leve ${ride.effort.levePct}%</span>
          <span><i class="lg-sq mod"></i> Moderado ${ride.effort.modPct}%</span>
          <span><i class="lg-sq ok"></i> Forte ${ride.effort.fortePct}%</span>
        </div>

        <!-- Pacing em 4 Blocos (Q1..Q4) -->
        ${ride.quarters && ride.quarters.length === 4 ? `
          <div class="lbl" style="margin-top:14px">Pacing por Quarto do Pedal</div>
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
      </div>
    `;

    // 2. CONSISTÊNCIA SEM CULPA (ANTI-STREAK 6 SEMANAS)
    const cons = data.consistency;
    if (cons && cons.days42) {
      html += `
        <div class="card">
          <div class="lbl">Consistência Sem Culpa · Últimas 6 Semanas</div>
          <div class="sub">
            <b>${cons.activeDays} pedais</b> no período ·
            <b>${cons.naPazPct}%</b> na paz ·
            <b>${cons.fortePct}%</b> moderado/forte
          </div>
          <div class="anti-streak-grid">
            ${cons.days42.map(day => `
              <div class="as-cell ${day.badge || 'empty'}" title="${day.date}${day.km ? ` · ${day.km} km` : ''}"></div>
            `).join('')}
          </div>
          <div class="chart-legend" style="margin-top:8px">
            <span><i class="lg-sq bom"></i> Na Paz (base)</span>
            <span><i class="lg-sq ok"></i> Empolgou / No Talo</span>
          </div>
        </div>
      `;
    }

    // 3. EFICIÊNCIA DO MOTOR AO LONGO DO TEMPO
    const effs = data.efficiencyTrend || [];
    if (effs.length >= 2) {
      const minEff = Math.min(...effs.map(e => e.eff)) - 1.2;
      const maxEff = Math.max(...effs.map(e => e.eff)) + 0.5;
      const firstEff = effs[0].eff;
      const lastEff = effs[effs.length - 1].eff;
      const diffPct = Math.round(((lastEff - firstEff) / Math.max(1, firstEff)) * 100);

      html += `
        <div class="card">
          <div class="lbl">Eficiência do Motor · Evolução Real</div>
          <div class="sub">
            Quanto de velocidade real (sem vento) você entrega por batimento. Sobe até nos pedais leves!
            ${diffPct !== 0 ? `<b style="color:var(--ink)"> (${diffPct > 0 ? '+' : ''}${diffPct}% no período)</b>` : ''}
          </div>
          <div class="eff-chart">
            ${effs.map(pt => {
              const hPx = Math.max(18, Math.round(((pt.eff - minEff) / Math.max(1, maxEff - minEff)) * 78));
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

    // 4. PASSAPORTE VISUAL DE FLORIPA + MESMO TRECHO, OUTRO VOCÊ
    const passport = data.passport || [];
    const unlockedCount = passport.filter(p => p.unlocked).length;
    const sortedPassport = [...passport].sort((a, b) => (b.unlocked ? 1 : 0) - (a.unlocked ? 1 : 0) || b.visits - a.visits);

    html += `
      <div class="card">
        <div class="lbl">Passaporte de Floripa & Mesmo Trecho</div>
        <div class="sub">
          Trechos icônicos acendem automaticamente pelo GPS do Garmin. Quando você repete um trecho, comparamos seu esforço antes × hoje.
        </div>

        <div class="passport-poster">
          ${this.renderPassportSvg(passport)}
          <div class="passport-counter">
            <div class="pc-num">${unlockedCount}<span>/${passport.length}</span></div>
            <div class="pc-lbl">trechos<br>conquistados</div>
          </div>
        </div>

        <div style="margin-top:10px">
          ${sortedPassport.map(seg => `
            <div class="pt passport-item ${seg.unlocked ? 'unlocked' : 'locked'}">
              <div class="f" style="margin:0;justify-content:space-between;align-items:baseline">
                <b>${esc(seg.nome)}</b>
                <span class="tag ${seg.unlocked ? '' : 'o'}" style="${seg.unlocked ? '' : 'background:#E4E0D6;color:#6D6A62'}">
                  ${seg.unlocked ? `${seg.visits}x · ${seg.firstDate.slice(8, 10)}/${seg.firstDate.slice(5, 7)}` : 'A explorar'}
                </span>
              </div>
              <div class="sub" style="font-size:11.5px;margin-top:2px">${esc(seg.regiao)}</div>
              ${seg.firstPass && seg.latestPass ? `
                <div class="seg-compare">
                  <span>1ª vez: ${seg.firstPass.hr ? seg.firstPass.hr + ' bpm' : seg.firstPass.speed + ' km/h'} (${seg.firstPass.wind} km/h vento)</span>
                  <span>Última: ${seg.latestPass.hr ? seg.latestPass.hr + ' bpm' : seg.latestPass.speed + ' km/h'} (${seg.latestPass.wind} km/h)</span>
                  ${seg.hrDelta != null ? `
                    <b class="${seg.hrDelta <= 0 ? 'good' : ''}">
                      ${seg.hrDelta < 0
                        ? `${seg.hrDelta} bpm a menos${seg.windDelta > 0 ? ` mesmo com +${seg.windDelta} km/h de vento` : ''}`
                        : seg.hrDelta === 0 ? 'Mesmo custo cardíaco' : `+${seg.hrDelta} bpm (ritmo mais forte)`}
                    </b>
                  ` : ''}
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    // 5. MARCOS NATURAIS AUTOMÁTICOS
    const ms = data.milestones || {};
    html += `
      <div class="card">
        <div class="lbl">Marcos Naturais (Garmin)</div>
        <div class="milestones-grid">
          <div>
            <span>Maior pedal</span>
            <b>${ms.maxKm ? ms.maxKm.km + ' km' : '--'}</b>
            <small>${ms.maxKm ? ms.maxKm.date.slice(8, 10) + '/' + ms.maxKm.date.slice(5, 7) : ''}</small>
          </div>
          <div>
            <span>Maior tempo</span>
            <b>${ms.maxMin ? formatMinutes(ms.maxMin.min) : '--'}</b>
            <small>${ms.maxMin ? ms.maxMin.date.slice(8, 10) + '/' + ms.maxMin.date.slice(5, 7) : ''}</small>
          </div>
          <div>
            <span>Maior vento</span>
            <b>${ms.maxWind ? ms.maxWind.wind + ' km/h' : '--'}</b>
            <small>${ms.maxWind ? ms.maxWind.date.slice(8, 10) + '/' + ms.maxWind.date.slice(5, 7) : ''}</small>
          </div>
          <div>
            <span>Melhor estabilidade</span>
            <b>${ms.bestDrift ? '+' + ms.bestDrift.drift + '%' : '--'}</b>
            <small>${ms.bestDrift ? 'deriva em ' + ms.bestDrift.km + ' km' : 'pedais ≥ 40m'}</small>
          </div>
        </div>
      </div>
    `;

    el.innerHTML = html;
  }
};
