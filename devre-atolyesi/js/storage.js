/* MCUBench — Kayıt (localStorage), JSON İçe/Dışa Aktarma ve SVG/PNG Dışa Aktarma */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});
  const STORAGE_KEY = 'mcubench_v1_project';
  const LEGACY_STORAGE_KEY = 'devre_atolyesi_v1_project';

  DA.serializeProject = function serializeProject(project) {
    return JSON.stringify({
      version: 1,
      app: 'MCUBench',
      savedAt: new Date().toISOString(),
      name: project.name || 'Yeni Devre',
      exampleId: project.exampleId || null,
      components: project.components || [],
      wires: project.wires || [],
      sketches: project.sketches || {} // boardId -> { tabs: [{name, code}], activeTab: 0 }
    }, null, 2);
  };

  DA.deserializeProject = function deserializeProject(jsonText) {
    const data = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
    if (!data || typeof data !== 'object' || !Array.isArray(data.components) || !Array.isArray(data.wires)) {
      throw new Error('Geçersiz devre dosyası biçimi: components ve wires dizileri gerekli.');
    }
    return {
      name: String(data.name || 'İçe Aktarılan Devre'),
      exampleId: data.exampleId || null,
      components: data.components,
      wires: data.wires,
      sketches: data.sketches || {}
    };
  };

  DA.saveToLocalStorage = function saveToLocalStorage(project) {
    try {
      if (typeof localStorage === 'undefined') return false;
      localStorage.setItem(STORAGE_KEY, DA.serializeProject(project));
      return true;
    } catch (_) {
      return false;
    }
  };

  DA.loadFromLocalStorage = function loadFromLocalStorage() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return null;
      return DA.deserializeProject(raw);
    } catch (_) {
      return null;
    }
  };

  DA.clearLocalStorage = function clearLocalStorage() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    } catch (_) {}
  };

  function triggerDownload(blobOrUrl, filename) {
    const a = document.createElement('a');
    let revoke = false;
    if (typeof blobOrUrl === 'string') {
      a.href = blobOrUrl;
    } else {
      a.href = URL.createObjectURL(blobOrUrl);
      revoke = true;
    }
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (revoke) setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  DA.exportProjectJSON = function exportProjectJSON(project) {
    const json = DA.serializeProject(project);
    const safeName = (project.name || 'devre').toLowerCase().replace(/[^a-z0-9ğüşıöç_-]+/gi, '_');
    triggerDownload(new Blob([json], { type: 'application/json;charset=utf-8' }), safeName + '.devre.json');
  };

  function buildCleanSvgString(svgEl, circuit) {
    // Devre sınırlarını hesapla
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of (circuit.components || [])) {
      const def = DA.CATALOG[c.type];
      if (!def) continue;
      const b = DA.getCompBounds(c, def);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    }
    if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 800; maxY = 500; }
    const pad = 40;
    const vx = Math.floor(minX - pad);
    const vy = Math.floor(minY - pad);
    const vw = Math.ceil(maxX - minX + pad * 2);
    const vh = Math.ceil(maxY - minY + pad * 2);

    const bb = svgEl.querySelector('#da-layer-breadboards')?.innerHTML || '';
    const comps = svgEl.querySelector('#da-layer-components')?.innerHTML || '';
    const wires = svgEl.querySelector('#da-layer-wires')?.innerHTML || '';

    const isDark = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
    const exportBg = isDark ? '#141517' : '#eceff3';

    return {
      width: vw,
      height: vh,
      svgText: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="${vx} ${vy} ${vw} ${vh}">
  <rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${exportBg}"/>
  <g>${bb}</g>
  <g>${comps}</g>
  <g>${wires}</g>
</svg>`
    };
  }

  DA.exportCircuitSVG = function exportCircuitSVG(svgEl, project) {
    const built = buildCleanSvgString(svgEl, project);
    const safeName = (project.name || 'devre').toLowerCase().replace(/[^a-z0-9ğüşıöç_-]+/gi, '_');
    triggerDownload(new Blob([built.svgText], { type: 'image/svg+xml;charset=utf-8' }), safeName + '.svg');
  };

  DA.exportCircuitPNG = function exportCircuitPNG(svgEl, project) {
    const built = buildCleanSvgString(svgEl, project);
    const safeName = (project.name || 'devre').toLowerCase().replace(/[^a-z0-9ğüşıöç_-]+/gi, '_');
    const scale = 2;
    const img = new Image();
    const svgBlob = new Blob([built.svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = function () {
      const canvas = document.createElement('canvas');
      canvas.width = built.width * scale;
      canvas.height = built.height * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) triggerDownload(pngBlob, safeName + '.png');
      }, 'image/png');
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };
})(typeof window !== 'undefined' ? window : globalThis);
