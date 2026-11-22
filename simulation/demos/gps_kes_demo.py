#!/usr/bin/env python3
"""GPS kesme demosu: kalk, ileri uç, uçarken GPS'i kapat,
gerçek konum (SIMSTATE) ile EKF tahmini (GLOBAL_POSITION_INT) farkını kaydet."""
import csv, math, os, sys, time
from pymavlink import mavutil

LOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sonuclar", "gps_kes_demo.csv")
m = mavutil.mavlink_connection("udpin:0.0.0.0:14551", source_system=254)
m.wait_heartbeat(timeout=30)
m.target_system, m.target_component = 1, 1
print("Baglandi, sistem", m.target_system, flush=True)

def stream_iste():
    for sid in (mavutil.mavlink.MAV_DATA_STREAM_ALL,):
        m.mav.request_data_stream_send(m.target_system, m.target_component, sid, 10, 1)

def param(isim, deger):
    for _ in range(5):
        m.mav.param_set_send(m.target_system, m.target_component, isim.encode(), float(deger),
                             mavutil.mavlink.MAV_PARAM_TYPE_REAL32)
        msg = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=2)
        if msg and msg.param_id.strip("\x00") == isim:
            print(f"PARAM {isim} = {msg.param_value}", flush=True)
            return True
    print(f"UYARI: {isim} ayarlanamadi", flush=True)
    return False

def mod(isim):
    m.set_mode(m.mode_mapping()[isim])
    time.sleep(1)

son = {"gercek": None, "tahmin": None, "alt": 0.0}
olaylar = []
def oku(sure):
    t_bitis = time.time() + sure
    while time.time() < t_bitis:
        msg = m.recv_match(blocking=True, timeout=0.2)
        if not msg:
            continue
        tip = msg.get_type()
        if tip == "SIMSTATE":
            son["gercek"] = (msg.lat / 1e7, msg.lng / 1e7)
        elif tip == "GLOBAL_POSITION_INT":
            son["tahmin"] = (msg.lat / 1e7, msg.lon / 1e7)
            son["alt"] = msg.relative_alt / 1000.0
        elif tip == "STATUSTEXT":
            print("  AP:", msg.text, flush=True)
            olaylar.append(msg.text)

def fark_m(a, b):
    if not a or not b:
        return float("nan")
    dlat = (a[0] - b[0]) * 111320.0
    dlon = (a[1] - b[1]) * 111320.0 * math.cos(math.radians(a[0]))
    return math.hypot(dlat, dlon)

def hiz_gonder(vx):
    m.mav.set_position_target_local_ned_send(
        0, m.target_system, m.target_component, mavutil.mavlink.MAV_FRAME_LOCAL_NED,
        0b0000111111000111, 0, 0, 0, vx, 0, 0, 0, 0, 0, 0, 0)

stream_iste()
print("1) GPS aciliyor, kilit bekleniyor", flush=True)
param("SIM_GPS1_ENABLE", 1)
oku(8)

print("2) GUIDED + arm + kalkis 10 m", flush=True)
mod("GUIDED")
m.arducopter_arm()
m.motors_armed_wait()
m.mav.command_long_send(m.target_system, m.target_component,
                        mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, 10)
t0 = time.time()
while son["alt"] < 9.0 and time.time() - t0 < 40:
    oku(0.5)
print(f"   irtifa {son['alt']:.1f} m", flush=True)

satirlar = []
baslangic = time.time()
gps_kesildi = None
print("3) 3 m/s ileri ucus; 5. saniyede GPS kesilecek", flush=True)
while time.time() - baslangic < 45:
    t = time.time() - baslangic
    if t < 20:
        hiz_gonder(3.0)
    if gps_kesildi is None and t >= 5:
        param("SIM_GPS1_ENABLE", 0)
        gps_kesildi = t
        print("   >>> GPS KESILDI", flush=True)
    oku(0.5)
    f = fark_m(son["gercek"], son["tahmin"])
    satirlar.append([round(t, 1), int(gps_kesildi is not None and t >= gps_kesildi), round(f, 2)])
    if int(t * 2) % 4 == 0:
        print(f"   t={t:5.1f}s  gps={'KAPALI' if gps_kesildi and t>=gps_kesildi else 'acik  '}  tahmin hatasi={f:7.2f} m", flush=True)

with open(LOG, "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["t_s", "gps_kapali", "hata_m"]); w.writerows(satirlar)
print("Kayit:", LOG, flush=True)

print("4) GPS geri aciliyor, inis", flush=True)
param("SIM_GPS1_ENABLE", 1)
oku(3)
mod("LAND")
print("Bitti", flush=True)
