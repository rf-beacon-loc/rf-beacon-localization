"""Mesafe ölçümü.

Gerçekte mesafe TWR ile sinyalin gidiş-dönüş süresinden bulunacak. Şimdilik o kısım yok:
mesafe gerçek konumdan hesaplanıp üzerine gürültü ekleniyor. Konum hesaplayan taraf
yalnızca (beacon id, mesafe) listesini görüyor, gerçek konumu görmüyor.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .harita import Harita


@dataclass(frozen=True)
class Olcum:
    beacon_id: str
    mesafe: float  # metre, hareketli beacon ile sabit beacon arasındaki eğik mesafe


def mesafeleri_olc(
    gercek_konum,
    harita: Harita,
    sigma: float = 1.0,
    menzil: float | None = 1500.0,
    rng: np.random.Generator | None = None,
) -> list[Olcum]:
    """Menzildeki her beacon için gürültülü mesafe üretir.

    sigma: mesafe gürültüsünün standart sapması (m). LoRa için metre, UWB için desimetre seviyesi.
    menzil: bu mesafeden uzaktaki beacon'lar duyulmaz. None ise hepsi duyulur.
    """
    rng = rng or np.random.default_rng()
    p = np.asarray(gercek_konum, dtype=float)
    olcumler = []
    for b in harita.beaconlar:
        d = float(np.linalg.norm(p - b.konum))
        if menzil is not None and d > menzil:
            continue
        olcumler.append(Olcum(b.id, max(0.0, d + rng.normal(0.0, sigma))))
    return olcumler
