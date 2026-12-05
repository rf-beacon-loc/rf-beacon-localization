// Arayüz: harita, zaman çizelgesi, panel.

const durum = {
  ucak: { x: 300, y: 120, z: 62 },
  ayar: { tCevapUs: 1000, ppmBeacon: 0, ppmUcak: 0, antenNs: 0, gurultuNs: 0, sayac: "ideal" },
  secili: "B3",
  gurultu: {},          // beacon id -> standart normal sayı (σ ile çarpılır)
};

const ORNEKLER = [
  { ad: "Örnek 1", secili: "B3", ayar: {},
    metin: "Konumdan teorik mesafe: hava aracı (300, 120, 62), B3 (250, 250, 2). r = √23 000 = 151,6575 m, ToF = r / c = 505,875 ns." },
  { ad: "Örnek 2", secili: "B1", ayar: {},
    metin: "Ölçümden mesafe: T_tur − T_cevap = 3,2546 µs → ÷2 → × c = 487,85 m. Adım adım listesinde T_tur'u gör." },
  { ad: "Örnek 3a", secili: "B1", ayar: { sayac: "esp" },
    metin: "ESP32 yazılım sayacı 1 µs adımla sayar: bir adım = 1000 ns ÷ 2 × 0,2998 ≈ 150 m. Hava aracını sürükle: ölçülen mesafe 150 m'lik basamaklarla zıplar." },
  { ad: "Örnek 3b", secili: "B1", ayar: { sayac: "dw3000" },
    metin: "DW3000 15,65 ps adımla sayar: bir adım = 0,01565 ns ÷ 2 × 0,2998 ≈ 2,3 mm. Donanım zaman damgası bu yüzden şart." },
  { ad: "Örnek 4", secili: "B3", ayar: { antenNs: 10 },
    metin: "Anten gecikmesi 10 ns: ölçülen mesafe hep ≈ 1,5 m UZUN. Gürültü ekleyip 'Yeni ölçüm'e bas: gürültü değişir, bu 1,5 m değişmez (sistematik hata)." },
  { ad: "Örnek 5", secili: "B5", ayar: {},
    metin: "Yüksekliği unutmak: B5 için 2B = 233,24 m, 3B = 240,83 m (fark 7,6 m). z'yi 202 m yap: fark ≈ 74 m olur. B3'e bak: yakın beacon'da fark daha büyük." },
  { ad: "Saat kayması", secili: "B5", ayar: { ppmBeacon: 20 },
    metin: "Beacon saati +20 ppm hızlı, T_cevap = 1 ms: beacon 20 ns erken cevap verir → mesafe ≈ 3 m KISA. T_cevap'ı küçült: hata da küçülür." },
];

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
  d.textContent = o.ad;
  d.addEventListener("click", () => {
    durum.ucak = { x: 300, y: 120, z: 62 };
    durum.ayar = { ...VARSAYILAN_AYAR, ...o.ayar };
    durum.secili = o.secili;
    $("ornekAciklama").textContent = o.metin;
    document.querySelectorAll("#ornekler button").forEach((b, j) => b.classList.toggle("secili", i === j));
    kontrolleriDoldur(); ciz();
  });
  $("ornekler").appendChild(d);
});

// ---------- harita ----------
const harita = $("harita"), hg = harita.getContext("2d");
const DUNYA = { xmin: -40, xmax: 540, ymin: -40, ymax: 540 };
let olcek = 1, ox = 0, oy = 0;

function tuvalBoyutla(tuval) {
  const o = window.devicePixelRatio || 1, r = tuval.getBoundingClientRect();
  tuval.width = r.width * o; tuval.height = r.height * o;
  const g = tuval.getContext("2d"); g.setTransform(o, 0, 0, o, 0, 0);
  return r;
}
const ekrana = (x, y) => [ox + (x - DUNYA.xmin) * olcek, oy + (DUNYA.ymax - y) * olcek];
const dunyaya = (px, py) => [(px - ox) / olcek + DUNYA.xmin, DUNYA.ymax - (py - oy) / olcek];

