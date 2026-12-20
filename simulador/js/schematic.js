/**
 * Renderizador Interativo de Diagrama Pneumático (ISO 1219-1)
 * + Circuito de Comando Elétrico 24 VDC (IEC 60617)
 * + Gráfico Trajeto-Passo (Canvas) em tempo real.
 *
 * - Cores adaptativas por tema (Claro, Escuro, Escuro PRO e Paleta Rosa)
 * - Válvulas tocáveis (FRL, V1, V2, 1V1, 2V1 e 1A) que abrem barra de slider
 *   dedicada sem sobrepor o circuito.
 */

export class SchematicRenderer {
  constructor(containerEl, chartCanvas, engine, onValveTouch = null) {
    this.container = containerEl;
    this.chartCanvas = chartCanvas;
    this.engine = engine;
    this.onValveTouch = onValveTouch;
    this.phase = 0;

    this._bindInteractions();
  }

  _getTheme() {
    const cs = getComputedStyle(document.body);
    const get = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
    return {
      airOn: get('--svg-air-on', '#0284c7'),
      airFlow: get('--svg-air-flow', '#7dd3fc'),
      airOff: get('--svg-air-off', '#94a3b8'),
      ink: get('--svg-ink', '#0f1c2e'),
      muted: get('--svg-muted', '#475569'),
      card: get('--svg-card', '#ffffff'),
      valveActive: get('--svg-valve-active', '#e0f2fe'),
      sensorOn: get('--svg-sensor-on', '#16a34a'),
      sensorBg: get('--svg-sensor-bg', '#dcfce7'),
      solenoidOn: get('--svg-solenoid-on', '#ea580c'),
      solenoidBg: get('--svg-solenoid-bg', '#ffedd5'),
      barrelCap: get('--svg-barrel-cap', '#cbd5e1'),
      chartGrid: get('--svg-chart-grid', '#e2e8f0'),
      chartLineA: get('--svg-chart-line-a', '#0086cb'),
      chartLineB: get('--svg-chart-line-b', '#ea580c'),
    };
  }

  _bindInteractions() {
    this.container.addEventListener('pointerdown', (ev) => {
      const actionEl = ev.target.closest('[data-action]');
      if (actionEl) {
        const action = actionEl.getAttribute('data-action');
        if (action === 'b1') {
          this.engine.inputs.b1 = true;
          return;
        }
        if (action === 'b2') {
          this.engine.inputs.b2 = true;
          return;
        }
        if (action === 'estop') {
          this.engine.triggerEstop(!this.engine.estop);
          return;
        }
      }

      const valveEl = ev.target.closest('[data-valve-control]');
      if (valveEl && typeof this.onValveTouch === 'function') {
        ev.stopPropagation();
        const valveId = valveEl.getAttribute('data-valve-control');
        this.onValveTouch(valveId);
      }
    });

    const releaseAll = () => {
      this.engine.inputs.b1 = false;
      this.engine.inputs.b2 = false;
    };
    window.addEventListener('pointerup', releaseAll);
    window.addEventListener('pointercancel', releaseAll);
  }

  render(dt) {
    this.phase = (this.phase + dt * 36) % 24;
    const circuit = this.engine.getCircuit();
    const t = this._getTheme();

    if (circuit.dualCylinder) {
      this.container.innerHTML = this._buildDualSvg(t);
    } else if (circuit.electric) {
      this.container.innerHTML = this._buildElectropneumaticSvg(t);
    } else {
      this.container.innerHTML = this._buildSingleSvg(circuit, t);
    }

    this._renderChart(t);
  }

