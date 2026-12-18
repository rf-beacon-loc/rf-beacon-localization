// Arayüz: harita, yakın görünüm, artık grafiği, panel.

const VARSAYILAN_TOHUM = 38;
const yeniBeaconlar = () => BEACONLAR.map(b => ({ id: b.id, aktif: true, tur: "UWB", anten: 0, aykiri: 0 }));
const VARSAYILAN_AYAR = { baro: true, agirlikli: true, kalibrasyon: true, gpsKayma: 0 };

const durum = {
  ucak: { x: 300, y: 120, z: 62 },
  beaconlar: yeniBeaconlar(),
  ayar: { ...VARSAYILAN_AYAR },
  secili: "B2",
  tohum: VARSAYILAN_TOHUM,
  gurultu: {},
};

const ORNEKLER = [
  { ad: "1 · Temiz ölçüm", secili: "B3", kur: () => {},
    metin: "<b>5 beacon + barometre.</b> 6 ölçüm, 3 bilinmeyen → 3 fazla ölçüm. Test tutarlı, hata birkaç cm, fix_type 3. Yakın görünümde çemberler tek noktada buluşur." },
  { ad: "2 · Bozuk, 3 beacon", secili: "B2", kur: () => { sadece("B2", "B3", "B5"); bc("B2").aykiri = 2; },
    metin: "<b>B2 2 m fazla ölçüyor; 3 beacon + barometre.</b> 1 fazla ölçüm: test tutarsızlığı <b>görür</b> ama hangi beacon olduğunu söyleyemez, artıklar hepsine dağılır. Güvenli seçim: fix yok." },
  { ad: "3 · Bozuk, 4 beacon", secili: "B2", kur: () => { bc("B1").aktif = false; bc("B2").aykiri = 2; },
    metin: "<b>Aynı hata, 4 beacon.</b> 2 fazla ölçüm: her beacon sırayla çıkarılır; yalnızca B2 dışarıdayken kalan grup tutarlı → <b>B2 atılır</b>. Kalan 3 beacon ile fix_type 3 gönderilir, ama fazla ölçüm az olduğu için horiz_accuracy 2 katı bildirilir." },
  { ad: "4 · Barometre yok", secili: "B3", kur: () => { durum.ayar.baro = false; },
    metin: "<b>Barometre kapalı.</b> Beacon'lar aynı yükseklikte → VDOP ≈ 2, dikey belirsizlik yataydan büyük. Beacon'ları kapatıp 3'e indir: fazla ölçüm kalmaz, test yapılamaz." },
  { ad: "5 · UWB + LoRa", secili: "B5", kur: () => { bc("B5").tur = "LoRa"; durum.gurultu.B5 = 1.3; },
    metin: "<b>B5 LoRa (σ = 10 m) ve 13 m hatalı.</b> Ağırlık 1/σ² ile B5'in sözü UWB'ye göre 10 000 kat az: konum neredeyse etkilenmez. <b>Ağırlık: eşit</b> yap: ilk çözüm metrelerce kayar, test B5'i atmak zorunda kalır." },
  { ad: "6 · Anten gecikmesi", secili: "B1",
    kur: () => { [1.5, 0.9, 1.2, 0.6, 1.8].forEach((v, i) => durum.beaconlar[i].anten = v); durum.ayar.kalibrasyon = false; },
    metin: "<b>Her beacon'ın anten gecikmesi farklı (0,6–1,8 m), kalibrasyon kapalı.</b> Bütün mesafeler uzun: tek bir suçlu yok, test birden fazla hata der, fix yok. <b>Kalibrasyon: uygula</b> ile bilinen gecikmeler önceden düşülür ve sorun kalkar." },
  { ad: "7 · 2 beacon", secili: "B3", kur: () => sadece("B3", "B5"),
    metin: "<b>Yalnızca B3 ve B5 + barometre.</b> 3 denklem, 3 bilinmeyen: fazla ölçüm yok. İki çember iki noktada kesişir; çözücü yanlış olanı bulabilir (ana haritaya bak). fix_type 1. Mesafeler tek tek EKF'e girseydi (sıkı bağlı) bu iki mesafe yine kullanılabilirdi." },
  { ad: "8 · GPS spoofing", secili: "B3", kur: () => { durum.ayar.gpsKayma = 30; },
    metin: "<b>Sahte GPS konumu 30 m kaydırıyor.</b> GPS filtreye girmiyor, beacon çözümüyle karşılaştırılıyor: fark eşiği (≈ 3·√(hacc² + 2,5²)) aşınca alarm. Kaydırıcıyı 0'dan yavaşça artır: yavaş çeken spoofer da eşiği geçince yakalanır." },
];

const RENK = {
  metin: "#191919", muted: "#555a63", soluk: "#6b7079", cizgi: "#e2e4e8", cizgi2: "#c9ccd2",
  accent: "#1757ac", mavi: "#257de0", yesil: "#0a8a23", kirmizi: "#d62f30", mor: "#6a4ce2",
};
const YAZI = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const MONO = 'Consolas, "Cascadia Mono", monospace';

