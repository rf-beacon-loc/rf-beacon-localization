// Anlık füzyon: mesafelerden konum, tutarlılık testi, bozuk beacon ayıklama.
// Birimler: metre. Çerçeve: yerel ENU (x doğu, y kuzey, z yukarı).

// Görev 2 / Sayısal Örnek sahası
const BEACONLAR = [
  { id: "B1", x: 0,   y: 500, z: 2 },
  { id: "B2", x: 500, y: 500, z: 2 },
  { id: "B3", x: 250, y: 250, z: 2 },
  { id: "B4", x: 0,   y: 0,   z: 2 },
  { id: "B5", x: 500, y: 0,   z: 2 },
];

const SIGMA = { UWB: 0.1, LoRa: 10 };   // mesafe ölçüm gürültüsü (m)
const SIGMA_BARO = 0.5;                  // barometre yüksekliği (m)
const SIGMA_GPS = 2.5;                   // GPS yatay hatası (m)
const ORIJIN = { enlem: 41.0082, boylam: 28.9784, h: 85 };   // B4 köşesi; aircraft/konum/donusum.py ile aynı

// Ki-kare eşikleri, olasılık %99,73 (tek boyutta 3σ'nın karşılığı). İndis = serbestlik derecesi.
const KI_KARE = [NaN, 9.00, 11.83, 14.16, 16.25, 18.21, 20.06, 21.85];

