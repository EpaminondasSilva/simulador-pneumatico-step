/**
 * Visualizador 3D Interativo (Canvas 2D com projeção perspectiva e ordenação por profundidade)
 * Zero dependências externas (funciona 100% offline).
 *
 * Modos:
 * 1) 'festo' — Montagem 3D parametrizada das 11 peças reais do Festo_DSBC-32-100-PPVA-N3.step,
 *              sincronizada em tempo real com o curso, pressão nas câmaras A/B, sensores S1/S2,
 *              vista em corte (Raio-X) e vista explodida.
 * 2) 'step_cloud' — Visualização 3D interativa (órbita/zoom + bounding box em mm) de qualquer
 *                   arquivo .step/.stp carregado pelo usuário.
 */

export const FESTO_PARTS_META = [
  { id: 'Profile_Barrel_Anodized_Al', label: 'Profile_Barrel_Anodized_Al', desc: 'Camisa perfilada em alumínio anodizado', color: '#94a3b8' },
  { id: 'Rear_End_Cap_DieCast_Al', label: 'Rear_End_Cap_DieCast_Al', desc: 'Tampa traseira em alumínio injetado', color: '#64748b' },
  { id: 'Front_Bearing_Cap_DieCast_Al', label: 'Front_Bearing_Cap_DieCast_Al', desc: 'Tampa dianteira com mancal da haste', color: '#64748b' },
  { id: 'Rod_Wiper_Seal_PU', label: 'Rod_Wiper_Seal_PU', desc: 'Raspador / vedação de poliuretano (PU)', color: '#0086cb' },
  { id: 'Piston_Rod_Stainless_MM12', label: 'Piston_Rod_Stainless_MM12', desc: 'Haste em aço inox Ø12 mm', color: '#e2e8f0' },
  { id: 'Internal_Piston_Ø32', label: 'Internal_Piston_Ø32', desc: 'Êmbolo interno Ø32 mm c/ anel magnético', color: '#1e293b' },
  { id: 'Rear_Cap_Flange_Screws_M6', label: 'Rear_Cap_Flange_Screws_M6', desc: '4x Parafusos flangeados M6 (traseiro)', color: '#475569' },
  { id: 'Front_Cap_Flange_Screws_M6', label: 'Front_Cap_Flange_Screws_M6', desc: '4x Parafusos flangeados M6 (dianteiro)', color: '#475569' },
  { id: 'PPV_Cushioning_Screws', label: 'PPV_Cushioning_Screws', desc: '2x Parafusos de ajuste PPV', color: '#d97706' },
  { id: 'Festo_Nameplate_Badge', label: 'Festo_Nameplate_Badge', desc: 'Plaqueta de identificação Festo', color: '#0284c7' },
  { id: 'Piston_Rod_Hex_Nut_M10x1_25', label: 'Piston_Rod_Hex_Nut_M10x1_25', desc: 'Porca sextavada M10x1,25 da haste', color: '#cbd5e1' },
];

