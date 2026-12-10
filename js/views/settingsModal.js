/**
 * ============================================================================
 * FLORIPA VELO - MODAL DE AJUSTES (ENXUTO & DIRETO)
 * Substitui a antiga aba "Mais": apenas Local de Partida (GPS/Busca),
 * Velocidade Média (para Meia-Volta) e Destinos extras opcionais.
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};
window.FloripaVelo.Views = window.FloripaVelo.Views || {};

window.FloripaVelo.Views.Settings = {
  isOpen: false,
  searchResults: [],
  searchFeedback: '',

  open() {
    this.isOpen = true;
    const modal = window.FloripaVelo.Utils.$('#settings-modal');
    if (modal) {
      this.render();
      modal.hidden = false;
      modal.scrollTop = 0;
    }
  },

  close() {
    this.isOpen = false;
    const modal = window.FloripaVelo.Utils.$('#settings-modal');
    if (modal) modal.hidden = true;
  },

  updateSpeed(value) {
    const val = parseFloat(value);
    const config = window.FloripaVelo.State.config;
    if (!config) return;
    config.vel = Math.min(45, Math.max(10, Math.round(val || config.vel)));
    window.FloripaVelo.State.save();
    window.FloripaVelo.App.renderAll();
  },

  async changeOriginBySearch() {
    const input = window.FloripaVelo.Utils.$('#sBusca');
    const msgEl = window.FloripaVelo.Utils.$('#sMsg');
    const query = input ? input.value.trim() : '';
    if (!query) return;

    try {
      if (msgEl) msgEl.textContent = 'Buscando localização…';
      const results = await window.FloripaVelo.Routing.searchPlaces(query);
      if (!results.length) {
        if (msgEl) msgEl.textContent = 'Local não encontrado. Tente outro bairro.';
        return;
      }

      const match = results[0];
      const config = window.FloripaVelo.State.config;
      config.nome = match.nome;
      config.lat = match.lat;
      config.lng = match.lng;

      window.FloripaVelo.State.save();
      if (msgEl) msgEl.textContent = 'Atualizando previsão…';

      await window.FloripaVelo.Weather.fetchForecast(config, true);
      await window.FloripaVelo.Routing.recalculateAllDestinations(
        window.FloripaVelo.State.destinations,
        config
      );
      window.FloripaVelo.State.save();
      window.FloripaVelo.App.renderAll();
      this.render();
      const updatedMsg = window.FloripaVelo.Utils.$('#sMsg');
      if (updatedMsg) updatedMsg.textContent = `Local atualizado: ${config.nome}`;
    } catch (e) {
      if (msgEl) msgEl.textContent = 'Serviço de busca indisponível no momento.';
    }
  },

  changeOriginByGps() {
    const msgEl = window.FloripaVelo.Utils.$('#sMsg');
    if (!navigator.geolocation) {
      if (msgEl) msgEl.textContent = 'GPS não suportado neste aparelho.';
      return;
    }

    if (msgEl) msgEl.textContent = 'Obtendo posição do GPS…';
    navigator.geolocation.getCurrentPosition(
      async pos => {
        if (msgEl) msgEl.textContent = 'Identificando bairro pelo GPS…';
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const detectedName = await window.FloripaVelo.Routing.reverseGeocode(lat, lng);

        const config = window.FloripaVelo.State.config;
        config.nome = detectedName;
        config.lat = lat;
        config.lng = lng;

        window.FloripaVelo.State.save();
        await window.FloripaVelo.Weather.fetchForecast(config, true);
        await window.FloripaVelo.Routing.recalculateAllDestinations(
          window.FloripaVelo.State.destinations,
          config
        );
        window.FloripaVelo.State.save();
        window.FloripaVelo.App.renderAll();
        this.render();
        const updatedMsg = window.FloripaVelo.Utils.$('#sMsg');
        if (updatedMsg) updatedMsg.textContent = `Local detectado: ${detectedName}`;
      },
      () => {
        if (msgEl) msgEl.textContent = 'Permissão de localização negada.';
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  },

  async searchDestinations() {
    const input = window.FloripaVelo.Utils.$('#sDestBusca');
    const query = input ? input.value.trim() : '';
    if (!query) return;

    this.searchFeedback = 'Buscando…';
    this.searchResults = [];
    this.render();

    this.searchResults = await window.FloripaVelo.Routing.searchPlaces(query);
    this.searchFeedback = this.searchResults.length
      ? ''
      : 'Nenhum local encontrado. Tente digitar só o bairro (ex: "Campeche" ou "Kobrasol").';
    this.render();
  },

  async selectSearchResult(index) {
    const chosen = this.searchResults[index];
    this.searchResults = [];
    if (!chosen) return;

    const newDest = {
      id: window.FloripaVelo.Utils.uid(),
      nome: chosen.nome,
      lat: chosen.lat,
      lng: chosen.lng,
      ref: chosen.ref
    };

    window.FloripaVelo.State.destinations.push(newDest);
    this.searchFeedback = 'Calculando distância por ciclovia…';
    this.render();

    await window.FloripaVelo.Routing.calculateDestinationRoute(
      newDest,
      window.FloripaVelo.State.config
    );
    window.FloripaVelo.State.save();
    this.searchFeedback = `${chosen.nome} adicionado.`;
    window.FloripaVelo.App.renderAll();
    this.render();
  },

  deleteDestination(id) {
    window.FloripaVelo.State.destinations = window.FloripaVelo.State.destinations.filter(x => x.id !== id);
    window.FloripaVelo.State.save();
    window.FloripaVelo.App.renderAll();
    this.render();
  },

  async saveAndSyncGarmin() {
    const urlInput = window.FloripaVelo.Utils.$('#sGarminUrl');
    const pinInput = window.FloripaVelo.Utils.$('#sGarminPin');
    const msgEl = window.FloripaVelo.Utils.$('#sGarminMsg');
    const url = urlInput ? urlInput.value.trim() : '';
    const pin = pinInput ? pinInput.value.trim() : '';

    if (!url) {
      if (msgEl) msgEl.textContent = 'Cole a URL do seu Cloudflare Worker.';
      return;
    }

    try {
      if (msgEl) msgEl.textContent = 'Testando conexão com seu Worker e Intervals.icu…';
      const ping = await window.FloripaVelo.Garmin.testConnection(url, pin);
      window.FloripaVelo.State.garminConfig = {
        workerUrl: url.replace(/\/+$/, ''),
        pin,
        previewMode: false
      };
      window.FloripaVelo.State.save();

      if (msgEl) msgEl.textContent = `Conectado (${ping.athlete?.name || 'ok'})! Baixando pedais…`;
      const synced = await window.FloripaVelo.Garmin.sync(true);
      window.FloripaVelo.App.renderAll();
      this.render();
      const updated = window.FloripaVelo.Utils.$('#sGarminMsg');
      if (updated) {
        const count = synced && synced.rides ? synced.rides.length : 0;
        updated.textContent = `Conectado com sucesso! ${count} pedal(is) analisados.`;
      }
    } catch (e) {
      if (msgEl) msgEl.textContent = `Erro: ${e.message}`;
    }
  },

  disconnectGarmin() {
    window.FloripaVelo.State.garminConfig = { workerUrl: '', pin: '', previewMode: false };
    window.FloripaVelo.State.saveGarminData(null);
    window.FloripaVelo.State.save();
    window.FloripaVelo.App.renderAll();
    this.render();
  },

  render() {
    const el = window.FloripaVelo.Utils.$('#settings-modal');
    const { config, destinations, garminConfig } = window.FloripaVelo.State;
    const { esc } = window.FloripaVelo.Utils;
    const Routing = window.FloripaVelo.Routing;
    const Garmin = window.FloripaVelo.Garmin;
    if (!el || !config) return;

    const isGarminOn = Garmin && Garmin.isConfigured();

    el.innerHTML = `
      <div class="settings-sheet">
        <div class="settings-top">
          <div>
            <div class="lbl" style="margin:0">Configurações</div>
            <h1 style="font-size:38px;margin-top:2px">Ajustes</h1>
          </div>
          <button type="button" class="btn k" onclick="window.FloripaVelo.Views.Settings.close()">
            Fechar
          </button>
        </div>

        <!-- Conexão Garmin via Intervals.icu + Cloudflare Worker -->
        <div class="card" style="margin-top:12px;border-left:6px solid ${isGarminOn ? 'var(--volt)' : 'var(--ink)'}">
          <div class="f" style="margin:0;justify-content:space-between;align-items:center">
            <div class="lbl" style="margin:0;color:var(--ink)">Conexão Garmin (Intervals.icu)</div>
            <span class="tag ${isGarminOn ? '' : 'o'}" style="margin:0">${isGarminOn ? 'Conectado' : 'Opcional'}</span>
          </div>
          <div class="sub" style="margin-top:4px">
            Puxa automaticamente seus pedais do Garmin via Cloudflare Worker gratuito (guia em <code>worker/DEPLOY_PASSO_A_PASSO.md</code>).
          </div>
          <label class="lb" style="margin-top:10px">URL do Cloudflare Worker</label>
          <input id="sGarminUrl" type="url" placeholder="https://floripa-velo-garmin.seu-user.workers.dev"
                 value="${esc((garminConfig && garminConfig.workerUrl) || '')}" style="width:100%">
          <label class="lb" style="margin-top:8px">PIN Pessoal (APP_PIN)</label>
          <input id="sGarminPin" type="password" inputmode="numeric" placeholder="Seu PIN configurado no Worker"
                 value="${esc((garminConfig && garminConfig.pin) || '')}" style="width:100%">
          <div class="f" style="margin-top:10px">
            <button type="button" class="btn p" onclick="window.FloripaVelo.Views.Settings.saveAndSyncGarmin()">
              Testar e Sincronizar
            </button>
            ${isGarminOn ? `
              <button type="button" class="btn" onclick="window.FloripaVelo.Views.Settings.disconnectGarmin()">
                Desconectar
              </button>
            ` : ''}
          </div>
          <div class="sub" id="sGarminMsg" style="margin-top:6px;font-weight:700;color:var(--ink)"></div>
        </div>

        <!-- Ponto de Partida -->
        <div class="card">
          <div class="lbl">Ponto de Partida</div>
          <div class="sub">Local atual: <b>${esc(config.nome)}</b></div>
          <div class="f" style="margin-top:8px">
            <input id="sBusca" placeholder="Trocar bairro (ex: Estreito, Trindade)" style="flex:1">
            <button type="button" class="btn" onclick="window.FloripaVelo.Views.Settings.changeOriginBySearch()">Buscar</button>
            <button type="button" class="btn k" onclick="window.FloripaVelo.Views.Settings.changeOriginByGps()">Meu GPS</button>
          </div>
          <div class="sub" id="sMsg" style="margin-top:6px;font-weight:700;color:var(--ink)"></div>
        </div>

        <!-- Velocidade Média -->
        <div class="card">
          <div class="lbl">Ritmo Médio na Bike</div>
          <div class="sub">Usado na calculadora de meia-volta e estimativa de tempo de retorno.</div>
          <div class="f" style="margin-top:10px">
            <input class="sm" type="number" min="10" max="45" value="${config.vel || 18}"
                   onchange="window.FloripaVelo.Views.Settings.updateSpeed(this.value)">
            <span class="sub"><b>km/h</b> no plano sem vento (iniciante costuma ficar entre 15 e 20 km/h)</span>
          </div>
        </div>

        <!-- Destinos Personalizados -->
        <div class="card">
          <div class="lbl">Meus Destinos Salvos</div>
          <div class="sub">O app já inclui os corredores principais de Floripa. Aqui você pode adicionar outros lugares.</div>

          <div class="f" style="margin-top:10px">
            <input id="sDestBusca" placeholder="Ex.: Beira-Mar São José, Cacupé, Campeche" style="flex:1">
            <button type="button" class="btn p" onclick="window.FloripaVelo.Views.Settings.searchDestinations()">Adicionar</button>
          </div>

          ${this.searchResults.length ? `
            <div style="margin-top:8px">
              ${this.searchResults.map((res, idx) => `
                <div class="pt">
                  <button type="button" class="btn full" style="justify-content:flex-start;text-align:left;text-transform:none"
                          onclick="window.FloripaVelo.Views.Settings.selectSearchResult(${idx})">
                    <span><b>${esc(res.nome)}</b> · ${esc(res.ref)}</span>
                  </button>
                </div>
              `).join('')}
            </div>
          ` : ''}

          ${this.searchFeedback ? `<div class="sub" style="margin-top:6px;font-weight:700">${esc(this.searchFeedback)}</div>` : ''}

          ${destinations.length ? `
            <div style="margin-top:10px">
              ${destinations.map(d => `
                <div class="pt" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                  <div>
                    <b>${esc(d.nome)}</b>
                    <div class="sub" style="font-size:11.5px">~${Routing.getDestinationOneWayKm(d, config)} km ida</div>
                  </div>
                  <button type="button" class="btn sm" onclick="window.FloripaVelo.Views.Settings.deleteDestination('${d.id}')">Remover</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <!-- Reset discreto -->
        <div style="margin-top:14px;text-align:center">
          <button type="button" class="btn sm" style="color:#B91C1C;border-color:#B91C1C"
                  onclick="if(confirm('Apagar configurações locais e reiniciar o app?')){window.FloripaVelo.State.resetAll()}">
            Reiniciar Configurações Locais
          </button>
        </div>
      </div>
    `;
  }
};
