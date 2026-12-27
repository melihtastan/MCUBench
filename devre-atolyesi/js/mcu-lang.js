/* Devre Atölyesi — Arduino / ESP Gömülü C++ Önişlemci, Lexer ve AST Ayrıştırıcı
 * Destekler: temel C++, struct, class (kalıtım, kurucu, this), temel template, işaretçiler (*, &, ->),
 * new/delete/malloc/free, lambda, goto, try/catch/throw, typedef, çoklu sekme ve 40+ başlık.
 */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  class McuError extends Error {
    constructor(line, message, kind) {
      super(message);
      this.name = 'McuError';
      this.line = line || 1;
      this.kind = kind || 'error'; // 'syntax' | 'unsupported' | 'runtime'
    }
  }
  DA.McuError = McuError;

  DA.SUPPORTED_LIBRARIES = new Set([
    // Çekirdek C/C++ & Arduino
    'Arduino.h',
    'math.h',
    'stdint.h',
    'stdbool.h',
    'stdlib.h',
    'string.h',
    'stdio.h',
    // Temel Donanım & Ekran & Sensörler
    'Servo.h',
    'ESP32Servo.h',
    'DHT.h',
    'NewPing.h',
    'Ultrasonic.h',
    'Wire.h',
    'LiquidCrystal.h',
    'LiquidCrystal_I2C.h',
    'Adafruit_GFX.h',
    'Adafruit_SSD1306.h',
    'SoftwareSerial.h',
    'Stepper.h',
    'EEPROM.h',
    'Adafruit_NeoPixel.h',
    'Keypad.h',
    'Adafruit_BMP280.h',
    'MPU6050.h',
    'OneWire.h',
    'DallasTemperature.h',
    'TM1637Display.h',
    // SPI, Dosya Sistemi, NVS & FreeRTOS
    'SPI.h',
    'FS.h',
    'SD.h',
    'SPIFFS.h',
    'LittleFS.h',
    'Preferences.h',
    'FreeRTOS.h',
    'freertos/FreeRTOS.h',
    'freertos/task.h',
    'freertos/queue.h',
    'freertos/semphr.h',
    // Sanal Wi-Fi, Web Sunucu, HTTP & BLE
    'WiFi.h',
    'ESP8266WiFi.h',
    'WebServer.h',
    'ESP8266WebServer.h',
    'HTTPClient.h',
    'BLEDevice.h',
    'BLEServer.h',
    'BLEUtils.h',
    'BLE2902.h'
  ]);

  const LIBRARY_CLASSES = new Set([
    'Servo',
    'DHT',
    'NewPing',
    'Ultrasonic',
    'LiquidCrystal',
    'LiquidCrystal_I2C',
    'Adafruit_SSD1306',
    'SoftwareSerial',
    'Stepper',
    'Adafruit_NeoPixel',
    'Keypad',
    'Adafruit_BMP280',
    'MPU6050',
    'OneWire',
    'DallasTemperature',
    'TM1637Display',
    'File',
    'Preferences',
    'SPISettings',
    'WebServer',
    'ESP8266WebServer',
    'HTTPClient',
    'IPAddress',
    'BLEServer',
    'BLEService',
    'BLECharacteristic',
    'BLEAdvertising',
    'BLECharacteristicCallbacks',
    'BLEServerCallbacks'
  ]);

  const TYPE_KEYWORDS = new Set([
    'void', 'int', 'long', 'short', 'byte', 'char', 'float', 'double', 'auto',
    'bool', 'boolean', 'String', 'unsigned', 'signed', 'size_t', 'word',
    'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t',
    'TaskHandle_t', 'QueueHandle_t', 'SemaphoreHandle_t', 'BaseType_t', 'TickType_t', 'UBaseType_t'
  ]);

  const QUALIFIERS = new Set(['const', 'static', 'volatile', 'inline', 'virtual', 'extern', 'mutable', 'IRAM_ATTR', 'ICACHE_RAM_ATTR', 'PROGMEM']);

  // Gerçekten desteklenmeyen donanım/derleyici düzeyindeki anahtar kelimeler
  const UNSUPPORTED_KEYWORDS = new Set([
    'asm', '__asm__', 'union', 'friend'
  ]);

  function evalPreprocCond(exprStr, defines) {
    let s = String(exprStr || '').trim();
    s = s.replace(/\bdefined\s*\(\s*([A-Za-z_]\w*)\s*\)/g, (_, name) => defines.has(name) ? '1' : '0');
    s = s.replace(/\bdefined\s+([A-Za-z_]\w*)/g, (_, name) => defines.has(name) ? '1' : '0');
    s = expandMacrosInLine(s, defines);
    s = s.replace(/\b([A-Za-z_]\w*)\b/g, (m) => (m === 'true' ? '1' : '0'));
    if (!/^[0-9xXa-fA-F\s+\-*/%<>!=&|^()?:~]+$/.test(s)) return false;
    try {
      return !!Function('"use strict"; return (' + s + ');')();
    } catch (_) {
      return false;
    }
  }

  // 1. Önişlemci (satır numaralarını koruyarak yorum, #include, #define ve koşullu derleme işler)
  DA.preprocess = function preprocess(source, extraTabs) {
    const raw = String(source || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // Çok satırlı yorumları satır sayısını koruyarak temizle
    let noComments = '';
    let i = 0;
    let inStr = false;
    let strCh = '';
    while (i < raw.length) {
      const ch = raw[i];
      const next = raw[i + 1];
      if (inStr) {
        noComments += ch;
        if (ch === '\\' && i + 1 < raw.length) {
          noComments += raw[i + 1];
          i += 2;
          continue;
        }
        if (ch === strCh) inStr = false;
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strCh = ch;
        noComments += ch;
        i++;
        continue;
      }
      if (ch === '/' && next === '/') {
        while (i < raw.length && raw[i] !== '\n') i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) {
          if (raw[i] === '\n') noComments += '\n';
          i++;
        }
        i += 2;
        continue;
      }
      noComments += ch;
      i++;
    }

    const lines = noComments.split('\n');
    const includes = [];
    const defines = new Map();
    const outLines = [];
    const condStack = []; // { parentActive, branchTaken, active }
    const isActive = () => condStack.length === 0 || condStack[condStack.length - 1].active;

    for (let ln = 0; ln < lines.length; ln++) {
      const lineNum = ln + 1;
      const line = lines[ln];
      const trimmed = line.trim();

      if (trimmed.startsWith('#')) {
        const ifdefM = trimmed.match(/^#\s*ifdef\s+([A-Za-z_]\w*)/);
        if (ifdefM) {
          const parent = isActive();
          const cond = parent && defines.has(ifdefM[1]);
          condStack.push({ parentActive: parent, branchTaken: cond, active: cond });
          outLines.push('');
          continue;
        }
        const ifndefM = trimmed.match(/^#\s*ifndef\s+([A-Za-z_]\w*)/);
        if (ifndefM) {
          const parent = isActive();
          const cond = parent && !defines.has(ifndefM[1]);
          condStack.push({ parentActive: parent, branchTaken: cond, active: cond });
          outLines.push('');
          continue;
        }
        const ifM = trimmed.match(/^#\s*if\s+(.*)$/);
        if (ifM) {
          const parent = isActive();
          const cond = parent && evalPreprocCond(ifM[1], defines);
          condStack.push({ parentActive: parent, branchTaken: cond, active: cond });
          outLines.push('');
          continue;
        }
        const elifM = trimmed.match(/^#\s*elif\s+(.*)$/);
        if (elifM) {
          if (condStack.length > 0) {
            const top = condStack[condStack.length - 1];
            if (top.parentActive && !top.branchTaken && evalPreprocCond(elifM[1], defines)) {
              top.active = true;
              top.branchTaken = true;
            } else {
              top.active = false;
            }
          }
          outLines.push('');
          continue;
        }
        if (/^#\s*else\b/.test(trimmed)) {
          if (condStack.length > 0) {
            const top = condStack[condStack.length - 1];
            top.active = top.parentActive && !top.branchTaken;
            top.branchTaken = true;
          }
          outLines.push('');
          continue;
        }
        if (/^#\s*endif\b/.test(trimmed)) {
          if (condStack.length > 0) condStack.pop();
          outLines.push('');
          continue;
        }

        if (!isActive()) {
          outLines.push('');
          continue;
        }

        const undefM = trimmed.match(/^#\s*undef\s+([A-Za-z_]\w*)/);
        if (undefM) {
          defines.delete(undefM[1]);
          outLines.push('');
          continue;
        }

        const incMatch = trimmed.match(/^#\s*include\s*[<"]([^>"]+)[>"]/);
        if (incMatch) {
          const lib = incMatch[1].trim();
          includes.push(lib);
          const localTab = extraTabs && extraTabs.find(t => t.name === lib);
          if (localTab) {
            outLines.push('');
          } else if (!DA.SUPPORTED_LIBRARIES.has(lib)) {
            throw new McuError(
              lineNum,
              `Satır ${lineNum}: '${lib}' kütüphanesi bu çevrimdışı simülatörde desteklenmiyor. Desteklenenler: Servo, DHT, NewPing, Wire, SPI, SD, SPIFFS, LittleFS, Preferences, FreeRTOS, WiFi, WebServer, HTTPClient, BLEDevice, LCD, OLED, NeoPixel, Keypad, BMP280, MPU6050, DallasTemperature, TM1637, EEPROM, SoftwareSerial, Stepper.`,
              'unsupported'
            );
          } else {
            outLines.push('');
          }
          continue;
        }

        const defFn = trimmed.match(/^#\s*define\s+([A-Za-z_]\w*)\(([^)]*)\)\s*(.*)$/);
        if (defFn) {
          const params = defFn[2].split(',').map(s => s.trim()).filter(Boolean);
          defines.set(defFn[1], { params, body: defFn[3].trim() });
          outLines.push('');
          continue;
        }

        const defVal = trimmed.match(/^#\s*define\s+([A-Za-z_]\w*)(?:\s+(.*))?$/);
        if (defVal) {
          defines.set(defVal[1], { params: null, body: (defVal[2] || '1').trim() });
          outLines.push('');
          continue;
        }

        if (/^#\s*pragma\b/.test(trimmed)) {
          outLines.push('');
          continue;
        }
        throw new McuError(lineNum, `Satır ${lineNum}: Bilinmeyen önişlemci direktifi: ${trimmed}`, 'syntax');
      }

      if (!isActive()) {
        outLines.push('');
        continue;
      }

      let expanded = line;
      if (defines.size > 0 && expanded.trim().length > 0) {
        expanded = expandMacrosInLine(expanded, defines);
      }
      outLines.push(expanded);
    }

    return {
      code: outLines.join('\n'),
      includes,
      defines
    };
  };

  function expandMacrosInLine(line, defines) {
    let res = '';
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      if (ch === '"' || ch === "'") {
        const q = ch;
        res += ch;
        i++;
        while (i < line.length) {
          res += line[i];
          if (line[i] === '\\' && i + 1 < line.length) {
            res += line[i + 1];
            i += 2;
            continue;
          }
          if (line[i] === q) { i++; break; }
          i++;
        }
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let j = i;
        while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j++;
        const ident = line.slice(i, j);
        const def = defines.get(ident);
        if (def && !def.params) {
          res += def.body;
          i = j;
          continue;
        }
        if (def && def.params && line[j] === '(') {
          let depth = 0, k = j;
          const args = [];
          let cur = '';
          for (; k < line.length; k++) {
            if (line[k] === '(') {
              if (depth > 0) cur += '(';
              depth++;
            } else if (line[k] === ')') {
              depth--;
              if (depth === 0) {
                if (cur.trim() !== '' || args.length > 0) args.push(cur.trim());
                k++;
                break;
              }
              cur += ')';
            } else if (line[k] === ',' && depth === 1) {
              args.push(cur.trim());
              cur = '';
            } else {
              cur += line[k];
            }
          }
          let body = def.body;
          def.params.forEach((p, idx) => {
            body = body.replace(new RegExp('\\b' + p + '\\b', 'g'), '(' + (args[idx] || '0') + ')');
          });
          res += body;
          i = k;
          continue;
        }
        res += ident;
        i = j;
        continue;
      }
      res += ch;
      i++;
    }
    return res;
  }

  // 2. Lexer
  const TWO_CHAR_OPS = new Set(['++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '->', '::']);
  const THREE_CHAR_OPS = new Set(['<<=', '>>=', '...']);
  const SINGLE_OPS = new Set(['+', '-', '*', '/', '%', '=', '<', '>', '!', '~', '&', '|', '^', '?', ':', ';', ',', '.', '(', ')', '{', '}', '[', ']']);

  DA.tokenize = function tokenize(code) {
    const tokens = [];
    let i = 0;
    let line = 1;
    let col = 1;

    while (i < code.length) {
      const ch = code[i];
      if (ch === '\n') { line++; col = 1; i++; continue; }
      if (/\s/.test(ch)) { col++; i++; continue; }

      // C++ Raw String Literal: R"( ... )"
      if (ch === 'R' && code[i + 1] === '"' && code[i + 2] === '(') {
        const startLine = line;
        i += 3; col += 3;
        let val = '';
        let closed = false;
        while (i < code.length) {
          if (code[i] === ')' && code[i + 1] === '"') {
            i += 2; col += 2; closed = true; break;
          }
          if (code[i] === '\n') { line++; col = 1; }
          else col++;
          val += code[i++];
        }
        if (!closed) throw new McuError(startLine, `Satır ${startLine}: Kapatılmamış ham metin sabiti R"(...)".`, 'syntax');
        tokens.push({ type: 'STRING', value: val, line: startLine });
        continue;
      }

      // String literal
      if (ch === '"') {
        const startLine = line;
        let val = '';
        i++; col++;
        let closed = false;
        while (i < code.length) {
          const c = code[i];
          if (c === '\n') break;
          if (c === '\\') {
            const nxt = code[i + 1];
            if (nxt === 'n') val += '\n';
            else if (nxt === 'r') val += '\r';
            else if (nxt === 't') val += '\t';
            else if (nxt === '"') val += '"';
            else if (nxt === '\\') val += '\\';
            else if (nxt === '0') val += '\0';
            else val += nxt || '';
            i += 2; col += 2;
            continue;
          }
          if (c === '"') { i++; col++; closed = true; break; }
          val += c;
          i++; col++;
        }
        if (!closed) throw new McuError(startLine, `Satır ${startLine}: Kapatılmamış metin sabiti (").`, 'syntax');
        // Ardışık string sabitlerini C/C++ kuralınca birleştir ("a" "b" -> "ab")
        if (tokens.length > 0 && tokens[tokens.length - 1].type === 'STRING') {
          tokens[tokens.length - 1].value += val;
        } else {
          tokens.push({ type: 'STRING', value: val, line: startLine });
        }
        continue;
      }

      // Char literal
      if (ch === "'") {
        const startLine = line;
        i++; col++;
        let val = '';
        if (code[i] === '\\') {
          const nxt = code[i + 1];
          val = nxt === 'n' ? '\n' : nxt === 't' ? '\t' : nxt === '0' ? '\0' : nxt;
          i += 2; col += 2;
        } else {
          val = code[i] || '';
          i++; col++;
        }
        if (code[i] !== "'") throw new McuError(startLine, `Satır ${startLine}: Geçersiz karakter sabiti (').`, 'syntax');
        i++; col++;
        tokens.push({ type: 'CHAR', value: val, line: startLine });
        continue;
      }

      // Sayı (hex, binary, float, int)
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(code[i + 1] || ''))) {
        const startLine = line;
        let j = i;
        if (code[j] === '0' && (code[j + 1] === 'x' || code[j + 1] === 'X')) {
          j += 2;
          while (j < code.length && /[0-9a-fA-F]/.test(code[j])) j++;
          const num = parseInt(code.slice(i, j), 16);
          while (j < code.length && /[uUlL]/.test(code[j])) j++;
          tokens.push({ type: 'NUMBER', value: num, isFloat: false, line: startLine });
          col += (j - i); i = j;
          continue;
        }
        if (code[j] === '0' && (code[j + 1] === 'b' || code[j + 1] === 'B')) {
          j += 2;
          while (j < code.length && /[01]/.test(code[j])) j++;
          const num = parseInt(code.slice(i + 2, j), 2);
          while (j < code.length && /[uUlL]/.test(code[j])) j++;
          tokens.push({ type: 'NUMBER', value: num, isFloat: false, line: startLine });
          col += (j - i); i = j;
          continue;
        }
        let isFloat = false;
        while (j < code.length && /[0-9]/.test(code[j])) j++;
        if (code[j] === '.') {
          isFloat = true;
          j++;
          while (j < code.length && /[0-9]/.test(code[j])) j++;
        }
        if (code[j] === 'e' || code[j] === 'E') {
          isFloat = true;
          j++;
          if (code[j] === '+' || code[j] === '-') j++;
          while (j < code.length && /[0-9]/.test(code[j])) j++;
        }
        const rawNum = code.slice(i, j);
        while (j < code.length && /[uUlLfF]/.test(code[j])) {
          if (code[j] === 'f' || code[j] === 'F') isFloat = true;
          j++;
        }
        tokens.push({ type: 'NUMBER', value: isFloat ? parseFloat(rawNum) : parseInt(rawNum, 10), isFloat, line: startLine });
        col += (j - i); i = j;
        continue;
      }

      // Identifier / Keyword
      if (/[A-Za-z_]/.test(ch)) {
        const startLine = line;
        let j = i;
        while (j < code.length && /[A-Za-z0-9_]/.test(code[j])) j++;
        const word = code.slice(i, j);
        if (/^B[01]{2,8}$/.test(word)) {
          tokens.push({ type: 'NUMBER', value: parseInt(word.slice(1), 2), isFloat: false, line: startLine });
        } else {
          if (UNSUPPORTED_KEYWORDS.has(word)) {
            throw new McuError(startLine, `Satır ${startLine}: '${word}' düşük seviyeli C++/makine dili özelliği bu çevrimdışı simülatörde desteklenmiyor.`, 'unsupported');
          }
          tokens.push({ type: 'IDENT', value: word, line: startLine });
        }
        col += (j - i); i = j;
        continue;
      }

      const s3 = code.slice(i, i + 3);
      if (THREE_CHAR_OPS.has(s3)) {
        tokens.push({ type: 'OP', value: s3, line });
        i += 3; col += 3; continue;
      }
      const s2 = code.slice(i, i + 2);
      if (TWO_CHAR_OPS.has(s2)) {
        tokens.push({ type: 'OP', value: s2, line });
        i += 2; col += 2; continue;
      }
      if (SINGLE_OPS.has(ch)) {
        tokens.push({ type: 'OP', value: ch, line });
        i++; col++; continue;
      }

      throw new McuError(line, `Satır ${line}: Beklenmeyen karakter '${ch}'.`, 'syntax');
    }

    tokens.push({ type: 'EOF', value: '', line });
    return tokens;
  };

  // 3. Recursive-Descent Parser (C++ OOP, Template, Pointer, Lambda, Try/Catch, Goto destekli)
  class Parser {
    constructor(tokens) {
      this.tokens = tokens;
      this.pos = 0;
      this.structTypes = new Set();
      this.classTypes = new Set();
      this.typedefAliases = new Map(); // alias -> baseType
      this.templateParams = new Set();
      this.libInstanceNames = new Set(['Wire', 'SPI', 'SD', 'SPIFFS', 'LittleFS', 'WiFi', 'EEPROM', 'Serial', 'BLEDevice']);
    }

    peek(offset) {
      return this.tokens[this.pos + (offset || 0)] || this.tokens[this.tokens.length - 1];
    }

    next() {
      const t = this.peek(0);
      if (t.type !== 'EOF') this.pos++;
      return t;
    }

    isOp(val, offset) {
      const t = this.peek(offset);
      return t.type === 'OP' && t.value === val;
    }

    isIdent(val, offset) {
      const t = this.peek(offset);
      return t.type === 'IDENT' && (val == null || t.value === val);
    }

    expectOp(val) {
      const t = this.peek(0);
      if (t.type !== 'OP' || t.value !== val) {
        throw new McuError(t.line, `Satır ${t.line}: '${val}' bekleniyordu, '${t.value || 'dosya sonu'}' bulundu.`, 'syntax');
      }
      return this.next();
    }

    expectIdent() {
      const t = this.peek(0);
      if (t.type !== 'IDENT') {
        throw new McuError(t.line, `Satır ${t.line}: İsim (tanımlayıcı) bekleniyordu, '${t.value || 'dosya sonu'}' bulundu.`, 'syntax');
      }
      return this.next();
    }

    isUserType(name) {
      return this.structTypes.has(name) || this.classTypes.has(name);
    }

    isTypeStart(offset) {
      const off = offset || 0;
      const t = this.peek(off);
      if (t.type !== 'IDENT') return false;
      if (t.value === 'std' && this.isOp('::', off + 1)) return true;
      if (t.value === 'struct' && this.peek(off + 1).type === 'IDENT' && this.isUserType(this.peek(off + 1).value)) return true;
      return QUALIFIERS.has(t.value)
        || TYPE_KEYWORDS.has(t.value)
        || LIBRARY_CLASSES.has(t.value)
        || this.structTypes.has(t.value)
        || this.classTypes.has(t.value)
        || this.typedefAliases.has(t.value)
        || this.templateParams.has(t.value);
    }

    parseTemplateArgsIfAny() {
      if (!this.isOp('<')) return null;
      const saved = this.pos;
      try {
        this.next(); // '<'
        const tArgs = [];
        while (!this.isOp('>') && this.peek().type !== 'EOF') {
          if (this.isTypeStart(0)) {
            tArgs.push(this.parseTypeSpec().base);
          } else if (this.peek().type === 'NUMBER') {
            tArgs.push(this.next().value);
          } else {
            this.pos = saved;
            return null;
          }
          if (this.isOp(',')) this.next();
          else break;
        }
        if (this.isOp('>')) {
          this.next();
          return tArgs;
        }
      } catch (_) {}
      this.pos = saved;
      return null;
    }

    parseTypeSpec() {
      const startLine = this.peek().line;
      let isConst = false;
      let isStatic = false;
      let isVirtual = false;
      while (this.peek().type === 'IDENT' && QUALIFIERS.has(this.peek().value)) {
        const q = this.next().value;
        if (q === 'const') isConst = true;
        if (q === 'static') isStatic = true;
        if (q === 'virtual') isVirtual = true;
      }

      if (this.isIdent('struct') && this.peek(1).type === 'IDENT' && this.isUserType(this.peek(1).value)) {
        this.next();
      }

      // std::string / std::function gibi niteleyiciler
      if (this.isIdent('std') && this.isOp('::', 1)) {
        this.next(); this.next();
        const sub = this.expectIdent().value;
        const base = sub === 'string' ? 'String' : sub;
        const templateArgs = this.parseTemplateArgsIfAny();
        let ptrDepth = 0;
        while (this.isOp('*')) { this.next(); ptrDepth++; }
        let isRef = false;
        if (this.isOp('&')) { this.next(); isRef = true; }
        return { base, isLibClass: false, isStruct: false, isClass: false, isConst, isStatic, isVirtual, ptrDepth, isRef, templateArgs, line: startLine };
      }

      let base = '';
      let isLibClass = false;
      let isStruct = false;
      let isClass = false;
      let templateArgs = null;

      if (this.peek().type === 'IDENT' && LIBRARY_CLASSES.has(this.peek().value)) {
        base = this.next().value;
        isLibClass = true;
      } else if (this.peek().type === 'IDENT' && this.classTypes.has(this.peek().value)) {
        base = this.next().value;
        isClass = true;
        templateArgs = this.parseTemplateArgsIfAny();
      } else if (this.peek().type === 'IDENT' && this.structTypes.has(this.peek().value)) {
        base = this.next().value;
        isStruct = true;
        templateArgs = this.parseTemplateArgsIfAny();
      } else if (this.peek().type === 'IDENT' && this.typedefAliases.has(this.peek().value)) {
        base = this.typedefAliases.get(this.next().value);
      } else if (this.peek().type === 'IDENT' && this.templateParams.has(this.peek().value)) {
        base = this.next().value;
      } else {
        const parts = [];
        while (this.peek().type === 'IDENT' && TYPE_KEYWORDS.has(this.peek().value)) {
          parts.push(this.next().value);
          const nxt = this.peek();
          if (!(nxt.type === 'IDENT' && (nxt.value === 'int' || nxt.value === 'long' || nxt.value === 'short' || nxt.value === 'char'))) {
            break;
          }
        }
        if (!parts.length) {
          throw new McuError(startLine, `Satır ${startLine}: Geçerli bir veri türü bekleniyordu.`, 'syntax');
        }
        base = parts.join(' ');
      }

      // Trailing const / ESP32-AVR öznitelikleri (ör. void IRAM_ATTR isr(), const int PROGMEM x)
      while (this.peek().type === 'IDENT' && (this.peek().value === 'const' || this.peek().value === 'IRAM_ATTR' || this.peek().value === 'ICACHE_RAM_ATTR' || this.peek().value === 'PROGMEM')) {
        if (this.next().value === 'const') isConst = true;
      }

      let ptrDepth = 0;
      while (this.isOp('*')) {
        this.next();
        ptrDepth++;
        if (this.isIdent('const')) this.next();
      }
      let isRef = false;
      if (this.isOp('&')) {
        this.next();
        isRef = true;
      }
      while (this.peek().type === 'IDENT' && (this.peek().value === 'IRAM_ATTR' || this.peek().value === 'ICACHE_RAM_ATTR' || this.peek().value === 'PROGMEM')) {
        this.next();
      }

      return { base, isLibClass, isStruct, isClass, isConst, isStatic, isVirtual, ptrDepth, isRef, templateArgs, line: startLine };
    }

    parseProgram() {
      const body = [];
      while (this.peek().type !== 'EOF') {
        if (this.isOp(';')) { this.next(); continue; }
        body.push(this.parseTopLevel());
      }
      return { type: 'Program', body };
    }

    parseTemplateHeader() {
      this.next(); // 'template'
      this.expectOp('<');
      const params = [];
      while (!this.isOp('>') && this.peek().type !== 'EOF') {
        if (this.isIdent('typename') || this.isIdent('class')) this.next();
        else if (this.isTypeStart(0)) this.parseTypeSpec(); // non-type template param (int N)
        const pName = this.expectIdent().value;
        params.push(pName);
        if (this.isOp('=')) {
          this.next();
          if (this.isTypeStart(0)) this.parseTypeSpec();
          else this.parseExpr();
        }
        if (this.isOp(',')) this.next();
        else break;
      }
      this.expectOp('>');
      return params;
    }

    parseClassOrStruct(isClassKeyword) {
      const line = this.next().line; // 'class' or 'struct'
      const nameTok = this.expectIdent();
      const name = nameTok.value;

      // Kalıtım: class Child : public Base
      let baseClass = null;
      if (this.isOp(':')) {
        this.next();
        if (this.isIdent('public') || this.isIdent('private') || this.isIdent('protected')) this.next();
        baseClass = this.expectIdent().value;
      }

      // Önceden kendi adını kayıt et (öz-referanslı işaretçiler ve kurucular için: Node* next;)
      if (isClassKeyword) this.classTypes.add(name);
      else this.structTypes.add(name);

      this.expectOp('{');
      const fields = [];
      const methods = [];
      const constructors = [];
      let destructor = null;
      let access = isClassKeyword ? 'private' : 'public';

      while (!this.isOp('}') && this.peek().type !== 'EOF') {
        if (this.isOp(';')) { this.next(); continue; }

        // public: / private: / protected:
        if ((this.isIdent('public') || this.isIdent('private') || this.isIdent('protected')) && this.isOp(':', 1)) {
          access = this.next().value;
          this.next(); // ':'
          continue;
        }

        // Yıkıcı: [virtual] ~ClassName() { ... }
        if ((this.isOp('~') && this.isIdent(name, 1)) || (this.isIdent('virtual') && this.isOp('~', 1) && this.isIdent(name, 2))) {
          if (this.isIdent('virtual')) this.next();
          const dLine = this.next().line;
          this.next(); // name
          this.parseParamList();
          const dBody = this.isOp('{') ? this.parseBlock() : (this.expectOp(';'), { type: 'Block', stmts: [], line: dLine });
          destructor = { body: dBody, line: dLine };
          continue;
        }

        // Kurucu: ClassName(params) [: initList] { ... }
        if (this.isIdent(name) && this.isOp('(', 1)) {
          const cLine = this.next().line;
          const params = this.parseParamList();
          const initList = [];
          if (this.isOp(':')) {
            this.next();
            while (!this.isOp('{') && !this.isOp(';') && this.peek().type !== 'EOF') {
              const fName = this.expectIdent().value;
              const args = this.isOp('(') ? this.parseArgList() : [];
              initList.push({ name: fName, args });
              if (this.isOp(',')) this.next();
              else break;
            }
          }
          const cBody = this.isOp('{') ? this.parseBlock() : (this.expectOp(';'), { type: 'Block', stmts: [], line: cLine });
          constructors.push({ params, initList, body: cBody, access, line: cLine });
          continue;
        }

        // Alan veya Metot
        const saved = this.pos;
        const ts = this.parseTypeSpec();
        const memNameTok = this.expectIdent();
        if (this.isOp('(')) {
          const params = this.parseParamList();
          if (this.isIdent('const')) this.next();
          if (this.isIdent('override')) this.next();
          let mBody;
          if (this.isOp('=')) {
            this.next(); this.next(); this.expectOp(';'); // = 0; pure virtual
            mBody = { type: 'Block', stmts: [], line: ts.line };
          } else if (this.isOp(';')) {
            this.next();
            mBody = { type: 'Block', stmts: [], line: ts.line };
          } else {
            mBody = this.parseBlock();
          }
          methods.push({ name: memNameTok.value, returnType: ts, params, body: mBody, access, isStatic: ts.isStatic, line: ts.line });
        } else {
          this.pos = saved;
          const decl = this.parseVarDeclStmt(true);
          for (const d of decl.decls) {
            fields.push({ typeSpec: decl.typeSpec, name: d.name, dims: d.dims, init: d.init, ptrDepth: d.ptrDepth || decl.typeSpec.ptrDepth, access, line: d.line });
          }
        }
      }

      this.expectOp('}');

      // Eğer metodu veya kurucusu veya kalıtımı varsa sınıf olarak işle
      const hasOOP = isClassKeyword || methods.length > 0 || constructors.length > 0 || baseClass != null;
      if (hasOOP) {
        this.classTypes.add(name);
      }

      let trailingVar = null;
      if (this.peek().type === 'IDENT') {
        trailingVar = this.next().value;
      }
      this.expectOp(';');

      if (hasOOP) {
        return { type: 'ClassDecl', name, baseClass, fields, methods, constructors, destructor, trailingVar, line };
      }
      return { type: 'StructDecl', name, fields, trailingVar, line };
    }

    parseTopLevel() {
      // using namespace std;
      if (this.isIdent('using')) {
        const line = this.next().line;
        while (!this.isOp(';') && this.peek().type !== 'EOF') this.next();
        if (this.isOp(';')) this.next();
        return { type: 'Noop', line };
      }

      // namespace Foo { ... } (içeriği düzleştir)
      if (this.isIdent('namespace')) {
        const line = this.next().line;
        if (this.peek().type === 'IDENT') this.next();
        const blk = this.parseBlock();
        return { type: 'Noop', line, body: blk.stmts };
      }

      // typedef OldType NewType; veya typedef struct [Tag] { ... } Alias;
      if (this.isIdent('typedef')) {
        const line = this.next().line;
        if (this.isIdent('struct') && (this.isOp('{', 1) || (this.peek(1).type === 'IDENT' && this.isOp('{', 2)))) {
          this.next(); // 'struct'
          let tagName = null;
          if (this.peek().type === 'IDENT') tagName = this.next().value;
          this.expectOp('{');
          const fields = [];
          while (!this.isOp('}') && this.peek().type !== 'EOF') {
            if (this.isOp(';')) { this.next(); continue; }
            const fDecl = this.parseVarDeclStmt(true);
            for (const d of fDecl.decls) {
              fields.push({ name: d.name, typeSpec: fDecl.typeSpec, dims: d.dims, init: d.init, ptrDepth: d.ptrDepth, line: d.line });
            }
          }
          this.expectOp('}');
          const alias = this.expectIdent().value;
          this.expectOp(';');
          this.structTypes.add(alias);
          if (tagName) this.structTypes.add(tagName);
          return { type: 'StructDecl', name: alias, aliasTag: tagName, fields, trailingVar: null, line };
        }
        const ts = this.parseTypeSpec();
        const alias = this.expectIdent().value;
        this.typedefAliases.set(alias, ts.base);
        this.expectOp(';');
        return { type: 'Noop', line };
      }

      // template <typename T> ...
      if (this.isIdent('template')) {
        const tParams = this.parseTemplateHeader();
        const prev = new Set(this.templateParams);
        for (const p of tParams) this.templateParams.add(p);
        try {
          const inner = this.parseTopLevel();
          inner.templateParams = tParams;
          return inner;
        } finally {
          this.templateParams = prev;
        }
      }

      if (this.isIdent('enum')) return this.parseEnum();
      if (this.isIdent('class') && this.peek(1).type === 'IDENT') {
        return this.parseClassOrStruct(true);
      }
      if (this.isIdent('struct') && this.peek(1).type === 'IDENT' && (this.isOp('{', 2) || this.isOp(':', 2))) {
        return this.parseClassOrStruct(false);
      }

      if (this.isTypeStart(0)) {
        const saved = this.pos;
        const typeSpec = this.parseTypeSpec();
        const nameTok = this.expectIdent();

        // Sınıf dışı metot tanımı: int Foo::get() { ... }
        if (this.isOp('::') && this.peek(1).type === 'IDENT' && this.isOp('(', 2)) {
          this.next(); // '::'
          const methodTok = this.next();
          const params = this.parseParamList();
          while (this.isIdent('const') || this.isIdent('override')) this.next();
          const body = this.parseBlock();
          return {
            type: 'OutOfLineMethodDecl',
            className: nameTok.value,
            name: methodTok.value,
            returnType: typeSpec,
            params,
            body,
            line: typeSpec.line
          };
        }

        // Kütüphane sınıfı kurucusu (pointer olmayan): DHT dht(4, DHT22); WebServer server(80);
        if (typeSpec.isLibClass && typeSpec.ptrDepth === 0 && !this.isOp('=') && !this.isOp('[')) {
          this.libInstanceNames.add(nameTok.value);
          let args = [];
          if (this.isOp('(')) args = this.parseArgList();
          this.expectOp(';');
          return { type: 'LibInstanceDecl', className: typeSpec.base, name: nameTok.value, args, line: typeSpec.line };
        }

        // Kullanıcı sınıfı doğrudan kurucu örneği: Counter c(10); veya Box<int> b(5);
        if (typeSpec.isClass && typeSpec.ptrDepth === 0 && this.isOp('(')) {
          // Fonksiyon tanımı mı yoksa nesne kurucusu mu? (Parantez içi tip ise fonksiyondur)
          const isFuncDecl = this.isOp(')', 1) ? this.isOp('{', 2) : (this.isTypeStart(1) && !this.isOp('(', 2));
          if (!isFuncDecl) {
            const args = this.parseArgList();
            this.expectOp(';');
            return { type: 'ClassInstanceDecl', className: typeSpec.base, name: nameTok.value, args, templateArgs: typeSpec.templateArgs, line: typeSpec.line };
          }
        }

        // Fonksiyon tanımı veya prototipi
        if (this.isOp('(')) {
          const params = this.parseParamList();
          if (this.isOp(';')) {
            this.next();
            return { type: 'FuncProto', returnType: typeSpec, name: nameTok.value, params, line: typeSpec.line };
          }
          const body = this.parseBlock();
          return { type: 'FuncDecl', returnType: typeSpec, name: nameTok.value, params, body, line: typeSpec.line };
        }

        this.pos = saved;
        return this.parseVarDeclStmt(true);
      }
      throw new McuError(this.peek().line, `Satır ${this.peek().line}: Üst düzeyde beklenmeyen ifade: '${this.peek().value}'.`, 'syntax');
    }

    parseEnum() {
      const line = this.next().line;
      let isScoped = false;
      if (this.isIdent('class')) { this.next(); isScoped = true; }
      let name = null;
      if (this.peek().type === 'IDENT') {
        name = this.next().value;
        this.typedefAliases.set(name, 'int');
      }
      this.expectOp('{');
      const items = [];
      let nextVal = 0;
      while (!this.isOp('}') && this.peek().type !== 'EOF') {
        const id = this.expectIdent().value;
        if (this.isOp('=')) {
          this.next();
          const expr = this.parseExpr();
          items.push({ name: id, expr });
        } else {
          items.push({ name: id, expr: null, defaultVal: nextVal });
        }
        nextVal++;
        if (this.isOp(',')) this.next();
      }
      this.expectOp('}');
      if (this.isOp(';')) this.next();
      return { type: 'EnumDecl', name, isScoped, items, line };
    }

    parseParamList() {
      this.expectOp('(');
      const params = [];
      if (this.isIdent('void') && this.isOp(')', 1)) {
        this.next();
        this.next();
        return params;
      }
      while (!this.isOp(')') && this.peek().type !== 'EOF') {
        const typeSpec = this.parseTypeSpec();
        let isRef = typeSpec.isRef || false;
        let ptrDepth = typeSpec.ptrDepth || 0;
        while (this.isOp('*')) { this.next(); ptrDepth++; }
        if (this.isOp('&')) { this.next(); isRef = true; }
        let name = '_arg' + params.length;
        if (this.peek().type === 'IDENT') name = this.next().value;
        let isArray = false;
        while (this.isOp('[')) {
          this.next();
          if (!this.isOp(']')) this.parseExpr();
          this.expectOp(']');
          isArray = true;
        }
        let defaultVal = null;
        if (this.isOp('=')) {
          this.next();
          defaultVal = this.parseExpr();
        }
        params.push({ typeSpec, name, isRef, ptrDepth, isArray, defaultVal });
        if (this.isOp(',')) this.next();
        else break;
      }
      this.expectOp(')');
      return params;
    }

    parseVarDeclStmt(expectSemi) {
      const typeSpec = this.parseTypeSpec();
      const decls = [];
      while (true) {
        let extraPtr = 0;
        while (this.isOp('*')) { this.next(); extraPtr++; }
        const nameTok = this.expectIdent();
        const dims = [];
        while (this.isOp('[')) {
          this.next();
          if (this.isOp(']')) dims.push(null);
          else dims.push(this.parseExpr());
          this.expectOp(']');
        }
        while (this.isIdent('PROGMEM') || this.isIdent('IRAM_ATTR') || this.isIdent('ICACHE_RAM_ATTR')) {
          this.next();
        }
        let init = null;
        let ctorArgs = null;
        if (this.isOp('=')) {
          this.next();
          if (this.isOp('{')) init = this.parseArrayInit();
          else init = this.parseExpr();
        } else if ((typeSpec.isClass || typeSpec.isLibClass) && (typeSpec.ptrDepth + extraPtr) === 0 && dims.length === 0 && this.isOp('(')) {
          ctorArgs = this.parseArgList();
        }
        decls.push({ name: nameTok.value, dims, init, ctorArgs, ptrDepth: typeSpec.ptrDepth + extraPtr, line: nameTok.line });
        if (this.isOp(',')) { this.next(); continue; }
        break;
      }
      if (expectSemi) this.expectOp(';');
      return { type: 'VarDecl', typeSpec, decls, line: typeSpec.line };
    }

    parseArrayInit() {
      const line = this.expectOp('{').line;
      const elements = [];
      while (!this.isOp('}') && this.peek().type !== 'EOF') {
        if (this.isOp('{')) elements.push(this.parseArrayInit());
        else elements.push(this.parseExpr());
        if (this.isOp(',')) this.next();
        else break;
      }
      this.expectOp('}');
      return { type: 'ArrayInit', elements, line };
    }

    parseBlock() {
      const line = this.expectOp('{').line;
      const stmts = [];
      while (!this.isOp('}') && this.peek().type !== 'EOF') {
        if (this.isOp(';')) { this.next(); continue; }
        stmts.push(this.parseStmt());
      }
      this.expectOp('}');
      return { type: 'Block', stmts, line };
    }

    parseStmt() {
      const t = this.peek();
      if (this.isOp('{')) return this.parseBlock();
      if (this.isIdent('if')) return this.parseIf();
      if (this.isIdent('for')) return this.parseFor();
      if (this.isIdent('while')) return this.parseWhile();
      if (this.isIdent('do')) return this.parseDoWhile();
      if (this.isIdent('switch')) return this.parseSwitch();
      if (this.isIdent('return')) return this.parseReturn();
      if (this.isIdent('break')) { this.next(); this.expectOp(';'); return { type: 'Break', line: t.line }; }
      if (this.isIdent('continue')) { this.next(); this.expectOp(';'); return { type: 'Continue', line: t.line }; }
      if (this.isIdent('enum')) return this.parseEnum();

      // goto label;
      if (this.isIdent('goto')) {
        const line = this.next().line;
        const label = this.expectIdent().value;
        this.expectOp(';');
        return { type: 'Goto', label, line };
      }

      // try { ... } catch (...) { ... }
      if (this.isIdent('try')) {
        return this.parseTryCatch();
      }

      // throw expr;
      if (this.isIdent('throw')) {
        const line = this.next().line;
        const arg = !this.isOp(';') ? this.parseExpr() : null;
        this.expectOp(';');
        return { type: 'Throw', arg, line };
      }

      // Etiket: myLabel: stmt;
      if (t.type === 'IDENT' && this.isOp(':', 1) && t.value !== 'case' && t.value !== 'default') {
        const name = this.next().value;
        this.next(); // ':'
        const stmt = this.isOp('}') ? { type: 'Noop', line: t.line } : this.parseStmt();
        return { type: 'Label', name, stmt, line: t.line };
      }

      // Değişken / Nesne / İşaretçi tanımı mı?
      if (this.isTypeStart(0) && !this.isOp('(', 1)) {
        const saved = this.pos;
        let isVarDecl = false;
        let isLibDecl = false;
        let isClassInst = false;
        try {
          const ts = this.parseTypeSpec();
          while (this.isOp('*')) this.next();
          if (ts.isLibClass && ts.ptrDepth === 0 && this.peek().type === 'IDENT' && !this.isOp('=', 1)) isLibDecl = true;
          else if (ts.isClass && ts.ptrDepth === 0 && this.peek().type === 'IDENT' && this.isOp('(', 1)) isClassInst = true;
          else if (this.peek().type === 'IDENT') isVarDecl = true;
        } catch (e) {
          if (e instanceof McuError && e.kind === 'unsupported') throw e;
        }
        this.pos = saved;
        if (isLibDecl) {
          const ts = this.parseTypeSpec();
          const nameTok = this.next();
          let args = [];
          if (this.isOp('(')) args = this.parseArgList();
          this.expectOp(';');
          return { type: 'LibInstanceDecl', className: ts.base, name: nameTok.value, args, line: ts.line };
        }
        if (isClassInst) {
          const ts = this.parseTypeSpec();
          const nameTok = this.next();
          const args = this.parseArgList();
          this.expectOp(';');
          return { type: 'ClassInstanceDecl', className: ts.base, name: nameTok.value, args, templateArgs: ts.templateArgs, line: ts.line };
        }
        if (isVarDecl) {
          return this.parseVarDeclStmt(true);
        }
      }

      const expr = this.parseExpr();
      this.expectOp(';');
      return { type: 'ExprStmt', expr, line: t.line };
    }

    parseTryCatch() {
      const line = this.next().line; // 'try'
      const tryBlock = this.parseBlock();
      if (!this.isIdent('catch')) {
        throw new McuError(this.peek().line, `Satır ${this.peek().line}: try bloğundan sonra 'catch' bekleniyordu.`, 'syntax');
      }
      this.next(); // 'catch'
      this.expectOp('(');
      let catchVar = null;
      if (this.isOp('...')) {
        this.next();
      } else if (!this.isOp(')')) {
        if (this.isTypeStart(0)) this.parseTypeSpec();
        if (this.isOp('&')) this.next();
        if (this.peek().type === 'IDENT') catchVar = this.next().value;
      }
      this.expectOp(')');
      const catchBlock = this.parseBlock();
      return { type: 'TryCatch', tryBlock, catchVar, catchBlock, line };
    }

    parseIf() {
      const line = this.next().line;
      this.expectOp('(');
      const test = this.parseExpr();
      this.expectOp(')');
      const consequent = this.parseStmt();
      let alternate = null;
      if (this.isIdent('else')) {
        this.next();
        alternate = this.parseStmt();
      }
      return { type: 'If', test, consequent, alternate, line };
    }

    parseFor() {
      const line = this.next().line;
      this.expectOp('(');
      // Aralık tabanlı döngü kontrolü: for (Type [&] x : iterable)
      if (this.isTypeStart(0) && !this.isOp('(', 1)) {
        const saved = this.pos;
        const ts = this.parseTypeSpec();
        if (this.isOp('&')) this.next();
        if (this.peek().type === 'IDENT' && this.isOp(':', 1)) {
          const varName = this.next().value;
          this.next(); // ':'
          const iterable = this.parseExpr();
          this.expectOp(')');
          const body = this.parseStmt();
          return { type: 'ForOf', typeSpec: ts, varName, iterable, body, line };
        }
        this.pos = saved;
      }

      let init = null;
      if (!this.isOp(';')) {
        if (this.isTypeStart(0) && !this.isOp('(', 1)) {
          init = this.parseVarDeclStmt(false);
        } else {
          init = this.parseExpr();
          while (this.isOp(',')) {
            this.next();
            init = { type: 'CommaExpr', exprs: init.type === 'CommaExpr' ? init.exprs.concat([this.parseExpr()]) : [init, this.parseExpr()], line };
          }
        }
      }
      this.expectOp(';');
      let test = null;
      if (!this.isOp(';')) test = this.parseExpr();
      this.expectOp(';');
      let update = null;
      if (!this.isOp(')')) {
        update = this.parseExpr();
        while (this.isOp(',')) {
          this.next();
          update = { type: 'CommaExpr', exprs: update.type === 'CommaExpr' ? update.exprs.concat([this.parseExpr()]) : [update, this.parseExpr()], line };
        }
      }
      this.expectOp(')');
      const body = this.parseStmt();
      return { type: 'For', init, test, update, body, line };
    }

    parseWhile() {
      const line = this.next().line;
      this.expectOp('(');
      const test = this.parseExpr();
      this.expectOp(')');
      const body = this.parseStmt();
      return { type: 'While', test, body, line };
    }

    parseDoWhile() {
      const line = this.next().line;
      const body = this.parseStmt();
      if (!this.isIdent('while')) {
        throw new McuError(this.peek().line, `Satır ${this.peek().line}: do bloğundan sonra 'while' bekleniyordu.`, 'syntax');
      }
      this.next();
      this.expectOp('(');
      const test = this.parseExpr();
      this.expectOp(')');
      this.expectOp(';');
      return { type: 'DoWhile', body, test, line };
    }

    parseSwitch() {
      const line = this.next().line;
      this.expectOp('(');
      const discriminant = this.parseExpr();
      this.expectOp(')');
      this.expectOp('{');
      const cases = [];
      while (!this.isOp('}') && this.peek().type !== 'EOF') {
        if (this.isIdent('case')) {
          const cLine = this.next().line;
          const test = this.parseExpr();
          this.expectOp(':');
          const stmts = [];
          while (!this.isIdent('case') && !this.isIdent('default') && !this.isOp('}') && this.peek().type !== 'EOF') {
            stmts.push(this.parseStmt());
          }
          cases.push({ test, stmts, line: cLine });
        } else if (this.isIdent('default')) {
          const cLine = this.next().line;
          this.expectOp(':');
          const stmts = [];
          while (!this.isIdent('case') && !this.isIdent('default') && !this.isOp('}') && this.peek().type !== 'EOF') {
            stmts.push(this.parseStmt());
          }
          cases.push({ test: null, stmts, line: cLine });
        } else {
          throw new McuError(this.peek().line, `Satır ${this.peek().line}: switch içinde 'case' veya 'default' bekleniyordu.`, 'syntax');
        }
      }
      this.expectOp('}');
      return { type: 'Switch', discriminant, cases, line };
    }

    parseReturn() {
      const line = this.next().line;
      let arg = null;
      if (!this.isOp(';')) arg = this.parseExpr();
      this.expectOp(';');
      return { type: 'Return', arg, line };
    }

    // İfadeler
    parseExpr() { return this.parseAssign(); }

    parseAssign() {
      const left = this.parseTernary();
      const t = this.peek();
      if (t.type === 'OP' && ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(t.value)) {
        this.next();
        const right = this.parseAssign();
        return { type: 'Assign', op: t.value, left, right, line: t.line };
      }
      return left;
    }

    parseTernary() {
      const cond = this.parseLogOr();
      if (this.isOp('?')) {
        const line = this.next().line;
        const consequent = this.parseExpr();
        this.expectOp(':');
        const alternate = this.parseTernary();
        return { type: 'Ternary', cond, consequent, alternate, line };
      }
      return cond;
    }

    parseBinary(nextFn, ops) {
      let left = nextFn.call(this);
      while (this.peek().type === 'OP' && ops.includes(this.peek().value)) {
        const opTok = this.next();
        const right = nextFn.call(this);
        left = { type: 'Binary', op: opTok.value, left, right, line: opTok.line };
      }
      return left;
    }

    parseLogOr() { return this.parseBinary(this.parseLogAnd, ['||']); }
    parseLogAnd() { return this.parseBinary(this.parseBitOr, ['&&']); }
    parseBitOr() { return this.parseBinary(this.parseBitXor, ['|']); }
    parseBitXor() { return this.parseBinary(this.parseBitAnd, ['^']); }
    parseBitAnd() { return this.parseBinary(this.parseEquality, ['&']); }
    parseEquality() { return this.parseBinary(this.parseRelational, ['==', '!=']); }
    parseRelational() { return this.parseBinary(this.parseShift, ['<', '<=', '>', '>=']); }
    parseShift() { return this.parseBinary(this.parseAdditive, ['<<', '>>']); }
    parseAdditive() { return this.parseBinary(this.parseMultiplicative, ['+', '-']); }
    parseMultiplicative() { return this.parseBinary(this.parseUnary, ['*', '/', '%']); }

    parseUnary() {
      const t = this.peek();

      // new Type(args) veya new Type[size]
      if (this.isIdent('new')) {
        const line = this.next().line;
        const ts = this.parseTypeSpec();
        let arraySize = null;
        let args = [];
        if (this.isOp('[')) {
          this.next();
          arraySize = this.parseExpr();
          this.expectOp(']');
        } else if (this.isOp('(')) {
          args = this.parseArgList();
        }
        return { type: 'NewExpr', typeSpec: ts, args, arraySize, line };
      }

      // delete ptr veya delete[] ptr
      if (this.isIdent('delete')) {
        const line = this.next().line;
        let isArray = false;
        if (this.isOp('[')) { this.next(); this.expectOp(']'); isArray = true; }
        const arg = this.parseUnary();
        return { type: 'DeleteExpr', arg, isArray, line };
      }

      // sizeof(...)
      if (this.isIdent('sizeof')) {
        this.next();
        this.expectOp('(');
        let target;
        if (this.isTypeStart(0) && !this.isOp('(', 1)) {
          const ts = this.parseTypeSpec();
          target = { kind: 'type', typeName: ts.base, ptrDepth: ts.ptrDepth };
        } else {
          target = { kind: 'expr', expr: this.parseExpr() };
        }
        this.expectOp(')');
        return { type: 'Sizeof', target, line: t.line };
      }

      // C tarzı tür dönüşümü: (int)x, (float*)p, (unsigned long)z
      if (this.isOp('(') && this.isTypeStart(1)) {
        const saved = this.pos;
        try {
          this.next(); // '('
          const ts = this.parseTypeSpec();
          if (this.isOp(')')) {
            this.next(); // ')'
            const expr = this.parseUnary();
            return { type: 'Cast', targetType: ts.base, ptrDepth: ts.ptrDepth, expr, line: t.line };
          }
        } catch (_) {}
        this.pos = saved;
      }

      if (t.type === 'OP' && ['+', '-', '!', '~', '++', '--'].includes(t.value)) {
        this.next();
        const arg = this.parseUnary();
        return { type: 'Unary', op: t.value, arg, prefix: true, line: t.line };
      }

      // &expr — adres alma (sanal bellek işaretçisi)
      if (this.isOp('&')) {
        const line = this.next().line;
        const arg = this.parseUnary();
        return { type: 'AddrOf', arg, line };
      }

      // *expr — işaretçi dereference
      if (this.isOp('*')) {
        const line = this.next().line;
        const arg = this.parseUnary();
        return { type: 'Deref', arg, line };
      }

      return this.parsePostfix();
    }

    parsePostfix() {
      let expr = this.parsePrimary();
      while (true) {
        // Şablon fonksiyon çağrısı: maxVal<int>(3, 7)
        if (expr.type === 'Ident' && this.isOp('<')) {
          const saved = this.pos;
          const tArgs = this.parseTemplateArgsIfAny();
          if (tArgs && this.isOp('(')) {
            const line = this.peek().line;
            const args = this.parseArgList();
            expr = { type: 'Call', callee: expr, args, templateArgs: tArgs, line };
            continue;
          }
          this.pos = saved;
        }
        if (this.isOp('(')) {
          const line = this.peek().line;
          const args = this.parseArgList();
          expr = { type: 'Call', callee: expr, args, line };
        } else if (this.isOp('[')) {
          const line = this.next().line;
          const index = this.parseExpr();
          this.expectOp(']');
          expr = { type: 'Index', object: expr, index, line };
        } else if (this.isOp('.')) {
          const line = this.next().line;
          const prop = this.expectIdent().value;
          expr = { type: 'Member', object: expr, prop, line };
        } else if (this.isOp('->')) {
          const line = this.next().line;
          const prop = this.expectIdent().value;
          expr = { type: 'ArrowMember', object: expr, prop, line };
        } else if (this.isOp('::')) {
          const line = this.next().line;
          const prop = this.expectIdent().value;
          expr = { type: 'ScopeAccess', object: expr, prop, line };
        } else if (this.isOp('++') || this.isOp('--')) {
          const opTok = this.next();
          expr = { type: 'Unary', op: opTok.value, arg: expr, prefix: false, line: opTok.line };
        } else {
          break;
        }
      }
      return expr;
    }

    parseArgList() {
      this.expectOp('(');
      const args = [];
      while (!this.isOp(')') && this.peek().type !== 'EOF') {
        args.push(this.parseExpr());
        if (this.isOp(',')) this.next();
        else break;
      }
      this.expectOp(')');
      return args;
    }

    parseLambda() {
      const line = this.expectOp('[').line;
      let capture = '';
      while (!this.isOp(']') && this.peek().type !== 'EOF') {
        capture += this.next().value;
      }
      this.expectOp(']');
      let params = [];
      if (this.isOp('(')) {
        params = this.parseParamList();
      }
      if (this.isOp('->')) {
        this.next();
        this.parseTypeSpec();
      }
      const body = this.parseBlock();
      return { type: 'Lambda', capture, params, body, line };
    }

    parsePrimary() {
      const t = this.peek();

      // C++ Lambda: [&](int x) { return x * 2; }
      if (this.isOp('[')) {
        return this.parseLambda();
      }

      if (t.type === 'NUMBER') {
        this.next();
        return { type: 'Literal', value: t.value, isFloat: t.isFloat, line: t.line };
      }
      if (t.type === 'STRING') {
        this.next();
        return { type: 'Literal', value: t.value, isString: true, line: t.line };
      }
      if (t.type === 'CHAR') {
        this.next();
        return { type: 'Literal', value: t.value.charCodeAt(0), isChar: true, charVal: t.value, line: t.line };
      }
      if (t.type === 'IDENT') {
        if (t.value === 'true') { this.next(); return { type: 'Literal', value: true, isBool: true, line: t.line }; }
        if (t.value === 'false') { this.next(); return { type: 'Literal', value: false, isBool: true, line: t.line }; }
        if (t.value === 'nullptr' || t.value === 'NULL') { this.next(); return { type: 'Literal', value: null, isNull: true, line: t.line }; }
        if (t.value === 'this') { this.next(); return { type: 'This', line: t.line }; }

        // Fonksiyon tarzı tür dönüşümü veya kütüphane geçici kurucusu: int(x), String(x), SPISettings(...)
        if ((TYPE_KEYWORDS.has(t.value) || LIBRARY_CLASSES.has(t.value)) && this.isOp('(', 1)) {
          const typeName = this.next().value;
          const args = this.parseArgList();
          if (LIBRARY_CLASSES.has(typeName)) {
            return { type: 'LibTempCtor', className: typeName, args, line: t.line };
          }
          return { type: 'Cast', targetType: typeName, expr: args[0] || { type: 'Literal', value: 0, line: t.line }, extraArgs: args.slice(1), line: t.line };
        }
        this.next();
        return { type: 'Ident', name: t.value, line: t.line };
      }
      if (this.isOp('(')) {
        this.next();
        const e = this.parseExpr();
        this.expectOp(')');
        return e;
      }
      throw new McuError(t.line, `Satır ${t.line}: Beklenmeyen simge: '${t.value || 'dosya sonu'}'.`, 'syntax');
    }
  }

  DA.parseSketch = function parseSketch(source, extraTabs) {
    let combined = String(source || '');
    if (extraTabs && extraTabs.length > 0) {
      const tabByName = new Map(extraTabs.map(t => [t.name, t]));
      const inlined = new Set();
      const inlinePass = (text, depth) => {
        if (depth > 8) return text;
        return text.replace(/^[ \t]*#\s*include\s*"([^"]+)"[ \t]*$/gm, (match, fname) => {
          const tab = tabByName.get(fname.trim());
          if (!tab) return match;
          inlined.add(tab.name);
          return inlinePass(String(tab.code || ''), depth + 1);
        });
      };
      combined = inlinePass(combined, 0);
      const remainingH = extraTabs.filter(t => t.name.endsWith('.h') && !inlined.has(t.name)).map(t => t.code).join('\n');
      const inoTabs = extraTabs.filter(t => !t.name.endsWith('.h') && !inlined.has(t.name)).map(t => t.code).join('\n');
      if (remainingH) combined = remainingH + '\n' + combined;
      if (inoTabs) combined = combined + '\n' + inoTabs;
    }
    const prep = DA.preprocess(combined, extraTabs);
    const tokens = DA.tokenize(prep.code);
    const parser = new Parser(tokens);
    const ast = parser.parseProgram();
    return { ast, includes: prep.includes, defines: prep.defines };
  };
})(typeof window !== 'undefined' ? window : globalThis);
