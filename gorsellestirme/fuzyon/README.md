# Füzyon Simülatörü (anlık)

Hafta 11 görev 3 (beacon mesafelerinin füzyonu: girdiler, çıktılar, parametreler) için çalışma aracı. Aynı anda gelen mesafelerden konumu ağırlıklı en küçük kareler (Gauss-Newton) ile bulur; ölçümlerin birbiriyle tutarlı olup olmadığını test eder, tutarsızsa bozuk beacon'ı bulup atar ve sonucu `GPS_INPUT` alanları olarak gösterir.

Konum çözücünün Python sürümü `aircraft/konum/` simülatöründe (paket kaybı, HDOP, rota demosu). Bu sayfa görev 3'ün konularına odaklanır: fazla ölçüm ve bütünlük, σ ağırlığı, anten kalibrasyonu, GPS ile karşılaştırma. EKF'in zaman içindeki davranışı (IMU öngörüsü, tek mesafeyle güncelleme) görev 4'te eklenecek.

**Not:** Bu sayfa her çevrimde konumu en küçük kareler ile **ayrı ayrı** çözer. Bu, gevşek bağlı yapının ilk adımıdır (önce konumu çöz, sonra filtreye ver). Sıkı bağlı yapıda bu adım yoktur; mesafeler tek tek doğrudan EKF'e girer. Hangisinin seçileceği ekip kararı bekliyor: [`beacon_mesajlasma.md`](../../docs/calisma-notlari/beacon_mesajlasma.md) §7. Fazla ölçüm, σ ağırlığı, tutarlılık testi ve `GPS_INPUT` alanları iki yapıda da aynıdır.

## Açma
`index.html` dosyasını tarayıcıda çift tıklayarak açın. Kurulum gerekmez. Yazı tipleri (Inter, JetBrains Mono) internetten gelir; bağlantı yoksa sistem yazı tipiyle çalışır.

## Kullanım
- **Görev 3 örnekleri:** her düğme bir senaryoyu kurar ve kısa açıklama gösterir.
- **Harita:** hava aracını sürükle; beacon'a tıklayınca seçilir. Mavi: kullanılan, kırmızı kesikli: atılan, gri: cevabı kayıp. Turuncu nokta tahmin, beyaz halka gerçek konum, mor elmas GPS.
- **Yakın görünüm:** gerçek konumun çevresi (birkaç metre). Ölçülen mesafe çemberlerinin tek noktada buluşup buluşmadığı burada görünür; turuncu elips %99,7 belirsizlik bölgesidir.
- **Artıklar:** her ölçümün çözüme göre sapması, σ cinsinden. Yeşil bant ±3σ.
- **Beacon düzenleme (panel):** seçili beacon'ın cevabı (geliyor / kayıp), türü (UWB / LoRa), anten gecikmesi (kalibrasyonla düşülebilir) ve aykırı hatası (bilinmeyen; ancak test yakalar).
- **Tutarlılık testi:** fazla ölçüm sayısı, T = Σ(artık/σ)² ve eşik; tutarsızsa her beacon sırayla çıkarılarak denenir.
- **Çıktı:** `GPS_INPUT` alanları (fix_type, satellites_visible, lat/lon ×10⁷, alt, horiz/vert_accuracy, hdop/vdop).
- **GPS izleme:** sahte kayma kaydırıcısı; GPS ile beacon çözümünün farkı eşiği aşınca alarm.

## Model
- Ölçüm: d = gerçek mesafe + anten gecikmesi + aykırı hata + σ·gürültü. Kalibrasyon açıksa bilinen anten gecikmesi çözüme girmeden önce düşülür.
- σ: UWB 0,1 m, LoRa 10 m, barometre 0,5 m (yükseklik ölçümü olarak ayrı bir satır). Ağırlık 1/σ²; "eşit" seçilirse hepsi 1 (kovaryans yine gerçek σ ile hesaplanır).
- Çözüm: Gauss-Newton, 3 bilinmeyen (x, y, z). Kovaryans P = (Hᵀ W H)⁻¹; horiz_accuracy = √(Pxx + Pyy), vert_accuracy = √Pzz.
- Test: fazla ölçüm (ölçüm − 3) ≥ 1 ise T, ki-kare eşiğiyle (%99,73, tek boyutta 3σ'nın karşılığı) karşılaştırılır. Fazla ölçüm ≥ 2 ise her beacon sırayla çıkarılır; kalan grubu tutarlı olan tek beacon atılır. Hiçbiri tutmuyorsa birden fazla hata vardır.
- fix_type: `aircraft/konum` ile aynı kural: ≥ 3 beacon → 3, < 3 → 1; test çözülemeyen bir tutarsızlık bulursa 1. ArduPilot EKF3 fix_type 3'ün altını kullanmadığı için 3 beacon'daki düşük güven fix_type ile değil, `horiz_accuracy` / `vert_accuracy` 2 katı bildirilerek söylenir.
- GPS: fark > 3·√(horiz_accuracy² + 2,5²) ise alarm. fix_type 1 iken karşılaştırma yapılmaz.
- Orijin B4 köşesi: 41,0082° K, 28,9784° D, 85 m (`aircraft/konum/donusum.py` ile aynı; geoid farkı alınmadı).
- "Eşit" ağırlıkta çözüm en iyi çözüm değildir; T ki-kare dağılımına tam uymaz, bu modda test yaklaşıktır.
- HDOP/VDOP tahmin edilen konumla hesaplanır (gerçek modülde gerçek konum bilinmez).

## Dosyalar
| Dosya | İçerik |
|---|---|
| `js/fuzyon.js` | Beacon'lar, ölçüm modeli, Gauss-Newton, tutarlılık testi ve ayıklama, DOP, fix_type, ENU → enlem/boylam |
| `js/simulasyon.js` | Harita, yakın görünüm, artık grafiği, panel, örnek düğmeleri |

## Görev 3 özeti
Özet (PDF): [`docs/calisma-notlari/Fuzyon_Girdi_Cikti_Parametre.pdf`](../../docs/calisma-notlari/Fuzyon_Girdi_Cikti_Parametre.pdf)

| # | Örnek | Ne görülür | Ders |
|---|---|---|---|
| 1 | Temiz ölçüm (5 beacon + baro) | Test tutarlı, hata birkaç cm, fix_type 3 | 3 fazla ölçüm: hem kontrol hem yedek |
| 2 | B2 +2 m, 3 beacon + baro | Tutarsız, suçlu bulunamaz, fix yok | Bilinmeyen + 1 → hatayı gör |
| 3 | B2 +2 m, 4 beacon + baro | B2 atılır, kalan 3 beacon ile fix_type 3, accuracy × 2 | Bilinmeyen + 2 → bozuğu bul |
| 4 | Barometre yok | VDOP ≈ 2, dikey belirsizlik büyük | Beacon'lar aynı yükseklikte: z zayıf |
| 5 | B5 LoRa, 13 m hatalı | 1/σ² ile hata ≈ 1 cm; eşit ağırlıkla ilk çözüm ≈ 5 m kayar | Ağırlık farkı 10 000 kat |
| 6 | Kalibre edilmemiş anten gecikmeleri | Birden fazla hata, fix yok; kalibrasyonla düzelir | Sistematik hata çözücüyle/filtreyle değil kalibrasyonla giderilir |
| 7 | 2 beacon + baro | Fazla ölçüm yok; çözücü yanlış kesişimi bulabilir | Kontrol edilemeyen çözüme güvenme |
| 8 | GPS 30 m kaydırılmış | Fark eşiği aşar, alarm | GPS filtreye girmez, yalnızca karşılaştırılır |