  _lineStyle(pressurized, t) {
    if (pressurized) {
      return `stroke="${t.airOn}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    }
    return `stroke="${t.airOff}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  }

  _wireStyle(energized, t) {
    if (energized) {
      return `stroke="${t.solenoidOn}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    }
    return `stroke="${t.muted}" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  }

  _flowOverlay(d, pressurized, t, reverse = false) {
    if (!pressurized) return '';
    const offset = reverse ? this.phase : -this.phase;
    return `<path d="${d}" stroke="${t.airFlow}" stroke-width="2" fill="none" stroke-dasharray="5 7" stroke-dashoffset="${offset.toFixed(1)}" stroke-linecap="round" opacity="0.9"/>`;
  }

  _drawCylinder(x, y, cyl, label, s1Label, s2Label, t) {
    const barrelW = 210;
    const barrelH = 54;
    const strokePx = 128;
    const pistonX = x + 16 + (cyl.pos / 100) * strokePx;
    const rodEndX = pistonX + 12 + (barrelW - 16) + 22;

    const pARatio = Math.min(1, cyl.pA / Math.max(1, this.engine.supplyPressure));
    const pBRatio = Math.min(1, cyl.pB / Math.max(1, this.engine.supplyPressure));

    const chamberAOp = (0.14 + 0.45 * pARatio).toFixed(2);
    const chamberBOp = (0.14 + 0.45 * pBRatio).toFixed(2);

    const s1Color = cyl.s1 ? t.sensorOn : t.airOff;
    const s2Color = cyl.s2 ? t.sensorOn : t.airOff;

    return `
      <g class="cylinder-unit svg-valve-touch" data-valve-control="cyl">
        <title>Cilindro ${label} — toque para regular Carga Axial e Amortecimento PPV</title>
        <text x="${x}" y="${y - 24}" font-size="11.5" font-weight="700" fill="${t.ink}">${label} — DSBC-32-100</text>
        <text x="${x + barrelW}" y="${y - 24}" font-size="11" font-family="JetBrains Mono, monospace" font-weight="600" text-anchor="end" fill="${t.airOn}">${cyl.pos.toFixed(1)} mm</text>

        <g transform="translate(${x + 22}, ${y - 16})">
          <rect x="-14" y="0" width="28" height="12" rx="3" fill="${cyl.s1 ? t.sensorBg : t.card}" stroke="${s1Color}" stroke-width="1.4"/>
          <circle cx="-6" cy="6" r="2.8" fill="${s1Color}"/>
          <text x="5" y="9" font-size="8.5" font-weight="700" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.ink}">${s1Label}</text>
        </g>
        <g transform="translate(${x + 150}, ${y - 16})">
          <rect x="-14" y="0" width="28" height="12" rx="3" fill="${cyl.s2 ? t.sensorBg : t.card}" stroke="${s2Color}" stroke-width="1.4"/>
          <circle cx="-6" cy="6" r="2.8" fill="${s2Color}"/>
          <text x="5" y="9" font-size="8.5" font-weight="700" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.ink}">${s2Label}</text>
        </g>

        <rect x="${x + 4}" y="${y + 4}" width="${Math.max(0, pistonX - (x + 4))}" height="${barrelH - 8}" fill="${t.airOn}" opacity="${pARatio > 0.05 ? chamberAOp : 0}"/>
        <rect x="${pistonX + 12}" y="${y + 4}" width="${Math.max(0, (x + barrelW - 4) - (pistonX + 12))}" height="${barrelH - 8}" fill="${t.airOn}" opacity="${pBRatio > 0.05 ? chamberBOp : 0}"/>

        <rect class="valve-hit-ring" x="${x}" y="${y}" width="${barrelW}" height="${barrelH}" rx="4" fill="transparent" stroke="${t.ink}" stroke-width="2.4"/>
        <rect x="${x}" y="${y}" width="8" height="${barrelH}" fill="${t.barrelCap}" stroke="${t.ink}" stroke-width="1.5"/>
        <rect x="${x + barrelW - 10}" y="${y}" width="10" height="${barrelH}" fill="${t.barrelCap}" stroke="${t.ink}" stroke-width="1.5"/>

        <rect x="${x + barrelW - 10}" y="${y + barrelH / 2 - 9}" width="14" height="18" fill="${t.card}" stroke="${t.ink}" stroke-width="1.4"/>
        <rect x="${pistonX + 10}" y="${y + barrelH / 2 - 5}" width="${Math.max(20, rodEndX - (pistonX + 10))}" height="10" fill="${t.barrelCap}" stroke="${t.ink}" stroke-width="1.6"/>
        <rect x="${rodEndX - 10}" y="${y + barrelH / 2 - 8}" width="10" height="16" rx="1.5" fill="${t.muted}" stroke="${t.ink}" stroke-width="1.4"/>

        <rect x="${pistonX}" y="${y + 3}" width="12" height="${barrelH - 6}" rx="1.5" fill="#1e293b" stroke="${t.ink}" stroke-width="1.6"/>
        <rect x="${pistonX + 4}" y="${y + 5}" width="4" height="${barrelH - 10}" fill="${t.airOn}"/>
        ${this.engine.ppvEnabled ? `
          <rect x="${pistonX - 5}" y="${y + barrelH / 2 - 7}" width="5" height="14" fill="${cyl.inCushion ? '#f59e0b' : t.muted}"/>
          <rect x="${pistonX + 12}" y="${y + barrelH / 2 - 7}" width="5" height="14" fill="${cyl.inCushion ? '#f59e0b' : t.muted}"/>
        ` : ''}

        <circle cx="${x + 18}" cy="${y + barrelH}" r="3.5" fill="${t.card}" stroke="${t.ink}" stroke-width="1.6"/>
        <circle cx="${x + barrelW - 22}" cy="${y + barrelH}" r="3.5" fill="${t.card}" stroke="${t.ink}" stroke-width="1.6"/>

        <text x="${x + 18}" y="${y + barrelH + 15}" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${cyl.pA > 0.3 ? t.airOn : t.muted}">${cyl.pA.toFixed(1)} bar</text>
        <text x="${x + barrelW - 22}" y="${y + barrelH + 15}" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${cyl.pB > 0.3 ? t.airOn : t.muted}">${cyl.pB.toFixed(1)} bar</text>
      </g>
    `;
  }

  _drawValve52(x, y, cyl, leftActuator, rightActuator, label, valveControlId, t) {
    const boxW = 48;
    const boxH = 44;
    const active = cyl.valveState === 1;
    const fillLeft = active ? t.valveActive : t.card;
    const fillRight = !active ? t.valveActive : t.card;

    return `
      <g class="svg-valve-touch" data-valve-control="${valveControlId}">
        <title>Válvula 5/2 vias (${label}) — toque para abrir regulagem</title>
        ${leftActuator}

        <rect class="hover-target valve-hit-ring" x="${x}" y="${y}" width="${boxW}" height="${boxH}" fill="${fillLeft}" stroke="${t.ink}" stroke-width="2"/>
        <rect class="hover-target valve-hit-ring" x="${x + boxW}" y="${y}" width="${boxW}" height="${boxH}" fill="${fillRight}" stroke="${t.ink}" stroke-width="2"/>

        <line x1="${x + 24}" y1="${y + boxH - 4}" x2="${x + 12}" y2="${y + 6}" stroke="${active ? t.airOn : t.ink}" stroke-width="1.8" marker-end="url(#arrow-sm)"/>
        <line x1="${x + 36}" y1="${y + 6}" x2="${x + 36}" y2="${y + boxH - 6}" stroke="${t.muted}" stroke-width="1.6" marker-end="url(#arrow-sm)"/>
        <line x1="${x + 10}" y1="${y + boxH - 9}" x2="${x + 16}" y2="${y + boxH - 9}" stroke="${t.ink}" stroke-width="2"/>
        <line x1="${x + 13}" y1="${y + boxH - 9}" x2="${x + 13}" y2="${y + boxH}" stroke="${t.ink}" stroke-width="1.6"/>

        <line x1="${x + boxW + 24}" y1="${y + boxH - 4}" x2="${x + boxW + 36}" y2="${y + 6}" stroke="${!active ? t.airOn : t.ink}" stroke-width="1.8" marker-end="url(#arrow-sm)"/>
        <line x1="${x + boxW + 12}" y1="${y + 6}" x2="${x + boxW + 12}" y2="${y + boxH - 6}" stroke="${t.muted}" stroke-width="1.6" marker-end="url(#arrow-sm)"/>
        <line x1="${x + boxW + 32}" y1="${y + boxH - 9}" x2="${x + boxW + 38}" y2="${y + boxH - 9}" stroke="${t.ink}" stroke-width="2"/>
        <line x1="${x + boxW + 35}" y1="${y + boxH - 9}" x2="${x + boxW + 35}" y2="${y + boxH}" stroke="${t.ink}" stroke-width="1.6"/>

        ${rightActuator}

        <text x="${x + boxW + 8}" y="${y - 5}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.muted}">4</text>
        <text x="${x + boxW + 36}" y="${y - 5}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.muted}">2</text>
        <text x="${x + boxW + 8}" y="${y + boxH + 14}" font-size="10" font-family="JetBrains Mono, monospace" fill="${t.muted}">5</text>
        <text x="${x + boxW + 22}" y="${y + boxH + 14}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.ink}">1</text>
        <text x="${x + boxW + 36}" y="${y + boxH + 14}" font-size="10" font-family="JetBrains Mono, monospace" fill="${t.muted}">3</text>

        <polygon points="${x + boxW + 12},${y + boxH + 2} ${x + boxW + 7},${y + boxH + 10} ${x + boxW + 17},${y + boxH + 10}" fill="none" stroke="${t.muted}" stroke-width="1.2"/>
        <polygon points="${x + boxW + 36},${y + boxH + 2} ${x + boxW + 31},${y + boxH + 10} ${x + boxW + 41},${y + boxH + 10}" fill="none" stroke="${t.muted}" stroke-width="1.2"/>

        <text x="${x + boxW}" y="${y + boxH + 28}" font-size="11" font-weight="700" text-anchor="middle" fill="${t.ink}">${label}</text>
      </g>
    `;
  }

  _drawFRL(x, y, t) {
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const angle = -130 + (this.engine.supplyPressure / 10) * 260;
    const rad = (angle * Math.PI) / 180;
    const nx = x + 64 + Math.sin(rad) * 10;
    const ny = y - 16 - Math.cos(rad) * 10;

    return `
      <g class="svg-valve-touch" data-valve-control="frl">
        <title>Unidade FRL — toque para regular a Pressão (bar)</title>
        <circle cx="${x}" cy="${y + 20}" r="11" fill="${supplyOn ? t.valveActive : '#fee2e2'}" stroke="${supplyOn ? t.airOn : '#dc2626'}" stroke-width="2"/>
        <polygon points="${x - 5},${y + 23} ${x + 5},${y + 23} ${x},${y + 13}" fill="${supplyOn ? t.airOn : '#dc2626'}"/>
        <line x1="${x + 11}" y1="${y + 20}" x2="${x + 28}" y2="${y + 20}" ${this._lineStyle(supplyOn, t)}/>

        <rect class="valve-hit-ring" x="${x + 28}" y="${y + 2}" width="72" height="36" rx="4" fill="${t.card}" stroke="${t.ink}" stroke-width="2"/>
        <line x1="${x + 52}" y1="${y + 2}" x2="${x + 52}" y2="${y + 38}" stroke="${t.ink}" stroke-width="1.3" stroke-dasharray="3 2"/>
        <line x1="${x + 76}" y1="${y + 2}" x2="${x + 76}" y2="${y + 38}" stroke="${t.ink}" stroke-width="1.3"/>
        <text x="${x + 40}" y="${y + 24}" font-size="10" font-weight="700" text-anchor="middle" fill="${t.muted}">F</text>
        <text x="${x + 64}" y="${y + 24}" font-size="10" font-weight="700" text-anchor="middle" fill="${t.ink}">R</text>
        <text x="${x + 88}" y="${y + 24}" font-size="10" font-weight="700" text-anchor="middle" fill="${t.muted}">L</text>

        <line x1="${x + 64}" y1="${y + 2}" x2="${x + 64}" y2="${y - 4}" stroke="${t.ink}" stroke-width="1.6"/>
        <circle cx="${x + 64}" cy="${y - 16}" r="13" fill="${t.card}" stroke="${t.ink}" stroke-width="1.8"/>
        <line x1="${x + 64}" y1="${y - 16}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${supplyOn ? '#ef4444' : t.muted}" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="${x + 64}" cy="${y - 16}" r="2" fill="${t.ink}"/>

        <text x="${x + 64}" y="${y + 52}" font-size="10.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${supplyOn ? t.airOn : '#ef4444'}">
          ${this.engine.estop ? 'E-STOP (0 bar)' : `FRL ${this.engine.supplyPressure.toFixed(1)} bar ✎`}
        </text>
      </g>
    `;
  }

  _drawThrottleValve(x, y, pct, label, controlId, t) {
    return `
      <g class="svg-valve-touch" data-valve-control="${controlId}">
        <title>Válvula Reguladora de Fluxo ${label} (${pct}%) — toque para ajustar</title>
        <rect class="valve-hit-ring" x="${x - 15}" y="${y - 15}" width="30" height="30" rx="5" fill="${t.card}" stroke="${t.ink}" stroke-width="1.6"/>
        <path d="M${x - 7} ${y - 8} Q${x - 1} ${y} ${x - 7} ${y + 8}" fill="none" stroke="${t.ink}" stroke-width="1.5"/>
        <path d="M${x + 7} ${y - 8} Q${x + 1} ${y} ${x + 7} ${y + 8}" fill="none" stroke="${t.ink}" stroke-width="1.5"/>
        <line x1="${x - 8}" y1="${y + 8}" x2="${x + 8}" y2="${y - 8}" stroke="${t.airOn}" stroke-width="1.6"/>
        <text x="${x + 21}" y="${y + 4}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.airOn}">${label} ${pct}% ✎</text>
      </g>
    `;
  }

  _drawPushButton32(x, y, label, action, active, supplyOn, t) {
    const fill = active ? t.valveActive : t.card;
    const btnFill = active ? t.airOn : t.barrelCap;
    return `
      <g class="svg-interactive" data-action="${action}">
        <title>Botão ${label} — clique ou segure para acionar</title>
        <rect class="hover-target" x="${x - 16}" y="${y + 6}" width="16" height="16" rx="2" fill="${btnFill}" stroke="${t.ink}" stroke-width="1.6"/>
        <rect class="hover-target" x="${x}" y="${y}" width="32" height="28" rx="2" fill="${fill}" stroke="${t.ink}" stroke-width="1.8"/>
        <text x="${x + 16}" y="${y + 18}" font-size="11" font-weight="700" text-anchor="middle" fill="${active ? t.airOn : t.ink}">${label}</text>
        <text x="${x + 16}" y="${y + 41}" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">3/2 NF</text>
        <line x1="${x + 16}" y1="${y + 28}" x2="${x + 16}" y2="${y + 46}" ${this._lineStyle(supplyOn, t)}/>
      </g>
    `;
  }

  /* ---------- Símbolos IEC 60617 para Circuito de Comando 24 VDC ---------- */

  _drawContactVertical(x, y, label, closed, isNF, energized, t, action = '') {
    const strokeCol = energized ? t.solenoidOn : t.ink;
    const wrap = action ? `class="svg-interactive" data-action="${action}"` : '';
    const blade = closed
      ? `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 24}" stroke="${strokeCol}" stroke-width="2.4"/>`
      : `<line x1="${x}" y1="${y + 24}" x2="${x - 10}" y2="${y + 2}" stroke="${strokeCol}" stroke-width="2"/>`;
    const nfHook = isNF
      ? `<line x1="${x - 6}" y1="${y + 4}" x2="${x + 3}" y2="${y + 4}" stroke="${strokeCol}" stroke-width="1.8"/>`
      : '';
    return `
      <g ${wrap}>
        ${action ? `<rect x="${x - 22}" y="${y - 4}" width="54" height="32" rx="4" fill="transparent"/>` : ''}
        <circle cx="${x}" cy="${y}" r="2.2" fill="${strokeCol}"/>
        <circle cx="${x}" cy="${y + 24}" r="2.2" fill="${strokeCol}"/>
        ${nfHook}
        ${blade}
        <text x="${x + 12}" y="${y + 15}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="${action ? t.airOn : t.ink}">${label}</text>
      </g>
    `;
  }

  _drawCoil(x, y, label, active, isSolenoid, t) {
    const strokeCol = active ? t.solenoidOn : t.ink;
    const fillCol = active ? t.solenoidBg : t.card;
    return `
      <g>
        <rect x="${x - 18}" y="${y}" width="36" height="24" rx="2" fill="${fillCol}" stroke="${strokeCol}" stroke-width="1.8"/>
        ${isSolenoid ? `<line x1="${x - 12}" y1="${y + 24}" x2="${x + 12}" y2="${y}" stroke="${strokeCol}" stroke-width="1.4"/>` : ''}
        <text x="${x}" y="${y + 16}" font-size="10.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${active ? t.solenoidOn : t.ink}">${label}</text>
        <text x="${x - 22}" y="${y + 7}" font-size="8" font-family="JetBrains Mono, monospace" text-anchor="end" fill="${t.muted}">A1</text>
        <text x="${x - 22}" y="${y + 23}" font-size="8" font-family="JetBrains Mono, monospace" text-anchor="end" fill="${t.muted}">A2</text>
      </g>
    `;
  }

  /* ---------- Circuito 4: Eletropneumática 24 VDC (Potência + Comando IEC 60617) ---------- */

  _buildElectropneumaticSvg(t) {
    const cA = this.engine.cylA;
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const line4On = supplyOn && cA.valveState === 1;
    const line2On = supplyOn && cA.valveState === 0;
    const { k1, y1, y2 } = this.engine.electric;
    const b0Closed = !this.engine.estop;
    const b2Closed = !this.engine.inputs.b2;
    const s2ClosedNF = !cA.s2;
    const b1Closed = this.engine.inputs.b1;
    const pwr24 = b0Closed;
    const afterB2 = pwr24 && b2Closed;
    const afterS2 = afterB2 && s2ClosedNF;
    const rung1On = afterS2 && (b1Closed || k1);
    const rung2On = pwr24 && k1;
    const rung3On = pwr24 && y2;

    const vx = 215;
    const vy = 240;
    const leftAct = `
      <rect x="${vx - 34}" y="${vy + 10}" width="34" height="24" rx="2" fill="${y1 ? t.solenoidBg : t.card}" stroke="${y1 ? t.solenoidOn : t.ink}" stroke-width="1.8"/>
      <line x1="${vx - 26}" y1="${vy + 34}" x2="${vx - 10}" y2="${vy + 10}" stroke="${y1 ? t.solenoidOn : t.ink}" stroke-width="1.4"/>
      <text x="${vx - 17}" y="${vy + 6}" font-size="10.5" font-weight="700" text-anchor="middle" fill="${y1 ? t.solenoidOn : t.ink}">Y1</text>`;
    const rightAct = `
      <rect x="${vx + 96}" y="${vy + 10}" width="34" height="24" rx="2" fill="${y2 ? t.solenoidBg : t.card}" stroke="${y2 ? t.solenoidOn : t.ink}" stroke-width="1.8"/>
      <line x1="${vx + 104}" y1="${vy + 34}" x2="${vx + 120}" y2="${vy + 10}" stroke="${y2 ? t.solenoidOn : t.ink}" stroke-width="1.4"/>
      <text x="${vx + 113}" y="${vy + 6}" font-size="10.5" font-weight="700" text-anchor="middle" fill="${y2 ? t.solenoidOn : t.ink}">Y2</text>`;

    const path4 = `M ${vx + 60} ${vy} L ${vx + 60} 178 L 163 178 L 163 118`;
    const path2 = `M ${vx + 84} ${vy} L ${vx + 84} 178 L 333 178 L 333 118`;
    const pathSupply = `M 122 346 L ${vx + 72} 346 L ${vx + 72} ${vy + 44}`;

    // Coordenadas do Circuito de Comando Elétrico (lado direito, x: 470..835)
    const cx0 = 468;
    const busTop = 74;
    const busBot = 360;
    const col1 = 528; // Linha 1: B0 -> B2 -> 1S2 -> B1 // K1 -> Bobina K1
    const colSelo = 594; // Ramo de selo K1 (13-14)
    const col2 = 696; // Linha 2: K1 (23-24) -> Solenoide Y1
    const col3 = 786; // Linha 3: K1 NF + 1S2 -> Solenoide Y2

    return `
      <svg viewBox="0 0 860 404" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama Eletropneumático: Circuito de Potência ISO 1219 e Circuito de Comando 24 VDC IEC 60617">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <!-- Títulos das duas zonas (sem sobreposição) -->
        <text x="20" y="22" font-size="11.5" font-weight="700" fill="${t.muted}">CIRCUITO PNEUMÁTICO (POTÊNCIA)</text>
        <line x1="448" y1="12" x2="448" y2="390" stroke="${t.chartGrid}" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="${cx0}" y="22" font-size="11.5" font-weight="700" fill="${t.solenoidOn}">CIRCUITO DE COMANDO ELÉTRICO 24 VDC (IEC 60617)</text>

        <!-- Lado Esquerdo: Pneumática -->
        <path d="${path4}" ${this._lineStyle(line4On, t)}/>
        ${this._flowOverlay(path4, line4On, t)}
        <path d="${path2}" ${this._lineStyle(line2On, t)}/>
        ${this._flowOverlay(path2, line2On, t)}
        <path d="${pathSupply}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pathSupply, supplyOn, t)}

        ${this._drawThrottleValve(163, 152, this.engine.flowRet, 'V2', 'v2', t)}
        ${this._drawThrottleValve(333, 152, this.engine.flowAdv, 'V1', 'v1', t)}
        ${this._drawCylinder(145, 64, cA, '1A', '1S1', '1S2', t)}
        ${this._drawValve52(vx, vy, cA, leftAct, rightAct, '1V1 (5/2) ✎', 'v52a', t)}
        ${this._drawFRL(22, 326, t)}

        <!-- Lado Direito: Circuito de Comando 24 VDC -->
        <rect x="${cx0 - 6}" y="34" width="386" height="350" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>

        <!-- Barramento +24 VDC e 0 V -->
        <line x1="${cx0 + 14}" y1="${busTop}" x2="834" y2="${busTop}" stroke="${pwr24 ? '#ef4444' : t.muted}" stroke-width="2.6"/>
        <text x="${cx0 + 14}" y="${busTop - 6}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="${pwr24 ? '#ef4444' : t.muted}">+24 VDC</text>
        <line x1="${cx0 + 14}" y1="${busBot}" x2="834" y2="${busBot}" stroke="${t.airOn}" stroke-width="2.4"/>
        <text x="${cx0 + 14}" y="${busBot + 15}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.airOn}">0 V (GND)</text>

        <!-- Rung 1: B0 (E-STOP NF) -> B2 (NF) -> 1S2 (NF) -> B1 (NA) // K1 (Selo) -> K1 -->
        <line x1="${col1}" y1="${busTop}" x2="${col1}" y2="86" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactVertical(col1, 86, 'B0', b0Closed, true, pwr24, t, 'estop')}
        <line x1="${col1}" y1="110" x2="${col1}" y2="132" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactVertical(col1, 132, 'B2', b2Closed, true, afterB2, t, 'b2')}
        <line x1="${col1}" y1="156" x2="${col1}" y2="178" ${this._wireStyle(afterB2, t)}/>
        ${this._drawContactVertical(col1, 178, '1S2', s2ClosedNF, true, afterS2, t)}

        <!-- Derivação paralela B1 (NA) e Selo K1 (13-14) -->
        <line x1="${col1}" y1="202" x2="${col1}" y2="222" ${this._wireStyle(afterS2, t)}/>
        <path d="M ${col1} 212 L ${colSelo} 212 L ${colSelo} 222" ${this._wireStyle(afterS2, t)}/>
        ${this._drawContactVertical(col1, 222, 'B1', b1Closed, false, afterS2 && b1Closed, t, 'b1')}
        ${this._drawContactVertical(colSelo, 222, 'K1', k1, false, afterS2 && k1, t)}
        <path d="M ${colSelo} 246 L ${colSelo} 264 L ${col1} 264" ${this._wireStyle(rung1On, t)}/>
        <line x1="${col1}" y1="246" x2="${col1}" y2="296" ${this._wireStyle(rung1On, t)}/>
        ${this._drawCoil(col1, 296, 'K1', k1, false, t)}
        <line x1="${col1}" y1="320" x2="${col1}" y2="${busBot}" ${this._wireStyle(k1, t)}/>

        <!-- Rung 2: K1 (23-24 NA) -> Solenoide Y1 -->
        <line x1="${col2}" y1="${busTop}" x2="${col2}" y2="164" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactVertical(col2, 164, 'K1', k1, false, rung2On, t)}
        <line x1="${col2}" y1="188" x2="${col2}" y2="296" ${this._wireStyle(rung2On, t)}/>
        ${this._drawCoil(col2, 296, 'Y1', y1, true, t)}
        <line x1="${col2}" y1="320" x2="${col2}" y2="${busBot}" ${this._wireStyle(y1, t)}/>

        <!-- Rung 3: K1 (NF) + Retorno -> Solenoide Y2 -->
        <line x1="${col3}" y1="${busTop}" x2="${col3}" y2="164" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactVertical(col3, 164, 'K1', !k1, true, pwr24 && !k1, t)}
        <line x1="${col3}" y1="188" x2="${col3}" y2="222" ${this._wireStyle(pwr24 && !k1, t)}/>
        ${this._drawContactVertical(col3, 222, '1S2', cA.s2 || y2, false, rung3On, t)}
        <line x1="${col3}" y1="246" x2="${col3}" y2="296" ${this._wireStyle(rung3On, t)}/>
        ${this._drawCoil(col3, 296, 'Y2', y2, true, t)}
        <line x1="${col3}" y1="320" x2="${col3}" y2="${busBot}" ${this._wireStyle(y2, t)}/>

        <!-- Rótulos das colunas (bem acima do barramento +24 VDC) -->
        <text x="${col1 + 26}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">L1 (Selo)</text>
        <text x="${col2}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">L2 (Avanço)</text>
        <text x="${col3}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">L3 (Retorno)</text>
      </svg>
    `;
  }

  _buildSingleSvg(circuit, t) {
    const cA = this.engine.cylA;
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const line4On = supplyOn && cA.valveState === 1;
    const line2On = supplyOn && cA.valveState === 0;

    const vx = 310;
    const vy = 235;
    let leftAct = '';
    let rightAct = '';

    if (circuit.id === 'direct_52') {
      const b1On = this.engine.inputs.b1;
      leftAct = `
        <g class="svg-interactive" data-action="b1">
          <rect x="${vx - 30}" y="${vy + 12}" width="30" height="20" rx="3" fill="${b1On ? t.airOn : t.barrelCap}" stroke="${t.ink}" stroke-width="1.8"/>
          <text x="${vx - 15}" y="${vy + 26}" font-size="10.5" font-weight="700" text-anchor="middle" fill="${b1On ? '#fff' : t.ink}">B1</text>
        </g>`;
      rightAct = `
        <polyline points="${vx + 96},${vy + 22} ${vx + 102},${vy + 14} ${vx + 108},${vy + 30} ${vx + 114},${vy + 14} ${vx + 120},${vy + 30} ${vx + 126},${vy + 22}" fill="none" stroke="${t.ink}" stroke-width="1.8"/>`;
    } else {
      const p14 = this.engine.inputs.b1 || (circuit.id === 'two_hand_safety' && cA.valveState === 1) || (circuit.id === 'auto_cycle' && cA.valveState === 1);
      const p12 = this.engine.inputs.b2 || (circuit.id === 'auto_cycle' && cA.valveState === 0);
      leftAct = `
        <rect x="${vx - 24}" y="${vy + 12}" width="24" height="20" fill="${p14 ? t.valveActive : t.card}" stroke="${p14 ? t.airOn : t.ink}" stroke-width="1.6"/>
        <polygon points="${vx - 19},${vy + 17} ${vx - 19},${vy + 27} ${vx - 8},${vy + 22}" fill="${p14 ? t.airOn : t.muted}"/>
        <text x="${vx - 12}" y="${vy + 8}" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">14</text>`;
      if (circuit.id === 'two_hand_safety') {
        rightAct = `<polyline points="${vx + 96},${vy + 22} ${vx + 102},${vy + 14} ${vx + 108},${vy + 30} ${vx + 114},${vy + 14} ${vx + 120},${vy + 30} ${vx + 126},${vy + 22}" fill="none" stroke="${t.ink}" stroke-width="1.8"/>`;
      } else {
        rightAct = `
          <rect x="${vx + 96}" y="${vy + 12}" width="24" height="20" fill="${p12 ? t.valveActive : t.card}" stroke="${p12 ? t.airOn : t.ink}" stroke-width="1.6"/>
          <polygon points="${vx + 115},${vy + 17} ${vx + 115},${vy + 27} ${vx + 104},${vy + 22}" fill="${p12 ? t.airOn : t.muted}"/>
          <text x="${vx + 108}" y="${vy + 8}" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">12</text>`;
      }
    }

    const path4 = `M ${vx + 60} ${vy} L ${vx + 60} 175 L 258 175 L 258 118`;
    const path2 = `M ${vx + 84} ${vy} L ${vx + 84} 175 L 428 175 L 428 118`;
    const pathSupply = `M 140 342 L ${vx + 72} 342 L ${vx + 72} ${vy + 44}`;

    let pilotElements = '';
    if (circuit.id === 'indirect_bistable' || circuit.id === 'auto_cycle') {
      const b1On = this.engine.inputs.b1;
      const b2On = this.engine.inputs.b2;
      pilotElements = `
        <path d="M 140 342 L 222 342 L 222 332" ${this._lineStyle(supplyOn, t)}/>
        <path d="M ${vx + 72} 342 L 516 342 L 516 332" ${this._lineStyle(supplyOn, t)}/>
        <path d="M 222 292 L 222 ${vy + 22} L ${vx - 24} ${vy + 22}" ${this._lineStyle(supplyOn && b1On, t)}/>
        <path d="M 516 292 L 516 ${vy + 22} L ${vx + 120} ${vy + 22}" ${this._lineStyle(supplyOn && b2On, t)}/>
        ${this._drawPushButton32(206, 292, 'B1', 'b1', b1On, supplyOn, t)}
        ${this._drawPushButton32(500, 292, 'B2', 'b2', b2On, supplyOn, t)}
      `;
    } else if (circuit.id === 'two_hand_safety') {
      const b1On = this.engine.inputs.b1 || this.engine.inputs.bimanualHold;
      const b2On = this.engine.inputs.b2 || this.engine.inputs.bimanualHold;
      const andOut = supplyOn && b1On && b2On;
      pilotElements = `
        <path d="M 140 342 L 190 342" ${this._lineStyle(supplyOn, t)}/>
        <path d="M 190 342 L 266 342" ${this._lineStyle(supplyOn, t)}/>
        <rect x="208" y="242" width="40" height="24" rx="3" fill="${andOut ? t.valveActive : t.card}" stroke="${andOut ? t.airOn : t.ink}" stroke-width="1.8"/>
        <text x="228" y="258" font-size="11" font-weight="700" text-anchor="middle" fill="${andOut ? t.airOn : t.ink}">AND</text>
        <path d="M 190 292 L 190 254 L 208 254" ${this._lineStyle(supplyOn && b1On, t)}/>
        <path d="M 266 292 L 266 254 L 248 254" ${this._lineStyle(supplyOn && b2On, t)}/>
        <path d="M 228 242 L 228 ${vy + 22} L ${vx - 24} ${vy + 22}" ${this._lineStyle(andOut, t)}/>
        ${this._drawPushButton32(174, 292, 'B1', 'b1', b1On, supplyOn, t)}
        ${this._drawPushButton32(250, 292, 'B2', 'b2', b2On, supplyOn, t)}
      `;
    }

    return `
      <svg viewBox="0 0 690 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama Pneumático ISO 1219-1">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <path d="${path4}" ${this._lineStyle(line4On, t)}/>
        ${this._flowOverlay(path4, line4On, t)}
        <path d="${path2}" ${this._lineStyle(line2On, t)}/>
        ${this._flowOverlay(path2, line2On, t)}
        <path d="${pathSupply}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pathSupply, supplyOn, t)}

        ${this._drawThrottleValve(258, 152, this.engine.flowRet, 'V2', 'v2', t)}
        ${this._drawThrottleValve(428, 152, this.engine.flowAdv, 'V1', 'v1', t)}
        ${this._drawCylinder(240, 64, cA, '1A', '1S1', '1S2', t)}
        ${this._drawValve52(vx, vy, cA, leftAct, rightAct, '1V1 (5/2) ✎', 'v52a', t)}
        ${this._drawFRL(40, 322, t)}
        ${pilotElements}
      </svg>
    `;
  }

  /* ---------- Circuito 6: Sequência A+ B+ B- A- (Potência + Comando 24 VDC) ---------- */

  _buildDualSvg(t) {
    const cA = this.engine.cylA;
    const cB = this.engine.cylB;
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const { y1, y2, y3, y4 } = this.engine.electric;
    const pwr24 = !this.engine.estop;

    const makeSolenoid = (x, y, label, on) => `
      <rect x="${x}" y="${y + 10}" width="28" height="24" rx="2" fill="${on ? t.solenoidBg : t.card}" stroke="${on ? t.solenoidOn : t.ink}" stroke-width="1.6"/>
      <text x="${x + 14}" y="${y + 26}" font-size="10" font-weight="700" text-anchor="middle" fill="${on ? t.solenoidOn : t.ink}">${label}</text>
    `;

    const pA4 = `M 192 246 L 192 178 L 138 178 L 138 118`;
    const pA2 = `M 216 246 L 216 178 L 308 178 L 308 118`;
    const pB4 = `M 542 246 L 542 178 L 488 178 L 488 118`;
    const pB2 = `M 566 246 L 566 178 L 658 178 L 658 118`;
    const pSup = `M 140 356 L 554 356 L 554 290`;
    const pSupA = `M 204 356 L 204 290`;

    // Circuito de Comando 24 VDC (lado direito, x: 755..1120 — sem sobreposição)
    const cx0 = 768;
    const busTop = 74;
    const busBot = 360;
    const cols = [
      { x: 816, step: '1: A+', contact: 'B1/1S1', closed: y1 || cA.s1, coil: 'Y1', on: y1, action: 'b1' },
      { x: 898, step: '2: B+', contact: '1S2', closed: cA.s2, coil: 'Y3', on: y3, action: '' },
      { x: 980, step: '3: B-', contact: '2S2', closed: cB.s2, coil: 'Y4', on: y4, action: '' },
      { x: 1062, step: '4: A-', contact: '2S1', closed: cB.s1 && y2, coil: 'Y2', on: y2, action: '' },
    ];

    const rungsHtml = cols
      .map(
        (r) => `
      <text x="${r.x}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${r.on ? t.solenoidOn : t.muted}">${r.step}</text>
      <line x1="${r.x}" y1="${busTop}" x2="${r.x}" y2="148" ${this._wireStyle(pwr24, t)}/>
      ${this._drawContactVertical(r.x, 148, r.contact, r.closed, false, r.on, t, r.action)}
      <line x1="${r.x}" y1="172" x2="${r.x}" y2="296" ${this._wireStyle(r.on, t)}/>
      ${this._drawCoil(r.x, 296, r.coil, r.on, true, t)}
      <line x1="${r.x}" y1="320" x2="${r.x}" y2="${busBot}" ${this._wireStyle(r.on, t)}/>`
      )
      .join('');

    return `
      <svg viewBox="0 0 1130 408" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama Sequência A+ B+ B- A- com Circuito de Comando 24 VDC">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <text x="20" y="22" font-size="11.5" font-weight="700" fill="${t.muted}">CIRCUITO PNEUMÁTICO (CILINDROS 1A &amp; 2A)</text>
        <line x1="744" y1="12" x2="744" y2="394" stroke="${t.chartGrid}" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="${cx0}" y="22" font-size="11.5" font-weight="700" fill="${t.solenoidOn}">CIRCUITO DE COMANDO 24 VDC (A+ B+ B- A-)</text>

        <path d="${pA4}" ${this._lineStyle(supplyOn && cA.valveState === 1, t)}/>
        ${this._flowOverlay(pA4, supplyOn && cA.valveState === 1, t)}
        <path d="${pA2}" ${this._lineStyle(supplyOn && cA.valveState === 0, t)}/>
        ${this._flowOverlay(pA2, supplyOn && cA.valveState === 0, t)}

        <path d="${pB4}" ${this._lineStyle(supplyOn && cB.valveState === 1, t)}/>
        ${this._flowOverlay(pB4, supplyOn && cB.valveState === 1, t)}
        <path d="${pB2}" ${this._lineStyle(supplyOn && cB.valveState === 0, t)}/>
        ${this._flowOverlay(pB2, supplyOn && cB.valveState === 0, t)}

        <path d="${pSup}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pSup, supplyOn, t)}
        <path d="${pSupA}" ${this._lineStyle(supplyOn, t)}/>

        ${this._drawThrottleValve(138, 152, this.engine.flowRet, 'V2', 'v2', t)}
        ${this._drawThrottleValve(308, 152, this.engine.flowAdv, 'V1', 'v1', t)}

        ${this._drawCylinder(120, 64, cA, '1A', '1S1', '1S2', t)}
        ${this._drawCylinder(470, 64, cB, '2A', '2S1', '2S2', t)}

        ${this._drawValve52(132, 246, cA, makeSolenoid(104, 246, 'Y1', y1), makeSolenoid(228, 246, 'Y2', y2), '1V1 (5/2) ✎', 'v52a', t)}
        ${this._drawValve52(482, 246, cB, makeSolenoid(454, 246, 'Y3', y3), makeSolenoid(578, 246, 'Y4', y4), '2V1 (5/2) ✎', 'v52b', t)}

        ${this._drawFRL(40, 336, t)}

        <rect x="295" y="330" width="245" height="32" rx="6" fill="${t.valveActive}" stroke="${t.airOn}" stroke-width="1.4"/>
        <text x="417" y="350" font-size="11.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.ink}">${this.engine.seqLabel}</text>

        <!-- Painel Comando Elétrico 24 VDC -->
        <rect x="${cx0 - 8}" y="34" width="356" height="350" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>
        <line x1="${cx0 + 8}" y1="${busTop}" x2="1104" y2="${busTop}" stroke="${pwr24 ? '#ef4444' : t.muted}" stroke-width="2.6"/>
        <text x="${cx0 + 8}" y="${busTop - 8}" font-size="10.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${pwr24 ? '#ef4444' : t.muted}">+24 VDC</text>
        <line x1="${cx0 + 8}" y1="${busBot}" x2="1104" y2="${busBot}" stroke="${t.airOn}" stroke-width="2.4"/>
        <text x="${cx0 + 8}" y="${busBot + 15}" font-size="10.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.airOn}">0 V (GND)</text>

        ${rungsHtml}
      </svg>
    `;
  }

  _renderChart(t) {
    const canvas = this.chartCanvas;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10) return;

    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const padL = 46;
    const padR = 14;
    const padT = 22;
    const padB = 20;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = t.chartGrid;
    ctx.lineWidth = 1;
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = t.muted;
    [0, 50, 100].forEach((val) => {
      const py = padT + plotH - (val / 100) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillText(`${val}`, 8, py + 3);
    });

    ctx.fillText('Curso (mm)', 8, 12);

    const hist = this.engine.history;
    if (hist.length < 2) {
      ctx.fillStyle = t.muted;
      ctx.font = '12px Inter, sans-serif';
      ctx.fillText('Acione o circuito para registrar o Diagrama Trajeto-Passo em tempo real...', padL + 12, padT + plotH / 2);
      return;
    }

    const drawSeries = (getter, color, width = 2.2, dashed = false) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      hist.forEach((pt, idx) => {
        const px = padL + (idx / Math.max(1, hist.length - 1)) * plotW;
        const val = Math.max(0, Math.min(100, getter(pt)));
        const py = padT + plotH - (val / 100) * plotH;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    };

    drawSeries((pt) => (pt.pA / 10) * 100, t.airFlow, 1.5, true);
    drawSeries((pt) => pt.posA, t.chartLineA, 2.4, false);
    if (this.engine.getCircuit().dualCylinder) {
      drawSeries((pt) => pt.posB, t.chartLineB, 2.2, false);
    }

    ctx.font = '10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = t.chartLineA;
    ctx.fillText('— Curso 1A (mm)', w - 255, 12);
    if (this.engine.getCircuit().dualCylinder) {
      ctx.fillStyle = t.chartLineB;
      ctx.fillText('— Curso 2A', w - 140, 12);
    } else {
      ctx.fillStyle = t.airOn;
      ctx.fillText('--- Pressão PA', w - 135, 12);
    }
  }
}
