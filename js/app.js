/**
 * ============================================================================
 * FLORIPA VELO - APP BOOTSTRAPPER, NAVEGAÇÃO (3 ABAS VIVAS) & ATUALIZAÇÃO CONTÍNUA
 * Abas: Hoje · Semana · Radar (+ Modal discreto de Ajustes)
 * ============================================================================
 */

window.FloripaVelo = window.FloripaVelo || {};

window.FloripaVelo.App = {
  activeTab: 'hoje',
  lastFetchTime: Date.now(),
  lastFetchHour: new Date().getHours(),
  isRefreshing: false,

  // Alternar entre as 3 abas principais
  switchTab(tabName) {
    this.activeTab = tabName;
    const views = window.FloripaVelo.Utils.$$('.view');
    const navButtons = window.FloripaVelo.Utils.$$('nav button');

    views.forEach(v => {
      v.hidden = v.id !== `v-${tabName}`;
    });

    navButtons.forEach(btn => {
      btn.classList.toggle('on', btn.dataset.a === tabName);
    });

    window.scrollTo(0, 0);
    const currentView = window.FloripaVelo.Utils.$(`#v-${tabName}`);
    if (currentView) currentView.scrollTop = 0;

    // Inicializa/redimensiona mapas Leaflet quando as abas ficam visíveis
    if (tabName === 'radar' && window.FloripaVelo.Views.Radar) {
      window.FloripaVelo.Views.Radar.onShow();
    } else if (tabName === 'pedais' && window.FloripaVelo.Views.Rides) {
      window.FloripaVelo.Views.Rides.onShow();
    }
  },

  // Renderizar todas as telas ativas
  renderAll() {
    if (window.FloripaVelo.Views.Today) window.FloripaVelo.Views.Today.render();
    if (window.FloripaVelo.Views.Week) window.FloripaVelo.Views.Week.render();
    if (window.FloripaVelo.Views.Rides) window.FloripaVelo.Views.Rides.render();
    if (window.FloripaVelo.Views.Radar) window.FloripaVelo.Views.Radar.render();
  },

  // Atualização forçada de previsão, Garmin, microclimas da Ilha e radar
  async refreshData(force = true) {
    const config = window.FloripaVelo.State.config;
    if (!config) return;

    try {
      const jobs = [window.FloripaVelo.Weather.fetchForecast(config, force)];
      if (window.FloripaVelo.Garmin && window.FloripaVelo.Garmin.isConfigured()) {
        jobs.push(window.FloripaVelo.Garmin.sync(force));
      }
      await Promise.all(jobs);

      this.lastFetchTime = Date.now();
      this.lastFetchHour = new Date().getHours();
      this.renderAll();

      // Se a aba Radar já foi inicializada, atualiza também radar de chuva e vento da Ilha
      if (window.FloripaVelo.Views.Radar && (this.activeTab === 'radar' || window.FloripaVelo.Views.Radar.map)) {
        window.FloripaVelo.Views.Radar.refreshLiveLayers(force);
      }
    } catch (err) {
      console.warn('Erro ao atualizar dados climáticos:', err);
    }
  },

  // Auto-Refresh Inteligente ao Retomar o App (sem precisar matar ou reiniciar no iOS)
  initAutoRefresh() {
    const cachedT = window.FloripaVelo.State.weatherCache && window.FloripaVelo.State.weatherCache.t;
    this.lastFetchTime = cachedT || Date.now();
    this.lastFetchHour = cachedT ? new Date(cachedT).getHours() : new Date().getHours();

    const checkAndRefresh = () => {
      const now = Date.now();
      const currentHour = new Date().getHours();
      const elapsedMinutes = (now - this.lastFetchTime) / 60000;

      if (elapsedMinutes >= 15 || currentHour !== this.lastFetchHour) {
        this.refreshData(true);
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkAndRefresh();
      }
    });

    window.addEventListener('focus', checkAndRefresh);
    window.addEventListener('pageshow', checkAndRefresh);
    setInterval(checkAndRefresh, 5 * 60 * 1000);
  },

  // Gesto Nativo de Pull-to-Refresh (Arrastar para baixo no topo da tela)
  initPullToRefresh() {
    const indicator = window.FloripaVelo.Utils.$('#ptr-indicator');
    const ptrText = window.FloripaVelo.Utils.$('#ptr-text');
    if (!indicator || !ptrText) return;

    let startX = 0;
    let startY = 0;
    let currentY = 0;
    let pulling = false;
    const threshold = 55;

    const getActiveView = () => window.FloripaVelo.Utils.$(`#v-${this.activeTab}`);

    document.addEventListener('touchstart', e => {
      const view = getActiveView();
      if (!view || this.isRefreshing) return;
      if (window.FloripaVelo.Views.Settings && window.FloripaVelo.Views.Settings.isOpen) {
        pulling = false;
        return;
      }
      // Não intercepta arrasto no gráfico 24h, slider de tempo nem dentro do mapa interativo Leaflet
      if (e.target && e.target.closest && (e.target.closest('.chart') || e.target.closest('.leaflet-container') || e.target.closest('.turn-slider'))) {
        pulling = false;
        return;
      }

      if (view.scrollTop <= 2) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        currentY = startY;
        pulling = true;
      } else {
        pulling = false;
      }
    }, { passive: true });

    document.addEventListener('touchmove', e => {
      if (!pulling || this.isRefreshing) return;
      const view = getActiveView();
      if (!view || view.scrollTop > 2) {
        pulling = false;
        indicator.style.transform = '';
        indicator.classList.remove('pulling');
        return;
      }

      const deltaX = Math.abs(e.touches[0].clientX - startX);
      currentY = e.touches[0].clientY;
      const deltaY = currentY - startY;

      if (deltaX > Math.abs(deltaY) && deltaX > 10) {
        pulling = false;
        indicator.style.transform = '';
        indicator.classList.remove('pulling');
        return;
      }

      if (deltaY > 0) {
        const pullDist = Math.min(80, deltaY * 0.42);
        indicator.classList.add('pulling');
        indicator.style.transform = `translateY(${Math.min(0, -48 + pullDist)}px)`;

        if (pullDist >= threshold) {
          ptrText.textContent = 'Solte para atualizar';
          if (navigator.vibrate && !indicator.dataset.vibrated) {
            navigator.vibrate(12);
            indicator.dataset.vibrated = 'true';
          }
        } else {
          ptrText.textContent = 'Puxe para atualizar';
          delete indicator.dataset.vibrated;
        }
      }
    }, { passive: true });

    document.addEventListener('touchend', async () => {
      if (!pulling || this.isRefreshing) return;
      pulling = false;
      delete indicator.dataset.vibrated;
      indicator.classList.remove('pulling');

      const deltaY = currentY - startY;
      const pullDist = deltaY * 0.42;

      if (deltaY > 0 && pullDist >= threshold) {
        this.isRefreshing = true;
        indicator.classList.add('active', 'loading');
        indicator.style.transform = 'translateY(0)';
        ptrText.textContent = 'Atualizando vento e radar...';

        try {
          await this.refreshData(true);
        } finally {
          setTimeout(() => {
            indicator.style.transform = 'translateY(-100%)';
            setTimeout(() => {
              indicator.classList.remove('active', 'loading');
              ptrText.textContent = 'Puxe para atualizar';
              this.isRefreshing = false;
            }, 260);
          }, 350);
        }
      } else {
        indicator.style.transform = '';
      }
    }, { passive: true });
  },

  // Inicialização do aplicativo
  async init(forceGarmin = false) {
    window.FloripaVelo.Utils.$$('nav button').forEach(btn => {
      btn.onclick = () => this.switchTab(btn.dataset.a);
    });

    this.initAutoRefresh();
    this.initPullToRefresh();
    this.renderAll();

    const config = window.FloripaVelo.State.config;
    if (!config) return;

    try {
      await this.refreshData(!!forceGarmin);

      if (!window.FloripaVelo.State.schedule.length && window.FloripaVelo.State.weather) {
        window.FloripaVelo.Views.Week.suggestAgain();
      }

      const uncalculated = window.FloripaVelo.State.destinations.some(d => d.rota === undefined);
      if (uncalculated) {
        await window.FloripaVelo.Routing.recalculateAllDestinations(
          window.FloripaVelo.State.destinations,
          config
        );
        window.FloripaVelo.State.save();
        this.renderAll();
      }
    } catch (e) {
      console.warn('Erro durante a inicialização do Floripa Velo:', e);
    }
  },

  // Ponto de entrada global
  start() {
    const justUnlocked = window.FloripaVelo.Garmin && window.FloripaVelo.Garmin.tryUnlockFromUrl();
    if (!window.FloripaVelo.State.config) {
      window.FloripaVelo.Views.Onboarding.render();
      window.FloripaVelo.Utils.$('#onb').hidden = false;
    } else {
      window.FloripaVelo.Utils.$('#onb').hidden = true;
      this.init(justUnlocked);
    }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  window.FloripaVelo.App.start();
});
