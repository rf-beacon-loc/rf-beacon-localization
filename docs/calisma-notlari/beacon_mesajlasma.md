# Beacon ile Hava Aracı Arasındaki Mesajlaşma

Bu not şu soruları cevaplıyor: yerdeki beacon hava aracına hangi mesajı gönderir, mesajda neler olur, hava aracı bu mesajı nasıl alır ve bilgi gelmezse ya da eksik gelirse (örneğin yalnızca 3 beacon cevap verirse) ne yapılır? Sonunda bu cevapların kararlar.md #7'deki "füzyon nerede, çıkış ne" sorusuna etkisi var.

Kapsam: [`kararlar.md`](../kararlar.md) #2 (TWR), #3 (TDOA ileri aşamada), #4 (LoRa SX1280 + UWB), #5 (beacon'lar uyur), #6 (k = 4), #12 (yer istasyonu yok).

## 1. Neden beacon kendiliğinden yayın yapmıyor?

GPS'te uydu sürekli "ben buradayım, saat şu" diye yayın yapar, alıcı sadece dinler. Bunun çalışması için tüm uyduların saatlerinin nanosaniye düzeyinde eşit olması gerekir. Bizim ucuz beacon'larımızda bu eşitleme yok (bu TDOA'nın gereği, #3'te ileriye bırakıldı). Bu yüzden mesafe **gidiş-dönüş** ile ölçülür: hava aracı sorar, beacon cevap verir, hava aracı aradaki süreyi kendi saatiyle ölçer. Tek bir saat kullanıldığı için saat eşitlemesi gerekmez.

Yani "beacon'ın hava aracına gönderdiği mesaj" aslında bir **cevap** mesajıdır ve her zaman hava aracının sorusuyla başlar.

## 2. Ölçüm akışı (bir çevrim = 200 ms, 5 Hz)

```
Hava aracı                                     Beacon i (i = 1..N)
  | -- UYANDIR (LoRa, imzalı, gerekirse) -------> |  uykudan çık
  | -- SORGU (yayın, çevrim no) -----------------> |  t2: alış zamanını kaydet
  | <------------- CEVAP_i (kendi zaman dilimi) -- |  t3: gönderiş zamanı
  | -- SON (yayın, hava aracının zamanları) -----> |  t6: alış zamanını kaydet
  | <------------- (t6 bir sonraki CEVAP'ta gelir) |
```

- **SORGU tek bir yayın:** her beacon'a ayrı ayrı sormak yerine hava aracı bir kez yayın yapar. Beacon'lar **sabit zaman dilimlerinde** cevap verir: beacon i, sorgudan `T0 + i·Δ` sonra gönderir. Böylece cevaplar çakışmaz.
- **Çift taraflı TWR (DS-TWR):** tek gidiş-dönüşte iki cihazın kristal saatlerindeki küçük fark (ppm) mesafeye hata olarak girer. Hata yaklaşık `c · T_cevap · Δppm / 2` kadardır:

| Cevap gecikmesi | Saat farkı | Mesafe hatası |
|---|---|---|
| 0,3 ms | 10 ppm | 0,45 m |
| 1 ms | 10 ppm | 1,5 m |
| 1 ms | 40 ppm | 6 m |
| 10 ms | 10 ppm | 15 m |

UWB'nin < 0,5 m hedefi için bu kabul edilemez. Üçüncü mesaj (SON) eklenip Qorvo'nun asimetrik DS-TWR formülü kullanılınca saat farkının etkisi büyük ölçüde kalkar:

`ToF = (T_tur1 · T_tur2 − T_cevap1 · T_cevap2) / (T_tur1 + T_tur2 + T_cevap1 + T_cevap2)`

Alternatif olarak, DW1000/DW3000'in ölçtüğü taşıyıcı frekans farkıyla tek taraflı TWR düzeltilebilir. İki yol da masada; ilk deneyde DS-TWR daha az risklidir.

