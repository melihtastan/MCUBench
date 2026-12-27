/* Devre Atölyesi — Ana Uygulama Denetleyicisi */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  class DevreAtolyesiApp {
    constructor() {
      this.currentProjectId = null;
      this.projectName = 'Yeni Devre';
      this.currentExampleId = null;
      this.circuit = { components: [], wires: [] };
      this.sketches = {}; // boardId -> { activeTab, tabs: [{name, code}] }

      this.undoStack = [];
      this.redoStack = [];
      this.clipboard = null;

      this.simulator = new DA.CircuitSimulator();
      this.vms = new Map(); // boardId -> McuVM
      this.codeRunning = false;
      this._rafId = null;
      this._lastFrameTime = 0;
      this._autoSaveTimer = null;
      this._uiRefreshTick = 0;

      this.activeCategory = 'all';
      this.searchQuery = '';
      this.activeRightTab = 'inspector';
      this.codeDrawerOpen = true;

      this.homeVisible = true;
      this.homeSearchQuery = '';
      this.homeTplFilter = 'all';
      this._pendingDeleteId = null;
      this._renameTargetId = null;
    }

    init() {
      const svgEl = document.getElementById('circuit-canvas');
      this.canvas = new DA.CircuitCanvas(svgEl, this);
      this.editor = new DA.CodeEditorPanel(this);

      this._buildLibraryUI();
      this._buildToolbarUI();
      this._buildWireColorPicker();
      this._buildExamplesMenu();
      this._buildHomeUI();
      this._bindShortcuts();

      // Kişiye özel çoklu proje deposunu yükle (yoksa başlangıç projesi oluştur)
      const store = DA.ProjectStore ? DA.ProjectStore.loadStore() : { activeId: null, projects: [] };
      let activeProj = store.projects.find(p => p.id === store.activeId) || store.projects[0] || null;
      if (!activeProj && DA.EXAMPLES && DA.EXAMPLES.length > 0 && DA.ProjectStore) {
        const ex = DA.EXAMPLES[0];
        activeProj = DA.ProjectStore.createProject({
          name: 'İlk Arduino Uno Devrem',
          exampleId: ex.id,
          components: DA.deepClone(ex.components),
          wires: DA.deepClone(ex.wires),
          sketches: DA.deepClone(ex.sketches)
        });
      }
      if (activeProj) {
        this.currentProjectId = activeProj.id;
        this.loadProjectData(activeProj, false);
      } else {
        this.recomputeNetlist();
        this.renderAll();
      }
      this.showHomeScreen();
    }

    setStatus(msg) {
      const el = document.getElementById('status-text');
      if (el) el.textContent = msg;
    }

    // ==================== KÜTÜPHANE PANELİ ====================
    _buildLibraryUI() {
      const catEl = document.getElementById('lib-categories');
      const searchEl = document.getElementById('lib-search');
      const countEl = document.getElementById('lib-total-count');

      const totalCount = Object.keys(DA.CATALOG).length;
      if (countEl) countEl.textContent = totalCount + ' parça';

      if (catEl) {
        catEl.innerHTML = '';
        const sel = document.createElement('select');
        sel.className = 'cat-select';
        sel.setAttribute('aria-label', 'Kategori filtresi');
        for (const cat of DA.CATEGORIES) {
          const opt = document.createElement('option');
          opt.value = cat.id;
          opt.textContent = cat.label;
          if (cat.id === this.activeCategory) opt.selected = true;
          sel.appendChild(opt);
        }
        sel.addEventListener('change', () => {
          this.activeCategory = sel.value;
          this._renderLibraryList();
        });
        catEl.appendChild(sel);
      }

      if (searchEl) {
        searchEl.addEventListener('input', () => {
          this.searchQuery = searchEl.value.trim();
          this._renderLibraryList();
        });
      }

      this._renderLibraryList();
    }

    _renderLibraryList() {
      const listEl = document.getElementById('lib-list');
      if (!listEl) return;
      const q = DA.normSearch(this.searchQuery);
      const items = Object.values(DA.CATALOG).filter(def => {
        if (this.activeCategory !== 'all' && def.category !== this.activeCategory) return false;
        if (!q) return true;
        const hay = DA.normSearch(def.name + ' ' + (def.nameEn || '') + ' ' + def.type + ' ' + (def.tags || []).join(' ') + ' ' + (def.description || ''));
        return hay.includes(q);
      });

      listEl.innerHTML = '';
      if (!items.length) {
        listEl.innerHTML = '<div class="empty-hint">Aramayla eşleşen malzeme bulunamadı.</div>';
        return;
      }

      for (const def of items) {
        const card = document.createElement('div');
        card.className = 'lib-item';
        card.draggable = true;
        card.title = `${def.name} — Eklemek için tıklayın veya tuvale sürükleyin`;
        const previewW = Math.max(40, def.width);
        const previewH = Math.max(30, def.height);
        const dummyComp = { id: 'prev', type: def.type, x: 0, y: 0, rotation: 0, props: DA.deepClone(def.defaultProps || {}) };
        card.innerHTML = `
          <div class="lib-thumb">
            <svg viewBox="-6 -6 ${previewW + 12} ${previewH + 12}" preserveAspectRatio="xMidYMid meet">
              ${def.svg(dummyComp, null)}
            </svg>
          </div>
          <div class="lib-info">
            <div class="lib-name">${DA.escapeHtml(def.name)}</div>
            <div class="lib-sub">${DA.escapeHtml(def.nameEn || def.type)} • ${def.pins.length} pin</div>
          </div>
        `;
        card.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/da-component', def.type);
          e.dataTransfer.effectAllowed = 'copy';
        });
        card.addEventListener('click', () => {
          const rect = this.canvas.svg.getBoundingClientRect();
          const center = this.canvas.clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
          const jitter = ((this.circuit.components.length % 5) - 2) * 20;
          this.addComponent(def.type, DA.snap(center.x - def.width / 2 + jitter), DA.snap(center.y - def.height / 2 + jitter));
        });
        listEl.appendChild(card);
      }
    }

    // ==================== ÜST ARAÇ ÇUBUĞU & ÖRNEKLER ====================
    _buildToolbarUI() {
      document.getElementById('btn-home')?.addEventListener('click', () => this.showHomeScreen());
      document.getElementById('btn-home-brand')?.addEventListener('click', () => this.showHomeScreen());
      document.getElementById('project-title')?.addEventListener('click', () => {
        if (this.currentProjectId) this.openRenameModal(this.currentProjectId);
      });
      document.getElementById('btn-new')?.addEventListener('click', () => this.newProject());
      document.getElementById('btn-undo')?.addEventListener('click', () => this.undo());
      document.getElementById('btn-redo')?.addEventListener('click', () => this.redo());
      document.getElementById('btn-rotate')?.addEventListener('click', () => this.rotateSelected());
      document.getElementById('btn-duplicate')?.addEventListener('click', () => this.duplicateSelected());
      document.getElementById('btn-delete')?.addEventListener('click', () => this.deleteSelected());
      document.getElementById('btn-zoom-in')?.addEventListener('click', () => this.canvas.zoomBy(1.2));
      document.getElementById('btn-zoom-out')?.addEventListener('click', () => this.canvas.zoomBy(1 / 1.2));
      document.getElementById('btn-zoom-fit')?.addEventListener('click', () => this.canvas.fitToCircuit(this.circuit));

      document.getElementById('btn-wire-style')?.addEventListener('click', (e) => {
        this.canvas.wireStyle = this.canvas.wireStyle === 'orthogonal' ? 'curved' : 'orthogonal';
        e.currentTarget.textContent = this.canvas.wireStyle === 'orthogonal' ? 'Köşeli' : 'Eğri';
      });

      document.getElementById('btn-sim-toggle')?.addEventListener('click', () => {
        if (this.simulator.running) this.stopSimulation();
        else this.startSimulation(true);
      });

      // Tema değiştirici (Açık Mühendislik Tezgahı / Nötr Karbon Koyu) — hem çalışma alanı hem ana ekran
      const themeBtns = [
        document.getElementById('btn-theme-toggle'),
        document.getElementById('home-theme-toggle')
      ].filter(Boolean);
      const applyTheme = (mode) => {
        const next = mode === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        try { localStorage.setItem('mcubench_theme', next); } catch (_) {}
        const iconHtml = next === 'dark'
          ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/></svg>'
          : '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 9.8A5.6 5.6 0 0 1 6.2 2.5a5.8 5.8 0 1 0 7.3 7.3z"/></svg>';
        for (const b of themeBtns) b.innerHTML = iconHtml;
      };
      try {
        const savedTheme = localStorage.getItem('mcubench_theme') || localStorage.getItem('devre_atolyesi_theme');
        if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);
      } catch (_) {}
      for (const b of themeBtns) {
        b.addEventListener('click', () => {
          const cur = document.documentElement.getAttribute('data-theme') || 'light';
          applyTheme(cur === 'light' ? 'dark' : 'light');
        });
      }

      document.getElementById('btn-audio-toggle')?.addEventListener('click', (e) => {
        this.simulator.audioEnabled = !this.simulator.audioEnabled;
        if (this.simulator.audioEnabled) this.simulator.unlockAudio();
        else this.simulator._stopAudio();
        e.currentTarget.classList.toggle('active', this.simulator.audioEnabled);
        e.currentTarget.innerHTML = this.simulator.audioEnabled
          ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2h2.8L8.8 3.5v9l-3.5-2.7H2.5z"/><path d="M11.3 5.5a3.6 3.6 0 0 1 0 5M13 3.8a6 6 0 0 1 0 8.4"/></svg>'
          : '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2h2.8L8.8 3.5v9l-3.5-2.7H2.5z"/><path d="M11.2 6l2.6 4m0-4l-2.6 4"/></svg>';
      });

      document.getElementById('btn-code-toggle')?.addEventListener('click', (e) => {
        this.codeDrawerOpen = !this.codeDrawerOpen;
        e.currentTarget.classList.toggle('active', this.codeDrawerOpen);
        document.getElementById('code-drawer')?.classList.toggle('collapsed', !this.codeDrawerOpen);
        document.getElementById('code-resizer')?.classList.toggle('collapsed', !this.codeDrawerOpen);
      });

      // Sağ kod panelini sürükleyerek genişlet/daralt
      const resizer = document.getElementById('code-resizer');
      const drawer = document.getElementById('code-drawer');
      if (resizer && drawer) {
        let dragging = false;
        let startX = 0;
        let startW = 415;
        resizer.addEventListener('mousedown', (e) => {
          dragging = true;
          startX = e.clientX;
          startW = drawer.getBoundingClientRect().width;
          resizer.classList.add('dragging');
          e.preventDefault();
        });
        window.addEventListener('mousemove', (e) => {
          if (!dragging) return;
          const nextW = DA.clamp(Math.round(startW + (startX - e.clientX)), 280, 680);
          drawer.style.width = nextW + 'px';
        });
        window.addEventListener('mouseup', () => {
          if (!dragging) return;
          dragging = false;
          resizer.classList.remove('dragging');
        });
      }

      document.getElementById('btn-export-json')?.addEventListener('click', () => DA.exportProjectJSON(this.getProjectSnapshot()));
      document.getElementById('btn-export-svg')?.addEventListener('click', () => DA.exportCircuitSVG(this.canvas.svg, this.getProjectSnapshot()));
      document.getElementById('btn-export-png')?.addEventListener('click', () => DA.exportCircuitPNG(this.canvas.svg, this.getProjectSnapshot()));

      const importInput = document.getElementById('file-import-json');
      document.getElementById('btn-import-json')?.addEventListener('click', () => importInput && importInput.click());
      importInput?.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const proj = DA.deserializeProject(reader.result);
            if (DA.ProjectStore) {
              const created = DA.ProjectStore.createProject(proj);
              this.currentProjectId = created.id;
              this.loadProjectData(created, false);
              this.hideHomeScreen();
            } else {
              this.loadProjectData(proj, true);
            }
            this.setStatus(`"${proj.name}" yeni proje olarak içe aktarıldı.`);
          } catch (err) {
            alert('JSON yükleme hatası: ' + err.message);
          }
        };
        reader.readAsText(file);
        importInput.value = '';
      });

      // Sağ panel sekmeleri
      document.querySelectorAll('.right-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.activeRightTab = btn.getAttribute('data-tab');
          document.querySelectorAll('.right-tab-btn').forEach(b => b.classList.toggle('active', b === btn));
          document.querySelectorAll('.right-tab-pane').forEach(p => {
            p.classList.toggle('active', p.id === 'pane-' + this.activeRightTab);
          });
          this.renderRightPanel();
        });
      });
    }

    _buildWireColorPicker() {
      const wrap = document.getElementById('wire-colors');
      if (!wrap) return;
      wrap.innerHTML = '';
      for (const c of DA.WIRE_COLORS.slice(0, 6)) {
        const b = document.createElement('button');
        b.className = 'color-swatch' + (c.hex === this.canvas.wireColor ? ' active' : '');
        b.style.background = c.hex;
        b.title = 'Kablo rengi: ' + c.name;
        b.addEventListener('click', () => {
          this.canvas.wireColor = c.hex;
          wrap.querySelectorAll('.color-swatch').forEach(x => x.classList.remove('active'));
          b.classList.add('active');
          if (this.canvas.selectedWireId) {
            const w = this.circuit.wires.find(x => x.id === this.canvas.selectedWireId);
            if (w) {
              w.color = c.hex;
              this.pushUndo('Kablo rengi değiştirildi');
              this.canvas.render();
              this.saveAuto();
            }
          }
        });
        wrap.appendChild(b);
      }
    }

    _buildExamplesMenu() {
      const sel = document.getElementById('example-select');
      if (!sel) return;
      const list = DA.EXAMPLES || [];
      sel.innerHTML = `<option value="">— Hazır Örnek Seç (${list.length}) —</option>`;
      for (const ex of list) {
        const opt = document.createElement('option');
        opt.value = ex.id;
        opt.textContent = ex.name;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => {
        if (!sel.value) return;
        if (DA.ProjectStore) this.createProjectFromExample(sel.value);
        else this.loadExample(sel.value);
      });
    }

    _bindShortcuts() {
      window.addEventListener('keydown', (e) => {
        if (this.homeVisible) return;
        const tag = (e.target && e.target.tagName) || '';
        const isTyping = tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT';

        if (e.code === 'Space' && !isTyping) {
          e.preventDefault();
          this.canvas.spaceDown = true;
          this.canvas.svg.style.cursor = 'grab';
        }
        if (isTyping) return;

        if (e.key === 'Escape') {
          if (this.canvas.mode === 'wire') this.canvas.cancelWire();
          else {
            this.canvas.selectedCompIds.clear();
            this.canvas.selectedWireId = null;
            this.canvas.highlightedNetId = null;
            this.onSelectionChange();
            this.canvas.render();
          }
        } else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.rotateSelected();
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          this.deleteSelected();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
          e.preventDefault();
          this.undo();
        } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
          e.preventDefault();
          this.redo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
          e.preventDefault();
          this.copySelected();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
          e.preventDefault();
          this.pasteClipboard();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
          e.preventDefault();
          this.duplicateSelected();
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') {
          this.canvas.spaceDown = false;
          if (this.canvas.mode !== 'pan') this.canvas.svg.style.cursor = 'default';
        }
      });

      window.addEventListener('blur', () => {
        this.canvas.spaceDown = false;
        if (this.canvas.mode === 'pan') this.canvas.mode = 'idle';
        if (this.canvas.svg) this.canvas.svg.style.cursor = 'default';
      });
    }

    // ==================== DEVRE & PROJE İŞLEMLERİ ====================
    getProjectSnapshot() {
      return {
        name: this.projectName,
        exampleId: this.currentExampleId,
        components: DA.deepClone(this.circuit.components),
        wires: DA.deepClone(this.circuit.wires),
        sketches: DA.deepClone(this.sketches)
      };
    }

    pushUndo() {
      this.undoStack.push(this.getProjectSnapshot());
      if (this.undoStack.length > 50) this.undoStack.shift();
      this.redoStack = [];
    }

    undo() {
      if (this.undoStack.length <= 1) return;
      const current = this.undoStack.pop();
      this.redoStack.push(current);
      const prev = this.undoStack[this.undoStack.length - 1];
      this._applySnapshot(prev);
      this.setStatus('Geri alındı.');
    }

    redo() {
      if (!this.redoStack.length) return;
      const next = this.redoStack.pop();
      this.undoStack.push(next);
      this._applySnapshot(next);
      this.setStatus('Yinelendi.');
    }

    _applySnapshot(snap) {
      this.stopSimulation();
      this.projectName = snap.name;
      this.currentExampleId = snap.exampleId;
      this.circuit = { components: DA.deepClone(snap.components), wires: DA.deepClone(snap.wires) };
      // Mevcut kartlardaki son kod düzenlemelerini koru; yalnızca geri gelen silinmiş kartların kodunu anlık görüntüden al
      const mergedSketches = DA.deepClone(snap.sketches || {});
      for (const c of this.circuit.components) {
        if (this.sketches && this.sketches[c.id]) {
          mergedSketches[c.id] = this.sketches[c.id];
        }
      }
      this.sketches = mergedSketches;
      const titleEl = document.getElementById('project-title');
      if (titleEl) titleEl.textContent = this.projectName;
      const exSel = document.getElementById('example-select');
      if (exSel) exSel.value = this.currentExampleId || '';
      this.canvas.selectedCompIds.clear();
      this.canvas.selectedWireId = null;
      this.recomputeNetlist();
      this.editor.syncWithCircuit();
      this.renderAll();
      this.saveAuto();
    }

    loadProjectData(proj, saveNow) {
      this.stopSimulation();
      this.projectName = proj.name || 'Devre';
      this.currentExampleId = proj.exampleId || null;
      this.circuit = {
        components: DA.deepClone(proj.components || []),
        wires: DA.deepClone(proj.wires || [])
      };
      this.sketches = DA.deepClone(proj.sketches || {});
      this.canvas.selectedCompIds.clear();
      this.canvas.selectedWireId = null;
      this.canvas.highlightedNetId = null;
      this.undoStack = [this.getProjectSnapshot()];
      this.redoStack = [];
      const titleEl = document.getElementById('project-title');
      if (titleEl) titleEl.textContent = this.projectName;
      this.recomputeNetlist();
      if (DA.virtualNet) DA.virtualNet.reset();
      if (DA.virtualBLE) DA.virtualBLE.reset();
      this._vlabUrl = 'http://192.168.4.1/';
      this.editor.clearSerial();
      this.editor.clearConsole();
      this.editor.syncWithCircuit();
      this.canvas.fitToCircuit(this.circuit);
      this.renderAll();
      if (saveNow) this.saveAuto();
    }

    loadExample(exampleId) {
      const ex = (DA.EXAMPLES || []).find(e => e.id === exampleId);
      if (!ex) return;
      const sel = document.getElementById('example-select');
      if (sel) sel.value = ex.id;
      this.loadProjectData({
        name: ex.name,
        exampleId: ex.id,
        components: ex.components,
        wires: ex.wires,
        sketches: ex.sketches
      }, true);
      this.setStatus(`Örnek yüklendi: ${ex.name} — Simülasyonu başlatıp canlı test edebilirsiniz.`);
    }

    restoreExampleCode() {
      if (!this.currentExampleId) {
        const bid = this.editor.activeBoardId;
        const b = this.circuit.components.find(c => c.id === bid);
        if (b) {
          this.sketches[bid] = { activeTab: 0, tabs: [{ name: 'sketch.ino', code: this.editor.getDefaultSketchForBoard(b.type) }] };
          this.editor.syncWithCircuit();
          this.saveAuto();
          this.setStatus('Varsayılan başlangıç kodu geri yüklendi.');
        }
        return;
      }
      const ex = (DA.EXAMPLES || []).find(e => e.id === this.currentExampleId);
      if (!ex) return;
      this.sketches = DA.deepClone(ex.sketches);
      this.editor.syncWithCircuit();
      this.saveAuto();
      this.setStatus('Örnek devre kodu geri yüklendi.');
    }

    newProject(customName) {
      this.stopSimulation();
      const count = DA.ProjectStore ? DA.ProjectStore.listProjects().length + 1 : 1;
      const baseProj = {
        name: customName || `Yeni Devre ${count}`,
        exampleId: null,
        components: [{ id: DA.uid('bb'), type: 'breadboard_830', x: 240, y: 120, rotation: 0, props: {} }],
        wires: [],
        sketches: {}
      };
      if (DA.ProjectStore) {
        const created = DA.ProjectStore.createProject(baseProj);
        this.currentProjectId = created.id;
        this.loadProjectData(created, false);
        this.hideHomeScreen();
      } else {
        this.loadProjectData(baseProj, true);
      }
      const sel = document.getElementById('example-select');
      if (sel) sel.value = '';
      this.setStatus('Yeni kişisel devre projesi oluşturuldu (830 delikli breadboard hazır).');
    }

    addComponent(type, x, y) {
      const def = DA.CATALOG[type];
      if (!def) return null;
      const comp = {
        id: DA.uid(type.slice(0, 6)),
        type,
        x: DA.snap(x),
        y: DA.snap(y),
        rotation: 0,
        props: DA.deepClone(def.defaultProps || {})
      };
      this.circuit.components.push(comp);
      this.canvas.selectedCompIds.clear();
      this.canvas.selectedCompIds.add(comp.id);
      this.canvas.selectedWireId = null;
      if (def.isBoard) {
        this.editor.ensureSketchForBoard(comp.id, comp.type);
        this.editor.activeBoardId = comp.id;
        this.editor.syncWithCircuit();
      }
      this.recomputeNetlist();
      this.pushUndo();
      this.renderAll();
      this.saveAuto();
      this.setStatus(`${def.name} eklendi.`);
      return comp;
    }

    addWire(from, to, points, color, style) {
      const wire = {
        id: DA.uid('w'),
        from: { compId: from.compId, pinId: from.pinId },
        to: { compId: to.compId, pinId: to.pinId },
        points: DA.deepClone(points || []),
        color: color || this.canvas.wireColor,
        style: style || this.canvas.wireStyle
      };
      this.circuit.wires.push(wire);
      this.canvas.selectedWireId = wire.id;
      this.canvas.selectedCompIds.clear();
      this.recomputeNetlist();
      this.pushUndo();
      this.renderAll();
      this.saveAuto();
      this.setStatus('Kablo bağlandı.');
      return wire;
    }

    rotateSelected() {
      if (!this.canvas.selectedCompIds.size) return;
      for (const id of this.canvas.selectedCompIds) {
        const c = this.circuit.components.find(x => x.id === id);
        if (c) c.rotation = ((c.rotation || 0) + 90) % 360;
      }
      this.recomputeNetlist();
      this.pushUndo();
      this.renderAll();
      this.saveAuto();
      this.setStatus('Seçili parça 90° döndürüldü.');
    }

    copySelected() {
      if (!this.canvas.selectedCompIds.size) return;
      const comps = this.circuit.components.filter(c => this.canvas.selectedCompIds.has(c.id));
      const ids = new Set(comps.map(c => c.id));
      const wires = this.circuit.wires.filter(w => ids.has(w.from.compId) && ids.has(w.to.compId));
      const sketches = {};
      for (const c of comps) {
        if (this.sketches && this.sketches[c.id]) sketches[c.id] = DA.deepClone(this.sketches[c.id]);
      }
      this.clipboard = { comps: DA.deepClone(comps), wires: DA.deepClone(wires), sketches, pasteCount: 0 };
      this.setStatus(`${comps.length} bileşen kopyalandı.`);
    }

    _pasteBundle(bundle, offsetStep) {
      if (!bundle || !bundle.comps || !bundle.comps.length) return;
      const offset = 30 * (offsetStep || 1);
      const idMap = new Map();
      this.canvas.selectedCompIds.clear();
      this.canvas.selectedWireId = null;
      for (const orig of bundle.comps) {
        const copy = DA.deepClone(orig);
        copy.id = DA.uid(orig.type.slice(0, 6));
        copy.x += offset;
        copy.y += offset;
        idMap.set(orig.id, copy.id);
        this.circuit.components.push(copy);
        if (bundle.sketches && bundle.sketches[orig.id]) {
          this.sketches[copy.id] = DA.deepClone(bundle.sketches[orig.id]);
        }
        this.canvas.selectedCompIds.add(copy.id);
      }
      for (const ow of bundle.wires) {
        const w = DA.deepClone(ow);
        w.id = DA.uid('w');
        w.from.compId = idMap.get(ow.from.compId);
        w.to.compId = idMap.get(ow.to.compId);
        w.points = (w.points || []).map(p => ({ x: p.x + offset, y: p.y + offset }));
        this.circuit.wires.push(w);
      }
      this.recomputeNetlist();
      this.editor.syncWithCircuit();
      this.pushUndo();
      this.renderAll();
      this.saveAuto();
    }

    pasteClipboard() {
      if (!this.clipboard || !this.clipboard.comps.length) return;
      this.clipboard.pasteCount = (this.clipboard.pasteCount || 0) + 1;
      this._pasteBundle(this.clipboard, this.clipboard.pasteCount);
      this.setStatus('Yapıştırıldı.');
    }

    duplicateSelected() {
      if (!this.canvas.selectedCompIds.size) return;
      const comps = this.circuit.components.filter(c => this.canvas.selectedCompIds.has(c.id));
      const ids = new Set(comps.map(c => c.id));
      const wires = this.circuit.wires.filter(w => ids.has(w.from.compId) && ids.has(w.to.compId));
      const sketches = {};
      for (const c of comps) {
        if (this.sketches && this.sketches[c.id]) sketches[c.id] = DA.deepClone(this.sketches[c.id]);
      }
      this._pasteBundle({ comps: DA.deepClone(comps), wires: DA.deepClone(wires), sketches }, 1);
      this.setStatus(`${comps.length} bileşen çoğaltıldı.`);
    }

    deleteSelected() {
      let changed = false;
      if (this.canvas.selectedWireId) {
        this.circuit.wires = this.circuit.wires.filter(w => w.id !== this.canvas.selectedWireId);
        this.canvas.selectedWireId = null;
        changed = true;
      }
      if (this.canvas.selectedCompIds.size) {
        const delSet = new Set(this.canvas.selectedCompIds);
        let stoppedRunningBoard = false;
        for (const id of delSet) {
          if (this.vms.has(id)) {
            this.vms.get(id).stop();
            this.vms.delete(id);
            stoppedRunningBoard = true;
          }
        }
        this.circuit.components = this.circuit.components.filter(c => !delSet.has(c.id));
        this.circuit.wires = this.circuit.wires.filter(w => !delSet.has(w.from.compId) && !delSet.has(w.to.compId));
        for (const id of delSet) delete this.sketches[id];
        this.canvas.selectedCompIds.clear();
        if (stoppedRunningBoard && this.vms.size === 0 && this.codeRunning) {
          this.stopSimulation();
        }
        changed = true;
      }
      if (changed) {
        this.recomputeNetlist();
        this.editor.syncWithCircuit();
        this.pushUndo();
        this.renderAll();
        this.saveAuto();
        this.setStatus('Seçili öğeler silindi.');
      }
    }

    recomputeNetlist() {
      this.simulator.step(this.circuit, 0);
      this._updateWarnBadge();
    }

    saveAuto() {
      const snap = this.getProjectSnapshot();
      if (DA.ProjectStore) {
        if (!this.currentProjectId) {
          const created = DA.ProjectStore.createProject(snap);
          this.currentProjectId = created.id;
        } else {
          DA.ProjectStore.saveProject(Object.assign({ id: this.currentProjectId }, snap));
        }
      }
      DA.saveToLocalStorage(snap);
    }

    saveAutoDebounced() {
      clearTimeout(this._autoSaveTimer);
      this._autoSaveTimer = setTimeout(() => this.saveAuto(), 350);
    }

    // ==================== SİMÜLASYON & KOD ÇALIŞTIRMA ====================
    startSimulation(runCode) {
      this.stopSimulation();
      this.simulator.reset(this.circuit);
      this.simulator.running = true;
      this.codeRunning = false;
      this.editor.clearConsole();

      const boards = this.circuit.components.filter(c => DA.CATALOG[c.type] && DA.CATALOG[c.type].isBoard);
      if (runCode && boards.length > 0) {
        let anyStarted = false;
        for (const b of boards) {
          const sk = this.editor.ensureSketchForBoard(b.id, b.type);
          const mainCode = sk.tabs[0] ? sk.tabs[0].code : '';
          const extraTabs = sk.tabs.slice(1);
          const vm = new DA.McuVM({
            boardId: b.id,
            boardType: b.type,
            simulator: this.simulator,
            getCircuit: () => this.circuit,
            onSerial: (msg) => this.editor.appendSerial(msg),
            onError: (err) => {
              this.editor.logConsole('error', err.message, err.line);
              this.setStatus('Kod hatası: ' + err.message);
            },
            onWarning: (msg) => this.editor.logConsole('warning', msg)
          });
          const ok = vm.start(mainCode, extraTabs);
          if (ok) {
            this.vms.set(b.id, vm);
            anyStarted = true;
          }
        }
        this.codeRunning = anyStarted;
      }

      this._updateSimButtons();
      this._lastFrameTime = performance.now();
      const loop = (now) => {
        if (!this.simulator.running) return;
        const dt = Math.min(50, Math.max(5, now - this._lastFrameTime));
        this._lastFrameTime = now;

        for (const vm of this.vms.values()) {
          if (vm.running) vm.tick(dt);
        }
        this.simulator.step(this.circuit, dt);
        this.canvas.render();
        this._updateWarnBadge();

        this._uiRefreshTick++;
        if (this._uiRefreshTick % 6 === 0) {
          if (this.activeRightTab === 'netlist' || this.activeRightTab === 'warnings') {
            this.renderRightPanel();
          } else if (this.activeRightTab === 'controls') {
            this._updatePinLiveBadges();
          } else if (this.activeRightTab === 'vlab' && this._uiRefreshTick % 24 === 0) {
            const activeEl = document.activeElement;
            const inInput = activeEl && (activeEl.id === 'vlab-url-input' || activeEl.classList.contains('vlab-ble-in'));
            if (!inInput) this._renderVirtualLab();
          }
        }
        this._rafId = requestAnimationFrame(loop);
      };
      this._rafId = requestAnimationFrame(loop);

      // Simülasyon başlarken etki panelini veya güncel bilgileri göster
      if (this.simulator.audioEnabled) this.simulator.unlockAudio();
      this.renderRightPanel();
      this.setStatus(this.codeRunning ? 'Simülasyon ve mikrodenetleyici kodu çalışıyor...' : 'Devre simülasyonu çalışıyor (manuel mod).');
    }

    stopSimulation() {
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      for (const vm of this.vms.values()) vm.stop();
      this.vms.clear();
      this.codeRunning = false;
      this.simulator.running = false;
      this.simulator._stopAudio();
      if (DA.virtualNet) DA.virtualNet.reset();
      if (DA.virtualBLE) DA.virtualBLE.reset();
      this.simulator.step(this.circuit, 0);
      this._updateSimButtons();
      this.renderAll();
      this.setStatus('Simülasyon durduruldu.');
    }

    sendSerialInput(boardId, text) {
      const vm = this.vms.get(boardId) || this.vms.values().next().value;
      if (vm && vm.running) vm.pushSerialInput(text);
    }

    _updateSimButtons() {
      const btn = document.getElementById('btn-sim-toggle');
      if (btn) {
        btn.innerHTML = this.simulator.running
          ? '<svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="1.5"/></svg><span>Durdur</span>'
          : '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M4 2.8v10.4L13 8z"/></svg><span>Başlat</span>';
        btn.classList.toggle('running', this.simulator.running);
      }
      this.editor.setRunningUI(this.simulator.running);
    }

    onSelectionChange() {
      this.renderRightPanel();
    }

    onLiveControlChanged() {
      this.simulator.step(this.circuit, 0);
      this.canvas.render();
      this._updateWarnBadge();
    }

    renderAll() {
      this.canvas.render();
      this.renderRightPanel();
      this._updateWarnBadge();
    }

    _updateWarnBadge() {
      const warns = this.simulator.state.warnings || [];
      const errCount = warns.filter(w => w.severity === 'error').length;
      const badge = document.getElementById('warn-badge');
      if (badge) {
        badge.textContent = warns.length ? String(warns.length) : '';
        badge.className = 'tab-badge' + (errCount > 0 ? ' err' : (warns.length > 0 ? ' warn' : ''));
      }
    }

    // ==================== SAĞ PANEL (ÖZELLİKLER, ETKİ, AĞ/SD, NETLİST, UYARILAR) ====================
    renderRightPanel() {
      if (this.activeRightTab === 'inspector') this._renderInspector();
      else if (this.activeRightTab === 'controls') this._renderLiveControls();
      else if (this.activeRightTab === 'vlab') this._renderVirtualLab();
      else if (this.activeRightTab === 'netlist') this._renderNetlist();
      else if (this.activeRightTab === 'warnings') this._renderWarnings();
    }

    _renderInspector() {
      const pane = document.getElementById('pane-inspector');
      if (!pane) return;

      if (this.canvas.selectedWireId) {
        const w = this.circuit.wires.find(x => x.id === this.canvas.selectedWireId);
        if (!w) { pane.innerHTML = '<div class="empty-hint">Bir bileşen veya kablo seçin.</div>'; return; }
        pane.innerHTML = `
          <div class="insp-title">Bağlantı Kablosu</div>
          <div class="insp-desc">Uçlar: <code>${DA.escapeHtml(w.from.pinId)}</code> ↔ <code>${DA.escapeHtml(w.to.pinId)}</code></div>
          <div class="insp-section">
            <label class="insp-label">Kablo Rengi</label>
            <div class="swatch-grid" id="wire-insp-colors"></div>
          </div>
          <div class="insp-section">
            <label class="insp-label">Çizim Stili</label>
            <select id="wire-insp-style" class="da-input">
              <option value="orthogonal" ${w.style !== 'curved' ? 'selected' : ''}>Köşeli (Yatay/Dikey)</option>
              <option value="curved" ${w.style === 'curved' ? 'selected' : ''}>Eğri (Kavisli)</option>
            </select>
          </div>
          <button id="wire-insp-del" class="btn-danger full">Kabloyu Sil (Del)</button>
        `;
        const grid = pane.querySelector('#wire-insp-colors');
        for (const c of DA.WIRE_COLORS) {
          const b = document.createElement('button');
          b.className = 'color-swatch' + (w.color === c.hex ? ' active' : '');
          b.style.background = c.hex;
          b.title = c.name;
          b.addEventListener('click', () => {
            w.color = c.hex;
            this.pushUndo();
            this.canvas.render();
            this._renderInspector();
            this.saveAuto();
          });
          grid.appendChild(b);
        }
        pane.querySelector('#wire-insp-style').addEventListener('change', (e) => {
          w.style = e.target.value;
          this.pushUndo();
          this.canvas.render();
          this.saveAuto();
        });
        pane.querySelector('#wire-insp-del').addEventListener('click', () => this.deleteSelected());
        return;
      }

      if (this.canvas.selectedCompIds.size === 0) {
        pane.innerHTML = `<div class="empty-hint">Özelliklerini ve pin tablosunu görmek için tuvalden bir parça seçin.<br><br><b>İpucu:</b> Kablo çekmek için herhangi bir pine veya breadboard deliğine tıklayın.</div>`;
        return;
      }

      if (this.canvas.selectedCompIds.size > 1) {
        pane.innerHTML = `<div class="insp-title">${this.canvas.selectedCompIds.size} Parça Seçili</div>
          <div class="insp-desc">Toplu taşıma, döndürme (R), çoğaltma (Ctrl+D) veya silme (Del) yapabilirsiniz.</div>`;
        return;
      }

      const cid = Array.from(this.canvas.selectedCompIds)[0];
      const comp = this.circuit.components.find(c => c.id === cid);
      const def = comp && DA.CATALOG[comp.type];
      if (!comp || !def) return;

      const nl = this.simulator.state.netlist;
      const netV = this.simulator.state.netVoltages || {};

      let html = `
        <div class="insp-title">${DA.escapeHtml(def.name)}</div>
        <div class="insp-sub">${DA.escapeHtml(def.nameEn || def.type)} • Döndürme: ${comp.rotation || 0}°</div>
        <div class="insp-desc">${DA.escapeHtml(def.description)}</div>
      `;

      // Direnç renk kodu göstergesi
      if (def.simKind === 'resistor') {
        const ohms = (comp.props && comp.props.ohms) || 220;
        const bands = DA.getResistorBands(ohms);
        html += `<div class="insp-section">
          <div class="insp-label">4 Bant Renk Kodu (${DA.formatOhms(ohms)})</div>
          <div class="resistor-bands">
            ${bands.colors.map((c, i) => `<span class="band-chip" style="border-left:8px solid ${c}">${bands.names[i]}</span>`).join('')}
          </div>
        </div>`;
      }

      // Özellik düzenleyiciler
      if (def.propSchema && def.propSchema.length > 0) {
        html += `<div class="insp-section"><div class="insp-label">Parça Ayarları</div>`;
        for (const field of def.propSchema) {
          const val = comp.props && comp.props[field.key] != null ? comp.props[field.key] : def.defaultProps[field.key];
          if (field.type === 'boolean') {
            html += `<label class="prop-row check"><input type="checkbox" data-prop="${field.key}" ${val ? 'checked' : ''}/> <span>${DA.escapeHtml(field.label)}</span></label>`;
          } else if (field.type === 'select') {
            html += `<div class="prop-row"><label>${DA.escapeHtml(field.label)}</label><select class="da-input" data-prop="${field.key}">
              ${field.options.map(o => `<option value="${DA.escapeHtml(o.value)}" ${String(val) === String(o.value) ? 'selected' : ''}>${DA.escapeHtml(o.label)}</option>`).join('')}
            </select></div>`;
          } else if (field.type === 'range') {
            html += `<div class="prop-row"><label>${DA.escapeHtml(field.label)}: <b id="lbl-${field.key}">${val}</b></label>
              <input type="range" data-prop="${field.key}" min="${field.min}" max="${field.max}" step="${field.step || 1}" value="${val}"/></div>`;
          } else if (field.type === 'number') {
            html += `<div class="prop-row"><label>${DA.escapeHtml(field.label)}</label>
              <input type="number" class="da-input" data-prop="${field.key}" min="${field.min || 0}" max="${field.max || 1e7}" value="${val}"/></div>`;
          } else {
            html += `<div class="prop-row"><label>${DA.escapeHtml(field.label)}</label>
              <input type="text" class="da-input" data-prop="${field.key}" value="${DA.escapeHtml(val)}"/></div>`;
          }
        }
        html += `</div>`;
      }

      // Pin tablosu (breadboard değilse)
      if (!def.isBreadboard) {
        html += `<div class="insp-section"><div class="insp-label">Pin Tablosu (${def.pins.length} pin)</div>
          <table class="pin-table"><thead><tr><th>Pin</th><th>İşlev</th><th>Gerilim</th></tr></thead><tbody>`;
        for (const p of def.pins) {
          const nid = nl && nl.pinToNet.get(DA.pinKey(comp.id, p.id));
          const v = nid && netV[nid] != null ? DA.formatVolts(netV[nid]) : '—';
          html += `<tr><td><code>${DA.escapeHtml(p.id)}</code></td><td>${DA.escapeHtml(p.name)}</td><td>${v}</td></tr>`;
        }
        html += `</tbody></table></div>`;
      }

      pane.innerHTML = html;

      // Özellik değişim dinleyicileri
      pane.querySelectorAll('[data-prop]').forEach(inp => {
        const key = inp.getAttribute('data-prop');
        const evt = inp.type === 'range' ? 'input' : 'change';
        inp.addEventListener(evt, () => {
          let val;
          if (inp.type === 'checkbox') val = inp.checked;
          else if (inp.type === 'number' || inp.type === 'range') val = Number(inp.value);
          else val = inp.value;
          comp.props[key] = val;
          const lbl = pane.querySelector('#lbl-' + key);
          if (lbl) lbl.textContent = val;
          this.recomputeNetlist();
          this.canvas.render();
          if (def.simKind === 'resistor') this._renderInspector();
          if (evt === 'change') this.pushUndo();
          this.saveAutoDebounced();
        });
        if (evt === 'input') {
          inp.addEventListener('change', () => this.pushUndo());
        }
      });
    }

    _renderLiveControls() {
      const pane = document.getElementById('pane-controls');
      if (!pane) return;
      pane.innerHTML = '';

      // 1. Etkileşimli Sensörler / Butonlar / Potansiyometreler
      const interactive = this.circuit.components.filter(c => {
        const d = DA.CATALOG[c.type];
        return d && d.simControls && d.simControls.length > 0;
      });

      const sec1 = document.createElement('div');
      sec1.className = 'insp-section';
      sec1.innerHTML = `<div class="insp-label">Canlı Sensör & Giriş Kontrolleri</div>`;
      if (!interactive.length) {
        sec1.innerHTML += `<div class="empty-hint">Devrede buton, potansiyometre veya sensör yok.</div>`;
      } else {
        for (const c of interactive) {
          const def = DA.CATALOG[c.type];
          const card = document.createElement('div');
          card.className = 'ctrl-card';
          card.innerHTML = `<div class="ctrl-title">${DA.escapeHtml(def.name)}</div>`;
          for (const ctrl of def.simControls) {
            const val = c.props && c.props[ctrl.key] != null ? c.props[ctrl.key] : def.defaultProps[ctrl.key];
            if (ctrl.type === 'button') {
              const row = document.createElement('div');
              row.className = 'ctrl-btn-row';
              const holdBtn = document.createElement('button');
              holdBtn.className = 'btn-primary small';
              holdBtn.textContent = 'Basılı Tut';
              holdBtn.addEventListener('mousedown', () => { c.props[ctrl.key] = true; this.onLiveControlChanged(); });
              holdBtn.addEventListener('mouseup', () => { c.props[ctrl.key] = false; this.onLiveControlChanged(); });
              holdBtn.addEventListener('mouseleave', () => { if (c.props[ctrl.key]) { c.props[ctrl.key] = false; this.onLiveControlChanged(); } });

              const togBtn = document.createElement('button');
              togBtn.className = 'btn-secondary small' + (val ? ' active' : '');
              togBtn.textContent = val ? 'Basılı (Bırak)' : 'Kilitle (Bas)';
              togBtn.addEventListener('click', () => {
                c.props[ctrl.key] = !c.props[ctrl.key];
                togBtn.textContent = c.props[ctrl.key] ? 'Basılı (Bırak)' : 'Kilitle (Bas)';
                togBtn.classList.toggle('active', c.props[ctrl.key]);
                this.onLiveControlChanged();
              });
              row.appendChild(holdBtn);
              row.appendChild(togBtn);
              card.appendChild(row);
            } else if (ctrl.type === 'toggle') {
              const btn = document.createElement('button');
              btn.className = 'btn-secondary small full' + (val ? ' active' : '');
              btn.textContent = `${ctrl.label}: ${val ? 'AÇIK' : 'KAPALI'}`;
              btn.addEventListener('click', () => {
                c.props[ctrl.key] = !c.props[ctrl.key];
                btn.textContent = `${ctrl.label}: ${c.props[ctrl.key] ? 'AÇIK' : 'KAPALI'}`;
                btn.classList.toggle('active', c.props[ctrl.key]);
                this.onLiveControlChanged();
              });
              card.appendChild(btn);
            } else if (ctrl.type === 'keypad') {
              const grid = document.createElement('div');
              grid.className = 'keypad-grid';
              const keys = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];
              for (const k of keys) {
                const kb = document.createElement('button');
                kb.className = 'keypad-btn' + ('ABCD*#'.includes(k) ? ' fn' : '');
                kb.textContent = k;
                kb.addEventListener('click', () => {
                  c.props.queuedKey = k;
                  c.props.lastKey = k;
                  this.setStatus(`Tuş Takımı: '${k}' tuşuna basıldı.`);
                  this.onLiveControlChanged();
                });
                grid.appendChild(kb);
              }
              card.appendChild(grid);
            } else if (ctrl.type === 'encoder') {
              const row = document.createElement('div');
              row.className = 'ctrl-btn-row';
              const stepLbl = document.createElement('span');
              stepLbl.style.cssText = 'font-family:var(--mono);font-size:11px;align-self:center;min-width:44px;text-align:center;';
              stepLbl.textContent = 'Adım: ' + (c.props.step || 0);
              const pulseEnc = (dir) => {
                c.props.step = (c.props.step || 0) + dir;
                c.props.dtHigh = dir > 0;
                c.props.clkHigh = !c.props.clkHigh;
                stepLbl.textContent = 'Adım: ' + c.props.step;
                this.onLiveControlChanged();
              };
              const bL = document.createElement('button'); bL.className = 'btn-secondary small'; bL.textContent = '↶ Sol';
              bL.addEventListener('click', () => pulseEnc(-1));
              const bR = document.createElement('button'); bR.className = 'btn-secondary small'; bR.textContent = 'Sağ ↷';
              bR.addEventListener('click', () => pulseEnc(1));
              const bSw = document.createElement('button'); bSw.className = 'btn-primary small'; bSw.textContent = 'Bas';
              bSw.addEventListener('mousedown', () => { c.props.swPressed = true; this.onLiveControlChanged(); });
              bSw.addEventListener('mouseup', () => { c.props.swPressed = false; this.onLiveControlChanged(); });
              row.appendChild(bL); row.appendChild(stepLbl); row.appendChild(bR); row.appendChild(bSw);
              card.appendChild(row);
            } else if (ctrl.type === 'select') {
              const sel = document.createElement('select');
              sel.className = 'da-input';
              sel.innerHTML = ctrl.options.map(o => `<option value="${o.value}" ${val === o.value ? 'selected' : ''}>${o.label}</option>`).join('');
              sel.addEventListener('change', () => { c.props[ctrl.key] = sel.value; this.onLiveControlChanged(); });
              card.appendChild(sel);
            } else {
              const row = document.createElement('div');
              row.className = 'prop-row';
              const lbl = document.createElement('label');
              lbl.innerHTML = `${DA.escapeHtml(ctrl.label)}: <b>${val}${ctrl.unit || ''}</b>`;
              const rng = document.createElement('input');
              rng.type = 'range';
              rng.min = ctrl.min; rng.max = ctrl.max; rng.step = ctrl.step || 1; rng.value = val;
              rng.addEventListener('input', () => {
                c.props[ctrl.key] = Number(rng.value);
                lbl.innerHTML = `${DA.escapeHtml(ctrl.label)}: <b>${rng.value}${ctrl.unit || ''}</b>`;
                this.onLiveControlChanged();
              });
              row.appendChild(lbl);
              row.appendChild(rng);
              card.appendChild(row);
            }
          }
          sec1.appendChild(card);
        }
      }
      pane.appendChild(sec1);

      // 2. Kart Pin Durumları ve Manuel Kontrol (kod çalışırken kilitli)
      const boards = this.circuit.components.filter(c => DA.CATALOG[c.type] && DA.CATALOG[c.type].isBoard);
      for (const b of boards) {
        const def = DA.CATALOG[b.type];
        const bs = this.simulator.state.boards[b.id];
        const sec = document.createElement('div');
        sec.className = 'insp-section';
        sec.innerHTML = `
          <div class="insp-label">${DA.escapeHtml(def.name)} Pin Durumları</div>
          ${this.codeRunning ? '<div class="info-banner">Kod çalışırken pinler otomatik sürülür (manuel kontrol devre dışı).</div>' : '<div class="info-banner">Manuel test için pin seviyesine tıklayın (HIGH / LOW / INPUT).</div>'}
          <div class="pin-live-grid" data-board-id="${b.id}"></div>
        `;
        const grid = sec.querySelector('.pin-live-grid');
        for (const p of def.pins) {
          if (p.role !== 'io') continue;
          const ps = (bs && bs.pinStates && bs.pinStates[p.id]) || { mode: 'INPUT', value: 0, pwm: 0 };
          const chip = document.createElement('button');
          chip.className = 'pin-chip ' + this._pinChipClass(ps);
          chip.setAttribute('data-pin-id', p.id);
          chip.disabled = this.codeRunning;
          chip.innerHTML = `<span>${p.id}</span><small>${this._pinChipLabel(ps)}</small>`;
          chip.addEventListener('click', () => {
            if (this.codeRunning) return;
            if (ps.mode === 'INPUT') this.simulator.setManualPin(this.circuit, b.id, p.id, 'OUTPUT', 1);
            else if (ps.mode === 'OUTPUT' && ps.value === 1) this.simulator.setManualPin(this.circuit, b.id, p.id, 'OUTPUT', 0);
            else this.simulator.setManualPin(this.circuit, b.id, p.id, 'INPUT', 0);
            this.onLiveControlChanged();
            this._renderLiveControls();
          });
          grid.appendChild(chip);
        }
        pane.appendChild(sec);
      }
    }

    _pinChipClass(ps) {
      if (ps.mode === 'OUTPUT' && ps.pwm > 0) return 'pwm';
      if (ps.mode === 'OUTPUT' && ps.value > 0) return 'high';
      if (ps.mode === 'OUTPUT') return 'low';
      if (ps.mode === 'INPUT_PULLUP') return 'pullup';
      return 'in';
    }

    _pinChipLabel(ps) {
      if (ps.mode === 'OUTPUT' && ps.toneFreq > 0) return ps.toneFreq + 'Hz';
      if (ps.mode === 'OUTPUT' && ps.pwm > 0) return 'PWM ' + ps.pwm;
      if (ps.mode === 'OUTPUT') return ps.value ? 'HIGH' : 'LOW';
      if (ps.mode === 'INPUT_PULLUP') return 'IN_PU';
      return 'IN';
    }

    _updatePinLiveBadges() {
      const grids = document.querySelectorAll('.pin-live-grid');
      grids.forEach(grid => {
        const bid = grid.getAttribute('data-board-id');
        const bs = this.simulator.state.boards[bid];
        if (!bs) return;
        grid.querySelectorAll('.pin-chip').forEach(chip => {
          const pid = chip.getAttribute('data-pin-id');
          const ps = bs.pinStates[pid];
          if (!ps) return;
          chip.className = 'pin-chip ' + this._pinChipClass(ps);
          const sm = chip.querySelector('small');
          if (sm) sm.textContent = this._pinChipLabel(ps);
        });
      });
    }

    _renderNetlist() {
      const pane = document.getElementById('pane-netlist');
      if (!pane) return;
      const nl = this.simulator.state.netlist;
      const netV = this.simulator.state.netVoltages || {};
      if (!nl || !nl.nets.length) {
        pane.innerHTML = '<div class="empty-hint">Henüz elektriksel bağlantı (net) oluşmadı.</div>';
        return;
      }
      pane.innerHTML = '';
      for (const net of nl.nets) {
        const item = document.createElement('div');
        item.className = 'net-item' + (this.canvas.highlightedNetId === net.id ? ' active' : '');
        const vStr = netV[net.id] != null ? DA.formatVolts(netV[net.id]) : '—';
        const memList = net.members.map(m => `${m.compName.split(' ')[0]}.${m.pinId}`).join(', ');
        item.innerHTML = `
          <div class="net-head"><strong>${DA.escapeHtml(net.name)}</strong><span class="net-v">${vStr}</span></div>
          <div class="net-members">${DA.escapeHtml(memList || (net.wires.length + ' kablo'))}</div>
        `;
        item.addEventListener('click', () => {
          this.canvas.highlightedNetId = (this.canvas.highlightedNetId === net.id) ? null : net.id;
          this.canvas.render();
          this._renderNetlist();
        });
        pane.appendChild(item);
      }
    }

    _renderWarnings() {
      const pane = document.getElementById('pane-warnings');
      if (!pane) return;
      const warns = this.simulator.state.warnings || [];
      if (!warns.length) {
        pane.innerHTML = '<div class="ok-banner">Elektriksel kural ihlali veya kısa devre tespit edilmedi.</div>';
        return;
      }
      pane.innerHTML = '';
      for (const w of warns) {
        const card = document.createElement('div');
        card.className = 'warn-card ' + w.severity;
        const tag = w.severity === 'error' ? 'HATA' : (w.severity === 'warning' ? 'UYARI' : 'BİLGİ');
        card.innerHTML = `<div class="warn-code">[${tag}] ${DA.escapeHtml(w.code)}</div><div class="warn-msg">${DA.escapeHtml(w.message)}</div>`;
        card.addEventListener('click', () => {
          if (w.netId) this.canvas.highlightedNetId = w.netId;
          if (w.compIds && w.compIds.length) {
            this.canvas.selectedCompIds = new Set(w.compIds);
          }
          this.canvas.render();
        });
        pane.appendChild(card);
      }
    }

    _renderVirtualLab() {
      const pane = document.getElementById('pane-vlab');
      if (!pane) return;
      const net = DA.virtualNet;
      const ble = DA.virtualBLE;
      const fs = DA.virtualFS;

      const wifi = net ? net.wifi : {};
      const srvActive = net && net.servers.length > 0;
      const resp = net ? net.lastBrowserResponse : null;

      let wifiBadge = '<span class="vlab-badge off">Wi-Fi Kapalı</span>';
      if (wifi.connected || wifi.apSsid) {
        const parts = [];
        if (wifi.connected) parts.push(`STA: ${DA.escapeHtml(wifi.ssid)} (${wifi.localIP})`);
        if (wifi.apSsid) parts.push(`AP: ${DA.escapeHtml(wifi.apSsid)} (${wifi.apIP})`);
        wifiBadge = `<span class="vlab-badge on">${parts.join(' • ')}</span>`;
      }

      const mount = this._vlabMount || 'sd';
      const filesHtml = (() => {
        if (!fs) return '';
        if (mount === 'nvs') {
          const nsKeys = Object.keys(fs.nvs || {});
          if (!nsKeys.length) return '<div class="vlab-empty">Henüz Preferences (NVS) kaydı yok.</div>';
          return nsKeys.map(ns => {
            const entries = Object.entries(fs.nvs[ns] || {}).map(([k, v]) => `<div><code>${DA.escapeHtml(k)}</code> = <strong>${DA.escapeHtml(String(v))}</strong></div>`).join('');
            return `<div class="vlab-file-item"><div class="vlab-file-head">[${DA.escapeHtml(ns)}]</div><div class="vlab-file-body">${entries || '(boş)'}</div></div>`;
          }).join('');
        }
        const files = fs.list(mount);
        if (!files.length) return `<div class="vlab-empty">${mount.toUpperCase()} alanında dosya yok.</div>`;
        return files.map(f => `
          <div class="vlab-file-item">
            <div class="vlab-file-head">
              <span>${DA.escapeHtml(f.path)}</span>
              <span class="vlab-size">${f.size} B</span>
            </div>
            <pre class="vlab-file-body">${DA.escapeHtml(f.content.slice(0, 600))}${f.content.length > 600 ? '\n...' : ''}</pre>
          </div>
        `).join('');
      })();

      const bleHtml = (() => {
        if (!ble || !ble.initialized) {
          return '<div class="vlab-empty">Aktif BLE cihazı yok. Kod içinde <code>BLEDevice::init(...)</code> ile başlatabilirsiniz.</div>';
        }
        const svcs = ble.services.map(s => {
          const chars = s.characteristics.map(c => `
            <div class="vlab-ble-char">
              <div class="vlab-ble-row"><code>${DA.escapeHtml(c.uuid)}</code> <span class="vlab-size">değer: <strong>${DA.escapeHtml(c._value || '(boş)')}</strong></span></div>
              <div class="vlab-ble-write">
                <input class="da-input vlab-ble-in" data-uuid="${DA.escapeHtml(c.uuid)}" placeholder="Değer yaz..." value="${DA.escapeHtml(c._value || '')}" />
                <button class="tb-btn vlab-ble-send" data-uuid="${DA.escapeHtml(c.uuid)}">Yaz</button>
              </div>
            </div>
          `).join('');
          return `<div class="vlab-file-item"><div class="vlab-file-head">Servis: ${DA.escapeHtml(s.uuid)}</div>${chars}</div>`;
        }).join('');
        const logs = (ble.log || []).slice(0, 4).map(l => `<div class="vlab-log-line">${DA.escapeHtml(l.time)} ${DA.escapeHtml(l.msg)}</div>`).join('');
        return `
          <div class="vlab-ble-head">
            <strong>${DA.escapeHtml(ble.deviceName)}</strong>
            <span class="vlab-badge ${ble.advertising ? 'on' : 'off'}">${ble.advertising ? 'Yayın Açık' : 'Hazır'}</span>
          </div>
          ${svcs || '<div class="vlab-empty">Servis tanımlanmadı.</div>'}
          ${logs ? `<div class="vlab-log">${logs}</div>` : ''}
        `;
      })();

      const safePreviewHtml = resp
        ? (resp.mime && resp.mime.includes('html')
          ? String(resp.body || '').replace(/<script[\s\S]*?<\/script>/gi, '')
          : `<pre style="margin:0;white-space:pre-wrap;font-size:11px;">${DA.escapeHtml(resp.body || '')}</pre>`)
        : `<div class="vlab-empty">${srvActive ? 'ESP Web Sunucusu çalışıyor. Yukarıdan <strong>Git</strong> düğmesine tıklayarak sayfayı açın.' : 'Çalışan ESP WebServer yok. Örnek 20\'yi açıp simülasyonu başlatın veya <code>http://api.local/weather</code> deneyin.'}</div>`;

      pane.innerHTML = `
        <div class="vlab-card">
          <div class="vlab-title"><span>Dahili Mini Tarayıcı &amp; Wi-Fi</span></div>
          <div style="margin-bottom:6px;">${wifiBadge}</div>
          <div class="vlab-urlbar">
            <input id="vlab-url-input" class="da-input" type="text" value="${DA.escapeHtml(this._vlabUrl)}" placeholder="http://192.168.4.1/" />
            <button id="vlab-go-btn" class="btn-primary small">Git</button>
          </div>
          ${resp ? `<div class="vlab-http-meta">HTTP ${resp.code} • ${DA.escapeHtml(resp.path || resp.url)}</div>` : ''}
          <div id="vlab-browser-view" class="vlab-browser-view">${safePreviewHtml}</div>
        </div>

        <div class="vlab-card">
          <div class="vlab-title"><span>Sanal BLE Tarayıcı (GATT)</span></div>
          ${bleHtml}
        </div>

        <div class="vlab-card">
          <div class="vlab-title">
            <span>Sanal Dosya Sistemi &amp; NVS</span>
            <button id="vlab-fs-reset" class="tb-btn mini-btn">Sıfırla</button>
          </div>
          <div class="vlab-mount-bar">
            <button class="tb-btn vlab-mount-btn ${mount === 'sd' ? 'active' : ''}" data-mount="sd">SD</button>
            <button class="tb-btn vlab-mount-btn ${mount === 'spiffs' ? 'active' : ''}" data-mount="spiffs">SPIFFS</button>
            <button class="tb-btn vlab-mount-btn ${mount === 'littlefs' ? 'active' : ''}" data-mount="littlefs">LittleFS</button>
            <button class="tb-btn vlab-mount-btn ${mount === 'nvs' ? 'active' : ''}" data-mount="nvs">NVS</button>
          </div>
          ${filesHtml}
        </div>
      `;

      const navigateTo = (url) => {
        this._vlabUrl = url;
        if (DA.virtualNet) {
          DA.virtualNet.dispatchHttpRequest(url, 'GET', '');
          this.simulator.step(this.circuit, 0);
          this.canvas.render();
        }
        this._renderVirtualLab();
      };

      const urlIn = pane.querySelector('#vlab-url-input');
      pane.querySelector('#vlab-go-btn')?.addEventListener('click', () => navigateTo(urlIn.value.trim() || 'http://192.168.4.1/'));
      urlIn?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') navigateTo(urlIn.value.trim() || 'http://192.168.4.1/');
      });

      // Mini tarayıcı içindeki <a href="..."> ve data-href tıklamalarını ESP WebServer'a yönlendir
      const view = pane.querySelector('#vlab-browser-view');
      view?.addEventListener('click', (e) => {
        const link = e.target.closest('a[href], button[data-href]');
        if (!link) return;
        e.preventDefault();
        const href = link.getAttribute('href') || link.getAttribute('data-href');
        if (href) {
          const base = String(this._vlabUrl || 'http://192.168.4.1').match(/^https?:\/\/[^/]+/i)?.[0] || 'http://192.168.4.1';
          const full = href.startsWith('http') ? href : (base + (href.startsWith('/') ? href : '/' + href));
          navigateTo(full);
        }
      });

      // BLE Yaz butonları
      pane.querySelectorAll('.vlab-ble-send').forEach(btn => {
        btn.addEventListener('click', () => {
          const uuid = btn.getAttribute('data-uuid');
          const inp = pane.querySelector(`.vlab-ble-in[data-uuid="${CSS.escape(uuid)}"]`);
          if (inp && DA.virtualBLE) {
            DA.virtualBLE.clientWrite(uuid, inp.value);
            this.simulator.step(this.circuit, 0);
            this.canvas.render();
            this._renderVirtualLab();
          }
        });
      });

      // Dosya sistemi mount sekmeleri
      pane.querySelectorAll('.vlab-mount-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this._vlabMount = btn.getAttribute('data-mount');
          this._renderVirtualLab();
        });
      });
      pane.querySelector('#vlab-fs-reset')?.addEventListener('click', () => {
        if (DA.virtualFS) DA.virtualFS.resetAll();
        this._renderVirtualLab();
      });
    }

    // ==================== ANA EKRAN & KİŞİSEL PROJE YÖNETİMİ ====================
    _buildHomeUI() {
      document.getElementById('home-btn-new')?.addEventListener('click', () => this.newProject());
      document.getElementById('home-btn-continue')?.addEventListener('click', () => this.hideHomeScreen());
      document.getElementById('home-btn-import')?.addEventListener('click', () => {
        const inp = document.getElementById('file-import-json');
        if (inp) inp.click();
      });

      const searchEl = document.getElementById('home-search');
      searchEl?.addEventListener('input', () => {
        this.homeSearchQuery = searchEl.value.trim().toLowerCase();
        this.renderHomeScreen();
      });

      document.querySelectorAll('#home-tpl-filters .tpl-filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.homeTplFilter = btn.getAttribute('data-tfilter') || 'all';
          document.querySelectorAll('#home-tpl-filters .tpl-filter-btn').forEach(b => b.classList.toggle('active', b === btn));
          this.renderHomeScreen();
        });
      });

      // Yeniden adlandırma modalı
      const modal = document.getElementById('rename-modal');
      const modalIn = document.getElementById('rename-modal-input');
      const closeModal = () => {
        if (modal) modal.style.display = 'none';
        this._renameTargetId = null;
      };
      const commitRename = () => {
        const id = this._renameTargetId;
        const val = modalIn ? modalIn.value.trim() : '';
        if (id && val && DA.ProjectStore) {
          DA.ProjectStore.renameProject(id, val);
          if (id === this.currentProjectId) {
            this.projectName = val;
            const titleEl = document.getElementById('project-title');
            if (titleEl) titleEl.textContent = val;
          }
          if (this.homeVisible) this.renderHomeScreen();
        }
        closeModal();
      };
      document.getElementById('rename-modal-cancel')?.addEventListener('click', closeModal);
      document.getElementById('rename-modal-save')?.addEventListener('click', commitRename);
      modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
      modalIn?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') commitRename();
        else if (e.key === 'Escape') closeModal();
      });
    }

    openRenameModal(projectId) {
      if (!DA.ProjectStore) return;
      const proj = DA.ProjectStore.getProject(projectId);
      if (!proj) return;
      this._renameTargetId = projectId;
      const modal = document.getElementById('rename-modal');
      const inp = document.getElementById('rename-modal-input');
      if (modal && inp) {
        inp.value = proj.name || '';
        modal.style.display = 'flex';
        setTimeout(() => { inp.focus(); inp.select(); }, 20);
      }
    }

    showHomeScreen() {
      if (this.simulator && this.simulator.running) this.stopSimulation();
      if (this.currentProjectId) this.saveAuto();
      this.homeVisible = true;
      this._pendingDeleteId = null;
      const el = document.getElementById('home-screen');
      if (el) el.classList.remove('hidden');
      const contBtn = document.getElementById('home-btn-continue');
      if (contBtn) contBtn.style.display = this.currentProjectId ? 'inline-flex' : 'none';
      this.renderHomeScreen();
    }

    hideHomeScreen() {
      this.homeVisible = false;
      this._pendingDeleteId = null;
      const el = document.getElementById('home-screen');
      if (el) el.classList.add('hidden');
      if (this.canvas) {
        this.canvas.fitToCircuit(this.circuit);
        this.canvas.render();
      }
    }

    openProjectById(projectId) {
      if (!DA.ProjectStore) return;
      const proj = DA.ProjectStore.getProject(projectId);
      if (!proj) return;
      this.currentProjectId = proj.id;
      DA.ProjectStore.setActiveId(proj.id);
      this.loadProjectData(proj, false);
      const exSel = document.getElementById('example-select');
      if (exSel) exSel.value = proj.exampleId || '';
      this.hideHomeScreen();
      this.setStatus(`"${proj.name}" projesi açıldı.`);
    }

    createProjectFromExample(exampleId) {
      const ex = (DA.EXAMPLES || []).find(e => e.id === exampleId);
      if (!ex) return;
      const cleanTitle = ex.name.replace(/^\d+\.\s*/, '');
      if (DA.ProjectStore) {
        const created = DA.ProjectStore.createProject({
          name: cleanTitle,
          exampleId: ex.id,
          components: DA.deepClone(ex.components),
          wires: DA.deepClone(ex.wires),
          sketches: DA.deepClone(ex.sketches)
        });
        this.currentProjectId = created.id;
        this.loadProjectData(created, false);
        const exSel = document.getElementById('example-select');
        if (exSel) exSel.value = ex.id;
        this.hideHomeScreen();
        this.setStatus(`"${created.name}" şablondan kişisel proje olarak oluşturuldu.`);
      } else {
        this.loadExample(exampleId);
        this.hideHomeScreen();
      }
    }

    _formatProjectDate(iso) {
      if (!iso) return '';
      try {
        const d = new Date(iso);
        return d.toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      } catch (_) {
        return '';
      }
    }

    _detectBoardLabel(components) {
      for (const c of (components || [])) {
        const def = DA.CATALOG && DA.CATALOG[c.type];
        if (def && def.isBoard) return def.name.split(' (')[0];
      }
      return 'Analog / Kodsuz';
    }

    _templateCategory(ex) {
      const id = String(ex.id || '');
      const hasEsp32 = (ex.components || []).some(c => c.type.startsWith('esp32'));
      const hasEsp8266 = (ex.components || []).some(c => c.type.startsWith('esp8266'));
      const hasUno = (ex.components || []).some(c => c.type.startsWith('arduino_'));
      if (hasEsp32 || id.includes('esp32')) return 'esp32';
      if (hasEsp8266 || id.includes('esp8266')) return 'esp8266';
      if (hasUno || id.includes('uno')) return 'uno';
      return 'analog';
    }

    renderHomeScreen() {
      const projGrid = document.getElementById('home-projects-grid');
      const tplGrid = document.getElementById('home-templates-grid');
      const projCountEl = document.getElementById('home-proj-count');
      const tplCountEl = document.getElementById('home-tpl-count');
      if (!projGrid || !tplGrid) return;

      const q = this.homeSearchQuery || '';
      const allProjects = DA.ProjectStore ? DA.ProjectStore.listProjects() : [];
      const filteredProjs = allProjects.filter(p => {
        if (!q) return true;
        const board = this._detectBoardLabel(p.components).toLowerCase();
        return (p.name || '').toLowerCase().includes(q) || board.includes(q);
      });

      if (projCountEl) projCountEl.textContent = `${allProjects.length} proje`;
      projGrid.innerHTML = '';

      if (!filteredProjs.length) {
        const empty = document.createElement('div');
        empty.className = 'proj-empty-card';
        empty.textContent = allProjects.length
          ? 'Arama filtresine uyan kayıtlı proje bulunamadı.'
          : 'Henüz kayıtlı projeniz yok. Yukarıdaki "Yeni Proje" butonuna tıklayın veya aşağıdan bir şablon seçin.';
        projGrid.appendChild(empty);
      } else {
        for (const proj of filteredProjs) {
          const isActive = proj.id === this.currentProjectId;
          const boardLbl = this._detectBoardLabel(proj.components);
          const compCount = (proj.components || []).length;
          const wireCount = (proj.wires || []).length;
          const isConfirmDel = this._pendingDeleteId === proj.id;
          const thumbSvg = DA.renderProjectThumbnailSVG ? DA.renderProjectThumbnailSVG(proj) : '';

          const card = document.createElement('article');
          card.className = 'proj-card' + (isActive ? ' is-active' : '');
          card.innerHTML = `
            <div class="proj-thumb" data-open="${DA.escapeHtml(proj.id)}" title="Projeyi aç">
              ${thumbSvg}
              ${isActive ? '<span class="proj-active-tag">Açık</span>' : ''}
            </div>
            <div class="proj-card-body">
              <div class="proj-card-top">
                <div class="proj-card-title" data-open="${DA.escapeHtml(proj.id)}">${DA.escapeHtml(proj.name)}</div>
              </div>
              <div class="proj-meta">
                <span class="proj-board-chip">${DA.escapeHtml(boardLbl)}</span>
                <span>${compCount} parça</span>
                <span>•</span>
                <span>${wireCount} kablo</span>
                <span>•</span>
                <span>${DA.escapeHtml(this._formatProjectDate(proj.updatedAt))}</span>
              </div>
              <div class="proj-actions">
                <button class="btn-primary proj-open-btn" data-open="${DA.escapeHtml(proj.id)}">Aç</button>
                <div class="proj-icon-actions">
                  <button class="proj-act-btn" data-rename="${DA.escapeHtml(proj.id)}" title="Yeniden adlandır">Adlandır</button>
                  <button class="proj-act-btn" data-dup="${DA.escapeHtml(proj.id)}" title="Projeyi çoğalt">Çoğalt</button>
                  <button class="proj-act-btn" data-export="${DA.escapeHtml(proj.id)}" title="JSON dışa aktar">JSON</button>
                  <button class="proj-act-btn ${isConfirmDel ? 'confirm-del' : 'danger'}" data-del="${DA.escapeHtml(proj.id)}" title="Projeyi sil">${isConfirmDel ? 'Emin misin?' : 'Sil'}</button>
                </div>
              </div>
            </div>
          `;
          projGrid.appendChild(card);
        }

        projGrid.querySelectorAll('[data-open]').forEach(el => {
          el.addEventListener('click', () => this.openProjectById(el.getAttribute('data-open')));
        });
        projGrid.querySelectorAll('[data-rename]').forEach(el => {
          el.addEventListener('click', () => this.openRenameModal(el.getAttribute('data-rename')));
        });
        projGrid.querySelectorAll('[data-dup]').forEach(el => {
          el.addEventListener('click', () => {
            if (!DA.ProjectStore) return;
            DA.ProjectStore.duplicateProject(el.getAttribute('data-dup'));
            this._pendingDeleteId = null;
            this.renderHomeScreen();
          });
        });
        projGrid.querySelectorAll('[data-export]').forEach(el => {
          el.addEventListener('click', () => {
            const p = DA.ProjectStore && DA.ProjectStore.getProject(el.getAttribute('data-export'));
            if (p) DA.exportProjectJSON(p);
          });
        });
        projGrid.querySelectorAll('[data-del]').forEach(el => {
          el.addEventListener('click', () => {
            const id = el.getAttribute('data-del');
            if (this._pendingDeleteId !== id) {
              this._pendingDeleteId = id;
              this.renderHomeScreen();
              return;
            }
            if (DA.ProjectStore) {
              DA.ProjectStore.deleteProject(id);
              if (this.currentProjectId === id) {
                const next = DA.ProjectStore.listProjects()[0] || null;
                this.currentProjectId = next ? next.id : null;
                if (next) this.loadProjectData(next, false);
                const contBtn = document.getElementById('home-btn-continue');
                if (contBtn) contBtn.style.display = this.currentProjectId ? 'inline-flex' : 'none';
              }
            }
            this._pendingDeleteId = null;
            this.renderHomeScreen();
          });
        });
      }

      // Hazır başlangıç şablonları
      const examples = DA.EXAMPLES || [];
      const filteredTpls = examples.filter(ex => {
        const cat = this._templateCategory(ex);
        if (this.homeTplFilter !== 'all' && cat !== this.homeTplFilter) return false;
        if (!q) return true;
        return (ex.name || '').toLowerCase().includes(q) || (ex.description || '').toLowerCase().includes(q);
      });
      if (tplCountEl) tplCountEl.textContent = `${filteredTpls.length} şablon`;
      tplGrid.innerHTML = '';

      for (const ex of filteredTpls) {
        const boardLbl = this._detectBoardLabel(ex.components);
        const card = document.createElement('div');
        card.className = 'tpl-card';
        card.innerHTML = `
          <div>
            <div class="tpl-card-head">
              <div class="tpl-card-title">${DA.escapeHtml(ex.name)}</div>
              <span class="proj-board-chip">${DA.escapeHtml(boardLbl)}</span>
            </div>
            <p class="tpl-card-desc">${DA.escapeHtml(ex.description || '')}</p>
          </div>
          <div class="tpl-card-foot">
            <span class="proj-meta">${(ex.components || []).length} parça • ${(ex.wires || []).length} kablo</span>
            <button class="tb-btn" data-tpl="${DA.escapeHtml(ex.id)}">Şablondan Başlat</button>
          </div>
        `;
        tplGrid.appendChild(card);
      }

      tplGrid.querySelectorAll('[data-tpl]').forEach(btn => {
        btn.addEventListener('click', () => this.createProjectFromExample(btn.getAttribute('data-tpl')));
      });
    }
  }

  DA.DevreAtolyesiApp = DevreAtolyesiApp;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      window.app = new DevreAtolyesiApp();
      window.app.init();
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
