# Koordinat Sistemleri Görselleştirmesi

Hafta 11 görev 1 (lokal konum / global konum ve dönüşüm) için çalışma aracı. ECEF, LLH (enlem/boylam/yükseklik), datum dönüşümünü ve lokal ENU çerçevesini 3B sahnede, kaydırıcılarla oynatarak gösterir.

## Açma
`index.html` dosyasını tarayıcıda çift tıklayarak açın. Kurulum gerekmez; Three.js, dünya haritası verisi ve yazı tipleri internetten (cdnjs, jsdelivr, Google Fonts) yüklendiği için bağlantı gerekir. Harita yüklenemezse sahne haritasız çalışır.

## Sekmeler
| Sekme | Ne gösteriyor |
|---|---|
| ECEF | X, Y, Z eksenleri ve P noktasının bu eksenlerdeki uzunlukları (u-blox Şekil 14) |
| LLH | φ, λ, h; yüzeye dik çizgi (normal) ve R_N; jeodezik enlem φ ile merkezden ölçülen ψ farkı; geoid, h, H, N (u-blox Şekil 13, 15) |
| Datum | 7 parametreli dönüşüm (ΔX, ΔY, ΔZ, φx, φy, φz, m); CH1903 örneği ve yanlış datum seçilirse oluşan kayma (u-blox Şekil 16, Tablo 3) |
| ENU (lokal) | Orijinde yere teğet doğu-kuzey-yukarı çerçevesi; ECEF ↔ ENU formülleri; düz dünya varsayımının yüzeyden ayrılması (2 km'de ~31 cm) |

Sağ paneldeki sayılar gerçek WGS-84 değerleridir. Çizimdeki basıklık, geoid ve datum büyüklükleri ise görünsün diye abartılmıştır; abartma oranları ekranda yazar.

## Dosyalar
| Dosya | İçerik |
|---|---|
| `js/geodezi.js` | Hesaplar: elipsoid, LLH ↔ ECEF (denklem 17a–22a), 7 parametreli datum dönüşümü, ECEF ↔ ENU |
| `js/gorsel.js` | Three.js sahnesi ve panel |
| `js/harita.js` | Dünya haritası: kara dolgusu (doku) ile kıyı ve ülke sınırı çizgileri |

## Kaynaklar
- u-blox, *GPS Compendium* (GPS-X-02007-D), bölüm 2.3, s. 18–24
- Fixposition, *Global and local coordinate systems*: https://docs.fixposition.com/fd/global-and-local-coordinate-systems
- Harita verisi: Natural Earth 1:110m, `world-atlas` paketi (https://github.com/topojson/world-atlas)

## Notlar
- u-blox datum dönmelerinin işaret kuralını vermiyor. "Koordinat çerçevesi" kuralı kullanıldı: Tablo 3'teki CH1903 değerleri bu kuralla swisstopo'nun resmi 3 parametreli dönüşümüyle (674,374 / 15,056 / 405,346 m) Bern'de ~0,3 m içinde uyuşuyor, ters kuralla ~30 m sapıyor.
- Tablo 3'ün PDF'ten çıkarılan metninde sütunlar kayık; CH1903 değerleri φx = 0,8065″, φy = 0,5789″, φz = 0,9542″, m = 5,66 ppm olarak okundu.
- Geoid yüzeyi gerçek bir model değil, fikir vermek için birkaç dalganın toplamıdır. Gerçek N için EGM96/EGM2008 gerekir.
