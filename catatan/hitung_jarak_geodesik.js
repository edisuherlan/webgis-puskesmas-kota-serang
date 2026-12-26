const fs = require("fs");
const path = require("path");

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    const row = {};
    header.forEach((key, i) => {
      row[key] = cols[i];
    });
    return row;
  });
}

function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      q = !q;
      continue;
    }
    if (c === "," && !q) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

function vincentyMeters(lat1, lon1, lat2, lon2) {
  const a = 6378137;
  const f = 1 / 298.257223563;
  const b = (1 - f) * a;
  const toRad = Math.PI / 180;
  const phi1 = lat1 * toRad;
  const phi2 = lat2 * toRad;
  const L = (lon2 - lon1) * toRad;
  const U1 = Math.atan((1 - f) * Math.tan(phi1));
  const U2 = Math.atan((1 - f) * Math.tan(phi2));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);
  let lambda = L;
  let lambdaPrev;
  let iter = 0;
  let sinSigma;
  let cosSigma;
  let sigma;
  let sinAlpha;
  let cos2Alpha;
  let cos2SigmaM;
  do {
    const sinLambda = Math.sin(lambda);
    const cosLambda = Math.cos(lambda);
    sinSigma = Math.sqrt(
      (cosU2 * sinLambda) ** 2 +
      (cosU1 * sinU2 - sinU1 * cosU2 * cosLambda) ** 2
    );
    if (sinSigma === 0) return 0;
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cos2Alpha = 1 - sinAlpha ** 2;
    cos2SigmaM = cos2Alpha === 0 ? 0 : cosSigma - (2 * sinU1 * sinU2) / cos2Alpha;
    const C = (f / 16) * cos2Alpha * (4 + f * (4 - 3 * cos2Alpha));
    lambdaPrev = lambda;
    lambda = L + (1 - C) * f * sinAlpha * (
      sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2))
    );
    iter++;
  } while (Math.abs(lambda - lambdaPrev) > 1e-12 && iter < 100);
  if (iter >= 100) throw new Error("Vincenty tidak konvergen");
  const uSq = (cos2Alpha * (a ** 2 - b ** 2)) / b ** 2;
  const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma = B * sinSigma * (
    cos2SigmaM + (B / 4) * (
      cosSigma * (-1 + 2 * cos2SigmaM ** 2) -
      (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)
    )
  );
  return b * A * (sigma - deltaSigma);
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const facilities = parseCsv(fs.readFileSync(path.join(__dirname, "../data/koordinat_puskesmas_diterima.csv"), "utf8"));
const kelurahan = parseCsv(fs.readFileSync(path.join(__dirname, "../data/titik_wakil_kelurahan.csv"), "utf8"));

if (facilities.length !== 16) throw new Error("Jumlah puskesmas diterima bukan 16: " + facilities.length);
if (kelurahan.length !== 67) throw new Error("Jumlah kelurahan bukan 67: " + kelurahan.length);

const rows = [[
  "kode_pum",
  "kecamatan",
  "kelurahan",
  "lat_wakil",
  "lon_wakil",
  "kode_pkm",
  "nama_pkm",
  "jarak_m",
  "jumlah_pkm_seri",
]];

const nearestCounts = {};
let maxHaversineGap = 0;
let nearestMismatch = 0;

for (const kel of kelurahan) {
  const lat = Number(kel.lat_wakil);
  const lon = Number(kel.lon_wakil);
  const scored = facilities.map((pkm) => {
    const d = vincentyMeters(lat, lon, Number(pkm.lat), Number(pkm.lon));
    const h = haversineMeters(lat, lon, Number(pkm.lat), Number(pkm.lon));
    maxHaversineGap = Math.max(maxHaversineGap, Math.abs(d - h));
    return { pkm, d, h };
  }).sort((a, b) => a.d - b.d || a.pkm.kode_pkm.localeCompare(b.pkm.kode_pkm));

  const best = scored[0];
  const tied = scored.filter((item) => Math.abs(item.d - best.d) < 1);
  const bestH = [...scored].sort((a, b) => a.h - b.h)[0];
  if (bestH.pkm.kode_pkm !== best.pkm.kode_pkm) nearestMismatch++;

  nearestCounts[best.pkm.nama] = (nearestCounts[best.pkm.nama] || 0) + 1;
  rows.push([
    kel.kode_pum,
    kel.kecamatan,
    kel.kelurahan,
    kel.lat_wakil,
    kel.lon_wakil,
    best.pkm.kode_pkm,
    best.pkm.nama,
    best.d.toFixed(1),
    String(tied.length),
  ]);
}

rows.sort((a, b) => {
  if (a[0] === "kode_pum") return -1;
  if (b[0] === "kode_pum") return 1;
  return a[0].localeCompare(b[0]);
});

fs.writeFileSync(
  path.join(__dirname, "../data/jarak_kelurahan_puskesmas_terdekat.csv"),
  rows.map((r) => r.join(",")).join("\n") + "\n"
);

const distances = rows.slice(1).map((r) => Number(r[7])).sort((a, b) => a - b);
const mid = distances[Math.floor(distances.length / 2)];
const mean = distances.reduce((s, v) => s + v, 0) / distances.length;
const farthest = rows.slice(1).filter((r) => Number(r[7]) === distances[distances.length - 1]);
const nearest = rows.slice(1).filter((r) => Number(r[7]) === distances[0]);
const ties = rows.slice(1).filter((r) => Number(r[8]) > 1);

const summary = {
  jumlah_kelurahan: distances.length,
  jumlah_puskesmas: facilities.length,
  jarak_min_m: distances[0],
  jarak_max_m: distances[distances.length - 1],
  jarak_median_m: mid,
  jarak_rerata_m: Number(mean.toFixed(1)),
  kelurahan_terdekat: nearest.map((r) => ({ kode_pum: r[0], kelurahan: r[2], kecamatan: r[1], kode_pkm: r[5], puskesmas: r[6], jarak_m: Number(r[7]) })),
  kelurahan_terjauh: farthest.map((r) => ({ kode_pum: r[0], kelurahan: r[2], kecamatan: r[1], kode_pkm: r[5], puskesmas: r[6], jarak_m: Number(r[7]) })),
  jumlah_kelurahan_per_puskesmas_terdekat: nearestCounts,
  kelurahan_dengan_seri: ties.map((r) => r[0]),
  selisih_maks_vincenty_haversine_m: Number(maxHaversineGap.toFixed(1)),
  jumlah_beda_puskesmas_terdekat_vincenty_haversine: nearestMismatch,
};

fs.writeFileSync(path.join(__dirname, "../data/ringkasan_jarak_geodesik.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
