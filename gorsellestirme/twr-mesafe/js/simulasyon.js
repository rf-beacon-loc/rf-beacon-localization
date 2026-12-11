// Arayüz: harita, zaman çizelgesi, panel.

const durum = {
  ucak: { x: 300, y: 120, z: 62 },
  ayar: { tCevapUs: 1000, ppmBeacon: 0, ppmUcak: 0, antenNs: 0, gurultuNs: 0, sayac: "ideal" },
  secili: "B3",
  gurultu: {},          // beacon id -> standart normal sayı (σ ile çarpılır)
};

const ORNEKLER = [
  { ad: "1 · Teorik mesafe", secili: "B3", ayar: {},
    metin: "<b>Örnek 1 · Konumdan teorik mesafe.</b> Hava aracı (300, 120, 62), B3 (250, 250, 2). r = √23 000 = 151,6575 m, ToF = r / c = 505,875 ns." },
  { ad: "2 · Süreden mesafe", secili: "B1", ayar: {},
    metin: "<b>Örnek 2 · Ölçümden mesafe.</b> T_tur − T_cevap = 3,2546 µs → ÷2 → × c = 487,85 m. Alttaki akışta T_tur'u gör." },
  { ad: "3a · esp_timer", secili: "B1", ayar: { sayac: "esp" },
    metin: "<b>Örnek 3a · 1 µs sayaç.</b> Bir adım = 1000 ns ÷ 2 × 0,2998 ≈ 150 m. Hava aracını sürükle: ölçülen mesafe 150 m'lik basamaklarla zıplar." },
  { ad: "3b · DW3000", secili: "B1", ayar: { sayac: "dw3000" },
    metin: "<b>Örnek 3b · 15,65 ps sayaç.</b> Bir adım = 0,01565 ns ÷ 2 × 0,2998 ≈ 2,3 mm. Donanım zaman damgası bu yüzden şart." },
  { ad: "4 · Anten gecikmesi", secili: "B3", ayar: { antenNs: 10 },
    metin: "<b>Örnek 4 · Anten gecikmesi 10 ns.</b> Ölçülen mesafe hep ≈ 1,5 m UZUN. Gürültü ekleyip 'Yeni ölçüm'e bas: gürültü değişir, bu 1,5 m değişmez (sistematik hata)." },
  { ad: "5 · Yükseklik", secili: "B5", ayar: {},
    metin: "<b>Örnek 5 · Yüksekliği unutmak.</b> B5: 2B = 233,24 m, 3B = 240,83 m (fark 7,6 m). z'yi 202 m yap: fark ≈ 74 m. B3'e bak: yakın beacon'da fark daha büyük." },
  { ad: "Ek · Saat kayması", secili: "B5", ayar: { ppmBeacon: 20 },
    metin: "<b>Ek · Beacon saati +20 ppm.</b> T_cevap = 1 ms iken beacon 20 ns erken cevap verir → mesafe ≈ 3 m KISA. T_cevap'ı küçült: hata da küçülür." },
];

const RENK = {
  metin: "#191919", muted: "#555a63", soluk: "#6b7079", cizgi: "#e2e4e8", cizgi2: "#c9ccd2",
  accent: "#1757ac", mavi: "#257de0", yesil: "#0a8a23", kirmizi: "#d62f30", mor: "#6a4ce2",
};
const YAZI = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const MONO = 'Consolas, "Cascadia Mono", monospace';

// ---------- yardımcılar ----------
const $ = id => document.getElementById(id);
function f(x, n = 2) {
  if (Math.abs(x) < 0.5 * 10 ** -n) x = 0;   // "−0,000" yazmasın
  const [tam, kesir] = Math.abs(x).toFixed(n).split(".");
  const gruplu = tam.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (x < 0 ? "−" : "") + gruplu + (kesir ? "," + kesir : "");
}
const kare = v => (v < 0 ? `(${f(v, 0)})` : f(v, 0)) + "²";
const isaretli = (x, n = 2) => (x > 0 ? "+" : "") + f(x, n);

