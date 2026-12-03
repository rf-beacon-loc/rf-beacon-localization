// Sahne: elipsoid, eksenler, P noktası ve her sekmenin çizimleri.
// Hesaplar geodezi.js'te; burası yalnızca çizer ve paneli günceller.
//
// Sahne birimi: elipsoidin büyük yarı ekseni a = 1.
// Three.js'te y yukarı baktığı için ECEF (X, Y, Z) -> Three (X, Z, -Y) eşlenir;
// böylece eksen takımı yine sağ el kuralına uyar.

const WGS = elipsoid(ELIPSOIDLER.WGS84);
const BES = elipsoid(ELIPSOIDLER.BESSEL);
const RENK = { x: 0xFF6B6B, y: 0x4ADE80, z: 0x60A5FA, vurgu: 0xF5A524, mor: 0xC084FC, geoid: 0x2DD4BF, gri: 0x8B9098 };

const DATUM_ABART = { kayma: 1 / 1000, donme: 36000, olcek: 0.02 }; // sahne birimi/m, çarpan, oran/ppm
const GEOID_ABART = 4000;

const durum = {
  sekme: "ecef",
  enlem: 41.0082, boylam: 28.9784, h: 85,
  basiklik: 20, geoid: false,
  enu: { d: 2000, yon: 36 },
  datum: { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0, m: 0 },
};

// ---------- Three.js kurulumu ----------
const kap = document.getElementById("sahne");
const etiketKatmani = document.getElementById("etiketler");
const cizici = new THREE.WebGLRenderer({ antialias: true, alpha: true });
cizici.setPixelRatio(window.devicePixelRatio);
kap.insertBefore(cizici.domElement, etiketKatmani);

const sahne = new THREE.Scene();
const kamera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
kamera.position.set(4.3, 2.1, 2.0);
kamera.lookAt(0, 0.15, 0);
const kontrol = new THREE.OrbitControls(kamera, cizici.domElement);
kontrol.enableDamping = true;
kontrol.target.set(0, 0.15, 0);

sahne.add(new THREE.AmbientLight(0xffffff, 0.55));
const isik = new THREE.DirectionalLight(0xffffff, 0.8);
isik.position.set(3, 4, 2);
sahne.add(isik);

// Harita çizgileri (kıyı, sınır) ağır olduğu için ayrı grupta; yalnızca basıklık değişince yeniden kurulur
const haritaGrubu = new THREE.Group();
sahne.add(haritaGrubu);
let haritaBasikligi = null;

// Her güncellemede baştan kurulan nesneler bu grupta
let dinamik = new THREE.Group();
sahne.add(dinamik);
let etiketler = [];

function uc(v) { return new THREE.Vector3(v[0], v[2], -v[1]); } // ECEF -> Three

// ---------- Çizim yardımcıları ----------
function cizgi(noktalar, renk, { kesikli = false, saydam = 1 } = {}) {
  const geo = new THREE.BufferGeometry().setFromPoints(noktalar.map(uc));
  const mat = kesikli
    ? new THREE.LineDashedMaterial({ color: renk, dashSize: 0.04, gapSize: 0.03, transparent: saydam < 1, opacity: saydam })
    : new THREE.LineBasicMaterial({ color: renk, transparent: saydam < 1, opacity: saydam });
  const c = new THREE.Line(geo, mat);
  if (kesikli) c.computeLineDistances();
  dinamik.add(c);
  return c;
}

function kalinCizgi(a, b, renk, yaricap = 0.008) {
  const A = uc(a), B = uc(b);
  const boy = A.distanceTo(B);
  if (boy < 1e-6) return;
  const geo = new THREE.CylinderGeometry(yaricap, yaricap, boy, 10);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: renk }));
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  dinamik.add(m);
}

function nokta(v, renk, yaricap = 0.022) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(yaricap, 20, 14), new THREE.MeshBasicMaterial({ color: renk }));
  m.position.copy(uc(v));
  dinamik.add(m);
}

function ok(baslangic, yon, boy, renk, uc_boy = 0.08) {
  const o = new THREE.ArrowHelper(uc(yon).normalize(), uc(baslangic), boy, renk, uc_boy, uc_boy / 2);
  dinamik.add(o);
}

function etiket(metin, v, sinif = "") {
  const el = document.createElement("div");
  el.className = "etiket " + sinif;
  el.innerHTML = metin;
  etiketKatmani.appendChild(el);
  etiketler.push({ el, konum: uc(v) });
}

