/**
 * ============================================================================
 * FLORIPA VELO — CLOUDFLARE WORKER (GARMIN VIA INTERVALS.ICU + OPEN-METEO)
 * ============================================================================
 * Deploy gratuito em 2 minutos (sem KV, sem banco externo, sem cartão):
 * 1. Crie um Worker em dash.cloudflare.com → Workers & Pages → Create Worker.
 * 2. Cole este arquivo inteiro e clique em Deploy.
 * 3. Em Settings → Variables and Secrets, adicione 2 segredos:
 *    - INTERVALS_API_KEY : sua chave de API do intervals.icu (Settings → Developer Settings)
 *    - APP_PIN           : um PIN pessoal (ex: 4829) para proteger seus dados
 *
 * Endpoints:
 *   GET /ping            → valida PIN e conexão com Intervals.icu
 *   GET /sync?days=90    → retorna Raio-X dos pedais, Eficiência, Passaporte,
 *                          Horários Habituais, Calibração Meia-Volta e Carga Recente
 *   GET /ride/:id        → retorna Raio-X detalhado de um pedal específico
 * ============================================================================
 */

const PASSPORT_SEGMENTS = [
  { id: 'bm_norte', nome: 'Beira-Mar Norte', regiao: 'Centro / Agronômica', lat: -27.5836, lng: -48.5400, radiusKm: 1.4 },
  { id: 'ponte', nome: 'Ponte Hercílio Luz', regiao: 'Travessia Canal', lat: -27.5938, lng: -48.5700, radiusKm: 0.7 },
  { id: 'bm_cont', nome: 'Beira-Mar Continental', regiao: 'Estreito / Balneário', lat: -27.5850, lng: -48.5840, radiusKm: 1.2 },
  { id: 'coqueiros', nome: 'Coqueiros / Itaguaçu', regiao: 'Continente Sul', lat: -27.6085, lng: -48.5835, radiusKm: 1.3 },
  { id: 'sao_jose', nome: 'Beira-Mar São José', regiao: 'Continente', lat: -27.6050, lng: -48.6130, radiusKm: 1.5 },
  { id: 'expressa_sul', nome: 'Via Expressa Sul', regiao: 'Saco dos Limões → Seta', lat: -27.6280, lng: -48.5300, radiusKm: 1.8 },
  { id: 'aeroporto', nome: 'Boulevard 14/32 (Aeroporto)', regiao: 'Carianos / Sul', lat: -27.6700, lng: -48.5450, radiusKm: 1.4 },
  { id: 'santo_antonio', nome: 'Santo Antônio / Cacupé', regiao: 'Norte / Oeste', lat: -27.5080, lng: -48.5180, radiusKm: 1.8 },
  { id: 'lagoa', nome: 'Av. das Rendeiras (Lagoa)', regiao: 'Leste da Ilha', lat: -27.6048, lng: -48.4580, radiusKm: 1.5 },
  { id: 'campeche', nome: 'Campeche / Pequeno Príncipe', regiao: 'Sul da Ilha', lat: -27.6880, lng: -48.4860, radiusKm: 1.8 }
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-App-Pin',
  'Content-Type': 'application/json; charset=utf-8'
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS_HEADERS });
}

