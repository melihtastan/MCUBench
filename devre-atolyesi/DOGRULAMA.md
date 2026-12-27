# MCUBench — Doğrulama, Test Sonuçları ve Dürüst Destek Matrisi

Bu belge, **MCUBench** uygulamasının otomatik Node.js test sonuçlarını, gerçek tarayıcı doğrulama kanıtlarını ve hangi kart, dil özelliği, SPICE modeli, entegre ve kütüphanelerin **gerçekten çalıştığını / hangilerinin sınırda kaldığını** dürüstçe raporlar.

---

## 🧪 1. Otomatik Node.js Test Sonuçları

Komut: `node devre-atolyesi/tests/run-tests.mjs`

- **Toplam Test:** **72**
- **Geçen:** **72** (`[PASS]`)
- **Başarısız:** **0**

### Doğrulanan 11 Test Grubu
1. **Katalog ve Parça Doğrulama (3 test):** 103 parça kaydı, 9 MCU kartı, tüm SVG sembol üretimi, 10 px ızgara pinleri, direnç renk kodu hesaplayıcı.
2. **Breadboard, Netlist, ERC ve Kayıt (4 test):** 830 delikli breadboard iç bağlantıları, 7 ERC kuralı, JSON kaydet/yükle gidiş-dönüş bütünlüğü.
3. **Mikrodenetleyici Kod Motoru & Temel Dil (5 test):** `setup()`/`loop()`, `delay()`/`millis()`, döngüler/fonksiyonlar/özyineleme/`String`, çift yönlü `Serial`, satır numaralı hatalar (`asm` ve bilinmeyen `#include` dahil), USB güç kilidi.
4. **İlk 11 Örnek + Diğer 4 Kart + Ek Kütüphaneler (14 test):** Uno, ESP32, ESP8266, ESP32-C3, ESP32-S3, Pico, Blue Pill; `NewPing`, `SoftwareSerial`, `Stepper`, paralel `LiquidCrystal.h`.
5. **VM Stres Testleri (5 test):** `struct`, `attachInterrupt`/`detachInterrupt`, `EEPROM.h`, çoklu sekme `#include "yardimci.h"` + parametreli `#define`, ESP32 LEDC v2/v3 ve `GPIO34` uyarısı.
6. **Ek Donanım Kütüphaneleri (1 test):** `Keypad.h`, `MPU6050.h`, `OneWire`/`DallasTemperature.h`, `TM1637Display.h`.
7. **Analog/Dijital Entegreler (3 test):** `L298N`, `A4988`, `PC817`, `5V↔3.3V` seviye dönüştürücü, `LM358`, `DIP-4`.
8. **Örnek 12–15, 4-Açı Döndürme ve Kenar Durumları (15 test):** WS2812B, 74HC595, ESP32 I2C tarayıcı + BMP280, kodsuz NE555 + LM393, tüm 20 örnekte NaN-siz netlist/simülasyon, PNP/P-MOS, Rotary Encoder, Multimetre/Osiloskop, `OVERVOLTAGE_3V3`.
9. **SPICE MNA Geçici Rejim, İleri C++, FreeRTOS, SD/SPI ve Sanal Wi-Fi/BLE (8 test):**
   - SPICE MNA RC şarj eğrisi ($\tau = 100\text{ ms}$, teorik $3.1606\text{ V}$'a karşı $3.1492\text{ V}$ — **%0.36 doğruluk!**)
   - SPICE MNA RL bobin adım tepkisi ($\tau = L/R$) + Zener `5.1V` ters kırılımı + Schottky `0.3V` düşümü
   - C++ `class`, tekli kalıtım, kurucu, yıkıcı, `this->`, `template<typename T>`
   - Sanal bellek işaretçileri (`&`, `*`, `ptr++`, `new[]`, `delete[]`, `nullptr` ve use-after-free çalışma zamanı koruması)
   - `lambda`, `try`/`catch`/`throw`, `goto`/`label`
   - `SPI.h`, `SD.h`, `SPIFFS.h`, `LittleFS.h` ve `Preferences.h` (NVS)
   - `FreeRTOS.h` (`xTaskCreatePinnedToCore`, `vTaskDelay`, `xQueueSend`/`Receive`, `xSemaphoreCreateMutex`)
   - `WiFi.h` + `WebServer.h` + `HTTPClient.h` (echo/weather) + `BLEDevice.h` GATT etkileşimi
10. **Yeni Örnekler (16–20) ve 103 Parça Doğrulaması (6 test):** Örnek 16 (SPICE RC + Osiloskop), Örnek 17 (Uno İleri C++ OOP + Pointer + Lambda), Örnek 18 (ESP32 FreeRTOS Çift Görev), Örnek 19 (Uno SPI MicroSD `/veriler.csv`), Örnek 20 (ESP32 Wi-Fi WebServer + BLE + Mini Tarayıcı LED yakma).
11. **V1.2 QA Regresyonları ve Çoklu Proje Deposu (8 test):** LM358 negatif geri besleme (`2.50V`), bobin akım doyumu, `0Ω` direnç, RGB LED Common Anode ERC, `Serial.print(float, 2)` vs `BIN`, `tone(pin, freq, duration)`, fonksiyonlar arası `try/catch`, temel sınıf kurucu listesi & iç içe `struct`, `DA.ProjectStore` CRUD + canlı SVG önizleme.

---

## 📊 2. Dürüst Destek Matrisi

### A. Mikrodenetleyici Kartları (9 / 9 Çalışır)

| Kart | Mantık | ADC | `LED_BUILTIN` | Durum |
| :--- | :---: | :---: | :---: | :--- |
| **Arduino Uno R3** | 5 V | 10-bit | `13` | Tam çalışır (Örnek 1–6, 10–13, 17, 19 + tarayıcı) |
| **Arduino Nano** | 5 V | 10-bit | `13` | Tam çalışır |
| **Arduino Mega 2560** | 5 V | 10-bit | `13` | Tam çalışır |
| **ESP32 DevKit V1 (30 Pin)** | 3.3 V | 12-bit | `2` | Tam çalışır (Örnek 7, 8, 14, 18, 20 + FreeRTOS + Wi-Fi/BLE + tarayıcı) |
| **ESP32-C3 SuperMini** | 3.3 V | 12-bit | `8` | Tam çalışır |
| **ESP32-S3 DevKitC-1** | 3.3 V | 12-bit | `21` | Tam çalışır |
| **ESP8266 NodeMCU** | 3.3 V | 10-bit | `2` (`D4`) | Tam çalışır (Örnek 9 + `ESP8266WiFi`/`ESP8266WebServer` + tarayıcı) |
| **Raspberry Pi Pico** | 3.3 V | 12-bit | `25` | Tam çalışır |
| **STM32 Blue Pill** | 3.3 V | 12-bit | `PC13` | Tam çalışır |

### B. Desteklenen C++ Dil Özellikleri & API'ler

- **Dil:** Yorumlar, `#define` (sabit + parametreli makro), `#include "dosya.h"`, `typedef`, `using namespace`, `const`, `static`, `auto`, tüm temel sayısal/mantıksal türler, `String`, 1D/2D diziler, **`struct`**, **`class`** (kurucu, başlatma listesi, yıkıcı, `public`/`private`/`protected`, `this->`, tekli kalıtım, `virtual`/`override`, statik metot `::`), **temel `template<typename T>`**, **sanal bellek işaretçileri** (`&`, `*`, `->`, `p[i]`, `p++`, dizi-işaretçi bozunması `arr + i`, `new`/`delete`, `new[]`/`delete[]`, `malloc`/`calloc`/`free`, `nullptr`), **`lambda`** (`[&](...){...}`), **`try`/`catch`/`throw`**, **`goto`/`label`**, ham metin `R"(...)"`.
- **Arduino / ESP / RTOS API:** `pinMode`, `digitalWrite`, `digitalRead`, `analogRead`, `analogWrite`, `shiftOut`, `pulseIn`, `tone`/`noTone`, `delay`/`delayMicroseconds`, `millis`/`micros`, `attachInterrupt`/`detachInterrupt` (fonksiyon + lambda), ESP32 `ledcSetup`/`ledcAttachPin`/`ledcAttach`/`ledcWrite`, `Serial`, `FreeRTOS` (`xTaskCreate`, `xTaskCreatePinnedToCore`, `vTaskDelay`, `vTaskDelete`, `pdMS_TO_TICKS`, `xTaskGetTickCount`, `xQueueCreate`/`Send`/`Receive`, `xSemaphoreCreateMutex`/`Binary`/`Take`/`Give`), C dize yardımcıları (`strlen`, `strcmp`, `atoi`, `atof`).

### C. Desteklenen 47 Başlık (`DA.SUPPORTED_LIBRARIES`)

| Grup | Başlıklar |
| :--- | :--- |
| **Çekirdek (7)** | `Arduino.h`, `math.h`, `stdint.h`, `stdbool.h`, `stdlib.h`, `string.h`, `stdio.h` (+ yerel `.h` sekmeleri) |
| **Ekran, LED & Motor (9)** | `Servo.h`, `ESP32Servo.h`, `Stepper.h`, `LiquidCrystal.h`, `LiquidCrystal_I2C.h`, `Adafruit_GFX.h`, `Adafruit_SSD1306.h`, `Adafruit_NeoPixel.h`, `TM1637Display.h` |
| **Sensör & Seri (11)** | `DHT.h`, `NewPing.h`, `Ultrasonic.h`, `Wire.h` (gerçek I2C tarayıcı), `SoftwareSerial.h`, `EEPROM.h`, `Keypad.h`, `Adafruit_BMP280.h`, `MPU6050.h`, `OneWire.h`, `DallasTemperature.h` |
| **SPI, Dosya Sistemi & FreeRTOS (11)** | `SPI.h`, `FS.h`, `SD.h`, `SPIFFS.h`, `LittleFS.h`, `Preferences.h`, `FreeRTOS.h`, `freertos/FreeRTOS.h`, `freertos/task.h`, `freertos/queue.h`, `freertos/semphr.h` |
| **Sanal Wi-Fi, Web, HTTP & BLE (9)** | `WiFi.h`, `ESP8266WiFi.h`, `WebServer.h`, `ESP8266WebServer.h`, `HTTPClient.h`, `BLEDevice.h`, `BLEServer.h`, `BLEUtils.h`, `BLE2902.h` |

### D. Gerçekten Kalan Sınırlar (Şeffaf Beyan)

- **Ham Makine Kodu (`asm` / `__asm__`) & Saat Çevrimi CPU Emülasyonu:** Tek dosya çevrimdışı mimaride yüzlerce MB'lık `avr-gcc`/`xtensa-gcc` gömülü olmadığından, satır içi assembly (`asm`) ve saat çevrimi hassasiyetinde donanım register/kesme emülasyonu desteklenmez (`asm`, `union`, `friend` ve tanımsız `#include` satır numaralı Türkçe hata üretir).
- **Sanal Wi-Fi/BLE vs. Fiziksel Radyo:** `WiFi.h`/`WebServer.h`/`HTTPClient.h`/`BLEDevice.h` harici ağa istek atmaz; tüm trafik stüdyo içindeki **Dahili Mini Tarayıcı**, **Mock REST (`http://api.local/...`)** ve **Sanal BLE GATT Tarayıcısı** içinde çevrimdışı çalışır.
- **FreeRTOS & SPICE Sınırları:** FreeRTOS kooperatif zamanlayıcıdır (gerçek çift çekirdekli preemptive donanım kesmesi değildir). SPICE MNA motoru RC/RL/RLC geçici rejimini, diyot/Zener/Schottky/LED/BJT/MOSFET davranışını gerçek matris çözümüyle çözer; RF/GHz parazitik veya kristal osilatör faz gürültüsü modellemez.

---

## 📸 3. Gerçek Tarayıcı E2E Doğrulaması

Başsız tarayıcıda **1440×900** çözünürlükte doğrulandı: **0 konsol hatası**, **0 kaynak/404 hatası**, Ana Ekran (`Projelerim`) açık/koyu tema geçişi, üst araç çubuğu ve 5 sağ panel sekmesi (`Özellik`, `Etki`, `🌐 Ağ/SD`, `Net`, `Uyarı`) tek satırda taşmasız.

| # | Dosya | Doğrulanan Senaryo |
| :-: | :--- | :--- |
| 1 | `screenshots/01_uno_blink_serial.png` | Arduino Uno Blink + 830 Breadboard + Seri Monitör (0 ERC uyarısı) |
| 2 | `screenshots/02_uno_buton_led.png` | Arduino Uno Buton ile LED (Etki Paneli canlı etkileşim) |
| 3 | `screenshots/03_esp32_dht22_oled.png` | ESP32 DHT22 + OLED SSD1306 + Seri Monitör |
| 4 | `screenshots/04_esp8266_role.png` | ESP8266 NodeMCU Buton + Röle (`ÇEKTİ (NO)`) + yük LED |
| 5 | `screenshots/05_sozdizimi_hatasi.png` | Satır numaralı Türkçe sözdizimi hatası ve kırmızı satır vurgusu |
| 6 | `screenshots/06_yenileme_kalicilik.png` | Sayfa yenileme (`F5`) sonrası `localStorage` kalıcılığı |
| 7 | `screenshots/09_esp32_i2c_bmp280.png` | ESP32 Gerçek `Wire.h` I2C Tarayıcı (`0x3C`, `0x76`) + BMP280 + OLED |
| 8 | `screenshots/10_kodsuz_555_lm393_prob.png` | Kodsuz NE555 + LM393 + Etki Paneli + canlı hover prob balonu |
| 9 | `screenshots/11_spice_rc_osiloskop.png` | **SPICE MNA Geçici Rejim:** Sinyal Jeneratörü + 1 kΩ / 100 µF RC üstel şarj/deşarj dalgası Osiloskopta |
| 10 | `screenshots/12_esp32_webserver_ble_lab.png` | **ESP32 Wi-Fi WebServer + BLE Lab:** Mini Tarayıcı'da `LED YAK` tıklamasıyla breadboard LED'i yanar ve BLE `2A56` güncellenir |
| 11 | `screenshots/13_sd_logger_vfs.png` | **Arduino Uno SPI MicroSD Kaydedici:** `🌐 Ağ/SD` sekmesinde canlı `/veriler.csv` dosyası ve DHT22 satırları |
