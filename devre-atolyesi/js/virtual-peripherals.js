/* Devre Atölyesi — Sanal Dosya Sistemi (SD/SPIFFS/LittleFS/NVS), Sanal Wi-Fi/WebServer/HTTP ve Sanal BLE */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  function normPath(p) {
    let s = String(p || '/').trim().replace(/\\/g, '/');
    if (!s.startsWith('/')) s = '/' + s;
    s = s.replace(/\/+/g, '/');
    if (s.length > 1 && s.endsWith('/')) s = s.slice(0, -1);
    return s;
  }

  // 1. Sanal Dosya Sistemi (SD, SPIFFS, LittleFS) + ESP32 Preferences (NVS)
  class VirtualFS {
    constructor() {
      this.mounts = {
        sd: { '/README.txt': 'MCUBench Sanal MicroSD Karti\n' },
        spiffs: {},
        littlefs: {}
      };
      this.nvs = {}; // namespace -> { key: value }
      this.listeners = [];
      this._load();
    }

    onChange(fn) { this.listeners.push(fn); }
    _emit() {
      this._save();
      for (const fn of this.listeners) { try { fn(); } catch (_) {} }
    }

    _load() {
      try {
        if (typeof localStorage === 'undefined') return;
        const raw = localStorage.getItem('mcubench_vfs_v1') || localStorage.getItem('devre_atolyesi_vfs_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.mounts) Object.assign(this.mounts, parsed.mounts);
          if (parsed && parsed.nvs) Object.assign(this.nvs, parsed.nvs);
        }
      } catch (_) {}
    }

    _save() {
      try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem('mcubench_vfs_v1', JSON.stringify({
          mounts: this.mounts,
          nvs: this.nvs
        }));
      } catch (_) {}
    }

    resetAll() {
      this.mounts = {
        sd: { '/README.txt': 'MCUBench Sanal MicroSD Karti\n' },
        spiffs: {},
        littlefs: {}
      };
      this.nvs = {};
      this._emit();
    }

    _getMount(mount) {
      if (!this.mounts[mount]) this.mounts[mount] = {};
      return this.mounts[mount];
    }

    exists(mount, path) {
      const m = this._getMount(mount);
      return Object.prototype.hasOwnProperty.call(m, normPath(path));
    }

    readFile(mount, path) {
      const m = this._getMount(mount);
      const np = normPath(path);
      return Object.prototype.hasOwnProperty.call(m, np) ? m[np] : null;
    }

    writeFile(mount, path, content, append) {
      const m = this._getMount(mount);
      const np = normPath(path);
      const prev = (append && Object.prototype.hasOwnProperty.call(m, np)) ? m[np] : '';
      m[np] = prev + String(content || '');
      this._emit();
    }

    remove(mount, path) {
      const m = this._getMount(mount);
      const np = normPath(path);
      if (Object.prototype.hasOwnProperty.call(m, np)) {
        delete m[np];
        this._emit();
        return true;
      }
      return false;
    }

    list(mount) {
      const m = this._getMount(mount);
      return Object.keys(m).sort().map(p => ({ path: p, size: (m[p] || '').length, content: m[p] || '' }));
    }

    // NVS Preferences
    nvsSet(ns, key, val) {
      if (!this.nvs[ns]) this.nvs[ns] = {};
      this.nvs[ns][key] = val;
      this._emit();
    }

    nvsGet(ns, key, defVal) {
      if (!this.nvs[ns] || !Object.prototype.hasOwnProperty.call(this.nvs[ns], key)) return defVal;
      return this.nvs[ns][key];
    }

    nvsRemove(ns, key) {
      if (this.nvs[ns] && Object.prototype.hasOwnProperty.call(this.nvs[ns], key)) {
        delete this.nvs[ns][key];
        this._emit();
        return true;
      }
      return false;
    }

    nvsClear(ns) {
      this.nvs[ns] = {};
      this._emit();
    }

    // Arduino File nesnesi üret
    createFileHandle(mount, path, mode) {
      const fs = this;
      const np = normPath(path);
      const isWrite = (mode === 'w' || mode === 'a' || mode === 'FILE_WRITE' || mode === 2 || mode === 3);
      const isAppend = (mode === 'a' || mode === 'FILE_APPEND' || mode === 3);

      if (isWrite && !isAppend) {
        fs.writeFile(mount, np, '', false);
      } else if (isAppend && !fs.exists(mount, np)) {
        fs.writeFile(mount, np, '', false);
      } else if (!isWrite && !fs.exists(mount, np)) {
        return { __isBuiltinObj: true, __isValidFile: false, name() { return np; }, available() { return 0; }, read() { return -1; }, readString() { return ''; }, close() {}, size() { return 0; } };
      }

      let pos = 0;
      let closed = false;
      const getBuf = () => fs.readFile(mount, np) || '';

      return {
        __isBuiltinObj: true,
        __isValidFile: true,
        name() { return np; },
        isDirectory() { return false; },
        size() { return getBuf().length; },
        position() { return pos; },
        seek(p) { pos = Math.max(0, Math.min(getBuf().length, Math.trunc(Number(p) || 0))); return true; },
        available() { return closed ? 0 : Math.max(0, getBuf().length - pos); },
        read() {
          if (closed) return -1;
          const b = getBuf();
          if (pos >= b.length) return -1;
          return b.charCodeAt(pos++);
        },
        peek() {
          if (closed) return -1;
          const b = getBuf();
          return pos < b.length ? b.charCodeAt(pos) : -1;
        },
        readString() {
          if (closed) return '';
          const b = getBuf();
          const out = b.slice(pos);
          pos = b.length;
          return out;
        },
        readStringUntil(delim) {
          if (closed) return '';
          const ch = typeof delim === 'number' ? String.fromCharCode(delim) : String(delim || '\n');
          const b = getBuf();
          const idx = b.indexOf(ch, pos);
          if (idx === -1) {
            const out = b.slice(pos);
            pos = b.length;
            return out;
          }
          const out = b.slice(pos, idx);
          pos = idx + 1;
          return out;
        },
        write(v) {
          if (closed || mode === 'r') return 0;
          const s = typeof v === 'number' ? String.fromCharCode(v & 0xff) : String(v);
          fs.writeFile(mount, np, s, true);
          pos = getBuf().length;
          return s.length;
        },
        print(v) {
          if (closed || mode === 'r') return 0;
          const s = String(v == null ? '' : v);
          fs.writeFile(mount, np, s, true);
          pos = getBuf().length;
          return s.length;
        },
        println(v) {
          return this.print((v === undefined ? '' : String(v)) + '\n');
        },
        flush() {},
        close() { closed = true; }
      };
    }
  }

  // 2. Sanal Wi-Fi, WebServer ve Çevrimdışı HTTP İstemcisi
  class VirtualNetwork {
    constructor() {
      this.listeners = [];
      this.mockEndpoints = {
        'http://api.local/weather': { code: 200, mime: 'application/json', body: '{"city":"Istanbul","temp":22.4,"humidity":58,"status":"acik"}' },
        'http://api.local/status': { code: 200, mime: 'application/json', body: '{"ok":true,"studio":"MCUBench","offline":true}' },
        'http://api.local/time': { code: 200, mime: 'application/json', body: '{"unix":1798365600,"iso":"2026-12-27T10:00:00Z"}' }
      };
      this.reset();
    }

    reset() {
      this.wifi = {
        mode: 0, // 0:OFF, 1:STA, 2:AP, 3:AP_STA
        connected: false,
        ssid: '',
        apSsid: '',
        localIP: '192.168.1.42',
        apIP: '192.168.4.1',
        rssi: -52,
        mac: '24:6F:28:DA:42:01',
        scanNetworks: [
          { ssid: 'MCUBench_WiFi', rssi: -45, enc: 3 },
          { ssid: 'Mekatronik_Lab', rssi: -62, enc: 3 },
          { ssid: 'ESP32_Misafir', rssi: -74, enc: 0 }
        ]
      };
      this.servers = []; // aktif WebServer örnekleri
      this.httpLog = []; // son 20 istek/yanıt
      this.lastBrowserResponse = null;
      this._emit();
    }

    onChange(fn) { this.listeners.push(fn); }
    _emit() {
      for (const fn of this.listeners) { try { fn(); } catch (_) {} }
    }

    registerServer(srv) {
      if (!this.servers.includes(srv)) this.servers.push(srv);
      this._emit();
    }

    unregisterServer(srv) {
      this.servers = this.servers.filter(s => s !== srv);
      this._emit();
    }

    parseUrl(rawUrl) {
      const s = String(rawUrl || '/').trim();
      let host = this.wifi.apSsid ? this.wifi.apIP : this.wifi.localIP;
      let pathWithQuery = s;
      const m = s.match(/^https?:\/\/([^/]+)(\/.*)?$/i);
      if (m) {
        host = m[1].replace(/:\d+$/, '');
        pathWithQuery = m[2] || '/';
      } else if (!s.startsWith('/') && /^[a-z0-9.-]+(:\d+)?(\/|$)/i.test(s)) {
        const idx = s.indexOf('/');
        host = (idx >= 0 ? s.slice(0, idx) : s).replace(/:\d+$/, '');
        pathWithQuery = idx >= 0 ? s.slice(idx) : '/';
      }
      const qIdx = pathWithQuery.indexOf('?');
      const path = qIdx >= 0 ? pathWithQuery.slice(0, qIdx) : pathWithQuery;
      const queryStr = qIdx >= 0 ? pathWithQuery.slice(qIdx + 1) : '';
      const params = {};
      const safeDec = (t) => { try { return decodeURIComponent(t); } catch (_) { return t; } };
      if (queryStr) {
        for (const pair of queryStr.split('&')) {
          const [k, v] = pair.split('=');
          if (k) params[safeDec(k)] = safeDec(v || '');
        }
      }
      return { host, path: path || '/', params, fullUrl: `http://${host}${pathWithQuery.startsWith('/') ? pathWithQuery : '/' + pathWithQuery}` };
    }

    // Dahili Mini Tarayıcı veya HTTPClient'tan gelen isteği canlı olarak işle
    dispatchHttpRequest(rawUrl, method, body) {
      const meth = String(method || 'GET').toUpperCase();
      const parsed = this.parseUrl(rawUrl);

      // 1. Aktif bir ESP WebServer'a mı gidiyor?
      const isLocalEsp = this.servers.length > 0 && (
        rawUrl.startsWith('/') ||
        parsed.host === this.wifi.localIP ||
        parsed.host === this.wifi.apIP ||
        parsed.host === 'esp.local' ||
        parsed.host === 'esp32.local' ||
        parsed.host === 'localhost'
      );

      if (isLocalEsp) {
        const srv = this.servers[this.servers.length - 1];
        const resp = srv._handleSyncRequest(parsed.path, meth, parsed.params, body || '');
        this.lastBrowserResponse = Object.assign({ url: parsed.fullUrl, path: parsed.path, method: meth }, resp);
        this.httpLog.unshift({ time: new Date().toLocaleTimeString(), method: meth, url: parsed.fullUrl, code: resp.code });
        if (this.httpLog.length > 20) this.httpLog.pop();
        this._emit();
        return resp;
      }

      // 2. Çevrimdışı Mock REST uç noktası mı?
      const key = parsed.fullUrl.split('?')[0];
      if (key === 'http://api.local/echo') {
        const resp = { code: 200, mime: 'application/json', body: JSON.stringify({ method: meth, params: parsed.params, body: body || '' }) };
        this.httpLog.unshift({ time: new Date().toLocaleTimeString(), method: meth, url: parsed.fullUrl, code: 200 });
        this._emit();
        return resp;
      }
      if (this.mockEndpoints[key]) {
        const resp = Object.assign({}, this.mockEndpoints[key]);
        this.httpLog.unshift({ time: new Date().toLocaleTimeString(), method: meth, url: parsed.fullUrl, code: resp.code });
        this._emit();
        return resp;
      }

      const notFound = {
        code: 404,
        mime: 'text/plain',
        body: `Çevrimdışı Sanal Ağ: '${parsed.fullUrl}' adresinde çalışan sunucu veya mock uç nokta bulunamadı.`
      };
      this.httpLog.unshift({ time: new Date().toLocaleTimeString(), method: meth, url: parsed.fullUrl, code: 404 });
      this._emit();
      return notFound;
    }
  }

  // 3. Sanal BLE GATT Sunucusu ve Tarayıcısı
  class VirtualBLE {
    constructor() {
      this.listeners = [];
      this.reset();
    }

    reset() {
      this.initialized = false;
      this.deviceName = '';
      this.advertising = false;
      this.connected = false;
      this.services = []; // { uuid, characteristics: [charObj] }
      this.log = [];
      this._emit();
    }

    onChange(fn) { this.listeners.push(fn); }
    _emit() {
      for (const fn of this.listeners) { try { fn(); } catch (_) {} }
    }

    addLog(msg) {
      this.log.unshift({ time: new Date().toLocaleTimeString(), msg });
      if (this.log.length > 25) this.log.pop();
      this._emit();
    }

    findCharacteristic(uuid) {
      const target = String(uuid || '').toLowerCase();
      for (const s of this.services) {
        for (const c of s.characteristics) {
          if (String(c.uuid).toLowerCase() === target) return c;
        }
      }
      return null;
    }

    // Stüdyo BLE panelinden bir karakteristiğe yaz
    clientWrite(uuid, newValue) {
      const ch = this.findCharacteristic(uuid);
      if (!ch) return false;
      ch._value = String(newValue);
      this.addLog(`İstemci Yazdı [${ch.uuid}]: ${ch._value}`);
      if (typeof ch._triggerOnWrite === 'function') {
        ch._triggerOnWrite();
      }
      this._emit();
      return true;
    }
  }

  DA.virtualFS = new VirtualFS();
  DA.virtualNet = new VirtualNetwork();
  DA.virtualBLE = new VirtualBLE();
  DA.VirtualFS = VirtualFS;
  DA.VirtualNetwork = VirtualNetwork;
  DA.VirtualBLE = VirtualBLE;
})(typeof window !== 'undefined' ? window : globalThis);
