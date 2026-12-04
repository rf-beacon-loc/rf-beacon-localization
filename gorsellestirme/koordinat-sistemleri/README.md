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

## Görev 1 özeti: lokal ve global konum, aralarındaki dönüşüm
PDF hâli: [`docs/calisma-notlari/Lokal_Global_Konum_Donusumu.pdf`](../../docs/calisma-notlari/Lokal_Global_Konum_Donusumu.pdf)

**Global konum.** Tüm Dünya için ortak bir referansa göre verilen konum. Projede GPS'in de kullandığı WGS-84 sistemini kullanıyoruz. WGS-84 iki şey tanımlar: Dünya'yı temsil eden bir elipsoid (a = 6 378 137 m, 1/f = 298,257) ve orijini Dünya'nın kütle merkezinde olan, Dünya ile birlikte dönen bir eksen takımı (ECEF). Aynı nokta iki şekilde yazılabilir: ECEF'te (X, Y, Z) metre olarak, LLH'de enlem φ, boylam λ ve elipsoidden yükseklik h olarak. İkisi de globaldir ve birbirine dönüştürülebilir. Farklı ülkeler farklı elipsoidler (datum) kullanabildiği için doğru datumu seçmek önemlidir; örneğin İsviçre'nin eski sistemi CH1903 ile WGS-84 karıştırılırsa konum yaklaşık 160 m kayar.

**Lokal konum.** Belirli bir bölgedeki sabit bir orijine göre verilen konum. Evrensel değildir, yalnızca o bölgeyi kapsar. Orijin yere sabit bir noktadır, hareket etmez (projede hangi noktanın orijin olacağına henüz karar verilmedi). Orijinde yere teğet bir düzlem kurulur: E doğuyu, N kuzeyi, U yukarıyı gösterir. Bu sisteme ENU denir, birimi metredir. Kullanmamızın sebebi: beacon'lara olan mesafeler metre cinsinden ölçülüyor ve konum hesabı (multilaterasyon, Kalman) metre cinsinden düz bir eksen takımında çok daha kolay yapılıyor.

**Açık soru: Doğrudan global konum kullanılamaz mı?** Kullanılabilir; konum hesabı ECEF'te de yapılabilir ve bunun için GPS gerekmez. Beacon'ların konumu kurulumda bir kez ölçülüp WGS-84'te kaydedilir; GPS karıştırılsa (jamming) bile bu kayıtlı değerler değişmez. Yine de lokal sistem tercih edilir: (1) ECEF sayıları ~6,4 milyon metre büyüklüğündedir; ESP32 gibi kartlarda 32 bit `float` ile bu büyüklükteki sayıların çözünürlüğü ~0,5 m'ye düşer, ENU'da ise sayılar birkaç km olduğundan milimetrenin altında kalır. (2) ENU'nun eksenleri anlamlıdır: U doğrudan yüksekliktir, barometre ve IMU ile kolayca birleşir, Kalman modeli sadeleşir. (3) Saha küçüktür, lokal düzlem yeterlidir. Global konum yalnızca iki yerde gerekir: orijinin WGS-84 koordinatı (kurulumda bir kez) ve uçuş kartına giden çıktı (`GPS_INPUT`).

**Lokalden globale dönüşüm.** Hava aracının konumu önce lokal (e, n, u) olarak hesaplanır; uçuş kartı ise `GPS_INPUT` mesajında enlem ve boylam bekler. Dönüşüm üç adımdır:
1. ΔX = Rᵀ · [e n u]. R, orijinin enlem ve boylamından kurulan dönme matrisidir; Rᵀ lokal eksenleri ECEF yönlerine çevirir.
2. X = X₀ + ΔX. X₀ orijinin ECEF koordinatıdır; ΔX yalnızca orijinden olan farktır.
3. ECEF → (φ, λ, h). Yinelemeli çözülür, çünkü φ ve h denklemin iki tarafında da geçer.

Ters yön (globalden lokale): (φ, λ, h) → ECEF, ardından [e n u] = R · (X − X₀).

**Kısayolun hatası.** Dünyayı düz kabul edip enlem/boylamı doğrudan metreden hesaplarsak teğet düzlem ile gerçek yüzey ayrılır. 2 km'de bu ayrılma Pisagor ile yaklaşık 0,31 m çıkar ve **dikey** yöndedir; hata yaklaşık d²/2R ile büyür (10 km'de ~7,8 m). Yaygın kısayollar 2 km'de yatayda da 20 cm – 3 m hata verdi. UWB'den 10–30 cm doğruluk beklediğimiz için bu hata ölçüm hatasıyla aynı büyüklükte; bu yüzden projede kısayol yerine kesin dönüşüm zinciri kullanılmalı.

| Mesafe | Yöntem | Doğu (m) | Kuzey (m) | Yukarı (m) |
|---|---|---|---|---|
| 2 km | 111320 m/derece kısayolu | +2,03 | −2,78 | −0,31 |
| 2 km | `yerelden_wgs84` (eğrilik yarıçaplı) | −0,22 | +0,21 | −0,31 |
| 10 km | 111320 m/derece kısayolu | +4,85 | −10,53 | −7,84 |
| 10 km | `yerelden_wgs84` | −6,40 | +4,38 | −7,84 |

*Tablo: ENU (1000, 800, 120) yönünde noktalar kısayolla enlem/boylama çevrilip kesin zincirle geri ENU'ya çevrildi; değerler geri gelen − gerçek. Orijin 41,0082° K, 28,9784° D.*
