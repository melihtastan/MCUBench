/* Devre Atölyesi — Bileşen Kütüphanesi (92+ parça, toplam 100+ kayıt)
 * Yeni bileşen eklemek için DA.registerComponent({ ... }) çağrısı yeterlidir.
 */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});
  DA.CATALOG = DA.CATALOG || {};

  DA.CATEGORIES = [
    { id: 'all', label: 'Tümü' },
    { id: 'boards', label: 'Kartlar (MCU)' },
    { id: 'breadboard', label: 'Breadboard' },
    { id: 'outputs', label: 'Çıkışlar & Motorlar' },
    { id: 'sensors', label: 'Sensörler & Girişler' },
    { id: 'passives', label: 'Pasif & Diyot' },
    { id: 'semiconductors', label: 'Yarı İletken & IC' },
    { id: 'controls_power', label: 'Anahtar, Güç & Ölçüm' }
  ];

  DA.registerComponent = function registerComponent(def) {
    def.defaultProps = def.defaultProps || {};
    def.propSchema = def.propSchema || [];
    def.tags = def.tags || [];
    DA.CATALOG[def.type] = def;
    return def;
  };

  function drawPins(def, comp, simState) {
    const out = [];
    for (const p of def.pins) {
      let fill = '#d4af37';
      if (p.role === 'gnd') fill = '#334155';
      else if (p.role === 'power_out' || p.role === 'power_in' || p.role === 'vcc') fill = '#ef4444';
      else if (p.role === 'signal' || p.role === 'io') fill = '#38bdf8';
      out.push(`<circle class="pin-dot" data-comp-id="${comp.id}" data-pin-id="${p.id}" cx="${p.x}" cy="${p.y}" r="3" fill="${fill}" stroke="#0f172a" stroke-width="0.8"/>`);
    }
    return out.join('');
  }

  // Yardımcı: Modül kartı (breakout PCB) SVG oluşturucu
  function moduleSVG(def, comp, simState, opts) {
    const w = def.width, h = def.height;
    const bg = opts.bg || '#1e3a8a';
    const border = opts.border || '#3b82f6';
    const out = [];
    out.push(`<rect x="2" y="2" width="${w - 4}" height="${h - 14}" rx="4" fill="${bg}" stroke="${border}" stroke-width="1.3"/>`);
    if (opts.extra) out.push(opts.extra(comp, simState));
    out.push(`<text x="${w / 2}" y="${opts.titleY || 18}" text-anchor="middle" font-size="${opts.titleSize || 8}" font-weight="700" fill="#f8fafc" font-family="sans-serif">${opts.title}</text>`);
    if (opts.sub) {
      const subText = typeof opts.sub === 'function' ? opts.sub(comp, simState) : opts.sub;
      out.push(`<text x="${w / 2}" y="${(opts.titleY || 18) + 11}" text-anchor="middle" font-size="6.5" fill="#cbd5e1" font-family="monospace">${DA.escapeHtml(subText)}</text>`);
    }
    for (const p of def.pins) {
      out.push(`<line x1="${p.x}" y1="${h - 12}" x2="${p.x}" y2="${p.y}" stroke="#cbd5e1" stroke-width="2"/>`);
      out.push(`<text x="${p.x}" y="${h - 15}" text-anchor="middle" font-size="5" fill="#e2e8f0" font-family="monospace">${p.id}</text>`);
    }
    out.push(drawPins(def, comp, simState));
    return out.join('');
  }

  // Yardımcı: DIP-8 / DIP-16 entegre SVG
  function dipSVG(def, comp, simState, label, sub) {
    const w = def.width, h = def.height;
    const out = [];
    out.push(`<rect x="4" y="10" width="${w - 8}" height="${h - 20}" rx="2" fill="#1e293b" stroke="#475569" stroke-width="1.2"/>`);
    out.push(`<path d="M 4,${h / 2 - 5} A 5,5 0 0 1 4,${h / 2 + 5}" fill="#0f172a" stroke="#64748b"/>`);
    out.push(`<circle cx="11" cy="${h - 15}" r="1.8" fill="#94a3b8"/>`);
    out.push(`<text x="${w / 2}" y="${h / 2 + 1}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#e2e8f0" font-family="monospace">${label}</text>`);
    if (sub) out.push(`<text x="${w / 2}" y="${h / 2 + 9}" text-anchor="middle" font-size="5" fill="#94a3b8" font-family="monospace">${sub}</text>`);
    for (const p of def.pins) {
      const yEdge = p.y < h / 2 ? 10 : h - 10;
      out.push(`<line x1="${p.x}" y1="${p.y}" x2="${p.x}" y2="${yEdge}" stroke="#cbd5e1" stroke-width="2"/>`);
    }
    out.push(drawPins(def, comp, simState));
    return out.join('');
  }

  // Yardımcı: TO-92 / TO-220 3 pinli yarı iletken
  function transistorSVG(def, comp, simState, label, isTo220) {
    const out = [];
    if (isTo220) {
      out.push(`<rect x="6" y="2" width="28" height="10" rx="1" fill="#cbd5e1" stroke="#64748b"/>`);
      out.push(`<circle cx="20" cy="7" r="3" fill="#334155"/>`);
      out.push(`<rect x="6" y="12" width="28" height="22" rx="1.5" fill="#1e293b" stroke="#475569"/>`);
      out.push(`<text x="20" y="25" text-anchor="middle" font-size="6.2" font-weight="700" fill="#f8fafc" font-family="monospace">${label}</text>`);
    } else {
      out.push(`<path d="M 6,28 L 6,16 A 14,12 0 0 1 34,16 L 34,28 Z" fill="#1e293b" stroke="#475569" stroke-width="1.2"/>`);
      out.push(`<text x="20" y="21" text-anchor="middle" font-size="6" font-weight="700" fill="#f8fafc" font-family="monospace">${label}</text>`);
    }
    for (const p of def.pins) {
      out.push(`<line x1="${p.x}" y1="${isTo220 ? 34 : 28}" x2="${p.x}" y2="${p.y}" stroke="#cbd5e1" stroke-width="1.8"/>`);
      out.push(`<text x="${p.x}" y="${isTo220 ? 32 : 26}" text-anchor="middle" font-size="4.8" fill="#94a3b8" font-family="monospace">${p.id}</text>`);
    }
    out.push(drawPins(def, comp, simState));
    return out.join('');
  }

  // ==================== BREADBOARDS (3) ====================
  [
    {
      type: 'breadboard_830',
      name: 'Breadboard 830 Delikli (Tam Boy)',
      nameEn: 'Full-Size 830-Point Breadboard',
      description: '63 sütunlu (a-e, f-j), orta oluklu, üst ve alt +/- güç raylı tam boy 830 delikli prototipleme tahtası.'
    },
    {
      type: 'breadboard_400',
      name: 'Breadboard 400 Delikli (Yarım Boy)',
      nameEn: 'Half-Size 400-Point Breadboard',
      description: '30 sütunlu, üst ve alt güç raylı yarım boy 400 delikli breadboard.'
    },
    {
      type: 'breadboard_170',
      name: 'Breadboard 170 Delikli (Mini)',
      nameEn: 'Mini 170-Point Breadboard',
      description: '17 sütunlu kompakt mini breadboard (güç rayı yok).'
    }
  ].forEach(bb => {
    const layout = DA.BREADBOARD_LAYOUTS[bb.type];
    DA.registerComponent({
      type: bb.type,
      name: bb.name,
      nameEn: bb.nameEn,
      category: 'breadboard',
      isBreadboard: true,
      layout,
      tags: ['breadboard', 'devre tahtasi', 'prototip', 'delik', '830', '400', '170'],
      description: bb.description,
      width: layout.width,
      height: layout.height,
      pins: layout.pins,
      svg(comp, simState) {
        return DA.renderBreadboardSVG(layout, comp, simState);
      }
    });
  });

  // ==================== ÇIKIŞLAR & AKTÜATÖRLER (25) ====================
  const LED_COLORS = {
    red: { hex: '#ef4444', glow: 'rgba(239,68,68,0.65)', vf: 2.0, tr: 'Kırmızı' },
    green: { hex: '#22c55e', glow: 'rgba(34,197,94,0.65)', vf: 2.1, tr: 'Yeşil' },
    blue: { hex: '#3b82f6', glow: 'rgba(59,130,246,0.65)', vf: 3.0, tr: 'Mavi' },
    yellow: { hex: '#eab308', glow: 'rgba(234,179,8,0.65)', vf: 2.0, tr: 'Sarı' },
    white: { hex: '#f8fafc', glow: 'rgba(248,250,252,0.75)', vf: 3.1, tr: 'Beyaz' },
    orange: { hex: '#f97316', glow: 'rgba(249,115,22,0.65)', vf: 2.0, tr: 'Turuncu' }
  };
  DA.LED_COLORS = LED_COLORS;

  function makeLedDef(type, name, nameEn, defaultColor) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'outputs',
      simKind: 'led',
      tags: ['led', 'isik', 'diyot', 'light', defaultColor],
      description: '5mm ışık yayan diyot. Uzun bacak Anot (+), düz kenarlı bacak Katot (-). Seri direnç (220Ω-1kΩ) ile kullanılmalıdır.',
      width: 40,
      height: 50,
      pins: [
        { id: 'A', name: 'Anot (+)', x: 10, y: 40, role: 'passive' },
        { id: 'K', name: 'Katot (-)', x: 30, y: 40, role: 'passive' }
      ],
      defaultProps: { color: defaultColor },
      propSchema: [
        {
          key: 'color',
          label: 'LED Rengi',
          type: 'select',
          options: [
            { value: 'red', label: 'Kırmızı (2.0V)' },
            { value: 'green', label: 'Yeşil (2.1V)' },
            { value: 'blue', label: 'Mavi (3.0V)' },
            { value: 'yellow', label: 'Sarı (2.0V)' },
            { value: 'orange', label: 'Turuncu (2.0V)' },
            { value: 'white', label: 'Beyaz (3.1V)' }
          ]
        }
      ],
      svg(comp, simState) {
        const colKey = (comp.props && comp.props.color) || defaultColor;
        const c = LED_COLORS[colKey] || LED_COLORS.red;
        const st = simState && simState.components && simState.components[comp.id];
        const bright = st ? DA.clamp(st.brightness || 0, 0, 1) : 0;
        const burned = st && st.overcurrent;
        const out = [];
        out.push(`<line x1="10" y1="26" x2="10" y2="40" stroke="#cbd5e1" stroke-width="2"/>`);
        out.push(`<line x1="30" y1="26" x2="30" y2="40" stroke="#94a3b8" stroke-width="2"/>`);
        if (bright > 0.03) {
          out.push(`<circle cx="20" cy="16" r="${12 + bright * 10}" fill="${c.glow}" opacity="${(0.25 + bright * 0.65).toFixed(2)}"/>`);
        }
        out.push(`<path d="M 10,24 L 10,14 A 10,10 0 0 1 30,14 L 30,24 Z" fill="${c.hex}" fill-opacity="${(0.32 + bright * 0.68).toFixed(2)}" stroke="${c.hex}" stroke-width="1.3"/>`);
        out.push(`<rect x="8" y="23" width="24" height="4" rx="1" fill="${c.hex}" stroke="#0f172a" stroke-width="0.6"/>`);
        out.push(`<ellipse cx="16" cy="12" rx="2.5" ry="4" fill="#ffffff" opacity="${(0.25 + bright * 0.5).toFixed(2)}"/>`);
        out.push(`<text x="10" y="34" text-anchor="middle" font-size="6" font-weight="700" fill="#fca5a5" font-family="monospace">+</text>`);
        out.push(`<text x="30" y="34" text-anchor="middle" font-size="6" font-weight="700" fill="#94a3b8" font-family="monospace">-</text>`);
        if (burned) {
          out.push(`<text x="20" y="18" text-anchor="middle" font-size="11" fill="#fef08a">!</text>`);
        }
        out.push(drawPins(this, comp, simState));
        return out.join('');
      }
    });
  }

  makeLedDef('led', 'LED (Kırmızı 5mm)', 'Red LED 5mm', 'red');
  makeLedDef('led_green', 'LED (Yeşil 5mm)', 'Green LED 5mm', 'green');
  makeLedDef('led_blue', 'LED (Mavi 5mm)', 'Blue LED 5mm', 'blue');
  makeLedDef('led_yellow', 'LED (Sarı 5mm)', 'Yellow LED 5mm', 'yellow');

  DA.registerComponent({
    type: 'rgb_led',
    name: 'RGB LED (4 Pin)',
    nameEn: 'RGB LED 4-Pin',
    category: 'outputs',
    simKind: 'rgb_led',
    tags: ['rgb', 'led', 'renkli', 'pwm'],
    description: 'Kırmızı, Yeşil ve Mavi kanallı 4 pinli RGB LED (Ortak Katot veya Ortak Anot seçilebilir).',
    width: 60,
    height: 50,
    pins: [
      { id: 'R', name: 'Kırmızı (R)', x: 10, y: 40, role: 'passive' },
      { id: 'COM', name: 'Ortak (Katot/Anot)', x: 20, y: 40, role: 'passive' },
      { id: 'G', name: 'Yeşil (G)', x: 30, y: 40, role: 'passive' },
      { id: 'B', name: 'Mavi (B)', x: 40, y: 40, role: 'passive' }
    ],
    defaultProps: { commonType: 'cathode' },
    propSchema: [
      { key: 'commonType', label: 'Tip', type: 'select', options: [{ value: 'cathode', label: 'Ortak Katot (-)' }, { value: 'anode', label: 'Ortak Anot (+)' }] }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const r = st ? Math.round((st.r || 0) * 255) : 0;
      const g = st ? Math.round((st.g || 0) * 255) : 0;
      const b = st ? Math.round((st.b || 0) * 255) : 0;
      const lit = r + g + b > 10;
      const col = lit ? `rgb(${r},${g},${b})` : '#cbd5e1';
      const out = [];
      for (const p of this.pins) out.push(`<line x1="${p.x}" y1="26" x2="${p.x}" y2="40" stroke="#cbd5e1" stroke-width="1.8"/>`);
      if (lit) out.push(`<circle cx="25" cy="15" r="18" fill="${col}" opacity="0.45"/>`);
      out.push(`<path d="M 13,25 L 13,14 A 12,12 0 0 1 37,14 L 37,25 Z" fill="${col}" fill-opacity="${lit ? 0.92 : 0.35}" stroke="#94a3b8" stroke-width="1.2"/>`);
      out.push(`<text x="10" y="34" text-anchor="middle" font-size="5" fill="#f87171" font-family="monospace">R</text>`);
      out.push(`<text x="20" y="34" text-anchor="middle" font-size="4.5" fill="#cbd5e1" font-family="monospace">C</text>`);
      out.push(`<text x="30" y="34" text-anchor="middle" font-size="5" fill="#4ade80" font-family="monospace">G</text>`);
      out.push(`<text x="40" y="34" text-anchor="middle" font-size="5" fill="#60a5fa" font-family="monospace">B</text>`);
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'seven_seg',
    name: '7 Segment Ekran',
    nameEn: '7-Segment Display',
    category: 'outputs',
    simKind: 'seven_seg',
    tags: ['7 segment', 'display', 'ekran', 'rakam'],
    description: 'Tek haneli 7 segment LED ekran (a-g + nokta dp, ortak katot).',
    width: 60,
    height: 80,
    pins: [
      { id: 'G', name: 'Segment G', x: 10, y: 10, role: 'passive' },
      { id: 'F', name: 'Segment F', x: 20, y: 10, role: 'passive' },
      { id: 'COM1', name: 'Ortak (GND)', x: 30, y: 10, role: 'passive' },
      { id: 'A', name: 'Segment A', x: 40, y: 10, role: 'passive' },
      { id: 'B', name: 'Segment B', x: 50, y: 10, role: 'passive' },
      { id: 'E', name: 'Segment E', x: 10, y: 70, role: 'passive' },
      { id: 'D', name: 'Segment D', x: 20, y: 70, role: 'passive' },
      { id: 'COM2', name: 'Ortak (GND)', x: 30, y: 70, role: 'passive' },
      { id: 'C', name: 'Segment C', x: 40, y: 70, role: 'passive' },
      { id: 'DP', name: 'Nokta (DP)', x: 50, y: 70, role: 'passive' }
    ],
    svg(comp, simState) {
      const seg = (simState && simState.components && simState.components[comp.id] && simState.components[comp.id].segments) || {};
      const on = '#ef4444', off = '#334155';
      const out = [];
      out.push(`<rect x="6" y="14" width="48" height="52" rx="3" fill="#0f172a" stroke="#475569" stroke-width="1.3"/>`);
      out.push(`<line x1="20" y1="21" x2="38" y2="21" stroke="${seg.A ? on : off}" stroke-width="3.2" stroke-linecap="round"/>`);
      out.push(`<line x1="40" y1="23" x2="40" y2="38" stroke="${seg.B ? on : off}" stroke-width="3.2" stroke-linecap="round"/>`);
      out.push(`<line x1="40" y1="42" x2="40" y2="57" stroke="${seg.C ? on : off}" stroke-width="3.2" stroke-linecap="round"/>`);
      out.push(`<line x1="20" y1="59" x2="38" y2="59" stroke="${seg.D ? on : off}" stroke-width="3.2" stroke-linecap="round"/>`);
      out.push(`<line x1="18" y1="42" x2="18" y2="57" stroke="${seg.E ? on : off}" stroke-width="3.2" stroke-linecap="round"/>`);
      out.push(`<line x1="18" y1="23" x2="18" y2="38" stroke="${seg.F ? on : off}" stroke-width="3.2" stroke-linecap="round"/>`);
      out.push(`<line x1="20" y1="40" x2="38" y2="40" stroke="${seg.G ? on : off}" stroke-width="3.2" stroke-linecap="round"/>`);
      out.push(`<circle cx="46" cy="59" r="2.2" fill="${seg.DP ? on : off}"/>`);
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'tm1637_display',
    name: '4 Haneli 7 Segment (TM1637)',
    nameEn: '4-Digit 7-Segment TM1637',
    category: 'outputs',
    tags: ['tm1637', '4 haneli', '7 segment', 'saat', 'display'],
    description: 'CLK ve DIO ile 2 pin üzerinden sürülebilen 4 haneli dijital ekran modülü.',
    width: 100,
    height: 60,
    pins: [
      { id: 'CLK', name: 'CLK', x: 20, y: 50, role: 'signal' },
      { id: 'DIO', name: 'DIO', x: 40, y: 50, role: 'signal' },
      { id: 'VCC', name: 'VCC (5V)', x: 60, y: 50, role: 'vcc' },
      { id: 'GND', name: 'GND', x: 80, y: 50, role: 'gnd' }
    ],
    svg(comp, simState) {
      return moduleSVG(this, comp, simState, {
        bg: '#0f172a', border: '#475569', title: '88:88', titleY: 28, titleSize: 16,
        sub: 'TM1637'
      });
    }
  });

  function makeBuzzer(type, name, nameEn, isActive) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'outputs',
      simKind: isActive ? 'buzzer_active' : 'buzzer_passive',
      tags: ['buzzer', 'ses', 'piezo', 'alarm', 'tone', isActive ? 'aktif' : 'pasif'],
      description: isActive
        ? 'Aktif buzzer: 5V/HIGH uygulandığında doğrudan sabit tonda ses üretir.'
        : 'Pasif piezo buzzer: Arduino tone(pin, frekans) fonksiyonu ile istenen notada ses üretir.',
      width: 50,
      height: 50,
      pins: [
        { id: 'POS', name: '+ (Sinyal)', x: 10, y: 40, role: 'passive' },
        { id: 'NEG', name: '- (GND)', x: 40, y: 40, role: 'passive' }
      ],
      svg(comp, simState) {
        const st = simState && simState.components && simState.components[comp.id];
        const sounding = !!(st && st.active);
        const freq = st && st.freq ? Math.round(st.freq) : 0;
        const out = [];
        out.push(`<line x1="10" y1="30" x2="10" y2="40" stroke="#cbd5e1" stroke-width="2"/>`);
        out.push(`<line x1="40" y1="30" x2="40" y2="40" stroke="#94a3b8" stroke-width="2"/>`);
        if (sounding) {
          out.push(`<circle cx="25" cy="20" r="22" fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.8"/>`);
          out.push(`<circle cx="25" cy="20" r="26" fill="none" stroke="#fbbf24" stroke-width="1" stroke-dasharray="2,3" opacity="0.5"/>`);
        }
        out.push(`<circle cx="25" cy="20" r="16" fill="#1e293b" stroke="${sounding ? '#f59e0b' : '#475569'}" stroke-width="1.5"/>`);
        out.push(`<circle cx="25" cy="20" r="5" fill="#0f172a" stroke="#64748b"/>`);
        out.push(`<text x="14" y="14" font-size="6.5" font-weight="700" fill="#ef4444" font-family="monospace">+</text>`);
        out.push(`<text x="25" y="34" text-anchor="middle" font-size="5.5" fill="#cbd5e1" font-family="monospace">${sounding && freq ? freq + 'Hz' : (isActive ? 'AKTİF' : 'PASİF')}</text>`);
        out.push(drawPins(this, comp, simState));
        return out.join('');
      }
    });
  }
  makeBuzzer('buzzer_active', 'Aktif Buzzer', 'Active Buzzer', true);
  makeBuzzer('buzzer_passive', 'Pasif Buzzer (Piezo)', 'Passive Piezo Buzzer', false);

  DA.registerComponent({
    type: 'relay_1ch',
    name: '1 Kanallı Röle Modülü (5V)',
    nameEn: '1-Channel 5V Relay Module',
    category: 'outputs',
    simKind: 'relay',
    tags: ['role', 'relay', 'anahtar', '5v', 'yuk', 'kontakt'],
    description: 'IN pini tetiklendiğinde COM kontağını NC konumundan NO konumuna geçiren 1 kanallı röle modülü.',
    width: 80,
    height: 70,
    pins: [
      { id: 'VCC', name: 'VCC (5V)', x: 20, y: 60, role: 'vcc' },
      { id: 'GND', name: 'GND', x: 40, y: 60, role: 'gnd' },
      { id: 'IN', name: 'IN (Tetik)', x: 60, y: 60, role: 'signal' },
      { id: 'NO', name: 'NO (Normalde Açık)', x: 20, y: 10, role: 'passive' },
      { id: 'COM', name: 'COM (Ortak)', x: 40, y: 10, role: 'passive' },
      { id: 'NC', name: 'NC (Normalde Kapalı)', x: 60, y: 10, role: 'passive' }
    ],
    defaultProps: { activeLow: false },
    propSchema: [
      { key: 'activeLow', label: 'Aktif-LOW Tetik', type: 'boolean' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const energized = !!(st && st.energized);
      const out = [];
      out.push(`<rect x="4" y="14" width="72" height="42" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.3"/>`);
      out.push(`<rect x="10" y="18" width="44" height="30" rx="2" fill="#2563eb" stroke="#1d4ed8"/>`);
      out.push(`<text x="32" y="31" text-anchor="middle" font-size="6.5" font-weight="700" fill="#fff" font-family="monospace">SRD-05V</text>`);
      out.push(`<text x="32" y="41" text-anchor="middle" font-size="5.5" fill="#dbeafe" font-family="monospace">${energized ? 'ÇEKTİ (NO)' : 'BIRAKTI (NC)'}</text>`);
      // Durum LED'i
      out.push(`<circle cx="64" cy="30" r="3.5" fill="${energized ? '#22c55e' : '#334155'}" stroke="#0f172a"/>`);
      if (energized) out.push(`<circle cx="64" cy="30" r="6" fill="rgba(34,197,94,0.4)"/>`);
      out.push(`<text x="20" y="21" text-anchor="middle" font-size="4.8" fill="#fde047" font-family="monospace">NO</text>`);
      out.push(`<text x="40" y="21" text-anchor="middle" font-size="4.8" fill="#fde047" font-family="monospace">COM</text>`);
      out.push(`<text x="60" y="21" text-anchor="middle" font-size="4.8" fill="#fde047" font-family="monospace">NC</text>`);
      out.push(`<text x="20" y="54" text-anchor="middle" font-size="4.8" fill="#f87171" font-family="monospace">VCC</text>`);
      out.push(`<text x="40" y="54" text-anchor="middle" font-size="4.8" fill="#94a3b8" font-family="monospace">GND</text>`);
      out.push(`<text x="60" y="54" text-anchor="middle" font-size="4.8" fill="#38bdf8" font-family="monospace">IN</text>`);
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'relay_2ch',
    name: '2 Kanallı Röle Modülü',
    nameEn: '2-Channel Relay Module',
    category: 'outputs',
    simKind: 'relay_2ch',
    tags: ['role', 'relay', '2 kanal'],
    description: 'İki bağımsız 5V röle çıkışına sahip kontrol modülü.',
    width: 110,
    height: 70,
    pins: [
      { id: 'VCC', name: 'VCC', x: 20, y: 60, role: 'vcc' },
      { id: 'IN1', name: 'IN1', x: 40, y: 60, role: 'signal' },
      { id: 'IN2', name: 'IN2', x: 60, y: 60, role: 'signal' },
      { id: 'GND', name: 'GND', x: 80, y: 60, role: 'gnd' },
      { id: 'NO1', name: 'NO1', x: 20, y: 10, role: 'passive' },
      { id: 'COM1', name: 'COM1', x: 40, y: 10, role: 'passive' },
      { id: 'NO2', name: 'NO2', x: 70, y: 10, role: 'passive' },
      { id: 'COM2', name: 'COM2', x: 90, y: 10, role: 'passive' }
    ],
    defaultProps: { activeLow: false },
    propSchema: [
      { key: 'activeLow', label: 'Aktif-LOW Tetik', type: 'boolean' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const e1 = !!(st && st.energized1);
      const e2 = !!(st && st.energized2);
      return moduleSVG(this, comp, simState, {
        bg: '#1e293b', border: '#3b82f6', title: '2-CH RÖLE', titleY: 50, titleSize: 6,
        extra: () => `<rect x="14" y="16" width="36" height="24" rx="2" fill="#2563eb"/><rect x="60" y="16" width="36" height="24" rx="2" fill="#2563eb"/><circle cx="32" cy="28" r="3.2" fill="${e1 ? '#22c55e' : '#1e293b'}"/><circle cx="78" cy="28" r="3.2" fill="${e2 ? '#22c55e' : '#1e293b'}"/>`
      });
    }
  });

  DA.registerComponent({
    type: 'dc_motor',
    name: 'DC Motor (3V-12V)',
    nameEn: 'DC Motor',
    category: 'outputs',
    simKind: 'dc_motor',
    tags: ['motor', 'dc', 'donen', 'aktuator', 'pwm'],
    description: 'Fırçalı DC motor. Doğrudan MCU pini yerine NPN transistör/MOSFET veya L298N sürücü ve ters koruma diyodu ile sürülmelidir.',
    width: 70,
    height: 60,
    pins: [
      { id: 'P1', name: 'Terminal 1 (+)', x: 20, y: 50, role: 'passive' },
      { id: 'P2', name: 'Terminal 2 (-)', x: 50, y: 50, role: 'passive' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const angle = (st && st.angle) || 0;
      const rpm = (st && st.rpm) || 0;
      const out = [];
      out.push(`<line x1="20" y1="38" x2="20" y2="50" stroke="#ef4444" stroke-width="2"/>`);
      out.push(`<line x1="50" y1="38" x2="50" y2="50" stroke="#475569" stroke-width="2"/>`);
      out.push(`<circle cx="35" cy="24" r="20" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>`);
      out.push(`<circle cx="35" cy="24" r="14" fill="#94a3b8" stroke="#64748b"/>`);
      // Dönen mil ve pervane
      out.push(`<g transform="rotate(${angle.toFixed(1)} 35 24)">`);
      out.push(`<rect x="33" y="11" width="4" height="26" rx="2" fill="#1e293b"/>`);
      out.push(`<rect x="22" y="22" width="26" height="4" rx="2" fill="#334155"/>`);
      out.push(`<circle cx="35" cy="24" r="4" fill="#f59e0b"/>`);
      out.push(`</g>`);
      out.push(`<text x="35" y="48" text-anchor="middle" font-size="5.5" fill="#e2e8f0" font-family="monospace">${rpm ? Math.round(rpm) + ' RPM' : 'DC MOTOR'}</text>`);
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  function makeServo(type, name, nameEn, color) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'outputs',
      simKind: 'servo',
      tags: ['servo', 'motor', 'aci', 'sg90', 'mg996r', 'pwm'],
      description: '0°-180° açı kontrollü servo motor. Servo.h kütüphanesi ile PWM sinyal pininden kontrol edilir.',
      width: 80,
      height: 70,
      pins: [
        { id: 'GND', name: 'GND (Kahverengi)', x: 20, y: 60, role: 'gnd' },
        { id: 'VCC', name: 'VCC 5V (Kırmızı)', x: 40, y: 60, role: 'vcc' },
        { id: 'SIG', name: 'Sinyal (Turuncu)', x: 60, y: 60, role: 'signal' }
      ],
      svg(comp, simState) {
        const st = simState && simState.components && simState.components[comp.id];
        const angle = st && st.angle != null ? st.angle : 90;
        const rot = angle - 90; // 0° sol, 90° dik, 180° sağ
        const out = [];
        out.push(`<line x1="20" y1="48" x2="20" y2="60" stroke="#78350f" stroke-width="2"/>`);
        out.push(`<line x1="40" y1="48" x2="40" y2="60" stroke="#ef4444" stroke-width="2"/>`);
        out.push(`<line x1="60" y1="48" x2="60" y2="60" stroke="#f97316" stroke-width="2"/>`);
        out.push(`<rect x="10" y="14" width="60" height="34" rx="4" fill="${color}" stroke="#1e293b" stroke-width="1.3"/>`);
        out.push(`<rect x="4" y="24" width="72" height="12" rx="2" fill="${color}" stroke="#1e293b" stroke-width="1"/>`);
        // Servo kolu
        out.push(`<circle cx="28" cy="30" r="11" fill="#0f172a" stroke="#64748b"/>`);
        out.push(`<g transform="rotate(${rot.toFixed(1)} 28 30)">`);
        out.push(`<path d="M 25,30 L 26,8 A 2,2 0 0 1 30,8 L 31,30 Z" fill="#f8fafc" stroke="#475569" stroke-width="0.8"/>`);
        out.push(`<circle cx="28" cy="30" r="3.5" fill="#94a3b8"/>`);
        out.push(`</g>`);
        out.push(`<text x="54" y="29" text-anchor="middle" font-size="6.5" font-weight="700" fill="#fff" font-family="monospace">${Math.round(angle)}°</text>`);
        out.push(`<text x="54" y="40" text-anchor="middle" font-size="5" fill="#dbeafe" font-family="monospace">SERVO</text>`);
        out.push(drawPins(this, comp, simState));
        return out.join('');
      }
    });
  }
  makeServo('servo_sg90', 'SG90 Mikro Servo Motor', 'SG90 Micro Servo', '#2563eb');
  makeServo('servo_mg996r', 'MG996R Metal Dişli Servo', 'MG996R Servo Motor', '#1e293b');

  DA.registerComponent({
    type: 'stepper_nema17',
    name: 'NEMA17 Step Motor',
    nameEn: 'NEMA17 Bipolar Stepper Motor',
    category: 'outputs',
    simKind: 'stepper',
    tags: ['step', 'stepper', 'nema17', 'motor', 'cnc', '3d'],
    description: '200 adım/tur (1.8°) bipolar NEMA17 step motor. A4988 veya Stepper.h sürücü ile kullanılır.',
    width: 80,
    height: 80,
    pins: [
      { id: 'A1', name: 'Bobin A+', x: 20, y: 70, role: 'passive' },
      { id: 'A2', name: 'Bobin A-', x: 30, y: 70, role: 'passive' },
      { id: 'B1', name: 'Bobin B+', x: 50, y: 70, role: 'passive' },
      { id: 'B2', name: 'Bobin B-', x: 60, y: 70, role: 'passive' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const deg = (st && st.angle) || 0;
      const out = [];
      out.push(`<rect x="10" y="6" width="60" height="54" rx="4" fill="#334155" stroke="#64748b" stroke-width="1.5"/>`);
      out.push(`<circle cx="40" cy="33" r="20" fill="#cbd5e1" stroke="#475569"/>`);
      out.push(`<g transform="rotate(${deg.toFixed(1)} 40 33)">`);
      out.push(`<circle cx="40" cy="33" r="7" fill="#475569"/>`);
      out.push(`<line x1="40" y1="33" x2="40" y2="15" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round"/>`);
      out.push(`</g>`);
      out.push(`<text x="40" y="56" text-anchor="middle" font-size="5.5" fill="#f8fafc" font-family="monospace">NEMA17 ${Math.round(deg)}°</text>`);
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'stepper_28byj',
    name: '28BYJ-48 Step Motor (5V)',
    nameEn: '28BYJ-48 Unipolar Stepper',
    category: 'outputs',
    simKind: 'stepper',
    tags: ['step', '28byj', 'uln2003', 'motor'],
    description: 'Redüktörlü 5V unipolar step motor. ULN2003 sürücü modülü ve Stepper.h ile kullanılır.',
    width: 70,
    height: 70,
    pins: [
      { id: 'IN1', name: 'Bobin 1', x: 10, y: 60, role: 'signal' },
      { id: 'IN2', name: 'Bobin 2', x: 20, y: 60, role: 'signal' },
      { id: 'IN3', name: 'Bobin 3', x: 30, y: 60, role: 'signal' },
      { id: 'IN4', name: 'Bobin 4', x: 40, y: 60, role: 'signal' },
      { id: 'VCC', name: '5V Ortak', x: 50, y: 60, role: 'vcc' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const deg = (st && st.angle) || 0;
      const out = [];
      out.push(`<circle cx="35" cy="28" r="22" fill="#cbd5e1" stroke="#475569" stroke-width="1.3"/>`);
      out.push(`<g transform="rotate(${deg.toFixed(1)} 35 28)">`);
      out.push(`<circle cx="35" cy="28" r="6" fill="#d97706"/>`);
      out.push(`<line x1="35" y1="28" x2="35" y2="11" stroke="#0f172a" stroke-width="2.5"/>`);
      out.push(`</g>`);
      out.push(`<text x="35" y="55" text-anchor="middle" font-size="5" fill="#e2e8f0" font-family="monospace">28BYJ-48</text>`);
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'driver_a4988',
    name: 'A4988 Step Motor Sürücü',
    nameEn: 'A4988 Stepper Motor Driver',
    category: 'outputs',
    tags: ['a4988', 'step', 'surucu', 'driver', 'nema17'],
    description: 'STEP ve DIR pinleri ile NEMA17 bipolar step motor süren mikro-adım sürücü kartı.',
    width: 80,
    height: 90,
    pins: [
      { id: 'EN', name: 'ENABLE', x: 10, y: 10, role: 'signal' },
      { id: 'MS1', name: 'MS1', x: 10, y: 20, role: 'signal' },
      { id: 'MS2', name: 'MS2', x: 10, y: 30, role: 'signal' },
      { id: 'MS3', name: 'MS3', x: 10, y: 40, role: 'signal' },
      { id: 'RST', name: 'RESET', x: 10, y: 50, role: 'signal' },
      { id: 'SLP', name: 'SLEEP', x: 10, y: 60, role: 'signal' },
      { id: 'STEP', name: 'STEP', x: 10, y: 70, role: 'signal' },
      { id: 'DIR', name: 'DIR', x: 10, y: 80, role: 'signal' },
      { id: 'VMOT', name: 'VMOT (8-35V)', x: 70, y: 10, role: 'vcc' },
      { id: 'GNDM', name: 'GND (Motor)', x: 70, y: 20, role: 'gnd' },
      { id: '2B', name: '2B', x: 70, y: 30, role: 'passive' },
      { id: '2A', name: '2A', x: 70, y: 40, role: 'passive' },
      { id: '1A', name: '1A', x: 70, y: 50, role: 'passive' },
      { id: '1B', name: '1B', x: 70, y: 60, role: 'passive' },
      { id: 'VDD', name: 'VDD (5V)', x: 70, y: 70, role: 'vcc' },
      { id: 'GND', name: 'GND', x: 70, y: 80, role: 'gnd' }
    ],
    svg(comp, simState) {
      const out = [];
      out.push(`<rect x="14" y="4" width="52" height="82" rx="3" fill="#b91c1c" stroke="#7f1d1d" stroke-width="1.3"/>`);
      out.push(`<rect x="28" y="28" width="24" height="24" rx="2" fill="#1e293b"/>`);
      out.push(`<text x="40" y="20" text-anchor="middle" font-size="7.5" font-weight="800" fill="#fff" font-family="monospace">A4988</text>`);
      out.push(`<circle cx="40" cy="68" r="5" fill="#cbd5e1" stroke="#475569"/>`);
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'driver_uln2003',
    name: 'ULN2003 Step Sürücü Modülü',
    nameEn: 'ULN2003 Stepper Driver Board',
    category: 'outputs',
    tags: ['uln2003', 'darlington', 'step', '28byj', 'surucu'],
    description: '28BYJ-48 step motorlar için 7 kanallı Darlington sürücü modülü.',
    width: 90,
    height: 70,
    pins: [
      { id: 'IN1', name: 'IN1', x: 10, y: 60, role: 'signal' },
      { id: 'IN2', name: 'IN2', x: 20, y: 60, role: 'signal' },
      { id: 'IN3', name: 'IN3', x: 30, y: 60, role: 'signal' },
      { id: 'IN4', name: 'IN4', x: 40, y: 60, role: 'signal' },
      { id: 'VCC', name: 'VCC (5V)', x: 60, y: 60, role: 'vcc' },
      { id: 'GND', name: 'GND', x: 80, y: 60, role: 'gnd' }
    ],
    svg(comp, simState) {
      return moduleSVG(this, comp, simState, { bg: '#1e40af', border: '#3b82f6', title: 'ULN2003', sub: 'Step Sürücü' });
    }
  });

  DA.registerComponent({
    type: 'driver_l298n',
    name: 'L298N Çift H-Köprüsü Sürücü',
    nameEn: 'L298N Dual H-Bridge Motor Driver',
    category: 'outputs',
    tags: ['l298n', 'motor', 'surucu', 'h-bridge', 'pwm'],
    description: 'İki adet DC motoru ileri/geri ve PWM hız kontrollü sürebilen çift H-köprüsü modülü.',
    width: 110,
    height: 80,
    pins: [
      { id: 'ENA', name: 'ENA (PWM)', x: 10, y: 70, role: 'signal' },
      { id: 'IN1', name: 'IN1', x: 20, y: 70, role: 'signal' },
      { id: 'IN2', name: 'IN2', x: 30, y: 70, role: 'signal' },
      { id: 'IN3', name: 'IN3', x: 40, y: 70, role: 'signal' },
      { id: 'IN4', name: 'IN4', x: 50, y: 70, role: 'signal' },
      { id: 'ENB', name: 'ENB (PWM)', x: 60, y: 70, role: 'signal' },
      { id: '12V', name: '12V Giriş', x: 80, y: 70, role: 'vcc' },
      { id: 'GND', name: 'GND', x: 90, y: 70, role: 'gnd' },
      { id: '5V', name: '5V Çıkış', x: 100, y: 70, role: 'reg_out', voltage: 5 },
      { id: 'OUT1', name: 'Motor A+', x: 10, y: 20, role: 'passive' },
      { id: 'OUT2', name: 'Motor A-', x: 10, y: 40, role: 'passive' },
      { id: 'OUT3', name: 'Motor B+', x: 100, y: 20, role: 'passive' },
      { id: 'OUT4', name: 'Motor B-', x: 100, y: 40, role: 'passive' }
    ],
    svg(comp, simState) {
      return moduleSVG(this, comp, simState, {
        bg: '#991b1b', border: '#ef4444', title: 'L298N', titleY: 28, sub: 'Çift Motor Sürücü',
        extra: () => `<rect x="34" y="6" width="42" height="14" fill="#1e293b" stroke="#64748b"/>`
      });
    }
  });

  DA.registerComponent({
    type: 'lcd_16x2_i2c',
    name: 'LCD 16x2 Ekran (I2C)',
    nameEn: 'LCD 16x2 I2C Display',
    category: 'outputs',
    simKind: 'lcd_i2c',
    tags: ['lcd', '16x2', 'i2c', 'ekran', 'liquidcrystal', 'display'],
    description: 'PCF8574 I2C adaptörlü 16x2 karakter LCD. LiquidCrystal_I2C.h kütüphanesi ile 4 kabloyla (GND, VCC, SDA, SCL) çalışır.',
    width: 180,
    height: 80,
    pins: [
      { id: 'GND', name: 'GND', x: 20, y: 70, role: 'gnd' },
      { id: 'VCC', name: 'VCC (5V)', x: 30, y: 70, role: 'vcc' },
      { id: 'SDA', name: 'SDA (I2C Veri)', x: 40, y: 70, role: 'signal' },
      { id: 'SCL', name: 'SCL (I2C Saat)', x: 50, y: 70, role: 'signal' }
    ],
    defaultProps: { i2cAddr: '0x27' },
    propSchema: [{ key: 'i2cAddr', label: 'I2C Adresi', type: 'text' }],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const lines = (st && st.lines) || ['                ', '                '];
      const backlit = st ? st.backlight !== false : true;
      const powered = !!(st && st.powered);
      const out = [];
      out.push(`<rect x="2" y="2" width="176" height="60" rx="4" fill="#15803d" stroke="#166534" stroke-width="1.5"/>`);
      out.push(`<rect x="12" y="10" width="156" height="44" rx="2" fill="#0f172a" stroke="#334155"/>`);
      const screenBg = powered ? (backlit ? '#84cc16' : '#4d7c0f') : '#1e293b';
      const txtCol = powered ? '#14532d' : '#475569';
      out.push(`<rect x="18" y="15" width="144" height="34" rx="1" fill="${screenBg}"/>`);
      const l0 = DA.escapeHtml((lines[0] || '').slice(0, 16));
      const l1 = DA.escapeHtml((lines[1] || '').slice(0, 16));
      out.push(`<text x="23" y="29" font-size="10.5" font-weight="700" fill="${txtCol}" font-family="monospace" xml:space="preserve">${l0}</text>`);
      out.push(`<text x="23" y="43" font-size="10.5" font-weight="700" fill="${txtCol}" font-family="monospace" xml:space="preserve">${l1}</text>`);
      for (const p of this.pins) {
        out.push(`<text x="${p.x}" y="60" text-anchor="middle" font-size="4.6" fill="#dcfce7" font-family="monospace">${p.id}</text>`);
      }
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'lcd_16x2_parallel',
    name: 'LCD 16x2 Ekran (Paralel)',
    nameEn: 'LCD 16x2 Parallel HD44780',
    category: 'outputs',
    simKind: 'lcd_parallel',
    tags: ['lcd', '16x2', 'paralel', 'hd44780', 'liquidcrystal'],
    description: 'Standart 16 pinli paralel 16x2 karakter LCD. LiquidCrystal.h kütüphanesi ile 4-bit modda çalışır.',
    width: 180,
    height: 80,
    pins: [
      { id: 'VSS', name: 'VSS (GND)', x: 20, y: 10, role: 'gnd' },
      { id: 'VDD', name: 'VDD (5V)', x: 30, y: 10, role: 'vcc' },
      { id: 'V0', name: 'V0 (Kontrast)', x: 40, y: 10, role: 'passive' },
      { id: 'RS', name: 'RS', x: 50, y: 10, role: 'signal' },
      { id: 'RW', name: 'RW', x: 60, y: 10, role: 'gnd' },
      { id: 'E', name: 'E (Enable)', x: 70, y: 10, role: 'signal' },
      { id: 'D4', name: 'D4', x: 110, y: 10, role: 'signal' },
      { id: 'D5', name: 'D5', x: 120, y: 10, role: 'signal' },
      { id: 'D6', name: 'D6', x: 130, y: 10, role: 'signal' },
      { id: 'D7', name: 'D7', x: 140, y: 10, role: 'signal' },
      { id: 'A', name: 'Arka Işık +', x: 150, y: 10, role: 'vcc' },
      { id: 'K', name: 'Arka Işık -', x: 160, y: 10, role: 'gnd' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const lines = (st && st.lines) || ['                ', '                '];
      const powered = !!(st && st.powered);
      const out = [];
      out.push(`<rect x="2" y="14" width="176" height="62" rx="4" fill="#15803d" stroke="#166534" stroke-width="1.5"/>`);
      out.push(`<rect x="14" y="24" width="152" height="42" rx="2" fill="#0f172a"/>`);
      out.push(`<rect x="20" y="29" width="140" height="32" fill="${powered ? '#38bdf8' : '#1e293b'}"/>`);
      out.push(`<text x="24" y="43" font-size="10" font-weight="700" fill="${powered ? '#0c4a6e' : '#475569'}" font-family="monospace" xml:space="preserve">${DA.escapeHtml((lines[0] || '').slice(0, 16))}</text>`);
      out.push(`<text x="24" y="56" font-size="10" font-weight="700" fill="${powered ? '#0c4a6e' : '#475569'}" font-family="monospace" xml:space="preserve">${DA.escapeHtml((lines[1] || '').slice(0, 16))}</text>`);
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'oled_ssd1306',
    name: 'OLED SSD1306 128x64 (I2C)',
    nameEn: 'OLED SSD1306 128x64 I2C',
    category: 'outputs',
    simKind: 'oled_ssd1306',
    tags: ['oled', 'ssd1306', 'i2c', 'ekran', 'display', '128x64', 'adafruit'],
    description: '0.96 inç 128x64 monokrom I2C OLED ekran. Adafruit_SSD1306 kütüphanesi ile metin ve grafik çizer.',
    width: 120,
    height: 90,
    pins: [
      { id: 'GND', name: 'GND', x: 40, y: 10, role: 'gnd' },
      { id: 'VCC', name: 'VCC (3.3V/5V)', x: 50, y: 10, role: 'vcc' },
      { id: 'SCL', name: 'SCL (I2C Saat)', x: 60, y: 10, role: 'signal' },
      { id: 'SDA', name: 'SDA (I2C Veri)', x: 70, y: 10, role: 'signal' }
    ],
    defaultProps: { i2cAddr: '0x3C' },
    propSchema: [{ key: 'i2cAddr', label: 'I2C Adresi', type: 'text' }],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const cmds = (st && st.drawList) || [];
      const powered = !!(st && st.powered);
      const out = [];
      out.push(`<rect x="4" y="14" width="112" height="72" rx="4" fill="#1e3a8a" stroke="#3b82f6" stroke-width="1.3"/>`);
      out.push(`<rect x="10" y="24" width="100" height="54" rx="2" fill="#020617" stroke="#334155"/>`);
      if (powered) {
        // 128x64 koordinatlarını 96x48 alana (x=12, y=27, sx=0.75, sy=0.75) ölçekle
        out.push(`<g transform="translate(12, 27) scale(0.75, 0.75)">`);
        for (const cmd of cmds) {
          const col = cmd.y < 16 ? '#facc15' : '#38bdf8';
          if (cmd.op === 'text') {
            const fs = (cmd.size || 1) * 8;
            out.push(`<text x="${cmd.x}" y="${cmd.y + fs}" font-size="${fs}" fill="${col}" font-family="monospace">${DA.escapeHtml(cmd.text)}</text>`);
          } else if (cmd.op === 'rect') {
            out.push(`<rect x="${cmd.x}" y="${cmd.y}" width="${cmd.w}" height="${cmd.h}" fill="${cmd.fill ? col : 'none'}" stroke="${col}" stroke-width="1"/>`);
          } else if (cmd.op === 'circle') {
            out.push(`<circle cx="${cmd.x}" cy="${cmd.y}" r="${cmd.r}" fill="${cmd.fill ? col : 'none'}" stroke="${col}" stroke-width="1"/>`);
          } else if (cmd.op === 'line') {
            out.push(`<line x1="${cmd.x1}" y1="${cmd.y1}" x2="${cmd.x2}" y2="${cmd.y2}" stroke="${col}" stroke-width="1"/>`);
          } else if (cmd.op === 'pixel') {
            out.push(`<rect x="${cmd.x}" y="${cmd.y}" width="1.5" height="1.5" fill="${col}"/>`);
          }
        }
        out.push(`</g>`);
      } else {
        out.push(`<text x="60" y="54" text-anchor="middle" font-size="7" fill="#334155" font-family="monospace">OLED 128x64</text>`);
      }
      for (const p of this.pins) {
        out.push(`<text x="${p.x}" y="21" text-anchor="middle" font-size="4.4" fill="#dbeafe" font-family="monospace">${p.id}</text>`);
      }
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'ws2812_led',
    name: 'WS2812B NeoPixel LED',
    nameEn: 'WS2812B Addressable RGB LED',
    category: 'outputs',
    simKind: 'ws2812',
    tags: ['ws2812', 'neopixel', 'rgb', 'adreslenebilir', 'led'],
    description: 'Tek veri hattından (DIN) 24-bit RGB renk kontrolü sağlayan akıllı LED.',
    width: 50,
    height: 50,
    pins: [
      { id: 'VCC', name: '5V', x: 10, y: 40, role: 'vcc' },
      { id: 'DIN', name: 'DIN (Veri Giriş)', x: 20, y: 40, role: 'signal' },
      { id: 'DOUT', name: 'DOUT', x: 30, y: 40, role: 'signal' },
      { id: 'GND', name: 'GND', x: 40, y: 40, role: 'gnd' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const col = (st && st.color) || '#334155';
      return moduleSVG(this, comp, simState, {
        bg: '#0f172a', border: '#64748b', title: 'WS2812', titleY: 13, titleSize: 6.5,
        extra: () => `<rect x="16" y="16" width="18" height="16" rx="2" fill="#f8fafc"/><circle cx="25" cy="24" r="6" fill="${col}"/>`
      });
    }
  });

  DA.registerComponent({
    type: 'ws2812_strip',
    name: 'WS2812B 8\'li LED Şerit',
    nameEn: 'WS2812B 8-LED NeoPixel Strip',
    category: 'outputs',
    simKind: 'ws2812_strip',
    tags: ['ws2812', 'neopixel', 'serit', 'rgb', 'strip'],
    description: '8 adet zincir bağlı WS2812B adreslenebilir RGB LED şeridi.',
    width: 140,
    height: 40,
    pins: [
      { id: 'VCC', name: '5V', x: 10, y: 10, role: 'vcc' },
      { id: 'DIN', name: 'DIN', x: 10, y: 20, role: 'signal' },
      { id: 'GND', name: 'GND', x: 10, y: 30, role: 'gnd' }
    ],
    svg(comp, simState) {
      const out = [`<rect x="14" y="6" width="122" height="28" rx="3" fill="#0f172a" stroke="#475569"/>`];
      for (let i = 0; i < 8; i++) {
        out.push(`<rect x="${20 + i * 14}" y="14" width="10" height="12" rx="1" fill="#e2e8f0"/><circle cx="${25 + i * 14}" cy="20" r="3.5" fill="#38bdf8" opacity="0.5"/>`);
      }
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'vib_motor',
    name: 'Titreşim Motoru (Coin)',
    nameEn: 'Vibration Motor',
    category: 'outputs',
    simKind: 'dc_motor',
    tags: ['titresim', 'vibration', 'motor', 'haptik'],
    description: '3V-5V disk tipi titreşim motoru.',
    width: 50,
    height: 50,
    pins: [
      { id: 'P1', name: '+', x: 20, y: 40, role: 'passive' },
      { id: 'P2', name: '-', x: 30, y: 40, role: 'passive' }
    ],
    svg(comp, simState) {
      const out = [
        `<circle cx="25" cy="20" r="14" fill="#cbd5e1" stroke="#64748b" stroke-width="1.3"/>`,
        `<text x="25" y="22" text-anchor="middle" font-size="6" fill="#0f172a" font-family="monospace">VIB</text>`,
        `<line x1="20" y1="34" x2="20" y2="40" stroke="#ef4444" stroke-width="1.5"/>`,
        `<line x1="30" y1="34" x2="30" y2="40" stroke="#3b82f6" stroke-width="1.5"/>`,
        drawPins(this, comp, simState)
      ];
      return out.join('');
    }
  });

  // ==================== SENSÖRLER & GİRİŞLER (27) ====================
  function makeDHT(type, name, nameEn, color, minT, maxT) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'sensors',
      simKind: 'dht',
      tags: ['dht', type, 'sicaklik', 'nem', 'temperature', 'humidity', 'sensor'],
      description: `${name}: Tek tel dijital protokol ile sıcaklık ve bağıl nem ölçer. DHT.h kütüphanesi ile okunur.`,
      width: 60,
      height: 70,
      pins: [
        { id: 'VCC', name: 'VCC (3.3V-5V)', x: 10, y: 60, role: 'vcc' },
        { id: 'DATA', name: 'DATA (Sinyal)', x: 30, y: 60, role: 'signal' },
        { id: 'GND', name: 'GND', x: 50, y: 60, role: 'gnd' }
      ],
      defaultProps: { temperature: 24.5, humidity: 52.0 },
      propSchema: [
        { key: 'temperature', label: 'Sıcaklık (°C)', type: 'range', min: minT, max: maxT, step: 0.5 },
        { key: 'humidity', label: 'Nem (%)', type: 'range', min: 5, max: 99, step: 1 }
      ],
      simControls: [
        { key: 'temperature', label: 'Sıcaklık (°C)', min: minT, max: maxT, step: 0.5, unit: '°C' },
        { key: 'humidity', label: 'Nem (%)', min: 5, max: 99, step: 1, unit: '%' }
      ],
      svg(comp, simState) {
        const t = comp.props ? comp.props.temperature : 24.5;
        const h = comp.props ? comp.props.humidity : 52;
        return moduleSVG(this, comp, simState, {
          bg: color, border: '#e2e8f0', title: type.toUpperCase(), titleY: 16,
          sub: `${Number(t).toFixed(1)}°C %${Math.round(h)}`,
          extra: () => `<rect x="10" y="30" width="40" height="16" rx="2" fill="rgba(15,23,42,0.28)" stroke="rgba(255,255,255,0.35)" stroke-dasharray="3,2"/>`
        });
      }
    });
  }
  makeDHT('dht11', 'DHT11 Sıcaklık & Nem Sensörü', 'DHT11 Temperature Humidity Sensor', '#0284c7', 0, 50);
  makeDHT('dht22', 'DHT22 Hassas Sıcaklık & Nem', 'DHT22 AM2302 Sensor', '#475569', -40, 80);

  DA.registerComponent({
    type: 'hcsr04',
    name: 'HC-SR04 Ultrasonik Mesafe Sensörü',
    nameEn: 'HC-SR04 Ultrasonic Distance Sensor',
    category: 'sensors',
    simKind: 'hcsr04',
    tags: ['hc-sr04', 'ultrasonik', 'mesafe', 'distance', 'sonar', 'pulsein', 'newping'],
    description: '2 cm - 400 cm arası mesafe ölçen ultrasonik sensör. Trig/Echo pinleri pulseIn() veya NewPing.h ile okunur.',
    width: 100,
    height: 60,
    pins: [
      { id: 'VCC', name: 'VCC (5V)', x: 20, y: 50, role: 'vcc' },
      { id: 'TRIG', name: 'TRIG (Tetik)', x: 40, y: 50, role: 'signal' },
      { id: 'ECHO', name: 'ECHO (Yankı)', x: 60, y: 50, role: 'signal' },
      { id: 'GND', name: 'GND', x: 80, y: 50, role: 'gnd' }
    ],
    defaultProps: { distanceCm: 45 },
    propSchema: [{ key: 'distanceCm', label: 'Mesafe (cm)', type: 'range', min: 2, max: 400, step: 1 }],
    simControls: [{ key: 'distanceCm', label: 'Mesafe', min: 2, max: 400, step: 1, unit: ' cm' }],
    svg(comp, simState) {
      const d = comp.props ? comp.props.distanceCm : 45;
      return moduleSVG(this, comp, simState, {
        bg: '#1d4ed8', border: '#60a5fa', title: `${Math.round(d)} cm`, titleY: 40, titleSize: 6.5,
        extra: () => `
          <circle cx="24" cy="22" r="14" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
          <circle cx="24" cy="22" r="9" fill="#334155"/>
          <circle cx="76" cy="22" r="14" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
          <circle cx="76" cy="22" r="9" fill="#334155"/>
          <text x="50" y="16" text-anchor="middle" font-size="6" font-weight="700" fill="#dbeafe" font-family="monospace">HC-SR04</text>`
      });
    }
  });

  DA.registerComponent({
    type: 'pir_hcsr501',
    name: 'HC-SR501 PIR Hareket Sensörü',
    nameEn: 'HC-SR501 PIR Motion Sensor',
    category: 'sensors',
    simKind: 'digital_sensor',
    tags: ['pir', 'hareket', 'motion', 'hc-sr501', 'guvenlik'],
    description: 'Kızılötesi hareket algılayıcı. Hareket algılandığında OUT pinini HIGH (3.3V/5V) yapar.',
    width: 70,
    height: 70,
    pins: [
      { id: 'VCC', name: 'VCC (5V)', x: 20, y: 60, role: 'vcc' },
      { id: 'OUT', name: 'OUT (Dijital)', x: 35, y: 60, role: 'signal' },
      { id: 'GND', name: 'GND', x: 50, y: 60, role: 'gnd' }
    ].map(p => ({ ...p, x: Math.round(p.x / 10) * 10 })),
    defaultProps: { triggered: false },
    propSchema: [{ key: 'triggered', label: 'Hareket Algılandı', type: 'boolean' }],
    simControls: [{ key: 'triggered', label: 'Hareket Var', type: 'toggle' }],
    svg(comp, simState) {
      const on = !!(comp.props && comp.props.triggered);
      return moduleSVG(this, comp, simState, {
        bg: '#15803d', border: '#22c55e', title: on ? 'HAREKET!' : 'PIR', titleY: 48, titleSize: 6.5,
        extra: () => `<circle cx="35" cy="24" r="16" fill="${on ? '#fef08a' : '#f1f5f9'}" stroke="#94a3b8" stroke-width="1.2"/>`
      });
    }
  });

  // Pins for pir_hcsr501 -> fix OUT to x:40? Wait: x=20, 40, 50 -> let's make VCC:20, OUT:30, GND:50 -> even spacing 20,30,40!
  DA.CATALOG.pir_hcsr501.pins = [
    { id: 'VCC', name: 'VCC (5V)', x: 20, y: 60, role: 'vcc' },
    { id: 'OUT', name: 'OUT (Dijital)', x: 30, y: 60, role: 'signal' },
    { id: 'GND', name: 'GND', x: 40, y: 60, role: 'gnd' }
  ];

  DA.registerComponent({
    type: 'ldr',
    name: 'LDR Foto Direnç (Işık Sensörü)',
    nameEn: 'LDR Photoresistor',
    category: 'sensors',
    simKind: 'ldr',
    tags: ['ldr', 'isik', 'light', 'photoresistor', 'fotodirenc', 'gece lambasi'],
    description: 'Işık şiddeti arttıkça direnci düşen foto direnç (karanlık ~100kΩ, parlak ışık ~500Ω). 10kΩ dirençle gerilim bölücü olarak kullanılır.',
    width: 40,
    height: 50,
    pins: [
      { id: 'P1', name: 'Bacak 1', x: 10, y: 40, role: 'passive' },
      { id: 'P2', name: 'Bacak 2', x: 30, y: 40, role: 'passive' }
    ],
    defaultProps: { lux: 350 },
    propSchema: [{ key: 'lux', label: 'Işık Şiddeti (Lux)', type: 'range', min: 0, max: 1000, step: 10 }],
    simControls: [{ key: 'lux', label: 'Işık (Lux)', min: 0, max: 1000, step: 10, unit: ' lx' }],
    svg(comp, simState) {
      const lux = comp.props ? comp.props.lux : 350;
      const ratio = DA.clamp(lux / 1000, 0, 1);
      const out = [
        `<line x1="10" y1="26" x2="10" y2="40" stroke="#cbd5e1" stroke-width="2"/>`,
        `<line x1="30" y1="26" x2="30" y2="40" stroke="#cbd5e1" stroke-width="2"/>`,
        `<circle cx="20" cy="18" r="12" fill="#d97706" fill-opacity="${(0.45 + ratio * 0.55).toFixed(2)}" stroke="#92400e" stroke-width="1.3"/>`,
        `<path d="M 12,15 Q 16,12 20,15 T 28,15 M 12,21 Q 16,18 20,21 T 28,21" fill="none" stroke="#fef3c7" stroke-width="1.4"/>`,
        `<text x="20" y="36" text-anchor="middle" font-size="5" fill="#fde68a" font-family="monospace">${Math.round(lux)}lx</text>`,
        drawPins(this, comp, simState)
      ];
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'potentiometer',
    name: 'Potansiyometre (10 kΩ)',
    nameEn: 'Potentiometer 10k Ohm',
    category: 'sensors',
    simKind: 'potentiometer',
    tags: ['pot', 'potansiyometre', 'analog', 'ayar', 'direnc', 'knob'],
    description: 'Döner ayarlı direnç. Orta pin (SIG/Wiper) 0% ile 100% arasında gerilim bölücü çıkışı verir.',
    width: 60,
    height: 60,
    pins: [
      { id: 'L', name: 'Sol (GND/0V)', x: 20, y: 50, role: 'passive' },
      { id: 'SIG', name: 'Orta (Wiper)', x: 30, y: 50, role: 'signal' },
      { id: 'R', name: 'Sağ (VCC)', x: 40, y: 50, role: 'passive' }
    ],
    defaultProps: { value: 50, resistance: 10000 },
    propSchema: [
      { key: 'value', label: 'Konum (%)', type: 'range', min: 0, max: 100, step: 1 },
      { key: 'resistance', label: 'Toplam Direnç (Ω)', type: 'number', min: 100, max: 1000000 }
    ],
    simControls: [{ key: 'value', label: 'Pot Konumu', min: 0, max: 100, step: 1, unit: '%' }],
    svg(comp, simState) {
      const val = comp.props ? comp.props.value : 50;
      const deg = -135 + (val / 100) * 270;
      const out = [
        `<line x1="20" y1="40" x2="20" y2="50" stroke="#cbd5e1" stroke-width="2"/>`,
        `<line x1="30" y1="40" x2="30" y2="50" stroke="#38bdf8" stroke-width="2"/>`,
        `<line x1="40" y1="40" x2="40" y2="50" stroke="#cbd5e1" stroke-width="2"/>`,
        `<circle cx="30" cy="24" r="18" fill="#1e40af" stroke="#60a5fa" stroke-width="1.5"/>`,
        `<circle cx="30" cy="24" r="12" fill="#0f172a" stroke="#94a3b8"/>`,
        `<g transform="rotate(${deg.toFixed(1)} 30 24)">`,
        `<line x1="30" y1="24" x2="30" y2="14" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round"/>`,
        `</g>`,
        `<text x="30" y="34" text-anchor="middle" font-size="5" font-weight="700" fill="#e0f2fe" font-family="monospace">${Math.round(val)}%</text>`,
        drawPins(this, comp, simState)
      ];
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'trimpot',
    name: 'Trimpot (Ayarlı Direnç)',
    nameEn: 'Trimpot Variable Resistor',
    category: 'sensors',
    simKind: 'potentiometer',
    tags: ['trimpot', 'pot', 'ayar', 'direnc'],
    description: 'Breadboard uyumlu kompakt trimpot potansiyometre.',
    width: 40,
    height: 40,
    pins: [
      { id: 'L', name: 'Sol', x: 10, y: 30, role: 'passive' },
      { id: 'SIG', name: 'Orta', x: 20, y: 30, role: 'signal' },
      { id: 'R', name: 'Sağ', x: 30, y: 30, role: 'passive' }
    ],
    defaultProps: { value: 50, resistance: 10000 },
    propSchema: [{ key: 'value', label: 'Konum (%)', type: 'range', min: 0, max: 100, step: 1 }],
    simControls: [{ key: 'value', label: 'Trimpot', min: 0, max: 100, step: 1, unit: '%' }],
    svg(comp, simState) {
      const val = comp.props ? comp.props.value : 50;
      const deg = -135 + (val / 100) * 270;
      return [
        `<rect x="6" y="4" width="28" height="22" rx="2" fill="#2563eb" stroke="#93c5fd"/>`,
        `<circle cx="20" cy="15" r="7" fill="#f8fafc" stroke="#475569"/>`,
        `<g transform="rotate(${deg} 20 15)"><line x1="15" y1="15" x2="25" y2="15" stroke="#1e293b" stroke-width="2"/></g>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  // Analog + Dijital sensör modülleri fabrikası
  function makeAnalogSensorModule(cfg) {
    DA.registerComponent({
      type: cfg.type,
      name: cfg.name,
      nameEn: cfg.nameEn,
      category: 'sensors',
      simKind: 'analog_module',
      tags: cfg.tags,
      description: cfg.description,
      width: cfg.width || 70,
      height: 60,
      pins: cfg.pins || [
        { id: 'VCC', name: 'VCC', x: 10, y: 50, role: 'vcc' },
        { id: 'GND', name: 'GND', x: 20, y: 50, role: 'gnd' },
        { id: 'DO', name: 'DO (Dijital)', x: 40, y: 50, role: 'signal' },
        { id: 'AO', name: 'AO (Analog)', x: 60, y: 50, role: 'signal' }
      ],
      defaultProps: { level: cfg.defaultLevel != null ? cfg.defaultLevel : 30 },
      propSchema: [{ key: 'level', label: cfg.levelLabel, type: 'range', min: 0, max: 100, step: 1 }],
      simControls: [{ key: 'level', label: cfg.levelLabel, min: 0, max: 100, step: 1, unit: cfg.unit || '%' }],
      svg(comp, simState) {
        const v = comp.props ? comp.props.level : 30;
        return moduleSVG(this, comp, simState, {
          bg: cfg.bg || '#1e3a8a',
          border: cfg.border || '#3b82f6',
          title: cfg.shortTitle,
          sub: `${Math.round(v)}${cfg.unit || '%'}`
        });
      }
    });
  }

  makeAnalogSensorModule({
    type: 'ir_distance', name: 'IR Mesafe / Engel Sensörü', nameEn: 'IR Obstacle Distance Sensor',
    shortTitle: 'IR ENGEL', levelLabel: 'Yakınlık', unit: '%', bg: '#1e293b', border: '#64748b',
    tags: ['ir', 'kizilotesi', 'engel', 'mesafe', 'tcrt5000'],
    description: 'Kızılötesi engel ve mesafe algılama modülü. Engel yakınken DO LOW/HIGH değişir ve AO analog çıkış verir.'
  });
  makeAnalogSensorModule({
    type: 'flame_sensor', name: 'Alev Sensörü Modülü', nameEn: 'Flame Sensor Module',
    shortTitle: 'ALEV', levelLabel: 'Alev Şiddeti', unit: '%', bg: '#7f1d1d', border: '#ef4444', defaultLevel: 0,
    tags: ['alev', 'flame', 'yangin', 'ates', 'sensor'],
    description: '760-1100nm kızılötesi alev algılama sensörü.'
  });
  makeAnalogSensorModule({
    type: 'soil_moisture', name: 'Toprak Nemi Sensörü', nameEn: 'Soil Moisture Sensor',
    shortTitle: 'TOPRAK NEM', levelLabel: 'Nem Oranı', unit: '%', bg: '#78350f', border: '#d97706', defaultLevel: 45,
    tags: ['toprak', 'nem', 'soil', 'moisture', 'tarim', 'sulama'],
    description: 'Topraktaki su miktarını analog (AO) ve eşikli dijital (DO) olarak ölçer.'
  });
  makeAnalogSensorModule({
    type: 'mq2_gas', name: 'MQ-2 Gaz & Duman Sensörü', nameEn: 'MQ-2 Gas Smoke Sensor',
    shortTitle: 'MQ-2 GAZ', levelLabel: 'Gaz Yoğunluğu', unit: '%', bg: '#991b1b', border: '#f87171', defaultLevel: 12,
    tags: ['mq2', 'mq-2', 'gaz', 'duman', 'lpg', 'gas', 'smoke'],
    description: 'LPG, propan, metan ve duman algılayan MQ-2 gaz sensör modülü.'
  });
  makeAnalogSensorModule({
    type: 'mq135_air', name: 'MQ-135 Hava Kalitesi Sensörü', nameEn: 'MQ-135 Air Quality Sensor',
    shortTitle: 'MQ-135', levelLabel: 'CO2 / Kirlilik', unit: '%', bg: '#3f3f46', border: '#a1a1aa', defaultLevel: 20,
    tags: ['mq135', 'hava', 'co2', 'air quality', 'gaz'],
    description: 'NH3, NOx, alkol ve CO2 ölçümü için hava kalitesi sensörü.'
  });
  makeAnalogSensorModule({
    type: 'rain_sensor', name: 'Yağmur Sensörü Modülü', nameEn: 'Rain Drop Sensor',
    shortTitle: 'YAĞMUR', levelLabel: 'Islaklık', unit: '%', bg: '#0c4a6e', border: '#38bdf8', defaultLevel: 0,
    tags: ['yagmur', 'rain', 'su', 'islaklik'],
    description: 'Yağmur damlası ve yüzey ıslaklığı algılama modülü.'
  });
  makeAnalogSensorModule({
    type: 'water_level', name: 'Su Seviyesi Sensörü', nameEn: 'Water Level Sensor',
    shortTitle: 'SU SEVİYE', levelLabel: 'Su Seviyesi', unit: '%', bg: '#991b1b', border: '#fb7185', defaultLevel: 35,
    tags: ['su', 'water', 'seviye', 'level'],
    description: 'Su yüksekliğine orantılı analog gerilim veren seviye sensörü.',
    pins: [
      { id: 'VCC', name: 'VCC (+)', x: 20, y: 50, role: 'vcc' },
      { id: 'GND', name: 'GND (-)', x: 35, y: 50, role: 'gnd' },
      { id: 'AO', name: 'S (Analog)', x: 50, y: 50, role: 'signal' }
    ].map(p => ({ ...p, x: Math.round(p.x / 10) * 10 }))
  });
  DA.CATALOG.water_level.pins = [
    { id: 'VCC', name: 'VCC (+)', x: 20, y: 50, role: 'vcc' },
    { id: 'GND', name: 'GND (-)', x: 30, y: 50, role: 'gnd' },
    { id: 'AO', name: 'S (Analog)', x: 50, y: 50, role: 'signal' }
  ];
  makeAnalogSensorModule({
    type: 'sound_sensor', name: 'Ses Sensörü (KY-038)', nameEn: 'Sound Microphone Sensor KY-038',
    shortTitle: 'SES KY-038', levelLabel: 'Ses Düzeyi', unit: '%', bg: '#991b1b', border: '#fca5a5', defaultLevel: 15,
    tags: ['ses', 'mikrofon', 'sound', 'ky-038'],
    description: 'Elektret mikrofonlu ortam ses şiddeti algılama modülü.'
  });
  makeAnalogSensorModule({
    type: 'hall_sensor', name: 'Hall Etkili Manyetik Sensör', nameEn: 'Hall Effect Magnetic Sensor',
    shortTitle: 'HALL MAG', levelLabel: 'Manyetik Alan', unit: '%', bg: '#1e293b', border: '#94a3b8', defaultLevel: 0,
    tags: ['hall', 'manyetik', 'miknatis', 'magnetic'],
    description: 'Mıknatıs yakınlığını algılayan Hall sensör modülü.'
  });
  makeAnalogSensorModule({
    type: 'lm35_temp', name: 'LM35 Analog Sıcaklık Sensörü', nameEn: 'LM35 Temperature Sensor',
    shortTitle: 'LM35', levelLabel: 'Sıcaklık (°C)', unit: '°C', bg: '#1e293b', border: '#64748b', defaultLevel: 25,
    tags: ['lm35', 'sicaklik', 'analog', 'temperature'],
    description: 'Her 1°C için 10mV doğrusal analog çıkış veren sıcaklık sensörü.',
    pins: [
      { id: 'VCC', name: 'VCC (5V)', x: 20, y: 50, role: 'vcc' },
      { id: 'AO', name: 'VOUT', x: 30, y: 50, role: 'signal' },
      { id: 'GND', name: 'GND', x: 40, y: 50, role: 'gnd' }
    ]
  });

  // I2C / 1-Wire Sensörler
  DA.registerComponent({
    type: 'bmp280',
    name: 'BMP280 Basınç & Sıcaklık (I2C)',
    nameEn: 'BMP280 Barometric Pressure Sensor',
    category: 'sensors',
    simKind: 'i2c_sensor',
    tags: ['bmp280', 'basinc', 'pressure', 'rakim', 'i2c'],
    description: 'I2C üzerinden atmosfer basıncı (hPa) ve sıcaklık ölçen yüksek hassasiyetli sensör.',
    width: 70,
    height: 60,
    pins: [
      { id: 'VCC', name: 'VCC (3.3V)', x: 10, y: 50, role: 'vcc', voltageRating: 3.3 },
      { id: 'GND', name: 'GND', x: 20, y: 50, role: 'gnd' },
      { id: 'SCL', name: 'SCL', x: 40, y: 50, role: 'signal', voltageRating: 3.3 },
      { id: 'SDA', name: 'SDA', x: 60, y: 50, role: 'signal', voltageRating: 3.3 }
    ],
    defaultProps: { pressureHpa: 1013, temperature: 23 },
    propSchema: [
      { key: 'pressureHpa', label: 'Basınç (hPa)', type: 'range', min: 850, max: 1080, step: 1 },
      { key: 'temperature', label: 'Sıcaklık (°C)', type: 'range', min: -20, max: 60, step: 0.5 }
    ],
    simControls: [{ key: 'pressureHpa', label: 'Basınç', min: 850, max: 1080, step: 1, unit: ' hPa' }],
    svg(comp, simState) {
      return moduleSVG(this, comp, simState, {
        bg: '#581c87', border: '#a855f7', title: 'BMP280',
        sub: `${(comp.props && comp.props.pressureHpa) || 1013}hPa`
      });
    }
  });

  DA.registerComponent({
    type: 'mpu6050',
    name: 'MPU6050 6-Eksen IMU (I2C)',
    nameEn: 'MPU6050 6-Axis Accelerometer Gyroscope',
    category: 'sensors',
    simKind: 'i2c_sensor',
    tags: ['mpu6050', 'imu', 'ivmeolcer', 'jiroskop', 'gyro', 'i2c', 'denge'],
    description: '3 eksen ivmeölçer + 3 eksen jiroskop (GY-521) I2C modülü.',
    width: 80,
    height: 60,
    pins: [
      { id: 'VCC', name: 'VCC (3.3-5V)', x: 10, y: 50, role: 'vcc' },
      { id: 'GND', name: 'GND', x: 20, y: 50, role: 'gnd' },
      { id: 'SCL', name: 'SCL', x: 40, y: 50, role: 'signal' },
      { id: 'SDA', name: 'SDA', x: 50, y: 50, role: 'signal' },
      { id: 'INT', name: 'INT', x: 70, y: 50, role: 'signal' }
    ],
    defaultProps: { pitch: 0, roll: 0 },
    propSchema: [
      { key: 'pitch', label: 'Eğim Pitch (°)', type: 'range', min: -90, max: 90, step: 1 },
      { key: 'roll', label: 'Yatış Roll (°)', type: 'range', min: -90, max: 90, step: 1 }
    ],
    simControls: [{ key: 'pitch', label: 'Pitch', min: -90, max: 90, step: 1, unit: '°' }],
    svg(comp, simState) {
      return moduleSVG(this, comp, simState, {
        bg: '#1e40af', border: '#60a5fa', title: 'MPU6050',
        sub: `P:${(comp.props && comp.props.pitch) || 0}°`
      });
    }
  });

  DA.registerComponent({
    type: 'ds18b20',
    name: 'DS18B20 Dijital Sıcaklık (1-Wire)',
    nameEn: 'DS18B20 Digital Temperature Sensor',
    category: 'sensors',
    simKind: 'ds18b20',
    tags: ['ds18b20', '1-wire', 'sicaklik', 'temperature', 'to-92'],
    description: '1-Wire protokolü ile yüksek hassasiyetli sıcaklık ölçen dijital sensör (4.7kΩ pull-up ile kullanılır).',
    width: 40,
    height: 50,
    pins: [
      { id: 'GND', name: 'GND', x: 10, y: 40, role: 'gnd' },
      { id: 'DATA', name: 'DQ (1-Wire)', x: 20, y: 40, role: 'signal' },
      { id: 'VCC', name: 'VDD', x: 30, y: 40, role: 'vcc' }
    ],
    defaultProps: { temperature: 25.0 },
    propSchema: [{ key: 'temperature', label: 'Sıcaklık (°C)', type: 'range', min: -55, max: 125, step: 0.5 }],
    simControls: [{ key: 'temperature', label: 'DS18B20', min: -55, max: 125, step: 0.5, unit: '°C' }],
    svg(comp, simState) {
      return transistorSVG(this, comp, simState, '18B20', false);
    }
  });

  DA.registerComponent({
    type: 'joystick',
    name: 'Analog Joystick Modülü (KY-023)',
    nameEn: '2-Axis Analog Joystick Module',
    category: 'sensors',
    simKind: 'joystick',
    tags: ['joystick', 'analog', 'oyun', 'kumanda', 'ky-023'],
    description: 'X ve Y ekseni analog potansiyometre + basmalı SW butonlu 2 eksenli joystick.',
    width: 80,
    height: 80,
    pins: [
      { id: 'GND', name: 'GND', x: 10, y: 70, role: 'gnd' },
      { id: 'VCC', name: '+5V', x: 20, y: 70, role: 'vcc' },
      { id: 'VRX', name: 'VRx (Analog X)', x: 40, y: 70, role: 'signal' },
      { id: 'VRY', name: 'VRy (Analog Y)', x: 50, y: 70, role: 'signal' },
      { id: 'SW', name: 'SW (Buton)', x: 70, y: 70, role: 'signal' }
    ],
    defaultProps: { xVal: 50, yVal: 50, pressed: false },
    propSchema: [
      { key: 'xVal', label: 'X Ekseni (%)', type: 'range', min: 0, max: 100, step: 1 },
      { key: 'yVal', label: 'Y Ekseni (%)', type: 'range', min: 0, max: 100, step: 1 },
      { key: 'pressed', label: 'Buton Basılı', type: 'boolean' }
    ],
    simControls: [
      { key: 'xVal', label: 'Joy X', min: 0, max: 100, step: 1, unit: '%' },
      { key: 'yVal', label: 'Joy Y', min: 0, max: 100, step: 1, unit: '%' },
      { key: 'pressed', label: 'Joy SW', type: 'toggle' }
    ],
    svg(comp, simState) {
      const x = ((comp.props ? comp.props.xVal : 50) - 50) * 0.24;
      const y = ((comp.props ? comp.props.yVal : 50) - 50) * 0.24;
      return moduleSVG(this, comp, simState, {
        bg: '#0f172a', border: '#475569', title: 'JOYSTICK', titleY: 56, titleSize: 5.5,
        extra: () => `<circle cx="40" cy="30" r="18" fill="#1e293b" stroke="#64748b"/><circle cx="${40 + x}" cy="${30 + y}" r="9" fill="#334155" stroke="#94a3b8"/>`
      });
    }
  });

  DA.registerComponent({
    type: 'keypad_4x4',
    name: '4x4 Tuş Takımı (Matris Keypad)',
    nameEn: '4x4 Matrix Membrane Keypad',
    category: 'sensors',
    tags: ['keypad', 'tus takimi', '4x4', 'matris', 'sifre'],
    description: '4 satır (R1-R4) ve 4 sütun (C1-C4) bağlantılı 16 tuşlu membran tuş takımı.',
    width: 100,
    height: 110,
    pins: [
      { id: 'R1', name: 'Satır 1', x: 10, y: 100, role: 'signal' },
      { id: 'R2', name: 'Satır 2', x: 20, y: 100, role: 'signal' },
      { id: 'R3', name: 'Satır 3', x: 30, y: 100, role: 'signal' },
      { id: 'R4', name: 'Satır 4', x: 40, y: 100, role: 'signal' },
      { id: 'C1', name: 'Sütun 1', x: 60, y: 100, role: 'signal' },
      { id: 'C2', name: 'Sütun 2', x: 70, y: 100, role: 'signal' },
      { id: 'C3', name: 'Sütun 3', x: 80, y: 100, role: 'signal' },
      { id: 'C4', name: 'Sütun 4', x: 90, y: 100, role: 'signal' }
    ],
    svg(comp, simState) {
      const keys = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];
      const out = [`<rect x="6" y="4" width="88" height="86" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.3"/>`];
      keys.forEach((k, i) => {
        const c = i % 4, r = Math.floor(i / 4);
        const bg = (c === 3 || k === '*' || k === '#') ? '#b91c1c' : '#2563eb';
        out.push(`<rect x="${12 + c * 20}" y="${10 + r * 19}" width="16" height="15" rx="2" fill="${bg}"/>`);
        out.push(`<text x="${20 + c * 20}" y="${20 + r * 19}" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" font-family="monospace">${k}</text>`);
      });
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  DA.registerComponent({
    type: 'rotary_encoder',
    name: 'KY-040 Rotary Encoder',
    nameEn: 'KY-040 Rotary Encoder',
    category: 'sensors',
    tags: ['rotary', 'encoder', 'doner', 'ky-040', 'menu'],
    description: 'CLK, DT ve SW çıkışlı sonsuz döner kodlayıcı modülü.',
    width: 70,
    height: 70,
    pins: [
      { id: 'CLK', name: 'CLK (A)', x: 10, y: 60, role: 'signal' },
      { id: 'DT', name: 'DT (B)', x: 20, y: 60, role: 'signal' },
      { id: 'SW', name: 'SW (Buton)', x: 30, y: 60, role: 'signal' },
      { id: 'VCC', name: '+', x: 50, y: 60, role: 'vcc' },
      { id: 'GND', name: 'GND', x: 60, y: 60, role: 'gnd' }
    ],
    defaultProps: { step: 0 },
    propSchema: [{ key: 'step', label: 'Adım Sayacı', type: 'number', min: -100, max: 100 }],
    svg(comp, simState) {
      return moduleSVG(this, comp, simState, {
        bg: '#0f172a', border: '#64748b', title: 'ENCODER', titleY: 48, titleSize: 5.5,
        extra: () => `<circle cx="35" cy="24" r="14" fill="#cbd5e1" stroke="#475569"/><circle cx="35" cy="24" r="7" fill="#64748b"/>`
      });
    }
  });

  function makeSimpleSwitchSensor(type, name, nameEn, label, tags, desc) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'sensors',
      simKind: 'switch_spst',
      tags,
      description: desc,
      width: 50,
      height: 40,
      pins: [
        { id: 'P1', name: 'Pin 1', x: 10, y: 30, role: 'passive' },
        { id: 'P2', name: 'Pin 2', x: 40, y: 30, role: 'passive' }
      ],
      defaultProps: { closed: false },
      propSchema: [{ key: 'closed', label: 'Aktif / Kapalı', type: 'boolean' }],
      simControls: [{ key: 'closed', label, type: 'toggle' }],
      svg(comp, simState) {
        const closed = !!(comp.props && comp.props.closed);
        return [
          `<line x1="10" y1="20" x2="10" y2="30" stroke="#cbd5e1" stroke-width="2"/>`,
          `<line x1="40" y1="20" x2="40" y2="30" stroke="#cbd5e1" stroke-width="2"/>`,
          `<rect x="10" y="6" width="30" height="16" rx="6" fill="${closed ? '#22c55e' : '#334155'}" stroke="#94a3b8"/>`,
          `<text x="25" y="16" text-anchor="middle" font-size="5.5" font-weight="700" fill="#fff" font-family="monospace">${label}</text>`,
          drawPins(this, comp, simState)
        ].join('');
      }
    });
  }
  makeSimpleSwitchSensor('tilt_sensor', 'Eğim Sensörü (SW-520D)', 'Tilt Switch Sensor', 'EĞİM', ['egim', 'tilt', 'sw-520d', 'sarsinti'], 'Eğim algılandığında içindeki metal bilye ile devreyi kapatan anahtar.');
  makeSimpleSwitchSensor('reed_switch', 'Reed Anahtar (Manyetik)', 'Magnetic Reed Switch', 'REED', ['reed', 'manyetik', 'kapi', 'miknatis'], 'Mıknatıs yaklaştırıldığında kontaklarını kapatan cam tüplü manyetik anahtar.');

  DA.registerComponent({
    type: 'fsr_sensor',
    name: 'FSR Basınç / Kuvvet Sensörü',
    nameEn: 'Force Sensitive Resistor (FSR)',
    category: 'sensors',
    simKind: 'ldr',
    tags: ['fsr', 'basinc', 'kuvvet', 'force', 'dokunma'],
    description: 'Üzerine uygulanan kuvvet arttıkça direnci düşen basınç sensörü.',
    width: 40,
    height: 60,
    pins: [
      { id: 'P1', name: 'Pin 1', x: 10, y: 50, role: 'passive' },
      { id: 'P2', name: 'Pin 2', x: 30, y: 50, role: 'passive' }
    ],
    defaultProps: { lux: 200 },
    propSchema: [{ key: 'lux', label: 'Basınç Kuvveti', type: 'range', min: 0, max: 1000, step: 10 }],
    simControls: [{ key: 'lux', label: 'Kuvvet', min: 0, max: 1000, step: 10, unit: ' g' }],
    svg(comp, simState) {
      return [
        `<circle cx="20" cy="18" r="14" fill="#334155" stroke="#f59e0b" stroke-width="1.5"/>`,
        `<text x="20" y="20" text-anchor="middle" font-size="6.5" fill="#fde68a" font-family="monospace">FSR</text>`,
        `<line x1="15" y1="32" x2="10" y2="50" stroke="#94a3b8" stroke-width="2"/>`,
        `<line x1="25" y1="32" x2="30" y2="50" stroke="#94a3b8" stroke-width="2"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'ntc_thermistor',
    name: 'NTC Termistör (10 kΩ)',
    nameEn: 'NTC Thermistor 10k',
    category: 'sensors',
    simKind: 'ldr',
    tags: ['ntc', 'termistor', 'sicaklik', 'direnc'],
    description: 'Sıcaklık arttıkça direnci azalan NTC termistör.',
    width: 40,
    height: 50,
    pins: [
      { id: 'P1', name: 'Pin 1', x: 10, y: 40, role: 'passive' },
      { id: 'P2', name: 'Pin 2', x: 30, y: 40, role: 'passive' }
    ],
    defaultProps: { lux: 300 },
    propSchema: [{ key: 'lux', label: 'Sıcaklık Düzeyi', type: 'range', min: 0, max: 1000, step: 10 }],
    svg(comp, simState) {
      return [
        `<line x1="10" y1="24" x2="10" y2="40" stroke="#cbd5e1" stroke-width="2"/>`,
        `<line x1="30" y1="24" x2="30" y2="40" stroke="#cbd5e1" stroke-width="2"/>`,
        `<circle cx="20" cy="16" r="10" fill="#1e293b" stroke="#64748b" stroke-width="1.4"/>`,
        `<text x="20" y="18" text-anchor="middle" font-size="6" fill="#e2e8f0" font-family="monospace">NTC</text>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  // ==================== TEMEL PASİF & DİYOTLAR (12) ====================
  function makeResistor(type, name, nameEn, defaultOhms) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'passives',
      simKind: 'resistor',
      tags: ['direnc', 'resistor', 'ohm', String(defaultOhms), 'renk kodu'],
      description: '4 bantlı karbon film direnç. Sağ panelden Ohm değeri değiştirildiğinde renk bantları otomatik hesaplanır.',
      width: 60,
      height: 30,
      pins: [
        { id: 'P1', name: 'Uç 1', x: 10, y: 20, role: 'passive' },
        { id: 'P2', name: 'Uç 2', x: 50, y: 20, role: 'passive' }
      ],
      defaultProps: { ohms: defaultOhms },
      propSchema: [
        { key: 'ohms', label: 'Direnç Değeri (Ω)', type: 'number', min: 1, max: 10000000 }
      ],
      svg(comp, simState) {
        const ohms = (comp.props && comp.props.ohms != null) ? Number(comp.props.ohms) : defaultOhms;
        const bands = DA.getResistorBands(ohms);
        const bandRects = bands.colors.length === 1
          ? [`<rect x="28.5" y="14.5" width="3" height="11" fill="${bands.colors[0]}"/>`]
          : [
              `<rect x="21" y="14.5" width="3" height="11" fill="${bands.colors[0]}"/>`,
              `<rect x="26" y="14.5" width="3" height="11" fill="${bands.colors[1]}"/>`,
              `<rect x="31" y="14.5" width="3" height="11" fill="${bands.colors[2]}"/>`,
              `<rect x="37" y="14.5" width="2.5" height="11" fill="${bands.colors[3]}"/>`
            ];
        const out = [
          `<line x1="10" y1="20" x2="18" y2="20" stroke="#94a3b8" stroke-width="2"/>`,
          `<line x1="42" y1="20" x2="50" y2="20" stroke="#94a3b8" stroke-width="2"/>`,
          `<rect x="17" y="14" width="26" height="12" rx="4" fill="#e7c697" stroke="#92400e" stroke-width="1"/>`,
          ...bandRects,
          `<text class="comp-ext-label" x="30" y="9.5" text-anchor="middle" font-size="6" font-family="monospace">${DA.formatOhms(ohms)}</text>`,
          drawPins(this, comp, simState)
        ];
        return out.join('');
      }
    });
  }
  makeResistor('resistor', 'Direnç (Renk Kodlu)', 'Resistor (Color Coded)', 220);
  makeResistor('resistor_220', 'Direnç 220 Ω (LED için)', 'Resistor 220 Ohm', 220);
  makeResistor('resistor_1k', 'Direnç 1 kΩ', 'Resistor 1k Ohm', 1000);
  makeResistor('resistor_10k', 'Direnç 10 kΩ (Pull-Up/Down)', 'Resistor 10k Ohm', 10000);

  DA.registerComponent({
    type: 'capacitor',
    name: 'Seramik Kondansatör (100nF)',
    nameEn: 'Ceramic Capacitor 100nF',
    category: 'passives',
    simKind: 'capacitor',
    tags: ['kondansator', 'capacitor', 'seramik', '100nf', 'filtre'],
    description: 'Kutup yönü olmayan seramik filtre/dekuplaj kondansatörü.',
    width: 40,
    height: 40,
    pins: [
      { id: 'P1', name: 'Uç 1', x: 10, y: 30, role: 'passive' },
      { id: 'P2', name: 'Uç 2', x: 30, y: 30, role: 'passive' }
    ],
    defaultProps: { capacitance: '100nF' },
    propSchema: [{ key: 'capacitance', label: 'Kapasite', type: 'text' }],
    svg(comp, simState) {
      return [
        `<line x1="10" y1="22" x2="10" y2="30" stroke="#cbd5e1" stroke-width="2"/>`,
        `<line x1="30" y1="22" x2="30" y2="30" stroke="#cbd5e1" stroke-width="2"/>`,
        `<ellipse cx="20" cy="14" rx="11" ry="9" fill="#d97706" stroke="#92400e" stroke-width="1.2"/>`,
        `<text x="20" y="16" text-anchor="middle" font-size="6" font-weight="700" fill="#fef3c7" font-family="monospace">104</text>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'capacitor_elec',
    name: 'Elektrolitik Kondansatör (100µF)',
    nameEn: 'Electrolytic Capacitor 100uF',
    category: 'passives',
    simKind: 'capacitor',
    tags: ['kondansator', 'elektrolitik', 'capacitor', '100uf', 'kutuplu'],
    description: 'Kutuplu elektrolitik kondansatör. Gri şeritli taraf eksi (-) bacaktır.',
    width: 40,
    height: 50,
    pins: [
      { id: 'POS', name: 'Anot (+)', x: 10, y: 40, role: 'passive' },
      { id: 'NEG', name: 'Katot (-)', x: 30, y: 40, role: 'passive' }
    ],
    defaultProps: { capacitance: '100µF' },
    propSchema: [{ key: 'capacitance', label: 'Kapasite', type: 'text' }],
    svg(comp, simState) {
      return [
        `<line x1="10" y1="28" x2="10" y2="40" stroke="#cbd5e1" stroke-width="2"/>`,
        `<line x1="30" y1="28" x2="30" y2="40" stroke="#94a3b8" stroke-width="2"/>`,
        `<rect x="8" y="6" width="24" height="24" rx="4" fill="#1e3a8a" stroke="#60a5fa" stroke-width="1.2"/>`,
        `<rect x="24" y="6" width="8" height="24" rx="2" fill="#cbd5e1"/>`,
        `<text x="28" y="21" text-anchor="middle" font-size="8" font-weight="700" fill="#0f172a">-</text>`,
        `<text x="16" y="20" text-anchor="middle" font-size="5" fill="#e0f2fe" font-family="monospace">${DA.escapeHtml((comp.props && comp.props.capacitance) || '100µF')}</text>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'inductor',
    name: 'Bobin / İndüktör (100µH)',
    nameEn: 'Inductor 100uH',
    category: 'passives',
    tags: ['bobin', 'induktor', 'inductor', 'filtre'],
    description: 'Manyetik enerji depolayan tel sargılı indüktör.',
    width: 60,
    height: 30,
    pins: [
      { id: 'P1', name: 'Uç 1', x: 10, y: 20, role: 'passive' },
      { id: 'P2', name: 'Uç 2', x: 50, y: 20, role: 'passive' }
    ],
    svg(comp, simState) {
      return [
        `<path d="M 10,20 L 16,20 A 4,6 0 0 1 24,20 A 4,6 0 0 1 32,20 A 4,6 0 0 1 40,20 L 50,20" fill="none" stroke="#d97706" stroke-width="2.2"/>`,
        `<text class="comp-ext-label" x="30" y="9.5" text-anchor="middle" font-size="5.5" font-family="monospace">100µH</text>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  function makeDiode(type, name, nameEn, label, bodyColor, bandColor, desc) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'passives',
      simKind: 'diode',
      tags: ['diyot', 'diode', label.toLowerCase(), 'flyback', 'koruma'],
      description: desc,
      width: 60,
      height: 30,
      pins: [
        { id: 'A', name: 'Anot (+)', x: 10, y: 20, role: 'passive' },
        { id: 'K', name: 'Katot (- Şerit)', x: 50, y: 20, role: 'passive' }
      ],
      svg(comp, simState) {
        return [
          `<line x1="10" y1="20" x2="18" y2="20" stroke="#94a3b8" stroke-width="2"/>`,
          `<line x1="42" y1="20" x2="50" y2="20" stroke="#94a3b8" stroke-width="2"/>`,
          `<rect x="18" y="14" width="24" height="12" rx="2" fill="${bodyColor}" stroke="#64748b"/>`,
          `<rect x="36" y="14" width="4" height="12" fill="${bandColor}"/>`,
          `<text class="comp-ext-label" x="30" y="9.5" text-anchor="middle" font-size="5.5" font-family="monospace">${label}</text>`,
          drawPins(this, comp, simState)
        ].join('');
      }
    });
  }
  makeDiode('diode', 'Diyot (1N4007)', 'Rectifier Diode 1N4007', '1N4007', '#1e293b', '#e2e8f0', 'Tek yönlü akım geçiren doğrultucu / motor ters EMF (flyback) koruma diyodu.');
  makeDiode('diode_schottky', 'Schottky Diyot (1N5819)', 'Schottky Diode 1N5819', '1N5819', '#0f172a', '#94a3b8', 'Düşük ileri gerilim düşümlü (~0.3V) hızlı Schottky diyot.');
  makeDiode('zener_diode', 'Zener Diyot (5.1V)', 'Zener Diode 5.1V', 'Z5.1V', '#dc2626', '#111827', 'Ters polarmada 5.1V sabitleme yapan Zener koruma diyodu.');

  DA.registerComponent({
    type: 'crystal_16mhz',
    name: '16 MHz Kristal Osilatör',
    nameEn: '16 MHz Quartz Crystal',
    category: 'passives',
    tags: ['kristal', 'crystal', '16mhz', 'clock', 'osilator'],
    description: 'Mikrodenetleyici saat devresi için 16 MHz kuvars kristal.',
    width: 40,
    height: 40,
    pins: [
      { id: 'P1', name: 'X1', x: 10, y: 30, role: 'passive' },
      { id: 'P2', name: 'X2', x: 30, y: 30, role: 'passive' }
    ],
    svg(comp, simState) {
      return [
        `<rect x="6" y="8" width="28" height="14" rx="7" fill="#cbd5e1" stroke="#64748b"/>`,
        `<text x="20" y="17" text-anchor="middle" font-size="5.5" font-weight="700" fill="#0f172a" font-family="monospace">16MHz</text>`,
        `<line x1="10" y1="22" x2="10" y2="30" stroke="#94a3b8" stroke-width="1.8"/>`,
        `<line x1="30" y1="22" x2="30" y2="30" stroke="#94a3b8" stroke-width="1.8"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'fuse',
    name: 'Sigorta (500 mA)',
    nameEn: 'Fuse 500mA',
    category: 'passives',
    simKind: 'fuse',
    tags: ['sigorta', 'fuse', 'koruma', 'akim'],
    description: 'Aşırı akım koruma sigortası. Nominal akım aşıldığında devreyi keser (simülasyon sıfırlanınca yenilenir).',
    width: 60,
    height: 30,
    pins: [
      { id: 'P1', name: 'Uç 1', x: 10, y: 20, role: 'passive' },
      { id: 'P2', name: 'Uç 2', x: 50, y: 20, role: 'passive' }
    ],
    defaultProps: { ratingMa: 500 },
    propSchema: [
      { key: 'ratingMa', label: 'Nominal Akım (mA)', type: 'number', min: 10, max: 10000 }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const blown = !!(st && st.blown);
      const rating = (comp.props && comp.props.ratingMa) || 500;
      return [
        `<rect x="14" y="14" width="32" height="12" rx="3" fill="${blown ? 'rgba(239,68,68,0.22)' : 'rgba(148,163,184,0.22)'}" stroke="${blown ? '#ef4444' : '#94a3b8'}"/>`,
        `<rect x="14" y="14" width="7" height="12" fill="#94a3b8"/>`,
        `<rect x="39" y="14" width="7" height="12" fill="#94a3b8"/>`,
        blown
          ? `<line x1="21" y1="20" x2="27" y2="17" stroke="#ef4444" stroke-width="1.5"/><line x1="33" y1="23" x2="39" y2="20" stroke="#ef4444" stroke-width="1.5"/>`
          : `<line x1="21" y1="20" x2="39" y2="20" stroke="#d97706" stroke-width="1.5"/>`,
        `<text class="comp-ext-label" x="30" y="9.5" text-anchor="middle" font-size="5.5" font-family="monospace">${blown ? 'ATTI!' : rating + 'mA'}</text>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  // ==================== YARI İLETKENLER & ENTEGRELER (13) ====================
  DA.registerComponent({
    type: 'npn_2n2222',
    name: 'NPN Transistör (2N2222)',
    nameEn: 'NPN Transistor 2N2222',
    category: 'semiconductors',
    simKind: 'npn',
    tags: ['npn', 'transistor', '2n2222', 'bc547', 'motor surucu', 'anahtar'],
    description: 'Genel amaçlı NPN BJT transistör (E-B-C). Baz (B) pini 1kΩ dirençle sürüldüğünde Kollektör (C) ile Emiter (E) arasını iletime geçirir.',
    width: 40,
    height: 50,
    pins: [
      { id: 'E', name: 'Emiter (E)', x: 10, y: 40, role: 'passive' },
      { id: 'B', name: 'Baz (B)', x: 20, y: 40, role: 'signal' },
      { id: 'C', name: 'Kollektör (C)', x: 30, y: 40, role: 'passive' }
    ],
    svg(comp, simState) { return transistorSVG(this, comp, simState, '2N2222', false); }
  });

  DA.registerComponent({
    type: 'pnp_2n2907',
    name: 'PNP Transistör (2N2907)',
    nameEn: 'PNP Transistor 2N2907',
    category: 'semiconductors',
    simKind: 'pnp',
    tags: ['pnp', 'transistor', '2n2907', 'bc557'],
    description: 'Genel amaçlı PNP BJT transistör (E-B-C). Baz düşük gerilimde iken iletime geçer.',
    width: 40,
    height: 50,
    pins: [
      { id: 'E', name: 'Emiter (E)', x: 10, y: 40, role: 'passive' },
      { id: 'B', name: 'Baz (B)', x: 20, y: 40, role: 'signal' },
      { id: 'C', name: 'Kollektör (C)', x: 30, y: 40, role: 'passive' }
    ],
    svg(comp, simState) { return transistorSVG(this, comp, simState, '2N2907', false); }
  });

  DA.registerComponent({
    type: 'nmos_irf540',
    name: 'N-Kanal MOSFET (IRF540N)',
    nameEn: 'N-Channel MOSFET IRF540N',
    category: 'semiconductors',
    simKind: 'nmos',
    tags: ['mosfet', 'n-mos', 'irf540', 'irfz44n', 'guc', 'pwm'],
    description: 'Yüksek akım anahtarlama için N-kanal güç MOSFET (G-D-S).',
    width: 40,
    height: 50,
    pins: [
      { id: 'G', name: 'Gate (G)', x: 10, y: 40, role: 'signal' },
      { id: 'D', name: 'Drain (D)', x: 20, y: 40, role: 'passive' },
      { id: 'S', name: 'Source (S)', x: 30, y: 40, role: 'passive' }
    ],
    svg(comp, simState) { return transistorSVG(this, comp, simState, 'IRF540', true); }
  });

  DA.registerComponent({
    type: 'pmos_irf9540',
    name: 'P-Kanal MOSFET (IRF9540)',
    nameEn: 'P-Channel MOSFET IRF9540',
    category: 'semiconductors',
    simKind: 'pmos',
    tags: ['mosfet', 'p-mos', 'irf9540', 'high-side'],
    description: 'Üst hat (high-side) anahtarlama için P-kanal güç MOSFET (G-D-S).',
    width: 40,
    height: 50,
    pins: [
      { id: 'G', name: 'Gate (G)', x: 10, y: 40, role: 'signal' },
      { id: 'D', name: 'Drain (D)', x: 20, y: 40, role: 'passive' },
      { id: 'S', name: 'Source (S)', x: 30, y: 40, role: 'passive' }
    ],
    svg(comp, simState) { return transistorSVG(this, comp, simState, 'IRF9540', true); }
  });

  function makeRegulator(type, name, nameEn, label, vOut, desc) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'semiconductors',
      simKind: 'regulator',
      regVoltage: vOut,
      tags: ['regulator', 'gerilim', label.toLowerCase(), 'guc'],
      description: desc,
      width: 40,
      height: 50,
      pins: [
        { id: 'IN', name: 'Giriş (VIN)', x: 10, y: 40, role: 'power_in' },
        { id: 'GND', name: 'GND / ADJ', x: 20, y: 40, role: 'gnd' },
        { id: 'OUT', name: `Çıkış (${vOut}V)`, x: 30, y: 40, role: 'reg_out', voltage: vOut }
      ],
      svg(comp, simState) { return transistorSVG(this, comp, simState, label, true); }
    });
  }
  makeRegulator('reg_7805', '7805 Gerilim Regülatörü (5V)', 'LM7805 5V Voltage Regulator', '7805', 5, '7V-24V girişten sabit 5V 1A çıkış veren doğrusal regülatör.');
  makeRegulator('reg_lm317', 'LM317 Ayarlanabilir Regülatör', 'LM317 Adjustable Regulator', 'LM317', 3.3, 'İki direnç ile 1.25V-37V arası ayarlanabilen doğrusal regülatör.');
  makeRegulator('reg_ams1117', 'AMS1117-3.3 Regülatör (3.3V)', 'AMS1117-3.3V LDO Regulator', '1117-33', 3.3, '5V beslemeden ESP32/ESP8266 için sabit 3.3V üreten LDO regülatör.');

  DA.registerComponent({
    type: 'opamp_lm358',
    name: 'LM358 Çift Op-Amp (DIP-8)',
    nameEn: 'LM358 Dual Op-Amp DIP-8',
    category: 'semiconductors',
    tags: ['opamp', 'lm358', 'yukseltec', 'analog', 'dip8'],
    description: 'Tek besleme ile çalışabilen çift işlemsel yükselteç (DIP-8).',
    width: 60,
    height: 50,
    pins: [
      { id: 'OUT1', name: '1: OUT1', x: 10, y: 40, role: 'signal' },
      { id: 'IN1N', name: '2: IN1-', x: 20, y: 40, role: 'signal' },
      { id: 'IN1P', name: '3: IN1+', x: 30, y: 40, role: 'signal' },
      { id: 'GND', name: '4: GND', x: 40, y: 40, role: 'gnd' },
      { id: 'IN2P', name: '5: IN2+', x: 40, y: 10, role: 'signal' },
      { id: 'IN2N', name: '6: IN2-', x: 30, y: 10, role: 'signal' },
      { id: 'OUT2', name: '7: OUT2', x: 20, y: 10, role: 'signal' },
      { id: 'VCC', name: '8: VCC', x: 10, y: 10, role: 'vcc' }
    ],
    svg(comp, simState) { return dipSVG(this, comp, simState, 'LM358', 'OP-AMP'); }
  });

  DA.registerComponent({
    type: 'ic_555',
    name: 'NE555 Zamanlayıcı (DIP-8)',
    nameEn: 'NE555 Timer IC DIP-8',
    category: 'semiconductors',
    tags: ['555', 'ne555', 'timer', 'zamanlayici', 'osilator', 'pwm'],
    description: 'Klasik astable/monostable zamanlayıcı ve kare dalga osilatör entegresi (DIP-8).',
    width: 60,
    height: 50,
    pins: [
      { id: 'GND', name: '1: GND', x: 10, y: 40, role: 'gnd' },
      { id: 'TRIG', name: '2: TRIG', x: 20, y: 40, role: 'signal' },
      { id: 'OUT', name: '3: OUT', x: 30, y: 40, role: 'signal' },
      { id: 'RST', name: '4: RESET', x: 40, y: 40, role: 'signal' },
      { id: 'CTRL', name: '5: CTRL', x: 40, y: 10, role: 'signal' },
      { id: 'THR', name: '6: THRES', x: 30, y: 10, role: 'signal' },
      { id: 'DIS', name: '7: DISCH', x: 20, y: 10, role: 'signal' },
      { id: 'VCC', name: '8: VCC', x: 10, y: 10, role: 'vcc' }
    ],
    svg(comp, simState) { return dipSVG(this, comp, simState, 'NE555', 'TIMER'); }
  });

  DA.registerComponent({
    type: 'comp_lm393',
    name: 'LM393 Karşılaştırıcı (DIP-8)',
    nameEn: 'LM393 Dual Comparator DIP-8',
    category: 'semiconductors',
    tags: ['lm393', 'karsilastirici', 'comparator', 'dip8'],
    description: 'İki analog gerilimi karşılaştırıp dijital çıkış veren çift karşılaştırıcı entegre.',
    width: 60,
    height: 50,
    pins: [
      { id: 'OUT1', name: '1: OUT1', x: 10, y: 40, role: 'signal' },
      { id: 'IN1N', name: '2: IN1-', x: 20, y: 40, role: 'signal' },
      { id: 'IN1P', name: '3: IN1+', x: 30, y: 40, role: 'signal' },
      { id: 'GND', name: '4: GND', x: 40, y: 40, role: 'gnd' },
      { id: 'IN2P', name: '5: IN2+', x: 40, y: 10, role: 'signal' },
      { id: 'IN2N', name: '6: IN2-', x: 30, y: 10, role: 'signal' },
      { id: 'OUT2', name: '7: OUT2', x: 20, y: 10, role: 'signal' },
      { id: 'VCC', name: '8: VCC', x: 10, y: 10, role: 'vcc' }
    ],
    svg(comp, simState) { return dipSVG(this, comp, simState, 'LM393', 'COMP'); }
  });

  DA.registerComponent({
    type: 'level_shifter',
    name: '4 Kanallı Seviye Dönüştürücü (5V↔3.3V)',
    nameEn: '4-Channel Logic Level Shifter',
    category: 'semiconductors',
    tags: ['seviye', 'level shifter', '5v', '3.3v', 'i2c', 'donusturucu'],
    description: 'Arduino (5V) ile ESP32/ESP8266 (3.3V) arasında güvenli çift yönlü mantık seviyesi dönüştürücü.',
    width: 80,
    height: 50,
    pins: [
      { id: 'HV1', name: 'HV1 (5V)', x: 10, y: 10, role: 'signal' },
      { id: 'HV2', name: 'HV2 (5V)', x: 20, y: 10, role: 'signal' },
      { id: 'HV', name: 'HV (5V)', x: 40, y: 10, role: 'vcc' },
      { id: 'GND1', name: 'GND', x: 50, y: 10, role: 'gnd' },
      { id: 'HV3', name: 'HV3', x: 60, y: 10, role: 'signal' },
      { id: 'HV4', name: 'HV4', x: 70, y: 10, role: 'signal' },
      { id: 'LV1', name: 'LV1 (3.3V)', x: 10, y: 40, role: 'signal', voltageRating: 3.3 },
      { id: 'LV2', name: 'LV2 (3.3V)', x: 20, y: 40, role: 'signal', voltageRating: 3.3 },
      { id: 'LV', name: 'LV (3.3V)', x: 40, y: 40, role: 'vcc', voltageRating: 3.3 },
      { id: 'GND2', name: 'GND', x: 50, y: 40, role: 'gnd' },
      { id: 'LV3', name: 'LV3', x: 60, y: 40, role: 'signal', voltageRating: 3.3 },
      { id: 'LV4', name: 'LV4', x: 70, y: 40, role: 'signal', voltageRating: 3.3 }
    ],
    svg(comp, simState) { return dipSVG(this, comp, simState, '5V↔3.3V', 'SHIFTER'); }
  });

  DA.registerComponent({
    type: 'optocoupler_pc817',
    name: 'PC817 Optokuplör (DIP-4)',
    nameEn: 'PC817 Optocoupler',
    category: 'semiconductors',
    tags: ['optokuplor', 'pc817', 'izolasyon', 'opto'],
    description: 'Elektriksel izolasyon sağlayan kızılötesi LED + fototransistör optokuplör.',
    width: 40,
    height: 50,
    pins: [
      { id: 'A', name: '1: LED Anot', x: 10, y: 40, role: 'passive' },
      { id: 'K', name: '2: LED Katot', x: 30, y: 40, role: 'passive' },
      { id: 'E', name: '3: Emiter', x: 30, y: 10, role: 'passive' },
      { id: 'C', name: '4: Kollektör', x: 10, y: 10, role: 'passive' }
    ],
    svg(comp, simState) { return dipSVG(this, comp, simState, 'PC817', ''); }
  });

  DA.registerComponent({
    type: 'ic_74hc595',
    name: '74HC595 Shift Register (DIP-16)',
    nameEn: '74HC595 8-Bit Shift Register',
    category: 'semiconductors',
    tags: ['74hc595', 'shift register', 'pin cogaltici', 'shiftout'],
    description: '3 MCU pini (DATA, CLOCK, LATCH) ile 8 adet dijital çıkış sağlayan kaydırmalı yazmaç.',
    width: 100,
    height: 50,
    pins: [
      { id: 'Q1', name: 'Q1', x: 10, y: 40, role: 'signal' },
      { id: 'Q2', name: 'Q2', x: 20, y: 40, role: 'signal' },
      { id: 'Q3', name: 'Q3', x: 30, y: 40, role: 'signal' },
      { id: 'Q4', name: 'Q4', x: 40, y: 40, role: 'signal' },
      { id: 'Q5', name: 'Q5', x: 50, y: 40, role: 'signal' },
      { id: 'Q6', name: 'Q6', x: 60, y: 40, role: 'signal' },
      { id: 'Q7', name: 'Q7', x: 70, y: 40, role: 'signal' },
      { id: 'GND', name: 'GND', x: 80, y: 40, role: 'gnd' },
      { id: 'Q0', name: 'Q0', x: 20, y: 10, role: 'signal' },
      { id: 'DS', name: 'DS (DATA)', x: 30, y: 10, role: 'signal' },
      { id: 'OE', name: 'OE', x: 40, y: 10, role: 'signal' },
      { id: 'STCP', name: 'ST_CP (LATCH)', x: 50, y: 10, role: 'signal' },
      { id: 'SHCP', name: 'SH_CP (CLOCK)', x: 60, y: 10, role: 'signal' },
      { id: 'MR', name: 'MR', x: 70, y: 10, role: 'signal' },
      { id: 'Q7S', name: "Q7' (Seri Çıkış)", x: 80, y: 10, role: 'signal' },
      { id: 'VCC', name: 'VCC', x: 10, y: 10, role: 'vcc' }
    ],
    svg(comp, simState) { return dipSVG(this, comp, simState, '74HC595', '8-BIT'); }
  });

  // ==================== ANAHTARLAR, GÜÇ & ÖLÇÜM (12) ====================
  DA.registerComponent({
    type: 'push_button',
    name: 'Push Buton (4 Pin Tactile)',
    nameEn: 'Tactile Push Button 4-Pin',
    category: 'controls_power',
    simKind: 'push_button',
    tags: ['buton', 'button', 'tactile', 'anahtar', 'push', 'giris'],
    description: '4 pinli tactile buton. 1A-1B kendi içinde, 2A-2B kendi içinde bağlıdır; basıldığında iki taraf birleşir.',
    width: 40,
    height: 40,
    pins: [
      { id: '1A', name: 'Terminal 1A', x: 10, y: 10, role: 'passive' },
      { id: '2A', name: 'Terminal 2A', x: 30, y: 10, role: 'passive' },
      { id: '1B', name: 'Terminal 1B', x: 10, y: 30, role: 'passive' },
      { id: '2B', name: 'Terminal 2B', x: 30, y: 30, role: 'passive' }
    ],
    defaultProps: { pressed: false },
    propSchema: [{ key: 'pressed', label: 'Basılı Tut', type: 'boolean' }],
    simControls: [{ key: 'pressed', label: 'Butona Bas', type: 'button' }],
    svg(comp, simState) {
      const pressed = !!(comp.props && comp.props.pressed);
      return [
        `<rect x="6" y="6" width="28" height="28" rx="3" fill="#cbd5e1" stroke="#475569" stroke-width="1.3"/>`,
        `<circle cx="20" cy="20" r="9" fill="${pressed ? '#ef4444' : '#1e293b'}" stroke="#0f172a" stroke-width="1.2"/>`,
        `<circle cx="20" cy="20" r="5" fill="${pressed ? '#fca5a5' : '#475569'}"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'slide_switch',
    name: 'Sürgülü Anahtar (SPDT)',
    nameEn: 'Slide Switch SPDT',
    category: 'controls_power',
    simKind: 'slide_switch',
    tags: ['anahtar', 'switch', 'slide', 'spdt', 'surgulu'],
    description: 'Orta (COM) pini sol (T1) veya sağ (T2) pine bağlayan sürgülü anahtar.',
    width: 50,
    height: 40,
    pins: [
      { id: 'T1', name: 'Sol (1)', x: 10, y: 30, role: 'passive' },
      { id: 'COM', name: 'Ortak (COM)', x: 20, y: 30, role: 'passive' },
      { id: 'T2', name: 'Sağ (2)', x: 30, y: 30, role: 'passive' }
    ],
    defaultProps: { position: 'left' },
    propSchema: [
      { key: 'position', label: 'Anahtar Konumu', type: 'select', options: [{ value: 'left', label: 'Sol (COM-T1)' }, { value: 'right', label: 'Sağ (COM-T2)' }] }
    ],
    simControls: [{ key: 'position', label: 'Konum', type: 'select', options: [{ value: 'left', label: 'Sol' }, { value: 'right', label: 'Sağ' }] }],
    svg(comp, simState) {
      const right = comp.props && comp.props.position === 'right';
      return [
        `<rect x="6" y="8" width="28" height="16" rx="2" fill="#334155" stroke="#94a3b8"/>`,
        `<rect x="${right ? 21 : 9}" y="10" width="10" height="12" rx="1.5" fill="#f59e0b"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'toggle_switch',
    name: 'Mandallı Anahtar (SPST)',
    nameEn: 'Toggle Switch SPST',
    category: 'controls_power',
    simKind: 'switch_spst',
    tags: ['anahtar', 'toggle', 'spst', 'ac kapa'],
    description: 'Açık/kapalı iki konumlu temel devre anahtarı.',
    width: 50,
    height: 40,
    pins: [
      { id: 'P1', name: 'Uç 1', x: 10, y: 30, role: 'passive' },
      { id: 'P2', name: 'Uç 2', x: 40, y: 30, role: 'passive' }
    ],
    defaultProps: { closed: false },
    propSchema: [{ key: 'closed', label: 'Kapalı (İletken)', type: 'boolean' }],
    simControls: [{ key: 'closed', label: 'Anahtar', type: 'toggle' }],
    svg(comp, simState) {
      const closed = !!(comp.props && comp.props.closed);
      return [
        `<rect x="8" y="6" width="34" height="18" rx="3" fill="#1e293b" stroke="#64748b"/>`,
        `<line x1="16" y1="18" x2="${closed ? 34 : 30}" y2="${closed ? 18 : 10}" stroke="${closed ? '#22c55e' : '#ef4444'}" stroke-width="2.5" stroke-linecap="round"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'dip_switch_4',
    name: '4\'lü DIP Anahtar',
    nameEn: '4-Way DIP Switch',
    category: 'controls_power',
    tags: ['dip', 'switch', 'anahtar', '4lu'],
    description: 'Breadboard orta oluğuna oturan 4 kanallı DIP anahtar.',
    width: 60,
    height: 50,
    pins: [
      { id: 'A1', name: '1A', x: 10, y: 10, role: 'passive' }, { id: 'B1', name: '1B', x: 10, y: 40, role: 'passive' },
      { id: 'A2', name: '2A', x: 20, y: 10, role: 'passive' }, { id: 'B2', name: '2B', x: 20, y: 40, role: 'passive' },
      { id: 'A3', name: '3A', x: 30, y: 10, role: 'passive' }, { id: 'B3', name: '3B', x: 30, y: 40, role: 'passive' },
      { id: 'A4', name: '4A', x: 40, y: 10, role: 'passive' }, { id: 'B4', name: '4B', x: 40, y: 40, role: 'passive' }
    ],
    svg(comp, simState) {
      return [
        `<rect x="4" y="14" width="42" height="22" rx="2" fill="#dc2626" stroke="#991b1b"/>`,
        `<rect x="8" y="18" width="5" height="14" fill="#f8fafc"/><rect x="18" y="18" width="5" height="14" fill="#f8fafc"/>`,
        `<rect x="28" y="18" width="5" height="14" fill="#f8fafc"/><rect x="38" y="18" width="5" height="14" fill="#f8fafc"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'jumper_bridge',
    name: 'Jumper Köprü Kablosu',
    nameEn: 'Breadboard Jumper Bridge',
    category: 'controls_power',
    simKind: 'wire_bridge',
    tags: ['jumper', 'kopru', 'kablo', 'breadboard'],
    description: 'Breadboard üzerinde iki noktayı doğrudan kısa devre köprüleyen sabit jumper.',
    width: 50,
    height: 20,
    pins: [
      { id: 'P1', name: 'Uç 1', x: 10, y: 10, role: 'passive' },
      { id: 'P2', name: 'Uç 2', x: 40, y: 10, role: 'passive' }
    ],
    svg(comp, simState) {
      return `<path d="M 10,10 Q 25,0 40,10" fill="none" stroke="#f59e0b" stroke-width="2.5"/>` + drawPins(this, comp, simState);
    }
  });

  function makePowerSource(type, name, nameEn, voltage, bg, label, desc) {
    DA.registerComponent({
      type,
      name,
      nameEn,
      category: 'controls_power',
      simKind: 'power_source',
      sourceVoltage: voltage,
      tags: ['guc', 'power', 'pil', 'battery', voltage + 'v', 'kaynak'],
      description: desc,
      width: 60,
      height: 50,
      pins: [
        { id: 'POS', name: `+ (${voltage}V)`, x: 20, y: 40, role: 'power_out', voltage },
        { id: 'NEG', name: '- (GND)', x: 40, y: 40, role: 'gnd' }
      ],
      defaultProps: { voltage, enabled: true },
      propSchema: [
        { key: 'enabled', label: 'Güç Açık', type: 'boolean' },
        { key: 'voltage', label: 'Gerilim (V)', type: 'number', min: 0.5, max: 24 }
      ],
      simControls: [{ key: 'enabled', label: label + ' Güç', type: 'toggle' }],
      svg(comp, simState) {
        const on = !comp.props || comp.props.enabled !== false;
        const v = (comp.props && comp.props.voltage != null) ? comp.props.voltage : voltage;
        return [
          `<rect x="6" y="4" width="48" height="30" rx="4" fill="${bg}" stroke="${on ? '#f8fafc' : '#475569'}" stroke-width="1.3"/>`,
          `<text x="30" y="18" text-anchor="middle" font-size="8" font-weight="800" fill="#fff" font-family="monospace">${v}V</text>`,
          `<text x="30" y="28" text-anchor="middle" font-size="5.5" fill="#e2e8f0" font-family="monospace">${label}</text>`,
          `<text x="20" y="38" text-anchor="middle" font-size="6" fill="#fca5a5">+</text>`,
          `<text x="40" y="38" text-anchor="middle" font-size="6" fill="#cbd5e1">-</text>`,
          drawPins(this, comp, simState)
        ].join('');
      }
    });
  }
  makePowerSource('power_5v', '5V DC Güç Kaynağı', '5V DC Power Supply', 5, '#b91c1c', '5V DC', 'Regüle edilmiş 5V DC laboratuvar güç kaynağı.');
  makePowerSource('power_3v3', '3.3V DC Güç Kaynağı', '3.3V DC Power Supply', 3.3, '#0369a1', '3.3V DC', 'ESP32/STM32 ve 3.3V sensörler için regüleli güç kaynağı.');
  makePowerSource('battery_9v', '9V Pil', '9V Battery', 9, '#92400e', '9V PİL', 'Standart 9V alkalin pil (Arduino VIN veya 7805 girişi için).');
  makePowerSource('battery_18650', '18650 Li-Ion Pil (3.7V)', '18650 Li-Ion Cell 3.7V', 3.7, '#15803d', '18650', 'Şarj edilebilir 3.7V 18650 lityum-iyon pil hücresi.');

  DA.registerComponent({
    type: 'gnd_node',
    name: 'GND Toprak Noktası',
    nameEn: 'Ground (GND) Reference',
    category: 'controls_power',
    simKind: 'gnd_node',
    tags: ['gnd', 'toprak', 'ground', 'eksi', '0v'],
    description: 'Devrede ortak 0V toprak referans noktası.',
    width: 30,
    height: 40,
    pins: [{ id: 'GND', name: 'GND (0V)', x: 20, y: 10, role: 'gnd' }],
    svg(comp, simState) {
      return [
        `<line x1="20" y1="10" x2="20" y2="22" stroke="#cbd5e1" stroke-width="2"/>`,
        `<line x1="10" y1="22" x2="30" y2="22" stroke="#94a3b8" stroke-width="2"/>`,
        `<line x1="13" y1="26" x2="27" y2="26" stroke="#94a3b8" stroke-width="1.8"/>`,
        `<line x1="17" y1="30" x2="23" y2="30" stroke="#94a3b8" stroke-width="1.6"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'multimeter',
    name: 'Multimetre Probu (Voltmetre)',
    nameEn: 'Multimeter Probe (Voltmeter)',
    category: 'controls_power',
    simKind: 'multimeter',
    tags: ['multimetre', 'voltmetre', 'olcum', 'prob', 'avometre'],
    description: 'Kırmızı (+) ve Siyah (-) problar arasındaki gerilim farkını (V) simülasyonda canlı ölçer.',
    width: 80,
    height: 70,
    pins: [
      { id: 'POS', name: 'Kırmızı Prob (+)', x: 20, y: 60, role: 'probe' },
      { id: 'NEG', name: 'Siyah Prob (-)', x: 60, y: 60, role: 'probe' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const vText = st && st.voltage != null ? st.voltage.toFixed(2) + ' V' : '0.00 V';
      return [
        `<rect x="6" y="4" width="68" height="48" rx="5" fill="#eab308" stroke="#a16207" stroke-width="1.5"/>`,
        `<rect x="12" y="10" width="56" height="22" rx="2" fill="#dcfce7" stroke="#166534"/>`,
        `<text x="40" y="25" text-anchor="middle" font-size="10.5" font-weight="800" fill="#14532d" font-family="monospace">${vText}</text>`,
        `<text x="40" y="45" text-anchor="middle" font-size="6" font-weight="700" fill="#422006" font-family="sans-serif">MULTİMETRE</text>`,
        `<line x1="20" y1="52" x2="20" y2="60" stroke="#dc2626" stroke-width="2.2"/>`,
        `<line x1="60" y1="52" x2="60" y2="60" stroke="#1e293b" stroke-width="2.2"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  DA.registerComponent({
    type: 'oscilloscope',
    name: 'Osiloskop Probu (Canlı Dalga)',
    nameEn: 'Oscilloscope Probe',
    category: 'controls_power',
    simKind: 'oscilloscope',
    tags: ['osiloskop', 'oscilloscope', 'pwm', 'dalga', 'sinyal', 'olcum'],
    description: 'CH1 sinyal pinindeki gerilim değişimini ve PWM dalgasını canlı grafikte gösterir.',
    width: 110,
    height: 70,
    pins: [
      { id: 'CH1', name: 'CH1 Sinyal Probu', x: 20, y: 60, role: 'probe' },
      { id: 'GND', name: 'GND Referans', x: 90, y: 60, role: 'gnd' }
    ],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const samples = (st && st.samples) || [];
      let path = 'M 14,42 L 96,42';
      if (samples.length > 1) {
        const minV = Math.min(0, ...samples);
        const maxV = Math.max(5.5, ...samples);
        const spanV = Math.max(1, maxV - minV);
        const pts = samples.map((v, i) => {
          const px = 14 + (i / (samples.length - 1)) * 82;
          const py = 44 - DA.clamp((v - minV) / spanV, 0, 1) * 28;
          return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)},${py.toFixed(1)}`;
        });
        path = pts.join(' ');
      }
      return [
        `<rect x="4" y="4" width="102" height="50" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.4"/>`,
        `<rect x="10" y="10" width="90" height="38" rx="2" fill="#020617" stroke="#334155"/>`,
        `<line x1="10" y1="29" x2="100" y2="29" stroke="#1e293b" stroke-width="0.6" stroke-dasharray="2,2"/>`,
        `<path d="${path}" fill="none" stroke="#22c55e" stroke-width="1.6"/>`,
        `<text x="14" y="18" font-size="5" fill="#4ade80" font-family="monospace">CH1 ${st && st.voltage != null ? st.voltage.toFixed(1) + 'V' : ''}</text>`,
        `<line x1="20" y1="54" x2="20" y2="60" stroke="#22c55e" stroke-width="2"/>`,
        `<line x1="90" y1="54" x2="90" y2="60" stroke="#64748b" stroke-width="2"/>`,
        drawPins(this, comp, simState)
      ].join('');
    }
  });

  // ==================== CANLI SİMÜLASYON ENTEGRE & MODÜL YÜKSELTMELERİ ====================
  // TM1637 4 Haneli Ekran canlı sayı gösterimi
  Object.assign(DA.CATALOG.tm1637_display, {
    simKind: 'tm1637',
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const txt = (st && st.text) || '00:00';
      return moduleSVG(this, comp, simState, {
        bg: '#0f172a', border: '#475569', title: txt, titleY: 28, titleSize: 15,
        sub: 'TM1637',
        extra: () => `<rect x="10" y="9" width="80" height="24" rx="2" fill="#1a0505" stroke="#7f1d1d"/>`
      }).replace(`fill="#f8fafc" font-family="sans-serif">${txt}`, `fill="#ef4444" font-family="monospace">${DA.escapeHtml(txt)}`);
    }
  });

  // WS2812B 8'li NeoPixel Şerit canlı piksel renkleri
  Object.assign(DA.CATALOG.ws2812_strip, {
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const pixels = (st && st.pixels) || [];
      const out = [`<rect x="14" y="6" width="122" height="28" rx="3" fill="#0f172a" stroke="#475569"/>`];
      for (let i = 0; i < 8; i++) {
        const col = pixels[i] || '#1e293b';
        const lit = col !== '#1e293b' && col !== 'rgb(0,0,0)';
        if (lit) out.push(`<circle cx="${25 + i * 14}" cy="20" r="8" fill="${col}" opacity="0.45"/>`);
        out.push(`<rect x="${20 + i * 14}" y="14" width="10" height="12" rx="1" fill="#e2e8f0"/><circle cx="${25 + i * 14}" cy="20" r="3.8" fill="${col}"/>`);
      }
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  // WS2812B tek LED canlı parlaklık
  Object.assign(DA.CATALOG.ws2812_led, {
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const col = (st && st.color) || '#334155';
      const lit = col !== '#334155' && col !== 'rgb(0,0,0)';
      return moduleSVG(this, comp, simState, {
        bg: '#0f172a', border: '#64748b', title: 'WS2812', titleY: 13, titleSize: 6.5,
        extra: () => `${lit ? `<circle cx="25" cy="24" r="14" fill="${col}" opacity="0.45"/>` : ''}<rect x="16" y="16" width="18" height="16" rx="2" fill="#f8fafc"/><circle cx="25" cy="24" r="6" fill="${col}"/>`
      });
    }
  });

  // NE555 gerçek astable osilatör (kodsuz LED flaşör!)
  Object.assign(DA.CATALOG.ic_555, {
    simKind: 'ic_555',
    defaultProps: { freqHz: 2 },
    propSchema: [{ key: 'freqHz', label: 'Osilatör Frekansı (Hz)', type: 'range', min: 0.5, max: 10, step: 0.5 }],
    simControls: [{ key: 'freqHz', label: 'NE555 Frekans', min: 0.5, max: 10, step: 0.5, unit: ' Hz' }],
    svg(comp, simState) {
      const st = simState && simState.components && simState.components[comp.id];
      const high = !!(st && st.outHigh);
      return dipSVG(this, comp, simState, 'NE555', high ? 'OUT:HI' : 'TIMER') +
        `<circle cx="48" cy="25" r="2.8" fill="${high ? '#22c55e' : '#334155'}"/>`;
    }
  });

  // LM393, LM358, 74HC595, L298N, A4988, PC817, Level Shifter simKind tanımları
  DA.CATALOG.comp_lm393.simKind = 'lm393';
  DA.CATALOG.opamp_lm358.simKind = 'lm358';
  DA.CATALOG.ic_74hc595.simKind = 'ic_74hc595';
  DA.CATALOG.driver_l298n.simKind = 'l298n';
  DA.CATALOG.driver_a4988.simKind = 'a4988';
  DA.CATALOG.optocoupler_pc817.simKind = 'pc817';
  DA.CATALOG.level_shifter.simKind = 'level_shifter';

  // 4x4 Tuş Takımı canlı etkileşim
  Object.assign(DA.CATALOG.keypad_4x4, {
    simKind: 'keypad',
    defaultProps: { queuedKey: '', lastKey: '' },
    simControls: [{ key: 'queuedKey', label: '4x4 Tuş Takımı', type: 'keypad' }]
  });

  // KY-040 Rotary Encoder canlı etkileşim
  Object.assign(DA.CATALOG.rotary_encoder, {
    simKind: 'rotary_encoder',
    defaultProps: { step: 0, clkHigh: false, dtHigh: false, swPressed: false },
    simControls: [{ key: 'step', label: 'Rotary Encoder', type: 'encoder' }]
  });

  // 4'lü DIP Anahtar bireysel kontaklar
  Object.assign(DA.CATALOG.dip_switch_4, {
    simKind: 'dip_switch_4',
    defaultProps: { sw1: false, sw2: false, sw3: false, sw4: false },
    propSchema: [
      { key: 'sw1', label: 'Anahtar 1 (1A-1B)', type: 'boolean' },
      { key: 'sw2', label: 'Anahtar 2 (2A-2B)', type: 'boolean' },
      { key: 'sw3', label: 'Anahtar 3 (3A-3B)', type: 'boolean' },
      { key: 'sw4', label: 'Anahtar 4 (4A-4B)', type: 'boolean' }
    ],
    simControls: [
      { key: 'sw1', label: 'DIP-1', type: 'toggle' },
      { key: 'sw2', label: 'DIP-2', type: 'toggle' },
      { key: 'sw3', label: 'DIP-3', type: 'toggle' },
      { key: 'sw4', label: 'DIP-4', type: 'toggle' }
    ],
    svg(comp, simState) {
      const p = comp.props || {};
      const sws = [!!p.sw1, !!p.sw2, !!p.sw3, !!p.sw4];
      const out = [`<rect x="4" y="14" width="42" height="22" rx="2" fill="#dc2626" stroke="#991b1b"/>`];
      sws.forEach((on, i) => {
        const x = 8 + i * 10;
        out.push(`<rect x="${x}" y="17" width="5" height="16" fill="#7f1d1d"/>`);
        out.push(`<rect x="${x}" y="${on ? 17 : 26}" width="5" height="7" fill="${on ? '#4ade80' : '#f8fafc'}"/>`);
      });
      out.push(drawPins(this, comp, simState));
      return out.join('');
    }
  });

  // SPICE reaktif/zener özellik güncellemeleri
  if (DA.CATALOG.inductor) {
    Object.assign(DA.CATALOG.inductor, {
      simKind: 'inductor',
      defaultProps: { inductance: '10mH' },
      propSchema: [{ key: 'inductance', label: 'Endüktans (ör. 10mH, 100mH)', type: 'text' }]
    });
  }
  if (DA.CATALOG.zener_diode) {
    Object.assign(DA.CATALOG.zener_diode, {
      defaultProps: { zenerVoltage: 5.1 },
      propSchema: [{ key: 'zenerVoltage', label: 'Zener Kırılım Gerilimi (V)', type: 'number', min: 2.0, max: 15, step: 0.1 }]
    });
  }

  // 102. MicroSD Kart Modülü (SPI)
  DA.registerComponent({
    type: 'sd_card_module',
    name: 'MicroSD Kart Modülü (SPI)',
    nameEn: 'MicroSD Card Module SPI',
    category: 'sensors',
    simKind: 'sd_card',
    tags: ['sd', 'microsd', 'spi', 'kart', 'hafiza', 'dosya', 'logger'],
    description: 'SPI veriyolu üzerinden SD.h kütüphanesi ile dosya okuma/yazma yapan MicroSD kart modülü (Sanal Dosya Sistemi bağlantılı).',
    width: 70,
    height: 60,
    pins: [
      { id: 'VCC', name: 'VCC (5V)', x: 10, y: 60, role: 'vcc' },
      { id: 'GND', name: 'GND', x: 20, y: 60, role: 'gnd' },
      { id: 'MISO', name: 'MISO', x: 30, y: 60, role: 'signal' },
      { id: 'MOSI', name: 'MOSI', x: 40, y: 60, role: 'signal' },
      { id: 'SCK', name: 'SCK', x: 50, y: 60, role: 'signal' },
      { id: 'CS', name: 'CS (SS)', x: 60, y: 60, role: 'signal' }
    ],
    defaultProps: {},
    propSchema: [],
    svg(comp, simState) {
      return `
        <rect x="2" y="2" width="66" height="52" rx="4" fill="#1e3a8a" stroke="#60a5fa" stroke-width="1.4"/>
        <rect x="14" y="6" width="42" height="28" rx="2" fill="#cbd5e1" stroke="#64748b"/>
        <rect x="20" y="10" width="30" height="18" rx="1.5" fill="#1e293b"/>
        <text x="35" y="21" text-anchor="middle" fill="#f8fafc" font-size="6.5" font-weight="700">microSD</text>
        <text x="35" y="45" text-anchor="middle" fill="#bfdbfe" font-size="7" font-weight="700">SPI SD MODÜL</text>
        ${drawPins(this, comp, simState)}
      `;
    }
  });

  // 103. Fonksiyon / Sinyal Jeneratörü (SPICE AC / Kare / Üçgen)
  DA.registerComponent({
    type: 'signal_generator',
    name: 'Sinyal Jeneratörü (Sinüs/Kare)',
    nameEn: 'Function Signal Generator AC',
    category: 'controls_power',
    simKind: 'signal_generator',
    tags: ['sinyal', 'jenerator', 'ac', 'sinus', 'kare', 'ucgen', 'spice', 'function', 'generator'],
    description: 'SPICE geçici rejim (RC/RL/filtre) simülasyonu için Sinüs, Kare veya Üçgen dalga üreten fonksiyon jeneratörü.',
    width: 80,
    height: 60,
    pins: [
      { id: 'OUT', name: 'OUT (Sinyal)', x: 20, y: 60, role: 'signal' },
      { id: 'GND', name: 'GND (-)', x: 60, y: 60, role: 'gnd' }
    ],
    defaultProps: { waveform: 'square', freqHz: 1.5, ampV: 2.5, offsetV: 2.5 },
    propSchema: [
      { key: 'waveform', label: 'Dalga Şekli', type: 'select', options: [{ value: 'sine', label: 'Sinüs (AC)' }, { value: 'square', label: 'Kare Dalga' }, { value: 'triangle', label: 'Üçgen Dalga' }] },
      { key: 'freqHz', label: 'Frekans (Hz)', type: 'range', min: 0.2, max: 20, step: 0.1 },
      { key: 'ampV', label: 'Genlik (V)', type: 'range', min: 0.5, max: 6, step: 0.5 },
      { key: 'offsetV', label: 'DC Ofset (V)', type: 'range', min: 0, max: 6, step: 0.5 }
    ],
    simControls: [
      { key: 'freqHz', label: 'Jeneratör Hz', min: 0.2, max: 20, step: 0.1, unit: ' Hz' },
      { key: 'ampV', label: 'Genlik', min: 0.5, max: 6, step: 0.5, unit: ' V' }
    ],
    svg(comp, simState) {
      const p = comp.props || {};
      const st = simState && simState.components && simState.components[comp.id];
      const vTxt = st ? st.voltage.toFixed(2) + 'V' : `${p.freqHz || 1.5}Hz`;
      const wf = p.waveform || 'square';
      const path = wf === 'sine'
        ? 'M12,26 Q20,10 28,26 T44,26 T60,26 T68,26'
        : wf === 'triangle'
          ? 'M12,26 L22,12 L34,36 L46,12 L58,36 L68,24'
          : 'M12,34 L12,14 L28,14 L28,34 L44,34 L44,14 L60,14 L60,34 L68,34';
      return `
        <rect x="2" y="2" width="76" height="52" rx="5" fill="#0f172a" stroke="#38bdf8" stroke-width="1.4"/>
        <rect x="8" y="8" width="64" height="32" rx="3" fill="#020617" stroke="#1e293b"/>
        <path d="${path}" fill="none" stroke="#38bdf8" stroke-width="1.8"/>
        <text x="40" y="49" text-anchor="middle" fill="#e2e8f0" font-size="7.5" font-family="monospace">${vTxt}</text>
        ${drawPins(this, comp, simState)}
      `;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
