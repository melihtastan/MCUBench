# Devre Atölyesi — Çevrimdışı SPICE, 3D & Arduino/ESP Tasarım Stüdyosu

**Devre Atölyesi**, mekatronik ve elektronik öğrencilerinin tamamen çevrimdışı olarak breadboard üzerinde devre kurabildiği, gerçek **SPICE MNA geçici rejim (RC/RL/diyot/Zener)** simülasyonu çalıştırabildiği, ileri C++ / Arduino / ESP32 / FreeRTOS / Wi-Fi / BLE / SD kodları yazıp devrenin üzerinde canlı test edebildiği ve devreyi **2D şematik** ile **3D masaüstü görünümünde** inceleyebildiği, kurulum ve derleme gerektirmeyen Türkçe bir devre tasarım stüdyosudur.

- **Sıfır Bağımlılık & Tam Çevrimdışı:** `devre-atolyesi/index.html` dosyasına çift tıklanarak doğrudan tarayıcıda açılır. Harici CDN, kütüphane indirme, derleme adımı veya internet isteği yoktur. Tüm 2D parça sembolleri inline SVG, 3D masaüstü görünümü saf HTML5 Canvas 2D perspektif projeksiyon ile çizilir.
- **Node.js Gerektirmez:** Uygulama tarayıcıda tek başına çalışır; Node.js yalnızca isteğe bağlı otomatik test paketini (`node devre-atolyesi/tests/run-tests.mjs`) çalıştırmak için kullanılır.

---

## 📋 Temel Özellikler

- **Sonsuz 2D SVG Tuval & Akıllı Breadboard:** Yakınlaştırma, kaydırma, 10 px ızgara yapışma, `0°/90°/180°/270°` ızgara-uyumlu döndürme, çoklu seçim, kopyala/çoğalt/yapıştır, geri al/yinele, köşeli/eğri renkli kablolar, net vurgulama, **830/400/170 delikli breadboard** ve **canlı hover gerilim/PWM prob balonu (`#probe-tooltip`)**.
- **⚡ Gerçek SPICE MNA & Geçici Rejim Çözücü (`js/spice-solver.js`):** Kısmi pivotlamalı Gauss eliminasyonu, Newton-Raphson doğrusal olmayan çözücü ve alt-adımlı Backward Euler zaman entegrasyonu ile:
  - Gerçek Kirchhoff (KCL/KVL) düğüm gerilimleri ve dal akımları (mA)
  - **RC / RL / RLC geçici rejim:** Kondansatör üstel şarj/deşarj ($\tau = RC$), bobin akım yükselmesi ($\tau = L/R$) ve **Sinyal Jeneratörü (Sinüs/Kare/Üçgen)** ile Osiloskopta canlı dalga formları
  - **Doğrusal olmayan yarı iletkenler:** 1N4007 (`0.7V`), Schottky (`0.3V`), Zener ters kırılımı (`5.1V`), LED I-V eğrisi, NPN/PNP BJT, N-MOS/P-MOS ve op-amp/karşılaştırıcılar
- **🧊 3D Masaüstü ve Bileşen Görünümü (`js/view3d.js`):** Üst çubuktaki `🧊 3D` düğmesiyle WebGL/CDN olmadan saf Canvas 2D perspektif 3D görünüme geçiş; orbit/pan/zoom, kamera presetleri, parlayan LED'ler, 4 bantlı dirençler, dönen servo/motor, canlı OLED/LCD/WS2812B ve 3D parabolik kablolar.
- **İleri C++ & Sanal Bellek Motoru (`js/mcu-lang.js`, `js/mcu-runtime.js`):**
  - `class` (kurucu, yıkıcı, `public`/`private`, `this->`, tekli kalıtım ve `override`), temel `template<typename T>`, sanal bellek işaretçileri (`&`, `*`, `->`, `ptr++`, `p[i]`, `new`/`delete`, `malloc`/`free`, `nullptr` ve serbest bırakılmış bellek koruması), `lambda`, `try`/`catch`/`throw`, `goto`/`label`, `typedef`, `struct`, parametreli `#define` ve çoklu `.ino`/`.h` sekmeleri.
