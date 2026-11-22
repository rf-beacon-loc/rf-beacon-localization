# Planlama Modülü (İP-2)

Verilen bir bölge için beacon sayısını, yerleşimini ve haberleşme planını otomatik üretir.

## Girdi
- Kapsanacak alan ve beacon konabilecek alan (çokgen, GeoJSON)
- Araç sınıfı ve uçuş yüksekliği
- Radyo menzilleri (LoRa / UWB)
- SRTM arazi yükseklik verisi

## Adımlar
1. Alanı değerlendirme noktalarına böl.
2. Her aday beacon ile her nokta arasında görüş hattı (SRTM), eğik mesafe ve radyo ufku hesapla: d ≈ 4,12 (√h1 + √h2) km.
3. **k-kapsama** (k = 4) ve ağ bağlılığı koşuluyla beacon sayısını en aza indir. Hızlı çözüm için açgözlü algoritma, küçük bölgelerde kalite kontrolü için OR-Tools ile tamsayı programlama.
4. Komşu beacon'lara çizge boyama ile zaman dilimi ve kanal ata.
5. Her nokta için HDOP ve beklenen hata haritasını üret.
6. Karşılaştırma tabanı olarak **altıgen ızgara** yerleşimini üret (hedef: en az %10 daha az beacon).

## Çıktı
- Beacon listesi (konum, radyo tipi, kanal, zaman dilimi)
- Kapsama, HDOP ve hata haritaları
- Gazebo dünya dosyası (`simulation/` için)

## Kütüphaneler
NumPy, SciPy, Shapely, pyproj, NetworkX, OR-Tools
