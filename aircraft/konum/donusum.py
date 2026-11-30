"""Yerel koordinatı (x doğu, y kuzey, z yukarı; metre) enlem/boylam/irtifaya çevirir.

Uçuş kartı GPS_INPUT'ta WGS84 enlem/boylam bekler. Harita yerel koordinatta tutulduğu için
haritanın başlangıç noktasının (0, 0, 0) gerçek enlem/boylamı bilinmelidir. Alan birkaç km
olduğu için düz-dünya yaklaşımı yeterli (hata milimetre düzeyinde).
"""
from __future__ import annotations

import math

# Örnek başlangıç noktası (gerçek sahada haritayla birlikte verilir)
ORIJIN_ENLEM = 41.0082
ORIJIN_BOYLAM = 28.9784
ORIJIN_IRTIFA = 85.0  # m, deniz seviyesine göre

_A = 6378137.0  # WGS84 büyük yarı eksen
_E2 = (1 / 298.257223563) * (2 - 1 / 298.257223563)


def yerelden_wgs84(x: float, y: float, z: float,
                   enlem0: float = ORIJIN_ENLEM, boylam0: float = ORIJIN_BOYLAM,
                   irtifa0: float = ORIJIN_IRTIFA) -> tuple[float, float, float]:
    """(x doğu, y kuzey, z yukarı) → (enlem°, boylam°, irtifa m)."""
    s = math.sin(math.radians(enlem0))
    rn = _A / math.sqrt(1 - _E2 * s * s)          # doğu-batı eğrilik yarıçapı
    rm = rn * (1 - _E2) / (1 - _E2 * s * s)       # kuzey-güney eğrilik yarıçapı
    enlem = enlem0 + math.degrees(y / rm)
    boylam = boylam0 + math.degrees(x / (rn * math.cos(math.radians(enlem0))))
    return enlem, boylam, irtifa0 + z
