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
  let sinSigma, cosSigma, sigma, sinAlpha, cos2Alpha, cos2SigmaM;
  do {
    const sinLambda = Math.sin(lambda);
    const cosLambda = Math.cos(lambda);
    sinSigma = Math.sqrt((cosU2 * sinLambda) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosLambda) ** 2);
    if (sinSigma === 0) return 0;
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cos2Alpha = 1 - sinAlpha ** 2;
    cos2SigmaM = cos2Alpha === 0 ? 0 : cosSigma - (2 * sinU1 * sinU2) / cos2Alpha;
    const C = (f / 16) * cos2Alpha * (4 + f * (4 - 3 * cos2Alpha));
    lambdaPrev = lambda;
    lambda = L + (1 - C) * f * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
    iter++;
  } while (Math.abs(lambda - lambdaPrev) > 1e-12 && iter < 100);
  if (iter >= 100) throw new Error("Vincenty tidak konvergen");
  const uSq = (cos2Alpha * (a ** 2 - b ** 2)) / b ** 2;
  const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma = B * sinSigma * (cos2SigmaM + (B / 4) * (cosSigma * (-1 + 2 * cos2SigmaM ** 2) - (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)));
  return b * A * (sigma - deltaSigma);
}

class MinHeap {
  constructor() {
    this.a = [];
  }
  push(item) {
    this.a.push(item);
    let i = this.a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.a[p].d <= this.a[i].d) break;
      [this.a[p], this.a[i]] = [this.a[i], this.a[p]];
      i = p;
    }
  }
  pop() {
    const top = this.a[0];
    const last = this.a.pop();
    if (this.a.length) {
      this.a[0] = last;
      let i = 0;
      while (true) {
        let s = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < this.a.length && this.a[l].d < this.a[s].d) s = l;
        if (r < this.a.length && this.a[r].d < this.a[s].d) s = r;
        if (s === i) break;
        [this.a[s], this.a[i]] = [this.a[i], this.a[s]];
        i = s;
      }
    }
    return top;
  }
  get size() {
    return this.a.length;
  }
}

const osm = JSON.parse(fs.readFileSync(path.join(__dirname, "../aset/osm_jalan_kota_serang_v2.json"), "utf8"));
const ways = osm.elements.filter((e) => e.type === "way" && e.nodes && e.geometry && e.nodes.length === e.geometry.length);

const coord = new Map();
const graph = new Map();
function addNode(id, lat, lon) {
  if (!coord.has(id)) coord.set(id, { lat, lon });
  if (!graph.has(id)) graph.set(id, []);
}
function addEdge(a, b, w) {
  graph.get(a).push([b, w]);
  graph.get(b).push([a, w]);
}

for (const way of ways) {
  for (let i = 0; i < way.nodes.length; i++) {
    addNode(String(way.nodes[i]), way.geometry[i].lat, way.geometry[i].lon);
  }
  for (let i = 1; i < way.nodes.length; i++) {
    const a = String(way.nodes[i - 1]);
    const b = String(way.nodes[i]);
    const pa = coord.get(a);
    const pb = coord.get(b);
    addEdge(a, b, vincentyMeters(pa.lat, pa.lon, pb.lat, pb.lon));
  }
}

const parent = new Map();
for (const id of graph.keys()) parent.set(id, id);
function find(x) {
  while (parent.get(x) !== x) {
    parent.set(x, parent.get(parent.get(x)));
    x = parent.get(x);
  }
  return x;
}
function union(a, b) {
  const ra = find(a);
  const rb = find(b);
  if (ra !== rb) parent.set(ra, rb);
}
for (const [id, edges] of graph) {
  for (const [nb] of edges) union(id, nb);
}
const sizes = new Map();
for (const id of graph.keys()) {
  const root = find(id);
  sizes.set(root, (sizes.get(root) || 0) + 1);
}
let largestRoot = null;
let largestSize = 0;
for (const [root, size] of sizes) {
  if (size > largestSize) {
    largestSize = size;
    largestRoot = root;
  }
}

const nodes = [...coord.entries()].map(([id, p]) => ({ id, lat: p.lat, lon: p.lon, root: find(id) }));

