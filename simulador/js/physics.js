/**
 * Motor de Física Pneumática + Máquinas de Estado de Circuitos ISO 1219-1
 * Modelo principal: Cilindro ISO 15552 Festo DSBC-32-100-PPVA-N3
 * (Ø êmbolo 32 mm, Ø haste 12 mm, curso 100 mm, amortecimento PPV, sensor A)
 */

export const CYLINDER_SPEC = {
  model: 'Festo DSBC-32-100-PPVA-N3',
  standard: 'ISO 15552',
  boreMm: 32,
  rodMm: 12,
  strokeMm: 100,
  efficiency: 0.90,
  cushionZoneMm: 18,
  // Áreas em mm² (1 bar = 0.1 N/mm²)
  areaAdvanceMm2: Math.PI * 16 * 16,               // 804.25 mm²
  areaReturnMm2: Math.PI * (16 * 16 - 6 * 6),      // 691.15 mm²
};

export const CIRCUITS = [
  {
    id: 'direct_52',
    name: '1. Comando Direto — Válvula 5/2 c/ Retorno por Mola',
    shortName: 'Comando Direto 5/2',
    dualCylinder: false,
    electric: false,
    description:
      'Mantenha pressionado B1 (ou tecla 1) para acionar a válvula 5/2 vias e avançar o cilindro DSBC-32-100. Ao soltar, a mola retorna o êmbolo.',
  },
  {
    id: 'indirect_bistable',
    name: '2. Comando Indireto Biestável — Memória 5/2 (B1 Avança / B2 Recua)',
    shortName: 'Indireto Biestável 5/2',
    dualCylinder: false,
    electric: false,
    description:
      'Um pulso em B1 (tecla 1) pilota 14 e avança o cilindro mantendo posição por memória. Um pulso em B2 (tecla 2) pilota 12 e comanda o retorno.',
  },
  {
    id: 'auto_cycle',
    name: '3. Ciclo Automático Contínuo (A+ A-) c/ Fins de Curso S1/S2',
    shortName: 'Ciclo Automático A+ A-',
    dualCylinder: false,
    electric: false,
    description:
      'Ligue o Ciclo Contínuo (ou tecla Espaço). Os sensores magnéticos S1 (0 mm) e S2 (100 mm) invertem automaticamente a válvula 5/2 biestável.',
  },
  {
    id: 'electropneumatic',
    name: '4. Eletropneumática 24 VDC — Solenoides Y1/Y2 + Relé K1 (Selo)',
    shortName: 'Eletropneumática 24 VDC',
    dualCylinder: false,
    electric: true,
    description:
      'Acione B1 (Liga 24 VDC) para energizar o selo K1 e a solenoide Y1 (Avanço). Ao atingir S2, ou ao pulsar B2 (Desliga), Y2 comanda o retorno.',
  },
  {
    id: 'two_hand_safety',
    name: '5. Segurança Bimanual — Válvula "E" (Simultaneidade B1 + B2)',
    shortName: 'Segurança Bimanual (E)',
    dualCylinder: false,
    electric: false,
    description:
      'O cilindro só avança quando B1 (tecla 1) e B2 (tecla 2) são acionados simultaneamente, garantindo que ambas as mãos do operador estejam fora da zona de risco.',
  },
  {
    id: 'sequence_abba',
    name: '6. Sequência Industrial A+ B+ B- A- (Dois Cilindros Festo DSBC)',
    shortName: 'Sequência A+ B+ B- A-',
    dualCylinder: true,
    electric: true,
    description:
      'Sequência eletropneumática clássica com dois cilindros DSBC-32-100: A avança (A+), depois B avança (B+), B recua (B-) e por fim A recua (A-).',
  },
];

function createCylinderState() {
  return {
    pos: 0,       // mm (0..100)
    vel: 0,       // mm/s
    pA: 0,        // bar (câmara traseira / avanço - porta 4)
    pB: 0,        // bar (câmara dianteira / retorno - porta 2)
    valveState: 0, // 0 = repouso (1->2, 4->5) | 1 = acionada (1->4, 2->3)
    spoolAnim: 0,  // interpolação suave 0..1
    forceN: 0,
    s1: true,      // sensor magnético recuado (0 mm)
    s2: false,     // sensor magnético avançado (100 mm)
    inCushion: false,
    stalled: false,
  };
}

