"""Demo: drone alanın dışından girer, beacon mesafelerinden konumunu hesaplar.

Çalıştırma (aircraft/ klasöründen):
    python -m konum.demo
    python -m konum.demo --sigma 0.3 --baro       # UWB benzeri gürültü + barometre
Çıktılar: konum/sonuclar/demo.csv ve demo.png
"""
from __future__ import annotations

import argparse
import csv
from pathlib import Path

import numpy as np

from .cozucu import konum_hesapla
from .harita import ornek_harita
from .olcum import mesafeleri_olc

CIKTI = Path(__file__).parent / "sonuclar"


def ucus_yolu(hiz: float = 15.0, hz: float = 5.0) -> np.ndarray:
    """Alanın batısından giren, içeride dolaşan bir rota. Her satır (t, x, y, z)."""
    noktalar = np.array([
        [-900, 400, 60], [300, 500, 80], [1200, 1500, 100],
        [1700, 900, 80], [900, 300, 60], [500, 1400, 70],
    ], dtype=float)
    yol, t = [], 0.0
    for a, b in zip(noktalar[:-1], noktalar[1:]):
        adim = int(np.linalg.norm(b - a) / hiz * hz)
        for k in range(adim):
            yol.append([t, *(a + (b - a) * k / adim)])
            t += 1.0 / hz
    return np.array(yol)


def calistir(sigma: float, menzil: float, baro: bool, tohum: int) -> list[dict]:
    harita = ornek_harita()
    rng = np.random.default_rng(tohum)
    kayit, onceki = [], None
    for t, x, y, z in ucus_yolu():
        gercek = np.array([x, y, z])
        olcumler = mesafeleri_olc(gercek, harita, sigma=sigma, menzil=menzil, rng=rng)
        irtifa = z + rng.normal(0, 0.5) if baro else None
        s = konum_hesapla(olcumler, harita, sigma=sigma, irtifa=irtifa, ilk_tahmin=onceki)
        onceki = s.konum if s.basarili else None
        satir = {"t": round(t, 2), "gercek_x": x, "gercek_y": y, "gercek_z": z,
                 "beacon": s.beacon_sayisi, "basarili": s.basarili}
        if s.basarili:
            e = s.konum - gercek
            satir.update(tahmin_x=s.konum[0], tahmin_y=s.konum[1], tahmin_z=s.konum[2],
                         yatay_hata=float(np.hypot(e[0], e[1])), dikey_hata=float(abs(e[2])),
                         hdop=s.hdop, vdop=s.vdop)
        kayit.append(satir)
    return kayit


def ozet(kayit: list[dict]) -> str:
    ok = [k for k in kayit if k["basarili"]]
    yh = np.array([k["yatay_hata"] for k in ok])
    dh = np.array([k["dikey_hata"] for k in ok])
    ilk = next((k["t"] for k in ok), None)
    return (f"{len(kayit)} adım, {len(ok)} tanesinde konum bulundu (%{100 * len(ok) / len(kayit):.1f}); "
            f"ilk konum t = {ilk} s\n"
            f"Yatay hata: ortalama {yh.mean():.2f} m, %95 {np.percentile(yh, 95):.2f} m, en kötü {yh.max():.2f} m\n"
            f"Dikey hata: ortalama {dh.mean():.2f} m, %95 {np.percentile(dh, 95):.2f} m\n"
            f"HDOP medyan {np.median([k['hdop'] for k in ok]):.2f}, VDOP medyan {np.median([k['vdop'] for k in ok]):.2f}")