// ---------- yardımcılar ----------
const $ = id => document.getElementById(id);
const bc = id => durum.beaconlar.find(b => b.id === id);
const sadece = (...idler) => durum.beaconlar.forEach(b => b.aktif = idler.includes(b.id));
function f(x, n = 2) {
  if (!Number.isFinite(x)) return "—";
  if (Math.abs(x) < 0.5 * 10 ** -n) x = 0;   // "−0,00" yazmasın
  const [tam, kesir] = Math.abs(x).toFixed(n).split(".");
  const gruplu = tam.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (x < 0 ? "−" : "") + gruplu + (kesir ? "," + kesir : "");
}
const isaretli = (x, n = 2) => (x > 0 ? "+" : "") + f(x, n);

function gurultuCek() {
  const rnd = tohumluRastgele(durum.tohum);
  durum.gurultu = {};
  for (const b of BEACONLAR) durum.gurultu[b.id] = normalUret(rnd);
  durum.gurultu.baro = normalUret(rnd);
  durum.gurultu.gpsX = normalUret(rnd);
  durum.gurultu.gpsY = normalUret(rnd);
}

// ---------- hesap ----------
function hesapla() {
  const olcumler = olcumUret(durum.ucak, durum.beaconlar, durum.ayar, durum.gurultu);
  const sonuc = butunluk(olcumler, durum.ayar.agirlikli);
  const c = sonuc.cozum;
  const kullanilan = sonuc.kullanilan || olcumler;
  const geo = dop(c ? c.x : durum.ucak, kullanilan);
  const s = SIGMA_GPS / Math.SQRT2;
  const gps = { x: durum.ucak.x + durum.ayar.gpsKayma + s * durum.gurultu.gpsX, y: durum.ucak.y + s * durum.gurultu.gpsY };
  // Her beacon ölçümünün son çözüme göre artığı (atılanlar dahil)
  const artik = {};
  if (c) for (const o of olcumler) {
    const tahmin = o.tur === "baro" ? c.x.z : mesafe3B(c.x, o.b);
    const v = (o.tur === "baro" ? o.z : o.d) - tahmin;
    artik[o.id] = { v, vNorm: v / o.sigma };
  }
  return { olcumler, sonuc, c, geo, gps, artik, fix: fixTipi(sonuc), carpan: dogrulukCarpani(sonuc) };
}
const hacc = c => c ? Math.sqrt(c.P[0][0] + c.P[1][1]) : NaN;
const vacc = c => c ? Math.sqrt(Math.max(c.P[2][2], 0)) : NaN;
function beaconDurumu(h, id) {
  const b = bc(id);
  if (!b.aktif) return { ad: "kayıp", sinif: "sonuk", renk: RENK.soluk };
  if (h.sonuc.atilan === id) return { ad: "atıldı", sinif: "kotu", renk: RENK.kirmizi };
  if (!h.c) return { ad: "—", sinif: "sonuk", renk: RENK.mavi };
  return { ad: "kullanıldı", sinif: "iyi", renk: RENK.mavi };
}

// ---------- kontroller ----------
const BAGLAR = [
  ["ux", () => durum.ucak.x, v => durum.ucak.x = v],
  ["uy", () => durum.ucak.y, v => durum.ucak.y = v],
  ["uz", () => durum.ucak.z, v => durum.ucak.z = v],
  ["ba", () => bc(durum.secili).anten, v => bc(durum.secili).anten = v],
  ["bk", () => bc(durum.secili).aykiri, v => bc(durum.secili).aykiri = v],
  ["gk", () => durum.ayar.gpsKayma, v => durum.ayar.gpsKayma = v],
];
for (const [id, , yaz] of BAGLAR) {
  for (const el of [$(id), $(id + "S")]) {
    el.addEventListener("input", () => {
      const v = parseFloat(el.value);
      if (Number.isNaN(v)) return;
      yaz(v); ornekSeciminiKaldir(); ciz();
    });
  }
}
// İki seçenekli düğme grupları
function secimGrubu(kap, secenekler, al, yaz) {
  kap.innerHTML = "";
  for (const [deger, ad] of secenekler) {
    const d = document.createElement("button");
    d.className = "dugme" + (al() === deger ? " on" : "");
    d.textContent = ad;
    d.addEventListener("click", () => { yaz(deger); ornekSeciminiKaldir(); ciz(); });
    kap.appendChild(d);
  }
}
function kontrolleriDoldur() {
  for (const [id, al] of BAGLAR) { $(id).value = al(); $(id + "S").value = al(); }
  secimGrubu($("aBaro"), [[true, "açık"], [false, "kapalı"]], () => durum.ayar.baro, v => durum.ayar.baro = v);
  secimGrubu($("aAgirlik"), [[true, "1/σ²"], [false, "eşit"]], () => durum.ayar.agirlikli, v => durum.ayar.agirlikli = v);
  secimGrubu($("aKalib"), [[true, "uygula"], [false, "uygulama"]], () => durum.ayar.kalibrasyon, v => durum.ayar.kalibrasyon = v);
  const b = bc(durum.secili);
  $("secAd").textContent = b.id;
  secimGrubu($("bAktif"), [[true, "geliyor"], [false, "kayıp"]], () => b.aktif, v => b.aktif = v);
  secimGrubu($("bTur"), [["UWB", "UWB · σ 0,1 m"], ["LoRa", "LoRa · σ 10 m"]], () => b.tur, v => b.tur = v);
}
function ornekSeciminiKaldir() { document.querySelectorAll("#ornekler .dugme").forEach(b => b.classList.remove("on")); }
$("yeniOlcum").addEventListener("click", () => { durum.tohum = Math.floor(Math.random() * 1e9); gurultuCek(); ciz(); });