export class PneumaticEngine {
  constructor() {
    this.circuitId = 'indirect_bistable';
    this.supplyPressure = 6.0; // bar (FRL)
    this.loadN = 60;           // carga axial externa (N)
    this.flowAdv = 70;         // abertura reguladora avanço (10..100 %)
    this.flowRet = 70;         // abertura reguladora retorno (10..100 %)
    this.ppvEnabled = true;    // amortecimento pneumático PPV ativo
    this.estop = false;        // botão de emergência
    this.paused = false;

    // Entradas do operador
    this.inputs = {
      b1: false,
      b2: false,
      bimanualHold: false,
      cycleOn: false,
    };

    // Estado eletropneumático / sequenciador
    this.electric = {
      k1: false,
      y1: false,
      y2: false,
      y3: false,
      y4: false,
    };

    // Sequência A+ B+ B- A- (0=idle, 1=A+, 2=B+, 3=B-, 4=A-)
    this.seqStep = 0;
    this.seqLabel = 'Repouso';

    this.cylA = createCylinderState();
    this.cylB = createCylinderState();

    this.time = 0;
    this.flowRateNlMin = 0;
    this.cycleCount = 0;
    this._wasExtended = false;

    this.history = [];
    this._sampleAccum = 0;
  }

  getCircuit() {
    return CIRCUITS.find((c) => c.id === this.circuitId) || CIRCUITS[0];
  }

  setCircuit(id) {
    this.circuitId = id;
    this.inputs.b1 = false;
    this.inputs.b2 = false;
    this.inputs.bimanualHold = false;
    this.inputs.cycleOn = false;
    this.electric = { k1: false, y1: false, y2: false, y3: false, y4: false };
    this.seqStep = 0;
    this.seqLabel = 'Repouso';
    this.cylA.valveState = 0;
    this.cylB.valveState = 0;
    this.cylA.pos = 0;
    this.cylA.vel = 0;
    this.cylB.pos = 0;
    this.cylB.vel = 0;
    this.cycleCount = 0;
    this._wasExtended = false;
    this.history = [];
  }

  triggerEstop(active) {
    this.estop = active;
    if (active) {
      this.inputs.cycleOn = false;
      this.inputs.b1 = false;
      this.inputs.b2 = false;
      this.inputs.bimanualHold = false;
      this.electric = { k1: false, y1: false, y2: false, y3: false, y4: false };
      this.seqStep = 0;
      this.seqLabel = 'EMERGÊNCIA';
    } else {
      this.seqLabel = 'Repouso';
    }
  }

  reset() {
    this.estop = false;
    this.setCircuit(this.circuitId);
  }

  getMaxAdvanceForce() {
    return this.supplyPressure * 0.1 * CYLINDER_SPEC.areaAdvanceMm2 * CYLINDER_SPEC.efficiency;
  }

  getMaxReturnForce() {
    return this.supplyPressure * 0.1 * CYLINDER_SPEC.areaReturnMm2 * CYLINDER_SPEC.efficiency;
  }

  step(dt) {
    if (this.paused) return;
    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.time += clampedDt;

    this._evaluateLogic();

    const effectiveSupply = this.estop ? 0 : this.supplyPressure;
    const flowA = this._stepCylinder(this.cylA, effectiveSupply, clampedDt);
    let flowB = 0;
    if (this.getCircuit().dualCylinder) {
      flowB = this._stepCylinder(this.cylB, effectiveSupply, clampedDt);
    } else {
      this.cylB.pos = 0;
      this.cylB.vel = 0;
      this.cylB.pA = 0;
      this.cylB.pB = 0;
      this.cylB.s1 = true;
      this.cylB.s2 = false;
    }

    // Contagem de ciclos completos do cilindro A
    if (this.cylA.s2 && !this._wasExtended) {
      this._wasExtended = true;
    } else if (this.cylA.s1 && this._wasExtended) {
      this._wasExtended = false;
      this.cycleCount += 1;
    }

    // Consumo instantâneo suavizado (NL/min)
    const rawNlMin = flowA + flowB;
    this.flowRateNlMin += (rawNlMin - this.flowRateNlMin) * Math.min(1, clampedDt * 8);

    // Amostragem para o Diagrama Trajeto-Passo (20 Hz)
    this._sampleAccum += clampedDt;
    if (this._sampleAccum >= 0.05) {
      this._sampleAccum = 0;
      this.history.push({
        t: this.time,
        posA: this.cylA.pos,
        posB: this.cylB.pos,
        pA: this.cylA.pA,
        pB: this.cylA.pB,
      });
      if (this.history.length > 220) {
        this.history.shift();
      }
    }
  }

