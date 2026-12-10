/**
 * ============================================================================
 * FLORIPA VELO - VIEW: ONBOARDING (2 PASSOS RÁPIDOS: LOCAL + RITMO MÉDIO)
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};
window.FloripaVelo.Views = window.FloripaVelo.Views || {};

window.FloripaVelo.Views.Onboarding = {
  selectedOrigin: null,

  useGps() {
    const localEl = window.FloripaVelo.Utils.$('#oLocal');
    if (!navigator.geolocation) {
      localEl.textContent = 'Geolocalização não suportada neste aparelho.';
      return;
    }

    localEl.textContent = 'Obtendo localização pelo GPS…';
    navigator.geolocation.getCurrentPosition(
      async pos => {
        localEl.textContent = 'Identificando bairro pelo GPS…';
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const detected = await window.FloripaVelo.Routing.reverseGeocode(lat, lng);

        this.selectedOrigin = { nome: detected, lat, lng };
        localEl.textContent = `Partida confirmada: ${detected}`;
      },
      () => {
        localEl.textContent = 'Permissão de GPS recusada. Digite seu bairro acima.';
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  },

  selectPresetOrigin(nome, lat, lng) {
    this.selectedOrigin = { nome, lat, lng };
    window.FloripaVelo.Utils.$('#oBusca').value = nome;
    window.FloripaVelo.Utils.$('#oLocal').textContent = `Partida selecionada: ${nome}`;
  },

  async searchOrigin(query) {
    const q = query.trim();
    const localEl = window.FloripaVelo.Utils.$('#oLocal');
    if (!q) return;

    try {
      localEl.textContent = 'Buscando endereço…';
      const results = await window.FloripaVelo.Routing.searchPlaces(q);
      if (results && results.length) {
        this.selectedOrigin = results[0];
        localEl.textContent = `Partida definida: ${results[0].nome} (${results[0].ref || ''})`;
      } else {
        localEl.textContent = 'Local não encontrado. Tente o nome de um bairro ou use um atalho.';
      }
    } catch (e) {
      localEl.textContent = 'Busca indisponível no momento. Use um dos atalhos abaixo.';
    }
  },

  async finish() {
    const inputVal = window.FloripaVelo.Utils.$('#oBusca').value.trim();
    if (!this.selectedOrigin && inputVal) {
      await this.searchOrigin(inputVal);
    }

    if (!this.selectedOrigin) {
      this.selectedOrigin = { nome: 'Beira-Mar Norte', lat: -27.5865, lng: -48.5440 };
    }

    const speedVal = Math.min(45, Math.max(10, parseFloat(window.FloripaVelo.Utils.$('#oVel').value) || 18));

    window.FloripaVelo.State.config = {
      nome: this.selectedOrigin.nome,
      lat: this.selectedOrigin.lat,
      lng: this.selectedOrigin.lng,
      dias: 3,
      meta: 30,
      L: 10,
      vel: Math.round(speedVal)
    };

    window.FloripaVelo.State.ensureDefaultDestinations();
    window.FloripaVelo.State.save();
    window.FloripaVelo.Utils.$('#onb').hidden = true;
    await window.FloripaVelo.App.init();
  },

  render() {
    const el = window.FloripaVelo.Utils.$('#onb');
    if (!el) return;

    el.innerHTML = `
      <div class="brand">FLORIPA<b>VELO</b></div>
      <h1 style="margin-top:14px">Vamos <b>Começar</b></h1>
      <div class="sub">
        Dois ajustes rápidos para calibrar o vento, o radar e a calculadora de meia-volta.
        Você pode conectar seu Garmin depois em <b>Ajustes</b>.
      </div>

      <label>1. De onde você costuma sair para pedalar?</label>
      <div class="f" style="margin:0">
        <input id="oBusca" placeholder="Digite seu bairro, rua ou praia" style="flex:1"
               onchange="window.FloripaVelo.Views.Onboarding.searchOrigin(this.value)">
        <button class="btn" onclick="window.FloripaVelo.Views.Onboarding.useGps()">Meu GPS</button>
      </div>

      <div class="preset-grid" style="margin-top:8px">
        <button class="preset-chip" onclick="window.FloripaVelo.Views.Onboarding.selectPresetOrigin('Beira-Mar Norte', -27.5865, -48.5440)">
          Beira-Mar Norte
        </button>
        <button class="preset-chip" onclick="window.FloripaVelo.Views.Onboarding.selectPresetOrigin('Trindade / UFSC', -27.6015, -48.5180)">
          Trindade / UFSC
        </button>
        <button class="preset-chip" onclick="window.FloripaVelo.Views.Onboarding.selectPresetOrigin('Estreito / Continental', -27.5880, -48.5830)">
          Estreito / Continental
        </button>
        <button class="preset-chip" onclick="window.FloripaVelo.Views.Onboarding.selectPresetOrigin('Campeche', -27.6890, -48.4820)">
          Campeche
        </button>
      </div>
      <div class="sub" id="oLocal" style="margin-top:4px;font-weight:700"></div>

      <label>2. Qual o seu ritmo médio no plano sem vento?</label>
      <select id="oVel">
        <option value="15">Passeio leve (~15 km/h)</option>
        <option value="18" selected>Iniciante / Confortável (~18 km/h)</option>
        <option value="22">Moderado (~22 km/h)</option>
        <option value="26">Forte (~26 km/h)</option>
      </select>

      <button class="btn p full" style="margin-top:24px" onclick="window.FloripaVelo.Views.Onboarding.finish()">
        Começar Agora
      </button>
    `;
  }
};