- **Boru hattı (pipelining):** DS-TWR'de mesafeyi hesaplamak için beacon'ın SON mesajını aldığı an (t6) gerekir. Dördüncü bir mesaj göndermek yerine beacon, t6'yı **bir sonraki çevrimin CEVAP'ı içinde** gönderir. Hava aracı mesafeyi bir çevrim (200 ms) gecikmeyle hesaplar ama mesaj sayısı N + 2'de kalır.
- **LoRa bölgesi:** SX1280'in kendi ranging motoru var. Hava aracı "master", beacon "slave"; master sorguyu beacon'ın 8–32 bitlik **ranging adresiyle** gönderir, adres tutan slave cevap verir, sonuç master'da (hava aracında) çıkar. Semtech'in uygulama notu saat ve frekans hatasını azaltmak için rollerin değiştirilip iki sonucun ortalamasının alınmasını öneriyor. Bu ranging değişimi kullanıcı verisi taşımadığı için beacon kimliği adresten anlaşılır; durum bilgisi gerekiyorsa ayrı, kısa bir LoRa paketiyle gelir.

## 3. CEVAP mesajının içeriği (UWB)

| Alan | Bayt | Açıklama |
|---|---|---|
| Mesaj tipi | 1 | SORGU / CEVAP / SON / UYANDIR |
| Çevrim no | 1 | SORGU'daki numaranın aynısı; eski cevabı yeni sanmayı önler |
| Beacon id | 2 | Haritadaki direği gösterir |
| Hava aracı id | 2 | Birden fazla hava aracı varsa cevap kime |
| t2 – t3 (cevap gecikmesi) | 5 | Beacon'ın saatine göre, 40 bit (DW1000'de ~15,65 ps çözünürlük) |
| Önceki çevrimin t6'sı | 5 | Boru hattı için |
| Harita sürümü | 2 | Hava aracındaki haritayla aynı mı? |
| Durum bayrakları | 1 | Pil düşük, kurcalandı, konum ölçümü eski vb. |
| Doğrulama etiketi | 4–8 | Paylaşılan anahtarla kısaltılmış imza (sahte cevaba karşı) |
| FCS (CRC) | 2 | Radyo tarafından eklenir |
| **Toplam** | **~25–30** | UWB'de 6,8 Mbps ile iletim süresi preamble dahil ms'nin altında |