  _evaluateLogic() {
    if (this.estop) {
      this.electric = { k1: false, y1: false, y2: false, y3: false, y4: false };
      this.cylA.valveState = 0;
      this.cylB.valveState = 0;
      return;
    }

    const { b1, b2, bimanualHold, cycleOn } = this.inputs;
    const cA = this.cylA;
    const cB = this.cylB;

    switch (this.circuitId) {
      case 'direct_52': {
        cA.valveState = b1 ? 1 : 0;
        this.seqLabel = b1 ? 'A+ (Avanço Direto)' : 'A- (Retorno Mola)';
        break;
      }

      case 'indirect_bistable': {
        if (b1 && !b2) {
          cA.valveState = 1;
        } else if (b2 && !b1) {
          cA.valveState = 0;
        }
        this.seqLabel = cA.valveState === 1 ? 'Memória 14 → A+' : 'Memória 12 → A-';
        break;
      }

      case 'auto_cycle': {
        if (cycleOn) {
          if (cA.s1) {
            cA.valveState = 1;
          } else if (cA.s2) {
            cA.valveState = 0;
          }
          this.seqLabel = cA.valveState === 1 ? 'Ciclo Auto: A+ (até S2)' : 'Ciclo Auto: A- (até S1)';
        } else {
          if (b1) cA.valveState = 1;
          else if (b2 || cA.s2) cA.valveState = 0;
          this.seqLabel = cA.valveState === 1 ? 'Avanço Manual' : 'Ciclo Parado (S1)';
        }
        break;
      }

      case 'electropneumatic': {
        // Selo elétrico K1: B1 liga, B2 ou S2 desliga
        if (b1 && !b2 && !cA.s2) {
          this.electric.k1 = true;
        }
        if (b2 || cA.s2) {
          this.electric.k1 = false;
        }
        this.electric.y1 = this.electric.k1;
        this.electric.y2 = (!this.electric.k1 && (cA.s2 || b2 || cA.pos > 2));
        if (this.electric.y1) {
          cA.valveState = 1;
          this.seqLabel = '24 VDC: K1+Y1 (Avanço)';
        } else if (b2 || cA.s2) {
          cA.valveState = 0;
          this.seqLabel = '24 VDC: Y2 (Retorno)';
        } else if (cA.s1) {
          this.electric.y2 = false;
          this.seqLabel = '24 VDC: Aguardando B1';
        }
        break;
      }

      case 'two_hand_safety': {
        const bothPressed = (b1 && b2) || bimanualHold;
        cA.valveState = bothPressed ? 1 : 0;
        if (bothPressed) {
          this.seqLabel = 'Válvula E (1∩1): A+ Liberado';
        } else if (b1 || b2) {
          this.seqLabel = 'Bloqueado — Acione B1 e B2 juntos';
        } else {
          this.seqLabel = 'Segurança Bimanual em Repouso';
        }
        break;
      }

      case 'sequence_abba': {
        // Sequência A+ B+ B- A-
        if (this.seqStep === 0 && (b1 || cycleOn)) {
          this.seqStep = 1;
        }
        if (b2) {
          this.inputs.cycleOn = false;
          this.seqStep = 0;
          cA.valveState = 0;
          cB.valveState = 0;
          this.electric = { k1: false, y1: false, y2: true, y3: false, y4: true };
          this.seqLabel = 'Reset Sequência (A- B-)';
          break;
        }

        if (this.seqStep === 1) {
          cA.valveState = 1;
          cB.valveState = 0;
          this.electric = { k1: true, y1: true, y2: false, y3: false, y4: false };
          this.seqLabel = 'Etapa 1/4: A+ (Cilindro A avança)';
          if (cA.s2) this.seqStep = 2;
        } else if (this.seqStep === 2) {
          cA.valveState = 1;
          cB.valveState = 1;
          this.electric = { k1: true, y1: false, y2: false, y3: true, y4: false };
          this.seqLabel = 'Etapa 2/4: B+ (Cilindro B avança)';
          if (cB.s2) this.seqStep = 3;
        } else if (this.seqStep === 3) {
          cA.valveState = 1;
          cB.valveState = 0;
          this.electric = { k1: true, y1: false, y2: false, y3: false, y4: true };
          this.seqLabel = 'Etapa 3/4: B- (Cilindro B recua)';
          if (cB.s1) this.seqStep = 4;
        } else if (this.seqStep === 4) {
          cA.valveState = 0;
          cB.valveState = 0;
          this.electric = { k1: true, y1: false, y2: true, y3: false, y4: false };
          this.seqLabel = 'Etapa 4/4: A- (Cilindro A recua)';
          if (cA.s1) {
            this.seqStep = cycleOn ? 1 : 0;
          }
        } else {
          cA.valveState = 0;
          cB.valveState = 0;
          this.electric = { k1: false, y1: false, y2: false, y3: false, y4: false };
          this.seqLabel = 'Pronto — Inicie Ciclo A+ B+ B- A-';
        }
        break;
      }
    }
  }

