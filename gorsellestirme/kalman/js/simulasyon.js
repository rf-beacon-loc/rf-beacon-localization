// Kalman simülatörü arayüzü: kaydırıcılar, deneyler, grafikler, adım tablosu.
(function () {
  "use strict";
  const { dunyaUret, kalman1B, oturanK } = window.Kalman;

  const N = 60, DT = 1, KESINTI = [25, 40];
  const VARSAYILAN = { x0: 100, P0: 3.5, Q: 0.5, R: 1, v: 2, h0: 100, qGercek: 0.5, rGercek: 1, kesinti: false, sabitOlcumler: null };
  const RENK = { tahmin: "#257de0", olcum: "#f47230", bant: "#cce3fd", yazi: "#191919", yazi2: "#555a63", izgara: "#e7e7e7" };
  const YAZI = 'system-ui, -apple-system, "Segoe UI", sans-serif', SOL = 56, SAG = 18;

  let a = Object.assign({}, VARSAYILAN), tohum = 7, secili = 1, deney = null, cevapAcik = false, sonuc = null;

  // ---- Deneyler: önce soru, kullanıcı tahmin edince ayar uygulanır ve cevap açılır ----
  const DENEYLER = [
    { ad: "Elle çözdüğün tablo", ayar: { sabitOlcumler: [103, 104.5, 106.5] }, secili: 1,
      soru: "İlk 3 satır senin elle doldurduğun tabloyla aynı olmalı. <b>K 60 adım sonra hangi değere oturur?</b>",
      cevap: "İlk satırlar: K = 0,80 → 0,57 → 0,52. Q = 0,5 ve R = 1 için P⁻ 1'e oturur, K = 1 / (1 + 1) = <b>0,50</b>. K grafiğindeki kesikli çizgi bu değer." },
    { ad: "Tek satır (50 → 53,5)", ayar: { x0: 50, h0: 50, P0: 1.5, v: 3, R: 2, rGercek: 2, sabitOlcumler: [54] }, secili: 1,
      soru: "Başlangıç 50 m, P = 1,5, v = 3 m/s, Q = 0,5, R = 2, ölçüm 54. <b>x⁻, P⁻, K, x, P ne çıkar?</b>",
      cevap: "x⁻ = 53, P⁻ = 2, K = 0,5, x = 53,5, P = 1. P⁻ = R olduğu için filtre tahmine ve ölçüme eşit güvendi, sonuç tam ortada." },
    { ad: "R'yi büyüt", ayar: { R: 20 }, secili: 10,
      soru: "Filtreye \"ölçüm çok kötü\" diyoruz (R = 20), ama gerçek ölçüm hâlâ iyi (σ² = 1). <b>K büyür mü küçülür mü? Turuncu çizgi daha düz mü olur, daha zikzaklı mı?</b>",
      cevap: "K ≈ <b>0,15</b>'e düşer: filtre ölçüme az kulak verir. Çizgi düzleşir ama gerçek yükseklik rüzgârla saparken geç tepki verir. Bant (±√P) gereksiz geniş: filtre olduğundan daha emin değil." },
    { ad: "Q'yu küçült", ayar: { Q: 0.01 }, secili: 30,
      soru: "Filtreye \"hareket modelim kusursuz\" diyoruz (Q = 0,01), ama gerçekte rüzgâr var (σ² = 0,5). <b>Turuncu çizgi ±√P bandının içinde kalır mı?</b>",
      cevap: "K ≈ <b>0,10</b>. Filtre kendine aşırı güveniyor: bant çok dar, hata sık sık bandın dışına taşıyor (Özet'teki bant içi oran %68'in çok altında). Bu, uçuş kartına yanlış küçük bir vert_accuracy göndermek demek." },
    { ad: "Ölçüm kesintisi", ayar: { kesinti: true }, secili: 41,
      soru: "25–40. saniyeler arasında beacon ölçümü yok. <b>Bu sürede P'ye ne olur? Kesinti bitince ilk ölçümde K büyük mü olur, küçük mü?</b>",
      cevap: "Her saniye P'ye Q eklenir: 0,5'ten <b>8,5</b>'e çıkar (vert_accuracy ≈ 2,9 m). Kesinti bitince K ≈ <b>0,90</b>: filtre belirsiz olduğu için ölçüme hemen atlar, sonra K tekrar 0,5'e iner." },
    { ad: "Yanlış başlangıç", ayar: { x0: 120, P0: 0.1 }, secili: 5,
      soru: "Uçak 100 m'de ama filtre 120 m sanıyor ve buna çok emin (P₀ = 0,1). <b>Filtre gerçeğe hızlı mı yaklaşır, yavaş mı?</b> Sonra P₀'ı 100 yapıp tekrar bak.",
      cevap: "P₀ küçükken ilk K'lar küçük: filtre ölçümlere inanmıyor, 20 m'lik hatayı ancak birkaç adımda kapatır. P₀ = 100 olunca ilk K ≈ 0,99: filtre ilk ölçüme direkt atlar. <b>Emin değilsen P₀'ı büyük seç.</b>" }
  ];

  // ---- Kaydırıcılar ----
  const KAYDIRICILAR = [
    { yer: "filtreKaydiricilar", ad: "Q", etiket: "Q · süreç varyansı (m²)", min: 0.001, max: 20, log: true },
    { yer: "filtreKaydiricilar", ad: "R", etiket: "R · ölçüm varyansı (m²)", min: 0.01, max: 100, log: true },
    { yer: "filtreKaydiricilar", ad: "P0", etiket: "P₀ · başlangıç belirsizliği (m²)", min: 0.01, max: 100, log: true },
    { yer: "filtreKaydiricilar", ad: "x0", etiket: "x₀ · başlangıç tahmini (m)", min: 0, max: 200, adim: 0.5 },
    { yer: "dunyaKaydiricilar", ad: "v", etiket: "Tırmanma hızı v (m/s)", min: 0, max: 5, adim: 0.1 },
    { yer: "dunyaKaydiricilar", ad: "qGercek", etiket: "Gerçek süreç varyansı (m²)", min: 0.001, max: 20, log: true },
    { yer: "dunyaKaydiricilar", ad: "rGercek", etiket: "Gerçek ölçüm varyansı (m²)", min: 0.01, max: 100, log: true }
  ];

  const $ = (id) => document.getElementById(id);
  const fmt = (v, d) => (v === null || v === undefined) ? "—" : v.toFixed(d === undefined ? 2 : d).replace(".", ",");

  function kaydiricilariKur() {
    KAYDIRICILAR.forEach((k) => {
      const satir = document.createElement("div");
      satir.className = "kaydirici";
      satir.innerHTML = `<span>${k.etiket}</span><input type="range"><input type="number">`;
      const [aralik, sayi] = satir.querySelectorAll("input");
      if (k.log) { aralik.min = Math.log10(k.min); aralik.max = Math.log10(k.max); aralik.step = 0.01; sayi.step = "any"; }
      else { aralik.min = k.min; aralik.max = k.max; aralik.step = k.adim; sayi.step = k.adim; }
      sayi.min = k.min; sayi.max = k.max;
      aralik.addEventListener("input", () => {
        const v = k.log ? Math.pow(10, +aralik.value) : +aralik.value;
        a[k.ad] = k.log ? +v.toPrecision(2) : v;
        sayi.value = a[k.ad];
        hesapla();
      });
      sayi.addEventListener("change", () => {
        let v = +sayi.value;
        if (!isFinite(v)) return;
        v = Math.min(k.max, Math.max(k.min, v));
        a[k.ad] = v;
        hesapla(); kaydiricilariGuncelle();
      });
      k.aralik = aralik; k.sayi = sayi;
      $(k.yer).appendChild(satir);
    });
  }

  function kaydiricilariGuncelle() {
    KAYDIRICILAR.forEach((k) => {
      k.aralik.value = k.log ? Math.log10(a[k.ad]) : a[k.ad];
      k.sayi.value = a[k.ad];
    });
    $("kesinti").classList.toggle("on", a.kesinti);
  }

  // ---- Hesap ----
  function hesapla() {
    const dunya = dunyaUret({ N: N, dt: DT, v: a.v, h0: a.h0, qGercek: a.qGercek, rGercek: a.rGercek,
                              kesinti: a.kesinti ? KESINTI : null, sabitOlcumler: a.sabitOlcumler }, tohum);
    const adimlar = kalman1B({ x0: a.x0, P0: a.P0, Q: a.Q, R: a.R, v: a.v, dt: DT }, dunya.olcum);
    sonuc = { dunya: dunya, adimlar: adimlar };
    ciz();
  }

  // ---- Çizim yardımcıları ----
  function hazirla(cv) {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    const W = Math.round(r.width * d), H = Math.round(r.height * d);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const c = cv.getContext("2d");
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, r.width, r.height);
    return { c: c, w: r.width, h: r.height };
  }

  function tikler(alt, ust, n) {
    const ham = (ust - alt) / n, us = Math.pow(10, Math.floor(Math.log10(ham))), f = ham / us;
    const adim = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * us, out = [];
    for (let v = Math.ceil(alt / adim) * adim; v <= ust + 1e-9; v += adim) out.push(+v.toFixed(10));
    return out;
  }

  // Eksenleri çizer, X/Y dönüşümlerini ve çizim alanını döndürür.
  function eksen(c, w, h, ys, ust) {
    const p = { l: SOL, r: SAG, t: ust || 52, b: 30 };
    const X = (k) => p.l + (k / N) * (w - p.l - p.r);
    const Y = (v) => p.t + (1 - (v - ys[0]) / (ys[1] - ys[0])) * (h - p.t - p.b);
    c.lineWidth = 1; c.font = "13px Consolas, monospace";
    tikler(ys[0], ys[1], 4).forEach((v) => {
      c.strokeStyle = RENK.izgara; c.beginPath(); c.moveTo(p.l, Y(v)); c.lineTo(w - p.r, Y(v)); c.stroke();
      c.fillStyle = RENK.yazi2; c.textAlign = "right"; c.textBaseline = "middle"; c.fillText(fmt(v, Math.abs(v) < 1 && v !== 0 ? 1 : 0), p.l - 6, Y(v));
    });
    for (let k = 0; k <= N; k += 10) {
      c.fillStyle = RENK.yazi2; c.textAlign = "center"; c.textBaseline = "top"; c.fillText(k + " s", X(k), h - p.b + 6);
    }
    if (a.kesinti) {
      c.fillStyle = "rgba(0,0,0,.05)";
      c.fillRect(X(KESINTI[0] - 0.5), p.t, X(KESINTI[1] + 0.5) - X(KESINTI[0] - 0.5), h - p.t - p.b);
      c.fillStyle = RENK.yazi2; c.textAlign = "center"; c.textBaseline = "top"; c.font = "14px " + YAZI;
      c.fillText("ölçüm yok", (X(KESINTI[0]) + X(KESINTI[1])) / 2, p.t + 4);
    }
    return { X: X, Y: Y, p: p, kirp: () => { c.save(); c.beginPath(); c.rect(p.l, p.t, w - p.l - p.r, h - p.t - p.b); c.clip(); } };
  }

  function seciliCizgi(c, e, h) {
    c.strokeStyle = "rgba(25,25,25,.45)"; c.lineWidth = 1.2; c.setLineDash([4, 4]);
    c.beginPath(); c.moveTo(e.X(secili), e.p.t); c.lineTo(e.X(secili), h - e.p.b); c.stroke();
    c.setLineDash([]);
  }

  // ---- Grafikler ----
  function hataCiz() {
    const { c, w, h } = hazirla($("hata"));
    const { adimlar, dunya } = sonuc, g = dunya.gercek;
    let m = 3 * Math.sqrt(a.rGercek);
    for (let k = 0; k <= N; k++) {
      m = Math.max(m, Math.abs(adimlar[k].x - g[k]) * 1.05);
      if (k >= 3) m = Math.max(m, Math.sqrt(adimlar[k].P) * 1.05);
    }
    const e = eksen(c, w, h, [-m, m], 70);
    e.kirp();
    // ±√P bandı
    c.fillStyle = RENK.bant; c.beginPath();
    for (let k = 0; k <= N; k++) c.lineTo(e.X(k), e.Y(Math.sqrt(adimlar[k].P)));
    for (let k = N; k >= 0; k--) c.lineTo(e.X(k), e.Y(-Math.sqrt(adimlar[k].P)));
    c.fill();
    // gerçek = 0
    c.strokeStyle = RENK.yazi; c.lineWidth = 1.5; c.setLineDash([6, 5]);
    c.beginPath(); c.moveTo(e.X(0), e.Y(0)); c.lineTo(e.X(N), e.Y(0)); c.stroke(); c.setLineDash([]); c.lineWidth = 1;
    // ölçümler
    c.fillStyle = RENK.olcum; c.strokeStyle = "#fff"; c.lineWidth = 1.5;
    for (let k = 1; k <= N; k++) {
      if (dunya.olcum[k] === null) continue;
      c.beginPath(); c.arc(e.X(k), e.Y(dunya.olcum[k] - g[k]), 4.5, 0, 2 * Math.PI); c.fill(); c.stroke();
    }
    // tahmin
    c.strokeStyle = RENK.tahmin; c.lineWidth = 2.5; c.beginPath();
    for (let k = 0; k <= N; k++) c.lineTo(e.X(k), e.Y(adimlar[k].x - g[k]));
    c.stroke(); c.lineWidth = 1;
    c.restore();
    seciliCizgi(c, e, h);
  }

  function kazancCiz() {
    const { c, w, h } = hazirla($("kazanc"));
    const e = eksen(c, w, h, [0, 1]), { adimlar } = sonuc, Ks = oturanK(a.Q, a.R);
    e.kirp();
    c.strokeStyle = RENK.yazi2; c.setLineDash([6, 5]);
    c.beginPath(); c.moveTo(e.X(0), e.Y(Ks)); c.lineTo(e.X(N), e.Y(Ks)); c.stroke(); c.setLineDash([]);
    c.fillStyle = RENK.yazi; c.textAlign = "right"; c.textBaseline = "bottom"; c.font = "14px " + YAZI;
    const etiket = "oturan K ≈ " + fmt(Ks), gen = c.measureText(etiket).width, ey = e.Y(Ks) - 10;
    c.fillStyle = "rgba(255,255,255,.9)"; c.fillRect(w - e.p.r - 8 - gen, ey - 18, gen + 8, 20);
    c.fillStyle = RENK.yazi; c.fillText(etiket, w - e.p.r - 4, ey);
    c.strokeStyle = RENK.tahmin; c.lineWidth = 2.5; c.beginPath();
    let acik = false;
    for (let k = 1; k <= N; k++) {
      const K = adimlar[k].K;
      if (K === null) { acik = false; continue; }
      if (acik) c.lineTo(e.X(k), e.Y(K)); else { c.moveTo(e.X(k), e.Y(K)); acik = true; }
    }
    c.stroke(); c.lineWidth = 1;
    c.fillStyle = RENK.tahmin;
    for (let k = 1; k <= N; k++) if (adimlar[k].K !== null) { c.beginPath(); c.arc(e.X(k), e.Y(adimlar[k].K), 3.2, 0, 2 * Math.PI); c.fill(); }
    c.restore();
    seciliCizgi(c, e, h);
  }

  function belirsizCiz() {
    const { c, w, h } = hazirla($("belirsiz"));
    const { adimlar } = sonuc;
    let ust = 0;
    for (let k = 2; k <= N; k++) ust = Math.max(ust, adimlar[k].POnce);
    ust = Math.max(ust, Math.min(adimlar[0].P, ust * 4)) * 1.12;
    const e = eksen(c, w, h, [0, ust]);
    e.kirp();
    // testere: önceki P → P⁻ (öngörü, yukarı) → P (düzeltme, aşağı)
    c.strokeStyle = RENK.tahmin; c.lineWidth = 2; c.beginPath();
    c.moveTo(e.X(0), e.Y(adimlar[0].P));
    for (let k = 1; k <= N; k++) { c.lineTo(e.X(k), e.Y(adimlar[k].POnce)); c.lineTo(e.X(k), e.Y(adimlar[k].P)); }
    c.stroke(); c.lineWidth = 1;
    c.restore();
    c.fillStyle = RENK.yazi; c.textAlign = "right"; c.textBaseline = "top"; c.font = "14px " + YAZI;
    c.fillText("vert_accuracy = √P = " + fmt(Math.sqrt(adimlar[secili].P)) + " m (k = " + secili + ")", w - e.p.r - 4, 34);
    seciliCizgi(c, e, h);
  }

  // ---- Panel ----
  function formulYaz() {
    const s = sonuc.adimlar[secili], g = sonuc.dunya.gercek[secili];
    $("adimBaslik").textContent = "k = " + secili + " (t = " + secili + " s)";
    let html = `<div class="bas">1 · Öngörü</div>
      x⁻ = x + v·Δt = ${fmt(s.xEski)} + ${fmt(a.v, 1)}·1 = <b>${fmt(s.xOnce)}</b><br>
      P⁻ = P + Q = ${fmt(s.PEski)} + ${fmt(a.Q, 3)} = <b>${fmt(s.POnce)}</b>`;
    if (s.z === null) {
      html += `<div class="bas">2 · Düzeltme yok</div>Ölçüm gelmedi → x = x⁻ = <b>${fmt(s.x)}</b>, P = P⁻ = <b>${fmt(s.P)}</b>`;
    } else {
      html += `<div class="bas">2 · Kazanç</div>
        K = P⁻ / (P⁻ + R) = ${fmt(s.POnce)} / (${fmt(s.POnce)} + ${fmt(a.R, 2)}) = <b>${fmt(s.K)}</b>
        <div class="bas">3 · Düzeltme</div>
        z − x⁻ = ${fmt(s.z)} − ${fmt(s.xOnce)} = ${fmt(s.yenilik)}<br>
        x = x⁻ + K·(z − x⁻) = ${fmt(s.xOnce)} + ${fmt(s.K)}·${fmt(s.yenilik)} = <b>${fmt(s.x)}</b><br>
        P = (1 − K)·P⁻ = ${fmt(1 - s.K)}·${fmt(s.POnce)} = <b>${fmt(s.P)}</b>`;
    }
    html += `<div class="bas">Kontrol (filtre bunu bilmiyor)</div>
      gerçek = ${fmt(g)} m · hata x − gerçek = ${fmt(s.x - g)} m · √P = ${fmt(Math.sqrt(s.P))} m`;
    $("formul").innerHTML = html;
  }

  function tabloYaz() {
    const satirlar = [];
    for (let k = 1; k <= N; k++) {
      const s = sonuc.adimlar[k];
      satirlar.push(`<tr data-k="${k}" class="${k === secili ? "secili" : ""}"><td>${k}</td><td>${fmt(s.xOnce)}</td><td>${fmt(s.POnce)}</td>` +
        `<td class="${s.z === null ? "sonuk" : ""}">${fmt(s.z)}</td><td>${fmt(s.K)}</td><td>${fmt(s.x)}</td><td>${fmt(s.P)}</td></tr>`);
    }
    $("tablo").innerHTML = satirlar.join("");
  }

  function ozetYaz() {
    const { adimlar, dunya } = sonuc, g = dunya.gercek;
    let oz = 0, on = 0, tz = 0, ic = 0;
    for (let k = 1; k <= N; k++) {
      const s = adimlar[k];
      tz += (s.x - g[k]) ** 2;
      if (Math.abs(s.x - g[k]) <= Math.sqrt(s.P)) ic++;
      if (dunya.olcum[k] !== null) { oz += (dunya.olcum[k] - g[k]) ** 2; on++; }
    }
    $("ozet").innerHTML = `
      <div class="satir"><span>Ölçümün tipik hatası (RMS)</span><span>${fmt(Math.sqrt(oz / Math.max(on, 1)))} m</span></div>
      <div class="satir"><span>Kalman tahmininin tipik hatası (RMS)</span><span>${fmt(Math.sqrt(tz / N))} m</span></div>
      <div class="satir"><span>Hata ±√P bandının içinde</span><span>%${Math.round(100 * ic / N)} (doğru ayarda ≈ %68)</span></div>
      <div class="satir"><span>Oturan K (teori)</span><span>${fmt(oturanK(a.Q, a.R))}</span></div>
      <div class="not">Bant içi oran %68'den çok düşükse filtre <b>kendine fazla güveniyor</b> (Q veya R küçük seçilmiş); çok yüksekse gereğinden temkinli.</div>`;
  }

  function deneyleriKur() {
    DENEYLER.forEach((d, i) => {
      const b = document.createElement("button");
      b.className = "dugme"; b.textContent = d.ad;
      b.addEventListener("click", () => { deney = i; cevapAcik = false; deneyYaz(); });
      $("deneyler").appendChild(b);
    });
  }

  function deneyYaz() {
    [...$("deneyler").children].forEach((b, i) => b.classList.toggle("on", i === deney));
    if (deney === null) { $("deneyIcerik").innerHTML = `<div class="not">Bir deney seç. Önce soruyu cevapla (kâğıda), sonra uygula ve karşılaştır.</div>`; return; }
    const d = DENEYLER[deney];
    $("deneyIcerik").innerHTML = `<div class="soru">${d.soru}</div>` +
      (cevapAcik ? `<div class="cevap">${d.cevap}</div>` : `<button class="dugme" id="uygula">Tahminimi yaptım → uygula</button>`);
    if (!cevapAcik) $("uygula").addEventListener("click", () => {
      a = Object.assign({}, VARSAYILAN, d.ayar); tohum = 7; secili = d.secili; cevapAcik = true;
      kaydiricilariGuncelle(); hesapla(); deneyYaz();
      const satir = document.querySelector(`#tablo tr[data-k="${secili}"]`);
      tabloKaydir(satir);
    });
  }

  // Sadece tablonun kendi kutusunu kaydır; yan panel yerinde kalsın.
  function tabloKaydir(satir) {
    if (!satir) return;
    const kap = document.querySelector(".tablokap");
    const ust = satir.offsetTop - kap.querySelector("thead").offsetHeight;
    if (ust < kap.scrollTop || satir.offsetTop + satir.offsetHeight > kap.scrollTop + kap.clientHeight) kap.scrollTop = ust - 40;
  }

  function ciz() {
    hataCiz(); kazancCiz(); belirsizCiz(); formulYaz(); tabloYaz(); ozetYaz();
  }

  function sec(k) {
    secili = Math.min(N, Math.max(1, k));
    ciz();
    const satir = document.querySelector(`#tablo tr[data-k="${secili}"]`);
    tabloKaydir(satir);
  }

  // ---- Olaylar ----
  ["hata", "kazanc", "belirsiz"].forEach((id) => {
    $(id).addEventListener("click", (ev) => {
      const r = ev.currentTarget.getBoundingClientRect();
      const oran = (ev.clientX - r.left - SOL) / (r.width - SOL - SAG);
      sec(Math.round(oran * N));
    });
  });
  // Üzerine gelince o adımın değerleri (ipucu kutusu)
  ["hata", "kazanc", "belirsiz"].forEach((id) => {
    const cv = $(id), ip = $("ipucu");
    cv.addEventListener("mousemove", (ev) => {
      const r = cv.getBoundingClientRect();
      const k = Math.round((ev.clientX - r.left - SOL) / (r.width - SOL - SAG) * N);
      if (k < 1 || k > N || !sonuc) { ip.style.display = "none"; return; }
      const s = sonuc.adimlar[k], g = sonuc.dunya.gercek[k];
      ip.innerHTML = `k = ${k} s<br>gerçek = ${fmt(g)} m<br>ölçüm z = ${fmt(s.z)}<br>tahmin x = ${fmt(s.x)}<br>K = ${fmt(s.K)} · P = ${fmt(s.P)}`;
      ip.style.display = "block";
      const sag = ev.clientX + 16 + ip.offsetWidth > window.innerWidth;
      ip.style.left = (sag ? ev.clientX - 16 - ip.offsetWidth : ev.clientX + 16) + "px";
      ip.style.top = (ev.clientY + 14) + "px";
    });
    cv.addEventListener("mouseleave", () => { ip.style.display = "none"; });
  });
  $("tablo").addEventListener("click", (ev) => { const tr = ev.target.closest("tr"); if (tr) sec(+tr.dataset.k); });
  $("geri").addEventListener("click", () => sec(secili - 1));
  $("ileri").addEventListener("click", () => sec(secili + 1));
  $("kesinti").addEventListener("click", () => { a.kesinti = !a.kesinti; kaydiricilariGuncelle(); hesapla(); });
  $("yeniGurultu").addEventListener("click", () => { tohum++; a.sabitOlcumler = null; hesapla(); });
  $("sifirla").addEventListener("click", () => { a = Object.assign({}, VARSAYILAN); tohum = 7; secili = 1; deney = null; kaydiricilariGuncelle(); hesapla(); deneyYaz(); });
  window.addEventListener("resize", () => sonuc && ciz());
  document.addEventListener("keydown", (ev) => {
    if (ev.target.tagName === "INPUT") return;
    if (ev.key === "ArrowLeft") sec(secili - 1);
    if (ev.key === "ArrowRight") sec(secili + 1);
  });

  kaydiricilariKur(); deneyleriKur(); kaydiricilariGuncelle(); deneyYaz(); hesapla();
})();
