/* Devre Atölyesi — Sonsuz SVG Çalışma Tuvali, Kablolama ve Etkileşim Motoru */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  class CircuitCanvas {
    constructor(svgEl, app) {
      this.svg = svgEl;
      this.app = app;

      this.view = { x: -80, y: -40, zoom: 1.0 };
      this.selectedCompIds = new Set();
      this.selectedWireId = null;
      this.highlightedNetId = null;

      this.wireColor = '#ef4444';
      this.wireStyle = 'orthogonal'; // 'orthogonal' | 'curved'
      this.snapToGrid = true;
      this.spaceDown = false;

      // Etkileşim durumları
      this.mode = 'idle'; // 'idle' | 'pan' | 'dragComp' | 'wire' | 'marquee'
      this.panStart = null;
      this.dragStartWorld = null;
      this.dragOrigins = null;
      this.marqueeStart = null;
      this.marqueeRect = null;

      // Çizilmekte olan kablo
      this.drawingWire = null; // { from: {compId, pinId}, points: [{x,y}], cursor: {x,y} }

      this._initLayers();
      this._bindEvents();
      this._updateViewBox();
    }

    _initLayers() {
      this.svg.innerHTML = `
        <defs>
          <pattern id="da-grid-small" width="10" height="10" patternUnits="userSpaceOnUse">
            <circle class="grid-dot" cx="0.6" cy="0.6" r="0.65"/>
          </pattern>
          <pattern id="da-grid-large" width="100" height="100" patternUnits="userSpaceOnUse">
            <rect width="100" height="100" fill="url(#da-grid-small)"/>
            <path class="grid-cross" d="M 0 0 L 4 0 M 0 0 L 0 4 M 96 0 L 100 0 M 0 96 L 0 100" fill="none" stroke-width="0.9"/>
          </pattern>
        </defs>
        <rect id="da-bg-grid" x="-20000" y="-20000" width="40000" height="40000" fill="url(#da-grid-large)"/>
        <g id="da-layer-breadboards"></g>
        <g id="da-layer-components"></g>
        <g id="da-layer-wires"></g>
        <g id="da-layer-overlay"></g>
      `;
      this.layerBB = this.svg.querySelector('#da-layer-breadboards');
      this.layerComps = this.svg.querySelector('#da-layer-components');
      this.layerWires = this.svg.querySelector('#da-layer-wires');
      this.layerOverlay = this.svg.querySelector('#da-layer-overlay');
    }

    clientToWorld(clientX, clientY) {
      const rect = this.svg.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: this.view.x + sx / this.view.zoom,
        y: this.view.y + sy / this.view.zoom
      };
    }

    _updateViewBox() {
      const rect = this.svg.getBoundingClientRect();
      const w = Math.max(200, rect.width || 1000) / this.view.zoom;
      const h = Math.max(200, rect.height || 650) / this.view.zoom;
      this.svg.setAttribute('viewBox', `${this.view.x.toFixed(2)} ${this.view.y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);
      const zoomBadge = document.getElementById('zoom-level');
      if (zoomBadge) zoomBadge.textContent = Math.round(this.view.zoom * 100) + '%';
    }

    zoomBy(factor, clientX, clientY) {
      const rect = this.svg.getBoundingClientRect();
      const cx = clientX != null ? clientX : rect.left + rect.width / 2;
      const cy = clientY != null ? clientY : rect.top + rect.height / 2;
      const before = this.clientToWorld(cx, cy);
      this.view.zoom = DA.clamp(this.view.zoom * factor, 0.25, 4.0);
      const after = this.clientToWorld(cx, cy);
      this.view.x += before.x - after.x;
      this.view.y += before.y - after.y;
      this._updateViewBox();
    }

    fitToCircuit(circuit) {
      const comps = (circuit && circuit.components) || [];
      if (!comps.length) {
        this.view = { x: -80, y: -40, zoom: 1.0 };
        this._updateViewBox();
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
      if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
        this.view = { x: -80, y: -40, zoom: 1.0 };
        this._updateViewBox();
        return;
      }
      const rect = this.svg.getBoundingClientRect();
      const vw = Math.max(300, rect.width || 900);
      const vh = Math.max(250, rect.height || 600);
      const pad = 60;
      const cw = Math.max(100, maxX - minX + pad * 2);
      const ch = Math.max(100, maxY - minY + pad * 2);
      const z = DA.clamp(Math.min(vw / cw, vh / ch), 0.35, 1.8);
      this.view.zoom = z;
      this.view.x = (minX + maxX) / 2 - vw / (2 * z);
      this.view.y = (minY + maxY) / 2 - vh / (2 * z);
      this._updateViewBox();
    }

    _bindEvents() {
      // Resize takip
      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => this._updateViewBox());
        this._ro.observe(this.svg);
      }

      this.svg.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        this.zoomBy(factor, e.clientX, e.clientY);
      }, { passive: false });

      this.svg.addEventListener('contextmenu', (e) => {
        if (this.mode === 'wire') {
          e.preventDefault();
          this.cancelWire();
        }
      });

      this.svg.addEventListener('mousedown', (e) => this._onMouseDown(e));
      window.addEventListener('mousemove', (e) => this._onMouseMove(e));
      window.addEventListener('mouseup', (e) => this._onMouseUp(e));

      // Drag & Drop bileşen kütüphanesinden ekleme
      this.svg.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      });
      this.svg.addEventListener('drop', (e) => {
        e.preventDefault();
        const compType = e.dataTransfer.getData('text/da-component');
        if (!compType || !DA.CATALOG[compType]) return;
        const w = this.clientToWorld(e.clientX, e.clientY);
        const def = DA.CATALOG[compType];
        const x = DA.snap(w.x - def.width / 2);
        const y = DA.snap(w.y - def.height / 2);
        this.app.addComponent(compType, x, y);
      });
    }

    cancelWire() {
      this.drawingWire = null;
      this.mode = 'idle';
      this.renderOverlay();
      this.app.setStatus('Kablo çizimi iptal edildi.');
    }

    _findPinHit(target) {
      if (!target || !target.classList) return null;
      if (target.classList.contains('pin-dot') || target.classList.contains('bb-hole')) {
        return {
          compId: target.getAttribute('data-comp-id'),
          pinId: target.getAttribute('data-pin-id')
        };
      }
      return null;
    }

    _onMouseDown(e) {
      const world = this.clientToWorld(e.clientX, e.clientY);

      // Orta tuş veya Space+Sol tuş => Kaydır (Pan)
      if (e.button === 1 || (e.button === 0 && this.spaceDown)) {
        e.preventDefault();
        this.mode = 'pan';
        this.panStart = { clientX: e.clientX, clientY: e.clientY, vx: this.view.x, vy: this.view.y };
        this.svg.style.cursor = 'grabbing';
        return;
      }
      if (e.button !== 0) return;

      // 1. Pin veya breadboard deliğine tıklandı mı? -> Kablo başlat / bitir
      const pinHit = this._findPinHit(e.target);
      if (pinHit) {
        e.stopPropagation();
        if (this.mode === 'wire' && this.drawingWire) {
          // Aynı pine tıklamadıysa kabloyu tamamla
          if (pinHit.compId !== this.drawingWire.from.compId || pinHit.pinId !== this.drawingWire.from.pinId) {
            this.app.addWire(this.drawingWire.from, pinHit, this.drawingWire.points, this.wireColor, this.wireStyle);
          }
          this.drawingWire = null;
          this.mode = 'idle';
          this.renderOverlay();
        } else {
          this.mode = 'wire';
          this.selectedWireId = null;
          this.drawingWire = {
            from: pinHit,
            points: [],
            cursor: { x: DA.snap(world.x), y: DA.snap(world.y) }
          };
          // Bu pinin netini vurgula
          const nl = this.app.simulator.state.netlist;
          if (nl) {
            this.highlightedNetId = nl.pinToNet.get(DA.pinKey(pinHit.compId, pinHit.pinId)) || null;
          }
          this.render();
          this.app.setStatus('Kablo çiziliyor: ara köşe için boş alana, bitirmek için hedef pine tıklayın (İptal: ESC).');
        }
        return;
      }

      // 2. Kablo çizim modundayken boş alana tıklandıysa ara köşe (waypoint) ekle
      if (this.mode === 'wire' && this.drawingWire) {
        this.drawingWire.points.push({ x: DA.snap(world.x), y: DA.snap(world.y) });
        this.renderOverlay();
        return;
      }

      // 3. Kabloya tıklandı mı?
      const wireEl = e.target.closest && e.target.closest('.da-wire');
      if (wireEl) {
        e.stopPropagation();
        const wid = wireEl.getAttribute('data-wire-id');
        this.selectedCompIds.clear();
        this.selectedWireId = wid;
        const nl = this.app.simulator.state.netlist;
        this.highlightedNetId = (nl && nl.wireToNet.get(wid)) || null;
        this.app.onSelectionChange();
        this.render();
        return;
      }

      // 4. Bileşene tıklandı mı?
      const compEl = e.target.closest && e.target.closest('.da-comp');
      if (compEl) {
        e.stopPropagation();
        const cid = compEl.getAttribute('data-comp-id');
        const comp = this.app.circuit.components.find(c => c.id === cid);
        const def = comp && DA.CATALOG[comp.type];

        // Simülasyon çalışırken tuval üzerinde doğrudan buton/anahtar etkileşimi!
        if (this.app.simulator.running && def && !e.shiftKey) {
          if (def.simKind === 'push_button') {
            comp.props.pressed = true;
            this._activePressComp = comp;
            this.app.onLiveControlChanged();
            return;
          } else if (def.simKind === 'switch_spst') {
            comp.props.closed = !comp.props.closed;
            this.app.onLiveControlChanged();
            return;
          } else if (def.simKind === 'slide_switch') {
            comp.props.position = comp.props.position === 'right' ? 'left' : 'right';
            this.app.onLiveControlChanged();
            return;
          }
        }

        this.selectedWireId = null;
        this.highlightedNetId = null;
        if (e.shiftKey) {
          if (this.selectedCompIds.has(cid)) this.selectedCompIds.delete(cid);
          else this.selectedCompIds.add(cid);
        } else {
          if (!this.selectedCompIds.has(cid)) {
            this.selectedCompIds.clear();
            this.selectedCompIds.add(cid);
          }
        }
        this.app.onSelectionChange();

        // Sürükleme başlat
        this.mode = 'dragComp';
        this.dragStartWorld = world;
        this.dragOrigins = new Map();
        for (const id of this.selectedCompIds) {
          const c = this.app.circuit.components.find(x => x.id === id);
          if (c) this.dragOrigins.set(id, { x: c.x, y: c.y });
        }
        this._dragMoved = false;
        this.render();
        return;
      }

      // 5. Boş alan => Seçimi temizle & çoklu seçim çerçevesi (marquee) başlat
      if (!e.shiftKey) {
        this.selectedCompIds.clear();
        this.selectedWireId = null;
        this.highlightedNetId = null;
        this.app.onSelectionChange();
      }
      this.mode = 'marquee';
      this.marqueeStart = world;
      this.marqueeRect = { x: world.x, y: world.y, width: 0, height: 0 };
      this.render();
    }

    _onMouseMove(e) {
      if (this.mode === 'pan' && this.panStart) {
        const dx = (e.clientX - this.panStart.clientX) / this.view.zoom;
        const dy = (e.clientY - this.panStart.clientY) / this.view.zoom;
        this.view.x = this.panStart.vx - dx;
        this.view.y = this.panStart.vy - dy;
        this._updateViewBox();
        return;
      }

      const world = this.clientToWorld(e.clientX, e.clientY);

      if (this.mode === 'dragComp' && this.dragOrigins) {
        const dx = world.x - this.dragStartWorld.x;
        const dy = world.y - this.dragStartWorld.y;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this._dragMoved = true;
        for (const [id, orig] of this.dragOrigins.entries()) {
          const c = this.app.circuit.components.find(x => x.id === id);
          if (!c) continue;
          c.x = this.snapToGrid ? DA.snap(orig.x + dx) : Math.round(orig.x + dx);
          c.y = this.snapToGrid ? DA.snap(orig.y + dy) : Math.round(orig.y + dy);
        }
        this.app.recomputeNetlist();
        this.render();
        return;
      }

      if (this.mode === 'wire' && this.drawingWire) {
        this.drawingWire.cursor = { x: DA.snap(world.x), y: DA.snap(world.y) };
        this.renderOverlay();
        return;
      }

      if (this.mode === 'marquee' && this.marqueeStart) {
        const x = Math.min(this.marqueeStart.x, world.x);
        const y = Math.min(this.marqueeStart.y, world.y);
        const width = Math.abs(world.x - this.marqueeStart.x);
        const height = Math.abs(world.y - this.marqueeStart.y);
        this.marqueeRect = { x, y, width, height };
        this.renderOverlay();
        return;
      }

      // Boşta gezinirken canlı gerilim/akım/net prob ipucu göster
      this._updateProbeTooltip(e);
    }

    _updateProbeTooltip(e) {
      const tip = document.getElementById('probe-tooltip');
      if (!tip) return;
      if (this.mode !== 'idle') { tip.style.display = 'none'; return; }
      const nl = this.app.simulator.state.netlist;
      const netV = this.app.simulator.state.netVoltages || {};
      const netPwm = this.app.simulator.state.netPwm || {};
      let text = '';

      const pinHit = this._findPinHit(e.target);
      if (pinHit) {
        const comp = this.app.circuit.components.find(c => c.id === pinHit.compId);
        const def = comp && DA.CATALOG[comp.type];
        const pin = def && def.pins.find(p => p.id === pinHit.pinId);
        const nid = nl && nl.pinToNet.get(DA.pinKey(pinHit.compId, pinHit.pinId));
        const net = nid && nl.netById.get(nid);
        const v = nid && netV[nid] != null ? DA.formatVolts(netV[nid]) : '—';
        const pwm = nid && netPwm[nid] ? ` • PWM ${Math.round(netPwm[nid].duty * 100)}%` : '';
        text = `${pin ? pin.name : pinHit.pinId}${net ? ' [' + net.name + ']' : ''} • ${v}${pwm}`;
      } else {
        const wireEl = e.target && e.target.closest && e.target.closest('.da-wire');
        if (wireEl) {
          const wid = wireEl.getAttribute('data-wire-id');
          const nid = nl && nl.wireToNet.get(wid);
          const net = nid && nl.netById.get(nid);
          const v = nid && netV[nid] != null ? DA.formatVolts(netV[nid]) : '—';
          const pwm = nid && netPwm[nid] ? ` • PWM ${Math.round(netPwm[nid].duty * 100)}%` : '';
          text = `Kablo ${net ? '[' + net.name + ']' : ''} • ${v}${pwm}`;
        } else if (this.app.simulator.running) {
          const compEl = e.target && e.target.closest && e.target.closest('.da-comp');
          if (compEl) {
            const cid = compEl.getAttribute('data-comp-id');
            const st = this.app.simulator.state.components[cid];
            if (st && st.currentMa != null && st.brightness > 0) {
              text = `LED • ${st.currentMa.toFixed(1)} mA (${Math.round(st.brightness * 100)}%)`;
            } else if (st && st.rpm) {
              text = `Motor • ${Math.round(st.rpm)} RPM (${st.voltage.toFixed(1)}V)`;
            }
          }
        }
      }

      if (!text) {
        tip.style.display = 'none';
        return;
      }
      const wrapRect = this.svg.parentElement.getBoundingClientRect();
      tip.textContent = text;
      tip.style.left = Math.min(wrapRect.width - 210, Math.max(8, e.clientX - wrapRect.left + 14)) + 'px';
      tip.style.top = Math.max(8, e.clientY - wrapRect.top - 32) + 'px';
      tip.style.display = 'block';
    }

    _onMouseUp() {
      if (this._activePressComp) {
        this._activePressComp.props.pressed = false;
        this._activePressComp = null;
        this.app.onLiveControlChanged();
      }

      if (this.mode === 'pan') {
        this.mode = 'idle';
        this.panStart = null;
        this.svg.style.cursor = this.spaceDown ? 'grab' : 'default';
        return;
      }

      if (this.mode === 'dragComp') {
        this.mode = 'idle';
        let actuallyMoved = false;
        if (this._dragMoved && this.dragOrigins) {
          for (const [id, orig] of this.dragOrigins.entries()) {
            const c = this.app.circuit.components.find(x => x.id === id);
            if (c && (c.x !== orig.x || c.y !== orig.y)) { actuallyMoved = true; break; }
          }
        }
        if (actuallyMoved) {
          this.app.pushUndo('Bileşen taşındı');
          this.app.saveAuto();
        }
        this.dragOrigins = null;
        return;
      }

      if (this.mode === 'marquee' && this.marqueeRect) {
        const r = this.marqueeRect;
        if (r.width > 5 && r.height > 5) {
          for (const c of this.app.circuit.components) {
            const def = DA.CATALOG[c.type];
            if (!def || def.isBreadboard) continue;
            const b = DA.getCompBounds(c, def);
            const overlaps = !(b.x + b.width < r.x || b.x > r.x + r.width || b.y + b.height < r.y || b.y > r.y + r.height);
            if (overlaps) this.selectedCompIds.add(c.id);
          }
          this.app.onSelectionChange();
        }
        this.mode = 'idle';
        this.marqueeRect = null;
        this.marqueeStart = null;
        this.render();
      }
    }

    _getEndpointWorld(ep) {
      const comp = this.app.circuit.components.find(c => c.id === ep.compId);
      const def = comp && DA.CATALOG[comp.type];
      if (!comp || !def) return null;
      const pin = def.pins.find(p => p.id === ep.pinId);
      if (!pin) return null;
      return DA.getPinWorldPos(comp, def, pin);
    }

    buildWirePath(p1, p2, waypoints, style) {
      const pts = [p1].concat(waypoints || []).concat([p2]);
      if (style === 'curved' && pts.length === 2) {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const bend = Math.min(60, Math.hypot(dx, dy) * 0.3);
        const cx = (p1.x + p2.x) / 2;
        const cy = (p1.y + p2.y) / 2 - bend;
        return `M ${p1.x},${p1.y} Q ${cx},${cy} ${p2.x},${p2.y}`;
      }
      if (style === 'orthogonal' && pts.length === 2) {
        // Temiz L köşesi (yatay + dikey)
        if (Math.abs(p1.x - p2.x) < 1 || Math.abs(p1.y - p2.y) < 1) {
          return `M ${p1.x},${p1.y} L ${p2.x},${p2.y}`;
        }
        const midX = DA.snap((p1.x + p2.x) / 2);
        return `M ${p1.x},${p1.y} L ${midX},${p1.y} L ${midX},${p2.y} L ${p2.x},${p2.y}`;
      }
      // Köşeli çoklu nokta yolu
      if (style === 'curved' && pts.length > 2) {
        let d = `M ${pts[0].x},${pts[0].y}`;
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = (pts[i].x + pts[i + 1].x) / 2;
          const yc = (pts[i].y + pts[i + 1].y) / 2;
          d += ` Q ${pts[i].x},${pts[i].y} ${xc},${yc}`;
        }
        const last = pts[pts.length - 1];
        return d + ` L ${last.x},${last.y}`;
      }
      return pts.map((p, i) => (i === 0 ? 'M' : 'L') + ` ${p.x},${p.y}`).join(' ');
    }

    render() {
      const circuit = this.app.circuit;
      const simState = this.app.simulator.state;
      const nl = simState.netlist;

      // Vurgulanan netin breadboard şeritlerini hazırla
      simState.highlightedStrips = {};
      if (this.highlightedNetId && nl && nl.netById.has(this.highlightedNetId)) {
        const net = nl.netById.get(this.highlightedNetId);
        for (const sKey of net.bbStrips) {
          const idx = sKey.indexOf(':');
          const bbId = sKey.slice(0, idx);
          const stripId = sKey.slice(idx + 1);
          if (!simState.highlightedStrips[bbId]) simState.highlightedStrips[bbId] = [];
          simState.highlightedStrips[bbId].push(stripId);
        }
      }

      // 1. Breadboard katmanı (en altta)
      const bbHtml = [];
      const compHtml = [];

      for (const c of circuit.components) {
        const def = DA.CATALOG[c.type];
        if (!def) continue;
        const piv = DA.getPivot(def);
        const sel = this.selectedCompIds.has(c.id);
        const hasErr = simState.warnings && simState.warnings.some(w => w.severity === 'error' && w.compIds.includes(c.id));
        const hasWarn = !hasErr && simState.warnings && simState.warnings.some(w => w.severity === 'warning' && w.compIds.includes(c.id));

        const g = [
          `<g class="da-comp ${sel ? 'selected' : ''}" data-comp-id="${c.id}" transform="translate(${c.x}, ${c.y}) rotate(${c.rotation || 0}, ${piv.px}, ${piv.py})">`,
          def.svg(c, simState),
          sel ? `<rect x="-3" y="-3" width="${def.width + 6}" height="${def.height + 6}" rx="5" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="5,3" pointer-events="none"/>` : '',
          hasErr ? `<circle cx="${def.width - 2}" cy="2" r="7" fill="#dc2626" stroke="#fff" stroke-width="1.2" pointer-events="none"/><text x="${def.width - 2}" y="5" text-anchor="middle" font-size="9" font-weight="800" fill="#fff" pointer-events="none">!</text>` : '',
          hasWarn ? `<circle cx="${def.width - 2}" cy="2" r="7" fill="#d97706" stroke="#fff" stroke-width="1.2" pointer-events="none"/><text x="${def.width - 2}" y="5" text-anchor="middle" font-size="9" font-weight="800" fill="#fff" pointer-events="none">!</text>` : '',
          `</g>`
        ].join('');

        if (def.isBreadboard) bbHtml.push(g);
        else compHtml.push(g);
      }

      this.layerBB.innerHTML = bbHtml.join('');
      this.layerComps.innerHTML = compHtml.join('');

      // 2. Kablolar katmanı
      const wireHtml = [];
      for (const w of circuit.wires) {
        const p1 = this._getEndpointWorld(w.from);
        const p2 = this._getEndpointWorld(w.to);
        if (!p1 || !p2) continue;
        const d = this.buildWirePath(p1, p2, w.points, w.style || 'orthogonal');
        const isSel = this.selectedWireId === w.id;
        const wNetId = nl && nl.wireToNet.get(w.id);
        const isNetHl = this.highlightedNetId && wNetId === this.highlightedNetId;
        const strokeW = isSel ? 4.2 : (isNetHl ? 3.8 : 2.6);

        wireHtml.push(`<g class="da-wire ${isSel ? 'selected' : ''}" data-wire-id="${w.id}">`);
        if (isSel || isNetHl) {
          wireHtml.push(`<path d="${d}" fill="none" stroke="#38bdf8" stroke-width="${strokeW + 4}" stroke-linecap="round" stroke-linejoin="round" opacity="0.45"/>`);
        }
        // Kolay tıklama için görünmez geniş hit alanı
        wireHtml.push(`<path d="${d}" fill="none" stroke="transparent" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`);
        wireHtml.push(`<path d="${d}" fill="none" stroke="#0f172a" stroke-width="${strokeW + 1.2}" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>`);
        wireHtml.push(`<path d="${d}" fill="none" stroke="${w.color || '#ef4444'}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/>`);
        wireHtml.push(`<circle cx="${p1.x}" cy="${p1.y}" r="2.8" fill="${w.color || '#ef4444'}" stroke="#0f172a" stroke-width="0.8"/>`);
        wireHtml.push(`<circle cx="${p2.x}" cy="${p2.y}" r="2.8" fill="${w.color || '#ef4444'}" stroke="#0f172a" stroke-width="0.8"/>`);
        wireHtml.push(`</g>`);
      }
      this.layerWires.innerHTML = wireHtml.join('');

      this.renderOverlay();
    }

    renderOverlay() {
      const out = [];
      if (this.mode === 'wire' && this.drawingWire) {
        const p1 = this._getEndpointWorld(this.drawingWire.from);
        if (p1) {
          const d = this.buildWirePath(p1, this.drawingWire.cursor, this.drawingWire.points, this.wireStyle);
          out.push(`<path d="${d}" fill="none" stroke="${this.wireColor}" stroke-width="2.6" stroke-dasharray="6,4" stroke-linecap="round" pointer-events="none"/>`);
          out.push(`<circle cx="${this.drawingWire.cursor.x}" cy="${this.drawingWire.cursor.y}" r="4" fill="${this.wireColor}" opacity="0.8" pointer-events="none"/>`);
        }
      }
      if (this.mode === 'marquee' && this.marqueeRect) {
        const r = this.marqueeRect;
        out.push(`<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-width="1.2" stroke-dasharray="4,3" pointer-events="none"/>`);
      }
      this.layerOverlay.innerHTML = out.join('');
    }
  }

  DA.CircuitCanvas = CircuitCanvas;
})(typeof window !== 'undefined' ? window : globalThis);