  _stepCylinder(cyl, supplyBar, dt) {
    // Interpolação visual do carretel da válvula 5/2
    const targetSpool = cyl.valveState;
    cyl.spoolAnim += (targetSpool - cyl.spoolAnim) * Math.min(1, dt * 18);

    // Pressões alvo nas câmaras A (traseira, porta 4) e B (dianteira, porta 2)
    let targetPA = 0;
    let targetPB = 0;
    if (supplyBar > 0.05) {
      if (cyl.valveState === 1) {
        targetPA = supplyBar;
        targetPB = 0;
      } else {
        targetPA = 0;
        targetPB = supplyBar;
      }
    }

    // Constantes de enchimento / exaustão influenciadas pelas válvulas reguladoras (meter-out)
    const advFactor = Math.max(0.08, this.flowAdv / 100);
    const retFactor = Math.max(0.08, this.flowRet / 100);

    const rateA = targetPA > cyl.pA ? 14 : 6 + 14 * retFactor;
    const rateB = targetPB > cyl.pB ? 14 : 6 + 14 * advFactor;

    cyl.pA += (targetPA - cyl.pA) * Math.min(1, dt * rateA);
    cyl.pB += (targetPB - cyl.pB) * Math.min(1, dt * rateB);

    if (cyl.pA < 0.01) cyl.pA = 0;
    if (cyl.pB < 0.01) cyl.pB = 0;

    // Cálculo das forças pneumáticas (N)
    const fA = cyl.pA * 0.1 * CYLINDER_SPEC.areaAdvanceMm2 * CYLINDER_SPEC.efficiency;
    const fB = cyl.pB * 0.1 * CYLINDER_SPEC.areaReturnMm2 * CYLINDER_SPEC.efficiency;
    const fFriction = 14; // atrito estático das vedações PU (N)

    // Carga externa opõe-se ao avanço (como prensa/elevação)
    const fNet = fA - fB - this.loadN;
    cyl.forceN = Math.max(0, cyl.valveState === 1 ? fA : fB);

    let targetVel = 0;
    cyl.stalled = false;

    if (fNet > fFriction && cyl.pos < CYLINDER_SPEC.strokeMm) {
      // Avanço controlado pela reguladora de exaustão (flowAdv)
      const forceRatio = Math.min(1.6, (fNet - fFriction) / 280);
      targetVel = 240 * advFactor * Math.sqrt(Math.max(0.05, forceRatio));
    } else if (fNet < -fFriction && cyl.pos > 0) {
      // Retorno controlado pela reguladora (flowRet)
      const forceRatio = Math.min(1.6, (-fNet - fFriction) / 280);
      targetVel = -240 * retFactor * Math.sqrt(Math.max(0.05, forceRatio));
    } else if (
      supplyBar > 0.3 &&
      cyl.valveState === 1 &&
      cyl.pos < CYLINDER_SPEC.strokeMm - 1 &&
      fA <= this.loadN + fFriction
    ) {
      cyl.stalled = true;
    }

    // Amortecimento pneumático PPV nos últimos 18 mm de curso
    const nearEndAdv = targetVel > 0 && cyl.pos > CYLINDER_SPEC.strokeMm - CYLINDER_SPEC.cushionZoneMm;
    const nearEndRet = targetVel < 0 && cyl.pos < CYLINDER_SPEC.cushionZoneMm;
    cyl.inCushion = this.ppvEnabled && (nearEndAdv || nearEndRet);

    if (cyl.inCushion) {
      const dist = nearEndAdv
        ? Math.max(0, CYLINDER_SPEC.strokeMm - cyl.pos)
        : Math.max(0, cyl.pos);
      const damp = 0.24 + 0.76 * (dist / CYLINDER_SPEC.cushionZoneMm);
      targetVel *= damp;
    }

    cyl.vel += (targetVel - cyl.vel) * Math.min(1, dt * 16);
    const prevPos = cyl.pos;
    cyl.pos += cyl.vel * dt;

    if (cyl.pos >= CYLINDER_SPEC.strokeMm) {
      cyl.pos = CYLINDER_SPEC.strokeMm;
      cyl.vel = 0;
    } else if (cyl.pos <= 0) {
      cyl.pos = 0;
      cyl.vel = 0;
    }

    // Sensores magnéticos de fim de curso (DSBC-A)
    cyl.s1 = cyl.pos <= 2.5;
    cyl.s2 = cyl.pos >= CYLINDER_SPEC.strokeMm - 2.5;

    // Consumo instantâneo em NL/min
    const deltaMm = Math.abs(cyl.pos - prevPos);
    if (deltaMm > 0.0001 && supplyBar > 0.1) {
      const area = cyl.pos > prevPos ? CYLINDER_SPEC.areaAdvanceMm2 : CYLINDER_SPEC.areaReturnMm2;
      const volLiters = (area * deltaMm) / 1e6; // mm³ -> L
      const normRatio = (supplyBar + 1.013) / 1.013;
      return (volLiters * normRatio / dt) * 60;
    }
    return 0;
  }
}
