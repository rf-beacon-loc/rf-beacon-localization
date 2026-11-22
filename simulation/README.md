# Simülasyon Ortamı (İP-3)

ROS 2 + Gazebo + ArduPilot SITL ile sanal İHA uçurulur. GPS istenen anda kapatılır veya sahte konum verdirilir, beacon sistemi devreye girer.

## Ortam
- Ubuntu 24.04, ROS 2 Jazzy, Gazebo Harmonic
- ArduPilot SITL + `ardupilot_gz` (hazır `iris` quadcopter, `iris_runway` dünyası)

## Çalıştırma (taslak)
```bash
ros2 launch ardupilot_gz_bringup iris_runway.launch.py
mavproxy.py --master udp:127.0.0.1:14550
# MAVProxy: mode guided / arm throttle / takeoff 10
```

> **Önemli:** `ardupilot_gz` kurulumu `AHRS_EKF_TYPE = 10` ile geliyor. Bu modda ArduPilot simülatörün kusursuz konumunu kullanır ve GPS kesilince hiçbir şey olmaz. MAVProxy'de `param set AHRS_EKF_TYPE 3` yazın (EKF3); değer kalıcı kaydedilir.

## Demolar ([`demos/`](demos/))
Simülasyon açıkken WSL'de çalıştırılır. Betikler MAVLink'i `udp:14551` portundan dinler (pymavlink gerekir).

| Dosya | Ne yapar |
|---|---|
| `gps_kes_demo.py` | Kalkar, 3 m/s ileri uçar, 5. saniyede GPS'i keser; gerçek konum (`SIMSTATE`) ile EKF tahmini (`GLOBAL_POSITION_INT`) farkını kaydeder |
| `ruzgar_demo.py [kuvvet_N]` | 10 m'de asılıyken 2. saniyede yandan sabit kuvvet (rüzgâr), 8. saniyede GPS kesme; gerçek sürüklenmeyi ve tahmin hatasını kaydeder |
| `ruzgar.sh <Fx> <Fy>` | Gazebo'da drone'a sabit kuvvet uygular, `0 0` kapatır |
| `sim_kapat.sh` | Simülasyonla ilgili tüm süreçleri kapatır |
| `sonuclar/*.csv` | 17 Kasım 2026 koşularının ölçümleri |

Sonuçların yorumu: [`docs/calisma-notlari/gazebo_drone_simulasyonu.md`](../docs/calisma-notlari/gazebo_drone_simulasyonu.md#sonuçlar-17-kasım-2026)

## Yapılacaklar
- [x] Kurulum ve hazır drone simülasyonunu çalıştırma (Hafta 8 görevi)
- [ ] Sensör verilerini ROS 2 topic'lerinden okuma ve grafikleme (PlotJuggler). Topic'ler ve hızları ölçüldü, grafikleme yapılmadı
- [x] GPS kesme demosu (`SIM_GPS1_ENABLE`), rüzgârlı ve rüzgârsız
- [ ] GPS glitch / spoofing demosu (`SIM_GPS_GLITCH_X/Y`; yeni sürümlerde `SIM_GPS1_GLTCH_X/Y` olabilir, `param show SIM_GPS1_*` ile bakın)
- [ ] Planlama çıktısından beacon modelli Gazebo dünyası üretme
- [ ] RF ölçüm modeli: mesafeye bağlı gürültü, menzil dışı kayıp, NLOS pozitif sapma, saat kayması
- [ ] Konum çıktısını NMEA veya `GPS_INPUT` ile SITL'e verme

Ayrıntılı notlar: [`docs/calisma-notlari/gazebo_drone_simulasyonu.md`](../docs/calisma-notlari/gazebo_drone_simulasyonu.md)