function nearestNode(lat, lon, onlyMain) {
  let best = null;
  let bestD = Infinity;
  for (const node of nodes) {
    if (onlyMain && node.root !== largestRoot) continue;
    const d = vincentyMeters(lat, lon, node.lat, node.lon);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return { node: best, snap_m: bestD };
}

function dijkstra(start) {
  const dist = new Map();
  const heap = new MinHeap();
  dist.set(start, 0);
  heap.push({ id: start, d: 0 });
  while (heap.size) {
    const cur = heap.pop();
    if (cur.d !== dist.get(cur.id)) continue;
    for (const [nb, w] of graph.get(cur.id)) {
      const nd = cur.d + w;
      if (!dist.has(nb) || nd < dist.get(nb)) {
        dist.set(nb, nd);
        heap.push({ id: nb, d: nd });
      }
    }
  }
  return dist;
}

const facilities = parseCsv(fs.readFileSync(path.join(__dirname, "../data/koordinat_puskesmas_diterima.csv"), "utf8"));
const kelurahan = parseCsv(fs.readFileSync(path.join(__dirname, "../data/titik_wakil_kelurahan.csv"), "utf8"));
const geodesic = parseCsv(fs.readFileSync(path.join(__dirname, "../data/jarak_kelurahan_puskesmas_terdekat.csv"), "utf8"));
const geodesicByKel = new Map(geodesic.map((r) => [r.kode_pum, r]));

const facilitySnap = facilities.map((pkm) => {
  const snap = nearestNode(Number(pkm.lat), Number(pkm.lon), true);
  const snapAny = nearestNode(Number(pkm.lat), Number(pkm.lon), false);
  return { pkm, snap, snapAny };
});

const networkFromFacility = facilitySnap.map((item) => ({
  ...item,
  dist: dijkstra(item.snap.node.id),
}));

const rows = [[
  "kode_pum",
  "kecamatan",
  "kelurahan",
  "kode_pkm",
  "nama_pkm",
  "jarak_jalan_m",
  "jarak_sambung_kelurahan_m",
  "jarak_jaringan_m",
  "jarak_sambung_puskesmas_m",
  "kode_pkm_geodesik",
  "sama_dengan_geodesik",
]];

let same = 0;
let unreachable = 0;
let maxSnapKel = 0;
let maxSnapPkm = 0;
const roadDistances = [];
const offMain = [];

for (const item of facilitySnap) {
  maxSnapPkm = Math.max(maxSnapPkm, item.snap.snap_m);
  if (item.snapAny.node.root !== largestRoot) offMain.push("pkm:" + item.pkm.kode_pkm);
}

for (const kel of kelurahan) {
  const snapAny = nearestNode(Number(kel.lat_wakil), Number(kel.lon_wakil), false);
  const snap = nearestNode(Number(kel.lat_wakil), Number(kel.lon_wakil), true);
  maxSnapKel = Math.max(maxSnapKel, snap.snap_m);
  if (snapAny.node.root !== largestRoot) {
    offMain.push({
      kode_pum: kel.kode_pum,
      kelurahan: kel.kelurahan,
      snap_simpul_terdekat_m: Number(snapAny.snap_m.toFixed(1)),
      snap_komponen_utama_m: Number(snap.snap_m.toFixed(1)),
    });
  }

  let best = null;
  for (const fac of networkFromFacility) {
    const network = fac.dist.get(snap.node.id);
    if (network === undefined) continue;
    const total = snap.snap_m + network + fac.snap.snap_m;
    if (!best || total < best.total - 1e-9 || (Math.abs(total - best.total) <= 1e-9 && fac.pkm.kode_pkm < best.pkm.kode_pkm)) {
      best = { fac, total, network };
    }
  }
  if (!best) {
    unreachable++;
    continue;
  }
  const geo = geodesicByKel.get(kel.kode_pum);
  const match = geo.kode_pkm === best.fac.pkm.kode_pkm;
  if (match) same++;
  roadDistances.push(best.total);
  rows.push([
    kel.kode_pum,
    kel.kecamatan,
    kel.kelurahan,
    best.fac.pkm.kode_pkm,
    best.fac.pkm.nama,
    best.total.toFixed(1),
    snap.snap_m.toFixed(1),
    best.network.toFixed(1),
    best.fac.snap.snap_m.toFixed(1),
    geo.kode_pkm,
    match ? "ya" : "tidak",
  ]);
}

rows.sort((a, b) => {
  if (a[0] === "kode_pum") return -1;
  if (b[0] === "kode_pum") return 1;
  return a[0].localeCompare(b[0]);
});

fs.writeFileSync(path.join(__dirname, "../data/jarak_jalan_kelurahan_puskesmas_terdekat.csv"), rows.map((r) => r.join(",")).join("\n") + "\n");

roadDistances.sort((a, b) => a - b);
const summary = {
  timestamp_osm: osm.osm3s && osm.osm3s.timestamp_osm_base,
  ways: ways.length,
  nodes: graph.size,
  components: sizes.size,
  largest_component_nodes: largestSize,
  largest_component_share: Number((largestSize / graph.size).toFixed(4)),
  titik_di_luar_komponen_utama: offMain,
  kelurahan_tidak_terjangkau: unreachable,
  kelurahan_terhitung: roadDistances.length,
  puskesmas_terdekat_sama_dengan_geodesik: same,
  jarak_jalan_min_m: roadDistances.length ? Number(roadDistances[0].toFixed(1)) : null,
  jarak_jalan_max_m: roadDistances.length ? Number(roadDistances[roadDistances.length - 1].toFixed(1)) : null,
  jarak_jalan_median_m: roadDistances.length ? Number((roadDistances.length % 2 ? roadDistances[(roadDistances.length - 1) / 2] : (roadDistances[roadDistances.length / 2 - 1] + roadDistances[roadDistances.length / 2]) / 2).toFixed(1)) : null,
  jarak_jalan_rerata_m: roadDistances.length ? Number((roadDistances.reduce((s, v) => s + v, 0) / roadDistances.length).toFixed(1)) : null,
  jumlah_beda_puskesmas_terdekat: roadDistances.length - same,
  sambung_kelurahan_maks_m: Number(maxSnapKel.toFixed(1)),
  sambung_puskesmas_maks_m: Number(maxSnapPkm.toFixed(1)),
};

const roadRows = rows.slice(1);
const farthest = roadRows.filter((r) => Number(r[5]) === summary.jarak_jalan_max_m);
const nearest = roadRows.filter((r) => Number(r[5]) === summary.jarak_jalan_min_m);
summary.kelurahan_terdekat_jalan = nearest.map((r) => ({ kode_pum: r[0], kelurahan: r[2], puskesmas: r[4], jarak_m: Number(r[5]) }));
summary.kelurahan_terjauh_jalan = farthest.map((r) => ({ kode_pum: r[0], kelurahan: r[2], puskesmas: r[4], jarak_m: Number(r[5]) }));

fs.writeFileSync(path.join(__dirname, "../data/ringkasan_jarak_jalan.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