// Eksenlerin orijinden öbür tarafa (negatif yöne) kesikli devamı
function eksenUzantilari(yatay, dikey) {
  cizgi([[0, 0, 0], [-yatay, 0, 0]], RENK.x, { kesikli: true, saydam: 0.55 });
  cizgi([[0, 0, 0], [0, -yatay, 0]], RENK.y, { kesikli: true, saydam: 0.55 });
  cizgi([[0, 0, 0], [0, 0, -dikey]], RENK.z, { kesikli: true, saydam: 0.55 });
  etiket('<span class="renk-x">−X</span>', [-yatay - 0.1, 0, 0], "kucuk");
  etiket('<span class="renk-y">−Y</span>', [0, -yatay - 0.1, 0], "kucuk");
  etiket('<span class="renk-z">−Z</span>', [0, 0, -dikey - 0.1], "kucuk");
}

function yay(merkez, u, w, aci, r, renk) { // u'dan w'ye doğru, u ve w birim ve dik
  const n = [];
  for (let i = 0; i <= 40; i++) {
    const t = aci * i / 40;
    n.push(topla(merkez, topla(carp(u, r * Math.cos(t)), carp(w, r * Math.sin(t)))));
  }
  cizgi(n, renk);
  return topla(merkez, topla(carp(u, r * 1.35 * Math.cos(aci / 2)), carp(w, r * 1.35 * Math.sin(aci / 2))));
}

const topla = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cikar = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const carp = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const orta = (a, b) => carp(topla(a, b), 0.5);

function temizle() {
  dinamik.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  sahne.remove(dinamik);
  dinamik = new THREE.Group();
  sahne.add(dinamik);
  etiketler.forEach(e => e.el.remove());
  etiketler = [];
}

// Çizimdeki (abartılı) elipsoid: a = 1
function gorselElipsoid() {
  return elipsoid({ a: 1, f: Math.min(WGS.f * durum.basiklik, 0.6) });
}
function gorselNokta(enlem, boylam, h) {
  return llhdenEcef(enlem, boylam, h / WGS.a, gorselElipsoid());
}

// ---------- Elipsoid yüzeyi ve harita ----------
// Yüzey enlem/boylam ızgarasından kurulur; böylece harita dokusu ve çizgiler basıklık abartılsa da üst üste oturur
function elipsoidYuzeyi(el) {
  const NB = 144, NE = 72, konum = [], uv = [], indeks = [];
  for (let i = 0; i <= NE; i++)
    for (let j = 0; j <= NB; j++) {
      const t = uc(llhdenEcef(-90 + 180 * i / NE, -180 + 360 * j / NB, 0, el));
      konum.push(t.x, t.y, t.z);
      uv.push(j / NB, i / NE);
    }
  for (let i = 0; i < NE; i++)
    for (let j = 0; j < NB; j++) {
      const a = i * (NB + 1) + j, b = a + NB + 1;
      indeks.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indeks);
  geo.computeVertexNormals();
  const mat = HARITA.doku
    ? new THREE.MeshPhongMaterial({ map: HARITA.doku, transparent: true, opacity: 0.55, depthWrite: false, shininess: 12 })
    : new THREE.MeshPhongMaterial({ color: 0x2A2F38, transparent: true, opacity: 0.35, depthWrite: false, shininess: 12 });
  const yuzey = new THREE.Mesh(geo, mat);
  yuzey.renderOrder = -2;  // önce yüzey çizilir; içteki kesikli çizgiler üstüne net biner
  return yuzey;
}

