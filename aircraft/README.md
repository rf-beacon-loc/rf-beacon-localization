# Hava Aracı Modülü (İP-4)

Beacon mesafe ölçümlerinden konum üretir ve uçuş kartına GPS gibi verir.

## Akış
1. **TWR ölçümü:** Kendi zaman diliminde menzildeki beacon'lara sırayla sorgu gönder ve gidiş-dönüş süresinden mesafeyi hesapla. Eğik mesafe uzunsa LoRa, kısaysa UWB kullan.
2. **İlk konum:** Tüm ölçümlerden en küçük kareler (multilaterasyon) ile ilk konumu bul.
3. **EKF:** Tahmin adımında IMU ve barometreyi, düzeltme adımında beacon mesafelerini kullan. Çıktı 5 Hz.
4. **Aykırı ölçüm / NLOS:** Beklenenden çok sapan ölçümleri at.
5. **Bütünlük:** Görülen beacon sayısı ve HDOP'u kontrol et. Yetersizse fix kalitesini düşür.
6. **Çıktı:** NMEA 0183 GGA/RMC (5 Hz). Alternatifi MAVLink `GPS_INPUT`.

## Doğrulama
Uçuş kartı, bizim verdiğimiz konumu yer istasyonuna `GPS_RAW_INT` olarak bildirir (fix_type, eph = HDOP×100, satellites_visible = beacon sayısı). Ayrıntı: [`docs/calisma-notlari/mavlink_gps_raw_int.md`](../docs/calisma-notlari/mavlink_gps_raw_int.md)
