# Hava Aracı Modülü (İP-4)

Beacon mesafe ölçümlerinden konum üretir ve uçuş kartına GPS gibi verir.

## Akış
1. **TWR ölçümü:** Kendi zaman diliminde menzildeki beacon'lara sırayla sorgu gönder ve gidiş-dönüş süresinden mesafeyi hesapla. Eğik mesafe uzunsa LoRa, kısaysa UWB kullan.
2. **İlk konum:** Tüm ölçümlerden en küçük kareler (multilaterasyon) ile ilk konumu bul.
3. **Füzyon (EKF) uçuş kartında:** Modül kendi EKF'ini çalıştırmaz. Çözdüğü konumu doğruluğuyla (`horiz_accuracy`, `vert_accuracy`) birlikte verir; IMU ve barometreyle birleştirmeyi ArduPilot EKF3 yapar. Barometrik irtifa karttan (ya da modülün kendi sensöründen) alınıp konum çözümüne kısıt olarak eklenebilir.
4. **Aykırı ölçüm / NLOS:** Beklenenden çok sapan ölçümleri at.
5. **Bütünlük:** Görülen beacon sayısı ve HDOP'u kontrol et. Yetersizse fix kalitesini düşür.
6. **Çıktı:** MAVLink `GPS_INPUT` (5 Hz) + 1 Hz `HEARTBEAT`; kartta `GPS1_TYPE=14`. NMEA 0183 GGA/RMC yalnızca MAVLink kullanmayan kartlar için yedek.

> Başta çıkış NMEA ve EKF modülün içinde düşünülmüştü; sonra `GPS_INPUT` ve uçuş kartının EKF3'ü seçildi. Gerekçe: [`docs/kararlar.md`](../docs/kararlar.md) #7.

## Konum modülü ve simülatör (`konum/`)
Akıştaki 2. adımın ilk sürümü: konumu bilinen beacon direklerine olan mesafelerden hava aracının konumunu hesaplar. TWR henüz yok; mesafe gerçek konumdan hesaplanıp gürültü ekleniyor.

| Dosya | İçerik |
|---|---|
| `konum/harita.py` | Alan ve beacon direkleri (yerel x doğu, y kuzey, z yukarı; metre), JSON kaydet/yükle |
| `konum/olcum.py` | Menzildeki beacon'lar için gürültülü mesafe üretir (TWR yerine geçici) |
| `konum/cozucu.py` | Doğrusal ilk tahmin + Gauss-Newton en küçük kareler; HDOP, VDOP, artık RMS |
| `konum/donusum.py` | Yerel koordinat → enlem/boylam/irtifa (GPS_INPUT için) |
| `konum/uygulama.py` | Etkileşimli simülatör: drone'u haritada gezdir, hesaplanan konumu canlı gör |
| `konum/demo.py` | Sabit rota; hata grafiği ve CSV üretir (`konum/sonuclar/`) |
| `tests/test_konum.py` | Testler |

`aircraft/` klasöründe çalıştır (Python 3.10+, numpy, matplotlib; Tkinter Python ile gelir):

```
python -m konum.uygulama                  # simülatör penceresi
python -m konum.demo                      # LoRa benzeri, mesafe gürültüsü 1 m
python -m konum.demo --sigma 0.3 --baro   # UWB benzeri + barometre irtifası
python -m pytest tests
```

Simülatörde drone fareyle sürüklenir ya da ok tuşları / WASD ile gezdirilir (Shift ile 100 m). Konum 5 Hz'de hesaplanır.

- **Paket kaybı (%):** menzildeki her beacon'ın cevabı bu olasılıkla kaybolur; kayıp cevaplar haritada kırmızı kesikli çizgiyle, tabloda "kayıp" olarak görünür.
- **GPS_INPUT kutusu (sol alt):** modülün o çevrimde uçuş kartına göndereceği MAVLink `GPS_INPUT` alanları (fix_type, lat/lon ×10⁷, alt, HDOP/VDOP, horiz/vert_accuracy, beacon sayısı) ve son 10 saniyede konum bulunan çevrimlerin oranı. Konum yoksa fix_type 1 gösterilir. Harita başlangıç noktası `konum/donusum.py`'de (örnek: 41,0082° K, 28,9784° D, 85 m). Alanların nasıl doldurulduğu: [`docs/calisma-notlari/beacon_mesajlasma.md`](../docs/calisma-notlari/beacon_mesajlasma.md).

En az 4 beacon gerekir; barometre irtifası verilirse 3 yeter. Beacon'lar yerde olduğu için yükseklik zayıf bulunur (demo: dikey hata %95'te 8,7 m, yatay 1,4 m), barometre bu yüzden önemli.

## Doğrulama
Sahada yer istasyonu yok ([`kararlar.md`](../docs/kararlar.md) #12). Simülasyonda ve testte ise uçuş kartının bizim verdiğimiz konumu nasıl gördüğü, kartın yayınladığı `GPS_RAW_INT` mesajından izlenebilir (fix_type, eph = HDOP×100, satellites_visible = beacon sayısı); bunun için MAVProxy/QGC yalnızca gözlem aracı olarak kullanılır. Ayrıntı: [`docs/calisma-notlari/mavlink_gps_raw_int.md`](../docs/calisma-notlari/mavlink_gps_raw_int.md)
