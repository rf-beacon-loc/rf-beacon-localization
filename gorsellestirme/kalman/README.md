# Kalman Simülatörü (1B yükseklik)

Görev 4 (Hafta 11): "Kalman filtresi öğrenilecek. Anlamak için simülasyon yapılacak."

Tek boyutlu Kalman filtresi, tırmanan bir hava aracının yüksekliğini gürültülü ölçümlerle izler. Amaç sistemin son EKF'ini yazmak değil, filtrenin davranışını görerek anlamak. Gösterim, elle çözülen alıştırmalarla aynı.

## Kullanım

`index.html` dosyasını tarayıcıda aç. Kurulum gerekmez.

- **Deneyler:** önce soruyu kâğıtta cevapla, sonra "Tahminimi yaptım → uygula" ile karşılaştır.
- **Seçili adım:** bir grafiğe ya da tablo satırına tıkla (veya ◀ ▶ ok tuşlarını kullan). O adımın formülleri, sayılar yerine konmuş olarak gösterilir.
- **Filtrenin ayarı (Q, R, P₀, x₀):** filtrenin dünya hakkındaki varsayımları.
- **Gerçek dünya:** gerçek süreç ve ölçüm gürültüsü, ölçüm kesintisi. Q = gerçek süreç varyansı ve R = gerçek ölçüm varyansı ise filtre doğru ayarlıdır.

## Model

```
Öngörü:   x⁻ = x + v·Δt          P⁻ = P + Q
Kazanç:   K  = P⁻ / (P⁻ + R)
Düzeltme: x  = x⁻ + K·(z − x⁻)    P  = (1 − K)·P⁻
```

Ölçüm gelmeyen adımda düzeltme atlanır: x = x⁻, P = P⁻. √P, modülün `GPS_INPUT` mesajındaki `vert_accuracy` alanına karşılık gelir.

Gerçek dünya: hᵏ = hᵏ⁻¹ + v·Δt + w (w ~ N(0, gerçek süreç varyansı)); ölçüm z = h + n (n ~ N(0, gerçek ölçüm varyansı)). Gürültü tohumludur, aynı ayar her açılışta aynı sonucu verir.

## Grafikler

| Grafik | Ne gösterir |
|---|---|
| Hata | Ölçümün ve tahminin gerçek yükseklikten farkı, ±√P bandı |
| K | Kalman kazancı; kesikli çizgi uzun sürede oturduğu değer |
| P | Testere dişi: öngörüde P artar (+Q), düzeltmede düşer (×(1−K)) |

## Doğrulama

`js/kalman.js` Node ile de çalışır (`require('./js/kalman.js')`). Kontrol edilenler:

| Durum | Beklenen | Çıkan |
|---|---|---|
| Elle çözülen tablo (x₀ 100, P₀ 3,5, Q 0,5, R 1, ölçüm 103 / 104,5 / 106,5) | K = 0,80 / 0,57 / 0,52 | aynı |
| Tek satır (x₀ 50, P₀ 1,5, v 3, R 2, ölçüm 54) | x = 53,5, P = 1 | aynı |
| Oturan K (Q 0,5, R 1) | 0,50 | 0,500 |
| Kesinti 25–40. s | P 0,5 → 8,5, sonraki K ≈ 0,90 | aynı |
| Doğru ayarda hatanın ±√P içinde kalma oranı (200 tohum) | ≈ %68 | %68,3 |

## Dosyalar

- `index.html`: sayfa ve stil
- `js/kalman.js`: model (gerçek dünya üretimi, filtre, oturan K)
- `js/simulasyon.js`: arayüz
