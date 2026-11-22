# Çalışma Düzeni

## Branch kuralları

- `main` her zaman çalışan ve güncel olan sürümdür. `main`'e doğrudan commit atılmaz.
- Her iş için yeni bir branch açılır: `<tür>/<kısa-açıklama>`
  - `feat/planning-greedy` – yeni özellik
  - `fix/ekf-nan` – hata düzeltme
  - `docs/haftalik-rapor-10` – doküman
  - `sim/gazebo-beacon-world` – simülasyon
- İş bitince Pull Request (PR) açılır. En az bir ekip arkadaşı inceleyip onaylar, ardından `main`'e merge edilir.

## Commit mesajları

Kısa, Türkçe ve emir kipinde yazılır:

```
planning: açgözlü k-kapsama algoritmasını ekle
aircraft: EKF'ye aykırı ölçüm kontrolü ekle
docs: 10. hafta gelişme raporunu ekle
```

## Paralel çalışma

- Herkes kendi modül klasöründe çalışır (`planning/`, `simulation/`, `aircraft/` ...). Böylece çakışma (conflict) azalır.
- Modüller arası veri formatı (beacon listesi, ölçüm mesajı, konum çıktısı) değişecekse önce bir issue açılıp konuşulur.
- Görevler GitHub Issues'da tutulur. Her issue'nun bir sorumlusu ve iş paketi etiketi olur (`İP-2`, `İP-3` ...).

## Dokümanlar

- Word ve PDF dosyaları `docs/` altında durur. Güncellemede dosyanın üzerine yazılır, eski sürümler git geçmişinde kalır. `_v2`, `_son`, `_son_son` gibi kopyalar açılmaz.
- Git, Word dosyalarını birleştiremez. Aynı .docx dosyasını iki kişi aynı anda düzenlememeli; düzenlemeden önce ekibe haber verin.
