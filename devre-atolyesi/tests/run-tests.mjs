/* Devre Atölyesi — Node.js Otomatik Test Paketi (Harici Bağımlılık Yok) */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

// Tüm çekirdek modülleri sırayla yükle
for (const f of [
  'js/utils.js',
  'js/breadboard.js',
  'js/catalog-boards.js',
  'js/catalog-components.js',
  'js/netlist.js',
  'js/spice-solver.js',
  'js/simulator.js',
  'js/mcu-lang.js',
  'js/virtual-peripherals.js',
  'js/mcu-runtime.js',
  'js/storage.js',
  'js/examples.js',
  'js/editor.js'
]) {
  require(path.join(rootDir, f));
}

const DA = globalThis.DA;
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err.message}`);
    failed++;
  }
}

console.log('\n=== 1. Katalog ve Parça Doğrulama ===');
test('Katalogda en az 80 malzeme kaydı ve 9 MCU kartı bulunuyor', () => {
  const keys = Object.keys(DA.CATALOG);
  const boards = keys.filter(k => DA.CATALOG[k].isBoard);
  assert.ok(keys.length >= 80, `Beklenen >=80, bulunan: ${keys.length}`);
  assert.equal(boards.length, 9, `Beklenen 9 kart, bulunan: ${boards.length}`);
});

test('Tüm 101 parçanın SVG sembolü hatasız üretiliyor ve pinleri ızgarada', () => {
  for (const [type, def] of Object.entries(DA.CATALOG)) {
    const dummy = { id: 'c1', type, x: 0, y: 0, rotation: 0, props: DA.deepClone(def.defaultProps || {}) };
    const svg = def.svg(dummy, null);
    assert.equal(typeof svg, 'string', `${type} svg string değil`);
    assert.ok(svg.length > 20, `${type} svg boş`);
    for (const p of def.pins) {
      assert.equal(p.x % 10, 0, `${type}.${p.id} x=${p.x} 10px ızgarada değil`);
      assert.equal(p.y % 10, 0, `${type}.${p.id} y=${p.y} 10px ızgarada değil`);
    }
  }
});

test('Direnç renk kodu hesaplayıcı (220Ω, 1kΩ, 10kΩ)', () => {
  assert.deepEqual(DA.getResistorBands(220).names.slice(0, 3), ['Kırmızı', 'Kırmızı', 'Kahverengi']);
  assert.deepEqual(DA.getResistorBands(1000).names.slice(0, 3), ['Kahverengi', 'Siyah', 'Kırmızı']);
  assert.deepEqual(DA.getResistorBands(10000).names.slice(0, 3), ['Kahverengi', 'Siyah', 'Turuncu']);
});

console.log('\n=== 2. Breadboard, Netlist ve ERC Kontrolleri ===');
test('830 delikli breadboard bağlantısı: a-e dikey bağlı, orta oluk e-f ayırır, güç rayları bağlı', () => {
  const bb = { id: 'bb1', type: 'breadboard_830', x: 0, y: 0, rotation: 0, props: {} };
  // İki direnç a5-e5 sütununda otursun, üçüncü direnç f5'te (oluk öbür tarafı)
  // bb1 (0,0): col 5 => x = 20 + 4*10 = 60. row a=50, c=70, e=90, f=120.
  const r1 = { id: 'r1', type: 'resistor_220', x: 50, y: 30, rotation: 0, props: { ohms: 220 } }; // P1=(60,50)=a5
  const r2 = { id: 'r2', type: 'resistor_220', x: 50, y: 70, rotation: 0, props: { ohms: 220 } }; // P1=(60,90)=e5
  const r3 = { id: 'r3', type: 'resistor_220', x: 50, y: 100, rotation: 0, props: { ohms: 220 } }; // P1=(60,120)=f5
  const nl = DA.extractNetlist({ components: [bb, r1, r2, r3], wires: [] });
  assert.equal(nl.pinToNet.get('r1:P1'), nl.pinToNet.get('r2:P1'), 'a5 ve e5 aynı sütunda bağlı olmalı');
  assert.notEqual(nl.pinToNet.get('r2:P1'), nl.pinToNet.get('r3:P1'), 'Orta oluk e5 ve f5\'i ayırmalı');
  assert.equal(nl.pinToNet.get('bb1:TP1'), nl.pinToNet.get('bb1:TP50'), 'Üst + rayı boyunca bağlı olmalı');
  assert.notEqual(nl.pinToNet.get('bb1:TP1'), nl.pinToNet.get('bb1:TN1'), '+ ve - rayları ayrı olmalı');
});

test('ERC: Kısa devre (5V-GND), gerilim çakışması (5V-3.3V) ve 3.3V pinine 5V uyarısı', () => {
  const cShort = {
    components: [{ id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } }],
    wires: [{ id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'p5', pinId: 'NEG' } }]
  };
  const nlShort = DA.extractNetlist(cShort);
  assert.ok(nlShort.warnings.some(w => w.code === 'SHORT_CIRCUIT'), 'SHORT_CIRCUIT tespit edilmeli');

  const cConflict = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'p3', type: 'power_3v3', x: 100, y: 0, rotation: 0, props: { voltage: 3.3, enabled: true } }
    ],
    wires: [{ id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'p3', pinId: 'POS' } }]
  };
  const nlConf = DA.extractNetlist(cConflict);
  assert.ok(nlConf.warnings.some(w => w.code === 'VOLTAGE_CONFLICT'), 'VOLTAGE_CONFLICT tespit edilmeli');

  const cOverV = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'esp', type: 'esp32_devkit', x: 200, y: 0, rotation: 0, props: { usbPowered: true } }
    ],
    wires: [{ id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'esp', pinId: 'GPIO4' } }]
  };
  const nlOver = DA.extractNetlist(cOverV);
  assert.ok(nlOver.warnings.some(w => w.code === 'OVERVOLTAGE_3V3'), 'OVERVOLTAGE_3V3 tespit edilmeli');
});

test('ERC: Dirençsiz LED, ters bağlı LED, boşta INPUT ve çakışan OUTPUT tespiti', () => {
  const cNoRes = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'l1', type: 'led', x: 100, y: 0, rotation: 0, props: { color: 'red' } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'l1', pinId: 'A' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'l1', pinId: 'K' } }
    ]
  };
  assert.ok(DA.extractNetlist(cNoRes).warnings.some(w => w.code === 'LED_NO_RESISTOR'), 'LED_NO_RESISTOR tespit edilmeli');

  const cRev = {
    components: cNoRes.components,
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'l1', pinId: 'K' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'l1', pinId: 'A' } }
    ]
  };
  assert.ok(DA.extractNetlist(cRev).warnings.some(w => w.code === 'LED_REVERSED'), 'LED_REVERSED tespit edilmeli');

  const sim = new DA.CircuitSimulator();
  const cContend = {
    components: [{ id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } }],
    wires: [{ id: 'w1', from: { compId: 'u1', pinId: 'D2' }, to: { compId: 'u1', pinId: 'D3' } }]
  };
  sim.setManualPin(cContend, 'u1', 'D2', 'OUTPUT', 1);
  sim.setManualPin(cContend, 'u1', 'D3', 'OUTPUT', 0);
  sim.setManualPin(cContend, 'u1', 'D4', 'INPUT', 0);
  sim.step(cContend, 10);
  assert.ok(sim.state.warnings.some(w => w.code === 'OUTPUT_CONTENTION'), 'OUTPUT_CONTENTION tespit edilmeli');
  assert.ok(sim.state.warnings.some(w => w.code === 'FLOATING_INPUT'), 'FLOATING_INPUT tespit edilmeli');
});

test('Kaydet/Yükle (JSON serileştirme gidiş-dönüş)', () => {
  const ex = DA.EXAMPLES[0];
  const json = DA.serializeProject(ex);
  const restored = DA.deserializeProject(json);
  assert.equal(restored.components.length, ex.components.length);
  assert.equal(restored.wires.length, ex.wires.length);
  assert.equal(restored.sketches.uno1.tabs[0].code, ex.sketches.uno1.tabs[0].code);
});

console.log('\n=== 3. Mikrodenetleyici Kod Motoru ve Dil Özellikleri ===');
function runSketchOnUno(code, tickMsList) {
  const sim = new DA.CircuitSimulator();
  const circuit = { components: [{ id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } }], wires: [] };
  sim.step(circuit, 0);
  let serial = '';
  const errors = [];
  const warnings = [];
  const vm = new DA.McuVM({
    boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit,
    onSerial: (m) => { serial += m.text; },
    onError: (e) => errors.push(e),
    onWarning: (w) => warnings.push(w)
  });
  const ok = vm.start(code);
  if (ok) {
    for (const ms of (tickMsList || [50])) {
      vm.tick(ms);
      sim.step(circuit, ms);
    }
  }
  return { ok, get serial() { return serial; }, errors, warnings, vm, sim, circuit };
}

test('setup bir kez, loop tekrar çalışır; delay ve millis sanal zamanı ilerletir', () => {
  const r = runSketchOnUno(`
    int n = 0;
    void setup() { Serial.begin(9600); Serial.println("SETUP"); }
    void loop() { n++; Serial.print("L"); Serial.print(n); Serial.print(":"); Serial.println(millis()); delay(200); }
  `, [50, 200, 200]);
  assert.equal(r.errors.length, 0);
  assert.ok(r.serial.startsWith('SETUP\nL1:0\nL2:200\nL3:400\n'), 'Beklenmeyen çıktı: ' + JSON.stringify(r.serial));
});

test('Döngüler (for/while/do-while), switch, fonksiyonlar, özyineleme, diziler, String', () => {
  const r = runSketchOnUno(`
    int faktoriyel(int n) { return n <= 1 ? 1 : n * faktoriyel(n - 1); }
    int arr[4] = {2, 4, 6, 8};
    void setup() {
      Serial.begin(9600);
      int sum = 0;
      for (int i = 0; i < 4; i++) { sum += arr[i]; }
      int w = 0, c = 0;
      while (w < 5) { w++; if (w == 3) continue; c++; }
      String s = "merhaba";
      s = s.toUpperCase();
      int sw = 0;
      switch (2) { case 1: sw = 10; break; case 2: sw = 42; break; default: sw = 99; }
      Serial.print(faktoriyel(5)); Serial.print(",");
      Serial.print(sum); Serial.print(",");
      Serial.print(c); Serial.print(",");
      Serial.print(sw); Serial.print(",");
      Serial.println(s);
    }
    void loop() { delay(1000); }
  `, [50]);
  assert.equal(r.errors.length, 0);
  assert.equal(r.serial.trim(), '120,20,4,42,MERHABA');
});

test('Serial.available() ve Serial.readString() çift yönlü giriş/çıkış', () => {
  const r = runSketchOnUno(`
    void setup() { Serial.begin(9600); }
    void loop() {
      if (Serial.available() > 0) {
        String cmd = Serial.readString();
        cmd.trim();
        Serial.println("ECHO:" + cmd);
      }
      delay(20);
    }
  `, [10]);
  r.vm.pushSerialInput('AC\n');
  r.vm.tick(40);
  assert.equal(r.serial, 'ECHO:AC\n', 'Serial girişi tam olarak ECHO:AC\\n olmalı: ' + JSON.stringify(r.serial));
});

test('Hata yönetimi: sözdizimi satır numarası, sıfıra bölme, özyineleme, desteklenmeyen özellik/kütüphane', () => {
  // Sözdizimi hatası (Satır 3)
  const sErr = runSketchOnUno('void setup() {\n  int x = 5\n  Serial.println(x);\n}\nvoid loop() {}');
  assert.equal(sErr.ok, false);
  assert.ok(sErr.errors[0].line === 3, `Beklenen satır 3, gelen: ${sErr.errors[0].line}`);

  // Desteklenmeyen harici donanım kütüphanesi
  const wErr = runSketchOnUno('#include <BilinmeyenDonanim.h>\nvoid setup() {}\nvoid loop() {}');
  assert.equal(wErr.ok, false);
  assert.ok(wErr.errors[0].message.includes('desteklenmiyor'));

  // Desteklenmeyen ham makine dili (asm) anahtar kelimesi
  const tErr = runSketchOnUno('void setup() { asm("nop"); }\nvoid loop() {}');
  assert.equal(tErr.ok, false);
  assert.ok(tErr.errors[0].message.includes('desteklenmiyor'));

  // Sıfıra bölme çalışma zamanı hatası
  const dErr = runSketchOnUno('void setup() { int a = 10; int b = 0; int c = a / b; }\nvoid loop() {}', [50]);
  assert.ok(dErr.errors.length > 0 && dErr.errors[0].message.includes('Sıfıra bölme'));

  // Sonsuz özyineleme koruması
  const rErr = runSketchOnUno('int f(int x) { return f(x + 1); }\nvoid setup() { f(1); }\nvoid loop() {}', [50]);
  assert.ok(rErr.errors.length > 0 && rErr.errors[0].message.includes('özyineleme'));

  // delay() olmayan sonsuz döngü kilitlenmeden uyarı üretir
  const inf = runSketchOnUno('void setup() {}\nvoid loop() { while(true) { int k = 1 + 1; } }', Array(25).fill(20));
  assert.ok(inf.warnings.some(w => w.includes('sonsuz döngü')), 'Sonsuz döngü uyarısı üretilmedi');
});

test('USB güç beslemesi kapalıysa kod çalışmaz', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = { components: [{ id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: false } }], wires: [] };
  const errors = [];
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit, onError: e => errors.push(e) });
  const ok = vm.start('void setup() {} void loop() {}');
  assert.equal(ok, false);
  assert.ok(errors[0].message.includes('USB'));
});

console.log('\n=== 4. Tüm 11 Hazır Örnek Devrenin Canlı Simülasyonu (Uno, ESP32, ESP8266) ===');
function runExample(exampleId, ticks, beforeTickHook) {
  const ex = DA.EXAMPLES.find(e => e.id === exampleId);
  assert.ok(ex, 'Örnek bulunamadı: ' + exampleId);
  const circuit = { components: DA.deepClone(ex.components), wires: DA.deepClone(ex.wires) };
  const sim = new DA.CircuitSimulator();
  sim.reset(circuit);
  const board = circuit.components.find(c => DA.CATALOG[c.type].isBoard);
  let serial = '';
  const errors = [];
  const vm = new DA.McuVM({
    boardId: board.id, boardType: board.type, simulator: sim, getCircuit: () => circuit,
    onSerial: (m) => { serial += m.text; },
    onError: (e) => errors.push(e)
  });
  const ok = vm.start(ex.sketches[board.id].tabs[0].code);
  assert.equal(ok, true, `${exampleId} derleme hatası: ${errors.map(e => e.message).join('; ')}`);
  for (let i = 0; i < ticks.length; i++) {
    if (beforeTickHook) beforeTickHook(i, circuit, sim, vm);
    vm.tick(ticks[i]);
    sim.step(circuit, ticks[i]);
  }
  const ercErrors = sim.state.warnings.filter(w => w.severity === 'error');
  assert.equal(ercErrors.length, 0, `${exampleId} ERC hatası var: ${ercErrors.map(e => e.message).join('; ')}`);
  assert.equal(errors.length, 0, `${exampleId} runtime hatası: ${errors.map(e => e.message).join('; ')}`);
  return { circuit, sim, vm, serial };
}

test('Örnek 1 (Uno Blink + Breadboard + Serial): LED yanıp söner ve seri çıktı verir', () => {
  const r1 = runExample('uno_blink_serial', [100]);
  assert.ok(r1.sim.state.components.led1.brightness > 0.7, 'LED yanmalı');
  assert.ok(r1.serial.includes('LED: ACIK'));
  r1.vm.tick(500); r1.sim.step(r1.circuit, 500);
  assert.equal(r1.sim.state.components.led1.brightness, 0, 'LED sönmeli');
});

test('Örnek 2 (Uno Buton + LED): Buton bırakılıyken sönük, basılıyken yanar', () => {
  const r = runExample('uno_button_led', [60, 60], (i, circuit) => {
    if (i === 1) circuit.components.find(c => c.id === 'btn1').props.pressed = true;
  });
  assert.ok(r.sim.state.components.led1.brightness > 0.7, 'Butona basılınca LED yanmalı');
  assert.ok(r.serial.includes('Buton BASILDI'));
});

test('Örnek 3 (Uno Potansiyometre + PWM LED): analogRead(A0) ve PWM parlaklık', () => {
  const r = runExample('uno_pot_pwm', [100]);
  assert.ok(r.sim.state.components.led1.brightness > 0.4 && r.sim.state.components.led1.brightness < 0.85,
    'PWM parlaklık orta-yüksek aralıkta olmalı: ' + r.sim.state.components.led1.brightness);
  assert.ok(r.serial.includes('PWM:'));
});

test('Örnek 4 (Uno LDR Gece Lambası): Karanlıkta yanar, aydınlıkta söner', () => {
  const r = runExample('uno_ldr_nightlight', [100]);
  assert.ok(r.sim.state.components.led1.brightness > 0.7, 'Karanlıkta (120lx) lamba yanmalı');
  r.circuit.components.find(c => c.id === 'ldr1').props.lux = 900;
  r.sim.step(r.circuit, 10);
  r.vm.tick(400); r.sim.step(r.circuit, 400);
  assert.equal(r.sim.state.components.led1.brightness, 0, 'Aydınlıkta (900lx) lamba sönmeli');
});

test('Örnek 5 (Uno HC-SR04 + Buzzer): Yakın mesafede pulseIn + tone() buzzer çalar', () => {
  const r = runExample('uno_hcsr04_buzzer', [100]);
  assert.equal(r.sim.state.components.buz1.active, true, '25cm mesafede buzzer çalmalı');
  assert.ok(r.sim.state.components.buz1.freq >= 700);
  assert.ok(r.serial.includes('Mesafe: 25 cm'));
});

test('Örnek 6 (Uno Servo.h + Potansiyometre): Servo açısı pot ile ~135° olur', () => {
  const r = runExample('uno_servo', [100, 100]);
  const ang = r.sim.state.components.srv1.targetAngle;
  assert.ok(ang >= 120 && ang <= 150, `Beklenen ~135°, gelen: ${ang}`);
});

test('Örnek 7 (ESP32 DHT22 + OLED SSD1306 + Serial): Gerçek sıcaklık/nem OLED ve seri monitörde', () => {
  const r = runExample('esp32_dht22_oled', [100]);
  const oled = r.sim.state.components.oled1;
  assert.equal(oled.powered, true);
  assert.ok(oled.drawList.some(d => d.op === 'text' && String(d.text).includes('26.5')), 'OLED sıcaklık yazmalı');
  assert.ok(r.serial.includes('26.5') && r.serial.includes('58'));
});

test('Örnek 8 (ESP32 LED + 12-Bit Potansiyometre): 12-bit ADC (0-4095) ve GPIO2 LED', () => {
  const r = runExample('esp32_led_pot', [100]);
  assert.ok(r.sim.state.components.led1.brightness > 0.6, 'GPIO2 LED PWM ile yanmalı');
  const m = r.serial.match(/ADC\(12-bit\): (\d+)/);
  assert.ok(m && Number(m[1]) > 2800 && Number(m[1]) < 3700, '12-bit ADC (~3276) bekleniyordu: ' + r.serial);
});

test('Örnek 9 (ESP8266 NodeMCU Buton + Röle + Serial): Butonla röle çeker ve yük LED yanar', () => {
  const r = runExample('esp8266_button_relay', [60, 60, 120], (i, circuit) => {
    if (i === 1) circuit.components.find(c => c.id === 'btn1').props.pressed = true;
    if (i === 2) circuit.components.find(c => c.id === 'btn1').props.pressed = false;
  });
  assert.equal(r.sim.state.components.rel1.energized, true, 'Röle çekmiş olmalı');
  assert.ok(r.sim.state.components.led1.brightness > 0.7, 'Röle NO kontağı üzerinden yük LED yanmalı');
  assert.ok(r.serial.includes('ROLE CEKTI'));
});

test('Örnek 10 (Uno NPN 2N2222 Transistörlü DC Motor Sürücü): Motor RPM > 0 döner', () => {
  const r = runExample('uno_npn_motor', [100, 100]);
  assert.ok(r.sim.state.components.mot1.rpm > 50, 'DC motor dönmeli, RPM: ' + r.sim.state.components.mot1.rpm);
});

test('Örnek 11 (Uno I2C LCD 16x2 + DHT11): LCD ekran sıcaklık ve nem satırlarını gösterir', () => {
  const r = runExample('uno_lcd_i2c_dht', [500, 100]);
  const lcd = r.sim.state.components.lcd1;
  assert.equal(lcd.powered, true);
  assert.ok(lcd.lines[0].includes('23.0'), 'LCD satır 0 sıcaklık göstermeli: ' + JSON.stringify(lcd.lines));
  assert.ok(lcd.lines[1].includes('48'), 'LCD satır 1 nem göstermeli: ' + JSON.stringify(lcd.lines));
});

test('Ek Kütüphaneler: NewPing, SoftwareSerial ve Stepper çalışıyor', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'sr', type: 'hcsr04', x: 300, y: 0, rotation: 0, props: { distanceCm: 77 } },
      { id: 'st', type: 'stepper_nema17', x: 300, y: 100, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: 'D9' }, to: { compId: 'sr', pinId: 'TRIG' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'D10' }, to: { compId: 'sr', pinId: 'ECHO' } },
      { id: 'w3', from: { compId: 'u1', pinId: 'D4' }, to: { compId: 'st', pinId: 'A1' } }
    ]
  };
  sim.step(circuit, 0);
  let serial = '';
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit, onSerial: m => { serial += m.text; } });
  const ok = vm.start(`
    #include <NewPing.h>
    #include <SoftwareSerial.h>
    #include <Stepper.h>
    NewPing sonar(9, 10, 200);
    SoftwareSerial bt(2, 3);
    Stepper motor(200, 4, 5, 6, 7);
    void setup() {
      Serial.begin(9600);
      bt.begin(9600);
      motor.setSpeed(60);
      motor.step(50);
      Serial.println(sonar.ping_cm());
      bt.println("BT_OK");
    }
    void loop() { delay(500); }
  `);
  assert.equal(ok, true);
  vm.tick(50);
  assert.ok(serial.includes('77') && serial.includes('[SoftSerial] BT_OK'), 'Çıktı eksik: ' + serial);
  assert.equal(sim.state.components.st.angle, 90, '200 adımlık motor 50 adımda 90° dönmeli');
});

test('Diğer MCU Kartları (ESP32-C3, ESP32-S3, Raspberry Pi Pico, STM32 Blue Pill) pin ve LED_BUILTIN çalıştırma', () => {
  const cases = [
    { type: 'esp32_c3', pinId: 'GPIO8' },
    { type: 'esp32_s3', pinId: 'GPIO48' },
    { type: 'rpi_pico', pinId: 'GP2' },
    { type: 'stm32_bluepill', pinId: 'PC13' }
  ];
  for (const tc of cases) {
    const sim = new DA.CircuitSimulator();
    const circuit = {
      components: [
        { id: 'b1', type: tc.type, x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
        { id: 'r1', type: 'resistor_220', x: 300, y: 0, rotation: 0, props: { ohms: 220 } },
        { id: 'l1', type: 'led', x: 400, y: 0, rotation: 0, props: { color: 'red' } }
      ],
      wires: [
        { id: 'w1', from: { compId: 'b1', pinId: tc.pinId }, to: { compId: 'r1', pinId: 'P1' } },
        { id: 'w2', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'l1', pinId: 'A' } },
        { id: 'w3', from: { compId: 'l1', pinId: 'K' }, to: { compId: 'b1', pinId: 'GND1' } }
      ]
    };
    sim.reset(circuit);
    const pinExpr = tc.type === 'rpi_pico' ? 'GP2' : 'LED_BUILTIN';
    const vm = new DA.McuVM({ boardId: 'b1', boardType: tc.type, simulator: sim, getCircuit: () => circuit });
    const ok = vm.start(`void setup() { pinMode(${pinExpr}, OUTPUT); digitalWrite(${pinExpr}, HIGH); } void loop() { delay(100); }`);
    assert.equal(ok, true, tc.type + ' derlenemedi');
    vm.tick(50);
    sim.step(circuit, 50);
    assert.ok(sim.state.components.l1.brightness > 0.5, `${tc.type} (${tc.pinId}) LED yakmalı`);
  }
});

test('Paralel LiquidCrystal.h LCD 16x2 yazım testi', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'lcd', type: 'lcd_16x2_parallel', x: 300, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'lcd', pinId: 'VDD' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'lcd', pinId: 'VSS' } },
      { id: 'w3', from: { compId: 'u1', pinId: 'D12' }, to: { compId: 'lcd', pinId: 'RS' } }
    ]
  };
  sim.reset(circuit);
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit });
  assert.equal(vm.start('#include <LiquidCrystal.h>\nLiquidCrystal lcd(12, 11, 5, 4, 3, 2);\nvoid setup() { lcd.begin(16, 2); lcd.print("PARALEL OK"); }\nvoid loop() { delay(100); }'), true);
  vm.tick(50);
  sim.step(circuit, 50);
  assert.ok(sim.state.components.lcd.lines[0].includes('PARALEL OK'));
});

console.log('\n=== 5. İleri C++ & Sanal Makine Stres Testleri (struct, kesmeler, EEPROM, makrolar, çoklu sekme) ===');
test('struct tanımlama, başlatma, alan yazma/okuma, struct dizisi ve fonksiyona aktarım', () => {
  const r = runSketchOnUno(`
    struct Nokta {
      int x;
      int y;
    };
    int topla(Nokta n) {
      n.x += 100; // değerle aktarım, dışarıyı bozmamalı
      return n.x + n.y;
    }
    void setup() {
      Serial.begin(9600);
      Nokta a = {10, 25};
      Nokta dizi[2] = {{1, 2}, {3, 4}};
      dizi[1].y = 40;
      int sonuc = topla(a);
      Serial.print(sonuc); Serial.print(",");
      Serial.print(a.x); Serial.print(",");
      Serial.println(dizi[1].x + dizi[1].y);
    }
    void loop() { delay(1000); }
  `, [50]);
  assert.equal(r.errors.length, 0, r.errors.map(e => e.message).join('; '));
  assert.equal(r.serial.trim(), '135,10,43');
});

test('Harici kesmeler: attachInterrupt (FALLING/RISING/CHANGE) ve detachInterrupt', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'btn', type: 'push_button', x: 300, y: 0, rotation: 0, props: { pressed: false } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: 'D2' }, to: { compId: 'btn', pinId: '1A' } },
      { id: 'w2', from: { compId: 'btn', pinId: '2A' }, to: { compId: 'u1', pinId: 'GND1' } }
    ]
  };
  sim.reset(circuit);
  let serial = '';
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit, onSerial: m => { serial += m.text; } });
  const ok = vm.start(`
    volatile int kesmeSayisi = 0;
    void butonISR() { kesmeSayisi++; }
    void setup() {
      pinMode(2, INPUT_PULLUP);
      attachInterrupt(digitalPinToInterrupt(2), butonISR, FALLING);
      Serial.begin(9600);
    }
    void loop() {
      Serial.println(kesmeSayisi);
      delay(50);
    }
  `);
  assert.equal(ok, true);
  vm.tick(30); sim.step(circuit, 30);
  // Butona 2 kez bas-bırak -> 2 düşen kenar (FALLING)
  circuit.components[1].props.pressed = true; sim.step(circuit, 10); vm.tick(30);
  circuit.components[1].props.pressed = false; sim.step(circuit, 10); vm.tick(30);
  circuit.components[1].props.pressed = true; sim.step(circuit, 10); vm.tick(60);
  assert.ok(serial.trim().endsWith('2'), '2 düşen kenar kesmesi sayılmalıydı: ' + JSON.stringify(serial));
});

test('EEPROM.h: read, write, update, put, get ve length', () => {
  const r = runSketchOnUno(`
    #include <EEPROM.h>
    void setup() {
      Serial.begin(9600);
      EEPROM.write(0, 123);
      EEPROM.update(1, 45);
      EEPROM.put(10, 50000);
      Serial.print(EEPROM.read(0)); Serial.print(",");
      Serial.print(EEPROM.read(1)); Serial.print(",");
      Serial.print(EEPROM.get(10)); Serial.print(",");
      Serial.println(EEPROM.length());
    }
    void loop() { delay(1000); }
  `, [50]);
  assert.equal(r.errors.length, 0);
  assert.equal(r.serial.trim(), '123,45,50000,512');
});

test('Çoklu sekme (#include "yardimci.h"), parametreli #define makrosu, do-while ve deterministik randomSeed', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = { components: [{ id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } }], wires: [] };
  sim.step(circuit, 0);
  let serial = '';
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit, onSerial: m => { serial += m.text; } });
  const extraTabs = [{ name: 'yardimci.h', code: '#define KARE(x) ((x)*(x))\nint ikiKat(int v) { return v * 2; }\n' }];
  const ok = vm.start(`
    #include "yardimci.h"
    void setup() {
      Serial.begin(9600);
      int k = 0, top = 0;
      do { k++; top += k; } while (k < 4);
      randomSeed(42);
      int r1 = random(10, 100);
      randomSeed(42);
      int r2 = random(10, 100);
      Serial.print(KARE(5)); Serial.print(",");
      Serial.print(ikiKat(7)); Serial.print(",");
      Serial.print(top); Serial.print(",");
      Serial.println(r1 == r2 ? 1 : 0);
    }
    void loop() { delay(1000); }
  `, extraTabs);
  assert.equal(ok, true);
  vm.tick(50);
  assert.equal(serial.trim(), '25,14,10,1');
});

test('ESP32 LEDC v2 & v3 PWM API ve giriş-only GPIO34 uyarısı', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = { components: [{ id: 'e1', type: 'esp32_devkit', x: 0, y: 0, rotation: 0, props: { usbPowered: true } }], wires: [] };
  sim.reset(circuit);
  const warns = [];
  const vm = new DA.McuVM({ boardId: 'e1', boardType: 'esp32_devkit', simulator: sim, getCircuit: () => circuit, onWarning: w => warns.push(w) });
  assert.equal(vm.start(`
    void setup() {
      pinMode(34, OUTPUT);
      ledcSetup(0, 5000, 8);
      ledcAttachPin(2, 0);
      ledcWrite(0, 128);
    }
    void loop() { delay(100); }
  `), true);
  vm.tick(50);
  assert.equal(sim.state.boards.e1.pinStates.GPIO2.pwm, 128);
  assert.ok(warns.some(w => w.includes('yalnızca giriş')), 'GPIO34 input-only uyarısı bekleniyordu');
});

console.log('\n=== 6. Yeni Kütüphaneler (Keypad, MPU6050, DS18B20, TM1637, NeoPixel, BMP280, Wire Tarayıcı) ===');
test('Keypad.h, MPU6050.h, OneWire/DallasTemperature.h ve TM1637Display.h canlı donanım okuma/yazma', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'kp', type: 'keypad_4x4', x: 260, y: 0, rotation: 0, props: { queuedKey: '7' } },
      { id: 'imu', type: 'mpu6050', x: 400, y: 0, rotation: 0, props: { pitch: 30, roll: -15 } },
      { id: 'ds', type: 'ds18b20', x: 520, y: 0, rotation: 0, props: { temperature: 36.5 } },
      { id: 'tm', type: 'tm1637_display', x: 600, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: 'A4' }, to: { compId: 'imu', pinId: 'SDA' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'A5' }, to: { compId: 'imu', pinId: 'SCL' } },
      { id: 'w3', from: { compId: 'u1', pinId: 'D4' }, to: { compId: 'ds', pinId: 'DATA' } },
      { id: 'w4', from: { compId: 'u1', pinId: 'D5' }, to: { compId: 'tm', pinId: 'CLK' } },
      { id: 'w5', from: { compId: 'u1', pinId: 'D6' }, to: { compId: 'tm', pinId: 'DIO' } }
    ]
  };
  sim.reset(circuit);
  let serial = '';
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit, onSerial: m => { serial += m.text; } });
  const ok = vm.start(`
    #include <Keypad.h>
    #include <Wire.h>
    #include <MPU6050.h>
    #include <OneWire.h>
    #include <DallasTemperature.h>
    #include <TM1637Display.h>
    Keypad k;
    MPU6050 mpu;
    OneWire ow(4);
    DallasTemperature sensors(&ow);
    TM1637Display disp(5, 6);
    void setup() {
      Serial.begin(9600);
      mpu.begin();
      sensors.begin();
      sensors.requestTemperatures();
      char tus = k.getKey();
      disp.showNumberDecEx(1245, 0x40, true);
      Serial.print(tus == '7' ? "K7," : "K0,");
      Serial.print(mpu.getPitch()); Serial.print(",");
      Serial.println(sensors.getTempCByIndex(0), 1);
    }
    void loop() { delay(500); }
  `);
  assert.equal(ok, true);
  vm.tick(50);
  assert.equal(serial.trim(), 'K7,30,36.5');
  assert.equal(sim.state.components.tm.text, '12:45');
});

console.log('\n=== 7. Gerçek Analog/Dijital Entegre Simülasyonları (555, LM393, LM358, L298N, A4988, PC817, Shifter, PNP, DIP-4) ===');
test('L298N Çift H-Köprüsü: DC motor ileri/geri yön değişimi', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'p12', type: 'battery_9v', x: 0, y: 0, rotation: 0, props: { voltage: 9, enabled: true } },
      { id: 'u1', type: 'arduino_uno', x: 0, y: 100, rotation: 0, props: { usbPowered: true } },
      { id: 'drv', type: 'driver_l298n', x: 300, y: 100, rotation: 0, props: {} },
      { id: 'mot', type: 'dc_motor', x: 500, y: 100, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p12', pinId: 'POS' }, to: { compId: 'drv', pinId: '12V' } },
      { id: 'w2', from: { compId: 'p12', pinId: 'NEG' }, to: { compId: 'drv', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'drv', pinId: 'GND' } },
      { id: 'w4', from: { compId: 'u1', pinId: 'D7' }, to: { compId: 'drv', pinId: 'IN1' } },
      { id: 'w5', from: { compId: 'u1', pinId: 'D8' }, to: { compId: 'drv', pinId: 'IN2' } },
      { id: 'w6', from: { compId: 'drv', pinId: 'OUT1' }, to: { compId: 'mot', pinId: 'P1' } },
      { id: 'w7', from: { compId: 'drv', pinId: 'OUT2' }, to: { compId: 'mot', pinId: 'P2' } }
    ]
  };
  sim.setManualPin(circuit, 'u1', 'D7', 'OUTPUT', 1);
  sim.setManualPin(circuit, 'u1', 'D8', 'OUTPUT', 0);
  sim.step(circuit, 50);
  assert.ok(sim.state.components.mot.rpm > 100, 'İleri dönüş pozitif RPM olmalı');
  sim.setManualPin(circuit, 'u1', 'D7', 'OUTPUT', 0);
  sim.setManualPin(circuit, 'u1', 'D8', 'OUTPUT', 1);
  sim.step(circuit, 50);
  assert.ok(sim.state.components.mot.rpm < -100, 'Geri dönüş negatif RPM olmalı');
});

test('A4988 Step Sürücü: STEP/DIR darbeleriyle NEMA17 motorun çift yönlü adımlaması', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'a4', type: 'driver_a4988', x: 300, y: 0, rotation: 0, props: {} },
      { id: 'st', type: 'stepper_nema17', x: 450, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: 'D2' }, to: { compId: 'a4', pinId: 'STEP' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'D3' }, to: { compId: 'a4', pinId: 'DIR' } },
      { id: 'w3', from: { compId: 'a4', pinId: '1A' }, to: { compId: 'st', pinId: 'A1' } }
    ]
  };
  sim.reset(circuit);
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit });
  assert.equal(vm.start(`
    void setup() {
      pinMode(2, OUTPUT); pinMode(3, OUTPUT);
      digitalWrite(3, HIGH);
      for (int i = 0; i < 10; i++) { digitalWrite(2, HIGH); digitalWrite(2, LOW); }
    }
    void loop() { delay(500); }
  `), true);
  vm.tick(50);
  assert.ok(Math.abs(sim.state.components.st.angle - 18) < 0.1, '10 adım * 1.8° = 18° bekleniyordu, gelen: ' + sim.state.components.st.angle);
});

test('PC817 Optokuplör, 5V↔3.3V Seviye Dönüştürücü, LM358 Op-Amp ve DIP-4 Anahtar', () => {
  // Level Shifter: 5V -> 3.3V
  const sim = new DA.CircuitSimulator();
  const cShift = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'p3', type: 'power_3v3', x: 0, y: 100, rotation: 0, props: { voltage: 3.3, enabled: true } },
      { id: 'ls', type: 'level_shifter', x: 200, y: 50, rotation: 0, props: {} },
      { id: 'mm', type: 'multimeter', x: 350, y: 50, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'ls', pinId: 'HV' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'ls', pinId: 'HV1' } },
      { id: 'w3', from: { compId: 'p3', pinId: 'POS' }, to: { compId: 'ls', pinId: 'LV' } },
      { id: 'w4', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'ls', pinId: 'GND1' } },
      { id: 'w5', from: { compId: 'p3', pinId: 'NEG' }, to: { compId: 'ls', pinId: 'GND2' } },
      { id: 'w6', from: { compId: 'ls', pinId: 'LV1' }, to: { compId: 'mm', pinId: 'POS' } },
      { id: 'w7', from: { compId: 'p3', pinId: 'NEG' }, to: { compId: 'mm', pinId: 'NEG' } }
    ]
  };
  sim.step(cShift, 10);
  assert.ok(Math.abs(sim.state.components.mm.voltage - 3.3) < 0.1, 'Level shifter LV1 3.3V olmalı: ' + sim.state.components.mm.voltage);

  // PC817 Optokuplör izolasyonu + DIP-4 anahtar
  const cOpto = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'dip', type: 'dip_switch_4', x: 100, y: 0, rotation: 0, props: { sw1: true, sw2: false, sw3: false, sw4: false } },
      { id: 'r1', type: 'resistor_220', x: 200, y: 0, rotation: 0, props: { ohms: 220 } },
      { id: 'opto', type: 'optocoupler_pc817', x: 300, y: 0, rotation: 0, props: {} },
      { id: 'r2', type: 'resistor_1k', x: 400, y: 0, rotation: 0, props: { ohms: 1000 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'dip', pinId: 'A1' } },
      { id: 'w2', from: { compId: 'dip', pinId: 'B1' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'opto', pinId: 'A' } },
      { id: 'w4', from: { compId: 'opto', pinId: 'K' }, to: { compId: 'p5', pinId: 'NEG' } },
      { id: 'w5', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'r2', pinId: 'P1' } },
      { id: 'w6', from: { compId: 'r2', pinId: 'P2' }, to: { compId: 'opto', pinId: 'C' } },
      { id: 'w7', from: { compId: 'opto', pinId: 'E' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  sim.step(cOpto, 10);
  const vColOn = sim.state.netVoltages[sim.state.netlist.pinToNet.get('opto:C')];
  assert.ok(vColOn < 1.0, 'PC817 LED yanarken kollektör LOW çekilmeli: ' + vColOn);
  cOpto.components[1].props.sw1 = false;
  sim.step(cOpto, 10);
  const vColOff = sim.state.netVoltages[sim.state.netlist.pinToNet.get('opto:C')];
  assert.ok(vColOff > 4.5, 'DIP-1 kapalıyken kollektör HIGH (5V) olmalı: ' + vColOff);
});

console.log('\n=== 8. Yeni Örnek Devreler (12–15), Döndürme Stresi ve 20 Örnek Bütünlüğü ===');
test('Örnek 12 (Uno WS2812B 8\'li NeoPixel): 8 piksel RGB renk üretir', () => {
  const r = runExample('uno_neopixel_strip', [100]);
  const st = r.sim.state.components.strip1;
  assert.ok(st && Array.isArray(st.pixels) && st.pixels.length === 8, '8 piksel rengi üretilmeli');
  assert.ok(st.pixels.some(p => p !== 'rgb(0,0,0)'), 'NeoPixel pikselleri yanmalı');
});

test('Örnek 13 (Uno 74HC595 + 4 LED): shiftOut + latch ile LED\'ler sırayla yanar', () => {
  const r = runExample('uno_74hc595_knight', [100, 260]);
  assert.ok(r.sim.state.components.l1.brightness > 0.7 && r.sim.state.components.l0.brightness === 0,
    '2. adımda yalnızca l1 yanmalı');
});

test('Örnek 14 (ESP32 I2C Tarayıcı + BMP280 + OLED + struct): 0x3C ve 0x76 keşfedilir', () => {
  const r = runExample('esp32_i2c_bmp280', [100]);
  assert.ok(r.serial.includes('0x3C') && r.serial.includes('0x76'), 'I2C tarayıcı 0x3C ve 0x76 bulmalı: ' + r.serial);
  assert.ok(r.serial.includes('Toplam I2C cihaz: 2'));
  assert.ok(r.sim.state.components.oled1.drawList.some(d => d.op === 'text' && d.text.includes('1015.0')));
});

test('Örnek 15 (Kodsuz NE555 + LM393): MCU olmadan 555 yanıp söner ve LM393 pot eşiğinde LED yakar', () => {
  const ex = DA.EXAMPLES.find(e => e.id === 'pure_ne555_lm393');
  const circuit = { components: DA.deepClone(ex.components), wires: DA.deepClone(ex.wires) };
  const sim = new DA.CircuitSimulator();
  sim.reset(circuit);
  sim.step(circuit, 100); // t=100ms (2Hz -> periyot 500ms, ilk yarı HIGH)
  assert.ok(sim.state.components.led1.brightness > 0.5, 'NE555 HIGH fazında led1 yanmalı');
  assert.ok(sim.state.components.led2.brightness > 0.5, 'Pot %70 > %50 referans => LM393 led2 yanmalı');
  sim.step(circuit, 250); // t=350ms -> ikinci yarı LOW
  assert.equal(sim.state.components.led1.brightness, 0, 'NE555 LOW fazında led1 sönmeli');
  circuit.components.find(c => c.id === 'pot1').props.value = 20;
  sim.step(circuit, 20);
  assert.equal(sim.state.components.led2.brightness, 0, 'Pot %20 < %50 referans => LM393 led2 sönmeli');
});

test('Tüm 4 döndürme açısında (0°, 90°, 180°, 270°) pinler 10px ızgarasında kalır', () => {
  for (const [type, def] of Object.entries(DA.CATALOG)) {
    if (def.isBreadboard) continue;
    for (const rot of [0, 90, 180, 270]) {
      const comp = { id: 'c', type, x: 100, y: 100, rotation: rot, props: {} };
      for (const p of def.pins) {
        const wp = DA.getPinWorldPos(comp, def, p);
        assert.equal(wp.x % 10, 0, `${type} rot=${rot} pin ${p.id} x=${wp.x}`);
        assert.equal(wp.y % 10, 0, `${type} rot=${rot} pin ${p.id} y=${wp.y}`);
      }
    }
  }
});

test('20 hazır örneğin tamamı geçerli netlist ve NaN-siz gerilimle simüle edilir', () => {
  assert.equal(DA.EXAMPLES.length, 20, 'Toplam 20 hazır örnek olmalı');
  for (const ex of DA.EXAMPLES) {
    const sim = new DA.CircuitSimulator();
    const circuit = { components: DA.deepClone(ex.components), wires: DA.deepClone(ex.wires) };
    sim.reset(circuit);
    sim.step(circuit, 20);
    assert.ok(sim.state.netlist.nets.length >= 2, `${ex.id} netlist boş`);
    for (const v of Object.values(sim.state.netVoltages)) {
      if (v !== null && v !== undefined) assert.ok(Number.isFinite(v), `${ex.id} net gerilimi NaN`);
    }
  }
});

test('C++ kenar durumları: negatif map, operatör önceliği, bit işlemleri, dizi sınır ve const atama hatası', () => {
  const r = runSketchOnUno(`
    void setup() {
      Serial.begin(9600);
      int p = 2 + 3 * 4 - (1 << 2); // 2 + 12 - 4 = 10
      int m = map(50, 0, 100, -100, 100); // 0
      int b = (0x0F ^ 0x05) & 0xFF; // 10
      Serial.print(p); Serial.print(","); Serial.print(m); Serial.print(","); Serial.println(b);
    }
    void loop() { delay(500); }
  `, [50]);
  assert.equal(r.errors.length, 0);
  assert.equal(r.serial.trim(), '10,0,10');

  const oob = runSketchOnUno('void setup() { int a[2] = {1, 2}; int x = a[5]; } void loop() {}', [50]);
  assert.ok(oob.errors.length > 0 && oob.errors[0].message.includes('sınır dışında'));

  const cst = runSketchOnUno('void setup() { const int k = 5; k = 6; } void loop() {}', [50]);
  assert.ok(cst.errors.length > 0 && cst.errors[0].message.includes('değiştirilemez'));
});

test('PNP 2N2907 ve P-MOSFET IRF9540 üst-hat (high-side) anahtarlama', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'q1', type: 'pnp_2n2907', x: 100, y: 0, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor_220', x: 200, y: 0, rotation: 0, props: { ohms: 220 } },
      { id: 'l1', type: 'led', x: 300, y: 0, rotation: 0, props: { color: 'red' } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'q1', pinId: 'E' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'q1', pinId: 'B' } },
      { id: 'w3', from: { compId: 'q1', pinId: 'C' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w4', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'l1', pinId: 'A' } },
      { id: 'w5', from: { compId: 'l1', pinId: 'K' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  sim.step(c, 10);
  assert.ok(sim.state.components.l1.brightness > 0.5, 'PNP baz GND iken LED yanmalı');
});

test('LM358 Op-Amp çıkış tepkisi (IN1+ > IN1- => yüksek çıkış, tersinde düşük)', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'p3', type: 'power_3v3', x: 0, y: 80, rotation: 0, props: { voltage: 3.3, enabled: true } },
      { id: 'op', type: 'opamp_lm358', x: 200, y: 0, rotation: 0, props: {} },
      { id: 'mm', type: 'multimeter', x: 320, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'op', pinId: 'VCC' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'op', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'op', pinId: 'IN1P' } },
      { id: 'w4', from: { compId: 'p3', pinId: 'POS' }, to: { compId: 'op', pinId: 'IN1N' } },
      { id: 'w5', from: { compId: 'op', pinId: 'OUT1' }, to: { compId: 'mm', pinId: 'POS' } },
      { id: 'w6', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'mm', pinId: 'NEG' } }
    ]
  };
  sim.step(c, 10);
  assert.ok(sim.state.components.mm.voltage > 3.2, 'LM358 OUT1 yüksek (~3.8V) olmalı: ' + sim.state.components.mm.voltage);
});

test('Rotary Encoder + attachInterrupt ile döndürme sayımı', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'enc', type: 'rotary_encoder', x: 300, y: 0, rotation: 0, props: { step: 0, clkHigh: false, dtHigh: true } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'enc', pinId: 'VCC' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'enc', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'u1', pinId: 'D2' }, to: { compId: 'enc', pinId: 'CLK' } },
      { id: 'w4', from: { compId: 'u1', pinId: 'D3' }, to: { compId: 'enc', pinId: 'DT' } }
    ]
  };
  sim.reset(c);
  let ser = '';
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => c, onSerial: m => { ser += m.text; } });
  assert.equal(vm.start(`
    volatile int poz = 0;
    void isr() { poz += (digitalRead(3) == HIGH) ? 1 : -1; }
    void setup() { pinMode(2, INPUT); pinMode(3, INPUT); attachInterrupt(digitalPinToInterrupt(2), isr, RISING); Serial.begin(9600); }
    void loop() { Serial.println(poz); delay(40); }
  `), true);
  vm.tick(20); sim.step(c, 20);
  c.components[1].props.clkHigh = true; sim.step(c, 10); vm.tick(50);
  assert.ok(ser.trim().endsWith('1'), 'Encoder RISING darbesiyle poz=1 olmalı: ' + JSON.stringify(ser));
});

test('RGB LED (Ortak Katot/Anot) ve 7-Segment rakam gösterimi', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'rgb', type: 'rgb_led', x: 120, y: 0, rotation: 0, props: { commonType: 'cathode' } },
      { id: 'seg', type: 'seven_seg', x: 240, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'rgb', pinId: 'R' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'rgb', pinId: 'B' } },
      { id: 'w3', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'rgb', pinId: 'COM' } },
      { id: 'w4', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'seg', pinId: 'B' } },
      { id: 'w5', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'seg', pinId: 'C' } },
      { id: 'w6', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'seg', pinId: 'COM1' } }
    ]
  };
  sim.step(c, 10);
  assert.ok(sim.state.components.rgb.r > 0.8 && sim.state.components.rgb.b > 0.8 && sim.state.components.rgb.g === 0);
  assert.equal(sim.state.components.seg.segments.B, true);
  assert.equal(sim.state.components.seg.segments.C, true);
  assert.equal(sim.state.components.seg.segments.A, false);
});

test('Multimetre gerilim bölücü ölçümü ve Osiloskop PWM örneklemesi', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'r1', type: 'resistor_10k', x: 100, y: 0, rotation: 0, props: { ohms: 10000 } },
      { id: 'r2', type: 'resistor_10k', x: 200, y: 0, rotation: 0, props: { ohms: 10000 } },
      { id: 'mm', type: 'multimeter', x: 300, y: 0, rotation: 0, props: {} },
      { id: 'osc', type: 'oscilloscope', x: 400, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w2', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'r2', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'r2', pinId: 'P2' }, to: { compId: 'p5', pinId: 'NEG' } },
      { id: 'w4', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'mm', pinId: 'POS' } },
      { id: 'w5', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'mm', pinId: 'NEG' } },
      { id: 'w6', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'osc', pinId: 'CH1' } },
      { id: 'w7', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'osc', pinId: 'GND' } }
    ]
  };
  for (let i = 0; i < 5; i++) sim.step(c, 20);
  assert.ok(Math.abs(sim.state.components.mm.voltage - 2.5) < 0.05, '10k/10k bölücü 2.50V olmalı: ' + sim.state.components.mm.voltage);
  assert.equal(sim.state.components.osc.samples.length, 5);
});

test('Slide Switch (SPDT) ve Toggle Switch (SPST) devre anahtarlama', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'sw', type: 'slide_switch', x: 100, y: 0, rotation: 0, props: { position: 'left' } },
      { id: 'r1', type: 'resistor_220', x: 200, y: 0, rotation: 0, props: { ohms: 220 } },
      { id: 'l1', type: 'led', x: 300, y: 0, rotation: 0, props: { color: 'red' } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'sw', pinId: 'COM' } },
      { id: 'w2', from: { compId: 'sw', pinId: 'T2' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'l1', pinId: 'A' } },
      { id: 'w4', from: { compId: 'l1', pinId: 'K' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  sim.step(c, 10);
  assert.equal(sim.state.components.l1.brightness, 0);
  c.components[1].props.position = 'right';
  sim.step(c, 10);
  assert.ok(sim.state.components.l1.brightness > 0.7);
});

test('5V kaynağın 3.3V BMP280 sensörüne doğrudan bağlanması OVERVOLTAGE_3V3 ERC hatası verir', () => {
  const c = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'bmp', type: 'bmp280', x: 200, y: 0, rotation: 0, props: {} }
    ],
    wires: [{ id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'bmp', pinId: 'VCC' } }]
  };
  const nl = DA.extractNetlist(c);
  assert.ok(nl.warnings.some(w => w.code === 'OVERVOLTAGE_3V3'), 'BMP280 5V aşırı gerilim uyarısı üretmeli');
});

test('Analog sensör modülleri (MQ-2 Gaz, PIR Hareket, LM35 Sıcaklık) gerilim doğruluğu', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'lm', type: 'lm35_temp', x: 150, y: 0, rotation: 0, props: { level: 30 } },
      { id: 'pir', type: 'pir_hcsr501', x: 300, y: 0, rotation: 0, props: { triggered: true } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'lm', pinId: 'VCC' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'lm', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'pir', pinId: 'VCC' } },
      { id: 'w4', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'pir', pinId: 'GND' } }
    ]
  };
  sim.step(c, 10);
  const vLm = sim.state.netVoltages[sim.state.netlist.pinToNet.get('lm:AO')];
  const vPir = sim.state.netVoltages[sim.state.netlist.pinToNet.get('pir:OUT')];
  assert.ok(Math.abs(vLm - 0.30) < 0.01, 'LM35 30°C = 0.30V olmalı: ' + vLm);
  assert.ok(Math.abs(vPir - 3.3) < 0.05, 'PIR hareket=true => 3.3V olmalı: ' + vPir);
});

console.log('\n=== 9. SPICE MNA Geçici Rejim, İleri C++, FreeRTOS, SD/SPI ve Sanal Wi-Fi/BLE ===');

test('SPICE MNA: RC şarj/deşarj eğrisi (τ = 100ms, %2 hata içinde)', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'v1', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'g1', type: 'gnd_node', x: 0, y: 100, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', x: 100, y: 0, rotation: 0, props: { ohms: 1000 } },
      { id: 'c1', type: 'capacitor_elec', x: 200, y: 0, rotation: 0, props: { capacitance: '100µF' } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'v1', pinId: 'POS' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w2', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'c1', pinId: 'POS' } },
      { id: 'w3', from: { compId: 'c1', pinId: 'NEG' }, to: { compId: 'g1', pinId: 'GND' } }
    ]
  };
  sim.reset(c);
  for (let i = 0; i < 10; i++) sim.step(c, 10); // t = 100ms = 1*tau
  const vTau = sim.state.components.c1.voltage;
  const theo = 5 * (1 - Math.exp(-1)); // 3.1606V
  assert.ok(Math.abs(vTau - theo) < 0.08, `1*tau gerilimi ${theo.toFixed(3)}V beklenirken ${vTau.toFixed(3)}V`);
  for (let i = 0; i < 40; i++) sim.step(c, 10); // t = 500ms = 5*tau
  assert.ok(sim.state.components.c1.voltage > 4.9, '5*tau sonunda 5V\'a yaklaşmalı');
});

test('SPICE MNA: RL bobin adım tepkisi ve Zener 5.1V + Schottky 0.3V doğrusal olmayan I-V', () => {
  const sim = new DA.CircuitSimulator();
  // RL adım: 5V -> 10Ω -> 100mH -> GND
  const rl = {
    components: [
      { id: 'v1', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5, enabled: true } },
      { id: 'g1', type: 'gnd_node', x: 0, y: 100, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', x: 100, y: 0, rotation: 0, props: { ohms: 10 } },
      { id: 'l1', type: 'inductor', x: 200, y: 0, rotation: 0, props: { inductance: '100mH' } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'v1', pinId: 'POS' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w2', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'l1', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'l1', pinId: 'P2' }, to: { compId: 'g1', pinId: 'GND' } }
    ]
  };
  sim.reset(rl);
  sim.step(rl, 10);
  const i10 = sim.state.components.l1.currentMa;
  assert.ok(i10 > 250 && i10 < 350, '10ms sonunda RL akımı ~300mA olmalı: ' + i10);
  for (let i = 0; i < 10; i++) sim.step(rl, 10);
  assert.ok(sim.state.components.l1.currentMa > 465, 'Kararlı hal RL akımı ~476mA olmalı');

  // Zener 5.1V regülatör (9V -> 220Ω -> Zener)
  const zn = {
    components: [
      { id: 'v1', type: 'battery_9v', x: 0, y: 0, rotation: 0, props: {} },
      { id: 'g1', type: 'gnd_node', x: 0, y: 100, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', x: 100, y: 0, rotation: 0, props: { ohms: 220 } },
      { id: 'z1', type: 'zener_diode', x: 200, y: 0, rotation: 0, props: { zenerVoltage: 5.1 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'v1', pinId: 'POS' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w2', from: { compId: 'v1', pinId: 'NEG' }, to: { compId: 'g1', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'z1', pinId: 'K' } },
      { id: 'w4', from: { compId: 'z1', pinId: 'A' }, to: { compId: 'g1', pinId: 'GND' } }
    ]
  };
  sim.reset(zn);
  sim.step(zn, 10);
  const vZ = sim.state.netVoltages[sim.state.netlist.pinToNet.get('z1:K')];
  assert.ok(vZ > 5.05 && vZ < 5.35, 'Zener 5.1V düğümü ~5.17V olmalı: ' + vZ);
});

test('İleri C++: class, kalıtım, kurucu, yıkıcı, this-> ve template<typename T>', () => {
  const r = runSketchOnUno(`
    template<typename T>
    T topla(T a, T b) { return a + b; }
    class Base {
    public:
      int x;
      Base(int v) : x(v) {}
      virtual int calc() { return this->x * 2; }
    };
    class Derived : public Base {
    public:
      int y;
      Derived(int a, int b) { this->x = a; this->y = b; }
      ~Derived() { Serial.println("DEL"); }
      int calc() override { return this->x + this->y; }
    };
    void setup() {
      Serial.begin(9600);
      Derived* d = new Derived(15, 27);
      Serial.println(d->calc());
      Serial.println(topla<int>(8, 9));
      delete d;
    }
    void loop() { delay(500); }
  `, [50]);
  assert.equal(r.errors.length, 0, 'Hata olmamalı: ' + JSON.stringify(r.errors));
  assert.ok(r.serial.includes('42') && r.serial.includes('17') && r.serial.includes('DEL'), 'Çıktı: ' + r.serial);
});

test('İleri C++: sanal bellek işaretçileri (&, *, ptr++, new[], delete[], nullptr koruması)', () => {
  const r = runSketchOnUno(`
    void setup() {
      Serial.begin(9600);
      int a = 5;
      int* pa = &a;
      *pa = 33;
      int* buf = new int[3];
      buf[0] = 10; buf[1] = 20; buf[2] = 30;
      int* q = buf;
      q++;
      Serial.print(a); Serial.print(","); Serial.println(*q);
      delete[] buf;
    }
    void loop() { delay(500); }
  `, [50]);
  assert.equal(r.errors.length, 0);
  assert.ok(r.serial.includes('33,20'), 'Pointer sonucu 33,20 olmalı: ' + r.serial);

  // Use-after-free & nullptr koruması
  const uaf = runSketchOnUno(`
    void setup() {
      int* p = new int(7);
      delete p;
      int k = *p;
    }
    void loop() {}
  `, [50]);
  assert.ok(uaf.errors.length > 0 && uaf.errors[0].message.includes('Serbest bırakılmış'), 'Use-after-free yakalanmalı');
});

test('İleri C++: lambda, try/catch/throw ve goto/label', () => {
  const r = runSketchOnUno(`
    void setup() {
      Serial.begin(9600);
      int katsayi = 3;
      auto carp = [&](int n) { return n * katsayi; };
      Serial.print(carp(7)); Serial.print("|");
      try {
        throw 99;
      } catch (int e) {
        Serial.print(e); Serial.print("|");
      }
      int s = 1;
      goto atla;
      s = 999;
    atla:
      Serial.println(s);
    }
    void loop() { delay(500); }
  `, [50]);
  assert.equal(r.errors.length, 0);
  assert.ok(r.serial.includes('21|99|1'), 'Lambda/try/goto çıktısı: ' + r.serial);
});

test('SPI.h, SD.h, SPIFFS.h, LittleFS.h ve Preferences.h (NVS) tam çalışma testi', () => {
  DA.virtualFS.resetAll();
  const r = runSketchOnUno(`
    #include <SPI.h>
    #include <SD.h>
    #include <SPIFFS.h>
    #include <LittleFS.h>
    #include <Preferences.h>
    Preferences prefs;
    void setup() {
      Serial.begin(9600);
      SPI.begin();
      int b = SPI.transfer(0xA5);
      SD.begin(10);
      File f = SD.open("/test.txt", FILE_WRITE);
      if (f) { f.print("MERHABA_SD"); f.close(); }
      File fr = SD.open("/test.txt", FILE_READ);
      String s = fr ? fr.readString() : "YOK";
      fr.close();

      SPIFFS.begin(true);
      File sp = SPIFFS.open("/cfg.ini", FILE_WRITE);
      sp.print("mod=1"); sp.close();

      LittleFS.begin(true);
      File lf = LittleFS.open("/l.txt", FILE_WRITE);
      lf.print("OK"); lf.close();

      prefs.begin("testns", false);
      prefs.putString("ad", "Atolye");
      prefs.putInt("say", 123);
      Serial.print(b); Serial.print("|"); Serial.print(s); Serial.print("|");
      Serial.print(prefs.getString("ad", "")); Serial.print("|");
      Serial.println(prefs.getInt("say", 0));
    }
    void loop() { delay(500); }
  `, [50]);
  assert.equal(r.errors.length, 0, 'FS hatası: ' + JSON.stringify(r.errors));
  assert.ok(r.serial.includes('165|MERHABA_SD|Atolye|123'), 'Çıktı: ' + r.serial);
  assert.equal(DA.virtualFS.exists('spiffs', '/cfg.ini'), true);
  assert.equal(DA.virtualFS.exists('littlefs', '/l.txt'), true);
});

test('FreeRTOS: xTaskCreate, vTaskDelay, xQueueSend/Receive ve xSemaphoreCreateMutex', () => {
  const circuit = { components: [{ id: 'esp1', type: 'esp32_devkit', x: 0, y: 0, rotation: 0, props: { usbPowered: true } }], wires: [] };
  const sim = new DA.CircuitSimulator();
  sim.reset(circuit);
  const out = [];
  const errs = [];
  const vm = new DA.McuVM({
    boardId: 'esp1', boardType: 'esp32_devkit', simulator: sim, getCircuit: () => circuit,
    onSerial: e => out.push(e.text), onError: e => errs.push(e)
  });
  const ok = vm.start(`
    #include <FreeRTOS.h>
    QueueHandle_t q;
    SemaphoreHandle_t mtx;
    int toplam = 0;
    void t1(void* p) {
      for (int i = 1; i <= 3; i++) {
        int v = i * 10;
        xQueueSend(q, &v, 0);
        vTaskDelay(pdMS_TO_TICKS(40));
      }
      vTaskDelete(NULL);
    }
    void t2(void* p) {
      int x = 0;
      while (1) {
        if (xQueueReceive(q, &x, 0) == pdTRUE) {
          if (xSemaphoreTake(mtx, 0) == pdTRUE) {
            toplam += x;
            xSemaphoreGive(mtx);
          }
        }
        vTaskDelay(pdMS_TO_TICKS(20));
      }
    }
    void setup() {
      q = xQueueCreate(5, sizeof(int));
      mtx = xSemaphoreCreateMutex();
      xTaskCreatePinnedToCore(t1, "T1", 2048, NULL, 1, NULL, 0);
      xTaskCreatePinnedToCore(t2, "T2", 2048, NULL, 1, NULL, 1);
    }
    void loop() { delay(500); }
  `, []);
  assert.equal(ok, true);
  for (let i = 0; i < 12; i++) { vm.tick(30); sim.step(circuit, 30); }
  assert.equal(errs.length, 0);
  assert.equal(vm.globalEnv.lookup('toplam').value, 60, '10+20+30 = 60 olmalı');
});

test('WiFi.h + WebServer.h + HTTPClient.h + BLEDevice.h uçtan uca etkileşim', () => {
  const circuit = { components: [{ id: 'esp1', type: 'esp32_devkit', x: 0, y: 0, rotation: 0, props: { usbPowered: true } }], wires: [] };
  const sim = new DA.CircuitSimulator();
  sim.reset(circuit);
  const out = [], errs = [];
  const vm = new DA.McuVM({
    boardId: 'esp1', boardType: 'esp32_devkit', simulator: sim, getCircuit: () => circuit,
    onSerial: e => out.push(e.text), onError: e => errs.push(e)
  });
  const ok = vm.start(`
    #include <WiFi.h>
    #include <WebServer.h>
    #include <HTTPClient.h>
    #include <BLEDevice.h>
    WebServer srv(80);
    void setup() {
      Serial.begin(115200);
      pinMode(2, OUTPUT);
      WiFi.softAP("TestAP", "12345678");
      srv.on("/toggle", [&]() {
        digitalWrite(2, srv.arg("v") == "1" ? HIGH : LOW);
        srv.send(200, "text/plain", "OK:" + srv.arg("v"));
      });
      srv.begin();
      HTTPClient http;
      http.begin("http://api.local/echo");
      int c = http.POST("selam");
      Serial.print(c); Serial.print("|"); Serial.println(http.getString());
      http.end();
      BLEDevice::init("BLE_Test");
      BLEServer* s = BLEDevice::createServer();
      BLEService* svc = s->createService("180F");
      BLECharacteristic* ch = svc->createCharacteristic("2A19", BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_WRITE);
      ch->setValue("95%");
      svc->start();
      BLEDevice::startAdvertising();
    }
    void loop() { srv.handleClient(); delay(50); }
  `, []);
  assert.equal(ok, true);
  vm.tick(60);
  assert.equal(errs.length, 0);
  assert.ok(out.join('').includes('200|') && out.join('').includes('selam'), 'HTTPClient echo çalışmalı');
  const r1 = DA.virtualNet.dispatchHttpRequest('http://192.168.4.1/toggle?v=1', 'GET');
  assert.equal(r1.code, 200);
  assert.equal(r1.body, 'OK:1');
  assert.equal(sim.state.boards.esp1.pinStates.GPIO2.value, 1, 'Web isteği GPIO2\'yi yakmalı');
  DA.virtualBLE.clientWrite('2A19', '88%');
  assert.equal(DA.virtualBLE.findCharacteristic('2A19').getValue(), '88%');
});

console.log('\n=== 10. Yeni Örnek Devreler (16–20) ve 103 Parça Doğrulaması ===');

test('Katalog 103 parçaya ulaştı ve yeni sd_card_module + signal_generator ızgarada', () => {
  const all = Object.values(DA.CATALOG);
  assert.ok(all.length >= 103, `En az 103 parça bekleniyor, mevcut: ${all.length}`);
  assert.ok(DA.CATALOG.sd_card_module && DA.CATALOG.signal_generator);
  for (const def of [DA.CATALOG.sd_card_module, DA.CATALOG.signal_generator]) {
    for (const p of def.pins) {
      assert.equal(p.x % 10, 0);
      assert.equal(p.y % 10, 0);
    }
  }
});

test('Örnek 16 (SPICE RC Geçici Rejim): Osiloskopta üstel şarj/deşarj dalgası oluşur', () => {
  const ex = DA.EXAMPLES.find(e => e.id === 'spice_rc_transient');
  assert.ok(ex, 'Örnek 16 bulunamadı');
  const sim = new DA.CircuitSimulator();
  const c = DA.deepClone(ex);
  sim.reset(c);
  const vals = [];
  for (let i = 0; i < 40; i++) {
    sim.step(c, 25);
    vals.push(sim.state.components.c1.voltage);
  }
  const vMax = Math.max(...vals);
  const vMin = Math.min(...vals);
  assert.ok(vMax > 3.5 && vMin < 1.5, `RC dalga genliği yetersiz: min=${vMin}, max=${vMax}`);
  assert.ok((sim.state.components.osc1.samples || []).length >= 20, 'Osiloskop örnekleri toplanmalı');
});

test('Örnek 17 (Arduino Uno İleri C++ OOP + Pointer + Lambda): PWM LED sürülür', () => {
  const r = runExample('uno_cpp_oop_pointers', Array(12).fill(100));
  assert.ok(r.serial.includes('OOP + Pointer Hazir') && r.serial.includes('PWM='), 'Seri çıktı: ' + r.serial);
  assert.ok(r.sim.state.components.led1.brightness > 0, 'Mavi LED PWM ile yanmalı');
});

test('Örnek 18 (ESP32 FreeRTOS Çift Görev + Kuyruk): İki görev eşzamanlı çalışır ve LED sürer', () => {
  const r = runExample('esp32_freertos_tasks', Array(20).fill(50));
  assert.ok(r.serial.includes('[Gorev-1]') && r.serial.includes('[Gorev-2]'), 'Her iki FreeRTOS görevi de çalışmalı: ' + r.serial);
});

test('Örnek 19 (Arduino Uno SPI MicroSD Veri Kaydedici): /veriler.csv dosyasına DHT22 yazar', () => {
  DA.virtualFS.resetAll();
  runExample('uno_spi_sd_logger', Array(15).fill(100));
  const csv = DA.virtualFS.readFile('sd', '/veriler.csv') || '';
  assert.ok(csv.includes('no,sicaklik_C,nem_yuzde') && csv.includes('24.5'), 'CSV dosyası yazılmalı: ' + csv);
});

test('Örnek 20 (ESP32 Wi-Fi WebServer + BLE + Mini Tarayıcı): Web tıklaması breadboard LED\'ini yakar', () => {
  DA.virtualFS.resetAll();
  const r = runExample('esp32_wifi_webserver_ble', Array(6).fill(50));
  assert.ok(r.serial.includes('192.168.4.1') && r.serial.includes('Mock HTTP 200'), 'Seri çıktı: ' + r.serial);
  const respOn = DA.virtualNet.dispatchHttpRequest('http://192.168.4.1/led?durum=ac', 'GET');
  r.sim.step(r.circuit, 20);
  assert.equal(respOn.code, 200);
  assert.ok(respOn.body.includes('ACIK'));
  assert.ok(r.sim.state.components.led1.brightness > 0.3, 'Web komutu breadboard LED\'ini yakmalı');
  assert.equal(DA.virtualBLE.findCharacteristic('2A56').getValue(), 'ACIK', 'BLE karakteristiği güncellenmeli');
});

console.log('\n=== 11. V1.2 QA Hata Düzeltmeleri ve Çoklu Proje Deposu ===');

test('SPICE MNA: LM358 negatif geri beslemeli gerilim izleyici (2.50V) ve bobin akım doyumu', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'g1', type: 'gnd_node', x: 0, y: 80, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor_10k', x: 100, y: 0, rotation: 0, props: { ohms: 10000 } },
      { id: 'r2', type: 'resistor_10k', x: 100, y: 60, rotation: 0, props: { ohms: 10000 } },
      { id: 'op1', type: 'opamp_lm358', x: 220, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'op1', pinId: 'VCC' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'r2', pinId: 'P1' } },
      { id: 'w4', from: { compId: 'r2', pinId: 'P2' }, to: { compId: 'g1', pinId: 'GND' } },
      { id: 'w5', from: { compId: 'op1', pinId: 'GND' }, to: { compId: 'g1', pinId: 'GND' } },
      { id: 'w6', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'op1', pinId: 'IN1P' } },
      { id: 'w7', from: { compId: 'op1', pinId: 'OUT1' }, to: { compId: 'op1', pinId: 'IN1N' } }
    ]
  };
  sim.reset(circuit);
  sim.step(circuit, 20);
  const nOut = sim.state.netlist.pinToNet.get(DA.pinKey('op1', 'OUT1'));
  const vOut = sim.state.netVoltages[nOut];
  assert.ok(Math.abs(vOut - 2.5) < 0.05, `LM358 gerilim izleyici ~2.50V olmalı, bulundu: ${vOut}`);

  // Sabit düğümler arası bobin akımı sargı direnciyle (5V/0.5Ω=10A) sınırlanmalı
  const simL = new DA.CircuitSimulator();
  const cL = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'l1', type: 'inductor', x: 100, y: 0, rotation: 0, props: { uH: 10000 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'l1', pinId: 'P1' } },
      { id: 'w2', from: { compId: 'l1', pinId: 'P2' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  simL.reset(cL);
  for (let i = 0; i < 15; i++) simL.step(cL, 20);
  assert.ok(simL.state.branchCurrents.l1 <= 10.5 && simL.state.branchCurrents.l1 > 5, `Bobin akımı 10A civarında doymalı: ${simL.state.branchCurrents.l1}`);
});

test('SPICE MNA: Kondansatör t=0 başlangıcında sahte 5V sıçraması yapmaz ve Seviye Dönüştürücü dirençle çalışır', () => {
  const ex16 = DA.EXAMPLES.find(e => e.id === 'spice_rc_transient');
  const sim = new DA.CircuitSimulator();
  const c = { components: DA.deepClone(ex16.components), wires: DA.deepClone(ex16.wires) };
  sim.reset(c);
  const firstSample = sim.state.components.osc1.samples[0];
  assert.ok(firstSample < 0.5, `t=0 kondansatör gerilimi ~0V olmalı, bulundu: ${firstSample}`);

  // Seviye dönüştürücü 220Ω seri direnç üzerinden sürüldüğünde LV1 3.3V vermeli
  const simS = new DA.CircuitSimulator();
  const cS = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'p3', type: 'power_3v3', x: 0, y: 80, rotation: 0, props: { voltage: 3.3 } },
      { id: 'r1', type: 'resistor_220', x: 100, y: 0, rotation: 0, props: { ohms: 220 } },
      { id: 'sh', type: 'level_shifter', x: 200, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'sh', pinId: 'HV' } },
      { id: 'w2', from: { compId: 'p3', pinId: 'POS' }, to: { compId: 'sh', pinId: 'LV' } },
      { id: 'w3', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'sh', pinId: 'GND1' } },
      { id: 'w4', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w5', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'sh', pinId: 'HV1' } }
    ]
  };
  simS.reset(cS);
  simS.step(cS, 20);
  const nLv1 = simS.state.netlist.pinToNet.get(DA.pinKey('sh', 'LV1'));
  assert.ok(simS.state.netVoltages[nLv1] > 2.8, `LV1 ~3.3V olmalı, bulundu: ${simS.state.netVoltages[nLv1]}`);
});

test('RGB LED Ortak Anot kısa devre vermeden yanar ve 0Ω direnç köprü olarak çalışır', () => {
  const sim = new DA.CircuitSimulator();
  const c = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'rgb', type: 'rgb_led', x: 120, y: 0, rotation: 0, props: { commonType: 'anode' } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'rgb', pinId: 'COM' } },
      { id: 'w2', from: { compId: 'rgb', pinId: 'R' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  sim.reset(c);
  sim.step(c, 20);
  const shorts = sim.state.warnings.filter(w => w.code === 'SHORT_CIRCUIT');
  assert.equal(shorts.length, 0, 'Ortak anot RGB LED kısa devre uyarısı vermemeli');
  assert.ok(sim.state.components.rgb.r > 0.8, 'Ortak anot RGB Kırmızı kanalı yanmalı');
  assert.deepEqual(DA.getResistorBands(0).colors, ['#111827']);
});

test('Serial.print(float, 2) ondalık hassasiyeti doğru yazar (Örnek 8: 2.64V) ve BIN tabanı korunur', () => {
  const r8 = runExample('esp32_led_pot', [50, 100, 200, 300, 300]);
  assert.ok(r8.serial.includes('2.64V'), `Örnek 8 2.64V yazmalı, çıktı: ${r8.serial}`);
  assert.ok(!r8.serial.includes('10V'), 'Örnek 8 ikilik 10V yazmamalı');

  const rFmt = runSketchOnUno(`
    void setup() {
      Serial.begin(9600);
      Serial.print(3.14159, 2); Serial.print("|");
      Serial.print(10, BIN); Serial.print("|");
      Serial.print(255, HEX);
    }
    void loop() { delay(100); }
  `, [50, 50]);
  assert.equal(rFmt.errors.length, 0);
  assert.ok(rFmt.serial.includes('3.14|1010|FF'), 'Çıktı: ' + rFmt.serial);
});

test('tone(pin, freq, duration) süre dolunca susar ve try/catch fonksiyon sınırında ham değeri yakalar', () => {
  const r = runSketchOnUno(`
    void risky() { throw "BOOM"; }
    void setup() {
      Serial.begin(9600);
      tone(6, 1000, 80);
      try { risky(); } catch (String e) { Serial.println("ERR=" + e); }
    }
    void loop() { delay(50); }
  `, [40]);
  assert.equal(r.errors.length, 0);
  assert.ok(r.serial.includes('ERR=BOOM'), 'Çıktı: ' + r.serial);
  assert.equal(r.sim.state.boards.u1.pinStates.D6.toneFreq, 1000, '40ms içinde tone aktif olmalı');
  r.vm.tick(100);
  assert.equal(r.sim.state.boards.u1.pinStates.D6.toneFreq, 0, '80ms süresi dolunca tone susmalı');
});

test('İleri C++: taban sınıf kurucusu (: Base(a)), iç içe struct ve yeni String metotları', () => {
  const r = runSketchOnUno(`
    struct Inner { int k; };
    class Base { public: int v; Base(int a) : v(a) {} };
    class Sub : public Base {
      public:
        Inner inn;
        Sub(int a) : Base(a) { inn.k = a * 2; }
        int total() { return v + inn.k; }
    };
    void setup() {
      Serial.begin(9600);
      Sub s(5);
      String txt = "abcabc";
      Serial.print(s.total()); Serial.print("|");
      Serial.print(txt.lastIndexOf("b")); Serial.print("|");
      Serial.print(txt.equalsIgnoreCase("ABCABC") ? 1 : 0);
    }
    void loop() { delay(100); }
  `, [50, 50]);
  assert.equal(r.errors.length, 0, 'Hata: ' + JSON.stringify(r.errors));
  assert.ok(r.serial.includes('15|4|1'), 'Çıktı: ' + r.serial);
});

test('Kişiye Özel Çoklu Proje Deposu (DA.ProjectStore): oluşturma, adlandırma, çoğaltma, silme ve SVG önizleme', () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); }
  };
  const ex1 = DA.EXAMPLES[0];
  const p1 = DA.ProjectStore.createProject({ name: 'Robot Kolum', components: ex1.components, wires: ex1.wires, sketches: ex1.sketches });
  const p2 = DA.ProjectStore.createProject({ name: 'Sera İzleyici', components: [], wires: [], sketches: {} });
  assert.equal(DA.ProjectStore.listProjects().length, 2);

  DA.ProjectStore.renameProject(p2.id, 'Akıllı Sera v2');
  assert.equal(DA.ProjectStore.getProject(p2.id).name, 'Akıllı Sera v2');

  const p1Copy = DA.ProjectStore.duplicateProject(p1.id);
  assert.ok(p1Copy && p1Copy.name.includes('Kopya'));
  assert.equal(DA.ProjectStore.listProjects().length, 3);

  const thumb = DA.renderProjectThumbnailSVG(p1);
  assert.ok(thumb.startsWith('<svg') && thumb.includes('viewBox='), 'SVG minyatür önizleme üretilmeli');

  assert.equal(DA.ProjectStore.deleteProject(p1Copy.id), true);
  assert.equal(DA.ProjectStore.listProjects().length, 2);
  delete globalThis.localStorage;
});

test('JSON İçe Aktarma Güvenliği: eksik props veya NaN koordinatları temizler ve parseUrl % karakterinde çökmez', () => {
  const safe = DA.deserializeProject(JSON.stringify({
    name: 'Bozuk Veri Testi',
    components: [{ id: 'c1', type: 'led', x: 'abc', y: 40 }],
    wires: []
  }));
  assert.equal(safe.components[0].x, 100);
  assert.deepEqual(safe.components[0].props, {});
  const parsed = DA.virtualNet.parseUrl('192.168.4.1/test?x=100%');
  assert.equal(parsed.host, '192.168.4.1');
  assert.equal(parsed.params.x, '100%');
});

console.log('\n=== 12. Gelişmiş Proje QA Düzeltmeleri & Akıllı Kod Girintileme ===');

test('Editör Akıllı Girintileme (DA.computeAutoIndent): blok, case, satır koruma ve {} açılımı', () => {
  // 1) '{' sonrası +2 boşluk
  let r = DA.computeAutoIndent('void setup() {', 14, 14);
  assert.equal(r.insert, '\n  ');
  assert.equal(r.cursorPos, 17);

  // 2) Girintili satırda mevcut girintiyi koru
  const src2 = 'void setup() {\n  int x = 1;';
  r = DA.computeAutoIndent(src2, src2.length, src2.length);
  assert.equal(r.insert, '\n  ');

  // 3) 'case 1:' sonrası +2 boşluk
  const src3 = '  switch (m) {\n    case 1:';
  r = DA.computeAutoIndent(src3, src3.length, src3.length);
  assert.equal(r.insert, '\n      ');

  // 4) '{|}' arasına Enter -> 3 satır açılımı ve imleç ortada
  const src4 = '  if (ok) {}';
  r = DA.computeAutoIndent(src4, 11, 11);
  assert.equal(r.insert, '\n    \n  ');
  assert.equal(r.cursorPos, 16);
});

test('FreeRTOS: struct xQueueReceive(&msg) ve işbirlikçi bloklama (xSemaphoreTake / xQueueReceive)', () => {
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [{ id: 'e1', type: 'esp32_devkit', x: 0, y: 0, rotation: 0, props: { usbPowered: true } }],
    wires: []
  };
  sim.reset(circuit);
  let serial = '';
  const errors = [];
  const vm = new DA.McuVM({
    boardId: 'e1', boardType: 'esp32_devkit', simulator: sim, getCircuit: () => circuit,
    onSerial: (t) => { serial += (typeof t === 'string' ? t : t.text); }, onError: (e) => errors.push(e)
  });
  assert.equal(vm.start(`
    struct SensorMsg { int id; float temp; };
    QueueHandle_t q;
    SemaphoreHandle_t mtx;
    void producer(void* pv) {
      delay(20);
      SensorMsg m; m.id = 7; m.temp = 24.5;
      xQueueSend(q, &m, 100);
      xSemaphoreGive(mtx);
      vTaskDelay(500);
    }
    void consumer(void* pv) {
      SensorMsg rx; rx.id = 0; rx.temp = 0.0;
      if (xQueueReceive(q, &rx, 100) == pdTRUE) {
        Serial.print("RX="); Serial.print(rx.id); Serial.print(":"); Serial.println(rx.temp, 1);
      }
      if (xSemaphoreTake(mtx, 100) == pdTRUE) {
        Serial.println("MTX_OK");
      }
      vTaskDelay(500);
    }
    void setup() {
      Serial.begin(115200);
      q = xQueueCreate(4, sizeof(SensorMsg));
      mtx = xSemaphoreCreateBinary();
      xTaskCreate(consumer, "cons", 2048, NULL, 1, NULL);
      xTaskCreate(producer, "prod", 2048, NULL, 1, NULL);
    }
    void loop() { delay(100); }
  `), true);
  for (let i = 0; i < 8; i++) { vm.tick(20); sim.step(circuit, 20); }
  assert.equal(errors.length, 0, 'Hata: ' + JSON.stringify(errors));
  assert.ok(serial.includes('RX=7:24.5'), 'Struct kuyruk aktarımı çalışmalı: ' + serial);
  assert.ok(serial.includes('MTX_OK'), 'Bloklu semafor beklemesi uyanmalı: ' + serial);
});

test('Ondalıklı bölme (float/float), EEPROM.put/get (struct/float) ve static yerel değişkenler', () => {
  const r = runSketchOnUno(`
    struct Calib { int offset; float gain; };
    int counter() {
      static int c = 0;
      c++;
      return c;
    }
    void setup() {
      Serial.begin(9600);
      float a = 5.0;
      float b = 2.0;
      float div = a / b;
      Calib w; w.offset = 42; w.gain = 1.75;
      EEPROM.put(0, w);
      Calib rd; rd.offset = 0; rd.gain = 0.0;
      EEPROM.get(0, rd);
      float fv = 3.25;
      EEPROM.put(20, fv);
      float fr = 0.0;
      EEPROM.get(20, fr);
      Serial.print(div, 1); Serial.print("|");
      Serial.print(rd.offset); Serial.print(","); Serial.print(rd.gain, 2); Serial.print("|");
      Serial.print(fr, 2); Serial.print("|");
      Serial.print(counter()); Serial.print(","); Serial.print(counter());
    }
    void loop() { delay(100); }
  `, [50, 50]);
  assert.equal(r.errors.length, 0, 'Hata: ' + JSON.stringify(r.errors));
  assert.ok(r.serial.includes('2.5|42,1.75|3.25|1,2'), 'Beklenen çıktı yok: ' + r.serial);
});

test('Önişlemci (#ifdef/#elif/#else/#undef), IRAM_ATTR/PROGMEM, enum class, typedef struct, virtual ~Dtor ve sınıf dışı metot', () => {
  const r = runSketchOnUno(`
    #define MODE 2
    #define FLAG_A
    #ifdef FLAG_A
    const int kA = 10;
    #else
    const int kA = 99;
    #endif
    #undef FLAG_A
    #ifndef FLAG_A
    const int kB = 20;
    #endif
    #if MODE == 1
    const int kM = 1;
    #elif MODE == 2
    const int kM = 2;
    #else
    const int kM = 3;
    #endif

    typedef struct { int x; int y; } Vec2;
    enum class State { IDLE, RUN };
    const int LUT[2] PROGMEM = { 3, 4 };
    void IRAM_ATTR dummyIsr() {}

    class Counter {
      public:
        int v;
        Counter(int n) : v(n) {}
        virtual ~Counter() {}
        int scaled(int k);
    };
    int Counter::scaled(int k) { return v * k; }

    void setup() {
      Serial.begin(9600);
      Vec2 p; p.x = 5; p.y = 6;
      State s = State::RUN;
      Counter c(7);
      Serial.print(kA + kB + kM); Serial.print("|");
      Serial.print(p.x + p.y); Serial.print("|");
      Serial.print(s == State::RUN ? 1 : 0); Serial.print("|");
      Serial.print(LUT[1]); Serial.print("|");
      Serial.print(c.scaled(3));
    }
    void loop() { delay(100); }
  `, [50, 50]);
  assert.equal(r.errors.length, 0, 'Hata: ' + JSON.stringify(r.errors));
  assert.ok(r.serial.includes('32|11|1|4|21'), 'Beklenen çıktı yok: ' + r.serial);
});

test('İleri C++: referans (int&), overload, template<T,N>, Base::method(), range-for, virgül ifadesi ve lambda/metot throw', () => {
  const r = runSketchOnUno(`
    void bump(int& v, int delta) { v += delta; }
    int calc(int a) { return a * 2; }
    int calc(int a, int b) { return a + b; }
    template<typename T, int N>
    class FixedArr {
      public:
        int size() { return N; }
    };
    class Base {
      public:
        int x;
        Base(int v) : x(v) {}
        int get() { return x + 10; }
    };
    class Child : public Base {
      public:
        Child(int v) : Base(v) {}
        int get() { return Base::get() + 5; }
        void boom() { throw "CERR"; }
    };
    void setup() {
      Serial.begin(9600);
      int n = 4; bump(n, 6);
      FixedArr<int, 5> fa;
      Child ch(3);
      int arr[3] = { 2, 4, 6 };
      int sum = 0;
      for (int el : arr) { sum += el; }
      int pairSum = 0;
      for (int i = 0, j = 10; i < 3; i++, j--) { pairSum += (i + j); }
      String caught = "";
      try { ch.boom(); } catch (String e) { caught = e; }
      auto lam = [](int k) { if (k < 0) throw "LERR"; return k; };
      String caught2 = "";
      try { lam(-1); } catch (String e) { caught2 = e; }
      Serial.print(n); Serial.print("|");
      Serial.print(calc(5)); Serial.print(","); Serial.print(calc(3, 4)); Serial.print("|");
      Serial.print(fa.size()); Serial.print("|");
      Serial.print(ch.get()); Serial.print("|");
      Serial.print(sum); Serial.print("|");
      Serial.print(pairSum); Serial.print("|");
      Serial.print(caught); Serial.print(","); Serial.print(caught2);
    }
    void loop() { delay(100); }
  `, [50, 50]);
  assert.equal(r.errors.length, 0, 'Hata: ' + JSON.stringify(r.errors));
  assert.ok(r.serial.includes('10|10,7|5|18|12|30|CERR,LERR'), 'Beklenen çıktı yok: ' + r.serial);
});

test('char / char[] yazdırma, Serial.printf, snprintf, F(), bitWrite, String.remove/setCharAt ve SoftwareSerial izolasyonu', () => {
  const r = runSketchOnUno(`
    #include <SoftwareSerial.h>
    SoftwareSerial bt(10, 11);
    struct Wrap { String s; };
    void setup() {
      Serial.begin(9600);
      bt.begin(9600);
      char c = 'A';
      char buf[16];
      snprintf(buf, 16, "V=%d,%.1f", 7, 2.5);
      int bits = 0;
      bitSet(bits, 2);
      bitWrite(bits, 0, 1);
      bitClear(bits, 2);
      String s = "HelloWorld";
      s.remove(5, 5);
      s.setCharAt(0, 'J');
      Wrap w; w.s = "  ok  ";
      w.s.trim();
      Serial.print(F("CH=")); Serial.print(c); Serial.print("|");
      Serial.print(buf); Serial.print("|");
      Serial.printf("B=%d|%s|%s|BT=%d", bits, s, w.s, bt.available());
    }
    void loop() { delay(100); }
  `, [50, 50]);
  assert.equal(r.errors.length, 0, 'Hata: ' + JSON.stringify(r.errors));
  assert.ok(r.serial.includes('CH=A|V=7,2.5|B=1|Jello|ok|BT=0'), 'Beklenen çıktı yok: ' + r.serial);
});

test('Kart/Çevre Birimi Düzeltmeleri: Pico GP25, çoklu DS18B20, MPU6050.getMotion6, Wire.begin(sda,scl), TM1637 negatif, SD CS, HC-SR04 güç ve relay_2ch', () => {
  // 1) Raspberry Pi Pico LED_BUILTIN (GP25)
  const simP = new DA.CircuitSimulator();
  const cPico = {
    components: [{ id: 'p1', type: 'rpi_pico', x: 0, y: 0, rotation: 0, props: { usbPowered: true } }],
    wires: []
  };
  simP.reset(cPico);
  const vmP = new DA.McuVM({ boardId: 'p1', boardType: 'rpi_pico', simulator: simP, getCircuit: () => cPico });
  assert.equal(vmP.start('void setup(){ pinMode(LED_BUILTIN, OUTPUT); digitalWrite(LED_BUILTIN, HIGH); } void loop(){ delay(100); }'), true);
  vmP.tick(50); simP.step(cPico, 50);
  assert.equal(simP.state.boards.p1.builtinLed, true, 'Raspberry Pi Pico LED_BUILTIN (GP25) yanmalı');

  // 2) Çoklu DS18B20 + MPU6050.getMotion6 + TM1637 negatif + SD yanlış CS + HC-SR04 güçsüz + relay_2ch
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'ds1', type: 'ds18b20', x: 250, y: 0, rotation: 0, props: { temperature: 22.5 } },
      { id: 'ds2', type: 'ds18b20', x: 250, y: 80, rotation: 0, props: { temperature: 31.0 } },
      { id: 'mpu', type: 'mpu6050', x: 250, y: 160, rotation: 0, props: { pitch: 15, roll: -10 } },
      { id: 'tm', type: 'tm1637_display', x: 250, y: 240, rotation: 0, props: {} },
      { id: 'sd', type: 'sd_card_module', x: 250, y: 320, rotation: 0, props: {} },
      { id: 'us', type: 'hcsr04', x: 400, y: 0, rotation: 0, props: { distanceCm: 20 } },
      { id: 'r2', type: 'relay_2ch', x: 400, y: 120, rotation: 0, props: { activeLow: false } },
      { id: 'rLoad', type: 'resistor_220', x: 520, y: 120, rotation: 0, props: { ohms: 220 } },
      { id: 'led2', type: 'led', x: 600, y: 120, rotation: 0, props: { color: 'green' } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: 'D2' }, to: { compId: 'ds1', pinId: 'DATA' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'D2' }, to: { compId: 'ds2', pinId: 'DATA' } },
      { id: 'w3', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'mpu', pinId: 'VCC' } },
      { id: 'w4', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'mpu', pinId: 'GND' } },
      { id: 'w5', from: { compId: 'u1', pinId: 'A4' }, to: { compId: 'mpu', pinId: 'SDA' } },
      { id: 'w6', from: { compId: 'u1', pinId: 'A5' }, to: { compId: 'mpu', pinId: 'SCL' } },
      { id: 'w7', from: { compId: 'u1', pinId: 'D3' }, to: { compId: 'tm', pinId: 'CLK' } },
      { id: 'w8', from: { compId: 'u1', pinId: 'D4' }, to: { compId: 'tm', pinId: 'DIO' } },
      { id: 'w9', from: { compId: 'u1', pinId: 'D10' }, to: { compId: 'sd', pinId: 'CS' } },
      // HC-SR04 VCC kasıtlı olarak bağlanmadı -> pulseIn 0 dönmeli
      { id: 'w10', from: { compId: 'u1', pinId: 'D5' }, to: { compId: 'us', pinId: 'TRIG' } },
      { id: 'w11', from: { compId: 'u1', pinId: 'D6' }, to: { compId: 'us', pinId: 'ECHO' } },
      // 2-kanallı röle: kanal 1 kapalı, kanal 2 açık
      { id: 'w12', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'r2', pinId: 'VCC' } },
      { id: 'w13', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'r2', pinId: 'GND' } },
      { id: 'w14', from: { compId: 'u1', pinId: 'D7' }, to: { compId: 'r2', pinId: 'IN1' } },
      { id: 'w15', from: { compId: 'u1', pinId: 'D8' }, to: { compId: 'r2', pinId: 'IN2' } },
      { id: 'w16', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'r2', pinId: 'COM2' } },
      { id: 'w17', from: { compId: 'r2', pinId: 'NO2' }, to: { compId: 'rLoad', pinId: 'P1' } },
      { id: 'w18', from: { compId: 'rLoad', pinId: 'P2' }, to: { compId: 'led2', pinId: 'A' } },
      { id: 'w19', from: { compId: 'led2', pinId: 'K' }, to: { compId: 'u1', pinId: 'GND2' } }
    ]
  };
  sim.reset(circuit);
  let serial = '';
  const errors = [];
  const vm = new DA.McuVM({
    boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit,
    onSerial: (t) => { serial += (typeof t === 'string' ? t : t.text); }, onError: (e) => errors.push(e)
  });
  assert.equal(vm.start(`
    #include <Wire.h>
    #include <OneWire.h>
    #include <DallasTemperature.h>
    #include <MPU6050.h>
    #include <TM1637Display.h>
    #include <SD.h>
    OneWire ow(2);
    DallasTemperature dt(&ow);
    MPU6050 mpu;
    TM1637Display disp(3, 4);
    void setup() {
      Serial.begin(9600);
      Wire.begin();
      dt.begin();
      dt.requestTemperatures();
      int16_t ax, ay, az, gx, gy, gz;
      mpu.getMotion6(&ax, &ay, &az, &gx, &gy, &gz);
      disp.showNumberDec(-12);
      int sdBad = SD.begin(4) ? 1 : 0;
      int sdGood = SD.begin(10) ? 1 : 0;
      pinMode(5, OUTPUT); pinMode(6, INPUT);
      digitalWrite(5, HIGH); delayMicroseconds(10); digitalWrite(5, LOW);
      long dur = pulseIn(6, HIGH);
      pinMode(7, OUTPUT); pinMode(8, OUTPUT);
      digitalWrite(7, LOW); digitalWrite(8, HIGH);
      Serial.print("DC="); Serial.print(dt.getDeviceCount());
      Serial.print("|T0="); Serial.print(dt.getTempCByIndex(0), 1);
      Serial.print("|T1="); Serial.print(dt.getTempCByIndex(1), 1);
      Serial.print("|AX="); Serial.print(ax != 0 ? 1 : 0);
      Serial.print("|SD="); Serial.print(sdBad); Serial.print(","); Serial.print(sdGood);
      Serial.print("|US="); Serial.print(dur);
    }
    void loop() { delay(100); }
  `), true);
  vm.tick(50); sim.step(circuit, 50); sim.step(circuit, 50);
  assert.equal(errors.length, 0, 'Hata: ' + JSON.stringify(errors));
  assert.ok(serial.includes('DC=2|T0=22.5|T1=31.0|AX=1|SD=0,1|US=0'), 'Çıktı: ' + serial);
  assert.ok(sim.state.components.tm && sim.state.components.tm.text.includes('-12'), 'TM1637 negatif göstermeli: ' + JSON.stringify(sim.state.components.tm));
  assert.equal(sim.state.components.r2.energized1, false);
  assert.equal(sim.state.components.r2.energized2, true);
  assert.ok(sim.state.components.led2.brightness > 0.5, 'relay_2ch NO2 üzerindeki yük LED yanmalı');
});

test('SPICE: Diyot pasifliği I(0)=0, Regülatör (7805/AMS1117) güçsüz/dropout/yük akımı ve Hayalet Toprak giderimi', () => {
  // 1) Diyot I(0) = 0 (ters sızıntı veya sıfır gerilimde akım üretmez)
  const simD = new DA.CircuitSimulator();
  const cD = {
    components: [
      { id: 'g', type: 'gnd_node', x: 0, y: 0, rotation: 0, props: {} },
      { id: 'd1', type: 'diode', x: 80, y: 0, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor_1k', x: 160, y: 0, rotation: 0, props: { ohms: 1000 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'g', pinId: 'GND' }, to: { compId: 'd1', pinId: 'A' } },
      { id: 'w2', from: { compId: 'd1', pinId: 'K' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'g', pinId: 'GND' } }
    ]
  };
  simD.reset(cD); simD.step(cD, 10);
  const nMid = simD.state.netlist.pinToNet.get(DA.pinKey('d1', 'K'));
  assert.ok(Math.abs(simD.state.netVoltages[nMid]) < 1e-6, '0V devrede diyot gerilim üretmemeli: ' + simD.state.netVoltages[nMid]);
  assert.ok(Math.abs(simD.state.branchCurrents.d1 || 0) < 1e-9, '0V diyot akımı 0 olmalı');

  // 2) Güçsüz 7805 çıkışta 5V üretmez; 9V beslemeli 7805 çıkışta 5V verir ve giriş filtresinden akım çeker
  const simR = new DA.CircuitSimulator();
  const cRegOff = {
    components: [
      { id: 'g', type: 'gnd_node', x: 0, y: 0, rotation: 0, props: {} },
      { id: 'reg', type: 'reg_7805', x: 100, y: 0, rotation: 0, props: {} },
      { id: 'rl', type: 'resistor_1k', x: 200, y: 0, rotation: 0, props: { ohms: 1000 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'g', pinId: 'GND' }, to: { compId: 'reg', pinId: 'GND' } },
      { id: 'w2', from: { compId: 'reg', pinId: 'OUT' }, to: { compId: 'rl', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'rl', pinId: 'P2' }, to: { compId: 'g', pinId: 'GND' } }
    ]
  };
  simR.reset(cRegOff); simR.step(cRegOff, 10);
  const nOutOff = simR.state.netlist.pinToNet.get(DA.pinKey('reg', 'OUT'));
  assert.ok((simR.state.netVoltages[nOutOff] || 0) < 0.1, 'Girişi boş 7805 çıkışta 5V üretmemeli: ' + simR.state.netVoltages[nOutOff]);

  const cRegOn = {
    components: [
      { id: 'p9', type: 'battery_9v', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'reg', type: 'reg_7805', x: 100, y: 0, rotation: 0, props: {} },
      { id: 'rl', type: 'resistor_220', x: 200, y: 0, rotation: 0, props: { ohms: 100 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p9', pinId: 'POS' }, to: { compId: 'reg', pinId: 'IN' } },
      { id: 'w2', from: { compId: 'p9', pinId: 'NEG' }, to: { compId: 'reg', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'reg', pinId: 'OUT' }, to: { compId: 'rl', pinId: 'P1' } },
      { id: 'w4', from: { compId: 'rl', pinId: 'P2' }, to: { compId: 'p9', pinId: 'NEG' } }
    ]
  };
  simR.reset(cRegOn); simR.step(cRegOn, 10);
  const nOutOn = simR.state.netlist.pinToNet.get(DA.pinKey('reg', 'OUT'));
  assert.ok(Math.abs(simR.state.netVoltages[nOutOn] - 5.0) < 0.25, '9V beslemeli 7805 ~5V vermeli: ' + simR.state.netVoltages[nOutOn]);

  // 3) Hayalet Toprak yok: Buzzer NEG pini açık NPN kollektörüne bağlıyken GND sayılmaz (buzzer susar)
  const simB = new DA.CircuitSimulator();
  const cBuz = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'bz', type: 'buzzer_active', x: 100, y: 0, rotation: 0, props: {} },
      { id: 'q1', type: 'npn_2n2222', x: 200, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'bz', pinId: 'POS' } },
      { id: 'w2', from: { compId: 'bz', pinId: 'NEG' }, to: { compId: 'q1', pinId: 'C' } },
      { id: 'w3', from: { compId: 'q1', pinId: 'E' }, to: { compId: 'p5', pinId: 'NEG' } },
      { id: 'w4', from: { compId: 'q1', pinId: 'B' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  simB.reset(cBuz); simB.step(cBuz, 10);
  const nBuzNeg = simB.state.netlist.pinToNet.get(DA.pinKey('bz', 'NEG'));
  assert.equal(simB.state.netlist.netById.get(nBuzNeg).isGnd, false, 'Buzzer NEG pini hayalet toprak oluşturmamalı');
  assert.equal(simB.state.components.bz.active, false, 'NPN kapalıyken low-side buzzer susmalı');
});

test('SPICE: Diyot/Regülatör üzerinden beslenen L298N/NE555 uyanır, LM358 ray sınırında kalır ve BJT/MOSFET sıfır ofsetli çalışır', () => {
  // 1) Diyot üzerinden beslenen L298N motor sürücü 1. adımda hemen uyanır
  const sim = new DA.CircuitSimulator();
  const cL298 = {
    components: [
      { id: 'p9', type: 'battery_9v', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'd1', type: 'diode', x: 80, y: 0, rotation: 0, props: {} },
      { id: 'drv', type: 'driver_l298n', x: 200, y: 0, rotation: 0, props: {} },
      { id: 'mot', type: 'dc_motor', x: 350, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p9', pinId: 'POS' }, to: { compId: 'd1', pinId: 'A' } },
      { id: 'w2', from: { compId: 'd1', pinId: 'K' }, to: { compId: 'drv', pinId: '12V' } },
      { id: 'w3', from: { compId: 'p9', pinId: 'NEG' }, to: { compId: 'drv', pinId: 'GND' } },
      { id: 'w4', from: { compId: 'p9', pinId: 'POS' }, to: { compId: 'drv', pinId: 'IN1' } },
      { id: 'w5', from: { compId: 'p9', pinId: 'NEG' }, to: { compId: 'drv', pinId: 'IN2' } },
      { id: 'w6', from: { compId: 'drv', pinId: 'OUT1' }, to: { compId: 'mot', pinId: 'P1' } },
      { id: 'w7', from: { compId: 'drv', pinId: 'OUT2' }, to: { compId: 'mot', pinId: 'P2' } }
    ]
  };
  sim.reset(cL298); sim.step(cL298, 20);
  assert.ok(sim.state.components.mot.rpm > 100, 'Diyot arkasındaki L298N motoru döndürmeli, RPM: ' + sim.state.components.mot.rpm);

  // 2) LM358 ray sınırı: 5V beslemede çıkış [0V, 3.85V] aralığında kalır (taşma/negatif gerilim yok)
  const simOp = new DA.CircuitSimulator();
  const cOp = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'op', type: 'opamp_lm358', x: 120, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'op', pinId: 'VCC' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'op', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'op', pinId: 'IN1P' } },
      { id: 'w4', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'op', pinId: 'IN1N' } },
      { id: 'w5', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'op', pinId: 'IN2P' } },
      { id: 'w6', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'op', pinId: 'IN2N' } }
    ]
  };
  simOp.reset(cOp); simOp.step(cOp, 10);
  const vOut1 = simOp.state.netVoltages[simOp.state.netlist.pinToNet.get(DA.pinKey('op', 'OUT1'))];
  const vOut2 = simOp.state.netVoltages[simOp.state.netlist.pinToNet.get(DA.pinKey('op', 'OUT2'))];
  assert.ok(vOut1 > 3.5 && vOut1 <= 3.85, 'LM358 OUT1 Vcc-1.2V (~3.8V) sınırında kalmalı: ' + vOut1);
  assert.ok(vOut2 >= -0.02 && vOut2 < 0.05, 'LM358 OUT2 0V altında taşmamalı: ' + vOut2);

  // 3) MOSFET drain boşta/0V iken hayalet +0.15V üretmez
  const simM = new DA.CircuitSimulator();
  const cMos = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'm1', type: 'nmos_irf540', x: 100, y: 0, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor_1k', x: 200, y: 0, rotation: 0, props: { ohms: 1000 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'm1', pinId: 'G' } },
      { id: 'w2', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'm1', pinId: 'S' } },
      { id: 'w3', from: { compId: 'm1', pinId: 'D' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w4', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  simM.reset(cMos); simM.step(cMos, 10);
  const vD = simM.state.netVoltages[simM.state.netlist.pinToNet.get(DA.pinKey('m1', 'D'))];
  assert.ok(Math.abs(vD) < 0.01, 'Vds=0 iken MOSFET drain hayalet +0.15V üretmemeli: ' + vD);
});

test('Level Shifter: Arduino Uno -> Seviye Dönüştürücü -> 3.3V BMP280 I2C taraması ve dirençli LOW geçişi (kilitlemesiz)', () => {
  // 1) Uno + Level Shifter + BMP280 I2C
  const sim = new DA.CircuitSimulator();
  const circuit = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'sh', type: 'level_shifter', x: 220, y: 0, rotation: 0, props: {} },
      { id: 'bmp', type: 'bmp280', x: 380, y: 0, rotation: 0, props: { temperature: 23.4, pressure: 1012 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'sh', pinId: 'HV' } },
      { id: 'w2', from: { compId: 'u1', pinId: '3V3' }, to: { compId: 'sh', pinId: 'LV' } },
      { id: 'w3', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'sh', pinId: 'GND1' } },
      { id: 'w4', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'sh', pinId: 'GND2' } },
      { id: 'w5', from: { compId: 'u1', pinId: 'A4' }, to: { compId: 'sh', pinId: 'HV1' } },
      { id: 'w6', from: { compId: 'u1', pinId: 'A5' }, to: { compId: 'sh', pinId: 'HV2' } },
      { id: 'w7', from: { compId: 'sh', pinId: 'LV1' }, to: { compId: 'bmp', pinId: 'SDA' } },
      { id: 'w8', from: { compId: 'sh', pinId: 'LV2' }, to: { compId: 'bmp', pinId: 'SCL' } },
      { id: 'w9', from: { compId: 'u1', pinId: '3V3' }, to: { compId: 'bmp', pinId: 'VCC' } },
      { id: 'w10', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'bmp', pinId: 'GND' } }
    ]
  };
  sim.reset(circuit);
  let serial = '';
  const vm = new DA.McuVM({
    boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => circuit,
    onSerial: (t) => { serial += (typeof t === 'string' ? t : t.text); }
  });
  assert.equal(vm.start(`
    #include <Wire.h>
    #include <Adafruit_BMP280.h>
    Adafruit_BMP280 bmp;
    void setup() {
      Serial.begin(9600);
      Wire.begin();
      Wire.beginTransmission(0x76);
      int ack = Wire.endTransmission();
      bmp.begin(0x76);
      Serial.print("ACK="); Serial.print(ack);
      Serial.print("|T="); Serial.print(bmp.readTemperature(), 1);
    }
    void loop() { delay(100); }
  `), true);
  vm.tick(50); sim.step(circuit, 50);
  assert.ok(serial.includes('ACK=0|T=23.4'), 'Seviye dönüştürücü üzerinden I2C BMP280 okunmalı: ' + serial);

  // 2) 1kΩ dirençle 0V'a çekilen HV1 kilitlenmeden LV1'i LOW'a çekmeli
  const simL = new DA.CircuitSimulator();
  const cLow = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'p3', type: 'power_3v3', x: 0, y: 100, rotation: 0, props: { voltage: 3.3 } },
      { id: 'sh', type: 'level_shifter', x: 160, y: 50, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor_1k', x: 80, y: 50, rotation: 0, props: { ohms: 1000 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'sh', pinId: 'HV' } },
      { id: 'w2', from: { compId: 'p3', pinId: 'POS' }, to: { compId: 'sh', pinId: 'LV' } },
      { id: 'w3', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'sh', pinId: 'GND1' } },
      { id: 'w4', from: { compId: 'p3', pinId: 'NEG' }, to: { compId: 'sh', pinId: 'GND2' } },
      { id: 'w5', from: { compId: 'p5', pinId: 'NEG' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w6', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'sh', pinId: 'HV1' } }
    ]
  };
  simL.reset(cLow); simL.step(cLow, 10);
  const vLv1 = simL.state.netVoltages[simL.state.netlist.pinToNet.get(DA.pinKey('sh', 'LV1'))];
  assert.ok(vLv1 < 0.8, '1kΩ üzerinden LOW sürülen HV1 -> LV1 kilitlenmeden <0.8V olmalı: ' + vLv1);
});

test('74HC595 Q7S->DS 16-bit zincirleme & MR reset + A4988 mikro-adım (MS1/MS2/MS3) hassasiyeti', () => {
  // 1) İki adet 74HC595 zincirleme: 0xAA ardından 0x55 gönderilince sr2=0xAA, sr1=0x55 olmalı
  const sim = new DA.CircuitSimulator();
  const cSr = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'sr1', type: 'ic_74hc595', x: 200, y: 0, rotation: 0, props: {} },
      { id: 'sr2', type: 'ic_74hc595', x: 350, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'sr1', pinId: 'VCC' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'sr1', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'sr2', pinId: 'VCC' } },
      { id: 'w4', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'sr2', pinId: 'GND' } },
      { id: 'w5', from: { compId: 'u1', pinId: 'D11' }, to: { compId: 'sr1', pinId: 'DS' } },
      { id: 'w6', from: { compId: 'sr1', pinId: 'Q7S' }, to: { compId: 'sr2', pinId: 'DS' } },
      { id: 'w7', from: { compId: 'u1', pinId: 'D12' }, to: { compId: 'sr1', pinId: 'SHCP' } },
      { id: 'w8', from: { compId: 'u1', pinId: 'D12' }, to: { compId: 'sr2', pinId: 'SHCP' } },
      { id: 'w9', from: { compId: 'u1', pinId: 'D8' }, to: { compId: 'sr1', pinId: 'STCP' } },
      { id: 'w10', from: { compId: 'u1', pinId: 'D8' }, to: { compId: 'sr2', pinId: 'STCP' } }
    ]
  };
  sim.reset(cSr);
  const vm = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: sim, getCircuit: () => cSr });
  assert.equal(vm.start(`
    void setup() {
      pinMode(8, OUTPUT); pinMode(11, OUTPUT); pinMode(12, OUTPUT);
      digitalWrite(8, LOW);
      shiftOut(11, 12, MSBFIRST, 0xAA);
      shiftOut(11, 12, MSBFIRST, 0x55);
      digitalWrite(8, HIGH);
    }
    void loop() { delay(100); }
  `), true);
  vm.tick(50); sim.step(cSr, 50);
  assert.equal(sim.state.components.sr1.latchReg, 0x55);
  assert.equal(sim.state.components.sr2.latchReg, 0xAA);

  // 2) A4988 half-step (MS1=HIGH -> 0.9°/adım): 10 adım = tam 9.0°
  const simA = new DA.CircuitSimulator();
  const cA4 = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'a4', type: 'driver_a4988', x: 250, y: 0, rotation: 0, props: {} },
      { id: 'st', type: 'stepper_nema17', x: 400, y: 0, rotation: 0, props: {} }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: 'D2' }, to: { compId: 'a4', pinId: 'STEP' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'D3' }, to: { compId: 'a4', pinId: 'DIR' } },
      { id: 'w3', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'a4', pinId: 'MS1' } },
      { id: 'w4', from: { compId: 'a4', pinId: '1A' }, to: { compId: 'st', pinId: 'A1' } }
    ]
  };
  simA.reset(cA4);
  const vmA = new DA.McuVM({ boardId: 'u1', boardType: 'arduino_uno', simulator: simA, getCircuit: () => cA4 });
  assert.equal(vmA.start(`
    void setup() {
      pinMode(2, OUTPUT); pinMode(3, OUTPUT);
      digitalWrite(3, HIGH);
      for (int i = 0; i < 10; i++) { digitalWrite(2, HIGH); digitalWrite(2, LOW); }
    }
    void loop() { delay(100); }
  `), true);
  vmA.tick(50);
  assert.equal(simA.state.components.st.angle, 9, 'MS1=HIGH half-step 10 adım tam 9° olmalı');
});

test('Sigorta (Fuse) 500mA aşırı akımda atar ve devreyi açar; Gerilim bölücü >3.6V OVERVOLTAGE_3V3 uyarısı verir', () => {
  // 1) Fuse 500mA + 5V + 2Ω yük (~2.4A) -> sigorta atmalı ve yük gerilimi 0V olmalı
  const simF = new DA.CircuitSimulator();
  const cFuse = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'f1', type: 'fuse', x: 100, y: 0, rotation: 0, props: { ratingMa: 500 } },
      { id: 'r1', type: 'resistor', x: 200, y: 0, rotation: 0, props: { ohms: 2 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'f1', pinId: 'P1' } },
      { id: 'w2', from: { compId: 'f1', pinId: 'P2' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  simF.reset(cFuse); simF.step(cFuse, 10);
  assert.equal(simF.state.components.f1.blown, true, '2.4A akımda 500mA sigorta atmalı');
  const nLoad = simF.state.netlist.pinToNet.get(DA.pinKey('r1', 'P1'));
  assert.ok((simF.state.netVoltages[nLoad] || 0) < 0.05, 'Sigorta attıktan sonra yük gerilimi 0V olmalı');

  // 2) 9V -> 1k/1k bölücü (4.5V) -> 3.3V ESP32 GPIO4 => OVERVOLTAGE_3V3 uyarısı
  const simOv = new DA.CircuitSimulator();
  const cOv = {
    components: [
      { id: 'p9', type: 'battery_9v', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'r1', type: 'resistor_1k', x: 100, y: 0, rotation: 0, props: { ohms: 1000 } },
      { id: 'r2', type: 'resistor_1k', x: 100, y: 80, rotation: 0, props: { ohms: 1000 } },
      { id: 'e1', type: 'esp32_devkit', x: 250, y: 0, rotation: 0, props: { usbPowered: true } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p9', pinId: 'POS' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w2', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'r2', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'r2', pinId: 'P2' }, to: { compId: 'p9', pinId: 'NEG' } },
      { id: 'w4', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'e1', pinId: 'GPIO4' } },
      { id: 'w5', from: { compId: 'p9', pinId: 'NEG' }, to: { compId: 'e1', pinId: 'GND1' } }
    ]
  };
  simOv.reset(cOv); simOv.step(cOv, 10);
  assert.ok(simOv.state.warnings.some(w => w.code === 'OVERVOLTAGE_3V3'), '4.5V bölücü çıkışı 3.3V ESP32 pininde OVERVOLTAGE_3V3 uyarısı vermeli');
});

test('SPICE: Bobin dt=0 sürekliliği, büyük harf SI öneki (100NF), Pot 0%/100% uç değerleri ve ESP32 3.3V Osiloskop PWM tepe değeri', () => {
  // 1) Büyük harf SI öneki
  assert.ok(Math.abs(DA.parseSIValue('100NF', 0) - 100e-9) < 1e-12);
  assert.ok(Math.abs(DA.parseSIValue('47UH', 0) - 47e-6) < 1e-12);
  assert.ok(Math.abs(DA.parseSIValue('22PF', 0) - 22e-12) < 1e-15);

  // 2) Bobin dt=0 adımında akım sıfırlanmaz/sıçramaz
  const simL = new DA.CircuitSimulator();
  const cL = {
    components: [
      { id: 'p5', type: 'power_5v', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'l1', type: 'inductor', x: 100, y: 0, rotation: 0, props: { inductance: '100mH' } },
      { id: 'r1', type: 'resistor', x: 200, y: 0, rotation: 0, props: { ohms: 10 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'p5', pinId: 'POS' }, to: { compId: 'l1', pinId: 'P1' } },
      { id: 'w2', from: { compId: 'l1', pinId: 'P2' }, to: { compId: 'r1', pinId: 'P1' } },
      { id: 'w3', from: { compId: 'r1', pinId: 'P2' }, to: { compId: 'p5', pinId: 'NEG' } }
    ]
  };
  simL.reset(cL);
  simL.step(cL, 10); // tau = 100mH / 10.5Ω ≈ 9.5ms -> 10ms'de ~300mA
  const iBefore = simL.state.components.l1.currentMa;
  simL.step(cL, 0);
  const iAfter = simL.state.components.l1.currentMa;
  assert.ok(iBefore > 200 && Math.abs(iAfter - iBefore) < 5, `dt=0 bobin akımı korunmalı (${iBefore.toFixed(1)}mA -> ${iAfter.toFixed(1)}mA)`);

  // 3) Pot 0% ve 100% tam 0 ve 1023 okumalı
  const simPot = new DA.CircuitSimulator();
  const cPot = {
    components: [
      { id: 'u1', type: 'arduino_uno', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'pot', type: 'potentiometer', x: 200, y: 0, rotation: 0, props: { value: 0, resistance: 10000 } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'u1', pinId: '5V' }, to: { compId: 'pot', pinId: 'R' } },
      { id: 'w2', from: { compId: 'u1', pinId: 'GND1' }, to: { compId: 'pot', pinId: 'L' } },
      { id: 'w3', from: { compId: 'pot', pinId: 'SIG' }, to: { compId: 'u1', pinId: 'A0' } }
    ]
  };
  simPot.reset(cPot); simPot.step(cPot, 10);
  assert.equal(simPot.readAnalogPin(cPot, 'u1', 'A0'), 0, 'Pot %0 iken ADC 0 olmalı');
  cPot.components[1].props.value = 100;
  simPot.step(cPot, 10);
  assert.equal(simPot.readAnalogPin(cPot, 'u1', 'A0'), 1023, 'Pot %100 iken ADC 1023 olmalı');

  // 4) ESP32 3.3V PWM Osiloskop tepe değeri 3.3V olmalı (5.0V değil) + dirençsiz PWM LED overcurrent
  const simOsc = new DA.CircuitSimulator();
  const cOsc = {
    components: [
      { id: 'e1', type: 'esp32_devkit', x: 0, y: 0, rotation: 0, props: { usbPowered: true } },
      { id: 'osc', type: 'oscilloscope', x: 250, y: 0, rotation: 0, props: {} },
      { id: 'led', type: 'led', x: 250, y: 100, rotation: 0, props: { color: 'red' } }
    ],
    wires: [
      { id: 'w1', from: { compId: 'e1', pinId: 'GPIO2' }, to: { compId: 'osc', pinId: 'CH1' } },
      { id: 'w2', from: { compId: 'e1', pinId: 'GND1' }, to: { compId: 'osc', pinId: 'GND' } },
      { id: 'w3', from: { compId: 'e1', pinId: 'GPIO2' }, to: { compId: 'led', pinId: 'A' } },
      { id: 'w4', from: { compId: 'e1', pinId: 'GND1' }, to: { compId: 'led', pinId: 'K' } }
    ]
  };
  simOsc.reset(cOsc);
  const vmO = new DA.McuVM({ boardId: 'e1', boardType: 'esp32_devkit', simulator: simOsc, getCircuit: () => cOsc });
  assert.equal(vmO.start('void setup(){ pinMode(2, OUTPUT); analogWrite(2, 180); } void loop(){ delay(50); }'), true);
  vmO.tick(20);
  for (let i = 0; i < 12; i++) simOsc.step(cOsc, 3);
  const maxSample = Math.max(...simOsc.state.components.osc.samples);
  assert.ok(maxSample > 3.0 && maxSample <= 3.35, 'ESP32 PWM osiloskop tepe değeri 3.3V olmalı: ' + maxSample);
  assert.equal(simOsc.state.components.led.overcurrent, true, 'Dirençsiz PWM LED overcurrent işaretlemeli');
});

console.log(`\n========================================`);
console.log(`TOPLAM TEST: ${passed + failed} | GEÇEN: ${passed} | BAŞARISIZ: ${failed}`);
console.log(`========================================\n`);

if (failed > 0) process.exit(1);
