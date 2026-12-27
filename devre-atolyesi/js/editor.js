/* Devre Atölyesi — Kod Düzenleyici, Çoklu Sekme, Sözdizimi Renklendirme ve Seri Monitör */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  const HL_KEYWORDS = new Set([
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return',
    'const', 'static', 'volatile', 'void', 'int', 'long', 'short', 'byte', 'char', 'float', 'double', 'bool',
    'boolean', 'String', 'unsigned', 'signed', 'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t',
    'int32_t', 'size_t', 'auto', 'true', 'false', 'nullptr', 'NULL', 'enum', 'struct', 'class',
    'public', 'private', 'protected', 'virtual', 'override', 'template', 'typename', 'this',
    'new', 'delete', 'try', 'catch', 'throw', 'goto', 'typedef', 'using', 'namespace', 'sizeof'
  ]);
  const HL_API = new Set([
    'setup', 'loop', 'pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite',
    'delay', 'delayMicroseconds', 'millis', 'micros', 'Serial', 'Wire', 'EEPROM', 'SPI', 'SD',
    'SPIFFS', 'LittleFS', 'Preferences', 'File', 'WiFi', 'WebServer', 'ESP8266WebServer', 'HTTPClient',
    'BLEDevice', 'BLEServer', 'BLEService', 'BLECharacteristic', 'IPAddress',
    'xTaskCreate', 'xTaskCreatePinnedToCore', 'vTaskDelay', 'vTaskDelete', 'pdMS_TO_TICKS',
    'xQueueCreate', 'xQueueSend', 'xQueueReceive', 'xSemaphoreCreateMutex', 'xSemaphoreTake', 'xSemaphoreGive',
    'QueueHandle_t', 'SemaphoreHandle_t', 'TaskHandle_t', 'pdTRUE', 'pdFALSE', 'FILE_READ', 'FILE_WRITE', 'FILE_APPEND',
    'tone', 'noTone', 'pulseIn', 'map', 'constrain', 'min', 'max', 'abs', 'random', 'randomSeed', 'shiftOut',
    'attachInterrupt', 'detachInterrupt', 'digitalPinToInterrupt', 'RISING', 'FALLING', 'CHANGE',
    'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN',
    'Servo', 'DHT', 'NewPing', 'Ultrasonic', 'LiquidCrystal', 'LiquidCrystal_I2C',
    'Adafruit_SSD1306', 'Adafruit_NeoPixel', 'Keypad', 'Adafruit_BMP280', 'MPU6050',
    'OneWire', 'DallasTemperature', 'TM1637Display', 'SoftwareSerial', 'Stepper',
    'ledcSetup', 'ledcAttachPin', 'ledcAttach', 'ledcWrite', 'malloc', 'free'
  ]);

  DA.highlightCpp = function highlightCpp(code) {
    const src = String(code || '');
    let out = '';
    let i = 0;
    const n = src.length;
    while (i < n) {
      const ch = src[i];
      // Satır yorumu
      if (ch === '/' && src[i + 1] === '/') {
        let j = i;
        while (j < n && src[j] !== '\n') j++;
        out += `<span class="hl-cmt">${DA.escapeHtml(src.slice(i, j))}</span>`;
        i = j; continue;
      }
      // Blok yorumu
      if (ch === '/' && src[i + 1] === '*') {
        let j = i + 2;
        while (j < n && !(src[j] === '*' && src[j + 1] === '/')) j++;
        j = Math.min(n, j + 2);
        out += `<span class="hl-cmt">${DA.escapeHtml(src.slice(i, j))}</span>`;
        i = j; continue;
      }
      // Önişlemci satırı (#include, #define)
      if (ch === '#' && (i === 0 || src[i - 1] === '\n')) {
        let j = i;
        while (j < n && src[j] !== '\n') j++;
        out += `<span class="hl-pre">${DA.escapeHtml(src.slice(i, j))}</span>`;
        i = j; continue;
      }
      // String / char
      if (ch === '"' || ch === "'") {
        const q = ch;
        let j = i + 1;
        while (j < n && src[j] !== '\n') {
          if (src[j] === '\\') { j += 2; continue; }
          if (src[j] === q) { j++; break; }
          j++;
        }
        out += `<span class="hl-str">${DA.escapeHtml(src.slice(i, j))}</span>`;
        i = j; continue;
      }
      // Sayı
      if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(src[i - 1]))) {
        let j = i;
        while (j < n && /[0-9a-fA-FxXbB._uUlLfF]/.test(src[j])) j++;
        out += `<span class="hl-num">${DA.escapeHtml(src.slice(i, j))}</span>`;
        i = j; continue;
      }
      // Kelime
      if (/[A-Za-z_]/.test(ch)) {
        let j = i;
        while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
        const word = src.slice(i, j);
        if (HL_KEYWORDS.has(word)) out += `<span class="hl-kw">${word}</span>`;
        else if (HL_API.has(word)) out += `<span class="hl-api">${word}</span>`;
        else out += word;
        i = j; continue;
      }
      out += DA.escapeHtml(ch);
      i++;
    }
    return out + '\n';
  };

  const INDENT_UNIT = '  ';

  DA.computeAutoIndent = function computeAutoIndent(val, selStart, selEnd) {
    const text = String(val || '');
    const s = Math.max(0, Math.min(selStart, text.length));
    const e = Math.max(s, Math.min(selEnd, text.length));
    const lineStart = text.lastIndexOf('\n', s - 1) + 1;
    const nextNlIdx = text.indexOf('\n', e);
    const lineEnd = nextNlIdx === -1 ? text.length : nextNlIdx;
    const beforeCursor = text.slice(lineStart, s);
    const afterCursor = text.slice(e, lineEnd);
    const baseIndent = (beforeCursor.match(/^[ \t]*/) || [''])[0];
    const codeBefore = beforeCursor.replace(/\/\/.*$/, '').trimEnd();

    const opensBrace = codeBefore.endsWith('{');
    const opensCaseOrAccess = /^(case\b.*|default|public|private|protected)\s*:$/.test(codeBefore.trim());
    const closesBraceRightAfter = afterCursor.trimStart().startsWith('}');

    if (opensBrace && closesBraceRightAfter) {
      const insert = '\n' + baseIndent + INDENT_UNIT + '\n' + baseIndent;
      const cursorOffset = 1 + baseIndent.length + INDENT_UNIT.length;
      return { insert, cursorPos: s + cursorOffset };
    }
    const extra = (opensBrace || opensCaseOrAccess) ? INDENT_UNIT : '';
    const insert = '\n' + baseIndent + extra;
    return { insert, cursorPos: s + insert.length };
  };

  class CodeEditorPanel {
    constructor(app) {
      this.app = app;
      this.activeBoardId = null;
      this.errorLine = null;
      this.serialShowTime = false;
      this.serialAutoScroll = true;

      this.$boardSelect = document.getElementById('code-board-select');
      this.$tabsBar = document.getElementById('code-tabs');
      this.$textarea = document.getElementById('code-textarea');
      this.$highlight = document.getElementById('code-highlight');
      this.$gutter = document.getElementById('code-gutter');
      this.$serialOut = document.getElementById('serial-output');
      this.$serialIn = document.getElementById('serial-input');
      this.$consoleOut = document.getElementById('code-console');
      this.$runBtn = document.getElementById('btn-code-run');
      this.$stopBtn = document.getElementById('btn-code-stop');

      this._bindEvents();
    }

    _replaceRange(start, end, replacement, nextSelStart, nextSelEnd) {
      const ta = this.$textarea;
      if (!ta) return;
      const before = ta.value.slice(0, start);
      const after = ta.value.slice(end);
      const expected = before + replacement + after;
      ta.focus();
      ta.setSelectionRange(start, end);
      let applied = false;
      if (!replacement.includes('\n') && document.execCommand) {
        applied = document.execCommand('insertText', false, replacement) && ta.value === expected;
      }
      if (!applied) {
        if (typeof ta.setRangeText === 'function') {
          ta.setRangeText(replacement, start, end, 'end');
        } else {
          ta.value = expected;
        }
        if (ta.value !== expected) ta.value = expected;
      }
      const cStart = nextSelStart !== undefined ? nextSelStart : start + replacement.length;
      const cEnd = nextSelEnd !== undefined ? nextSelEnd : cStart;
      ta.setSelectionRange(cStart, cEnd);
      this.errorLine = null;
      this._saveCurrentTabText();
      this._refreshHighlightAndGutter();
      if (this.$highlight) {
        this.$highlight.scrollTop = ta.scrollTop;
        this.$highlight.scrollLeft = ta.scrollLeft;
      }
      if (this.$gutter) this.$gutter.scrollTop = ta.scrollTop;
      this.app.saveAutoDebounced();
    }

    _bindEvents() {
      if (!this.$textarea) return;

      this.$textarea.addEventListener('input', () => {
        this._saveCurrentTabText();
        this.errorLine = null;
        this._refreshHighlightAndGutter();
        this.app.saveAutoDebounced();
      });

      this.$textarea.addEventListener('scroll', () => {
        if (this.$highlight) {
          this.$highlight.scrollTop = this.$textarea.scrollTop;
          this.$highlight.scrollLeft = this.$textarea.scrollLeft;
        }
        if (this.$gutter) {
          this.$gutter.scrollTop = this.$textarea.scrollTop;
        }
      });

      this._suppressNextLineBreakUntil = 0;
      this._suppressNextBraceUntil = 0;

      this.$textarea.addEventListener('keypress', (e) => {
        if ((e.key === 'Enter' || e.keyCode === 13) && Date.now() <= this._suppressNextLineBreakUntil) {
          e.preventDefault();
        } else if (e.key === '}' && Date.now() <= this._suppressNextBraceUntil) {
          e.preventDefault();
        }
      });

      this.$textarea.addEventListener('beforeinput', (e) => {
        if (e.inputType === 'insertLineBreak') {
          e.preventDefault();
          if (Date.now() <= this._suppressNextLineBreakUntil) {
            this._suppressNextLineBreakUntil = 0;
            return;
          }
          const ta = this.$textarea;
          const s = ta.selectionStart;
          const end = ta.selectionEnd;
          const res = DA.computeAutoIndent(ta.value, s, end);
          this._replaceRange(s, end, res.insert, res.cursorPos, res.cursorPos);
          return;
        }
        if (e.inputType === 'insertText' && e.data === '}' && Date.now() <= this._suppressNextBraceUntil) {
          e.preventDefault();
          this._suppressNextBraceUntil = 0;
        }
      });

      this.$textarea.addEventListener('keydown', (e) => {
        const ta = this.$textarea;
        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this._suppressNextLineBreakUntil = Date.now() + 80;
          const s = ta.selectionStart;
          const end = ta.selectionEnd;
          const res = DA.computeAutoIndent(ta.value, s, end);
          this._replaceRange(s, end, res.insert, res.cursorPos, res.cursorPos);
          return;
        }

        if (e.key === '}' && !e.ctrlKey && !e.metaKey && !e.altKey && ta.selectionStart === ta.selectionEnd) {
          const s = ta.selectionStart;
          const val = ta.value;
          const lineStart = val.lastIndexOf('\n', s - 1) + 1;
          const before = val.slice(lineStart, s);
          if (/^[ ]{2,}$/.test(before) || /^\t+$/.test(before)) {
            e.preventDefault();
            this._suppressNextBraceUntil = Date.now() + 80;
            const removeLen = before.endsWith('\t') ? 1 : INDENT_UNIT.length;
            this._replaceRange(s - removeLen, s, '}', s - removeLen + 1, s - removeLen + 1);
            return;
          }
        }

        if (e.key === 'Tab') {
          e.preventDefault();
          const s = ta.selectionStart;
          const end = ta.selectionEnd;
          const val = ta.value;

          if (e.shiftKey) {
            const blockStart = val.lastIndexOf('\n', s - 1) + 1;
            const blockText = val.slice(blockStart, end);
            const lines = blockText.split('\n');
            let firstRemoved = 0;
            let totalRemoved = 0;
            const outLines = lines.map((line, idx) => {
              let rem = 0;
              if (line.startsWith(INDENT_UNIT)) rem = INDENT_UNIT.length;
              else if (line.startsWith('\t') || line.startsWith(' ')) rem = 1;
              if (idx === 0) firstRemoved = rem;
              totalRemoved += rem;
              return line.slice(rem);
            });
            if (totalRemoved > 0) {
              const nextStart = Math.max(blockStart, s - firstRemoved);
              const nextEnd = Math.max(nextStart, end - totalRemoved);
              this._replaceRange(blockStart, end, outLines.join('\n'), nextStart, nextEnd);
            }
            return;
          }

          if (s !== end && val.slice(s, end).includes('\n')) {
            const blockStart = val.lastIndexOf('\n', s - 1) + 1;
            const blockText = val.slice(blockStart, end);
            const lines = blockText.split('\n');
            const indLines = lines.map(line => INDENT_UNIT + line);
            const added = INDENT_UNIT.length * lines.length;
            this._replaceRange(blockStart, end, indLines.join('\n'), s + INDENT_UNIT.length, end + added);
            return;
          }

          this._replaceRange(s, end, INDENT_UNIT);
        }
      });

      this.$boardSelect?.addEventListener('change', () => {
        this.activeBoardId = this.$boardSelect.value || null;
        this.syncWithCircuit();
      });

      document.getElementById('btn-add-tab')?.addEventListener('click', () => this.addNewTab());
      document.getElementById('btn-code-restore')?.addEventListener('click', () => this.app.restoreExampleCode());
      this.$runBtn?.addEventListener('click', () => this.app.startSimulation(true));
      this.$stopBtn?.addEventListener('click', () => this.app.stopSimulation());

      document.getElementById('btn-serial-send')?.addEventListener('click', () => this._sendSerial());
      this.$serialIn?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this._sendSerial(); }
      });
      document.getElementById('btn-serial-clear')?.addEventListener('click', () => this.clearSerial());
      document.getElementById('chk-serial-time')?.addEventListener('change', (e) => {
        this.serialShowTime = e.target.checked;
      });
    }

    _sendSerial() {
      const txt = this.$serialIn?.value || '';
      if (!txt) return;
      this.app.sendSerialInput(this.activeBoardId, txt + '\n');
      this.appendSerial({ text: '> ' + txt + '\n', timeMs: Math.floor(this.app.simulator.simTimeMs), isInput: true });
      this.$serialIn.value = '';
    }

    getDefaultSketchForBoard(boardType) {
      const def = DA.CATALOG[boardType];
      const led = (def && def.mcuSpec && def.mcuSpec.ledBuiltin) || 13;
      return `// ${def ? def.name : 'Mikrodenetleyici'} — Başlangıç Kodu
const int LED_PIN = ${led};

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(115200);
  Serial.println("MCUBench hazir!");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.println("LED YANDI");
  delay(500);
  digitalWrite(LED_PIN, LOW);
  Serial.println("LED SÖNDÜ");
  delay(500);
}
`;
    }

    ensureSketchForBoard(boardId, boardType) {
      if (!this.app.sketches[boardId]) {
        this.app.sketches[boardId] = {
          activeTab: 0,
          tabs: [{ name: 'sketch.ino', code: this.getDefaultSketchForBoard(boardType) }]
        };
      }
      return this.app.sketches[boardId];
    }

    syncWithCircuit() {
      const boards = this.app.circuit.components.filter(c => DA.CATALOG[c.type] && DA.CATALOG[c.type].isBoard);
      if (this.$boardSelect) {
        this.$boardSelect.innerHTML = '';
        if (!boards.length) {
          this.$boardSelect.innerHTML = '<option value="">Devrede kart yok</option>';
          this.activeBoardId = null;
        } else {
          if (!this.activeBoardId || !boards.some(b => b.id === this.activeBoardId)) {
            this.activeBoardId = boards[0].id;
          }
          for (const b of boards) {
            const def = DA.CATALOG[b.type];
            const opt = document.createElement('option');
            opt.value = b.id;
            opt.textContent = `${def.name} (${def.mcuSpec.logicVoltage}V)`;
            if (b.id === this.activeBoardId) opt.selected = true;
            this.$boardSelect.appendChild(opt);
          }
        }
      }

      if (!this.activeBoardId) {
        if (this.$tabsBar) this.$tabsBar.innerHTML = '';
        if (this.$textarea) {
          this.$textarea.value = '// Kod yazmak için sol kütüphaneden bir mikrodenetleyici kartı (Uno, ESP32, ESP8266...) ekleyin.';
          this.$textarea.disabled = true;
        }
        this._refreshHighlightAndGutter();
        return;
      }

      const board = boards.find(b => b.id === this.activeBoardId);
      const sk = this.ensureSketchForBoard(board.id, board.type);
      if (this.$textarea) {
        this.$textarea.disabled = false;
        const tab = sk.tabs[sk.activeTab] || sk.tabs[0];
        this.$textarea.value = tab ? tab.code : '';
      }
      this._renderTabs(sk);
      this._refreshHighlightAndGutter();
    }

    _renderTabs(sk) {
      if (!this.$tabsBar) return;
      this.$tabsBar.innerHTML = '';
      sk.tabs.forEach((tab, idx) => {
        const el = document.createElement('div');
        el.className = 'code-tab' + (idx === sk.activeTab ? ' active' : '');
        el.innerHTML = `<span>${DA.escapeHtml(tab.name)}</span>` + (idx > 0 ? `<button class="tab-close" title="Sekmeyi Sil">×</button>` : '');
        el.addEventListener('click', (e) => {
          if (e.target.classList.contains('tab-close')) {
            e.stopPropagation();
            sk.tabs.splice(idx, 1);
            if (idx < sk.activeTab) sk.activeTab -= 1;
            else if (sk.activeTab >= sk.tabs.length) sk.activeTab = Math.max(0, sk.tabs.length - 1);
            this.errorLine = null;
            this.syncWithCircuit();
            this.app.saveAuto();
            return;
          }
          sk.activeTab = idx;
          this.errorLine = null;
          this.syncWithCircuit();
        });
        this.$tabsBar.appendChild(el);
      });
    }

    addNewTab() {
      if (!this.activeBoardId) return;
      const sk = this.app.sketches[this.activeBoardId];
      if (!sk) return;
      const existing = new Set(sk.tabs.map(t => t.name));
      let num = 1;
      while (existing.has(`yardimci_${num}.h`)) num++;
      const name = `yardimci_${num}.h`;
      sk.tabs.push({ name, code: `// ${name} yardımcı fonksiyonlar\n` });
      sk.activeTab = sk.tabs.length - 1;
      this.errorLine = null;
      this.syncWithCircuit();
      this.app.saveAuto();
    }

    _saveCurrentTabText() {
      if (!this.activeBoardId) return;
      const sk = this.app.sketches[this.activeBoardId];
      if (!sk || !sk.tabs[sk.activeTab]) return;
      sk.tabs[sk.activeTab].code = this.$textarea.value;
    }

    _refreshHighlightAndGutter() {
      const code = this.$textarea ? this.$textarea.value : '';
      if (this.$highlight) {
        this.$highlight.innerHTML = DA.highlightCpp(code);
      }
      if (this.$gutter) {
        const lineCount = Math.max(1, code.split('\n').length);
        const lines = [];
        for (let i = 1; i <= lineCount; i++) {
          const isErr = this.errorLine === i;
          lines.push(`<div class="gutter-ln${isErr ? ' err' : ''}">${i}</div>`);
        }
        this.$gutter.innerHTML = lines.join('');
      }
    }

    jumpToLine(lineNum) {
      if (!this.$textarea || !lineNum) return;
      const lines = this.$textarea.value.split('\n');
      let pos = 0;
      for (let i = 0; i < Math.min(lineNum - 1, lines.length); i++) pos += lines[i].length + 1;
      this.$textarea.focus();
      this.$textarea.setSelectionRange(pos, pos + (lines[lineNum - 1] || '').length);
      this.$textarea.scrollTop = Math.max(0, (lineNum - 4) * 20);
    }

    clearSerial() {
      if (this.$serialOut) this.$serialOut.innerHTML = '';
    }

    appendSerial(msg) {
      if (!this.$serialOut) return;
      const span = document.createElement('span');
      if (msg.isInput) span.className = 'ser-in';
      const ts = this.serialShowTime ? `[${(msg.timeMs / 1000).toFixed(2)}s] ` : '';
      span.textContent = ts + msg.text;
      this.$serialOut.appendChild(span);
      // Çok uzun çıktıyı belleği korumak için kırp
      while (this.$serialOut.childNodes.length > 400) {
        this.$serialOut.removeChild(this.$serialOut.firstChild);
      }
      if (this.serialAutoScroll) {
        this.$serialOut.scrollTop = this.$serialOut.scrollHeight;
      }
    }

    clearConsole() {
      this.errorLine = null;
      this._refreshHighlightAndGutter();
      if (this.$consoleOut) this.$consoleOut.innerHTML = '<div class="console-empty">Derleme / çalışma zamanı hatası yok.</div>';
    }

    logConsole(level, message, line) {
      if (!this.$consoleOut) return;
      const empty = this.$consoleOut.querySelector('.console-empty');
      if (empty) empty.remove();
      if (level === 'error' && line) {
        this.errorLine = line;
        this._refreshHighlightAndGutter();
      }
      const item = document.createElement('div');
      item.className = 'console-item ' + level;
      item.textContent = message;
      if (line) {
        item.style.cursor = 'pointer';
        item.title = `Satır ${line}'a git`;
        item.addEventListener('click', () => this.jumpToLine(line));
      }
      this.$consoleOut.appendChild(item);
      this.$consoleOut.scrollTop = this.$consoleOut.scrollHeight;
    }

    setRunningUI(running) {
      if (this.$runBtn) this.$runBtn.disabled = running;
      if (this.$stopBtn) this.$stopBtn.disabled = !running;
    }
  }

  DA.CodeEditorPanel = CodeEditorPanel;
})(typeof window !== 'undefined' ? window : globalThis);
