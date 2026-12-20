/**
 * Controlador Principal — Simulador Pneumático ISO 1219 + CAD 3D STEP
 * Prof. EPAMINONDAS APARECIDO DA SILVA • ENG. ELÉTRICO
 */

import { PneumaticEngine, CIRCUITS } from './physics.js';
import { SchematicRenderer } from './schematic.js';
import { Viewer3D, FESTO_PARTS_META } from './viewer3d.js';
import { parseStepText } from './step_parser.js';

const DEFAULT_CATALOG = {
  categories: [
    { id: 'atuadores', label: 'steps/atuadores/' },
    { id: 'valvulas', label: 'steps/valvulas/' },
    { id: 'sensores', label: 'steps/sensores/' },
    { id: 'conexoes', label: 'steps/conexoes/' },
    { id: 'outros', label: 'steps/outros/' },
  ],
  models: [
    {
      id: 'festo-dsbc-32-100-ppva-n3',
      name: 'Festo DSBC-32-100-PPVA-N3',
      category: 'atuadores',
      file: '../steps/atuadores/Festo_DSBC-32-100-PPVA-N3.step',
      fileName: 'Festo_DSBC-32-100-PPVA-N3.step',
      sizeBytes: 1347837,
      standard: 'ISO 15552',
    },
  ],
};

class SimulatorApp {
  constructor() {
    this.engine = new PneumaticEngine();
    this.schematic = new SchematicRenderer(
      document.getElementById('schematic-container'),
      document.getElementById('chart-canvas'),
      this.engine,
      (valveId) => this._openValvePopover(valveId)
    );
    this.viewer3d = new Viewer3D(document.getElementById('canvas-3d'), this.engine);

    this.catalog = DEFAULT_CATALOG;
    this.loadedStepData = null;
    this.activeTab = 'split';
    this.layoutMode = 'auto';
    this.theme = 'light';
    this.textScale = 1;
    this.circuitZoom = 100;
    this.isFullscreenSim = false;
    this.showChart = true;
    this.rotateBannerDismissedFor = null;

    this._cacheDom();
    this._populatePresets();
    this._bindControls();
    this._bindKeyboard();
    this._bindStepLibrary();
    this._restorePreferences();
    this._detectDevice(true);
    this._loadCatalog();
    this._renderDefaultInspector();
    this._syncCircuitUI();

    this._lastTs = performance.now();
    requestAnimationFrame((ts) => this._loop(ts));
  }

  _cacheDom() {
    this.dom = {
      presetSelect: document.getElementById('preset-select'),
      btnPause: document.getElementById('btn-pause'),
      btnReset: document.getElementById('btn-reset'),
      btnFullscreen: document.getElementById('btn-fullscreen'),
      btnEstop: document.getElementById('btn-estop'),

      // Perfil de Apresentação (4 Modos + Zoom A-/A+ + 4 Temas + PDF)
      layoutButtons: document.querySelectorAll('[data-layout-mode]'),
      themeButtons: document.querySelectorAll('[data-theme-choice]'),
      btnMode16x9: document.getElementById('btn-mode-16x9'),
      btnFontMinus: document.getElementById('btn-font-minus'),
      btnFontReset: document.getElementById('btn-font-reset'),
      btnFontPlus: document.getElementById('btn-font-plus'),
      btnPrint: document.getElementById('btn-print'),
      deviceBadge: document.getElementById('device-badge'),
      btnShortcuts: document.getElementById('btn-shortcuts'),
      shortcutsModal: document.getElementById('shortcuts-modal'),
      shortcutsClose: document.getElementById('shortcuts-close'),

      // Aviso de orientação paisagem no celular (Eletropneumática)
      mobileRotateBanner: document.getElementById('mobile-rotate-banner'),
      btnRotateFit: document.getElementById('btn-rotate-fit'),
      btnRotateDismiss: document.getElementById('btn-rotate-dismiss'),

      // Cabeçalho e Colunas Laterais exclusivas da Tela Cheia
      fsCircuitNum: document.getElementById('fs-circuit-num'),
      fsCircuitName: document.getElementById('fs-circuit-name'),
      fsPresetSelect: document.getElementById('fs-preset-select'),
      fsBtnFit: document.getElementById('fs-btn-fit'),
      fsZoomOut: document.getElementById('fs-zoom-out'),
      fsZoomSlider: document.getElementById('fs-zoom-slider'),
      fsZoomIn: document.getElementById('fs-zoom-in'),
      fsZoomVal: document.getElementById('fs-zoom-val'),
      fsViewSplit: document.getElementById('fs-view-split'),
      fsViewIso: document.getElementById('fs-view-iso'),
      fsView3d: document.getElementById('fs-view-3d'),
      fsBtnEstop: document.getElementById('fs-btn-estop'),
      fsBtnExit: document.getElementById('fs-btn-exit'),
      fsB1: document.getElementById('fs-b1'),
      fsB2: document.getElementById('fs-b2'),
      fsBimanual: document.getElementById('fs-bimanual'),
      fsCycle: document.getElementById('fs-cycle'),
      fsBtnPause: document.getElementById('fs-btn-pause'),
      fsBtnReset: document.getElementById('fs-btn-reset'),
      fsSliderPressure: document.getElementById('fs-slider-pressure'),
      fsValPressure: document.getElementById('fs-val-pressure'),
      fsSliderLoad: document.getElementById('fs-slider-load'),
      fsValLoad: document.getElementById('fs-val-load'),
      fsSliderFlowAdv: document.getElementById('fs-slider-flow-adv'),
      fsValFlowAdv: document.getElementById('fs-val-flow-adv'),
      fsSliderFlowRet: document.getElementById('fs-slider-flow-ret'),
      fsValFlowRet: document.getElementById('fs-val-flow-ret'),
      fsTogglePpv: document.getElementById('fs-toggle-ppv'),
      fsMetPos: document.getElementById('fs-met-pos'),
      fsMetForce: document.getElementById('fs-met-force'),
      fsChipS1: document.getElementById('fs-chip-s1'),
      fsChipS2: document.getElementById('fs-chip-s2'),

      // Controles de redimensionamento no cartão do diagrama
      btnCircuitZoomOut: document.getElementById('btn-circuit-zoom-out'),
      btnCircuitFit: document.getElementById('btn-circuit-fit'),
      btnCircuitZoomIn: document.getElementById('btn-circuit-zoom-in'),

      // Popover flutuante ao tocar nas válvulas do SVG
      schematicStage: document.getElementById('schematic-stage'),
      valvePopover: document.getElementById('valve-popover'),
      vpTitle: document.getElementById('vp-title'),
      vpClose: document.getElementById('vp-close'),
      vpBody: document.getElementById('vp-body'),

      btnB1: document.getElementById('btn-b1'),
      btnB2: document.getElementById('btn-b2'),
      btnBimanual: document.getElementById('btn-bimanual'),
      btnCycle: document.getElementById('btn-cycle'),
      cycleBtnLabel: document.getElementById('cycle-btn-label'),
      circuitDesc: document.getElementById('circuit-description'),
      badgeCycles: document.getElementById('badge-cycles'),

      sliderPressure: document.getElementById('slider-pressure'),
      valPressure: document.getElementById('val-pressure'),
      sliderLoad: document.getElementById('slider-load'),
      valLoad: document.getElementById('val-load'),
      sliderFlowAdv: document.getElementById('slider-flow-adv'),
      valFlowAdv: document.getElementById('val-flow-adv'),
      sliderFlowRet: document.getElementById('slider-flow-ret'),
      valFlowRet: document.getElementById('val-flow-ret'),
      togglePpv: document.getElementById('toggle-ppv'),

      metPos: document.getElementById('met-pos'),
      metVel: document.getElementById('met-vel'),
      metForce: document.getElementById('met-force'),
      metFlow: document.getElementById('met-flow'),
      badgeCushion: document.getElementById('badge-cushion'),

      chipS1: document.getElementById('chip-s1'),
      chipS2: document.getElementById('chip-s2'),
      chipY1: document.getElementById('chip-y1'),
      chipY2: document.getElementById('chip-y2'),

      btnToggleChart: document.getElementById('btn-toggle-chart'),
      seqStatusText: document.getElementById('seq-status-text'),
      sysStatusPill: document.getElementById('sys-status-pill'),

      tabs: {
        split: document.getElementById('tab-split'),
        schematic: document.getElementById('tab-schematic'),
        '3d': document.getElementById('tab-3d'),
        step: document.getElementById('tab-step'),
      },
      mainViewGrid: document.getElementById('main-view-grid'),
      cardChart: document.getElementById('card-chart'),
      stepWorkspace: document.getElementById('step-workspace'),

      btnCutaway: document.getElementById('btn-cutaway'),
      btnAutorotate: document.getElementById('btn-autorotate'),
      btnResetCam: document.getElementById('btn-reset-cam'),
      sliderExplode: document.getElementById('slider-explode'),
      btn3dMode: document.getElementById('btn-3d-mode'),
      hud3dModel: document.getElementById('hud-3d-model'),
      hud3dChambers: document.getElementById('hud-3d-chambers'),
      btnClearChart: document.getElementById('btn-clear-chart'),

      stepDropzone: document.getElementById('step-dropzone'),
      stepFileInput: document.getElementById('step-file-input'),
      stepCatPills: document.getElementById('step-category-pills'),
      stepCatalogList: document.getElementById('step-catalog-list'),
      stepInspectorStatus: document.getElementById('step-inspector-status'),
      stepSpecsBody: document.querySelector('#step-specs-table tbody'),
      stepPartsList: document.getElementById('step-parts-list'),
      btnViewStep3d: document.getElementById('btn-view-step-3d'),

      // Controles inline do diagrama (16:9 / Tela Cheia)
      qdB1: document.getElementById('qd-b1'),
      qdB2: document.getElementById('qd-b2'),
      qdBimanual: document.getElementById('qd-bimanual'),
      qdCycle: document.getElementById('qd-cycle'),
    };
  }

