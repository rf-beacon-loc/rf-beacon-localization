# Proje Kararları

Şimdiye kadar alınan önemli kararlar ve gerekçeleri. Yeni bir karar alındığında buraya eklenir.

| # | Karar | Gerekçe |
|---|---|---|
| 1 | Sistem **kendi hava araçlarımız** için kuruluyor; şemadaki kırmızı X'ler düşman araçları | Savunma amaçlı GPS karıştırma, kendi platformlarımızı da etkiliyor |
| 2 | Mesafe ölçümünde **TWR** kullanılacak: hava aracı sorgu gönderir, beacon cevap verir | Hocanın yönlendirmesi. Hava aracı sinyal göndermeden mesafe ölçülemiyor. Bu yöntemde beacon'lar arasında saat eşitlemesi gerekmiyor, ucuz donanım yetiyor |
| 3 | **TDOA** ileri aşamaya bırakıldı | Beacon'lar arasında nanosaniye düzeyinde saat eşitlemesi gerektiriyor ve pahalı |
| 4 | **Hibrit LoRa (SX1280) + UWB** kullanılacak, eğik mesafeye göre biri seçilecek | Uzak mesafede LoRa'nın menzili, yakında UWB'nin hassasiyeti işe yarıyor. SX1276/SX1278 mesafe ölçemiyor |
| 5 | Hava aracı yokken beacon'lar **uyuyacak**, LoRa uyandırma sinyaliyle ölçüme geçecek | Enerji tasarrufu için. Uyandırma mesajları imzalı olacak ve sıklıkları sınırlanacak |
| 6 | Her noktada **en az 4 beacon** görülecek (k = 4); karşılaştırma tabanı altıgen ızgara | Belirsizliği çözmek, hatalı ölçümü ayıklamak ve geometriyi iyi tutmak için. Altıgen ızgara, düzenli yerleşimler içinde en az beacon kullananı (kareye göre yaklaşık %23 daha az) |
| 7 | Hava aracı modülü konumu beacon mesafelerinden **en küçük kareler** ile çözer ve uçuş kartına **5 Hz MAVLink `GPS_INPUT`** ile verir. IMU + barometre + konum füzyonunu (**EKF**) modül değil, **uçuş kartındaki ArduPilot EKF3** yapar. NMEA 0183 GGA/RMC yalnızca MAVLink kullanmayan kartlar için yedek | `GPS_INPUT` yatay/dikey doğruluğu (metre) ve 3 eksenli hızı taşıyor, NMEA taşımıyor; EKF3 konumu bu doğruluğa göre ağırlıklandırıyor. Kartın kendi EKF'i zaten IMU'yu kullandığı için ikinci bir EKF yazmaya ve IMU'yu modüle bağlamaya gerek kalmıyor. Uçuş kartında yazılım değişikliği yok, yalnızca parametre ayarı (`GPS1_TYPE=14`). **Not:** Başta (TÜBİTAK önerisi, Kasım 2026) çıkış NMEA ve EKF modülün içinde düşünülmüştü; Aralık 2026'da yukarıdaki gerekçelerle `GPS_INPUT` ve kart EKF'ine geçildi ([`fikirler.md`](fikirler.md) Fikir 1, [`beacon_mesajlasma.md`](calisma-notlari/beacon_mesajlasma.md) §7) |
| 8 | **Hava-hava işbirlikçi mod kaldırıldı** | Kapsamı daraltmak için |
| 9 | Kıyıdan uzaklaşma senaryosu kaldırıldı, **6 test senaryosu** kaldı | Kapsamı daraltmak için |
| 10 | Algoritmalar ve Monte Carlo için **Python**, sistem demosu için **ROS 2 / Gazebo / ArduPilot SITL**; MATLAB isteğe bağlı | Hepsi ücretsiz ve açık kaynak. Ekip ROS 2'yi Robotik dersinden biliyor |
| 11 | Mikrodenetleyici olarak Arduino Uno yerine **ESP32** seçildi | Uno'nun 2 KB RAM'i ve 8 bit işlemcisi EKF ve ölçüm protokolü için yetersiz. ESP32 hızlı ve Wi-Fi/BT'si var |
| 12 | **Yer istasyonu sistemin parçası değil.** Sistem: konumu bilinen yer beacon'ları + hava aracındaki modül + uçuş kartı. Beacon'lar kendi aralarında haberleşmez, sadece hava aracıyla konuşur | Danışmanın Hafta 9 sunumundaki düzeltmesi (25 Kasım 2026). MAVProxy/QGC yalnızca simülasyonda test ve gözlem aracı olarak kullanılabilir |
