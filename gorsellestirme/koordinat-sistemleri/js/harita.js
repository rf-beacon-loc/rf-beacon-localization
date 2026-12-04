// Dünya haritası: Natural Earth 1:110m verisi (world-atlas paketi).
// Kara dolgusu elipsoide doku (texture) olarak, kıyı ve ülke sınırları çizgi olarak giydirilir.
// Veri yüklenemezse (internet yoksa) sahne haritasız çalışmaya devam eder.

const HARITA = { doku: null, kiyilar: [], sinirlar: [] };
const HARITA_ADRESI = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json";

async function haritayiYukle(bitince) {
  try {
    const dunya = await (await fetch(HARITA_ADRESI)).json();
    const kara = topojson.feature(dunya, dunya.objects.land);
    HARITA.kiyilar = topojson.mesh(dunya, dunya.objects.land).coordinates;
    HARITA.sinirlar = topojson.mesh(dunya, dunya.objects.countries, (a, b) => a !== b).coordinates;
    HARITA.doku = karaDokusu(kara);
    bitince();
  } catch (hata) {
    console.warn("Harita yüklenemedi, haritasız devam ediliyor.", hata);
  }
}

// Eşdikdörtgen (enlem/boylam ızgarası) bir tuvale karaları boyar.
// x = (boylam + 180) / 360, y = (90 − enlem) / 180: elipsoid yüzeyinin uv eşlemesiyle aynı.
function karaDokusu(kara) {
  const G = 4096, Y = 2048;
  const tuval = document.createElement("canvas");
  tuval.width = G; tuval.height = Y;
  const g = tuval.getContext("2d");
  g.fillStyle = "rgba(34, 38, 46, 0.55)";   // okyanus: yarı saydam, içerideki çizgiler görünsün
  g.fillRect(0, 0, G, Y);

  const x = boylam => (boylam + 180) / 360 * G;
  const y = enlem => (90 - enlem) / 180 * Y;
  const ozellikler = kara.type === "FeatureCollection" ? kara.features : [kara];
  g.beginPath();
  for (const oz of ozellikler) {
    const cokgenler = oz.geometry.type === "Polygon" ? [oz.geometry.coordinates] : oz.geometry.coordinates;
    for (const cokgen of cokgenler)
      for (const halka of cokgen) {
        halka.forEach(([b, e], i) => (i ? g.lineTo(x(b), y(e)) : g.moveTo(x(b), y(e))));
        g.closePath();
      }
  }
  g.fillStyle = "#C9C2B4";
  g.fill("evenodd");

  const doku = new THREE.CanvasTexture(tuval);
  doku.anisotropy = 8;
  return doku;
}
