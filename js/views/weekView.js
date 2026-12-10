/**
 * ============================================================================
 * FLORIPA VELO - VIEW: SEMANA (PREVISÃO DE 7 DIAS INTERATIVA HORA A HORA)
 * - Filtro global (Geral / Vento / Chuva / Temp)
 * - Barra 05h–21h com régua de horários alinhada (06h, 09h, 12h, 15h, 18h, 21h)
 * - Marcação visual clara de noite e da melhor janela do dia
 * - Toque em qualquer dia para expandir tabela completa hora a hora
 * - Agendador (.ics) opcional e recolhido para manter foco total na previsão
 * - Zero emojis
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};
window.FloripaVelo.Views = window.FloripaVelo.Views || {};

window.FloripaVelo.Views.Week = {
  mode: 'geral',        // 'geral' | 'vento' | 'chuva' | 'temp'
  expandedDay: null,    // 'YYYY-MM-DD' expandido
  showPlanner: false,   // seção opcional de agendamento .ics

  setMode(mode) {
    if (this.mode === mode) return;
    const viewEl = window.FloripaVelo.Utils.$('#v-semana');
    const savedScroll = viewEl ? viewEl.scrollTop : 0;
    this.mode = mode;
    this.render();
    if (viewEl) viewEl.scrollTop = savedScroll;
  },

  toggleDay(dateStr) {
    const viewEl = window.FloripaVelo.Utils.$('#v-semana');
    const savedScroll = viewEl ? viewEl.scrollTop : 0;
    this.expandedDay = this.expandedDay === dateStr ? null : dateStr;
    this.render();
    if (viewEl) viewEl.scrollTop = savedScroll;
  },

  togglePlanner() {
    const viewEl = window.FloripaVelo.Utils.$('#v-semana');
    const savedScroll = viewEl ? viewEl.scrollTop : 0;
    this.showPlanner = !this.showPlanner;
    this.render();
    if (viewEl) viewEl.scrollTop = savedScroll;
  },

  // Ações de edição de sessão agendada (calendário opcional)
  editSession(id, field, value) {
    const session = window.FloripaVelo.State.schedule.find(x => x.id === id);
    if (!session) return;

    if (field === 'km') {
      session.km = Math.max(1, parseFloat(value) || session.km);
    } else if (field === 'hora') {
      session.hora = +value;
    } else if (field === 'tipo') {
      session.tipo = value;
      const isRecovery = window.FloripaVelo.Training.isRecoveryWeek(window.FloripaVelo.State.completedRides);
      session.km = window.FloripaVelo.Training.calculateKmForType(value, window.FloripaVelo.State.config, isRecovery);
    } else {
      session[field] = value;
    }

    window.FloripaVelo.State.save();
    this.render();
    window.FloripaVelo.Views.Today.render();
  },

  deleteSession(id) {
    window.FloripaVelo.State.schedule = window.FloripaVelo.State.schedule.filter(x => x.id !== id);
    window.FloripaVelo.State.save();
    this.render();
    window.FloripaVelo.Views.Today.render();
  },

  addSession() {
    const nextType = window.FloripaVelo.Training.getNextSessionType(
      window.FloripaVelo.State.completedRides,
      window.FloripaVelo.State.config.dias
    );
    const isRecovery = window.FloripaVelo.Training.isRecoveryWeek(window.FloripaVelo.State.completedRides);
    const km = window.FloripaVelo.Training.calculateKmForType(nextType, window.FloripaVelo.State.config, isRecovery);

    window.FloripaVelo.State.schedule.push({
      id: window.FloripaVelo.Utils.uid(),
      data: window.FloripaVelo.Utils.todayDateString(),
      hora: 7,
      tipo: nextType,
      km
    });

    window.FloripaVelo.State.save();
    this.render();
  },

  suggestAgain() {
    const suggested = window.FloripaVelo.Training.suggestWeeklyPlan(
      window.FloripaVelo.State.weather,
      window.FloripaVelo.State.config,
      window.FloripaVelo.State.completedRides
    );
    window.FloripaVelo.State.schedule = suggested;
    window.FloripaVelo.State.save();
    this.render();
    window.FloripaVelo.Views.Today.render();
  },

  exportSingleSessionIcs(id) {
    const session = window.FloripaVelo.State.schedule.find(x => x.id === id);
    if (session) {
      window.FloripaVelo.Calendar.downloadSingle(
        session,
        window.FloripaVelo.State.config,
        window.FloripaVelo.State.weather
      );
    }
  },

  exportAllSessionsIcs() {
    window.FloripaVelo.Calendar.downloadAll(
      window.FloripaVelo.State.schedule,
      window.FloripaVelo.State.config,
      window.FloripaVelo.State.weather
    );
  },

  render() {
    const el = window.FloripaVelo.Utils.$('#v-semana');
    const { config, weather, schedule } = window.FloripaVelo.State;
    const Utils = window.FloripaVelo.Utils;
    const { esc, pad2, formatMinutes, formatDateShort, getSevenDaysList, todayDateString } = Utils;
    const Config = window.FloripaVelo.Config;
    const Weather = window.FloripaVelo.Weather;
    const Training = window.FloripaVelo.Training;

    if (!config) return;

    const mode = this.mode;
    const modeDescriptions = {
      geral: 'Avaliação combinada (vento, chuva e calor) das 05h às 21h.',
      vento: 'Cores baseadas apenas na velocidade do vento e rajadas.',
      chuva: 'Cores baseadas apenas na probabilidade e volume de chuva.',
      temp: 'Cores baseadas na sensação térmica (conforto térmico).'
    };

    let html = `
      <div class="top-bar">
        <div>
          <h1>Sua <b>Semana</b></h1>
          <div class="sub">
            Previsão de 7 dias em ${esc(config.nome)}. Toque em qualquer dia para ver hora a hora.
          </div>
        </div>
        <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.open()">Ajustes</button>
      </div>

      <div class="card" style="margin-top:12px;padding:12px 14px">
        <div class="lbl" style="margin-bottom:6px">Visualizar semana por</div>
        <div class="filter-tabs" role="tablist" aria-label="Filtro da previsão semanal">
          <button type="button" class="filter-tab ${mode === 'geral' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Week.setMode('geral')">Geral</button>
          <button type="button" class="filter-tab ${mode === 'vento' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Week.setMode('vento')">Vento</button>
          <button type="button" class="filter-tab ${mode === 'chuva' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Week.setMode('chuva')">Chuva</button>
          <button type="button" class="filter-tab ${mode === 'temp' ? 'on' : ''}" onclick="window.FloripaVelo.Views.Week.setMode('temp')">Temp</button>
        </div>
        <div class="sub" style="font-size:11.5px">${modeDescriptions[mode]}</div>
        <div class="chart-legend" style="margin-top:6px">
          <span><i class="lg-sq bom"></i> Bom</span>
          <span><i class="lg-sq ok"></i> Atenção</span>
          <span><i class="lg-sq ruim"></i> Evite</span>
          <span class="lg-night"><i class="lg-night-mk"></i> Noite</span>
        </div>
      </div>
    `;

    if (!weather || !weather.hs) {
      html += `<div class="card">Carregando previsão da semana…</div>`;
      el.innerHTML = html;
      return;
    }

    const todayStr = todayDateString();
    const currentHour = new Date().getHours();
    const days7 = getSevenDaysList();
    const daysData = days7.map((d, idx) => ({
      date: d,
      idx,
      summary: Weather.getDaySummary(d, weather, mode)
    }));

    const validDays = daysData.filter(x => x.summary != null && x.summary.hasRemainingHours);
    const bestDayDate = validDays.length
      ? validDays.reduce((min, d) => (d.summary.effectiveScore <= min.summary.effectiveScore ? d : min)).date
      : null;

    const pillShort = {
      bom: 'Bom',
      ok: 'Atenção',
      ruim: 'Evite'
    };

    const tickMarks = [6, 9, 12, 15, 18, 21];

    // Cards dos 7 dias (com régua de horários alinhada e expansão hora a hora)
    html += daysData.map(({ date, idx, summary }) => {
      if (!summary) return '';

      const dailyDetails = weather.dd[date] || {};
      const isExpanded = this.expandedDay === date;
      const isToday = date === todayStr;
      const dayPrefix = isToday ? 'Hoje · ' : idx === 1 ? 'Amanhã · ' : '';
      const windDirShort = Utils.getWindDirectionShort(summary.d);
      const windDirName = Utils.getWindDirectionName(summary.d);

      // Faixa horária 05h–21h (17 blocos) + régua perfeitamente alinhada + destaque de horário habitual (Garmin)
      const Garmin = window.FloripaVelo.Garmin;
      const habitualDaySlots = Garmin ? Garmin.getDayHabitualSlots(date) : [];

      const stripHtml = summary.allDayHours.map(h => {
        const inBest = h.h >= summary.h0 && h.h < summary.hEnd;
        const isPast = isToday && h.h < currentHour;
        const isHabitual = habitualDaySlots.some(s => h.h >= s.hour && h.h < s.hour + 2);
        return `<i class="${h.status} ${h.isNight ? 'night' : ''} ${inBest ? 'in-best' : ''} ${isHabitual ? 'habitual' : ''} ${isPast ? 'past' : ''}" title="${pad2(h.h)}h"></i>`;
      }).join('');

      let habitualHtml = '';
      if (habitualDaySlots.length) {
        const firstSlot = habitualDaySlots[0];
        const slotHrs = summary.allDayHours.filter(h => h.h >= firstSlot.hour && h.h < firstSlot.hour + 2);
        if (slotHrs.length) {
          const aggHab = Weather.aggregateHours(slotHrs, mode);
          habitualHtml = `
            <div class="habitual-strip">
              <span class="tag" style="margin:0">Seu horário habitual</span>
              <span>
                <b>${pad2(firstSlot.hour)}h–${pad2(firstSlot.hour + 2)}h:</b>
                ${pillShort[aggHab.nt]} · Vento ${aggHab.v} km/h ${Utils.getWindDirectionShort(aggHab.d)} · Chuva ${aggHab.p}%
              </span>
            </div>
          `;
        }
      }

      const rulerHtml = summary.allDayHours.map(h => {
        const showTick = tickMarks.includes(h.h);
        return `<span>${showTick ? pad2(h.h) + 'h' : ''}</span>`;
      }).join('');

      // Resumo da melhor janela adaptado ao filtro ativo
      let windowMetricsText = `Vento ${summary.v} km/h ${windDirShort} · Chuva ${summary.p}%`;
      if (mode === 'vento') {
        windowMetricsText = `Vento médio ${summary.v} km/h de ${windDirName} · Rajada até ${summary.r} km/h`;
      } else if (mode === 'chuva') {
        windowMetricsText = `Chuva até ${summary.p}%${summary.mm >= 0.1 ? ` (${summary.mm} mm)` : ' (seco)'}`;
      } else if (mode === 'temp') {
        windowMetricsText = `Sensação ${summary.sens}° · UV máx ${Math.round(summary.uv)}`;
      }

      // Conteúdo expandido: tabela hora a hora (05h às 21h) + estratégia de vento do dia
      let expandedHtml = '';
      if (isExpanded) {
        const strategy = Config.getFloripaWindStrategy(summary.v, summary.d, {
          isNight: summary.isNightWindow
        });

        const rowsHtml = summary.allDayHours.map(h => {
          const inBest = h.h >= summary.h0 && h.h < summary.hEnd;
          const isPast = isToday && h.h < currentHour;
          const dirShort = Utils.getWindDirectionShort(h.d);
          const statusLbl = pillShort[h.status];

          return `
            <div class="day-hr-row ${inBest ? 'best-win' : ''} ${isPast ? 'past-row' : ''}">
              <div class="hr-col-time">
                <b>${pad2(h.h)}h</b>
                ${h.isNight ? '<span class="night-dot">N</span>' : ''}
              </div>
              <div class="hr-col-st">
                <i class="dot ${h.status}"></i>
                <span>${statusLbl}</span>
              </div>
              <div class="hr-col-wind">
                <b>${h.v}</b> <small>${dirShort}</small>
                ${(h.r || 0) >= h.v + 8 ? `<span class="hr-gust">raj ${h.r}</span>` : ''}
              </div>
              <div class="hr-col-rain ${h.p >= 40 ? 'alert' : ''}">
                ${h.p}%${h.mm >= 0.2 ? ` <small>${h.mm.toFixed(1)}mm</small>` : ''}
              </div>
              <div class="hr-col-temp">
                ${h.sens}°
              </div>
            </div>
          `;
        }).join('');

        expandedHtml = `
          <div class="day-expanded">
            <div class="day-hr-header">
              <span>Hora</span>
              <span>Status</span>
              <span>Vento km/h</span>
              <span>Chuva</span>
              <span style="text-align:right">Sens.</span>
            </div>
            <div class="day-hourly-table">
              ${rowsHtml}
            </div>
            <div class="day-hr-legend">
              <span><b>Borda verde:</b> melhor janela do dia</span>
              <span><b>N:</b> após o pôr do sol (${weather.ps[date] || '--'})</span>
            </div>
            <div class="tip-box" style="margin-top:10px;background:var(--bg)">
              <b>Estratégia para a melhor janela (${pad2(summary.h0)}h–${pad2(summary.hEnd)}h):</b>
              ${esc(strategy.detail)}
            </div>
          </div>
        `;
      }

      return `
        <div class="card dia ${isExpanded ? 'expanded' : ''}">
          <div class="dia-tap-area" onclick="window.FloripaVelo.Views.Week.toggleDay('${date}')">
            <div class="dh">
              <div class="dh-left">
                <b>${dayPrefix}${formatDateShort(date)}</b>
                ${date === bestDayDate ? '<span class="tag">Melhor dia</span>' : ''}
              </div>
              <span class="pill ${summary.nt}">${pillShort[summary.nt]}</span>
            </div>

            <!-- Linha do tempo 05h–21h com régua de horários alinhada -->
            <div class="strip-wrap">
              <div class="strip">${stripHtml}</div>
              <div class="strip-ticks">${rulerHtml}</div>
            </div>

            ${habitualHtml}

            <!-- Melhor janela + leitura rápida do padrão do dia -->
            <div class="day-best-row">
              <span class="day-best-win">
                ${summary.hasRemainingHours ? 'Melhor janela:' : 'Melhor janela hoje:'}
                <b>${pad2(summary.h0)}h às ${pad2(summary.hEnd)}h</b>${summary.isNightWindow ? ' (noite)' : ''}
              </span>
              <span class="day-best-sub">${esc(windowMetricsText)}</span>
            </div>

            <div class="day-narrative">${esc(summary.narrative)}</div>

            <!-- 3 métricas-chave limpas do dia -->
            <div class="day-metrics">
              <div>
                <span>Vento (05–21h)</span>
                <b>${summary.windMin}–${summary.windMax} km/h</b>
                <small>Rajada ${summary.gustMax} km/h</small>
              </div>
              <div>
                <span>Chuva</span>
                <b>${summary.rainMaxProb}%</b>
                <small>${summary.rainSumMm > 0 ? `${summary.rainSumMm} mm` : 'Sem acúmulo'}</small>
              </div>
              <div>
                <span>Temp · Sol</span>
                <b>${dailyDetails.tmin ?? '--'}° / ${dailyDetails.tmax ?? '--'}°</b>
                <small>${weather.sr[date] || '--'} – ${weather.ps[date] || '--'}</small>
              </div>
            </div>

            <div class="day-expand-bar">
              <span>${isExpanded ? 'Fechar previsão hora a hora ▲' : 'Ver previsão hora a hora ▼'}</span>
            </div>
          </div>

          ${expandedHtml}
        </div>
      `;
    }).join('');

    // Seção opcional de agendamento (.ics) recolhida por padrão
    const isRecovery = Training.isRecoveryWeek(window.FloripaVelo.State.completedRides);
    html += `
      <div class="card" style="margin-top:16px">
        <button type="button" class="collapsible-hdr" onclick="window.FloripaVelo.Views.Week.togglePlanner()">
          <div>
            <div class="lbl" style="margin:0;color:var(--ink)">Lembretes no Calendário (.ics) · Opcional</div>
            <div class="sub" style="font-size:11.5px;margin-top:2px">
              ${schedule.length} pedal(is) prontos para exportar para a agenda do iPhone / Google
            </div>
          </div>
          <span class="tag" style="margin:0">${this.showPlanner ? 'Ocultar' : 'Abrir'}</span>
        </button>

        ${this.showPlanner ? `
          <div style="margin-top:14px;border-top:1px solid var(--ln);padding-top:12px">
            <div class="sub" style="margin-bottom:10px">
              Dias distribuídos para <b>${config.dias} sessões semanais</b>.
              ${isRecovery ? '<b>Semana de recuperação</b> com volume reduzido.' : ''}
            </div>

            ${schedule.map(session => {
              const slot = Weather.getSlot(session.data, session.hora, weather);
              const hydration = Training.calculateHydrationAndFuel(session.km, config.vel, slot ? slot.sens : 25);
              const slotWindName = slot ? Utils.getWindDirectionName(slot.d) : '';

              return `
                <div class="pt" style="padding:10px 0">
                  <div class="f" style="margin:0">
                    <select onchange="window.FloripaVelo.Views.Week.editSession('${session.id}', 'data', this.value)">
                      ${days7.map(d => `<option value="${d}" ${d === session.data ? 'selected' : ''}>${formatDateShort(d)}</option>`).join('')}
                    </select>

                    <select onchange="window.FloripaVelo.Views.Week.editSession('${session.id}', 'hora', this.value)">
                      ${[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map(h => `
                        <option value="${h}" ${h === +session.hora ? 'selected' : ''}>${pad2(h)}h</option>
                      `).join('')}
                    </select>

                    <select onchange="window.FloripaVelo.Views.Week.editSession('${session.id}', 'tipo', this.value)">
                      ${Object.keys(Config.TIPOS_TREINO).map(k => `
                        <option value="${k}" ${session.tipo === k ? 'selected' : ''}>${Config.TIPOS_TREINO[k].nome}</option>
                      `).join('')}
                    </select>

                    <input class="sm" type="number" step="1" min="1" value="${session.km}"
                           onchange="window.FloripaVelo.Views.Week.editSession('${session.id}', 'km', this.value)">
                    <span class="sub">km</span>
                  </div>

                  <div class="sub" style="margin-top:8px">
                    ${slot ? `
                      <span class="tag ${slot.nt === 'bom' ? '' : 'o'}" style="margin:0">${pillShort[slot.nt]}</span>
                      Vento ${slot.v} km/h de ${slotWindName} · Chuva ${slot.p}%
                    ` : 'Sem dados de previsão detalhada para este horário.'}
                  </div>

                  <div class="sub" style="margin-top:4px">
                    ≈ ${formatMinutes(hydration.hours * 60)} · Leve ~${hydration.waterMl} ml de água
                  </div>

                  <div class="f" style="margin-top:8px">
                    <button class="btn" onclick="window.FloripaVelo.Views.Week.exportSingleSessionIcs('${session.id}')">
                      Salvar no Calendário
                    </button>
                    <button class="btn" onclick="window.FloripaVelo.Views.Week.deleteSession('${session.id}')">
                      Remover
                    </button>
                  </div>
                </div>
              `;
            }).join('')}

            <div class="f" style="margin-top:12px">
              <button class="btn p" onclick="window.FloripaVelo.Views.Week.suggestAgain()">Sugerir de Novo</button>
              <button class="btn" onclick="window.FloripaVelo.Views.Week.addSession()">+ Nova Sessão</button>
              <button class="btn k" onclick="window.FloripaVelo.Views.Week.exportAllSessionsIcs()">Exportar Todas (.ics)</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    el.innerHTML = html;
  }
};