- **🌐 Sanal Ağ, Mini Tarayıcı, BLE ve SD/NVS Laboratuvarı (`js/virtual-peripherals.js`, `🌐 Ağ/SD` sekmesi):**
  - **Dahili Mini Web Tarayıcı:** ESP32/ESP8266 `WebServer` HTML sayfasını (`http://192.168.4.1/`) stüdyo içinde canlı açar; sayfadaki bağlantılara tıklandığında devredeki LED/röle anında tetiklenir! Çevrimdışı `HTTPClient` için dahili `http://api.local/weather`, `/status`, `/time`, `/echo` mock uç noktaları içerir.
  - **Sanal BLE Tarayıcı (GATT):** `BLEDevice` servis ve karakteristiklerini canlı görüntüler, istemciden değer yazma (`onWrite` tetikleme) ve `notify()` günlüğü sunar.
  - **Sanal Dosya Sistemi & NVS Gezgini:** `SD.h`, `SPIFFS.h`, `LittleFS.h` dosyalarını ve `Preferences.h` NVS anahtarlarını canlı izleme ve sıfırlama.
  - **Kooperatif `FreeRTOS.h`:** `xTaskCreate`/`xTaskCreatePinnedToCore`, `vTaskDelay`, `vTaskDelete`, `xQueueCreate`/`Send`/`Receive`, `xSemaphoreCreateMutex`/`Take`/`Give`.
- **7 Kuralı Kapsayan ERC:** `SHORT_CIRCUIT`, `VOLTAGE_CONFLICT`, `OVERVOLTAGE_3V3`, `LED_NO_RESISTOR`, `LED_REVERSED`, `FLOATING_INPUT` ve `OUTPUT_CONTENTION`.

---

## 📚 Malzeme Kütüphanesi (Toplam 103 Parça Kaydı)

| Kategori | Adet | Başlıca Parçalar |
| :--- | :---: | :--- |
| **Kartlar (`boards`)** | **9** | Arduino Uno R3, Nano, Mega 2560, ESP32 DevKit V1 (30 Pin), ESP32-C3 SuperMini, ESP32-S3 DevKitC-1, ESP8266 NodeMCU, Raspberry Pi Pico, STM32 Blue Pill |
| **Breadboard (`breadboard`)** | **3** | 830 Delikli (Tam Boy), 400 Delikli (Yarım Boy), 170 Delikli (Mini) |
| **Çıkışlar (`outputs`)** | **25** | LED'ler, RGB LED, 7-Segment, TM1637, Aktif/Pasif Buzzer, 1/2 Kanallı Röle, DC Motor, SG90/MG996R Servo, NEMA17/28BYJ-48 Step, A4988, ULN2003, L298N, LCD 16x2 (I2C/Paralel), OLED SSD1306, WS2812B Tekil & 8'li Şerit, Titreşim Motoru |
| **Sensörler & Modüller (`sensors`)** | **28** | DHT11, DHT22, HC-SR04, PIR, LDR, Potansiyometre, Trimpot, IR, Alev, Toprak Nemi, MQ-2, MQ-135, Yağmur, Su Seviyesi, Ses, Hall, LM35, BMP280, MPU6050, DS18B20, Joystick, 4x4 Tuş Takımı, Rotary Encoder, Eğim, Reed, FSR, NTC, **MicroSD Kart Modülü (SPI)** |
| **Pasif & Diyot (`passives`)** | **12** | Dirençler (renk kodlu), Seramik & Elektrolitik Kondansatör (SPICE), Bobin (SPICE), 1N4007, 1N5819 Schottky, 5.1V Zener Diyot, 16 MHz Kristal, 500 mA Sigorta |
| **Yarı İletken & Entegre (`semiconductors`)** | **13** | 2N2222, 2N2907, IRF540N, IRF9540, 7805, LM317, AMS1117-3.3, LM358, NE555, LM393, 5V↔3.3V Seviye Dönüştürücü, PC817 Optokuplör, 74HC595 Shift Register |
| **Anahtar, Güç & Ölçüm (`controls_power`)** | **13** | Push Buton, Slide/Toggle/DIP-4 Anahtar, Jumper Köprü, 5V/3.3V Güç, 9V/18650 Pil, GND, Multimetre, Osiloskop, **Sinyal Jeneratörü (Sinüs/Kare/Üçgen)** |
| **TOPLAM** | **103** | Tümü 10 px ızgara pinli, inline SVG sembollü ve arama indeksli |

