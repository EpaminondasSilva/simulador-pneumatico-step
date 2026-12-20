/**
 * Controlador Principal — Simulador Pneumático ISO 1219 + CAD 3D STEP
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
      this.engine
    );
    this.viewer3d = new Viewer3D(document.getElementById('canvas-3d'), this.engine);

    this.catalog = DEFAULT_CATALOG;
    this.loadedStepData = null;
    this.activeTab = 'split';

    this._cacheDom();
    this._populatePresets();
    this._bindControls();
    this._bindKeyboard();
    this._bindStepLibrary();
    this._loadCatalog();
    this._renderDefaultInspector();
    this._syncCircuitUI();

    this._lastTs = performance.now();
    requestAnimationFrame((ts) => this._loop(ts));
  }

  _cacheDom() {
    this.dom = {
      presetSelect: document.getElementById('preset-select'),
      btnMode16x9: document.getElementById('btn-mode-16x9'),
      btnPause: document.getElementById('btn-pause'),
      btnReset: document.getElementById('btn-reset'),
      btnFullscreen: document.getElementById('btn-fullscreen'),
      btnEstop: document.getElementById('btn-estop'),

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

      // Barra de Acesso Rápido 16:9 e Sliders Flutuantes
      quickDock: document.getElementById('quick-dock-16x9'),
      qdB1: document.getElementById('qd-b1'),
      qdB2: document.getElementById('qd-b2'),
      qdBimanual: document.getElementById('qd-bimanual'),
      qdCycle: document.getElementById('qd-cycle'),
      qdValPressure: document.getElementById('qd-val-pressure'),
      qdPopValPressure: document.getElementById('qd-pop-val-pressure'),
      qdSliderPressure: document.getElementById('qd-slider-pressure'),
      qdValLoad: document.getElementById('qd-val-load'),
      qdPopValLoad: document.getElementById('qd-pop-val-load'),
      qdSliderLoad: document.getElementById('qd-slider-load'),
      qdLoadNote: document.getElementById('qd-load-note'),
      qdValFlow: document.getElementById('qd-val-flow'),
      qdPopValFlowAdv: document.getElementById('qd-pop-val-flow-adv'),
      qdPopValFlowRet: document.getElementById('qd-pop-val-flow-ret'),
      qdSliderFlowAdv: document.getElementById('qd-slider-flow-adv'),
      qdSliderFlowRet: document.getElementById('qd-slider-flow-ret'),
      qdTogglePpv: document.getElementById('qd-toggle-ppv'),
      qdValExplode: document.getElementById('qd-val-explode'),
      qdPopValExplode: document.getElementById('qd-pop-val-explode'),
      qdSliderExplode: document.getElementById('qd-slider-explode'),
      qdBtnCutaway: document.getElementById('qd-btn-cutaway'),
      qdBtnAutorotate: document.getElementById('qd-btn-autorotate'),
      qdPos: document.getElementById('qd-pos'),
      qdS1: document.getElementById('qd-s1'),
      qdS2: document.getElementById('qd-s2'),
      qdForce: document.getElementById('qd-force'),
    };
    this.showChart = true;
    this.is16x9 = false;
  }

  _populatePresets() {
    this.dom.presetSelect.innerHTML = CIRCUITS.map(
      (c) => `<option value="${c.id}">${c.name}</option>`
    ).join('');
    this.dom.presetSelect.value = this.engine.circuitId;
  }

  _syncCircuitUI() {
    const circuit = this.engine.getCircuit();
    this.dom.circuitDesc.textContent = circuit.description;

    // Botão bimanual aparece apenas no circuito 5
    const isBimanual = circuit.id === 'two_hand_safety';
    this.dom.btnBimanual.hidden = !isBimanual;
    this.dom.qdBimanual.hidden = !isBimanual;

    // Texto contextual do botão de ciclo
    if (circuit.id === 'auto_cycle' || circuit.id === 'sequence_abba') {
      this.dom.btnCycle.hidden = false;
      this.dom.qdCycle.hidden = false;
      this.dom.cycleBtnLabel.textContent = this.engine.inputs.cycleOn
        ? 'Parar Ciclo Contínuo'
        : 'Iniciar Ciclo Contínuo';
      this.dom.btnCycle.classList.toggle('running', this.engine.inputs.cycleOn);
      this.dom.qdCycle.textContent = this.engine.inputs.cycleOn ? 'Parar Ciclo' : 'Ciclo Auto';
      this.dom.qdCycle.classList.toggle('running', this.engine.inputs.cycleOn);
    } else {
      this.dom.btnCycle.hidden = true;
      this.dom.qdCycle.hidden = true;
    }

    // Rótulo contextual de B1 e B2
    if (circuit.id === 'sequence_abba') {
      this.dom.btnB1.firstElementChild.textContent = 'B1 — 1 Ciclo (A+B+B-A-)';
      this.dom.btnB2.firstElementChild.textContent = 'B2 — Resetar Sequência';
      this.dom.qdB1.textContent = 'B1 1 Ciclo';
      this.dom.qdB2.textContent = 'B2 Reset';
    } else if (circuit.id === 'electropneumatic') {
      this.dom.btnB1.firstElementChild.textContent = 'B1 — Liga 24V (K1/Y1)';
      this.dom.btnB2.firstElementChild.textContent = 'B2 — Desliga / Retorno';
      this.dom.qdB1.textContent = 'B1 Liga 24V';
      this.dom.qdB2.textContent = 'B2 Desliga';
    } else {
      this.dom.btnB1.firstElementChild.textContent = 'B1 — Avançar';
      this.dom.btnB2.firstElementChild.textContent = 'B2 — Recuar';
      this.dom.qdB1.textContent = 'B1 Avançar';
      this.dom.qdB2.textContent = 'B2 Recuar';
    }
  }

  _closePopovers() {
    this.dom.quickDock.querySelectorAll('.qd-popover').forEach((pop) => {
      pop.hidden = true;
    });
    this.dom.quickDock.querySelectorAll('.qd-trigger').forEach((btn) => {
      btn.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    });
  }

  _toggle16x9(forceState) {
    this.is16x9 = typeof forceState === 'boolean' ? forceState : !this.is16x9;
    document.body.classList.toggle('layout-16x9', this.is16x9);
    this.dom.btnMode16x9.classList.toggle('active', this.is16x9);
    this.dom.btnMode16x9.textContent = this.is16x9 ? 'Tela 16:9 ✓' : 'Tela 16:9';
    if (!this.is16x9) {
      this._closePopovers();
    }
  }

  _setPressure(val) {
    const p = Math.max(0, Math.min(10, Number(val)));
    this.engine.supplyPressure = p;
    const text = `${p.toFixed(1)} bar`;
    this.dom.sliderPressure.value = String(p);
    this.dom.valPressure.textContent = text;
    this.dom.qdSliderPressure.value = String(p);
    this.dom.qdValPressure.textContent = text;
    this.dom.qdPopValPressure.textContent = text;
  }

  _setLoad(val) {
    const load = Math.max(0, Math.min(500, parseInt(val, 10) || 0));
    this.engine.loadN = load;
    const text = `${load} N`;
    this.dom.sliderLoad.value = String(load);
    this.dom.valLoad.textContent = text;
    this.dom.qdSliderLoad.value = String(load);
    this.dom.qdValLoad.textContent = text;
    this.dom.qdPopValLoad.textContent = text;
  }

  _setFlowAdv(val) {
    const v = Math.max(10, Math.min(100, parseInt(val, 10) || 70));
    this.engine.flowAdv = v;
    this.dom.sliderFlowAdv.value = String(v);
    this.dom.valFlowAdv.textContent = `${v}%`;
    this.dom.qdSliderFlowAdv.value = String(v);
    this.dom.qdPopValFlowAdv.textContent = `${v}%`;
    this.dom.qdValFlow.textContent = `${this.engine.flowAdv}/${this.engine.flowRet}%`;
  }

  _setFlowRet(val) {
    const v = Math.max(10, Math.min(100, parseInt(val, 10) || 70));
    this.engine.flowRet = v;
    this.dom.sliderFlowRet.value = String(v);
    this.dom.valFlowRet.textContent = `${v}%`;
    this.dom.qdSliderFlowRet.value = String(v);
    this.dom.qdPopValFlowRet.textContent = `${v}%`;
    this.dom.qdValFlow.textContent = `${this.engine.flowAdv}/${this.engine.flowRet}%`;
  }

  _setPpv(enabled) {
    this.engine.ppvEnabled = Boolean(enabled);
    this.dom.togglePpv.checked = this.engine.ppvEnabled;
    this.dom.qdTogglePpv.checked = this.engine.ppvEnabled;
  }

  _setExplode(pct) {
    const v = Math.max(0, Math.min(100, parseInt(pct, 10) || 0));
    this.viewer3d.explode = v / 100;
    this.dom.sliderExplode.value = String(v);
    this.dom.qdSliderExplode.value = String(v);
    this.dom.qdValExplode.textContent = `${v}%`;
    this.dom.qdPopValExplode.textContent = `${v}%`;
  }

  _setCutaway(active) {
    this.viewer3d.cutaway = Boolean(active);
    this.dom.btnCutaway.classList.toggle('active', this.viewer3d.cutaway);
    this.dom.qdBtnCutaway.classList.toggle('active', this.viewer3d.cutaway);
  }

  _setAutorotate(active) {
    this.viewer3d.autoRotate = Boolean(active);
    this.dom.btnAutorotate.classList.toggle('active', this.viewer3d.autoRotate);
    this.dom.qdBtnAutorotate.classList.toggle('active', this.viewer3d.autoRotate);
  }

  _bindControls() {
    this.dom.presetSelect.addEventListener('change', (e) => {
      this.engine.setCircuit(e.target.value);
      this._syncCircuitUI();
    });

    this.dom.btnMode16x9.addEventListener('click', () => {
      this._toggle16x9();
    });

    this.dom.btnToggleChart.addEventListener('click', () => {
      this.showChart = !this.showChart;
      this.dom.btnToggleChart.classList.toggle('active', this.showChart);
      if (this.activeTab !== 'step') {
        this.dom.cardChart.hidden = !this.showChart;
      }
    });

    // Botões de pulso / retenção B1, B2 e Bimanual (painel principal + barra 16:9)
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

    const toggleCycle = () => {
      if (this.engine.estop) return;
      this.engine.inputs.cycleOn = !this.engine.inputs.cycleOn;
      this._syncCircuitUI();
    };
    this.dom.btnCycle.addEventListener('click', toggleCycle);
    this.dom.qdCycle.addEventListener('click', toggleCycle);

    this.dom.btnPause.addEventListener('click', () => {
      this.engine.paused = !this.engine.paused;
      this.dom.btnPause.textContent = this.engine.paused ? 'Retomar' : 'Pausar';
      this.dom.btnPause.classList.toggle('btn-primary', this.engine.paused);
    });

    this.dom.btnReset.addEventListener('click', () => {
      this.engine.reset();
      this.dom.btnEstop.classList.remove('active');
      this.dom.btnEstop.textContent = 'E-STOP';
      this._syncCircuitUI();
    });

    this.dom.btnEstop.addEventListener('click', () => {
      const next = !this.engine.estop;
      this.engine.triggerEstop(next);
      this.dom.btnEstop.classList.toggle('active', next);
      this.dom.btnEstop.textContent = next ? 'DESTRAVAR E-STOP' : 'E-STOP';
      this._syncCircuitUI();
    });

    this.dom.btnFullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    });

    // Sliders físicos (sincronizados entre painel lateral e popovers 16:9)
    this.dom.sliderPressure.addEventListener('input', (e) => this._setPressure(e.target.value));
    this.dom.qdSliderPressure.addEventListener('input', (e) => this._setPressure(e.target.value));

    this.dom.quickDock.querySelectorAll('[data-set-pressure]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._setPressure(btn.getAttribute('data-set-pressure'));
      });
    });

    this.dom.sliderLoad.addEventListener('input', (e) => this._setLoad(e.target.value));
    this.dom.qdSliderLoad.addEventListener('input', (e) => this._setLoad(e.target.value));

    this.dom.sliderFlowAdv.addEventListener('input', (e) => this._setFlowAdv(e.target.value));
    this.dom.qdSliderFlowAdv.addEventListener('input', (e) => this._setFlowAdv(e.target.value));

    this.dom.sliderFlowRet.addEventListener('input', (e) => this._setFlowRet(e.target.value));
    this.dom.qdSliderFlowRet.addEventListener('input', (e) => this._setFlowRet(e.target.value));

    this.dom.togglePpv.addEventListener('change', (e) => this._setPpv(e.target.checked));
    this.dom.qdTogglePpv.addEventListener('change', (e) => this._setPpv(e.target.checked));

    // Popovers dos botões de acesso rápido 16:9
    this.dom.quickDock.querySelectorAll('.qd-trigger').forEach((trigger) => {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const popId = trigger.getAttribute('data-popover');
        const pop = document.getElementById(popId);
        if (!pop) return;
        const willOpen = pop.hidden;
        this._closePopovers();
        if (willOpen) {
          pop.hidden = false;
          trigger.classList.add('open');
          trigger.setAttribute('aria-expanded', 'true');
        }
      });
    });

    this.dom.quickDock.querySelectorAll('.qd-popover').forEach((pop) => {
      pop.addEventListener('click', (e) => e.stopPropagation());
    });

    document.addEventListener('click', () => this._closePopovers());

    // Abas de visualização
    Object.entries(this.dom.tabs).forEach(([tabKey, btn]) => {
      btn.addEventListener('click', () => this._setTab(tabKey));
    });

    // Controles do Visualizador 3D (sincronizados)
    this.dom.btnCutaway.addEventListener('click', () => this._setCutaway(!this.viewer3d.cutaway));
    this.dom.qdBtnCutaway.addEventListener('click', () => this._setCutaway(!this.viewer3d.cutaway));

    this.dom.btnAutorotate.addEventListener('click', () => this._setAutorotate(!this.viewer3d.autoRotate));
    this.dom.qdBtnAutorotate.addEventListener('click', () => this._setAutorotate(!this.viewer3d.autoRotate));

    this.dom.btnResetCam.addEventListener('click', () => {
      this.viewer3d.resetCamera();
    });

    this.dom.sliderExplode.addEventListener('input', (e) => this._setExplode(e.target.value));
    this.dom.qdSliderExplode.addEventListener('input', (e) => this._setExplode(e.target.value));

    this.dom.btn3dMode.addEventListener('click', () => {
      this.viewer3d.setCustomStep(null);
      this.dom.btn3dMode.hidden = true;
      this.dom.hud3dModel.textContent = 'CAD 3D • 11 peças reais (.STEP)';
    });

    this.dom.btnClearChart.addEventListener('click', () => {
      this.engine.history = [];
    });
  }

  _setTab(tabKey) {
    this.activeTab = tabKey;
    Object.entries(this.dom.tabs).forEach(([key, btn]) => {
      const isAct = key === tabKey;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });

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
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this._closePopovers();
        return;
      }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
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
      } else if (e.key.toLowerCase() === 'e') {
        this.dom.btnEstop.click();
      } else if (e.key.toLowerCase() === 'w') {
        this._toggle16x9();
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

    // Telemetria compacta da barra 16:9
    const maxAdv = Math.round(this.engine.getMaxAdvanceForce());
    this.dom.qdPos.textContent = `${cA.pos.toFixed(1)} mm`;
    this.dom.qdS1.classList.toggle('on', cA.s1);
    this.dom.qdS2.classList.toggle('on', cA.s2);
    this.dom.qdForce.textContent = `${maxAdv} N`;
    this.dom.qdLoadNote.textContent =
      this.engine.loadN > maxAdv
        ? `Sobrecarga! Força máx.: ${maxAdv} N`
        : `Força máx. avanço: ${maxAdv} N`;
    this.dom.qdLoadNote.style.color = this.engine.loadN > maxAdv ? '#dc2626' : '';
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
