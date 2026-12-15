// TWR (tek taraflı, SS-TWR) mesafe hesabı ve ölçüm modeli.
// Birimler: konum metre, süre saniye. Ekranda ns / µs olarak gösterilir.

const C = 299792458;            // ışık hızı, m/s
const C_NS = C * 1e-9;          // m/ns (≈ 0,2998)

// Görev 2 sayısal örneğinin sahası (yerel ENU, metre)
const BEACONLAR = [
  { id: "B1", x: 0,   y: 500, z: 2 },
  { id: "B2", x: 500, y: 500, z: 2 },
  { id: "B3", x: 250, y: 250, z: 2 },
  { id: "B4", x: 0,   y: 0,   z: 2 },
  { id: "B5", x: 500, y: 0,   z: 2 },
];

// Zaman sayaçları: bir adımın süresi (s). 0 = ideal (sonsuz ince).
const SAYACLAR = {
  ideal:   { ad: "İdeal (sınırsız ince)", adim: 0 },
  dw3000:  { ad: "UWB çipi DW3000 (15,65 ps)", adim: 15.65e-12 },
  esp:     { ad: "ESP32 esp_timer (1 µs)", adim: 1e-6 },
};

function mesafe3B(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
function mesafe2B(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

// Bir beacon ile bir TWR ölçümü.
// ayar: { tCevap (s), ppmBeacon, ppmUcak, adim (s), antenGecikmesi (s), gurultu (s) }
// gurultu: bu ölçüm için önceden çekilmiş rastgele zaman hatası (s)
function twrOlc(ucak, beacon, ayar, gurultu = 0) {
  const r = mesafe3B(ucak, beacon);
  const tof = r / C;

  // Beacon T_cevap'ı kendi saatiyle bekler. Saati e kadar hızlıysa gerçekte daha kısa bekler.
  // Anten/devre gecikmesi gerçek bekleme süresine eklenir ama beacon'ın bildirdiği T_cevap'ta yoktur.
  const gercekBekleme = ayar.tCevap / (1 + ayar.ppmBeacon * 1e-6) + ayar.antenGecikmesi;
  const gercekTur = 2 * tof + gercekBekleme;

  // Hava aracı T_tur'u kendi saatiyle ve sayacının adımıyla ölçer.
  let olculenTur = gercekTur * (1 + ayar.ppmUcak * 1e-6) + gurultu;
  if (ayar.adim > 0) olculenTur = Math.floor(olculenTur / ayar.adim) * ayar.adim;

  const fark = olculenTur - ayar.tCevap;
  const olculenMesafe = C * fark / 2;
  return { r, tof, gercekBekleme, gercekTur, olculenTur, fark, olculenMesafe, hata: olculenMesafe - r };
}

// Her hata kaynağının tek başına payı: yalnızca o etki açıkken oluşan hata.
function hataPaylari(ucak, beacon, ayar, gurultu) {
  const sifir = { ...ayar, ppmBeacon: 0, ppmUcak: 0, adim: 0, antenGecikmesi: 0 };
  const pay = (degisiklik, g = 0) => twrOlc(ucak, beacon, { ...sifir, ...degisiklik }, g).hata;
  return {
    saat: pay({ ppmBeacon: ayar.ppmBeacon, ppmUcak: ayar.ppmUcak }),
    anten: pay({ antenGecikmesi: ayar.antenGecikmesi }),
    sayac: pay({ adim: ayar.adim }),
    gurultu: pay({}, gurultu),
  };
}

// Standart normal dağılımdan sayı (Box–Muller)
function normal() {
  const u = 1 - Math.random(), v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