function distKm(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function bearingDeg(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const y = Math.sin((lng2 - lng1) * rad) * Math.cos(lat2 * rad);
  const x = Math.cos(lat1 * rad) * Math.sin(lat2 * rad) -
            Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos((lng2 - lng1) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

function dirShort(deg) {
  const arr = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  return arr[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function isoDateOffset(daysBack) {
  // Horário de Florianópolis / Brasília (UTC-3)
  const brtNow = Date.now() - 3 * 3600000;
  const d = new Date(brtNow - daysBack * 86400000);
  return d.toISOString().slice(0, 10);
}

// ============================================================================
// INTERVALS.ICU CLIENT
// ============================================================================
async function fetchIntervals(path, env) {
  const auth = 'Basic ' + btoa('API_KEY:' + env.INTERVALS_API_KEY);
  const res = await fetch(`https://intervals.icu/api/v1${path}`, {
    headers: { Authorization: auth, Accept: 'application/json' }
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Intervals.icu HTTP ${res.status}: ${txt.slice(0, 140)}`);
  }
  return res.json();
}

// Busca clima exato da hora do pedal:
// - Pedais recentes (<= 2 dias): Forecast API com past_days=2 (zero atraso!)
// - Pedais antigos (> 2 dias): Archive API (ERA5)
async function fetchRideWeather(dateStr, lat, lng) {
  const rideMs = new Date(`${dateStr}T12:00:00Z`).getTime();
  const ageDays = (Date.now() - rideMs) / 86400000;

  const url = ageDays <= 2.2
    ? `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&hourly=temperature_2m,apparent_temperature,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m&timezone=America%2FSao_Paulo&past_days=2&forecast_days=1`
    : `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&start_date=${dateStr}&end_date=${dateStr}&hourly=temperature_2m,apparent_temperature,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m&timezone=America%2FSao_Paulo`;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const H = json.hourly;
    if (!H || !H.time) return null;

    const byHour = {};
    for (let i = 0; i < H.time.length; i++) {
      if (H.time[i].slice(0, 10) !== dateStr) continue;
      const hr = parseInt(H.time[i].slice(11, 13), 10);
      byHour[hr] = {
        temp: Math.round(H.temperature_2m[i] ?? 22),
        sens: Math.round(H.apparent_temperature[i] ?? 22),
        mm: Math.round((H.precipitation[i] ?? 0) * 10) / 10,
        v: Math.round(H.wind_speed_10m[i] ?? 0),
        d: Math.round(H.wind_direction_10m[i] ?? 0),
        r: Math.round(H.wind_gusts_10m[i] ?? 0)
      };
    }
    return byHour;
  } catch (e) {
    return null;
  }
}

// ============================================================================
// MOTOR DE ANÁLISE DE UM PEDAL (STREAMS + CLIMA + PASSAPORTE)
// ============================================================================
function extractStreams(rawStreams) {
  const map = {};
  if (Array.isArray(rawStreams)) {
    for (const s of rawStreams) {
      if (s && s.type) map[s.type] = s;
    }
  } else if (rawStreams && typeof rawStreams === 'object') {
    for (const k of Object.keys(rawStreams)) {
      map[k] = rawStreams[k];
    }
  }

  const time = (map.time && map.time.data) || [];
  const hr = (map.heartrate && map.heartrate.data) || [];
  const vel = (map.velocity_smooth && map.velocity_smooth.data) || (map.speed && map.speed.data) || [];
  const alt = (map.altitude && map.altitude.data) || [];
  const dist = (map.distance && map.distance.data) || [];

  // Intervals.icu envia latlng em data (lats) e data2 (lngs) — suporta ambos formatos
  let lats = [];
  let lngs = [];
  if (map.latlng) {
    if (Array.isArray(map.latlng.data) && Array.isArray(map.latlng.data2)) {
      lats = map.latlng.data;
      lngs = map.latlng.data2;
    } else if (Array.isArray(map.latlng.data) && Array.isArray(map.latlng.data[0])) {
      lats = map.latlng.data.map(p => p[0]);
      lngs = map.latlng.data.map(p => p[1]);
    }
  }

  return { time, hr, vel, alt, dist, lats, lngs };
}

function analyzeRide(act, rawStreams, weatherByHour, maxHrRef) {
  const streams = extractStreams(rawStreams);
  const startLocal = act.start_date_local || '';
  const dateStr = startLocal.slice(0, 10);
  const startHour = parseInt(startLocal.slice(11, 13) || '7', 10);
  const startMin = parseInt(startLocal.slice(14, 16) || '0', 10);

  const km = Math.round(((act.distance || 0) / 1000) * 10) / 10;
  const movingMin = Math.round((act.moving_time || act.elapsed_time || 0) / 60);
  const avgSpeedRaw = act.average_speed
    ? Math.round(act.average_speed * 3.6 * 10) / 10
    : (movingMin > 0 ? Math.round((km / (movingMin / 60)) * 10) / 10 : 0);
  const avgHrAct = Math.round(act.average_heartrate || 0);
  const maxHrAct = Math.round(act.max_heartrate || 0);
  const maxHr = Math.max(maxHrRef || 185, maxHrAct || 0, 165);
  const elevGain = Math.round(act.total_elevation_gain || 0);

  const n = Math.max(streams.time.length, streams.vel.length, streams.hr.length);
  const step = Math.max(1, Math.floor(n / 550)); // <= 550 amostras: < 1ms CPU

  const samples = [];
  const segAccum = {};
  for (const seg of PASSPORT_SEGMENTS) {
    segAccum[seg.id] = { count: 0, speedSum: 0, adjSum: 0, hrSum: 0, hrCount: 0, windSum: 0 };
  }

  let zLeve = 0, zMod = 0, zForte = 0, hrSamples = 0;
  let headwindCount = 0, flatMovingCount = 0;
  let sumFlatSpeed = 0, sumFlatAdj = 0, sumFlatHr = 0, flatHrCount = 0;
  let maxWindFaced = 0;
  let lastValidLat = null, lastValidLng = null, lastValidAlt = null, lastValidDist = null;

  for (let i = 0; i < n; i += step) {
    const tSec = streams.time[i] ?? i;
    const vMs = streams.vel[i] ?? 0;
    const speedKmh = vMs * 3.6;
    const hrVal = streams.hr[i] ?? 0;
    const altVal = streams.alt[i] ?? null;
    const distM = streams.dist[i] ?? null;
    const lat = streams.lats[i] ?? null;
    const lng = streams.lngs[i] ?? null;

    // Clima da hora exata deste instante do pedal
    const curHour = Math.min(23, Math.floor(startHour + (startMin + tSec / 60) / 60));
    const wx = (weatherByHour && (weatherByHour[curHour] || weatherByHour[startHour])) || { v: 0, d: 0, r: 0, sens: 22, temp: 22, mm: 0 };
    if (wx.v > maxWindFaced) maxWindFaced = wx.v;

    // Zonas de esforço (3 faixas limpas)
    if (hrVal > 60 && speedKmh >= 5) {
      const pct = hrVal / maxHr;
      if (pct < 0.76) zLeve++;
      else if (pct < 0.85) zMod++;
      else zForte++;
      hrSamples++;
    }

    // Cálculo de gradiente e rumo GPS
    let gradePct = 0;
    let heading = null;
    if (lat != null && lng != null && lastValidLat != null && lastValidLng != null) {
      const segD = distKm(lastValidLat, lastValidLng, lat, lng);
      if (segD >= 0.015) {
        heading = bearingDeg(lastValidLat, lastValidLng, lat, lng);
        if (altVal != null && lastValidAlt != null) {
          const dMeters = (distM != null && lastValidDist != null && distM > lastValidDist)
            ? (distM - lastValidDist)
            : segD * 1000;
          if (dMeters > 15) gradePct = ((altVal - lastValidAlt) / dMeters) * 100;
        }
      }
    }

    if (lat != null && lng != null) {
      lastValidLat = lat;
      lastValidLng = lng;
      lastValidAlt = altVal;
      lastValidDist = distM;
    }

    const headwind = heading != null
      ? wx.v * Math.cos((heading - wx.d) * Math.PI / 180)
      : 0;
    // Velocidade equivalente sem vento (só aplicada quando movendo)
    const adjSpeed = speedKmh >= 8
      ? Math.max(8, Math.min(45, speedKmh + headwind * 0.34))
      : speedKmh;

    const isFlatMoving = speedKmh >= 12 && Math.abs(gradePct) <= 2.2;
    if (isFlatMoving) {
      flatMovingCount++;
      sumFlatSpeed += speedKmh;
      sumFlatAdj += adjSpeed;
      if (headwind >= 5) headwindCount++;
      if (hrVal > 60) {
        sumFlatHr += hrVal;
        flatHrCount++;
      }
    }

    // Checa trechos do Passaporte de Floripa
    if (lat != null && lng != null && speedKmh >= 8) {
      for (const seg of PASSPORT_SEGMENTS) {
        if (Math.abs(lat - seg.lat) <= 0.025 && Math.abs(lng - seg.lng) <= 0.025) {
          if (distKm(lat, lng, seg.lat, seg.lng) <= seg.radiusKm) {
            const acc = segAccum[seg.id];
            acc.count++;
            acc.speedSum += speedKmh;
            acc.adjSum += adjSpeed;
            acc.windSum += wx.v;
            if (hrVal > 60) {
              acc.hrSum += hrVal;
              acc.hrCount++;
            }
          }
        }
      }
    }

    if (speedKmh >= 8) {
      samples.push({ tSec, speedKmh, adjSpeed, hr: hrVal, headwind, isFlatMoving, lat, lng });
    }
  }

  // Fallback de clima geral do pedal
  const startWx = (weatherByHour && weatherByHour[startHour]) || { v: 0, d: 0, r: 0, sens: 22, temp: 22, mm: 0 };

  // Ritmo real ajustado pelo vento
  const avgFlatSpeed = flatMovingCount >= 6 ? sumFlatSpeed / flatMovingCount : avgSpeedRaw;
  const avgFlatAdj = flatMovingCount >= 6 ? sumFlatAdj / flatMovingCount : avgSpeedRaw;
  const windDelta = Math.round((avgFlatAdj - avgFlatSpeed) * 10) / 10;
  const adjSpeedOverall = Math.round(Math.max(8, avgSpeedRaw + windDelta) * 10) / 10;
  const headwindPct = flatMovingCount >= 6 ? Math.round((headwindCount / flatMovingCount) * 100) : 0;

  // Distribuição 3 faixas + Selo "Freio de Mão"
  const levePct = hrSamples > 0 ? Math.round((zLeve / hrSamples) * 100) : 60;
  const modPct = hrSamples > 0 ? Math.round((zMod / hrSamples) * 100) : 30;
  const fortePct = hrSamples > 0 ? Math.max(0, 100 - levePct - modPct) : 10;

  let badge = 'na_paz';
  let badgeLabel = 'Na Paz';
  if (hrSamples > 0) {
    if (fortePct >= 42 || (avgHrAct / maxHr >= 0.84 && movingMin >= 35)) {
      badge = 'no_talo';
      badgeLabel = 'No Talo';
    } else if (fortePct >= 22 || (levePct < 45 && movingMin >= 30)) {
      badge = 'empolgou';
      badgeLabel = 'Empolgou';
    }
  }

  // Deriva Cardíaca corrigida pelo vento (somente pedais >= 40 min e com batimento)
  let cardiacDrift = null;
  const flatWithHr = samples.filter(s => s.isFlatMoving && s.hr > 60 && s.tSec >= 420); // pula 7 min aquecimento
  if (movingMin >= 40 && flatWithHr.length >= 16) {
    const mid = Math.floor(flatWithHr.length / 2);
    const h1 = flatWithHr.slice(0, mid);
    const h2 = flatWithHr.slice(mid);
    const eff1 = (h1.reduce((s, x) => s + x.adjSpeed, 0) / h1.length) / (h1.reduce((s, x) => s + x.hr, 0) / h1.length);
    const eff2 = (h2.reduce((s, x) => s + x.adjSpeed, 0) / h2.length) / (h2.reduce((s, x) => s + x.hr, 0) / h2.length);
    if (eff1 > 0) {
      cardiacDrift = Math.round(((eff1 - eff2) / eff1) * 1000) / 10;
    }
  }

  // Eficiência do Motor (km/h ajustado pelo vento por 100 bpm)
  const hrForEff = flatHrCount >= 6 ? (sumFlatHr / flatHrCount) : avgHrAct;
  const motorEff = hrForEff > 60
    ? Math.round((avgFlatAdj / hrForEff) * 1000) / 10
    : null;

  // Pacing em 4 Blocos (Q1..Q4)
  const quarters = [];
  if (samples.length >= 8) {
    const qSize = Math.floor(samples.length / 4);
    for (let q = 0; q < 4; q++) {
      const slice = q === 3 ? samples.slice(q * qSize) : samples.slice(q * qSize, (q + 1) * qSize);
      const qSpeed = Math.round((slice.reduce((s, x) => s + x.speedKmh, 0) / slice.length) * 10) / 10;
      const qAdj = Math.round((slice.reduce((s, x) => s + x.adjSpeed, 0) / slice.length) * 10) / 10;
      const hrValid = slice.filter(x => x.hr > 60);
      const qHr = hrValid.length ? Math.round(hrValid.reduce((s, x) => s + x.hr, 0) / hrValid.length) : 0;
      const qHw = Math.round(slice.reduce((s, x) => s + x.headwind, 0) / slice.length);
      quarters.push({
        label: `Q${q + 1}`,
        speed: qSpeed,
        adjSpeed: qAdj,
        hr: qHr,
        windTag: qHw >= 5 ? 'contra' : qHw <= -5 ? 'a favor' : 'neutro'
      });
    }
  }

  // Trechos do Passaporte cruzados neste pedal
  const matchedSegments = [];
  for (const seg of PASSPORT_SEGMENTS) {
    const acc = segAccum[seg.id];
    if (acc.count >= 3) {
      matchedSegments.push({
        id: seg.id,
        nome: seg.nome,
        speed: Math.round((acc.speedSum / acc.count) * 10) / 10,
        adjSpeed: Math.round((acc.adjSum / acc.count) * 10) / 10,
        hr: acc.hrCount ? Math.round(acc.hrSum / acc.hrCount) : 0,
        wind: Math.round(acc.windSum / acc.count)
      });
    }
  }

  // Coordenadas reais compactas (~70 pontos) para desenhar suas linhas reais no mapa da aba Pedais
  const gpsPts = samples.filter(s => s.lat != null && s.lng != null);
  let mapCoords = [];
  if (gpsPts.length >= 4) {
    const trStep = Math.max(1, Math.floor(gpsPts.length / 72));
    mapCoords = gpsPts
      .filter((_, idx) => idx % trStep === 0 || idx === gpsPts.length - 1)
      .map(p => [+p.lat.toFixed(4), +p.lng.toFixed(4)]);
  }

  // Crônica automática de 3 linhas (direta, humana, sem clichê)
  const parts = [];
  if (matchedSegments.length) {
    parts.push(`Passou por ${matchedSegments.slice(0, 2).map(s => s.nome).join(' e ')}.`);
  }
  if (windDelta >= 0.8) {
    parts.push(`O vento (${maxWindFaced} km/h de ${dirShort(startWx.d)}) segurou cerca de ${windDelta.toFixed(1)} km/h na média — ritmo real equivalente a ${adjSpeedOverall} km/h sem vento.`);
  } else if (maxWindFaced >= 16) {
    parts.push(`Pedal com vento de ${maxWindFaced} km/h (${dirShort(startWx.d)}) e sensação de ${startWx.sens}°.`);
  } else {
    parts.push(`Clima colaborou: vento calmo (${startWx.v} km/h) e sensação de ${startWx.sens}°.`);
  }

  if (badge === 'no_talo') {
    parts.push(`Esforço bem alto (${fortePct}% no forte). Dê folga ou faça o próximo giro bem solto para o corpo absorver.`);
  } else if (badge === 'empolgou') {
    parts.push(cardiacDrift != null && cardiacDrift >= 8
      ? `Ritmo empolgado com deriva cardíaca de +${cardiacDrift}% na 2ª metade — segurar um pouco mais no início deixa o final bem mais leve.`
      : `Pedal animado com parte relevante no esforço moderado/forte; no próximo vale um giro mais leve de base.`);
  } else {
    parts.push(cardiacDrift != null && cardiacDrift <= 5
      ? `Fôlego sobrando até o fim (deriva de apenas ${cardiacDrift}%) — construção de base perfeita.`
      : `Ritmo controlado na zona leve (${levePct}% base): é exatamente isso que faz evoluir sem desgaste.`);
  }

  return {
    id: act.id,
    name: act.name || 'Pedal em Floripa',
    date: dateStr,
    startLocal,
    startHour,
    dow: new Date(`${dateStr}T12:00:00`).getDay(),
    km,
    movingMin,
    elevGain,
    avgSpeed: avgSpeedRaw,
    adjSpeed: adjSpeedOverall,
    windDelta,
    avgHr: avgHrAct,
    maxHr: maxHrAct,
    weather: {
      wind: startWx.v,
      maxWind: maxWindFaced,
      dir: startWx.d,
      dirShort: dirShort(startWx.d),
      sens: startWx.sens,
      headwindPct
    },
    effort: { levePct, modPct, fortePct, badge, badgeLabel },
    cardiacDrift,
    motorEff,
    quarters,
    segments: matchedSegments,
    mapCoords,
    chronicle: parts.join(' '),
    hasStreams: samples.length > 0
  };
}

// ============================================================================
// ANÁLISE COMPACTA (SEM STREAMS) PARA PEDAIS ANTIGOS NO HISTÓRICO DE 90 DIAS
// ============================================================================
function summarizeLightRide(act, maxHrRef) {
  const startLocal = act.start_date_local || '';
  const dateStr = startLocal.slice(0, 10);
  const startHour = parseInt(startLocal.slice(11, 13) || '7', 10);
  const km = Math.round(((act.distance || 0) / 1000) * 10) / 10;
  const movingMin = Math.round((act.moving_time || act.elapsed_time || 0) / 60);
  const avgSpeed = act.average_speed ? Math.round(act.average_speed * 3.6 * 10) / 10 : 0;
  const avgHr = Math.round(act.average_heartrate || 0);
  const maxHr = Math.max(maxHrRef || 185, Math.round(act.max_heartrate || 0), 165);

  let badge = 'na_paz';
  if (avgHr > 60) {
    const ratio = avgHr / maxHr;
    if (ratio >= 0.84) badge = 'no_talo';
    else if (ratio >= 0.77) badge = 'empolgou';
  }

  return {
    id: act.id,
    name: act.name || 'Pedal',
    date: dateStr,
    startLocal,
    startHour,
    dow: new Date(`${dateStr}T12:00:00`).getDay(),
    km,
    movingMin,
    avgSpeed,
    avgHr,
    badge
  };
}

// Busca e analisa um pedal individual com cache de borda Cloudflare (30 dias)
async function getAnalyzedRideCached(act, env, maxHrRef, requestUrl) {
  const cache = caches.default;
  const cacheKey = new Request(`${new URL(requestUrl).origin}/__cache/ride_v2_${act.id}`);
  const hit = await cache.match(cacheKey);
  if (hit) {
    return hit.json();
  }

  const streams = await fetchIntervals(
    `/activity/${act.id}/streams.json?types=time,latlng,velocity_smooth,heartrate,altitude,distance`,
    env
  ).catch(() => []);

  // Descobre coordenada central para consultar Open-Meteo
  const ext = extractStreams(streams);
  const midIdx = Math.floor(ext.lats.length / 2);
  const lat = ext.lats[midIdx] || -27.595;
  const lng = ext.lngs[midIdx] || -48.548;
  const dateStr = (act.start_date_local || '').slice(0, 10);

  const weatherByHour = dateStr ? await fetchRideWeather(dateStr, lat, lng) : null;
  const analyzed = analyzeRide(act, streams, weatherByHour, maxHrRef);

  // Salva no cache de borda se tivermos clima (evita cachear clima nulo em falha momentânea)
  if (weatherByHour) {
    const toStore = new Response(JSON.stringify(analyzed), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=2592000'
      }
    });
    await cache.put(cacheKey, toStore);
  }

  return analyzed;
}

async function safePinEquals(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(String(a || ''))),
    crypto.subtle.digest('SHA-256', enc.encode(String(b || '')))
  ]);
  return crypto.subtle.timingSafeEqual(ha, hb);
}

// ============================================================================
// HANDLER PRINCIPAL DO WORKER
// ============================================================================
export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (!env.INTERVALS_API_KEY) {
      return jsonResponse({ ok: false, error: 'INTERVALS_API_KEY não configurada no Cloudflare Worker.' }, 500);
    }

    // Proteção por PIN pessoal (APP_PIN) com comparação em tempo constante
    if (env.APP_PIN) {
      const providedPin = request.headers.get('X-App-Pin') || url.searchParams.get('pin') || '';
      const valid = await safePinEquals(providedPin, env.APP_PIN);
      if (!valid) {
        return jsonResponse({ ok: false, error: 'PIN inválido ou não informado.' }, 401);
      }
    }

    try {
      // 1. /ping — Testa conexão rapidamente
      if (path === '/ping' || path === '/') {
        const athlete = await fetchIntervals('/athlete/0', env);
        return jsonResponse({
          ok: true,
          athlete: {
            id: athlete.id,
            name: athlete.name || 'Ciclista'
          }
        });
      }

      // 2. /ride/:id — Raio-X sob demanda de qualquer pedal
      if (path.startsWith('/ride/')) {
        const id = path.slice('/ride/'.length);
        const [act, athlete] = await Promise.all([
          fetchIntervals(`/activity/${id}`, env),
          fetchIntervals('/athlete/0', env).catch(() => ({}))
        ]);
        const maxHrRef = extractMaxHr(athlete, [act]);
        const analyzed = await getAnalyzedRideCached(act, env, maxHrRef, request.url);
        return jsonResponse({ ok: true, ride: analyzed });
      }

      // 3. /sync — Pacote completo pro Floripa Velo (últimos 90 dias + Raio-X dos últimos 10 pedais)
      if (path === '/sync') {
        const days = Math.min(180, Math.max(14, parseInt(url.searchParams.get('days') || '90', 10)));
        const oldest = isoDateOffset(days);
        const newest = isoDateOffset(-1);

        const [athlete, rawActs] = await Promise.all([
          fetchIntervals('/athlete/0', env).catch(() => ({})),
          fetchIntervals(`/athlete/0/activities?oldest=${oldest}&newest=${newest}`, env)
        ]);

        const bikeTypes = new Set(['Ride', 'MountainBikeRide', 'GravelRide', 'EBikeRide', 'EMountainBikeRide', 'Handcycle']);
        const bikeActs = (Array.isArray(rawActs) ? rawActs : [])
          .filter(a => bikeTypes.has(a.type) && (a.distance || 0) >= 1500 && !a.trainer)
          .sort((a, b) => String(b.start_date_local || '').localeCompare(String(a.start_date_local || '')));

        const maxHrRef = extractMaxHr(athlete, bikeActs);

        // Analisa detalhadamente os 10 pedais mais recentes (os já analisados vêm do cache em <1ms!)
        const detailedActs = bikeActs.slice(0, 10);
        const analyzedRides = await Promise.all(
          detailedActs.map(act => getAnalyzedRideCached(act, env, maxHrRef, request.url))
        );

        const lightHistory = bikeActs.map(a => summarizeLightRide(a, maxHrRef));
        const aggregated = buildAggregates(analyzedRides, lightHistory, athlete, maxHrRef);

        return jsonResponse({
          ok: true,
          syncedAt: new Date().toISOString(),
          ...aggregated
        });
      }

      return jsonResponse({ ok: false, error: 'Rota não encontrada.' }, 404);
    } catch (err) {
      return jsonResponse({ ok: false, error: err.message || 'Erro interno no Worker.' }, 502);
    }
  }
};

function extractMaxHr(athlete, acts) {
  let maxHr = 0;
  if (athlete && Array.isArray(athlete.sportSettings)) {
    const rideCfg = athlete.sportSettings.find(s => Array.isArray(s.types) && s.types.includes('Ride'));
    if (rideCfg && rideCfg.max_hr) maxHr = Math.max(maxHr, rideCfg.max_hr);
    if (rideCfg && rideCfg.lthr) maxHr = Math.max(maxHr, Math.round(rideCfg.lthr * 1.1));
  }
  for (const a of (acts || [])) {
    if (a && a.max_heartrate) maxHr = Math.max(maxHr, Math.round(a.max_heartrate));
  }
  return maxHr >= 155 ? maxHr : 185;
}

// ============================================================================
// AGREGAÇÕES: EFICIÊNCIA, PASSAPORTE, ANTI-STREAK, HORÁRIOS HABITUAIS, CALIBRAÇÃO
// ============================================================================
function buildAggregates(analyzedRides, lightHistory, athlete, maxHrRef) {
  // 1. Tendência de Eficiência do Motor (cronológica: mais antigo -> mais novo)
  const efficiencyTrend = [...analyzedRides]
    .reverse()
    .filter(r => r.motorEff != null)
    .map(r => ({
      id: r.id,
      date: r.date,
      km: r.km,
      eff: r.motorEff,
      adjSpeed: r.adjSpeed,
      avgHr: r.avgHr,
      badge: r.effort.badge
    }));

  // 2. Passaporte Visual de Floripa + Comparador "Mesmo Trecho, Outro Você"
  const segHistory = {};
  for (const seg of PASSPORT_SEGMENTS) segHistory[seg.id] = [];

  for (const r of [...analyzedRides].reverse()) {
    for (const s of (r.segments || [])) {
      if (segHistory[s.id]) {
        segHistory[s.id].push({ date: r.date, rideId: r.id, ...s });
      }
    }
  }

  const passport = PASSPORT_SEGMENTS.map(seg => {
    const hist = segHistory[seg.id] || [];
    const first = hist[0] || null;
    const latest = hist.length > 1 ? hist[hist.length - 1] : null;
    const hrDelta = (first && latest && first.hr > 0 && latest.hr > 0) ? (latest.hr - first.hr) : null;
    const windDelta = (first && latest) ? (latest.wind - first.wind) : null;

    return {
      id: seg.id,
      nome: seg.nome,
      regiao: seg.regiao,
      unlocked: hist.length > 0,
      visits: hist.length,
      firstDate: first ? first.date : null,
      firstPass: first,
      latestPass: latest,
      hrDelta,
      windDelta
    };
  });

  // 3. Consistência Sem Culpa (Anti-Streak das últimas 6 semanas = 42 dias)
  const byDate = {};
  for (const r of lightHistory) {
    if (!byDate[r.date] || r.km > byDate[r.date].km) {
      byDate[r.date] = r;
    }
  }
  const analyzedByDate = {};
  for (const r of analyzedRides) analyzedByDate[r.date] = r;

  const days42 = [];
  let countNaPaz = 0, countForte = 0, activeDays = 0;
  for (let i = 41; i >= 0; i--) {
    const dStr = isoDateOffset(i);
    const full = analyzedByDate[dStr];
    const light = byDate[dStr];
    const badge = full ? full.effort.badge : (light ? light.badge : null);
    if (badge) {
      activeDays++;
      if (badge === 'na_paz') countNaPaz++;
      else countForte++;
    }
    days42.push({
      date: dStr,
      km: full ? full.km : (light ? light.km : 0),
      badge
    });
  }

  // 4. Horários Habituais Aprendidos do Garmin (para destacar na aba Semana)
  const slotMap = {};
  for (const r of lightHistory) {
    // Agrupa por dia da semana + faixa de 2h (ex: 06h-08h, 18h-20h)
    const bucketH = Math.floor(r.startHour / 2) * 2;
    const key = `${r.dow}_${bucketH}`;
    if (!slotMap[key]) slotMap[key] = { dow: r.dow, hour: bucketH, count: 0 };
    slotMap[key].count++;
  }
  const habitualSlots = Object.values(slotMap)
    .filter(s => s.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  // 5. Calibração Real da Meia-Volta (velocidade real sem vento a partir dos últimos pedais)
  const validSpeeds = analyzedRides.filter(r => r.adjSpeed >= 10 && r.movingMin >= 20).map(r => r.adjSpeed);
  const calibratedSpeed = validSpeeds.length >= 2
    ? Math.round((validSpeeds.reduce((a, b) => a + b, 0) / validSpeeds.length) * 10) / 10
    : null;

  // 6. Carga Recente (alerta calmo na aba Hoje nas últimas 36h)
  let recentLoad = null;
  if (analyzedRides.length) {
    const last = analyzedRides[0];
    const startIso = last.startLocal && !(last.startLocal.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(last.startLocal))
      ? `${last.startLocal}-03:00`
      : last.startLocal;
    const lastMs = new Date(startIso).getTime();
    const hoursAgo = isNaN(lastMs) ? 999 : Math.round((Date.now() - lastMs) / 3600000);
    if (hoursAgo >= 0 && hoursAgo <= 36) {
      const isHeavy = last.effort.badge === 'no_talo' || last.effort.badge === 'empolgou' || last.km >= 32;
      if (isHeavy) {
        recentLoad = {
          hasAlert: true,
          hoursAgo,
          lastKm: last.km,
          lastBadge: last.effort.badgeLabel,
          message: `Último pedal recente (${last.km} km · ${last.effort.badgeLabel}): hoje vale um giro leve de 35–45 min solto para o corpo absorver o esforço.`
        };
      }
    }
  }

  // 7. Marcos Naturais Automáticos
  const allForMax = lightHistory.length ? lightHistory : analyzedRides;
  const maxKmRide = allForMax.reduce((m, r) => (!m || r.km > m.km ? r : m), null);
  const maxMinRide = allForMax.reduce((m, r) => (!m || r.movingMin > m.movingMin ? r : m), null);
  const maxWindRide = analyzedRides.reduce((m, r) => (!m || (r.weather.maxWind || 0) > (m.weather.maxWind || 0) ? r : m), null);
  const bestDriftRide = analyzedRides
    .filter(r => r.cardiacDrift != null)
    .reduce((m, r) => (!m || r.cardiacDrift < m.cardiacDrift ? r : m), null);

  return {
    athlete: {
      name: (athlete && athlete.name) || 'Ciclista',
      maxHr: maxHrRef
    },
    rides: analyzedRides,
    totalRides90d: lightHistory.length,
    consistency: {
      days42,
      activeDays,
      naPazPct: activeDays ? Math.round((countNaPaz / activeDays) * 100) : 0,
      fortePct: activeDays ? Math.round((countForte / activeDays) * 100) : 0
    },
    efficiencyTrend,
    passport,
    habitualSlots,
    calibration: {
      baseSpeedKmh: calibratedSpeed,
      sampleCount: validSpeeds.length
    },
    recentLoad,
    milestones: {
      maxKm: maxKmRide ? { km: maxKmRide.km, date: maxKmRide.date } : null,
      maxMin: maxMinRide ? { min: maxMinRide.movingMin, date: maxMinRide.date } : null,
      maxWind: maxWindRide ? { wind: maxWindRide.weather.maxWind, date: maxWindRide.date } : null,
      bestDrift: bestDriftRide ? { drift: bestDriftRide.cardiacDrift, km: bestDriftRide.km, date: bestDriftRide.date } : null
    }
  };
}