function haritaCiz(sonuclar) {
  const r = tuvalBoyutla(harita), g = hg;
  olcek = Math.min(r.width / (DUNYA.xmax - DUNYA.xmin), r.height / (DUNYA.ymax - DUNYA.ymin));
  ox = (r.width - (DUNYA.xmax - DUNYA.xmin) * olcek) / 2;
  oy = (r.height - (DUNYA.ymax - DUNYA.ymin) * olcek) / 2;
  g.clearRect(0, 0, r.width, r.height);

  // ızgara
  g.font = "11px Segoe UI"; g.fillStyle = "#7C8A94"; g.textAlign = "center";
  for (let v = 0; v <= 500; v += 50) {
    g.strokeStyle = v % 250 === 0 ? "#CDD5DA" : "#E9EDEF";
    g.beginPath(); g.moveTo(...ekrana(v, 0)); g.lineTo(...ekrana(v, 500)); g.stroke();
    g.beginPath(); g.moveTo(...ekrana(0, v)); g.lineTo(...ekrana(500, v)); g.stroke();
    if (v % 100 === 0) {
      g.fillText(v, ...ekrana(v, -14).map((p, i) => i ? p + 4 : p));
      g.textAlign = "right"; g.fillText(v, ekrana(-8, v)[0], ekrana(-8, v)[1] + 4); g.textAlign = "center";
    }
  }
  g.fillText("x (doğu, m) →", ...ekrana(250, -30));

  const [ux, uy] = ekrana(durum.ucak.x, durum.ucak.y);
  // mesafe çizgileri
  for (const b of BEACONLAR) {
    const s = sonuclar[b.id], [bx, by] = ekrana(b.x, b.y), sec = b.id === durum.secili;
    g.strokeStyle = sec ? "#2E9E6A" : "rgba(46,158,106,.45)"; g.lineWidth = sec ? 2.5 : 1.2;
    g.beginPath(); g.moveTo(ux, uy); g.lineTo(bx, by); g.stroke();
    const mx = (ux + bx) / 2, my = (uy + by) / 2;
    g.font = (sec ? "bold " : "") + "12px Segoe UI"; g.textAlign = "center";
    const yazi = f(s.olculenMesafe, 2) + " m";
    const w = g.measureText(yazi).width + 8;
    g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(mx - w / 2, my - 9, w, 17);
    g.fillStyle = sec ? "#0B1F2A" : "#4A5A64"; g.fillText(yazi, mx, my + 4);
  }
  // beacon'lar
  for (const b of BEACONLAR) {
    const [bx, by] = ekrana(b.x, b.y), sec = b.id === durum.secili;
    g.fillStyle = sec ? "#E0901A" : "#1F6FB2";
    g.fillRect(bx - 7, by - 7, 14, 14);
    g.fillStyle = "#0B1F2A"; g.font = "bold 12px Segoe UI";
    const sagda = b.x > 400;   // sağ kenardaki beacon'ların yazısı sola
    g.textAlign = sagda ? "right" : "left";
    g.fillText(`${b.id} (${b.x}, ${b.y}, ${b.z})`, bx + (sagda ? -10 : 10), by - 8);
  }
  // hava aracı
  g.fillStyle = "#0B1F2A"; g.beginPath(); g.arc(ux, uy, 8, 0, 2 * Math.PI); g.fill();
  g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke();
  g.font = "12px Segoe UI"; g.textAlign = "left"; g.fillStyle = "#0B1F2A";
  g.fillText(`Hava aracı (${f(durum.ucak.x, 0)}, ${f(durum.ucak.y, 0)}, ${f(durum.ucak.z, 0)})`, ux + 12, uy + 18);
}

