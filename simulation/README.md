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

## Yapılacaklar
- [ ] Kurulum ve hazır drone simülasyonunu çalıştırma (Hafta 8 görevi)
- [ ] Sensör verilerini ROS 2 topic'lerinden okuma ve grafikleme (PlotJuggler)
- [ ] GPS kesme (`SIM_GPS_DISABLE` / `SIM_GPS1_ENABLE`) ve glitch (`SIM_GPS_GLITCH_X/Y`) demosu
- [ ] Planlama çıktısından beacon modelli Gazebo dünyası üretme
- [ ] RF ölçüm modeli: mesafeye bağlı gürültü, menzil dışı kayıp, NLOS pozitif sapma, saat kayması
- [ ] Konum çıktısını NMEA veya `GPS_INPUT` ile SITL'e verme

Ayrıntılı notlar: [`docs/calisma-notlari/gazebo_drone_simulasyonu.md`](../docs/calisma-notlari/gazebo_drone_simulasyonu.md)