function secimYap(id) { durum.secili = id; ciz(); }

ORNEKLER.forEach((o, i) => {
  const d = document.createElement("button");
  d.className = "dugme";
  d.textContent = o.ad;
  d.addEventListener("click", () => {
    durum.ucak = { x: 300, y: 120, z: 62 };
    durum.beaconlar = yeniBeaconlar();
    durum.ayar = { ...VARSAYILAN_AYAR };
    durum.tohum = VARSAYILAN_TOHUM; gurultuCek();
    durum.secili = o.secili;
    o.kur();
    $("aciklama").innerHTML = o.metin;
    ciz();
    document.querySelectorAll("#ornekler .dugme").forEach((b, j) => b.classList.toggle("on", i === j));
  });
  $("ornekler").appendChild(d);
});

// ---------- tuval yardımcıları ----------
function tuvalBoyutla(tuval) {
  const o = window.devicePixelRatio || 1, r = tuval.getBoundingClientRect();
  tuval.width = r.width * o; tuval.height = r.height * o;
  tuval.getContext("2d").setTransform(o, 0, 0, o, 0, 0);
  return r;
}
function hap(g, metin, x, y, { renk = RENK.metin, zemin = "rgba(255,255,255,.95)", kenar = RENK.cizgi2, font = `500 13.5px ${MONO}` } = {}) {
  g.font = font;
  const w = g.measureText(metin).width + 14, h = 19;
  g.fillStyle = zemin; g.strokeStyle = kenar; g.lineWidth = 1;
  g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 9); g.fill(); g.stroke();
  g.fillStyle = renk; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(metin, x, y + 0.5);
  g.textBaseline = "alphabetic";
}
// Ölçülen mesafenin z yüksekliğindeki yatay kesiti (çember yarıçapı)
function yatayYaricap(o, z) {
  const dz = z - o.b.z;
  return o.d > Math.abs(dz) ? Math.sqrt(o.d * o.d - dz * dz) : NaN;
}

// ---------- harita ----------
const harita = $("harita"), hg = harita.getContext("2d");
const DUNYA = { xmin: -60, xmax: 560, ymin: -45, ymax: 575 };
let olcek = 1, ox = 0, oy = 0;
const ekrana = (x, y) => [ox + (x - DUNYA.xmin) * olcek, oy + (DUNYA.ymax - y) * olcek];
const dunyaya = (px, py) => [(px - ox) / olcek + DUNYA.xmin, DUNYA.ymax - (py - oy) / olcek];

