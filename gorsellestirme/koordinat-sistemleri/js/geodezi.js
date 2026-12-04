// Jeodezi hesapları: elipsoid, LLH <-> ECEF, datum (7 parametre).
// Formüller: u-blox GPS Compendium (GPS-X-02007-D), bölüm 2.3, denklem 16a ve 17a-22a.
// Sahneden bağımsızdır; tüm değerler gerçek metre ve derece cinsindendir.

const ELIPSOIDLER = {
  WGS84:  { ad: "WGS-84",      a: 6378137.0,   f: 1 / 298.257223563 },
  BESSEL: { ad: "Bessel 1841", a: 6377397.155, f: 1 / 299.1528128 },
};

// b = a(1 - f),  e² = (a² - b²) / a² = f(2 - f)
function elipsoid(el) {
  const b = el.a * (1 - el.f);
  return { ...el, b, e2: el.f * (2 - el.f) };
}

const DERECE = Math.PI / 180;
const YAY_SANIYESI = DERECE / 3600;

// R_N: yüzeye dik çizginin (normal) yüzeyden Z eksenine kadar olan uzunluğu
function egrilikYaricapi(el, enlemRad) {
  const s = Math.sin(enlemRad);
  return el.a / Math.sqrt(1 - el.e2 * s * s);
}

// Denklem 20a-22a: enlem/boylam/yükseklik -> ECEF X, Y, Z
function llhdenEcef(enlemDer, boylamDer, h, el) {
  const fi = enlemDer * DERECE, la = boylamDer * DERECE;
  const N = egrilikYaricapi(el, fi);
  return [
    (N + h) * Math.cos(fi) * Math.cos(la),
    (N + h) * Math.cos(fi) * Math.sin(la),
    (N * (1 - el.e2) + h) * Math.sin(fi),
  ];
}

// Denklem 17a-19a: ECEF -> enlem/boylam/yükseklik.
// Enlem ve h denklemin iki tarafında da geçtiği için yinelemeli çözülür.
function ecefdenLlh(X, Y, Z, el) {
  const p = Math.hypot(X, Y);
  const boylam = Math.atan2(Y, X);
  let enlem = Math.atan2(Z, p * (1 - el.e2)); // başlangıç: h = 0 varsayımı
  let h = 0;
  for (let i = 0; i < 10; i++) {
    const N = egrilikYaricapi(el, enlem);
    h = p / Math.cos(enlem) - N;
    enlem = Math.atan2(Z, p * (1 - el.e2 * N / (N + h)));
  }
  return { enlem: enlem / DERECE, boylam: boylam / DERECE, h };
}

// Merkezden noktaya çizilen doğrunun ekvatorla açısı (jeosentrik enlem)
function jeosentrikEnlem(X, Y, Z) {
  return Math.atan2(Z, Math.hypot(X, Y)) / DERECE;
}

// Dönme matrisi R = Rz * Ry * Rx (radyan). Datum dönmeleri çok küçük olduğundan
// sıra pratikte fark etmez; görsel abartmada tutarlı olsun diye tam matris kullanılıyor.
function donmeMatrisi(rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy,     cy * sx,                cy * cx],
  ];
}

function matrisCarp(R, v) {
  return R.map(satir => satir[0] * v[0] + satir[1] * v[1] + satir[2] * v[2]);
}

function devrik(R) {
  return R[0].map((_, j) => R.map(satir => satir[j]));
}

// 7 parametreli datum dönüşümü (Helmert):  yerel -> WGS:  X_W = Δ + (1 + m) · R · X_L
// d = { dx, dy, dz (m), rx, ry, rz (yay saniyesi), m (ppm) }
//
// u-blox dönmelerin işaret kuralını vermiyor. İki kural var: "pozisyon vektörü" (R açıları
// olduğu gibi alır) ve "koordinat çerçevesi" (açıların işareti ters). Tablo 3'teki CH1903
// değerleri koordinat çerçevesi kuralıyla, swisstopo'nun resmi 3 parametreli dönüşümüyle
// (674,374 / 15,056 / 405,346 m) Bern'de 0,01″ (~0,3 m) içinde uyuşuyor; pozisyon vektörü
// kuralıyla ~30 m sapıyor. Bu yüzden burada koordinat çerçevesi kuralı kullanılıyor.
function datumDonmesi(d, abart = 1) {
  const k = -abart * YAY_SANIYESI;
  return donmeMatrisi(d.rx * k, d.ry * k, d.rz * k);
}

function yereldenWgs(XL, d) {
  const R = datumDonmesi(d);
  const olcek = 1 + d.m * 1e-6;
  const RX = matrisCarp(R, XL);
  return [d.dx + olcek * RX[0], d.dy + olcek * RX[1], d.dz + olcek * RX[2]];
}

// Ters yön: X_L = Rᵀ · (X_W - Δ) / (1 + m)
function wgsdenYerel(XW, d) {
  const R = datumDonmesi(d);
  const olcek = 1 + d.m * 1e-6;
  const fark = [(XW[0] - d.dx) / olcek, (XW[1] - d.dy) / olcek, (XW[2] - d.dz) / olcek];
  return matrisCarp(devrik(R), fark);
}

// u-blox GPS Compendium, Tablo 3 (s. 23): CH1903 (Bessel 1841) -> WGS-84
const CH1903 = { dx: 660.077, dy: 13.551, dz: 369.344, rx: 0.8065, ry: 0.5789, rz: 0.9542, m: 5.66 };

// Temsili geoid yüksekliği N (metre). Gerçek bir geoid modeli DEĞİL; yalnızca
// "geoid inişli çıkışlı, elipsoid pürüzsüz" fikrini göstermek için birkaç dalganın toplamı.
function temsiliGeoid(enlemDer, boylamDer) {
  const fi = enlemDer * DERECE, la = boylamDer * DERECE;
  return 45 * Math.sin(2 * fi) * Math.cos(3 * la)
       + 30 * Math.cos(fi) * Math.sin(2 * la + 1)
       + 20 * Math.sin(4 * fi + 2 * la);
}

// ---------- Lokal ENU (doğu, kuzey, yukarı) ----------
// Orijin (enlem0, boylam0, h0) noktasında yere teğet bir düzlem kurar.
// R satırları orijindeki doğu, kuzey ve yukarı birim vektörlerinin ECEF karşılığıdır.
function enuMatrisi(enlem0Der, boylam0Der) {
  const fi = enlem0Der * DERECE, la = boylam0Der * DERECE;
  const sf = Math.sin(fi), cf = Math.cos(fi), sl = Math.sin(la), cl = Math.cos(la);
  return [
    [-sl,      cl,       0],   // doğu
    [-sf * cl, -sf * sl, cf],  // kuzey
    [cf * cl,  cf * sl,  sf],  // yukarı
  ];
}

// ECEF -> ENU:  [e n u] = R · (X - X0)
function ecefdenEnu(X, enlem0, boylam0, h0, el) {
  const X0 = llhdenEcef(enlem0, boylam0, h0, el);
  return matrisCarp(enuMatrisi(enlem0, boylam0), [X[0] - X0[0], X[1] - X0[1], X[2] - X0[2]]);
}

// ENU -> ECEF:  X = X0 + Rᵀ · [e n u]   (R dik matris olduğu için tersi devriği)
function enudenEcef(enu, enlem0, boylam0, h0, el) {
  const X0 = llhdenEcef(enlem0, boylam0, h0, el);
  const d = matrisCarp(devrik(enuMatrisi(enlem0, boylam0)), enu);
  return [X0[0] + d[0], X0[1] + d[1], X0[2] + d[2]];
}