def ciz(kayit: list[dict], menzil: float, yol: Path) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    harita = ornek_harita()
    ok = [k for k in kayit if k["basarili"]]
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(15, 6.5), gridspec_kw={"width_ratios": [1.1, 1]})

    xmin, xmax, ymin, ymax = harita.alan
    a1.add_patch(plt.Rectangle((xmin, ymin), xmax - xmin, ymax - ymin, fill=False, ls="--", color="gray"))
    for b in harita.beaconlar:
        a1.add_patch(plt.Circle((b.x, b.y), menzil, color="tab:blue", alpha=0.03))
        a1.plot(b.x, b.y, "^", color="tab:blue", ms=10)
        a1.annotate(b.id, (b.x, b.y), xytext=(6, 6), textcoords="offset points", fontsize=8)
    a1.plot([k["gercek_x"] for k in kayit], [k["gercek_y"] for k in kayit], "k-", lw=1.2, label="gerçek rota")
    a1.plot([k["tahmin_x"] for k in ok], [k["tahmin_y"] for k in ok], ".", color="tab:red", ms=2, label="tahmin")
    a1.plot(kayit[0]["gercek_x"], kayit[0]["gercek_y"], "ko")
    a1.annotate("başlangıç (alan dışı)", (kayit[0]["gercek_x"], kayit[0]["gercek_y"]), xytext=(5, -14), textcoords="offset points", fontsize=8)
    a1.set_aspect("equal")
    a1.set_xlim(-1000, 2300); a1.set_ylim(-300, 2300)
    a1.set_xlabel("x, doğu (m)"); a1.set_ylabel("y, kuzey (m)")
    a1.set_title("Harita: beacon direkleri (▲) ve rota")
    a1.legend(loc="upper left", fontsize=8)

    t = [k["t"] for k in kayit]
    a2.plot([k["t"] for k in ok], [k["yatay_hata"] for k in ok], color="tab:red", lw=1, label="yatay hata (m)")
    a2.plot([k["t"] for k in ok], [k["dikey_hata"] for k in ok], color="tab:orange", lw=1, alpha=0.7, label="dikey hata (m)")
    a2.set_xlabel("zaman (s)"); a2.set_ylabel("hata (m)")
    a2b = a2.twinx()
    a2b.step(t, [k["beacon"] for k in kayit], where="post", color="tab:blue", alpha=0.5, label="duyulan beacon")
    a2b.set_ylabel("duyulan beacon sayısı"); a2b.set_ylim(0, 11)
    a2.set_title("Tahmin hatası ve duyulan beacon sayısı")
    h1, l1 = a2.get_legend_handles_labels(); h2, l2 = a2b.get_legend_handles_labels()
    a2.legend(h1 + h2, l1 + l2, loc="upper right", fontsize=8)
    fig.tight_layout()
    fig.savefig(yol, dpi=130)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sigma", type=float, default=1.0, help="mesafe gürültüsü, m (varsayılan 1.0)")
    ap.add_argument("--menzil", type=float, default=1500.0, help="beacon menzili, m (varsayılan 1500)")
    ap.add_argument("--baro", action="store_true", help="barometre irtifasını da kullan")
    ap.add_argument("--tohum", type=int, default=1, help="rastgele sayı tohumu")
    ap.add_argument("--gizle", action="store_true", help="bitince grafiği açma")
    a = ap.parse_args()

    kayit = calistir(a.sigma, a.menzil, a.baro, a.tohum)
    CIKTI.mkdir(exist_ok=True)
    alanlar = ["t", "gercek_x", "gercek_y", "gercek_z", "beacon", "basarili", "tahmin_x", "tahmin_y",
               "tahmin_z", "yatay_hata", "dikey_hata", "hdop", "vdop"]
    with open(CIKTI / "demo.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=alanlar)
        w.writeheader()
        for k in kayit:
            w.writerow({kk: (round(v, 3) if isinstance(v, float) else v) for kk, v in k.items()})
    ciz(kayit, a.menzil, CIKTI / "demo.png")
    print(ozet(kayit))
    print(f"Kaydedildi: {CIKTI / 'demo.csv'} ve demo.png")
    if not a.gizle:
        import os
        os.startfile(CIKTI / "demo.png")  # grafiği Windows'un resim görüntüleyicisinde aç


if __name__ == "__main__":
    main()