function haritaCiz(h) {
  const r = tuvalBoyutla(harita), g = hg;
  // sağda açıklama kutusuna yer bırak (geniş ekranda)
  const sag = r.width > 760 ? 340 : 0;
  olcek = Math.min((r.width - sag) / (DUNYA.xmax - DUNYA.xmin), r.height / (DUNYA.ymax - DUNYA.ymin));
  ox = Math.min((r.width - (DUNYA.xmax - DUNYA.xmin) * olcek) / 2, 24);
  oy = (r.height - (DUNYA.ymax - DUNYA.ymin) * olcek) / 2;
  g.clearRect(0, 0, r.width, r.height);

  const [x0, y0] = ekrana(0, 500), [x1, y1] = ekrana(500, 0);
  g.fillStyle = "rgba(0,0,0,0.027)"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.lineWidth = 1;
  for (let v = 0; v <= 500; v += 50) {
    g.strokeStyle = v % 250 === 0 ? RENK.cizgi2 : "rgba(0,0,0,0.072)";
    g.beginPath(); g.moveTo(...ekrana(v, 0)); g.lineTo(...ekrana(v, 500)); g.stroke();
    g.beginPath(); g.moveTo(...ekrana(0, v)); g.lineTo(...ekrana(500, v)); g.stroke();
  }
  g.font = `400 13.5px ${MONO}`; g.fillStyle = RENK.soluk; g.textAlign = "center";
  for (let v = 0; v <= 500; v += 250) {
    g.fillText(v, ...ekrana(v, -22));
    g.textAlign = "right"; g.fillText(v, ekrana(-10, v)[0], ekrana(0, v)[1] + 4); g.textAlign = "center";
  }

  const zRef = h.c ? h.c.x.z : durum.ucak.z;
  const [ux, uy] = ekrana(durum.ucak.x, durum.ucak.y);

  // ölçülen mesafe çemberleri (tahmin yüksekliğinde yatay kesit)
  for (const o of h.olcumler) {
    if (o.tur !== "beacon") continue;
    const rho = yatayYaricap(o, zRef);
    if (!Number.isFinite(rho)) continue;
    const st = beaconDurumu(h, o.id), secili = o.id === durum.secili;
    g.strokeStyle = st.renk; g.globalAlpha = secili ? 0.75 : 0.22; g.lineWidth = secili ? 1.6 : 1;
    g.setLineDash(st.ad === "atıldı" ? [6, 5] : []);
    g.beginPath(); g.arc(...ekrana(o.b.x, o.b.y), rho * olcek, 0, 2 * Math.PI); g.stroke();
  }
  g.globalAlpha = 1; g.setLineDash([]);

  // beacon -> uçak çizgileri
  for (const o of h.olcumler) {
    if (o.tur !== "beacon") continue;
    const st = beaconDurumu(h, o.id), [bx, by] = ekrana(o.b.x, o.b.y);
    const grad = g.createLinearGradient(bx, by, ux, uy);
    grad.addColorStop(0, st.renk); grad.addColorStop(1, "rgba(0,0,0,0.09)");
    g.strokeStyle = grad; g.lineWidth = o.id === durum.secili ? 2 : 1.2;
    g.setLineDash(st.ad === "atıldı" ? [6, 5] : []);
    g.beginPath(); g.moveTo(bx, by); g.lineTo(ux, uy); g.stroke();
  }
  g.setLineDash([]);

  // beacon'lar
  for (const b of BEACONLAR) {
    const [bx, by] = ekrana(b.x, b.y), st = beaconDurumu(h, b.id), secili = b.id === durum.secili;
    if (secili) { g.strokeStyle = RENK.accent; g.lineWidth = 2; g.beginPath(); g.arc(bx, by, 14, 0, 2 * Math.PI); g.stroke(); }
    g.fillStyle = st.renk; g.globalAlpha = st.ad === "kayıp" ? 0.45 : 1;
    g.beginPath(); g.arc(bx, by, 8, 0, 2 * Math.PI); g.fill();
    g.globalAlpha = 1;
    g.font = `600 14.5px ${YAZI}`; g.fillStyle = secili ? RENK.accent : RENK.metin;
    g.textAlign = b.x > 400 ? "right" : "left";
    g.fillText(b.id + (st.ad === "kayıp" ? " · kayıp" : st.ad === "atıldı" ? " · atıldı" : ""), bx + (b.x > 400 ? -14 : 14), by - 10);
  }

  // GPS
  const [gx, gy] = ekrana(h.gps.x, h.gps.y);
  g.fillStyle = RENK.mor; g.beginPath(); g.moveTo(gx, gy - 7); g.lineTo(gx + 7, gy); g.lineTo(gx, gy + 7); g.lineTo(gx - 7, gy); g.closePath(); g.fill();

  // tahmin
  if (h.c) {
    const [tx, ty] = ekrana(h.c.x.x, h.c.x.y);
    g.fillStyle = RENK.accent; g.shadowColor = RENK.accent; g.shadowBlur = 14;
    g.beginPath(); g.arc(tx, ty, 6, 0, 2 * Math.PI); g.fill(); g.shadowBlur = 0;
    const uzak = Math.hypot(h.c.x.x - durum.ucak.x, h.c.x.y - durum.ucak.y);
    if (uzak > 15) {
      g.strokeStyle = RENK.accent; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(ux, uy); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
      hap(g, `tahmin ${f(uzak, 0)} m uzakta`, tx, ty + 18, { renk: RENK.accent });
    }
  }
  // gerçek konum
  g.strokeStyle = RENK.metin; g.lineWidth = 2.5; g.beginPath(); g.arc(ux, uy, 9, 0, 2 * Math.PI); g.stroke();
  hap(g, `(${f(durum.ucak.x, 0)}, ${f(durum.ucak.y, 0)}, ${f(durum.ucak.z, 0)})`, ux, uy - 22);
}

// sürükleme ve seçim
let surukle = false;
harita.addEventListener("pointerdown", e => {
  const r = harita.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  for (const b of BEACONLAR) {
    const [bx, by] = ekrana(b.x, b.y);
    if (Math.hypot(px - bx, py - by) < 14) { secimYap(b.id); return; }
  }
  const [ux, uy] = ekrana(durum.ucak.x, durum.ucak.y);
  if (Math.hypot(px - ux, py - uy) < 22) { surukle = true; harita.classList.add("tutuldu"); harita.setPointerCapture(e.pointerId); }
});
harita.addEventListener("pointermove", e => {
  if (!surukle) return;
  const r = harita.getBoundingClientRect();
  const [x, y] = dunyaya(e.clientX - r.left, e.clientY - r.top);
  durum.ucak.x = Math.round(Math.min(500, Math.max(0, x)));
  durum.ucak.y = Math.round(Math.min(500, Math.max(0, y)));
  ornekSeciminiKaldir(); ciz();
});
harita.addEventListener("pointerup", () => { surukle = false; harita.classList.remove("tutuldu"); });

