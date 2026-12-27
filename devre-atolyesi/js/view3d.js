/* Devre Atölyesi — Çevrimdışı 3D Masaüstü Görünüm Motoru (Harici Kütüphane Yok) */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  function parseHexRgb(hex) {
    if (!hex || typeof hex !== 'string') return [148, 163, 184];
    const m = hex.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/i);
    if (m) return [+m[1], +m[2], +m[3]];
    let h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return [148, 163, 184];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function shadeColor(hex, intensity) {
    const [r, g, b] = parseHexRgb(hex);
    const f = DA.clamp(intensity, 0.28, 1.35);
    return `rgb(${Math.min(255, Math.round(r * f))},${Math.min(255, Math.round(g * f))},${Math.min(255, Math.round(b * f))})`;
  }

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function normalize(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  const LIGHT_DIR = normalize([0.45, -0.5, 0.74]);

  class Workbench3DView {
    constructor(canvasEl, app) {
      this.canvas = canvasEl;
      this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
      this.app = app;
      this.active = false;
      this.autoRotate = false;

      this.yaw = -0.52;   // radyan (~ -30 derece)
      this.pitch = 0.72;  // radyan (~ 41 derece)
      this.distance = 620;
      this.target = { x: 320, y: 200, z: 0 };

      this._dragging = false;
      this._panning = false;
      this._lastMouse = null;
      this._animId = null;

      if (this.canvas) this._bindEvents();
    }

    _bindEvents() {
      this.canvas.addEventListener('mousedown', (e) => {
        if (!this.active) return;
        this._dragging = true;
        this._panning = (e.button === 2 || e.button === 1 || e.shiftKey);
        this._lastMouse = { x: e.clientX, y: e.clientY };
        this.autoRotate = false;
      });
      window.addEventListener('mousemove', (e) => {
        if (!this._dragging || !this.active || !this._lastMouse) return;
        const dx = e.clientX - this._lastMouse.x;
        const dy = e.clientY - this._lastMouse.y;
        this._lastMouse = { x: e.clientX, y: e.clientY };
        if (this._panning) {
          const scale = this.distance / 750;
          const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
          this.target.x -= (dx * cy - dy * sy) * scale;
          this.target.y -= (dx * sy + dy * cy) * scale;
        } else {
          this.yaw += dx * 0.008;
          this.pitch = DA.clamp(this.pitch + dy * 0.007, 0.14, 1.48);
        }
        this.render();
      });
      window.addEventListener('mouseup', () => {
        this._dragging = false;
        this._panning = false;
      });
      this.canvas.addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
      this.canvas.addEventListener('wheel', (e) => {
        if (!this.active) return;
        e.preventDefault();
        this.distance = DA.clamp(this.distance * (e.deltaY > 0 ? 1.1 : 0.91), 160, 2200);
        this.render();
      }, { passive: false });
    }

    setActive(on) {
      this.active = !!on;
      if (this.active) {
        this.fitToCircuit();
        this._startLoop();
      } else if (this._animId) {
        cancelAnimationFrame(this._animId);
        this._animId = null;
      }
    }

    setPreset(name) {
      this.autoRotate = false;
      if (name === 'top') { this.yaw = 0; this.pitch = 1.44; }
      else if (name === 'iso') { this.yaw = -0.58; this.pitch = 0.68; }
      else if (name === 'front') { this.yaw = 0; this.pitch = 0.35; }
      else if (name === 'spin') { this.autoRotate = true; }
      else { this.fitToCircuit(); }
      this.render();
    }

    fitToCircuit() {
      const comps = (this.app && this.app.circuit && this.app.circuit.components) || [];
      if (!comps.length) {
        this.target = { x: 300, y: 180, z: 0 };
        this.distance = 620;
        return;
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const c of comps) {
        const def = DA.CATALOG[c.type];
        if (!def) continue;
        const b = DA.getCompBounds(c, def);
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.width);
        maxY = Math.max(maxY, b.y + b.height);
      }
      this.target = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: 8 };
      const bw = Math.max(180, maxX - minX);
      const bh = Math.max(140, maxY - minY);
      const span = Math.max(280, Math.hypot(bw, bh));
      const rect = this.canvas ? this.canvas.getBoundingClientRect() : null;
      const aspectBoost = rect && rect.width > 0 && rect.height > 0 && rect.width < rect.height
        ? DA.clamp(rect.height / rect.width, 1.0, 1.45)
        : 1.0;
      this.distance = DA.clamp(span * 1.38 * aspectBoost, 340, 1800);
      this.yaw = -0.45;
      this.pitch = 0.68;
    }

    _startLoop() {
      if (this._animId) cancelAnimationFrame(this._animId);
      const tick = () => {
        if (!this.active) return;
        if (this.autoRotate) this.yaw += 0.008;
        this.render();
        this._animId = requestAnimationFrame(tick);
      };
      this._animId = requestAnimationFrame(tick);
    }

    // 3D dünya noktasını 2D ekran koordinatına + kamera derinliğine dönüştür
    project(wx, wy, wz, w, h) {
      const dx = wx - this.target.x;
      const dy = wy - this.target.y;
      const dz = wz - this.target.z;

      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      const rx = dx * cy - dy * sy;
      const ry = dx * sy + dy * cy;

      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const camY = ry * sp - dz * cp;
      const camZ = ry * cp + dz * sp + this.distance;

      const fov = Math.min(w, h) * 1.15;
      const depth = Math.max(20, camZ);
      const scale = fov / depth;
      return {
        sx: w / 2 + rx * scale,
        sy: h / 2 + camY * scale,
        z: camZ,
        scale
      };
    }

    // Bir bileşenin yerel (x,y,z) koordinatını dünya 3D koordinatına çevir
    compToWorld(comp, def, lx, ly, lz) {
      const piv = DA.getPivot(def);
      const rot = DA.rotateLocalPoint(lx, ly, piv.px, piv.py, comp.rotation || 0);
      return [comp.x + rot.x, comp.y + rot.y, lz];
    }

    // Sahneyi tüm 3D çokgenlere dönüştür (Node testlerinde de doğrulanabilir)
    buildSceneGeometry(circuit, simState) {
      const faces = [];  // { pts: [[x,y,z],...], color, stroke, alpha }
      const glows = [];  // { pt: [x,y,z], color, radius }
      const labels = []; // { pt: [x,y,z], text, color, size }
      const wires3d = []; // { pts: [[x,y,z],...], color, highlight }

      const addQuad = (p0, p1, p2, p3, baseColor, opts) => {
        const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
        const e2 = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
        const n = normalize(cross(e1, e2));
        const lit = 0.42 + 0.65 * Math.abs(dot(n, LIGHT_DIR));
        faces.push({
          pts: [p0, p1, p2, p3],
          color: opts && opts.unlit ? baseColor : shadeColor(baseColor, lit),
          stroke: opts && opts.stroke ? opts.stroke : null,
          alpha: opts && opts.alpha != null ? opts.alpha : 1
        });
      };

      const addBoxLocal = (comp, def, x1, y1, z1, x2, y2, z2, color, opts) => {
        const c = (x, y, z) => this.compToWorld(comp, def, x, y, z);
        const v000 = c(x1, y1, z1), v100 = c(x2, y1, z1), v110 = c(x2, y2, z1), v010 = c(x1, y2, z1);
        const v001 = c(x1, y1, z2), v101 = c(x2, y1, z2), v111 = c(x2, y2, z2), v011 = c(x1, y2, z2);
        const topCol = (opts && opts.topColor) || color;
        addQuad(v001, v101, v111, v011, topCol, opts); // Üst
        addQuad(v000, v100, v101, v001, color, opts);  // Ön
        addQuad(v100, v110, v111, v101, color, opts);  // Sağ
        addQuad(v110, v010, v011, v111, color, opts);  // Arka
        addQuad(v010, v000, v001, v011, color, opts);  // Sol
      };

      const addCylLocal = (comp, def, cx, cy, z0, z1, r, color, segs, opts) => {
        const n = segs || 10;
        const bot = [], top = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          bot.push(this.compToWorld(comp, def, x, y, z0));
          top.push(this.compToWorld(comp, def, x, y, z1));
        }
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          addQuad(bot[i], bot[j], top[j], top[i], color, opts);
        }
        // Üst kapak (çokgen)
        faces.push({
          pts: top,
          color: shadeColor((opts && opts.topColor) || color, 1.08),
          stroke: opts && opts.stroke ? opts.stroke : null,
          alpha: opts && opts.alpha != null ? opts.alpha : 1
        });
      };

      const comps = (circuit && circuit.components) || [];
      const nl = simState && simState.netlist;

      for (const comp of comps) {
        const def = DA.CATALOG[comp.type];
        if (!def) continue;
        const st = simState && simState.components && simState.components[comp.id];

        if (def.isBreadboard) {
          const w = def.width, h = def.height;
          addBoxLocal(comp, def, 0, 0, 0, w, h, 9, '#e2e8f0', { topColor: '#f8fafc', stroke: '#94a3b8' });
          // Orta oluk
          const ro = def.layout.rowOffset;
          addBoxLocal(comp, def, 10, ro + 48, 8.8, w - 10, ro + 62, 9.4, '#cbd5e1');
          if (def.layout.hasRails) {
            addBoxLocal(comp, def, 24, 13, 9.1, w - 24, 15.5, 9.4, '#2563eb');
            addBoxLocal(comp, def, 24, 35, 9.1, w - 24, 37.5, 9.4, '#dc2626');
            addBoxLocal(comp, def, 24, 173, 9.1, w - 24, 175.5, 9.4, '#dc2626');
            addBoxLocal(comp, def, 24, 195, 9.1, w - 24, 197.5, 9.4, '#2563eb');
          }
          // Örnek delik sıraları (hafif performans için sütun başı 2 şerit şematik dokusu)
          labels.push({ pt: this.compToWorld(comp, def, w / 2, ro + 55, 10), text: `${def.layout.cols} Sütun Breadboard`, color: '#64748b', size: 9 });
        } else if (def.isBoard) {
          const w = def.width, h = def.height;
          let pcbCol = '#0e7490';
          if (comp.type.startsWith('esp32')) pcbCol = '#1e293b';
          else if (comp.type === 'esp8266_nodemcu') pcbCol = '#172554';
          else if (comp.type === 'rpi_pico') pcbCol = '#15803d';
          else if (comp.type === 'stm32_bluepill') pcbCol = '#1d4ed8';

          // PCB gövde
          addBoxLocal(comp, def, 0, 0, 2, w, h, 6, pcbCol, { stroke: '#0f172a' });
          // USB konnektörü
          if (comp.type.startsWith('arduino_')) {
            addBoxLocal(comp, def, -6, 24, 6, 26, 58, 18, '#cbd5e1', { stroke: '#64748b' });
            addBoxLocal(comp, def, w * 0.44, h * 0.5, 6, w * 0.82, h * 0.68, 11, '#1e293b');
          } else {
            addBoxLocal(comp, def, w - 16, h / 2 - 14, 6, w + 4, h / 2 + 14, 14, '#cbd5e1', { stroke: '#64748b' });
            // ESP RF kalkanı
            if (comp.type.startsWith('esp')) {
              addBoxLocal(comp, def, 14, 28, 6, 76, h - 28, 12, '#cbd5e1', { stroke: '#94a3b8' });
            }
          }
          // Pin header blokları
          addBoxLocal(comp, def, 20, 6, 6, w - 20, 14, 14, '#0f172a');
          addBoxLocal(comp, def, 20, h - 14, 6, w - 20, h - 6, 14, '#0f172a');

          const bs = simState && simState.boards && simState.boards[comp.id];
          const usbOn = !comp.props || comp.props.usbPowered !== false;
          if (usbOn) glows.push({ pt: this.compToWorld(comp, def, w * 0.72, h * 0.3, 8), color: '#22c55e', radius: 7 });
          if (bs && bs.builtinLed) {
            glows.push({ pt: this.compToWorld(comp, def, w * 0.35, h * 0.35, 9), color: '#f59e0b', radius: 11 });
          }
          labels.push({ pt: this.compToWorld(comp, def, w / 2, h / 2, 13), text: def.name.split(' (')[0], color: '#f8fafc', size: 10 });
        } else if (def.simKind === 'led' || def.simKind === 'rgb_led') {
          const isRgb = def.simKind === 'rgb_led';
          const colKey = (comp.props && comp.props.color) || 'red';
          const cObj = DA.LED_COLORS[colKey] || DA.LED_COLORS.red;
          const bright = isRgb
            ? Math.max((st && st.r) || 0, (st && st.g) || 0, (st && st.b) || 0)
            : (st ? (st.brightness || 0) : 0);
          const hex = isRgb && bright > 0.05
            ? `rgb(${Math.round((st.r || 0) * 255)},${Math.round((st.g || 0) * 255)},${Math.round((st.b || 0) * 255)})`
            : (isRgb ? '#cbd5e1' : cObj.hex);
          // Bacaklar
          for (const p of def.pins) addBoxLocal(comp, def, p.x - 1, p.y - 1, 0, p.x + 1, p.y + 1, 14, '#cbd5e1');
          // LED gövde + kubbe
          const cx = def.width / 2, cy = def.height - 14;
          addCylLocal(comp, def, cx, cy, 13, 25, 8.5, hex, 10, { alpha: 0.55 + bright * 0.45 });
          addCylLocal(comp, def, cx, cy, 25, 29, 6, hex, 10, { alpha: 0.65 + bright * 0.35 });
          if (bright > 0.05) {
            glows.push({ pt: this.compToWorld(comp, def, cx, cy, 24), color: hex, radius: 14 + bright * 18 });
          }
        } else if (def.simKind === 'resistor') {
          const ohms = (comp.props && comp.props.ohms) || 220;
          const bands = DA.getResistorBands(ohms);
          addBoxLocal(comp, def, 9, 19, 0, 11, 21, 12, '#cbd5e1');
          addBoxLocal(comp, def, 49, 19, 0, 51, 21, 12, '#cbd5e1');
          addBoxLocal(comp, def, 10, 19, 10, 50, 21, 12, '#cbd5e1');
          addBoxLocal(comp, def, 17, 15, 8, 43, 25, 16, '#e7c697', { stroke: '#92400e' });
          bands.colors.forEach((bc, idx) => {
            addBoxLocal(comp, def, 20 + idx * 5, 14.8, 8.2, 23 + idx * 5, 25.2, 16.2, bc);
          });
        } else if (def.simKind === 'servo') {
          const ang = (st && st.angle != null) ? st.angle : 90;
          addBoxLocal(comp, def, 10, 14, 0, 70, 48, 24, '#2563eb', { stroke: '#1e3a8a' });
          addBoxLocal(comp, def, 4, 24, 16, 76, 36, 20, '#1d4ed8');
          addCylLocal(comp, def, 28, 30, 24, 30, 7, '#f8fafc', 10);
          // Canlı dönen servo kolu (3D)
          const rad = (ang - 90) * Math.PI / 180;
          const hx = 28 + Math.sin(rad) * 24;
          const hy = 30 - Math.cos(rad) * 24;
          const pA = this.compToWorld(comp, def, 28, 30, 31);
          const pB = this.compToWorld(comp, def, hx, hy, 31);
          wires3d.push({ pts: [pA, pB], color: '#f8fafc', width: 6 });
          labels.push({ pt: this.compToWorld(comp, def, 54, 32, 27), text: Math.round(ang) + '°', color: '#fff', size: 10 });
        } else if (def.simKind === 'dc_motor' || def.simKind === 'stepper') {
          const ang = (st && st.angle) || 0;
          const cx = def.width / 2, cy = def.height / 2 - 4;
          if (def.simKind === 'stepper') {
            addBoxLocal(comp, def, 10, 6, 0, def.width - 10, def.height - 16, 26, '#334155', { stroke: '#64748b' });
          } else {
            addCylLocal(comp, def, cx, cy, 0, 22, 20, '#94a3b8', 12, { stroke: '#475569' });
          }
          addCylLocal(comp, def, cx, cy, 22, 32, 4, '#f59e0b', 8);
          const rad = ang * Math.PI / 180;
          const p1 = this.compToWorld(comp, def, cx - Math.cos(rad) * 16, cy - Math.sin(rad) * 16, 32);
          const p2 = this.compToWorld(comp, def, cx + Math.cos(rad) * 16, cy + Math.sin(rad) * 16, 32);
          wires3d.push({ pts: [p1, p2], color: '#ef4444', width: 5 });
        } else if (def.simKind === 'oled_ssd1306' || def.simKind === 'lcd_i2c' || def.simKind === 'lcd_parallel') {
          const isOled = def.simKind === 'oled_ssd1306';
          addBoxLocal(comp, def, 2, 4, 2, def.width - 2, def.height - 10, 7, isOled ? '#1e3a8a' : '#15803d', { stroke: '#0f172a' });
          const powered = !!(st && st.powered);
          const scrCol = isOled ? '#020617' : (powered ? '#84cc16' : '#1e293b');
          addBoxLocal(comp, def, 10, 14, 7, def.width - 10, def.height - 16, 13, scrCol, { stroke: '#334155', unlit: true });
          if (isOled && powered && st && st.drawList && st.drawList.length) {
            const firstTxt = st.drawList.filter(d => d.op === 'text').slice(0, 3).map(d => d.text).join(' ');
            labels.push({ pt: this.compToWorld(comp, def, def.width / 2, def.height / 2, 15), text: firstTxt.slice(0, 22), color: '#38bdf8', size: 9 });
          } else if (!isOled && powered && st && st.lines) {
            labels.push({ pt: this.compToWorld(comp, def, def.width / 2, def.height / 2 - 4, 15), text: (st.lines[0] || '').trim().slice(0, 16), color: '#14532d', size: 9 });
          }
        } else if (def.simKind === 'ws2812_strip') {
          addBoxLocal(comp, def, 12, 6, 2, 136, 34, 7, '#0f172a', { stroke: '#475569' });
          const pixels = (st && st.pixels) || [];
          for (let i = 0; i < 8; i++) {
            const col = pixels[i] || '#334155';
            addBoxLocal(comp, def, 20 + i * 14, 14, 7, 30 + i * 14, 26, 11, col, { unlit: true });
            if (col !== '#334155' && col !== 'rgb(0,0,0)') {
              glows.push({ pt: this.compToWorld(comp, def, 25 + i * 14, 20, 12), color: col, radius: 11 });
            }
          }
        } else if (def.simKind === 'hcsr04') {
          addBoxLocal(comp, def, 4, 4, 2, 96, 46, 7, '#1d4ed8', { stroke: '#1e3a8a' });
          addCylLocal(comp, def, 24, 22, 7, 22, 13, '#cbd5e1', 12, { stroke: '#64748b' });
          addCylLocal(comp, def, 76, 22, 7, 22, 13, '#cbd5e1', 12, { stroke: '#64748b' });
        } else if (def.simKind === 'potentiometer') {
          const val = (comp.props && comp.props.value != null) ? comp.props.value : 50;
          addCylLocal(comp, def, 30, 24, 2, 12, 16, '#1e40af', 12);
          addCylLocal(comp, def, 30, 24, 12, 26, 9, '#1e293b', 10, { stroke: '#64748b' });
          const rad = (-135 + val * 2.7) * Math.PI / 180;
          wires3d.push({
            pts: [this.compToWorld(comp, def, 30, 24, 27), this.compToWorld(comp, def, 30 + Math.sin(rad) * 8, 24 - Math.cos(rad) * 8, 27)],
            color: '#f8fafc', width: 3
          });
        } else if (def.simKind === 'push_button') {
          const pressed = !!(comp.props && comp.props.pressed);
          addBoxLocal(comp, def, 6, 6, 2, 34, 34, 9, '#cbd5e1', { stroke: '#475569' });
          addCylLocal(comp, def, 20, 20, 9, pressed ? 11.5 : 16, 8, pressed ? '#ef4444' : '#1e293b', 10);
        } else if (def.simKind === 'relay') {
          const on = !!(st && st.energized);
          addBoxLocal(comp, def, 4, 12, 2, 76, 56, 7, '#1e293b');
          addBoxLocal(comp, def, 10, 16, 7, 54, 48, 26, '#2563eb', { stroke: '#1d4ed8' });
          if (on) glows.push({ pt: this.compToWorld(comp, def, 64, 30, 9), color: '#22c55e', radius: 9 });
        } else if (def.simKind === 'dht') {
          addBoxLocal(comp, def, 6, 4, 2, 54, 52, 18, comp.type === 'dht11' ? '#0284c7' : '#e2e8f0', { stroke: '#475569' });
        } else if (def.simKind === 'buzzer_active' || def.simKind === 'buzzer_passive') {
          const on = !!(st && st.active);
          addCylLocal(comp, def, 25, 20, 2, 18, 15, '#1e293b', 12, { stroke: on ? '#f59e0b' : '#475569' });
          if (on) glows.push({ pt: this.compToWorld(comp, def, 25, 20, 20), color: '#f59e0b', radius: 15 });
        } else {
          // Genel 3D blok (DIP entegre, transistör, pil, sensör, kondansatör vb.)
          const h3d = def.category === 'semiconductors' ? 11 : (def.category === 'controls_power' ? 16 : 12);
          const col = def.category === 'semiconductors' ? '#1e293b' : (def.category === 'sensors' ? '#1e3a8a' : '#475569');
          addBoxLocal(comp, def, 4, 4, 2, def.width - 4, def.height - 8, h3d, col, { stroke: '#64748b' });
          if (def.simKind === 'ic_555' && st && st.outHigh) {
            glows.push({ pt: this.compToWorld(comp, def, def.width / 2, def.height / 2, h3d + 2), color: '#22c55e', radius: 9 });
          }
        }
      }

      // 3D Parabolik Atlama Kabloları
      for (const wire of (circuit.wires || [])) {
        const c1 = comps.find(c => c.id === wire.from.compId);
        const c2 = comps.find(c => c.id === wire.to.compId);
        const d1 = c1 && DA.CATALOG[c1.type];
        const d2 = c2 && DA.CATALOG[c2.type];
        if (!c1 || !c2 || !d1 || !d2) continue;
        const pin1 = d1.pins.find(p => p.id === wire.from.pinId);
        const pin2 = d2.pins.find(p => p.id === wire.to.pinId);
        if (!pin1 || !pin2) continue;
        const p1 = DA.getPinWorldPos(c1, d1, pin1);
        const p2 = DA.getPinWorldPos(c2, d2, pin2);
        const z1 = d1.isBreadboard ? 9.5 : (d1.isBoard ? 14 : 6);
        const z2 = d2.isBreadboard ? 9.5 : (d2.isBoard ? 14 : 6);
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const peakZ = Math.max(z1, z2) + Math.min(70, 16 + dist * 0.14);
        const pts = [];
        const steps = 14;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const x = p1.x + (p2.x - p1.x) * t;
          const y = p1.y + (p2.y - p1.y) * t;
          const baseZ = z1 + (z2 - z1) * t;
          const arch = 4 * t * (1 - t) * (peakZ - baseZ);
          pts.push([x, y, baseZ + arch]);
        }
        const hl = this.app && this.app.canvas && this.app.canvas.highlightedNetId && nl && nl.wireToNet.get(wire.id) === this.app.canvas.highlightedNetId;
        wires3d.push({ pts, color: wire.color || '#ef4444', highlight: !!hl, width: hl ? 4.2 : 2.8 });
      }

      return { faces, glows, labels, wires3d };
    }

    render() {
      if (!this.canvas || !this.ctx || !this.active) return;
      const rect = this.canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
      }
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Tema uyumlu 3D stüdyo arka planı (Açık mühendislik tezgahı / Nötr karbon)
      const isDark = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (isDark) {
        bg.addColorStop(0, '#141517');
        bg.addColorStop(1, '#1d2024');
      } else {
        bg.addColorStop(0, '#e6ebf0');
        bg.addColorStop(1, '#d8dfe8');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 3D çalışma masası ızgarası (z = 0 düzlemi)
      const gx0 = Math.floor((this.target.x - 500) / 50) * 50;
      const gy0 = Math.floor((this.target.y - 400) / 50) * 50;
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(20,24,31,0.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = gx0; x <= gx0 + 1000; x += 50) {
        const a = this.project(x, gy0, 0, w, h);
        const b = this.project(x, gy0 + 800, 0, w, h);
        ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
      }
      for (let y = gy0; y <= gy0 + 800; y += 50) {
        const a = this.project(gx0, y, 0, w, h);
        const b = this.project(gx0 + 1000, y, 0, w, h);
        ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
      }
      ctx.stroke();

      const scene = this.buildSceneGeometry(this.app.circuit, this.app.simulator.state);

      // Yüzeyleri kamera derinliğine göre arkadan öne sırala (Painter's Algorithm)
      const projectedFaces = scene.faces.map(f => {
        const proj = f.pts.map(p => this.project(p[0], p[1], p[2], w, h));
        const avgZ = proj.reduce((s, p) => s + p.z, 0) / proj.length;
        return { f, proj, avgZ };
      });
      projectedFaces.sort((a, b) => b.avgZ - a.avgZ);

      for (const item of projectedFaces) {
        const pts = item.proj;
        ctx.save();
        ctx.globalAlpha = item.f.alpha;
        ctx.fillStyle = item.f.color;
        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
        ctx.closePath();
        ctx.fill();
        if (item.f.stroke) {
          ctx.strokeStyle = item.f.stroke;
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3D Parabolik kablolar
      for (const wire of scene.wires3d) {
        const pts = wire.pts.map(p => this.project(p[0], p[1], p[2], w, h));
        if (pts.length < 2) continue;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (wire.highlight) {
          ctx.strokeStyle = 'rgba(56,189,248,0.55)';
          ctx.lineWidth = (wire.width || 3) + 5;
          ctx.beginPath();
          pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy));
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(2,6,23,0.45)';
        ctx.lineWidth = (wire.width || 2.8) + 1.5;
        ctx.beginPath();
        pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.sx, p.sy + 1) : ctx.lineTo(p.sx, p.sy + 1));
        ctx.stroke();

        ctx.strokeStyle = wire.color;
        ctx.lineWidth = wire.width || 2.8;
        ctx.beginPath();
        pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy));
        ctx.stroke();
        ctx.restore();
      }

      // Canlı 3D LED ışımaları
      for (const g of scene.glows) {
        const p = this.project(g.pt[0], g.pt[1], g.pt[2], w, h);
        const r = Math.max(6, g.radius * p.scale);
        const grad = ctx.createRadialGradient(p.sx, p.sy, 1, p.sx, p.sy, r);
        const [cr, cg, cb] = parseHexRgb(g.color);
        grad.addColorStop(0, `rgba(${cr},${cg},${cb},0.95)`);
        grad.addColorStop(0.45, `rgba(${cr},${cg},${cb},0.45)`);
        grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3D Etiketler ve canlı ekran yazıları
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const lbl of scene.labels) {
        const p = this.project(lbl.pt[0], lbl.pt[1], lbl.pt[2], w, h);
        const fs = DA.clamp(Math.round(lbl.size * p.scale), 8, 18);
        ctx.font = `700 ${fs}px ui-monospace, monospace`;
        ctx.fillStyle = lbl.color;
        ctx.fillText(lbl.text, p.sx, p.sy);
      }

      ctx.restore();
    }
  }

  DA.Workbench3DView = Workbench3DView;
})(typeof window !== 'undefined' ? window : globalThis);
