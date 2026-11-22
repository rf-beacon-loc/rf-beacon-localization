# Gazebo ROS 2 Drone Simülasyonu

Hocanın görevi: Gazebo ROS 2 drone simülasyonunu çalıştırmak, drone sensörlerini incelemek ve bu sensörlerin neden kullanıldığını öğrenmek.

## Hazır şablon
| | ArduPilot SITL + Gazebo | PX4 SITL + Gazebo |
|---|---|---|
| Hazır model | `iris` (iris_runway) | `x500` |
| ROS 2 bağlantısı | `ardupilot_gz` (DDS dahili) | uXRCE-DDS köprüsü |
| Projeye uyumu | Yüksek: NMEA / `GPS_INPUT` kabul ediyor, GPS kesme ve glitch parametreleri var | İyi |

**Seçim: ArduPilot + `ardupilot_gz`** (raporlarımızda da ArduPilot yazıyor). Ortam: Ubuntu 24.04 + ROS 2 Jazzy + Gazebo Harmonic. WSL2 de çalışır ama yavaş olabilir.

```bash
ros2 launch ardupilot_gz_bringup iris_runway.launch.py
mavproxy.py --master udp:127.0.0.1:14550
# mode guided → arm throttle → takeoff 10
```

## Sensörler
| Sensör | Ne ölçer | Neden | Projeyle bağı |
|---|---|---|---|
| IMU | İvme ve açısal hız (~400 Hz) | Dengede kalmak için yönelimi hızlı hesaplamak | EKF'de beacon ölçümleriyle birleştirilecek |
| GPS | Mutlak konum ve hız (5–10 Hz) | IMU'nun zamanla kaymasını (drift) düzeltmek | Yerine beacon konumu gelecek |
| Barometre | Basınçtan yükseklik | GPS'in dikey hatası büyük | Beacon geometrisinde z ekseni zayıf olduğu için şart |
| Manyetometre | Kuzeye göre yön | Yaw için mutlak referans | Yön bilgisi |

GPS gidince EKF'nin mutlak konum referansı kalmaz ve drone sürüklenir. Projemiz bu boşluğu doldurmak için var.

## Test / demo
1. Kalkış, hover ve waypoint'e gitme.
2. `ros2 topic list` / `hz` / `echo` ile sensör verilerini okuma, PlotJuggler ile grafikleme.
3. `ros2 bag record -a` ile uçuşu kaydetme.
4. GPS'i kapatma (`SIM_GPS_DISABLE 1` veya sürüme göre `SIM_GPS1_ENABLE 0`), EKF uyarısını ve sürüklenmeyi gözlemleme.
5. Spoofing: `SIM_GPS_GLITCH_X/Y` parametreleriyle GPS'e sahte kayma verme.
