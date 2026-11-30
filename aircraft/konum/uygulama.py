"""Etkileşimli harita: drone'u beacon direkleri arasında gezdir, hesaplanan konumu canlı gör.

Çalıştırma (aircraft/ klasöründen):
    python -m konum.uygulama

Kontroller:
    Fareyle sürükle      drone'u taşı
    Ok tuşları / WASD    drone'u 25 m kaydır (Shift ile 100 m)
    Sağ panel            irtifa, gürültü, menzil, paket kaybı, barometre, otomatik rota

Haritanın sol alt köşesindeki kutu, modülün o çevrimde uçuş kartına göndereceği
MAVLink GPS_INPUT mesajını gösterir.
"""
from __future__ import annotations

import tkinter as tk
from collections import deque
from tkinter import ttk

import numpy as np

from .cozucu import konum_hesapla
from .donusum import yerelden_wgs84
from .harita import ornek_harita
from .olcum import mesafeleri_olc

HZ = 5  # konum hesaplama sıklığı
DUNYA = (-1400.0, 3000.0, -500.0, 2500.0)  # gösterilen bölge: xmin, xmax, ymin, ymax (m); solda GPS_INPUT kutusuna yer var
ROTA = [(-900, 400), (300, 500), (1200, 1500), (1700, 900), (900, 300), (500, 1400), (2600, 1800)]

R_ZEMIN, R_ALAN, R_IZGARA = "#F5F7F8", "#FFFFFF", "#E3E8EB"
R_BEACON, R_MENZIL, R_HAT = "#1F6FB2", "#1F6FB2", "#2E9E6A"
R_GERCEK, R_TAHMIN = "#0B1F2A", "#D1342F"


