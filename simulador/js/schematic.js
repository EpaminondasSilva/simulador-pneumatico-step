/**
 * Renderizador Interativo de Diagrama Pneumático (ISO 1219-1 / Padrão Festo FluidSIM)
 * + Circuito de Comando Elétrico 24 VDC (IEC 60617 / Padrão FluidSIM)
 * + Gráfico Trajeto-Passo (Canvas) em tempo real.
 *
 * Organização didática: Circuito Pneumático (Potência) à ESQUERDA e Comando à DIREITA.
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

  _lineStyle(pressurized, t, isPilot = false) {
    const dash = isPilot ? ' stroke-dasharray="6 4"' : '';
    if (pressurized) {
      return `stroke="${t.airOn}" stroke-width="${isPilot ? 2.4 : 3}" fill="none" stroke-linecap="round" stroke-linejoin="round"${dash}`;
    }
    return `stroke="${t.airOff}" stroke-width="${isPilot ? 1.8 : 2.1}" fill="none" stroke-linecap="round" stroke-linejoin="round"${dash}`;
  }

  _wireStyle(energized, t) {
    if (energized) {
      return `stroke="${t.solenoidOn}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    }
    return `stroke="${t.muted}" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  }

  _flowOverlay(d, pressurized, t, reverse = false) {
    if (!pressurized) return '';
    const offset = reverse ? this.phase : -this.phase;
    return `<path d="${d}" stroke="${t.airFlow}" stroke-width="1.8" fill="none" stroke-dasharray="5 7" stroke-dashoffset="${offset.toFixed(1)}" stroke-linecap="round" opacity="0.9"/>`;
  }

  /* ==========================================================================
     SÍMBOLOS PNEUMÁTICOS PADRÃO FESTO FLUIDSIM (ISO 1219-1)
     ========================================================================== */

  // Cilindro de Dupla Ação com Amortecimento PPV, Pistão Magnético e Régua de Distância (FluidSIM)
  _drawCylinder(x, y, cyl, label, s1Label, s2Label, t) {
    const barrelW = 190;
    const barrelH = 48;
    const strokePx = 112;
    const pistonX = x + 16 + (cyl.pos / 100) * strokePx;
    const rodLen = barrelW + 14;
    const rodEndX = pistonX + 10 + rodLen;
    const rulerX0 = x + barrelW + 18;
    const rulerX1 = rulerX0 + strokePx;

    const pARatio = Math.min(1, cyl.pA / Math.max(1, this.engine.supplyPressure));
    const pBRatio = Math.min(1, cyl.pB / Math.max(1, this.engine.supplyPressure));
    const chamberAOp = (0.14 + 0.45 * pARatio).toFixed(2);
    const chamberBOp = (0.14 + 0.45 * pBRatio).toFixed(2);

    const s1Col = cyl.s1 ? t.sensorOn : t.muted;
    const s2Col = cyl.s2 ? t.sensorOn : t.muted;

    return `
      <g class="cylinder-unit svg-valve-touch" data-valve-control="cyl">
        <title>Cilindro Dupla Ação ${label} (Festo DSBC-32-100) — toque para regular Carga e PPV</title>

        <!-- Etiqueta + Curso -->
        <text x="${x}" y="${y - 26}" font-size="11.5" font-weight="700" fill="${t.ink}">${label} (DSBC-32-100)</text>
        <text x="${x + barrelW}" y="${y - 26}" font-size="10.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="end" fill="${t.airOn}">${cyl.pos.toFixed(1)} mm</text>

        <!-- Régua de Distância FluidSIM (1S1 | 1S2) sobre o curso da haste -->
        <line x1="${rulerX0}" y1="${y - 10}" x2="${rulerX1}" y2="${y - 10}" stroke="${t.muted}" stroke-width="1.3"/>
        <line x1="${rulerX0}" y1="${y - 16}" x2="${rulerX0}" y2="${y - 4}" stroke="${s1Col}" stroke-width="${cyl.s1 ? 2.4 : 1.4}"/>
        <line x1="${rulerX1}" y1="${y - 16}" x2="${rulerX1}" y2="${y - 4}" stroke="${s2Col}" stroke-width="${cyl.s2 ? 2.4 : 1.4}"/>
        <text x="${rulerX0}" y="${y - 20}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${s1Col}">${s1Label}</text>
        <text x="${rulerX1}" y="${y - 20}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${s2Col}">${s2Label}</text>
        <!-- Marcador vivo da posição da ponta da haste na régua -->
        <polygon points="${rodEndX},${y - 4} ${rodEndX - 4},${y - 10} ${rodEndX + 4},${y - 10}" fill="${t.airOn}"/>

        <!-- Câmaras pressurizadas A (esquerda) e B (direita) -->
        <rect x="${x + 2}" y="${y + 2}" width="${Math.max(0, pistonX - (x + 2))}" height="${barrelH - 4}" fill="${t.airOn}" opacity="${pARatio > 0.05 ? chamberAOp : 0}"/>
        <rect x="${pistonX + 10}" y="${y + 2}" width="${Math.max(0, (x + barrelW - 2) - (pistonX + 10))}" height="${barrelH - 4}" fill="${t.airOn}" opacity="${pBRatio > 0.05 ? chamberBOp : 0}"/>

        <!-- Corpo do cilindro (símbolo ISO 1219 / FluidSIM) -->
        <rect class="valve-hit-ring" x="${x}" y="${y}" width="${barrelW}" height="${barrelH}" fill="transparent" stroke="${t.ink}" stroke-width="2.2"/>
        <!-- Tampa dianteira aberta para passagem da haste -->
        <line x1="${x + barrelW}" y1="${y + barrelH / 2 - 5}" x2="${x + barrelW}" y2="${y + barrelH / 2 + 5}" stroke="${t.card}" stroke-width="3"/>

        <!-- Haste -->
        <rect x="${pistonX + 10}" y="${y + barrelH / 2 - 4}" width="${rodLen}" height="8" fill="${t.card}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${rodEndX}" y1="${y + barrelH / 2 - 8}" x2="${rodEndX}" y2="${y + barrelH / 2 + 8}" stroke="${t.ink}" stroke-width="2.2"/>

        <!-- Êmbolo sólido + Anel magnético (FluidSIM) -->
        <rect x="${pistonX}" y="${y + 1.5}" width="10" height="${barrelH - 3}" fill="${t.ink}"/>
        <rect x="${pistonX + 3}" y="${y + 4}" width="4" height="${barrelH - 8}" fill="${t.airOn}"/>

        <!-- Amortecimento pneumático ajustável PPV (retângulos internos + setas diagonais FluidSIM) -->
        ${this.engine.ppvEnabled ? `
          <rect x="${pistonX - 5}" y="${y + barrelH / 2 - 7}" width="5" height="14" fill="${cyl.inCushion ? '#f59e0b' : t.card}" stroke="${t.ink}" stroke-width="1.2"/>
          <rect x="${pistonX + 10}" y="${y + barrelH / 2 - 7}" width="5" height="14" fill="${cyl.inCushion ? '#f59e0b' : t.card}" stroke="${t.ink}" stroke-width="1.2"/>
          <line x1="${x + 4}" y1="${y + 13}" x2="${x + 20}" y2="${y - 4}" stroke="${t.ink}" stroke-width="1.2" marker-end="url(#arrow-xs)"/>
          <line x1="${x + barrelW - 20}" y1="${y + 13}" x2="${x + barrelW - 4}" y2="${y - 4}" stroke="${t.ink}" stroke-width="1.2" marker-end="url(#arrow-xs)"/>
        ` : ''}

        <!-- Conexões inferiores G1/8 -->
        <line x1="${x + 16}" y1="${y + barrelH}" x2="${x + 16}" y2="${y + barrelH + 8}" stroke="${t.ink}" stroke-width="1.8"/>
        <line x1="${x + barrelW - 16}" y1="${y + barrelH}" x2="${x + barrelW - 16}" y2="${y + barrelH + 8}" stroke="${t.ink}" stroke-width="1.8"/>

        <!-- Leituras de pressão PA / PB -->
        <text x="${x + 16}" y="${y + barrelH + 20}" font-size="9" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${cyl.pA > 0.3 ? t.airOn : t.muted}">${cyl.pA.toFixed(1)}b</text>
        <text x="${x + barrelW - 16}" y="${y + barrelH + 20}" font-size="9" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${cyl.pB > 0.3 ? t.airOn : t.muted}">${cyl.pB.toFixed(1)}b</text>
      </g>
    `;
  }

  // Válvula Reguladora de Fluxo Unidirecional (Símbolo FluidSIM: estrangulador ajustável // retenção)
  _drawThrottleValve(x, y, pct, label, controlId, t) {
    return `
      <g class="svg-valve-touch" data-valve-control="${controlId}">
        <title>Válvula Reguladora de Fluxo Unidirecional ${label} (${pct}%) — toque para ajustar</title>
        <!-- Envoltório tracejado opcional ISO 1219 -->
        <rect class="valve-hit-ring" x="${x - 22}" y="${y - 18}" width="44" height="36" rx="3" fill="${t.card}" stroke="${t.muted}" stroke-width="1.1" stroke-dasharray="3 2"/>
        <!-- Ramo esquerdo: Estrangulador variável ) ( com seta diagonal -->
        <line x1="${x}" y1="${y - 18}" x2="${x}" y2="${y - 12}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x}" y1="${y + 12}" x2="${x}" y2="${y + 18}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x - 9}" y1="${y - 12}" x2="${x + 10}" y2="${y - 12}" stroke="${t.ink}" stroke-width="1.4"/>
        <line x1="${x - 9}" y1="${y + 12}" x2="${x + 10}" y2="${y + 12}" stroke="${t.ink}" stroke-width="1.4"/>
        <line x1="${x - 9}" y1="${y - 12}" x2="${x - 9}" y2="${y + 12}" stroke="${t.ink}" stroke-width="1.4"/>
        <path d="M ${x - 15} ${y - 7} Q ${x - 10} ${y} ${x - 15} ${y + 7}" fill="none" stroke="${t.ink}" stroke-width="1.5"/>
        <path d="M ${x - 3} ${y - 7} Q ${x - 8} ${y} ${x - 3} ${y + 7}" fill="none" stroke="${t.ink}" stroke-width="1.5"/>
        <line x1="${x - 17}" y1="${y + 8}" x2="${x - 1}" y2="${y - 8}" stroke="${t.airOn}" stroke-width="1.5" marker-end="url(#arrow-xs)"/>

        <!-- Ramo direito: Válvula de retenção (esfera + assento em V, bloqueia descida/exaustão) -->
        <line x1="${x + 10}" y1="${y - 12}" x2="${x + 10}" y2="${y - 4}" stroke="${t.ink}" stroke-width="1.4"/>
        <line x1="${x + 10}" y1="${y + 4}" x2="${x + 10}" y2="${y + 12}" stroke="${t.ink}" stroke-width="1.4"/>
        <polyline points="${x + 5},${y + 3} ${x + 10},${y - 4} ${x + 15},${y + 3}" fill="none" stroke="${t.ink}" stroke-width="1.5"/>
        <circle cx="${x + 10}" cy="${y + 2}" r="3" fill="${t.card}" stroke="${t.ink}" stroke-width="1.4"/>

        <text x="${x + 26}" y="${y + 4}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.airOn}">${label} ${pct}% ✎</text>
      </g>
    `;
  }

  // Válvula Direcional 5/2 Vias (Símbolo FluidSIM com portas 1,2,3,4,5 + silenciadores)
  _drawValve52(x, y, cyl, leftActuator, rightActuator, label, valveControlId, t) {
    const boxW = 46;
    const boxH = 42;
    const active = cyl.valveState === 1;
    const fillLeft = active ? t.valveActive : t.card;
    const fillRight = !active ? t.valveActive : t.card;

    return `
      <g class="svg-valve-touch" data-valve-control="${valveControlId}">
        <title>Válvula Direcional 5/2 vias (${label}) — toque para abrir regulagem</title>
        ${leftActuator}

        <rect class="hover-target valve-hit-ring" x="${x}" y="${y}" width="${boxW}" height="${boxH}" fill="${fillLeft}" stroke="${t.ink}" stroke-width="2"/>
        <rect class="hover-target valve-hit-ring" x="${x + boxW}" y="${y}" width="${boxW}" height="${boxH}" fill="${fillRight}" stroke="${t.ink}" stroke-width="2"/>

        <!-- Quadrado Esquerdo (Acionada: 1->4, 2->3, 5 tampado) -->
        <line x1="${x + 23}" y1="${y + boxH - 2}" x2="${x + 11}" y2="${y + 5}" stroke="${active ? t.airOn : t.ink}" stroke-width="1.7" marker-end="url(#arrow-sm)"/>
        <line x1="${x + 35}" y1="${y + 3}" x2="${x + 35}" y2="${y + boxH - 5}" stroke="${t.muted}" stroke-width="1.5" marker-end="url(#arrow-sm)"/>
        <line x1="${x + 11}" y1="${y + boxH}" x2="${x + 11}" y2="${y + boxH - 9}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x + 7}" y1="${y + boxH - 9}" x2="${x + 15}" y2="${y + boxH - 9}" stroke="${t.ink}" stroke-width="2"/>

        <!-- Quadrado Direito (Repouso: 1->2, 4->5, 3 tampado) -->
        <line x1="${x + boxW + 23}" y1="${y + boxH - 2}" x2="${x + boxW + 35}" y2="${y + 5}" stroke="${!active ? t.airOn : t.ink}" stroke-width="1.7" marker-end="url(#arrow-sm)"/>
        <line x1="${x + boxW + 11}" y1="${y + 3}" x2="${x + boxW + 11}" y2="${y + boxH - 5}" stroke="${t.muted}" stroke-width="1.5" marker-end="url(#arrow-sm)"/>
        <line x1="${x + boxW + 35}" y1="${y + boxH}" x2="${x + boxW + 35}" y2="${y + boxH - 9}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x + boxW + 31}" y1="${y + boxH - 9}" x2="${x + boxW + 39}" y2="${y + boxH - 9}" stroke="${t.ink}" stroke-width="2"/>

        ${rightActuator}

        <!-- Numeração ISO 1219 das portas (sobre a posição de repouso) -->
        <text x="${x + boxW + 7}" y="${y - 4}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.muted}">4</text>
        <text x="${x + boxW + 36}" y="${y - 4}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.muted}">2</text>
        <text x="${x + boxW + 2}" y="${y + boxH + 14}" font-size="9" font-family="JetBrains Mono, monospace" fill="${t.muted}">5</text>
        <text x="${x + boxW + 23}" y="${y + boxH + 14}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.ink}">1</text>
        <text x="${x + boxW + 41}" y="${y + boxH + 14}" font-size="9" font-family="JetBrains Mono, monospace" fill="${t.muted}">3</text>

        <!-- Silenciadores (triângulos invertidos FluidSIM nas exaustões 5 e 3) -->
        <polygon points="${x + boxW + 11},${y + boxH + 1} ${x + boxW + 6},${y + boxH + 9} ${x + boxW + 16},${y + boxH + 9}" fill="none" stroke="${t.muted}" stroke-width="1.2"/>
        <polygon points="${x + boxW + 35},${y + boxH + 1} ${x + boxW + 30},${y + boxH + 9} ${x + boxW + 40},${y + boxH + 9}" fill="none" stroke="${t.muted}" stroke-width="1.2"/>

        <text x="${x + boxW}" y="${y + boxH + 31}" font-size="10.5" font-weight="700" text-anchor="middle" fill="${t.ink}">${label}</text>
      </g>
    `;
  }

  // Válvula 3/2 Vias NF com Botão Pulsador e Retorno por Mola (Símbolo Autêntico FluidSIM)
  _drawValve32Button(x, y, label, action, active, supplyOn, t) {
    const w = 32;
    const h = 30;
    const fillL = active ? t.valveActive : t.card;
    const fillR = !active ? t.valveActive : t.card;

    return `
      <g class="svg-interactive" data-action="${action}">
        <title>Válvula 3/2 Vias NF (${label}) com botão e retorno por mola — clique ou segure</title>
        <!-- Botão pulsador FluidSIM à esquerda -->
        <line x1="${x - 14}" y1="${y + 11}" x2="${x}" y2="${y + 11}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x - 14}" y1="${y + 19}" x2="${x}" y2="${y + 19}" stroke="${t.ink}" stroke-width="1.6"/>
        <path d="M ${x - 14} ${y + 7} A 7 8 0 0 0 ${x - 14} ${y + 23} Z" fill="${active ? t.airOn : t.barrelCap}" stroke="${t.ink}" stroke-width="1.6"/>

        <!-- Corpo 3/2 (duas posições) -->
        <rect class="hover-target" x="${x}" y="${y}" width="${w}" height="${h}" fill="${fillL}" stroke="${t.ink}" stroke-width="1.8"/>
        <rect class="hover-target" x="${x + w}" y="${y}" width="${w}" height="${h}" fill="${fillR}" stroke="${t.ink}" stroke-width="1.8"/>

        <!-- Quadrado Esquerdo (Acionada: 1->2, 3 tampado) -->
        <line x1="${x + 10}" y1="${y + h - 2}" x2="${x + 10}" y2="${y + 5}" stroke="${active ? t.airOn : t.ink}" stroke-width="1.6" marker-end="url(#arrow-xs)"/>
        <line x1="${x + 22}" y1="${y + h}" x2="${x + 22}" y2="${y + h - 7}" stroke="${t.ink}" stroke-width="1.4"/>
        <line x1="${x + 18}" y1="${y + h - 7}" x2="${x + 26}" y2="${y + h - 7}" stroke="${t.ink}" stroke-width="1.8"/>

        <!-- Quadrado Direito (Repouso NF: 1 tampado, 2->3 exaustão) -->
        <line x1="${x + w + 10}" y1="${y + h}" x2="${x + w + 10}" y2="${y + h - 7}" stroke="${t.ink}" stroke-width="1.4"/>
        <line x1="${x + w + 6}" y1="${y + h - 7}" x2="${x + w + 14}" y2="${y + h - 7}" stroke="${t.ink}" stroke-width="1.8"/>
        <line x1="${x + w + 10}" y1="${y + 2}" x2="${x + w + 22}" y2="${y + h - 4}" stroke="${t.muted}" stroke-width="1.5" marker-end="url(#arrow-xs)"/>

        <!-- Mola de retorno à direita -->
        <polyline points="${x + 2 * w},${y + 15} ${x + 2 * w + 4},${y + 9} ${x + 2 * w + 8},${y + 21} ${x + 2 * w + 12},${y + 9} ${x + 2 * w + 16},${y + 21} ${x + 2 * w + 20},${y + 15}" fill="none" stroke="${t.ink}" stroke-width="1.5"/>

        <!-- Portas 2, 1, 3 + Exaustão -->
        <text x="${x + w + 5}" y="${y - 4}" font-size="8.5" font-family="JetBrains Mono, monospace" fill="${t.muted}">2</text>
        <text x="${x + w + 6}" y="${y + h + 11}" font-size="8.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.ink}">1</text>
        <text x="${x + w + 26}" y="${y + h + 11}" font-size="8.5" font-family="JetBrains Mono, monospace" fill="${t.muted}">3</text>
        <polygon points="${x + w + 22},${y + h + 1} ${x + w + 18},${y + h + 7} ${x + w + 26},${y + h + 7}" fill="none" stroke="${t.muted}" stroke-width="1.1"/>

        <!-- Identificação -->
        <text x="${x + w}" y="${y + h + 27}" font-size="10.5" font-weight="700" text-anchor="middle" fill="${active ? t.airOn : t.ink}">${label} (3/2 NF)</text>
        <line x1="${x + w + 10}" y1="${y + h}" x2="${x + w + 10}" y2="${y + h + 12}" ${this._lineStyle(supplyOn, t)}/>
      </g>
    `;
  }

  // Válvula de Simultaneidade "E" (AND — Símbolo oficial FluidSIM com carretel em "H")
  _drawAndValve(x, y, outOn, t) {
    return `
      <g>
        <title>Válvula de Simultaneidade "E" (AND) — libera saída 2 somente com X e Y pressurizados</title>
        <rect x="${x - 28}" y="${y - 14}" width="56" height="28" fill="${outOn ? t.valveActive : t.card}" stroke="${outOn ? t.airOn : t.ink}" stroke-width="1.8"/>
        <!-- Carretel interno em "H" característico do FluidSIM -->
        <line x1="${x - 28}" y1="${y}" x2="${x - 12}" y2="${y}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x + 12}" y1="${y}" x2="${x + 28}" y2="${y}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x - 12}" y1="${y - 9}" x2="${x - 12}" y2="${y + 9}" stroke="${t.ink}" stroke-width="2.2"/>
        <line x1="${x + 12}" y1="${y - 9}" x2="${x + 12}" y2="${y + 9}" stroke="${t.ink}" stroke-width="2.2"/>
        <line x1="${x - 12}" y1="${y}" x2="${x + 12}" y2="${y}" stroke="${t.ink}" stroke-width="2"/>
        <line x1="${x}" y1="${y - 14}" x2="${x}" y2="${y}" stroke="${outOn ? t.airOn : t.ink}" stroke-width="1.6"/>
        <text x="${x}" y="${y + 24}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${outOn ? t.airOn : t.muted}">Válvula "E" (AND)</text>
      </g>
    `;
  }

  // Fonte de Ar Comprimido (Triângulo FluidSIM) + Unidade de Conservação FRL (ISO 1219 / FluidSIM)
  _drawFRL(x, y, t) {
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const angle = -130 + (this.engine.supplyPressure / 10) * 260;
    const rad = (angle * Math.PI) / 180;
    const nx = x + 68 + Math.sin(rad) * 8;
    const ny = y - 16 - Math.cos(rad) * 8;

    return `
      <g class="svg-valve-touch" data-valve-control="frl">
        <title>Fonte de Ar + Unidade FRL (Filtro, Regulador c/ Manômetro e Lubrificador) — toque para regular Pressão</title>
        <!-- Triângulo Fonte de Ar Comprimido (FluidSIM) -->
        <polygon points="${x - 10},${y + 28} ${x + 10},${y + 28} ${x},${y + 10}" fill="${supplyOn ? t.valveActive : '#fee2e2'}" stroke="${supplyOn ? t.airOn : '#dc2626'}" stroke-width="2"/>
        <line x1="${x + 5}" y1="${y + 19}" x2="${x + 24}" y2="${y + 19}" ${this._lineStyle(supplyOn, t)}/>

        <!-- Bloco FRL Simplificado FluidSIM -->
        <rect class="valve-hit-ring" x="${x + 24}" y="${y + 2}" width="84" height="34" rx="2" fill="${t.card}" stroke="${t.ink}" stroke-width="1.9"/>
        <!-- Divisor Filtro (losango/linha tracejada) -->
        <line x1="${x + 48}" y1="${y + 2}" x2="${x + 48}" y2="${y + 36}" stroke="${t.ink}" stroke-width="1.3"/>
        <line x1="${x + 36}" y1="${y + 5}" x2="${x + 36}" y2="${y + 33}" stroke="${t.ink}" stroke-width="1.3" stroke-dasharray="3 2"/>
        <polyline points="${x + 31},${y + 28} ${x + 36},${y + 33} ${x + 41},${y + 28}" fill="none" stroke="${t.ink}" stroke-width="1.2"/>
        <!-- Regulador (meio) + Seta diagonal -->
        <line x1="${x + 56}" y1="${y + 27}" x2="${x + 76}" y2="${y + 9}" stroke="${t.ink}" stroke-width="1.5" marker-end="url(#arrow-xs)"/>
        <!-- Lubrificador (direita) -->
        <line x1="${x + 84}" y1="${y + 2}" x2="${x + 84}" y2="${y + 36}" stroke="${t.ink}" stroke-width="1.3"/>
        <line x1="${x + 96}" y1="${y + 4}" x2="${x + 96}" y2="${y + 16}" stroke="${t.ink}" stroke-width="1.8"/>

        <!-- Manômetro Bourdon no topo do regulador -->
        <line x1="${x + 68}" y1="${y + 2}" x2="${x + 68}" y2="${y - 5}" stroke="${t.ink}" stroke-width="1.5"/>
        <circle cx="${x + 68}" cy="${y - 16}" r="11" fill="${t.card}" stroke="${t.ink}" stroke-width="1.7"/>
        <line x1="${x + 68}" y1="${y - 16}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${supplyOn ? '#ef4444' : t.muted}" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="${x + 68}" cy="${y - 16}" r="1.8" fill="${t.ink}"/>

        <text x="${x + 66}" y="${y + 50}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${supplyOn ? t.airOn : '#ef4444'}">
          ${this.engine.estop ? 'E-STOP (0 bar)' : `FRL ${this.engine.supplyPressure.toFixed(1)} bar ✎`}
        </text>
      </g>
    `;
  }

  /* ==========================================================================
     SÍMBOLOS ELÉTRICOS PADRÃO FLUIDSIM (IEC 60617 — 24 VDC)
     ========================================================================== */

  _drawContactFluidSim(x, y, label, terminals, closed, isNF, actuatorType, energized, t, action = '') {
    const strokeCol = energized ? t.solenoidOn : t.ink;
    const wrap = action ? `class="svg-interactive" data-action="${action}"` : '';

    // Lâmina do contato (NA ou NF)
    const blade = closed
      ? `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 24}" stroke="${strokeCol}" stroke-width="2.4"/>`
      : isNF
        ? `<line x1="${x}" y1="${y + 24}" x2="${x + 9}" y2="${y + 3}" stroke="${strokeCol}" stroke-width="1.9"/>`
        : `<line x1="${x}" y1="${y + 24}" x2="${x - 10}" y2="${y + 2}" stroke="${strokeCol}" stroke-width="1.9"/>`;

    const nfHook = isNF
      ? `<line x1="${x - 2}" y1="${y + 5}" x2="${x + 6}" y2="${y + 5}" stroke="${strokeCol}" stroke-width="1.8"/>`
      : '';

    // Atuador à esquerda do contato (Botão, Cogumelo E-STOP, ou Rolete Fim de Curso)
    let actSvg = '';
    if (actuatorType === 'button') {
      actSvg = `
        <line x1="${x - 20}" y1="${y + 12}" x2="${x - 6}" y2="${y + 12}" stroke="${t.muted}" stroke-width="1.3" stroke-dasharray="3 2"/>
        <polyline points="${x - 17},${y + 7} ${x - 22},${y + 7} ${x - 22},${y + 17} ${x - 17},${y + 17}" fill="none" stroke="${strokeCol}" stroke-width="1.6"/>`;
    } else if (actuatorType === 'estop') {
      actSvg = `
        <line x1="${x - 19}" y1="${y + 12}" x2="${x - 4}" y2="${y + 12}" stroke="#ef4444" stroke-width="1.4" stroke-dasharray="3 2"/>
        <path d="M ${x - 19} ${y + 6} A 6 6 0 0 0 ${x - 19} ${y + 18} Z" fill="#ef4444"/>`;
    } else if (actuatorType === 'limit') {
      actSvg = `
        <line x1="${x - 16}" y1="${y + 12}" x2="${x - 5}" y2="${y + 12}" stroke="${t.muted}" stroke-width="1.3"/>
        <circle cx="${x - 19}" cy="${y + 12}" r="3.5" fill="${closed ? t.sensorBg : t.card}" stroke="${closed ? t.sensorOn : t.muted}" stroke-width="1.4"/>`;
    }

    const [tTop, tBot] = terminals || ['', ''];

    return `
      <g ${wrap}>
        ${action ? `<rect x="${x - 26}" y="${y - 4}" width="60" height="32" rx="4" fill="transparent"/>` : ''}
        ${actSvg}
        <circle cx="${x}" cy="${y}" r="2" fill="${strokeCol}"/>
        <circle cx="${x}" cy="${y + 24}" r="2" fill="${strokeCol}"/>
        ${nfHook}
        ${blade}
        ${tTop ? `<text x="${x + 5}" y="${y + 4}" font-size="7.5" font-family="JetBrains Mono, monospace" fill="${t.muted}">${tTop}</text>` : ''}
        ${tBot ? `<text x="${x + 5}" y="${y + 24}" font-size="7.5" font-family="JetBrains Mono, monospace" fill="${t.muted}">${tBot}</text>` : ''}
        <text x="${x + 17}" y="${y + 15}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${action ? t.airOn : t.ink}">${label}</text>
      </g>
    `;
  }

  _drawCoilFluidSim(x, y, label, active, isSolenoid, t) {
    const strokeCol = active ? t.solenoidOn : t.ink;
    const fillCol = active ? t.solenoidBg : t.card;
    return `
      <g>
        <rect x="${x - 18}" y="${y}" width="36" height="24" fill="${fillCol}" stroke="${strokeCol}" stroke-width="1.8"/>
        ${isSolenoid ? `<line x1="${x - 13}" y1="${y + 24}" x2="${x + 13}" y2="${y}" stroke="${strokeCol}" stroke-width="1.4"/>` : ''}
        <text x="${x}" y="${y + 16}" font-size="10.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${active ? t.solenoidOn : t.ink}">${label}</text>
        <text x="${x - 21}" y="${y + 6}" font-size="7.5" font-family="JetBrains Mono, monospace" text-anchor="end" fill="${t.muted}">A1</text>
        <text x="${x - 21}" y="${y + 23}" font-size="7.5" font-family="JetBrains Mono, monospace" text-anchor="end" fill="${t.muted}">A2</text>
      </g>
    `;
  }

  /* ==========================================================================
     CIRCUITOS: POTÊNCIA PNEUMÁTICA À ESQUERDA | COMANDO À DIREITA
     ========================================================================== */

  // Circuitos 1, 2, 3, 5 (Pneumática Pura — Potência à Esquerda + Comando Pneumático à Direita)
  _buildSingleSvg(circuit, t) {
    const cA = this.engine.cylA;
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const line4On = supplyOn && cA.valveState === 1;
    const line2On = supplyOn && cA.valveState === 0;

    // Lado Esquerdo: Potência (Cilindro 1A + V2/V1 + 1V1 + FRL)
    const cylX = 115;
    const vx = 185;
    const vy = 236;
    let leftAct = '';
    let rightAct = '';

    if (circuit.id === 'direct_52') {
      const b1On = this.engine.inputs.b1;
      leftAct = `
        <g class="svg-interactive" data-action="b1">
          <line x1="${vx - 18}" y1="${vy + 16}" x2="${vx}" y2="${vy + 16}" stroke="${t.ink}" stroke-width="1.6"/>
          <line x1="${vx - 18}" y1="${vy + 26}" x2="${vx}" y2="${vy + 26}" stroke="${t.ink}" stroke-width="1.6"/>
          <path d="M ${vx - 18} ${vy + 10} A 9 11 0 0 0 ${vx - 18} ${vy + 32} Z" fill="${b1On ? t.airOn : t.barrelCap}" stroke="${t.ink}" stroke-width="1.7"/>
          <text x="${vx - 14}" y="${vy + 6}" font-size="10" font-weight="700" text-anchor="middle" fill="${b1On ? t.airOn : t.ink}">B1</text>
        </g>`;
      rightAct = `<polyline points="${vx + 92},${vy + 21} ${vx + 98},${vy + 13} ${vx + 104},${vy + 29} ${vx + 110},${vy + 13} ${vx + 116},${vy + 29} ${vx + 122},${vy + 21}" fill="none" stroke="${t.ink}" stroke-width="1.7"/>`;
    } else {
      const p14 = this.engine.inputs.b1 || (circuit.id === 'two_hand_safety' && cA.valveState === 1) || (circuit.id === 'auto_cycle' && cA.valveState === 1);
      const p12 = this.engine.inputs.b2 || (circuit.id === 'auto_cycle' && cA.valveState === 0);
      leftAct = `
        <rect x="${vx - 24}" y="${vy + 11}" width="24" height="20" fill="${p14 ? t.valveActive : t.card}" stroke="${p14 ? t.airOn : t.ink}" stroke-width="1.6"/>
        <polygon points="${vx - 19},${vy + 16} ${vx - 19},${vy + 26} ${vx - 7},${vy + 21}" fill="${p14 ? t.airOn : t.muted}"/>
        <text x="${vx - 12}" y="${vy + 7}" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">14</text>`;
      if (circuit.id === 'two_hand_safety') {
        rightAct = `<polyline points="${vx + 92},${vy + 21} ${vx + 98},${vy + 13} ${vx + 104},${vy + 29} ${vx + 110},${vy + 13} ${vx + 116},${vy + 29} ${vx + 122},${vy + 21}" fill="none" stroke="${t.ink}" stroke-width="1.7"/>`;
      } else {
        rightAct = `
          <rect x="${vx + 92}" y="${vy + 11}" width="24" height="20" fill="${p12 ? t.valveActive : t.card}" stroke="${p12 ? t.airOn : t.ink}" stroke-width="1.6"/>
          <polygon points="${vx + 111},${vy + 16} ${vx + 111},${vy + 26} ${vx + 99},${vy + 21}" fill="${p12 ? t.airOn : t.muted}"/>
          <text x="${vx + 104}" y="${vy + 7}" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">12</text>`;
      }
    }

    const path4 = `M ${vx + 57} ${vy} L ${vx + 57} 182 L ${cylX + 16} 182 L ${cylX + 16} 118`;
    const path2 = `M ${vx + 81} ${vy} L ${vx + 81} 182 L ${cylX + 174} 182 L ${cylX + 174} 118`;
    const pathSupply = `M 128 342 L ${vx + 69} 342 L ${vx + 69} ${vy + 42}`;

    // Lado Direito: Circuito de Comando Pneumático (x: 475..825)
    let rightSectionTitle = 'COMANDO PNEUMÁTICO (SINAL PILOTO)';
    let commandHtml = '';

    if (circuit.id === 'direct_52') {
      rightSectionTitle = 'COMANDO DIRETO (BOTÃO NA VÁLVULA 1V1)';
      commandHtml = `
        <rect x="490" y="76" width="310" height="250" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>
        <text x="645" y="124" font-size="12" font-weight="700" text-anchor="middle" fill="${t.ink}">Acionamento Direto Muscular (B1)</text>
        <text x="645" y="150" font-size="11" text-anchor="middle" fill="${t.muted}">Neste circuito não há válvula piloto intermediária.</text>
        <text x="645" y="172" font-size="11" text-anchor="middle" fill="${t.muted}">Toque em B1 à esquerda ou na tecla [1] para avançar.</text>
        <g transform="translate(595, 206)">
          ${this._drawValve32Button(0, 0, 'B1 (Teste)', 'b1', this.engine.inputs.b1, supplyOn, t)}
        </g>`;
    } else if (circuit.id === 'indirect_bistable' || circuit.id === 'auto_cycle') {
      const b1On = this.engine.inputs.b1 || (circuit.id === 'auto_cycle' && cA.valveState === 1);
      const b2On = this.engine.inputs.b2 || (circuit.id === 'auto_cycle' && cA.valveState === 0);
      commandHtml = `
        <rect x="486" y="42" width="330" height="332" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>
        <!-- Alimentação do bloco de comando -->
        <path d="M ${vx + 69} 342 L 732 342" ${this._lineStyle(supplyOn, t)}/>
        <line x1="562" y1="342" x2="562" y2="302" ${this._lineStyle(supplyOn, t)}/>
        <line x1="732" y1="342" x2="732" y2="302" ${this._lineStyle(supplyOn, t)}/>

        <!-- Linha piloto 14 (B1 -> 1V1 porta 14) -->
        <path d="M 562 260 L 562 204 L 460 204 L 460 364 L 146 364 L 146 ${vy + 21} L ${vx - 24} ${vy + 21}" ${this._lineStyle(supplyOn && b1On, t, true)}/>
        <text x="515" y="198" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${supplyOn && b1On ? t.airOn : t.muted}">Piloto 14 (A+)</text>

        <!-- Linha piloto 12 (B2 -> 1V1 porta 12) -->
        <path d="M 732 260 L 732 224 L 430 224 L 430 ${vy + 21} L ${vx + 116} ${vy + 21}" ${this._lineStyle(supplyOn && b2On, t, true)}/>
        <text x="635" y="218" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${supplyOn && b2On ? t.airOn : t.muted}">Piloto 12 (A-)</text>

        <!-- Válvulas 3/2 NF FluidSIM B1 e B2 -->
        ${this._drawValve32Button(520, 260, circuit.id === 'auto_cycle' ? '1S1 / B1' : 'B1', 'b1', b1On, supplyOn, t)}
        ${this._drawValve32Button(690, 260, circuit.id === 'auto_cycle' ? '1S2 / B2' : 'B2', 'b2', b2On, supplyOn, t)}

        <!-- Indicação didática no topo do comando -->
        <text x="651" y="88" font-size="11" font-weight="700" text-anchor="middle" fill="${t.ink}">
          ${circuit.id === 'auto_cycle' ? 'Realimentação Automática por Fins de Curso' : 'Comando Indireto por Memória 5/2'}
        </text>
        <text x="651" y="110" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">
          1S1 (${cA.s1 ? 'ATIVO' : 'OFF'}) → Piloto 14 | 1S2 (${cA.s2 ? 'ATIVO' : 'OFF'}) → Piloto 12
        </text>`;
    } else if (circuit.id === 'two_hand_safety') {
      const b1On = this.engine.inputs.b1 || this.engine.inputs.bimanualHold;
      const b2On = this.engine.inputs.b2 || this.engine.inputs.bimanualHold;
      const andOut = supplyOn && b1On && b2On;
      commandHtml = `
        <rect x="486" y="42" width="330" height="332" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>
        <!-- Alimentação B1 e B2 -->
        <path d="M ${vx + 69} 342 L 732 342" ${this._lineStyle(supplyOn, t)}/>
        <line x1="562" y1="342" x2="562" y2="302" ${this._lineStyle(supplyOn, t)}/>
        <line x1="732" y1="342" x2="732" y2="302" ${this._lineStyle(supplyOn, t)}/>

        <!-- Sinais X e Y para a Válvula E (AND) -->
        <path d="M 562 260 L 562 172 L 619 172" ${this._lineStyle(supplyOn && b1On, t, true)}/>
        <path d="M 732 260 L 732 172 L 675 172" ${this._lineStyle(supplyOn && b2On, t, true)}/>
        <!-- Saída da Válvula E para Piloto 14 da 1V1 -->
        <path d="M 647 158 L 647 132 L 456 132 L 456 364 L 146 364 L 146 ${vy + 21} L ${vx - 24} ${vy + 21}" ${this._lineStyle(andOut, t, true)}/>
        <text x="556" y="124" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${andOut ? t.airOn : t.muted}">Sinal 14 (B1 ∩ B2)</text>

        ${this._drawAndValve(647, 172, andOut, t)}
        ${this._drawValve32Button(520, 260, 'B1', 'b1', b1On, supplyOn, t)}
        ${this._drawValve32Button(690, 260, 'B2', 'b2', b2On, supplyOn, t)}`;
    }

    return `
      <svg viewBox="0 0 840 396" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama Pneumático Padrão FluidSIM (Potência à Esquerda, Comando à Direita)">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
          <marker id="arrow-xs" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <!-- Divisória didática: Pneumática à Esquerda | Comando à Direita -->
        <text x="20" y="22" font-size="11" font-weight="700" fill="${t.muted}">CIRCUITO PNEUMÁTICO (POTÊNCIA)</text>
        <line x1="472" y1="12" x2="472" y2="384" stroke="${t.chartGrid}" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="488" y="22" font-size="11" font-weight="700" fill="${t.airOn}">${rightSectionTitle}</text>

        <!-- Tubulação de potência -->
        <path d="${path4}" ${this._lineStyle(line4On, t)}/>
        ${this._flowOverlay(path4, line4On, t)}
        <path d="${path2}" ${this._lineStyle(line2On, t)}/>
        ${this._flowOverlay(path2, line2On, t)}
        <path d="${pathSupply}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pathSupply, supplyOn, t)}

        ${this._drawThrottleValve(cylX + 16, 152, this.engine.flowRet, 'V2', 'v2', t)}
        ${this._drawThrottleValve(cylX + 174, 152, this.engine.flowAdv, 'V1', 'v1', t)}
        ${this._drawCylinder(cylX, 64, cA, '1A', '1S1', '1S2', t)}
        ${this._drawValve52(vx, vy, cA, leftAct, rightAct, '1V1 (5/2) ✎', 'v52a', t)}
        ${this._drawFRL(20, 323, t)}

        <!-- Bloco de Comando à Direita -->
        ${commandHtml}
      </svg>
    `;
  }

  // Circuito 4: Eletropneumática 24 VDC (FluidSIM Potência à Esquerda + Comando IEC 60617 à Direita)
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

    const cylX = 115;
    const vx = 185;
    const vy = 240;
    const leftAct = `
      <rect x="${vx - 34}" y="${vy + 9}" width="34" height="24" fill="${y1 ? t.solenoidBg : t.card}" stroke="${y1 ? t.solenoidOn : t.ink}" stroke-width="1.8"/>
      <line x1="${vx - 26}" y1="${vy + 33}" x2="${vx - 10}" y2="${vy + 9}" stroke="${y1 ? t.solenoidOn : t.ink}" stroke-width="1.4"/>
      <text x="${vx - 17}" y="${vy + 5}" font-size="10" font-weight="700" text-anchor="middle" fill="${y1 ? t.solenoidOn : t.ink}">Y1</text>`;
    const rightAct = `
      <rect x="${vx + 92}" y="${vy + 9}" width="34" height="24" fill="${y2 ? t.solenoidBg : t.card}" stroke="${y2 ? t.solenoidOn : t.ink}" stroke-width="1.8"/>
      <line x1="${vx + 100}" y1="${vy + 33}" x2="${vx + 116}" y2="${vy + 9}" stroke="${y2 ? t.solenoidOn : t.ink}" stroke-width="1.4"/>
      <text x="${vx + 109}" y="${vy + 5}" font-size="10" font-weight="700" text-anchor="middle" fill="${y2 ? t.solenoidOn : t.ink}">Y2</text>`;

    const path4 = `M ${vx + 57} ${vy} L ${vx + 57} 182 L ${cylX + 16} 182 L ${cylX + 16} 118`;
    const path2 = `M ${vx + 81} ${vy} L ${vx + 81} 182 L ${cylX + 174} 182 L ${cylX + 174} 118`;
    const pathSupply = `M 128 346 L ${vx + 69} 346 L ${vx + 69} ${vy + 42}`;

    const cx0 = 478;
    const busTop = 74;
    const busBot = 362;
    const col1 = 542;
    const colSelo = 618;
    const col2 = 716;
    const col3 = 808;

    return `
      <svg viewBox="0 0 880 404" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama Eletropneumático Padrão FluidSIM">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
          <marker id="arrow-xs" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <text x="20" y="22" font-size="11" font-weight="700" fill="${t.muted}">CIRCUITO PNEUMÁTICO (POTÊNCIA — FLUIDSIM)</text>
        <line x1="464" y1="12" x2="464" y2="390" stroke="${t.chartGrid}" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="${cx0}" y="22" font-size="11" font-weight="700" fill="${t.solenoidOn}">CIRCUITO DE COMANDO 24 VDC (IEC 60617)</text>

        <!-- Potência Pneumática à Esquerda -->
        <path d="${path4}" ${this._lineStyle(line4On, t)}/>
        ${this._flowOverlay(path4, line4On, t)}
        <path d="${path2}" ${this._lineStyle(line2On, t)}/>
        ${this._flowOverlay(path2, line2On, t)}
        <path d="${pathSupply}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pathSupply, supplyOn, t)}

        ${this._drawThrottleValve(cylX + 16, 152, this.engine.flowRet, 'V2', 'v2', t)}
        ${this._drawThrottleValve(cylX + 174, 152, this.engine.flowAdv, 'V1', 'v1', t)}
        ${this._drawCylinder(cylX, 64, cA, '1A', '1S1', '1S2', t)}
        ${this._drawValve52(vx, vy, cA, leftAct, rightAct, '1V1 (5/2) ✎', 'v52a', t)}
        ${this._drawFRL(20, 327, t)}

        <!-- Comando Elétrico 24 VDC à Direita -->
        <rect x="${cx0 - 4}" y="34" width="394" height="352" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>

        <!-- Numeração de colunas estilo FluidSIM -->
        <text x="${col1}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.muted}">1</text>
        <text x="${colSelo}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.muted}">2</text>
        <text x="${col2}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.muted}">3</text>
        <text x="${col3}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.muted}">4</text>

        <line x1="${cx0 + 10}" y1="${busTop}" x2="854" y2="${busTop}" stroke="${pwr24 ? '#ef4444' : t.muted}" stroke-width="2.5"/>
        <text x="${cx0 + 10}" y="${busTop - 6}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${pwr24 ? '#ef4444' : t.muted}">+24V</text>
        <line x1="${cx0 + 10}" y1="${busBot}" x2="854" y2="${busBot}" stroke="${t.airOn}" stroke-width="2.3"/>
        <text x="${cx0 + 10}" y="${busBot + 14}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.airOn}">0V</text>

        <!-- Colunas 1 & 2: B0 (E-STOP) -> B2 (Desliga) -> 1S2 (NF) -> B1 // K1 (Selo) -> Bobina K1 -->
        <line x1="${col1}" y1="${busTop}" x2="${col1}" y2="86" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactFluidSim(col1, 86, 'B0', ['1', '2'], b0Closed, true, 'estop', pwr24, t, 'estop')}
        <line x1="${col1}" y1="110" x2="${col1}" y2="132" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactFluidSim(col1, 132, 'B2', ['1', '2'], b2Closed, true, 'button', afterB2, t, 'b2')}
        <line x1="${col1}" y1="156" x2="${col1}" y2="178" ${this._wireStyle(afterB2, t)}/>
        ${this._drawContactFluidSim(col1, 178, '1S2', ['1', '2'], s2ClosedNF, true, 'limit', afterS2, t)}

        <line x1="${col1}" y1="202" x2="${col1}" y2="222" ${this._wireStyle(afterS2, t)}/>
        <path d="M ${col1} 212 L ${colSelo} 212 L ${colSelo} 222" ${this._wireStyle(afterS2, t)}/>
        ${this._drawContactFluidSim(col1, 222, 'B1', ['3', '4'], b1Closed, false, 'button', afterS2 && b1Closed, t, 'b1')}
        ${this._drawContactFluidSim(colSelo, 222, 'K1', ['13', '14'], k1, false, 'relay', afterS2 && k1, t)}
        <path d="M ${colSelo} 246 L ${colSelo} 264 L ${col1} 264" ${this._wireStyle(rung1On, t)}/>
        <line x1="${col1}" y1="246" x2="${col1}" y2="296" ${this._wireStyle(rung1On, t)}/>
        ${this._drawCoilFluidSim(col1, 296, 'K1', k1, false, t)}
        <line x1="${col1}" y1="320" x2="${col1}" y2="${busBot}" ${this._wireStyle(k1, t)}/>

        <!-- Coluna 3: K1 (23-24 NA) -> Solenoide Y1 -->
        <line x1="${col2}" y1="${busTop}" x2="${col2}" y2="164" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactFluidSim(col2, 164, 'K1', ['23', '24'], k1, false, 'relay', rung2On, t)}
        <line x1="${col2}" y1="188" x2="${col2}" y2="296" ${this._wireStyle(rung2On, t)}/>
        ${this._drawCoilFluidSim(col2, 296, 'Y1', y1, true, t)}
        <line x1="${col2}" y1="320" x2="${col2}" y2="${busBot}" ${this._wireStyle(y1, t)}/>

        <!-- Coluna 4: K1 (31-32 NF) -> 1S2 -> Solenoide Y2 -->
        <line x1="${col3}" y1="${busTop}" x2="${col3}" y2="164" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactFluidSim(col3, 164, 'K1', ['31', '32'], !k1, true, 'relay', pwr24 && !k1, t)}
        <line x1="${col3}" y1="188" x2="${col3}" y2="222" ${this._wireStyle(pwr24 && !k1, t)}/>
        ${this._drawContactFluidSim(col3, 222, '1S2', ['3', '4'], cA.s2 || y2, false, 'limit', rung3On, t)}
        <line x1="${col3}" y1="246" x2="${col3}" y2="296" ${this._wireStyle(rung3On, t)}/>
        ${this._drawCoilFluidSim(col3, 296, 'Y2', y2, true, t)}
        <line x1="${col3}" y1="320" x2="${col3}" y2="${busBot}" ${this._wireStyle(y2, t)}/>
      </svg>
    `;
  }

  // Circuito 6: Sequência A+ B+ B- A- (FluidSIM Potência à Esquerda + Comando 24 VDC à Direita)
  _buildDualSvg(t) {
    const cA = this.engine.cylA;
    const cB = this.engine.cylB;
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const { y1, y2, y3, y4 } = this.engine.electric;
    const pwr24 = !this.engine.estop;

    const makeSolenoid = (x, y, label, on) => `
      <rect x="${x}" y="${y + 9}" width="28" height="24" fill="${on ? t.solenoidBg : t.card}" stroke="${on ? t.solenoidOn : t.ink}" stroke-width="1.6"/>
      <line x1="${x + 5}" y1="${y + 33}" x2="${x + 23}" y2="${y + 9}" stroke="${on ? t.solenoidOn : t.ink}" stroke-width="1.2"/>
      <text x="${x + 14}" y="${y + 5}" font-size="9.5" font-weight="700" text-anchor="middle" fill="${on ? t.solenoidOn : t.ink}">${label}</text>
    `;

    const pA4 = `M 183 246 L 183 182 L 136 182 L 136 118`;
    const pA2 = `M 207 246 L 207 182 L 294 182 L 294 118`;
    const pB4 = `M 533 246 L 533 182 L 486 182 L 486 118`;
    const pB2 = `M 557 246 L 557 182 L 644 182 L 644 118`;
    const pSup = `M 128 356 L 545 356 L 545 288`;
    const pSupA = `M 195 356 L 195 288`;

    const cx0 = 834;
    const busTop = 74;
    const busBot = 362;
    const cols = [
      { x: 882, num: '1 (A+)', contact: 'B1', act: 'button', closed: y1 || cA.s1, coil: 'Y1', on: y1, action: 'b1' },
      { x: 968, num: '2 (B+)', contact: '1S2', act: 'limit', closed: cA.s2, coil: 'Y3', on: y3, action: '' },
      { x: 1054, num: '3 (B-)', contact: '2S2', act: 'limit', closed: cB.s2, coil: 'Y4', on: y4, action: '' },
      { x: 1140, num: '4 (A-)', contact: '2S1', act: 'limit', closed: cB.s1 && y2, coil: 'Y2', on: y2, action: '' },
    ];

    const rungsHtml = cols
      .map(
        (r) => `
      <text x="${r.x}" y="48" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${r.on ? t.solenoidOn : t.muted}">${r.num}</text>
      <line x1="${r.x}" y1="${busTop}" x2="${r.x}" y2="148" ${this._wireStyle(pwr24, t)}/>
      ${this._drawContactFluidSim(r.x, 148, r.contact, ['3', '4'], r.closed, false, r.act, r.on, t, r.action)}
      <line x1="${r.x}" y1="172" x2="${r.x}" y2="296" ${this._wireStyle(r.on, t)}/>
      ${this._drawCoilFluidSim(r.x, 296, r.coil, r.on, true, t)}
      <line x1="${r.x}" y1="320" x2="${r.x}" y2="${busBot}" ${this._wireStyle(r.on, t)}/>`
      )
      .join('');

    return `
      <svg viewBox="0 0 1206 408" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama Sequência A+ B+ B- A- Padrão FluidSIM">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
          <marker id="arrow-xs" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <text x="20" y="22" font-size="11" font-weight="700" fill="${t.muted}">CIRCUITO PNEUMÁTICO (1A &amp; 2A — FLUIDSIM)</text>
        <line x1="814" y1="12" x2="814" y2="394" stroke="${t.chartGrid}" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="${cx0}" y="22" font-size="11" font-weight="700" fill="${t.solenoidOn}">CIRCUITO DE COMANDO 24 VDC (A+ B+ B- A-)</text>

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

        ${this._drawThrottleValve(136, 152, this.engine.flowRet, 'V2', 'v2', t)}
        ${this._drawThrottleValve(294, 152, this.engine.flowAdv, 'V1', 'v1', t)}

        ${this._drawCylinder(120, 64, cA, '1A', '1S1', '1S2', t)}
        ${this._drawCylinder(470, 64, cB, '2A', '2S1', '2S2', t)}

        ${this._drawValve52(126, 246, cA, makeSolenoid(98, 246, 'Y1', y1), makeSolenoid(218, 246, 'Y2', y2), '1V1 (5/2) ✎', 'v52a', t)}
        ${this._drawValve52(476, 246, cB, makeSolenoid(448, 246, 'Y3', y3), makeSolenoid(568, 246, 'Y4', y4), '2V1 (5/2) ✎', 'v52b', t)}

        ${this._drawFRL(20, 337, t)}

        <rect x="275" y="330" width="230" height="30" rx="6" fill="${t.valveActive}" stroke="${t.airOn}" stroke-width="1.4"/>
        <text x="390" y="349" font-size="11" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.ink}">${this.engine.seqLabel}</text>

        <!-- Painel Comando Elétrico 24 VDC -->
        <rect x="${cx0 - 8}" y="34" width="368" height="352" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>
        <line x1="${cx0 + 6}" y1="${busTop}" x2="1180" y2="${busTop}" stroke="${pwr24 ? '#ef4444' : t.muted}" stroke-width="2.5"/>
        <text x="${cx0 + 6}" y="${busTop - 6}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${pwr24 ? '#ef4444' : t.muted}">+24V</text>
        <line x1="${cx0 + 6}" y1="${busBot}" x2="1180" y2="${busBot}" stroke="${t.airOn}" stroke-width="2.3"/>
        <text x="${cx0 + 6}" y="${busBot + 14}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.airOn}">0V</text>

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