  _populatePresets() {
    const html = CIRCUITS.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
    this.dom.presetSelect.innerHTML = html;
    this.dom.fsPresetSelect.innerHTML = html;
    this.dom.presetSelect.value = this.engine.circuitId;
    this.dom.fsPresetSelect.value = this.engine.circuitId;
  }

  _restorePreferences() {
    try {
      const savedTheme = localStorage.getItem('pneu_theme');
      if (savedTheme && ['light', 'dark', 'dark-contrast', 'rose'].includes(savedTheme)) {
        this._setTheme(savedTheme, false);
      }
    } catch {
      // ignora se storage bloqueado
    }
  }

  _syncCircuitUI() {
    const circuit = this.engine.getCircuit();
    const circuitIdx = CIRCUITS.findIndex((c) => c.id === circuit.id);
    const numStr = String(Math.max(1, circuitIdx + 1)).padStart(2, '0');
    const cleanTitle = circuit.name.replace(/^\d+\.\s*/, '');

    this.dom.circuitDesc.textContent = circuit.description;
    this.dom.presetSelect.value = circuit.id;
    this.dom.fsPresetSelect.value = circuit.id;
    this.dom.fsCircuitNum.textContent = `CIRCUITO ${numStr}`;
    this.dom.fsCircuitName.textContent = cleanTitle;

    const isBimanual = circuit.id === 'two_hand_safety';
    this.dom.btnBimanual.hidden = !isBimanual;
    this.dom.qdBimanual.hidden = !isBimanual;
    this.dom.fsBimanual.hidden = !isBimanual;

    if (circuit.id === 'auto_cycle' || circuit.id === 'sequence_abba') {
      this.dom.btnCycle.hidden = false;
      this.dom.qdCycle.hidden = false;
      this.dom.fsCycle.hidden = false;
      this.dom.cycleBtnLabel.textContent = this.engine.inputs.cycleOn
        ? 'Parar Ciclo Contínuo'
        : 'Iniciar Ciclo Contínuo';
      this.dom.btnCycle.classList.toggle('running', this.engine.inputs.cycleOn);
      this.dom.qdCycle.textContent = this.engine.inputs.cycleOn ? 'Parar Ciclo' : 'Ciclo Auto';
      this.dom.qdCycle.classList.toggle('running', this.engine.inputs.cycleOn);
      this.dom.fsCycle.textContent = this.engine.inputs.cycleOn ? 'Parar Ciclo' : 'Ciclo Auto';
      this.dom.fsCycle.classList.toggle('running', this.engine.inputs.cycleOn);
    } else {
      this.dom.btnCycle.hidden = true;
      this.dom.qdCycle.hidden = true;
      this.dom.fsCycle.hidden = true;
    }

    if (circuit.id === 'sequence_abba') {
      this.dom.btnB1.firstElementChild.textContent = 'B1 — 1 Ciclo (A+B+B-A-)';
      this.dom.btnB2.firstElementChild.textContent = 'B2 — Resetar Sequência';
      this.dom.qdB1.textContent = 'B1 1 Ciclo';
      this.dom.qdB2.textContent = 'B2 Reset';
      this.dom.fsB1.textContent = 'B1 — 1 Ciclo';
      this.dom.fsB2.textContent = 'B2 — Resetar';
    } else if (circuit.id === 'electropneumatic') {
      this.dom.btnB1.firstElementChild.textContent = 'B1 — Liga 24V (K1/Y1)';
      this.dom.btnB2.firstElementChild.textContent = 'B2 — Desliga / Retorno';
      this.dom.qdB1.textContent = 'B1 Liga 24V';
      this.dom.qdB2.textContent = 'B2 Desliga';
      this.dom.fsB1.textContent = 'B1 — Liga 24V';
      this.dom.fsB2.textContent = 'B2 — Desliga';
    } else {
      this.dom.btnB1.firstElementChild.textContent = 'B1 — Avançar';
      this.dom.btnB2.firstElementChild.textContent = 'B2 — Recuar';
      this.dom.qdB1.textContent = 'B1 Avançar';
      this.dom.qdB2.textContent = 'B2 Recuar';
      this.dom.fsB1.textContent = 'B1 — Avançar';
      this.dom.fsB2.textContent = 'B2 — Recuar';
    }

    this._updateMobileOrientationUI();
  }

