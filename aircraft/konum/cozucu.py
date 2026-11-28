"""Mesafelerden konum hesabı (multilaterasyon).

1. İlk tahmin: denklemler birbirinden çıkarılarak doğrusallaştırılır, yatay konum en küçük
   kareler ile bulunur. Yükseklik, ölçülen mesafelerden geri hesaplanır (beacon'ların üstünde).
2. Gauss-Newton: ilk tahminden başlayıp ağırlıklı en küçük kareler ile düzeltilir.
3. Kalite: kovaryanstan HDOP/VDOP, artık RMS ve kullanılan beacon sayısı.

Not: beacon'lar yerde ve hemen hemen aynı yükseklikte olduğu için yükseklik zayıf gözlenir
(VDOP büyük). Barometre irtifası verilirse ek bir ölçüm olarak kullanılır.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .harita import Harita
from .olcum import Olcum


@dataclass
class Sonuc:
    basarili: bool
    konum: np.ndarray | None = None  # (x, y, z) metre
    hdop: float = float("nan")
    vdop: float = float("nan")
    beacon_sayisi: int = 0
    artik_rms: float = float("nan")  # ölçülen ile hesaplanan mesafe farklarının RMS'i (m)
    iterasyon: int = 0
    neden: str = ""


def _ilk_tahmin(P: np.ndarray, d: np.ndarray, irtifa: float | None) -> np.ndarray:
    # |x - p_i|^2 = d_i^2 denklemlerinden ilkini diğerlerinden çıkar: doğrusal hale gelir.
    z0 = irtifa if irtifa is not None else P[:, 2].mean() + 50.0
    A = 2.0 * (P[1:, :2] - P[0, :2])
    b = (d[0] ** 2 - d[1:] ** 2
         + np.sum(P[1:] ** 2, axis=1) - np.sum(P[0] ** 2)
         - 2.0 * (P[1:, 2] - P[0, 2]) * z0)
    xy, *_ = np.linalg.lstsq(A, b, rcond=None)
    if irtifa is None:
        yatay2 = np.sum((P[:, :2] - xy) ** 2, axis=1)
        dikey = np.sqrt(np.clip(d ** 2 - yatay2, 0.0, None))
        z0 = float(np.mean(P[:, 2] + dikey))
    return np.array([xy[0], xy[1], z0])


def konum_hesapla(
    olcumler: list[Olcum],
    harita: Harita,
    sigma: float = 1.0,
    irtifa: float | None = None,
    irtifa_sigma: float = 0.5,
    ilk_tahmin=None,
    maks_irtifa: float = 1000.0,
    maks_iterasyon: int = 20,
) -> Sonuc:
    """Mesafe ölçümlerinden hareketli beacon'ın konumunu tahmin eder.

    sigma: mesafe ölçüm gürültüsü (m). irtifa: varsa barometre yüksekliği (m).
    ilk_tahmin: bir önceki konum; verilirse oradan da başlanır.
    maks_irtifa: bundan yüksek çözümler (m) yanlış çözüm sayılıp atılır.
    """
    gerekli = 3 if irtifa is not None else 4
    n = len(olcumler)
    if n < gerekli:
        return Sonuc(False, beacon_sayisi=n, neden=f"{n} beacon var, en az {gerekli} gerekli")

    P = np.array([harita.bul(o.beacon_id).konum for o in olcumler])
    d = np.array([o.mesafe for o in olcumler])

    x = np.asarray(ilk_tahmin, dtype=float).copy() if ilk_tahmin is not None else _ilk_tahmin(P, d, irtifa)

    agirlik = np.full(n, 1.0 / sigma**2)
    if irtifa is not None:
        agirlik = np.append(agirlik, 1.0 / irtifa_sigma**2)
    W = np.sqrt(agirlik)

    def jakobyen_ve_artik(x):
        fark = x - P
        r_hesap = np.linalg.norm(fark, axis=1)
        r_hesap = np.maximum(r_hesap, 1e-6)
        J = fark / r_hesap[:, None]
        artik = d - r_hesap
        if irtifa is not None:
            J = np.vstack([J, [0.0, 0.0, 1.0]])
            artik = np.append(artik, irtifa - x[2])
        return J, artik

    def gauss_newton(x):
        it = 0
        for it in range(1, maks_iterasyon + 1):
            J, artik = jakobyen_ve_artik(x)
            dx, *_ = np.linalg.lstsq(J * W[:, None], artik * W, rcond=None)
            x = x + dx
            if np.linalg.norm(dx) < 1e-4:
                break
        return x, it

    def coz(x):
        x, it = gauss_newton(x)
        # Beacon'lar neredeyse aynı düzlemde: ayna çözüm (yerin altı) da denklemleri sağlar.
        # Hava aracı her zaman beacon'ların üstünde kabul edilir; aynadan tekrar başla.
        if irtifa is None and x[2] < P[:, 2].min():
            x = x.copy()
            x[2] = 2 * P[:, 2].mean() - x[2]
            x, it2 = gauss_newton(x)
            it += it2
        _, artik = jakobyen_ve_artik(x)
        return x, it, float(np.sum(agirlik * artik**2))

    # Az beacon ve uzak mesafede birden fazla çözüm olabilir (ör. çok yüksekte bir ikinci çözüm).
    # Önceki konumdan ve doğrusal tahminden başlayıp yükseklik aralığına uyan en iyi çözüm seçilir.
    baslangiclar = [x] if ilk_tahmin is None else [x, _ilk_tahmin(P, d, irtifa)]
    adaylar = [coz(b) for b in baslangiclar]
    gecerli = [a for a in adaylar if P[:, 2].min() <= a[0][2] <= maks_irtifa]
    if not gecerli:
        return Sonuc(False, adaylar[0][0], beacon_sayisi=n, iterasyon=adaylar[0][1],
                     neden=f"yükseklik aralık dışı (z = {adaylar[0][0][2]:.0f} m)")
    x, it, _ = min(gecerli, key=lambda a: a[2])

    J, artik = jakobyen_ve_artik(x)
    try:
        kov = np.linalg.inv((J * agirlik[:, None]).T @ J)  # m^2
    except np.linalg.LinAlgError:
        return Sonuc(False, x, beacon_sayisi=n, iterasyon=it, neden="geometri tekil (beacon'lar bir doğru üzerinde)")
    hdop = float(np.sqrt(kov[0, 0] + kov[1, 1]) / sigma)
    vdop = float(np.sqrt(kov[2, 2]) / sigma)
    rms = float(np.sqrt(np.mean(artik[:n] ** 2)))
    return Sonuc(True, x, hdop, vdop, n, rms, it)
