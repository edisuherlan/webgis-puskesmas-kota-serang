// Membagi 16 rona ke 16 puskesmas. Rona dipilih supaya wilayah yang
// bersebelahan, menurut garis lurus maupun jalan, mendapat rona yang berjauhan.
// Keluaran: aplikasi/resources/js/warna.js
const fs = require("fs");
const path = require("path");
const baca = (f) => {
  const [k, ...b] = fs.readFileSync(f, "utf8").trim().split(/\r?\n/).map((l) => l.split(","));
  return b.map((r) => Object.fromEntries(k.map((n, i) => [n, r[i]])));
};
const D = path.join(__dirname, "../data/");
const pkm = baca(D + "koordinat_puskesmas_diterima.csv");
const geo = new Map(baca(D + "jarak_kelurahan_puskesmas_terdekat.csv").map((r) => [r.kode_pum, r.kode_pkm]));
const jalan = new Map(baca(D + "jarak_jalan_kelurahan_puskesmas_terdekat.csv").map((r) => [r.kode_pum, r.kode_pkm]));
const batas = JSON.parse(fs.readFileSync(D + "batas_kelurahan_kota_serang_big_juni_2026.geojson", "utf8"));

const pemilik = new Map();
for (const f of batas.features) {
  for (const cincin of f.geometry.coordinates) {
    for (let i = 1; i < cincin.length; i++) {
      const a = cincin[i - 1].slice(0, 2).map((v) => v.toFixed(6)).join();
      const b = cincin[i].slice(0, 2).map((v) => v.toFixed(6)).join();
      if (a === b) continue;
      const kunci = a < b ? a + "|" + b : b + "|" + a;
      if (!pemilik.has(kunci)) pemilik.set(kunci, new Set());
      pemilik.get(kunci).add(f.properties.KDEPUM);
    }
  }
}
const tetanggaKel = new Set();
for (const s of pemilik.values()) if (s.size === 2) tetanggaKel.add([...s].sort().join("|"));
const terhubung = new Set([...tetanggaKel].flatMap((t) => t.split("|")));
console.log("PASANGAN_KELURAHAN_BERSEBELAHAN", tetanggaKel.size, "KELURAHAN_TERHUBUNG", terhubung.size);

const pasangan = new Set();
for (const t of tetanggaKel) {
  const [a, b] = t.split("|");
  for (const m of [geo, jalan]) {
    if (m.get(a) !== m.get(b)) pasangan.add([m.get(a), m.get(b)].sort().join("|"));
  }
}
// Wilayah "Garis lurus" di peta dibagi per titik, jadi tetangganya ikut dihitung.
const { batasPuskesmas } = require("../aplikasi/resources/js/wilayah.js");
const titikPkm = pkm.map((p) => ({ kode: p.kode_pkm, lat: +p.lat, lon: +p.lon }));
if (titikPkm.some((p) => !Number.isFinite(p.lat + p.lon))) throw new Error("Kolom koordinat tidak terbaca: " + Object.keys(pkm[0]));
for (const r of batasPuskesmas(batas, titikPkm)) pasangan.add([...r.pasangan].sort().join("|"));
console.log("PASANGAN_PUSKESMAS_BERTETANGGA", pasangan.size);

const n = pkm.length;
const idx = new Map(pkm.map((p, i) => [p.kode_pkm, i]));
const sisi = [...pasangan].map((p) => p.split("|").map((k) => idx.get(k)));

// Bilangan acak berbiji tetap supaya hasilnya dapat diulang.
let biji = 20261226;
const acak = () => ((biji = (biji * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const beda = (a, b) => { const d = Math.abs(a - b); return Math.min(d, n - d); };
const biaya = (s) => sisi.reduce((t, [a, b]) => t + 1 / beda(s[a], s[b]) ** 4, 0);

const singandaru = pkm.findIndex((p) => p.nama === "Singandaru");
let terbaik = null, biayaTerbaik = Infinity;
for (let ulang = 0; ulang < 30; ulang++) {
  let s = [...Array(n).keys()].sort(() => acak() - 0.5);
  let c = biaya(s);
  for (let i = 0; i < 40000; i++) {
    const suhu = 0.05 * (1 - i / 40000) + 1e-5;
    const a = Math.floor(acak() * n), b = Math.floor(acak() * n);
    const t = [...s];
    [t[a], t[b]] = [t[b], t[a]];
    const ct = biaya(t);
    if (ct < c || acak() < Math.exp((c - ct) / suhu)) { s = t; c = ct; }
    if (c < biayaTerbaik) { biayaTerbaik = c; terbaik = [...s]; }
  }
}
const geser = terbaik[singandaru];
const slot = terbaik.map((v) => (v - geser + n) % n);
console.log("BEDA_RONA_TERKECIL_ANTAR_TETANGGA_DERAJAT", Math.min(...sisi.map(([a, b]) => beda(slot[a], slot[b]))) * (360 / n));

function hex(L, C, h) {
  const r = (h * Math.PI) / 180;
  for (let c = C; c >= 0; c -= 0.002) {
    const a = c * Math.cos(r), b = c * Math.sin(r);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) {
      return "#" + rgb.map((v) => {
        const x = Math.min(1, Math.max(0, v));
        const g = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
        return Math.round(g * 255).toString(16).padStart(2, "0");
      }).join("");
    }
  }
}
// Terang ke gelap: <1, 1-2, 2-3, 3-5, >=5 km.
const TANGGA = [[0.9, 0.07], [0.79, 0.13], [0.67, 0.17], [0.53, 0.16], [0.38, 0.12]];
const RONA_MERAH = 25;
const baris = pkm
  .map((p, i) => ({ p, h: (RONA_MERAH + slot[i] * (360 / n)) % 360 }))
  .map(({ p, h }) => `    '${p.kode_pkm}': [${TANGGA.map(([L, C]) => `'${hex(L, C, h)}'`).join(", ")}], // ${p.nama}`);
fs.writeFileSync(
  path.join(__dirname, "../aplikasi/resources/js/warna.js"),
  `// Dibuat oleh catatan/susun_warna_puskesmas.js. Urutan: dekat ke jauh.\nexport const WARNA = {\n${baris.join("\n")}\n};\n`
);
console.log(baris.join("\n"));
