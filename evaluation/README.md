# Test ve Değerlendirme (İP-5)

## Senaryolar
1. GPS kesintisi / aldatma
2. Beacon yerleşimi (optimizasyon ve altıgen ızgara karşılaştırması)
3. Beacon arızası
4. Arazi ve yansıma (NLOS)
5. Çoklu hava aracı (kapasite)
6. LoRa–UWB geçişi

## Yöntem
- Her senaryo farklı gürültü tohumlarıyla **en az 100 Monte Carlo** koşusu.
- Metrikler: yatay ve dikey hata (ortalama, RMSE, %95), HDOP, 5 Hz süreklilik, konum kaybı süresi, gecikme, paket kaybı, beacon sayısı.
- Hipotez testi: eşleştirilmiş t-testi veya Wilcoxon, α = 0,05.

## Hipotezler
- **H1:** Optimizasyonla yapılan yerleşim, altıgen ızgaradan daha az beacon kullanır.
- **H2:** LoRa + UWB + EKF birleşimi, tek teknolojili çözümlerden daha iyi sonuç verir.
- **H3:** Zaman dilimi planlamasıyla TWR, birden fazla hava aracında da 5 Hz'i korur.

Sonuç dosyaları `evaluation/results/` klasörüne yazılır (git'e eklenmez).
