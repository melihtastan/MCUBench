/* Devre Atölyesi — Netlist Çıkarımı ve Elektriksel Kural Kontrolü (ERC) */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  class UnionFind {
    constructor() {
      this.parent = new Map();
    }
    find(x) {
      if (!this.parent.has(x)) {
        this.parent.set(x, x);
        return x;
      }
      let r = x;
      while (this.parent.get(r) !== r) r = this.parent.get(r);
      let cur = x;
      while (cur !== r) {
        const next = this.parent.get(cur);
        this.parent.set(cur, r);
        cur = next;
      }
      return r;
    }
    union(a, b) {
      const ra = this.find(a);
      const rb = this.find(b);
      if (ra !== rb) this.parent.set(ra, rb);
    }
  }

  DA.pinKey = function pinKey(compId, pinId) {
    return compId + ':' + pinId;
  };

  DA.parsePinKey = function parsePinKey(key) {
    const idx = key.indexOf(':');
    return { compId: key.slice(0, idx), pinId: key.slice(idx + 1) };
  };

  /**
   * Devreden net listesini, breadboard oturma bilgisini ve ERC uyarılarını çıkarır.
   * @param {Object} circuit { components: [], wires: [] }
   * @param {Object} [runtimeState] Opsiyonel canlı simülasyon durumu (kart pin modları/seviyeleri, röle durumu)
   */
  DA.extractNetlist = function extractNetlist(circuit, runtimeState) {
    const catalog = DA.CATALOG || {};
    const comps = circuit.components || [];
    const wires = circuit.wires || [];
    const uf = new UnionFind();

    const compById = new Map();
    for (const c of comps) compById.set(c.id, c);

    // 1. Breadboard delik haritası ve şerit içi birleştirmeler
    const bbIndex = DA.buildBreadboardHoleIndex(comps, catalog);
    const seatedHoles = {}; // bbId -> Set(holePinId)
    const activeBreadboardStrips = new Set(); // "bbId:stripId"

    for (const bb of bbIndex.bbComps) {
      seatedHoles[bb.id] = new Set();
      const def = catalog[bb.type];
      const strips = def.layout.strips;
      for (const stripId in strips) {
        const holeIds = strips[stripId];
        if (holeIds.length > 1) {
          const first = DA.pinKey(bb.id, holeIds[0]);
          for (let i = 1; i < holeIds.length; i++) {
            uf.union(first, DA.pinKey(bb.id, holeIds[i]));
          }
        }
      }
    }

    // 2. Bileşen pinlerini breadboard deliklerine oturtma + bileşen içi sabit/anahtar bağlantıları
    const nonBbPinKeys = new Set();
    for (const c of comps) {
      const def = catalog[c.type];
      if (!def || def.isBreadboard) continue;

      for (const p of def.pins) {
        const pk = DA.pinKey(c.id, p.id);
        nonBbPinKeys.add(pk);
        uf.find(pk);

        // Breadboard deliğine oturuyor mu?
        const wp = DA.getPinWorldPos(c, def, p);
        const hKey = `${Math.round(wp.x)},${Math.round(wp.y)}`;
        const hole = bbIndex.holeMap.get(hKey);
        if (hole) {
          uf.union(pk, DA.pinKey(hole.compId, hole.pinId));
          seatedHoles[hole.compId].add(hole.pinId);
          activeBreadboardStrips.add(hole.compId + ':' + hole.stripId);
        }
      }

      // Kart içi dahili ortak pinler (tüm GND'ler birleşik, Uno SDA=A4, SCL=A5, çoklu 3V3 pinleri birleşik)
      if (def.isBoard) {
        const gndPins = def.pins.filter(p => p.role === 'gnd');
        for (let i = 1; i < gndPins.length; i++) {
          uf.union(DA.pinKey(c.id, gndPins[0].id), DA.pinKey(c.id, gndPins[i].id));
        }
        const v33Pins = def.pins.filter(p => p.role === 'power_out' && Math.abs((p.voltage || 0) - 3.3) < 0.1);
        for (let i = 1; i < v33Pins.length; i++) {
          uf.union(DA.pinKey(c.id, v33Pins[0].id), DA.pinKey(c.id, v33Pins[i].id));
        }
        // Aynı GPIO numarasına sahip çift header pinleri (ör. Uno A4 & SDA, A5 & SCL, Mega D20 & SDA)
        const byGpio = new Map();
        for (const p of def.pins) {
          if (p.gpio != null) {
            if (byGpio.has(p.gpio)) {
              uf.union(DA.pinKey(c.id, byGpio.get(p.gpio)), DA.pinKey(c.id, p.id));
            } else {
              byGpio.set(p.gpio, p.id);
            }
          }
        }
      }

      // Push button: 1A-1B ve 2A-2B her zaman bağlı; basılıysa 1A-2A bağlı
      if (def.simKind === 'push_button') {
        uf.union(DA.pinKey(c.id, '1A'), DA.pinKey(c.id, '1B'));
        uf.union(DA.pinKey(c.id, '2A'), DA.pinKey(c.id, '2B'));
        if (c.props && c.props.pressed) {
          uf.union(DA.pinKey(c.id, '1A'), DA.pinKey(c.id, '2A'));
        }
      } else if (def.simKind === 'slide_switch') {
        const target = c.props && c.props.position === 'right' ? 'T2' : 'T1';
        uf.union(DA.pinKey(c.id, 'COM'), DA.pinKey(c.id, target));
      } else if (def.simKind === 'switch_spst') {
        if (c.props && c.props.closed) {
          uf.union(DA.pinKey(c.id, 'P1'), DA.pinKey(c.id, 'P2'));
        }
      } else if (def.simKind === 'wire_bridge') {
        uf.union(DA.pinKey(c.id, 'P1'), DA.pinKey(c.id, 'P2'));
      } else if (def.simKind === 'relay') {
        const rState = runtimeState && runtimeState.components && runtimeState.components[c.id];
        const energized = !!(rState && rState.energized);
        uf.union(DA.pinKey(c.id, 'COM'), DA.pinKey(c.id, energized ? 'NO' : 'NC'));
      } else if (def.simKind === 'relay_2ch') {
        const rState = runtimeState && runtimeState.components && runtimeState.components[c.id];
        if (rState && rState.energized1) uf.union(DA.pinKey(c.id, 'COM1'), DA.pinKey(c.id, 'NO1'));
        if (rState && rState.energized2) uf.union(DA.pinKey(c.id, 'COM2'), DA.pinKey(c.id, 'NO2'));
      } else if (def.simKind === 'dip_switch_4') {
        for (let k = 1; k <= 4; k++) {
          if (c.props && c.props['sw' + k]) {
            uf.union(DA.pinKey(c.id, 'A' + k), DA.pinKey(c.id, 'B' + k));
          }
        }
      }
    }

    // 3. Kabloları birleştir
    const wireEndpoints = new Set();
    for (const w of wires) {
      if (!w.from || !w.to) continue;
      const a = DA.pinKey(w.from.compId, w.from.pinId);
      const b = DA.pinKey(w.to.compId, w.to.pinId);
      uf.union(a, b);
      wireEndpoints.add(a);
      wireEndpoints.add(b);
      for (const ep of [w.from, w.to]) {
        const comp = compById.get(ep.compId);
        const def = comp && catalog[comp.type];
        if (def && def.isBreadboard) {
          const pin = def.pins.find(p => p.id === ep.pinId);
          if (pin) activeBreadboardStrips.add(comp.id + ':' + pin.stripId);
        }
      }
    }

    // 4. Grupları topla (sadece kablo veya breadboard dışı pin içeren anlamlı netleri tut)
    const groups = new Map(); // root -> { pins: [], wires: [], bbStrips: Set }
    for (const [key] of uf.parent.entries()) {
      const r = uf.find(key);
      if (!groups.has(r)) groups.set(r, { pinKeys: [], wires: [], bbStrips: new Set(), hasNonBb: false, hasWire: false });
      const g = groups.get(r);
      g.pinKeys.push(key);
      if (nonBbPinKeys.has(key)) g.hasNonBb = true;
      if (wireEndpoints.has(key)) g.hasWire = true;
      const { compId, pinId } = DA.parsePinKey(key);
      const comp = compById.get(compId);
      const def = comp && catalog[comp.type];
      if (def && def.isBreadboard) {
        const pin = def.pins.find(p => p.id === pinId);
        if (pin) g.bbStrips.add(compId + ':' + pin.stripId);
      }
    }

    for (const w of wires) {
      if (!w.from) continue;
      const r = uf.find(DA.pinKey(w.from.compId, w.from.pinId));
      const g = groups.get(r);
      if (g) g.wires.push(w.id);
    }

    // 5. Net nesnelerini adlandır ve oluştur
    const nets = [];
    const pinToNet = new Map(); // pinKey -> netId
    const wireToNet = new Map(); // wireId -> netId
    let netSeq = 1;

    for (const [, g] of groups.entries()) {
      const id = 'net_' + (netSeq++);
      if (!g.hasNonBb && !g.hasWire) {
        for (const pk of g.pinKeys) pinToNet.set(pk, id);
        continue;
      }

      const members = [];
      let isGnd = false;
      let powerVolts = [];
      let boardPinLabel = null;
      let nonBbCount = 0;

      for (const pk of g.pinKeys) {
        const { compId, pinId } = DA.parsePinKey(pk);
        const comp = compById.get(compId);
        const def = comp && catalog[comp.type];
        if (!def) continue;
        if (def.isBreadboard) continue;
        nonBbCount++;
        const pin = def.pins.find(p => p.id === pinId);
        if (!pin) continue;

        const isPowerActive = (def.isBoard ? (!comp.props || comp.props.usbPowered !== false) : (!comp.props || comp.props.enabled !== false));
        const isGroundSource = def.isBoard || def.simKind === 'power_source' || def.simKind === 'gnd_node' || def.simKind === 'signal_generator';

        if (pin.role === 'gnd' && isGroundSource) isGnd = true;
        if (pin.role === 'power_out' && isPowerActive) {
          const v = (comp.props && comp.props.voltage != null) ? Number(comp.props.voltage) : (pin.voltage || 5);
          powerVolts.push({ voltage: v, compId, pinId, compName: def.name });
        }
        if (def.isBoard && pin.role === 'io' && !boardPinLabel) {
          boardPinLabel = pin.id;
        }
        members.push({ compId, pinId, compType: comp.type, compName: def.name, pinName: pin.name, role: pin.role, pin });
      }

      // Tek bir izole pin (kablosuz ve breadboardsız) ise net listesini şişirme, ama floating input kontrolü için takip et
      const connected = (nonBbCount >= 2) || (g.wires.length > 0) || (g.bbStrips.size > 0 && nonBbCount >= 1);
      let name = 'NET-' + (netSeq - 1);
      if (isGnd) name = 'GND';
      else if (powerVolts.length > 0) name = powerVolts[0].voltage + 'V';
      else if (boardPinLabel) name = boardPinLabel;

      const netObj = {
        id,
        name,
        connected,
        isGnd,
        powerVolts,
        members,
        wires: g.wires,
        bbStrips: Array.from(g.bbStrips)
      };

      nets.push(netObj);
      for (const pk of g.pinKeys) pinToNet.set(pk, id);
      for (const wid of g.wires) wireToNet.set(wid, id);
    }

    const netById = new Map();
    for (const n of nets) netById.set(n.id, n);

    // 6. ERC (Elektriksel Kural Kontrolü)
    const warnings = DA.runERC(circuit, { nets, netById, pinToNet }, runtimeState);

    return {
      nets: nets.filter(n => n.connected),
      allNets: nets,
      netById,
      pinToNet,
      wireToNet,
      seatedHoles,
      warnings
    };
  };

  DA.runERC = function runERC(circuit, netData, runtimeState) {
    const catalog = DA.CATALOG || {};
    const comps = circuit.components || [];
    const warnings = [];
    const seen = new Set();

    function addWarn(severity, code, message, compIds, netId) {
      const key = code + '|' + (netId || '') + '|' + (compIds || []).join(',');
      if (seen.has(key)) return;
      seen.add(key);
      warnings.push({ severity, code, message, compIds: compIds || [], netId: netId || null });
    }

    // Net bazlı kontroller
    for (const net of netData.nets) {
      // 1. Kısa devre: Güç kaynağı çıkışı doğrudan GND'ye bağlı
      if (net.isGnd && net.powerVolts.length > 0) {
        const pv = net.powerVolts[0];
        addWarn('error', 'SHORT_CIRCUIT',
          `Kısa devre! ${pv.compName} (${pv.voltage}V) çıkışı doğrudan GND hattına bağlı (${net.name}).`,
          [pv.compId], net.id);
      }

      // 2. Gerilim kaynağı çakışması (ör. 5V ile 3.3V aynı hatta)
      if (net.powerVolts.length >= 2) {
        const volts = net.powerVolts.map(p => p.voltage);
        const minV = Math.min(...volts);
        const maxV = Math.max(...volts);
        if (maxV - minV > 0.35) {
          addWarn('error', 'VOLTAGE_CONFLICT',
            `Gerilim kaynağı çakışması! Aynı hatta ${minV}V ve ${maxV}V kaynakları doğrudan bağlı.`,
            net.powerVolts.map(p => p.compId), net.id);
        }
      }

      // 3. 3.3V pinine 5V veya üstü gerilim uygulanması
      let maxNetDriveV = net.powerVolts.length ? Math.max(...net.powerVolts.map(p => p.voltage)) : 0;
      const outputDrivers = [];

      for (const m of net.members) {
        const comp = comps.find(c => c.id === m.compId);
        const def = comp && catalog[comp.type];
        if (def && def.isBoard && runtimeState && runtimeState.boards && runtimeState.boards[comp.id]) {
          const bs = runtimeState.boards[comp.id];
          const ps = bs.pinStates && bs.pinStates[m.pinId];
          if (ps && ps.mode === 'OUTPUT') {
            const outV = ps.value > 0 ? def.mcuSpec.logicVoltage : 0;
            outputDrivers.push({ compId: comp.id, pinId: m.pinId, compName: def.name, level: ps.value > 0 ? 1 : 0, voltage: outV });
            if (outV > maxNetDriveV) maxNetDriveV = outV;
          }
        }
      }

      if (runtimeState && runtimeState.netVoltages && runtimeState.netVoltages[net.id] != null) {
        const simV = runtimeState.netVoltages[net.id];
        if (simV > maxNetDriveV) maxNetDriveV = simV;
      }

      if (maxNetDriveV > 3.6) {
        for (const m of net.members) {
          if (m.pin && m.pin.voltageRating && m.pin.voltageRating <= 3.3 && m.pin.role !== 'power_out' && m.pin.role !== 'power_in' && m.pin.role !== 'gnd') {
            addWarn('error', 'OVERVOLTAGE_3V3',
              `Aşırı gerilim riski! 3.3V dayanımlı ${m.compName} (${m.pinId}) pinine ${maxNetDriveV.toFixed(1)}V uygulanıyor. Seviye dönüştürücü kullanın.`,
              [m.compId], net.id);
          }
        }
      }

      // 4. Çakışan çıkışlar (iki OUTPUT aynı hatta zıt seviyede veya OUTPUT doğrudan GND/VCC'ye kısa devre)
      if (outputDrivers.length >= 2) {
        const hasHigh = outputDrivers.some(d => d.level === 1);
        const hasLow = outputDrivers.some(d => d.level === 0);
        if (hasHigh && hasLow) {
          addWarn('error', 'OUTPUT_CONTENTION',
            `Çakışan çıkış! Aynı hatta (${net.name}) biri HIGH diğeri LOW olan iki çıkış pini bağlı.`,
            outputDrivers.map(d => d.compId), net.id);
        } else {
          addWarn('warning', 'OUTPUT_TIED',
            `İki dijital çıkış pini aynı hatta (${net.name}) doğrudan bağlanmış; seviye değişiminde kısa devre oluşabilir.`,
            outputDrivers.map(d => d.compId), net.id);
        }
      }
      for (const d of outputDrivers) {
        if (d.level === 1 && net.isGnd) {
          addWarn('error', 'OUTPUT_SHORT_GND',
            `${d.compName} (${d.pinId}) pini HIGH çıkış verirken doğrudan GND'ye kısa devre!`,
            [d.compId], net.id);
        }
        if (d.level === 0 && net.powerVolts.length > 0) {
          addWarn('error', 'OUTPUT_SHORT_VCC',
            `${d.compName} (${d.pinId}) pini LOW çıkış verirken doğrudan güç kaynağına (${net.powerVolts[0].voltage}V) kısa devre!`,
            [d.compId], net.id);
        }
      }
    }

    // 5. LED kontrolleri (seri dirençsiz LED & ters bağlı LED)
    for (const c of comps) {
      const def = catalog[c.type];
      if (!def || def.simKind !== 'led') continue;
      const netA = netData.netById.get(netData.pinToNet.get(DA.pinKey(c.id, 'A')));
      const netK = netData.netById.get(netData.pinToNet.get(DA.pinKey(c.id, 'K')));
      if (!netA || !netK) continue;

      const getDirectVoltage = (net) => {
        if (net.isGnd) return { v: 0, direct: true };
        if (net.powerVolts.length > 0) return { v: net.powerVolts[0].voltage, direct: true };
        for (const m of net.members) {
          const mc = comps.find(x => x.id === m.compId);
          const md = mc && catalog[mc.type];
          if (md && md.isBoard && runtimeState && runtimeState.boards && runtimeState.boards[mc.id]) {
            const ps = runtimeState.boards[mc.id].pinStates && runtimeState.boards[mc.id].pinStates[m.pinId];
            if (ps && ps.mode === 'OUTPUT') {
              return { v: ps.value > 0 ? md.mcuSpec.logicVoltage : 0, direct: true };
            }
          }
          // Simülasyonun hesapladığı net gerilimi varsa kullan
        }
        if (runtimeState && runtimeState.netVoltages && runtimeState.netVoltages[net.id] != null) {
          return { v: runtimeState.netVoltages[net.id], direct: false };
        }
        return null;
      };

      const vA = getDirectVoltage(netA);
      const vK = getDirectVoltage(netK);

      if (vA && vK) {
        // Seri dirençsiz doğrudan besleme kontrolü (iki ucu da doğrudan kaynak/çıkış/GND)
        if (vA.direct && vK.direct && (vA.v - vK.v) > 2.2) {
          addWarn('warning', 'LED_NO_RESISTOR',
            `Seri direnç eksik! LED doğrudan ${(vA.v - vK.v).toFixed(1)}V kaynağa bağlı; akımı sınırlamak için 220Ω-1kΩ seri direnç ekleyin.`,
            [c.id], netA.id);
        }
        // Ters LED
        if ((vK.v - vA.v) > 1.2) {
          addWarn('warning', 'LED_REVERSED',
            `Ters bağlı LED! Katot (-) gerilimi (${vK.v.toFixed(1)}V), Anot (+) geriliminden (${vA.v.toFixed(1)}V) yüksek; LED ışık vermez.`,
            [c.id], netK.id);
        }
      }
    }

    // 6. Boşta kalan INPUT pini (simülasyon çalışırken INPUT olarak ayarlanan ama bağlı olmayan pin)
    if (runtimeState && runtimeState.boards) {
      for (const c of comps) {
        const def = catalog[c.type];
        if (!def || !def.isBoard) continue;
        const bs = runtimeState.boards[c.id];
        if (!bs || !bs.pinStates) continue;
        for (const pinId in bs.pinStates) {
          const ps = bs.pinStates[pinId];
          if (ps.mode === 'INPUT' && ps.explicitInput) {
            const netId = netData.pinToNet.get(DA.pinKey(c.id, pinId));
            const net = netId && netData.netById.get(netId);
            if (!net || !net.connected || (net.members.length <= 1 && net.wires.length === 0)) {
              addWarn('info', 'FLOATING_INPUT',
                `Boşta giriş pini: ${def.name} (${pinId}) INPUT modunda ancak hiçbir devreye bağlı değil (gürültü okuyabilir; INPUT_PULLUP veya dış direnç kullanın).`,
                [c.id], netId || null);
            }
          }
        }
      }
    }

    return warnings;
  };
})(typeof window !== 'undefined' ? window : globalThis);
