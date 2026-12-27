# Devre Atölyesi — Pinout, I2C ve Entegre Doğrulama Kaynakları

Bu belge, **Devre Atölyesi** kataloğundaki 9 mikrodenetleyici kartının pin dizilim kaynaklarını, piyasadaki varyant / şüpheli pin farklarını, standart I2C adreslerini ve simüle edilen entegre referanslarını açıkça belgeler.

---

## 📌 1. Mikrodenetleyici Kartları Pinout Kaynakları ve Varyant Notları

| Kart | Temel Kaynak | Varyant / Şüpheli Pin Notu |
| :--- | :--- | :--- |
| **Arduino Uno R3** | Resmi Arduino Uno R3 şematiği ve ATmega328P datasheet | Standart: `D0–D13`, `A0–A5`, PWM: `3, 5, 6, 9, 10, 11`, I2C: `A4/A5`, `LED_BUILTIN = 13`. |
| **Arduino Nano** | Resmi Arduino Nano V3 şematiği (ATmega328P) | `A6` ve `A7` gerçek donanımda yalnızca analog giriş olarak kullanılır; dijital çıkış desteklemez. |
| **Arduino Mega 2560** | Resmi Arduino Mega 2560 Rev3 şematiği (ATmega2560) | Tuval okunabilirliği için temel dijital, PWM, analog (`A0–A15`), UART ve I2C (`20/21`) başlıkları düzenlenmiştir. |
| **ESP32 DevKit V1 (30 Pin)** | Espressif ESP32-WROOM-32 datasheet & DOIT DevKit V1 30-pin şeması | **Varyant notu:** Piyasada 30-pin ve 38-pin DevKit klonları bulunur; bu kart yaygın **30-pin DOIT DevKit V1** dizilimini kullanır (`GPIO34–39` yalnızca giriş, dahili LED `GPIO2`). |
| **ESP32-C3 SuperMini** | Espressif ESP32-C3 datasheet & yaygın SuperMini 16-pin kart şeması | **Şüpheli/varyant notu:** Üreticiden üreticiye dahili LED `GPIO8` üzerinde aktif-düşük veya aktif-yüksek olabilmektedir; burada yaygın `GPIO8` eşlemesi kullanılmıştır. |
| **ESP32-S3 DevKitC-1** | Espressif ESP32-S3-DevKitC-1 resmi pinout kılavuzu | **Varyant notu:** Resmi kartta dahili adreslenebilir RGB LED `GPIO48` (v1.0) veya `GPIO38` (v1.1) üzerindedir; dijital `LED_BUILTIN` test kolaylığı için `GPIO21` olarak tanımlanmıştır. |
| **ESP8266 NodeMCU** | NodeMCU v1.0 (Amica / LoLin) & ESP-12E pinout | `D0–D8` → `GPIO16, 5, 4, 0, 2, 14, 12, 13, 15`; `D4 (GPIO2)` dahili LED aktif-düşüktür. |
| **Raspberry Pi Pico** | Raspberry Pi RP2040 & Pico resmi datasheet | 40-pin DIP başlık (`GP0–GP28`, `ADC0–ADC2`: `GP26–GP28`, dahili LED `GP25`; Pico W varyantı Wi-Fi çipi üzerinden sürdüğü için burada standart Pico referans alınmıştır). |
| **STM32 Blue Pill** | STMicroelectronics STM32F103C8T6 datasheet & Blue Pill şeması | Dahili kullanıcı LED'i `PC13` üzerinde aktif-düşük çalışır. |

---

## 🔗 2. Standart I2C Cihaz Adresleri

`Wire.h` I2C tarayıcısı ve sensör/ekran kütüphaneleri aşağıdaki yaygın modül adreslerini kullanır:

- **`0x27`** (alternatif `0x3F`): PCF8574 tabanlı I2C LCD 16x2 adaptörü
- **`0x3C`** (alternatif `0x3D`): SSD1306 128x64 I2C OLED ekran
- **`0x68`** (AD0=GND): MPU6050 6-eksen IMU (ivmeölçer & jiroskop)
- **`0x76`** (SDO=GND, alternatif `0x77`): Bosch BMP280 basınç ve sıcaklık sensörü

---

## ⚡ 3. Simüle Edilen Entegre ve Modül Referansları

- **NE555** (TI/Signetics DIP-8): `1:GND, 2:TRIG, 3:OUT, 4:RESET, 5:CTRL, 6:THRS, 7:DISCH, 8:VCC` — Astable osilatör davranışsal modeli.
- **LM393** (TI DIP-8): Çift gerilim karşılaştırıcı (`OUT1/2`, `IN1-/IN1+`, `IN2-/IN2+`, `VCC`, `GND`).
- **LM358** (TI DIP-8): Çift işlemsel yükselteç (`OUT1/2`, `IN1-/IN1+`, `IN2-/IN2+`, `VCC`, `GND`).
- **74HC595** (TI/Nexperia DIP-16): 8-bit seri giriş / paralel çıkış shift register (`DS`, `SHCP`, `STCP`, `OE`, `MR`, `Q0–Q7`, `Q7'`).
- **L298N** (STMicroelectronics modülü): Çift tam H-köprüsü motor sürücü (`ENA/ENB`, `IN1–IN4`, `OUT1–OUT4`, `12V`, `5V`, `GND`).
- **A4988** (Allegro / Pololu StepStick): `STEP`/`DIR`/`EN` pinleriyle bipolar step motor sürücüsü.
- **PC817** (Sharp DIP-4): LED anot/katot ve fototransistör kollektör/emetör optokuplör.
- **TM1637** (Titan Micro): `CLK`/`DIO` 2-telli 4 haneli 7-segment ekran sürücüsü.
- **WS2812B** (Worldsemi): Tek hatlı adreslenebilir RGB LED (tekil ve 8'li şerit).