function shadeHex(hex, factor) {
  const clean = hex.replace('#', '');
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

export class Viewer3D {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.engine = engine;

    // Câmera orbital
    this.yaw = -0.58;
    this.pitch = 0.34;
    this.zoom = 1.05;
    this.autoRotate = false;

    // Modos de visualização
    this.cutaway = true;
    this.explode = 0; // 0..1
    this.selectedPart = null;
    this.mode = 'festo'; // 'festo' | 'step_cloud'
    this.customStep = null;

    this._dragging = false;
    this._lastX = 0;
    this._lastY = 0;

    this._bindEvents();
  }

  _bindEvents() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      this._dragging = true;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      c.setPointerCapture(e.pointerId);
    });

    c.addEventListener('pointermove', (e) => {
      if (!this._dragging) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this.yaw += dx * 0.0085;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + dy * 0.0085));
    });

    const stop = () => {
      this._dragging = false;
    };
    c.addEventListener('pointerup', stop);
    c.addEventListener('pointercancel', stop);

    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.92 : 1.08;
        this.zoom = Math.max(0.55, Math.min(2.4, this.zoom * factor));
      },
      { passive: false }
    );

    c.addEventListener('dblclick', () => this.resetCamera());
  }

  resetCamera() {
    this.yaw = -0.58;
    this.pitch = 0.34;
    this.zoom = 1.05;
  }

  setCustomStep(parsedStep) {
    this.customStep = parsedStep;
    this.mode = parsedStep ? 'step_cloud' : 'festo';
    this.resetCamera();
  }

  _project(pt, cx, cy, scale) {
    const [x, y, z] = pt;
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);

    // Rotação Y (yaw)
    const x1 = x * cosY - z * sinY;
    const z1 = x * sinY + z * cosY;

    // Rotação X (pitch)
    const y2 = y * cosP - z1 * sinP;
    const z2 = y * sinP + z1 * cosP;

    const camDist = 620;
    const persp = camDist / (camDist + z2);

    return {
      x: cx + x1 * scale * persp,
      y: cy - y2 * scale * persp,
      z: z2,
      persp,
    };
  }

  _pushBox(faces, partId, cx, cy, cz, sx, sy, sz, baseColor, alpha = 1) {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const v = [
      [cx - hx, cy - hy, cz - hz],
      [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz],
      [cx - hx, cy + hy, cz - hz],
      [cx - hx, cy - hy, cz + hz],
      [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz],
      [cx - hx, cy + hy, cz + hz],
    ];
    const quads = [
      { idx: [0, 1, 2, 3], shade: 0.78 }, // -Z
      { idx: [4, 5, 6, 7], shade: 0.94 }, // +Z
      { idx: [0, 1, 5, 4], shade: 0.65 }, // -Y (bottom)
      { idx: [3, 2, 6, 7], shade: 1.12 }, // +Y (top)
      { idx: [0, 4, 7, 3], shade: 0.84 }, // -X
      { idx: [1, 5, 6, 2], shade: 0.98 }, // +X
    ];

    const isHighlighted = this.selectedPart && this.selectedPart === partId;
    const color = isHighlighted ? '#38bdf8' : baseColor;

    for (const q of quads) {
      faces.push({
        pts: q.idx.map((i) => v[i]),
        color: shadeHex(color, q.shade),
        stroke: isHighlighted ? '#ffffff' : 'rgba(15, 23, 42, 0.35)',
        alpha,
      });
    }
  }

  _pushCylinderX(faces, partId, xStart, xEnd, cy, cz, radius, segments, baseColor, alpha = 1) {
    const isHighlighted = this.selectedPart && this.selectedPart === partId;
    const color = isHighlighted ? '#38bdf8' : baseColor;
    const ring0 = [];
    const ring1 = [];

    for (let i = 0; i < segments; i++) {
      const ang = (i / segments) * Math.PI * 2;
      const py = cy + Math.cos(ang) * radius;
      const pz = cz + Math.sin(ang) * radius;
      ring0.push([xStart, py, pz]);
      ring1.push([xEnd, py, pz]);
    }

    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const midAng = ((i + 0.5) / segments) * Math.PI * 2;
      const shade = 0.72 + 0.36 * ((Math.cos(midAng - 0.5) + 1) * 0.5);
      faces.push({
        pts: [ring0[i], ring1[i], ring1[next], ring0[next]],
        color: shadeHex(color, shade),
        stroke: isHighlighted ? 'rgba(255,255,255,0.6)' : 'rgba(15, 23, 42, 0.16)',
        alpha,
      });
    }

    // Tampas circulares
    faces.push({
      pts: ring0,
      color: shadeHex(color, 0.8),
      stroke: 'rgba(15, 23, 42, 0.25)',
      alpha,
    });
    faces.push({
      pts: ring1,
      color: shadeHex(color, 1.02),
      stroke: 'rgba(15, 23, 42, 0.25)',
      alpha,
    });
  }

  render(dt) {
    const canvas = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (this.autoRotate && !this._dragging) {
      this.yaw += dt * 0.45;
    }

    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    // Piso técnico sutil (referência de orientação)
    this._drawAxesGizmo(ctx, 44, h - 42);

    if (this.mode === 'step_cloud' && this.customStep) {
      this._renderStepCloud(ctx, w, h);
    } else {
      this._renderFestoAssembly(ctx, w, h);
    }
  }

  _drawAxesGizmo(ctx, gx, gy) {
    const len = 22;
    const axes = [
      { v: [len, 0, 0], c: '#ef4444', l: 'X' },
      { v: [0, len, 0], c: '#22c55e', l: 'Y' },
      { v: [0, 0, len], c: '#38bdf8', l: 'Z' },
    ];
    const origin = this._project([0, 0, 0], gx, gy, 1);
    ctx.font = '10px "JetBrains Mono", monospace';
    for (const a of axes) {
      const tip = this._project(a.v, gx, gy, 1);
      ctx.strokeStyle = a.c;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.fillStyle = a.c;
      ctx.fillText(a.l, tip.x + 3, tip.y + 3);
    }
  }

  _renderFestoAssembly(ctx, w, h) {
    const cyl = this.engine.cylA;
    const strokeMm = cyl.pos; // 0..100 mm
    const exp = this.explode; // 0..1

    const faces = [];
    const scale = (Math.min(w, h) / 260) * this.zoom;
    const cx = w * 0.46;
    const cy = h * 0.54;

    // Dimensões reais aproximadas do DSBC-32-100 (escala 1 unidade = 1 mm)
    const barrelLen = 128;
    const barrelHalf = barrelLen / 2; // -64 .. +64
    const capLen = 24;
    const capProfile = 47; // ISO 15552 Ø32 = 47x47 mm

    // Deslocamento do êmbolo dentro da camisa (-48 .. +48 mm)
    const pistonX = -48 + strokeMm * 0.96;

    // 1. Rear_End_Cap_DieCast_Al (Tampa traseira)
    const rearCapOffset = -exp * 46;
    const rearCapCenterX = -barrelHalf - capLen / 2 + rearCapOffset;
    this._pushBox(faces, 'Rear_End_Cap_DieCast_Al', rearCapCenterX, 0, 0, capLen, capProfile, capProfile, '#64748b', 1);

    // 2. Rear_Cap_Flange_Screws_M6 (4 parafusos traseiros)
    const screwOffsetRear = -exp * 76;
    const sOff = 16.5;
    for (const sy of [-sOff, sOff]) {
      for (const sz of [-sOff, sOff]) {
        this._pushCylinderX(
          faces,
          'Rear_Cap_Flange_Screws_M6',
          rearCapCenterX - capLen / 2 - 5 + screwOffsetRear * 0.4,
          rearCapCenterX - capLen / 2 + 2 + screwOffsetRear * 0.4,
          sy,
          sz,
          3.6,
          8,
          '#334155',
          1
        );
      }
    }

    // 3. Front_Bearing_Cap_DieCast_Al (Tampa dianteira)
    const frontCapOffset = exp * 46;
    const frontCapCenterX = barrelHalf + capLen / 2 + frontCapOffset;
    this._pushBox(faces, 'Front_Bearing_Cap_DieCast_Al', frontCapCenterX, 0, 0, capLen, capProfile, capProfile, '#64748b', 1);
    // Colarinho do mancal dianteiro
    this._pushCylinderX(
      faces,
      'Front_Bearing_Cap_DieCast_Al',
      frontCapCenterX + capLen / 2,
      frontCapCenterX + capLen / 2 + 12,
      0,
      0,
      14,
      12,
      '#7b8ca3',
      1
    );

    // 4. Front_Cap_Flange_Screws_M6 (4 parafusos dianteiros)
    const screwOffsetFront = exp * 76;
    for (const sy of [-sOff, sOff]) {
      for (const sz of [-sOff, sOff]) {
        this._pushCylinderX(
          faces,
          'Front_Cap_Flange_Screws_M6',
          frontCapCenterX + capLen / 2 - 2 + screwOffsetFront * 0.4,
          frontCapCenterX + capLen / 2 + 5 + screwOffsetFront * 0.4,
          sy,
          sz,
          3.6,
          8,
          '#334155',
          1
        );
      }
    }

    // 5. Rod_Wiper_Seal_PU (Anel raspador azul Festo)
    const sealX = frontCapCenterX + capLen / 2 + 11 + exp * 22;
    this._pushCylinderX(faces, 'Rod_Wiper_Seal_PU', sealX, sealX + 5, 0, 0, 9.5, 12, '#0086cb', 1);

    // 6. PPV_Cushioning_Screws (Parafusos de amortecimento PPV dourados nas tampas)
    const ppvY = capProfile / 2 + 3 + exp * 18;
    this._pushBox(faces, 'PPV_Cushioning_Screws', rearCapCenterX + 2, ppvY, 8, 6, 7, 6, '#d97706', 1);
    this._pushBox(faces, 'PPV_Cushioning_Screws', frontCapCenterX - 2, ppvY, 8, 6, 7, 6, '#d97706', 1);

    // 7. Ar comprimido interno nas câmaras A e B (visível no modo Corte / Raio-X)
    if (this.cutaway) {
      if (cyl.pA > 0.2 && pistonX - 8 > -barrelHalf + 3) {
        const alphaA = Math.min(0.65, 0.18 + (cyl.pA / 10) * 0.5);
        this._pushCylinderX(faces, 'air_a', -barrelHalf + 2, pistonX - 8, 0, 0, 15.2, 14, '#0ea5e9', alphaA);
      }
      if (cyl.pB > 0.2 && barrelHalf - 3 > pistonX + 8) {
        const alphaB = Math.min(0.65, 0.18 + (cyl.pB / 10) * 0.5);
        this._pushCylinderX(faces, 'air_b', pistonX + 8, barrelHalf - 2, 0, 0, 15.2, 14, '#38bdf8', alphaB);
      }
    }

    // 8. Internal_Piston_Ø32 (Êmbolo interno + anel magnético azul)
    const pistonExpY = exp * 28;
    this._pushCylinderX(faces, 'Internal_Piston_Ø32', pistonX - 8, pistonX + 8, pistonExpY, 0, 16, 16, '#1e293b', 1);
    this._pushCylinderX(faces, 'Internal_Piston_Ø32', pistonX - 3, pistonX + 3, pistonExpY, 0, 16.4, 16, '#0086cb', 1);

    // 9. Piston_Rod_Stainless_MM12 (Haste inox Ø12 mm)
    const rodLen = 148;
    const rodStartX = pistonX + 6;
    const rodEndX = rodStartX + rodLen;
    this._pushCylinderX(faces, 'Piston_Rod_Stainless_MM12', rodStartX, rodEndX, pistonExpY, 0, 6, 12, '#e2e8f0', 1);

    // 10. Piston_Rod_Hex_Nut_M10x1_25 (Porca sextavada na ponta da haste)
    const nutX = rodEndX - 10 + exp * 26;
    this._pushCylinderX(faces, 'Piston_Rod_Hex_Nut_M10x1_25', nutX, nutX + 9, pistonExpY, 0, 9.2, 6, '#cbd5e1', 1);

    // 11. Sensores magnéticos 1S1 e 1S2 na ranhura T superior
    this._pushBox(faces, 'sensor_s1', -46, capProfile / 2 + 2, -6, 16, 6, 7, cyl.s1 ? '#22c55e' : '#334155', 1);
    this._pushBox(faces, 'sensor_s2', 46, capProfile / 2 + 2, -6, 16, 6, 7, cyl.s2 ? '#22c55e' : '#334155', 1);

    // 12. Profile_Barrel_Anodized_Al (Camisa extrudada em alumínio — translúcida em modo Corte)
    const barrelAlpha = this.cutaway ? 0.24 : 0.98;
    this._pushBox(faces, 'Profile_Barrel_Anodized_Al', 0, 0, 0, barrelLen, 43, 43, '#94a3b8', barrelAlpha);

    // 13. Festo_Nameplate_Badge (Plaqueta azul Festo na lateral frontal)
    this._pushBox(
      faces,
      'Festo_Nameplate_Badge',
      -6,
      0,
      22.5 + exp * 24,
      56,
      14,
      1.6,
      '#0086cb',
      this.cutaway ? 0.72 : 1
    );

    // Projeta e ordena faces pelo algoritmo do pintor (mais distante primeiro)
    const projected = faces.map((f) => {
      const p2d = f.pts.map((pt) => this._project(pt, cx, cy, scale));
      const avgZ = p2d.reduce((acc, p) => acc + p.z, 0) / p2d.length;
      return { ...f, p2d, avgZ };
    });

    projected.sort((a, b) => b.avgZ - a.avgZ);

    for (const f of projected) {
      ctx.save();
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = f.color;
      ctx.strokeStyle = f.stroke;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      f.p2d.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Legenda técnica inferior do palco 3D
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = '11px "JetBrains Mono", monospace';
    const cueText = this.selectedPart
      ? `Peça: ${this.selectedPart}`
      : w < 460
        ? `DSBC-32-100 | ${cyl.pos.toFixed(1)}/100 mm • Arraste`
        : `DSBC-32-100-PPVA-N3 | Curso: ${cyl.pos.toFixed(1)}/100 mm | Arraste para orbitar`;
    ctx.fillText(cueText, 82, h - 16);
  }

  _renderStepCloud(ctx, w, h) {
    const st = this.customStep;
    const pts = st.sampledPoints || [];
    const maxDim = Math.max(st.bbox.sizeX, st.bbox.sizeY, st.bbox.sizeZ, 1);
    const scale = ((Math.min(w, h) * 0.56) / maxDim) * this.zoom;
    const cx = w * 0.5;
    const cy = h * 0.52;

    // Desenha Bounding Box em wireframe
    const hx = st.bbox.sizeX / 2;
    const hy = st.bbox.sizeY / 2;
    const hz = st.bbox.sizeZ / 2;
    const corners = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
    ].map((p) => this._project(p, cx, cy, scale));

    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, b] of edges) {
      ctx.moveTo(corners[a].x, corners[a].y);
      ctx.lineTo(corners[b].x, corners[b].y);
    }
    ctx.stroke();

    // Desenha vértices 3D extraídos do arquivo STEP
    const projected = pts.map((p) => this._project(p, cx, cy, scale));
    projected.sort((a, b) => b.z - a.z);

    for (const p of projected) {
      const depthShade = Math.max(0.35, Math.min(1, p.persp));
      ctx.fillStyle = `rgba(56, 189, 248, ${(0.35 + 0.65 * depthShade).toFixed(2)})`;
      ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
    }

    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillText(
      `STEP: ${st.fileName} | ${st.bbox.sizeX} × ${st.bbox.sizeY} × ${st.bbox.sizeZ} mm | ${st.stats.cartesianPoints} vértices`,
      86,
      h - 16
    );
  }
}
