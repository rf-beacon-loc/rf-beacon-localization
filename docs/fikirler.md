# Çalışırken Düşünülen Fikirler

Bu belge, çalışırken akla gelen ve henüz karara bağlanmamış fikirleri topluyor. Her fikir ekipçe (Kerem, Ahmet, Mehmet) değerlendirilecek; karar verilenler [`kararlar.md`](kararlar.md) ve raporlara taşınacak.

## Fikir 1: Modül çıkışı NMEA yerine GPS_INPUT

> **Durum: kabul edildi (Aralık 2026).** Çıkış `GPS_INPUT`, füzyon uçuş kartının EKF3'ünde; NMEA yalnızca yedek. Bkz. [`kararlar.md`](kararlar.md) #7.

Öneri: modül konumu uçuş kartına MAVLink GPS_INPUT (#232) mesajıyla göndersin; NMEA seçenek olarak kalsın. Raporlarda şu an çıkış NMEA (GGA/RMC), GPS_INPUT alternatif olarak yazılı.

|  | NMEA | GPS_INPUT |
| --- | --- | --- |
| Format | Metin (ASCII) | İkili MAVLink paketi |
| Doğruluk bilgisi | Sadece HDOP | horiz_accuracy, vert_accuracy, speed_accuracy |
| Hız | RMC'de hız + yön | vn, ve, vd vektörü |
| Hata kontrolü | XOR checksum | CRC + CRC_EXTRA |
| ArduPilot ayarı | GPS1_TYPE = 5, port protokolü 5 | GPS1_TYPE = 14, port protokolü 2 |
| Uyumluluk | Her uçuş kartı | Sadece MAVLink kartlar (ArduPilot, PX4) |

**Gerekçe:** EKF'ye konumun hata payını metre olarak doğrudan veriyor; hız vektörü ve daha sağlam hata kontrolü var. GPS_RAW_INT'i ArduPilot bu mesajdan kendisi üretiyor.

**Bedeli:** MAVLink'e bağımlılık. MAVLink konuşmayan bir uçuş kartıyla çalışmaz.

**Önerilen tasarım:** Konum çözümü tek yerde hesaplansın, sonuna ayara göre GPS_INPUT ya da NMEA üreten ince bir çıkış katmanı konsun. İkisi de desteklenmiş olur.

**Etkileri:**

- TÜBİTAK: Yöntemdeki teknik detay değişikliği; ara ve sonuç raporunda gerekçesiyle yazılır. Bütçe kalemlerine dokunmuyor.
- Hocaya "çıkış formatını şu sebeple GPS_INPUT yapıyoruz" diye bildirilmeli.
- Modül kendi HEARTBEAT'ini de göndermeli (aynı sysid, compid 220); uçuş kartı modülün kopup kopmadığını bundan anlar.
- GPS zamanı (time_week, time_week_ms) modülün kendi saatinden hesaplanmalı.

**Karar verilecekler:**

- [x] Ekip: GPS_INPUT birincil çıkış olsun mu?
- [x] NMEA seçenek olarak kalsın mı (çıkış katmanı)? Yalnızca yedek.
- [ ] Hocaya bildirilecek

## Fikir 2: SITL'de GPS_INPUT ile sahte beacon prototipi

Öneri: elimizdeki ArduPilot SITL ortamında ilk çalışan prototipi kuralım. Donanım gelmeden sistemin uçtan uca çalıştığını gösterir.

1. Haritaya sahte beacon konumları yerleştir.
2. Drone'un gerçek konumundan (SIMSTATE) her beacon'a gürültülü TWR mesafesi üret.
3. Mesafelerden konumu hesapla (çoklu kenar ölçümü + EKF).
4. Sonucu pymavlink ile GPS_INPUT olarak ArduPilot'a gönder (GPS1_TYPE = 14).
5. Gerçek simülasyon GPS'ini kapat, drone'un bizim verimizle uçtuğunu gör.
6. GLOBAL_POSITION_INT ile gerçek konum arasındaki farkı ölç ve kaydet.

Kazanım: hocaya gösterilecek ilk somut çıktı, TÜBİTAK başarı ölçütleri için ilk veri, CV'ye yazılabilir bir iş.

- [ ] Ekip: kim üstleniyor, ne zamana?

## Fikir 3: Modülün kendi parametreleri (MAVLink Parameter Protocol)

> **Kapsam dışı (25 Kasım 2026):** Bu fikir modülü yer istasyonundan (QGC) ayarlamaya dayanıyor. Yer istasyonu sistemin parçası değil ([`kararlar.md`](kararlar.md) #12). Beacon konumları şimdilik modülde dosya/ayar olarak tutulur.

Öneri: beacon modülü MAVLink parametre protokolünü desteklesin ve kendi ayarlarını parametre olarak sunsun. QGroundControl parametre listesini MAV_COMP_ID_ALL (target_component = 0) ile tüm bileşenlerden istediği için modülün ayarları QGC'de uçuş kartının parametreleriyle yan yana görünür ve oradan değiştirilebilir.

Örnek parametreler (isimler en fazla 16 karakter):

| Parametre | Anlamı |
| --- | --- |
| BCN_COUNT | Kayıtlı beacon sayısı |
| BCN1_LAT / BCN1_LON / BCN1_ALT | 1. beacon'ın konumu (her beacon için) |
| BCN_RATE_HZ | GPS_INPUT gönderim sıklığı |
| BCN_MIN_FIX | 3D fix için gereken en az beacon sayısı |
| BCN_OUT_FMT | Çıkış formatı: GPS_INPUT ya da NMEA |

**Kazanım:** Beacon koordinatlarını değiştirmek için modülü yeniden programlamaya gerek kalmaz; sahada QGC'den ayarlanır.

**Dikkat:**

- Modül HEARTBEAT göndermeli (aynı sysid, compid 220), yoksa QGC'nin istekleri modüle yönlendirilmez.
- Beacon enlem/boylamı float parametrede hassasiyet kaybeder (float yalnızca 24 bitlik tam sayıyı hatasız tutar). Ya bytewise encoding ile INT32 degE7 kullanılmalı ya da konumlar yerel referans noktasına göre metre cinsinden tutulmalı.
- Parametre listesi çalışırken değişmemeli; beacon sayısı değişse bile sabit sayıda yuva (ör. 8 beacon) tanımlanmalı.

- [ ] Ekip: ilk sürümde mi, sonraki aşamada mı?
