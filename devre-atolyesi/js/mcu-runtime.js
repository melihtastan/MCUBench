/* Devre Atölyesi — Kooperatif Arduino / ESP C++ Sanal Makinesi ve Kütüphane Köprüsü */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  const MAX_CALL_DEPTH = 96;
  const MAX_STEPS_PER_TICK = 2500;
  const INFINITE_LOOP_WARN_STEPS = 45000;

  class Env {
    constructor(parent) {
      this.parent = parent || null;
      this.vars = Object.create(null); // name -> { value, type, isConst, isArray }
    }
    define(name, value, meta) {
      this.vars[name] = Object.assign({ value, type: 'int', isConst: false, isArray: false }, meta || {});
    }
    lookup(name) {
      let cur = this;
      while (cur) {
        if (Object.prototype.hasOwnProperty.call(cur.vars, name)) return cur.vars[name];
        cur = cur.parent;
      }
      return null;
    }
  }

  function isTruthy(v) {
    if (v == null || v === false || v === 0 || v === '') return false;
    if (v && v.__isBuiltinObj && v.__isValidFile === false) return false;
    if (v && v.__isPtr && (v.addr === 0 || v.freed)) return false;
    return true;
  }

  function decodeCharArray(arr) {
    let s = '';
    for (let i = 0; i < arr.length; i++) {
      const c = Math.trunc(Number(arr[i]) || 0);
      if (c === 0) break;
      s += String.fromCharCode(c & 0xff);
    }
    return s;
  }

  function formatPrintf(fmtStr, args) {
    let ai = 0;
    return String(fmtStr || '').replace(/%(%|([-+0 ]*)(\d*)(?:\.(\d+))?(?:l|ll|h|z)?([diuoxXfFeEgGcs]))/g, (m, full, flags, width, prec, spec) => {
      if (full === '%') return '%';
      const raw = ai < args.length ? args[ai++] : 0;
      const padZero = flags && flags.includes('0') && !(flags.includes('-'));
      const leftAlign = flags && flags.includes('-');
      const w = width ? parseInt(width, 10) : 0;
      let out = '';
      if (spec === 's') {
        out = Array.isArray(raw) ? decodeCharArray(raw) : (raw && raw.__isPtr && raw.kind === 'arr' ? decodeCharArray(raw.target.slice(raw.offset)) : String(raw == null ? '' : raw));
      } else if (spec === 'c') {
        out = typeof raw === 'string' ? raw.charAt(0) : String.fromCharCode(Math.trunc(Number(raw) || 0) & 0xff);
      } else if (spec === 'd' || spec === 'i') {
        out = String(Math.trunc(Number(raw) || 0));
      } else if (spec === 'u') {
        out = String((Math.trunc(Number(raw) || 0)) >>> 0);
      } else if (spec === 'x' || spec === 'X') {
        out = ((Math.trunc(Number(raw) || 0)) >>> 0).toString(16);
        if (spec === 'X') out = out.toUpperCase();
      } else if (spec === 'o') {
        out = ((Math.trunc(Number(raw) || 0)) >>> 0).toString(8);
      } else {
        const p = prec !== undefined ? parseInt(prec, 10) : 6;
        out = (Number(raw) || 0).toFixed(DA.clamp(p, 0, 12));
      }
      if (w > out.length) {
        const pad = (padZero ? '0' : ' ').repeat(w - out.length);
        if (leftAlign) out = out + pad;
        else if (padZero && (out.startsWith('-') || out.startsWith('+'))) out = out[0] + pad + out.slice(1);
        else out = pad + out;
      }
      return out;
    });
  }

  function formatNumberPrint(val, fmt, isChar) {
    if (val === null) return '0';
    if (val && val.__isBuiltinObj && typeof val.toString === 'function' && val.toString !== Object.prototype.toString) {
      return val.toString();
    }
    if (val && val.__isPtr) {
      if (val.kind === 'arr' && val.type === 'char') return decodeCharArray(val.target.slice(val.offset));
      return '0x' + (val.addr >>> 0).toString(16).toUpperCase();
    }
    if (Array.isArray(val)) return decodeCharArray(val);
    if (typeof val === 'boolean') return val ? '1' : '0';
    if (typeof val === 'string') return val;
    if (isChar && typeof val === 'number' && fmt === undefined) {
      return String.fromCharCode(Math.trunc(val) & 0xff);
    }
    if (typeof val !== 'number' || Number.isNaN(val)) return 'nan';
    if (fmt === undefined) {
      return Number.isInteger(val) ? String(val) : val.toFixed(2);
    }
    if (fmt && fmt.__fmtBase) {
      const b = fmt.__fmtBase;
      if (b === 16) return Math.trunc(val).toString(16).toUpperCase();
      if (b === 2) return (Math.trunc(val) >>> 0).toString(2);
      if (b === 8) return Math.trunc(val).toString(8);
      return String(Math.trunc(val));
    }
    if (fmt === 'HEX' || fmt === 16) return Math.trunc(val).toString(16).toUpperCase();
    if (fmt === 'BIN') return (Math.trunc(val) >>> 0).toString(2);
    if (fmt === 'OCT') return Math.trunc(val).toString(8);
    if (fmt === 'DEC') return String(Math.trunc(val));
    if (typeof fmt === 'number' && fmt >= 0 && fmt <= 10) return val.toFixed(fmt);
    return String(val);
  }

  function coerceType(val, typeName) {
    if (!typeName || typeName === 'auto' || typeName === 'void') return val;
    if (val === null) return null;
    if (val && (val.__isPtr || val.__isObj || val.__isStruct || val.__isBuiltinObj || val.__isLambda || val.__isFuncRef)) {
      if (typeName === 'String' && val.__isBuiltinObj && typeof val.toString === 'function' && val.toString !== Object.prototype.toString) {
        return val.toString();
      }
      return val;
    }
    if (typeName === 'String') return String(val == null ? '' : val);
    if (typeName === 'bool' || typeName === 'boolean') return isTruthy(val);
    if (typeName === 'float' || typeName === 'double') return Number(val) || 0;
    if (typeName === 'char') return typeof val === 'string' ? (val.charCodeAt(0) || 0) : (Math.trunc(Number(val) || 0) & 0xff);
    if (typeName === 'byte' || typeName === 'uint8_t') return (Math.trunc(Number(val) || 0) & 0xff) >>> 0;
    if (typeName === 'uint16_t' || typeName === 'word') return (Math.trunc(Number(val) || 0) & 0xffff) >>> 0;
    if (typeName === 'uint32_t' || typeName === 'unsigned long' || typeName === 'unsigned int' || typeName === 'size_t' || typeName === 'TickType_t' || typeName === 'UBaseType_t') {
      return (Math.trunc(Number(val) || 0)) >>> 0;
    }
    if (typeName.includes('int') || typeName.includes('long') || typeName.includes('short') || typeName === 'BaseType_t') {
      return Math.trunc(Number(val) || 0);
    }
    return val;
  }

  function defaultForType(typeName) {
    if (typeName === 'String') return '';
    if (typeName === 'bool' || typeName === 'boolean') return false;
    return 0;
  }

  // PRNG (randomSeed / random desteği için deterministik LCG)
  class SeededRng {
    constructor(seed) { this.state = (seed || 123456789) >>> 0; }
    seed(s) { this.state = (Math.trunc(Number(s)) || 1) >>> 0; }
    next() {
      this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0;
      return this.state / 4294967296;
    }
  }

  class McuVM {
    constructor(opts) {
      this.boardId = opts.boardId;
      this.boardType = opts.boardType;
      this.boardDef = DA.CATALOG[opts.boardType];
      this.simulator = opts.simulator;
      this.getCircuit = opts.getCircuit;
      this.onSerial = opts.onSerial || (() => {});
      this.onError = opts.onError || (() => {});
      this.onWarning = opts.onWarning || (() => {});

      this.running = false;
      this.virtualTimeMs = 0;
      this.sleepUntilMs = 0;
      this.serialBaud = 0;
      this.serialRxBuffer = '';
      this.serialLineBuf = '';
      this.rng = new SeededRng(Date.now() & 0xffffffff);

      this.ast = null;
      this.globalEnv = null;
      this.functions = new Map();
      this.classes = new Map();
      this.structs = new Map();
      this._staticLocals = new Map();
      this.rtosTasks = [];
      this._activeServers = [];
      this._nextAddr = 0x20000100;
      this.ledcChannels = {}; // ESP32 ledcSetup/ledcAttachPin
      this._gen = null;
      this._callDepth = 0;
      this._stepsSinceYield = 0;
      this._warnedInfinite = false;
      this._lastLine = 1;
    }

    _allocPtr(targetKind, targetObj, offset, typeName) {
      const addr = this._nextAddr;
      this._nextAddr += 16;
      return {
        __isPtr: true,
        addr,
        kind: targetKind, // 'var' | 'arr' | 'obj' | 'builtin'
        target: targetObj,
        offset: offset || 0,
        type: typeName || 'void',
        freed: false
      };
    }

    compile(source, extraTabs) {
      const parsed = DA.parseSketch(source, extraTabs);
      this.ast = parsed.ast;
      this.includes = parsed.includes;
      return parsed;
    }

    start(source, extraTabs) {
      this.stop();
      const circuit = this.getCircuit();
      const board = circuit.components.find(c => c.id === this.boardId);
      if (!board) {
        const err = new DA.McuError(1, 'Seçili mikrodenetleyici kartı devrede bulunamadı.', 'runtime');
        this.onError(err);
        return false;
      }
      if (board.props && board.props.usbPowered === false) {
        const err = new DA.McuError(1, 'Kartın USB güç beslemesi kapalı. Kodu çalıştırmak için kartın USB gücünü açın.', 'runtime');
        this.onError(err);
        return false;
      }

      try {
        this.compile(source, extraTabs);
      } catch (e) {
        this.onError(e instanceof DA.McuError ? e : new DA.McuError(1, e.message, 'syntax'));
        return false;
      }

      this.virtualTimeMs = 0;
      this.sleepUntilMs = 0;
      this.serialBaud = 0;
      this.serialLineBuf = '';
      this._callDepth = 0;
      this._stepsSinceYield = 0;
      this._warnedInfinite = false;
      this.ledcChannels = {};
      this.rtosTasks = [];
      this._activeServers = [];
      this._staticLocals = new Map();
      this._nextAddr = 0x20000100;

      if (DA.virtualNet) DA.virtualNet.reset();
      if (DA.virtualBLE) DA.virtualBLE.reset();

      // Kart pin durumlarını sıfırla
      this.simulator.ensureBoardStates(circuit);
      const bs = this.simulator.state.boards[this.boardId];
      if (bs) {
        for (const pid in bs.pinStates) {
          bs.pinStates[pid] = { mode: 'INPUT', value: 0, pwm: 0, toneFreq: 0, manual: false };
        }
        bs.servos = {};
        bs.lcds = {};
        bs.oleds = {};
        bs.builtinLed = false;
        bs.i2cOverride = null;
      }

      this.globalEnv = new Env(null);
      this.functions = new Map();
      this.structs = new Map();
      this.classes = new Map();
      this.interrupts = new Map(); // pinId -> { fnRef, mode, lastVal }
      this._pendingIsrs = [];
      this._defineBuiltins();

      this.running = true;
      this._gen = this._mainGenerator();
      return true;
    }

    stop() {
      this.running = false;
      this._gen = null;
      this.rtosTasks = [];
      if (this._activeServers && DA.virtualNet) {
        for (const srv of this._activeServers) DA.virtualNet.unregisterServer(srv);
      }
      this._activeServers = [];
      this.interrupts = new Map();
      this._pendingIsrs = [];
      const circuit = this.getCircuit && this.getCircuit();
      if (circuit && this.simulator && this.simulator.state.boards[this.boardId]) {
        const bs = this.simulator.state.boards[this.boardId];
        for (const pid in bs.pinStates) {
          bs.pinStates[pid].toneFreq = 0;
          bs.pinStates[pid].pwm = 0;
          bs.pinStates[pid].value = 0;
          bs.pinStates[pid].mode = 'INPUT';
        }
        bs.builtinLed = false;
      }
    }

    pushSerialInput(text) {
      this.serialRxBuffer += String(text || '');
    }

    resolvePinId(pinArg, line) {
      const spec = this.boardDef.mcuSpec;
      if (typeof pinArg === 'string') {
        if (spec.aliasMap[pinArg] != null) pinArg = spec.aliasMap[pinArg];
        else if (this.boardDef.pins.some(p => p.id === pinArg)) return pinArg;
      }
      const num = Math.trunc(Number(pinArg));
      if (spec.gpioMap[num]) return spec.gpioMap[num];
      if (spec.adcPins[num] != null && spec.gpioMap[spec.adcPins[num]]) return spec.gpioMap[spec.adcPins[num]];
      return null;
    }

    _defineBuiltins() {
      const spec = this.boardDef.mcuSpec;
      const g = this.globalEnv;
      const constants = {
        HIGH: 1, LOW: 0,
        INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, INPUT_PULLDOWN: 3,
        CHANGE: 1, FALLING: 2, RISING: 3,
        MSBFIRST: 1, LSBFIRST: 0,
        SPI_MODE0: 0, SPI_MODE1: 1, SPI_MODE2: 2, SPI_MODE3: 3,
        DEC: { __fmtBase: 10, valueOf() { return 10; } },
        HEX: { __fmtBase: 16, valueOf() { return 16; } },
        BIN: { __fmtBase: 2, valueOf() { return 2; } },
        OCT: { __fmtBase: 8, valueOf() { return 8; } },
        PI: Math.PI, HALF_PI: Math.PI / 2, TWO_PI: Math.PI * 2,
        DHT11: 11, DHT22: 22, AM2301: 21,
        SSD1306_SWITCHCAPVCC: 2, SSD1306_WHITE: 1, WHITE: 1, BLACK: 0, SSD1306_BLACK: 0,
        NEO_GRB: 6, NEO_RGB: 2, NEO_KHZ800: 0, NEO_KHZ400: 1,
        NO_KEY: 0,
        // Dosya modları
        FILE_READ: 'r', FILE_WRITE: 'w', FILE_APPEND: 'a',
        // FreeRTOS sabitleri
        pdTRUE: 1, pdFALSE: 0, pdPASS: 1, pdFAIL: 0,
        portMAX_DELAY: 0xffffffff, portTICK_PERIOD_MS: 1,
        // Wi-Fi & HTTP sabitleri
        WIFI_OFF: 0, WIFI_STA: 1, WIFI_AP: 2, WIFI_AP_STA: 3,
        WL_IDLE_STATUS: 0, WL_NO_SSID_AVAIL: 1, WL_CONNECTED: 3, WL_CONNECT_FAILED: 4, WL_DISCONNECTED: 6,
        HTTP_GET: 'GET', HTTP_POST: 'POST', HTTP_PUT: 'PUT', HTTP_DELETE: 'DELETE',
        // BLE sabitleri
        PROPERTY_READ: 1, PROPERTY_WRITE: 2, PROPERTY_NOTIFY: 4, PROPERTY_INDICATE: 8,
        LED_BUILTIN: spec.ledBuiltin
      };
      for (const k in constants) g.define(k, constants[k], { isConst: true });
      for (const alias in spec.aliasMap) {
        g.define(alias, spec.aliasMap[alias], { isConst: true });
      }
      // Dahili donanım & sistem nesneleri
      g.define('Serial', this._createSerialObj(''), { isConst: true, type: 'Object' });
      g.define('Wire', this._createWireObj(), { isConst: true, type: 'Object' });
      g.define('EEPROM', this._createEepromObj(), { isConst: true, type: 'Object' });
      g.define('SPI', this._createSpiObj(), { isConst: true, type: 'Object' });
      g.define('SD', this._createFsObj('sd'), { isConst: true, type: 'Object' });
      g.define('SPIFFS', this._createFsObj('spiffs'), { isConst: true, type: 'Object' });
      g.define('LittleFS', this._createFsObj('littlefs'), { isConst: true, type: 'Object' });
      g.define('WiFi', this._createWifiObj(), { isConst: true, type: 'Object' });
      g.define('BLEDevice', this._createBleDeviceObj(), { isConst: true, type: 'Object' });
      g.define('BLECharacteristic', {
        __isBuiltinObj: true,
        PROPERTY_READ: 1, PROPERTY_WRITE: 2, PROPERTY_NOTIFY: 4, PROPERTY_INDICATE: 8
      }, { isConst: true, type: 'Object' });
    }

    _createSpiObj() {
      let lastRx = 0;
      return {
        __isBuiltinObj: true,
        _begun: false,
        begin() { this._begun = true; },
        end() { this._begun = false; },
        beginTransaction() {},
        endTransaction() {},
        setBitOrder() {},
        setDataMode() {},
        setClockDivider() {},
        transfer(val) {
          const b = Math.trunc(Number(val) || 0) & 0xff;
          lastRx = b;
          return b;
        },
        transfer16(val) {
          const w = Math.trunc(Number(val) || 0) & 0xffff;
          lastRx = w;
          return w;
        },
        lastTransferred() { return lastRx; }
      };
    }

    _createFsObj(mount) {
      const vm = this;
      const fs = DA.virtualFS;
      return {
        __isBuiltinObj: true,
        _mounted: false,
        begin(csPin) {
          if (mount === 'sd' && csPin != null) {
            const pid = vm.resolvePinId(csPin, 1);
            const circuit = vm.getCircuit();
            const sdMod = circuit.components.find(c => c.type === 'sd_card_module');
            // Devrede MicroSD modülü varsa CS pini kontrol edilir; yoksa da sanal kart izin verilir
            if (sdMod) {
              const found = pid ? vm.simulator.findDeviceOnPin(circuit, vm.boardId, pid, 'sd_card', 'CS') : null;
              this._mounted = !!found;
            } else {
              this._mounted = true;
            }
          } else {
            this._mounted = true;
          }
          return this._mounted;
        },
        end() { this._mounted = false; },
        format() { if (fs) { fs.mounts[mount] = {}; fs._emit(); } return true; },
        exists(path) { return fs ? fs.exists(mount, path) : false; },
        open(path, mode) {
          return fs ? fs.createFileHandle(mount, path, mode || 'r') : { __isBuiltinObj: true, __isValidFile: false };
        },
        remove(path) { return fs ? fs.remove(mount, path) : false; },
        mkdir() { return true; },
        rmdir() { return true; },
        totalBytes() { return 1048576; },
        usedBytes() { return fs ? fs.list(mount).reduce((a, f) => a + f.size, 0) : 0; }
      };
    }

    _createIpObj(ipStr) {
      const parts = String(ipStr || '0.0.0.0').split('.').map(n => parseInt(n, 10) || 0);
      return {
        __isBuiltinObj: true,
        _str: parts.slice(0, 4).join('.'),
        toString() { return this._str; }
      };
    }

    _createWifiObj() {
      const vm = this;
      const net = DA.virtualNet;
      return {
        __isBuiltinObj: true,
        mode(m) {
          if (net) { net.wifi.mode = Number(m) || 0; net._emit(); }
          return true;
        },
        begin(ssid) {
          if (net) {
            net.wifi.ssid = String(ssid || 'MCUBench_WiFi');
            net.wifi.mode = net.wifi.mode === 2 ? 3 : 1;
            net.wifi.connected = true;
            net._emit();
          }
          return 3; // WL_CONNECTED
        },
        softAP(ssid) {
          if (net) {
            net.wifi.apSsid = String(ssid || 'ESP32_AP');
            net.wifi.mode = net.wifi.mode === 1 ? 3 : 2;
            net._emit();
          }
          return true;
        },
        disconnect() {
          if (net) { net.wifi.connected = false; net._emit(); }
          return true;
        },
        status() { return (net && net.wifi.connected) ? 3 : 6; },
        localIP() { return vm._createIpObj(net ? net.wifi.localIP : '192.168.1.42'); },
        softAPIP() { return vm._createIpObj(net ? net.wifi.apIP : '192.168.4.1'); },
        RSSI(idx) {
          if (idx !== undefined && net && net.wifi.scanNetworks[idx]) return net.wifi.scanNetworks[idx].rssi;
          return net ? net.wifi.rssi : -52;
        },
        macAddress() { return net ? net.wifi.mac : '24:6F:28:DA:42:01'; },
        scanNetworks() { return net ? net.wifi.scanNetworks.length : 0; },
        SSID(idx) {
          if (idx !== undefined && net && net.wifi.scanNetworks[idx]) return net.wifi.scanNetworks[idx].ssid;
          return net ? net.wifi.ssid : '';
        }
      };
    }

    _createBleDeviceObj() {
      const vm = this;
      const ble = DA.virtualBLE;
      const advObj = {
        __isBuiltinObj: true,
        addServiceUUID() {},
        setScanResponse() {},
        start() {
          if (ble) { ble.advertising = true; ble.addLog('BLE yayını (advertising) başlatıldı.'); }
        },
        stop() {
          if (ble) { ble.advertising = false; ble.addLog('BLE yayını durduruldu.'); }
        }
      };
      return {
        __isBuiltinObj: true,
        init(name) {
          if (ble) {
            ble.initialized = true;
            ble.deviceName = String(name || 'ESP32_BLE');
            ble.addLog(`BLE başlatıldı: ${ble.deviceName}`);
          }
        },
        getAdvertising() { return advObj; },
        startAdvertising() { advObj.start(); },
        createServer() {
          return {
            __isBuiltinObj: true,
            setCallbacks() {},
            createService(uuid) {
              const svcData = { uuid: String(uuid), characteristics: [] };
              if (ble) { ble.services.push(svcData); ble._emit(); }
              return {
                __isBuiltinObj: true,
                start() { if (ble) ble.addLog(`BLE Servisi başlatıldı: ${svcData.uuid}`); },
                createCharacteristic(cUuid, props) {
                  const charObj = {
                    __isBuiltinObj: true,
                    uuid: String(cUuid),
                    props: Number(props) || 7,
                    _value: '',
                    _notifyCount: 0,
                    _cbObj: null,
                    _triggerOnWrite() {
                      if (!this._cbObj) return;
                      if (this._cbObj.__isObj && this._cbObj.__methods && this._cbObj.__methods.onWrite) {
                        vm._invokeMethodSync(this._cbObj, 'onWrite', [vm._allocPtr('builtin', this, 0, 'BLECharacteristic')]);
                      } else if (this._cbObj.__isLambda || this._cbObj.__isFuncRef) {
                        vm._invokeCallableSync(this._cbObj, [this._value]);
                      }
                    },
                    setValue(v) {
                      this._value = String(v == null ? '' : v);
                      if (ble) ble._emit();
                    },
                    getValue() { return this._value; },
                    notify() {
                      this._notifyCount++;
                      if (ble) ble.addLog(`BLE Bildirim [${this.uuid}]: ${this._value}`);
                    },
                    setCallbacks(cb) { this._cbObj = cb && cb.__isPtr ? cb.target : cb; },
                    addDescriptor() {}
                  };
                  svcData.characteristics.push(charObj);
                  if (ble) ble._emit();
                  return vm._allocPtr('builtin', charObj, 0, 'BLECharacteristic');
                }
              };
            }
          };
        }
      };
    }

    _createEepromObj() {
      const storageKey = 'devre_atolyesi_eeprom_' + this.boardId;
      let mem = new Array(512).fill(255);
      try {
        if (typeof localStorage !== 'undefined') {
          const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
          if (Array.isArray(saved) && saved.length === 512) mem = saved;
        }
      } catch (_) {}
      const persist = () => {
        try {
          if (typeof localStorage !== 'undefined') localStorage.setItem(storageKey, JSON.stringify(mem));
        } catch (_) {}
      };
      return {
        __isBuiltinObj: true,
        begin() { return true; },
        commit() { persist(); return true; },
        length() { return mem.length; },
        read(addr) {
          const a = Math.trunc(Number(addr) || 0);
          return (a >= 0 && a < mem.length) ? mem[a] : 255;
        },
        write(addr, val) {
          const a = Math.trunc(Number(addr) || 0);
          if (a >= 0 && a < mem.length) {
            mem[a] = Math.trunc(Number(val) || 0) & 0xff;
            persist();
          }
        },
        update(addr, val) {
          const b = Math.trunc(Number(val) || 0) & 0xff;
          if (this.read(addr) !== b) this.write(addr, b);
        },
        put(addr, val) {
          const a = Math.trunc(Number(addr) || 0);
          if (!this._typedSlots) this._typedSlots = new Map();
          if (val && (val.__isStruct || val.__isObj)) {
            this._typedSlots.set(a, DA.deepClone(val));
            this.write(a, 1);
            return;
          }
          if (typeof val === 'number' && !Number.isInteger(val)) {
            this._typedSlots.set(a, val);
            const buf = new ArrayBuffer(4);
            new DataView(buf).setFloat32(0, val, true);
            const u8 = new Uint8Array(buf);
            for (let i = 0; i < 4; i++) this.write(a + i, u8[i]);
            return;
          }
          const n = Math.trunc(Number(val) || 0);
          this._typedSlots.set(a, n);
          this.write(a, n & 0xff);
          this.write(a + 1, (n >> 8) & 0xff);
          this.write(a + 2, (n >> 16) & 0xff);
          this.write(a + 3, (n >> 24) & 0xff);
        },
        get(addr, target) {
          const a = Math.trunc(Number(addr) || 0);
          if (this._typedSlots && this._typedSlots.has(a)) {
            const saved = this._typedSlots.get(a);
            if (saved && (saved.__isStruct || saved.__isObj)) {
              const cloned = DA.deepClone(saved);
              if (target && (target.__isStruct || target.__isObj)) {
                Object.assign(target, cloned);
                return target;
              }
              return cloned;
            }
            return saved;
          }
          return (this.read(a) | (this.read(a + 1) << 8) | (this.read(a + 2) << 16) | (this.read(a + 3) << 24));
        }
      };
    }

    _emitSerialText(str, prefix) {
      const s = String(str);
      const bs = this.simulator.state.boards[this.boardId];
      if (bs) {
        bs.txBlink = true;
        bs.txBlinkUntil = this.simulator.simTimeMs + 120;
      }
      this.onSerial({ text: (prefix || '') + s, timeMs: Math.floor(this.virtualTimeMs) });
    }

    _createSerialObj(prefix, isolated) {
      const vm = this;
      let localRx = '';
      let localBaud = 9600;
      const getRx = () => (isolated ? localRx : vm.serialRxBuffer);
      const setRx = (v) => { if (isolated) localRx = v; else vm.serialRxBuffer = v; };
      return {
        __isBuiltinObj: true,
        __isSerialObj: true,
        begin(baud) {
          const b = Number(baud) || 9600;
          if (isolated) localBaud = b;
          else vm.serialBaud = b;
        },
        print(val, fmt) {
          const isCh = !!(this.__nextArgIsChar);
          this.__nextArgIsChar = false;
          vm._emitSerialText(formatNumberPrint(val, fmt, isCh), prefix);
        },
        println(val, fmt) {
          const isCh = !!(this.__nextArgIsChar);
          this.__nextArgIsChar = false;
          const txt = val === undefined ? '\n' : formatNumberPrint(val, fmt, isCh) + '\n';
          vm._emitSerialText(txt, prefix);
        },
        write(val, len) {
          let txt = '';
          if (typeof val === 'string') txt = len != null ? val.slice(0, Number(len)) : val;
          else if (Array.isArray(val)) txt = decodeCharArray(len != null ? val.slice(0, Number(len)) : val);
          else if (typeof val === 'number') txt = String.fromCharCode(Math.trunc(val) & 0xff);
          else txt = String(val == null ? '' : val);
          vm._emitSerialText(txt, prefix);
          return txt.length;
        },
        printf(fmt, ...rest) {
          const txt = formatPrintf(fmt, rest);
          vm._emitSerialText(txt, prefix);
          return txt.length;
        },
        available() { return getRx().length; },
        read() {
          const rx = getRx();
          if (!rx.length) return -1;
          const code = rx.charCodeAt(0);
          setRx(rx.slice(1));
          return code;
        },
        peek() {
          const rx = getRx();
          return rx.length ? rx.charCodeAt(0) : -1;
        },
        readString() {
          const out = getRx();
          setRx('');
          return out;
        },
        readStringUntil(delim) {
          const rx = getRx();
          const ch = typeof delim === 'number' ? String.fromCharCode(delim) : String(delim || '\n');
          const idx = rx.indexOf(ch);
          if (idx === -1) {
            setRx('');
            return rx;
          }
          const out = rx.slice(0, idx);
          setRx(rx.slice(idx + 1));
          return out;
        },
        parseInt() {
          const rx = getRx();
          const m = rx.match(/^\s*([-+]?\d+)/);
          if (!m) return 0;
          setRx(rx.slice(m[0].length));
          return parseInt(m[1], 10);
        },
        parseFloat() {
          const rx = getRx();
          const m = rx.match(/^\s*([-+]?\d*\.?\d+)/);
          if (!m) return 0;
          setRx(rx.slice(m[0].length));
          return parseFloat(m[1]);
        },
        flush() {},
        _pushLocalRx(s) { if (isolated) localRx += String(s || ''); }
      };
    }

    _createWireObj() {
      const vm = this;
      const defaultAddrMap = {
        lcd_16x2_i2c: 0x27,
        oled_ssd1306: 0x3c,
        bmp280: 0x76,
        mpu6050: 0x68
      };
      const findDevAtAddr = (addr) => {
        const circuit = vm.getCircuit();
        const allI2C = vm.simulator.findAllI2CDevices ? vm.simulator.findAllI2CDevices(circuit, vm.boardId) : [];
        for (const dev of allI2C) {
          const rawAddr = (dev.props && dev.props.i2cAddr) ? parseInt(String(dev.props.i2cAddr), 16) : defaultAddrMap[dev.type];
          if (rawAddr === addr) return dev;
        }
        return null;
      };
      return {
        __isBuiltinObj: true,
        _rx: [],
        _txAddr: -1,
        _lastReg: 0,
        begin(sda, scl) {
          const bs = vm.simulator.state.boards[vm.boardId];
          if (bs && sda != null && scl != null) {
            const sdaId = vm.resolvePinId(sda, 1);
            const sclId = vm.resolvePinId(scl, 1);
            if (sdaId && sclId) bs.i2cOverride = { sda: sdaId, scl: sclId };
          }
        },
        beginTransmission(addr) { this._txAddr = Math.trunc(Number(addr) || 0) & 0x7f; },
        write(b) { this._lastReg = Math.trunc(Number(b) || 0) & 0xff; return 1; },
        endTransmission() {
          return findDevAtAddr(this._txAddr) ? 0 : 2;
        },
        requestFrom(addr, qty) {
          const targetAddr = Math.trunc(Number(addr) || 0) & 0x7f;
          const n = Math.max(0, Math.min(32, Math.trunc(Number(qty) || 0)));
          const dev = findDevAtAddr(targetAddr);
          this._rx = [];
          if (!dev || n <= 0) return 0;
          if (dev.type === 'mpu6050' && this._lastReg === 0x75) {
            this._rx.push(0x68);
          } else if (dev.type === 'bmp280' && this._lastReg === 0xd0) {
            this._rx.push(0x58);
          } else if (dev.type === 'mpu6050') {
            const pitch = Number((dev.props && dev.props.pitch) || 0);
            const roll = Number((dev.props && dev.props.roll) || 0);
            const ax = Math.round(Math.sin(pitch * Math.PI / 180) * 16384);
            const ay = Math.round(Math.sin(roll * Math.PI / 180) * 16384);
            const az = Math.round(Math.cos(pitch * Math.PI / 180) * 16384);
            const words = [ax, ay, az, 0, 0, 0, 0];
            for (const w of words) {
              this._rx.push((w >> 8) & 0xff, w & 0xff);
            }
          }
          while (this._rx.length < n) this._rx.push(0);
          if (this._rx.length > n) this._rx = this._rx.slice(0, n);
          return this._rx.length;
        },
        available() { return this._rx.length; },
        read() { return this._rx.length ? this._rx.shift() : 0; }
      };
    }

    _createLibInstance(className, args, line) {
      const vm = this;

      if (className === 'Servo') {
        const inst = {
          __isBuiltinObj: true,
          _pinId: null,
          _angle: 90,
          attach(pin) {
            const pid = vm.resolvePinId(pin, line);
            if (!pid) {
              vm.onWarning(`Satır ${line}: Servo.attach(${pin}) için geçerli kart pini bulunamadı.`);
              return 0;
            }
            this._pinId = pid;
            const bs = vm.simulator.state.boards[vm.boardId];
            if (bs) {
              bs.pinStates[pid].mode = 'OUTPUT';
              bs.servos[pid] = this._angle;
            }
            return 1;
          },
          write(angle) {
            this._angle = DA.clamp(Math.round(Number(angle) || 0), 0, 180);
            const bs = vm.simulator.state.boards[vm.boardId];
            if (bs && this._pinId) bs.servos[this._pinId] = this._angle;
          },
          writeMicroseconds(us) {
            const clamped = DA.clamp(Number(us) || 1500, 544, 2400);
            const deg = Math.round(((clamped - 544) / (2400 - 544)) * 180);
            this.write(deg);
          },
          read() { return this._angle; },
          attached() { return this._pinId != null; },
          detach() {
            const bs = vm.simulator.state.boards[vm.boardId];
            if (bs && this._pinId) delete bs.servos[this._pinId];
            this._pinId = null;
          }
        };
        return inst;
      }

      if (className === 'DHT') {
        const pinNum = args[0];
        const pinId = vm.resolvePinId(pinNum, line);
        return {
          __isBuiltinObj: true,
          _pinId: pinId,
          begin() {},
          readTemperature(isF) {
            const dev = vm.simulator.findDeviceOnPin(vm.getCircuit(), vm.boardId, this._pinId, 'dht', 'DATA');
            if (!dev) return NaN;
            const c = Number(dev.props && dev.props.temperature != null ? dev.props.temperature : 24.5);
            return isF ? (c * 1.8 + 32) : c;
          },
          readHumidity() {
            const dev = vm.simulator.findDeviceOnPin(vm.getCircuit(), vm.boardId, this._pinId, 'dht', 'DATA');
            if (!dev) return NaN;
            return Number(dev.props && dev.props.humidity != null ? dev.props.humidity : 50);
          },
          computeHeatIndex(t, h, isF) {
            return Number(t) + 0.05 * (Number(h) - 50);
          }
        };
      }

      if (className === 'NewPing' || className === 'Ultrasonic') {
        const trigId = vm.resolvePinId(args[0], line);
        const echoId = vm.resolvePinId(args[1] != null ? args[1] : args[0], line);
        const maxDist = args[2] != null ? Number(args[2]) : 400;
        const readCm = () => {
          const circuit = vm.getCircuit();
          const dev = vm.simulator.findDeviceOnPin(circuit, vm.boardId, echoId, 'hcsr04', 'ECHO')
            || vm.simulator.findDeviceOnPin(circuit, vm.boardId, trigId, 'hcsr04', 'TRIG');
          if (!dev) return 0;
          const d = Number(dev.props && dev.props.distanceCm != null ? dev.props.distanceCm : 45);
          return d > maxDist ? 0 : Math.round(d);
        };
        return {
          __isBuiltinObj: true,
          ping_cm() { return readCm(); },
          read() { return readCm(); },
          ping() { return Math.round(readCm() * 58.2); }
        };
      }

      if (className === 'LiquidCrystal_I2C' || className === 'LiquidCrystal') {
        const isI2C = className === 'LiquidCrystal_I2C';
        const cols = isI2C ? (Number(args[1]) || 16) : 16;
        const rows = isI2C ? (Number(args[2]) || 2) : 2;
        const rsPinId = !isI2C ? vm.resolvePinId(args[0], line) : null;
        const inst = {
          __isBuiltinObj: true,
          _cols: cols,
          _rows: rows,
          _cx: 0,
          _cy: 0,
          _backlight: true,
          _lines: [' '.repeat(cols), ' '.repeat(cols)],
          _flush() {
            const circuit = vm.getCircuit();
            const bs = vm.simulator.state.boards[vm.boardId];
            if (!bs) return;
            let targets = [];
            if (isI2C) {
              targets = vm.simulator.findI2CDevices(circuit, vm.boardId, 'lcd_i2c');
            } else if (rsPinId) {
              const dev = vm.simulator.findDeviceOnPin(circuit, vm.boardId, rsPinId, 'lcd_parallel', 'RS');
              if (dev) targets = [dev];
            }
            for (const t of targets) {
              bs.lcds[t.id] = { lines: this._lines.slice(), backlight: this._backlight };
            }
          },
          init() { this._flush(); },
          begin(c, r) {
            if (c) this._cols = Number(c);
            if (r) this._rows = Number(r);
            this._flush();
          },
          backlight() { this._backlight = true; this._flush(); },
          noBacklight() { this._backlight = false; this._flush(); },
          clear() {
            this._lines = [' '.repeat(this._cols), ' '.repeat(this._cols)];
            this._cx = 0; this._cy = 0;
            this._flush();
          },
          home() { this._cx = 0; this._cy = 0; },
          setCursor(c, r) {
            this._cx = DA.clamp(Math.trunc(Number(c) || 0), 0, this._cols - 1);
            this._cy = DA.clamp(Math.trunc(Number(r) || 0), 0, this._rows - 1);
          },
          print(val, fmt) {
            const isCh = !!(this.__nextArgIsChar);
            this.__nextArgIsChar = false;
            const txt = formatNumberPrint(val, fmt, isCh);
            const row = this._lines[this._cy] || ' '.repeat(this._cols);
            const chars = row.padEnd(this._cols, ' ').split('');
            for (let i = 0; i < txt.length && this._cx < this._cols; i++) {
              chars[this._cx++] = txt[i];
            }
            this._lines[this._cy] = chars.join('');
            this._flush();
          },
          write(val) {
            const ch = typeof val === 'string' ? val.charAt(0) : String.fromCharCode(Math.trunc(Number(val) || 0) & 0xff);
            this.print(ch);
            return 1;
          },
          println(val, fmt) {
            if (val !== undefined) this.print(val, fmt);
            this._cx = 0;
            this._cy = Math.min(this._rows - 1, this._cy + 1);
          }
        };
        return inst;
      }

      if (className === 'Adafruit_SSD1306') {
        const inst = {
          __isBuiltinObj: true,
          _cx: 0,
          _cy: 0,
          _textSize: 1,
          _buf: [],
          begin() { return true; },
          clearDisplay() { this._buf = []; this._cx = 0; this._cy = 0; },
          setTextSize(s) { this._textSize = DA.clamp(Number(s) || 1, 1, 4); },
          setTextColor() {},
          setCursor(x, y) { this._cx = Number(x) || 0; this._cy = Number(y) || 0; },
          print(val, fmt) {
            const isCh = !!(this.__nextArgIsChar);
            this.__nextArgIsChar = false;
            const txt = formatNumberPrint(val, fmt, isCh);
            this._buf.push({ op: 'text', x: this._cx, y: this._cy, size: this._textSize, text: txt });
            this._cx += txt.length * 6 * this._textSize;
          },
          write(val) {
            const ch = typeof val === 'string' ? val.charAt(0) : String.fromCharCode(Math.trunc(Number(val) || 0) & 0xff);
            this.print(ch);
            return 1;
          },
          println(val, fmt) {
            if (val !== undefined) this.print(val, fmt);
            this._cx = 0;
            this._cy += 9 * this._textSize;
          },
          drawPixel(x, y) { this._buf.push({ op: 'pixel', x: Number(x), y: Number(y) }); },
          drawLine(x1, y1, x2, y2) { this._buf.push({ op: 'line', x1: Number(x1), y1: Number(y1), x2: Number(x2), y2: Number(y2) }); },
          drawRect(x, y, w, h) { this._buf.push({ op: 'rect', x: Number(x), y: Number(y), w: Number(w), h: Number(h), fill: false }); },
          fillRect(x, y, w, h) { this._buf.push({ op: 'rect', x: Number(x), y: Number(y), w: Number(w), h: Number(h), fill: true }); },
          drawCircle(x, y, r) { this._buf.push({ op: 'circle', x: Number(x), y: Number(y), r: Number(r), fill: false }); },
          fillCircle(x, y, r) { this._buf.push({ op: 'circle', x: Number(x), y: Number(y), r: Number(r), fill: true }); },
          display() {
            const circuit = vm.getCircuit();
            const bs = vm.simulator.state.boards[vm.boardId];
            if (!bs) return;
            const oleds = vm.simulator.findI2CDevices(circuit, vm.boardId, 'oled_ssd1306');
            for (const o of oleds) {
              bs.oleds[o.id] = { drawList: this._buf.slice() };
            }
          }
        };
        return inst;
      }

      if (className === 'SoftwareSerial') {
        return vm._createSerialObj('[SoftSerial] ', true);
      }

      if (className === 'Stepper') {
        const stepsPerRev = Math.max(1, Number(args[0]) || 200);
        const p1 = vm.resolvePinId(args[1], line);
        return {
          __isBuiltinObj: true,
          _rpm: 30,
          setSpeed(rpm) { this._rpm = Math.max(1, Number(rpm) || 30); },
          step(steps) {
            const deltaDeg = (Number(steps) || 0) * (360 / stepsPerRev);
            const circuit = vm.getCircuit();
            const dev = p1 && vm.simulator.findDeviceOnPin(circuit, vm.boardId, p1, 'stepper');
            if (dev) {
              const prev = vm.simulator.state.components[dev.id] || { angle: 0 };
              vm.simulator.state.components[dev.id] = { angle: ((prev.angle || 0) + deltaDeg) % 360 };
            }
          }
        };
      }

      if (className === 'Adafruit_NeoPixel') {
        const count = Math.max(1, Math.min(64, Math.trunc(Number(args[0]) || 8)));
        const pinId = vm.resolvePinId(args[1], line);
        const pixels = Array.from({ length: count }, () => [0, 0, 0]);
        let brightness = 255;
        const packColor = (r, g, b) => ((Math.trunc(r) & 0xff) << 16) | ((Math.trunc(g) & 0xff) << 8) | (Math.trunc(b) & 0xff);
        return {
          __isBuiltinObj: true,
          begin() {},
          numPixels() { return count; },
          setBrightness(b) { brightness = DA.clamp(Math.trunc(Number(b) || 0), 0, 255); },
          Color(r, g, b) { return packColor(r, g, b); },
          ColorHSV(hue) {
            const h = ((Number(hue) || 0) % 65536 + 65536) % 65536 / 65536 * 6;
            const i = Math.floor(h), f = h - i;
            const q = Math.round(255 * (1 - f)), t = Math.round(255 * f);
            const tbl = [[255, t, 0], [q, 255, 0], [0, 255, t], [0, q, 255], [t, 0, 255], [255, 0, q]];
            const c = tbl[i % 6];
            return packColor(c[0], c[1], c[2]);
          },
          setPixelColor(idx, rOrCol, g, b) {
            const i = Math.trunc(Number(idx) || 0);
            if (i < 0 || i >= count) return;
            if (g === undefined) {
              const col = Math.trunc(Number(rOrCol) || 0);
              pixels[i] = [(col >> 16) & 0xff, (col >> 8) & 0xff, col & 0xff];
            } else {
              pixels[i] = [Math.trunc(rOrCol) & 0xff, Math.trunc(g) & 0xff, Math.trunc(b) & 0xff];
            }
          },
          fill(col, first, cnt) {
            const s = Math.max(0, Math.trunc(Number(first) || 0));
            const n = cnt != null ? Math.trunc(Number(cnt)) : (count - s);
            for (let i = s; i < Math.min(count, s + n); i++) this.setPixelColor(i, col);
          },
          clear() {
            for (let i = 0; i < count; i++) pixels[i] = [0, 0, 0];
          },
          show() {
            const circuit = vm.getCircuit();
            const dev = pinId && vm.simulator.findDeviceOnPin(circuit, vm.boardId, pinId, ['ws2812', 'ws2812_strip'], 'DIN');
            if (!dev) return;
            const scale = brightness / 255;
            const colors = pixels.map(([r, g, b]) => `rgb(${Math.round(r * scale)},${Math.round(g * scale)},${Math.round(b * scale)})`);
            vm.simulator.state.components[dev.id] = {
              color: colors[0] || '#334155',
              pixels: colors
            };
          }
        };
      }

      if (className === 'Keypad') {
        return {
          __isBuiltinObj: true,
          getKey() {
            const circuit = vm.getCircuit();
            const kp = circuit.components.find(c => c.type === 'keypad_4x4');
            if (!kp || !kp.props || !kp.props.queuedKey) return 0;
            const ch = String(kp.props.queuedKey);
            kp.props.queuedKey = '';
            return ch.charCodeAt(0) || 0;
          }
        };
      }

      if (className === 'Adafruit_BMP280') {
        const getDev = () => {
          const list = vm.simulator.findI2CDevices(vm.getCircuit(), vm.boardId, 'i2c_sensor');
          return list.find(c => c.type === 'bmp280') || null;
        };
        return {
          __isBuiltinObj: true,
          begin() { return !!getDev(); },
          readTemperature() {
            const d = getDev();
            return d ? Number((d.props && d.props.temperature != null) ? d.props.temperature : 23.0) : NaN;
          },
          readPressure() {
            const d = getDev();
            return d ? Number((d.props && d.props.pressureHpa != null) ? d.props.pressureHpa : 1013) * 100 : NaN;
          },
          readAltitude(seaLevelHpa) {
            const p = this.readPressure() / 100;
            if (Number.isNaN(p)) return NaN;
            const sl = Number(seaLevelHpa) || 1013.25;
            return 44330 * (1 - Math.pow(p / sl, 0.1903));
          }
        };
      }

      if (className === 'MPU6050') {
        const getDev = () => {
          const list = vm.simulator.findI2CDevices(vm.getCircuit(), vm.boardId, 'i2c_sensor');
          return list.find(c => c.type === 'mpu6050') || null;
        };
        return {
          __isBuiltinObj: true,
          initialize() {},
          begin() { return !!getDev(); },
          testConnection() { return !!getDev(); },
          getPitch() {
            const d = getDev();
            return d ? Number((d.props && d.props.pitch) || 0) : 0;
          },
          getRoll() {
            const d = getDev();
            return d ? Number((d.props && d.props.roll) || 0) : 0;
          },
          getAccelX() { return Math.round(Math.sin(this.getPitch() * Math.PI / 180) * 16384); },
          getAccelY() { return Math.round(Math.sin(this.getRoll() * Math.PI / 180) * 16384); },
          getAccelZ() { return Math.round(Math.cos(this.getPitch() * Math.PI / 180) * 16384); },
          getAcceleration(axPtr, ayPtr, azPtr) {
            const setP = (p, v) => { if (p && p.__isPtr) vm._derefLValue(p, line).set(v); };
            setP(axPtr, this.getAccelX());
            setP(ayPtr, this.getAccelY());
            setP(azPtr, this.getAccelZ());
          },
          getRotation(gxPtr, gyPtr, gzPtr) {
            const setP = (p, v) => { if (p && p.__isPtr) vm._derefLValue(p, line).set(v); };
            setP(gxPtr, 0); setP(gyPtr, 0); setP(gzPtr, 0);
          },
          getMotion6(axPtr, ayPtr, azPtr, gxPtr, gyPtr, gzPtr) {
            this.getAcceleration(axPtr, ayPtr, azPtr);
            this.getRotation(gxPtr, gyPtr, gzPtr);
          }
        };
      }

      if (className === 'OneWire') {
        const pinId = vm.resolvePinId(args[0], line);
        return { __isBuiltinObj: true, _oneWirePinId: pinId };
      }

      if (className === 'DallasTemperature') {
        let ow = args[0];
        if (ow && ow.__isPtr) ow = ow.kind === 'var' ? ow.target.value : ow.target;
        const pinId = ow && ow._oneWirePinId ? ow._oneWirePinId : null;
        let lastTemps = [];
        return {
          __isBuiltinObj: true,
          begin() {},
          getDeviceCount() {
            const circuit = vm.getCircuit();
            const nl = vm.simulator.state.netlist;
            if (!pinId || !nl) return 0;
            const netId = nl.pinToNet.get(`${vm.boardId}:${pinId}`);
            if (!netId) return 0;
            const net = nl.netById.get(netId);
            if (!net) return 0;
            let count = 0;
            for (const m of net.members) {
              if (m.compId === vm.boardId) continue;
              const c = circuit.components.find(x => x.id === m.compId);
              if (c && c.type === 'ds18b20' && m.pinId === 'DATA') count++;
            }
            return count;
          },
          requestTemperatures() {
            lastTemps = [];
            const circuit = vm.getCircuit();
            const nl = vm.simulator.state.netlist;
            if (!pinId || !nl) return;
            const netId = nl.pinToNet.get(`${vm.boardId}:${pinId}`);
            if (!netId) return;
            const net = nl.netById.get(netId);
            if (!net) return;
            const seen = new Set();
            for (const m of net.members) {
              if (m.compId === vm.boardId || seen.has(m.compId)) continue;
              const c = circuit.components.find(x => x.id === m.compId);
              if (c && c.type === 'ds18b20' && m.pinId === 'DATA') {
                seen.add(c.id);
                lastTemps.push(Number((c.props && c.props.temperature != null) ? c.props.temperature : 25.0));
              }
            }
          },
          getTempCByIndex(idx) {
            const i = Math.trunc(Number(idx) || 0);
            return (i >= 0 && i < lastTemps.length) ? lastTemps[i] : -127.0;
          },
          getTempFByIndex(idx) {
            const c = this.getTempCByIndex(idx);
            return c === -127.0 ? -196.6 : (c * 1.8 + 32);
          }
        };
      }

      if (className === 'TM1637Display') {
        const clkId = vm.resolvePinId(args[0], line);
        const dioId = vm.resolvePinId(args[1], line);
        const pushText = (txt) => {
          const circuit = vm.getCircuit();
          const dev = (clkId && vm.simulator.findDeviceOnPin(circuit, vm.boardId, clkId, 'tm1637', 'CLK'))
            || (dioId && vm.simulator.findDeviceOnPin(circuit, vm.boardId, dioId, 'tm1637', 'DIO'));
          if (dev) {
            vm.simulator.state.components[dev.id] = { text: txt };
          }
        };
        const fmt4 = (num, leadingZero) => {
          const n = Math.trunc(Number(num) || 0);
          if (leadingZero) {
            if (n < 0) return '-' + String(Math.abs(n)).padStart(3, '0').slice(-3);
            return String(n).padStart(4, '0').slice(-4);
          }
          return String(n).padStart(4, ' ').slice(-4);
        };
        return {
          __isBuiltinObj: true,
          setBrightness() {},
          clear() { pushText('    '); },
          showNumberDec(num, leadingZero) {
            pushText(fmt4(num, leadingZero));
          },
          showNumberDecEx(num, dots, leadingZero) {
            const s = fmt4(num, leadingZero);
            pushText(dots ? (s.slice(0, 2) + ':' + s.slice(2)) : s);
          }
        };
      }

      if (className === 'File') {
        return { __isBuiltinObj: true, __isValidFile: false, name() { return ''; }, available() { return 0; }, read() { return -1; }, readString() { return ''; }, close() {} };
      }

      if (className === 'SPISettings') {
        return { __isBuiltinObj: true, clock: args[0] || 4000000, bitOrder: args[1] || 1, dataMode: args[2] || 0 };
      }

      if (className === 'IPAddress') {
        const ip = args.length >= 4 ? `${args[0]}.${args[1]}.${args[2]}.${args[3]}` : '0.0.0.0';
        return vm._createIpObj(ip);
      }

      if (className === 'Preferences') {
        const fs = DA.virtualFS;
        let ns = 'default';
        let ro = false;
        return {
          __isBuiltinObj: true,
          begin(name, readOnly) { ns = String(name || 'default'); ro = !!readOnly; return true; },
          end() {},
          clear() { if (!ro && fs) fs.nvsClear(ns); return true; },
          remove(key) { return (!ro && fs) ? fs.nvsRemove(ns, String(key)) : false; },
          isKey(key) { return fs && fs.nvs[ns] ? Object.prototype.hasOwnProperty.call(fs.nvs[ns], String(key)) : false; },
          putInt(k, v) { if (!ro && fs) fs.nvsSet(ns, String(k), Math.trunc(Number(v) || 0)); return 4; },
          getInt(k, d) { return fs ? Number(fs.nvsGet(ns, String(k), d || 0)) : (d || 0); },
          putUInt(k, v) { if (!ro && fs) fs.nvsSet(ns, String(k), (Math.trunc(Number(v) || 0)) >>> 0); return 4; },
          getUInt(k, d) { return fs ? (Number(fs.nvsGet(ns, String(k), d || 0)) >>> 0) : (d || 0); },
          putFloat(k, v) { if (!ro && fs) fs.nvsSet(ns, String(k), Number(v) || 0); return 4; },
          getFloat(k, d) { return fs ? Number(fs.nvsGet(ns, String(k), d || 0)) : (d || 0); },
          putBool(k, v) { if (!ro && fs) fs.nvsSet(ns, String(k), !!v); return 1; },
          getBool(k, d) { return fs ? Boolean(fs.nvsGet(ns, String(k), !!d)) : !!d; },
          putString(k, v) { const s = String(v == null ? '' : v); if (!ro && fs) fs.nvsSet(ns, String(k), s); return s.length; },
          getString(k, d) { return fs ? String(fs.nvsGet(ns, String(k), d != null ? d : '')) : String(d || ''); }
        };
      }

      if (className === 'WebServer' || className === 'ESP8266WebServer') {
        const port = Number(args[0]) || 80;
        const srv = {
          __isBuiltinObj: true,
          _port: port,
          _routes: [], // { path, method, handler }
          _notFound: null,
          _curReq: { path: '/', method: 'GET', params: {}, body: '' },
          _lastResp: null,
          on(path, methodOrHandler, maybeHandler) {
            const p = String(path || '/');
            const handler = maybeHandler !== undefined ? maybeHandler : methodOrHandler;
            const method = maybeHandler !== undefined ? String(methodOrHandler || 'ANY').toUpperCase() : 'ANY';
            this._routes.push({ path: p, method, handler });
          },
          onNotFound(handler) { this._notFound = handler; },
          begin() {
            if (DA.virtualNet) DA.virtualNet.registerServer(this);
            vm._activeServers.push(this);
          },
          stop() {
            if (DA.virtualNet) DA.virtualNet.unregisterServer(this);
          },
          handleClient() {},
          send(code, mime, body) {
            this._lastResp = {
              code: Number(code) || 200,
              mime: String(mime || 'text/html'),
              body: String(body == null ? '' : body)
            };
          },
          uri() { return this._curReq.path; },
          hasArg(name) { return Object.prototype.hasOwnProperty.call(this._curReq.params, String(name)); },
          arg(name) {
            if (name === 'plain') return this._curReq.body || '';
            return this._curReq.params[String(name)] || '';
          },
          args() { return Object.keys(this._curReq.params).length; },
          argName(i) { return Object.keys(this._curReq.params)[Math.trunc(Number(i) || 0)] || ''; },
          _handleSyncRequest(path, method, params, body) {
            this._curReq = { path, method, params: params || {}, body: body || '' };
            this._lastResp = null;
            const match = this._routes.find(r => r.path === path && (r.method === 'ANY' || r.method === method));
            const handler = match ? match.handler : this._notFound;
            if (handler) {
              vm._invokeCallableSync(handler, []);
              vm.simulator.step(vm.getCircuit(), 0);
            }
            if (this._lastResp) return this._lastResp;
            return { code: 404, mime: 'text/plain', body: `404 Bulunamadı: ${path}` };
          }
        };
        return srv;
      }

      if (className === 'HTTPClient') {
        let targetUrl = '';
        let lastBody = '';
        return {
          __isBuiltinObj: true,
          begin(urlOrClient, maybeUrl) {
            targetUrl = String(maybeUrl !== undefined ? maybeUrl : urlOrClient || '');
            return true;
          },
          addHeader() {},
          GET() {
            const resp = DA.virtualNet ? DA.virtualNet.dispatchHttpRequest(targetUrl, 'GET', '') : { code: -1, body: '' };
            lastBody = resp.body || '';
            return resp.code;
          },
          POST(payload) {
            const resp = DA.virtualNet ? DA.virtualNet.dispatchHttpRequest(targetUrl, 'POST', String(payload || '')) : { code: -1, body: '' };
            lastBody = resp.body || '';
            return resp.code;
          },
          PUT(payload) {
            const resp = DA.virtualNet ? DA.virtualNet.dispatchHttpRequest(targetUrl, 'PUT', String(payload || '')) : { code: -1, body: '' };
            lastBody = resp.body || '';
            return resp.code;
          },
          getString() { return lastBody; },
          end() { targetUrl = ''; }
        };
      }

      if (className === 'BLECharacteristicCallbacks' || className === 'BLEServerCallbacks' || className === 'BLEServer' || className === 'BLEService' || className === 'BLECharacteristic' || className === 'BLEAdvertising') {
        return { __isBuiltinObj: true, __className: className };
      }

      throw new DA.McuError(line, `Satır ${line}: '${className}' kütüphane sınıfı desteklenmiyor.`, 'unsupported');
    }

    _pollInterrupts(circuit) {
      if (!this.interrupts || this.interrupts.size === 0) return;
      for (const [pinId, info] of this.interrupts.entries()) {
        const cur = this.simulator.readDigitalPin(circuit, this.boardId, pinId);
        const prev = info.lastVal;
        info.lastVal = cur;
        if (prev == null || cur === prev) continue;
        const fire =
          (info.mode === 1) || // CHANGE
          (info.mode === 2 && prev === 1 && cur === 0) || // FALLING
          (info.mode === 3 && prev === 0 && cur === 1);   // RISING
        if (fire && info.fnRef) {
          this._invokeCallableSync(info.fnRef, []);
        }
      }
    }

    _invokeCallableSync(callable, args) {
      let gen = null;
      if (callable && callable.__isLambda) {
        gen = this._callLambda(callable, args || [], callable.line || this._lastLine);
      } else if (callable && callable.__isFuncRef && this.functions.has(callable.name)) {
        const fn = this._resolveUserFunc(callable.name, (args || []).length);
        if (fn) gen = this._callUserFunc(fn, args || [], fn.line);
      } else if (typeof callable === 'string' && this.functions.has(callable)) {
        const fn = this._resolveUserFunc(callable, (args || []).length);
        if (fn) gen = this._callUserFunc(fn, args || [], fn.line);
      }
      if (!gen) return undefined;
      let budget = 1200;
      while (budget-- > 0) {
        const r = gen.next();
        if (r.done) return r.value;
      }
      return undefined;
    }

    _invokeMethodSync(obj, methodName, args) {
      if (!obj || !obj.__isObj || !obj.__methods || !obj.__methods[methodName]) return undefined;
      const gen = this._callClassMethod(obj, obj.__methods[methodName], args || [], this._lastLine);
      let budget = 1200;
      while (budget-- > 0) {
        const r = gen.next();
        if (r.done) return r.value;
      }
      return undefined;
    }

    _tickRtosTasks(circuit, targetTime) {
      if (!this.rtosTasks || this.rtosTasks.length === 0) return;
      for (const task of this.rtosTasks) {
        if (task.deleted || !task.gen) continue;
        if (task.sleepUntilMs > targetTime) continue;
        let tSteps = 0;
        while (this.running && !task.deleted && tSteps < 400) {
          if (task.sleepUntilMs > targetTime) break;
          let r;
          try {
            r = task.gen.next();
          } catch (e) {
            this.running = false;
            this._gen = null;
            this.onError(e instanceof DA.McuError ? e : new DA.McuError(this._lastLine, e.message, 'runtime'));
            return;
          }
          if (r.done) { task.deleted = true; break; }
          const cmd = r.value;
          tSteps++;
          if (cmd && cmd.type === 'delay') {
            task.sleepUntilMs = Math.max(this.virtualTimeMs, task.sleepUntilMs) + Math.max(0, cmd.ms);
            this.simulator.step(circuit, 0);
            break;
          } else if (cmd && cmd.type === 'delayUs') {
            task.sleepUntilMs = Math.max(this.virtualTimeMs, task.sleepUntilMs) + Math.max(0, cmd.us / 1000);
            break;
          } else if (cmd && cmd.type === 'taskDelete') {
            task.deleted = true;
            break;
          }
        }
      }
      this.rtosTasks = this.rtosTasks.filter(t => !t.deleted);
    }

    // Bir simülasyon karesinde sanal zamanı ilerlet ve kodu (+ FreeRTOS görevlerini) çalıştır
    tick(dtMs) {
      if (!this.running || !this._gen) return;

      const circuit = this.getCircuit();
      const board = circuit.components.find(c => c.id === this.boardId);
      if (!board || (board.props && board.props.usbPowered === false)) {
        this.stop();
        this.onWarning('Kartın USB güç beslemesi kesildi; kod durduruldu.');
        return;
      }

      try {
        this._pollInterrupts(circuit);
      } catch (e) {
        this.running = false;
        this._gen = null;
        this.onError(e instanceof DA.McuError ? e : new DA.McuError(this._lastLine, e.message, 'runtime'));
        return;
      }

      const targetTime = this.virtualTimeMs + dtMs;
      let steps = 0;

      // Süresi dolan tone(pin, freq, duration) çıkışlarını kapat
      const bsTick = this.simulator && this.simulator.state && this.simulator.state.boards && this.simulator.state.boards[this.boardId];
      if (bsTick && bsTick.pinStates) {
        for (const pid in bsTick.pinStates) {
          const ps = bsTick.pinStates[pid];
          if (ps && ps.toneEndMs && targetTime >= ps.toneEndMs) {
            ps.toneFreq = 0;
            ps.value = 0;
            ps.toneEndMs = 0;
          }
        }
      }

      // FreeRTOS görevlerini güncel sanal zamanla kooperatif olarak ilerlet
      if (this.rtosTasks && this.rtosTasks.length > 0 && this.sleepUntilMs > targetTime) {
        this.virtualTimeMs = targetTime;
      }
      this._tickRtosTasks(circuit, targetTime);

      while (this.running && steps < MAX_STEPS_PER_TICK) {
        if (this.sleepUntilMs > targetTime) {
          this.virtualTimeMs = targetTime;
          this._tickRtosTasks(circuit, targetTime);
          return;
        }
        if (this.sleepUntilMs > this.virtualTimeMs) {
          this.virtualTimeMs = this.sleepUntilMs;
        }

        let res;
        try {
          res = this._gen.next();
        } catch (e) {
          this.running = false;
          this._gen = null;
          this.onError(e instanceof DA.McuError ? e : new DA.McuError(this._lastLine, e.message, 'runtime'));
          return;
        }

        if (res.done) {
          this.running = false;
          this._gen = null;
          return;
        }

        const cmd = res.value;
        steps++;
        this._stepsSinceYield++;

        if (cmd && cmd.type === 'delay') {
          this._stepsSinceYield = 0;
          this._loopHadDelay = true;
          this.sleepUntilMs = this.virtualTimeMs + Math.max(0, cmd.ms);
          this.simulator.step(circuit, 0);
        } else if (cmd && cmd.type === 'delayUs') {
          this._stepsSinceYield = 0;
          this._loopHadDelay = true;
          this.sleepUntilMs = this.virtualTimeMs + Math.max(0, cmd.us / 1000);
        } else if (cmd && cmd.type === 'loopEnd') {
          this._stepsSinceYield = 0;
          this._tickRtosTasks(circuit, targetTime);
          if (!this._loopHadDelay) {
            this.virtualTimeMs = Math.min(targetTime, this.virtualTimeMs + 1);
            if (this.virtualTimeMs >= targetTime) return;
          }
          this._loopHadDelay = false;
        } else {
          if (this._stepsSinceYield > INFINITE_LOOP_WARN_STEPS) {
            if (!this._warnedInfinite) {
              this._warnedInfinite = true;
              this.onWarning(`Uyarı (Satır ${this._lastLine}): delay() içermeyen uzun/sonsuz döngü tespit edildi; tarayıcının kilitlenmemesi için adım sınırı uygulanıyor.`);
            }
            this._stepsSinceYield = 0;
            this.virtualTimeMs = targetTime;
            return;
          }
        }
      }

      this.virtualTimeMs = targetTime;
      this._tickRtosTasks(circuit, targetTime);
    }

    *_instantiateStruct(structName, initNode, env) {
      const schema = this.structs.get(structName);
      const obj = { __isStruct: true, __structType: structName };
      if (!schema) return obj;
      const initEls = initNode && initNode.type === 'ArrayInit' ? initNode.elements : null;
      for (let i = 0; i < schema.fields.length; i++) {
        const f = schema.fields[i];
        let v;
        if (initEls && i < initEls.length) {
          v = coerceType(yield* this._evalExpr(initEls[i], env), f.typeSpec.base);
        } else if (f.init) {
          v = coerceType(yield* this._evalExpr(f.init, env), f.typeSpec.base);
        } else {
          v = defaultForType(f.typeSpec.base);
        }
        obj[f.name] = v;
      }
      return obj;
    }

    _collectClassChain(className) {
      const chain = [];
      const visited = new Set();
      let cur = className;
      while (cur && this.classes.has(cur) && !visited.has(cur)) {
        visited.add(cur);
        const decl = this.classes.get(cur);
        chain.unshift(decl);
        cur = decl.baseClass;
      }
      return chain;
    }

    *_instantiateClass(className, ctorArgs, env, callLine, templateArgs) {
      const chain = this._collectClassChain(className);
      const obj = {
        __isObj: true,
        __className: className,
        __fields: Object.create(null),
        __methods: Object.create(null),
        __templateVals: Object.create(null),
        __destructor: null
      };
      // Şablon non-type parametrelerini (örn. template<typename T, int N>) bağla
      const leafDecl = this.classes.get(className);
      if (leafDecl && leafDecl.templateParams && templateArgs && templateArgs.length) {
        for (let ti = 0; ti < leafDecl.templateParams.length && ti < templateArgs.length; ti++) {
          const pName = leafDecl.templateParams[ti];
          const tArg = templateArgs[ti];
          if (typeof tArg === 'number') {
            obj.__templateVals[pName] = { value: tArg, type: 'int', isConst: true };
          } else if (typeof tArg === 'string' && /^-?\d+$/.test(tArg.trim())) {
            obj.__templateVals[pName] = { value: parseInt(tArg, 10), type: 'int', isConst: true };
          }
        }
      }
      const fieldEvalEnv = new Env(env || this.globalEnv);
      for (const [k, v] of Object.entries(obj.__templateVals)) fieldEvalEnv.vars[k] = v;

      for (const cls of chain) {
        for (const f of cls.fields) {
          let val;
          if (f.dims && f.dims.length > 0) {
            const len = f.dims[0] ? Math.max(0, Math.trunc(Number(yield* this._evalExpr(f.dims[0], fieldEvalEnv)))) : 0;
            val = Array.from({ length: len }, () => defaultForType(f.typeSpec.base));
          } else if (f.init) {
            val = coerceType(yield* this._evalExpr(f.init, fieldEvalEnv), f.typeSpec.base);
          } else if (f.ptrDepth > 0) {
            val = null;
          } else if (this.classes.has(f.typeSpec.base)) {
            val = yield* this._instantiateClass(f.typeSpec.base, [], fieldEvalEnv, callLine, f.typeSpec.templateArgs);
          } else if (this.structs.has(f.typeSpec.base)) {
            val = yield* this._instantiateStruct(f.typeSpec.base, null, fieldEvalEnv);
          } else {
            val = defaultForType(f.typeSpec.base);
          }
          obj.__fields[f.name] = { value: val, type: f.typeSpec.base, isConst: f.typeSpec.isConst, isArray: !!(f.dims && f.dims.length > 0) };
        }
        for (const m of cls.methods) {
          obj.__methods[m.name] = m;
        }
        if (cls.destructor) obj.__destructor = cls.destructor;
      }

      // Uygun kurucuyu (constructor) bul ve çalıştır
      const leaf = this.classes.get(className);
      const args = ctorArgs || [];
      const pickCtor = (clsDecl, aList) => {
        if (!clsDecl || !clsDecl.constructors || !clsDecl.constructors.length) return null;
        return clsDecl.constructors.find(c => c.params.length === aList.length)
          || clsDecl.constructors.find(c => aList.length <= c.params.length && c.params.slice(aList.length).every(p => p.defaultVal != null))
          || clsDecl.constructors[0];
      };
      const leafCtor = pickCtor(leaf, args);
      if (leafCtor) {
        yield* this._callClassCtor(obj, leafCtor, args, callLine || leafCtor.line, chain);
      } else if (chain.length > 1) {
        // Alt sınıfta kurucu yoksa üst sınıfların varsayılan kurucularını çalıştır
        for (let ci = 0; ci < chain.length - 1; ci++) {
          const baseCtor = pickCtor(chain[ci], []);
          if (baseCtor) yield* this._callClassCtor(obj, baseCtor, [], callLine || baseCtor.line, chain.slice(0, ci + 1));
        }
      }
      return obj;
    }

    _makeMethodEnv(obj) {
      const objEnv = new Env(this.globalEnv);
      objEnv.vars = Object.assign(Object.create(null), obj.__templateVals || {}, obj.__fields);
      objEnv.define('this', this._allocPtr('obj', obj, 0, obj.__className), { isConst: true, type: obj.__className });
      objEnv.__boundInstance = obj;
      return objEnv;
    }

    *_bindCallParams(params, args, argNodes, callerEnv, fnEnv, templateParams) {
      const writeBacks = [];
      for (let i = 0; i < params.length; i++) {
        const p = params[i];
        const argNode = argNodes && argNodes[i];
        if (p.isRef && argNode && callerEnv) {
          if (argNode.type === 'Ident') {
            const cEntry = callerEnv.lookup(argNode.name);
            if (cEntry) {
              fnEnv.vars[p.name] = cEntry;
              continue;
            }
          } else if (argNode.type === 'Member' || argNode.type === 'ArrowMember' || argNode.type === 'Index' || argNode.type === 'Deref') {
            const lv = yield* this._evalLValue(argNode, callerEnv);
            fnEnv.define(p.name, lv.get(), { type: p.typeSpec.base, isArray: p.isArray });
            writeBacks.push({ lv, name: p.name });
            continue;
          }
        }
        let val;
        if (i < args.length) {
          val = args[i];
        } else if (p.defaultVal) {
          val = yield* this._evalExpr(p.defaultVal, fnEnv);
        } else {
          val = defaultForType(p.typeSpec.base);
        }
        if (val && val.__isStruct && !p.isRef) {
          val = Object.assign({}, val);
        } else if (!p.isArray && !p.ptrDepth && !(templateParams && templateParams.includes(p.typeSpec.base))) {
          val = coerceType(val, p.typeSpec.base);
        }
        fnEnv.define(p.name, val, { type: p.typeSpec.base, isArray: p.isArray, ptrDepth: p.ptrDepth || 0 });
      }
      return writeBacks;
    }

    _applyWriteBacks(writeBacks, fnEnv) {
      if (!writeBacks || !writeBacks.length) return;
      for (const wb of writeBacks) {
        const entry = fnEnv.vars[wb.name];
        if (entry) wb.lv.set(entry.value);
      }
    }

    *_callClassCtor(obj, ctor, args, callLine, chain, argNodes, callerEnv) {
      if (this._callDepth >= MAX_CALL_DEPTH) {
        throw new DA.McuError(callLine, `Satır ${callLine}: Maksimum çağrı derinliği aşıldı.`, 'runtime');
      }
      this._callDepth++;
      const objEnv = this._makeMethodEnv(obj);
      const fnEnv = new Env(objEnv);
      let writeBacks = null;
      try {
        writeBacks = yield* this._bindCallParams(ctor.params, args, argNodes, callerEnv, fnEnv, null);
        const calledBases = new Set();
        for (const initItem of (ctor.initList || [])) {
          const evaled = [];
          for (const a of initItem.args) evaled.push(yield* this._evalExpr(a, fnEnv));
          if (obj.__fields[initItem.name]) {
            obj.__fields[initItem.name].value = coerceType(evaled[0], obj.__fields[initItem.name].type);
          } else if (this.classes.has(initItem.name)) {
            calledBases.add(initItem.name);
            const baseDecl = this.classes.get(initItem.name);
            const baseCtor = baseDecl && baseDecl.constructors && (
              baseDecl.constructors.find(c => c.params.length === evaled.length)
              || baseDecl.constructors[0]
            );
            if (baseCtor) yield* this._callClassCtor(obj, baseCtor, evaled, callLine);
          }
        }
        if (chain && chain.length > 1) {
          for (let ci = 0; ci < chain.length - 1; ci++) {
            const b = chain[ci];
            if (!calledBases.has(b.name) && b.constructors && b.constructors.length) {
              const defCtor = b.constructors.find(c => c.params.length === 0);
              if (defCtor) yield* this._callClassCtor(obj, defCtor, [], callLine);
            }
          }
        }
        const sig = yield* this._execBlock(ctor.body, fnEnv);
        if (sig && sig.signal === 'throw') {
          const err = new DA.McuError(callLine, `Satır ${callLine}: Yakalanmamış istisna (throw): ${sig.value}`, 'runtime');
          err.__thrownValue = sig.value;
          throw err;
        }
      } finally {
        this._applyWriteBacks(writeBacks, fnEnv);
        this._callDepth--;
      }
    }

    *_callClassMethod(obj, methodNode, args, callLine, argNodes, callerEnv) {
      if (this._callDepth >= MAX_CALL_DEPTH) {
        throw new DA.McuError(callLine, `Satır ${callLine}: Maksimum çağrı derinliği aşıldı.`, 'runtime');
      }
      this._callDepth++;
      const objEnv = this._makeMethodEnv(obj);
      const fnEnv = new Env(objEnv);
      let writeBacks = null;
      try {
        writeBacks = yield* this._bindCallParams(methodNode.params, args, argNodes, callerEnv, fnEnv, methodNode.templateParams);
        const sig = yield* this._execBlock(methodNode.body, fnEnv);
        if (sig && sig.signal === 'return') {
          return methodNode.returnType.base === 'void' ? undefined : coerceType(sig.value, methodNode.returnType.base);
        }
        if (sig && sig.signal === 'throw') {
          const err = new DA.McuError(callLine, `Satır ${callLine}: Yakalanmamış istisna (throw): ${sig.value}`, 'runtime');
          err.__thrownValue = sig.value;
          throw err;
        }
        return undefined;
      } finally {
        this._applyWriteBacks(writeBacks, fnEnv);
        this._callDepth--;
      }
    }

    *_callLambda(lambdaObj, args, callLine, argNodes, callerEnv) {
      if (this._callDepth >= MAX_CALL_DEPTH) {
        throw new DA.McuError(callLine, `Satır ${callLine}: Maksimum çağrı derinliği aşıldı.`, 'runtime');
      }
      this._callDepth++;
      const fnEnv = new Env(lambdaObj.closureEnv || this.globalEnv);
      let writeBacks = null;
      try {
        writeBacks = yield* this._bindCallParams(lambdaObj.params, args, argNodes, callerEnv, fnEnv, null);
        const sig = yield* this._execBlock(lambdaObj.body, fnEnv);
        if (sig && sig.signal === 'return') return sig.value;
        if (sig && sig.signal === 'throw') {
          const err = new DA.McuError(callLine, `Satır ${callLine}: Yakalanmamış istisna (throw): ${sig.value}`, 'runtime');
          err.__thrownValue = sig.value;
          throw err;
        }
        return undefined;
      } finally {
        this._applyWriteBacks(writeBacks, fnEnv);
        this._callDepth--;
      }
    }

    _resolveUserFunc(name, argCount) {
      const list = this.functions.get(name);
      if (!list) return null;
      if (!Array.isArray(list)) return list;
      if (argCount === undefined) return list[0];
      return list.find(f => f.params.length === argCount)
        || list.find(f => argCount <= f.params.length && f.params.slice(argCount).every(p => p.defaultVal != null))
        || list[list.length - 1];
    }

    *_mainGenerator() {
      // 1. Fonksiyonları (aşırı yükleme destekli), struct ve class şemalarını kaydet
      for (const node of this.ast.body) {
        if (node.type === 'FuncDecl') {
          const prev = this.functions.get(node.name);
          if (Array.isArray(prev)) prev.push(node);
          else this.functions.set(node.name, [node]);
        } else if (node.type === 'StructDecl') {
          this.structs.set(node.name, node);
          if (node.aliasTag) this.structs.set(node.aliasTag, node);
        } else if (node.type === 'ClassDecl') {
          this.classes.set(node.name, node);
        }
      }
      // Sınıf dışı metot tanımlarını (int Foo::get() { ... }) sınıflara bağla
      for (const node of this.ast.body) {
        if (node.type === 'OutOfLineMethodDecl' && this.classes.has(node.className)) {
          const cls = this.classes.get(node.className);
          const idx = cls.methods.findIndex(m => m.name === node.name && m.params.length === node.params.length);
          if (idx >= 0) cls.methods[idx] = node;
          else cls.methods.push(node);
        }
      }

      for (const node of this.ast.body) {
        if (node.type === 'Noop' || node.type === 'FuncDecl' || node.type === 'FuncProto' || node.type === 'OutOfLineMethodDecl') continue;
        if (node.type === 'StructDecl') {
          if (node.trailingVar) {
            const inst = yield* this._instantiateStruct(node.name, null, this.globalEnv);
            this.globalEnv.define(node.trailingVar, inst, { type: node.name });
          }
        } else if (node.type === 'ClassDecl') {
          if (node.trailingVar) {
            const inst = yield* this._instantiateClass(node.name, [], this.globalEnv, node.line);
            this.globalEnv.define(node.trailingVar, inst, { type: node.name });
          }
        } else if (node.type === 'ClassInstanceDecl') {
          const evaluatedArgs = [];
          for (const a of node.args) evaluatedArgs.push(yield* this._evalExpr(a, this.globalEnv));
          const inst = yield* this._instantiateClass(node.className, evaluatedArgs, this.globalEnv, node.line, node.templateArgs);
          this.globalEnv.define(node.name, inst, { type: node.className });
        } else if (node.type === 'VarDecl') {
          yield* this._execVarDecl(node, this.globalEnv);
        } else if (node.type === 'EnumDecl') {
          let cur = 0;
          const enumScope = { __isBuiltinObj: true };
          for (const item of node.items) {
            if (item.expr) cur = Math.trunc(Number(yield* this._evalExpr(item.expr, this.globalEnv)));
            enumScope[item.name] = cur;
            if (!node.isScoped) this.globalEnv.define(item.name, cur, { isConst: true });
            cur++;
          }
          if (node.name) {
            this.globalEnv.define(node.name, enumScope, { isConst: true, type: 'enum' });
          }
        } else if (node.type === 'LibInstanceDecl') {
          const evaluatedArgs = [];
          for (const a of node.args) evaluatedArgs.push(yield* this._evalExpr(a, this.globalEnv));
          const inst = this._createLibInstance(node.className, evaluatedArgs, node.line);
          this.globalEnv.define(node.name, inst, { type: node.className });
        }
      }

      const setupFn = this._resolveUserFunc('setup', 0);
      const loopFn = this._resolveUserFunc('loop', 0);
      if (!setupFn && !loopFn) {
        throw new DA.McuError(1, 'Programda setup() veya loop() fonksiyonu bulunamadı.', 'runtime');
      }

      if (setupFn) {
        yield* this._callUserFunc(setupFn, [], setupFn.line);
      }

      while (this.running) {
        if (loopFn) {
          yield* this._callUserFunc(loopFn, [], loopFn.line);
          yield { type: 'loopEnd' };
        } else {
          yield { type: 'delay', ms: 100 };
        }
      }
    }

    *_callUserFunc(fnNode, args, callLine, argNodes, callerEnv) {
      if (this._callDepth >= MAX_CALL_DEPTH) {
        throw new DA.McuError(callLine, `Satır ${callLine}: Sonsuz özyineleme (yığın taşması, maksimum derinlik ${MAX_CALL_DEPTH}) tespit edildi.`, 'runtime');
      }
      this._callDepth++;
      const fnEnv = new Env(this.globalEnv);
      let writeBacks = null;
      try {
        writeBacks = yield* this._bindCallParams(fnNode.params, args, argNodes, callerEnv, fnEnv, fnNode.templateParams);
        const sig = yield* this._execBlock(fnNode.body, fnEnv);
        if (sig && sig.signal === 'return') {
          if (fnNode.returnType.base === 'void') return undefined;
          if (fnNode.templateParams && fnNode.templateParams.includes(fnNode.returnType.base)) return sig.value;
          return coerceType(sig.value, fnNode.returnType.base);
        }
        if (sig && sig.signal === 'throw') {
          const err = new DA.McuError(callLine, `Satır ${callLine}: Yakalanmamış istisna (throw): ${sig.value}`, 'runtime');
          err.__thrownValue = sig.value;
          throw err;
        }
        return undefined;
      } finally {
        this._applyWriteBacks(writeBacks, fnEnv);
        this._callDepth--;
      }
    }

    *_execBlock(block, parentEnv) {
      const env = new Env(parentEnv);
      const labels = Object.create(null);
      for (let i = 0; i < block.stmts.length; i++) {
        if (block.stmts[i].type === 'Label') labels[block.stmts[i].name] = i;
      }
      for (let idx = 0; idx < block.stmts.length; idx++) {
        const sig = yield* this._execStmt(block.stmts[idx], env);
        if (sig) {
          if (sig.signal === 'goto' && Object.prototype.hasOwnProperty.call(labels, sig.label)) {
            idx = labels[sig.label] - 1;
            continue;
          }
          return sig;
        }
      }
      return null;
    }

    *_execVarDecl(node, env) {
      const tBase = node.typeSpec.base;
      const isStruct = !!(node.typeSpec.isStruct || this.structs.has(tBase));
      const isClass = !!(node.typeSpec.isClass || this.classes.has(tBase));
      const isStaticLocal = !!(node.typeSpec.isStatic && env !== this.globalEnv);
      for (const d of node.decls) {
        this._lastLine = d.line;
        const staticKey = isStaticLocal ? `${d.line}:${d.name}` : null;
        if (staticKey && this._staticLocals.has(staticKey)) {
          env.vars[d.name] = this._staticLocals.get(staticKey);
          continue;
        }
        const ptrDepth = d.ptrDepth != null ? d.ptrDepth : (node.typeSpec.ptrDepth || 0);
        if (ptrDepth > 0 && d.dims.length === 0) {
          let val = null;
          if (d.init) {
            val = yield* this._evalExpr(d.init, env);
            if (Array.isArray(val)) val = this._allocPtr('arr', val, 0, tBase);
          }
          env.define(d.name, val, { type: tBase, isConst: node.typeSpec.isConst, ptrDepth });
          if (staticKey) this._staticLocals.set(staticKey, env.vars[d.name]);
          continue;
        }
        if (d.dims.length > 0) {
          const sizes = [];
          for (const dimExpr of d.dims) {
            sizes.push(dimExpr ? Math.max(0, Math.trunc(Number(yield* this._evalExpr(dimExpr, env)))) : null);
          }
          let arr;
          if (d.init && d.init.type === 'ArrayInit') {
            if (isStruct) {
              arr = [];
              for (const el of d.init.elements) arr.push(yield* this._instantiateStruct(tBase, el, env));
            } else {
              arr = yield* this._evalArrayInit(d.init, env, tBase);
            }
            if (sizes[0] != null && arr.length < sizes[0]) {
              while (arr.length < sizes[0]) {
                arr.push(isStruct ? (yield* this._instantiateStruct(tBase, null, env)) : defaultForType(tBase));
              }
            }
          } else if (d.init && tBase === 'char') {
            const s = String(yield* this._evalExpr(d.init, env));
            arr = s.split('').map(c => c.charCodeAt(0));
            arr.push(0);
          } else {
            const buildEmpty = function* (vm, dimIdx) {
              const len = sizes[dimIdx] || 0;
              const out = [];
              for (let k = 0; k < len; k++) {
                if (dimIdx + 1 < sizes.length) out.push(yield* buildEmpty(vm, dimIdx + 1));
                else if (isClass) out.push(yield* vm._instantiateClass(tBase, [], env, d.line));
                else if (isStruct) out.push(yield* vm._instantiateStruct(tBase, null, env));
                else out.push(defaultForType(tBase));
              }
              return out;
            };
            arr = yield* buildEmpty(this, 0);
          }
          env.define(d.name, arr, { type: tBase, isConst: node.typeSpec.isConst, isArray: true });
        } else if (isClass) {
          let val;
          if (d.ctorArgs) {
            const evArgs = [];
            for (const a of d.ctorArgs) evArgs.push(yield* this._evalExpr(a, env));
            val = yield* this._instantiateClass(tBase, evArgs, env, d.line, node.typeSpec.templateArgs);
          } else if (d.init) {
            val = yield* this._evalExpr(d.init, env);
          } else {
            val = yield* this._instantiateClass(tBase, [], env, d.line, node.typeSpec.templateArgs);
          }
          env.define(d.name, val, { type: tBase, isConst: node.typeSpec.isConst });
        } else if (isStruct) {
          let val;
          if (d.init && d.init.type === 'ArrayInit') {
            val = yield* this._instantiateStruct(tBase, d.init, env);
          } else if (d.init) {
            const rhs = yield* this._evalExpr(d.init, env);
            val = (rhs && rhs.__isStruct) ? Object.assign({}, rhs) : (yield* this._instantiateStruct(tBase, null, env));
          } else {
            val = yield* this._instantiateStruct(tBase, null, env);
          }
          env.define(d.name, val, { type: tBase, isConst: node.typeSpec.isConst });
        } else {
          let val = defaultForType(tBase);
          if (d.init) {
            val = yield* this._evalExpr(d.init, env);
            val = coerceType(val, tBase);
          }
          env.define(d.name, val, { type: tBase, isConst: node.typeSpec.isConst });
        }
        if (staticKey) this._staticLocals.set(staticKey, env.vars[d.name]);
      }
    }

    *_evalArrayInit(node, env, tBase) {
      const arr = [];
      for (const el of node.elements) {
        if (el.type === 'ArrayInit') arr.push(yield* this._evalArrayInit(el, env, tBase));
        else arr.push(coerceType(yield* this._evalExpr(el, env), tBase));
      }
      return arr;
    }

    *_execStmt(stmt, env) {
      this._lastLine = stmt.line || this._lastLine;
      yield { type: 'step' };

      switch (stmt.type) {
        case 'Noop':
          return null;
        case 'Block':
          return yield* this._execBlock(stmt, env);
        case 'VarDecl':
          yield* this._execVarDecl(stmt, env);
          return null;
        case 'LibInstanceDecl': {
          const args = [];
          for (const a of stmt.args) args.push(yield* this._evalExpr(a, env));
          env.define(stmt.name, this._createLibInstance(stmt.className, args, stmt.line), { type: stmt.className });
          return null;
        }
        case 'ClassInstanceDecl': {
          const args = [];
          for (const a of stmt.args) args.push(yield* this._evalExpr(a, env));
          const inst = yield* this._instantiateClass(stmt.className, args, env, stmt.line, stmt.templateArgs);
          env.define(stmt.name, inst, { type: stmt.className });
          return null;
        }
        case 'ExprStmt':
          yield* this._evalExpr(stmt.expr, env);
          return null;
        case 'Label':
          return yield* this._execStmt(stmt.stmt, env);
        case 'Goto':
          return { signal: 'goto', label: stmt.label };
        case 'Throw': {
          const val = stmt.arg ? (yield* this._evalExpr(stmt.arg, env)) : 'Exception';
          return { signal: 'throw', value: val };
        }
        case 'TryCatch': {
          let thrown = null;
          let hasThrown = false;
          try {
            const sig = yield* this._execBlock(stmt.tryBlock, env);
            if (sig && sig.signal === 'throw') {
              hasThrown = true;
              thrown = sig.value;
            } else if (sig) {
              return sig;
            }
          } catch (e) {
            hasThrown = true;
            thrown = (e && Object.prototype.hasOwnProperty.call(e, '__thrownValue'))
              ? e.__thrownValue
              : (e && e.message ? e.message : String(e));
          }
          if (hasThrown) {
            const cEnv = new Env(env);
            if (stmt.catchVar) cEnv.define(stmt.catchVar, thrown, { type: typeof thrown === 'string' ? 'String' : 'int' });
            return yield* this._execBlock(stmt.catchBlock, cEnv);
          }
          return null;
        }
        case 'If': {
          const cond = isTruthy(yield* this._evalExpr(stmt.test, env));
          if (cond) return yield* this._execStmt(stmt.consequent, env);
          if (stmt.alternate) return yield* this._execStmt(stmt.alternate, env);
          return null;
        }
        case 'While': {
          while (this.running) {
            const cond = isTruthy(yield* this._evalExpr(stmt.test, env));
            if (!cond) break;
            const sig = yield* this._execStmt(stmt.body, env);
            if (sig) {
              if (sig.signal === 'break') break;
              if (sig.signal === 'continue') continue;
              return sig;
            }
          }
          return null;
        }
        case 'DoWhile': {
          do {
            const sig = yield* this._execStmt(stmt.body, env);
            if (sig) {
              if (sig.signal === 'break') break;
              if (sig.signal !== 'continue') return sig;
            }
          } while (this.running && isTruthy(yield* this._evalExpr(stmt.test, env)));
          return null;
        }
        case 'For': {
          const loopEnv = new Env(env);
          if (stmt.init) {
            if (stmt.init.type === 'VarDecl') yield* this._execVarDecl(stmt.init, loopEnv);
            else yield* this._evalExpr(stmt.init, loopEnv);
          }
          while (this.running) {
            if (stmt.test) {
              const cond = isTruthy(yield* this._evalExpr(stmt.test, loopEnv));
              if (!cond) break;
            }
            const sig = yield* this._execStmt(stmt.body, loopEnv);
            if (sig) {
              if (sig.signal === 'break') break;
              if (sig.signal !== 'continue') return sig;
            }
            if (stmt.update) yield* this._evalExpr(stmt.update, loopEnv);
          }
          return null;
        }
        case 'ForOf': {
          const iter = yield* this._evalExpr(stmt.iterable, env);
          const list = Array.isArray(iter) ? iter : (typeof iter === 'string' ? iter.split('').map(c => c.charCodeAt(0)) : []);
          for (let i = 0; i < list.length && this.running; i++) {
            const loopEnv = new Env(env);
            const tBase = stmt.typeSpec ? stmt.typeSpec.base : 'auto';
            const val = (tBase === 'auto') ? list[i] : coerceType(list[i], tBase);
            loopEnv.define(stmt.varName, val, { type: tBase });
            const sig = yield* this._execStmt(stmt.body, loopEnv);
            if (sig) {
              if (sig.signal === 'break') break;
              if (sig.signal !== 'continue') return sig;
            }
          }
          return null;
        }
        case 'Switch': {
          const val = yield* this._evalExpr(stmt.discriminant, env);
          let matched = false;
          let defaultIdx = -1;
          for (let i = 0; i < stmt.cases.length; i++) {
            const c = stmt.cases[i];
            if (c.test === null) { defaultIdx = i; continue; }
            const cVal = yield* this._evalExpr(c.test, env);
            if (cVal === val) {
              matched = true;
              for (let j = i; j < stmt.cases.length; j++) {
                for (const s of stmt.cases[j].stmts) {
                  const sig = yield* this._execStmt(s, env);
                  if (sig) {
                    if (sig.signal === 'break') return null;
                    return sig;
                  }
                }
              }
              break;
            }
          }
          if (!matched && defaultIdx !== -1) {
            for (let j = defaultIdx; j < stmt.cases.length; j++) {
              for (const s of stmt.cases[j].stmts) {
                const sig = yield* this._execStmt(s, env);
                if (sig) {
                  if (sig.signal === 'break') return null;
                  return sig;
                }
              }
            }
          }
          return null;
        }
        case 'Break': return { signal: 'break' };
        case 'Continue': return { signal: 'continue' };
        case 'Return': {
          const val = stmt.arg ? (yield* this._evalExpr(stmt.arg, env)) : undefined;
          return { signal: 'return', value: val };
        }
        default:
          return null;
      }
    }

    _derefLValue(ptr, line) {
      if (!ptr || !ptr.__isPtr) {
        throw new DA.McuError(line, `Satır ${line}: Geçersiz veya null işaretçi (nullptr) dereference hatası.`, 'runtime');
      }
      if (ptr.freed) {
        throw new DA.McuError(line, `Satır ${line}: Serbest bırakılmış (delete/free sonrası) bellek adresine erişim hatası.`, 'runtime');
      }
      if (ptr.kind === 'var') {
        return {
          get: () => ptr.target.value,
          set: (v) => { ptr.target.value = coerceType(v, ptr.target.type); }
        };
      }
      if (ptr.kind === 'arr') {
        const idx = ptr.offset;
        if (idx < 0 || idx >= ptr.target.length) {
          throw new DA.McuError(line, `Satır ${line}: İşaretçi dizi sınırının dışına taştı (indeks: ${idx}).`, 'runtime');
        }
        return {
          get: () => ptr.target[idx],
          set: (v) => { ptr.target[idx] = v; }
        };
      }
      if (ptr.kind === 'obj' || ptr.kind === 'builtin') {
        return {
          get: () => ptr.target,
          set: (v) => {
            if (ptr.target && v && (ptr.target.__isStruct || ptr.target.__isObj) && typeof v === 'object') {
              Object.assign(ptr.target, v);
            } else {
              ptr.target = v;
            }
          }
        };
      }
      throw new DA.McuError(line, `Satır ${line}: İşaretçi çözümlenemedi.`, 'runtime');
    }

    _isFloatExpr(node, env) {
      if (!node) return false;
      if (node.type === 'Literal') return !!node.isFloat;
      if (node.type === 'Cast') return node.targetType === 'float' || node.targetType === 'double';
      if (node.type === 'Ident') {
        const entry = env && env.lookup(node.name);
        return !!(entry && (entry.type === 'float' || entry.type === 'double'));
      }
      if (node.type === 'Unary') return this._isFloatExpr(node.arg, env);
      if (node.type === 'Binary') {
        if (['==', '!=', '<', '<=', '>', '>=', '&&', '||', '&', '|', '^', '<<', '>>'].includes(node.op)) return false;
        return this._isFloatExpr(node.left, env) || this._isFloatExpr(node.right, env);
      }
      if (node.type === 'Ternary') return this._isFloatExpr(node.consequent, env) || this._isFloatExpr(node.alternate, env);
      if (node.type === 'Index') {
        if (node.object && node.object.type === 'Ident') {
          const entry = env && env.lookup(node.object.name);
          if (entry && (entry.type === 'float' || entry.type === 'double')) return true;
        }
        return false;
      }
      if (node.type === 'Member' || node.type === 'ArrowMember') {
        const objNode = node.object;
        if (objNode && objNode.type === 'Ident') {
          const entry = env && env.lookup(objNode.name);
          if (entry) {
            const st = this.structs.get(entry.type);
            if (st) {
              const f = st.fields.find(x => x.name === node.prop);
              if (f && (f.typeSpec.base === 'float' || f.typeSpec.base === 'double')) return true;
            }
            const cls = this.classes.get(entry.type);
            if (cls) {
              const f = cls.fields.find(x => x.name === node.prop);
              if (f && (f.typeSpec.base === 'float' || f.typeSpec.base === 'double')) return true;
            }
          }
        }
        return false;
      }
      if (node.type === 'Call') {
        if (node.callee.type === 'Ident') {
          const fn = this._resolveUserFunc(node.callee.name, node.args ? node.args.length : 0);
          if (fn && fn.returnType && (fn.returnType.base === 'float' || fn.returnType.base === 'double')) return true;
          if (['sqrt', 'pow', 'sin', 'cos', 'tan', 'atof'].includes(node.callee.name)) return true;
        } else if (node.callee.type === 'Member' || node.callee.type === 'ArrowMember') {
          if (['readTemperature', 'readHumidity', 'readPressure', 'readAltitude', 'getTempCByIndex', 'getTempFByIndex', 'parseFloat', 'toFloat', 'getFloat'].includes(node.callee.prop)) {
            return true;
          }
        }
      }
      return false;
    }

    _isCharExpr(node, env) {
      if (!node) return false;
      if (node.type === 'Literal') return !!node.isChar;
      if (node.type === 'Cast') return node.targetType === 'char' && !node.ptrDepth;
      if (node.type === 'Ident') {
        const entry = env && env.lookup(node.name);
        return !!(entry && entry.type === 'char' && !entry.isArray && !entry.ptrDepth);
      }
      if (node.type === 'Index' && node.object && node.object.type === 'Ident') {
        const entry = env && env.lookup(node.object.name);
        return !!(entry && entry.type === 'char');
      }
      return false;
    }

    *_evalLValue(node, env) {
      if (node.type === 'Ident') {
        const entry = env.lookup(node.name);
        if (!entry) throw new DA.McuError(node.line, `Satır ${node.line}: Tanımsız değişken: '${node.name}'.`, 'runtime');
        return {
          get: () => entry.value,
          set: (v) => {
            if (entry.isConst) throw new DA.McuError(node.line, `Satır ${node.line}: 'const' değişkeni '${node.name}' değiştirilemez.`, 'runtime');
            if (entry.ptrDepth && Array.isArray(v)) {
              entry.value = this._allocPtr('arr', v, 0, entry.type);
            } else {
              entry.value = (v && v.__isStruct) ? Object.assign({}, v) : coerceType(v, entry.type);
            }
          }
        };
      }
      if (node.type === 'Deref') {
        const ptr = yield* this._evalExpr(node.arg, env);
        return this._derefLValue(ptr, node.line);
      }
      if (node.type === 'Member') {
        const obj = yield* this._evalExpr(node.object, env);
        if (obj && obj.__isObj && obj.__fields[node.prop]) {
          const f = obj.__fields[node.prop];
          return {
            get: () => f.value,
            set: (v) => { f.value = coerceType(v, f.type); }
          };
        }
        if (obj && obj.__isStruct) {
          if (!Object.prototype.hasOwnProperty.call(obj, node.prop)) {
            throw new DA.McuError(node.line, `Satır ${node.line}: '${obj.__structType}' yapısında '${node.prop}' alanı bulunamadı.`, 'runtime');
          }
          return { get: () => obj[node.prop], set: (v) => { obj[node.prop] = v; } };
        }
        throw new DA.McuError(node.line, `Satır ${node.line}: '${node.prop}' alanı bu nesnede atanamaz.`, 'runtime');
      }
      if (node.type === 'ArrowMember') {
        const ptr = yield* this._evalExpr(node.object, env);
        const target = this._derefLValue(ptr, node.line).get();
        if (target && target.__isObj && target.__fields[node.prop]) {
          const f = target.__fields[node.prop];
          return { get: () => f.value, set: (v) => { f.value = coerceType(v, f.type); } };
        }
        if (target && target.__isStruct && Object.prototype.hasOwnProperty.call(target, node.prop)) {
          return { get: () => target[node.prop], set: (v) => { target[node.prop] = v; } };
        }
        throw new DA.McuError(node.line, `Satır ${node.line}: '->${node.prop}' alanı bulunamadı.`, 'runtime');
      }
      if (node.type === 'Index') {
        const obj = yield* this._evalExpr(node.object, env);
        const idx = Math.trunc(Number(yield* this._evalExpr(node.index, env)));
        if (obj && obj.__isPtr && obj.kind === 'arr') {
          if (obj.freed) throw new DA.McuError(node.line, `Satır ${node.line}: Serbest bırakılmış bellek bloğuna erişim.`, 'runtime');
          const pos = obj.offset + idx;
          if (pos < 0 || pos >= obj.target.length) throw new DA.McuError(node.line, `Satır ${node.line}: İşaretçi indeksi sınır dışında (${pos}).`, 'runtime');
          return { get: () => obj.target[pos], set: (v) => { obj.target[pos] = v; } };
        }
        if (!Array.isArray(obj)) throw new DA.McuError(node.line, `Satır ${node.line}: Dizi olmayan değere indeks erişimi.`, 'runtime');
        if (idx < 0 || idx >= obj.length) {
          throw new DA.McuError(node.line, `Satır ${node.line}: Dizi indeksi sınır dışında (indeks: ${idx}, boyut: ${obj.length}).`, 'runtime');
        }
        return { get: () => obj[idx], set: (v) => { obj[idx] = v; } };
      }
      throw new DA.McuError(node.line, `Satır ${node.line}: Geçersiz atama hedefi.`, 'runtime');
    }

    *_evalExpr(node, env) {
      this._lastLine = node.line || this._lastLine;

      switch (node.type) {
        case 'Literal':
          return node.value;

        case 'This': {
          const entry = env.lookup('this');
          if (!entry) throw new DA.McuError(node.line, `Satır ${node.line}: 'this' yalnızca sınıf metotları içinde kullanılabilir.`, 'runtime');
          return entry.value;
        }

        case 'Lambda':
          return { __isLambda: true, capture: node.capture, params: node.params, body: node.body, closureEnv: env, line: node.line };

        case 'LibTempCtor': {
          const args = [];
          for (const a of node.args) args.push(yield* this._evalExpr(a, env));
          return this._createLibInstance(node.className, args, node.line);
        }

        case 'NewExpr': {
          const tBase = node.typeSpec.base;
          if (node.arraySize) {
            const len = Math.max(0, Math.trunc(Number(yield* this._evalExpr(node.arraySize, env))));
            const arr = Array.from({ length: len }, () => defaultForType(tBase));
            return this._allocPtr('arr', arr, 0, tBase);
          }
          const args = [];
          for (const a of node.args) args.push(yield* this._evalExpr(a, env));
          if (this.classes.has(tBase)) {
            const inst = yield* this._instantiateClass(tBase, args, env, node.line);
            return this._allocPtr('obj', inst, 0, tBase);
          }
          if (this.structs.has(tBase)) {
            const inst = yield* this._instantiateStruct(tBase, null, env);
            return this._allocPtr('obj', inst, 0, tBase);
          }
          const slot = { value: args.length ? coerceType(args[0], tBase) : defaultForType(tBase), type: tBase, isConst: false };
          return this._allocPtr('var', slot, 0, tBase);
        }

        case 'DeleteExpr': {
          const ptr = yield* this._evalExpr(node.arg, env);
          if (ptr && ptr.__isPtr) {
            if (ptr.kind === 'obj' && ptr.target && ptr.target.__destructor) {
              const objEnv = this._makeMethodEnv(ptr.target);
              yield* this._execBlock(ptr.target.__destructor.body, objEnv);
            }
            ptr.freed = true;
          }
          return undefined;
        }

        case 'AddrOf': {
          if (node.arg.type === 'Ident') {
            const entry = env.lookup(node.arg.name);
            if (!entry) throw new DA.McuError(node.line, `Satır ${node.line}: '&${node.arg.name}' için değişken bulunamadı.`, 'runtime');
            if (entry.value && entry.value.__isObj) return this._allocPtr('obj', entry.value, 0, entry.type);
            if (entry.value && entry.value.__isStruct) return this._allocPtr('obj', entry.value, 0, entry.type);
            return this._allocPtr('var', entry, 0, entry.type);
          }
          if (node.arg.type === 'Index') {
            const obj = yield* this._evalExpr(node.arg.object, env);
            const idx = Math.trunc(Number(yield* this._evalExpr(node.arg.index, env)));
            if (Array.isArray(obj)) return this._allocPtr('arr', obj, idx, 'int');
          }
          throw new DA.McuError(node.line, `Satır ${node.line}: Bu ifadenin bellek adresi alınamaz.`, 'runtime');
        }

        case 'Deref': {
          const ptr = yield* this._evalExpr(node.arg, env);
          return this._derefLValue(ptr, node.line).get();
        }

        case 'Ident': {
          const entry = env.lookup(node.name);
          if (entry) return entry.value;
          if (this.functions.has(node.name)) return { __isFuncRef: true, name: node.name };
          if (this.classes.has(node.name)) return { __isClassRef: true, name: node.name };
          throw new DA.McuError(node.line, `Satır ${node.line}: Tanımsız değişken veya sabit: '${node.name}'.`, 'runtime');
        }

        case 'Cast': {
          const v = yield* this._evalExpr(node.expr, env);
          if (node.ptrDepth > 0) return v;
          if (node.targetType === 'String') {
            if (node.extraArgs && node.extraArgs.length > 0) {
              const fmt = yield* this._evalExpr(node.extraArgs[0], env);
              return formatNumberPrint(v, fmt, this._isCharExpr(node.expr, env));
            }
            return formatNumberPrint(v, undefined, this._isCharExpr(node.expr, env));
          }
          return coerceType(v, node.targetType);
        }

        case 'CommaExpr': {
          let last = 0;
          for (const ex of node.exprs) last = yield* this._evalExpr(ex, env);
          return last;
        }

        case 'Sizeof': {
          if (node.target.kind === 'type') {
            if (node.target.ptrDepth > 0) return 4;
            const t = node.target.typeName;
            if (t === 'char' || t === 'byte' || t === 'uint8_t' || t === 'int8_t' || t === 'bool') return 1;
            if (t === 'short' || t === 'uint16_t' || t === 'int16_t') return 2;
            const st = this.structs.get(t);
            if (st) return Math.max(4, st.fields.length * 4);
            return 4;
          }
          const targetNode = node.target.expr;
          if (targetNode && targetNode.type === 'Ident') {
            const entry = env.lookup(targetNode.name);
            if (entry && Array.isArray(entry.value)) {
              const elSz = (entry.type === 'char' || entry.type === 'byte' || entry.type === 'uint8_t' || entry.type === 'int8_t' || entry.type === 'bool') ? 1
                : ((entry.type === 'short' || entry.type === 'uint16_t' || entry.type === 'int16_t') ? 2 : 4);
              return entry.value.length * elSz;
            }
          }
          const val = yield* this._evalExpr(targetNode, env);
          if (Array.isArray(val)) return val.length * 4;
          if (typeof val === 'string') return val.length + 1;
          return 4;
        }

        case 'Unary': {
          if (node.op === '++' || node.op === '--') {
            const lv = yield* this._evalLValue(node.arg, env);
            const cur = lv.get();
            if (cur && cur.__isPtr && cur.kind === 'arr') {
              const oldCopy = Object.assign({}, cur);
              const delta = node.op === '++' ? 1 : -1;
              const nextPtr = Object.assign({}, cur, { offset: cur.offset + delta, addr: cur.addr + delta * 4 });
              lv.set(nextPtr);
              return node.prefix ? nextPtr : oldCopy;
            }
            const oldVal = Number(cur);
            const newVal = node.op === '++' ? oldVal + 1 : oldVal - 1;
            lv.set(newVal);
            return node.prefix ? newVal : oldVal;
          }
          const v = yield* this._evalExpr(node.arg, env);
          if (node.op === '+') return +v;
          if (node.op === '-') return -v;
          if (node.op === '!') return !isTruthy(v);
          if (node.op === '~') return ~Math.trunc(Number(v));
          return v;
        }

        case 'Assign': {
          const lv = yield* this._evalLValue(node.left, env);
          const rhs = yield* this._evalExpr(node.right, env);
          if (node.op === '=') { lv.set(rhs); return lv.get(); }
          const cur = lv.get();
          if (cur && cur.__isPtr && cur.kind === 'arr' && (node.op === '+=' || node.op === '-=')) {
            const d = Math.trunc(Number(rhs)) * (node.op === '+=' ? 1 : -1);
            const nextPtr = Object.assign({}, cur, { offset: cur.offset + d, addr: cur.addr + d * 4 });
            lv.set(nextPtr);
            return nextPtr;
          }
          let res;
          if (node.op === '+=') {
            if (typeof cur === 'string' || typeof rhs === 'string') {
              const rStr = formatNumberPrint(rhs, undefined, this._isCharExpr(node.right, env));
              res = formatNumberPrint(cur, undefined, this._isCharExpr(node.left, env)) + rStr;
            } else {
              res = cur + rhs;
            }
          } else if (node.op === '-=') res = cur - rhs;
          else if (node.op === '*=') res = cur * rhs;
          else if (node.op === '/=') {
            if (Number(rhs) === 0) throw new DA.McuError(node.line, `Satır ${node.line}: Sıfıra bölme hatası.`, 'runtime');
            res = cur / rhs;
          } else if (node.op === '%=') {
            if (Number(rhs) === 0) throw new DA.McuError(node.line, `Satır ${node.line}: Sıfıra mod alma (bölme) hatası.`, 'runtime');
            res = cur % rhs;
          } else if (node.op === '&=') res = cur & rhs;
          else if (node.op === '|=') res = cur | rhs;
          else if (node.op === '^=') res = cur ^ rhs;
          else if (node.op === '<<=') res = cur << rhs;
          else if (node.op === '>>=') res = cur >> rhs;
          lv.set(res);
          return lv.get();
        }

        case 'Ternary': {
          const c = isTruthy(yield* this._evalExpr(node.cond, env));
          return c ? (yield* this._evalExpr(node.consequent, env)) : (yield* this._evalExpr(node.alternate, env));
        }

        case 'Binary': {
          if (node.op === '&&') {
            const l = isTruthy(yield* this._evalExpr(node.left, env));
            return l ? isTruthy(yield* this._evalExpr(node.right, env)) : false;
          }
          if (node.op === '||') {
            const l = isTruthy(yield* this._evalExpr(node.left, env));
            return l ? true : isTruthy(yield* this._evalExpr(node.right, env));
          }
          const l = yield* this._evalExpr(node.left, env);
          const r = yield* this._evalExpr(node.right, env);

          // Dizi-işaretçi bozunması (array-to-pointer decay): arr + offset
          if (Array.isArray(l) && node.op === '+' && typeof r === 'number') {
            return this._allocPtr('arr', l, Math.trunc(r), 'int');
          }
          if (Array.isArray(r) && node.op === '+' && typeof l === 'number') {
            return this._allocPtr('arr', r, Math.trunc(l), 'int');
          }

          // İşaretçi aritmetiği: ptr + n, ptr - n, ptr == nullptr
          if (l && l.__isPtr) {
            if (node.op === '+' && l.kind === 'arr') {
              const d = Math.trunc(Number(r));
              return Object.assign({}, l, { offset: l.offset + d, addr: l.addr + d * 4 });
            }
            if (node.op === '-' && l.kind === 'arr') {
              if (r && r.__isPtr) return l.offset - r.offset;
              const d = Math.trunc(Number(r));
              return Object.assign({}, l, { offset: l.offset - d, addr: l.addr - d * 4 });
            }
            if (node.op === '==') return (r === null || r === 0) ? (l.addr === 0) : (r && r.__isPtr && l.addr === r.addr);
            if (node.op === '!=') return (r === null || r === 0) ? (l.addr !== 0) : !(r && r.__isPtr && l.addr === r.addr);
          }

          switch (node.op) {
            case '+':
              if (typeof l === 'string' || typeof r === 'string') {
                return formatNumberPrint(l, undefined, this._isCharExpr(node.left, env)) + formatNumberPrint(r, undefined, this._isCharExpr(node.right, env));
              }
              return l + r;
            case '-': return l - r;
            case '*': return l * r;
            case '/':
              if (Number(r) === 0) throw new DA.McuError(node.line, `Satır ${node.line}: Sıfıra bölme hatası.`, 'runtime');
              return (Number.isInteger(l) && Number.isInteger(r) && !this._isFloatExpr(node.left, env) && !this._isFloatExpr(node.right, env))
                ? Math.trunc(l / r) : (l / r);
            case '%':
              if (Number(r) === 0) throw new DA.McuError(node.line, `Satır ${node.line}: Sıfıra mod alma hatası.`, 'runtime');
              return l % r;
            case '==': return l == r;
            case '!=': return l != r;
            case '<': return l < r;
            case '<=': return l <= r;
            case '>': return l > r;
            case '>=': return l >= r;
            case '&': return Math.trunc(l) & Math.trunc(r);
            case '|': return Math.trunc(l) | Math.trunc(r);
            case '^': return Math.trunc(l) ^ Math.trunc(r);
            case '<<': return Math.trunc(l) << Math.trunc(r);
            case '>>': return Math.trunc(l) >> Math.trunc(r);
          }
          return 0;
        }

        case 'Index': {
          const obj = yield* this._evalExpr(node.object, env);
          const idx = Math.trunc(Number(yield* this._evalExpr(node.index, env)));
          if (obj && obj.__isPtr && obj.kind === 'arr') {
            if (obj.freed) throw new DA.McuError(node.line, `Satır ${node.line}: Serbest bırakılmış bellek bloğuna erişim.`, 'runtime');
            const pos = obj.offset + idx;
            if (pos < 0 || pos >= obj.target.length) throw new DA.McuError(node.line, `Satır ${node.line}: İşaretçi indeksi sınır dışında (${pos}).`, 'runtime');
            return obj.target[pos];
          }
          if (typeof obj === 'string') return obj.charCodeAt(idx) || 0;
          if (!Array.isArray(obj)) throw new DA.McuError(node.line, `Satır ${node.line}: Dizi olmayan değere indeks erişimi.`, 'runtime');
          if (idx < 0 || idx >= obj.length) {
            throw new DA.McuError(node.line, `Satır ${node.line}: Dizi indeksi sınır dışında (indeks: ${idx}, boyut: ${obj.length}).`, 'runtime');
          }
          return obj[idx];
        }

        case 'Member': {
          const obj = yield* this._evalExpr(node.object, env);
          if (obj && obj.__isObj) {
            if (obj.__fields[node.prop]) return obj.__fields[node.prop].value;
            if (obj.__methods[node.prop]) return { __boundObj: obj, __prop: node.prop };
            throw new DA.McuError(node.line, `Satır ${node.line}: '${obj.__className}' sınıfında '${node.prop}' üyesi yok.`, 'runtime');
          }
          if (obj && obj.__isStruct) {
            if (!Object.prototype.hasOwnProperty.call(obj, node.prop)) {
              throw new DA.McuError(node.line, `Satır ${node.line}: '${obj.__structType}' yapısında '${node.prop}' alanı yok.`, 'runtime');
            }
            return obj[node.prop];
          }
          if (obj && obj.__isBuiltinObj && Object.prototype.hasOwnProperty.call(obj, node.prop) && typeof obj[node.prop] !== 'function') {
            return obj[node.prop];
          }
          return { __boundObj: obj, __prop: node.prop };
        }

        case 'ArrowMember': {
          const ptr = yield* this._evalExpr(node.object, env);
          const target = (ptr && ptr.__isPtr) ? this._derefLValue(ptr, node.line).get() : ptr;
          if (target && target.__isObj) {
            if (target.__fields[node.prop]) return target.__fields[node.prop].value;
            if (target.__methods[node.prop]) return { __boundObj: target, __prop: node.prop };
          }
          if (target && target.__isStruct && Object.prototype.hasOwnProperty.call(target, node.prop)) {
            return target[node.prop];
          }
          return { __boundObj: target, __prop: node.prop };
        }

        case 'ScopeAccess': {
          const scopeObj = yield* this._evalExpr(node.object, env);
          if (scopeObj && scopeObj.__isBuiltinObj && Object.prototype.hasOwnProperty.call(scopeObj, node.prop)) {
            return scopeObj[node.prop];
          }
          return { __scopeObj: scopeObj, __prop: node.prop };
        }

        case 'Call': {
          const args = [];
          for (const a of node.args) args.push(yield* this._evalExpr(a, env));

          // Statik / kapsam çağrısı: BLEDevice::init(...), BaseClass::method(...)
          if (node.callee.type === 'ScopeAccess') {
            const scopeObj = yield* this._evalExpr(node.callee.object, env);
            const prop = node.callee.prop;
            if (scopeObj && scopeObj.__isBuiltinObj && typeof scopeObj[prop] === 'function') {
              return scopeObj[prop].apply(scopeObj, args);
            }
            if (scopeObj && scopeObj.__isClassRef && this.classes.has(scopeObj.name)) {
              const cls = this.classes.get(scopeObj.name);
              const m = cls.methods.find(x => x.name === prop);
              if (m) {
                let curEnv = env;
                let boundInst = null;
                while (curEnv) {
                  if (curEnv.__boundInstance) { boundInst = curEnv.__boundInstance; break; }
                  curEnv = curEnv.parent;
                }
                if (boundInst) return yield* this._callClassMethod(boundInst, m, args, node.line, node.args, env);
                return yield* this._callUserFunc(m, args, node.line, node.args, env);
              }
            }
            throw new DA.McuError(node.line, `Satır ${node.line}: Tanımsız kapsam çağrısı: '::${prop}()'.`, 'runtime');
          }

          // Metot çağrısı: obj.method(...) veya ptr->method(...)
          if (node.callee.type === 'Member' || node.callee.type === 'ArrowMember') {
            let obj = yield* this._evalExpr(node.callee.object, env);
            if (node.callee.type === 'ArrowMember' && obj && obj.__isPtr) {
              obj = this._derefLValue(obj, node.line).get();
            }
            const method = node.callee.prop;
            if (typeof obj === 'string') {
              const res = this._callStringMethod(obj, method, args, node.line);
              if (['trim', 'toUpperCase', 'toLowerCase', 'concat', 'replace', 'remove', 'setCharAt'].includes(method)) {
                try {
                  const lv = yield* this._evalLValue(node.callee.object, env);
                  lv.set(res);
                } catch (_) {}
              }
              return res;
            }
            if (obj && obj.__isObj && obj.__methods && obj.__methods[method]) {
              return yield* this._callClassMethod(obj, obj.__methods[method], args, node.line, node.args, env);
            }
            if (obj && obj.__isBuiltinObj && typeof obj[method] === 'function') {
              if ((method === 'print' || method === 'println') && node.args.length >= 1) {
                obj.__nextArgIsChar = this._isCharExpr(node.args[0], env);
              }
              const ret = obj[method].apply(obj, args);
              if (method === 'get' && node.callee.object.type === 'Ident' && node.callee.object.name === 'EEPROM' && node.args.length >= 2) {
                try {
                  const lv = yield* this._evalLValue(node.args[1], env);
                  lv.set(ret);
                } catch (_) {}
              }
              return ret;
            }
            throw new DA.McuError(node.line, `Satır ${node.line}: Tanımsız metot çağrısı: '${node.callee.type === 'ArrowMember' ? '->' : '.'}${method}()'.`, 'runtime');
          }

          if (node.callee.type === 'Ident') {
            const fnName = node.callee.name;
            if ((fnName === 'bitSet' || fnName === 'bitClear' || fnName === 'bitWrite') && node.args.length >= 2) {
              const cur = Math.trunc(Number(args[0]) || 0);
              const bit = Math.trunc(Number(args[1]) || 0);
              const nextVal = fnName === 'bitSet'
                ? (cur | (1 << bit))
                : (fnName === 'bitClear' ? (cur & ~(1 << bit)) : (isTruthy(args[2]) ? (cur | (1 << bit)) : (cur & ~(1 << bit))));
              try {
                const lv = yield* this._evalLValue(node.args[0], env);
                lv.set(nextVal);
              } catch (_) {}
              return nextVal;
            }
            if (fnName === 'sprintf' || fnName === 'snprintf') {
              const isSn = fnName === 'snprintf';
              const maxLen = isSn ? Math.max(0, Math.trunc(Number(args[1]) || 0)) : 4096;
              const fmtStr = isSn ? args[2] : args[1];
              const fmtArgs = isSn ? args.slice(3) : args.slice(2);
              const formatted = formatPrintf(fmtStr, fmtArgs);
              const written = isSn && maxLen > 0 ? formatted.slice(0, maxLen - 1) : (isSn ? '' : formatted);
              const dst = args[0];
              if (Array.isArray(dst)) {
                for (let k = 0; k < written.length && k < dst.length; k++) dst[k] = written.charCodeAt(k);
                if (written.length < dst.length) dst[written.length] = 0;
                else if (dst.length > 0) dst[dst.length - 1] = 0;
              } else if (dst && dst.__isPtr && dst.kind === 'arr') {
                for (let k = 0; k < written.length && (dst.offset + k) < dst.target.length; k++) {
                  dst.target[dst.offset + k] = written.charCodeAt(k);
                }
                const endIdx = dst.offset + written.length;
                if (endIdx < dst.target.length) dst.target[endIdx] = 0;
              } else {
                try {
                  const lv = yield* this._evalLValue(node.args[0], env);
                  lv.set(written);
                } catch (_) {}
              }
              return formatted.length;
            }

            // Lambda veya fonksiyon işaretçisi değişkeni mi?
            const entry = env.lookup(fnName);
            if (entry && entry.value) {
              if (entry.value.__isLambda) return yield* this._callLambda(entry.value, args, node.line, node.args, env);
              if (entry.value.__isFuncRef && this.functions.has(entry.value.name)) {
                const fn = this._resolveUserFunc(entry.value.name, args.length);
                if (fn) return yield* this._callUserFunc(fn, args, node.line, node.args, env);
              }
            }
            // Sınıf metodu içinden başka bir metot çağrısı mı?
            let curEnv = env;
            while (curEnv) {
              if (curEnv.__boundInstance && curEnv.__boundInstance.__methods && curEnv.__boundInstance.__methods[fnName]) {
                return yield* this._callClassMethod(curEnv.__boundInstance, curEnv.__boundInstance.__methods[fnName], args, node.line, node.args, env);
              }
              curEnv = curEnv.parent;
            }
            if (this.functions.has(fnName)) {
              const fn = this._resolveUserFunc(fnName, args.length);
              if (fn) return yield* this._callUserFunc(fn, args, node.line, node.args, env);
            }
            if (this.classes.has(fnName)) {
              return yield* this._instantiateClass(fnName, args, env, node.line);
            }
            return yield* this._callBuiltinFunc(fnName, args, node.line);
          }

          // Doğrudan lambda çağrısı: ([](int x){ return x+1; })(5)
          const calleeVal = yield* this._evalExpr(node.callee, env);
          if (calleeVal && calleeVal.__isLambda) {
            return yield* this._callLambda(calleeVal, args, node.line, node.args, env);
          }

          throw new DA.McuError(node.line, `Satır ${node.line}: Geçersiz fonksiyon çağrısı.`, 'runtime');
        }
      }
      return 0;
    }

    _callStringMethod(str, method, args, line) {
      switch (method) {
        case 'length': return str.length;
        case 'substring': return args.length >= 2 ? str.substring(args[0], args[1]) : str.substring(args[0]);
        case 'indexOf': return args.length >= 2 ? str.indexOf(String(args[0]), args[1]) : str.indexOf(String(args[0]));
        case 'lastIndexOf': return args.length >= 2 ? str.lastIndexOf(String(args[0]), args[1]) : str.lastIndexOf(String(args[0]));
        case 'charAt': return str.charAt(args[0] || 0);
        case 'c_str': return str;
        case 'toInt': return parseInt(str, 10) || 0;
        case 'toFloat': return parseFloat(str) || 0;
        case 'toUpperCase': return str.toUpperCase();
        case 'toLowerCase': return str.toLowerCase();
        case 'trim': return str.trim();
        case 'equals': return str === String(args[0]);
        case 'equalsIgnoreCase': return str.toLowerCase() === String(args[0]).toLowerCase();
        case 'compareTo': { const o = String(args[0]); return str < o ? -1 : (str > o ? 1 : 0); }
        case 'startsWith': return str.startsWith(String(args[0]));
        case 'endsWith': return str.endsWith(String(args[0]));
        case 'concat': return str + String(args[0]);
        case 'replace': return str.split(String(args[0])).join(String(args[1]));
        case 'remove': {
          const idx = Math.max(0, Math.trunc(Number(args[0]) || 0));
          const cnt = args.length >= 2 ? Math.max(0, Math.trunc(Number(args[1]) || 0)) : str.length;
          return str.slice(0, idx) + str.slice(idx + cnt);
        }
        case 'setCharAt': {
          const idx = Math.trunc(Number(args[0]) || 0);
          const ch = typeof args[1] === 'number' ? String.fromCharCode(args[1]) : String(args[1] || '').charAt(0);
          return (idx >= 0 && idx < str.length) ? (str.slice(0, idx) + ch + str.slice(idx + 1)) : str;
        }
        default:
          throw new DA.McuError(line, `Satır ${line}: String nesnesinde '.${method}()' metodu desteklenmiyor.`, 'unsupported');
      }
    }

    *_callBuiltinFunc(name, args, line) {
      const circuit = this.getCircuit();
      const bs = this.simulator.state.boards[this.boardId];
      const spec = this.boardDef.mcuSpec;

      switch (name) {
        case 'pinMode': {
          const pid = this.resolvePinId(args[0], line);
          if (!pid || !bs || !bs.pinStates[pid]) {
            this.onWarning(`Satır ${line}: pinMode(${args[0]}) için geçerli kart pini bulunamadı.`);
            return;
          }
          const m = Number(args[1]);
          const modeStr = m === 1 ? 'OUTPUT' : m === 2 ? 'INPUT_PULLUP' : m === 3 ? 'INPUT_PULLDOWN' : 'INPUT';
          if (modeStr === 'OUTPUT' && spec.inputOnlyPins.includes(Math.trunc(Number(args[0])))) {
            this.onWarning(`Satır ${line}: ${this.boardDef.name} üzerinde GPIO${args[0]} yalnızca giriş (input-only) pinidir, OUTPUT olarak sürülemez.`);
            return;
          }
          bs.pinStates[pid].mode = modeStr;
          bs.pinStates[pid].explicitInput = (modeStr === 'INPUT');
          return;
        }

        case 'digitalWrite': {
          const pid = this.resolvePinId(args[0], line);
          if (!pid || !bs || !bs.pinStates[pid]) return;
          if (spec.inputOnlyPins.includes(Math.trunc(Number(args[0])))) {
            this.onWarning(`Satır ${line}: GPIO${args[0]} yalnızca giriş pinidir, digitalWrite uygulanamaz.`);
            return;
          }
          const prevVal = bs.pinStates[pid].value;
          const val = args[1] ? 1 : 0;
          bs.pinStates[pid].value = val;
          bs.pinStates[pid].pwm = 0;
          bs.pinStates[pid].toneFreq = 0;
          // Yükselen kenarda bağlı 74HC595 latch veya A4988 STEP sürücüsünü tetikle
          if (prevVal === 0 && val === 1 && this.simulator.onPinRisingEdge) {
            this.simulator.onPinRisingEdge(circuit, this.boardId, pid);
          }
          return;
        }

        case 'digitalRead': {
          const pid = this.resolvePinId(args[0], line);
          if (!pid) return 0;
          this.simulator.step(circuit, 0);
          return this.simulator.readDigitalPin(circuit, this.boardId, pid);
        }

        case 'analogRead': {
          const pid = this.resolvePinId(args[0], line);
          if (!pid) return 0;
          this.simulator.step(circuit, 0);
          return this.simulator.readAnalogPin(circuit, this.boardId, pid);
        }

        case 'analogWrite': {
          const pid = this.resolvePinId(args[0], line);
          if (!pid || !bs || !bs.pinStates[pid]) return;
          const duty = DA.clamp(Math.round(Number(args[1]) || 0), 0, 255);
          bs.pinStates[pid].mode = 'OUTPUT';
          bs.pinStates[pid].pwm = duty;
          bs.pinStates[pid].value = duty > 0 ? 1 : 0;
          bs.pinStates[pid].toneFreq = 0;
          return;
        }

        // Harici kesmeler (attachInterrupt / detachInterrupt — fonksiyon ve lambda destekli)
        case 'digitalPinToInterrupt':
          return Math.trunc(Number(args[0]) || 0);
        case 'attachInterrupt': {
          const pid = this.resolvePinId(args[0], line);
          const fnRef = args[1];
          const mode = Math.trunc(Number(args[2]) || 1);
          const valid = fnRef && ((fnRef.__isFuncRef && this.functions.has(fnRef.name)) || fnRef.__isLambda);
          if (!pid || !valid) {
            this.onWarning(`Satır ${line}: attachInterrupt için geçerli pin veya kesme fonksiyonu bulunamadı.`);
            return;
          }
          const initVal = this.simulator.readDigitalPin(circuit, this.boardId, pid);
          this.interrupts.set(pid, { fnRef, mode, lastVal: initVal });
          return;
        }
        case 'detachInterrupt': {
          const pid = this.resolvePinId(args[0], line);
          if (pid) this.interrupts.delete(pid);
          return;
        }
        case 'makeKeymap':
          return args[0];

        // Dinamik bellek & C dize yardımcıları
        case 'malloc':
        case 'calloc': {
          const sz = name === 'calloc' ? (Math.trunc(Number(args[0]) || 0) * Math.trunc(Number(args[1]) || 1)) : Math.trunc(Number(args[0]) || 0);
          const count = Math.max(1, Math.min(4096, Math.ceil(sz / 4) || 1));
          return this._allocPtr('arr', new Array(count).fill(0), 0, 'int');
        }
        case 'free': {
          const ptr = args[0];
          if (ptr && ptr.__isPtr) ptr.freed = true;
          return;
        }
        case 'strlen': {
          const s = args[0];
          if (typeof s === 'string') return s.length;
          if (Array.isArray(s)) {
            const z = s.indexOf(0);
            return z >= 0 ? z : s.length;
          }
          return 0;
        }
        case 'strcmp': {
          const toS = (v) => Array.isArray(v) ? String.fromCharCode(...v.slice(0, v.indexOf(0) >= 0 ? v.indexOf(0) : v.length)) : String(v || '');
          const a = toS(args[0]), b = toS(args[1]);
          return a === b ? 0 : (a < b ? -1 : 1);
        }
        case 'atoi': return parseInt(String(args[0] || '0'), 10) || 0;
        case 'atof': return parseFloat(String(args[0] || '0')) || 0;

        // FreeRTOS Görev, Kuyruk ve Semafor API'si (kooperatif çoklu görev)
        case 'pdMS_TO_TICKS':
          return Math.max(0, Math.round(Number(args[0]) || 0));
        case 'xTaskGetTickCount':
          return Math.floor(this.virtualTimeMs);
        case 'xTaskCreate':
        case 'xTaskCreatePinnedToCore': {
          const fnRef = args[0];
          const taskName = String(args[1] || 'task');
          const taskParam = args[3] !== undefined ? args[3] : null;
          const prio = Number(args[4]) || 1;
          const outHandlePtr = args[5];
          const core = name === 'xTaskCreatePinnedToCore' ? (Number(args[6]) || 0) : 0;
          let gen = null;
          if (fnRef && fnRef.__isFuncRef && this.functions.has(fnRef.name)) {
            const taskFn = this._resolveUserFunc(fnRef.name, 1);
            if (taskFn) gen = this._callUserFunc(taskFn, [taskParam], line);
          } else if (fnRef && fnRef.__isLambda) {
            gen = this._callLambda(fnRef, [taskParam], line);
          }
          if (!gen) {
            this.onWarning(`Satır ${line}: ${name} için geçerli görev fonksiyonu bulunamadı.`);
            return 0;
          }
          const taskObj = {
            __isBuiltinObj: true,
            name: taskName,
            gen,
            sleepUntilMs: this.virtualTimeMs,
            priority: prio,
            core,
            deleted: false
          };
          this.rtosTasks.push(taskObj);
          if (outHandlePtr && outHandlePtr.__isPtr && outHandlePtr.kind === 'var') {
            outHandlePtr.target.value = taskObj;
          }
          return 1; // pdPASS
        }
        case 'vTaskDelay': {
          const ticks = Math.max(0, Number(args[0]) || 0);
          yield { type: 'delay', ms: ticks };
          return;
        }
        case 'vTaskDelete': {
          const handle = args[0];
          if (!handle) {
            yield { type: 'taskDelete' };
          } else if (handle.deleted !== undefined) {
            handle.deleted = true;
          }
          return;
        }
        case 'xQueueCreate': {
          const maxLen = Math.max(1, Math.trunc(Number(args[0]) || 8));
          return { __isBuiltinObj: true, __isQueue: true, maxLen, items: [] };
        }
        case 'xQueueSend':
        case 'xQueueSendToBack': {
          const q = args[0];
          const itemPtr = args[1];
          const waitTicks = Math.max(0, Number(args[2]) || 0);
          if (!q || !q.__isQueue) return 0;
          const deadline = waitTicks >= 0xffffff00 ? Infinity : (this.virtualTimeMs + waitTicks);
          while (this.running && q.items.length >= q.maxLen && this.virtualTimeMs < deadline) {
            yield { type: 'delay', ms: 1 };
          }
          if (q.items.length >= q.maxLen) return 0;
          const val = (itemPtr && itemPtr.__isPtr) ? this._derefLValue(itemPtr, line).get() : itemPtr;
          q.items.push((val && val.__isStruct) ? Object.assign({}, val) : val);
          return 1; // pdTRUE
        }
        case 'xQueueReceive': {
          const q = args[0];
          const outPtr = args[1];
          const waitTicks = Math.max(0, Number(args[2]) || 0);
          if (!q || !q.__isQueue) return 0;
          const deadline = waitTicks >= 0xffffff00 ? Infinity : (this.virtualTimeMs + waitTicks);
          while (this.running && q.items.length === 0 && this.virtualTimeMs < deadline) {
            yield { type: 'delay', ms: 1 };
          }
          if (q.items.length === 0) return 0;
          const val = q.items.shift();
          if (outPtr && outPtr.__isPtr) {
            this._derefLValue(outPtr, line).set(val);
          }
          return 1; // pdTRUE
        }
        case 'uxQueueMessagesWaiting': {
          const q = args[0];
          return (q && q.__isQueue) ? q.items.length : 0;
        }
        case 'xSemaphoreCreateMutex':
          return { __isBuiltinObj: true, __isSem: true, count: 1, max: 1 };
        case 'xSemaphoreCreateBinary':
          return { __isBuiltinObj: true, __isSem: true, count: 0, max: 1 };
        case 'xSemaphoreTake': {
          const s = args[0];
          const waitTicks = Math.max(0, Number(args[1]) || 0);
          if (!s || !s.__isSem) return 0;
          const deadline = waitTicks >= 0xffffff00 ? Infinity : (this.virtualTimeMs + waitTicks);
          while (this.running && s.count <= 0 && this.virtualTimeMs < deadline) {
            yield { type: 'delay', ms: 1 };
          }
          if (s.count <= 0) return 0;
          s.count--;
          return 1;
        }
        case 'xSemaphoreGive': {
          const s = args[0];
          if (!s || !s.__isSem) return 0;
          if (s.count < s.max) s.count++;
          return 1;
        }

        // ESP32 LEDC PWM API (v2 & v3 uyumlu)
        case 'ledcSetup': {
          const ch = Math.trunc(Number(args[0]) || 0);
          const res = Math.trunc(Number(args[2]) || 8);
          this.ledcChannels[ch] = Object.assign(this.ledcChannels[ch] || {}, { maxVal: (1 << res) - 1 });
          return;
        }
        case 'ledcAttachPin': {
          const pid = this.resolvePinId(args[0], line);
          const ch = Math.trunc(Number(args[1]) || 0);
          this.ledcChannels[ch] = Object.assign(this.ledcChannels[ch] || { maxVal: 255 }, { pinId: pid });
          if (pid && bs && bs.pinStates[pid]) bs.pinStates[pid].mode = 'OUTPUT';
          return;
        }
        case 'ledcAttach': {
          const pid = this.resolvePinId(args[0], line);
          const res = Math.trunc(Number(args[2]) || 8);
          if (pid) {
            this.ledcChannels['pin_' + args[0]] = { pinId: pid, maxVal: (1 << res) - 1 };
            if (bs && bs.pinStates[pid]) bs.pinStates[pid].mode = 'OUTPUT';
          }
          return true;
        }
        case 'ledcWrite': {
          const key = this.ledcChannels['pin_' + args[0]] ? ('pin_' + args[0]) : Math.trunc(Number(args[0]) || 0);
          const cfg = this.ledcChannels[key];
          if (cfg && cfg.pinId && bs && bs.pinStates[cfg.pinId]) {
            const ratio = DA.clamp((Number(args[1]) || 0) / (cfg.maxVal || 255), 0, 1);
            bs.pinStates[cfg.pinId].mode = 'OUTPUT';
            bs.pinStates[cfg.pinId].pwm = Math.round(ratio * 255);
            bs.pinStates[cfg.pinId].value = ratio > 0 ? 1 : 0;
          }
          return;
        }

        case 'delay': {
          const ms = Math.max(0, Number(args[0]) || 0);
          yield { type: 'delay', ms };
          return;
        }
        case 'delayMicroseconds': {
          const us = Math.max(0, Number(args[0]) || 0);
          yield { type: 'delayUs', us };
          return;
        }
        case 'millis': return Math.floor(this.virtualTimeMs);
        case 'micros': return Math.floor(this.virtualTimeMs * 1000);

        case 'tone': {
          const pid = this.resolvePinId(args[0], line);
          const freq = Math.max(31, Math.round(Number(args[1]) || 440));
          const dur = args.length >= 3 ? Math.max(0, Number(args[2]) || 0) : 0;
          if (pid && bs && bs.pinStates[pid]) {
            bs.pinStates[pid].mode = 'OUTPUT';
            bs.pinStates[pid].toneFreq = freq;
            bs.pinStates[pid].value = 1;
            bs.pinStates[pid].toneEndMs = dur > 0 ? (this.virtualTimeMs + dur) : 0;
          }
          return;
        }
        case 'noTone': {
          const pid = this.resolvePinId(args[0], line);
          if (pid && bs && bs.pinStates[pid]) {
            bs.pinStates[pid].toneFreq = 0;
            bs.pinStates[pid].value = 0;
            bs.pinStates[pid].toneEndMs = 0;
          }
          return;
        }

        case 'pulseIn': {
          const pid = this.resolvePinId(args[0], line);
          if (!pid) return 0;
          const dev = this.simulator.findDeviceOnPin(circuit, this.boardId, pid, 'hcsr04', 'ECHO');
          if (dev) {
            const nl = this.simulator.state.netlist;
            const netV = this.simulator.state.netVoltages || {};
            if (nl) {
              const vccNet = nl.pinToNet.get(`${dev.id}:VCC`);
              const gndNet = nl.pinToNet.get(`${dev.id}:GND`);
              const vVcc = vccNet != null ? netV[vccNet] : null;
              const vGnd = gndNet != null ? netV[gndNet] : null;
              if (vVcc == null || vGnd == null || (vVcc - vGnd) < 2.5) return 0;
            }
            const distCm = Number(dev.props && dev.props.distanceCm != null ? dev.props.distanceCm : 45);
            return Math.round(distCm * 58.31);
          }
          return 0;
        }

        case 'shiftOut': {
          const dataPin = this.resolvePinId(args[0], line);
          const clockPin = this.resolvePinId(args[1], line);
          const bitOrder = Number(args[2]);
          let val = Math.trunc(Number(args[3]) || 0) & 0xff;
          if (bitOrder === 0) {
            let rev = 0;
            for (let b = 0; b < 8; b++) if (val & (1 << b)) rev |= (1 << (7 - b));
            val = rev;
          }
          if (dataPin && bs && bs.pinStates[dataPin]) bs.pinStates[dataPin].value = val & 1;
          if (clockPin && bs && bs.pinStates[clockPin]) bs.pinStates[clockPin].value = 0;
          if (dataPin && this.simulator.onShiftOutByte) {
            this.simulator.onShiftOutByte(circuit, this.boardId, dataPin, val, clockPin);
          }
          return;
        }

        // Matematik & Yardımcı Arduino Fonksiyonları
        case 'F': return String(args[0] == null ? '' : args[0]);
        case 'map': {
          const [x, inMin, inMax, outMin, outMax] = args.map(Number);
          if (inMax === inMin) return outMin;
          return Math.trunc((x - inMin) * (outMax - outMin) / (inMax - inMin) + outMin);
        }
        case 'constrain': return DA.clamp(Number(args[0]), Number(args[1]), Number(args[2]));
        case 'min': return Math.min(Number(args[0]), Number(args[1]));
        case 'max': return Math.max(Number(args[0]), Number(args[1]));
        case 'abs': return Math.abs(Number(args[0]));
        case 'sq': return Number(args[0]) * Number(args[0]);
        case 'sqrt': return Math.sqrt(Math.max(0, Number(args[0])));
        case 'pow': return Math.pow(Number(args[0]), Number(args[1]));
        case 'sin': return Math.sin(Number(args[0]));
        case 'cos': return Math.cos(Number(args[0]));
        case 'tan': return Math.tan(Number(args[0]));
        case 'round': return Math.round(Number(args[0]));
        case 'floor': return Math.floor(Number(args[0]));
        case 'ceil': return Math.ceil(Number(args[0]));
        case 'isnan': return Number.isNaN(Number(args[0]));
        case 'isinf': return !Number.isFinite(Number(args[0]));
        case 'randomSeed': this.rng.seed(args[0]); return;
        case 'random': {
          if (args.length === 1) {
            const hi = Math.max(1, Math.trunc(Number(args[0])));
            return Math.floor(this.rng.next() * hi);
          }
          const lo = Math.trunc(Number(args[0]));
          const hi = Math.trunc(Number(args[1]));
          if (hi <= lo) return lo;
          return lo + Math.floor(this.rng.next() * (hi - lo));
        }
        case 'bitRead': return (Math.trunc(Number(args[0])) >> Math.trunc(Number(args[1]))) & 1;
        case 'bitSet': return Math.trunc(Number(args[0])) | (1 << Math.trunc(Number(args[1])));
        case 'bitClear': return Math.trunc(Number(args[0])) & ~(1 << Math.trunc(Number(args[1])));
        case 'highByte': return (Math.trunc(Number(args[0])) >> 8) & 0xff;
        case 'lowByte': return Math.trunc(Number(args[0])) & 0xff;
        case 'isDigit': return /^[0-9]$/.test(String.fromCharCode(Number(args[0])));
        case 'isAlpha': return /^[A-Za-z]$/.test(String.fromCharCode(Number(args[0])));

        default:
          throw new DA.McuError(line, `Satır ${line}: Tanımsız fonksiyon: '${name}()'.`, 'runtime');
      }
    }
  }

  DA.McuVM = McuVM;
})(typeof window !== 'undefined' ? window : globalThis);