// ---------- yakın görünüm ----------
const yakin = $("yakin"), yg = yakin.getContext("2d");
function yakinCiz(h) {
  const r = tuvalBoyutla(yakin), g = yg;
  g.clearRect(0, 0, r.width, r.height);
  const mx = durum.ucak.x, my = durum.ucak.y;
  // görünüm yarı genişliği (m): tahmin, elips ve GPS sığsın; 1–60 m arası
  let W = 1;
  if (h.c) W = Math.max(W, 1.3 * Math.hypot(h.c.x.x - mx, h.c.x.y - my), 4.5 * hacc(h.c));
  const gpsUzak = Math.hypot(h.gps.x - mx, h.gps.y - my);
  if (gpsUzak < 60) W = Math.max(W, 1.25 * gpsUzak);
  W = Math.min(60, W);
  const merkezX = r.width / 2, merkezY = r.height / 2 + 6;
  const s = Math.min(r.width, r.height - 40) / (2 * W);
  const ek = (x, y) => [merkezX + (x - mx) * s, merkezY - (y - my) * s];

  // ızgara (1-2-5 adım)
  const adimlar = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20];
  const adim = adimlar.find(a => a * s >= 28) || 20;
  g.strokeStyle = "rgba(0,0,0,0.072)"; g.lineWidth = 1;
  for (let k = -Math.ceil(r.width / s / adim); k <= Math.ceil(r.width / s / adim); k++) {
    const px = merkezX + k * adim * s, py = merkezY + k * adim * s;
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, r.height); g.stroke();
    g.beginPath(); g.moveTo(0, py); g.lineTo(r.width, py); g.stroke();
  }
  // ölçek çubuğu
  g.strokeStyle = RENK.muted; g.lineWidth = 2;
  const sx = r.width - 22 - adim * s, sy = r.height - 16;
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + adim * s, sy); g.stroke();
  g.font = `400 13.5px ${MONO}`; g.fillStyle = RENK.muted; g.textAlign = "center";
  g.fillText(`${f(adim, adim < 1 ? 2 : 0)} m`, sx + adim * s / 2, sy - 6);
  $("yakinBaslik").textContent = `Yakın görünüm · ±${f(W, W < 10 ? 1 : 0)} m`;

  const zRef = h.c ? h.c.x.z : durum.ucak.z;
  for (const o of h.olcumler) {
    if (o.tur !== "beacon") continue;
    const rho = yatayYaricap(o, zRef);
    if (!Number.isFinite(rho)) continue;
    const st = beaconDurumu(h, o.id), [cx, cy] = ek(o.b.x, o.b.y);
    g.strokeStyle = st.renk; g.lineWidth = o.id === durum.secili ? 2.2 : 1.4; g.globalAlpha = 0.85;
    g.setLineDash(st.ad === "atıldı" ? [7, 5] : []);
    g.beginPath(); g.arc(cx, cy, rho * s, 0, 2 * Math.PI); g.stroke();
    // Etiket: çember burada neredeyse düz bir çizgi; çizgi boyunca görünümün kenarına yakın bir noktaya yaz
    const ux = mx - o.b.x, uy = my - o.b.y, un = Math.hypot(ux, uy) || 1;
    const tx = -uy / un, ty = ux / un;                         // teğet (dünya)
    const yon = BEACONLAR.findIndex(k => k.id === o.id) % 2 ? 1 : -1;
    const L = Math.min(r.width, r.height) * 0.4;
    // çemberin görünümdeki en yakın noktası: merkezden radyal yönde (rho - uzaklık) kadar
    const kay = (rho - un) * s;
    const ex = merkezX + (ux / un) * kay + yon * tx * L, ey = merkezY - (uy / un) * kay - yon * ty * L;
    g.globalAlpha = 1; g.setLineDash([]);
    if (ex > 10 && ex < r.width - 10 && ey > 30 && ey < r.height - 10) hap(g, o.id, ex, ey, { renk: st.renk, font: `600 13.5px ${YAZI}` });
  }
  g.globalAlpha = 1; g.setLineDash([]);

  // GPS
  if (gpsUzak < 60 && Math.abs(h.gps.x - mx) < W * 1.6) {
    const [gx, gy] = ek(h.gps.x, h.gps.y);
    g.fillStyle = RENK.mor; g.beginPath(); g.moveTo(gx, gy - 7); g.lineTo(gx + 7, gy); g.lineTo(gx, gy + 7); g.lineTo(gx - 7, gy); g.closePath(); g.fill();
  } else {
    hap(g, `GPS → ${f(gpsUzak, 0)} m`, r.width - 70, merkezY, { renk: RENK.mor });
  }

  // tahmin + %99,7 elipsi (2B kovaryans, k² = 11,83)
  if (h.c) {
    const P = h.c.P, a = P[0][0], b = P[0][1], d = P[1][1];
    const iz = (a + d) / 2, fark = Math.sqrt(Math.max(((a - d) / 2) ** 2 + b * b, 0));
    const l1 = iz + fark, l2 = Math.max(iz - fark, 0), aci = Math.atan2(l1 - a, b || 1e-12);
    const k = Math.sqrt(KI_KARE[2]);
    const [tx, ty] = ek(h.c.x.x, h.c.x.y);
    g.save(); g.translate(tx, ty); g.rotate(-(Math.abs(b) < 1e-15 ? (a >= d ? 0 : Math.PI / 2) : aci));
    g.fillStyle = "rgba(23,87,172,0.12)"; g.strokeStyle = RENK.accent; g.lineWidth = 1.3;
    g.beginPath(); g.ellipse(0, 0, Math.max(k * Math.sqrt(l1) * s, 1), Math.max(k * Math.sqrt(l2) * s, 1), 0, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.restore();
    g.fillStyle = RENK.accent; g.beginPath(); g.arc(tx, ty, 4.5, 0, 2 * Math.PI); g.fill();
    const hataM = Math.hypot(h.c.x.x - mx, h.c.x.y - my);
    hap(g, `yatay hata ${f(hataM, hataM < 1 ? 3 : 2)} m`, merkezX, 44, { renk: RENK.accent });
  } else {
    hap(g, "çözüm yok", merkezX, 44, { renk: RENK.kirmizi });
  }
  // gerçek
  const [gx, gy] = ek(mx, my);
  g.strokeStyle = RENK.metin; g.lineWidth = 2; g.beginPath(); g.arc(gx, gy, 7, 0, 2 * Math.PI); g.stroke();
}

