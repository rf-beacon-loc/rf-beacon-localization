# TWR Mesafe Simülatörü

Hafta 11 görev 2 (beacon'larla haberleşme sonrası her beacon'a olan mesafenin teorik hesabı) için çalışma aracı. Hava aracını haritada sürükleyip her beacon'a olan gerçek mesafeyi, uçuş süresini (ToF), ölçülen gidiş-dönüş süresini (T_tur) ve bu süreden hesaplanan mesafeyi adım adım gösterir. Hata kaynakları (saat kayması, anten gecikmesi, zaman sayacının adımı, gürültü) kaydırıcılarla açılıp kapatılır.

Konum hesabı (multilaterasyon) burada yok; o, `aircraft/konum/` simülatöründe. Bu simülasyon yalnızca tek tek mesafelerin nasıl ölçüldüğüne odaklanır.

## Açma
`index.html` dosyasını tarayıcıda çift tıklayarak açın. Kurulum gerekmez. Yazı tipleri (Inter, JetBrains Mono) internetten gelir; bağlantı yoksa sistem yazı tipiyle çalışır.

## Kullanım
- **Görev 2 örnekleri:** her düğme bir çözümlü örneği açar (ayarları ve seçili beacon'ı kurar, kısa açıklama gösterir).
- **Harita:** hava aracını fareyle sürükle; beacon'a tıklayınca seçilir. Çizgilerin üstünde ölçülen mesafe yazar; seçili beacon'ın etrafındaki kesikli çember ölçülen mesafenin yere izdüşümüdür (hava aracı bu çemberin üstünde olmalı).
- **Zaman çizelgesi (alt):** seçili beacon için sorgu → bekleme → cevap akışı ve T_tur (ölçeksiz).
- **Tablo:** beacon başına gerçek 3B mesafe, 2B mesafe (z unutulursa), ToF, ölçülen mesafe, hata.
- **Adım adım:** seçili beacon için hesabın her adımı ve her hata kaynağının tek başına payı.

## Model (SS-TWR)
- Beacon T_cevap'ı kendi saatiyle bekler: gerçek bekleme = T_cevap / (1 + ppm_beacon) + anten gecikmesi.
- Hava aracı T_tur'u kendi saatiyle ölçer: (2·ToF + gerçek bekleme) · (1 + ppm_uçak) + gürültü, sonra sayacın adımına aşağı yuvarlanır.
- Mesafe: d = c · (T_tur − T_cevap) / 2. Hata = d − gerçek mesafe.

## Dosyalar
| Dosya | İçerik |
|---|---|
| `js/twr.js` | Beacon'lar, sayaçlar, TWR ölçüm modeli, hata payları |
| `js/simulasyon.js` | Harita, zaman çizelgesi, panel, örnek düğmeleri |

## Görev 2 özeti
Çözümlü örnekler (PDF): [`docs/calisma-notlari/TWR_Mesafe_Cozumlu_Ornekler.pdf`](../../docs/calisma-notlari/TWR_Mesafe_Cozumlu_Ornekler.pdf)

Hava aracı beacon'a sorgu gönderir, beacon bilinen bir süre (T_cevap) bekleyip cevap verir, hava aracı aradaki süreyi (T_tur) kendi saatiyle ölçer. T_tur = 2·ToF + T_cevap olduğundan mesafe d = c · (T_tur − T_cevap) / 2. Konumlar biliniyorsa teorik mesafe r = √(Δx² + Δy² + Δz²); beacon ve hava aracı aynı yerel ENU çerçevesinde olmalı (görev 1).

| # | Konu | Sonuç | Ders |
|---|---|---|---|
| 1 | Konumdan teorik mesafe (B3) | 151,66 m, ToF 505,9 ns | Işık 1 ns'de ≈ 0,3 m: sonucu bununla kontrol et |
| 2 | Ölçülen süreden mesafe (B1) | 487,85 m | Gidiş-dönüş için ÷2, bir kez |
| 3 | Zaman sayacının adımı | 1 µs → 150 m, 15,65 ps → 2,3 mm | Zaman damgasını yazılım değil, radyo çipi almalı |
| 4 | Anten gecikmesi 10 ns | +1,5 m, her ölçümde aynı | Sistematik hata: ortalama düzeltmez, kalibrasyon gerekir |
| 5 | z'yi unutmak (B5) | 62 m'de 7,6 m, 202 m'de 74 m | 3B hesapla; yükseklik için barometre gerekli |
| Ek | Beacon saati +20 ppm, T_cevap 1 ms | ≈ 3 m kısa | SS-TWR'de hata T_cevap ile büyür; çözüm DS-TWR |
