/**
 * Renderizador Interativo de Diagrama Pneumático — Arquitetura em Pirâmide (ISO 1219-2 / FluidSIM)
 * + Circuito de Comando Elétrico 24 VDC (IEC 60617)
 * + Gráfico Trajeto-Passo (Canvas) em tempo real.
 *
 * Hierarquia fixa em Pirâmide (fluxo de energia e sinais de baixo para cima):
 *   NÍVEL 5 — Atuadores (1A, 2A)
 *   NÍVEL 4 — Controle de Velocidade / Fluxo (1V2, 1V3)
 *   NÍVEL 3 — Elementos de Controle Final / Válvulas 5/2 (1V1, 2V1)
 *   NÍVEL 2 — Processamento de Sinais / Lógica (1V4 Válvula "E", Pilotos 14/12)
 *   NÍVEL 1 — Entrada de Sinais / Válvulas 3/2 NF (1S3/B1, 1S4/B2, Fins de Curso)
 *   NÍVEL 0 — Alimentação de Energia (0Z1 — Compressor + FRL)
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
      this.container.innerHTML = this._buildDualPyramidSvg(t);
    } else if (circuit.electric) {
      this.container.innerHTML = this._buildElectropneumaticPyramidSvg(t);
    } else {
      this.container.innerHTML = this._buildPneumaticPyramidSvg(circuit, t);
    }

    this._renderChart(t);
  }

  _lineStyle(pressurized, t, isPilot = false) {
    const dash = isPilot ? ' stroke-dasharray="6 4"' : '';
    if (pressurized) {
      return `stroke="${t.airOn}" stroke-width="${isPilot ? 2.3 : 3}" fill="none" stroke-linecap="round" stroke-linejoin="round"${dash}`;
    }
    return `stroke="${t.airOff}" stroke-width="${isPilot ? 1.7 : 2.1}" fill="none" stroke-linecap="round" stroke-linejoin="round"${dash}`;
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

  /* ---------- Faixas e Etiquetas dos Níveis da Pirâmide ISO 1219-2 ---------- */

  _drawPyramidBands(levels, xStart, xEnd, t) {
    return levels
      .map(
        (lv) => `
      <g class="pyramid-level">
        <line x1="${xStart}" y1="${lv.yTop}" x2="${xEnd}" y2="${lv.yTop}" stroke="${t.chartGrid}" stroke-width="1" stroke-dasharray="4 4"/>
        <rect x="${xStart + 4}" y="${lv.yTop + 6}" width="126" height="28" rx="4" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1"/>
        <text x="${xStart + 10}" y="${lv.yTop + 18}" font-size="8.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.airOn}">${lv.num}</text>
        <text x="${xStart + 10}" y="${lv.yTop + 29}" font-size="8.5" font-weight="600" fill="${t.muted}">${lv.title}</text>
      </g>`
      )
      .join('');
  }

  /* ---------- Silhueta Sutil de Pirâmide (guia visual didático) ---------- */

  _drawPyramidOutline(cx, topY, botY, topHalfW, botHalfW, t) {
    const pts = `${cx - topHalfW},${topY} ${cx + topHalfW},${topY} ${cx + botHalfW},${botY} ${cx - botHalfW},${botY}`;
    return `<polygon points="${pts}" fill="${t.valveActive}" fill-opacity="0.14" stroke="${t.chartGrid}" stroke-width="1" stroke-dasharray="6 4"/>`;
  }

  /* ==========================================================================
     SÍMBOLOS PNEUMÁTICOS PADRÃO FESTO FLUIDSIM (ISO 1219-1)
     ========================================================================== */

  // Nível 5: Cilindro de Dupla Ação com Régua de Distância (1S1 | 1S2) e PPV (FluidSIM)
  _drawCylinder(x, y, cyl, label, s1Label, s2Label, t) {
    const barrelW = 180;
    const barrelH = 44;
    const strokePx = 102;
    const pistonX = x + 15 + (cyl.pos / 100) * strokePx;
    const rodLen = barrelW + 12;
    const rodEndX = pistonX + 10 + rodLen;
    const rulerX0 = x + barrelW + 16;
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

        <!-- Etiqueta oficial do Atuador -->
        <text x="${x}" y="${y - 22}" font-size="11" font-weight="700" fill="${t.ink}">${label} — DSBC-32-100</text>
        <text x="${x + barrelW}" y="${y - 22}" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="end" fill="${t.airOn}">${cyl.pos.toFixed(1)} mm</text>

        <!-- Régua de Distância FluidSIM (1S1 | 1S2) -->
        <line x1="${rulerX0}" y1="${y - 9}" x2="${rulerX1}" y2="${y - 9}" stroke="${t.muted}" stroke-width="1.3"/>
        <line x1="${rulerX0}" y1="${y - 15}" x2="${rulerX0}" y2="${y - 3}" stroke="${s1Col}" stroke-width="${cyl.s1 ? 2.4 : 1.4}"/>
        <line x1="${rulerX1}" y1="${y - 15}" x2="${rulerX1}" y2="${y - 3}" stroke="${s2Col}" stroke-width="${cyl.s2 ? 2.4 : 1.4}"/>
        <text x="${rulerX0}" y="${y - 18}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${s1Col}">${s1Label}</text>
        <text x="${rulerX1}" y="${y - 18}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${s2Col}">${s2Label}</text>
        <polygon points="${rodEndX},${y - 3} ${rodEndX - 3.5},${y - 9} ${rodEndX + 3.5},${y - 9}" fill="${t.airOn}"/>

        <!-- Câmaras pressurizadas -->
        <rect x="${x + 2}" y="${y + 2}" width="${Math.max(0, pistonX - (x + 2))}" height="${barrelH - 4}" fill="${t.airOn}" opacity="${pARatio > 0.05 ? chamberAOp : 0}"/>
        <rect x="${pistonX + 10}" y="${y + 2}" width="${Math.max(0, (x + barrelW - 2) - (pistonX + 10))}" height="${barrelH - 4}" fill="${t.airOn}" opacity="${pBRatio > 0.05 ? chamberBOp : 0}"/>

        <!-- Corpo do cilindro -->
        <rect class="valve-hit-ring" x="${x}" y="${y}" width="${barrelW}" height="${barrelH}" fill="transparent" stroke="${t.ink}" stroke-width="2.1"/>
        <line x1="${x + barrelW}" y1="${y + barrelH / 2 - 4.5}" x2="${x + barrelW}" y2="${y + barrelH / 2 + 4.5}" stroke="${t.card}" stroke-width="3"/>

        <!-- Haste -->
        <rect x="${pistonX + 10}" y="${y + barrelH / 2 - 3.5}" width="${rodLen}" height="7" fill="${t.card}" stroke="${t.ink}" stroke-width="1.5"/>
        <line x1="${rodEndX}" y1="${y + barrelH / 2 - 7}" x2="${rodEndX}" y2="${y + barrelH / 2 + 7}" stroke="${t.ink}" stroke-width="2"/>

        <!-- Êmbolo sólido + Anel magnético -->
        <rect x="${pistonX}" y="${y + 1.5}" width="10" height="${barrelH - 3}" fill="${t.ink}"/>
        <rect x="${pistonX + 3}" y="${y + 4}" width="4" height="${barrelH - 8}" fill="${t.airOn}"/>

        <!-- Amortecimento PPV ajustável -->
        ${this.engine.ppvEnabled ? `
          <rect x="${pistonX - 5}" y="${y + barrelH / 2 - 6}" width="5" height="12" fill="${cyl.inCushion ? '#f59e0b' : t.card}" stroke="${t.ink}" stroke-width="1.1"/>
          <rect x="${pistonX + 10}" y="${y + barrelH / 2 - 6}" width="5" height="12" fill="${cyl.inCushion ? '#f59e0b' : t.card}" stroke="${t.ink}" stroke-width="1.1"/>
          <line x1="${x + 4}" y1="${y + 11}" x2="${x + 18}" y2="${y - 3}" stroke="${t.ink}" stroke-width="1.1" marker-end="url(#arrow-xs)"/>
          <line x1="${x + barrelW - 18}" y1="${y + 11}" x2="${x + barrelW - 4}" y2="${y - 3}" stroke="${t.ink}" stroke-width="1.1" marker-end="url(#arrow-xs)"/>
        ` : ''}

        <!-- Portas G1/8 -->
        <line x1="${x + 16}" y1="${y + barrelH}" x2="${x + 16}" y2="${y + barrelH + 6}" stroke="${t.ink}" stroke-width="1.8"/>
        <line x1="${x + barrelW - 16}" y1="${y + barrelH}" x2="${x + barrelW - 16}" y2="${y + barrelH + 6}" stroke="${t.ink}" stroke-width="1.8"/>
        <text x="${x + 10}" y="${y + barrelH + 11}" font-size="8.5" font-family="JetBrains Mono, monospace" text-anchor="end" fill="${cyl.pA > 0.3 ? t.airOn : t.muted}">${cyl.pA.toFixed(1)}b</text>
        <text x="${x + barrelW - 10}" y="${y + barrelH + 11}" font-size="8.5" font-family="JetBrains Mono, monospace" text-anchor="start" fill="${cyl.pB > 0.3 ? t.airOn : t.muted}">${cyl.pB.toFixed(1)}b</text>
      </g>
    `;
  }

  // Nível 4: Válvula Reguladora de Fluxo Unidirecional (FluidSIM: estrangulador // retenção)
  _drawThrottleValve(x, y, pct, tag, roleLabel, controlId, labelSide, t) {
    const isLeft = labelSide === 'left';
    const tx = isLeft ? x - 26 : x + 26;
    const anchor = isLeft ? 'end' : 'start';
    const hitX = isLeft ? x - 86 : x - 22;
    return `
      <g class="svg-valve-touch" data-valve-control="${controlId}">
        <title>${tag} (${roleLabel} ${pct}%) — toque para ajustar fluxo</title>
        <rect x="${hitX}" y="${y - 18}" width="108" height="36" rx="4" fill="transparent"/>
        <rect class="valve-hit-ring" x="${x - 20}" y="${y - 16}" width="40" height="32" rx="3" fill="${t.card}" stroke="${t.muted}" stroke-width="1.1" stroke-dasharray="3 2"/>
        <line x1="${x}" y1="${y - 16}" x2="${x}" y2="${y - 10}" stroke="${t.ink}" stroke-width="1.5"/>
        <line x1="${x}" y1="${y + 10}" x2="${x}" y2="${y + 16}" stroke="${t.ink}" stroke-width="1.5"/>
        <line x1="${x - 8}" y1="${y - 10}" x2="${x + 9}" y2="${y - 10}" stroke="${t.ink}" stroke-width="1.3"/>
        <line x1="${x - 8}" y1="${y + 10}" x2="${x + 9}" y2="${y + 10}" stroke="${t.ink}" stroke-width="1.3"/>
        <line x1="${x - 8}" y1="${y - 10}" x2="${x - 8}" y2="${y + 10}" stroke="${t.ink}" stroke-width="1.3"/>
        <path d="M ${x - 13} ${y - 6} Q ${x - 9} ${y} ${x - 13} ${y + 6}" fill="none" stroke="${t.ink}" stroke-width="1.4"/>
        <path d="M ${x - 3} ${y - 6} Q ${x - 7} ${y} ${x - 3} ${y + 6}" fill="none" stroke="${t.ink}" stroke-width="1.4"/>
        <line x1="${x - 15}" y1="${y + 7}" x2="${x - 1}" y2="${y - 7}" stroke="${t.airOn}" stroke-width="1.4" marker-end="url(#arrow-xs)"/>

        <!-- Retenção em paralelo -->
        <line x1="${x + 9}" y1="${y - 10}" x2="${x + 9}" y2="${y - 3}" stroke="${t.ink}" stroke-width="1.3"/>
        <line x1="${x + 9}" y1="${y + 3}" x2="${x + 9}" y2="${y + 10}" stroke="${t.ink}" stroke-width="1.3"/>
        <polyline points="${x + 5},${y + 3} ${x + 9},${y - 3} ${x + 13},${y + 3}" fill="none" stroke="${t.ink}" stroke-width="1.4"/>
        <circle cx="${x + 9}" cy="${y + 2}" r="2.7" fill="${t.card}" stroke="${t.ink}" stroke-width="1.3"/>

        <!-- Etiqueta oficial -->
        <text x="${tx}" y="${y - 2}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="${anchor}" fill="${t.ink}">${tag}</text>
        <text x="${tx}" y="${y + 10}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="${anchor}" fill="${t.airOn}">${roleLabel} ${pct}% ✎</text>
      </g>
    `;
  }

  // Nível 3: Válvula Direcional 5/2 Vias (FluidSIM)
  _drawValve52(x, y, cyl, leftActuator, rightActuator, tag, valveControlId, t) {
    const boxW = 46;
    const boxH = 40;
    const active = cyl.valveState === 1;
    const fillLeft = active ? t.valveActive : t.card;
    const fillRight = !active ? t.valveActive : t.card;

    return `
      <g class="svg-valve-touch" data-valve-control="${valveControlId}">
        <title>Válvula Direcional 5/2 vias ${tag} — toque para abrir regulagem</title>
        <rect x="${x}" y="${y - 24}" width="${boxW * 2}" height="${boxH + 38}" rx="4" fill="transparent"/>
        ${leftActuator}

        <rect class="hover-target valve-hit-ring" x="${x}" y="${y}" width="${boxW}" height="${boxH}" fill="${fillLeft}" stroke="${t.ink}" stroke-width="2"/>
        <rect class="hover-target valve-hit-ring" x="${x + boxW}" y="${y}" width="${boxW}" height="${boxH}" fill="${fillRight}" stroke="${t.ink}" stroke-width="2"/>

        <!-- Quadrado Esquerdo (1->4, 2->3, 5 tampado) -->
        <line x1="${x + 23}" y1="${y + boxH - 2}" x2="${x + 11}" y2="${y + 5}" stroke="${active ? t.airOn : t.ink}" stroke-width="1.7" marker-end="url(#arrow-sm)"/>
        <line x1="${x + 35}" y1="${y + 3}" x2="${x + 35}" y2="${y + boxH - 5}" stroke="${t.muted}" stroke-width="1.5" marker-end="url(#arrow-sm)"/>
        <line x1="${x + 11}" y1="${y + boxH}" x2="${x + 11}" y2="${y + boxH - 8}" stroke="${t.ink}" stroke-width="1.5"/>
        <line x1="${x + 7}" y1="${y + boxH - 8}" x2="${x + 15}" y2="${y + boxH - 8}" stroke="${t.ink}" stroke-width="2"/>

        <!-- Quadrado Direito (1->2, 4->5, 3 tampado) -->
        <line x1="${x + boxW + 23}" y1="${y + boxH - 2}" x2="${x + boxW + 35}" y2="${y + 5}" stroke="${!active ? t.airOn : t.ink}" stroke-width="1.7" marker-end="url(#arrow-sm)"/>
        <line x1="${x + boxW + 11}" y1="${y + 3}" x2="${x + boxW + 11}" y2="${y + boxH - 5}" stroke="${t.muted}" stroke-width="1.5" marker-end="url(#arrow-sm)"/>
        <line x1="${x + boxW + 35}" y1="${y + boxH}" x2="${x + boxW + 35}" y2="${y + boxH - 8}" stroke="${t.ink}" stroke-width="1.5"/>
        <line x1="${x + boxW + 31}" y1="${y + boxH - 8}" x2="${x + boxW + 39}" y2="${y + boxH - 8}" stroke="${t.ink}" stroke-width="2"/>

        ${rightActuator}

        <!-- Portas 4, 2, 5, 1, 3 + Silenciadores (posicionados sem cruzar linhas) -->
        <text x="${x + boxW + 7}" y="${y - 4}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="end" fill="${t.muted}">4</text>
        <text x="${x + boxW + 40}" y="${y - 4}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="start" fill="${t.muted}">2</text>
        <text x="${x + boxW + 3}" y="${y + boxH + 12}" font-size="8.5" font-family="JetBrains Mono, monospace" text-anchor="end" fill="${t.muted}">5</text>
        <text x="${x + boxW + 27}" y="${y + boxH + 12}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="start" fill="${t.ink}">1</text>
        <text x="${x + boxW + 43}" y="${y + boxH + 12}" font-size="8.5" font-family="JetBrains Mono, monospace" text-anchor="start" fill="${t.muted}">3</text>

        <polygon points="${x + boxW + 11},${y + boxH + 1} ${x + boxW + 6},${y + boxH + 8} ${x + boxW + 16},${y + boxH + 8}" fill="none" stroke="${t.muted}" stroke-width="1.1"/>
        <polygon points="${x + boxW + 35},${y + boxH + 1} ${x + boxW + 30},${y + boxH + 8} ${x + boxW + 40},${y + boxH + 8}" fill="none" stroke="${t.muted}" stroke-width="1.1"/>

        <!-- Etiqueta oficial da válvula (acima da área de portas e atuadores) -->
        <text x="${x + 22}" y="${y - 16}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.ink}">${tag}</text>
      </g>
    `;
  }

  // Nível 2: Válvula de Simultaneidade "E" (AND — FluidSIM carretel em "H")
  _drawAndValve(x, y, tag, outOn, t) {
    return `
      <g>
        <title>${tag} — Válvula de Simultaneidade "E" (AND)</title>
        <rect x="${x - 30}" y="${y - 13}" width="60" height="26" fill="${outOn ? t.valveActive : t.card}" stroke="${outOn ? t.airOn : t.ink}" stroke-width="1.8"/>
        <line x1="${x - 30}" y1="${y}" x2="${x - 13}" y2="${y}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x + 13}" y1="${y}" x2="${x + 30}" y2="${y}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x - 13}" y1="${y - 8}" x2="${x - 13}" y2="${y + 8}" stroke="${t.ink}" stroke-width="2.2"/>
        <line x1="${x + 13}" y1="${y - 8}" x2="${x + 13}" y2="${y + 8}" stroke="${t.ink}" stroke-width="2.2"/>
        <line x1="${x - 13}" y1="${y}" x2="${x + 13}" y2="${y}" stroke="${t.ink}" stroke-width="1.9"/>
        <line x1="${x}" y1="${y - 13}" x2="${x}" y2="${y}" stroke="${outOn ? t.airOn : t.ink}" stroke-width="1.6"/>
        <text x="${x - 34}" y="${y - 5}" font-size="8" font-family="JetBrains Mono, monospace" text-anchor="end" fill="${t.muted}">1(X)</text>
        <text x="${x + 34}" y="${y - 5}" font-size="8" font-family="JetBrains Mono, monospace" text-anchor="start" fill="${t.muted}">1(Y)</text>
        <text x="${x + 6}" y="${y - 17}" font-size="8" font-family="JetBrains Mono, monospace" fill="${t.muted}">2</text>
        <text x="${x}" y="${y + 23}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${outOn ? t.airOn : t.ink}">${tag}</text>
        <text x="${x}" y="${y + 34}" font-size="8.5" font-family="JetBrains Mono, monospace" font-weight="600" text-anchor="middle" fill="${t.muted}">Válvula "E" (AND)</text>
      </g>
    `;
  }

  // Nível 1: Válvula 3/2 Vias NF com Botão ou Rolete e Retorno por Mola (FluidSIM)
  _drawValve32(x, y, tag, subLabel, action, active, supplyOn, isRoller, t) {
    const w = 32;
    const h = 30;
    const fillL = active ? t.valveActive : t.card;
    const fillR = !active ? t.valveActive : t.card;

    const leftAct = isRoller
      ? `
        <line x1="${x - 14}" y1="${y + 15}" x2="${x}" y2="${y + 15}" stroke="${t.ink}" stroke-width="1.5"/>
        <circle cx="${x - 18}" cy="${y + 15}" r="5" fill="${active ? t.sensorBg : t.card}" stroke="${active ? t.sensorOn : t.ink}" stroke-width="1.6"/>
        <circle cx="${x - 18}" cy="${y + 15}" r="1.5" fill="${t.ink}"/>`
      : `
        <line x1="${x - 14}" y1="${y + 11}" x2="${x}" y2="${y + 11}" stroke="${t.ink}" stroke-width="1.6"/>
        <line x1="${x - 14}" y1="${y + 19}" x2="${x}" y2="${y + 19}" stroke="${t.ink}" stroke-width="1.6"/>
        <path d="M ${x - 14} ${y + 7} A 7 8 0 0 0 ${x - 14} ${y + 23} Z" fill="${active ? t.airOn : t.barrelCap}" stroke="${t.ink}" stroke-width="1.6"/>`;

    return `
      <g class="svg-interactive" data-action="${action}">
        <title>Válvula 3/2 Vias NF ${tag} (${subLabel}) — clique ou segure</title>
        <rect x="${x - 24}" y="${y - 18}" width="${2 * w + 46}" height="${h + 30}" rx="4" fill="transparent"/>
        ${leftAct}

        <rect class="hover-target" x="${x}" y="${y}" width="${w}" height="${h}" fill="${fillL}" stroke="${t.ink}" stroke-width="1.8"/>
        <rect class="hover-target" x="${x + w}" y="${y}" width="${w}" height="${h}" fill="${fillR}" stroke="${t.ink}" stroke-width="1.8"/>

        <!-- Quadrado Esquerdo (Acionada: 1->2, 3 tampado) -->
        <line x1="${x + 10}" y1="${y + h - 2}" x2="${x + 10}" y2="${y + 5}" stroke="${active ? t.airOn : t.ink}" stroke-width="1.6" marker-end="url(#arrow-xs)"/>
        <line x1="${x + 22}" y1="${y + h}" x2="${x + 22}" y2="${y + h - 7}" stroke="${t.ink}" stroke-width="1.4"/>
        <line x1="${x + 18}" y1="${y + h - 7}" x2="${x + 26}" y2="${y + h - 7}" stroke="${t.ink}" stroke-width="1.8"/>

        <!-- Quadrado Direito (Repouso NF: 1 tampado, 2->3) -->
        <line x1="${x + w + 10}" y1="${y + h}" x2="${x + w + 10}" y2="${y + h - 7}" stroke="${t.ink}" stroke-width="1.4"/>
        <line x1="${x + w + 6}" y1="${y + h - 7}" x2="${x + w + 14}" y2="${y + h - 7}" stroke="${t.ink}" stroke-width="1.8"/>
        <line x1="${x + w + 10}" y1="${y + 2}" x2="${x + w + 22}" y2="${y + h - 4}" stroke="${t.muted}" stroke-width="1.5" marker-end="url(#arrow-xs)"/>

        <!-- Mola de retorno -->
        <polyline points="${x + 2 * w},${y + 15} ${x + 2 * w + 4},${y + 9} ${x + 2 * w + 8},${y + 21} ${x + 2 * w + 12},${y + 9} ${x + 2 * w + 16},${y + 21} ${x + 2 * w + 20},${y + 15}" fill="none" stroke="${t.ink}" stroke-width="1.5"/>

        <!-- Portas 2, 1, 3 (à direita dos tubos verticais, sem colisão) -->
        <text x="${x + w + 14}" y="${y - 4}" font-size="8.5" font-family="JetBrains Mono, monospace" fill="${t.muted}">2</text>
        <text x="${x + w + 13}" y="${y + h + 11}" font-size="8.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.ink}">1</text>
        <text x="${x + w + 28}" y="${y + h + 11}" font-size="8.5" font-family="JetBrains Mono, monospace" fill="${t.muted}">3</text>
        <polygon points="${x + w + 22},${y + h + 1} ${x + w + 18},${y + h + 7} ${x + w + 26},${y + h + 7}" fill="none" stroke="${t.muted}" stroke-width="1.1"/>

        <!-- Etiquetas oficiais (acima da válvula, livres da porta 2) -->
        <text x="${x + 14}" y="${y - 12}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${active ? t.airOn : t.ink}">${tag}</text>
        <text x="${x + w + 38}" y="${y + 5}" font-size="8.5" font-family="JetBrains Mono, monospace" fill="${t.muted}">${subLabel}</text>
      </g>
    `;
  }

  // Nível 0 (Base da Pirâmide): Fonte de Ar (△) + Unidade de Conservação FRL (0Z1)
  _drawFRL(x, y, t) {
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const angle = -130 + (this.engine.supplyPressure / 10) * 260;
    const rad = (angle * Math.PI) / 180;
    const nx = x + 68 + Math.sin(rad) * 8;
    const ny = y - 14 - Math.cos(rad) * 8;

    return `
      <g class="svg-valve-touch" data-valve-control="frl">
        <title>0Z1 — Fonte de Ar + Unidade de Conservação FRL — toque para regular Pressão (bar)</title>
        <rect x="${x - 14}" y="${y - 26}" width="260" height="66" rx="4" fill="transparent"/>
        <!-- Triângulo Fonte de Ar Comprimido (FluidSIM) -->
        <polygon points="${x - 10},${y + 28} ${x + 10},${y + 28} ${x},${y + 10}" fill="${supplyOn ? t.valveActive : '#fee2e2'}" stroke="${supplyOn ? t.airOn : '#dc2626'}" stroke-width="2"/>
        <line x1="${x + 5}" y1="${y + 19}" x2="${x + 24}" y2="${y + 19}" ${this._lineStyle(supplyOn, t)}/>

        <!-- Bloco FRL Simplificado FluidSIM -->
        <rect class="valve-hit-ring" x="${x + 24}" y="${y + 2}" width="84" height="34" rx="2" fill="${t.card}" stroke="${t.ink}" stroke-width="1.9"/>
        <line x1="${x + 48}" y1="${y + 2}" x2="${x + 48}" y2="${y + 36}" stroke="${t.ink}" stroke-width="1.3"/>
        <line x1="${x + 36}" y1="${y + 5}" x2="${x + 36}" y2="${y + 33}" stroke="${t.ink}" stroke-width="1.3" stroke-dasharray="3 2"/>
        <polyline points="${x + 31},${y + 28} ${x + 36},${y + 33} ${x + 41},${y + 28}" fill="none" stroke="${t.ink}" stroke-width="1.2"/>
        <line x1="${x + 56}" y1="${y + 27}" x2="${x + 76}" y2="${y + 9}" stroke="${t.ink}" stroke-width="1.5" marker-end="url(#arrow-xs)"/>
        <line x1="${x + 84}" y1="${y + 2}" x2="${x + 84}" y2="${y + 36}" stroke="${t.ink}" stroke-width="1.3"/>
        <line x1="${x + 96}" y1="${y + 4}" x2="${x + 96}" y2="${y + 16}" stroke="${t.ink}" stroke-width="1.8"/>

        <!-- Manômetro Bourdon -->
        <line x1="${x + 68}" y1="${y + 2}" x2="${x + 68}" y2="${y - 3}" stroke="${t.ink}" stroke-width="1.5"/>
        <circle cx="${x + 68}" cy="${y - 14}" r="10.5" fill="${t.card}" stroke="${t.ink}" stroke-width="1.7"/>
        <line x1="${x + 68}" y1="${y - 14}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${supplyOn ? '#ef4444' : t.muted}" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="${x + 68}" cy="${y - 14}" r="1.8" fill="${t.ink}"/>

        <!-- Etiqueta 0Z1 (à direita da linha vertical de saída, sem sobreposição) -->
        <text x="${x + 136}" y="${y + 15}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.ink}">0Z1 • Unidade FRL</text>
        <text x="${x + 136}" y="${y + 29}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${supplyOn ? t.airOn : '#ef4444'}">
          ${this.engine.estop ? 'E-STOP (0.0 bar)' : `${this.engine.supplyPressure.toFixed(1)} bar ✎`}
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

    const blade = closed
      ? `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 24}" stroke="${strokeCol}" stroke-width="2.4"/>`
      : isNF
        ? `<line x1="${x}" y1="${y + 24}" x2="${x + 9}" y2="${y + 3}" stroke="${strokeCol}" stroke-width="1.9"/>`
        : `<line x1="${x}" y1="${y + 24}" x2="${x - 10}" y2="${y + 2}" stroke="${strokeCol}" stroke-width="1.9"/>`;

    const nfHook = isNF
      ? `<line x1="${x - 2}" y1="${y + 5}" x2="${x + 6}" y2="${y + 5}" stroke="${strokeCol}" stroke-width="1.8"/>`
      : '';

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
     CIRCUITOS 1, 2, 3 e 5 — PIRÂMIDE PNEUMÁTICA COMPLETA (NÍVEIS 5 → 0)
     ========================================================================== */

  _buildPneumaticPyramidSvg(circuit, t) {
    const cA = this.engine.cylA;
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const line4On = supplyOn && cA.valveState === 1;
    const line2On = supplyOn && cA.valveState === 0;

    // Eixo central da Pirâmide (x = 460 dentro de viewBox 0..820, deixando 0..136 para etiquetas dos níveis)
    const cx = 460;
    const cylX = cx - 125;      // 335..515 (haste + régua vai até ~633)
    const cylY = 58;
    const port4X = cylX + 16;   // 351
    const port2X = cylX + 164;  // 499

    const lvl4Y = 152;          // Nível 4: Reguladoras 1V2 / 1V3
    const vx = cx - 69;         // 391 (centro da posição de repouso: vx+69 = 460)
    const vy = 224;             // Nível 3: Válvula 5/2 (1V1)
    const lvl2Y = 312;          // Nível 2: Processamento (1V4 AND / Sinais)
    const lvl1Y = 382;          // Nível 1: Entrada de Sinais (1S3/B1 e 1S4/B2)
    const manifoldY = 442;      // Barramento principal de ar (alimentação)
    const frlX = 290;
    const frlY = 468;           // Nível 0: Alimentação 0Z1 (FRL)

    const levels = [
      { num: 'NÍVEL 5', title: 'Atuadores (1A)', yTop: 18 },
      { num: 'NÍVEL 4', title: 'Reg. Fluxo (1V2/1V3)', yTop: 118 },
      { num: 'NÍVEL 3', title: 'Controle 5/2 (1V1)', yTop: 192 },
      { num: 'NÍVEL 2', title: 'Processamento', yTop: 282 },
      { num: 'NÍVEL 1', title: 'Entrada Sinais (3/2)', yTop: 356 },
      { num: 'NÍVEL 0', title: 'Alimentação (0Z1)', yTop: 452 },
    ];

    // Atuadores laterais da válvula 1V1 (Nível 3)
    let leftAct = '';
    let rightAct = '';
    if (circuit.id === 'direct_52') {
      const b1On = this.engine.inputs.b1;
      leftAct = `
        <g class="svg-interactive" data-action="b1">
          <line x1="${vx - 18}" y1="${vy + 15}" x2="${vx}" y2="${vy + 15}" stroke="${t.ink}" stroke-width="1.6"/>
          <line x1="${vx - 18}" y1="${vy + 25}" x2="${vx}" y2="${vy + 25}" stroke="${t.ink}" stroke-width="1.6"/>
          <path d="M ${vx - 18} ${vy + 9} A 9 11 0 0 0 ${vx - 18} ${vy + 31} Z" fill="${b1On ? t.airOn : t.barrelCap}" stroke="${t.ink}" stroke-width="1.7"/>
          <text x="${vx - 14}" y="${vy + 5}" font-size="9.5" font-weight="700" text-anchor="middle" fill="${b1On ? t.airOn : t.ink}">B1</text>
        </g>`;
      rightAct = `<polyline points="${vx + 92},${vy + 20} ${vx + 98},${vy + 12} ${vx + 104},${vy + 28} ${vx + 110},${vy + 12} ${vx + 116},${vy + 28} ${vx + 122},${vy + 20}" fill="none" stroke="${t.ink}" stroke-width="1.7"/>`;
    } else {
      const p14 = this.engine.inputs.b1 || (circuit.id === 'two_hand_safety' && cA.valveState === 1) || (circuit.id === 'auto_cycle' && cA.s1);
      const p12 = this.engine.inputs.b2 || (circuit.id === 'auto_cycle' && cA.s2);
      leftAct = `
        <rect x="${vx - 24}" y="${vy + 10}" width="24" height="20" fill="${p14 ? t.valveActive : t.card}" stroke="${p14 ? t.airOn : t.ink}" stroke-width="1.6"/>
        <polygon points="${vx - 19},${vy + 15} ${vx - 19},${vy + 25} ${vx - 7},${vy + 20}" fill="${p14 ? t.airOn : t.muted}"/>
        <text x="${vx - 12}" y="${vy + 6}" font-size="9" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">14</text>`;
      if (circuit.id === 'two_hand_safety') {
        rightAct = `<polyline points="${vx + 92},${vy + 20} ${vx + 98},${vy + 12} ${vx + 104},${vy + 28} ${vx + 110},${vy + 12} ${vx + 116},${vy + 28} ${vx + 122},${vy + 20}" fill="none" stroke="${t.ink}" stroke-width="1.7"/>`;
      } else {
        rightAct = `
          <rect x="${vx + 92}" y="${vy + 10}" width="24" height="20" fill="${p12 ? t.valveActive : t.card}" stroke="${p12 ? t.airOn : t.ink}" stroke-width="1.6"/>
          <polygon points="${vx + 111},${vy + 15} ${vx + 111},${vy + 25} ${vx + 99},${vy + 20}" fill="${p12 ? t.airOn : t.muted}"/>
          <text x="${vx + 104}" y="${vy + 6}" font-size="9" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">12</text>`;
      }
    }

    // Tubulação de Potência: Nível 3 (1V1) -> Nível 4 (1V2/1V3) -> Nível 5 (1A)
    const p4 = `M ${vx + 57} ${vy} L ${vx + 57} 184 L ${port4X} 184 L ${port4X} ${cylY + 50}`;
    const p2 = `M ${vx + 81} ${vy} L ${vx + 81} 184 L ${port2X} 184 L ${port2X} ${cylY + 50}`;

    // Alimentação da Base (0Z1 Nível 0) -> Manifold -> 1V1 (porta 1 no Nível 3)
    const pFrlOut = `M ${frlX + 108} ${frlY + 19} L ${frlX + 126} ${frlY + 19} L ${frlX + 126} ${manifoldY}`;
    const pMain1V1 = `M ${vx + 69} ${manifoldY} L ${vx + 69} ${vy + 40}`;

    // Níveis 1 e 2 conforme o circuito
    let lowerPyramidHtml = '';

    if (circuit.id === 'direct_52') {
      lowerPyramidHtml = `
        <path d="M ${frlX + 126} ${manifoldY} L ${vx + 69} ${manifoldY}" ${this._lineStyle(supplyOn, t)}/>
        <rect x="${cx - 140}" y="${lvl2Y - 12}" width="280" height="28" rx="5" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.2"/>
        <text x="${cx}" y="${lvl2Y + 6}" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">Comando Direto (sem elemento lógico no Nível 2)</text>
        <rect x="${cx - 170}" y="${lvl1Y}" width="340" height="32" rx="5" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.2"/>
        <text x="${cx}" y="${lvl1Y + 20}" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">Entrada de sinal integrada ao botão B1 na válvula 1V1</text>`;
    } else if (circuit.id === 'indirect_bistable' || circuit.id === 'auto_cycle') {
      const isAuto = circuit.id === 'auto_cycle';
      const b1On = isAuto ? (cA.s1 || this.engine.inputs.b1) : this.engine.inputs.b1;
      const b2On = isAuto ? (cA.s2 || this.engine.inputs.b2) : this.engine.inputs.b2;
      const vLeftX = 240;     // porta 2 = 282, porta 1 = 282
      const vRightX = 590;    // porta 2 = 632, porta 1 = 632
      const pManifold = `M ${vLeftX + 42} ${manifoldY} L ${vRightX + 42} ${manifoldY}`;
      const pSupL = `M ${vLeftX + 42} ${manifoldY} L ${vLeftX + 42} ${lvl1Y + 30}`;
      const pSupR = `M ${vRightX + 42} ${manifoldY} L ${vRightX + 42} ${lvl1Y + 30}`;
      const pPilot14 = `M ${vLeftX + 42} ${lvl1Y} L ${vLeftX + 42} ${vy + 20} L ${vx - 24} ${vy + 20}`;
      const pPilot12 = `M ${vRightX + 42} ${lvl1Y} L ${vRightX + 42} ${vy + 20} L ${vx + 116} ${vy + 20}`;

      lowerPyramidHtml = `
        <!-- Barramento de alimentação Nível 0 -> Nível 1 e Nível 3 -->
        <path d="${pManifold}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pManifold, supplyOn, t)}
        <path d="${pSupL}" ${this._lineStyle(supplyOn, t)}/>
        <path d="${pSupR}" ${this._lineStyle(supplyOn, t)}/>
        <circle cx="${vx + 69}" cy="${manifoldY}" r="3.5" fill="${supplyOn ? t.airOn : t.airOff}"/>
        <circle cx="${frlX + 126}" cy="${manifoldY}" r="3.5" fill="${supplyOn ? t.airOn : t.airOff}"/>

        <!-- Sinais de pilotagem Nível 1 -> Nível 2 -> Nível 3 (sem cruzamentos) -->
        <path d="${pPilot14}" ${this._lineStyle(supplyOn && b1On, t, true)}/>
        <path d="${pPilot12}" ${this._lineStyle(supplyOn && b2On, t, true)}/>

        <!-- Etiqueta Nível 2 -->
        <rect x="${cx - 118}" y="${lvl2Y - 12}" width="236" height="24" rx="4" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1"/>
        <text x="${cx}" y="${lvl2Y + 4}" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="middle" fill="${t.muted}">
          ${isAuto ? 'Realimentação 1S1 (14) / 1S2 (12)' : 'Linhas Piloto Diretas 14 (A+) / 12 (A-)'}
        </text>
        <text x="${vLeftX + 48}" y="${lvl2Y + 4}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" fill="${supplyOn && b1On ? t.airOn : t.muted}">Sinal 14</text>
        <text x="${vRightX + 36}" y="${lvl2Y + 4}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="end" fill="${supplyOn && b2On ? t.airOn : t.muted}">Sinal 12</text>

        <!-- Nível 1: Válvulas 3/2 NF -->
        ${this._drawValve32(vLeftX, lvl1Y, isAuto ? '1S1' : '1S3 (B1)', isAuto ? 'Avanço A+' : 'Botão Av.', 'b1', b1On, supplyOn, isAuto, t)}
        ${this._drawValve32(vRightX, lvl1Y, isAuto ? '1S2' : '1S4 (B2)', isAuto ? 'Retorno A-' : 'Botão Ret.', 'b2', b2On, supplyOn, isAuto, t)}`;
    } else if (circuit.id === 'two_hand_safety') {
      const b1On = this.engine.inputs.b1 || this.engine.inputs.bimanualHold;
      const b2On = this.engine.inputs.b2 || this.engine.inputs.bimanualHold;
      const andOut = supplyOn && b1On && b2On;
      const vLeftX = 240;
      const vRightX = 590;
      const andX = 368; // Centralizada entre pX (282) e alimentação 1V1 (460) — livre de cruzamentos!
      const pManifold = `M ${vLeftX + 42} ${manifoldY} L ${vRightX + 42} ${manifoldY}`;
      const pSupL = `M ${vLeftX + 42} ${manifoldY} L ${vLeftX + 42} ${lvl1Y + 30}`;
      const pSupR = `M ${vRightX + 42} ${manifoldY} L ${vRightX + 42} ${lvl1Y + 30}`;
      const pX = `M ${vLeftX + 42} ${lvl1Y} L ${vLeftX + 42} ${lvl2Y} L ${andX - 30} ${lvl2Y}`;
      const pY = `M ${vRightX + 42} ${lvl1Y} L ${vRightX + 42} ${lvl2Y} L ${andX + 30} ${lvl2Y}`;
      const pAndOut = `M ${andX} ${lvl2Y - 13} L ${andX} ${vy + 20} L ${vx - 24} ${vy + 20}`;

      lowerPyramidHtml = `
        <path d="${pManifold}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pManifold, supplyOn, t)}
        <path d="${pSupL}" ${this._lineStyle(supplyOn, t)}/>
        <path d="${pSupR}" ${this._lineStyle(supplyOn, t)}/>
        <circle cx="${vx + 69}" cy="${manifoldY}" r="3.5" fill="${supplyOn ? t.airOn : t.airOff}"/>
        <circle cx="${frlX + 126}" cy="${manifoldY}" r="3.5" fill="${supplyOn ? t.airOn : t.airOff}"/>

        <!-- Sinais Nível 1 -> Nível 2 (Válvula E) -> Nível 3 (Piloto 14) -->
        <path d="${pX}" ${this._lineStyle(supplyOn && b1On, t, true)}/>
        <path d="${pY}" ${this._lineStyle(supplyOn && b2On, t, true)}/>
        <path d="${pAndOut}" ${this._lineStyle(andOut, t, true)}/>

        <!-- Nível 2: Válvula de Simultaneidade "E" (1V4) -->
        ${this._drawAndValve(andX, lvl2Y, '1V4', andOut, t)}

        <!-- Nível 1: Botoeiras Bimanuais 3/2 NF -->
        ${this._drawValve32(vLeftX, lvl1Y, '1S3 (B1)', 'Mão Esq.', 'b1', b1On, supplyOn, false, t)}
        ${this._drawValve32(vRightX, lvl1Y, '1S4 (B2)', 'Mão Dir.', 'b2', b2On, supplyOn, false, t)}`;
    }

    return `
      <svg viewBox="0 0 820 520" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama Pneumático em Pirâmide ISO 1219-2">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
          <marker id="arrow-xs" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <!-- Guia de Pirâmide + Faixas dos 6 Níveis (ISO 1219-2) -->
        ${this._drawPyramidOutline(cx, 24, 512, 205, 330, t)}
        ${this._drawPyramidBands(levels, 6, 812, t)}

        <!-- Tubulação de potência (Nível 0 -> Nível 3 -> Nível 4 -> Nível 5) -->
        <path d="${pFrlOut}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pFrlOut, supplyOn, t)}
        <path d="${pMain1V1}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pMain1V1, supplyOn, t)}
        <path d="${p4}" ${this._lineStyle(line4On, t)}/>
        ${this._flowOverlay(p4, line4On, t)}
        <path d="${p2}" ${this._lineStyle(line2On, t)}/>
        ${this._flowOverlay(p2, line2On, t)}

        <!-- Nível 5: Atuador -->
        ${this._drawCylinder(cylX, cylY, cA, '1A', '1S1', '1S2', t)}

        <!-- Nível 4: Reguladoras de Fluxo Unidirecionais -->
        ${this._drawThrottleValve(port4X, lvl4Y, this.engine.flowRet, '1V2', 'V2 Ret.', 'v2', 'left', t)}
        ${this._drawThrottleValve(port2X, lvl4Y, this.engine.flowAdv, '1V3', 'V1 Av.', 'v1', 'right', t)}

        <!-- Nível 3: Válvula Direcional 5/2 -->
        ${this._drawValve52(vx, vy, cA, leftAct, rightAct, '1V1 (5/2) ✎', 'v52a', t)}

        <!-- Níveis 2 e 1: Processamento e Entrada de Sinais -->
        ${lowerPyramidHtml}

        <!-- Nível 0: Alimentação (Base da Pirâmide) -->
        ${this._drawFRL(frlX, frlY, t)}
      </svg>
    `;
  }

  /* ==========================================================================
     CIRCUITO 4 — PIRÂMIDE PNEUMÁTICA À ESQUERDA + COMANDO 24 VDC À DIREITA
     ========================================================================== */

  _buildElectropneumaticPyramidSvg(t) {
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

    // Pirâmide Pneumática (x: 0..565)
    const cx = 340;
    const cylX = 215;
    const cylY = 62;
    const port4X = cylX + 16;   // 231
    const port2X = cylX + 164;  // 379
    const lvl4Y = 166;
    const vx = 271;             // porta 1 = vx+69 = 340
    const vy = 266;
    const frlX = 215;
    const frlY = 408;

    const levels = [
      { num: 'NÍVEL 5', title: 'Atuador (1A)', yTop: 22 },
      { num: 'NÍVEL 4', title: 'Reg. Fluxo (1V2/1V3)', yTop: 128 },
      { num: 'NÍVEL 3', title: 'Eletroválvula 5/2', yTop: 224 },
      { num: 'NÍVEL 0', title: 'Alimentação (0Z1)', yTop: 374 },
    ];

    const leftAct = `
      <rect x="${vx - 34}" y="${vy + 8}" width="34" height="24" fill="${y1 ? t.solenoidBg : t.card}" stroke="${y1 ? t.solenoidOn : t.ink}" stroke-width="1.8"/>
      <line x1="${vx - 26}" y1="${vy + 32}" x2="${vx - 10}" y2="${vy + 8}" stroke="${y1 ? t.solenoidOn : t.ink}" stroke-width="1.4"/>
      <text x="${vx - 17}" y="${vy + 4}" font-size="10" font-weight="700" text-anchor="middle" fill="${y1 ? t.solenoidOn : t.ink}">Y1</text>`;
    const rightAct = `
      <rect x="${vx + 92}" y="${vy + 8}" width="34" height="24" fill="${y2 ? t.solenoidBg : t.card}" stroke="${y2 ? t.solenoidOn : t.ink}" stroke-width="1.8"/>
      <line x1="${vx + 100}" y1="${vy + 32}" x2="${vx + 116}" y2="${vy + 8}" stroke="${y2 ? t.solenoidOn : t.ink}" stroke-width="1.4"/>
      <text x="${vx + 109}" y="${vy + 4}" font-size="10" font-weight="700" text-anchor="middle" fill="${y2 ? t.solenoidOn : t.ink}">Y2</text>`;

    const p4 = `M ${vx + 57} ${vy} L ${vx + 57} 206 L ${port4X} 206 L ${port4X} ${cylY + 50}`;
    const p2 = `M ${vx + 81} ${vy} L ${vx + 81} 206 L ${port2X} 206 L ${port2X} ${cylY + 50}`;
    const pSup = `M ${frlX + 108} ${frlY + 19} L ${vx + 69} ${frlY + 19} L ${vx + 69} ${vy + 40}`;

    // Circuito de Comando 24 VDC à Direita (x: 590..980)
    const cx0 = 594;
    const busTop = 78;
    const busBot = 442;
    const col1 = 656;
    const colSelo = 730;
    const col2 = 828;
    const col3 = 918;

    return `
      <svg viewBox="0 0 990 480" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pirâmide Pneumática e Circuito de Comando Elétrico 24 VDC">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
          <marker id="arrow-xs" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <text x="12" y="15" font-size="11" font-weight="700" fill="${t.muted}">PIRÂMIDE PNEUMÁTICA (POTÊNCIA — ISO 1219-2)</text>
        <line x1="576" y1="10" x2="576" y2="468" stroke="${t.chartGrid}" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="${cx0}" y="15" font-size="11" font-weight="700" fill="${t.solenoidOn}">CIRCUITO DE COMANDO 24 VDC (IEC 60617 — FLUIDSIM)</text>

        <!-- Pirâmide Esquerda -->
        ${this._drawPyramidOutline(345, 28, 464, 196, 218, t)}
        ${this._drawPyramidBands(levels, 6, 566, t)}

        <path d="${pSup}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pSup, supplyOn, t)}
        <path d="${p4}" ${this._lineStyle(line4On, t)}/>
        ${this._flowOverlay(p4, line4On, t)}
        <path d="${p2}" ${this._lineStyle(line2On, t)}/>
        ${this._flowOverlay(p2, line2On, t)}

        ${this._drawCylinder(cylX, cylY, cA, '1A', '1S1', '1S2', t)}
        ${this._drawThrottleValve(port4X, lvl4Y, this.engine.flowRet, '1V2', 'V2', 'v2', 'left', t)}
        ${this._drawThrottleValve(port2X, lvl4Y, this.engine.flowAdv, '1V3', 'V1', 'v1', 'right', t)}
        ${this._drawValve52(vx, vy, cA, leftAct, rightAct, '1V1 (5/2) ✎', 'v52a', t)}
        ${this._drawFRL(frlX, frlY, t)}

        <!-- Comando Elétrico 24 VDC à Direita -->
        <rect x="${cx0 - 4}" y="28" width="390" height="436" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>

        <text x="${col1}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.muted}">1</text>
        <text x="${colSelo}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.muted}">2</text>
        <text x="${col2}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.muted}">3</text>
        <text x="${col3}" y="48" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.muted}">4</text>

        <line x1="${cx0 + 10}" y1="${busTop}" x2="964" y2="${busTop}" stroke="${pwr24 ? '#ef4444' : t.muted}" stroke-width="2.5"/>
        <text x="${cx0 + 10}" y="${busTop - 6}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${pwr24 ? '#ef4444' : t.muted}">+24V</text>
        <line x1="${cx0 + 10}" y1="${busBot}" x2="964" y2="${busBot}" stroke="${t.airOn}" stroke-width="2.3"/>
        <text x="${cx0 + 10}" y="${busBot + 14}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${t.airOn}">0V</text>

        <!-- Colunas 1 & 2: Entradas (B0, B2, 1S2, B1) + Selo K1 -> Bobina K1 -->
        <line x1="${col1}" y1="${busTop}" x2="${col1}" y2="96" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactFluidSim(col1, 96, 'B0', ['1', '2'], b0Closed, true, 'estop', pwr24, t, 'estop')}
        <line x1="${col1}" y1="120" x2="${col1}" y2="148" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactFluidSim(col1, 148, 'B2', ['1', '2'], b2Closed, true, 'button', afterB2, t, 'b2')}
        <line x1="${col1}" y1="172" x2="${col1}" y2="200" ${this._wireStyle(afterB2, t)}/>
        ${this._drawContactFluidSim(col1, 200, '1S2', ['1', '2'], s2ClosedNF, true, 'limit', afterS2, t)}

        <line x1="${col1}" y1="224" x2="${col1}" y2="254" ${this._wireStyle(afterS2, t)}/>
        <path d="M ${col1} 240 L ${colSelo} 240 L ${colSelo} 254" ${this._wireStyle(afterS2, t)}/>
        ${this._drawContactFluidSim(col1, 254, 'B1', ['3', '4'], b1Closed, false, 'button', afterS2 && b1Closed, t, 'b1')}
        ${this._drawContactFluidSim(colSelo, 254, 'K1', ['13', '14'], k1, false, 'relay', afterS2 && k1, t)}
        <path d="M ${colSelo} 278 L ${colSelo} 298 L ${col1} 298" ${this._wireStyle(rung1On, t)}/>
        <line x1="${col1}" y1="278" x2="${col1}" y2="366" ${this._wireStyle(rung1On, t)}/>
        ${this._drawCoilFluidSim(col1, 366, 'K1', k1, false, t)}
        <line x1="${col1}" y1="390" x2="${col1}" y2="${busBot}" ${this._wireStyle(k1, t)}/>

        <!-- Coluna 3: K1 (23-24 NA) -> Solenoide Y1 -->
        <line x1="${col2}" y1="${busTop}" x2="${col2}" y2="200" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactFluidSim(col2, 200, 'K1', ['23', '24'], k1, false, 'relay', rung2On, t)}
        <line x1="${col2}" y1="224" x2="${col2}" y2="366" ${this._wireStyle(rung2On, t)}/>
        ${this._drawCoilFluidSim(col2, 366, 'Y1', y1, true, t)}
        <line x1="${col2}" y1="390" x2="${col2}" y2="${busBot}" ${this._wireStyle(y1, t)}/>

        <!-- Coluna 4: K1 (31-32 NF) -> 1S2 -> Solenoide Y2 -->
        <line x1="${col3}" y1="${busTop}" x2="${col3}" y2="200" ${this._wireStyle(pwr24, t)}/>
        ${this._drawContactFluidSim(col3, 200, 'K1', ['31', '32'], !k1, true, 'relay', pwr24 && !k1, t)}
        <line x1="${col3}" y1="224" x2="${col3}" y2="254" ${this._wireStyle(pwr24 && !k1, t)}/>
        ${this._drawContactFluidSim(col3, 254, '1S2', ['3', '4'], cA.s2 || y2, false, 'limit', rung3On, t)}
        <line x1="${col3}" y1="278" x2="${col3}" y2="366" ${this._wireStyle(rung3On, t)}/>
        ${this._drawCoilFluidSim(col3, 366, 'Y2', y2, true, t)}
        <line x1="${col3}" y1="390" x2="${col3}" y2="${busBot}" ${this._wireStyle(y2, t)}/>
      </svg>
    `;
  }

  /* ==========================================================================
     CIRCUITO 6 — PIRÂMIDE DUPLA (1A & 2A) À ESQUERDA + COMANDO 24 VDC À DIREITA
     ========================================================================== */

  _buildDualPyramidSvg(t) {
    const cA = this.engine.cylA;
    const cB = this.engine.cylB;
    const supplyOn = !this.engine.estop && this.engine.supplyPressure > 0.1;
    const { y1, y2, y3, y4 } = this.engine.electric;
    const pwr24 = !this.engine.estop;

    const makeSolenoid = (x, y, label, on) => `
      <rect x="${x}" y="${y + 8}" width="28" height="24" fill="${on ? t.solenoidBg : t.card}" stroke="${on ? t.solenoidOn : t.ink}" stroke-width="1.6"/>
      <line x1="${x + 5}" y1="${y + 32}" x2="${x + 23}" y2="${y + 8}" stroke="${on ? t.solenoidOn : t.ink}" stroke-width="1.2"/>
      <text x="${x + 14}" y="${y + 4}" font-size="9.5" font-weight="700" text-anchor="middle" fill="${on ? t.solenoidOn : t.ink}">${label}</text>
    `;

    // Níveis da Pirâmide Dupla (x: 0..845)
    const levels = [
      { num: 'NÍVEL 5', title: 'Atuadores (1A / 2A)', yTop: 22 },
      { num: 'NÍVEL 4', title: 'Reg. Fluxo (1V2/1V3)', yTop: 128 },
      { num: 'NÍVEL 3', title: 'Controle 5/2 (1V1/2V1)', yTop: 224 },
      { num: 'NÍVEL 0', title: 'Alimentação (0Z1)', yTop: 368 },
    ];

    const cylAX = 165;
    const cylBX = 505;
    const cylY = 62;
    const lvl4Y = 168;
    const vAX = 186;  // porta 1 = 255
    const vBX = 526;  // porta 1 = 595
    const vy = 266;
    const manifoldY = 348;
    const frlX = 290;
    const frlY = 406;

    const pA4 = `M ${vAX + 57} ${vy} L ${vAX + 57} 206 L ${cylAX + 16} 206 L ${cylAX + 16} ${cylY + 50}`;
    const pA2 = `M ${vAX + 81} ${vy} L ${vAX + 81} 206 L ${cylAX + 164} 206 L ${cylAX + 164} ${cylY + 50}`;
    const pB4 = `M ${vBX + 57} ${vy} L ${vBX + 57} 206 L ${cylBX + 16} 206 L ${cylBX + 16} ${cylY + 50}`;
    const pB2 = `M ${vBX + 81} ${vy} L ${vBX + 81} 206 L ${cylBX + 164} 206 L ${cylBX + 164} ${cylY + 50}`;

    const pFrl = `M ${frlX + 108} ${frlY + 19} L ${frlX + 126} ${frlY + 19} L ${frlX + 126} ${manifoldY}`;
    const pMan = `M ${vAX + 69} ${manifoldY} L ${vBX + 69} ${manifoldY}`;
    const pSupA = `M ${vAX + 69} ${manifoldY} L ${vAX + 69} ${vy + 40}`;
    const pSupB = `M ${vBX + 69} ${manifoldY} L ${vBX + 69} ${vy + 40}`;

    // Circuito de Comando 24 VDC à Direita (x: 868..1240)
    const cx0 = 876;
    const busTop = 78;
    const busBot = 442;
    const cols = [
      { x: 924, num: '1 (A+)', contact: 'B1', act: 'button', closed: y1 || cA.s1, coil: 'Y1', on: y1, action: 'b1' },
      { x: 1008, num: '2 (B+)', contact: '1S2', act: 'limit', closed: cA.s2, coil: 'Y3', on: y3, action: '' },
      { x: 1092, num: '3 (B-)', contact: '2S2', act: 'limit', closed: cB.s2, coil: 'Y4', on: y4, action: '' },
      { x: 1176, num: '4 (A-)', contact: '2S1', act: 'limit', closed: cB.s1 && y2, coil: 'Y2', on: y2, action: '' },
    ];

    const rungsHtml = cols
      .map(
        (r) => `
      <text x="${r.x}" y="48" font-size="9" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${r.on ? t.solenoidOn : t.muted}">${r.num}</text>
      <line x1="${r.x}" y1="${busTop}" x2="${r.x}" y2="184" ${this._wireStyle(pwr24, t)}/>
      ${this._drawContactFluidSim(r.x, 184, r.contact, ['3', '4'], r.closed, false, r.act, r.on, t, r.action)}
      <line x1="${r.x}" y1="208" x2="${r.x}" y2="366" ${this._wireStyle(r.on, t)}/>
      ${this._drawCoilFluidSim(r.x, 366, r.coil, r.on, true, t)}
      <line x1="${r.x}" y1="390" x2="${r.x}" y2="${busBot}" ${this._wireStyle(r.on, t)}/>`
      )
      .join('');

    return `
      <svg viewBox="0 0 1244 480" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pirâmide Pneumática Dupla (A+ B+ B- A-) e Circuito de Comando 24 VDC">
        <defs>
          <marker id="arrow-sm" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
          <marker id="arrow-xs" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/>
          </marker>
        </defs>

        <text x="12" y="15" font-size="11" font-weight="700" fill="${t.muted}">PIRÂMIDE PNEUMÁTICA (1A &amp; 2A — ISO 1219-2 / FLUIDSIM)</text>
        <line x1="854" y1="10" x2="854" y2="468" stroke="${t.chartGrid}" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="${cx0}" y="15" font-size="11" font-weight="700" fill="${t.solenoidOn}">CIRCUITO DE COMANDO 24 VDC (A+ B+ B- A-)</text>

        ${this._drawPyramidBands(levels, 6, 844, t)}

        <path d="${pFrl}" ${this._lineStyle(supplyOn, t)}/>
        <path d="${pMan}" ${this._lineStyle(supplyOn, t)}/>
        ${this._flowOverlay(pMan, supplyOn, t)}
        <path d="${pSupA}" ${this._lineStyle(supplyOn, t)}/>
        <path d="${pSupB}" ${this._lineStyle(supplyOn, t)}/>
        <circle cx="${frlX + 126}" cy="${manifoldY}" r="3.5" fill="${supplyOn ? t.airOn : t.airOff}"/>

        <path d="${pA4}" ${this._lineStyle(supplyOn && cA.valveState === 1, t)}/>
        ${this._flowOverlay(pA4, supplyOn && cA.valveState === 1, t)}
        <path d="${pA2}" ${this._lineStyle(supplyOn && cA.valveState === 0, t)}/>
        ${this._flowOverlay(pA2, supplyOn && cA.valveState === 0, t)}
        <path d="${pB4}" ${this._lineStyle(supplyOn && cB.valveState === 1, t)}/>
        ${this._flowOverlay(pB4, supplyOn && cB.valveState === 1, t)}
        <path d="${pB2}" ${this._lineStyle(supplyOn && cB.valveState === 0, t)}/>
        ${this._flowOverlay(pB2, supplyOn && cB.valveState === 0, t)}

        <!-- Nível 5: Atuadores 1A e 2A -->
        ${this._drawCylinder(cylAX, cylY, cA, '1A', '1S1', '1S2', t)}
        ${this._drawCylinder(cylBX, cylY, cB, '2A', '2S1', '2S2', t)}

        <!-- Nível 4: Reguladoras 1V2 / 1V3 -->
        ${this._drawThrottleValve(cylAX + 16, lvl4Y, this.engine.flowRet, '1V2', 'V2', 'v2', 'left', t)}
        ${this._drawThrottleValve(cylAX + 164, lvl4Y, this.engine.flowAdv, '1V3', 'V1', 'v1', 'right', t)}

        <!-- Nível 3: Eletroválvulas 5/2 -->
        ${this._drawValve52(vAX, vy, cA, makeSolenoid(vAX - 28, vy, 'Y1', y1), makeSolenoid(vAX + 92, vy, 'Y2', y2), '1V1 (5/2) ✎', 'v52a', t)}
        ${this._drawValve52(vBX, vy, cB, makeSolenoid(vBX - 28, vy, 'Y3', y3), makeSolenoid(vBX + 92, vy, 'Y4', y4), '2V1 (5/2) ✎', 'v52b', t)}

        <!-- Nível 0: Base de Alimentação + Status Sequência -->
        ${this._drawFRL(frlX, frlY, t)}
        <rect x="560" y="408" width="256" height="30" rx="6" fill="${t.valveActive}" stroke="${t.airOn}" stroke-width="1.4"/>
        <text x="688" y="427" font-size="10.5" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle" fill="${t.ink}">${this.engine.seqLabel}</text>

        <!-- Painel Comando Elétrico 24 VDC -->
        <rect x="${cx0 - 8}" y="28" width="366" height="436" rx="8" fill="${t.card}" stroke="${t.chartGrid}" stroke-width="1.4"/>
        <line x1="${cx0 + 6}" y1="${busTop}" x2="1216" y2="${busTop}" stroke="${pwr24 ? '#ef4444' : t.muted}" stroke-width="2.5"/>
        <text x="${cx0 + 6}" y="${busTop - 6}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="${pwr24 ? '#ef4444' : t.muted}">+24V</text>
        <line x1="${cx0 + 6}" y1="${busBot}" x2="1216" y2="${busBot}" stroke="${t.airOn}" stroke-width="2.3"/>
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