function ayarSn() {
  const a = durum.ayar;
  return {
    tCevap: a.tCevapUs * 1e-6, ppmBeacon: a.ppmBeacon, ppmUcak: a.ppmUcak,
    adim: SAYACLAR[a.sayac].adim, antenGecikmesi: a.antenNs * 1e-9,
  };
}
const gurultuSn = id => (durum.gurultu[id] || 0) * durum.ayar.gurultuNs * 1e-9;
function gurultuCek() { for (const b of BEACONLAR) durum.gurultu[b.id] = normal(); }

// ---------- kaydırıcı + sayı kutusu çiftleri ----------
const BAGLAR = [
  ["ux", () => durum.ucak.x, v => durum.ucak.x = v],
  ["uy", () => durum.ucak.y, v => durum.ucak.y = v],
  ["uz", () => durum.ucak.z, v => durum.ucak.z = v],
  ["tc", () => durum.ayar.tCevapUs, v => durum.ayar.tCevapUs = v],
  ["pb", () => durum.ayar.ppmBeacon, v => durum.ayar.ppmBeacon = v],
  ["pu", () => durum.ayar.ppmUcak, v => durum.ayar.ppmUcak = v],
  ["ag", () => durum.ayar.antenNs, v => durum.ayar.antenNs = v],
  ["gs", () => durum.ayar.gurultuNs, v => durum.ayar.gurultuNs = v],
];
function kontrolleriDoldur() {
  for (const [id, al] of BAGLAR) { $(id).value = al(); $(id + "S").value = al(); }
  $("sayac").value = durum.ayar.sayac;
}
for (const [id, , yaz] of BAGLAR) {
  for (const el of [$(id), $(id + "S")]) {
    el.addEventListener("input", () => {
      const v = parseFloat(el.value);
      if (Number.isNaN(v)) return;
      yaz(v); kontrolleriDoldur(); ciz();
    });
  }
}
for (const [k, s] of Object.entries(SAYACLAR)) $("sayac").add(new Option(s.ad, k));
$("sayac").addEventListener("change", () => { durum.ayar.sayac = $("sayac").value; ciz(); });
$("yeniOlcum").addEventListener("click", () => { gurultuCek(); ciz(); });