class Uygulama:
    def __init__(self, kok: tk.Tk) -> None:
        self.kok = kok
        self.harita = ornek_harita()
        self.rng = np.random.default_rng()
        self.drone = np.array([-900.0, 400.0, 60.0])
        self.onceki = None
        self.iz: list[tuple[float, float]] = []
        self.rota_adim = None  # otomatik rotada hangi noktaya gidiliyor

        kok.title("Beacon Konum Simülatörü")
        kok.configure(bg=R_ZEMIN)
        # Windows ölçeklemesi (%125, %150) için panel genişliğini büyüt; pencereyi ekranı kaplayacak şekilde aç
        oran = float(kok.tk.call("tk", "scaling")) / (96 / 72)
        try:
            kok.state("zoomed")
        except tk.TclError:
            kok.geometry(f"{kok.winfo_screenwidth() - 40}x{kok.winfo_screenheight() - 80}")

        self.tuval = tk.Canvas(kok, bg=R_ZEMIN, highlightthickness=0)
        self.tuval.pack(side="left", fill="both", expand=True)
        panel = tk.Frame(kok, bg="white", width=int(430 * oran), padx=16, pady=10)
        panel.pack(side="right", fill="y")
        panel.pack_propagate(False)
        self._panel_kur(panel)

        self.tuval.bind("<Configure>", lambda e: self.ciz())
        self.tuval.bind("<Button-1>", self._fare)
        self.tuval.bind("<B1-Motion>", self._fare)
        for tus, (dx, dy) in {"Left": (-1, 0), "Right": (1, 0), "Up": (0, 1), "Down": (0, -1),
                              "a": (-1, 0), "d": (1, 0), "w": (0, 1), "s": (0, -1)}.items():
            kok.bind(f"<{tus}>", lambda e, dx=dx, dy=dy: self._kaydir(dx, dy, 25))
            kok.bind(f"<Shift-{tus}>", lambda e, dx=dx, dy=dy: self._kaydir(dx, dy, 100))

        self.sonuc = None
        self.olcumler = []
        self.kayiplar: list[str] = []  # menzilde olup cevabı kaybolan beacon'lar
        self.gecmis: deque[bool] = deque(maxlen=10 * HZ)  # son 10 s'de konum bulundu mu
        self._dongu()

    # ---------- panel ----------
    def _panel_kur(self, p: tk.Frame) -> None:
        baslik = ("Segoe UI", 15, "bold")
        etiket = ("Segoe UI", 10)
        mono = ("Consolas", 12)

        tk.Label(p, text="Beacon Konum Simülatörü", font=baslik, bg="white", fg=R_GERCEK).pack(anchor="w")
        tk.Label(p, text="Drone'u fareyle sürükle ya da ok tuşlarıyla gezdir", font=etiket, bg="white", fg="#5B6B75").pack(anchor="w", pady=(0, 10))

        self.durum = tk.Label(p, text="", font=("Segoe UI", 13, "bold"), bg="white", anchor="w", padx=10, pady=6)
        self.durum.pack(fill="x")

        kutu = tk.Frame(p, bg="white")
        kutu.pack(fill="x", pady=(6, 0))
        self.deger = {}
        satirlar = [("tahmin", "Hesaplanan konum", R_TAHMIN), ("gercek", "Gerçek konum", R_GERCEK),
                    ("hata", "Hata (yatay / dikey)", R_GERCEK), ("dop", "Beacon · HDOP · VDOP", R_GERCEK)]
        for i, (k, ad, renk) in enumerate(satirlar):
            tk.Label(kutu, text=ad, font=etiket, bg="white", fg="#5B6B75").grid(row=2 * i, column=0, sticky="w", pady=(4, 0))
            self.deger[k] = tk.Label(kutu, text="–", font=mono, bg="white", fg=renk)
            self.deger[k].grid(row=2 * i + 1, column=0, sticky="w")

        tk.Label(p, text="Ölçülen mesafeler", font=("Segoe UI", 10, "bold"), bg="white", fg=R_GERCEK).pack(anchor="w", pady=(12, 2))
        self.tablo = ttk.Treeview(p, columns=("id", "mesafe"), show="headings", height=5)
        self.tablo.tag_configure("kayip", foreground=R_TAHMIN)
        self.tablo.heading("id", text="Beacon"); self.tablo.heading("mesafe", text="Mesafe (m)")
        self.tablo.column("id", width=90, anchor="w"); self.tablo.column("mesafe", width=150, anchor="e")
        self.tablo.pack(fill="x")

        ayar = tk.Frame(p, bg="white")
        ayar.pack(fill="x", pady=(12, 0))
        self.irtifa = tk.DoubleVar(value=60)
        self.sigma = tk.DoubleVar(value=1.0)
        self.menzil = tk.DoubleVar(value=1500)
        self.kayip = tk.DoubleVar(value=0)
        for i, (ad, var, a, b, c) in enumerate([("İrtifa (m)", self.irtifa, 5, 400, 5),
                                                ("Mesafe gürültüsü σ (m)", self.sigma, 0, 5, 0.1),
                                                ("Beacon menzili (m)", self.menzil, 300, 3000, 50),
                                                ("Paket kaybı (%)", self.kayip, 0, 60, 5)]):
            tk.Label(ayar, text=ad, font=etiket, bg="white").grid(row=i, column=0, sticky="w")
            tk.Scale(ayar, variable=var, from_=a, to=b, resolution=c, orient="horizontal", length=200,
                     bg="white", highlightthickness=0, command=lambda _v: self.ciz()).grid(row=i, column=1, sticky="e")
        self.baro = tk.BooleanVar(value=False)
        self.cemberler = tk.BooleanVar(value=True)
        tk.Checkbutton(ayar, text="Barometre irtifasını kullan", variable=self.baro, bg="white", font=etiket).grid(row=4, column=0, columnspan=2, sticky="w")
        tk.Checkbutton(ayar, text="Menzil çemberlerini göster", variable=self.cemberler, bg="white", font=etiket, command=self.ciz).grid(row=5, column=0, columnspan=2, sticky="w")

        dugmeler = tk.Frame(p, bg="white")
        dugmeler.pack(fill="x", pady=(10, 0))
        self.rota_dugme = ttk.Button(dugmeler, text="▶ Otomatik rota", command=self._rota_degistir)
        self.rota_dugme.pack(side="left")
        ttk.Button(dugmeler, text="İzi temizle", command=self._iz_temizle).pack(side="left", padx=8)

    # ---------- koordinat dönüşümü ----------
    def _olcek(self):
        w, h = max(self.tuval.winfo_width(), 100), max(self.tuval.winfo_height(), 100)
        xmin, xmax, ymin, ymax = DUNYA
        s = min((w - 40) / (xmax - xmin), (h - 40) / (ymax - ymin))
        ox = (w - s * (xmax - xmin)) / 2
        oy = (h - s * (ymax - ymin)) / 2
        return s, ox, oy

    def ekrana(self, x, y):
        s, ox, oy = self._olcek()
        return ox + (x - DUNYA[0]) * s, oy + (DUNYA[3] - y) * s

    def dunyaya(self, px, py):
        s, ox, oy = self._olcek()
        return DUNYA[0] + (px - ox) / s, DUNYA[3] - (py - oy) / s

    # ---------- olaylar ----------
    def _fare(self, e):
        self.rota_adim = None
        self.rota_dugme.config(text="▶ Otomatik rota")
        x, y = self.dunyaya(e.x, e.y)
        self.drone[0] = np.clip(x, DUNYA[0], DUNYA[1])
        self.drone[1] = np.clip(y, DUNYA[2], DUNYA[3])
        self.ciz()

    def _kaydir(self, dx, dy, adim):
        self.drone[0] = np.clip(self.drone[0] + dx * adim, DUNYA[0], DUNYA[1])
        self.drone[1] = np.clip(self.drone[1] + dy * adim, DUNYA[2], DUNYA[3])
        self.ciz()

    def _rota_degistir(self):
        if self.rota_adim is None:
            self.drone[:2] = ROTA[0]
            self.rota_adim = 1
            self.rota_dugme.config(text="■ Durdur")
        else:
            self.rota_adim = None
            self.rota_dugme.config(text="▶ Otomatik rota")

    def _iz_temizle(self):
        self.iz.clear()
        self.ciz()

    # ---------- hesap döngüsü ----------
    def _dongu(self):
        if self.rota_adim is not None:
            hedef = np.array(ROTA[self.rota_adim], dtype=float)
            fark = hedef - self.drone[:2]
            adim = 25.0 / HZ * 4  # 100 m/s ekranda hızlı görünsün diye
            if np.linalg.norm(fark) <= adim:
                self.drone[:2] = hedef
                self.rota_adim += 1
                if self.rota_adim >= len(ROTA):
                    self.rota_adim = None
                    self.rota_dugme.config(text="▶ Otomatik rota")
            else:
                self.drone[:2] += fark / np.linalg.norm(fark) * adim

        self.drone[2] = self.irtifa.get()
        sigma = self.sigma.get()
        menzildekiler = mesafeleri_olc(self.drone, self.harita, sigma=sigma, menzil=self.menzil.get(), rng=self.rng)
        # her cevap, ayarlanan olasılıkla kaybolur (çakışma, yansıma, gürültü...)
        p = self.kayip.get() / 100
        gelen = self.rng.random(len(menzildekiler)) >= p
        self.olcumler = [o for o, g in zip(menzildekiler, gelen) if g]
        self.kayiplar = [o.beacon_id for o, g in zip(menzildekiler, gelen) if not g]
        irtifa = self.drone[2] + self.rng.normal(0, 0.5) if self.baro.get() else None
        self.sonuc = konum_hesapla(self.olcumler, self.harita, sigma=max(sigma, 0.05), irtifa=irtifa, ilk_tahmin=self.onceki)
        self.onceki = self.sonuc.konum if self.sonuc.basarili else None
        self.gecmis.append(bool(self.sonuc.basarili))
        if self.sonuc.basarili:
            self.iz.append((self.sonuc.konum[0], self.sonuc.konum[1]))
            del self.iz[:-600]
        self.ciz()
        self._panel_guncelle()
        self.kok.after(int(1000 / HZ), self._dongu)

    def _panel_guncelle(self):
        s, d = self.sonuc, self.drone
        self.deger["gercek"].config(text=f"x {d[0]:8.1f}   y {d[1]:8.1f}   z {d[2]:6.1f}")
        if s and s.basarili:
            k = s.konum
            e = k - d
            self.durum.config(text=f"● KONUM VAR  ({s.beacon_sayisi} beacon)", fg="white", bg="#2E9E6A")
            self.deger["tahmin"].config(text=f"x {k[0]:8.1f}   y {k[1]:8.1f}   z {k[2]:6.1f}")
            self.deger["hata"].config(text=f"{np.hypot(e[0], e[1]):6.2f} m  /  {abs(e[2]):6.2f} m")
            self.deger["dop"].config(text=f"{s.beacon_sayisi:2d}  ·  {s.hdop:5.2f}  ·  {s.vdop:5.2f}")
        else:
            neden = s.neden if s else ""
            self.durum.config(text=f"● KONUM YOK  {neden}", fg="white", bg=R_TAHMIN)
            for k in ("tahmin", "hata", "dop"):
                self.deger[k].config(text="–")
        self.tablo.delete(*self.tablo.get_children())
        for o in sorted(self.olcumler, key=lambda o: o.mesafe):
            self.tablo.insert("", "end", values=(o.beacon_id, f"{o.mesafe:9.1f}"))
        for bid in self.kayiplar:
            self.tablo.insert("", "end", values=(bid, "kayıp"), tags=("kayip",))

    def gps_input(self) -> dict:
        """Bu çevrimde uçuş kartına gidecek GPS_INPUT alanları (bkz. docs/calisma-notlari/beacon_mesajlasma.md)."""
        s = self.sonuc
        if s is None or not s.basarili:
            return {"fix_type": 1, "satellites_visible": len(self.olcumler)}
        sigma = max(self.sigma.get(), 0.05)
        etkin = max(sigma, s.artik_rms or 0.0)  # artık büyükse güveni düşür
        carpan = 2.0 if s.beacon_sayisi < 4 else 1.0  # 3 beacon + barometre: hata payını büyüt
        enlem, boylam, irtifa = yerelden_wgs84(*s.konum)
        return {
            "fix_type": 3,
            "lat": round(enlem * 1e7),
            "lon": round(boylam * 1e7),
            "alt": irtifa,
            "hdop": s.hdop,
            "vdop": s.vdop,
            "horiz_accuracy": s.hdop * etkin * carpan,
            "vert_accuracy": s.vdop * etkin * carpan,
            "satellites_visible": s.beacon_sayisi,
        }

    # ---------- çizim ----------
    def ciz(self):
        c = self.tuval
        c.delete("all")
        s, _, _ = self._olcek()

        # ızgara her 500 m
        for x in range(int(DUNYA[0]), int(DUNYA[1]) + 1, 500):
            c.create_line(*self.ekrana(x, DUNYA[2]), *self.ekrana(x, DUNYA[3]), fill=R_IZGARA)
            c.create_text(*self.ekrana(x, DUNYA[2]), text=f"{x}", anchor="n", fill="#7C8A94", font=("Segoe UI", 8))
        for y in range(int(DUNYA[2]), int(DUNYA[3]) + 1, 500):
            c.create_line(*self.ekrana(DUNYA[0], y), *self.ekrana(DUNYA[1], y), fill=R_IZGARA)
            c.create_text(*self.ekrana(DUNYA[0], y), text=f"{y}", anchor="e", fill="#7C8A94", font=("Segoe UI", 8))

        xmin, xmax, ymin, ymax = self.harita.alan
        c.create_rectangle(*self.ekrana(xmin, ymax), *self.ekrana(xmax, ymin), fill=R_ALAN, outline="#9AA7AF", dash=(6, 4), width=2)
        c.create_text(*self.ekrana(xmin, ymax), text="  Beacon alanı", anchor="sw", fill="#5B6B75", font=("Segoe UI", 10, "bold"))

        menzil = self.menzil.get()
        if self.cemberler.get():
            for b in self.harita.beaconlar:
                bx, by = self.ekrana(b.x, b.y)
                r = menzil * s
                c.create_oval(bx - r, by - r, bx + r, by + r, outline="#C9DCEB", dash=(2, 4))

        # duyulan beacon'lara çizgi
        dx, dy = self.ekrana(self.drone[0], self.drone[1])
        for o in self.olcumler:
            b = self.harita.bul(o.beacon_id)
            bx, by = self.ekrana(b.x, b.y)
            c.create_line(dx, dy, bx, by, fill=R_HAT, width=1.5)
            c.create_text((dx + bx) / 2, (dy + by) / 2, text=f"{o.mesafe:.0f} m", fill=R_HAT, font=("Segoe UI", 8))
        # menzilde ama cevabı kaybolan beacon'lar
        for bid in self.kayiplar:
            b = self.harita.bul(bid)
            bx, by = self.ekrana(b.x, b.y)
            c.create_line(dx, dy, bx, by, fill=R_TAHMIN, width=1.5, dash=(5, 5))
            c.create_text((dx + bx) / 2, (dy + by) / 2, text="kayıp", fill=R_TAHMIN, font=("Segoe UI", 8, "bold"))

        for b in self.harita.beaconlar:
            bx, by = self.ekrana(b.x, b.y)
            c.create_polygon(bx, by - 11, bx - 9, by + 7, bx + 9, by + 7, fill=R_BEACON, outline="white")
            c.create_text(bx + 12, by - 8, text=f"{b.id} ({b.z:.0f} m)", anchor="w", fill=R_BEACON, font=("Segoe UI", 9, "bold"))

        # tahmin izi
        for x, y in self.iz:
            px, py = self.ekrana(x, y)
            c.create_oval(px - 1.5, py - 1.5, px + 1.5, py + 1.5, fill=R_TAHMIN, outline="")

        # gerçek drone
        c.create_oval(dx - 9, dy - 9, dx + 9, dy + 9, fill=R_GERCEK, outline="white", width=2)
        c.create_text(dx, dy - 18, text="drone (gerçek)", fill=R_GERCEK, font=("Segoe UI", 9, "bold"))

        # hesaplanan konum
        if self.sonuc is not None and self.sonuc.basarili:
            tx, ty = self.ekrana(self.sonuc.konum[0], self.sonuc.konum[1])
            c.create_line(tx - 10, ty - 10, tx + 10, ty + 10, fill=R_TAHMIN, width=3)
            c.create_line(tx - 10, ty + 10, tx + 10, ty - 10, fill=R_TAHMIN, width=3)
            c.create_text(tx, ty + 20, text="hesaplanan", fill=R_TAHMIN, font=("Segoe UI", 9, "bold"))

        # açıklama
        w = c.winfo_width()
        c.create_text(w - 16, 14, anchor="ne", fill="#5B6B75", font=("Segoe UI", 9),
                      text="▲ beacon direği   ● gerçek konum   ✕ hesaplanan konum   — duyulan beacon   - - kayıp cevap")

        self._gps_input_ciz()

    def _gps_input_ciz(self):
        """Sol alt köşeye, uçuş kartına giden GPS_INPUT mesajını çiz."""
        c = self.tuval
        g = self.gps_input()
        fix = g["fix_type"] == 3
        satirlar = [f"fix_type            {g['fix_type']}  ({'3D fix' if fix else 'fix yok'})"]
        if fix:
            satirlar += [
                f"lat                 {g['lat']}",
                f"lon                 {g['lon']}",
                f"alt                 {g['alt']:.1f} m",
                f"hdop / vdop         {g['hdop']:.2f} / {g['vdop']:.2f}",
                f"horiz_accuracy      {g['horiz_accuracy']:.2f} m",
                f"vert_accuracy       {g['vert_accuracy']:.2f} m",
            ]
        else:
            satirlar += ["lat / lon / alt     (ignore_flags ile boş)", "", "", "", "", ""]
        satirlar.append(f"satellites_visible  {g['satellites_visible']}  (beacon)")
        oran = 100 * sum(self.gecmis) / len(self.gecmis) if self.gecmis else 0
        satirlar += ["", f"son 10 s: çevrimlerin %{oran:.0f}'inde konum"]

        x0, y0 = 16, c.winfo_height() - 16
        baslik = c.create_text(x0 + 14, 0, anchor="nw", text="→ Uçuş kartına: MAVLink GPS_INPUT (5 Hz)",
                               font=("Segoe UI", 10, "bold"), fill="white")
        govde = c.create_text(x0 + 14, 0, anchor="nw", text="\n".join(satirlar), font=("Consolas", 10), fill="#E8EEF2")
        # yüksekliği ölçüp kutuyu alta yasla
        bb_b, bb_g = c.bbox(baslik), c.bbox(govde)
        h_b, h_g = bb_b[3] - bb_b[1], bb_g[3] - bb_g[1]
        genislik = max(bb_b[2] - bb_b[0], bb_g[2] - bb_g[0]) + 28
        ust = y0 - (h_b + h_g + 34)
        c.coords(baslik, x0 + 14, ust + 10)
        c.coords(govde, x0 + 14, ust + 20 + h_b)
        kutu = c.create_rectangle(x0, ust, x0 + genislik, y0, fill="#0E1B26", outline="#2E9E6A" if fix else R_TAHMIN, width=3)
        c.tag_lower(kutu, baslik)


def main() -> None:
    try:  # Windows'ta yazılar bulanık olmasın
        from ctypes import windll
        windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        pass
    kok = tk.Tk()
    Uygulama(kok)
    kok.mainloop()


if __name__ == "__main__":
    main()
