/**
 * ============================================================================
 * FLORIPA VELO - SERVIÇO DE CLIMA & PREVISÃO DO TEMPO (OPEN-METEO)
 * Motor climático completo com:
 * - Classificação independente por modo (Geral, Vento, Chuva, Temp)
 * - Veredito com motivo explícito (noite = atenção, nunca bloqueio por si só)
 * - Detecção de pista molhada pós-chuva (past_days=1)
 * - Alerta de virada / subida brusca de vento
 * - Resumo narrativo diário e janelas de 05h às 21h
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};

window.FloripaVelo.Weather = {
  // Tradução do índice UV
  getUvLabel(uv) {
    if (uv < 3) return 'baixo';
    if (uv < 6) return 'moderado';
    if (uv < 8) return 'alto';
    if (uv < 11) return 'muito alto';
    return 'extremo';
  },

  // Classificação horária por filtro: 'geral', 'vento', 'chuva', 'temp'
  classifyHourByMode(h, mode = 'geral') {
    if (!h) return 'bom';
    const gust = h.r || 0;
    const mm = h.mm || 0;

    if (mode === 'vento') {
      if (h.v >= 30 || gust >= 45) return 'ruim';
      if (h.v >= 18 || gust >= 32) return 'ok';
      return 'bom';
    }

    if (mode === 'chuva') {
      if (h.p >= 50 || mm >= 1.0) return 'ruim';
      if (h.p >= 25 || mm >= 0.2) return 'ok';
      return 'bom';
    }

    if (mode === 'temp') {
      if (h.sens >= 36 || h.sens <= 8) return 'ruim';
      if (h.sens >= 32 || h.sens <= 13) return 'ok';
      return 'bom';
    }

    // Modo 'geral': combina clima (chuva, vento/rajada e extremo térmico)
    const isRuim = h.p >= 50 || mm >= 1.0 || h.v >= 30 || gust >= 45 || h.sens >= 36 || h.sens <= 8;
    if (isRuim) return 'ruim';
    const isOk = h.p >= 25 || mm >= 0.2 || h.v >= 18 || gust >= 32 || h.sens >= 32 || h.sens <= 13;
    if (isOk) return 'ok';
    return 'bom';
  },

  // Compatibilidade: classificação geral da hora
  classifyHour(h) {
    return this.classifyHourByMode(h, 'geral');
  },

  // Identifica o fator principal limitante de uma hora (para exibir no gráfico Geral)
  getHourLimitInfo(h) {
    const gust = h.r || 0;
    const mm = h.mm || 0;

    // Prioridade para fatores 'ruim'
    if (h.p >= 50 || mm >= 1.0) {
      return { code: 'CHU', val: `${h.p}%`, label: 'Chuva', reason: `Chuva ${h.p}%${mm >= 0.2 ? ` (${mm.toFixed(1)} mm)` : ''}` };
    }
    if (h.v >= 30) {
      return { code: 'VEN', val: `${h.v}k`, label: 'Vento', reason: `Vento forte (${h.v} km/h)` };
    }
    if (gust >= 45) {
      return { code: 'RAJ', val: `${gust}k`, label: 'Rajada', reason: `Rajadas fortes (${gust} km/h)` };
    }
    if (h.sens >= 36) {
      return { code: 'CAL', val: `${h.sens}°`, label: 'Calor', reason: `Calor extremo (${h.sens}°)` };
    }
    if (h.sens <= 8) {
      return { code: 'FRI', val: `${h.sens}°`, label: 'Frio', reason: `Frio intenso (${h.sens}°)` };
    }

    // Fatores 'ok' (atenção)
    if (h.p >= 25 || mm >= 0.2) {
      return { code: 'CHU', val: `${h.p}%`, label: 'Chuva', reason: `Possível chuva (${h.p}%)` };
    }
    if (h.v >= 18) {
      return { code: 'VEN', val: `${h.v}k`, label: 'Vento', reason: `Vento moderado (${h.v} km/h)` };
    }
    if (gust >= 32) {
      return { code: 'RAJ', val: `${gust}k`, label: 'Rajada', reason: `Rajadas de ${gust} km/h` };
    }
    if (h.sens >= 32) {
      return { code: 'CAL', val: `${h.sens}°`, label: 'Calor', reason: `Calor (${h.sens}°)` };
    }
    if (h.sens <= 13) {
      return { code: 'FRI', val: `${h.sens}°`, label: 'Frio', reason: `Frio (${h.sens}°)` };
    }

    return { code: '', val: `${h.v}k`, label: 'Bom', reason: 'Condição favorável' };
  },

  // Pontuação visual 0..100 para altura da barra no modo Geral
  getHourSeverityScore(h) {
    const gust = h.r || 0;
    const mm = h.mm || 0;
    const rainScore = Math.max(h.p, mm >= 1.5 ? 92 : mm >= 0.5 ? 65 : mm >= 0.2 ? 42 : 0);
    const windScore = Math.max(h.v * 2.6, gust * 1.85);
    const tempScore = h.sens >= 32 ? (h.sens - 24) * 7.5 : h.sens <= 13 ? (19 - h.sens) * 7 : 0;
    return Math.min(100, Math.max(14, Math.round(Math.max(rainScore, windScore, tempScore))));
  },

  // Cálculo de pontuação de desconforto/dificuldade por modo (menor = melhor para pedalar)
  calculateDiscomfortScore(h, mode = 'geral') {
    const gust = h.r || 0;
    const mm = h.mm || 0;

    if (mode === 'vento') {
      return h.v + Math.max(0, gust - 25) * 0.6;
    }
    if (mode === 'chuva') {
      return h.p + mm * 25;
    }
    if (mode === 'temp') {
      return Math.abs(h.sens - 22) * 2.5;
    }

    const windPenalty = h.v + Math.max(0, gust - 30) * 0.5;
    const rainPenalty = h.p * 0.45 + mm * 18;
    const heatPenalty = Math.max(0, h.sens - 31) * 2.0 + Math.max(0, 14 - h.sens) * 1.5;
    return windPenalty + rainPenalty + heatPenalty;
  },

  // Agrega uma janela de horas (média de vento, máxima de chuva, sensação, etc.)
  aggregateHours(hours, mode = 'geral') {
    const count = hours.length;
    if (!count) return null;

    const avgWind = Math.round(hours.reduce((sum, h) => sum + h.v, 0) / count);
    const maxRain = Math.max(...hours.map(h => h.p));
    const sumMm = Math.round(hours.reduce((sum, h) => sum + (h.mm || 0), 0) * 10) / 10;
    const maxSens = Math.max(...hours.map(h => h.sens));
    const maxUv = Math.max(...hours.map(h => h.uv));
    const maxTemp = Math.max(...hours.map(h => h.temp));
    const maxGust = Math.max(...hours.map(h => h.r || 0));

    const result = {
      v: avgWind,
      d: hours[0].d,
      p: maxRain,
      mm: sumMm,
      sens: maxSens,
      uv: maxUv,
      temp: maxTemp,
      r: maxGust
    };

    result.sc = hours.reduce((sum, h) => sum + this.calculateDiscomfortScore(h, mode), 0) / count;
    result.nt = this.classifyHourByMode(result, mode);
    return result;
  },

  // Verifica se choveu nas últimas 3 horas (alerta de pista molhada pós-chuva)
  checkRecentRain(currentIdx, weatherData) {
    if (!weatherData || !weatherData.hs || currentIdx <= 0) {
      return { wet: false, recentMm: 0, hoursAgo: 0 };
    }
    const current = weatherData.hs[currentIdx];
    const pastHours = weatherData.hs.slice(Math.max(0, currentIdx - 3), currentIdx);
    const recentMm = Math.round(pastHours.reduce((sum, h) => sum + (h.mm || 0), 0) * 10) / 10;

    let hoursAgo = 0;
    for (let i = pastHours.length - 1; i >= 0; i--) {
      if ((pastHours[i].mm || 0) >= 0.2) {
        hoursAgo = pastHours.length - i;
        break;
      }
    }

    // Alerta útil quando parou de chover (ou chance atual é baixa), mas o asfalto ainda está molhado
    const wet = recentMm >= 0.4 && (current.mm || 0) < 0.3 && current.p < 40;
    return { wet, recentMm, hoursAgo };
  },

  // Detecta virada brusca de vento ou aumento forte nas próximas 4 horas
  detectWindShift(startIndex, weatherData) {
    if (!weatherData || !weatherData.hs) return null;
    const current = weatherData.hs[startIndex];
    const nextHours = weatherData.hs.slice(startIndex + 1, startIndex + 5);
    if (!current || !nextHours.length) return null;

    const Utils = window.FloripaVelo.Utils;
    const isCurrentSouth = current.d >= 135 && current.d <= 225;

    for (const h of nextHours) {
      const isSouth = h.d >= 135 && h.d <= 225;
      const diffDeg = Utils.angleDiff(current.d, h.d);
      const windJump = h.v - current.v;
      const dirName = Utils.getWindDirectionName(h.d);

      // 1. Entrada repentina de Vento Sul
      if (!isCurrentSouth && isSouth && h.v >= 16) {
        return {
          type: 'virada_sul',
          hour: h.h,
          wind: h.v,
          gust: h.r || 0,
          dirName,
          text: `Virada para Vento Sul prevista às ${Utils.pad2(h.h)}h (${h.v} km/h${h.r >= 28 ? `, rajadas ${h.r} km/h` : ''}). Planeje a volta com cuidado.`
        };
      }

      // 2. Aumento brusco de intensidade
      if ((windJump >= 8 && h.v >= 20) || ((h.r || 0) >= 38 && (current.r || 0) < 30)) {
        return {
          type: 'subida',
          hour: h.h,
          wind: h.v,
          gust: h.r || 0,
          dirName,
          text: `Vento ganha força às ${Utils.pad2(h.h)}h: sobe de ${current.v} para ${h.v} km/h de ${dirName}${h.r >= 32 ? ` (rajadas ${h.r} km/h)` : ''}.`
        };
      }

      // 3. Mudança forte de direção com vento relevante
      if (diffDeg >= 85 && h.v >= 16) {
        return {
          type: 'mudanca_dir',
          hour: h.h,
          wind: h.v,
          gust: h.r || 0,
          dirName,
          text: `Direção do vento gira para ${dirName} (${h.v} km/h) a partir das ${Utils.pad2(h.h)}h.`
        };
      }
    }

    return null;
  },

  // Decisão unificada para a tela "Hoje" com motivo explícito e regra justa para a noite
  evaluateCurrentDecision(startIndex, weatherData) {
    const Utils = window.FloripaVelo.Utils;
    const hours = weatherData.hs.slice(startIndex, startIndex + 3);
    const current = hours[0] || {};
    const maxRainProb = Math.max(...hours.map(x => x.p || 0));
    const sumRainMm = Math.round(hours.reduce((sum, x) => sum + (x.mm || 0), 0) * 10) / 10;
    const maxGust = Math.max(...hours.map(x => x.r || 0));
    const maxSens = Math.max(...hours.map(x => x.sens || 0));
    const maxWind = Math.max(...hours.map(x => x.v || 0));
    const maxUv = Math.round(Math.max(...hours.map(x => x.uv || 0)));
    const rainPeak = hours.find(x => x.p >= 50 || (x.mm || 0) >= 1.0);

    const now = new Date();
    const sunsetTime = weatherData.ps[current.dia] || '18:30';
    const sunriseTime = weatherData.sr[current.dia] || '06:00';
    const sunsetDate = new Date(`${current.dia}T${sunsetTime}:00`);
    const sunriseDate = new Date(`${current.dia}T${sunriseTime}:00`);
    const minsUntilSunset = Math.round((sunsetDate - now) / 60000);
    const isDaylight = now >= sunriseDate && now <= sunsetDate;
    const isNightOrDusk = !isDaylight || minsUntilSunset < 45;

    const recentRain = this.checkRecentRain(startIndex, weatherData);
    const windShift = this.detectWindShift(startIndex, weatherData);

    // Avaliação individual dos fatores climáticos
    const rainStatus = (maxRainProb >= 50 || sumRainMm >= 1.0)
      ? 'ruim'
      : (maxRainProb >= 25 || sumRainMm >= 0.2) ? 'ok' : 'bom';

    const windStatus = (maxWind >= 30 || maxGust >= 45)
      ? 'ruim'
      : (maxWind >= 18 || maxGust >= 32) ? 'ok' : 'bom';

    const tempStatus = (maxSens >= 36 || current.sens <= 8)
      ? 'ruim'
      : (maxSens >= 32 || current.sens <= 13) ? 'ok' : 'bom';

    // Noite / crepúsculo NUNCA bloqueia sozinho: no máximo 'ok' (atenção com luzes)
    const lightStatus = isNightOrDusk ? 'ok' : 'bom';
    const wetStatus = recentRain.wet ? 'ok' : 'bom';

    const rank = { bom: 0, ok: 1, ruim: 2 };
    const climateVerdict = [rainStatus, windStatus, tempStatus]
      .reduce((max, st) => (rank[st] > rank[max] ? st : max), 'bom');

    const overallVerdict = [climateVerdict, lightStatus, wetStatus]
      .reduce((max, st) => (rank[st] > rank[max] ? st : max), 'bom');

    // Construção do motivo explícito (1 frase direta explicando o veredito)
    const ruimReasons = [];
    if (rainStatus === 'ruim') {
      ruimReasons.push(`chuva alta (${maxRainProb}%${rainPeak ? `, pico às ${Utils.pad2(rainPeak.h)}h` : ''})`);
    }
    if (windStatus === 'ruim') {
      ruimReasons.push(maxGust >= 45 ? `rajadas fortes (${maxGust} km/h)` : `vento forte (${maxWind} km/h)`);
    }
    if (tempStatus === 'ruim') {
      ruimReasons.push(maxSens >= 36 ? `calor extremo (${maxSens}°)` : `frio intenso (${current.sens}°)`);
    }

    const okReasons = [];
    if (rainStatus === 'ok') okReasons.push(`chance de garoa (${maxRainProb}%)`);
    if (windStatus === 'ok') {
      okReasons.push(maxGust >= 32 ? `rajadas de ${maxGust} km/h` : `vento moderado (${maxWind} km/h)`);
    }
    if (tempStatus === 'ok') {
      okReasons.push(current.sens <= 13 ? `frio (${current.sens}°, use corta-vento)` : `calor (${maxSens}°)`);
    }
    if (recentRain.wet && rainStatus === 'bom') {
      okReasons.push(`choveu há pouco (${recentRain.recentMm} mm): pista pode estar molhada`);
    }

    let reason = '';
    if (overallVerdict === 'ruim') {
      reason = `Motivo: ${ruimReasons.join(' + ')}.`;
    } else if (overallVerdict === 'ok') {
      if (climateVerdict === 'bom' && !recentRain.wet && isNightOrDusk) {
        reason = !isDaylight
          ? 'Clima favorável, mas já é noite · use farol e luz traseira.'
          : `Clima favorável, mas escurece em ${Math.max(1, minsUntilSunset)} min · leve luzes.`;
      } else {
        const parts = [];
        if (isNightOrDusk) parts.push(!isDaylight ? 'pedal noturno (use luzes)' : `pôr do sol às ${sunsetTime}`);
        parts.push(...okReasons);
        const joined = parts.join(' · ');
        reason = `Atenção: ${joined.charAt(0).toLowerCase() + joined.slice(1)}.`;
      }
    } else {
      reason = `Vento leve (${current.v} km/h), pista seca e boa visibilidade.`;
    }

    return {
      verdict: overallVerdict,
      climateVerdict,
      reason,
      statuses: {
        rain: rainStatus,
        wind: windStatus,
        temp: tempStatus,
        light: lightStatus,
        wet: wetStatus
      },
      metrics: {
        wind: current.v,
        maxWind,
        windDir: current.d,
        gust: current.r || 0,
        maxGust,
        rainProb: current.p,
        maxRainProb,
        sumRainMm,
        sens: current.sens,
        maxSens,
        uv: Math.round(current.uv || 0),
        maxUv,
        isDaylight,
        isNightOrDusk,
        minsUntilSunset,
        sunsetTime,
        sunriseTime
      },
      recentRain,
      windShift
    };
  },

  // Próxima janela boa para pedalar (diurna ou noturna limpa)
  getNextGoodWindow(startIndex, weatherData) {
    const hours = weatherData.hs;
    const Utils = window.FloripaVelo.Utils;
    const current = hours[startIndex];
    if (!current) return '';

    const isGoodClimate = x => this.classifyHour(x) === 'bom';
    const isDayWindow = x => isGoodClimate(x) && !Utils.isNightHour(x.dia, x.h, weatherData);

    // Se o clima está bom agora durante o dia
    if (isDayWindow(current)) {
      let j = startIndex;
      while (j + 1 < hours.length && isDayWindow(hours[j + 1]) && hours[j + 1].dia === current.dia) {
        j++;
      }
      return `Janela diurna favorável até às ${Utils.pad2(hours[j].h + 1)}h.`;
    }

    // Se o clima está bom agora à noite, avisa sobre o próximo amanhecer também
    if (isGoodClimate(current) && Utils.isNightHour(current.dia, current.h, weatherData)) {
      const nextDayIdx = hours.findIndex((x, i) => i > startIndex && isDayWindow(x));
      if (nextDayIdx > -1) {
        const nextH = hours[nextDayIdx];
        const dayLabel = nextH.dia === current.dia ? 'hoje' : Utils.formatDateShort(nextH.dia);
        return `Próxima janela com luz solar: ${dayLabel} às ${Utils.pad2(nextH.h)}h.`;
      }
      return 'Clima favorável agora para pedal noturno com farol.';
    }

    const nextIndex = hours.findIndex((x, i) => i > startIndex && isDayWindow(x));
    if (nextIndex < 0) {
      return 'Sem janela ideal diurna prevista nos próximos 7 dias.';
    }

    const nextHour = hours[nextIndex];
    const dayLabel = nextHour.dia === current.dia
      ? 'hoje'
      : Utils.formatDateShort(nextHour.dia);

    return `Próxima janela favorável: ${dayLabel} às ${Utils.pad2(nextHour.h)}h.`;
  },

  // Janela de Ouro de Hoje (melhor faixa de 2-3h para sair hoje, 05h às 21h)
  getGoldenWindow(weatherData, todayStr) {
    if (!weatherData || !weatherData.hs) return null;
    const Utils = window.FloripaVelo.Utils;
    const dayHours = weatherData.hs.filter(x => x.dia === todayStr && x.h >= 5 && x.h <= 21);
    if (!dayHours.length) return null;

    // Prioriza horas com luz solar, mas se todas estiverem ruins considera o começo da noite também
    const daylightHours = dayHours.filter(x => !Utils.isNightHour(todayStr, x.h, weatherData));
    const pool = daylightHours.length >= 2 ? daylightHours : dayHours;

    let bestBlock = null;
    let bestAvgScore = Infinity;

    for (let i = 0; i <= Math.max(0, pool.length - 2); i++) {
      const block = pool.slice(i, Math.min(pool.length, i + 3));
      const avgScore = block.reduce((s, h) => s + this.calculateDiscomfortScore(h, 'geral'), 0) / block.length;
      if (avgScore < bestAvgScore) {
        bestAvgScore = avgScore;
        bestBlock = block;
      }
    }

    if (!bestBlock || !bestBlock.length) return null;

    const startH = bestBlock[0].h;
    const endH = bestBlock[bestBlock.length - 1].h + 1;
    const avgV = Math.round(bestBlock.reduce((s, h) => s + h.v, 0) / bestBlock.length);
    const maxRain = Math.max(...bestBlock.map(h => h.p));
    const maxDayWind = Math.max(...dayHours.map(x => x.v));

    const currentH = new Date().getHours();
    const isNow = currentH >= startH && currentH < endH;
    const alreadyPassed = currentH >= endH;

    let statusText = '';
    if (isNow) {
      statusText = `Janela aberta agora · melhor ritmo até às ${Utils.pad2(endH)}h.`;
    } else if (currentH < startH) {
      statusText = `Melhor horário de hoje: das ${Utils.pad2(startH)}h às ${Utils.pad2(endH)}h.`;
    } else {
      statusText = `A melhor janela de hoje já passou (${Utils.pad2(startH)}h–${Utils.pad2(endH)}h).`;
    }

    const windDir = Utils.getWindDirectionName(bestBlock[0].d);
    let detailText = `Vento ~${avgV} km/h de ${windDir} · Chuva até ${maxRain}%.`;
    if (maxDayWind >= avgV + 7) {
      detailText += ` Em outros horários o vento sobe até ${maxDayWind} km/h.`;
    }

    return {
      horario: `${Utils.pad2(startH)}h às ${Utils.pad2(endH)}h`,
      startH,
      endH,
      avgV,
      maxRain,
      maxDayWind,
      statusText,
      detailText,
      isNow,
      alreadyPassed
    };
  },

  // Resumo completo de um dia (05h às 21h) com suporte a filtro ('geral', 'vento', 'chuva', 'temp')
  // Mantém compatibilidade com Training.suggestWeeklyPlan (h0, n, sc, nt, v, d, p, sens, maxUv, maxSens)
  getDaySummary(dayString, weatherData, mode = 'geral') {
    if (!weatherData || !weatherData.hs) return null;
    const Utils = window.FloripaVelo.Utils;
    const today = Utils.todayDateString();
    const currentHour = new Date().getHours();

    // Todas as horas relevantes do dia para leitura completa (05h até 21h = 17 blocos)
    const allDayHours = weatherData.hs
      .filter(x => x.dia === dayString && x.h >= 5 && x.h <= 21)
      .map(x => ({
        ...x,
        isNight: Utils.isNightHour(dayString, x.h, weatherData),
        status: this.classifyHourByMode(x, mode),
        limitInfo: this.getHourLimitInfo(x)
      }));

    if (!allDayHours.length) return null;

    // Horas elegíveis para escolher a "melhor janela" (hoje só futuras/atuais; nos demais dias 05h-21h)
    const eligible = allDayHours.filter(x => (dayString !== today || x.h >= currentHour));
    const windowPool = eligible.length ? eligible : allDayHours;

    // Preferência leve por horário com luz natural em empate técnico
    let bestWindow = null;
    for (let i = 0; i < windowPool.length; i++) {
      const sliceLen = windowPool.length - i >= 3 ? 3 : Math.min(2, windowPool.length - i);
      const windowHours = windowPool.slice(i, i + sliceLen);
      // Garante horas contíguas
      if (windowHours.length > 1 && windowHours[windowHours.length - 1].h - windowHours[0].h !== windowHours.length - 1) {
        continue;
      }
      const agg = this.aggregateHours(windowHours, mode);
      const nightTieBreaker = windowHours.every(h => h.isNight) ? 3.5 : 0;
      const effectiveScore = agg.sc + nightTieBreaker;

      if (!bestWindow || effectiveScore < bestWindow.effectiveScore) {
        bestWindow = {
          ...agg,
          effectiveScore,
          h0: windowHours[0].h,
          hEnd: windowHours[windowHours.length - 1].h + 1,
          n: windowHours.length,
          isNightWindow: windowHours.every(h => h.isNight)
        };
      }
    }

    // Análise narrativa por turno (Manhã 05–11h, Tarde 12–17h, Noite 18–21h)
    const morning = allDayHours.filter(x => x.h >= 5 && x.h <= 11);
    const afternoon = allDayHours.filter(x => x.h >= 12 && x.h <= 17);
    const evening = allDayHours.filter(x => x.h >= 18 && x.h <= 21);

    const turnStatus = arr => {
      if (!arr.length) return 'bom';
      const badCount = arr.filter(x => x.status === 'ruim').length;
      const okCount = arr.filter(x => x.status === 'ok').length;
      if (badCount >= Math.ceil(arr.length / 2)) return 'ruim';
      if (badCount + okCount >= Math.ceil(arr.length / 2)) return 'ok';
      return 'bom';
    };

    const mSt = turnStatus(morning);
    const aSt = turnStatus(afternoon);
    const eSt = turnStatus(evening);

    const windMin = Math.min(...allDayHours.map(x => x.v));
    const windMax = Math.max(...allDayHours.map(x => x.v));
    const gustMax = Math.max(...allDayHours.map(x => x.r || 0));
    const rainMaxProb = Math.max(...allDayHours.map(x => x.p));
    const rainSumMm = Math.round(allDayHours.reduce((s, x) => s + (x.mm || 0), 0) * 10) / 10;
    const maxUv = Math.max(...allDayHours.map(x => x.uv));
    const maxSens = Math.max(...allDayHours.map(x => x.sens));
    const minSens = Math.min(...allDayHours.map(x => x.sens));

    // Narrativa objetiva em 1 linha explicando o padrão do dia sob o filtro atual
    let narrative = '';
    const badHours = allDayHours.filter(x => x.status === 'ruim');
    const goodHours = allDayHours.filter(x => x.status === 'bom');

    if (mode === 'vento') {
      if (badHours.length === 0 && allDayHours.every(x => x.status === 'bom')) {
        narrative = `Vento calmo o dia todo (${windMin}–${windMax} km/h).`;
      } else if (mSt === 'bom' && (aSt !== 'bom')) {
        narrative = `Manhã mais calma · vento sobe à tarde (até ${Math.max(...afternoon.map(x => x.v))} km/h).`;
      } else if (mSt !== 'bom' && aSt === 'bom') {
        narrative = `Vento mais forte cedo · acalma à tarde.`;
      } else if (eSt === 'bom' && aSt !== 'bom') {
        narrative = `Dia ventoso (máx ${windMax} km/h) · alivia no início da noite.`;
      } else {
        narrative = `Vento entre ${windMin} e ${windMax} km/h (rajadas até ${gustMax} km/h).`;
      }
    } else if (mode === 'chuva') {
      if (rainMaxProb < 20 && rainSumMm < 0.2) {
        narrative = 'Tempo seco o dia inteiro · pista livre de chuva.';
      } else if (mSt === 'bom' && aSt !== 'bom') {
        const firstRain = afternoon.find(x => x.status !== 'bom');
        narrative = `Manhã seca · chuva prevista a partir das ${firstRain ? Utils.pad2(firstRain.h) + 'h' : 'tarde'} (até ${rainMaxProb}%).`;
      } else if (mSt !== 'bom' && aSt === 'bom') {
        narrative = `Chuva pela manhã · tempo seca à tarde.`;
      } else if (badHours.length >= 8) {
        narrative = `Chuva persistente ao longo do dia (máx ${rainMaxProb}%, ${rainSumMm} mm).`;
      } else {
        narrative = `Possibilidade de chuva isolada (pico de ${rainMaxProb}%).`;
      }
    } else if (mode === 'temp') {
      if (maxSens >= 32) {
        narrative = `Calor forte à tarde (sensação até ${maxSens}°) · prefira sair bem cedo.`;
      } else if (minSens <= 13) {
        narrative = `Manhã fria (${minSens}°) · leve corta-vento ou manguito.`;
      } else {
        narrative = `Temperatura agradável o dia todo (sensação ${minSens}° a ${maxSens}°).`;
      }
    } else {
      // Modo Geral
      if (goodHours.length >= allDayHours.length - 2) {
        narrative = 'Condição excelente praticamente o dia inteiro.';
      } else if (badHours.length >= 10) {
        const mainCause = rainMaxProb >= 50 ? `chuva forte (até ${rainMaxProb}%)` : `vento forte (até ${windMax} km/h)`;
        narrative = `Dia difícil para pedalar: ${mainCause}.`;
      } else if (mSt === 'bom' && aSt !== 'bom') {
        const afternoonRain = Math.max(...afternoon.map(x => x.p));
        const afternoonWind = Math.max(...afternoon.map(x => x.v));
        const why = afternoonRain >= 40 ? `chuva à tarde (${afternoonRain}%)` : `vento sobe à tarde (${afternoonWind} km/h)`;
        narrative = `Manhã favorável · ${why}.`;
      } else if (mSt !== 'bom' && aSt === 'bom') {
        narrative = 'Manhã instável · melhora bem no período da tarde.';
      } else if (mSt !== 'bom' && aSt !== 'bom' && eSt === 'bom') {
        narrative = 'Dia instável · melhora no início da noite (leve farol).';
      } else {
        narrative = `Dia misto · melhor aproveitar a janela das ${Utils.pad2(bestWindow.h0)}h às ${Utils.pad2(bestWindow.hEnd)}h.`;
      }
    }

    return {
      ...bestWindow,
      hasRemainingHours: eligible.length > 0,
      allDayHours,
      narrative,
      windMin,
      windMax,
      gustMax,
      rainMaxProb,
      rainSumMm,
      maxUv,
      maxSens,
      minSens
    };
  },

  // Slot específico por dia e hora
  getSlot(dayString, hour, weatherData) {
    if (!weatherData || !weatherData.hs) return null;
    const match = weatherData.hs.filter(x => x.dia === dayString && x.h >= hour && x.h <= hour + 1);
    return match.length ? this.aggregateHours(match) : null;
  },

  // Lê cache local de clima (conserta bug de inicialização sem cache)
  loadCachedForecast(config) {
    if (!config || !config.lat || !config.lng) return null;
    const cacheKey = config.lat.toFixed(2) + config.lng.toFixed(2);
    try {
      const raw = localStorage.getItem('fv3_wx');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.d && parsed.k === cacheKey) {
        const ageMs = Date.now() - (parsed.t || 0);
        return {
          data: parsed.d,
          fresh: ageMs < 25 * 60 * 1000, // 25 min
          ageMinutes: Math.round(ageMs / 60000)
        };
      }
    } catch (e) {}
    return null;
  },

  // Busca dados na API Open-Meteo (com past_days=1 para checar chuva recente/pista molhada)
  async fetchForecast(config, force = false) {
    if (!config || !config.lat || !config.lng) return null;

    const cacheKey = config.lat.toFixed(2) + config.lng.toFixed(2);
    const cached = this.loadCachedForecast(config);

    // Se temos cache válido e não é atualização forçada, devolve instantaneamente
    if (!force && cached && cached.fresh) {
      window.FloripaVelo.State.weather = cached.data;
      return cached.data;
    }

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${config.lat}&longitude=${config.lng}&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max&timezone=America%2FSao_Paulo&past_days=1&forecast_days=7`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Falha na resposta Open-Meteo');

      const json = await res.json();
      const H = json.hourly;
      const Q = json.daily;
      const mapDaily = fn => Object.fromEntries(Q.time.map((d, i) => [d, fn(i)]));

      const weather = {
        hs: H.time.map((t, i) => ({
          dia: t.slice(0, 10),
          h: +t.slice(11, 13),
          temp: Math.round(H.temperature_2m[i]),
          sens: Math.round(H.apparent_temperature[i]),
          p: H.precipitation_probability[i] || 0,
          mm: H.precipitation[i] || 0,
          v: Math.round(H.wind_speed_10m[i]),
          d: H.wind_direction_10m[i],
          r: Math.round(H.wind_gusts_10m[i]),
          uv: H.uv_index[i] || 0
        })),
        ps: mapDaily(i => Q.sunset[i].slice(11, 16)),
        sr: mapDaily(i => Q.sunrise[i].slice(11, 16)),
        dd: mapDaily(i => ({
          tmin: Math.round(Q.temperature_2m_min[i]),
          tmax: Math.round(Q.temperature_2m_max[i]),
          mm: Math.round(Q.precipitation_sum[i] * 10) / 10,
          rj: Math.round(Q.wind_gusts_10m_max[i])
        }))
      };

      const cacheObj = { t: Date.now(), k: cacheKey, d: weather };
      try {
        localStorage.setItem('fv3_wx', JSON.stringify(cacheObj));
      } catch (e) {}
      window.FloripaVelo.State.weatherCache = cacheObj;
      window.FloripaVelo.State.weather = weather;
      return weather;
    } catch (err) {
      console.warn('Erro ao carregar clima:', err);
      if (cached && cached.data) {
        window.FloripaVelo.State.weather = cached.data;
        window.FloripaVelo.State.weather.velha = true;
        return cached.data;
      }
      return null;
    }
  },

  // Busca em lote o microclima atual das 7 regiões de Floripa (1 única requisição Open-Meteo)
  islandCache: null,
  async fetchIslandMicroclimates(force = false) {
    if (!force && this.islandCache && (Date.now() - this.islandCache.t < 15 * 60 * 1000)) {
      return this.islandCache.items;
    }

    const regions = window.FloripaVelo.Config.RADAR_REGIONS_FLORIPA || [];
    if (!regions.length) return [];

    const lats = regions.map(r => r.lat).join(',');
    const lngs = regions.map(r => r.lng).join(',');

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&current=temperature_2m,apparent_temperature,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=precipitation_probability&timezone=America%2FSao_Paulo&forecast_days=1`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Falha no lote Open-Meteo da Ilha');
      const json = await res.json();
      const list = Array.isArray(json) ? json : [json];
      const currentH = new Date().getHours();

      const items = regions.map((reg, idx) => {
        const entry = list[idx] || {};
        const cur = entry.current || {};
        const rainProbArr = (entry.hourly && entry.hourly.precipitation_probability) || [];
        const rainProb = rainProbArr[currentH] != null ? rainProbArr[currentH] : 0;

        const pointData = {
          v: Math.round(cur.wind_speed_10m || 0),
          d: Math.round(cur.wind_direction_10m || 0),
          r: Math.round(cur.wind_gusts_10m || 0),
          mm: Math.round((cur.precipitation || 0) * 10) / 10,
          p: rainProb,
          temp: Math.round(cur.temperature_2m || 0),
          sens: Math.round(cur.apparent_temperature || 0)
        };

        return {
          ...reg,
          ...pointData,
          status: this.classifyHourByMode(pointData, 'geral'),
          score: this.calculateDiscomfortScore(pointData, 'geral')
        };
      });

      this.islandCache = { t: Date.now(), items };
      return items;
    } catch (e) {
      console.warn('Erro ao buscar microclimas da Ilha:', e);
      return this.islandCache ? this.islandCache.items : [];
    }
  },

  // Física de ciclismo para "Que horas dar meia-volta?" considerando vento na ida e na volta
  calculateTurnaround({ baseSpeedKmh = 18, outboundBearingDeg = 0, windOut, windBack, totalMinutes = 60, startDate = new Date() }) {
    const v0 = Math.max(10, Math.min(35, baseSpeedKmh || 18)) / 3.6;
    const m = 82;
    const g = 9.81;
    const crr = 0.0055;
    const rho = 1.20;
    const cda = 0.44;
    const fRoll = m * g * crr;
    const pBase = v0 * (fRoll + 0.5 * rho * cda * v0 * v0);

    // Resolve velocidade real no solo (km/h) para uma componente de vento contra (+ contra, - a favor)
    // Aplica fator 0.65 para compensação natural de postura (abaixar tronco) e esforço no vento contra
    const solveSpeedKmh = headwindKmh => {
      const wMs = (headwindKmh * 0.65) / 3.6;
      let lo = 1.5;
      let hi = 14.0;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        const vAir = mid + wMs;
        const fAero = 0.5 * rho * cda * vAir * Math.abs(vAir);
        const p = mid * Math.max(0.5, fRoll + fAero);
        if (p < pBase) lo = mid;
        else hi = mid;
      }
      const solvedKmh = ((lo + hi) / 2) * 3.6;
      const minKmh = Math.max(9, baseSpeedKmh * 0.65);
      const maxKmh = Math.min(baseSpeedKmh * 1.28, baseSpeedKmh + 6);
      return Math.round(Math.max(minKmh, Math.min(maxKmh, solvedKmh)) * 10) / 10;
    };

    const wOut = windOut || { v: 0, d: 0 };
    const wBack = windBack || wOut;

    // Componente de vento contra na IDA (bearing -> outbound) e na VOLTA (outbound + 180)
    const headwindOut = wOut.v * Math.cos((outboundBearingDeg - wOut.d) * Math.PI / 180);
    const returnBearingDeg = (outboundBearingDeg + 180) % 360;
    const headwindBack = wBack.v * Math.cos((returnBearingDeg - wBack.d) * Math.PI / 180);

    const speedOut = solveSpeedKmh(headwindOut);
    const speedBack = solveSpeedKmh(headwindBack);

    const safeTotal = Math.max(15, Math.round(totalMinutes));
    // Distância de ida == distância de volta => tOut / tBack = speedBack / speedOut
    const outMinutes = Math.max(5, Math.min(safeTotal - 5, Math.round(safeTotal * (speedBack / (speedOut + speedBack)))));
    const backMinutes = safeTotal - outMinutes;

    const turnaroundDate = new Date(startDate.getTime() + outMinutes * 60000);
    const arrivalDate = new Date(startDate.getTime() + safeTotal * 60000);

    const oneWayKm = Math.round((speedOut * (outMinutes / 60)) * 10) / 10;
    const totalKm = Math.round(oneWayKm * 2 * 10) / 10;

    // Quanto o ciclista atrasaria se virasse ingênuo em 50/50 do tempo
    const halfTimeDist = speedOut * ((safeTotal / 2) / 60);
    const naiveBackMins = Math.round((halfTimeDist / speedBack) * 60);
    const naiveLateMins = Math.round((safeTotal / 2 + naiveBackMins) - safeTotal);

    const describeLeg = hw => {
      if (hw >= 6) return 'contra o vento';
      if (hw <= -6) return 'com vento a favor';
      return 'vento leve / lateral';
    };

    return {
      totalMinutes: safeTotal,
      outMinutes,
      backMinutes,
      speedOut,
      speedBack,
      headwindOut: Math.round(headwindOut),
      headwindBack: Math.round(headwindBack),
      outDesc: describeLeg(headwindOut),
      backDesc: describeLeg(headwindBack),
      oneWayKm,
      totalKm,
      turnaroundDate,
      arrivalDate,
      naiveLateMins
    };
  }
};