---

## ⌨️ Kullanım ve Klavye Kısayolları

- **Gezinme:** Fare tekerleği (Zoom), `Space + Sürükle` veya orta tuş (2D Pan); 3D görünümde sol sürükle (Orbit), sağ/Shift sürükle (Pan).
- **Düzenleme:** `R` (90° döndür), `Shift + Tık` / çerçeve (çoklu seçim), `Ctrl+C`/`V`/`D`, `Delete`/`Backspace`, `Ctrl+Z`/`Y`, `Esc` (iptal).
- **Çalıştırma:** `▶ Başlat` (simülasyon + kod), `🧊 3D` (3D görünüm), sağda `🌐 Ağ/SD` sekmesi (Mini Tarayıcı, BLE ve SD/NVS Gezgini).

---

## 🏗️ Mimari ve Dosya Yapısı

| Dosya | Sorumluluk |
| :--- | :--- |
| `index.html` | Uygulama iskeleti, inline SVG favicon, 2D SVG tuval, 3D overlay, `🌐 Ağ/SD` sekmesi |
| `css/styles.css` | Koyu stüdyo teması, 3D HUD, prob balonu ve Sanal Ağ/BLE/SD laboratuvar stilleri |
| `js/utils.js` | `DA` ad alanı, 10 px ızgara, 4-açı döndürme, direnç renk kodu, Türkçe arama |
| `js/breadboard.js` | 830 / 400 / 170 delikli breadboard delik koordinatları ve iç bağlantılar |
| `js/catalog-boards.js` | 9 MCU kartının pinout, ADC, PWM, I2C ve `LED_BUILTIN` tanımları |
| `js/catalog-components.js` | 94 bileşenin kayıt şeması, inline SVG ve etkileşim kontrolleri |
| `js/netlist.js` | Union-Find netlist çıkarımı + 7 ERC kuralı |
| `js/spice-solver.js` | **SPICE MNA matris çözücü + Newton-Raphson + Backward Euler geçici rejim motoru** |
| `js/simulator.js` | SPICE MNA köprüsü, aktif entegre/sensör/aktüatör modelleri ve Osiloskop/Multimetre |
| `js/mcu-lang.js` | Önişlemci, lexer, `class`/`template`/işaretçi/`lambda`/`try-catch`/`goto` destekli C++ AST ayrıştırıcı |
| `js/virtual-peripherals.js` | Sanal Dosya Sistemi (`SD`/`SPIFFS`/`LittleFS`/`NVS`), Sanal Wi-Fi/WebServer/HTTP ve BLE GATT motoru |
| `js/mcu-runtime.js` | Kooperatif C++ sanal makinesi (`McuVM`), sanal bellek, FreeRTOS görev zamanlayıcı ve 47 başlık köprüsü |
| `js/canvas.js` | 2D SVG tuval, kablolama, çoklu seçim, canlı tıklama ve `#probe-tooltip` |
| `js/view3d.js` | Saf Canvas 2D perspektif 3D masaüstü görünümü (`DA.Workbench3DView`) |
| `js/editor.js` | Çok sekmeli `.ino`/`.h` editör, sözdizimi renklendirme, hata konsolu ve Seri Monitör |
| `js/storage.js` | `localStorage` otomatik kayıt, JSON/SVG/PNG dışa aktarma |
| `js/examples.js` | 20 adet doğrulanmış, kablolanmış ve çalışan örnek devre |
| `js/app.js` | Ana stüdyo denetleyicisi ve `🌐 Ağ/SD` Mini Tarayıcı / BLE / SD arayüzü |
| `tests/run-tests.mjs` | Node.js ile çalışan 65 maddelik otomatik doğrulama paketi |

---

## 🧩 Yeni Bileşen Ekleme Rehberi

