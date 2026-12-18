# MAVLink GPS_RAW_INT ve GPS Çalışma Teorisi

Hafta 9 görevleri: (3) MAVLink GPS mesajının parametrelerini incelemek (GPS_RAW_INT), (4) GPS çalışma teorisini bir slaytla anlatmak.

## 1. Büyük resim
- GPS alıcısı konumu hesaplar ve uçuş kartına (ArduPilot/PX4) verir.
- Uçuş kartı bu konumu IMU, barometre ve pusulayla birlikte EKF'de birleştirir. Loiter, waypoint ve RTL modlarının hepsi bu konuma dayanır.
- Uçuş kartı, GPS'in ham bilgisini **MAVLink `GPS_RAW_INT`** mesajıyla yayınlar; normal bir drone'da bunu yer istasyonu okur. (Bizim sistemde yer istasyonu yok; bkz. son bölüm.)

## 2. MAVLink
- Drone ile yer istasyonu arasında kullanılan hafif, binary bir mesaj protokolü. Her mesajın bir adı ve bir numarası var: HEARTBEAT = 0, GPS_RAW_INT = 24, GLOBAL_POSITION_INT = 33, GPS_INPUT = 232.
- Addaki "_INT" değerlerin ölçeklenmiş tam sayı olarak gönderildiğini gösterir. Örneğin enlem, derece × 10⁷ olarak gider.

## 3. GPS_RAW_INT (#24)
Bu mesaj EKF'nin kestirdiği konumu değil, GPS'in **ham** konumunu taşır. EKF konumu GLOBAL_POSITION_INT mesajındadır.

| Alan | Birim | Anlamı | Örnek |
|---|---|---|---|
| time_usec | µs | Zaman damgası | |
| fix_type | – | Konum çözümünün kalitesi | 3 → 3D fix |
| lat / lon | derece × 10⁷ | Enlem / boylam (WGS84) | 410151234 → 41,0151234° |
| alt | mm | Deniz seviyesine (MSL) göre yükseklik | 152300 → 152,3 m |
| eph | ×100 | **HDOP × 100** (metre değil), bilinmiyorsa 65535 | 85 → 0,85 |
| epv | ×100 | **VDOP × 100**, bilinmiyorsa 65535 | 140 → 1,40 |
| vel | cm/s | Yere göre hız | 1250 → 12,5 m/s |
| cog | derece × 100 | Hareket yönü (course over ground) | 9000 → 90° |
| satellites_visible | adet | Uydu sayısı, bilinmiyorsa 255 | 14 |

MAVLink 2 ile gelen ek alanlar: `alt_ellipsoid` (mm), `h_acc` / `v_acc` (mm, metre cinsinden **tahmini hata** buradadır), `vel_acc` (mm/s), `hdg_acc` (derece × 10⁵), `yaw` (derece × 100; 0 bilinmiyor, 36000 kuzey).

### fix_type
| Değer | Anlamı |
|---|---|
| 0 | GPS yok |
| 1 | Fix yok |
| 2 | 2D fix |
| 3 | 3D fix (en az 4 uydu), normal uçuş için gerekir |
| 4 | DGPS / SBAS |
| 5 | RTK float |
| 6 | RTK fixed (cm) |
| 7 | Static |
| 8 | PPP |

### DOP
- Konum hatası ≈ DOP × mesafe ölçüm hatası. DOP geometriyi gösterir: uydular gökyüzüne iyi dağılmışsa DOP küçüktür.
- Kabaca: 1–2 iyi, 2–5 kabul edilebilir, 10'un üstü kötü.
- Uyduların hepsi alıcının üstünde olduğu için VDOP, HDOP'tan büyüktür. Yükseklik için barometre bu yüzden gereklidir.

### Canlı izleme
- MAVProxy: `watch GPS_RAW_INT`
- QGroundControl: Analyze Tools → MAVLink Inspector
- pymavlink:
```python
from pymavlink import mavutil
m = mavutil.mavlink_connection('udp:127.0.0.1:14550')
m.wait_heartbeat()
while True:
    g = m.recv_match(type='GPS_RAW_INT', blocking=True)
    print(g.fix_type, g.lat/1e7, g.lon/1e7, g.alt/1000, g.eph/100, g.satellites_visible)
```

## 4. GPS çalışma teorisi
1. Yaklaşık 31 uydu, 20.200 km yükseklikte. Her birinde atomik saat var. Uydular "kimim, neredeyim, saat kaç" bilgisini yayınlar (L1, 1575,42 MHz, uyduya özel C/A kodu).
2. Alıcı sadece dinler. **Mesafe = c × (varış zamanı − gönderim zamanı)**.
3. Alıcının saati ucuz bir saattir; 1 µs saat hatası 300 m mesafe hatası yapar. Bu yüzden ölçülen mesafeye **pseudorange** denir.
4. Bilinmeyenler x, y, z ve saat hatası, yani 4 tane. Bu yüzden **en az 4 uydu** gerekir. Daha fazla uydu varsa en küçük kareler kullanılır.
5. Hata kaynakları: iyonosfer (en büyüğü), troposfer, uydu saati ve yörünge hatası, yansıma (multipath), alıcı gürültüsü. DOP bu hataları çarpan olarak büyütür. Standart GPS'in doğruluğu birkaç metredir, RTK ile santimetreye iner.
6. Sinyal yere yaklaşık −130 dBm ile ulaşır, bu termal gürültünün altındadır. Ayrıca şifresiz ve kimlik doğrulamasızdır. Sonuçları:
   - **Jamming:** fix_type düşer, uydu sayısı azalır.
   - **Spoofing:** fix iyi görünür ama konum yanlıştır.

## 5. Projemizle bağlantı
| GPS | Beacon sistemimiz |
|---|---|
| Uydular | Yer beacon'ları |
| Alıcı sadece dinler | TWR: hava aracı sorar, beacon cevap verir |
| 4 bilinmeyen (saat hatası dahil) | Saat hatası bilinmeyeni yok, 3 bilinmeyen kalır. Güvenilirlik için yine en az 4 beacon hedefleniyor |
| HDOP / VDOP | Beacon geometrisinden aynı yöntemle hesaplanır. Beacon'lar yerde olduğu için VDOP kötüdür, barometre gerekir |

Bizim modül, hesapladığı konumu `GPS_INPUT` ile uçuş kartına verir (NMEA yalnızca yedek). Sahada yer istasyonu yok ([`kararlar.md`](../kararlar.md) #12); `GPS_RAW_INT` yalnızca simülasyon ve testte, kartın bizim konumumuzu nasıl gördüğünü izlemek için kullanılır.
