/* Devre Atölyesi — Mikrodenetleyici Kartları Kataloğu (9 Doğrulanmış Kart) */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});
  DA.CATALOG = DA.CATALOG || {};

  function registerBoard(def) {
    def.isBoard = true;
    def.category = 'boards';
    def.defaultProps = Object.assign({ usbPowered: true }, def.defaultProps || {});
    def.propSchema = [
      { key: 'usbPowered', label: 'USB Güç Beslemesi', type: 'boolean' }
    ].concat(def.propSchema || []);
    DA.CATALOG[def.type] = def;
  }

  function renderBoardHeaderPins(def, comp, simState) {
    const out = [];
    const boardState = simState && simState.boards && simState.boards[comp.id];
    for (const p of def.pins) {
      let fill = '#d4af37';
      let stroke = '#1e293b';
      if (p.role === 'gnd') fill = '#334155';
      else if (p.role === 'power_out' || p.role === 'power_in') fill = '#dc2626';
      else if (boardState && boardState.pinStates && boardState.pinStates[p.id]) {
        const ps = boardState.pinStates[p.id];
        if (ps.mode === 'OUTPUT' && ps.value > 0) fill = '#22c55e';
        else if (ps.mode === 'OUTPUT' && ps.value === 0) fill = '#64748b';
        else if (ps.pwm > 0) fill = '#38bdf8';
      }
      out.push(`<rect x="${p.x - 3.5}" y="${p.y - 3.5}" width="7" height="7" rx="1" fill="#0f172a" stroke="#475569" stroke-width="0.6"/>`);
      out.push(`<circle class="pin-dot" data-comp-id="${comp.id}" data-pin-id="${p.id}" cx="${p.x}" cy="${p.y}" r="2.5" fill="${fill}" stroke="${stroke}" stroke-width="0.5"/>`);
    }
    return out.join('');
  }

  function renderBoardLeds(comp, simState, positions) {
    const usbOn = comp.props && comp.props.usbPowered !== false;
    const bs = simState && simState.boards && simState.boards[comp.id];
    const builtinOn = !!(bs && bs.builtinLed);
    const txOn = !!(bs && bs.txBlink);
    const out = [];
    if (positions.pwr) {
      out.push(`<circle cx="${positions.pwr.x}" cy="${positions.pwr.y}" r="3" fill="${usbOn ? '#22c55e' : '#1e293b'}" stroke="#0f172a" stroke-width="0.6"/>`);
      if (usbOn) out.push(`<circle cx="${positions.pwr.x}" cy="${positions.pwr.y}" r="5.5" fill="rgba(34,197,94,0.35)"/>`);
      out.push(`<text x="${positions.pwr.x + 6}" y="${positions.pwr.y + 2.5}" font-size="6" fill="#e2e8f0" font-family="monospace">PWR</text>`);
    }
    if (positions.led) {
      const col = positions.ledColor || '#f59e0b';
      out.push(`<circle cx="${positions.led.x}" cy="${positions.led.y}" r="3" fill="${builtinOn ? col : '#1e293b'}" stroke="#0f172a" stroke-width="0.6"/>`);
      if (builtinOn) out.push(`<circle cx="${positions.led.x}" cy="${positions.led.y}" r="6" fill="${col}" opacity="0.45"/>`);
      out.push(`<text x="${positions.led.x + 6}" y="${positions.led.y + 2.5}" font-size="6" fill="#e2e8f0" font-family="monospace">${positions.ledLabel || 'L'}</text>`);
    }
    if (positions.tx) {
      out.push(`<circle cx="${positions.tx.x}" cy="${positions.tx.y}" r="2.4" fill="${txOn ? '#38bdf8' : '#1e293b'}" stroke="#0f172a" stroke-width="0.5"/>`);
      out.push(`<text x="${positions.tx.x + 5}" y="${positions.tx.y + 2}" font-size="5.5" fill="#cbd5e1" font-family="monospace">TX</text>`);
    }
    return out.join('');
  }

  // ==================== 1. ARDUINO UNO R3 ====================
  (function () {
    const pins = [];
    // Üst header (sağdan sola D0..D13, GND, AREF, SDA, SCL) — soldan sağa yerleştirme: SCL, SDA, AREF, GND, D13..D0
    const topPins = [
      { id: 'SCL', name: 'SCL (A5)', role: 'io', gpio: 19 },
      { id: 'SDA', name: 'SDA (A4)', role: 'io', gpio: 18 },
      { id: 'AREF', name: 'AREF', role: 'analog_ref' },
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: 'D13', name: 'D13 (LED)', role: 'io', gpio: 13 },
      { id: 'D12', name: 'D12 (MISO)', role: 'io', gpio: 12 },
      { id: 'D11', name: 'D11 (~PWM)', role: 'io', gpio: 11, pwm: true },
      { id: 'D10', name: 'D10 (~PWM)', role: 'io', gpio: 10, pwm: true },
      { id: 'D9', name: 'D9 (~PWM)', role: 'io', gpio: 9, pwm: true },
      { id: 'D8', name: 'D8', role: 'io', gpio: 8 },
      { id: 'D7', name: 'D7', role: 'io', gpio: 7 },
      { id: 'D6', name: 'D6 (~PWM)', role: 'io', gpio: 6, pwm: true },
      { id: 'D5', name: 'D5 (~PWM)', role: 'io', gpio: 5, pwm: true },
      { id: 'D4', name: 'D4', role: 'io', gpio: 4 },
      { id: 'D3', name: 'D3 (~PWM)', role: 'io', gpio: 3, pwm: true },
      { id: 'D2', name: 'D2', role: 'io', gpio: 2 },
      { id: 'D1', name: 'D1 (TX)', role: 'io', gpio: 1 },
      { id: 'D0', name: 'D0 (RX)', role: 'io', gpio: 0 }
    ];
    topPins.forEach((p, i) => {
      const gap = i >= 10 ? 10 : 0;
      pins.push(Object.assign({}, p, { x: 40 + i * 10 + gap, y: 10, voltageRating: 5 }));
    });

    // Alt header: Güç (IOREF, RST, 3V3, 5V, GND, GND, VIN) + Analog (A0..A5)
    const botPins = [
      { id: 'IOREF', name: 'IOREF', role: 'power_out', voltage: 5 },
      { id: 'RST', name: 'RESET', role: 'reset' },
      { id: '3V3', name: '3.3V', role: 'power_out', voltage: 3.3 },
      { id: '5V', name: '5V', role: 'power_out', voltage: 5 },
      { id: 'GND2', name: 'GND', role: 'gnd' },
      { id: 'GND3', name: 'GND', role: 'gnd' },
      { id: 'VIN', name: 'VIN', role: 'power_in', voltage: 9 },
      { id: 'A0', name: 'A0 (D14)', role: 'io', gpio: 14, analog: true },
      { id: 'A1', name: 'A1 (D15)', role: 'io', gpio: 15, analog: true },
      { id: 'A2', name: 'A2 (D16)', role: 'io', gpio: 16, analog: true },
      { id: 'A3', name: 'A3 (D17)', role: 'io', gpio: 17, analog: true },
      { id: 'A4', name: 'A4 (SDA)', role: 'io', gpio: 18, analog: true },
      { id: 'A5', name: 'A5 (SCL)', role: 'io', gpio: 19, analog: true }
    ];
    botPins.forEach((p, i) => {
      const gap = i >= 7 ? 20 : 0;
      pins.push(Object.assign({}, p, { x: 70 + i * 10 + gap, y: 170, voltageRating: 5 }));
    });

    const gpioMap = {};
    for (let i = 0; i <= 13; i++) gpioMap[i] = 'D' + i;
    for (let i = 0; i <= 5; i++) gpioMap[14 + i] = 'A' + i;

    registerBoard({
      type: 'arduino_uno',
      name: 'Arduino Uno R3',
      nameEn: 'Arduino Uno R3',
      tags: ['arduino', 'uno', 'atmega328p', 'avr', 'kart', 'mikrodenetleyici', '5v'],
      description: 'ATmega328P tabanlı 5V geliştirme kartı. 14 dijital (6 PWM), 6 analog (10-bit ADC) pin, I2C (A4/A5), SPI (10-13).',
      width: 240,
      height: 180,
      pins,
      mcuSpec: {
        family: 'avr',
        arch: 'Arduino Uno R3 (ATmega328P)',
        logicVoltage: 5,
        adcBits: 10,
        pwmPins: [3, 5, 6, 9, 10, 11],
        adcPins: { A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, 14: 14, 15: 15, 16: 16, 17: 17, 18: 18, 19: 19, 0: 14, 1: 15, 2: 16, 3: 17, 4: 18, 5: 19 },
        gpioMap,
        aliasMap: { A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, LED_BUILTIN: 13, SDA: 18, SCL: 19, SS: 10, MOSI: 11, MISO: 12, SCK: 13 },
        inputOnlyPins: [],
        ledBuiltin: 13,
        i2c: { sda: 'A4', scl: 'A5', altSda: 'SDA', altScl: 'SCL' }
      },
      svg(comp, simState) {
        const parts = [];
        // PCB
        parts.push(`<path d="M 6,0 L 230,0 L 240,12 L 240,168 L 230,180 L 6,180 L 0,174 L 0,6 Z" fill="#0e7490" stroke="#155e75" stroke-width="1.5"/>`);
        // USB-B konnektör
        parts.push(`<rect x="-6" y="24" width="32" height="36" rx="2" fill="#cbd5e1" stroke="#64748b" stroke-width="1.2"/>`);
        parts.push(`<rect x="-4" y="29" width="20" height="26" fill="#94a3b8"/>`);
        // DC Jack
        parts.push(`<rect x="-6" y="122" width="34" height="32" rx="2" fill="#1e293b" stroke="#0f172a" stroke-width="1.2"/>`);
        // ATmega328P DIP-28 çip
        parts.push(`<rect x="108" y="95" width="96" height="30" rx="2" fill="#1e293b" stroke="#475569" stroke-width="1"/>`);
        parts.push(`<text x="156" y="113" text-anchor="middle" font-size="7.5" fill="#94a3b8" font-family="monospace">ATMEGA328P</text>`);
        // Reset butonu
        parts.push(`<rect x="14" y="8" width="14" height="14" rx="2" fill="#e2e8f0" stroke="#64748b"/>`);
        parts.push(`<circle cx="21" cy="15" r="4" fill="#ef4444"/>`);
        // Kristal
        parts.push(`<rect x="52" y="66" width="24" height="10" rx="4" fill="#e2e8f0" stroke="#64748b"/>`);
        // Logo / Yazı
        parts.push(`<text x="115" y="66" font-size="13" font-weight="800" fill="#ffffff" font-family="sans-serif">ARDUINO</text>`);
        parts.push(`<text x="184" y="66" font-size="11" font-weight="700" fill="#bae6fd" font-family="sans-serif">UNO R3</text>`);
        parts.push(`<text x="115" y="78" font-size="7" fill="#cffafe" font-family="monospace">5V • 16MHz • 10-bit ADC</text>`);
        // Pin etiketleri
        for (const p of this.pins) {
          const isTop = p.y < 90;
          const ly = isTop ? p.y + 12 : p.y - 8;
          const short = p.id.replace(/GND\d/, 'GND');
          parts.push(`<text x="${p.x}" y="${ly}" font-size="5.5" fill="#f8fafc" font-family="monospace" text-anchor="${isTop ? 'end' : 'start'}" transform="rotate(-90 ${p.x} ${ly})">${short}</text>`);
        }
        parts.push(renderBoardLeds(comp, simState, {
          pwr: { x: 184, y: 45 },
          led: { x: 74, y: 45 },
          tx: { x: 74, y: 56 },
          ledLabel: 'L(13)'
        }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();

  // ==================== 2. ARDUINO NANO ====================
  (function () {
    const leftNames = [
      { id: 'D13', name: 'D13 (LED)', role: 'io', gpio: 13 },
      { id: '3V3', name: '3.3V', role: 'power_out', voltage: 3.3 },
      { id: 'REF', name: 'AREF', role: 'analog_ref' },
      { id: 'A0', name: 'A0', role: 'io', gpio: 14, analog: true },
      { id: 'A1', name: 'A1', role: 'io', gpio: 15, analog: true },
      { id: 'A2', name: 'A2', role: 'io', gpio: 16, analog: true },
      { id: 'A3', name: 'A3', role: 'io', gpio: 17, analog: true },
      { id: 'A4', name: 'A4 (SDA)', role: 'io', gpio: 18, analog: true },
      { id: 'A5', name: 'A5 (SCL)', role: 'io', gpio: 19, analog: true },
      { id: 'A6', name: 'A6', role: 'io', gpio: 20, analog: true },
      { id: 'A7', name: 'A7', role: 'io', gpio: 21, analog: true },
      { id: '5V', name: '5V', role: 'power_out', voltage: 5 },
      { id: 'RST1', name: 'RESET', role: 'reset' },
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: 'VIN', name: 'VIN', role: 'power_in', voltage: 9 }
    ];
    const rightNames = [
      { id: 'D12', name: 'D12', role: 'io', gpio: 12 },
      { id: 'D11', name: 'D11 (~PWM)', role: 'io', gpio: 11, pwm: true },
      { id: 'D10', name: 'D10 (~PWM)', role: 'io', gpio: 10, pwm: true },
      { id: 'D9', name: 'D9 (~PWM)', role: 'io', gpio: 9, pwm: true },
      { id: 'D8', name: 'D8', role: 'io', gpio: 8 },
      { id: 'D7', name: 'D7', role: 'io', gpio: 7 },
      { id: 'D6', name: 'D6 (~PWM)', role: 'io', gpio: 6, pwm: true },
      { id: 'D5', name: 'D5 (~PWM)', role: 'io', gpio: 5, pwm: true },
      { id: 'D4', name: 'D4', role: 'io', gpio: 4 },
      { id: 'D3', name: 'D3 (~PWM)', role: 'io', gpio: 3, pwm: true },
      { id: 'D2', name: 'D2', role: 'io', gpio: 2 },
      { id: 'GND2', name: 'GND', role: 'gnd' },
      { id: 'RST2', name: 'RESET', role: 'reset' },
      { id: 'D0', name: 'RX0 (D0)', role: 'io', gpio: 0 },
      { id: 'D1', name: 'TX1 (D1)', role: 'io', gpio: 1 }
    ];
    const pins = [];
    // Yatay dizilim (breadboard'a oturabilecek 60px aralıklı 15'er pin!)
    rightNames.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 10, voltageRating: 5 })));
    leftNames.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 70, voltageRating: 5 })));

    const gpioMap = {};
    for (let i = 0; i <= 13; i++) gpioMap[i] = 'D' + i;
    for (let i = 0; i <= 7; i++) gpioMap[14 + i] = 'A' + i;

    registerBoard({
      type: 'arduino_nano',
      name: 'Arduino Nano',
      nameEn: 'Arduino Nano',
      tags: ['arduino', 'nano', 'atmega328p', 'breadboard', 'avr', '5v'],
      description: 'Breadboard dostu kompakt ATmega328P kartı. 14 dijital, 8 analog (A0-A7) pin, 5V mantık.',
      width: 180,
      height: 80,
      pins,
      mcuSpec: {
        family: 'avr',
        arch: 'Arduino Nano (ATmega328P)',
        logicVoltage: 5,
        adcBits: 10,
        pwmPins: [3, 5, 6, 9, 10, 11],
        adcPins: { A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, A6: 20, A7: 21, 14: 14, 15: 15, 16: 16, 17: 17, 18: 18, 19: 19, 20: 20, 21: 21 },
        gpioMap,
        aliasMap: { A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, A6: 20, A7: 21, LED_BUILTIN: 13, SDA: 18, SCL: 19 },
        inputOnlyPins: [],
        ledBuiltin: 13,
        i2c: { sda: 'A4', scl: 'A5' }
      },
      svg(comp, simState) {
        const parts = [];
        parts.push(`<rect x="0" y="0" width="180" height="80" rx="4" fill="#0369a1" stroke="#075985" stroke-width="1.5"/>`);
        parts.push(`<rect x="-4" y="26" width="20" height="28" rx="2" fill="#cbd5e1" stroke="#64748b"/>`);
        parts.push(`<rect x="74" y="26" width="28" height="28" rx="2" fill="#1e293b" transform="rotate(45 88 40)"/>`);
        parts.push(`<text x="128" y="42" text-anchor="middle" font-size="9" font-weight="800" fill="#fff" font-family="sans-serif">NANO</text>`);
        for (const p of this.pins) {
          const isTop = p.y < 40;
          const ly = isTop ? 22 : 59;
          const short = p.id.replace(/\d$/, m => p.id.startsWith('GND') || p.id.startsWith('RST') ? '' : m);
          parts.push(`<text x="${p.x}" y="${ly}" font-size="4.8" fill="#e0f2fe" font-family="monospace" text-anchor="middle">${short}</text>`);
        }
        parts.push(renderBoardLeds(comp, simState, {
          pwr: { x: 40, y: 34 },
          led: { x: 40, y: 46 },
          ledLabel: 'L'
        }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();

  // ==================== 3. ARDUINO MEGA 2560 ====================
  (function () {
    const pins = [];
    const topPins = [
      { id: 'SCL', name: 'SCL (D21)', role: 'io', gpio: 21 },
      { id: 'SDA', name: 'SDA (D20)', role: 'io', gpio: 20 },
      { id: 'AREF', name: 'AREF', role: 'analog_ref' },
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: 'D13', name: 'D13 (~PWM/LED)', role: 'io', gpio: 13, pwm: true },
      { id: 'D12', name: 'D12 (~PWM)', role: 'io', gpio: 12, pwm: true },
      { id: 'D11', name: 'D11 (~PWM)', role: 'io', gpio: 11, pwm: true },
      { id: 'D10', name: 'D10 (~PWM)', role: 'io', gpio: 10, pwm: true },
      { id: 'D9', name: 'D9 (~PWM)', role: 'io', gpio: 9, pwm: true },
      { id: 'D8', name: 'D8 (~PWM)', role: 'io', gpio: 8, pwm: true },
      { id: 'D7', name: 'D7 (~PWM)', role: 'io', gpio: 7, pwm: true },
      { id: 'D6', name: 'D6 (~PWM)', role: 'io', gpio: 6, pwm: true },
      { id: 'D5', name: 'D5 (~PWM)', role: 'io', gpio: 5, pwm: true },
      { id: 'D4', name: 'D4 (~PWM)', role: 'io', gpio: 4, pwm: true },
      { id: 'D3', name: 'D3 (~PWM)', role: 'io', gpio: 3, pwm: true },
      { id: 'D2', name: 'D2 (~PWM)', role: 'io', gpio: 2, pwm: true },
      { id: 'D1', name: 'D1 (TX0)', role: 'io', gpio: 1 },
      { id: 'D0', name: 'D0 (RX0)', role: 'io', gpio: 0 },
      { id: 'D14', name: 'D14 (TX3)', role: 'io', gpio: 14 },
      { id: 'D15', name: 'D15 (RX3)', role: 'io', gpio: 15 },
      { id: 'D16', name: 'D16 (TX2)', role: 'io', gpio: 16 },
      { id: 'D17', name: 'D17 (RX2)', role: 'io', gpio: 17 },
      { id: 'D18', name: 'D18 (TX1)', role: 'io', gpio: 18 },
      { id: 'D19', name: 'D19 (RX1)', role: 'io', gpio: 19 },
      { id: 'D20', name: 'D20 (SDA)', role: 'io', gpio: 20 },
      { id: 'D21', name: 'D21 (SCL)', role: 'io', gpio: 21 }
    ];
    topPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 40 + i * 10, y: 10, voltageRating: 5 })));

    const botPins = [
      { id: '3V3', name: '3.3V', role: 'power_out', voltage: 3.3 },
      { id: '5V', name: '5V', role: 'power_out', voltage: 5 },
      { id: 'GND2', name: 'GND', role: 'gnd' },
      { id: 'GND3', name: 'GND', role: 'gnd' },
      { id: 'VIN', name: 'VIN', role: 'power_in', voltage: 9 }
    ];
    for (let i = 0; i < 16; i++) {
      botPins.push({ id: 'A' + i, name: 'A' + i, role: 'io', gpio: 54 + i, analog: true });
    }
    botPins.forEach((p, i) => {
      const gap = i >= 5 ? 10 : 0;
      pins.push(Object.assign({}, p, { x: 70 + i * 10 + gap, y: 170, voltageRating: 5 }));
    });

    // Sağ çift sıra dijital pinler (D22..D45 temsili 12x2 blok)
    for (let r = 0; r < 12; r++) {
      pins.push({ id: 'D' + (22 + r * 2), name: 'D' + (22 + r * 2), x: 310, y: 30 + r * 10, role: 'io', gpio: 22 + r * 2, voltageRating: 5 });
      pins.push({ id: 'D' + (23 + r * 2), name: 'D' + (23 + r * 2), x: 320, y: 30 + r * 10, role: 'io', gpio: 23 + r * 2, voltageRating: 5 });
    }

    const gpioMap = {};
    for (let i = 0; i <= 45; i++) gpioMap[i] = 'D' + i;
    const adcPins = {};
    const aliasMap = { LED_BUILTIN: 13, SDA: 20, SCL: 21 };
    for (let i = 0; i < 16; i++) {
      gpioMap[54 + i] = 'A' + i;
      adcPins['A' + i] = 54 + i;
      adcPins[54 + i] = 54 + i;
      aliasMap['A' + i] = 54 + i;
    }

    registerBoard({
      type: 'arduino_mega',
      name: 'Arduino Mega 2560',
      nameEn: 'Arduino Mega 2560',
      tags: ['arduino', 'mega', '2560', 'avr', '5v', 'cok pinli'],
      description: 'ATmega2560 yüksek pin sayılı 5V kartı. 16 analog giriş (A0-A15), 15 PWM, 4 donanım UART, I2C (D20/D21).',
      width: 340,
      height: 180,
      pins,
      mcuSpec: {
        family: 'avr',
        arch: 'Arduino Mega 2560 (ATmega2560)',
        logicVoltage: 5,
        adcBits: 10,
        pwmPins: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45],
        adcPins,
        gpioMap,
        aliasMap,
        inputOnlyPins: [],
        ledBuiltin: 13,
        i2c: { sda: 'D20', scl: 'D21', altSda: 'SDA', altScl: 'SCL' }
      },
      svg(comp, simState) {
        const parts = [];
        parts.push(`<rect x="0" y="0" width="340" height="180" rx="6" fill="#0c6b86" stroke="#155e75" stroke-width="1.5"/>`);
        parts.push(`<rect x="-6" y="24" width="32" height="36" rx="2" fill="#cbd5e1" stroke="#64748b"/>`);
        parts.push(`<rect x="-6" y="122" width="34" height="32" rx="2" fill="#1e293b"/>`);
        parts.push(`<rect x="132" y="62" width="46" height="46" rx="2" fill="#1e293b" stroke="#475569"/>`);
        parts.push(`<text x="155" y="87" text-anchor="middle" font-size="6.5" fill="#94a3b8" font-family="monospace">2560</text>`);
        parts.push(`<text x="200" y="76" font-size="14" font-weight="800" fill="#fff" font-family="sans-serif">MEGA 2560</text>`);
        parts.push(`<text x="200" y="90" font-size="7" fill="#cffafe" font-family="monospace">5V • 16 ADC • 4 UART</text>`);
        for (const p of this.pins) {
          if (p.y === 10 || p.y === 170) {
            const isTop = p.y === 10;
            const ly = isTop ? 22 : 162;
            const short = p.id.replace(/GND\d/, 'GND');
            parts.push(`<text x="${p.x}" y="${ly}" font-size="5" fill="#f8fafc" font-family="monospace" text-anchor="${isTop ? 'end' : 'start'}" transform="rotate(-90 ${p.x} ${ly})">${short}</text>`);
          }
        }
        parts.push(renderBoardLeds(comp, simState, {
          pwr: { x: 204, y: 112 },
          led: { x: 74, y: 48 },
          tx: { x: 74, y: 60 },
          ledLabel: 'L(13)'
        }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();

  // ==================== 4. ESP32 DEVKIT V1 (30 PIN) ====================
  (function () {
    // DOIT ESP32 DevKit V1 30-pin (yatay dizilim: üst sıra sağ header, alt sıra sol header)
    const leftSide = [
      { id: 'EN', name: 'EN (Reset)', role: 'reset' },
      { id: 'GPIO36', name: 'VP / GPIO36 (ADC1_0, Giriş)', role: 'io', gpio: 36, analog: true, inputOnly: true },
      { id: 'GPIO39', name: 'VN / GPIO39 (ADC1_3, Giriş)', role: 'io', gpio: 39, analog: true, inputOnly: true },
      { id: 'GPIO34', name: 'D34 / GPIO34 (ADC1_6, Giriş)', role: 'io', gpio: 34, analog: true, inputOnly: true },
      { id: 'GPIO35', name: 'D35 / GPIO35 (ADC1_7, Giriş)', role: 'io', gpio: 35, analog: true, inputOnly: true },
      { id: 'GPIO32', name: 'D32 / GPIO32 (ADC1_4)', role: 'io', gpio: 32, analog: true, pwm: true },
      { id: 'GPIO33', name: 'D33 / GPIO33 (ADC1_5)', role: 'io', gpio: 33, analog: true, pwm: true },
      { id: 'GPIO25', name: 'D25 / GPIO25 (DAC1)', role: 'io', gpio: 25, analog: true, pwm: true },
      { id: 'GPIO26', name: 'D26 / GPIO26 (DAC2)', role: 'io', gpio: 26, analog: true, pwm: true },
      { id: 'GPIO27', name: 'D27 / GPIO27', role: 'io', gpio: 27, analog: true, pwm: true },
      { id: 'GPIO14', name: 'D14 / GPIO14', role: 'io', gpio: 14, analog: true, pwm: true },
      { id: 'GPIO12', name: 'D12 / GPIO12', role: 'io', gpio: 12, analog: true, pwm: true },
      { id: 'GPIO13', name: 'D13 / GPIO13', role: 'io', gpio: 13, analog: true, pwm: true },
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: 'VIN', name: 'VIN (5V)', role: 'power_out', voltage: 5 }
    ];
    const rightSide = [
      { id: 'GPIO23', name: 'D23 / GPIO23 (MOSI)', role: 'io', gpio: 23, pwm: true },
      { id: 'GPIO22', name: 'D22 / GPIO22 (SCL)', role: 'io', gpio: 22, pwm: true },
      { id: 'GPIO1', name: 'TX0 / GPIO1', role: 'io', gpio: 1 },
      { id: 'GPIO3', name: 'RX0 / GPIO3', role: 'io', gpio: 3 },
      { id: 'GPIO21', name: 'D21 / GPIO21 (SDA)', role: 'io', gpio: 21, pwm: true },
      { id: 'GPIO19', name: 'D19 / GPIO19 (MISO)', role: 'io', gpio: 19, pwm: true },
      { id: 'GPIO18', name: 'D18 / GPIO18 (SCK)', role: 'io', gpio: 18, pwm: true },
      { id: 'GPIO5', name: 'D5 / GPIO5 (SS)', role: 'io', gpio: 5, pwm: true },
      { id: 'GPIO17', name: 'TX2 / GPIO17', role: 'io', gpio: 17, pwm: true },
      { id: 'GPIO16', name: 'RX2 / GPIO16', role: 'io', gpio: 16, pwm: true },
      { id: 'GPIO4', name: 'D4 / GPIO4', role: 'io', gpio: 4, analog: true, pwm: true },
      { id: 'GPIO2', name: 'D2 / GPIO2 (LED_BUILTIN)', role: 'io', gpio: 2, analog: true, pwm: true },
      { id: 'GPIO15', name: 'D15 / GPIO15', role: 'io', gpio: 15, analog: true, pwm: true },
      { id: 'GND2', name: 'GND', role: 'gnd' },
      { id: '3V3', name: '3.3V', role: 'power_out', voltage: 3.3 }
    ];

    const pins = [];
    rightSide.forEach((p, i) => pins.push(Object.assign({}, p, { x: 30 + i * 10, y: 10, voltageRating: 3.3 })));
    leftSide.forEach((p, i) => pins.push(Object.assign({}, p, { x: 30 + i * 10, y: 110, voltageRating: 3.3 })));

    const gpioMap = {};
    const adcPins = {};
    const pwmPins = [];
    const aliasMap = { LED_BUILTIN: 2, SDA: 21, SCL: 22, VP: 36, VN: 39 };
    for (const p of pins) {
      if (p.gpio != null) {
        gpioMap[p.gpio] = p.id;
        aliasMap['D' + p.gpio] = p.gpio;
        aliasMap['GPIO' + p.gpio] = p.gpio;
        if (p.analog) adcPins[p.gpio] = p.gpio;
        if (p.pwm) pwmPins.push(p.gpio);
      }
    }

    registerBoard({
      type: 'esp32_devkit',
      name: 'ESP32 DevKit V1 (30 Pin)',
      nameEn: 'ESP32 DevKit V1 30-Pin',
      tags: ['esp32', 'devkit', 'wifi', 'ble', '3.3v', '12-bit', 'iot', 'espressif'],
      description: 'DOIT ESP32 DevKit V1 (30 pin), 3.3V mantık, 12-bit ADC (0-4095), I2C (GPIO21/22), dahili LED GPIO2. GPIO34/35/36/39 yalnızca giriştir.',
      width: 200,
      height: 120,
      pins,
      mcuSpec: {
        family: 'esp32',
        arch: 'ESP32 DevKit V1 (Xtensa LX6)',
        logicVoltage: 3.3,
        adcBits: 12,
        pwmPins,
        adcPins,
        gpioMap,
        aliasMap,
        inputOnlyPins: [34, 35, 36, 39],
        ledBuiltin: 2,
        i2c: { sda: 'GPIO21', scl: 'GPIO22' }
      },
      svg(comp, simState) {
        const parts = [];
        parts.push(`<rect x="0" y="0" width="200" height="120" rx="5" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>`);
        // RF Kalkanı (ESP-WROOM-32)
        parts.push(`<rect x="14" y="28" width="64" height="64" rx="2" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1"/>`);
        parts.push(`<rect x="2" y="32" width="12" height="56" fill="#0f172a"/>`);
        parts.push(`<path d="M 4,40 L 10,40 L 10,46 L 5,46 L 5,52 L 10,52 L 10,58 L 5,58 L 5,64 L 10,64" fill="none" stroke="#d4af37" stroke-width="1.2"/>`);
        parts.push(`<text x="46" y="56" text-anchor="middle" font-size="7" font-weight="700" fill="#1e293b" font-family="monospace">ESP-WROOM</text>`);
        parts.push(`<text x="46" y="67" text-anchor="middle" font-size="8" font-weight="800" fill="#0f172a" font-family="monospace">ESP32</text>`);
        // Micro-USB
        parts.push(`<rect x="186" y="45" width="16" height="30" rx="2" fill="#94a3b8" stroke="#475569"/>`);
        // EN & BOOT butonları
        parts.push(`<rect x="164" y="34" width="12" height="10" rx="1.5" fill="#475569"/>`);
        parts.push(`<rect x="164" y="76" width="12" height="10" rx="1.5" fill="#475569"/>`);
        parts.push(`<text x="118" y="56" text-anchor="middle" font-size="9.5" font-weight="800" fill="#38bdf8" font-family="sans-serif">ESP32 V1</text>`);
        parts.push(`<text x="118" y="68" text-anchor="middle" font-size="6.5" fill="#94a3b8" font-family="monospace">3.3V • 12-bit ADC</text>`);
        for (const p of this.pins) {
          const isTop = p.y < 60;
          const ly = isTop ? 22 : 102;
          const short = p.id.replace('GPIO', 'G').replace(/GND\d/, 'GND');
          parts.push(`<text x="${p.x}" y="${ly}" font-size="5" fill="#e2e8f0" font-family="monospace" text-anchor="${isTop ? 'end' : 'start'}" transform="rotate(-90 ${p.x} ${ly})">${short}</text>`);
        }
        parts.push(renderBoardLeds(comp, simState, {
          pwr: { x: 146, y: 46 },
          led: { x: 146, y: 74 },
          ledColor: '#3b82f6',
          ledLabel: 'G2'
        }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();

  // ==================== 5. ESP32-C3 SUPERMINI ====================
  (function () {
    const topPins = [
      { id: '5V', name: '5V (VBUS)', role: 'power_out', voltage: 5 },
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: '3V3', name: '3.3V', role: 'power_out', voltage: 3.3 },
      { id: 'GPIO4', name: 'GPIO4 (ADC1_4)', role: 'io', gpio: 4, analog: true, pwm: true },
      { id: 'GPIO3', name: 'GPIO3 (ADC1_3)', role: 'io', gpio: 3, analog: true, pwm: true },
      { id: 'GPIO2', name: 'GPIO2 (ADC1_2)', role: 'io', gpio: 2, analog: true, pwm: true },
      { id: 'GPIO1', name: 'GPIO1 (ADC1_1)', role: 'io', gpio: 1, analog: true, pwm: true },
      { id: 'GPIO0', name: 'GPIO0 (ADC1_0)', role: 'io', gpio: 0, analog: true, pwm: true }
    ];
    const botPins = [
      { id: 'GPIO5', name: 'GPIO5 (MISO)', role: 'io', gpio: 5, pwm: true },
      { id: 'GPIO6', name: 'GPIO6 (MOSI)', role: 'io', gpio: 6, pwm: true },
      { id: 'GPIO7', name: 'GPIO7 (SS)', role: 'io', gpio: 7, pwm: true },
      { id: 'GPIO8', name: 'GPIO8 (SDA/LED)', role: 'io', gpio: 8, pwm: true },
      { id: 'GPIO9', name: 'GPIO9 (SCL/BOOT)', role: 'io', gpio: 9, pwm: true },
      { id: 'GPIO10', name: 'GPIO10', role: 'io', gpio: 10, pwm: true },
      { id: 'GPIO20', name: 'GPIO20 (RX)', role: 'io', gpio: 20, pwm: true },
      { id: 'GPIO21', name: 'GPIO21 (TX)', role: 'io', gpio: 21, pwm: true }
    ];
    const pins = [];
    topPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 10, voltageRating: 3.3 })));
    botPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 70, voltageRating: 3.3 })));

    const gpioMap = {};
    const adcPins = {};
    const pwmPins = [];
    const aliasMap = { LED_BUILTIN: 8, SDA: 8, SCL: 9 };
    for (const p of pins) {
      if (p.gpio != null) {
        gpioMap[p.gpio] = p.id;
        aliasMap['GPIO' + p.gpio] = p.gpio;
        if (p.analog) adcPins[p.gpio] = p.gpio;
        if (p.pwm) pwmPins.push(p.gpio);
      }
    }

    registerBoard({
      type: 'esp32_c3',
      name: 'ESP32-C3 SuperMini',
      nameEn: 'ESP32-C3 SuperMini',
      tags: ['esp32', 'esp32-c3', 'risc-v', '3.3v', 'supermini', 'iot'],
      description: 'RISC-V tek çekirdekli kompakt ESP32-C3 (3.3V, 12-bit ADC GPIO0-4, I2C GPIO8/9, dahili LED GPIO8).',
      width: 110,
      height: 80,
      pins,
      mcuSpec: {
        family: 'esp32',
        arch: 'ESP32-C3 (RISC-V)',
        logicVoltage: 3.3,
        adcBits: 12,
        pwmPins,
        adcPins,
        gpioMap,
        aliasMap,
        inputOnlyPins: [],
        ledBuiltin: 8,
        i2c: { sda: 'GPIO8', scl: 'GPIO9' }
      },
      svg(comp, simState) {
        const parts = [];
        parts.push(`<rect x="0" y="0" width="110" height="80" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>`);
        parts.push(`<rect x="96" y="26" width="16" height="28" rx="3" fill="#cbd5e1" stroke="#64748b"/>`);
        parts.push(`<rect x="28" y="25" width="32" height="30" rx="2" fill="#0f172a" stroke="#475569"/>`);
        parts.push(`<text x="44" y="42" text-anchor="middle" font-size="7" font-weight="700" fill="#38bdf8" font-family="monospace">C3</text>`);
        parts.push(`<text x="76" y="42" text-anchor="middle" font-size="6.5" font-weight="700" fill="#e2e8f0" font-family="sans-serif">ESP32</text>`);
        for (const p of this.pins) {
          const isTop = p.y < 40;
          const short = p.id.replace('GPIO', 'G').replace('GND1', 'GND');
          parts.push(`<text x="${p.x}" y="${isTop ? 21 : 60}" font-size="4.6" fill="#e2e8f0" font-family="monospace" text-anchor="middle">${short}</text>`);
        }
        parts.push(renderBoardLeds(comp, simState, { pwr: { x: 14, y: 32 }, led: { x: 14, y: 48 }, ledColor: '#3b82f6', ledLabel: '' }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();

  // ==================== 6. ESP32-S3 DEVKITC-1 ====================
  (function () {
    const topList = [
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: 'GPIO43', name: 'TX / GPIO43', role: 'io', gpio: 43, pwm: true },
      { id: 'GPIO44', name: 'RX / GPIO44', role: 'io', gpio: 44, pwm: true },
      { id: 'GPIO1', name: 'GPIO1 (ADC1_0)', role: 'io', gpio: 1, analog: true, pwm: true },
      { id: 'GPIO2', name: 'GPIO2 (ADC1_1)', role: 'io', gpio: 2, analog: true, pwm: true },
      { id: 'GPIO42', name: 'GPIO42', role: 'io', gpio: 42, pwm: true },
      { id: 'GPIO41', name: 'GPIO41', role: 'io', gpio: 41, pwm: true },
      { id: 'GPIO40', name: 'GPIO40', role: 'io', gpio: 40, pwm: true },
      { id: 'GPIO39', name: 'GPIO39', role: 'io', gpio: 39, pwm: true },
      { id: 'GPIO38', name: 'GPIO38', role: 'io', gpio: 38, pwm: true },
      { id: 'GPIO37', name: 'GPIO37', role: 'io', gpio: 37, pwm: true },
      { id: 'GPIO36', name: 'GPIO36', role: 'io', gpio: 36, pwm: true },
      { id: 'GPIO35', name: 'GPIO35', role: 'io', gpio: 35, pwm: true },
      { id: 'GPIO0', name: 'GPIO0 (BOOT)', role: 'io', gpio: 0, pwm: true },
      { id: 'GPIO45', name: 'GPIO45', role: 'io', gpio: 45, pwm: true },
      { id: 'GPIO48', name: 'GPIO48 (RGB LED)', role: 'io', gpio: 48, pwm: true },
      { id: 'GPIO47', name: 'GPIO47', role: 'io', gpio: 47, pwm: true },
      { id: 'GPIO21', name: 'GPIO21', role: 'io', gpio: 21, pwm: true },
      { id: 'GND2', name: 'GND', role: 'gnd' }
    ];
    const botList = [
      { id: '3V3', name: '3.3V', role: 'power_out', voltage: 3.3 },
      { id: 'RST', name: 'RST', role: 'reset' },
      { id: 'GPIO4', name: 'GPIO4 (ADC1_3)', role: 'io', gpio: 4, analog: true, pwm: true },
      { id: 'GPIO5', name: 'GPIO5 (ADC1_4)', role: 'io', gpio: 5, analog: true, pwm: true },
      { id: 'GPIO6', name: 'GPIO6 (ADC1_5)', role: 'io', gpio: 6, analog: true, pwm: true },
      { id: 'GPIO7', name: 'GPIO7 (ADC1_6)', role: 'io', gpio: 7, analog: true, pwm: true },
      { id: 'GPIO15', name: 'GPIO15 (ADC2_4)', role: 'io', gpio: 15, analog: true, pwm: true },
      { id: 'GPIO16', name: 'GPIO16 (ADC2_5)', role: 'io', gpio: 16, analog: true, pwm: true },
      { id: 'GPIO17', name: 'GPIO17 (ADC2_6)', role: 'io', gpio: 17, analog: true, pwm: true },
      { id: 'GPIO18', name: 'GPIO18 (ADC2_7)', role: 'io', gpio: 18, analog: true, pwm: true },
      { id: 'GPIO8', name: 'GPIO8 (SDA)', role: 'io', gpio: 8, analog: true, pwm: true },
      { id: 'GPIO9', name: 'GPIO9 (SCL)', role: 'io', gpio: 9, analog: true, pwm: true },
      { id: 'GPIO10', name: 'GPIO10 (ADC1_9)', role: 'io', gpio: 10, analog: true, pwm: true },
      { id: 'GPIO11', name: 'GPIO11', role: 'io', gpio: 11, analog: true, pwm: true },
      { id: 'GPIO12', name: 'GPIO12', role: 'io', gpio: 12, analog: true, pwm: true },
      { id: 'GPIO13', name: 'GPIO13', role: 'io', gpio: 13, analog: true, pwm: true },
      { id: 'GPIO14', name: 'GPIO14', role: 'io', gpio: 14, analog: true, pwm: true },
      { id: '5V', name: '5V (VBUS)', role: 'power_out', voltage: 5 },
      { id: 'GND3', name: 'GND', role: 'gnd' }
    ];
    const pins = [];
    topList.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 10, voltageRating: 3.3 })));
    botList.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 110, voltageRating: 3.3 })));

    const gpioMap = {};
    const adcPins = {};
    const pwmPins = [];
    const aliasMap = { LED_BUILTIN: 48, SDA: 8, SCL: 9 };
    for (const p of pins) {
      if (p.gpio != null) {
        gpioMap[p.gpio] = p.id;
        aliasMap['GPIO' + p.gpio] = p.gpio;
        if (p.analog) adcPins[p.gpio] = p.gpio;
        if (p.pwm) pwmPins.push(p.gpio);
      }
    }

    registerBoard({
      type: 'esp32_s3',
      name: 'ESP32-S3 DevKitC-1',
      nameEn: 'ESP32-S3 DevKitC-1',
      tags: ['esp32', 'esp32-s3', 'usb', 'ai', '3.3v', '12-bit'],
      description: 'Çift çekirdekli Xtensa LX7 ESP32-S3 (3.3V, 12-bit ADC, dahili RGB/LED GPIO48, I2C GPIO8/9).',
      width: 220,
      height: 120,
      pins,
      mcuSpec: {
        family: 'esp32',
        arch: 'ESP32-S3 DevKitC-1',
        logicVoltage: 3.3,
        adcBits: 12,
        pwmPins,
        adcPins,
        gpioMap,
        aliasMap,
        inputOnlyPins: [],
        ledBuiltin: 48,
        i2c: { sda: 'GPIO8', scl: 'GPIO9' }
      },
      svg(comp, simState) {
        const parts = [];
        parts.push(`<rect x="0" y="0" width="220" height="120" rx="5" fill="#0f172a" stroke="#475569" stroke-width="1.5"/>`);
        parts.push(`<rect x="14" y="28" width="66" height="64" rx="2" fill="#cbd5e1" stroke="#94a3b8"/>`);
        parts.push(`<text x="47" y="57" text-anchor="middle" font-size="7" font-weight="700" fill="#0f172a" font-family="monospace">ESP32-S3</text>`);
        parts.push(`<text x="47" y="68" text-anchor="middle" font-size="6" fill="#334155" font-family="monospace">WROOM-1</text>`);
        parts.push(`<rect x="206" y="34" width="16" height="22" rx="2" fill="#94a3b8"/>`);
        parts.push(`<rect x="206" y="64" width="16" height="22" rx="2" fill="#94a3b8"/>`);
        parts.push(`<text x="135" y="58" text-anchor="middle" font-size="9.5" font-weight="800" fill="#a78bfa" font-family="sans-serif">ESP32-S3</text>`);
        parts.push(`<text x="135" y="70" text-anchor="middle" font-size="6.5" fill="#94a3b8" font-family="monospace">3.3V • Dual USB-C</text>`);
        for (const p of this.pins) {
          const isTop = p.y < 60;
          const ly = isTop ? 22 : 102;
          const short = p.id.replace('GPIO', 'G').replace(/GND\d/, 'GND');
          parts.push(`<text x="${p.x}" y="${ly}" font-size="4.8" fill="#cbd5e1" font-family="monospace" text-anchor="${isTop ? 'end' : 'start'}" transform="rotate(-90 ${p.x} ${ly})">${short}</text>`);
        }
        parts.push(renderBoardLeds(comp, simState, { pwr: { x: 174, y: 45 }, led: { x: 174, y: 74 }, ledColor: '#a855f7', ledLabel: 'G48' }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();

  // ==================== 7. ESP8266 NODEMCU ====================
  (function () {
    const topPins = [
      { id: 'D0', name: 'D0 (GPIO16)', role: 'io', gpio: 16, pwm: false },
      { id: 'D1', name: 'D1 (GPIO5 / SCL)', role: 'io', gpio: 5, pwm: true },
      { id: 'D2', name: 'D2 (GPIO4 / SDA)', role: 'io', gpio: 4, pwm: true },
      { id: 'D3', name: 'D3 (GPIO0)', role: 'io', gpio: 0, pwm: true },
      { id: 'D4', name: 'D4 (GPIO2 / LED)', role: 'io', gpio: 2, pwm: true },
      { id: '3V3_1', name: '3.3V', role: 'power_out', voltage: 3.3 },
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: 'D5', name: 'D5 (GPIO14 / SCK)', role: 'io', gpio: 14, pwm: true },
      { id: 'D6', name: 'D6 (GPIO12 / MISO)', role: 'io', gpio: 12, pwm: true },
      { id: 'D7', name: 'D7 (GPIO13 / MOSI)', role: 'io', gpio: 13, pwm: true },
      { id: 'D8', name: 'D8 (GPIO15 / SS)', role: 'io', gpio: 15, pwm: true },
      { id: 'RX', name: 'RX (GPIO3)', role: 'io', gpio: 3 },
      { id: 'TX', name: 'TX (GPIO1)', role: 'io', gpio: 1 },
      { id: 'GND2', name: 'GND', role: 'gnd' },
      { id: '3V3_2', name: '3.3V', role: 'power_out', voltage: 3.3 }
    ];
    const botPins = [
      { id: 'A0', name: 'A0 (ADC 10-bit)', role: 'io', gpio: 17, analog: true, inputOnly: true },
      { id: 'RSV1', name: 'RSV', role: 'nc' },
      { id: 'RSV2', name: 'RSV', role: 'nc' },
      { id: 'SD3', name: 'SD3 (GPIO10)', role: 'io', gpio: 10 },
      { id: 'SD2', name: 'SD2 (GPIO9)', role: 'io', gpio: 9 },
      { id: 'SD1', name: 'SD1', role: 'nc' },
      { id: 'CMD', name: 'CMD', role: 'nc' },
      { id: 'SD0', name: 'SD0', role: 'nc' },
      { id: 'CLK', name: 'CLK', role: 'nc' },
      { id: 'GND3', name: 'GND', role: 'gnd' },
      { id: '3V3_3', name: '3.3V', role: 'power_out', voltage: 3.3 },
      { id: 'EN', name: 'EN', role: 'reset' },
      { id: 'RST', name: 'RST', role: 'reset' },
      { id: 'GND4', name: 'GND', role: 'gnd' },
      { id: 'VIN', name: 'VIN (5V)', role: 'power_out', voltage: 5 }
    ];
    const pins = [];
    topPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 30 + i * 10, y: 10, voltageRating: 3.3 })));
    botPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 30 + i * 10, y: 110, voltageRating: 3.3 })));

    const gpioMap = {
      16: 'D0', 5: 'D1', 4: 'D2', 0: 'D3', 2: 'D4', 14: 'D5', 12: 'D6', 13: 'D7', 15: 'D8',
      3: 'RX', 1: 'TX', 17: 'A0', 10: 'SD3', 9: 'SD2'
    };
    const aliasMap = {
      D0: 16, D1: 5, D2: 4, D3: 0, D4: 2, D5: 14, D6: 12, D7: 13, D8: 15,
      RX: 3, TX: 1, A0: 17, LED_BUILTIN: 2, SDA: 4, SCL: 5
    };

    registerBoard({
      type: 'esp8266_nodemcu',
      name: 'ESP8266 NodeMCU',
      nameEn: 'ESP8266 NodeMCU',
      tags: ['esp8266', 'nodemcu', 'wifi', '3.3v', 'iot', 'espressif'],
      description: 'ESP-12E tabanlı NodeMCU kartı. 3.3V mantık, tek 10-bit ADC (A0), D0-D8 GPIO eşlemesi (D1=GPIO5, D2=GPIO4, D4=GPIO2 LED).',
      width: 200,
      height: 120,
      pins,
      mcuSpec: {
        family: 'esp8266',
        arch: 'ESP8266 NodeMCU (ESP-12E)',
        logicVoltage: 3.3,
        adcBits: 10,
        pwmPins: [0, 2, 4, 5, 12, 13, 14, 15],
        adcPins: { A0: 17, 17: 17, 0: 17 },
        gpioMap,
        aliasMap,
        inputOnlyPins: [17],
        ledBuiltin: 2,
        i2c: { sda: 'D2', scl: 'D1' }
      },
      svg(comp, simState) {
        const parts = [];
        parts.push(`<rect x="0" y="0" width="200" height="120" rx="5" fill="#172554" stroke="#3b82f6" stroke-width="1.5"/>`);
        parts.push(`<rect x="14" y="28" width="60" height="64" rx="2" fill="#cbd5e1" stroke="#64748b"/>`);
        parts.push(`<text x="44" y="57" text-anchor="middle" font-size="7" font-weight="700" fill="#0f172a" font-family="monospace">ESP-12E</text>`);
        parts.push(`<text x="44" y="68" text-anchor="middle" font-size="6.5" fill="#334155" font-family="monospace">8266</text>`);
        parts.push(`<rect x="186" y="45" width="16" height="30" rx="2" fill="#94a3b8"/>`);
        parts.push(`<text x="122" y="56" text-anchor="middle" font-size="9.5" font-weight="800" fill="#60a5fa" font-family="sans-serif">NodeMCU</text>`);
        parts.push(`<text x="122" y="68" text-anchor="middle" font-size="6.5" fill="#bfdbfe" font-family="monospace">ESP8266 • 3.3V</text>`);
        for (const p of this.pins) {
          const isTop = p.y < 60;
          const ly = isTop ? 22 : 102;
          const short = p.id.replace(/_\d$/, '').replace(/GND\d/, 'GND');
          parts.push(`<text x="${p.x}" y="${ly}" font-size="5" fill="#dbeafe" font-family="monospace" text-anchor="${isTop ? 'end' : 'start'}" transform="rotate(-90 ${p.x} ${ly})">${short}</text>`);
        }
        parts.push(renderBoardLeds(comp, simState, { pwr: { x: 156, y: 46 }, led: { x: 156, y: 74 }, ledColor: '#38bdf8', ledLabel: 'D4' }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();

  // ==================== 8. RASPBERRY PI PICO ====================
  (function () {
    // 40-pin resmi RP2040 dizilimi (yatay: üst pin 40..21, alt pin 1..20)
    const botPins = [
      { id: 'GP0', name: 'GP0 (UART0 TX)', role: 'io', gpio: 0, pwm: true },
      { id: 'GP1', name: 'GP1 (UART0 RX)', role: 'io', gpio: 1, pwm: true },
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: 'GP2', name: 'GP2', role: 'io', gpio: 2, pwm: true },
      { id: 'GP3', name: 'GP3', role: 'io', gpio: 3, pwm: true },
      { id: 'GP4', name: 'GP4 (I2C0 SDA)', role: 'io', gpio: 4, pwm: true },
      { id: 'GP5', name: 'GP5 (I2C0 SCL)', role: 'io', gpio: 5, pwm: true },
      { id: 'GND2', name: 'GND', role: 'gnd' },
      { id: 'GP6', name: 'GP6', role: 'io', gpio: 6, pwm: true },
      { id: 'GP7', name: 'GP7', role: 'io', gpio: 7, pwm: true },
      { id: 'GP8', name: 'GP8', role: 'io', gpio: 8, pwm: true },
      { id: 'GP9', name: 'GP9', role: 'io', gpio: 9, pwm: true },
      { id: 'GND3', name: 'GND', role: 'gnd' },
      { id: 'GP10', name: 'GP10', role: 'io', gpio: 10, pwm: true },
      { id: 'GP11', name: 'GP11', role: 'io', gpio: 11, pwm: true },
      { id: 'GP12', name: 'GP12', role: 'io', gpio: 12, pwm: true },
      { id: 'GP13', name: 'GP13', role: 'io', gpio: 13, pwm: true },
      { id: 'GND4', name: 'GND', role: 'gnd' },
      { id: 'GP14', name: 'GP14', role: 'io', gpio: 14, pwm: true },
      { id: 'GP15', name: 'GP15', role: 'io', gpio: 15, pwm: true }
    ];
    const topPins = [
      { id: 'VBUS', name: 'VBUS (5V)', role: 'power_out', voltage: 5 },
      { id: 'VSYS', name: 'VSYS', role: 'power_in', voltage: 5 },
      { id: 'GND5', name: 'GND', role: 'gnd' },
      { id: '3V3_EN', name: '3V3_EN', role: 'reset' },
      { id: '3V3', name: '3V3(OUT)', role: 'power_out', voltage: 3.3 },
      { id: 'ADC_VREF', name: 'ADC_VREF', role: 'analog_ref' },
      { id: 'GP28', name: 'GP28 (ADC2)', role: 'io', gpio: 28, analog: true, pwm: true },
      { id: 'AGND', name: 'AGND', role: 'gnd' },
      { id: 'GP27', name: 'GP27 (ADC1)', role: 'io', gpio: 27, analog: true, pwm: true },
      { id: 'GP26', name: 'GP26 (ADC0)', role: 'io', gpio: 26, analog: true, pwm: true },
      { id: 'RUN', name: 'RUN', role: 'reset' },
      { id: 'GP22', name: 'GP22', role: 'io', gpio: 22, pwm: true },
      { id: 'GND6', name: 'GND', role: 'gnd' },
      { id: 'GP21', name: 'GP21', role: 'io', gpio: 21, pwm: true },
      { id: 'GP20', name: 'GP20', role: 'io', gpio: 20, pwm: true },
      { id: 'GP19', name: 'GP19', role: 'io', gpio: 19, pwm: true },
      { id: 'GP18', name: 'GP18', role: 'io', gpio: 18, pwm: true },
      { id: 'GND7', name: 'GND', role: 'gnd' },
      { id: 'GP17', name: 'GP17', role: 'io', gpio: 17, pwm: true },
      { id: 'GP16', name: 'GP16', role: 'io', gpio: 16, pwm: true }
    ];
    const pins = [];
    topPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 10, voltageRating: 3.3 })));
    botPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 90, voltageRating: 3.3 })));

    const gpioMap = {};
    const pwmPins = [];
    const aliasMap = { LED_BUILTIN: 25, A0: 26, A1: 27, A2: 28, SDA: 4, SCL: 5 };
    for (const p of pins) {
      if (p.gpio != null) {
        gpioMap[p.gpio] = p.id;
        aliasMap['GP' + p.gpio] = p.gpio;
        if (p.pwm) pwmPins.push(p.gpio);
      }
    }
    gpioMap[25] = 'GP25';
    aliasMap.GP25 = 25;

    registerBoard({
      type: 'rpi_pico',
      name: 'Raspberry Pi Pico',
      nameEn: 'Raspberry Pi Pico (RP2040)',
      tags: ['raspberry', 'pico', 'rp2040', 'arm', '3.3v', '12-bit'],
      description: 'RP2040 çift çekirdekli ARM Cortex-M0+ kartı. 3.3V mantık, 26 GPIO, 3x 12-bit ADC (GP26-28), dahili LED GP25.',
      width: 230,
      height: 100,
      pins,
      mcuSpec: {
        family: 'rp2040',
        arch: 'Raspberry Pi Pico (RP2040)',
        logicVoltage: 3.3,
        adcBits: 12,
        pwmPins,
        adcPins: { A0: 26, A1: 27, A2: 28, 26: 26, 27: 27, 28: 28 },
        gpioMap,
        aliasMap,
        inputOnlyPins: [],
        ledBuiltin: 25,
        i2c: { sda: 'GP4', scl: 'GP5' }
      },
      svg(comp, simState) {
        const parts = [];
        parts.push(`<rect x="0" y="0" width="230" height="100" rx="4" fill="#15803d" stroke="#166534" stroke-width="1.5"/>`);
        parts.push(`<rect x="-4" y="36" width="20" height="28" rx="2" fill="#cbd5e1" stroke="#64748b"/>`);
        parts.push(`<rect x="95" y="34" width="32" height="32" rx="2" fill="#1e293b" stroke="#475569"/>`);
        parts.push(`<text x="111" y="53" text-anchor="middle" font-size="6.5" fill="#94a3b8" font-family="monospace">RP2040</text>`);
        parts.push(`<text x="168" y="48" text-anchor="middle" font-size="9" font-weight="800" fill="#fff" font-family="sans-serif">Pi Pico</text>`);
        parts.push(`<text x="168" y="59" text-anchor="middle" font-size="6" fill="#dcfce7" font-family="monospace">3.3V • 12-bit ADC</text>`);
        for (const p of this.pins) {
          const isTop = p.y < 50;
          const ly = isTop ? 22 : 82;
          const short = p.id.replace(/GND\d/, 'GND').replace('ADC_VREF', 'VREF');
          parts.push(`<text x="${p.x}" y="${ly}" font-size="4.6" fill="#f0fdf4" font-family="monospace" text-anchor="${isTop ? 'end' : 'start'}" transform="rotate(-90 ${p.x} ${ly})">${short}</text>`);
        }
        parts.push(renderBoardLeds(comp, simState, { pwr: { x: 40, y: 40 }, led: { x: 40, y: 58 }, ledColor: '#22c55e', ledLabel: 'GP25' }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();

  // ==================== 9. STM32 BLUE PILL ====================
  (function () {
    const topPins = [
      { id: 'PB12', name: 'PB12', role: 'io', gpio: 28, pwm: false },
      { id: 'PB13', name: 'PB13', role: 'io', gpio: 29, pwm: false },
      { id: 'PB14', name: 'PB14', role: 'io', gpio: 30, pwm: false },
      { id: 'PB15', name: 'PB15', role: 'io', gpio: 31, pwm: false },
      { id: 'PA8', name: 'PA8 (PWM)', role: 'io', gpio: 8, pwm: true },
      { id: 'PA9', name: 'PA9 (TX1/PWM)', role: 'io', gpio: 9, pwm: true },
      { id: 'PA10', name: 'PA10 (RX1/PWM)', role: 'io', gpio: 10, pwm: true },
      { id: 'PA11', name: 'PA11', role: 'io', gpio: 11 },
      { id: 'PA12', name: 'PA12', role: 'io', gpio: 12 },
      { id: 'PA15', name: 'PA15', role: 'io', gpio: 15 },
      { id: 'PB3', name: 'PB3', role: 'io', gpio: 19 },
      { id: 'PB4', name: 'PB4', role: 'io', gpio: 20 },
      { id: 'PB5', name: 'PB5', role: 'io', gpio: 21 },
      { id: 'PB6', name: 'PB6 (I2C1 SCL)', role: 'io', gpio: 22, pwm: true },
      { id: 'PB7', name: 'PB7 (I2C1 SDA)', role: 'io', gpio: 23, pwm: true },
      { id: 'PB8', name: 'PB8 (PWM)', role: 'io', gpio: 24, pwm: true },
      { id: 'PB9', name: 'PB9 (PWM)', role: 'io', gpio: 25, pwm: true },
      { id: '5V', name: '5V', role: 'power_out', voltage: 5 },
      { id: 'GND1', name: 'GND', role: 'gnd' },
      { id: '3V3_1', name: '3.3V', role: 'power_out', voltage: 3.3 }
    ];
    const botPins = [
      { id: 'PB11', name: 'PB11', role: 'io', gpio: 27 },
      { id: 'PB10', name: 'PB10', role: 'io', gpio: 26 },
      { id: 'PB1', name: 'PB1 (ADC9/PWM)', role: 'io', gpio: 17, analog: true, pwm: true },
      { id: 'PB0', name: 'PB0 (ADC8/PWM)', role: 'io', gpio: 16, analog: true, pwm: true },
      { id: 'PA7', name: 'PA7 (ADC7/PWM)', role: 'io', gpio: 7, analog: true, pwm: true },
      { id: 'PA6', name: 'PA6 (ADC6/PWM)', role: 'io', gpio: 6, analog: true, pwm: true },
      { id: 'PA5', name: 'PA5 (ADC5)', role: 'io', gpio: 5, analog: true },
      { id: 'PA4', name: 'PA4 (ADC4)', role: 'io', gpio: 4, analog: true },
      { id: 'PA3', name: 'PA3 (ADC3/PWM)', role: 'io', gpio: 3, analog: true, pwm: true },
      { id: 'PA2', name: 'PA2 (ADC2/PWM)', role: 'io', gpio: 2, analog: true, pwm: true },
      { id: 'PA1', name: 'PA1 (ADC1/PWM)', role: 'io', gpio: 1, analog: true, pwm: true },
      { id: 'PA0', name: 'PA0 (ADC0/PWM)', role: 'io', gpio: 0, analog: true, pwm: true },
      { id: 'PC15', name: 'PC15', role: 'io', gpio: 34 },
      { id: 'PC14', name: 'PC14', role: 'io', gpio: 33 },
      { id: 'PC13', name: 'PC13 (LED)', role: 'io', gpio: 32 },
      { id: 'VBAT', name: 'VBAT', role: 'power_in', voltage: 3.3 },
      { id: 'GND2', name: 'GND', role: 'gnd' },
      { id: 'GND3', name: 'GND', role: 'gnd' },
      { id: '3V3_2', name: '3.3V', role: 'power_out', voltage: 3.3 },
      { id: 'NRST', name: 'NRST', role: 'reset' }
    ];
    const pins = [];
    topPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 10, voltageRating: 3.3 })));
    botPins.forEach((p, i) => pins.push(Object.assign({}, p, { x: 20 + i * 10, y: 90, voltageRating: 3.3 })));

    const gpioMap = {};
    const adcPins = {};
    const pwmPins = [];
    const aliasMap = { LED_BUILTIN: 32, SDA: 23, SCL: 22 };
    for (const p of pins) {
      if (p.gpio != null) {
        gpioMap[p.gpio] = p.id;
        aliasMap[p.id] = p.gpio;
        if (p.analog) adcPins[p.gpio] = p.gpio;
        if (p.pwm) pwmPins.push(p.gpio);
      }
    }

    registerBoard({
      type: 'stm32_bluepill',
      name: 'STM32 Blue Pill',
      nameEn: 'STM32F103C8T6 Blue Pill',
      tags: ['stm32', 'blue pill', 'stm32f103', 'arm', 'cortex-m3', '3.3v'],
      description: 'STM32F103C8T6 ARM Cortex-M3 geliştirme kartı. 3.3V mantık, 12-bit ADC (PA0-PA7, PB0-PB1), dahili LED PC13.',
      width: 230,
      height: 100,
      pins,
      mcuSpec: {
        family: 'stm32',
        arch: 'STM32 Blue Pill (STM32F103C8T6)',
        logicVoltage: 3.3,
        adcBits: 12,
        pwmPins,
        adcPins,
        gpioMap,
        aliasMap,
        inputOnlyPins: [],
        ledBuiltin: 32,
        i2c: { sda: 'PB7', scl: 'PB6' }
      },
      svg(comp, simState) {
        const parts = [];
        parts.push(`<rect x="0" y="0" width="230" height="100" rx="4" fill="#1d4ed8" stroke="#1e40af" stroke-width="1.5"/>`);
        parts.push(`<rect x="214" y="36" width="20" height="28" rx="2" fill="#cbd5e1" stroke="#64748b"/>`);
        parts.push(`<rect x="94" y="34" width="32" height="32" rx="2" fill="#1e293b" transform="rotate(45 110 50)"/>`);
        parts.push(`<text x="165" y="48" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fff" font-family="sans-serif">STM32F103</text>`);
        parts.push(`<text x="165" y="59" text-anchor="middle" font-size="6" fill="#dbeafe" font-family="monospace">Blue Pill • 3.3V</text>`);
        for (const p of this.pins) {
          const isTop = p.y < 50;
          const ly = isTop ? 22 : 82;
          const short = p.id.replace(/_\d$/, '').replace(/GND\d/, 'GND');
          parts.push(`<text x="${p.x}" y="${ly}" font-size="4.6" fill="#eff6ff" font-family="monospace" text-anchor="${isTop ? 'end' : 'start'}" transform="rotate(-90 ${p.x} ${ly})">${short}</text>`);
        }
        parts.push(renderBoardLeds(comp, simState, { pwr: { x: 46, y: 40 }, led: { x: 46, y: 58 }, ledColor: '#22c55e', ledLabel: 'PC13' }));
        parts.push(renderBoardHeaderPins(this, comp, simState));
        return parts.join('');
      }
    });
  })();
})(typeof window !== 'undefined' ? window : globalThis);
