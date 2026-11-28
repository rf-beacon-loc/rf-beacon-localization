"""Alan haritası: konumu bilinen sabit beacon direkleri.

Koordinatlar yerel ENU, metre: x doğu, y kuzey, z yukarı (zemin z = 0).
"""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path

import numpy as np


@dataclass(frozen=True)
class Beacon:
    id: str
    x: float
    y: float
    z: float  # direğin tepesindeki antenin yüksekliği

    @property
    def konum(self) -> np.ndarray:
        return np.array([self.x, self.y, self.z], dtype=float)


@dataclass
class Harita:
    beaconlar: list[Beacon]
    # Alanın sınırları: (xmin, xmax, ymin, ymax)
    alan: tuple[float, float, float, float]
    _sozluk: dict[str, Beacon] = field(init=False, repr=False)

    def __post_init__(self) -> None:
        self._sozluk = {b.id: b for b in self.beaconlar}
        if len(self._sozluk) != len(self.beaconlar):
            raise ValueError("Beacon id'leri tekrar ediyor")

    def bul(self, beacon_id: str) -> Beacon:
        return self._sozluk[beacon_id]

    def icinde_mi(self, x: float, y: float) -> bool:
        xmin, xmax, ymin, ymax = self.alan
        return xmin <= x <= xmax and ymin <= y <= ymax

    def kaydet(self, yol: str | Path) -> None:
        veri = {"alan": list(self.alan), "beaconlar": [asdict(b) for b in self.beaconlar]}
        Path(yol).write_text(json.dumps(veri, indent=2, ensure_ascii=False), encoding="utf-8")

    @classmethod
    def yukle(cls, yol: str | Path) -> "Harita":
        veri = json.loads(Path(yol).read_text(encoding="utf-8"))
        return cls([Beacon(**b) for b in veri["beaconlar"]], tuple(veri["alan"]))


def ornek_harita() -> Harita:
    """2 km x 2 km alan, 10 direk. Yerleşim elle verildi (planning/ modülü hazır olunca oradan gelecek)."""
    noktalar = [
        ("B01", 100, 100, 6), ("B02", 1000, 50, 8), ("B03", 1900, 150, 5),
        ("B04", 550, 700, 10), ("B05", 1450, 650, 7),
        ("B06", 80, 1250, 9), ("B07", 1000, 1150, 4), ("B08", 1920, 1300, 6),
        ("B09", 500, 1900, 8), ("B10", 1500, 1880, 12),
    ]
    return Harita([Beacon(i, float(x), float(y), float(z)) for i, x, y, z in noktalar], (0.0, 2000.0, 0.0, 2000.0))