  /* ---------- Reconhecimento Automático de Dispositivo & Paisagem ---------- */

  _detectDevice(applyIfAuto = false) {
    const ua = navigator.userAgent || '';
    const isMobileUa = /Android|iPhone|iPod|Windows Phone|Mobile/i.test(ua);
    const isTabletUa = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
    const hasTouch = navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isLandscapeMobile = (isMobileUa || hasTouch) && w > h && h <= 540;

    let type = 'desktop';
    let label = 'Computador';
    if (isMobileUa || isLandscapeMobile || (w <= 640 && hasTouch) || w <= 560) {
      type = 'mobile';
      label = isLandscapeMobile
        ? 'Celular (Paisagem)'
        : hasTouch
          ? 'Celular (Touch)'
          : 'Celular';
    } else if (isTabletUa || (w <= 1024 && hasTouch)) {
      type = 'tablet';
      label = 'Tablet (Touch)';
    }

    this.detectedDevice = type;
    this.isMobileLandscape = isLandscapeMobile;
    document.body.dataset.device = type;
    if (this.dom.deviceBadge) {
      this.dom.deviceBadge.textContent = label;
    }

    if (applyIfAuto && this.layoutMode === 'auto') {
      document.body.classList.toggle('mode-smartphone', type === 'mobile' && !isLandscapeMobile);
    }
    this._updateMobileOrientationUI();
  }

  _updateMobileOrientationUI() {
    if (!this.dom?.mobileRotateBanner) return;
    const circuit = this.engine.getCircuit();
    const isElectro = Boolean(circuit?.electric);
    const isPhoneView = this.detectedDevice === 'mobile' || this.layoutMode === 'smartphone';
    const isPortrait = window.innerHeight >= window.innerWidth || this.layoutMode === 'smartphone';
    const dismissed = this.rotateBannerDismissedFor === circuit.id;

    // Enquadramento automático quando o celular é deitado (paisagem)
    const landscapeFit = Boolean(this.isMobileLandscape) && !this.isFullscreenSim;
    document.body.classList.toggle('mobile-landscape-fit', landscapeFit);
    if (landscapeFit) {
      document.body.classList.remove('mode-smartphone');
      this._setCircuitZoom(100);
    }

    // Solicita deitar o celular quando simular circuito eletropneumático em retrato
    const shouldPromptRotate = isElectro && isPhoneView && isPortrait && !landscapeFit && !this.isFullscreenSim && !dismissed;
    this.dom.mobileRotateBanner.hidden = !shouldPromptRotate;
  }

  /* ---------- Layout de Apresentação, Temas, Zoom e Tela Cheia ---------- */