// ---------- artık grafiği ----------
const artikT = $("artik"), ag = artikT.getContext("2d");
function artikCiz(h) {
  const r = tuvalBoyutla(artikT), g = ag;
  g.clearRect(0, 0, r.width, r.height);
  const ogeler = h.olcumler.filter(o => h.artik[o.id]);
  const ust = 62, alt = r.height - 40, orta = (ust + alt) / 2, SINIR = 10;
  const y = v => orta - Math.max(-SINIR, Math.min(SINIR, v)) / SINIR * (alt - ust) / 2;
  // ±3σ bandı
  g.fillStyle = "rgba(10,138,35,0.06)"; g.fillRect(16, y(3), r.width - 32, y(-3) - y(3));
  g.strokeStyle = "rgba(10,138,35,0.35)"; g.setLineDash([4, 4]); g.lineWidth = 1;
  for (const v of [3, -3]) { g.beginPath(); g.moveTo(16, y(v)); g.lineTo(r.width - 16, y(v)); g.stroke(); }
  g.setLineDash([]); g.strokeStyle = RENK.cizgi2; g.beginPath(); g.moveTo(16, orta); g.lineTo(r.width - 16, orta); g.stroke();
  g.font = `400 13.5px ${MONO}`; g.fillStyle = RENK.soluk; g.textAlign = "left";
  g.fillText("+3σ", 20, y(3) - 4); g.fillText("−3σ", 20, y(-3) + 12);

  if (!ogeler.length) { hap(g, "çözüm yok → artık yok", r.width / 2, orta); return; }
  const bosluk = (r.width - 80) / ogeler.length, gen = Math.min(46, bosluk * 0.55);
  ogeler.forEach((o, i) => {
    const a = h.artik[o.id], x = 60 + bosluk * (i + 0.5);
    const st = o.tur === "baro" ? { ad: "kullanıldı", renk: RENK.muted } : beaconDurumu(h, o.id);
    const disari = Math.abs(a.vNorm) > 3;
    g.fillStyle = st.ad === "atıldı" ? "rgba(214,47,48,0.35)" : disari ? RENK.kirmizi : st.renk;
    g.globalAlpha = st.ad === "atıldı" ? 1 : 0.85;
    const y0 = orta, y1 = y(a.vNorm);
    g.fillRect(x - gen / 2, Math.min(y0, y1), gen, Math.max(Math.abs(y1 - y0), 1.5));
    if (st.ad === "atıldı") { g.strokeStyle = RENK.kirmizi; g.setLineDash([3, 3]); g.strokeRect(x - gen / 2, Math.min(y0, y1), gen, Math.abs(y1 - y0)); g.setLineDash([]); }
    g.globalAlpha = 1;
    if (Math.abs(a.vNorm) > SINIR) { g.fillStyle = RENK.kirmizi; g.textAlign = "center"; g.fillText(a.vNorm > 0 ? "▲" : "▼", x, a.vNorm > 0 ? ust - 4 : alt + 12); }
    g.font = `600 13.5px ${YAZI}`; g.fillStyle = o.id === durum.secili ? RENK.accent : RENK.metin; g.textAlign = "center";
    g.fillText(o.id + (st.ad === "atıldı" ? " ✘" : ""), x, r.height - 20);
    g.font = `400 13.5px ${MONO}`; g.fillStyle = disari ? RENK.kirmizi : RENK.muted;
    g.fillText(isaretli(a.vNorm, 1) + "σ", x, r.height - 7);
  });
  const c = h.c;
  if (c && c.dof >= 1) hap(g, `T = ${f(c.T, 1)} · eşik ${f(KI_KARE[Math.min(c.dof, 7)], 2)}`, r.width - 95, 40, { renk: c.T <= KI_KARE[Math.min(c.dof, 7)] ? RENK.yesil : RENK.kirmizi });
}

