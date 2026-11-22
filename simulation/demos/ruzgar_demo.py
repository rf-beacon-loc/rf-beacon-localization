#!/usr/bin/env python3
"""Ruzgarli GPS kesme demosu.
Drone 10 m'de asili; t=2 s ruzgar (yandan sabit kuvvet), t=8 s GPS kesilir.
Olculen: (1) gercek suruklenme  (2) EKF tahmin hatasi."""
import csv, math, os, subprocess, sys, time
from pymavlink import mavutil

KUVVET = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0   # Newton, dogu yonunde
LOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sonuclar", "ruzgar_demo.csv")
RUZGAR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ruzgar.sh")

m = mavutil.mavlink_connection("udpin:0.0.0.0:14551", source_system=254)
m.wait_heartbeat(timeout=30)
m.target_system, m.target_component = 1, 1
m.mav.request_data_stream_send(1, 1, mavutil.mavlink.MAV_DATA_STREAM_ALL, 10, 1)

def param(isim, deger):
    for _ in range(5):
        m.mav.param_set_send(1, 1, isim.encode(), float(deger), mavutil.mavlink.MAV_PARAM_TYPE_REAL32)
        msg = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=2)
        if msg and msg.param_id.strip("\x00") == isim:
            print(f"   PARAM {isim} = {msg.param_value:g}", flush=True); return
    print(f"   UYARI: {isim} ayarlanamadi", flush=True)

def ruzgar(fx):
    print("  ", subprocess.run([RUZGAR, str(fx), "0"], capture_output=True, text=True).stdout.strip(), flush=True)

son = {"gercek": None, "tahmin": None, "alt": 0.0, "mod": ""}
def oku(sure):
    bitis = time.time() + sure
    while time.time() < bitis:
        msg = m.recv_match(blocking=True, timeout=0.2)
        if not msg or msg.get_srcSystem() != 1:
            continue
        t = msg.get_type()
        if t == "SIMSTATE":
            son["gercek"] = (msg.lat / 1e7, msg.lng / 1e7)
        elif t == "GLOBAL_POSITION_INT":
            son["tahmin"] = (msg.lat / 1e7, msg.lon / 1e7); son["alt"] = msg.relative_alt / 1000
        elif t == "HEARTBEAT":
            son["mod"] = mavutil.mode_string_v10(msg)
        elif t == "STATUSTEXT":
            print("     AP:", msg.text, flush=True)

def mesafe(a, b):
    if not a or not b: return float("nan")
    dy = (a[0] - b[0]) * 111320.0
    dx = (a[1] - b[1]) * 111320.0 * math.cos(math.radians(a[0]))
    return math.hypot(dx, dy)

ruzgar(0)
print("1) GPS aciliyor", flush=True)
param("SIM_GPS1_ENABLE", 1); oku(8)
print("2) Kalkis 10 m", flush=True)
m.set_mode(m.mode_mapping()["GUIDED"]); time.sleep(1)
m.arducopter_arm(); m.motors_armed_wait()
m.mav.command_long_send(1, 1, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, 10)
t0 = time.time()
while son["alt"] < 9.0 and time.time() - t0 < 40: oku(0.5)
oku(3)
baslangic_konum = son["gercek"]
print(f"3) Asili duruyor ({son['alt']:.1f} m). Ruzgar t=2 s, GPS kesme t=8 s", flush=True)

satirlar, t_bas = [], time.time()
ruzgar_acik = gps_kapali = False
while time.time() - t_bas < 45:
    t = time.time() - t_bas
    if not ruzgar_acik and t >= 2:
        ruzgar(KUVVET); ruzgar_acik = True
    if not gps_kapali and t >= 8:
        param("SIM_GPS1_ENABLE", 0); gps_kapali = True; print("   >>> GPS KESILDI", flush=True)
    oku(0.5)
    sur = mesafe(son["gercek"], baslangic_konum)
    hata = mesafe(son["gercek"], son["tahmin"])
    satirlar.append([round(t, 1), int(ruzgar_acik), int(gps_kapali), round(sur, 2), round(hata, 2), round(son["alt"], 1), son["mod"]])
    if int(t * 2) % 4 == 0:
        print(f"   t={t:5.1f}s  ruzgar={'VAR' if ruzgar_acik else 'yok'}  gps={'KAPALI' if gps_kapali else 'acik  '}"
              f"  mod={son['mod']:<8} gercek suruklenme={sur:6.1f} m  tahmin hatasi={hata:6.1f} m", flush=True)

with open(LOG, "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["t_s", "ruzgar", "gps_kapali", "suruklenme_m", "tahmin_hatasi_m", "irtifa_m", "mod"]); w.writerows(satirlar)
print("Kayit:", LOG, flush=True)
print("4) Ruzgar kapaniyor, GPS aciliyor, inis", flush=True)
ruzgar(0); param("SIM_GPS1_ENABLE", 1); oku(3)
m.set_mode(m.mode_mapping()["LAND"])
print("Bitti", flush=True)
