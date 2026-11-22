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

## Kurulum notları (WSL2, Ubuntu 24.04)
Kurulumda karşılaşılan sorunlar ve çözümleri:

| Sorun | Çözüm |
|---|---|
| `micro_ros_agent` derlenmiyor (`fastcdr` 1.x istiyor, Jazzy'de 2.x var) | Depo listesi Humble dalını indiriyor: `git -C src/micro_ros_agent checkout jazzy` |
| `ros_gz` ve `sdformat_urdf` kaynaktan derlenmeye çalışılıyor, sistemdekilerle çakışıyor | `src/ros_gz`'yi `src` dışına taşıyın, `/opt/ros/jazzy`'deki hazır sürüm kullanılsın |
| `microxrceddsgen` bulunamıyor / `Unsupported class file major version 65` | Gradle 7.6 Java 21'i tanımıyor. `sudo apt install openjdk-17-jdk-headless` ve `JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 ./gradlew assemble` |
| Drone modeli bulunamıyor (`package://ardupilot_gazebo/...`) | `SDF_PATH` ve `GZ_SIM_RESOURCE_PATH`'e `~/ardu_ws/install/ardupilot_gazebo/share` ekleyin |
| GPS kesilince hiçbir şey olmuyor | Varsayılan `AHRS_EKF_TYPE = 10` simülatörün kusursuz konumunu kullanıyor. `param set AHRS_EKF_TYPE 3` |

Kısayol olarak `~/.bashrc`'ye eklenebilir:

```bash
alias ardusim='source /opt/ros/jazzy/setup.bash && source ~/ardu_ws/install/setup.bash && export SDF_PATH=$SDF_PATH:$HOME/ardu_ws/install/ardupilot_gazebo/share GZ_SIM_RESOURCE_PATH=$GZ_SIM_RESOURCE_PATH:$HOME/ardu_ws/install/ardupilot_gazebo/share && cd ~ && ros2 launch ardupilot_gz_bringup iris_runway.launch.py'
```

## Sonuçlar (17 Kasım 2026)

### Ölçülen sensör hızları
| Sensör | ROS 2 topic | Hız |
|---|---|---|
| IMU | `/imu` | ~620 Hz |
| GPS | `/navsat` | ~15 Hz |
| Barometre | `/air_pressure` | ~20 Hz |
| Manyetometre | `/magnetometer` | ~20 Hz |
| EKF çıktısı | `/ap/v1/pose/filtered` | ~19 Hz |

Gazebo sensörlerinin covariance değerleri 0, yani sensörler şu an gürültüsüz. Gürültü RF ölçüm modeliyle eklenecek.

`/navsat` Gazebo'nun kendi sensörüdür ve GPS kesilse de yayına devam eder (gerçek konum referansı). ArduPilot'un kullandığı GPS `/ap/v1/navsat`'tır; kesilince durur.

### GPS kesme demosu ([`gps_kes_demo.csv`](../../simulation/demos/sonuclar/gps_kes_demo.csv))
Drone 3 m/s ileri uçarken 5,4. saniyede GPS kesildi.

| Süre | Olay |
|---|---|
| 0–5 s | Hata ~0,1 m, EKF IMU'yu GPS ile düzeltiyor |
| ~13 s | `EKF variance: position lost` → `EKF Failsafe: changed to Land Mode` |
| ~22 s | `EKF3 stopped aiding`, hata hızla büyümeye başlıyor |
| ~32 s | `SmartRTL deactivated: bad position` |
| 44 s | Tahmin hatası 72 m |

### Rüzgârlı GPS kesme demosu ([`ruzgar_demo.csv`](../../simulation/demos/sonuclar/ruzgar_demo.csv))
10 m'de asılı drone'a 2. saniyede yandan 1 N kuvvet, 8. saniyede GPS kesme.

- GPS açıkken drone rüzgâra rağmen yerinde kaldı (sürüklenme < 0,15 m).
- GPS kesildikten sonra ~18. saniyede LAND moduna geçti, ~23. saniyede konum desteği bitti.
- 44. saniyede gerçek sürüklenme 106 m, otopilotun tahmin hatası 96 m.

Not: Rüzgâr sabit kuvvetle modellendi ve simülasyonda hava sürtünmesi yok, bu yüzden drone durmadan hızlanıyor. Değerler gerçeğe göre abartılı; asıl mesaj GPS'siz otopilotun sürüklendiğini fark edememesi.
