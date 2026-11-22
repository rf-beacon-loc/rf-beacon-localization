# Yer Beacon'ı Yazılımı (İP-4)

ESP32 + UWB (DW1000/DW3000) ve/veya SX1280 (LoRa) üzerinde çalışan beacon yazılımı.

## Görevler
- **Uyku / uyanma:** Hava aracı yokken uyku modunda bekle. LoRa CAD ile uyandırma sinyalini dinle. Uyandırma mesajı imzalı olacak ve sıklığı sınırlanacak.
- **TWR cevabı:** Hava aracından gelen sorguya sabit ve bilinen bir gecikmeyle cevap ver (DS-TWR).
- **Zaman dilimi / kanal:** Planlama modülünün atadığı dilim ve kanalı kullan.
- **Durum:** Pil seviyesi ve sağlık bilgisi.

## Araçlar
PlatformIO veya ESP-IDF (karar verilecek). İsteğe bağlı: micro-ROS.
