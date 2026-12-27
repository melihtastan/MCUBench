/* Devre Atölyesi — Yardımcı fonksiyonlar, geometri ve direnç renk kodu */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  DA.GRID = 10; // 10px = 2.54mm (100 mil) breadboard aralığı

  DA.WIRE_COLORS = [
    { name: 'Kırmızı', hex: '#ef4444' },
    { name: 'Siyah', hex: '#1e293b' },
    { name: 'Yeşil', hex: '#22c55e' },
    { name: 'Mavi', hex: '#3b82f6' },
    { name: 'Sarı', hex: '#eab308' },
    { name: 'Turuncu', hex: '#f97316' },
    { name: 'Mor', hex: '#a855f7' },
    { name: 'Beyaz', hex: '#e2e8f0' },
    { name: 'Turkuaz', hex: '#06b6d4' },
    { name: 'Kahverengi', hex: '#92400e' },
    { name: 'Pembe', hex: '#ec4899' },
    { name: 'Gri', hex: '#64748b' }
  ];

  let _idSeq = 1;
  DA.uid = function uid(prefix) {
    _idSeq += 1;
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + _idSeq.toString(36);
  };

  DA.snap = function snap(val, grid) {
    const g = grid || DA.GRID;
    return Math.round(val / g) * g;
  };

  DA.clamp = function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  DA.deepClone = function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  };

  DA.escapeHtml = function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // Bileşen döndürme ekseni her zaman 10px ızgarasına oturur
  DA.getPivot = function getPivot(def) {
    return {
      px: Math.round((def.width || 40) / 20) * 10,
      py: Math.round((def.height || 40) / 20) * 10
    };
  };

  DA.rotateLocalPoint = function rotateLocalPoint(x, y, px, py, rotDeg) {
    const r = (((rotDeg || 0) % 360) + 360) % 360;
    const dx = x - px;
    const dy = y - py;
    if (r === 90) return { x: px - dy, y: py + dx };
    if (r === 180) return { x: px - dx, y: py - dy };
    if (r === 270) return { x: px + dy, y: py - dx };
    return { x, y };
  };

  DA.getPinWorldPos = function getPinWorldPos(comp, def, pin) {
    const piv = DA.getPivot(def);
    const local = DA.rotateLocalPoint(pin.x, pin.y, piv.px, piv.py, comp.rotation || 0);
    return {
      x: comp.x + local.x,
      y: comp.y + local.y
    };
  };

  DA.getCompBounds = function getCompBounds(comp, def) {
    const piv = DA.getPivot(def);
    const corners = [
      DA.rotateLocalPoint(0, 0, piv.px, piv.py, comp.rotation || 0),
      DA.rotateLocalPoint(def.width, 0, piv.px, piv.py, comp.rotation || 0),
      DA.rotateLocalPoint(def.width, def.height, piv.px, piv.py, comp.rotation || 0),
      DA.rotateLocalPoint(0, def.height, piv.px, piv.py, comp.rotation || 0)
    ];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of corners) {
      const wx = comp.x + c.x;
      const wy = comp.y + c.y;
      if (wx < minX) minX = wx;
      if (wy < minY) minY = wy;
      if (wx > maxX) maxX = wx;
      if (wy > maxY) maxY = wy;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  };

  // Direnç renk kodu hesaplayıcı (4 bant)
  const RESISTOR_DIGIT_COLORS = [
    '#111827', // 0 Siyah
    '#78350f', // 1 Kahverengi
    '#dc2626', // 2 Kırmızı
    '#ea580c', // 3 Turuncu
    '#eab308', // 4 Sarı
    '#16a34a', // 5 Yeşil
    '#2563eb', // 6 Mavi
    '#7c3aed', // 7 Mor
    '#6b7280', // 8 Gri
    '#f8fafc'  // 9 Beyaz
  ];

  const RESISTOR_DIGIT_NAMES = [
    'Siyah', 'Kahverengi', 'Kırmızı', 'Turuncu', 'Sarı',
    'Yeşil', 'Mavi', 'Mor', 'Gri', 'Beyaz'
  ];

  DA.getResistorBands = function getResistorBands(ohms) {
    const raw = Number(ohms);
    if (Number.isFinite(raw) && raw <= 0) {
      return { colors: ['#111827'], names: ['Siyah (0Ω Köprü)'] };
    }
    const val = Math.max(1, Number.isFinite(raw) ? raw : 220);
    let exp = Math.floor(Math.log10(val)) - 1;
    let sig = Math.round(val / Math.pow(10, exp));
    if (sig >= 100) {
      sig = Math.round(sig / 10);
      exp += 1;
    }
    if (sig < 10) {
      sig = Math.round(val * 10);
      exp = -1;
    }
    const d1 = DA.clamp(Math.floor(sig / 10), 0, 9);
    const d2 = DA.clamp(sig % 10, 0, 9);
    let multColor = '#111827';
    let multName = 'Siyah';
    if (exp === -1) {
      multColor = '#d4af37';
      multName = 'Altın';
    } else if (exp === -2) {
      multColor = '#cbd5e1';
      multName = 'Gümüş';
    } else {
      const mIdx = DA.clamp(exp, 0, 9);
      multColor = RESISTOR_DIGIT_COLORS[mIdx];
      multName = RESISTOR_DIGIT_NAMES[mIdx];
    }
    return {
      colors: [RESISTOR_DIGIT_COLORS[d1], RESISTOR_DIGIT_COLORS[d2], multColor, '#d4af37'],
      names: [RESISTOR_DIGIT_NAMES[d1], RESISTOR_DIGIT_NAMES[d2], multName, 'Altın (±%5)']
    };
  };

  DA.formatOhms = function formatOhms(ohms) {
    const v = Number(ohms) || 0;
    if (v >= 1e6) return (v / 1e6).toFixed(v % 1e6 === 0 ? 0 : 1) + ' MΩ';
    if (v >= 1e3) return (v / 1e3).toFixed(v % 1e3 === 0 ? 0 : 1) + ' kΩ';
    return v + ' Ω';
  };

  DA.formatVolts = function formatVolts(v) {
    if (v == null || Number.isNaN(v)) return '—';
    return Number(v).toFixed(2) + ' V';
  };

  DA.formatAmps = function formatAmps(a) {
    if (a == null || Number.isNaN(a)) return '—';
    const abs = Math.abs(a);
    if (abs < 0.001) return (a * 1e6).toFixed(0) + ' µA';
    if (abs < 1) return (a * 1e3).toFixed(1) + ' mA';
    return a.toFixed(2) + ' A';
  };

  // Türkçe arama normalize (büyük/küçük + Türkçe karakter esnekliği)
  DA.normSearch = function normSearch(s) {
    return String(s || '')
      .toLocaleLowerCase('tr-TR')
      .replace(/ı/g, 'i')
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ş/g, 's')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c');
  };
})(typeof window !== 'undefined' ? window : globalThis);