// Kenar parlaması: yüzeyin kenarına doğru artan hafif bir ışık halkası
function atmosfer(el) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { renk: { value: new THREE.Color(0xE8E2D6) } },
    vertexShader: `varying vec3 vN; varying vec3 vG;
      void main() { vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0);
      vG = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 renk; varying vec3 vN; varying vec3 vG;
      void main() { float f = pow(1.0 - abs(dot(vN, vG)), 4.0); gl_FragColor = vec4(renk, f * 0.35); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1.015, 72, 48), mat);
  m.scale.set(1, el.b, 1);
  m.renderOrder = -1;
  return m;
}

function haritayiGuncelle(gorunur) {
  haritaGrubu.visible = gorunur;
  if (!gorunur || !HARITA.doku || haritaBasikligi === durum.basiklik) return;
  haritaBasikligi = durum.basiklik;
  haritaGrubu.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); });
  haritaGrubu.clear();
  const el = gorselElipsoid();
  const parcalar = (hatlar, renk, saydam) => {
    const n = [];
    for (const hat of hatlar)
      for (let i = 1; i < hat.length; i++) {
        if (Math.abs(hat[i][1]) > 89.5 || Math.abs(hat[i - 1][1]) > 89.5) continue;
        n.push(uc(llhdenEcef(hat[i - 1][1], hat[i - 1][0], 0.0005, el)), uc(llhdenEcef(hat[i][1], hat[i][0], 0.0005, el)));
      }
    const geo = new THREE.BufferGeometry().setFromPoints(n);
    const c = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: renk, transparent: true, opacity: saydam, depthWrite: false }));
    c.renderOrder = -1;
    haritaGrubu.add(c);
  };
  parcalar(HARITA.sinirlar, 0xF3EFE6, 0.22);
  parcalar(HARITA.kiyilar, 0xF3EFE6, 0.7);
}

// ---------- Ortak parçalar: elipsoid, ekvator düzlemi, eksenler ----------
function dunyayiCiz() {
  const el = gorselElipsoid();
  dinamik.add(elipsoidYuzeyi(el));
  dinamik.add(atmosfer(el));

  for (let enlem = -75; enlem <= 75; enlem += 15) {
    const n = [];
    for (let b = 0; b <= 360; b += 4) n.push(llhdenEcef(enlem, b, 0.001, el));
    cizgi(n, enlem === 0 ? 0xF5F1E8 : 0xA1A8B3, { saydam: enlem === 0 ? 0.6 : 0.16 });
  }
  for (let boylam = 0; boylam < 360; boylam += 15) {
    const n = [];
    for (let e = -90; e <= 90; e += 3) n.push(llhdenEcef(e, boylam, 0.001, el));
    cizgi(n, boylam === 0 ? 0xF5F1E8 : 0xA1A8B3, { saydam: boylam === 0 ? 0.6 : 0.16 });
  }

  const duzlem = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 96),
    new THREE.MeshBasicMaterial({ color: 0xC8CDD5, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false })
  );
  duzlem.rotation.x = -Math.PI / 2;
  dinamik.add(duzlem);

  ok([0, 0, 0], [1, 0, 0], 1.75, RENK.x);
  ok([0, 0, 0], [0, 1, 0], 1.75, RENK.y);
  ok([0, 0, 0], [0, 0, 1], 1.55, RENK.z);
  eksenUzantilari(1.75, 1.55);
  etiket('<span class="renk-x">X</span>', [1.88, 0, 0], "buyuk");
  etiket('<span class="renk-y">Y</span>', [0, 1.88, 0], "buyuk");
  etiket('<span class="renk-z">Z</span>', [0, 0, 1.68], "buyuk");
  nokta([0, 0, el.b], 0xffffff, 0.015);
  etiket("Kuzey Kutbu", [0.05, 0, el.b + 0.1], "kucuk");
  etiket("Greenwich", llhdenEcef(-25, 0, 0, el), "kucuk");
  etiket("Ekvator", llhdenEcef(0, 115, 0, el), "kucuk");
  etiket("Ekvator düzlemi", [0.3, -1.25, 0], "kucuk");
  etiket("a", [0, 0.55, 0.05], "kucuk");
  etiket("b", [0.07, 0, el.b * 0.5], "kucuk");
  kalinCizgi([0, 0, 0], [0, 0, el.b], 0x6F8396, 0.004);
  return el;
}

// ---------- Sekme: ECEF ----------
function ecefCiz() {
  dunyayiCiz();
  const P = gorselNokta(durum.enlem, durum.boylam, durum.h);
  const Px = [P[0], 0, 0], Pxy = [P[0], P[1], 0];
  kalinCizgi([0, 0, 0], Px, RENK.x, 0.009);
  cizgi([Px, Pxy], RENK.y, { kesikli: true });
  cizgi([Pxy, P], RENK.z, { kesikli: true });
  cizgi([[0, 0, 0], Pxy], RENK.gri, { kesikli: true, saydam: 0.6 });
  nokta(Px, RENK.x, 0.012); nokta(Pxy, 0xffffff, 0.012);
  nokta(P, RENK.vurgu, 0.03);
  etiket('<span class="renk-x">x</span>', topla(orta([0, 0, 0], Px), [0, 0, -0.07]));
  etiket('<span class="renk-y">y</span>', topla(orta(Px, Pxy), [0, 0, -0.07]));
  etiket('<span class="renk-z">z</span>', topla(orta(Pxy, P), [0.06, 0.06, 0]));
  etiket("P", topla(P, carp(P, 0.08)), "buyuk");
  etiket("Orijin (kütle merkezi)", [0.05, -0.05, -0.12], "kucuk");
}

// ---------- Sekme: LLH ----------
function llhCiz() {
  const el = dunyayiCiz();
  const fi = durum.enlem * DERECE, la = durum.boylam * DERECE;
  const u = [Math.cos(la), Math.sin(la), 0];  // ekvator düzleminde boylam yönü
  const zb = [0, 0, 1];

  // P'nin meridyeni ve ekvator
  const mer = [];
  for (let e = -90; e <= 90; e += 2) mer.push(llhdenEcef(e, durum.boylam, 0, el));
  cizgi(mer, RENK.vurgu, { saydam: 0.85 });
  cizgi([[0, 0, 0], u], RENK.gri, { kesikli: true, saydam: 0.7 });

  // λ: Greenwich'ten (X ekseni) P'nin meridyenine
  const laEt = yay([0, 0, 0], [1, 0, 0], [0, 1, 0], la, 0.32, RENK.vurgu);
  etiket('<span class="vurgu">λ</span>', laEt, "buyuk");

  // Normal: Z eksenindeki Q'dan yüzeydeki F'ye (R_N), F'den P'ye (h)
  const N = egrilikYaricapi(el, fi);
  const F = llhdenEcef(durum.enlem, durum.boylam, 0, el);
  const P = gorselNokta(durum.enlem, durum.boylam, durum.h);
  const Q = [0, 0, -N * el.e2 * Math.sin(fi)];
  kalinCizgi(Q, F, RENK.mor, 0.007);
  kalinCizgi(F, P, RENK.vurgu, 0.009);
  nokta(Q, RENK.mor, 0.016);
  nokta(P, RENK.vurgu, 0.03);
  etiket('<span class="renk-mor">R<sub>N</sub></span>', topla(orta(Q, F), carp(u, 0.05)), "buyuk");
  etiket("P", topla(P, carp(P, 0.08)), "buyuk");
  if (durum.h / WGS.a > 0.03) etiket('<span class="vurgu">h</span>', topla(orta(F, P), carp(u, 0.06)), "buyuk");
  if (Math.abs(Q[2]) > 0.02) etiket("normal Z'yi burada keser", topla(Q, [0, 0, -0.07]), "kucuk");

  // φ: normal ile ekvator düzlemi arasındaki açı, normalin düzlemi kestiği E noktasında
  if (Math.abs(durum.enlem) > 0.5 && Math.abs(durum.enlem) < 89.5) {
    const t = -Q[2] / (P[2] - Q[2]);
    const E = topla(Q, carp(cikar(P, Q), t));
    const fiEt = yay(E, u, zb, fi, 0.3, RENK.vurgu);
    cizgi([E, topla(E, carp(u, 0.3))], RENK.vurgu, { saydam: 0.7 });
    etiket('<span class="vurgu">φ</span>', fiEt, "buyuk");

    // ψ: merkezden P'ye çizgi (jeosentrik enlem)
    const psi = Math.atan2(P[2], Math.hypot(P[0], P[1]));
    cizgi([[0, 0, 0], P], 0xffffff, { kesikli: true, saydam: 0.7 });
    const psiEt = yay([0, 0, 0], u, zb, psi, 0.5, 0xffffff);
    etiket("ψ", psiEt, "kucuk");
  }

  if (durum.geoid) geoidCiz(el, F);
}

function geoidCiz(el, F) {
  const geo = new THREE.BufferGeometry();
  const konumlar = [], indeks = [];
  const ADIM_E = 3, ADIM_B = 4;
  const satir = 360 / ADIM_B + 1;
  for (let e = -90; e <= 90; e += ADIM_E)
    for (let b = -180; b <= 180; b += ADIM_B) {
      const v = llhdenEcef(e, b, temsiliGeoid(e, b) * GEOID_ABART / WGS.a, el);
      const t = uc(v);
      konumlar.push(t.x, t.y, t.z);
    }
  const sutunSay = 180 / ADIM_E;
  for (let i = 0; i < sutunSay; i++)
    for (let j = 0; j < satir - 1; j++) {
      const a = i * satir + j, b = a + satir;
      indeks.push(a, b, a + 1, b, b + 1, a + 1);
    }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(konumlar, 3));
  geo.setIndex(indeks);
  geo.computeVertexNormals();
  dinamik.add(new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: RENK.geoid, transparent: true, opacity: 0.10, depthWrite: false, side: THREE.DoubleSide })));
  dinamik.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: RENK.geoid, wireframe: true, transparent: true, opacity: 0.05 })));

  const G = llhdenEcef(durum.enlem, durum.boylam, temsiliGeoid(durum.enlem, durum.boylam) * GEOID_ABART / WGS.a, el);
  kalinCizgi(F, G, RENK.geoid, 0.011);
  nokta(G, RENK.geoid, 0.016);
  etiket('<span class="renk-geoid">N</span>', topla(orta(F, G), [0, 0, 0.06]), "buyuk");
}

// ---------- Sekme: Datum ----------
function datumCiz() {
  const d = durum.datum, A = DATUM_ABART;
  const boy = 1.6;
  // WGS eksenleri
  ok([0, 0, 0], [1, 0, 0], boy, RENK.x); ok([0, 0, 0], [0, 1, 0], boy, RENK.y); ok([0, 0, 0], [0, 0, 1], boy, RENK.z);
  eksenUzantilari(boy, boy);
  etiket('<span class="renk-x">X-WGS</span>', [boy + 0.15, 0, 0]);
  etiket('<span class="renk-y">Y-WGS</span>', [0, boy + 0.15, 0]);
  etiket('<span class="renk-z">Z-WGS</span>', [0, 0, boy + 0.12]);

  // Yerel (CH) eksenleri: kaydırılmış, döndürülmüş, ölçeklenmiş (abartılı)
  const O = [d.dx * A.kayma, d.dy * A.kayma, d.dz * A.kayma];
  const R = datumDonmesi(d, A.donme);
  const yb = boy * (1 + d.m * A.olcek);
  const eks = [0, 1, 2].map(j => [R[0][j], R[1][j], R[2][j]]); // R'nin sütunları
  const acik = [0xF0A29D, 0x9FE0C2, 0xA9CDF5];
  const ad = ["X-CH", "Y-CH", "Z-CH"];
  eks.forEach((e, i) => {
    ok(O, e, yb, acik[i]);
    etiket(`<span style="color:#${acik[i].toString(16)}">${ad[i]}</span>`, topla(O, carp(e, yb + 0.15)));
  });
  nokta(O, 0xffffff, 0.02);

  // Kayma kutusu: ΔX, ΔY, ΔZ
  const a1 = [O[0], 0, 0], a2 = [O[0], O[1], 0];
  if (Math.hypot(...O) > 1e-3) {
    cizgi([[0, 0, 0], a1], RENK.x, { kesikli: true });
    cizgi([a1, a2], RENK.y, { kesikli: true });
    cizgi([a2, O], RENK.z, { kesikli: true });
    if (Math.abs(O[0]) > 0.05) etiket("ΔX", topla(orta([0, 0, 0], a1), [0, 0, -0.07]), "kucuk");
    if (Math.abs(O[1]) > 0.05) etiket("ΔY", topla(orta(a1, a2), [0, 0, -0.07]), "kucuk");
    if (Math.abs(O[2]) > 0.05) etiket("ΔZ", topla(orta(a2, O), [0.07, 0, 0]), "kucuk");
  }
  if (d.m !== 0) etiket(`ölçek ×${(1 + d.m * 1e-6).toFixed(8)}`, topla(O, carp(eks[0], yb * 0.5)), "kucuk");

  // Sabit bir nokta: iki orijinden ona giden vektörler farklı -> koordinatlar farklı
  const Pd = [1.1, 0.9, 1.0];
  nokta(Pd, RENK.vurgu, 0.03);
  etiket("P", topla(Pd, [0.06, 0.06, 0.06]), "buyuk");
  cizgi([[0, 0, 0], Pd], 0xffffff, { kesikli: true, saydam: 0.7 });
  cizgi([O, Pd], 0xF7C987, { kesikli: true, saydam: 0.9 });
}

// ---------- Sekme: ENU ----------
// F: teğet düzlemde d kadar giden nokta. S: F'nin altındaki yüzey noktası (orijinle aynı h).
function enuNoktalari(el, hOrijin, olcek) {
  const a = durum.enu.yon * DERECE;
  const F = enudenEcef([durum.enu.d * olcek * Math.sin(a), durum.enu.d * olcek * Math.cos(a), 0], durum.enlem, durum.boylam, hOrijin, el);
  const l = ecefdenLlh(...F, el);
  const S = llhdenEcef(l.enlem, l.boylam, hOrijin, el);
  return { F, S, l };
}

function enuCiz() {
  const el = dunyayiCiz();
  const h0 = durum.h / WGS.a;
  const O = llhdenEcef(durum.enlem, durum.boylam, h0, el);
  const R = enuMatrisi(durum.enlem, durum.boylam);
  const [E, N, U] = R;  // satırlar: doğu, kuzey, yukarı (ECEF'te)
  const dV = durum.enu.d / WGS.a;
  const a = durum.enu.yon * DERECE;
  const yon = topla(carp(E, Math.sin(a)), carp(N, Math.cos(a)));

  // Teğet düzlem
  const s = Math.max(0.3, dV * 1.15);
  const kose = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => uc(topla(O, topla(carp(E, i * s), carp(N, j * s)))));
  const geo = new THREE.BufferGeometry().setFromPoints([kose[0], kose[1], kose[2], kose[0], kose[2], kose[3]]);
  dinamik.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: RENK.vurgu, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })));
  cizgi([...kose.map(k => [k.x, -k.z, k.y]), [kose[0].x, -kose[0].z, kose[0].y]], RENK.vurgu, { saydam: 0.5 });
  etiket("teğet düzlem", topla(O, topla(carp(E, -s * 0.8), carp(N, s * 0.9))), "kucuk");

  // ENU eksenleri
  const boy = Math.max(0.25, s * 0.55);
  ok(O, E, boy, RENK.x, boy * 0.12); ok(O, N, boy, RENK.y, boy * 0.12); ok(O, U, boy, RENK.z, boy * 0.12);
  etiket('<span class="renk-x">E (doğu)</span>', topla(O, carp(E, boy * 1.15)));
  etiket('<span class="renk-y">N (kuzey)</span>', topla(O, carp(N, boy * 1.15)));
  etiket('<span class="renk-z">U (yukarı)</span>', topla(O, carp(U, boy * 1.15)));
  nokta(O, 0xffffff, 0.012);
  etiket("O (orijin)", topla(O, carp(topla(E, N), -0.04)), "kucuk");

  if (dV > 0) {
    const { F, S } = enuNoktalari(el, h0, 1 / WGS.a);
    kalinCizgi(O, F, RENK.vurgu, 0.005);
    // Yüzey boyunca O'dan S'ye eğri
    const yuzey = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const Ft = enudenEcef([dV * t * Math.sin(a), dV * t * Math.cos(a), 0], durum.enlem, durum.boylam, h0, el);
      const lt = ecefdenLlh(...Ft, el);
      yuzey.push(llhdenEcef(lt.enlem, lt.boylam, h0, el));
    }
    cizgi(yuzey, RENK.geoid);
    cizgi([F, S], 0xffffff, { kesikli: true });
    nokta(F, RENK.vurgu, 0.016); nokta(S, RENK.geoid, 0.016);
    etiket('<span class="vurgu">F</span>', topla(F, carp(yon, 0.05)), "buyuk");
    etiket('<span class="renk-geoid">S</span>', topla(S, carp(yon, 0.05)), "buyuk");
    if (Math.hypot(...cikar(F, S)) > 0.03) etiket("düşüş", topla(orta(F, S), carp(yon, 0.07)), "kucuk");
  }
}

// Yandan kesit: teğet doğru ve yüzey; dikey eksen otomatik abartılır
function kesitCiz(dusus) {
  const c = document.getElementById("kesit"), g = c.getContext("2d");
  const W = c.width, H = c.height, sol = 14, sag = W - 14, ust = 34, alt = H - 26;
  g.clearRect(0, 0, W, H);
  g.font = "12px Segoe UI, sans-serif";
  const d = durum.enu.d;
  if (d <= 0) { g.fillStyle = "#8B9098"; g.fillText("d = 0", sol, ust); return; }
  const derin = Math.max(Math.abs(dusus), 1e-9);
  const x = t => sol + (sag - sol) * t;
  const y = v => ust + (alt - ust) * (v / derin);   // v: düşüş (m, aşağı pozitif)
  const abart = ((alt - ust) / derin) / ((sag - sol) / d);
  g.fillStyle = "#8B9098";
  g.fillText(`dikey ×${say(abart, 0)} abartılı`, sol, 16);

  g.strokeStyle = "#F5A524"; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x(0), y(0)); g.lineTo(x(1), y(0)); g.stroke();
  g.strokeStyle = "#2DD4BF";
  g.beginPath();
  for (let i = 0; i <= 80; i++) { const t = i / 80; g.lineTo(x(t), y(Math.abs(dusus) * t * t)); }
  g.stroke();
  g.setLineDash([4, 3]); g.strokeStyle = "#ECEDEE"; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x(1), y(0)); g.lineTo(x(1), y(Math.abs(dusus))); g.stroke(); g.setLineDash([]);

  g.fillStyle = "#F5A524"; g.fillText("F", x(1) - 12, y(0) - 6);
  g.fillStyle = "#2DD4BF"; g.fillText("S", x(1) - 12, y(Math.abs(dusus)) + 14);
  g.fillStyle = "#ECEDEE";
  const metin = Math.abs(dusus) < 1 ? `${say(Math.abs(dusus) * 100, 1)} cm` : Math.abs(dusus) < 1000 ? `${say(Math.abs(dusus), 2)} m` : `${say(Math.abs(dusus) / 1000, 1)} km`;
  g.fillText(metin, x(1) - g.measureText(metin).width - 16, (y(0) + y(Math.abs(dusus))) / 2 + 4);
  g.fillStyle = "#8B9098";
  g.fillText("O", x(0) - 4, y(0) - 6);
  const dMetin = d < 1000 ? `${say(d, 0)} m` : `${say(d / 1000, d < 10000 ? 2 : 0)} km`;
  g.fillText(`d = ${dMetin}`, (W - g.measureText(`d = ${dMetin}`).width) / 2, H - 8);
}

// ---------- Panel ----------
const say = (x, k = 3) => x.toLocaleString("tr-TR", { minimumFractionDigits: k, maximumFractionDigits: k });
const m = (x, k = 3) => say(x, k) + " m";
const der = (x, k = 6) => say(x, k) + "°";
const yaz = (id, metin) => { document.getElementById(id).textContent = metin; };

function paneliGuncelle() {
  const X = llhdenEcef(durum.enlem, durum.boylam, durum.h, WGS);
  yaz("ecefX", m(X[0])); yaz("ecefY", m(X[1])); yaz("ecefZ", m(X[2]));
  yaz("ecefR", m(Math.hypot(...X)));
  const g = ecefdenLlh(...X, WGS);
  yaz("geriDonus", `φ ${der(g.enlem, 7)}, λ ${der(g.boylam, 7)}, h ${m(g.h)}`);

  const fiRad = durum.enlem * DERECE;
  const psi = jeosentrikEnlem(...X);
  const RN = egrilikYaricapi(WGS, fiRad);
  yaz("llhFi", der(durum.enlem, 4));
  yaz("llhPsi", der(psi, 4));
  yaz("llhFark", `${der(durum.enlem - psi, 4)} ≈ ${say((durum.enlem - psi) * DERECE * Math.hypot(...X) / 1000, 1)} km`);
  yaz("llhRN", m(RN));
  yaz("llhQ", `merkezin ${say(RN * WGS.e2 * Math.sin(fiRad) / 1000, 1)} km altında`);

  const Ng = temsiliGeoid(durum.enlem, durum.boylam);
  yaz("yukH", m(durum.h, 1)); yaz("yukN", m(Ng, 1)); yaz("yukOrt", m(durum.h - Ng, 1));

  const d = durum.datum;
  const XL = wgsdenYerel(X, d);
  const l = ecefdenLlh(...XL, BES);
  const k3 = v => v.map(x => say(x, 1)).join(" / ");
  yaz("dWgs", k3(X)); yaz("dYerel", k3(XL));
  yaz("dLlh", `${der(l.enlem, 6)}, ${der(l.boylam, 6)}`);
  yaz("dH", m(l.h, 1));
  // Yereldeki φ, λ'yı WGS-84 sanıp işaretlersen yerde ne kadar kayarsın (küçük açı yaklaşımı)
  const kuzey = (l.enlem - durum.enlem) * DERECE * WGS.a;
  const dogu = (l.boylam - durum.boylam) * DERECE * WGS.a * Math.cos(fiRad);
  yaz("dKayma", `${m(Math.hypot(kuzey, dogu), 0)} (K ${say(kuzey, 0)}, D ${say(dogu, 0)})`);

  const { F, S, l: sl } = enuNoktalari(WGS, durum.h, 1);
  const fEnu = ecefdenEnu(F, durum.enlem, durum.boylam, durum.h, WGS);
  const sEnu = ecefdenEnu(S, durum.enlem, durum.boylam, durum.h, WGS);
  const k3m = v => v.map(x => say(x, 3)).join(" / ");
  yaz("enuF", k3m(fEnu)); yaz("enuS", k3m(sEnu));
  yaz("enuDusus", m(sEnu[2]));
  yaz("enuYaklasik", m(-(durum.enu.d ** 2) / (2 * 6371000)));
  yaz("enuLlh", `${der(sl.enlem, 6)}, ${der(sl.boylam, 6)}`);
  kesitCiz(sEnu[2]);
}

function ciz() {
  temizle();
  haritayiGuncelle(durum.sekme !== "datum");
  if (durum.sekme === "ecef") ecefCiz();
  else if (durum.sekme === "llh") llhCiz();
  else if (durum.sekme === "datum") datumCiz();
  else enuCiz();
  paneliGuncelle();
}

// ---------- Girdiler ----------
function bagla(kId, sId, oku, yazDeger) { // kaydırıcı + sayı kutusu çifti
  const k = document.getElementById(kId), s = document.getElementById(sId);
  const esitle = () => { k.value = oku(); s.value = oku(); };
  k.addEventListener("input", () => { yazDeger(parseFloat(k.value)); s.value = k.value; ciz(); });
  s.addEventListener("change", () => { const v = parseFloat(s.value); if (!isNaN(v)) { yazDeger(v); k.value = v; ciz(); } });
  esitle();
  return esitle;
}

const esitleyiciler = [
  bagla("enlemK", "enlemS", () => durum.enlem, v => durum.enlem = Math.max(-90, Math.min(90, v))),
  bagla("boylamK", "boylamS", () => durum.boylam, v => durum.boylam = Math.max(-180, Math.min(180, v))),
  bagla("hK", "hS", () => durum.h, v => durum.h = Math.max(0, v)),
  bagla("abartK", "abartS", () => durum.basiklik, v => durum.basiklik = Math.max(1, Math.min(150, v))),
  ...["dx", "dy", "dz", "rx", "ry", "rz", "m"].map(a => bagla(a + "K", a + "S", () => durum.datum[a], v => durum.datum[a] = v)),
  bagla("enuDK", "enuDS", () => durum.enu.d, v => durum.enu.d = Math.max(0, v)),
  bagla("enuAK", "enuAS", () => durum.enu.yon, v => durum.enu.yon = ((v % 360) + 360) % 360),
];
const hepsiniEsitle = () => esitleyiciler.forEach(f => f());

document.querySelectorAll("[data-hazir]").forEach(b => b.addEventListener("click", () => {
  [durum.enlem, durum.boylam, durum.h] = b.dataset.hazir.split(",").map(Number);
  hepsiniEsitle(); ciz();
}));
document.getElementById("ch1903").addEventListener("click", () => {
  durum.datum = { ...CH1903 };
  [durum.enlem, durum.boylam, durum.h] = [46.9511, 7.4386, 550];
  hepsiniEsitle(); ciz();
});
document.getElementById("sifirla").addEventListener("click", () => {
  durum.datum = { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0, m: 0 };
  hepsiniEsitle(); ciz();
});
document.querySelectorAll("[data-mesafe]").forEach(b => b.addEventListener("click", () => {
  durum.enu.d = Number(b.dataset.mesafe);
  hepsiniEsitle(); kamerayiYerlestir("enu"); ciz();
}));
document.getElementById("enuDK").addEventListener("change", () => kamerayiYerlestir("enu"));
document.getElementById("geoidSecim").addEventListener("change", e => { durum.geoid = e.target.checked; ciz(); });

function sekmeAc(ad) {
  durum.sekme = ad;
  document.querySelectorAll("#sekmeler button").forEach(b => b.classList.toggle("on", b.dataset.git === ad));
  document.querySelectorAll("[data-sekme]").forEach(el => {
    el.classList.toggle("gizli", !el.dataset.sekme.split(" ").includes(ad));
  });
  kamerayiYerlestir(ad);
  ciz();
}

// LLH'de kamera P'nin meridyen düzlemine dik bakar: φ, R_N ve h aynı düzlemde görünür
function kamerayiYerlestir(ad) {
  if (ad === "llh") {
    const la = durum.boylam * DERECE;
    const u = [Math.cos(la), Math.sin(la), 0], dogu = [-Math.sin(la), Math.cos(la), 0];
    kamera.position.copy(uc(topla(topla(carp(dogu, -4.8), carp(u, 0.6)), [0, 0, 1.3])));
    kontrol.target.copy(uc(topla(carp(u, 0.15), [0, 0, 0.3])));
  } else if (ad === "enu") {
    // Orijine yandan ve biraz yukarıdan bak; uzaklık d'ye göre ayarlanır
    const el = gorselElipsoid();
    const O = llhdenEcef(durum.enlem, durum.boylam, durum.h / WGS.a, el);
    const [E, N, U] = enuMatrisi(durum.enlem, durum.boylam);
    const a = durum.enu.yon * DERECE;
    const yon = topla(carp(E, Math.sin(a)), carp(N, Math.cos(a)));
    const yan = topla(carp(E, Math.cos(a)), carp(N, -Math.sin(a)));
    const s = Math.max(0.3, durum.enu.d / WGS.a * 1.15);
    const merkez = topla(O, carp(yon, s * 0.45));
    kamera.position.copy(uc(topla(merkez, topla(carp(yan, -3.6 * s), carp(U, 1.6 * s)))));
    kontrol.target.copy(uc(merkez));
  } else if (ad === "datum") {
    kamera.position.set(5.0, 2.4, 3.4);
    kontrol.target.set(0.3, 0.6, -0.2);
  } else {
    kamera.position.set(4.3, 2.1, 2.0);
    kontrol.target.set(0, 0.15, 0);
  }
  kontrol.update();
}
document.querySelectorAll("#sekmeler button").forEach(b => b.addEventListener("click", () => sekmeAc(b.dataset.git)));

// ---------- Döngü ----------
function boyutla() {
  const w = kap.clientWidth, h = kap.clientHeight;
  cizici.setSize(w, h);
  kamera.aspect = w / h;
  kamera.updateProjectionMatrix();
}
window.addEventListener("resize", boyutla);

function dongu() {
  kontrol.update();
  cizici.render(sahne, kamera);
  const w = kap.clientWidth, h = kap.clientHeight;
  for (const e of etiketler) {
    const p = e.konum.clone().project(kamera);
    const gorunur = p.z < 1;
    e.el.style.display = gorunur ? "" : "none";
    if (gorunur) {
      e.el.style.left = ((p.x + 1) / 2 * w) + "px";
      e.el.style.top = ((1 - p.y) / 2 * h) + "px";
    }
  }
  requestAnimationFrame(dongu);
}

boyutla();
sekmeAc("ecef");
dongu();
haritayiYukle(ciz);
