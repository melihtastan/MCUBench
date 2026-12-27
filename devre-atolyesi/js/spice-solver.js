/* Devre Atölyesi — SPICE MNA (Modified Nodal Analysis) & Geçici Rejim (Transient) Çözücü */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  // SI birim ayrıştırıcı ("100uF", "100µF", "10mH", "470nF", "2.2k", sayı vb.)
  DA.parseSIValue = function (val, fallback) {
    if (typeof val === 'number' && isFinite(val)) return val;
    if (val == null) return fallback;
    const s = String(val).trim().replace(',', '.');
    const m = s.match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*([pnuµmkMG]?)/i);
    if (!m) return fallback;
    const num = parseFloat(m[1]);
    if (!isFinite(num)) return fallback;
    const prefix = m[2];
    const mult = {
      'p': 1e-12,
      'n': 1e-9,
      'u': 1e-6,
      'µ': 1e-6,
      'μ': 1e-6,
      'm': 1e-3,
      'k': 1e3,
      'K': 1e3,
      'M': 1e6,
      'G': 1e9
    };
    return num * (mult[prefix] || 1);
  };

  // Kısmi pivotlamalı Gauss eliminasyonu: A * x = b (A boyutu n x n)
  function solveLinearSystem(A, b, n) {
    const M = new Array(n);
    const rhs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      M[i] = new Float64Array(A[i]);
      rhs[i] = b[i];
    }

    for (let col = 0; col < n; col++) {
      let pivotRow = col;
      let maxVal = Math.abs(M[col][col]);
      for (let r = col + 1; r < n; r++) {
        const av = Math.abs(M[r][col]);
        if (av > maxVal) { maxVal = av; pivotRow = r; }
      }
      if (maxVal < 1e-15) {
        M[col][col] = 1e-12;
        continue;
      }
      if (pivotRow !== col) {
        const tmpRow = M[col]; M[col] = M[pivotRow]; M[pivotRow] = tmpRow;
        const tmpB = rhs[col]; rhs[col] = rhs[pivotRow]; rhs[pivotRow] = tmpB;
      }
      const piv = M[col][col];
      for (let r = col + 1; r < n; r++) {
        const factor = M[r][col] / piv;
        if (Math.abs(factor) < 1e-16) continue;
        M[r][col] = 0;
        const rowR = M[r];
        const rowC = M[col];
        for (let c = col + 1; c < n; c++) {
          rowR[c] -= factor * rowC[c];
        }
        rhs[r] -= factor * rhs[col];
      }
    }

    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let sum = rhs[i];
      const rowI = M[i];
      for (let c = i + 1; c < n; c++) sum -= rowI[c] * x[c];
      const diag = rowI[i];
      x[i] = Math.abs(diag) > 1e-15 ? (sum / diag) : 0;
      if (!isFinite(x[i])) x[i] = 0;
    }
    return x;
  }

  // Yumuşak doğrusal olmayan Diyot / LED / Zener I-V modeli ve türevi (Newton-Raphson)
  function evalDiodeIV(vd, vf, ron, vz, rz) {
    // İleri yön: düzgün geçişli softplus-lineer + Shockley diz karakteristiği
    const vt = 0.055; // sayısal kararlılık için termal geçiş genişliği
    const gOff = 1e-9;
    let I = vd * gOff;
    let G = gOff;

    // İleri iletim (vd > vf civarı)
    const xFwd = (vd - vf) / vt;
    if (xFwd > 20) {
      const iFwd = (vd - vf) / ron;
      I += iFwd;
      G += 1 / ron;
    } else if (xFwd > -18) {
      const ex = Math.exp(xFwd);
      const soft = vt * Math.log(1 + ex);
      const sig = ex / (1 + ex);
      I += soft / ron;
      G += sig / ron;
    }

    // Zener ters kırılım (vd < -vz)
    if (vz > 0) {
      const xRev = (-vd - vz) / vt;
      const rRev = rz || 5;
      if (xRev > 20) {
        I -= (-vd - vz) / rRev;
        G += 1 / rRev;
      } else if (xRev > -18) {
        const ex = Math.exp(xRev);
        const soft = vt * Math.log(1 + ex);
        const sig = ex / (1 + ex);
        I -= soft / rRev;
        G += sig / rRev;
      }
    }
    return { I, G };
  }

  class SpiceSolver {
    constructor() {
      // Geçici rejim (transient) bellek durumları
      this.capState = {}; // compId -> { vPrev, iNow }
      this.indState = {}; // compId -> { iPrev, vNow }
      this.lastNetV = {}; // netId -> son bilinen gerilim (NR başlangıç tahmini)
      this.branchCurrents = {}; // compId -> Amper
    }

    reset() {
      this.capState = {};
      this.indState = {};
      this.lastNetV = {};
      this.branchCurrents = {};
    }

    /**
     * MNA + Newton-Raphson + Backward Euler alt-adımlı geçici rejim çözücüsü.
     * @param {object} ctx
     *   - circuit, catalog, nl, fixedV, weakPull, edges, dtMs, simTimeMs, isPoweredFn
     * @returns {{ netV: object, branchCurrents: object, hasReactive: boolean }}
     */
    solve(ctx) {
      const { circuit, catalog, nl, fixedV, weakPull, edges, dtMs, isPoweredFn } = ctx;
      const comps = circuit.components || [];

      // 1. Reaktif (C/L) ve doğrusal olmayan (Diyot/LED/Zener/BJT/MOSFET/OpAmp/Shifter) elemanları topla
      const capacitors = [];
      const inductors = [];
      const diodes = [];
      const activeComps = [];

      for (const c of comps) {
        const def = catalog[c.type];
        if (!def) continue;
        if (def.simKind === 'capacitor') {
          const pA = def.pins[0] ? def.pins[0].id : 'P1';
          const pB = def.pins[1] ? def.pins[1].id : 'P2';
          const na = nl.pinToNet.get(DA.pinKey(c.id, pA));
          const nb = nl.pinToNet.get(DA.pinKey(c.id, pB));
          if (na && nb && na !== nb) {
            const C = DA.parseSIValue(c.props && c.props.capacitance, c.type === 'capacitor_elec' ? 100e-6 : 100e-9);
            if (!this.capState[c.id]) this.capState[c.id] = { vPrev: 0, iNow: 0 };
            capacitors.push({ compId: c.id, a: na, b: nb, C: Math.max(1e-12, C) });
          }
        } else if (def.simKind === 'inductor' || c.type === 'inductor') {
          const na = nl.pinToNet.get(DA.pinKey(c.id, 'P1'));
          const nb = nl.pinToNet.get(DA.pinKey(c.id, 'P2'));
          if (na && nb && na !== nb) {
            const L = DA.parseSIValue(c.props && c.props.inductance, 10e-3);
            if (!this.indState[c.id]) this.indState[c.id] = { iPrev: 0, vNow: 0 };
            inductors.push({ compId: c.id, a: na, b: nb, L: Math.max(1e-9, L) });
          }
        } else if (def.simKind === 'led') {
          const na = nl.pinToNet.get(DA.pinKey(c.id, 'A'));
          const nb = nl.pinToNet.get(DA.pinKey(c.id, 'K'));
          if (na && nb && na !== nb) {
            const colKey = (c.props && c.props.color) || 'red';
            const vf = (DA.LED_COLORS[colKey] && DA.LED_COLORS[colKey].vf) || 2.0;
            diodes.push({ compId: c.id, a: na, b: nb, vf, ron: 25, vz: 0, rz: 0, kind: 'led' });
          }
        } else if (def.simKind === 'diode' || def.simKind === 'pc817') {
          const na = nl.pinToNet.get(DA.pinKey(c.id, 'A'));
          const nb = nl.pinToNet.get(DA.pinKey(c.id, 'K'));
          if (na && nb && na !== nb) {
            let vf = 0.7, ron = 5, vz = 0;
            if (c.type === 'diode_schottky') { vf = 0.3; ron = 3; }
            else if (c.type === 'zener_diode') { vf = 0.7; ron = 5; vz = Number((c.props && c.props.zenerVoltage) || 5.1); }
            else if (def.simKind === 'pc817') { vf = 1.2; ron = 30; }
            diodes.push({ compId: c.id, a: na, b: nb, vf, ron, vz, rz: 5, kind: def.simKind });
          }
        } else if (def.simKind === 'npn') {
          const nb = nl.pinToNet.get(DA.pinKey(c.id, 'B'));
          const ne = nl.pinToNet.get(DA.pinKey(c.id, 'E'));
          if (nb && ne && nb !== ne) {
            diodes.push({ compId: c.id + ':be', a: nb, b: ne, vf: 0.65, ron: 400, vz: 0, rz: 0, kind: 'bjt_be' });
          }
          activeComps.push({ comp: c, def });
        } else if (def.simKind === 'pnp') {
          const nb = nl.pinToNet.get(DA.pinKey(c.id, 'B'));
          const ne = nl.pinToNet.get(DA.pinKey(c.id, 'E'));
          if (nb && ne && nb !== ne) {
            diodes.push({ compId: c.id + ':eb', a: ne, b: nb, vf: 0.65, ron: 400, vz: 0, rz: 0, kind: 'bjt_eb' });
          }
          activeComps.push({ comp: c, def });
        } else if (def.simKind === 'nmos' || def.simKind === 'pmos' || def.simKind === 'lm393' || def.simKind === 'lm358' || def.simKind === 'level_shifter') {
          activeComps.push({ comp: c, def });
        }
        if (def.simKind === 'pc817') {
          activeComps.push({ comp: c, def });
        }
      }

      // Lineer (yönsüz) kenarlar
      const linearEdges = edges.filter(e => !e.directed);

      // 2. Sabit kaynaklardan (veya weakPull/aktif sürücülerden) erişilebilir bilinmeyen düğümleri bul
      const adj = new Map();
      const linkNets = (a, b) => {
        if (!a || !b || a === b) return;
        if (!adj.has(a)) adj.set(a, []);
        if (!adj.has(b)) adj.set(b, []);
        adj.get(a).push(b);
        adj.get(b).push(a);
      };
      for (const e of linearEdges) linkNets(e.a, e.b);
      for (const c of capacitors) linkNets(c.a, c.b);
      for (const l of inductors) linkNets(l.a, l.b);
      for (const d of diodes) linkNets(d.a, d.b);
      for (const ac of activeComps) {
        const pins = ac.def.pins.map(p => nl.pinToNet.get(DA.pinKey(ac.comp.id, p.id))).filter(Boolean);
        for (let i = 1; i < pins.length; i++) linkNets(pins[0], pins[i]);
      }

      const reachable = new Set();
      const queue = [];
      for (const nid in fixedV) {
        if (fixedV[nid] != null) { reachable.add(nid); queue.push(nid); }
      }
      for (const nid in weakPull) {
        if (!reachable.has(nid)) { reachable.add(nid); queue.push(nid); }
      }
      while (queue.length > 0) {
        const cur = queue.shift();
        const nbrs = adj.get(cur);
        if (!nbrs) continue;
        for (const nx of nbrs) {
          if (!reachable.has(nx)) { reachable.add(nx); queue.push(nx); }
        }
      }

      // Bilinmeyen düğüm indeksleri (fixedV olmayan erişilebilir netler)
      const unknownNets = [];
      const netIdx = new Map();
      for (const n of nl.allNets) {
        if (fixedV[n.id] == null && reachable.has(n.id)) {
          netIdx.set(n.id, unknownNets.length);
          unknownNets.push(n.id);
        }
      }

      const netV = {};
      for (const n of nl.allNets) {
        if (fixedV[n.id] != null) netV[n.id] = fixedV[n.id];
        else if (netIdx.has(n.id)) netV[n.id] = this.lastNetV[n.id] != null ? this.lastNetV[n.id] : 0;
        else netV[n.id] = null;
      }

      const hasReactive = capacitors.length > 0 || inductors.length > 0;
      const nUnknown = unknownNets.length;

      if (nUnknown === 0) {
        // Tüm düğümler sabit; yine de C/L/diyot akımlarını güncelle
        const dtSec = dtMs > 0 ? (dtMs / 1000) : 0;
        for (const cap of capacitors) {
          const vNow = (netV[cap.a] || 0) - (netV[cap.b] || 0);
          const iNow = dtSec > 0 ? cap.C * (vNow - this.capState[cap.compId].vPrev) / dtSec : 0;
          this.capState[cap.compId] = { vPrev: vNow, iNow };
          this.branchCurrents[cap.compId] = iNow;
        }
        for (const ind of inductors) {
          const vNow = (netV[ind.a] || 0) - (netV[ind.b] || 0);
          const rSer = 0.5;
          const iPrev = this.indState[ind.compId].iPrev;
          const iNext = dtSec > 0 ? (iPrev * (ind.L / dtSec) + vNow) / (rSer + ind.L / dtSec) : iPrev;
          this.indState[ind.compId] = { iPrev: iNext, vNow };
          this.branchCurrents[ind.compId] = iNext;
        }
        for (const d of diodes) {
          const vd = (netV[d.a] || 0) - (netV[d.b] || 0);
          this.branchCurrents[d.compId] = evalDiodeIV(vd, d.vf, d.ron, d.vz, d.rz).I;
        }
        for (const e of linearEdges) {
          if (netV[e.a] != null && netV[e.b] != null) {
            this.branchCurrents[e.compId] = (netV[e.a] - netV[e.b]) * e.g;
          }
        }
        return { netV, branchCurrents: this.branchCurrents, hasReactive };
      }

      // 3. Alt-adımlı geçici rejim (sub-stepping) — RC/RL/RLC için yüksek doğruluk
      const totalDtSec = dtMs > 0 ? (dtMs / 1000) : 0;
      const subSteps = (hasReactive && totalDtSec > 0) ? 8 : 1;
      const h = totalDtSec / subSteps;

      const isNonlinear = diodes.length > 0 || activeComps.length > 0;
      const maxNR = isNonlinear ? 18 : 1;

      const A = new Array(nUnknown);
      for (let i = 0; i < nUnknown; i++) A[i] = new Float64Array(nUnknown);
      const bVec = new Float64Array(nUnknown);

      const stampConductance = (na, nb, g) => {
        if (g <= 0 || !isFinite(g)) return;
        const ia = netIdx.get(na);
        const ib = netIdx.get(nb);
        const vaFixed = ia == null ? fixedV[na] : null;
        const vbFixed = ib == null ? fixedV[nb] : null;
        if (ia != null) {
          A[ia][ia] += g;
          if (ib != null) A[ia][ib] -= g;
          else if (vbFixed != null) bVec[ia] += g * vbFixed;
        }
        if (ib != null) {
          A[ib][ib] += g;
          if (ia != null) A[ib][ia] -= g;
          else if (vaFixed != null) bVec[ib] += g * vaFixed;
        }
      };

      // Akım kaynağı: a'dan b'ye doğru I akımı akar (a'dan çıkar, b'ye girer)
      const stampCurrent = (na, nb, currentAtoB) => {
        if (!isFinite(currentAtoB) || currentAtoB === 0) return;
        const ia = netIdx.get(na);
        const ib = netIdx.get(nb);
        if (ia != null) bVec[ia] -= currentAtoB;
        if (ib != null) bVec[ib] += currentAtoB;
      };

      // Tek bir düğümü hedef gerilime (vTarget) seri iletkenlik g ile süren Norton eşdeğeri
      const stampTheveninNode = (nid, g, vTarget) => {
        const idx = netIdx.get(nid);
        if (idx == null || g <= 0 || !isFinite(vTarget)) return;
        A[idx][idx] += g;
        bVec[idx] += g * vTarget;
      };

      for (let step = 0; step < subSteps; step++) {
        for (let nr = 0; nr < maxNR; nr++) {
          // Matrisi ve sağ tarafı sıfırla
          for (let i = 0; i < nUnknown; i++) {
            A[i].fill(0);
            A[i][i] = 1e-11; // Gmin: tekil ada koruması
            bVec[i] = 0;
          }

          // Weak pull-up / pull-down
          for (const nid in weakPull) {
            const idx = netIdx.get(nid);
            if (idx == null) continue;
            A[idx][idx] += weakPull[nid].sumG;
            bVec[idx] += weakPull[nid].sumGV;
          }

          // Lineer dallar (direnç, pot, LDR, motor sargısı)
          for (const e of linearEdges) {
            stampConductance(e.a, e.b, e.g);
          }

          // Kondansatörler (Backward Euler: Gc = C/h, Ieq = Gc * Vprev, akım b->a)
          for (const cap of capacitors) {
            if (h > 0) {
              const gC = Math.min(1e6, cap.C / h);
              const vPrev = this.capState[cap.compId].vPrev;
              stampConductance(cap.a, cap.b, gC);
              stampCurrent(cap.b, cap.a, gC * vPrev);
            } else {
              // t = 0 başlangıcında kondansatör önceki yük gerilimini (varsayılan 0V) korur — sahte 5V sıçramasını önler
              const gInit = 1e3;
              const vPrev = this.capState[cap.compId].vPrev || 0;
              stampConductance(cap.a, cap.b, gInit);
              stampCurrent(cap.b, cap.a, gInit * vPrev);
            }
          }

          // Bobinler (Backward Euler + 0.5Ω seri sargı direnci: Geq = 1 / (Rser + L/h))
          for (const ind of inductors) {
            const rSer = 0.5;
            if (h > 0) {
              const rEff = rSer + ind.L / h;
              const gL = 1 / rEff;
              const iPrev = this.indState[ind.compId].iPrev;
              const iEq = iPrev * ((ind.L / h) / rEff);
              stampConductance(ind.a, ind.b, gL);
              stampCurrent(ind.a, ind.b, iEq);
            } else {
              stampConductance(ind.a, ind.b, 1 / rSer);
            }
          }

          // Doğrusal olmayan Diyot / LED / Zener / BJT-BE (Newton-Raphson eşdeğeri)
          for (const d of diodes) {
            const va = netV[d.a] != null ? netV[d.a] : 0;
            const vb = netV[d.b] != null ? netV[d.b] : 0;
            const vd = va - vb;
            const { I, G } = evalDiodeIV(vd, d.vf, d.ron, d.vz, d.rz);
            const iEq = I - G * vd;
            stampConductance(d.a, d.b, G);
            stampCurrent(d.a, d.b, iEq);
          }

          // Aktif yarı iletkenler ve entegreler (BJT, MOSFET, PC817, LM393, LM358, Level Shifter)
          for (const ac of activeComps) {
            const c = ac.comp;
            const def = ac.def;
            if (def.simKind === 'npn' || def.simKind === 'nmos') {
              const ctrlPin = def.simKind === 'npn' ? 'B' : 'G';
              const highPin = def.simKind === 'npn' ? 'C' : 'D';
              const lowPin = def.simKind === 'npn' ? 'E' : 'S';
              const nCtrl = nl.pinToNet.get(DA.pinKey(c.id, ctrlPin));
              const nHigh = nl.pinToNet.get(DA.pinKey(c.id, highPin));
              const nLow = nl.pinToNet.get(DA.pinKey(c.id, lowPin));
              if (!nCtrl || !nHigh || !nLow) continue;
              const vCtrl = netV[nCtrl], vLow = netV[nLow];
              if (vCtrl != null && vLow != null) {
                const vDrive = vCtrl - vLow;
                const thresh = def.simKind === 'npn' ? 0.55 : 1.5;
                if (vDrive > thresh) {
                  const sat = DA.clamp((vDrive - thresh) / 1.5, 0.05, 1);
                  const g = sat / 1.5;
                  stampConductance(nHigh, nLow, g);
                  // Küçük Vce(sat) ofseti (~0.15V)
                  stampCurrent(nLow, nHigh, g * 0.15);
                }
              }
            } else if (def.simKind === 'pnp' || def.simKind === 'pmos') {
              const ctrlPin = def.simKind === 'pnp' ? 'B' : 'G';
              const highPin = def.simKind === 'pnp' ? 'E' : 'S';
              const lowPin = def.simKind === 'pnp' ? 'C' : 'D';
              const nCtrl = nl.pinToNet.get(DA.pinKey(c.id, ctrlPin));
              const nHigh = nl.pinToNet.get(DA.pinKey(c.id, highPin));
              const nLow = nl.pinToNet.get(DA.pinKey(c.id, lowPin));
              if (!nCtrl || !nHigh || !nLow) continue;
              const vCtrl = netV[nCtrl], vHigh = netV[nHigh];
              if (vCtrl != null && vHigh != null) {
                const vDrive = vHigh - vCtrl;
                const thresh = def.simKind === 'pnp' ? 0.55 : 1.5;
                if (vDrive > thresh) {
                  const sat = DA.clamp((vDrive - thresh) / 1.5, 0.05, 1);
                  const g = sat / 1.5;
                  stampConductance(nHigh, nLow, g);
                  stampCurrent(nLow, nHigh, g * 0.15);
                }
              }
            } else if (def.simKind === 'pc817') {
              const nA = nl.pinToNet.get(DA.pinKey(c.id, 'A'));
              const nK = nl.pinToNet.get(DA.pinKey(c.id, 'K'));
              const vA = nA ? netV[nA] : null;
              const vK = nK ? netV[nK] : null;
              if (vA != null && vK != null && (vA - vK) > 1.0) {
                const nC = nl.pinToNet.get(DA.pinKey(c.id, 'C'));
                const nE = nl.pinToNet.get(DA.pinKey(c.id, 'E'));
                if (nC && nE) {
                  stampConductance(nC, nE, 0.25);
                  stampCurrent(nE, nC, 0.25 * 0.2);
                }
              }
            } else if (def.simKind === 'lm393' || def.simKind === 'lm358') {
              if (isPoweredFn(c.id, 'VCC', 'GND', netV)) {
                const nVcc = nl.pinToNet.get(DA.pinKey(c.id, 'VCC'));
                const vcc = nVcc ? netV[nVcc] : 5;
                const maxOut = Math.max(0, vcc - (def.simKind === 'lm358' ? 1.2 : 0.2));
                for (const ch of [1, 2]) {
                  const nP = nl.pinToNet.get(DA.pinKey(c.id, 'IN' + ch + 'P'));
                  const nN = nl.pinToNet.get(DA.pinKey(c.id, 'IN' + ch + 'N'));
                  const nOut = nl.pinToNet.get(DA.pinKey(c.id, 'OUT' + ch));
                  const vP = nP ? netV[nP] : null;
                  const vN = nN ? netV[nN] : null;
                  if (vP != null && vN != null && nOut) {
                    if (def.simKind === 'lm393') {
                      stampTheveninNode(nOut, 0.1, vP > vN ? maxOut : 0);
                    } else {
                      // LM358 gerçek SPICE VCVS Jacobian damgalaması (negatif geri beslemede 1-2 adımda tam yakınsama)
                      const Aol = 2000;
                      const gOut = 0.1;
                      const iOut = netIdx.get(nOut);
                      const vOutCur = netV[nOut] != null ? netV[nOut] : (vcc * 0.5);
                      const satHigh = nr > 0 && vOutCur >= maxOut - 1e-3 && (vP - vN) > 0.002;
                      const satLow = nr > 0 && vOutCur <= 1e-3 && (vP - vN) < -0.002;
                      if (satHigh) {
                        stampTheveninNode(nOut, gOut, maxOut);
                      } else if (satLow) {
                        stampTheveninNode(nOut, gOut, 0);
                      } else if (iOut !== undefined) {
                        const gm = gOut * Aol;
                        A[iOut][iOut] += gOut;
                        const iP = netIdx.get(nP);
                        const iN = netIdx.get(nN);
                        if (iP !== undefined) A[iOut][iP] -= gm;
                        else bVec[iOut] += gm * vP;
                        if (iN !== undefined) A[iOut][iN] += gm;
                        else bVec[iOut] -= gm * vN;
                      }
                    }
                  }
                }
              }
            } else if (def.simKind === 'level_shifter') {
              const nHv = nl.pinToNet.get(DA.pinKey(c.id, 'HV'));
              const nLv = nl.pinToNet.get(DA.pinKey(c.id, 'LV'));
              const vHv = nHv ? netV[nHv] : null;
              const vLv = nLv ? netV[nLv] : null;
              if (vHv != null && vLv != null && vHv > 2.5 && vLv > 1.5) {
                for (let ch = 1; ch <= 4; ch++) {
                  const nH = nl.pinToNet.get(DA.pinKey(c.id, 'HV' + ch));
                  const nL = nl.pinToNet.get(DA.pinKey(c.id, 'LV' + ch));
                  if (!nH || !nL) continue;
                  const hDriven = fixedV[nH] != null || (fixedV[nL] == null && netV[nH] != null && netV[nH] > vHv * 0.45);
                  const lDriven = fixedV[nL] != null || (fixedV[nH] == null && netV[nL] != null && netV[nL] > vLv * 0.45);
                  if (hDriven && fixedV[nL] == null) {
                    stampTheveninNode(nL, 0.1, (netV[nH] || 0) > vHv * 0.5 ? vLv : 0);
                  } else if (lDriven && fixedV[nH] == null) {
                    stampTheveninNode(nH, 0.1, (netV[nL] || 0) > vLv * 0.5 ? vHv : 0);
                  }
                }
              }
            }
          }

          // Lineer sistemi çöz
          const sol = solveLinearSystem(A, bVec, nUnknown);

          // Sönümlemeli Newton-Raphson güncellemesi ve yakınsama kontrolü
          let maxDelta = 0;
          const damp = nr > 8 ? 0.5 : 1.0;
          for (let i = 0; i < nUnknown; i++) {
            const nid = unknownNets[i];
            const prevV = netV[nid] != null ? netV[nid] : 0;
            let dv = (sol[i] - prevV) * damp;
            if (isNonlinear && Math.abs(dv) > 1.5) dv = Math.sign(dv) * 1.5;
            const nextV = prevV + dv;
            netV[nid] = nextV;
            const ad = Math.abs(nextV - prevV);
            if (ad > maxDelta) maxDelta = ad;
          }
          if (maxDelta < 1e-4) break;
        }

        // Alt-adım sonunda reaktif durumları (Vc ve Il) güncelle
        if (h > 0) {
          for (const cap of capacitors) {
            const vNow = (netV[cap.a] || 0) - (netV[cap.b] || 0);
            const iNow = cap.C * (vNow - this.capState[cap.compId].vPrev) / h;
            this.capState[cap.compId] = { vPrev: vNow, iNow };
            this.branchCurrents[cap.compId] = iNow;
          }
          for (const ind of inductors) {
            const vNow = (netV[ind.a] || 0) - (netV[ind.b] || 0);
            const rSer = 0.5;
            const iPrev = this.indState[ind.compId].iPrev;
            const iNext = (iPrev * (ind.L / h) + vNow) / (rSer + ind.L / h);
            this.indState[ind.compId] = { iPrev: iNext, vNow };
            this.branchCurrents[ind.compId] = iNext;
          }
        }
      }

      // Son dal akımlarını ve sıcak başlangıç gerilimlerini kaydet
      for (const e of linearEdges) {
        if (netV[e.a] != null && netV[e.b] != null) {
          this.branchCurrents[e.compId] = (netV[e.a] - netV[e.b]) * e.g;
        }
      }
      for (const d of diodes) {
        const vd = (netV[d.a] || 0) - (netV[d.b] || 0);
        this.branchCurrents[d.compId] = evalDiodeIV(vd, d.vf, d.ron, d.vz, d.rz).I;
      }
      for (const nid of unknownNets) {
        this.lastNetV[nid] = netV[nid];
      }

      return { netV, branchCurrents: this.branchCurrents, hasReactive };
    }
  }

  DA.SpiceSolver = SpiceSolver;
})(typeof window !== 'undefined' ? window : globalThis);