  _setLayoutMode(mode) {
    this.layoutMode = mode;
    document.body.classList.remove('layout-16x9', 'mode-smartphone', 'mode-doc');
    if (mode === '16x9') {
      document.body.classList.add('layout-16x9');
    } else if (mode === 'smartphone') {
      document.body.classList.add('mode-smartphone');
    } else if (mode === 'doc') {
      document.body.classList.add('mode-doc');
    } else if (mode === 'auto' && this.detectedDevice === 'mobile' && !this.isMobileLandscape) {
      document.body.classList.add('mode-smartphone');
    }

    this.dom.layoutButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-layout-mode') === mode);
    });

    this._updateMobileOrientationUI();
  }

  _setTheme(themeName, persist = true) {
    this.theme = themeName;
    if (themeName === 'light') {
      document.body.removeAttribute('data-theme');
    } else {
      document.body.setAttribute('data-theme', themeName);
    }
    this.dom.themeButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme-choice') === themeName);
    });
    if (persist) {
      try {
        localStorage.setItem('pneu_theme', themeName);
      } catch {
        // ignora
      }
    }
  }

  _setTextScale(scale) {
    this.textScale = Math.max(0.85, Math.min(1.25, Number(scale)));
    document.documentElement.style.setProperty('--text-scale', String(this.textScale));
    this.dom.btnFontReset.textContent = `${Math.round(this.textScale * 100)}%`;
  }

  _setCircuitZoom(pct) {
    this.circuitZoom = Math.max(60, Math.min(160, parseInt(pct, 10) || 100));
    document.documentElement.style.setProperty('--circuit-zoom', String(this.circuitZoom / 100));
    this.dom.fsZoomSlider.value = String(this.circuitZoom);
    this.dom.fsZoomVal.textContent = `${this.circuitZoom}%`;
  }

  _setFullscreenSim(active, requestNative = true) {
    this.isFullscreenSim = Boolean(active);
    document.body.classList.toggle('mode-fullscreen-sim', this.isFullscreenSim);

    if (this.isFullscreenSim) {
      this._fullscreenEnteredAt = performance.now();
      // Centraliza o circuito (Potência à esquerda + Comando à direita) entre as 2 colunas laterais
      if (this.activeTab === 'step' || this.activeTab === 'split') {
        this._setTab('schematic');
      }
      this._setCircuitZoom(100);
      if (requestNative && !document.fullscreenElement) {
        this._enteredNativeFullscreen = false;
        const req = document.documentElement.requestFullscreen?.();
        if (req && typeof req.then === 'function') {
          req.then(() => {
            this._enteredNativeFullscreen = true;
          }).catch(() => {
            this._enteredNativeFullscreen = false;
          });
        }
      }
    } else {
      this._closePopovers();
      this._closeValvePopover();
      this._enteredNativeFullscreen = false;
      if (requestNative && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
    this._updateMobileOrientationUI();
  }

  /* ---------- Faixa Dedicada de Regulagem ao Tocar nas Válvulas (sem sobreposição) ---------- */

  _closeValvePopover() {
    this.dom.valvePopover.hidden = true;
  }

  _openValvePopover(valveId) {
    this._lastValveTouchTs = performance.now();
    const pop = this.dom.valvePopover;

    let title = 'Regulagem da Válvula';
    let bodyHtml = '';

    if (valveId === 'frl') {
      title = 'Unidade FRL — Pressão';
      bodyHtml = `
        <div class="qd-pop-header">
          <span>Pressão de Linha</span>
          <strong id="vp-val-frl" class="mono-val">${this.engine.supplyPressure.toFixed(1)} bar</strong>
        </div>
        <input id="vp-slider-frl" type="range" min="0" max="10" step="0.2" value="${this.engine.supplyPressure}" />
        <div class="qd-presets">
          <button type="button" class="btn btn-sm" data-vp-pressure="2">2 bar</button>
          <button type="button" class="btn btn-sm" data-vp-pressure="4">4 bar</button>
          <button type="button" class="btn btn-sm" data-vp-pressure="6">6 bar</button>
          <button type="button" class="btn btn-sm" data-vp-pressure="8">8 bar</button>
        </div>`;
    } else if (valveId === 'v1') {
      title = 'Reguladora V1 — Avanço';
      bodyHtml = `
        <div class="qd-pop-header">
          <span>Abertura do Fluxo</span>
          <strong id="vp-val-v1" class="mono-val">${this.engine.flowAdv}%</strong>
        </div>
        <input id="vp-slider-v1" type="range" min="10" max="100" step="5" value="${this.engine.flowAdv}" />
        <div class="qd-presets">
          <button type="button" class="btn btn-sm" data-vp-v1="25">25%</button>
          <button type="button" class="btn btn-sm" data-vp-v1="50">50%</button>
          <button type="button" class="btn btn-sm" data-vp-v1="75">75%</button>
          <button type="button" class="btn btn-sm" data-vp-v1="100">100%</button>
        </div>`;
    } else if (valveId === 'v2') {
      title = 'Reguladora V2 — Retorno';
      bodyHtml = `
        <div class="qd-pop-header">
          <span>Abertura do Fluxo</span>
          <strong id="vp-val-v2" class="mono-val">${this.engine.flowRet}%</strong>
        </div>
        <input id="vp-slider-v2" type="range" min="10" max="100" step="5" value="${this.engine.flowRet}" />
        <div class="qd-presets">
          <button type="button" class="btn btn-sm" data-vp-v2="25">25%</button>
          <button type="button" class="btn btn-sm" data-vp-v2="50">50%</button>
          <button type="button" class="btn btn-sm" data-vp-v2="75">75%</button>
          <button type="button" class="btn btn-sm" data-vp-v2="100">100%</button>
        </div>`;
    } else if (valveId === 'v52a' || valveId === 'v52b') {
      const targetCyl = valveId === 'v52b' ? this.engine.cylB : this.engine.cylA;
      const vLabel = valveId === 'v52b' ? '2V1 (5/2 — Cilindro 2A)' : '1V1 (5/2 — Cilindro 1A)';
      title = `Válvula ${vLabel}`;
      bodyHtml = `
        <div class="qd-presets">
          <button type="button" class="btn btn-sm ${targetCyl.valveState === 1 ? 'btn-primary' : ''}" data-vp-spool="1">Avançar (1→4)</button>
          <button type="button" class="btn btn-sm ${targetCyl.valveState === 0 ? 'btn-primary' : ''}" data-vp-spool="0">Recuar (1→2)</button>
        </div>
        <div class="qd-pop-header">
          <span>Pressão FRL</span>
          <strong id="vp-val-frl" class="mono-val">${this.engine.supplyPressure.toFixed(1)} bar</strong>
        </div>
        <input id="vp-slider-frl" type="range" min="0" max="10" step="0.2" value="${this.engine.supplyPressure}" />`;
    } else if (valveId === 'cyl') {
      title = 'Cilindro DSBC-32-100';
      bodyHtml = `
        <div class="qd-pop-header">
          <span>Carga Axial Externa</span>
          <strong id="vp-val-load" class="mono-val">${this.engine.loadN} N</strong>
        </div>
        <input id="vp-slider-load" type="range" min="0" max="500" step="10" value="${this.engine.loadN}" />
        <label class="qd-check-row">
          <input id="vp-toggle-ppv" type="checkbox" ${this.engine.ppvEnabled ? 'checked' : ''} />
          <span>Amortecimento PPV ativo</span>
        </label>`;
    }

    this.dom.vpTitle.textContent = title;
    this.dom.vpBody.innerHTML = bodyHtml;
    pop.hidden = false;

    // Conecta os eventos do slider recém-aberto
    const sFrl = pop.querySelector('#vp-slider-frl');
    if (sFrl) {
      sFrl.addEventListener('input', (e) => {
        this._setPressure(e.target.value);
        const lbl = pop.querySelector('#vp-val-frl');
        if (lbl) lbl.textContent = `${this.engine.supplyPressure.toFixed(1)} bar`;
      });
    }
    pop.querySelectorAll('[data-vp-pressure]').forEach((b) => {
      b.addEventListener('click', () => {
        this._setPressure(b.getAttribute('data-vp-pressure'));
        if (sFrl) sFrl.value = String(this.engine.supplyPressure);
        const lbl = pop.querySelector('#vp-val-frl');
        if (lbl) lbl.textContent = `${this.engine.supplyPressure.toFixed(1)} bar`;
      });
    });

    const sV1 = pop.querySelector('#vp-slider-v1');
    if (sV1) {
      sV1.addEventListener('input', (e) => {
        this._setFlowAdv(e.target.value);
        const lbl = pop.querySelector('#vp-val-v1');
        if (lbl) lbl.textContent = `${this.engine.flowAdv}%`;
      });
    }
    pop.querySelectorAll('[data-vp-v1]').forEach((b) => {
      b.addEventListener('click', () => {
        this._setFlowAdv(b.getAttribute('data-vp-v1'));
        if (sV1) sV1.value = String(this.engine.flowAdv);
        const lbl = pop.querySelector('#vp-val-v1');
        if (lbl) lbl.textContent = `${this.engine.flowAdv}%`;
      });
    });

    const sV2 = pop.querySelector('#vp-slider-v2');
    if (sV2) {
      sV2.addEventListener('input', (e) => {
        this._setFlowRet(e.target.value);
        const lbl = pop.querySelector('#vp-val-v2');
        if (lbl) lbl.textContent = `${this.engine.flowRet}%`;
      });
    }
    pop.querySelectorAll('[data-vp-v2]').forEach((b) => {
      b.addEventListener('click', () => {
        this._setFlowRet(b.getAttribute('data-vp-v2'));
        if (sV2) sV2.value = String(this.engine.flowRet);
        const lbl = pop.querySelector('#vp-val-v2');
        if (lbl) lbl.textContent = `${this.engine.flowRet}%`;
      });
    });

    pop.querySelectorAll('[data-vp-spool]').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.engine.estop) return;
        const val = parseInt(b.getAttribute('data-vp-spool'), 10);
        const target = valveId === 'v52b' ? this.engine.cylB : this.engine.cylA;
        target.valveState = val;
        pop.querySelectorAll('[data-vp-spool]').forEach((btn) => {
          btn.classList.toggle('btn-primary', parseInt(btn.getAttribute('data-vp-spool'), 10) === val);
        });
      });
    });

    const sLoad = pop.querySelector('#vp-slider-load');
    if (sLoad) {
      sLoad.addEventListener('input', (e) => {
        this._setLoad(e.target.value);
        const lbl = pop.querySelector('#vp-val-load');
        if (lbl) lbl.textContent = `${this.engine.loadN} N`;
      });
    }
    const tPpv = pop.querySelector('#vp-toggle-ppv');
    if (tPpv) {
      tPpv.addEventListener('change', (e) => this._setPpv(e.target.checked));
    }
  }

  _closePopovers() {
    // Mantido sem barra flutuante; apenas fecha o slider de válvula quando necessário
  }

  /* ---------- Setters Sincronizados de Parâmetros ---------- */

  _setPressure(val) {
    const p = Math.max(0, Math.min(10, Number(val)));
    this.engine.supplyPressure = p;
    const text = `${p.toFixed(1)} bar`;
    this.dom.sliderPressure.value = String(p);
    this.dom.valPressure.textContent = text;
    this.dom.fsSliderPressure.value = String(p);
    this.dom.fsValPressure.textContent = text;
  }

  _setLoad(val) {
    const load = Math.max(0, Math.min(500, parseInt(val, 10) || 0));
    this.engine.loadN = load;
    const text = `${load} N`;
    this.dom.sliderLoad.value = String(load);
    this.dom.valLoad.textContent = text;
    this.dom.fsSliderLoad.value = String(load);
    this.dom.fsValLoad.textContent = text;
  }

  _setFlowAdv(val) {
    const v = Math.max(10, Math.min(100, parseInt(val, 10) || 70));
    this.engine.flowAdv = v;
    this.dom.sliderFlowAdv.value = String(v);
    this.dom.valFlowAdv.textContent = `${v}%`;
    this.dom.fsSliderFlowAdv.value = String(v);
    this.dom.fsValFlowAdv.textContent = `${v}%`;
  }

  _setFlowRet(val) {
    const v = Math.max(10, Math.min(100, parseInt(val, 10) || 70));
    this.engine.flowRet = v;
    this.dom.sliderFlowRet.value = String(v);
    this.dom.valFlowRet.textContent = `${v}%`;
    this.dom.fsSliderFlowRet.value = String(v);
    this.dom.fsValFlowRet.textContent = `${v}%`;
  }

  _setPpv(enabled) {
    this.engine.ppvEnabled = Boolean(enabled);
    this.dom.togglePpv.checked = this.engine.ppvEnabled;
    this.dom.fsTogglePpv.checked = this.engine.ppvEnabled;
  }

  _setExplode(pct) {
    const v = Math.max(0, Math.min(100, parseInt(pct, 10) || 0));
    this.viewer3d.explode = v / 100;
    this.dom.sliderExplode.value = String(v);
  }

  _setCutaway(active) {
    this.viewer3d.cutaway = Boolean(active);
    this.dom.btnCutaway.classList.toggle('active', this.viewer3d.cutaway);
  }

  _setAutorotate(active) {
    this.viewer3d.autoRotate = Boolean(active);
    this.dom.btnAutorotate.classList.toggle('active', this.viewer3d.autoRotate);
  }

  _bindControls() {
    const onCircuitChange = (id) => {
      this.engine.setCircuit(id);
      this._closeValvePopover();
      this._syncCircuitUI();
    };
    this.dom.presetSelect.addEventListener('change', (e) => onCircuitChange(e.target.value));
    this.dom.fsPresetSelect.addEventListener('change', (e) => onCircuitChange(e.target.value));

    // 4 Modos de Layout de Apresentação
    this.dom.layoutButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._setLayoutMode(btn.getAttribute('data-layout-mode'));
      });
    });

    // 4 Temas / Paletas de Cores (Claro, Escuro, Escuro PRO, Rosa)
    this.dom.themeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._setTheme(btn.getAttribute('data-theme-choice'));
      });
    });

    // Zoom de Texto A- / 100% / A+ e PDF
    this.dom.btnFontMinus.addEventListener('click', () => this._setTextScale(this.textScale - 0.05));
    this.dom.btnFontReset.addEventListener('click', () => this._setTextScale(1));
    this.dom.btnFontPlus.addEventListener('click', () => this._setTextScale(this.textScale + 0.05));
    this.dom.btnPrint.addEventListener('click', () => window.print());

    // Redimensionamento do circuito (tanto no cartão quanto na Tela Cheia)
    this.dom.btnCircuitZoomOut.addEventListener('click', () => this._setCircuitZoom(this.circuitZoom - 10));
    this.dom.btnCircuitFit.addEventListener('click', () => this._setCircuitZoom(100));
    this.dom.btnCircuitZoomIn.addEventListener('click', () => this._setCircuitZoom(this.circuitZoom + 10));

    this.dom.fsBtnFit.addEventListener('click', () => this._setCircuitZoom(100));
    this.dom.fsZoomOut.addEventListener('click', () => this._setCircuitZoom(this.circuitZoom - 10));
    this.dom.fsZoomIn.addEventListener('click', () => this._setCircuitZoom(this.circuitZoom + 10));
    this.dom.fsZoomSlider.addEventListener('input', (e) => this._setCircuitZoom(e.target.value));

    // Alternância de visualização dentro da Tela Cheia
    this.dom.fsViewSplit.addEventListener('click', () => this._setTab('split'));
    this.dom.fsViewIso.addEventListener('click', () => this._setTab('schematic'));
    this.dom.fsView3d.addEventListener('click', () => this._setTab('3d'));

    // Tela Cheia focada no circuito
    this.dom.btnFullscreen.addEventListener('click', () => this._setFullscreenSim(!this.isFullscreenSim));
    this.dom.fsBtnExit.addEventListener('click', () => this._setFullscreenSim(false));
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) {
        this._enteredNativeFullscreen = true;
      } else if (
        this._enteredNativeFullscreen &&
        this.isFullscreenSim &&
        performance.now() - (this._fullscreenEnteredAt || 0) > 800
      ) {
        this._setFullscreenSim(false, false);
      }
    });

    // Fechar popover de válvula
    this.dom.vpClose.addEventListener('click', () => this._closeValvePopover());
    this.dom.valvePopover.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.dom.valvePopover.addEventListener('click', (e) => e.stopPropagation());

    this.dom.btnToggleChart.addEventListener('click', () => {
      this.showChart = !this.showChart;
      this.dom.btnToggleChart.classList.toggle('active', this.showChart);
      if (this.activeTab !== 'step') {
        this.dom.cardChart.hidden = !this.showChart;
      }
    });

    // Botões de pulso / retenção B1, B2 e Bimanual
    const bindHold = (btn, key) => {
      if (!btn) return;
      const press = (ev) => {
        ev.preventDefault();
        this.engine.inputs[key] = true;
        btn.classList.add('pressed');
      };
      const release = () => {
        this.engine.inputs[key] = false;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerdown', press);
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    };

    bindHold(this.dom.btnB1, 'b1');
    bindHold(this.dom.btnB2, 'b2');
    bindHold(this.dom.btnBimanual, 'bimanualHold');
    bindHold(this.dom.qdB1, 'b1');
    bindHold(this.dom.qdB2, 'b2');
    bindHold(this.dom.qdBimanual, 'bimanualHold');
    bindHold(this.dom.fsB1, 'b1');
    bindHold(this.dom.fsB2, 'b2');
    bindHold(this.dom.fsBimanual, 'bimanualHold');

    const toggleCycle = () => {
      if (this.engine.estop) return;
      this.engine.inputs.cycleOn = !this.engine.inputs.cycleOn;
      this._syncCircuitUI();
    };
    this.dom.btnCycle.addEventListener('click', toggleCycle);
    this.dom.qdCycle.addEventListener('click', toggleCycle);
    this.dom.fsCycle.addEventListener('click', toggleCycle);

    const togglePause = () => {
      this.engine.paused = !this.engine.paused;
      const lbl = this.engine.paused ? 'Retomar' : 'Pausar';
      this.dom.btnPause.textContent = lbl;
      this.dom.btnPause.classList.toggle('btn-primary', this.engine.paused);
      this.dom.fsBtnPause.textContent = lbl;
      this.dom.fsBtnPause.classList.toggle('btn-primary', this.engine.paused);
    };
    this.dom.btnPause.addEventListener('click', togglePause);
    this.dom.fsBtnPause.addEventListener('click', togglePause);

    const doReset = () => {
      this.engine.reset();
      this.dom.btnEstop.classList.remove('active');
      this.dom.btnEstop.textContent = 'E-STOP';
      this.dom.fsBtnEstop.classList.remove('active');
      this.dom.fsBtnEstop.textContent = 'E-STOP';
      this._syncCircuitUI();
    };
    this.dom.btnReset.addEventListener('click', doReset);
    this.dom.fsBtnReset.addEventListener('click', doReset);

    const toggleEstop = () => {
      const next = !this.engine.estop;
      this.engine.triggerEstop(next);
      this.dom.btnEstop.classList.toggle('active', next);
      this.dom.btnEstop.textContent = next ? 'DESTRAVAR E-STOP' : 'E-STOP';
      this.dom.fsBtnEstop.classList.toggle('active', next);
      this.dom.fsBtnEstop.textContent = next ? 'DESTRAVAR' : 'E-STOP';
      this._syncCircuitUI();
    };
    this.dom.btnEstop.addEventListener('click', toggleEstop);
    this.dom.fsBtnEstop.addEventListener('click', toggleEstop);

    // Sliders físicos (painel lateral + coluna direita da Tela Cheia)
    this.dom.sliderPressure.addEventListener('input', (e) => this._setPressure(e.target.value));
    this.dom.fsSliderPressure.addEventListener('input', (e) => this._setPressure(e.target.value));
    this.dom.sliderLoad.addEventListener('input', (e) => this._setLoad(e.target.value));
    this.dom.fsSliderLoad.addEventListener('input', (e) => this._setLoad(e.target.value));
    this.dom.sliderFlowAdv.addEventListener('input', (e) => this._setFlowAdv(e.target.value));
    this.dom.fsSliderFlowAdv.addEventListener('input', (e) => this._setFlowAdv(e.target.value));
    this.dom.sliderFlowRet.addEventListener('input', (e) => this._setFlowRet(e.target.value));
    this.dom.fsSliderFlowRet.addEventListener('input', (e) => this._setFlowRet(e.target.value));
    this.dom.togglePpv.addEventListener('change', (e) => this._setPpv(e.target.checked));
    this.dom.fsTogglePpv.addEventListener('change', (e) => this._setPpv(e.target.checked));

    document.addEventListener('click', (e) => {
      if (
        performance.now() - (this._lastValveTouchTs || 0) > 250 &&
        !e.target.closest('[data-valve-control]') &&
        !e.target.closest('#valve-popover')
      ) {
        this._closeValvePopover();
      }
    });

    // Abas de visualização
    Object.entries(this.dom.tabs).forEach(([tabKey, btn]) => {
      btn.addEventListener('click', () => this._setTab(tabKey));
    });

    // Controles do Visualizador 3D
    this.dom.btnCutaway.addEventListener('click', () => this._setCutaway(!this.viewer3d.cutaway));
    this.dom.btnAutorotate.addEventListener('click', () => this._setAutorotate(!this.viewer3d.autoRotate));
    this.dom.btnResetCam.addEventListener('click', () => this.viewer3d.resetCamera());
    this.dom.sliderExplode.addEventListener('input', (e) => this._setExplode(e.target.value));

    this.dom.btn3dMode.addEventListener('click', () => {
      this.viewer3d.setCustomStep(null);
      this.dom.btn3dMode.hidden = true;
      this.dom.hud3dModel.textContent = 'CAD 3D • 11 peças reais (.STEP)';
    });

    this.dom.btnClearChart.addEventListener('click', () => {
      this.engine.history = [];
    });
    // Modal de atalhos de apresentação e detecção dinâmica ao redimensionar
    this.dom.btnShortcuts.addEventListener('click', () => {
      this.dom.shortcutsModal.hidden = !this.dom.shortcutsModal.hidden;
    });
    this.dom.shortcutsClose.addEventListener('click', () => {
      this.dom.shortcutsModal.hidden = true;
    });
    this.dom.shortcutsModal.addEventListener('click', (e) => {
      if (e.target === this.dom.shortcutsModal) {
        this.dom.shortcutsModal.hidden = true;
      }
    });
    // Aviso de orientação paisagem no celular (Eletropneumática)
    this.dom.btnRotateFit.addEventListener('click', () => {
      this._setTab('schematic');
      this._setCircuitZoom(100);
      this._setFullscreenSim(true);
      try {
        screen.orientation?.lock?.('landscape')?.catch?.(() => {});
      } catch {
        // nem todos os navegadores permitem travar orientação
      }
    });
    this.dom.btnRotateDismiss.addEventListener('click', () => {
      this.rotateBannerDismissedFor = this.engine.circuitId;
      this.dom.mobileRotateBanner.hidden = true;
    });

    window.addEventListener('resize', () => this._detectDevice(true));
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this._detectDevice(true), 120);
    });
  }

  _setTab(tabKey) {
    this.activeTab = tabKey;
    Object.entries(this.dom.tabs).forEach(([key, btn]) => {
      const isAct = key === tabKey;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });

    this.dom.fsViewSplit.classList.toggle('active', tabKey === 'split');
    this.dom.fsViewIso.classList.toggle('active', tabKey === 'schematic');
    this.dom.fsView3d.classList.toggle('active', tabKey === '3d');

    const grid = this.dom.mainViewGrid;
    grid.classList.remove('single-schematic', 'single-3d', 'hidden');
    this.dom.cardChart.hidden = !this.showChart;
    this.dom.stepWorkspace.classList.remove('visible');

    if (tabKey === 'schematic') {
      grid.classList.add('single-schematic');
    } else if (tabKey === '3d') {
      grid.classList.add('single-3d');
    } else if (tabKey === 'step') {
      grid.classList.add('hidden');
      this.dom.cardChart.hidden = true;
      this.dom.stepWorkspace.classList.add('visible');
    }
  }

  _bindKeyboard() {
    const themesOrder = ['light', 'dark', 'dark-contrast', 'rose'];
    const tabsOrder = ['split', 'schematic', '3d'];

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!this.dom.shortcutsModal.hidden) {
          this.dom.shortcutsModal.hidden = true;
          return;
        }
        this._closePopovers();
        this._closeValvePopover();
        if (this.isFullscreenSim) {
          this._setFullscreenSim(false);
        }
        return;
      }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      const lower = e.key.toLowerCase();
      if (e.key === '1') {
        this.engine.inputs.b1 = true;
        this.dom.btnB1.classList.add('pressed');
        this.dom.qdB1.classList.add('pressed');
      } else if (e.key === '2') {
        this.engine.inputs.b2 = true;
        this.dom.btnB2.classList.add('pressed');
        this.dom.qdB2.classList.add('pressed');
      } else if (e.code === 'Space') {
        const c = this.engine.getCircuit();
        if (c.id === 'auto_cycle' || c.id === 'sequence_abba') {
          e.preventDefault();
          if (!this.engine.estop) {
            this.engine.inputs.cycleOn = !this.engine.inputs.cycleOn;
            this._syncCircuitUI();
          }
        }
      } else if (lower === 'e') {
        this.dom.btnEstop.click();
      } else if (lower === 'p') {
        this.dom.btnPause.click();
      } else if (lower === 'r') {
        this.dom.btnReset.click();
      } else if (lower === 'w') {
        this._setLayoutMode(this.layoutMode === '16x9' ? 'auto' : '16x9');
      } else if (lower === 'm') {
        this._setLayoutMode(this.layoutMode === 'smartphone' ? 'auto' : 'smartphone');
      } else if (lower === 'f') {
        e.preventDefault();
        this._setFullscreenSim(!this.isFullscreenSim);
      } else if (lower === 'c') {
        const idx = tabsOrder.indexOf(this.activeTab);
        const nextTab = tabsOrder[(idx + 1) % tabsOrder.length];
        this._setTab(nextTab);
      } else if (lower === 't') {
        const idx = themesOrder.indexOf(this.theme);
        const nextTheme = themesOrder[(idx + 1) % themesOrder.length];
        this._setTheme(nextTheme);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const idx = CIRCUITS.findIndex((c) => c.id === this.engine.circuitId);
        const next = CIRCUITS[(idx + 1) % CIRCUITS.length];
        this.engine.setCircuit(next.id);
        this._closeValvePopover();
        this._syncCircuitUI();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const idx = CIRCUITS.findIndex((c) => c.id === this.engine.circuitId);
        const prev = CIRCUITS[(idx - 1 + CIRCUITS.length) % CIRCUITS.length];
        this.engine.setCircuit(prev.id);
        this._closeValvePopover();
        this._syncCircuitUI();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this._setPressure(this.engine.supplyPressure + 0.5);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this._setPressure(this.engine.supplyPressure - 0.5);
      } else if (e.key === '+' || e.key === '=') {
        this._setCircuitZoom(this.circuitZoom + 10);
      } else if (e.key === '-' || e.key === '_') {
        this._setCircuitZoom(this.circuitZoom - 10);
      } else if (e.key === '0') {
        this._setCircuitZoom(100);
      } else if (e.key === '?' || lower === 'h') {
        this.dom.shortcutsModal.hidden = !this.dom.shortcutsModal.hidden;
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === '1') {
        this.engine.inputs.b1 = false;
        this.dom.btnB1.classList.remove('pressed');
        this.dom.qdB1.classList.remove('pressed');
      } else if (e.key === '2') {
        this.engine.inputs.b2 = false;
        this.dom.btnB2.classList.remove('pressed');
        this.dom.qdB2.classList.remove('pressed');
      }
    });
  }

  async _loadCatalog() {
    try {
      const res = await fetch('steps_catalog.json');
      if (res.ok) {
        this.catalog = await res.json();
      }
    } catch {
      // Fallback em modo file:// offline
    }
    this._renderCatalog();
  }

  _renderCatalog() {
    this.dom.stepCatPills.innerHTML = this.catalog.categories
      .map((cat) => `<span class="cat-pill">steps/${cat.id}/</span>`)
      .join('');

    this.dom.stepCatalogList.innerHTML = this.catalog.models
      .map(
        (m) => `
      <div class="step-item active" data-model-id="${m.id}">
        <div class="step-item-info">
          <h4>${m.name}</h4>
          <p>${m.fileName} • ${(m.sizeBytes / 1024 / 1024).toFixed(2)} MB • ${m.standard || 'STEP'}</p>
        </div>
        <button class="btn btn-sm" type="button" data-load-file="${m.file}" data-file-name="${m.fileName}">
          Inspecionar .STEP
        </button>
      </div>`
      )
      .join('');

    this.dom.stepCatalogList.querySelectorAll('[data-load-file]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const url = btn.getAttribute('data-load-file');
        const fname = btn.getAttribute('data-file-name');
        this._fetchAndParseStep(url, fname);
      });
    });
  }

  _bindStepLibrary() {
    const dz = this.dom.stepDropzone;
    const input = this.dom.stepFileInput;

    dz.addEventListener('click', () => input.click());
    dz.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        input.click();
      }
    });

    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) this._readLocalStepFile(file);
    });

    input.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this._readLocalStepFile(file);
    });

    this.dom.btnViewStep3d.addEventListener('click', () => {
      if (this.loadedStepData && this.loadedStepData.sampledPoints.length > 0) {
        this.viewer3d.setCustomStep(this.loadedStepData);
        this.dom.btn3dMode.hidden = false;
        this.dom.hud3dModel.textContent = `STEP 3D • ${this.loadedStepData.fileName}`;
      }
      this._setTab('3d');
    });
  }

  async _fetchAndParseStep(url, fileName) {
    this.dom.stepInspectorStatus.textContent = `Lendo ${fileName} diretamente do repositório...`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = parseStepText(text, fileName, text.length);
      this.loadedStepData = parsed;
      this._renderParsedInspector(parsed);
    } catch (err) {
      this.dom.stepInspectorStatus.textContent =
        `Modo offline (file://): arraste o arquivo ${fileName} acima para ler os vértices diretamente, ou abra via GitHub Pages. (${err.message})`;
    }
  }

  _readLocalStepFile(file) {
    this.dom.stepInspectorStatus.textContent = `Analisando ${file.name}...`;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const parsed = parseStepText(text, file.name, file.size);
        this.loadedStepData = parsed;
        this._renderParsedInspector(parsed);
      } catch (err) {
        this.dom.stepInspectorStatus.textContent = `Erro ao ler STEP: ${err.message}`;
      }
    };
    reader.readAsText(file);
  }

  _renderDefaultInspector() {
    const rows = [
      ['Arquivo STEP', 'Festo_DSBC-32-100-PPVA-N3.step'],
      ['Norma / Padrão', 'ISO 15552 • ISO-10303-21 (AP214)'],
      ['Kernel CAD', 'Open CASCADE STEP processor 7.9'],
      ['Êmbolo × Curso', 'Ø32 mm × 100 mm (Haste Ø12 mm, M10×1,25)'],
      ['Amortecimento / Sensor', 'PPV (Pneumático ajustável) • A (Magnético)'],
      ['Conexões', 'G1/8 • Pressão 0,6 – 12 bar'],
    ];
    this.dom.stepSpecsBody.innerHTML = rows
      .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`)
      .join('');

    this._renderPartsList(FESTO_PARTS_META.map((p) => p.id), true);
  }

  _renderParsedInspector(parsed) {
    this.dom.stepInspectorStatus.innerHTML = `Arquivo <strong>${parsed.fileName}</strong> analisado com sucesso (${parsed.stats.solids} sólidos B-Rep, ${parsed.stats.faces} faces, ${parsed.stats.cartesianPoints} vértices 3D).`;

    const rows = [
      ['Montagem Raiz', parsed.rootAssembly],
      ['Schema STEP', parsed.schema],
      ['Kernel CAD', parsed.cadKernel || '—'],
      ['Dimensões (Bounding Box)', `${parsed.bbox.sizeX} × ${parsed.bbox.sizeY} × ${parsed.bbox.sizeZ} mm`],
      ['Sólidos / Faces B-Rep', `${parsed.stats.solids} sólidos • ${parsed.stats.faces} faces`],
      ['Vértices 3D extraídos', `${parsed.stats.cartesianPoints} pontos (${parsed.sampledPoints.length} em cena)`],
    ];
    this.dom.stepSpecsBody.innerHTML = rows
      .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`)
      .join('');

    const isFesto = /Festo_DSBC/i.test(parsed.fileName);
    this._renderPartsList(parsed.parts.length ? parsed.parts : parsed.allProducts, isFesto);
  }

  _renderPartsList(partNames, linkToFesto3D) {
    this.dom.stepPartsList.innerHTML = partNames
      .map((name) => {
        const meta = FESTO_PARTS_META.find((m) => m.id === name);
        const swatch = meta ? meta.color : '#0086cb';
        return `
          <li class="part-row" data-part-id="${name}" title="${meta ? meta.desc : name}">
            <span class="part-swatch" style="background:${swatch}"></span>
            <span>${name}</span>
          </li>`;
      })
      .join('');

    this.dom.stepPartsList.querySelectorAll('.part-row').forEach((row) => {
      row.addEventListener('click', () => {
        const pid = row.getAttribute('data-part-id');
        if (!linkToFesto3D) return;
        const already = this.viewer3d.selectedPart === pid;
        this.viewer3d.selectedPart = already ? null : pid;
        this.viewer3d.setCustomStep(null);
        this.dom.btn3dMode.hidden = true;
        this.dom.stepPartsList
          .querySelectorAll('.part-row')
          .forEach((r) => r.classList.toggle('selected', r.getAttribute('data-part-id') === this.viewer3d.selectedPart));
        this._setTab('split');
      });
    });
  }

  _updateTelemetryUI() {
    const cA = this.engine.cylA;
    this.dom.metPos.textContent = `${cA.pos.toFixed(1)} mm`;
    this.dom.metVel.textContent = `${Math.round(cA.vel)} mm/s`;
    this.dom.metForce.textContent = `${Math.round(this.engine.getMaxAdvanceForce())} / ${Math.round(this.engine.getMaxReturnForce())} N`;
    this.dom.metFlow.textContent = `${this.engine.flowRateNlMin.toFixed(1)} NL/min`;
    this.dom.badgeCycles.textContent = `${this.engine.cycleCount} ${this.engine.cycleCount === 1 ? 'ciclo' : 'ciclos'}`;

    if (cA.stalled) {
      this.dom.badgeCushion.textContent = 'SOBRECARGA';
      this.dom.badgeCushion.style.color = '#dc2626';
    } else if (cA.inCushion) {
      this.dom.badgeCushion.textContent = 'PPV ATIVO';
      this.dom.badgeCushion.style.color = '#d97706';
    } else {
      this.dom.badgeCushion.textContent = 'Normal';
      this.dom.badgeCushion.style.color = '';
    }

    this.dom.chipS1.classList.toggle('on', cA.s1);
    this.dom.chipS2.classList.toggle('on', cA.s2);
    this.dom.chipY1.classList.toggle('solenoid-on', this.engine.electric.y1 || cA.valveState === 1);
    this.dom.chipY2.classList.toggle('solenoid-on', this.engine.electric.y2 || (!this.engine.getCircuit().electric && cA.valveState === 0));

    this.dom.seqStatusText.textContent = this.engine.seqLabel;
    const stopped = this.engine.estop || this.engine.supplyPressure < 0.2;
    this.dom.sysStatusPill.textContent = this.engine.estop
      ? 'E-STOP'
      : stopped
        ? 'SEM AR'
        : 'PRESSURIZADO';
    this.dom.sysStatusPill.classList.toggle('stopped', stopped);

    this.dom.hud3dChambers.textContent = `PA: ${cA.pA.toFixed(1)} bar | PB: ${cA.pB.toFixed(1)} bar`;

    // Telemetria da coluna direita na Tela Cheia
    this.dom.fsMetPos.textContent = `${cA.pos.toFixed(1)} mm`;
    this.dom.fsMetForce.textContent = `${Math.round(this.engine.getMaxAdvanceForce())} N`;
    this.dom.fsChipS1.classList.toggle('on', cA.s1);
    this.dom.fsChipS2.classList.toggle('on', cA.s2);
  }

  _loop(ts) {
    const dt = (ts - this._lastTs) / 1000;
    this._lastTs = ts;

    this.engine.step(dt);
    this._updateTelemetryUI();

    if (this.activeTab !== 'step') {
      if (this.activeTab !== '3d') {
        this.schematic.render(dt);
      }
      if (this.activeTab !== 'schematic') {
        this.viewer3d.render(dt);
      }
    }

    requestAnimationFrame((nextTs) => this._loop(nextTs));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new SimulatorApp();
});
