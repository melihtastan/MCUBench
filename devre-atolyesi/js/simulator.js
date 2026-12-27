/* Devre Atölyesi — Gerçek Zamanlı Devre Simülasyon Motoru */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  class CircuitSimulator {
    constructor() {
      this.running = false;
      this.simTimeMs = 0;
      this.audioEnabled = false;
      this._audioCtx = null;
      this._oscNode = null;
      this._gainNode = null;
      this.spice = DA.SpiceSolver ? new DA.SpiceSolver() : null;
      this.state = this._createEmptyState();
    }

    _createEmptyState() {
      return {
        netlist: null,
        netVoltages: {},      // netId -> volts
        branchCurrents: {},   // compId -> amps (MNA SPICE dal akımları)
        netPwm: {},           // netId -> { duty: 0..1, freq: Hz }
        netTone: {},          // netId -> freq Hz
        boards: {},           // boardId -> { pinStates: { pinId: { mode, value, pwm, toneFreq } }, builtinLed, txBlink, i2cDevices, ... }
        components: {},       // compId -> component visual/electrical state
        seatedHoles: {},
        highlightedStrips: {},
        warnings: []
      };
    }

    reset(circuit) {
      this.simTimeMs = 0;
      if (this.spice) this.spice.reset();
      this.state = this._createEmptyState();
      this._stopAudio();
      if (circuit) {
        this.ensureBoardStates(circuit);
        this.step(circuit, 0);
      }
    }

    ensureBoardStates(circuit) {
      const catalog = DA.CATALOG || {};
      for (const c of (circuit.components || [])) {
        const def = catalog[c.type];
        if (!def || !def.isBoard) continue;
        if (!this.state.boards[c.id]) {
          const pinStates = {};
          for (const p of def.pins) {
            if (p.role === 'io') {
              pinStates[p.id] = { mode: 'INPUT', value: 0, pwm: 0, toneFreq: 0, manual: false };
            }
          }
          this.state.boards[c.id] = {
            pinStates,
            builtinLed: false,
            txBlink: false,
            txBlinkUntil: 0,
            servos: {},     // pinId -> angle (0..180)
            lcds: {},       // targetCompId -> { lines: ['',''], backlight: true }
            oleds: {}       // targetCompId -> { drawList: [] }
          };
        }
      }
    }

    setManualPin(circuit, boardId, pinId, mode, value) {
      this.ensureBoardStates(circuit);
      const bs = this.state.boards[boardId];
      if (!bs || !bs.pinStates[pinId]) return;
      bs.pinStates[pinId].mode = mode;
      bs.pinStates[pinId].value = value ? 1 : 0;
      bs.pinStates[pinId].pwm = 0;
      bs.pinStates[pinId].toneFreq = 0;
      bs.pinStates[pinId].manual = true;
      bs.pinStates[pinId].explicitInput = (mode === 'INPUT');
    }

    // Bir kartın belirli pinine aynı net üzerinden bağlı bir bileşeni bul
    findDeviceOnPin(circuit, boardId, pinId, simKinds, targetPinId) {
      const nl = this.state.netlist;
      if (!nl) return null;
      const netId = nl.pinToNet.get(DA.pinKey(boardId, pinId));
      if (!netId) return null;
      const net = nl.netById.get(netId);
      if (!net) return null;
      const kinds = Array.isArray(simKinds) ? simKinds : [simKinds];
      const catalog = DA.CATALOG || {};
      for (const m of net.members) {
        const comp = circuit.components.find(c => c.id === m.compId);
        const def = comp && catalog[comp.type];
        if (!def || !kinds.includes(def.simKind)) continue;
        if (targetPinId && m.pinId !== targetPinId) continue;
        return comp;
      }
      return null;
    }

    // Bir kartın I2C (SDA/SCL) hattına bağlı cihazları bul
    findI2CDevices(circuit, boardId, simKind) {
      const catalog = DA.CATALOG || {};
      const board = circuit.components.find(c => c.id === boardId);
      if (!board) return [];
      const bDef = catalog[board.type];
      if (!bDef || !bDef.mcuSpec || !bDef.mcuSpec.i2c) return [];
      const nl = this.state.netlist;
      if (!nl) return [];

      const sdaNet = nl.pinToNet.get(DA.pinKey(boardId, bDef.mcuSpec.i2c.sda));
      const sclNet = nl.pinToNet.get(DA.pinKey(boardId, bDef.mcuSpec.i2c.scl));
      if (!sdaNet || !sclNet) return [];

      const found = [];
      for (const c of circuit.components) {
        const def = catalog[c.type];
        if (!def || def.simKind !== simKind) continue;
        const cSda = nl.pinToNet.get(DA.pinKey(c.id, 'SDA'));
        const cScl = nl.pinToNet.get(DA.pinKey(c.id, 'SCL'));
        if (cSda === sdaNet && cScl === sclNet) found.push(c);
      }
      return found;
    }

    // I2C tarayıcı (Wire.h) için SDA/SCL hattındaki tüm I2C cihazlarını bul
    findAllI2CDevices(circuit, boardId) {
      const catalog = DA.CATALOG || {};
      const board = circuit.components.find(c => c.id === boardId);
      if (!board) return [];
      const bDef = catalog[board.type];
      if (!bDef || !bDef.mcuSpec || !bDef.mcuSpec.i2c) return [];
      const nl = this.state.netlist;
      if (!nl) return [];
      const sdaNet = nl.pinToNet.get(DA.pinKey(boardId, bDef.mcuSpec.i2c.sda));
      const sclNet = nl.pinToNet.get(DA.pinKey(boardId, bDef.mcuSpec.i2c.scl));
      if (!sdaNet || !sclNet) return [];

      const i2cKinds = new Set(['lcd_i2c', 'oled_ssd1306', 'i2c_sensor']);
      const found = [];
      for (const c of circuit.components) {
        const def = catalog[c.type];
        if (!def || !i2cKinds.has(def.simKind)) continue;
        const cSda = nl.pinToNet.get(DA.pinKey(c.id, 'SDA'));
        const cScl = nl.pinToNet.get(DA.pinKey(c.id, 'SCL'));
        if (cSda === sdaNet && cScl === sclNet) found.push(c);
      }
      return found;
    }

    // shiftOut() çağrısında bağlı 74HC595 kaydırma yazmacına baytı yükle
    onShiftOutByte(circuit, boardId, dataPinId, byteVal) {
      const dev = this.findDeviceOnPin(circuit, boardId, dataPinId, 'ic_74hc595', 'DS');
      if (!dev) return;
      const prev = this.state.components[dev.id] || { shiftReg: 0, latchReg: 0 };
      this.state.components[dev.id] = Object.assign({}, prev, { shiftReg: byteVal & 0xff });
    }

    // digitalWrite(HIGH) yükselen kenarında 74HC595 STCP latch veya A4988 STEP tetikle
    onPinRisingEdge(circuit, boardId, pinId) {
      const sr = this.findDeviceOnPin(circuit, boardId, pinId, 'ic_74hc595', 'STCP');
      if (sr) {
        const prev = this.state.components[sr.id] || { shiftReg: 0, latchReg: 0 };
        this.state.components[sr.id] = Object.assign({}, prev, { latchReg: prev.shiftReg });
        this.step(circuit, 0);
      }
      const drv = this.findDeviceOnPin(circuit, boardId, pinId, 'a4988', 'STEP');
      if (drv) {
        this.step(circuit, 0);
        const nl = this.state.netlist;
        const getV = (pid) => {
          const n = nl && nl.pinToNet.get(DA.pinKey(drv.id, pid));
          return n != null ? this.state.netVoltages[n] : null;
        };
        const vEn = getV('EN');
        const vSlp = getV('SLP');
        const vMot = getV('VMOT');
        const enabled = (vEn == null || vEn < 2.0) && (vSlp == null || vSlp > 0.8) && (vMot == null || vMot >= 2.0);
        if (!enabled) return;
        const vDir = getV('DIR') || 0;
        const stepDeg = vDir > 2.0 ? 1.8 : -1.8;
        // A4988'in 1A/2A pinine bağlı NEMA17 motorunu bul ve döndür
        const n1a = nl && nl.pinToNet.get(DA.pinKey(drv.id, '1A'));
        if (n1a) {
          const net = nl.netById.get(n1a);
          if (net) {
            for (const m of net.members) {
              const mc = circuit.components.find(c => c.id === m.compId);
              if (mc && DA.CATALOG[mc.type] && DA.CATALOG[mc.type].simKind === 'stepper') {
                const prev = this.state.components[mc.id] || { angle: 0 };
                this.state.components[mc.id] = { angle: ((prev.angle || 0) + stepDeg + 360) % 360 };
              }
            }
          }
        }
      }
    }

    readDigitalPin(circuit, boardId, pinId) {
      const catalog = DA.CATALOG || {};
      const board = circuit.components.find(c => c.id === boardId);
      if (!board) return 0;
      const bDef = catalog[board.type];
      const nl = this.state.netlist;
      if (!nl) return 0;
      const netId = nl.pinToNet.get(DA.pinKey(boardId, pinId));
      const bs = this.state.boards[boardId];
      const ps = bs && bs.pinStates[pinId];
      if (ps && ps.mode === 'OUTPUT') return ps.value ? 1 : 0;
      if (!netId || this.state.netVoltages[netId] == null) {
        if (ps && ps.mode === 'INPUT_PULLUP') return 1;
        return 0;
      }
      const v = this.state.netVoltages[netId];
      return v >= (bDef.mcuSpec.logicVoltage * 0.48) ? 1 : 0;
    }

    readAnalogPin(circuit, boardId, pinId) {
      const catalog = DA.CATALOG || {};
      const board = circuit.components.find(c => c.id === boardId);
      if (!board) return 0;
      const bDef = catalog[board.type];
      const maxVal = (1 << bDef.mcuSpec.adcBits) - 1;
      const nl = this.state.netlist;
      if (!nl) return 0;
      const netId = nl.pinToNet.get(DA.pinKey(boardId, pinId));
      if (!netId || this.state.netVoltages[netId] == null) return 0;
      const v = this.state.netVoltages[netId];
      return Math.round(DA.clamp(v / bDef.mcuSpec.logicVoltage, 0, 1) * maxVal);
    }

    step(circuit, dtMs) {
      const catalog = DA.CATALOG || {};
      const comps = circuit.components || [];
      this.simTimeMs += dtMs;
      this.ensureBoardStates(circuit);

      // 1. Netlist çıkarımı (önceki adımın röle durumlarıyla birlikte)
      const nl = DA.extractNetlist(circuit, this.state);
      this.state.netlist = nl;
      this.state.seatedHoles = nl.seatedHoles;

      // 2. Düğüm (Net) gerilim çözücü (iteratif iletkenlik gevşetme)
      const netV = {};
      const fixedV = {}; // sabitlenmiş kaynak netleri
      const weakPull = {}; // netId -> { sumGV, sumG }
      const netPwm = {};
      const netTone = {};

      for (const n of nl.allNets) {
        netV[n.id] = null;
        if (n.isGnd) {
          fixedV[n.id] = 0;
          netV[n.id] = 0;
        } else if (n.powerVolts.length > 0) {
          // Çoklu çakışan kaynak varsa ortalama al
          const avg = n.powerVolts.reduce((a, b) => a + b.voltage, 0) / n.powerVolts.length;
          fixedV[n.id] = avg;
          netV[n.id] = avg;
        }
      }

      // Kart çıkışları ve pull-up / pull-down
      for (const c of comps) {
        const def = catalog[c.type];
        if (!def || !def.isBoard) continue;
        const powered = !c.props || c.props.usbPowered !== false;
        const bs = this.state.boards[c.id];
        if (!bs) continue;
        if (bs.txBlinkUntil && this.simTimeMs > bs.txBlinkUntil) bs.txBlink = false;
        if (!powered) {
          bs.builtinLed = false;
          continue;
        }
        const vLogic = def.mcuSpec.logicVoltage;
        for (const pinId in bs.pinStates) {
          const ps = bs.pinStates[pinId];
          const netId = nl.pinToNet.get(DA.pinKey(c.id, pinId));
          if (!netId) continue;

          if (ps.mode === 'OUTPUT') {
            let vOut = 0;
            if (ps.toneFreq > 0) {
              vOut = vLogic * 0.5;
              netTone[netId] = ps.toneFreq;
              netPwm[netId] = { duty: 0.5, freq: ps.toneFreq };
            } else if (ps.pwm > 0) {
              const duty = DA.clamp(ps.pwm / 255, 0, 1);
              vOut = vLogic * duty;
              netPwm[netId] = { duty, freq: 490 };
            } else {
              vOut = ps.value ? vLogic : 0;
            }
            if (fixedV[netId] == null) {
              fixedV[netId] = vOut;
              netV[netId] = vOut;
            }
          } else if (ps.mode === 'INPUT_PULLUP') {
            if (!weakPull[netId]) weakPull[netId] = { sumGV: 0, sumG: 0 };
            const g = 1 / 47000;
            weakPull[netId].sumGV += g * vLogic;
            weakPull[netId].sumG += g;
          } else if (ps.mode === 'INPUT_PULLDOWN') {
            if (!weakPull[netId]) weakPull[netId] = { sumGV: 0, sumG: 0 };
            weakPull[netId].sumG += 1 / 47000;
          }
        }

        // Dahili LED durumu (LED_BUILTIN — Raspberry Pi Pico GP25 gibi dahili pinler dahil)
        const ledNum = def.mcuSpec.ledBuiltin;
        const ledPinId = def.mcuSpec.gpioMap[ledNum] || (`GP${ledNum}`);
        const psLed = bs.pinStates[ledPinId] || bs.pinStates[`GPIO${ledNum}`] || bs.pinStates[`D${ledNum}`];
        if (psLed) {
          bs.builtinLed = psLed.mode === 'OUTPUT' && (psLed.value > 0 || psLed.pwm > 20);
        }
      }

      // Aktif sensör çıkışları & gerilim regülatörleri (ilk pas)
      const getNetV = (compId, pinId) => {
        const nid = nl.pinToNet.get(DA.pinKey(compId, pinId));
        return nid != null ? netV[nid] : null;
      };
      const isPowered = (compId, vccPin, gndPin) => {
        const v1 = getNetV(compId, vccPin || 'VCC');
        const v0 = getNetV(compId, gndPin || 'GND');
        return v1 != null && v0 != null && (v1 - v0) >= 2.4;
      };

      for (const c of comps) {
        const def = catalog[c.type];
        if (!def) continue;
        if (def.simKind === 'regulator') {
          const vIn = getNetV(c.id, 'IN');
          const vGnd = getNetV(c.id, 'GND');
          const outNet = nl.pinToNet.get(DA.pinKey(c.id, 'OUT'));
          if (vIn != null && vGnd != null && vIn - vGnd >= (def.regVoltage + 0.8) && outNet && fixedV[outNet] == null) {
            fixedV[outNet] = def.regVoltage;
            netV[outNet] = def.regVoltage;
          }
        } else if (def.simKind === 'analog_module') {
          if (isPowered(c.id, 'VCC', 'GND')) {
            const vcc = getNetV(c.id, 'VCC');
            const lvl = (c.props && c.props.level != null) ? Number(c.props.level) : 30;
            const aoNet = nl.pinToNet.get(DA.pinKey(c.id, 'AO'));
            const doNet = nl.pinToNet.get(DA.pinKey(c.id, 'DO'));
            const vAo = c.type === 'lm35_temp' ? DA.clamp(lvl * 0.01, 0, vcc) : vcc * DA.clamp(lvl / 100, 0, 1);
            if (aoNet && fixedV[aoNet] == null) { fixedV[aoNet] = vAo; netV[aoNet] = vAo; }
            if (doNet && fixedV[doNet] == null) { fixedV[doNet] = lvl >= 50 ? vcc : 0; netV[doNet] = fixedV[doNet]; }
          }
        } else if (def.simKind === 'digital_sensor') {
          if (isPowered(c.id, 'VCC', 'GND')) {
            const outNet = nl.pinToNet.get(DA.pinKey(c.id, 'OUT'));
            const trig = !!(c.props && c.props.triggered);
            if (outNet && fixedV[outNet] == null) {
              fixedV[outNet] = trig ? 3.3 : 0;
              netV[outNet] = fixedV[outNet];
            }
          }
        } else if (def.simKind === 'joystick') {
          if (isPowered(c.id, 'VCC', 'GND')) {
            const vcc = getNetV(c.id, 'VCC');
            const xNet = nl.pinToNet.get(DA.pinKey(c.id, 'VRX'));
            const yNet = nl.pinToNet.get(DA.pinKey(c.id, 'VRY'));
            const swNet = nl.pinToNet.get(DA.pinKey(c.id, 'SW'));
            if (xNet && fixedV[xNet] == null) { fixedV[xNet] = vcc * ((c.props ? c.props.xVal : 50) / 100); netV[xNet] = fixedV[xNet]; }
            if (yNet && fixedV[yNet] == null) { fixedV[yNet] = vcc * ((c.props ? c.props.yVal : 50) / 100); netV[yNet] = fixedV[yNet]; }
            if (swNet && c.props && c.props.pressed && fixedV[swNet] == null) { fixedV[swNet] = 0; netV[swNet] = 0; }
          }
        } else if (def.simKind === 'rotary_encoder') {
          const vcc = isPowered(c.id, 'VCC', 'GND') ? getNetV(c.id, 'VCC') : 5;
          const nClk = nl.pinToNet.get(DA.pinKey(c.id, 'CLK'));
          const nDt = nl.pinToNet.get(DA.pinKey(c.id, 'DT'));
          const nSw = nl.pinToNet.get(DA.pinKey(c.id, 'SW'));
          if (nClk && fixedV[nClk] == null) { fixedV[nClk] = (c.props && c.props.clkHigh) ? vcc : 0; netV[nClk] = fixedV[nClk]; }
          if (nDt && fixedV[nDt] == null) { fixedV[nDt] = (c.props && c.props.dtHigh) ? vcc : 0; netV[nDt] = fixedV[nDt]; }
          if (nSw && c.props && c.props.swPressed && fixedV[nSw] == null) { fixedV[nSw] = 0; netV[nSw] = 0; }
        } else if (def.simKind === 'ic_555') {
          if (isPowered(c.id, 'VCC', 'GND')) {
            const vcc = getNetV(c.id, 'VCC');
            const rstV = getNetV(c.id, 'RST');
            const resetLow = rstV != null && rstV < 0.8;
            const freq = Math.max(0.2, Number((c.props && c.props.freqHz) || 2));
            const periodMs = 1000 / freq;
            const outHigh = !resetLow && ((this.simTimeMs % periodMs) < (periodMs * 0.5));
            const nOut = nl.pinToNet.get(DA.pinKey(c.id, 'OUT'));
            if (nOut && fixedV[nOut] == null) {
              fixedV[nOut] = outHigh ? Math.max(0, vcc - 1.1) : 0;
              netV[nOut] = fixedV[nOut];
            }
            this.state.components[c.id] = { outHigh, freq };
          } else {
            this.state.components[c.id] = { outHigh: false, freq: 0 };
          }
        } else if (def.simKind === 'signal_generator') {
          const freq = Math.max(0.1, Number((c.props && c.props.freqHz) || 2));
          const amp = Number((c.props && c.props.ampV != null) ? c.props.ampV : 2.5);
          const offset = Number((c.props && c.props.offsetV != null) ? c.props.offsetV : 2.5);
          const wave = (c.props && c.props.waveform) || 'sine';
          const phase = ((this.simTimeMs / 1000) * freq) % 1;
          let norm = 0;
          if (wave === 'square') norm = phase < 0.5 ? 1 : -1;
          else if (wave === 'triangle') norm = phase < 0.25 ? (phase * 4) : (phase < 0.75 ? (2 - phase * 4) : (phase * 4 - 4));
          else norm = Math.sin(2 * Math.PI * phase);
          const vOut = offset + amp * norm;
          const nOut = nl.pinToNet.get(DA.pinKey(c.id, 'OUT'));
          if (nOut && fixedV[nOut] == null) {
            fixedV[nOut] = vOut;
            netV[nOut] = vOut;
          }
          this.state.components[c.id] = { voltage: vOut, freq, wave };
        } else if (def.simKind === 'ic_74hc595') {
          if (isPowered(c.id, 'VCC', 'GND')) {
            const vcc = getNetV(c.id, 'VCC');
            const vOe = getNetV(c.id, 'OE');
            const enabled = vOe == null || vOe < 2.0;
            const prev = this.state.components[c.id] || { shiftReg: 0, latchReg: 0 };
            const reg = prev.latchReg || 0;
            if (enabled) {
              for (let b = 0; b < 8; b++) {
                const nQ = nl.pinToNet.get(DA.pinKey(c.id, 'Q' + b));
                if (nQ && fixedV[nQ] == null) {
                  fixedV[nQ] = (reg & (1 << b)) ? vcc : 0;
                  netV[nQ] = fixedV[nQ];
                }
              }
            }
          }
        } else if (def.simKind === 'l298n') {
          const vMot = getNetV(c.id, '12V');
          const vGnd = getNetV(c.id, 'GND');
          if (vMot != null && vGnd != null && (vMot - vGnd) >= 3.0) {
            const v5Net = nl.pinToNet.get(DA.pinKey(c.id, '5V'));
            if (v5Net && fixedV[v5Net] == null) { fixedV[v5Net] = 5; netV[v5Net] = 5; }
            const driveChannel = (inA, inB, enPin, outA, outB) => {
              const vA = getNetV(c.id, inA) || 0;
              const vB = getNetV(c.id, inB) || 0;
              const nEn = nl.pinToNet.get(DA.pinKey(c.id, enPin));
              const enDuty = (nEn && netPwm[nEn]) ? netPwm[nEn].duty : ((getNetV(c.id, enPin) == null || getNetV(c.id, enPin) > 1.8) ? 1 : 0);
              const nOA = nl.pinToNet.get(DA.pinKey(c.id, outA));
              const nOB = nl.pinToNet.get(DA.pinKey(c.id, outB));
              const vDrive = Math.max(0, vMot - 1.4) * enDuty;
              if (nOA && fixedV[nOA] == null) { fixedV[nOA] = (vA > 1.8 && enDuty > 0) ? vDrive : 0; netV[nOA] = fixedV[nOA]; }
              if (nOB && fixedV[nOB] == null) { fixedV[nOB] = (vB > 1.8 && enDuty > 0) ? vDrive : 0; netV[nOB] = fixedV[nOB]; }
            };
            driveChannel('IN1', 'IN2', 'ENA', 'OUT1', 'OUT2');
            driveChannel('IN3', 'IN4', 'ENB', 'OUT3', 'OUT4');
          }
        }
      }

      // Pasif ve aktif dalları topla (direnç, pot, LDR, LED, diyot, motor, transistör)
      const edges = []; // { a, b, g, vf, directed, compId, kind }
      const addEdge = (compId, pA, pB, rOhms, opts) => {
        const na = nl.pinToNet.get(DA.pinKey(compId, pA));
        const nb = nl.pinToNet.get(DA.pinKey(compId, pB));
        if (!na || !nb || na === nb) return;
        edges.push(Object.assign({ a: na, b: nb, g: 1 / Math.max(0.5, rOhms), vf: 0, directed: false, compId }, opts || {}));
      };

      for (const c of comps) {
        const def = catalog[c.type];
        if (!def) continue;
        if (def.simKind === 'resistor') {
          const rawR = c.props && c.props.ohms != null ? Number(c.props.ohms) : 220;
          const r = Number.isFinite(rawR) ? Math.max(0.5, rawR) : 220;
          addEdge(c.id, 'P1', 'P2', r, { kind: 'resistor' });
        } else if (def.simKind === 'ldr') {
          const rawLux = (c.props && c.props.lux != null) ? Number(c.props.lux) : 350;
          const lux = Number.isFinite(rawLux) ? Math.max(0, rawLux) : 350;
          const r = 400 + 100000 / (1 + Math.pow(lux / 35, 1.6));
          addEdge(c.id, 'P1', 'P2', r, { kind: 'ldr' });
        } else if (def.simKind === 'potentiometer') {
          const frac = DA.clamp(((c.props && c.props.value != null) ? Number(c.props.value) : 50) / 100, 0.005, 0.995);
          const rawPot = c.props && c.props.resistance != null ? Number(c.props.resistance) : 10000;
          const totalR = Number.isFinite(rawPot) ? Math.max(1, rawPot) : 10000;
          addEdge(c.id, 'L', 'SIG', totalR * frac, { kind: 'pot' });
          addEdge(c.id, 'SIG', 'R', totalR * (1 - frac), { kind: 'pot' });
        } else if (def.simKind === 'led') {
          const colKey = (c.props && c.props.color) || 'red';
          const vf = (DA.LED_COLORS[colKey] && DA.LED_COLORS[colKey].vf) || 2.0;
          addEdge(c.id, 'A', 'K', 25, { vf, directed: true, kind: 'led' });
        } else if (def.simKind === 'diode' || def.simKind === 'pc817') {
          addEdge(c.id, 'A', 'K', def.simKind === 'pc817' ? 30 : 5, { vf: def.simKind === 'pc817' ? 1.2 : 0.7, directed: true, kind: 'diode' });
        } else if (def.simKind === 'dc_motor') {
          addEdge(c.id, 'P1', 'P2', 20, { kind: 'motor' });
        } else if (def.simKind === 'npn') {
          addEdge(c.id, 'B', 'E', 1000, { vf: 0.65, directed: true, kind: 'bjt_be' });
        } else if (def.simKind === 'pnp') {
          addEdge(c.id, 'E', 'B', 1000, { vf: 0.65, directed: true, kind: 'bjt_eb' });
        }
      }

      // Gerçek SPICE MNA + Newton-Raphson + Backward Euler Geçici Rejim Çözümü
      if (this.spice) {
        const isPoweredWith = (compId, vccPin, gndPin, vMap) => {
          const n1 = nl.pinToNet.get(DA.pinKey(compId, vccPin || 'VCC'));
          const n0 = nl.pinToNet.get(DA.pinKey(compId, gndPin || 'GND'));
          const v1 = n1 != null ? vMap[n1] : null;
          const v0 = n0 != null ? vMap[n0] : null;
          return v1 != null && v0 != null && (v1 - v0) >= 2.4;
        };
        const mna = this.spice.solve({
          circuit,
          catalog,
          nl,
          fixedV,
          weakPull,
          edges,
          dtMs,
          simTimeMs: this.simTimeMs,
          isPoweredFn: isPoweredWith
        });
        Object.assign(netV, mna.netV);
        this.state.branchCurrents = mna.branchCurrents || {};
      }

      // Seri direnç üzerinden PWM sinyalini ilet (ör. D9 -> 220Ω -> LED)
      for (let pass = 0; pass < 3; pass++) {
        for (const e of edges) {
          if (e.kind !== 'resistor') continue;
          if (netPwm[e.a] && !netPwm[e.b] && fixedV[e.b] == null) netPwm[e.b] = netPwm[e.a];
          else if (netPwm[e.b] && !netPwm[e.a] && fixedV[e.a] == null) netPwm[e.a] = netPwm[e.b];
          if (netTone[e.a] && !netTone[e.b] && fixedV[e.b] == null) netTone[e.b] = netTone[e.a];
          else if (netTone[e.b] && !netTone[e.a] && fixedV[e.a] == null) netTone[e.a] = netTone[e.b];
        }
      }

      this.state.netVoltages = netV;
      this.state.netPwm = netPwm;
      this.state.netTone = netTone;

      // 3. Bileşen çıkış durumlarını hesapla (LED, RGB, Buzzer, Röle, Motor, Servo, Ekran, Ölçüm)
      let activeBeepFreq = 0;

      for (const c of comps) {
        const def = catalog[c.type];
        if (!def) continue;
        const prev = this.state.components[c.id] || {};

        if (def.simKind === 'led') {
          const nA = nl.pinToNet.get(DA.pinKey(c.id, 'A'));
          const nK = nl.pinToNet.get(DA.pinKey(c.id, 'K'));
          const vA = nA ? netV[nA] : null;
          const vK = nK ? netV[nK] : null;
          const colKey = (c.props && c.props.color) || 'red';
          const vf = (DA.LED_COLORS[colKey] && DA.LED_COLORS[colKey].vf) || 2.0;
          let brightness = 0;
          let currentMa = 0;
          let overcurrent = false;
          const pwmInfo = (nA && netPwm[nA]) || null;
          if (pwmInfo && vK != null && vK < 1.0 && pwmInfo.duty > 0.01) {
            brightness = DA.clamp(pwmInfo.duty, 0, 1);
            currentMa = brightness * 15;
          } else if (vA != null && vK != null && (vA - vK) > vf * 0.8) {
            const vDrop = vA - vK;
            const directShort = (fixedV[nA] != null && fixedV[nK] != null);
            const spiceI = this.state.branchCurrents && this.state.branchCurrents[c.id];
            const iAmps = (spiceI != null && Number.isFinite(spiceI) && spiceI > 0)
              ? spiceI
              : (directShort ? (vDrop - vf) / 25 : Math.max(0, (vDrop - vf) / 25));
            currentMa = Math.max(0, iAmps * 1000);
            brightness = currentMa > 0.2 ? DA.clamp(Math.sqrt(currentMa / 12), 0.12, 1) : 0;
            if (directShort && vDrop > vf + 0.5) {
              overcurrent = true;
              brightness = 1;
              currentMa = ((vDrop - vf) / 25) * 1000;
            }
          }
          this.state.components[c.id] = { brightness, currentMa, overcurrent, vA, vK };
        } else if (def.simKind === 'rgb_led') {
          const isAnode = c.props && c.props.commonType === 'anode';
          const vCom = getNetV(c.id, 'COM');
          const ch = (pid) => {
            const v = getNetV(c.id, pid);
            if (v == null || vCom == null) return 0;
            const diff = isAnode ? (vCom - v) : (v - vCom);
            return DA.clamp((diff - 1.5) / 2.0, 0, 1);
          };
          this.state.components[c.id] = { r: ch('R'), g: ch('G'), b: ch('B') };
        } else if (def.simKind === 'seven_seg') {
          const vCom = getNetV(c.id, 'COM1') != null ? getNetV(c.id, 'COM1') : getNetV(c.id, 'COM2');
          const segments = {};
          for (const s of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP']) {
            const vs = getNetV(c.id, s);
            segments[s] = (vs != null && vCom != null && (vs - vCom) > 1.7);
          }
          this.state.components[c.id] = { segments };
        } else if (def.simKind === 'buzzer_active' || def.simKind === 'buzzer_passive') {
          const nP = nl.pinToNet.get(DA.pinKey(c.id, 'POS'));
          const nN = nl.pinToNet.get(DA.pinKey(c.id, 'NEG'));
          const vP = nP ? netV[nP] : null;
          const vN = nN ? netV[nN] : null;
          let active = false;
          let freq = 0;
          if (def.simKind === 'buzzer_active') {
            if (vP != null && vN != null && (vP - vN) >= 2.0) {
              active = true;
              freq = (nP && netTone[nP]) || 2400;
            }
          } else {
            if (nP && netTone[nP] > 0 && vN != null && vN < 1.0) {
              active = true;
              freq = netTone[nP];
            } else if (nP && netPwm[nP] && netPwm[nP].duty > 0.05 && vN != null && vN < 1.0) {
              active = true;
              freq = netPwm[nP].freq || 1000;
            }
          }
          if (active && freq > 0) activeBeepFreq = freq;
          this.state.components[c.id] = { active, freq };
        } else if (def.simKind === 'relay') {
          const powered = isPowered(c.id, 'VCC', 'GND');
          const vIn = getNetV(c.id, 'IN');
          const activeLow = !!(c.props && c.props.activeLow);
          let energized = false;
          if (powered && vIn != null) {
            energized = activeLow ? (vIn < 1.2) : (vIn > 2.0);
          }
          this.state.components[c.id] = { energized, powered };
        } else if (def.simKind === 'dc_motor') {
          const v1 = getNetV(c.id, 'P1');
          const v2 = getNetV(c.id, 'P2');
          let rpm = 0;
          let angle = prev.angle || 0;
          if (v1 != null && v2 != null) {
            const diff = v1 - v2;
            if (Math.abs(diff) > 0.6) {
              rpm = diff * 55; // 5V -> ~275 RPM görsel dönüş
              angle = (angle + rpm * 6 * (dtMs / 1000)) % 360;
            }
          }
          this.state.components[c.id] = { rpm, angle, voltage: (v1 != null && v2 != null) ? (v1 - v2) : 0 };
        } else if (def.simKind === 'servo') {
          const powered = isPowered(c.id, 'VCC', 'GND');
          const sigNet = nl.pinToNet.get(DA.pinKey(c.id, 'SIG'));
          let targetAngle = prev.targetAngle != null ? prev.targetAngle : 90;
          // Bağlı bir MCU'da Servo.attach yapılan pin var mı?
          if (powered && sigNet) {
            for (const bid in this.state.boards) {
              const bs = this.state.boards[bid];
              for (const pid in bs.servos) {
                if (nl.pinToNet.get(DA.pinKey(bid, pid)) === sigNet) {
                  targetAngle = bs.servos[pid];
                }
              }
            }
          }
          const curAngle = prev.angle != null ? prev.angle : targetAngle;
          const nextAngle = dtMs > 0 ? curAngle + (targetAngle - curAngle) * Math.min(1, dtMs / 80) : targetAngle;
          this.state.components[c.id] = { angle: nextAngle, targetAngle, powered };
        } else if (def.simKind === 'lcd_i2c' || def.simKind === 'lcd_parallel') {
          const powered = def.simKind === 'lcd_i2c' ? isPowered(c.id, 'VCC', 'GND') : isPowered(c.id, 'VDD', 'VSS');
          let lines = prev.lines || ['                ', '                '];
          let backlight = prev.backlight !== false;
          for (const bid in this.state.boards) {
            const bs = this.state.boards[bid];
            if (bs.lcds && bs.lcds[c.id]) {
              lines = bs.lcds[c.id].lines;
              backlight = bs.lcds[c.id].backlight;
            }
          }
          this.state.components[c.id] = { powered, lines, backlight };
        } else if (def.simKind === 'oled_ssd1306') {
          const powered = isPowered(c.id, 'VCC', 'GND');
          let drawList = prev.drawList || [];
          for (const bid in this.state.boards) {
            const bs = this.state.boards[bid];
            if (bs.oleds && bs.oleds[c.id]) {
              drawList = bs.oleds[c.id].drawList;
            }
          }
          this.state.components[c.id] = { powered, drawList };
        } else if (def.simKind === 'capacitor' || def.simKind === 'inductor' || c.type === 'inductor') {
          const p0 = def.pins[0] ? def.pins[0].id : 'P1';
          const p1 = def.pins[1] ? def.pins[1].id : 'P2';
          const v0 = getNetV(c.id, p0);
          const v1 = getNetV(c.id, p1);
          const iA = (this.state.branchCurrents && this.state.branchCurrents[c.id]) || 0;
          this.state.components[c.id] = {
            voltage: (v0 != null && v1 != null) ? (v0 - v1) : 0,
            currentMa: iA * 1000
          };
        } else if (def.simKind === 'multimeter') {
          const vP = getNetV(c.id, 'POS');
          const vN = getNetV(c.id, 'NEG');
          this.state.components[c.id] = {
            voltage: (vP != null && vN != null) ? (vP - vN) : 0
          };
        } else if (def.simKind === 'oscilloscope') {
          const nCh = nl.pinToNet.get(DA.pinKey(c.id, 'CH1'));
          const vP = nCh ? netV[nCh] : null;
          const vN = getNetV(c.id, 'GND');
          const diff = (vP != null && vN != null) ? (vP - vN) : (vP != null ? vP : 0);
          const samples = (prev.samples || []).slice(-47);
          if (nCh && netPwm[nCh]) {
            const phase = (this.simTimeMs * 0.08) % 1;
            samples.push(phase < netPwm[nCh].duty ? 5.0 : 0.0);
          } else {
            samples.push(diff);
          }
          this.state.components[c.id] = { voltage: diff, samples };
        }
      }

      // 4. Güncel gerilimlerle ERC uyarılarını yenile
      this.state.warnings = DA.runERC(circuit, nl, this.state);

      // 5. Web Audio ses (açıksa)
      if (this.running && this.audioEnabled && activeBeepFreq > 0) {
        this._playTone(activeBeepFreq);
      } else {
        this._stopAudio();
      }

      return this.state;
    }

    unlockAudio() {
      if (typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this._audioCtx) this._audioCtx = new AudioCtx();
        if (this._audioCtx.state === 'suspended') this._audioCtx.resume();
      } catch (_) {}
    }

    _playTone(freq) {
      if (typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this._audioCtx) this._audioCtx = new AudioCtx();
        if (this._audioCtx.state === 'suspended') this._audioCtx.resume();
        if (!this._oscNode) {
          this._oscNode = this._audioCtx.createOscillator();
          this._gainNode = this._audioCtx.createGain();
          this._oscNode.type = 'square';
          this._gainNode.gain.value = 0.04;
          this._oscNode.connect(this._gainNode);
          this._gainNode.connect(this._audioCtx.destination);
          this._oscNode.start();
        }
        this._oscNode.frequency.setValueAtTime(DA.clamp(freq, 60, 8000), this._audioCtx.currentTime);
      } catch (_) {}
    }

    _stopAudio() {
      try {
        if (this._oscNode) {
          this._oscNode.stop();
          this._oscNode.disconnect();
          this._oscNode = null;
        }
        if (this._gainNode) {
          this._gainNode.disconnect();
          this._gainNode = null;
        }
      } catch (_) {}
    }
  }

  DA.CircuitSimulator = CircuitSimulator;
})(typeof window !== 'undefined' ? window : globalThis);