`js/catalog-components.js` içine `DA.registerComponent({ type, name, category, width, height, pins, defaultProps, propSchema, svg })` ile tek kayıt eklemek yeterlidir (`width`, `height` ve pin `x`/`y` değerleri 10'un katı olmalıdır).

---

## 🚀 Hazır Örnek Devreler (20 Adet)

1. **Arduino Uno:** LED Yakma + 830 Breadboard + Seri Monitör
2. **Arduino Uno:** Buton ile LED Kontrolü
3. **Arduino Uno:** Potansiyometre ile PWM LED (+ Osiloskop)
4. **Arduino Uno:** LDR Gece Lambası + Seri Monitör
5. **Arduino Uno:** HC-SR04 Mesafe + Pasif Buzzer Park Sensörü
6. **Arduino Uno:** Potansiyometre ile Servo Motor (`Servo.h`)
7. **ESP32:** DHT22 + OLED SSD1306 + Seri Monitör
8. **ESP32:** LED Yakma + 12-Bit Potansiyometre
9. **ESP8266 NodeMCU:** Buton + Röle + Seri Monitör
10. **Arduino Uno:** Transistörlü DC Motor Sürücü (2N2222)
11. **Arduino Uno:** I2C LCD 16x2 + DHT11 Hava İstasyonu
12. **Arduino Uno:** WS2812B 8'li NeoPixel Gökkuşağı (`Adafruit_NeoPixel.h`)
13. **Arduino Uno:** 74HC595 Shift Register + 4 LED (`shiftOut`)
14. **ESP32:** Gerçek I2C Tarayıcı (`0x3C`, `0x76`) + BMP280 + OLED (`struct`)
15. **Kodsuz Saf Elektronik:** NE555 Flaşör + LM393 Karşılaştırıcı
16. **SPICE Geçici Rejim:** RC Şarj/Deşarj ($\tau = 100\text{ ms}$) + Sinyal Jeneratörü + Osiloskop
17. **Arduino Uno İleri C++:** `class`, kalıtım, `template`, `new`/`*`/`->` işaretçi, `lambda`, `try`/`catch`
18. **ESP32 FreeRTOS:** Çift Görev (`xTaskCreatePinnedToCore` + `xQueueSend`/`Receive`) + 2 LED
19. **Arduino Uno SPI MicroSD:** `SPI.h` + `SD.h` + DHT22 `/veriler.csv` Veri Kaydedici
20. **ESP32 Wi-Fi Web Sunucu + BLE + NVS:** Dahili Mini Tarayıcıdan Canlı LED Kontrolü

---

## ⚠️ Bilinen Sınırlar (Dürüstçe)

- **Ham Makine Kodu / Derleyici Sınırı:** Çevrimdışı tek `index.html` mimarisinde `avr-gcc`/`xtensa-gcc` gömülü olmadığından, saat çevrimi hassasiyetinde AVR/Xtensa/ARM makine kodu emülasyonu ve satır içi assembly (`asm` / `__asm__`) desteklenmez (`asm` kullanıldığında satır numaralı Türkçe hata verilir). Ayrıca `union` ve `friend` anahtar kelimeleri desteklenmez.
- **Sanal Radyo & Çevrimdışı Ağ Sınırı:** `WiFi.h`, `WebServer.h`, `HTTPClient.h` ve `BLEDevice.h` harici internete çıkmadan stüdyo içindeki **Sanal Ağ, Dahili Mini Tarayıcı, Mock REST (`http://api.local/...`) ve Sanal BLE GATT Tarayıcısı** üzerinden çalışır; gerçek 2.4 GHz radyo yayını yapmaz.
- **FreeRTOS & SPICE Kapsamı:** FreeRTOS görevleri deterministik kooperatif zamanlama ile çalışır (gerçek çift çekirdekli preemptive donanım kesmesi değildir). SPICE MNA çözücüsü RC/RL/RLC geçici rejimini, diyot/LED/Zener ve BJT/MOSFET davranışını gerçek matris çözümüyle hesaplar ancak GHz/RF parazitik modelleme veya kristal osilatör faz gürültüsü içermez.

Detaylı destek matrisi ve 13 tarayıcı doğrulama ekran görüntüsü için [`DOGRULAMA.md`](DOGRULAMA.md), pinout kaynakları için [`KAYNAKLAR.md`](KAYNAKLAR.md) dosyasına bakın.

---

## 🧪 Otomatik Test Komutu

```bash
node devre-atolyesi/tests/run-tests.mjs
```
