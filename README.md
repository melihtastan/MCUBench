# MCUBench

Tamamen çevrimdışı, kurulum ve derleme gerektirmeyen, Türkçe elektronik devre tasarım, SPICE geçici rejim ve mikrodenetleyici simülasyon stüdyosu (`devre-atolyesi/`).

- **Özellik Özeti:** **Ana Ekran (Projelerim)** ile tarayıcıda kişiye özel çoklu proje yönetimi, **103 parça kataloğu** (9 MCU kartı + 94 bileşen), 830 delikli breadboard, **gerçek SPICE MNA geçici rejim çözücüsü** (RC/RL/diyot/Zener/BJT/MOSFET), 2D SVG tuval, canlı prob balonu, Aydınlık CAD + Nötr Karbon Koyu tema, sağ tarafta Tinkercad tarzı kod paneli, ileri C++ motoru (`class`, `template`, işaretçiler `*`/`&`/`->`/`new`/`delete`, `lambda`, `try`/`catch`, `goto`), **47 desteklenen başlık** (`SPI`, `SD`, `SPIFFS`, `LittleFS`, `Preferences`, `FreeRTOS`, `WiFi`, `WebServer`, `HTTPClient`, `BLEDevice` + tüm sensör/ekran kütüphaneleri), dahili **Mini Web Tarayıcı / BLE / SD Gezgini** ve **20 hazır çalışan örnek devre**.
- **Nasıl Açılır?** Tarayıcı ile [`devre-atolyesi/index.html`](devre-atolyesi/index.html) dosyasına çift tıklamanız yeterlidir (internet bağlantısı veya Node.js gerekmez).
- **Dokümantasyon:**
  - Kullanım, mimari ve bileşen ekleme rehberi: [`devre-atolyesi/README.md`](devre-atolyesi/README.md)
  - 72/72 test sonuçları, dürüst destek matrisi ve tarayıcı ekran görüntüleri: [`devre-atolyesi/DOGRULAMA.md`](devre-atolyesi/DOGRULAMA.md)
  - Kart pinout doğrulama ve entegre kaynakları: [`devre-atolyesi/KAYNAKLAR.md`](devre-atolyesi/KAYNAKLAR.md)

### 🧪 Otomatik Testler (72 / 72 Geçer)

```bash
node devre-atolyesi/tests/run-tests.mjs
```