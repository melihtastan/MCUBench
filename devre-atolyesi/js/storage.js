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
    const cleanComps = data.components
      .filter(c => c && typeof c === 'object' && typeof c.type === 'string')
      .map(c => ({
        id: String(c.id || DA.uid('c')),
        type: c.type,
        x: Number.isFinite(Number(c.x)) ? Number(c.x) : 100,
        y: Number.isFinite(Number(c.y)) ? Number(c.y) : 100,
        rotation: Number.isFinite(Number(c.rotation)) ? ((Number(c.rotation) % 360) + 360) % 360 : 0,
        props: (c.props && typeof c.props === 'object') ? c.props : {}
      }));
    const cleanWires = data.wires.filter(w => w && w.from && w.to && w.from.compId && w.to.compId);
    return {
      name: String(data.name || 'İçe Aktarılan Devre'),
      exampleId: data.exampleId || null,
      components: cleanComps,
      wires: cleanWires,
      sketches: (data.sketches && typeof data.sketches === 'object') ? data.sketches : {}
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

  function stripUiOverlays(html) {
    // Seçim çerçevelerini, hata rozetlerini ve seçim parlama yollarını temiz SVG çıktısından ayıkla
    return String(html || '')
      .replace(/<rect[^>]*stroke-dasharray="4,2"[^>]*\/>/g, '')
      .replace(/<g class="erc-badge"[\s\S]*?<\/g>/g, '');
  }

  function buildCleanSvgString(svgEl, circuit) {
    // Devre sınırlarını (bileşenler + kablo ara noktaları dahil) hesapla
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
    for (const w of (circuit.wires || [])) {
      for (const pt of (w.points || [])) {
        if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
          minX = Math.min(minX, pt.x);
          minY = Math.min(minY, pt.y);
          maxX = Math.max(maxX, pt.x);
          maxY = Math.max(maxY, pt.y);
        }
      }
    }
    if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 800; maxY = 500; }
    const pad = 44;
    const vx = Math.floor(minX - pad);
    const vy = Math.floor(minY - pad);
    const vw = Math.ceil(maxX - minX + pad * 2);
    const vh = Math.ceil(maxY - minY + pad * 2);

    const bb = stripUiOverlays(svgEl.querySelector('#da-layer-breadboards')?.innerHTML || '');
    const comps = stripUiOverlays(svgEl.querySelector('#da-layer-components')?.innerHTML || '');
    const wires = stripUiOverlays(svgEl.querySelector('#da-layer-wires')?.innerHTML || '');

    const isDark = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
    const exportBg = isDark ? '#141517' : '#eceff3';
    const extLblFill = isDark ? '#e5e7eb' : '#1e293b';

    return {
      width: vw,
      height: vh,
      svgText: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="${vx} ${vy} ${vw} ${vh}">
  <style>.comp-ext-label{fill:${extLblFill};font-weight:600;}</style>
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

  // ==================== KİŞİYE ÖZEL ÇOKLU PROJE DEPOSU (localStorage) ====================
  const PROJECTS_STORE_KEY = 'mcubench_v2_projects';

  function getStoreBackend() {
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function sanitizeProjectRecord(rec) {
    const now = new Date().toISOString();
    const base = DA.deserializeProject({
      name: rec && rec.name ? rec.name : 'Yeni Devre',
      exampleId: (rec && rec.exampleId) || null,
      components: Array.isArray(rec && rec.components) ? rec.components : [],
      wires: Array.isArray(rec && rec.wires) ? rec.wires : [],
      sketches: (rec && rec.sketches && typeof rec.sketches === 'object') ? rec.sketches : {}
    });
    return {
      id: (rec && rec.id) ? String(rec.id) : DA.uid('proj'),
      name: base.name,
      exampleId: base.exampleId,
      components: base.components,
      wires: base.wires,
      sketches: base.sketches,
      createdAt: (rec && rec.createdAt) || now,
      updatedAt: (rec && rec.updatedAt) || now
    };
  }

  DA.ProjectStore = {
    STORAGE_KEY: PROJECTS_STORE_KEY,

    loadStore() {
      const ls = getStoreBackend();
      if (!ls) return { activeId: null, projects: [] };
      try {
        const raw = ls.getItem(PROJECTS_STORE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.projects)) {
            const projects = parsed.projects.map(p => {
              try { return sanitizeProjectRecord(p); } catch (_) { return null; }
            }).filter(Boolean);
            return {
              activeId: parsed.activeId || (projects[0] ? projects[0].id : null),
              projects
            };
          }
        }
      } catch (_) {}

      // Eski tekil v1 projesi varsa otomatik olarak ilk kişisel projeye taşı
      const legacy = DA.loadFromLocalStorage();
      if (legacy) {
        const migrated = sanitizeProjectRecord({
          id: DA.uid('proj'),
          name: legacy.name || 'Kayıtlı Devrem',
          exampleId: legacy.exampleId || null,
          components: legacy.components,
          wires: legacy.wires,
          sketches: legacy.sketches
        });
        const store = { activeId: migrated.id, projects: [migrated] };
        this.saveStore(store);
        return store;
      }
      return { activeId: null, projects: [] };
    },

    saveStore(store) {
      const ls = getStoreBackend();
      if (!ls) return false;
      try {
        ls.setItem(PROJECTS_STORE_KEY, JSON.stringify({
          version: 2,
          activeId: store.activeId || null,
          projects: store.projects || []
        }));
        return true;
      } catch (_) {
        return false;
      }
    },

    listProjects() {
      const store = this.loadStore();
      return store.projects.slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    },

    getProject(id) {
      const store = this.loadStore();
      return store.projects.find(p => p.id === id) || null;
    },

    getActiveId() {
      return this.loadStore().activeId || null;
    },

    setActiveId(id) {
      const store = this.loadStore();
      store.activeId = id || null;
      this.saveStore(store);
    },

    createProject(data) {
      const store = this.loadStore();
      const rec = sanitizeProjectRecord(Object.assign({}, data, {
        id: DA.uid('proj'),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }));
      store.projects.unshift(rec);
      store.activeId = rec.id;
      this.saveStore(store);
      return rec;
    },

    saveProject(proj) {
      if (!proj || !proj.id) return null;
      const store = this.loadStore();
      const idx = store.projects.findIndex(p => p.id === proj.id);
      const existing = idx >= 0 ? store.projects[idx] : null;
      const rec = sanitizeProjectRecord({
        id: proj.id,
        name: proj.name || (existing && existing.name) || 'Yeni Devre',
        exampleId: proj.exampleId !== undefined ? proj.exampleId : (existing ? existing.exampleId : null),
        components: proj.components || [],
        wires: proj.wires || [],
        sketches: proj.sketches || {},
        createdAt: existing ? existing.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      if (idx >= 0) store.projects[idx] = rec;
      else store.projects.unshift(rec);
      store.activeId = rec.id;
      this.saveStore(store);
      return rec;
    },

    renameProject(id, newName) {
      const clean = String(newName || '').trim();
      if (!clean) return null;
      const store = this.loadStore();
      const p = store.projects.find(x => x.id === id);
      if (!p) return null;
      p.name = clean;
      p.updatedAt = new Date().toISOString();
      this.saveStore(store);
      return p;
    },

    duplicateProject(id) {
      const store = this.loadStore();
      const src = store.projects.find(x => x.id === id);
      if (!src) return null;
      const copy = sanitizeProjectRecord({
        id: DA.uid('proj'),
        name: `${src.name} (Kopya)`,
        exampleId: src.exampleId || null,
        components: DA.deepClone(src.components),
        wires: DA.deepClone(src.wires),
        sketches: DA.deepClone(src.sketches),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      store.projects.unshift(copy);
      this.saveStore(store);
      return copy;
    },

    deleteProject(id) {
      const store = this.loadStore();
      const before = store.projects.length;
      store.projects = store.projects.filter(x => x.id !== id);
      if (store.activeId === id) {
        store.activeId = store.projects[0] ? store.projects[0].id : null;
      }
      this.saveStore(store);
      return store.projects.length < before;
    }
  };

  // Ana ekrandaki proje kartları için gerçek devreden canlı minyatür SVG önizleme üret
  DA.renderProjectThumbnailSVG = function renderProjectThumbnailSVG(project) {
    const comps = (project && project.components) || [];
    const wires = (project && project.wires) || [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of comps) {
      const def = DA.CATALOG && DA.CATALOG[c.type];
      if (!def) continue;
      const b = DA.getCompBounds(c, def);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    }
    if (!Number.isFinite(minX)) {
      return '<svg viewBox="0 0 260 120" class="proj-thumb-svg"><text x="130" y="64" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.45">Boş Devre</text></svg>';
    }
    const pad = 28;
    const vx = Math.floor(minX - pad);
    const vy = Math.floor(minY - pad);
    const vw = Math.max(120, Math.ceil(maxX - minX + pad * 2));
    const vh = Math.max(80, Math.ceil(maxY - minY + pad * 2));

    const bbParts = [];
    const compParts = [];
    for (const c of comps) {
      const def = DA.CATALOG && DA.CATALOG[c.type];
      if (!def || typeof def.svg !== 'function') continue;
      const piv = DA.getPivot(def);
      const tf = `translate(${c.x} ${c.y}) rotate(${c.rotation || 0} ${piv.px} ${piv.py})`;
      const inner = `<g transform="${tf}">${def.svg(c, null)}</g>`;
      if (def.isBreadboard) bbParts.push(inner);
      else compParts.push(inner);
    }
    const wireParts = [];
    for (const w of wires) {
      const c1 = comps.find(x => x.id === w.from.compId);
      const c2 = comps.find(x => x.id === w.to.compId);
      const d1 = c1 && DA.CATALOG[c1.type];
      const d2 = c2 && DA.CATALOG[c2.type];
      if (!c1 || !c2 || !d1 || !d2) continue;
      const pin1 = d1.pins.find(p => p.id === w.from.pinId);
      const pin2 = d2.pins.find(p => p.id === w.to.pinId);
      if (!pin1 || !pin2) continue;
      const p1 = DA.getPinWorldPos(c1, d1, pin1);
      const p2 = DA.getPinWorldPos(c2, d2, pin2);
      const midX = (p1.x + p2.x) / 2;
      const d = `M ${p1.x} ${p1.y} L ${midX} ${p1.y} L ${midX} ${p2.y} L ${p2.x} ${p2.y}`;
      wireParts.push(`<path d="${d}" fill="none" stroke="${w.color || '#ef4444'}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" preserveAspectRatio="xMidYMid meet" class="proj-thumb-svg"><g>${bbParts.join('')}</g><g>${compParts.join('')}</g><g>${wireParts.join('')}</g></svg>`;
  };
})(typeof window !== 'undefined' ? window : globalThis);