let surukleniyor = false;
function fareKonumu(e) { const r = harita.getBoundingClientRect(); return dunyaya(e.clientX - r.left, e.clientY - r.top); }
harita.addEventListener("mousedown", e => {
  const [x, y] = fareKonumu(e);
  const yakin = BEACONLAR.find(b => Math.hypot(b.x - x, b.y - y) < 12 / olcek);
  if (yakin) { durum.secili = yakin.id; ciz(); return; }
  surukleniyor = true; tasi(x, y);
});
window.addEventListener("mousemove", e => { if (surukleniyor) tasi(...fareKonumu(e)); });
window.addEventListener("mouseup", () => surukleniyor = false);
function tasi(x, y) {
  durum.ucak.x = Math.round(Math.min(500, Math.max(0, x)));
  durum.ucak.y = Math.round(Math.min(500, Math.max(0, y)));
  kontrolleriDoldur(); ciz();
}

// ---------- zaman çizelgesi (ölçeksiz) ----------
const zaman = $("zaman"), zg = zaman.getContext("2d");
function ok(g, x1, y1, x2, y2, renk) {
  g.strokeStyle = g.fillStyle = renk; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.beginPath(); g.moveTo(x2, y2);
  g.lineTo(x2 - 10 * Math.cos(a - .4), y2 - 10 * Math.sin(a - .4));
  g.lineTo(x2 - 10 * Math.cos(a + .4), y2 - 10 * Math.sin(a + .4)); g.fill();
}
function zamanCiz(s) {
  const r = tuvalBoyutla(zaman), g = zg, W = r.width, H = r.height;
  g.clearRect(0, 0, W, H);
  const xA = 130, xB = W - 200, y0 = 34, yTof = 32, yBek = 70;
  const y1 = y0 + yTof, y2 = y1 + yBek, y3 = y2 + yTof;
  g.font = "bold 12px Segoe UI"; g.fillStyle = "#0B1F2A"; g.textAlign = "center";
  g.fillText("Hava aracı", xA, 18); g.fillText(durum.secili + " (beacon)", xB, 18);
  g.strokeStyle = "#CDD5DA"; g.lineWidth = 1;
  for (const x of [xA, xB]) { g.beginPath(); g.moveTo(x, 24); g.lineTo(x, H - 12); g.stroke(); }

  ok(g, xA, y0, xB, y1, "#1F6FB2");
  g.fillStyle = "#FFF1DB"; g.fillRect(xB - 7, y1, 14, yBek);
  ok(g, xB, y2, xA, y3, "#2E9E6A");

  g.font = "12px Segoe UI"; g.textAlign = "center"; g.fillStyle = "#1F6FB2";
  g.fillText(`sorgu, ToF = ${f(s.tof * 1e9, 3)} ns`, (xA + xB) / 2, y0 + 8);
  g.fillStyle = "#2E9E6A"; g.fillText(`cevap, ToF = ${f(s.tof * 1e9, 3)} ns`, (xA + xB) / 2, y3 + 4);

  // beacon tarafı: T_cevap
  g.textAlign = "left"; g.fillStyle = "#8A5A00";
  g.fillText(`T_cevap (bildirilen) = ${f(durum.ayar.tCevapUs, 3)} µs`, xB + 14, y1 + yBek / 2 - 6);
  g.fillText(`gerçek bekleme = ${f(s.gercekBekleme * 1e6, 6)} µs`, xB + 14, y1 + yBek / 2 + 12);

  // hava aracı tarafı: T_tur
  g.strokeStyle = "#0B1F2A"; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(xA - 12, y0); g.lineTo(xA - 18, y0); g.lineTo(xA - 18, y3); g.lineTo(xA - 12, y3); g.stroke();
  g.textAlign = "right"; g.fillStyle = "#0B1F2A";
  g.fillText("T_tur", xA - 24, (y0 + y3) / 2 - 6);
  g.fillText(`${f(s.olculenTur * 1e6, 6)} µs`, xA - 24, (y0 + y3) / 2 + 10);

  g.textAlign = "left"; g.fillStyle = "#7C8A94"; g.font = "11px Segoe UI";
  g.fillText("Ölçeksiz: gerçekte ToF, T_cevap'ın binde biri kadardır.", 12, H - 10);
  g.textAlign = "right"; g.fillStyle = "#0B1F2A"; g.font = "12px Segoe UI";
  g.fillText("T_tur = 2·ToF + T_cevap   →   d = c · (T_tur − T_cevap) / 2", W - 12, H - 10);
}