// ---------- örnek düğmeleri ----------
const VARSAYILAN_AYAR = { ...durum.ayar };
ORNEKLER.forEach((o, i) => {
  const d = document.createElement("button");
  d.className = "dugme";
  d.textContent = o.ad;
  d.addEventListener("click", () => {
    durum.ucak = { x: 300, y: 120, z: 62 };
    durum.ayar = { ...VARSAYILAN_AYAR, ...o.ayar };
    durum.secili = o.secili;
    $("aciklama").innerHTML = o.metin;
    document.querySelectorAll("#ornekler .dugme").forEach((b, j) => b.classList.toggle("on", i === j));
    kontrolleriDoldur(); ciz();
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
function hap(g, metin, x, y, { renk = RENK.metin, zemin = "rgba(255,255,255,.95)", kenar = RENK.cizgi2, font = `500 14px ${MONO}` } = {}) {
  g.font = font;
  const w = g.measureText(metin).width + 14, h = 20;
  g.fillStyle = zemin; g.strokeStyle = kenar; g.lineWidth = 1;
  g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 10); g.fill(); g.stroke();
  g.fillStyle = renk; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(metin, x, y + 0.5);
  g.textBaseline = "alphabetic";
}

// ---------- harita ----------
const harita = $("harita"), hg = harita.getContext("2d");
const DUNYA = { xmin: -60, xmax: 560, ymin: -45, ymax: 575 };
let olcek = 1, ox = 0, oy = 0;
const ekrana = (x, y) => [ox + (x - DUNYA.xmin) * olcek, oy + (DUNYA.ymax - y) * olcek];
const dunyaya = (px, py) => [(px - ox) / olcek + DUNYA.xmin, DUNYA.ymax - (py - oy) / olcek];

function haritaCiz(sonuclar) {
  const r = tuvalBoyutla(harita), g = hg;
  olcek = Math.min(r.width / (DUNYA.xmax - DUNYA.xmin), r.height / (DUNYA.ymax - DUNYA.ymin));
  // geniş ekranda sahayı sola yasla: sağda açıklama kutusuna yer kalsın
  ox = Math.min((r.width - (DUNYA.xmax - DUNYA.xmin) * olcek) / 2, 24);
  oy = (r.height - (DUNYA.ymax - DUNYA.ymin) * olcek) / 2;
  g.clearRect(0, 0, r.width, r.height);

  // saha zemini ve ızgara
  const [x0, y0] = ekrana(0, 500), [x1, y1] = ekrana(500, 0);
  g.fillStyle = "rgba(0,0,0,0.027)"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.lineWidth = 1;
  for (let v = 0; v <= 500; v += 50) {
    g.strokeStyle = v % 250 === 0 ? RENK.cizgi2 : "rgba(0,0,0,0.072)";
    g.beginPath(); g.moveTo(...ekrana(v, 0)); g.lineTo(...ekrana(v, 500)); g.stroke();
    g.beginPath(); g.moveTo(...ekrana(0, v)); g.lineTo(...ekrana(500, v)); g.stroke();
  }
  g.font = `400 13.5px ${MONO}`; g.fillStyle = RENK.soluk;
  for (let v = 0; v <= 500; v += 100) {
    g.textAlign = "center"; g.fillText(v, ekrana(v, 0)[0], ekrana(v, 0)[1] + 16);
    g.textAlign = "right"; g.fillText(v, ekrana(0, v)[0] - 8, ekrana(0, v)[1] + 4);
  }
  g.font = `500 13.5px ${YAZI}`; g.textAlign = "center";
  g.fillText("x · doğu (m) →", ekrana(250, 0)[0], ekrana(250, 0)[1] + 32);

  const sec = BEACONLAR.find(b => b.id === durum.secili), ss = sonuclar[sec.id];
  const [ux, uy] = ekrana(durum.ucak.x, durum.ucak.y);

  // seçili beacon: ölçülen mesafenin yere izdüşümü (yatay menzil çemberi)
  const dz = durum.ucak.z - sec.z, yatay = Math.sqrt(Math.max(0, ss.olculenMesafe ** 2 - dz * dz));
  const [sx, sy] = ekrana(sec.x, sec.y);
  g.save(); g.beginPath(); g.rect(x0 - 40 * olcek, y0 - 40 * olcek, (x1 - x0) + 80 * olcek, (y1 - y0) + 80 * olcek); g.clip();
  g.setLineDash([4, 6]); g.strokeStyle = "rgba(23,87,172,0.35)"; g.lineWidth = 1.2;
  g.beginPath(); g.arc(sx, sy, yatay * olcek, 0, 2 * Math.PI); g.stroke(); g.restore();
  g.setLineDash([]);

  // mesafe çizgileri
  for (const b of BEACONLAR) {
    if (b.id === sec.id) continue;
    const [bx, by] = ekrana(b.x, b.y);
    g.setLineDash([3, 5]); g.strokeStyle = "rgba(37,125,224,0.35)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(ux, uy); g.lineTo(bx, by); g.stroke();
  }
  g.setLineDash([]);
  g.save(); g.shadowColor = "rgba(10,138,35,0.55)"; g.shadowBlur = 12;
  g.strokeStyle = RENK.yesil; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(ux, uy); g.lineTo(sx, sy); g.stroke(); g.restore();

  for (const b of BEACONLAR) {
    const [bx, by] = ekrana(b.x, b.y), s = sonuclar[b.id], secili = b.id === sec.id;
    hap(g, f(s.olculenMesafe, 2) + " m", (ux + bx) / 2, (uy + by) / 2,
        secili ? { renk: "#ffffff", zemin: RENK.yesil, kenar: RENK.yesil, font: `600 14.5px ${MONO}` } : { renk: "#555a63" });
  }

  // beacon'lar
  for (const b of BEACONLAR) {
    const [bx, by] = ekrana(b.x, b.y), secili = b.id === sec.id, renk = secili ? RENK.accent : RENK.mavi;
    g.save(); g.shadowColor = renk; g.shadowBlur = secili ? 18 : 10;
    g.fillStyle = renk; g.beginPath(); g.roundRect(bx - 8, by - 8, 16, 16, 4); g.fill(); g.restore();
    g.fillStyle = "#ffffff"; g.font = `700 13.5px ${YAZI}`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(b.id.slice(1), bx, by + 0.5); g.textBaseline = "alphabetic";
    const sagda = b.x > 400, ustte = b.y > 400;
    g.textAlign = sagda ? "right" : "left";
    g.font = `600 14.5px ${YAZI}`; g.fillStyle = secili ? RENK.accent : RENK.metin;
    const lx = bx + (sagda ? -14 : 14), ly = by + (ustte ? 22 : -12);
    g.fillText(b.id, lx, ly);
    g.font = `400 13.5px ${MONO}`; g.fillStyle = RENK.muted;
    g.fillText(`(${b.x}, ${b.y}, ${b.z})`, lx + (sagda ? -24 : 24), ly);
  }

  // hava aracı
  g.save(); g.shadowColor = "rgba(23,87,172,0.8)"; g.shadowBlur = 16;
  g.fillStyle = RENK.metin; g.beginPath(); g.arc(ux, uy, 7, 0, 2 * Math.PI); g.fill(); g.restore();
  g.strokeStyle = RENK.accent; g.lineWidth = 3; g.beginPath(); g.arc(ux, uy, 9.5, 0, 2 * Math.PI); g.stroke();
  hap(g, `✈  (${f(durum.ucak.x, 0)}, ${f(durum.ucak.y, 0)}, ${f(durum.ucak.z, 0)})`, ux, uy + 28,
      { renk: RENK.metin, font: `500 14px ${MONO}` });
}

let surukleniyor = false;
function fareKonumu(e) { const r = harita.getBoundingClientRect(); return dunyaya(e.clientX - r.left, e.clientY - r.top); }
harita.addEventListener("mousedown", e => {
  const [x, y] = fareKonumu(e);
  const yakin = BEACONLAR.find(b => Math.hypot(b.x - x, b.y - y) < 14 / olcek);
  if (yakin) { durum.secili = yakin.id; ciz(); return; }
  surukleniyor = true; harita.classList.add("tutuldu"); tasi(x, y);
});
window.addEventListener("mousemove", e => { if (surukleniyor) tasi(...fareKonumu(e)); });
window.addEventListener("mouseup", () => { surukleniyor = false; harita.classList.remove("tutuldu"); });
function tasi(x, y) {
  durum.ucak.x = Math.round(Math.min(500, Math.max(0, x)));
  durum.ucak.y = Math.round(Math.min(500, Math.max(0, y)));
  kontrolleriDoldur(); ciz();
}

// ---------- zaman çizelgesi (ölçeksiz) ----------
const zaman = $("zaman"), zg = zaman.getContext("2d");
function ok(g, x1, y1, x2, y2, renk) {
  g.save(); g.shadowColor = renk; g.shadowBlur = 8;
  g.strokeStyle = g.fillStyle = renk; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.beginPath(); g.moveTo(x2, y2);
  g.lineTo(x2 - 10 * Math.cos(a - .4), y2 - 10 * Math.sin(a - .4));
  g.lineTo(x2 - 10 * Math.cos(a + .4), y2 - 10 * Math.sin(a + .4)); g.fill(); g.restore();
}
function zamanCiz(s) {
  const r = tuvalBoyutla(zaman), g = zg, W = r.width, H = r.height;
  g.clearRect(0, 0, W, H);
  const xA = Math.max(190, W * 0.2), xB = W - Math.max(250, W * 0.26);
  const y0 = 62, yTof = 30, yBek = 62, y1 = y0 + yTof, y2 = y1 + yBek, y3 = y2 + yTof;

  g.font = `600 14.5px ${YAZI}`; g.textAlign = "center"; g.fillStyle = RENK.metin;
  g.fillText("Hava aracı", xA, 46);
  g.fillStyle = RENK.accent; g.fillText(`${durum.secili} · beacon`, xB, 46);
  g.strokeStyle = RENK.cizgi2; g.lineWidth = 1;
  for (const x of [xA, xB]) { g.beginPath(); g.moveTo(x, 52); g.lineTo(x, H - 36); g.stroke(); }

  ok(g, xA, y0, xB, y1, RENK.mavi);
  g.fillStyle = "rgba(23,87,172,0.18)"; g.strokeStyle = "rgba(23,87,172,0.6)";
  g.beginPath(); g.roundRect(xB - 6, y1, 12, yBek, 4); g.fill(); g.stroke();
  ok(g, xB, y2, xA, y3, RENK.yesil);

  hap(g, `sorgu · ToF ${f(s.tof * 1e9, 3)} ns`, (xA + xB) / 2, (y0 + y1) / 2 - 12, { renk: RENK.mavi });
  hap(g, `cevap · ToF ${f(s.tof * 1e9, 3)} ns`, (xA + xB) / 2, (y2 + y3) / 2 + 12, { renk: RENK.yesil });

  // beacon tarafı: T_cevap
  g.textAlign = "left"; g.font = `500 14px ${YAZI}`; g.fillStyle = RENK.accent;
  g.fillText("T_cevap (bildirilen)", xB + 16, y1 + yBek / 2 - 8);
  g.font = `400 14px ${MONO}`; g.fillStyle = RENK.metin;
  g.fillText(`${f(durum.ayar.tCevapUs, 3)} µs`, xB + 16, y1 + yBek / 2 + 8);
  g.fillStyle = RENK.muted;
  g.fillText(`gerçek ${f(s.gercekBekleme * 1e6, 6)} µs`, xB + 16, y1 + yBek / 2 + 24);

  // hava aracı tarafı: T_tur
  g.strokeStyle = RENK.metin; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(xA - 10, y0); g.lineTo(xA - 18, y0); g.lineTo(xA - 18, y3); g.lineTo(xA - 10, y3); g.stroke();
  g.textAlign = "right"; g.font = `600 14.5px ${YAZI}`; g.fillStyle = RENK.metin;
  g.fillText("T_tur (ölçülen)", xA - 26, (y0 + y3) / 2 - 4);
  g.font = `500 14.5px ${MONO}`; g.fillStyle = RENK.yesil;
  g.fillText(`${f(s.olculenTur * 1e6, 6)} µs`, xA - 26, (y0 + y3) / 2 + 13);

  g.textAlign = "right"; g.font = `500 14.5px ${MONO}`; g.fillStyle = "#2b2f36";
  g.fillText("T_tur = 2·ToF + T_cevap   →   d = c · (T_tur − T_cevap) / 2", W - 16, H - 14);
  g.textAlign = "left"; g.font = `400 13.5px ${YAZI}`; g.fillStyle = RENK.soluk;
  if (W > 900) g.fillText("Gerçekte ToF, T_cevap'ın binde biri kadardır.", 14, H - 14);   // dar ekranda formülle çakışmasın
}

// ---------- panel ----------
function paneliGuncelle(sonuclar) {
  $("tablo").innerHTML = BEACONLAR.map(b => {
    const s = sonuclar[b.id], d2 = mesafe2B(durum.ucak, b);
    const sinif = Math.abs(s.hata) >= 0.005 ? "kotu" : "iyi";
    return `<tr data-id="${b.id}" class="${b.id === durum.secili ? "secili" : ""}">
      <td>${b.id}</td><td>${f(s.r, 3)}</td><td>${f(d2, 2)}</td>
      <td>${f(s.tof * 1e9, 1)}</td><td>${f(s.olculenMesafe, 3)}</td>
      <td class="${sinif}">${isaretli(s.hata, 3)}</td></tr>`;
  }).join("");
  document.querySelectorAll("#tablo tr").forEach(tr => tr.addEventListener("click", () => { durum.secili = tr.dataset.id; ciz(); }));

  const b = BEACONLAR.find(x => x.id === durum.secili), s = sonuclar[b.id], u = durum.ucak;
  const dx = u.x - b.x, dy = u.y - b.y, dz = u.z - b.z;
  const farkNs = s.fark * 1e9, yarimNs = farkNs / 2, d2 = mesafe2B(u, b);
  $("adimBaslik").textContent = `Adım adım · ${b.id}`;
  $("adimlar").innerHTML = `
    <li><div>Gerçek mesafe<span class="f">r = √(${kare(dx)} + ${kare(dy)} + ${kare(dz)}) = √${f(dx*dx+dy*dy+dz*dz,0)} = ${f(s.r,4)} m</span></div></li>
    <li><div>Uçuş süresi (kontrol: ${f(s.r,1)} ÷ 0,3 ≈ ${f(s.r/0.3,0)} ns)<span class="f">ToF = r / c = ${f(s.tof*1e9,3)} ns</span></div></li>
    <li><div>Hava aracının ölçtüğü<span class="f">T_tur = ${f(s.olculenTur*1e6,6)} µs</span></div></li>
    <li><div>Fark<span class="f">T_tur − T_cevap = ${f(farkNs,3)} ns</span></div></li>
    <li><div>Tek yön (÷2, bir kez)<span class="f">${f(farkNs,3)} ÷ 2 = ${f(yarimNs,3)} ns</span></div></li>
    <li><div>Mesafe<span class="f">${f(yarimNs,3)} ns × 0,299792 m/ns = ${f(s.olculenMesafe,4)} m</span></div></li>
    <li><div>z unutulursa (2B), fark ${f(s.r - d2,2)} m<span class="f">√(${kare(dx)} + ${kare(dy)}) = ${f(d2,2)} m</span></div></li>`;

  const p = hataPaylari(u, b, ayarSn(), gurultuSn(b.id));
  const satir = (ad, v, renk) => {
    const oran = Math.min(1, Math.abs(v) / 5) * 50;   // ±5 m = yarım genişlik
    const sol = v < 0 ? 50 - oran : 50;
    return `<div class="pay"><span>${ad}</span><div class="cubuk"><div class="dolgu" style="left:${sol}%;width:${oran}%;background:${renk}"></div></div><span>${isaretli(v,3)} m</span></div>`;
  };
  const toplamRenk = Math.abs(s.hata) >= 0.005 ? RENK.kirmizi : RENK.yesil;
  $("paylar").innerHTML = `
    <div class="toplam"><span>Toplam hata · ${b.id}</span><span style="color:${toplamRenk}">${isaretli(s.hata,4)} m</span></div>
    ${satir("Saat kayması", p.saat, RENK.mor)}
    ${satir("Anten gecikmesi", p.anten, RENK.accent)}
    ${satir("Sayaç adımı", p.sayac, RENK.mavi)}
    ${satir("Gürültü", p.gurultu, RENK.muted)}`;
}

function ciz() {
  const ayar = ayarSn(), sonuclar = {};
  for (const b of BEACONLAR) sonuclar[b.id] = twrOlc(durum.ucak, b, ayar, gurultuSn(b.id));
  haritaCiz(sonuclar);
  zamanCiz(sonuclar[durum.secili]);
  paneliGuncelle(sonuclar);
}

window.addEventListener("resize", ciz);
if (document.fonts) document.fonts.ready.then(ciz);   // yazı tipi gelince yeniden çiz
gurultuCek();
kontrolleriDoldur();
ciz();