// ---------- panel ----------
function tabloCiz(h) {
  $("tablo").innerHTML = "";
  for (const b of durum.beaconlar) {
    const o = h.olcumler.find(k => k.id === b.id), st = beaconDurumu(h, b.id), a = h.artik[b.id];
    const tr = document.createElement("tr");
    if (b.id === durum.secili) tr.className = "secili";
    const gercek = mesafe3B(durum.ucak, BEACONLAR.find(k => k.id === b.id));
    const artikMetin = a ? `<span class="${Math.abs(a.vNorm) > 3 ? "kotu" : ""}">${isaretli(a.vNorm, 1)}σ</span>` : "—";
    tr.innerHTML = `<td>${b.id}</td><td>${b.tur}</td><td>${o ? f(o.d, 2) : "—"}</td><td>${f(gercek, 2)}</td>` +
      `<td>${artikMetin}</td><td><span class="etiket ${st.sinif}">${st.ad}</span></td>`;
    tr.addEventListener("click", () => secimYap(b.id));
    $("tablo").appendChild(tr);
  }
}

function testCiz(h) {
  const s = h.sonuc, c = h.c;
  const nB = h.olcumler.filter(o => o.tur === "beacon").length, baro = durum.ayar.baro;
  const m = h.olcumler.length, dof = m - 3;
  let html = `<div class="satir"><span>Ölçüm sayısı</span><span>${nB} beacon${baro ? " + baro" : ""} = ${m}</span></div>` +
    `<div class="satir"><span>Bilinmeyen (x, y, z)</span><span>3</span></div>` +
    `<div class="satir"><span>Fazla ölçüm (serbestlik)</span><span class="${dof >= 2 ? "iyi" : dof === 1 ? "uyari" : "kotu"}">${dof}</span></div>`;
  const ilk = s.ilkCozum || c;
  if (ilk && ilk.dof >= 1) {
    const e = KI_KARE[Math.min(ilk.dof, 7)];
    html += `<div class="satir"><span>T = Σ (artık / σ)²</span><span class="${ilk.T <= e ? "iyi" : "kotu"}">${f(ilk.T, 1)}</span></div>` +
      `<div class="satir"><span>Eşik (%99,7, serbestlik ${ilk.dof})</span><span>${f(e, 2)}</span></div>`;
  }
  const M = {
    "cozum-yok": ["kotu", "Çözüm yok: en az 3 ölçüm gerekir (barometreyle 2 beacon). Tek başına konum çıkmaz; sıkı bağlı EKF ise bu mesafeleri yine kullanabilir."],
    "test-yok": ["uyari", "Fazla ölçüm yok: denklemler çözülür ama doğruluğu kontrol edilemez. İki çember iki noktada kesişir; hangisi olduğu belli değil → fix yok."],
    "tutarli": ["iyi", "Tutarlı ✔ Ölçümler tek bir noktada buluşuyor; konum kullanılabilir."],
    "tespit": ["kotu", "Tutarsız ✘ Hata var, ama yalnızca 1 fazla ölçüm olduğu için hangi beacon olduğu bulunamaz (birini çıkarınca kalan grup kontrol edilemiyor). Güvenli seçim: fix yok."],
    "dislandi": ["uyari", `Tutarsız → her beacon sırayla çıkarıldı. Yalnızca <b>${s.atilan}</b> dışarıdayken kalan grup tutarlı: <b>${s.atilan} atıldı</b>, konum kalanlarla hesaplandı.`],
    "coklu": ["kotu", "Tutarsız ✘ Hiçbir beacon tek başına çıkarılınca tutarlılık sağlanmıyor: birden fazla hata var (ör. kalibre edilmemiş anten gecikmeleri). Fix yok."],
  };
  const [sinif, metin] = M[s.durum];
  html += `<div class="sonuc ${sinif}">${metin}</div>`;
  if (s.denemeler) {
    html += `<table style="margin-top:8px"><thead><tr><th>Çıkarılan</th><th>Kalan</th><th>T</th><th>Eşik</th><th>Tutarlı?</th></tr></thead><tbody>` +
      s.denemeler.map(d => `<tr><td>${d.id}</td><td>${d.kalan.map(k => k.id).join(", ")}</td><td>${d.cozum ? f(d.cozum.T, 1) : "—"}</td>` +
        `<td>${Number.isFinite(d.esik) ? f(d.esik, 2) : "—"}</td><td class="${d.tutarli ? "iyi" : "kotu"}">${d.tutarli ? "evet ✔" : "hayır ✘"}</td></tr>`).join("") +
      `</tbody></table>`;
  }
  if (s.ilkCozum) {
    const e = Math.hypot(s.ilkCozum.x.x - durum.ucak.x, s.ilkCozum.x.y - durum.ucak.y);
    html += `<div class="not">Ayıklamadan önceki çözümün yatay hatası: <code>${f(e, 2)} m</code></div>`;
  }
  if (!durum.ayar.agirlikli && dof >= 1) html += `<div class="not">Ağırlık eşitken çözüm en iyi çözüm değildir; T ki-kare dağılımına tam uymaz, test yaklaşıktır.</div>`;
  $("test").innerHTML = html;
}

