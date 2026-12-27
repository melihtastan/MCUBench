/* Devre Atölyesi — 11 Doğrulanmış Hazır Devre ve Çalışan Kod Örneği */
(function (root) {
  'use strict';

  const DA = (root.DA = root.DA || {});

  function w(id, c1, p1, c2, p2, color, style) {
    return {
      id,
      from: { compId: c1, pinId: p1 },
      to: { compId: c2, pinId: p2 },
      color: color || '#ef4444',
      style: style || 'orthogonal',
      points: []
    };
  }

  function mkSketch(boardId, code) {
    const obj = {};
    obj[boardId] = { activeTab: 0, tabs: [{ name: 'sketch.ino', code: code.trim() + '\n' }] };
    return obj;
  }

  DA.EXAMPLES = [
    // ==================== 1. UNO LED YAKMA + SERİ MONİTÖR (BREADBOARD ÜZERİNDE) ====================
    {
      id: 'uno_blink_serial',
      name: '1. Arduino Uno: LED Yakma + Seri Monitör',
      boardLabel: 'Arduino Uno',
      description: 'Breadboard sütunlarına oturan 220Ω direnç ve kırmızı LED ile D13 blink + millis() seri monitör çıktısı.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'bb1', type: 'breadboard_830', x: 330, y: 100, rotation: 0, props: {} },
        // Breadboard (330,100): col 6 = x:400, col 10 = x:440, col 12 = x:460; row c = y:170, row d = y:180
        { id: 'r1', type: 'resistor_220', x: 390, y: 150, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led', x: 430, y: 140, rotation: 0, props: { color: 'red' } }
      ],
      wires: [
        w('w1', 'uno1', 'D13', 'bb1', 'e6', '#ef4444'),
        w('w2', 'bb1', 'e12', 'bb1', 'TN5', '#1e293b'),
        w('w3', 'bb1', 'TN1', 'uno1', 'GND1', '#1e293b')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: LED Yakma ve Seri Monitör
const int LED_PIN = 13;
int sayac = 0;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Arduino Uno Blink Basladi!");
}

void loop() {
  sayac++;
  digitalWrite(LED_PIN, HIGH);
  Serial.print("Adim #");
  Serial.print(sayac);
  Serial.print(" | LED: ACIK | millis=");
  Serial.println(millis());
  delay(500);

  digitalWrite(LED_PIN, LOW);
  Serial.print("Adim #");
  Serial.print(sayac);
  Serial.println(" | LED: KAPALI");
  delay(500);
}
`)
    },

    // ==================== 2. UNO BUTON İLE LED ====================
    {
      id: 'uno_button_led',
      name: '2. Arduino Uno: Buton ile LED Kontrolü',
      boardLabel: 'Arduino Uno',
      description: 'D2 pini INPUT_PULLUP ile okunur; butona basıldığında D9 üzerindeki yeşil LED yanar ve Seri Monitöre yazılır.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'bb1', type: 'breadboard_400', x: 340, y: 100, rotation: 0, props: {} },
        { id: 'btn1', type: 'push_button', x: 390, y: 200, rotation: 0, props: { pressed: false } },
        { id: 'r1', type: 'resistor_220', x: 470, y: 150, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led_green', x: 510, y: 140, rotation: 0, props: { color: 'green' } }
      ],
      wires: [
        w('w1', 'uno1', 'D2', 'btn1', '1A', '#3b82f6'),
        w('w2', 'btn1', '2A', 'uno1', 'GND1', '#1e293b'),
        w('w3', 'uno1', 'D9', 'r1', 'P1', '#22c55e'),
        w('w4', 'led1', 'K', 'uno1', 'GND2', '#1e293b')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: Buton ile LED Kontrolu (INPUT_PULLUP)
const int BUTON_PIN = 2;
const int LED_PIN = 9;
int sonDurum = HIGH;

void setup() {
  pinMode(BUTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Butona basin (Tuvalden veya sag etki panelinden).");
}

void loop() {
  int durum = digitalRead(BUTON_PIN);
  if (durum == LOW) {
    digitalWrite(LED_PIN, HIGH);
  } else {
    digitalWrite(LED_PIN, LOW);
  }
  if (durum != sonDurum) {
    Serial.println(durum == LOW ? "Buton BASILDI -> LED YANDI" : "Buton BIRAKILDI -> LED SONDU");
    sonDurum = durum;
  }
  delay(40);
}
`)
    },

    // ==================== 3. UNO POTANSİYOMETRE İLE PWM LED ====================
    {
      id: 'uno_pot_pwm',
      name: '3. Arduino Uno: Potansiyometre ile PWM LED',
      boardLabel: 'Arduino Uno',
      description: 'A0 analog girişten potansiyometre okunur, map() ile 0-255 PWM değerine çevrilip D9 mavi LED parlaklığı ayarlanır.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'pot1', type: 'potentiometer', x: 350, y: 220, rotation: 0, props: { value: 65, resistance: 10000 } },
        { id: 'r1', type: 'resistor_220', x: 360, y: 100, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led_blue', x: 460, y: 90, rotation: 0, props: { color: 'blue' } },
        { id: 'osc1', type: 'oscilloscope', x: 540, y: 100, rotation: 0, props: {} }
      ],
      wires: [
        w('w1', 'uno1', '5V', 'pot1', 'R', '#ef4444'),
        w('w2', 'uno1', 'GND2', 'pot1', 'L', '#1e293b'),
        w('w3', 'pot1', 'SIG', 'uno1', 'A0', '#eab308'),
        w('w4', 'uno1', 'D9', 'r1', 'P1', '#3b82f6'),
        w('w5', 'r1', 'P2', 'led1', 'A', '#3b82f6'),
        w('w6', 'led1', 'K', 'uno1', 'GND1', '#1e293b'),
        w('w7', 'uno1', 'D9', 'osc1', 'CH1', '#22c55e'),
        w('w8', 'osc1', 'GND', 'uno1', 'GND1', '#1e293b')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: Potansiyometre ile PWM LED Parlakligi
const int POT_PIN = A0;
const int LED_PIN = 9;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Potansiyometreyi sag etki panelinden cevirin.");
}

void loop() {
  int ham = analogRead(POT_PIN);
  int pwm = map(ham, 0, 1023, 0, 255);
  analogWrite(LED_PIN, pwm);
  Serial.print("ADC: ");
  Serial.print(ham);
  Serial.print(" | PWM: ");
  Serial.print(pwm);
  Serial.print(" (%");
  Serial.print(map(pwm, 0, 255, 0, 100));
  Serial.println(")");
  delay(250);
}
`)
    },

    // ==================== 4. UNO LDR GECE LAMBASI + SERİ MONİTÖR ====================
    {
      id: 'uno_ldr_nightlight',
      name: '4. Arduino Uno: LDR Gece Lambası + Seri Monitör',
      boardLabel: 'Arduino Uno',
      description: '5V-LDR-A0-10kΩ-GND gerilim bölücüsü ile ortam ışığı ölçülür; ışık eşik altına düştüğünde D8 gece lambası yanar.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'ldr1', type: 'ldr', x: 350, y: 200, rotation: 0, props: { lux: 120 } },
        { id: 'r10k', type: 'resistor_10k', x: 420, y: 220, rotation: 0, props: { ohms: 10000 } },
        { id: 'r220', type: 'resistor_220', x: 360, y: 100, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led_yellow', x: 460, y: 90, rotation: 0, props: { color: 'yellow' } }
      ],
      wires: [
        w('w1', 'uno1', '5V', 'ldr1', 'P1', '#ef4444'),
        w('w2', 'ldr1', 'P2', 'uno1', 'A0', '#f97316'),
        w('w3', 'ldr1', 'P2', 'r10k', 'P1', '#f97316'),
        w('w4', 'r10k', 'P2', 'uno1', 'GND2', '#1e293b'),
        w('w5', 'uno1', 'D8', 'r220', 'P1', '#eab308'),
        w('w6', 'r220', 'P2', 'led1', 'A', '#eab308'),
        w('w7', 'led1', 'K', 'uno1', 'GND1', '#1e293b')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: LDR Otomatik Gece Lambasi
const int LDR_PIN = A0;
const int LAMBA_PIN = 8;
const int ESIK = 550;

void setup() {
  pinMode(LAMBA_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("LDR Gece Lambasi aktif. Lux degerini degistirin.");
}

void loop() {
  int isik = analogRead(LDR_PIN);
  bool karanlik = isik < ESIK;
  digitalWrite(LAMBA_PIN, karanlik ? HIGH : LOW);
  Serial.print("Isik ADC: ");
  Serial.print(isik);
  Serial.println(karanlik ? " -> KARANLIK (Lamba ACIK)" : " -> AYDINLIK (Lamba KAPALI)");
  delay(350);
}
`)
    },

    // ==================== 5. UNO HC-SR04 + BUZZER PARK SENSÖRÜ ====================
    {
      id: 'uno_hcsr04_buzzer',
      name: '5. Arduino Uno: HC-SR04 Mesafe + Buzzer Park Sensörü',
      boardLabel: 'Arduino Uno',
      description: 'HC-SR04 ultrasonik sensör pulseIn() ile mesafe ölçer; engel yaklaştıkça pasif buzzer tone() ile uyarır.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'sr04', type: 'hcsr04', x: 350, y: 80, rotation: 0, props: { distanceCm: 25 } },
        { id: 'buz1', type: 'buzzer_passive', x: 370, y: 200, rotation: 0, props: {} },
        { id: 'r1', type: 'resistor_220', x: 470, y: 200, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led', x: 550, y: 190, rotation: 0, props: { color: 'red' } }
      ],
      wires: [
        w('w1', 'uno1', '5V', 'sr04', 'VCC', '#ef4444'),
        w('w2', 'uno1', 'GND2', 'sr04', 'GND', '#1e293b'),
        w('w3', 'uno1', 'D9', 'sr04', 'TRIG', '#3b82f6'),
        w('w4', 'uno1', 'D10', 'sr04', 'ECHO', '#22c55e'),
        w('w5', 'uno1', 'D6', 'buz1', 'POS', '#f97316'),
        w('w6', 'buz1', 'NEG', 'uno1', 'GND1', '#1e293b'),
        w('w7', 'uno1', 'D7', 'r1', 'P1', '#ef4444'),
        w('w8', 'r1', 'P2', 'led1', 'A', '#ef4444'),
        w('w9', 'led1', 'K', 'uno1', 'GND1', '#1e293b')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: HC-SR04 Park Sensoru + Pasif Buzzer
const int TRIG_PIN = 9;
const int ECHO_PIN = 10;
const int BUZZER_PIN = 6;
const int UYARI_LED = 7;

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(UYARI_LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("HC-SR04 Park Sensoru hazir!");
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long sure = pulseIn(ECHO_PIN, HIGH);
  int mesafe = sure * 0.0343 / 2;

  Serial.print("Mesafe: ");
  Serial.print(mesafe);
  Serial.println(" cm");

  if (mesafe > 0 && mesafe < 35) {
    digitalWrite(UYARI_LED, HIGH);
    int frekans = map(constrain(mesafe, 5, 35), 5, 35, 1800, 700);
    tone(BUZZER_PIN, frekans);
  } else {
    digitalWrite(UYARI_LED, LOW);
    noTone(BUZZER_PIN);
  }
  delay(250);
}
`)
    },

    // ==================== 6. UNO SERVO MOTOR KONTROLÜ ====================
    {
      id: 'uno_servo',
      name: '6. Arduino Uno: Potansiyometre ile Servo Motor',
      boardLabel: 'Arduino Uno',
      description: 'Servo.h kütüphanesi ile A0 potansiyometresi SG90 mikro servonun açısını 0° ile 180° arasında canlı kontrol eder.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'srv1', type: 'servo_sg90', x: 360, y: 90, rotation: 0, props: {} },
        { id: 'pot1', type: 'potentiometer', x: 370, y: 210, rotation: 0, props: { value: 75, resistance: 10000 } }
      ],
      wires: [
        w('w1', 'uno1', '5V', 'srv1', 'VCC', '#ef4444'),
        w('w2', 'uno1', 'GND1', 'srv1', 'GND', '#1e293b'),
        w('w3', 'uno1', 'D9', 'srv1', 'SIG', '#f97316'),
        w('w4', 'uno1', '5V', 'pot1', 'R', '#ef4444'),
        w('w5', 'uno1', 'GND2', 'pot1', 'L', '#1e293b'),
        w('w6', 'pot1', 'SIG', 'uno1', 'A0', '#eab308')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: Servo.h ile Potansiyometre Aci Kontrolu
#include <Servo.h>

Servo kolServo;
const int POT_PIN = A0;

void setup() {
  kolServo.attach(9);
  Serial.begin(9600);
  Serial.println("Servo kontrolu basladi.");
}

void loop() {
  int pot = analogRead(POT_PIN);
  int aci = map(pot, 0, 1023, 0, 180);
  kolServo.write(aci);
  Serial.print("Servo Acisi: ");
  Serial.print(aci);
  Serial.println(" derece");
  delay(200);
}
`)
    },

    // ==================== 7. ESP32 DHT22 + OLED SSD1306 + SERİ MONİTÖR ====================
    {
      id: 'esp32_dht22_oled',
      name: '7. ESP32: DHT22 + OLED SSD1306 + Seri Monitör',
      boardLabel: 'ESP32 DevKit V1',
      description: 'ESP32 (3.3V) üzerinde DHT22 sıcaklık/nem sensörü (GPIO4) okunur, I2C OLED SSD1306 (GPIO21/22) ekrana ve Seri Monitöre yazılır.',
      components: [
        { id: 'esp1', type: 'esp32_devkit', x: 50, y: 130, rotation: 0, props: { usbPowered: true } },
        { id: 'dht1', type: 'dht22', x: 330, y: 200, rotation: 0, props: { temperature: 26.5, humidity: 58 } },
        { id: 'oled1', type: 'oled_ssd1306', x: 320, y: 60, rotation: 0, props: { i2cAddr: '0x3C' } }
      ],
      wires: [
        w('w1', 'esp1', '3V3', 'dht1', 'VCC', '#ef4444'),
        w('w2', 'esp1', 'GND2', 'dht1', 'GND', '#1e293b'),
        w('w3', 'esp1', 'GPIO4', 'dht1', 'DATA', '#22c55e'),
        w('w4', 'esp1', '3V3', 'oled1', 'VCC', '#ef4444'),
        w('w5', 'esp1', 'GND2', 'oled1', 'GND', '#1e293b'),
        w('w6', 'esp1', 'GPIO21', 'oled1', 'SDA', '#3b82f6'),
        w('w7', 'esp1', 'GPIO22', 'oled1', 'SCL', '#eab308')
      ],
      sketches: mkSketch('esp1', `
// ESP32: DHT22 + I2C OLED SSD1306 Hava Istasyonu
#include <Wire.h>
#include <DHT.h>
#include <Adafruit_SSD1306.h>

#define DHTPIN 4
#define DHTTYPE DHT22

DHT dht(DHTPIN, DHTTYPE);
Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  dht.begin();
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  Serial.println("ESP32 DHT22 + OLED basladi!");
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.println("ESP32 HAVA ISTASYONU");
  display.drawLine(0, 12, 127, 12, WHITE);
  display.setTextSize(2);
  display.setCursor(0, 20);
  display.print("T:");
  display.print(t, 1);
  display.println("C");
  display.setCursor(0, 42);
  display.print("N:%");
  display.println(h, 0);
  display.display();

  Serial.print("ESP32 -> Sicaklik: ");
  Serial.print(t, 1);
  Serial.print(" C | Nem: %");
  Serial.println(h, 0);
  delay(600);
}
`)
    },

    // ==================== 8. ESP32 LED YAKMA + 12-BİT POTANSİYOMETRE ====================
    {
      id: 'esp32_led_pot',
      name: '8. ESP32: LED Yakma + 12-Bit Potansiyometre',
      boardLabel: 'ESP32 DevKit V1',
      description: 'ESP32 12-bit ADC (GPIO34, 0-4095) üzerinden potansiyometre okur, GPIO2 mavi LED PWM parlaklığını sürer.',
      components: [
        { id: 'esp1', type: 'esp32_devkit', x: 50, y: 130, rotation: 0, props: { usbPowered: true } },
        { id: 'pot1', type: 'potentiometer', x: 330, y: 210, rotation: 0, props: { value: 80, resistance: 10000 } },
        { id: 'r1', type: 'resistor_220', x: 330, y: 100, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led_blue', x: 430, y: 90, rotation: 0, props: { color: 'blue' } }
      ],
      wires: [
        w('w1', 'esp1', '3V3', 'pot1', 'R', '#ef4444'),
        w('w2', 'esp1', 'GND1', 'pot1', 'L', '#1e293b'),
        w('w3', 'pot1', 'SIG', 'esp1', 'GPIO34', '#eab308'),
        w('w4', 'esp1', 'GPIO2', 'r1', 'P1', '#3b82f6'),
        w('w5', 'r1', 'P2', 'led1', 'A', '#3b82f6'),
        w('w6', 'led1', 'K', 'esp1', 'GND2', '#1e293b')
      ],
      sketches: mkSketch('esp1', `
// ESP32: 12-Bit ADC (0-4095) Potansiyometre + GPIO2 LED PWM
const int POT_PIN = 34;
const int LED_PIN = LED_BUILTIN; // GPIO2

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(115200);
  Serial.println("ESP32 12-bit ADC + LED hazir!");
}

void loop() {
  int adc12 = analogRead(POT_PIN);
  int pwm = map(adc12, 0, 4095, 0, 255);
  analogWrite(LED_PIN, pwm);
  float volt = adc12 * 3.3 / 4095.0;
  Serial.print("ESP32 ADC(12-bit): ");
  Serial.print(adc12);
  Serial.print(" | Gerilim: ");
  Serial.print(volt, 2);
  Serial.print("V | PWM: ");
  Serial.println(pwm);
  delay(300);
}
`)
    },

    // ==================== 9. ESP8266 NODEMCU: BUTON + RÖLE + SERİ MONİTÖR ====================
    {
      id: 'esp8266_button_relay',
      name: '9. ESP8266 NodeMCU: Buton + Röle + Seri Monitör',
      boardLabel: 'ESP8266 NodeMCU',
      description: 'NodeMCU D2 (GPIO4) butonu ile D1 (GPIO5) röle modülü tetiklenir; röle çektiğinde NO kontağı üzerinden yük LED’i yanar.',
      components: [
        { id: 'esp8266', type: 'esp8266_nodemcu', x: 40, y: 130, rotation: 0, props: { usbPowered: true } },
        { id: 'btn1', type: 'push_button', x: 320, y: 220, rotation: 0, props: { pressed: false } },
        { id: 'rel1', type: 'relay_1ch', x: 330, y: 90, rotation: 0, props: { activeLow: false } },
        { id: 'r1', type: 'resistor_220', x: 460, y: 70, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led_green', x: 550, y: 60, rotation: 0, props: { color: 'green' } }
      ],
      wires: [
        w('w1', 'esp8266', 'D2', 'btn1', '1A', '#3b82f6'),
        w('w2', 'btn1', '2A', 'esp8266', 'GND1', '#1e293b'),
        w('w3', 'esp8266', 'VIN', 'rel1', 'VCC', '#ef4444'),
        w('w4', 'esp8266', 'GND1', 'rel1', 'GND', '#1e293b'),
        w('w5', 'esp8266', 'D1', 'rel1', 'IN', '#f97316'),
        // Yük devresi: 5V(VIN) -> Röle COM -> Röle NO -> 220Ω -> Yeşil LED -> GND
        w('w6', 'esp8266', 'VIN', 'rel1', 'COM', '#ef4444'),
        w('w7', 'rel1', 'NO', 'r1', 'P1', '#22c55e'),
        w('w8', 'r1', 'P2', 'led1', 'A', '#22c55e'),
        w('w9', 'led1', 'K', 'esp8266', 'GND2', '#1e293b')
      ],
      sketches: mkSketch('esp8266', `
// ESP8266 NodeMCU: Buton ile Role Kontrolu
const int BUTON_PIN = D2; // GPIO4
const int ROLE_PIN = D1;  // GPIO5
bool roleDurum = false;
int oncekiButon = HIGH;

void setup() {
  pinMode(BUTON_PIN, INPUT_PULLUP);
  pinMode(ROLE_PIN, OUTPUT);
  digitalWrite(ROLE_PIN, LOW);
  Serial.begin(115200);
  Serial.println("ESP8266 Role Kontrolu hazir. Butona basin.");
}

void loop() {
  int simdi = digitalRead(BUTON_PIN);
  if (simdi == LOW && oncekiButon == HIGH) {
    roleDurum = !roleDurum;
    digitalWrite(ROLE_PIN, roleDurum ? HIGH : LOW);
    Serial.println(roleDurum ? "ROLE CEKTI (NO Kapali - Yuk ACIK)" : "ROLE BIRAKTI (Yuk KAPALI)");
    delay(80);
  }
  oncekiButon = simdi;
  delay(30);
}
`)
    },

    // ==================== 10. TRANSİSTÖRLÜ DC MOTOR SÜRÜCÜ ====================
    {
      id: 'uno_npn_motor',
      name: '10. Arduino Uno: Transistörlü DC Motor Sürücü (2N2222)',
      boardLabel: 'Arduino Uno',
      description: 'NPN 2N2222 transistör, 1kΩ baz direnci ve 1N4007 ters koruma (flyback) diyodu ile güvenli PWM DC motor hız kontrolü.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'pot1', type: 'potentiometer', x: 330, y: 230, rotation: 0, props: { value: 75, resistance: 10000 } },
        { id: 'rb', type: 'resistor_1k', x: 330, y: 130, rotation: 0, props: { ohms: 1000 } },
        { id: 'q1', type: 'npn_2n2222', x: 430, y: 150, rotation: 0, props: {} },
        { id: 'mot1', type: 'dc_motor', x: 510, y: 80, rotation: 0, props: {} },
        { id: 'd1', type: 'diode', x: 510, y: 170, rotation: 0, props: {} }
      ],
      wires: [
        // Potansiyometre A0
        w('w1', 'uno1', '5V', 'pot1', 'R', '#ef4444'),
        w('w2', 'uno1', 'GND2', 'pot1', 'L', '#1e293b'),
        w('w3', 'pot1', 'SIG', 'uno1', 'A0', '#eab308'),
        // Baz sürümü: D9 -> 1kΩ -> 2N2222 B
        w('w4', 'uno1', 'D9', 'rb', 'P1', '#3b82f6'),
        w('w5', 'rb', 'P2', 'q1', 'B', '#3b82f6'),
        // Emiter -> GND
        w('w6', 'q1', 'E', 'uno1', 'GND1', '#1e293b'),
        // Motor: 5V -> Motor P1, Motor P2 -> Kollektör C
        w('w7', 'uno1', '5V', 'mot1', 'P1', '#ef4444'),
        w('w8', 'mot1', 'P2', 'q1', 'C', '#a855f7'),
        // Flyback diyot (motora ters paralel: Katot 5V'a, Anot Kollektöre)
        w('w9', 'd1', 'K', 'mot1', 'P1', '#64748b'),
        w('w10', 'd1', 'A', 'mot1', 'P2', '#64748b')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: NPN 2N2222 Transistorlu DC Motor PWM Surucu
const int POT_PIN = A0;
const int MOTOR_PWM = 9;

void setup() {
  pinMode(MOTOR_PWM, OUTPUT);
  Serial.begin(9600);
  Serial.println("Transistorlu DC Motor Surucu hazir!");
}

void loop() {
  int pot = analogRead(POT_PIN);
  int hiz = map(pot, 0, 1023, 0, 255);
  analogWrite(MOTOR_PWM, hiz);
  Serial.print("Motor PWM: ");
  Serial.print(hiz);
  Serial.print(" (%");
  Serial.print(map(hiz, 0, 255, 0, 100));
  Serial.println(")");
  delay(250);
}
`)
    },

    // ==================== 11. BONUS: UNO I2C LCD 16x2 + DHT11 ====================
    {
      id: 'uno_lcd_i2c_dht',
      name: '11. Arduino Uno: I2C LCD 16x2 + DHT11 Hava İstasyonu',
      boardLabel: 'Arduino Uno',
      description: 'LiquidCrystal_I2C.h ve DHT.h kütüphaneleri ile sıcaklık ve nem değerlerini 16x2 I2C LCD ekranda gösterir.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'lcd1', type: 'lcd_16x2_i2c', x: 340, y: 70, rotation: 0, props: { i2cAddr: '0x27' } },
        { id: 'dht1', type: 'dht11', x: 370, y: 190, rotation: 0, props: { temperature: 23.0, humidity: 48 } }
      ],
      wires: [
        w('w1', 'uno1', '5V', 'lcd1', 'VCC', '#ef4444'),
        w('w2', 'uno1', 'GND2', 'lcd1', 'GND', '#1e293b'),
        w('w3', 'uno1', 'A4', 'lcd1', 'SDA', '#3b82f6'),
        w('w4', 'uno1', 'A5', 'lcd1', 'SCL', '#eab308'),
        w('w5', 'uno1', '5V', 'dht1', 'VCC', '#ef4444'),
        w('w6', 'uno1', 'GND1', 'dht1', 'GND', '#1e293b'),
        w('w7', 'uno1', 'D2', 'dht1', 'DATA', '#22c55e')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: I2C LCD 16x2 + DHT11 Hava Istasyonu
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
DHT dht(2, DHT11);

void setup() {
  Serial.begin(9600);
  dht.begin();
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("MCUBench");
  delay(400);
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();

  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("Sicaklik: ");
  lcd.print(t, 1);
  lcd.print("C");

  lcd.setCursor(0, 1);
  lcd.print("Nem: %");
  lcd.print(h, 0);

  Serial.print("DHT11 -> ");
  Serial.print(t, 1);
  Serial.print(" C, %");
  Serial.println(h, 0);
  delay(600);
}
`)
    },

    // ==================== 12. UNO WS2812B 8'Lİ NEOPIXEL GÖKKUŞAĞI ====================
    {
      id: 'uno_neopixel_strip',
      name: '12. Arduino Uno: WS2812B 8\'li NeoPixel Gökkuşağı',
      boardLabel: 'Arduino Uno',
      description: 'Adafruit_NeoPixel.h kütüphanesi ile 8 LED\'li WS2812B şerit üzerinde canlı gökkuşağı animasyonu (2D ve 3D görünümde parlar).',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 40, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'strip1', type: 'ws2812_strip', x: 350, y: 150, rotation: 0, props: {} }
      ],
      wires: [
        w('w1', 'uno1', '5V', 'strip1', 'VCC', '#ef4444'),
        w('w2', 'uno1', 'GND1', 'strip1', 'GND', '#1e293b'),
        w('w3', 'uno1', 'D6', 'strip1', 'DIN', '#22c55e')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: WS2812B 8'li NeoPixel Gokkusagi Animasyonu
#include <Adafruit_NeoPixel.h>

#define LED_PIN 6
#define LED_SAYISI 8

Adafruit_NeoPixel serit(LED_SAYISI, LED_PIN, NEO_GRB + NEO_KHZ800);
long faz = 0;

void setup() {
  serit.begin();
  serit.setBrightness(220);
  Serial.begin(9600);
  Serial.println("WS2812B NeoPixel serit basladi!");
}

void loop() {
  for (int i = 0; i < LED_SAYISI; i++) {
    long renkAci = (faz + i * 8192) % 65536;
    serit.setPixelColor(i, serit.ColorHSV(renkAci));
  }
  serit.show();
  faz += 2048;
  delay(120);
}
`)
    },

    // ==================== 13. UNO 74HC595 SHIFT REGISTER + 4 LED ====================
    {
      id: 'uno_74hc595_knight',
      name: '13. Arduino Uno: 74HC595 Shift Register + 4 LED',
      boardLabel: 'Arduino Uno',
      description: '3 pin (DATA, CLOCK, LATCH) ile 74HC595 entegresini shiftOut() üzerinden sürerek 4 LED\'de Kara Şimşek efekti oluşturur.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 30, y: 120, rotation: 0, props: { usbPowered: true } },
        { id: 'sr1', type: 'ic_74hc595', x: 330, y: 150, rotation: 0, props: {} },
        { id: 'r0', type: 'resistor_220', x: 470, y: 80, rotation: 0, props: { ohms: 220 } },
        { id: 'r1', type: 'resistor_220', x: 470, y: 140, rotation: 0, props: { ohms: 220 } },
        { id: 'r2', type: 'resistor_220', x: 470, y: 200, rotation: 0, props: { ohms: 220 } },
        { id: 'r3', type: 'resistor_220', x: 470, y: 260, rotation: 0, props: { ohms: 220 } },
        { id: 'l0', type: 'led', x: 560, y: 70, rotation: 0, props: { color: 'red' } },
        { id: 'l1', type: 'led_yellow', x: 560, y: 130, rotation: 0, props: { color: 'yellow' } },
        { id: 'l2', type: 'led_green', x: 560, y: 190, rotation: 0, props: { color: 'green' } },
        { id: 'l3', type: 'led_blue', x: 560, y: 250, rotation: 0, props: { color: 'blue' } }
      ],
      wires: [
        w('w1', 'uno1', '5V', 'sr1', 'VCC', '#ef4444'),
        w('w2', 'uno1', 'GND1', 'sr1', 'GND', '#1e293b'),
        w('w3', 'uno1', 'GND1', 'sr1', 'OE', '#1e293b'),
        w('w4', 'uno1', 'D11', 'sr1', 'DS', '#3b82f6'),
        w('w5', 'uno1', 'D12', 'sr1', 'SHCP', '#eab308'),
        w('w6', 'uno1', 'D8', 'sr1', 'STCP', '#a855f7'),
        w('w7', 'sr1', 'Q0', 'r0', 'P1', '#ef4444'), w('w8', 'r0', 'P2', 'l0', 'A', '#ef4444'), w('w9', 'l0', 'K', 'uno1', 'GND2', '#1e293b'),
        w('w10', 'sr1', 'Q1', 'r1', 'P1', '#eab308'), w('w11', 'r1', 'P2', 'l1', 'A', '#eab308'), w('w12', 'l1', 'K', 'uno1', 'GND2', '#1e293b'),
        w('w13', 'sr1', 'Q2', 'r2', 'P1', '#22c55e'), w('w14', 'r2', 'P2', 'l2', 'A', '#22c55e'), w('w15', 'l2', 'K', 'uno1', 'GND2', '#1e293b'),
        w('w16', 'sr1', 'Q3', 'r3', 'P1', '#3b82f6'), w('w17', 'r3', 'P2', 'l3', 'A', '#3b82f6'), w('w18', 'l3', 'K', 'uno1', 'GND2', '#1e293b')
      ],
      sketches: mkSketch('uno1', `
// Arduino Uno: 74HC595 Kaydirma Yazmaci (3 Pin -> 4 LED)
const int DATA_PIN = 11;
const int CLOCK_PIN = 12;
const int LATCH_PIN = 8;

byte desenler[4] = { 0b0001, 0b0010, 0b0100, 0b1000 };

void setup() {
  pinMode(DATA_PIN, OUTPUT);
  pinMode(CLOCK_PIN, OUTPUT);
  pinMode(LATCH_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("74HC595 Shift Register aktif!");
}

void loop() {
  for (int i = 0; i < 4; i++) {
    digitalWrite(LATCH_PIN, LOW);
    shiftOut(DATA_PIN, CLOCK_PIN, MSBFIRST, desenler[i]);
    digitalWrite(LATCH_PIN, HIGH);
    Serial.print("74HC595 Cikisi: 0b");
    Serial.println(desenler[i], BIN);
    delay(250);
  }
}
`)
    },

    // ==================== 14. ESP32 I2C TARAYICI + BMP280 + OLED ====================
    {
      id: 'esp32_i2c_bmp280',
      name: '14. ESP32: I2C Tarayıcı + BMP280 Basınç + OLED',
      boardLabel: 'ESP32 DevKit V1',
      description: 'Wire.h ile I2C hattındaki cihaz adreslerini (0x3C OLED, 0x76 BMP280) gerçek olarak tarar, struct ile BMP280 verisini OLED\'e yazar.',
      components: [
        { id: 'esp1', type: 'esp32_devkit', x: 40, y: 130, rotation: 0, props: { usbPowered: true } },
        { id: 'oled1', type: 'oled_ssd1306', x: 320, y: 60, rotation: 0, props: { i2cAddr: '0x3C' } },
        { id: 'bmp1', type: 'bmp280', x: 340, y: 200, rotation: 0, props: { pressureHpa: 1015, temperature: 22.5 } }
      ],
      wires: [
        w('w1', 'esp1', '3V3', 'oled1', 'VCC', '#ef4444'),
        w('w2', 'esp1', 'GND2', 'oled1', 'GND', '#1e293b'),
        w('w3', 'esp1', 'GPIO21', 'oled1', 'SDA', '#3b82f6'),
        w('w4', 'esp1', 'GPIO22', 'oled1', 'SCL', '#eab308'),
        w('w5', 'esp1', '3V3', 'bmp1', 'VCC', '#ef4444'),
        w('w6', 'esp1', 'GND2', 'bmp1', 'GND', '#1e293b'),
        w('w7', 'esp1', 'GPIO21', 'bmp1', 'SDA', '#3b82f6'),
        w('w8', 'esp1', 'GPIO22', 'bmp1', 'SCL', '#eab308')
      ],
      sketches: mkSketch('esp1', `
// ESP32: Gercek I2C Tarayici + BMP280 + OLED + struct
#include <Wire.h>
#include <Adafruit_BMP280.h>
#include <Adafruit_SSD1306.h>

struct Olcum {
  float sicaklik;
  float basincHpa;
  float rakim;
};

Adafruit_BMP280 bmp;
Adafruit_SSD1306 display(128, 64, &Wire, -1);

void i2cTara() {
  Serial.println("I2C hatti taraniyor...");
  int bulunan = 0;
  for (int addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      Serial.print("  Bulunan I2C Cihaz: 0x");
      Serial.println(addr, HEX);
      bulunan++;
    }
  }
  Serial.print("Toplam I2C cihaz: ");
  Serial.println(bulunan);
}

void setup() {
  Serial.begin(115200);
  Wire.begin();
  bmp.begin();
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  i2cTara();
}

void loop() {
  Olcum veri;
  veri.sicaklik = bmp.readTemperature();
  veri.basincHpa = bmp.readPressure() / 100.0;
  veri.rakim = bmp.readAltitude(1013.25);

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("BMP280 BAROMETRE");
  display.setCursor(0, 18);
  display.print("P: "); display.print(veri.basincHpa, 1); display.println(" hPa");
  display.setCursor(0, 34);
  display.print("T: "); display.print(veri.sicaklik, 1); display.println(" C");
  display.setCursor(0, 50);
  display.print("R: "); display.print(veri.rakim, 0); display.println(" m");
  display.display();

  Serial.print("BMP280 -> "); Serial.print(veri.basincHpa, 1); Serial.println(" hPa");
  delay(700);
}
`)
    },

    // ==================== 15. KODSUZ SAF ELEKTRONİK: NE555 FLAŞÖR + LM393 ====================
    {
      id: 'pure_ne555_lm393',
      name: '15. Kodsuz Saf Elektronik: NE555 Flaşör + LM393',
      boardLabel: 'Mikrodenetleyicisiz',
      description: 'Hiç kod ve MCU olmadan: NE555 zamanlayıcı kırmızı LED\'i flaşör gibi yakıp söndürür; LM393 karşılaştırıcı potansiyometre eşiği geçilince yeşil LED\'i yakar!',
      components: [
        { id: 'p5', type: 'power_5v', x: 40, y: 120, rotation: 0, props: { voltage: 5, enabled: true } },
        { id: 'u555', type: 'ic_555', x: 180, y: 80, rotation: 0, props: { freqHz: 2 } },
        { id: 'r1', type: 'resistor_220', x: 290, y: 90, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led', x: 380, y: 80, rotation: 0, props: { color: 'red' } },
        { id: 'pot1', type: 'potentiometer', x: 160, y: 210, rotation: 0, props: { value: 70, resistance: 10000 } },
        { id: 'rRef1', type: 'resistor_10k', x: 240, y: 190, rotation: 0, props: { ohms: 10000 } },
        { id: 'rRef2', type: 'resistor_10k', x: 240, y: 240, rotation: 0, props: { ohms: 10000 } },
        { id: 'cmp1', type: 'comp_lm393', x: 340, y: 200, rotation: 0, props: {} },
        { id: 'r2', type: 'resistor_220', x: 440, y: 210, rotation: 0, props: { ohms: 220 } },
        { id: 'led2', type: 'led_green', x: 530, y: 200, rotation: 0, props: { color: 'green' } }
      ],
      wires: [
        // NE555 besleme ve çıkış LED'i
        w('w1', 'p5', 'POS', 'u555', 'VCC', '#ef4444'),
        w('w2', 'p5', 'POS', 'u555', 'RST', '#ef4444'),
        w('w3', 'p5', 'NEG', 'u555', 'GND', '#1e293b'),
        w('w4', 'u555', 'OUT', 'r1', 'P1', '#f97316'),
        w('w5', 'r1', 'P2', 'led1', 'A', '#f97316'),
        w('w6', 'led1', 'K', 'p5', 'NEG', '#1e293b'),
        // Potansiyometre -> LM393 IN1+, 2.5V referans (10k/10k) -> LM393 IN1-
        w('w7', 'p5', 'POS', 'pot1', 'R', '#ef4444'),
        w('w8', 'p5', 'NEG', 'pot1', 'L', '#1e293b'),
        w('w9', 'pot1', 'SIG', 'cmp1', 'IN1P', '#eab308'),
        w('w10', 'p5', 'POS', 'rRef1', 'P1', '#ef4444'),
        w('w11', 'rRef1', 'P2', 'rRef2', 'P1', '#a855f7'),
        w('w12', 'rRef2', 'P2', 'p5', 'NEG', '#1e293b'),
        w('w13', 'rRef1', 'P2', 'cmp1', 'IN1N', '#a855f7'),
        w('w14', 'p5', 'POS', 'cmp1', 'VCC', '#ef4444'),
        w('w15', 'p5', 'NEG', 'cmp1', 'GND', '#1e293b'),
        w('w16', 'cmp1', 'OUT1', 'r2', 'P1', '#22c55e'),
        w('w17', 'r2', 'P2', 'led2', 'A', '#22c55e'),
        w('w18', 'led2', 'K', 'p5', 'NEG', '#1e293b')
      ],
      sketches: {}
    },

    // ==================== 16. SPICE GEÇİCİ REJİM: RC ŞARJ/DEŞARJ & FİLTRE ====================
    {
      id: 'spice_rc_transient',
      name: '16. SPICE Geçici Rejim: RC Şarj/Deşarj + Osiloskop',
      boardLabel: 'SPICE MNA (MCU\'suz)',
      description: 'Gerçek SPICE MNA + Backward Euler geçici rejim çözücüsü: Sinyal jeneratörü (kare dalga) 1 kΩ ve 100 µF RC filtresini sürer; osiloskopta üstel şarj/deşarj eğrisini (τ = 100 ms) ve Zener 5.1V gerilim sınırlayıcıyı canlı izleyin!',
      components: [
        { id: 'gen1', type: 'signal_generator', x: 60, y: 120, rotation: 0, props: { waveform: 'square', freqHz: 1.0, ampV: 2.5, offsetV: 2.5 } },
        { id: 'gnd1', type: 'gnd_node', x: 90, y: 260, rotation: 0, props: {} },
        { id: 'r1', type: 'resistor_1k', x: 190, y: 150, rotation: 0, props: { ohms: 1000 } },
        { id: 'c1', type: 'capacitor_elec', x: 310, y: 150, rotation: 0, props: { capacitance: '100µF' } },
        { id: 'osc1', type: 'oscilloscope', x: 400, y: 90, rotation: 0, props: {} },
        { id: 'mm1', type: 'multimeter', x: 400, y: 210, rotation: 0, props: {} }
      ],
      wires: [
        w('w1', 'gen1', 'OUT', 'r1', 'P1', '#38bdf8'),
        w('w2', 'gen1', 'GND', 'gnd1', 'GND', '#1e293b'),
        w('w3', 'r1', 'P2', 'c1', 'POS', '#22c55e'),
        w('w4', 'c1', 'NEG', 'gnd1', 'GND', '#1e293b'),
        w('w5', 'c1', 'POS', 'osc1', 'CH1', '#22c55e'),
        w('w6', 'osc1', 'GND', 'gnd1', 'GND', '#1e293b'),
        w('w7', 'c1', 'POS', 'mm1', 'POS', '#eab308'),
        w('w8', 'mm1', 'NEG', 'gnd1', 'GND', '#1e293b')
      ],
      sketches: {}
    },

    // ==================== 17. İLERİ C++ OOP, TEMPLATE, İŞARETÇİ & LAMBDA ====================
    {
      id: 'uno_cpp_oop_pointers',
      name: '17. Arduino Uno: İleri C++ (class, template, işaretçi, lambda)',
      boardLabel: 'Arduino Uno R3',
      description: 'Sınıf (class), kalıtım, kurucu, this->, template<typename T>, new/delete sanal bellek işaretçileri, lambda ve try/catch kullanan modern C++ LED denetleyicisi.',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 60, y: 80, rotation: 0, props: { usbPowered: true } },
        { id: 'r1', type: 'resistor_220', x: 320, y: 120, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led_blue', x: 420, y: 110, rotation: 0, props: { color: 'blue' } }
      ],
      wires: [
        w('w1', 'uno1', 'D9', 'r1', 'P1', '#38bdf8'),
        w('w2', 'r1', 'P2', 'led1', 'A', '#38bdf8'),
        w('w3', 'led1', 'K', 'uno1', 'GND1', '#1e293b')
      ],
      sketches: mkSketch('uno1', `// İleri C++ Gösterisi: class, kalıtım, template, pointer (new/delete), lambda, try/catch
template<typename T>
T sinirla(T deger, T alt, T ust) {
  return deger < alt ? alt : (deger > ust ? ust : deger);
}

class CikisCihazi {
public:
  int pin;
  CikisCihazi(int p) : pin(p) { pinMode(this->pin, OUTPUT); }
  virtual void uygula(int seviye) { digitalWrite(this->pin, seviye > 0 ? HIGH : LOW); }
};

class PwmLed : public CikisCihazi {
public:
  int parlaklik;
  PwmLed(int p) {
    this->pin = p;
    this->parlaklik = 0;
    pinMode(this->pin, OUTPUT);
  }
  void uygula(int seviye) override {
    this->parlaklik = sinirla<int>(seviye, 0, 255);
    analogWrite(this->pin, this->parlaklik);
  }
};

PwmLed* ledPtr = nullptr;
int adimlar[4] = {40, 120, 200, 255};
int indeks = 0;

void setup() {
  Serial.begin(9600);
  ledPtr = new PwmLed(9);

  // İşaretçi aritmetiği ve lambda
  int* p = adimlar;
  auto yuzde = [&](int pwm) { return (pwm * 100) / 255; };
  Serial.print("OOP + Pointer Hazir! Ilk adim=%");
  Serial.println(yuzde(*p));
}

void loop() {
  int* p = adimlar + indeks;
  try {
    if (ledPtr == nullptr) throw "Null pointer!";
    ledPtr->uygula(*p);
    Serial.print("PWM="); Serial.println(ledPtr->parlaklik);
  } catch (String hata) {
    Serial.println(hata);
  }
  indeks = (indeks + 1) % 4;
  delay(400);
}
`)
    },

    // ==================== 18. ESP32 FREERTOS ÇİFT GÖREV & KUYRUK ====================
    {
      id: 'esp32_freertos_tasks',
      name: '18. ESP32: FreeRTOS Çift Görev (xTaskCreate + xQueue)',
      boardLabel: 'ESP32 DevKit V1',
      description: 'ESP32 üzerinde kooperatif FreeRTOS zamanlayıcısı ile iki bağımsız görev eşzamanlı çalışır: Görev-1 kırmızı LED\'i yakıp kuyruğa veri yollar, Görev-2 kuyruktan okuyup yeşil LED\'i sürer.',
      components: [
        { id: 'esp1', type: 'esp32_devkit', x: 60, y: 60, rotation: 0, props: { usbPowered: true } },
        { id: 'r1', type: 'resistor_220', x: 300, y: 110, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led', x: 400, y: 100, rotation: 0, props: { color: 'red' } },
        { id: 'r2', type: 'resistor_220', x: 300, y: 190, rotation: 0, props: { ohms: 220 } },
        { id: 'led2', type: 'led_green', x: 400, y: 180, rotation: 0, props: { color: 'green' } }
      ],
      wires: [
        w('w1', 'esp1', 'GPIO2', 'r1', 'P1', '#ef4444'),
        w('w2', 'r1', 'P2', 'led1', 'A', '#ef4444'),
        w('w3', 'led1', 'K', 'esp1', 'GND1', '#1e293b'),
        w('w4', 'esp1', 'GPIO4', 'r2', 'P1', '#22c55e'),
        w('w5', 'r2', 'P2', 'led2', 'A', '#22c55e'),
        w('w6', 'led2', 'K', 'esp1', 'GND1', '#1e293b')
      ],
      sketches: mkSketch('esp1', `#include <FreeRTOS.h>

QueueHandle_t veriKuyrugu;

void ureticiGorev(void* pvParam) {
  pinMode(2, OUTPUT);
  int sayac = 1;
  while (1) {
    digitalWrite(2, sayac % 2);
    xQueueSend(veriKuyrugu, &sayac, 0);
    Serial.print("[Gorev-1] Kuyruga gonderildi: ");
    Serial.println(sayac);
    sayac++;
    vTaskDelay(pdMS_TO_TICKS(300));
  }
}

void tuketiciGorev(void* pvParam) {
  pinMode(4, OUTPUT);
  int alinan = 0;
  while (1) {
    if (xQueueReceive(veriKuyrugu, &alinan, 0) == pdTRUE) {
      digitalWrite(4, (alinan % 2) == 0 ? HIGH : LOW);
      Serial.print("  [Gorev-2] Kuyruktan alindi: ");
      Serial.println(alinan);
    }
    vTaskDelay(pdMS_TO_TICKS(150));
  }
}

void setup() {
  Serial.begin(115200);
  veriKuyrugu = xQueueCreate(8, sizeof(int));
  xTaskCreatePinnedToCore(ureticiGorev, "Uretici", 2048, NULL, 1, NULL, 0);
  xTaskCreatePinnedToCore(tuketiciGorev, "Tuketici", 2048, NULL, 1, NULL, 1);
  Serial.println("FreeRTOS cift gorev baslatildi!");
}

void loop() {
  delay(1000);
}
`)
    },

    // ==================== 19. ARDUINO UNO: SPI + MICROSD VERİ KAYDEDİCİ ====================
    {
      id: 'uno_spi_sd_logger',
      name: '19. Arduino Uno: SPI MicroSD Kart Veri Kaydedici (SD.h)',
      boardLabel: 'Arduino Uno R3',
      description: 'DHT22 sensöründen okunan sıcaklık ve nem değerlerini SPI üzerinden MicroSD karttaki /veriler.csv dosyasına kaydeder. Sağdaki "🌐 Ağ/SD" sekmesinden kaydedilen dosyayı canlı inceleyin!',
      components: [
        { id: 'uno1', type: 'arduino_uno', x: 50, y: 80, rotation: 0, props: { usbPowered: true } },
        { id: 'sd1', type: 'sd_card_module', x: 320, y: 70, rotation: 0, props: {} },
        { id: 'dht1', type: 'dht22', x: 330, y: 200, rotation: 0, props: { temperature: 24.5, humidity: 56 } }
      ],
      wires: [
        w('w1', 'uno1', '5V', 'sd1', 'VCC', '#ef4444'),
        w('w2', 'uno1', 'GND1', 'sd1', 'GND', '#1e293b'),
        w('w3', 'uno1', 'D12', 'sd1', 'MISO', '#eab308'),
        w('w4', 'uno1', 'D11', 'sd1', 'MOSI', '#38bdf8'),
        w('w5', 'uno1', 'D13', 'sd1', 'SCK', '#a855f7'),
        w('w6', 'uno1', 'D10', 'sd1', 'CS', '#22c55e'),
        w('w7', 'uno1', '5V', 'dht1', 'VCC', '#ef4444'),
        w('w8', 'uno1', 'GND2', 'dht1', 'GND', '#1e293b'),
        w('w9', 'uno1', 'D4', 'dht1', 'DATA', '#f97316')
      ],
      sketches: mkSketch('uno1', `#include <SPI.h>
#include <SD.h>
#include <DHT.h>

DHT dht(4, DHT22);
int kayitNo = 0;

void setup() {
  Serial.begin(9600);
  SPI.begin();
  dht.begin();

  if (SD.begin(10)) {
    Serial.println("MicroSD kart hazir! /veriler.csv olusturuluyor...");
    File f = SD.open("/veriler.csv", FILE_WRITE);
    if (f) {
      f.println("no,sicaklik_C,nem_yuzde");
      f.close();
    }
  }
}

void loop() {
  kayitNo++;
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  String satir = String(kayitNo) + "," + String(t) + "," + String(h);

  File f = SD.open("/veriler.csv", FILE_APPEND);
  if (f) {
    f.println(satir);
    f.close();
    Serial.print("SD Kaydedildi -> ");
    Serial.println(satir);
  }
  delay(800);
}
`)
    },

    // ==================== 20. ESP32: WI-FI WEB SUNUCU + BLE + NVS ====================
    {
      id: 'esp32_wifi_webserver_ble',
      name: '20. ESP32: Wi-Fi Web Sunucu + BLE + Mini Tarayıcı LED Kontrolü',
      boardLabel: 'ESP32 DevKit V1',
      description: 'ESP32 üzerinde Wi-Fi AP, WebServer (lambda rotaları), Preferences (NVS) ve BLE GATT sunucusu birlikte çalışır. Sağdaki "🌐 Ağ/SD" sekmesini açıp Mini Tarayıcı\'da "Git"e tıklayarak LED\'i web sayfasından yakıp söndürün!',
      components: [
        { id: 'esp1', type: 'esp32_devkit', x: 60, y: 60, rotation: 0, props: { usbPowered: true } },
        { id: 'r1', type: 'resistor_220', x: 310, y: 120, rotation: 0, props: { ohms: 220 } },
        { id: 'led1', type: 'led_green', x: 410, y: 110, rotation: 0, props: { color: 'green' } }
      ],
      wires: [
        w('w1', 'esp1', 'GPIO2', 'r1', 'P1', '#22c55e'),
        w('w2', 'r1', 'P2', 'led1', 'A', '#22c55e'),
        w('w3', 'led1', 'K', 'esp1', 'GND1', '#1e293b')
      ],
      sketches: mkSketch('esp1', `#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <BLEDevice.h>
#include <Preferences.h>

WebServer server(80);
Preferences prefs;
BLECharacteristic* ledChar = nullptr;
bool ledDurum = false;

String sayfaOlustur() {
  String durum = ledDurum ? "ACIK" : "KAPALI";
  return "<h3>ESP32 Kontrol Paneli</h3>"
         "<p>LED Durumu: <b>" + durum + "</b></p>"
         "<a href='/led?durum=ac'>LED YAK</a>"
         "<a href='/led?durum=kapa'>LED SONDUR</a>";
}

void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);

  prefs.begin("iot", false);
  ledDurum = prefs.getBool("led", false);
  digitalWrite(2, ledDurum ? HIGH : LOW);

  WiFi.softAP("ESP32_MCUBench", "12345678");
  WiFi.begin("MCUBench_WiFi", "sifre123");
  Serial.print("Wi-Fi IP: "); Serial.println(WiFi.softAPIP());

  server.on("/", [&]() {
    server.send(200, "text/html", sayfaOlustur());
  });
  server.on("/led", [&]() {
    String d = server.arg("durum");
    ledDurum = (d == "ac");
    digitalWrite(2, ledDurum ? HIGH : LOW);
    prefs.putBool("led", ledDurum);
    if (ledChar != nullptr) {
      ledChar->setValue(ledDurum ? "ACIK" : "KAPALI");
      ledChar->notify();
    }
    Serial.print("Web komutu: LED -> "); Serial.println(ledDurum ? "ACIK" : "KAPALI");
    server.send(200, "text/html", sayfaOlustur());
  });
  server.begin();

  // Sanal BLE GATT servisi
  BLEDevice::init("ESP32_MCUBench_BLE");
  BLEServer* bleSrv = BLEDevice::createServer();
  BLEService* svc = bleSrv->createService("1815");
  ledChar = svc->createCharacteristic("2A56", BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_NOTIFY);
  ledChar->setValue(ledDurum ? "ACIK" : "KAPALI");
  svc->start();
  BLEDevice::startAdvertising();

  // Çevrimdışı mock REST testi
  HTTPClient http;
  http.begin("http://api.local/weather");
  int kod = http.GET();
  Serial.print("Mock HTTP "); Serial.print(kod); Serial.print(": "); Serial.println(http.getString());
  http.end();
}

void loop() {
  server.handleClient();
  delay(100);
}
`)
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
