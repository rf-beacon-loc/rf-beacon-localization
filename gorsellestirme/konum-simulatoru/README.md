# Konum Simülatörü (tarayıcı / telefon sürümü)

`aircraft/konum/uygulama.py` masaüstü simülatörünün tek dosyalık HTML/JavaScript karşılığı. Tkinter telefonda çalışmadığı için yazıldı; telefon, tablet ve bilgisayar tarayıcısında açılır.

## Açma
`index.html` dosyasını tarayıcıda açın. Kurulum gerekmez (yalnızca yazı tipleri internetten gelir, yoksa sistem yazı tipi kullanılır).

## İçerik
- Aynı örnek harita (10 direk, 2 × 2 km), aynı ayarlar: irtifa, mesafe gürültüsü σ, menzil, paket kaybı, barometre, otomatik rota.
- Drone parmakla/fareyle sürüklenir; klavyede ok tuşları / WASD (Shift ile 100 m).
- Hesap Python modüllerinin birebir karşılığıdır: `olcum.py` (gürültülü mesafe), `cozucu.py` (doğrusal ilk tahmin + ağırlıklı Gauss-Newton, ayna çözüm, HDOP/VDOP), `donusum.py` (yerel → WGS-84) ve GPS_INPUT alanları.
- Python tarafı değişirse bu dosya da elle güncellenmelidir; referans uygulama Python'dur ve testler (`aircraft/tests/`) onu doğrular.