function ciktiCiz(h) {
  const c = h.c, ft = h.fix;
  const nKul = (h.sonuc.kullanilan || []).filter(o => o.tur === "beacon").length;
  const ftAd = { 1: "1 · konum yok", 2: "2 · 2B", 3: "3 · 3B" }[ft];
  let html = `<div class="satir"><span>fix_type</span><span class="${ft === 3 ? "iyi" : ft === 2 ? "uyari" : "kotu"}">${ftAd}</span></div>` +
    `<div class="satir"><span>satellites_visible</span><span>${c ? nKul : 0}</span></div>`;
  if (c && ft > 1) {
    const llh = enudenLlh(c.x);
    html += `<div class="satir"><span>lat · lon (× 10⁷)</span><span>${Math.round(llh.enlem * 1e7)} · ${Math.round(llh.boylam * 1e7)}</span></div>` +
      `<div class="satir"><span>alt (m)</span><span>${f(llh.h, 2)}</span></div>` +
      `<div class="satir"><span>horiz_accuracy · vert_accuracy (m)</span><span>${f(hacc(c) * h.carpan, 3)} · ${f(vacc(c) * h.carpan, 3)}</span></div>` +
      `<div class="satir"><span>hdop · vdop</span><span>${f(h.geo.hdop, 2)} · ${f(h.geo.vdop, 2)}</span></div>` +
      `<div class="satir"><span>yaw</span><span>0 (bilinmiyor)</span></div>`;
    const gercekHata = Math.hypot(c.x.x - durum.ucak.x, c.x.y - durum.ucak.y);
    html += `<div class="satir"><span>Gerçek yatay hata (yalnızca simülasyonda)</span><span>${f(gercekHata, 3)} m</span></div>`;
  } else {
    html += `<div class="not">Konum yoksa susma: <code>fix_type = 1</code> gönderilir, yoksa kart 4 s boyunca son konumu geçerli sanır.</div>`;
  }
  if (c && ft === 3 && h.carpan > 1) html += `<div class="sonuc uyari">3 beacon: fazla ölçüm az. fix_type 3 gönderilir (EKF3 daha düşüğünü kullanmaz), güvenin düşük olduğu horiz_accuracy 2 katı bildirilerek söylenir.</div>`;
  html += `<div class="not">Orijin B4 köşesi: 41,0082° K, 28,9784° D, 85 m (aircraft/konum ile aynı; geoid farkı N = 0 alındı). horiz_accuracy kovaryanstan: √(Pxx + Pyy), 3 beacon'da × 2.</div>`;
  $("cikti").innerHTML = html;
}

function gpsCiz(h) {
  const c = h.c;
  if (!c || h.fix === 1) { $("gps").innerHTML = `<div class="sonuc uyari">Güvenilir beacon çözümü yok (fix_type 1): karşılaştırma yapılmaz, yoksa yanlış alarm çıkar.</div>`; return; }
  const fark = Math.hypot(h.gps.x - c.x.x, h.gps.y - c.x.y);
  const esik = 3 * Math.sqrt((hacc(c) * h.carpan) ** 2 + SIGMA_GPS ** 2);
  const alarm = fark > esik;
  $("gps").innerHTML =
    `<div class="satir"><span>|GPS − beacon çözümü|</span><span class="${alarm ? "kotu" : "iyi"}">${f(fark, 2)} m</span></div>` +
    `<div class="satir"><span>Eşik 3·√(hacc² + σ_GPS²)</span><span>${f(esik, 2)} m</span></div>` +
    `<div class="sonuc ${alarm ? "kotu" : "iyi"}">${alarm ? "Alarm ✘ GPS, beacon çözümüyle uyuşmuyor: spoofing şüphesi." : "Uyumlu ✔ GPS ile beacon çözümü aynı yeri gösteriyor."}</div>`;
}

// ---------- ana çizim ----------
function ciz() {
  const h = hesapla();
  kontrolleriDoldur();
  haritaCiz(h); yakinCiz(h); artikCiz(h);
  tabloCiz(h); testCiz(h); ciktiCiz(h); gpsCiz(h);
}

window.addEventListener("resize", ciz);
gurultuCek();
ciz();
if (document.fonts) document.fonts.ready.then(ciz);