**Beacon kendi konumunu göndermeli mi?** Hayır, öneri: beacon konumları uçuştan önce hava aracına imzalı bir harita dosyası olarak yüklenir ([`fikirler.md`](../fikirler.md)'deki kapsam notuyla aynı: "beacon konumları modülde dosya/ayar olarak tutulur"). Beacon yalnızca id ve harita sürümünü gönderir. Gerekçe: (1) mesaj kısalır, (2) konumu havadan gönderen bir beacon taklit edilirse hava aracı sahte bir direği gerçek sanar, (3) harita sürümü uyuşmazsa hava aracı o beacon'ı kullanmaz.

**Güvenlik:** proje zaten GPS aldatmasına karşı; mesafe ölçümü de aldatılabilir. UWB'de mesafe kısaltma saldırıları literatürde gösterildi. DW3000, IEEE 802.15.4z'nin **STS** (karıştırılmış zaman damgası dizisi) özelliğini destekliyor; bu, zamanı sahte bir sinyalle öne çekmeyi zorlaştırır. Ama araştırmalar STS'nin tek başına yeterli olmadığını, cevap gecikmesini rastgele değiştirmek gibi ek önlemler önerdiğini gösteriyor. LoRa uyandırma mesajları zaten imzalı ve sıklığı sınırlı olacak (#5).

## 4. Hava aracı mesajı nasıl alır?

1. ESP32, UWB (DW1000/DW3000) ve LoRa (SX1280) radyolarına SPI ile bağlı. Radyo bir paket alınca kesme (IRQ) pinini tetikler; ESP32 paketi ve alış zaman damgasını okur.
2. SORGU'dan sonra her beacon için zaman dilimi kadar bir alma penceresi açılır. Dilim dolup cevap gelmezse o beacon bu çevrimde "yok" sayılır, beklenmez.
3. Her cevap şu sırayla süzülür:

    - CRC tutuyor mu, doğrulama etiketi doğru mu?
    - Çevrim no ve hava aracı id bizim mi? Beacon id haritada var mı, harita sürümü aynı mı?
    - Mesafe makul mu (0 ile menzil arası, bir önceki konuma göre hava aracının hızıyla açıklanabilir mi)?
    - UWB'de radyonun verdiği ilk yol gücü / toplam güç oranı düşükse sinyal yansımış olabilir (NLOS): ölçüm atılır ya da ağırlığı azaltılır.

4. Geçen ölçümler `(beacon id, mesafe, kalite, zaman)` listesine eklenir. Konum çözücüsü ([`aircraft/konum/cozucu.py`](../../aircraft/konum/cozucu.py)) yalnızca bu listeyi görür.
5. Aynı çevrimin ölçümleri birlikte kullanılır. 15 m/s hızla 200 ms'de 3 m yol alındığı için farklı çevrimlerden gelen ölçümler karıştırılmaz.

## 5. Bilgi gelmezse ya da eksik gelirse

Önce gerçekçi bir beklenti: her beacon cevabının kaybolma olasılığı p ise, görünen N beacon'dan en az 4'ünün gelme olasılığı:

| Görünen beacon | p = %5 | p = %10 | p = %20 |
|---|---|---|---|
| 4 | %81 | **%66** | %41 |
| 5 | %98 | %92 | %74 |
| 6 | %99,8 | %98 | %90 |
| 8 | ~%100 | ~%100 | %99 |

Barometre ile 3 beacon yetiyorsa, görünen 4 beacon ve p = %10 için oran **%95**'e çıkıyor. Sonuç: k = 4 yerleşim (#6), paket kaybı varken tek başına yetmez. Ya daha fazla beacon görünmeli ya da 3 beacon + barometre durumu desteklenmeli.

Çevrim başına ne yapılır:

| Geçerli ölçüm | Ne yapılır | Uçuş kartına (`GPS_INPUT`) |
|---|---|---|
| ≥ 5 | 3B çözüm. Artıklar büyükse her beacon'ı sırayla çıkarıp tekrar çöz, hatalı olanı bul ve at (GPS'teki RAIM'e benzer) | fix_type 3, `horiz_accuracy` = HDOP × σ |
| 4 | 3B çözüm. Hatayı fark etmek için yedek ölçüm yok; artık RMS büyükse güveni düşür | fix_type 3, `horiz_accuracy` artık RMS'e göre büyütülür |
| 3 | Barometre irtifasıyla çözüm (`konum_hesapla(..., irtifa=...)`). Barometre yoksa ayna belirsizliği ve hata kontrolü yok | fix_type 3 ama `horiz_accuracy` büyütülür; barometre yoksa göndermemek daha güvenli |
| 1–2 | Konum tek başına bulunamaz | fix_type 1 (fix yok) |
| 0 (uzun süre) | Beacon'lar uyuyor olabilir: imzalı UYANDIR tekrar gönderilir | fix_type 1 |

Ayrıca:

- **Tek bir eksik çevrim felaket değil:** uçuş kartının EKF'i IMU ile birkaç saniye idare eder (SITL demomuzda ilk ~15 s hata birkaç metrede kaldı).
- **Sürekli eksik bir beacon** (art arda 25 çevrim, 5 s) arızalı sayılıp bir süre listeden çıkarılır; ölçüm kayıtlarına yazılır.

## 6. ArduPilot tarafında dikkat edilecekler (`AP_GPS_MAV.cpp` kaynağından)

ArduPilot'un `GPS_INPUT` işleyen kodu okundu (master dalı, Kasım 2026):

- **fix_type olduğu gibi alınır**, alt sınır kontrolü yok. fix_type 1 gönderince kart "fix yok" durumuna hemen geçer.
- **Mesaj kesilirse kart 4 saniye (`GPS_TIMEOUT_MS = 4000`) son konumu tutar**, sonra "fix yok"a düşer. Bu yüzden konum bulunamayınca **susmak yerine fix_type 1 göndermek** gerekir; yoksa kart 4 s boyunca son durumu (3B fix) korur ve konum kaynağının kaybolduğunu geç anlar.
- **Doğruluk alanları "yapışkan":** `horiz_accuracy` bir kez gönderilip sonra `ignore_flags` ile atlanırsa, kart **eski değeri tutmaya devam eder**. Doğruluk alanlarını her mesajda doldurmak gerekir.
- **time_week > 0 ve fix_type ≥ 3 değilse** zaman düzeltmesi yapılmaz. Modül ESP32 saatinden geçerli bir GPS haftası/ms üretmeli.
- `satellites_visible` = kullanılan beacon sayısı, `hdop`/`vdop` doğrudan (×100 yok).
- **SITL'de test edilmesi gereken:** EKF3'ün fix_type 2 (2B) gelince GPS'i kullanıp kullanmadığı; 3 beacon durumunda bu yüzden fix_type 3 + büyük `horiz_accuracy` öneriliyor, deneyle doğrulanmalı.

## 7. Kararlar.md #7 için sonuç

Bu araştırma Kerem'in önerisini (modül yalnızca konumu çözsün, `GPS_INPUT` ile versin, füzyonu ArduPilot EKF3 yapsın) **destekliyor, bir şartla**:

- **Gevşek bağlı yapı** (modül konum çözer, kart birleştirir): basit, ArduPilot'a dokunulmaz, `horiz_accuracy` ile güven bildirilir. Ama her çevrimde **en az 3–4 geçerli ölçüm** ister. 1–2 ölçümlük çevrimler tamamen boşa gider.
- **Sıkı bağlı yapı** (mesafeler doğrudan bir EKF'e girer): 1–2 ölçüm bile konumu düzeltir, ama kendi EKF'imizi yazmamız ve IMU'yu modüle bağlamamız gerekir.

Öneri:

1. İlk aşamada gevşek bağlı yapı + `GPS_INPUT`.
2. Planlama modülü yerleşimi k = 4 yerine paket kaybını hesaba katarak (ör. çoğu noktada 5–6 görünür beacon) yapsın.
3. Modül ham ölçümleri (beacon id, mesafe, kalite, zaman) kaydetsin; testlerde eksik çevrim oranı yüksek çıkarsa sıkı bağlı yapıya geçiş bu kayıtlarla değerlendirilsin.

Bu öneri kabul edilirse kararlar.md #7 ve aircraft/README.md'deki akış güncellenir; TÜBİTAK önerisindeki "EKF modülde, çıkış NMEA" ifadesinin değiştiği ara raporda gerekçesiyle yazılır.

## 8. Açık sorular / ölçülmesi gerekenler

- SX1280 ranging değişiminin süresi seçilen SF ve bant genişliğinde kaç ms? 200 ms'ye kaç beacon sığar?
- DW3000 ile DS-TWR + boru hattı, ESP32'de gerçek zamanlı çalışıyor mu?
- Gerçek paket kaybı oranı (p) sahada ne?
- EKF3, 3 beacon durumunda büyütülmüş `horiz_accuracy` ile nasıl davranıyor? (SITL testi)

## Kaynaklar

- ArduPilot, [`AP_GPS_MAV.cpp`](https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_GPS/AP_GPS_MAV.cpp) ve [`AP_GPS.cpp`](https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_GPS/AP_GPS.cpp)
- ArduPilot, [MAVProxy GPSInput modülü](https://ardupilot.org/mavproxy/docs/modules/GPSInput.html)
- Semtech, [SX1280 ranging – datasheet bölüm 14.5](https://manualzz.com/doc/o/15k2am/semtech-sx1280-2.4-ghz-transceiver-datasheet-14.5-ranging-operation), [An Introduction to Ranging with the SX1280 (AN1200.29)](https://manuals.plus/m/b6f3f947301a57194a3450fa72bd48fb71ea75cff2e0fdefa29c6dd8230d9e38), [Theory and principle of advanced ranging](https://lora-developers.semtech.com/library/tech-papers-and-guides/theory-and-principle-of-advanced-ranging/)
- Qorvo, [APS013 – DW1000 ve two-way ranging](https://www.qorvo.com/products/d/da008448), [APS011 – saat kayması kaynaklı hatalar](https://www.qorvo.com/products/d/da008446), [Asimetrik DS-TWR forum açıklaması](https://forum.qorvo.com/t/source-of-asymmetric-tof-formula/3096)
- [Clock Error Analysis of Common Time of Flight based Positioning Methods (arXiv 1909.09398)](https://arxiv.org/pdf/1909.09398)
- [Secure Ranging with IEEE 802.15.4z HRP UWB (arXiv 2312.03964)](https://arxiv.org/abs/2312.03964), [UWB mesafe kısaltma saldırısı (arXiv 2305.09433)](https://arxiv.org/pdf/2305.09433.pdf), [Rastgele cevap gecikmesiyle önlem (arXiv 2406.06252)](https://www.arxiv.org/pdf/2406.06252)
