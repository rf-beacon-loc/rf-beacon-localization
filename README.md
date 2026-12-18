# RF Tabanlı Beacon Kullanılarak Lokalizasyon

GPS karıştırma (jamming) ve aldatma (spoofing) uygulanan bir savunma bölgesinde, kendi hava araçlarımızın (İHA, uçak, roket) **GPS'ten bağımsız konum** üretebilmesi için karasal RF beacon ağına dayalı bir lokalizasyon sistemi.

> İstanbul Sağlık ve Teknoloji Üniversitesi – Bitirme Projesi (Grup 2)
> TÜBİTAK 2209-A başvurusu yapıldı (Kasım 2026).

## Nasıl çalışır?

1. **Planlama:** Verilen bölge için beacon sayısı, yerleşimi ve kanal/zaman dilimi ataması otomatik üretilir. Her noktada en az 4 beacon görünürlüğü sağlanır (k-kapsama). Hedef, altıgen ızgaraya göre en az %10 daha az beacon kullanmaktır.
2. **Ölçüm (TWR):** Hava aracı menzilindeki beacon'lara sırayla sorgu gönderir, beacon'lar sabit bir gecikmeyle cevap verir. Mesafe, gidiş-dönüş süresinden hesaplanır (DS-TWR). Bu yöntemde beacon'lar arasında saat eşitlemesi gerekmez. Bölgede hava aracı yokken beacon'lar uyur ve LoRa uyandırma sinyaliyle ölçüme geçer.
3. **Hibrit radyo:** Eğik mesafe uzunsa LoRa (SX1280), kısaysa UWB (DW1000/DW3000) kullanılır.
4. **Konum kestirimi:** Hava aracı modülü konumu beacon mesafelerinden en küçük kareler ile 5 Hz'de çözer. Bütünlük kontrolü görülen beacon sayısı ve HDOP ile yapılır.
5. **Çıktı ve füzyon:** Konum, doğruluğuyla birlikte uçuş kartına MAVLink `GPS_INPUT` ile verilir. Uçuş kartı bunu normal bir GPS gibi görür; IMU ve barometreyle birleştirmeyi kartın kendi EKF3'ü yapar. (Başta çıkış NMEA olarak düşünülmüştü, bkz. [`kararlar.md`](docs/kararlar.md) #7.)

![Sistem mimarisi](docs/sistem-tasarimi/Sistem_Mimarisi.png)

## Hedefler

| Hedef | Değer |
|---|---|
| Beacon sayısı | Altıgen ızgaraya göre en az %10 daha az |
| Yatay hata (%95) – UWB bölgesi | < 0,5 m |
| Yatay hata (%95) – LoRa bölgesi | < 10 m |
| 5 Hz konum akışı sürekliliği | En az %99 |

Test senaryoları: GPS kesintisi/aldatma, beacon yerleşimi, beacon arızası, arazi ve yansıma, çoklu hava aracı (kapasite), LoRa–UWB geçişi. Her senaryo en az 100 Monte Carlo koşusuyla değerlendirilir.

## Repo yapısı

| Klasör | İçerik | İş paketi |
|---|---|---|
| [`planning/`](planning/) | Beacon yerleşim optimizasyonu, kapsama ve HDOP haritaları (Python) | İP-2 |
| [`simulation/`](simulation/) | ROS 2 + Gazebo + ArduPilot SITL, RF ölçüm modeli | İP-3 |
| [`beacon_firmware/`](beacon_firmware/) | Yer beacon'ı yazılımı (ESP32 + UWB/LoRa) | İP-4 |
| [`aircraft/`](aircraft/) | Hava aracı modülü: TWR, konum çözümü, MAVLink `GPS_INPUT` çıktısı | İP-4 |
| [`evaluation/`](evaluation/) | Test senaryoları, Monte Carlo, metrikler, istatistik | İP-5 |
| [`hardware/`](hardware/) | Donanım doğrulaması: bağlantı şemaları, malzeme listesi | İA-6 |
| [`docs/`](docs/) | Raporlar, TÜBİTAK başvurusu, sistem tasarımı, çalışma notları | – |
| [`gorsellestirme/`](gorsellestirme/) | Konuları anlamak için tarayıcıda açılan etkileşimli görseller (koordinat sistemleri, TWR mesafe) | – |

Alınan kararlar ve gerekçeleri: [`docs/kararlar.md`](docs/kararlar.md)

## Teknoloji yığını

- **Python:** NumPy, SciPy, Matplotlib, Shapely, pyproj, NetworkX, OR-Tools, pymavlink, pytest
- **Simülasyon:** Ubuntu 24.04, ROS 2 Jazzy, Gazebo Harmonic, ArduPilot SITL (`ardupilot_gz`)
- **Gömülü:** ESP32 (ESP-IDF, C), DW3000 (UWB), SX1280 (LoRa, 2,4 GHz)
- **Protokoller:** MAVLink v2 (`GPS_INPUT`); yedek olarak NMEA 0183

## Ekip

| Ad | Bölüm |
|---|---|
| Ahmet Selim Dostabakan | Yazılım Mühendisliği |
| Kerem Erden | Yazılım Mühendisliği |
| Mehmet Ünsalan | Yazılım Mühendisliği |

Çalışma düzeni: [`CONTRIBUTING.md`](CONTRIBUTING.md)
