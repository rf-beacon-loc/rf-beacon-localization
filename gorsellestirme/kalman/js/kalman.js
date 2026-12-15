// Tek boyutlu Kalman filtresi (yükseklik) ve onu besleyen "gerçek dünya".
// Gösterim, Görev 4 elle hesaplarıyla aynı:
//   Öngörü:   x⁻ = x + v·Δt        P⁻ = P + Q
//   Kazanç:   K  = P⁻ / (P⁻ + R)
//   Düzeltme: x  = x⁻ + K·(z − x⁻)  P  = (1 − K)·P⁻
(function (kok) {
  "use strict";

  // Tohumlu rastgele sayı (mulberry32): aynı tohum → aynı gürültü.
  function tohumluRastgele(t) {
    return function () {
      t |= 0; t = (t + 0x6D2B79F5) | 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Standart normal sayı (Box-Muller).
  function normalUret(rng) {
    let u = 0;
    while (u === 0) u = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  }

  // Gerçek yükseklik ve ölçümler. a: {N, dt, v, h0, qGercek, rGercek, kesinti:[ilk, son] | null, sabitOlcumler}
  // olcum[k] === null → o adımda ölçüm yok.
  function dunyaUret(a, tohum) {
    const rng = tohumluRastgele(tohum);
    const gercek = [a.h0], olcum = [null];
    for (let k = 1; k <= a.N; k++) {
      gercek.push(gercek[k - 1] + a.v * a.dt + Math.sqrt(a.qGercek) * normalUret(rng));
      const n = normalUret(rng); // kesintide de çekilir: gürültü dizisi kaymasın
      const kesik = a.kesinti && k >= a.kesinti[0] && k <= a.kesinti[1];
      olcum.push(kesik ? null : gercek[k] + Math.sqrt(a.rGercek) * n);
    }
    if (a.sabitOlcumler) a.sabitOlcumler.forEach(function (z, i) { if (i + 1 <= a.N) olcum[i + 1] = z; });
    return { gercek: gercek, olcum: olcum };
  }

  // f: {x0, P0, Q, R, v, dt}. Dönüş: adım 0 (başlangıç) + her adım için ara değerler.
  function kalman1B(f, olcum) {
    const adimlar = [{ k: 0, x: f.x0, P: f.P0 }];
    let x = f.x0, P = f.P0;
    for (let k = 1; k < olcum.length; k++) {
      const xOnce = x + f.v * f.dt, POnce = P + f.Q, z = olcum[k];
      if (z === null) { // ölçüm yok: sadece öngörü
        adimlar.push({ k: k, xEski: x, PEski: P, xOnce: xOnce, POnce: POnce, z: null, K: null, yenilik: null, x: xOnce, P: POnce });
        x = xOnce; P = POnce;
        continue;
      }
      const K = POnce / (POnce + f.R), yenilik = z - xOnce;
      const xYeni = xOnce + K * yenilik, PYeni = (1 - K) * POnce;
      adimlar.push({ k: k, xEski: x, PEski: P, xOnce: xOnce, POnce: POnce, z: z, K: K, yenilik: yenilik, x: xYeni, P: PYeni });
      x = xYeni; P = PYeni;
    }
    return adimlar;
  }

  // Uzun sürede K'nın oturduğu değer. P⁻ = P + Q ve P = R·P⁻/(P⁻+R) birleşince: P⁻² − Q·P⁻ − Q·R = 0
  function oturanK(Q, R) {
    const POnce = (Q + Math.sqrt(Q * Q + 4 * Q * R)) / 2;
    return POnce / (POnce + R);
  }

  const api = { tohumluRastgele: tohumluRastgele, normalUret: normalUret, dunyaUret: dunyaUret, kalman1B: kalman1B, oturanK: oturanK };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else kok.Kalman = api;
})(this);