// ---------- panel ----------
function paneliGuncelle(sonuclar) {
  $("tablo").innerHTML = BEACONLAR.map(b => {
    const s = sonuclar[b.id], d2 = mesafe2B(durum.ucak, b);
    const renk = Math.abs(s.hata) >= 0.005 ? "color:#D1342F" : "";
    return `<tr data-id="${b.id}" class="${b.id === durum.secili ? "secili" : ""}">
      <td><b>${b.id}</b></td><td class="mono">${f(s.r, 4)}</td><td class="mono">${f(d2, 2)}</td>
      <td class="mono">${f(s.tof * 1e9, 3)}</td><td class="mono">${f(s.olculenMesafe, 4)}</td>
      <td class="mono" style="${renk}">${isaretli(s.hata, 3)}</td></tr>`;
  }).join("");
  document.querySelectorAll("#tablo tr").forEach(tr => tr.addEventListener("click", () => { durum.secili = tr.dataset.id; ciz(); }));

  const b = BEACONLAR.find(x => x.id === durum.secili), s = sonuclar[b.id], u = durum.ucak;
  const dx = u.x - b.x, dy = u.y - b.y, dz = u.z - b.z;
  const farkNs = s.fark * 1e9, yarimNs = farkNs / 2;
  $("adimBaslik").textContent = `Adım adım: ${b.id}`;
  $("adimlar").innerHTML = `
    <li>Gerçek mesafe: <span class="mono">r = √(${kare(dx)} + ${kare(dy)} + ${kare(dz)}) = √${f(dx*dx+dy*dy+dz*dz,0)} = ${f(s.r,4)} m</span></li>
    <li>Uçuş süresi: <span class="mono">ToF = r / c = ${f(s.tof*1e9,3)} ns</span> (kontrol: ${f(s.r,1)} ÷ 0,3 ≈ ${f(s.r/0.3,0)} ns)</li>
    <li>Hava aracının ölçtüğü: <span class="mono">T_tur = ${f(s.olculenTur*1e6,6)} µs</span></li>
    <li>Fark: <span class="mono">T_tur − T_cevap = ${f(farkNs,3)} ns</span></li>
    <li>Tek yön: <span class="mono">${f(farkNs,3)} ÷ 2 = ${f(yarimNs,3)} ns</span></li>
    <li>Mesafe: <span class="mono">${f(yarimNs,3)} ns × 0,299792 m/ns = ${f(s.olculenMesafe,4)} m</span></li>
    <li>2B mesafe (z unutulursa): <span class="mono">√(${kare(dx)} + ${kare(dy)}) = ${f(mesafe2B(u,b),2)} m</span>, fark ${f(s.r - mesafe2B(u,b),2)} m</li>`;

  const p = hataPaylari(u, b, ayarSn(), gurultuSn(b.id));
  $("paylar").innerHTML = `Toplam hata: <b>${isaretli(s.hata,4)} m</b><br>
    <span style="color:#5B6B75">Tek başına payları →</span>
    saat kayması ${isaretli(p.saat,3)} · anten ${isaretli(p.anten,3)} · sayaç adımı ${isaretli(p.sayac,3)} · gürültü ${isaretli(p.gurultu,3)} m`;
}

function ciz() {
  const ayar = ayarSn(), sonuclar = {};
  for (const b of BEACONLAR) sonuclar[b.id] = twrOlc(durum.ucak, b, ayar, gurultuSn(b.id));
  haritaCiz(sonuclar);
  zamanCiz(sonuclar[durum.secili]);
  paneliGuncelle(sonuclar);
}

window.addEventListener("resize", ciz);
gurultuCek();
kontrolleriDoldur();
ciz();