const mesafe3B = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// ---------- rastgele sayı (tekrarlanabilir) ----------
function tohumluRastgele(tohum) {
  return () => {
    tohum |= 0; tohum = (tohum + 0x6D2B79F5) | 0;
    let t = Math.imul(tohum ^ (tohum >>> 15), 1 | tohum);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normalUret(rnd) {   // Box-Muller
  let u = 0; while (u === 0) u = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
}

// ---------- 3×3 matris ----------
function ters3(A) {
  const [a, b, c] = A[0], [d, e, f] = A[1], [g, h, i] = A[2];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  return [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
  ];
}
const sifir3 = () => [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
function carp3(A, B) {
  const C = sifir3();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
    for (let k = 0; k < 3; k++) C[r][c] += A[r][k] * B[k][c];
  return C;
}

// ---------- ölçümler ----------
// beaconlar: [{ id, aktif, tur: "UWB"|"LoRa", anten (m), aykiri (m) }]
// ayar: { baro, kalibrasyon }   gurultu: { id -> N(0,1), baro -> N(0,1) }
// Ham ölçüm = gerçek + anten gecikmesi + aykırı hata + gürültü.
// Kalibrasyon açıksa bilinen anten gecikmesi filtreden önce düşülür.
function olcumUret(ucak, beaconlar, ayar, gurultu) {
  const olcumler = [];
  for (const b of beaconlar) {
    if (!b.aktif) continue;
    const yer = BEACONLAR.find(k => k.id === b.id);
    const sigma = SIGMA[b.tur];
    const gercek = mesafe3B(ucak, yer);
    const ham = gercek + b.anten + b.aykiri + sigma * (gurultu[b.id] || 0);
    const d = ayar.kalibrasyon ? ham - b.anten : ham;
    olcumler.push({ tur: "beacon", id: b.id, b: yer, d, ham, gercek, sigma });
  }
  if (ayar.baro) {
    const z = ucak.z + SIGMA_BARO * (gurultu.baro || 0);
    olcumler.push({ tur: "baro", id: "Baro", z, gercek: ucak.z, sigma: SIGMA_BARO });
  }
  return olcumler;
}

// ---------- ağırlıklı en küçük kareler (Gauss-Newton) ----------
// agirlikli: true -> ağırlık 1/σ²; false -> hepsi eşit.
// Dönüş: { x, P, artiklar, T, dof } ya da çözüm yoksa null.
function coz(olcumler, agirlikli = true) {
  if (olcumler.length < 3) return null;
  // Başlangıç: beacon'ların ortası (biraz kaydırılmış, bir beacon'ın tam üstüne düşmesin);
  // yükseklik barometreden, yoksa 100 m (beacon düzleminin üstü seçilsin diye).
  const bs = olcumler.filter(o => o.tur === "beacon"), baro = olcumler.find(o => o.tur === "baro");
  let x = [bs.reduce((t, o) => t + o.b.x, 0) / bs.length + 17, bs.reduce((t, o) => t + o.b.y, 0) / bs.length - 11, baro ? baro.z : 100];
  const satir = (o, x) => {
    if (o.tur === "baro") return { r: o.z - x[2], H: [0, 0, 1] };
    const dx = [x[0] - o.b.x, x[1] - o.b.y, x[2] - o.b.z];
    const rr = Math.hypot(...dx) || 1e-9;
    return { r: o.d - rr, H: dx.map(v => v / rr) };
  };
  const w = o => agirlikli ? 1 / (o.sigma * o.sigma) : 1;
  let Ninv = null;
  for (let it = 0; it < 40; it++) {
    const N = sifir3(), g = [0, 0, 0];
    for (const o of olcumler) {
      const { r, H } = satir(o, x), wi = w(o);
      for (let a = 0; a < 3; a++) {
        g[a] += H[a] * wi * r;
        for (let c = 0; c < 3; c++) N[a][c] += H[a] * wi * H[c];
      }
    }
    Ninv = ters3(N);
    if (!Ninv) return null;
    const adim = [0, 1, 2].map(a => Ninv[a][0] * g[0] + Ninv[a][1] * g[1] + Ninv[a][2] * g[2]);
    x = x.map((v, a) => v + adim[a]);
    if (!x.every(Number.isFinite)) return null;
    if (Math.hypot(...adim) < 1e-9) break;
  }
  // Son noktada artıklar ve kovaryans
  const N = sifir3(), M = sifir3();          // M = Hᵀ W R W H (eşit ağırlıkta gerçek kovaryans için)
  const artiklar = olcumler.map(o => {
    const { r, H } = satir(o, x), wi = w(o), s2 = o.sigma * o.sigma;
    for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) {
      N[a][c] += H[a] * wi * H[c];
      M[a][c] += H[a] * wi * s2 * wi * H[c];
    }
    return { id: o.id, v: r, vNorm: r / o.sigma };
  });
  Ninv = ters3(N);
  if (!Ninv) return null;
  const P = agirlikli ? Ninv : carp3(carp3(Ninv, M), Ninv);
  const T = artiklar.reduce((t, a) => t + a.vNorm * a.vNorm, 0);
  return { x: { x: x[0], y: x[1], z: x[2] }, P, artiklar, T, dof: olcumler.length - 3 };
}

// ---------- bütünlük: tutarlılık testi + bozuk beacon ayıklama ----------
// Fazla ölçüm (dof) ≥ 1 ise hata görülebilir, ≥ 2 ise hangi beacon olduğu bulunabilir.
function butunluk(olcumler, agirlikli) {
  const tam = coz(olcumler, agirlikli);
  if (!tam) return { durum: "cozum-yok", cozum: null, kullanilan: olcumler };
  if (tam.dof < 1) return { durum: "test-yok", cozum: tam, kullanilan: olcumler };
  const esik = KI_KARE[Math.min(tam.dof, KI_KARE.length - 1)];
  if (tam.T <= esik) return { durum: "tutarli", cozum: tam, esik, kullanilan: olcumler };
  if (tam.dof < 2) return { durum: "tespit", cozum: tam, esik, kullanilan: olcumler };

  // Her beacon'ı sırayla çıkar, kalan grup tutarlı mı?
  const denemeler = olcumler.filter(o => o.tur === "beacon").map(o => {
    const kalan = olcumler.filter(k => k !== o);
    const c = coz(kalan, agirlikli);
    const e = c ? KI_KARE[Math.min(c.dof, KI_KARE.length - 1)] : NaN;
    return { id: o.id, cozum: c, kalan, esik: e, tutarli: !!c && c.dof >= 1 && c.T <= e };
  });
  const adaylar = denemeler.filter(d => d.tutarli).sort((a, b) => a.cozum.T - b.cozum.T);
  if (adaylar.length === 0) return { durum: "coklu", cozum: tam, esik, denemeler, kullanilan: olcumler };
  const sec = adaylar[0];
  return { durum: "dislandi", cozum: sec.cozum, ilkCozum: tam, esik, denemeler, atilan: sec.id, kullanilan: sec.kalan };
}

// ---------- geometri (DOP) ----------
// konum: tahmin edilen konum (gerçek modülde gerçek konum bilinmez)
function dop(ucak, olcumler) {
  const bs = olcumler.filter(o => o.tur === "beacon");
  if (bs.length < 3) return { hdop: NaN, vdop: NaN };
  const N = sifir3();
  for (const o of bs) {
    const dx = [ucak.x - o.b.x, ucak.y - o.b.y, ucak.z - o.b.z], r = Math.hypot(...dx);
    const u = dx.map(v => v / r);
    for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) N[a][c] += u[a] * u[c];
  }
  const Q = ters3(N);
  if (!Q) return { hdop: NaN, vdop: NaN };
  return { hdop: Math.sqrt(Q[0][0] + Q[1][1]), vdop: Math.sqrt(Math.max(Q[2][2], 0)) };
}

// fix_type (aircraft/konum ile aynı kural): ≥ 3 beacon → 3, < 3 → 1. Çözülemeyen tutarsızlıkta 1.
// ArduPilot EKF3 fix_type 3'ün altındaki konumu kullanmaz; 3 beacon'daki düşük güven
// fix_type ile değil horiz_accuracy ile bildirilir (bkz. dogrulukCarpani).
function fixTipi(sonuc) {
  if (!sonuc.cozum || sonuc.durum === "tespit" || sonuc.durum === "coklu") return 1;
  const n = sonuc.kullanilan.filter(o => o.tur === "beacon").length;
  return n >= 3 ? 3 : 1;
}

// 3 beacon'da fazla ölçüm az: hata payı 2 katı bildirilir (aircraft/konum ile aynı)
function dogrulukCarpani(sonuc) {
  const n = (sonuc.kullanilan || []).filter(o => o.tur === "beacon").length;
  return n < 4 ? 2 : 1;
}

// ---------- ENU -> enlem/boylam/yükseklik (WGS-84) ----------
const WGS84 = { a: 6378137, f: 1 / 298.257223563 };
WGS84.e2 = WGS84.f * (2 - WGS84.f);
const DERECE = Math.PI / 180;
function llhdenEcef(enlem, boylam, h) {
  const fi = enlem * DERECE, la = boylam * DERECE, s = Math.sin(fi);
  const N = WGS84.a / Math.sqrt(1 - WGS84.e2 * s * s);
  return [(N + h) * Math.cos(fi) * Math.cos(la), (N + h) * Math.cos(fi) * Math.sin(la), (N * (1 - WGS84.e2) + h) * s];
}
function ecefdenLlh([X, Y, Z]) {
  const p = Math.hypot(X, Y), boylam = Math.atan2(Y, X);
  let enlem = Math.atan2(Z, p * (1 - WGS84.e2)), h = 0;
  for (let i = 0; i < 6; i++) {
    const s = Math.sin(enlem), N = WGS84.a / Math.sqrt(1 - WGS84.e2 * s * s);
    h = p / Math.cos(enlem) - N;
    enlem = Math.atan2(Z, p * (1 - WGS84.e2 * N / (N + h)));
  }
  return { enlem: enlem / DERECE, boylam: boylam / DERECE, h };
}
function enudenLlh({ x, y, z }) {
  const fi = ORIJIN.enlem * DERECE, la = ORIJIN.boylam * DERECE;
  const sf = Math.sin(fi), cf = Math.cos(fi), sl = Math.sin(la), cl = Math.cos(la);
  const X0 = llhdenEcef(ORIJIN.enlem, ORIJIN.boylam, ORIJIN.h);
  // X = X0 + Rᵀ [e n u]
  const d = [
    -sl * x - sf * cl * y + cf * cl * z,
     cl * x - sf * sl * y + cf * sl * z,
               cf * y      + sf * z,
  ];
  return ecefdenLlh([X0[0] + d[0], X0[1] + d[1], X0[2] + d[2]]);
}

if (typeof module !== "undefined") module.exports = {
  BEACONLAR, SIGMA, SIGMA_BARO, SIGMA_GPS, KI_KARE, olcumUret, coz, butunluk, dop, fixTipi, dogrulukCarpani, enudenLlh,
  tohumluRastgele, normalUret, mesafe3B,
};
