/* Devre Atölyesi — Breadboard (830, 400, 170 delikli) geometri ve iç bağlantı motoru */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  function buildBreadboardLayout(cols, hasRails, railGroups) {
    const pins = [];
    const strips = {}; // stripId -> [pinId, ...]

    function addHole(id, name, x, y, stripId, railType) {
      pins.push({
        id,
        name,
        x,
        y,
        role: 'bb_hole',
        stripId,
        railType: railType || null
      });
      if (!strips[stripId]) strips[stripId] = [];
      strips[stripId].push(id);
    }

    const rowOffset = hasRails ? 50 : 20;
    const topRows = ['a', 'b', 'c', 'd', 'e'];
    const botRows = ['f', 'g', 'h', 'i', 'j'];

    if (hasRails) {
      const startX = cols >= 60 ? 40 : 30;
      const rails = [
        { prefix: 'TN', label: 'Üst -', y: 20, strip: 'rail_top_neg', type: 'neg' },
        { prefix: 'TP', label: 'Üst +', y: 30, strip: 'rail_top_pos', type: 'pos' },
        { prefix: 'BP', label: 'Alt +', y: 180, strip: 'rail_bot_pos', type: 'pos' },
        { prefix: 'BN', label: 'Alt -', y: 190, strip: 'rail_bot_neg', type: 'neg' }
      ];
      for (const r of rails) {
        let idx = 1;
        for (let g = 0; g < railGroups; g++) {
          for (let i = 0; i < 5; i++) {
            const hx = startX + g * 60 + i * 10;
            addHole(`${r.prefix}${idx}`, `${r.label} (${idx})`, hx, r.y, r.strip, r.type);
            idx++;
          }
        }
      }
    }

    for (let c = 1; c <= cols; c++) {
      const hx = 20 + (c - 1) * 10;
      for (let r = 0; r < 5; r++) {
        const rowName = topRows[r];
        addHole(`${rowName}${c}`, `${rowName.toUpperCase()}${c}`, hx, rowOffset + r * 10, `col_top_${c}`, null);
      }
      for (let r = 0; r < 5; r++) {
        const rowName = botRows[r];
        addHole(`${rowName}${c}`, `${rowName.toUpperCase()}${c}`, hx, rowOffset + 70 + r * 10, `col_bot_${c}`, null);
      }
    }

    return {
      cols,
      hasRails,
      railGroups,
      rowOffset,
      width: cols * 10 + 30,
      height: hasRails ? 220 : 160,
      pins,
      strips
    };
  }

  DA.BREADBOARD_LAYOUTS = {
    breadboard_830: buildBreadboardLayout(63, true, 10),
    breadboard_400: buildBreadboardLayout(30, true, 5),
    breadboard_170: buildBreadboardLayout(17, false, 0)
  };

  DA.renderBreadboardSVG = function renderBreadboardSVG(layout, comp, simState) {
    const w = layout.width;
    const h = layout.height;
    const ro = layout.rowOffset;
    const parts = [];

    // Gövde
    parts.push(`<rect x="0" y="0" width="${w}" height="${h}" rx="6" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1.5"/>`);
    parts.push(`<rect x="4" y="4" width="${w - 8}" height="${h - 8}" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.8"/>`);

    // Güç rayı çizgileri
    if (layout.hasRails) {
      const x1 = layout.cols >= 60 ? 34 : 24;
      const x2 = x1 + layout.railGroups * 60 - 8;
      parts.push(`<line x1="${x1}" y1="14" x2="${x2}" y2="14" stroke="#2563eb" stroke-width="1.5"/>`);
      parts.push(`<line x1="${x1}" y1="36" x2="${x2}" y2="36" stroke="#dc2626" stroke-width="1.5"/>`);
      parts.push(`<line x1="${x1}" y1="174" x2="${x2}" y2="174" stroke="#dc2626" stroke-width="1.5"/>`);
      parts.push(`<line x1="${x1}" y1="196" x2="${x2}" y2="196" stroke="#2563eb" stroke-width="1.5"/>`);
      parts.push(`<text x="14" y="23" font-size="9" font-weight="700" fill="#2563eb" font-family="monospace">-</text>`);
      parts.push(`<text x="13" y="33" font-size="9" font-weight="700" fill="#dc2626" font-family="monospace">+</text>`);
      parts.push(`<text x="13" y="183" font-size="9" font-weight="700" fill="#dc2626" font-family="monospace">+</text>`);
      parts.push(`<text x="14" y="193" font-size="9" font-weight="700" fill="#2563eb" font-family="monospace">-</text>`);
    }

    // Orta oluk (DIP ayırıcı)
    parts.push(`<rect x="10" y="${ro + 48}" width="${w - 20}" height="14" rx="2" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="0.8"/>`);

    // Satır harfleri
    const topRows = ['a', 'b', 'c', 'd', 'e'];
    const botRows = ['f', 'g', 'h', 'i', 'j'];
    for (let r = 0; r < 5; r++) {
      parts.push(`<text x="8" y="${ro + r * 10 + 3}" font-size="6.5" fill="#64748b" font-family="monospace">${topRows[r]}</text>`);
      parts.push(`<text x="${w - 13}" y="${ro + r * 10 + 3}" font-size="6.5" fill="#64748b" font-family="monospace">${topRows[r]}</text>`);
      parts.push(`<text x="8" y="${ro + 70 + r * 10 + 3}" font-size="6.5" fill="#64748b" font-family="monospace">${botRows[r]}</text>`);
      parts.push(`<text x="${w - 13}" y="${ro + 70 + r * 10 + 3}" font-size="6.5" fill="#64748b" font-family="monospace">${botRows[r]}</text>`);
    }

    // Sütun numaraları (1, 5, 10, 15, ...)
    for (let c = 1; c <= layout.cols; c++) {
      if (c === 1 || c % 5 === 0) {
        const hx = 20 + (c - 1) * 10;
        parts.push(`<text x="${hx}" y="${ro - 5}" text-anchor="middle" font-size="6" fill="#64748b" font-family="monospace">${c}</text>`);
        parts.push(`<text x="${hx}" y="${ro + 119}" text-anchor="middle" font-size="6" fill="#64748b" font-family="monospace">${c}</text>`);
      }
    }

    // Aktif vurgulanan şerit veya oturmuş pinler
    const hlStrips = (simState && simState.highlightedStrips && simState.highlightedStrips[comp.id]) || null;
    const seatedHoles = (simState && simState.seatedHoles && simState.seatedHoles[comp.id]) || null;

    if (hlStrips) {
      for (const stripId of hlStrips) {
        const pinIds = layout.strips[stripId];
        if (!pinIds || !pinIds.length) continue;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const pid of pinIds) {
          const p = layout.pins.find(h => h.id === pid);
          if (!p) continue;
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
        parts.push(`<rect x="${minX - 4}" y="${minY - 4}" width="${maxX - minX + 8}" height="${maxY - minY + 8}" rx="3" fill="rgba(56,189,248,0.32)" stroke="#0284c7" stroke-width="1"/>`);
      }
    }

    // Delikler
    for (const p of layout.pins) {
      const isSeated = seatedHoles && seatedHoles.has(p.id);
      const fill = isSeated ? '#22c55e' : '#334155';
      parts.push(`<rect class="bb-hole" data-comp-id="${comp.id}" data-pin-id="${p.id}" x="${p.x - 2.3}" y="${p.y - 2.3}" width="4.6" height="4.6" rx="0.8" fill="${fill}"/>`);
    }

    return parts.join('');
  };

  // Bir breadboard bileşeninin dünya koordinatındaki deliklerini haritala (hızlı eşleşme)
  DA.buildBreadboardHoleIndex = function buildBreadboardHoleIndex(components, catalog) {
    const holeMap = new Map(); // "x,y" -> { compId, pinId, stripId }
    const bbComps = [];
    for (const c of components) {
      const def = catalog[c.type];
      if (!def || !def.isBreadboard) continue;
      bbComps.push(c);
      for (const pin of def.pins) {
        const wp = DA.getPinWorldPos(c, def, pin);
        const key = `${Math.round(wp.x)},${Math.round(wp.y)}`;
        holeMap.set(key, { compId: c.id, pinId: pin.id, stripId: pin.stripId, x: wp.x, y: wp.y });
      }
    }
    return { holeMap, bbComps };
  };
})(typeof window !== 'undefined' ? window : globalThis);
