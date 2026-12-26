// Mengambil sel penduduk WorldPop 2025 (R2025A v1, constrained, 3 detik busur) di dalam Kota Serang.
// Jalankan: node ambil_penduduk_worldpop.mjs berkas.tif
// Sel dihitung milik kelurahan yang memuat titik tengah sel.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { fromFile } = createRequire(import.meta.url)('geotiff');

const D = fileURLToPath(new URL('../data/', import.meta.url));
const kel = JSON.parse(fs.readFileSync(D + 'batas_kelurahan_kota_serang_big_juni_2026.geojson', 'utf8')).features.map((f) => ({ kode: f.properties.KDEPUM, kec: f.properties.WADMKC, c: f.geometry.coordinates[0] }));
const semua = kel.flatMap((k) => k.c);
const [x0, x1] = [Math.min(...semua.map((t) => t[0])), Math.max(...semua.map((t) => t[0]))];
const [y0, y1] = [Math.min(...semua.map((t) => t[1])), Math.max(...semua.map((t) => t[1]))];
const didalam = (x, y, c) => { let ya = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if (c[i][1] > y !== c[j][1] > y && x < ((c[j][0] - c[i][0]) * (y - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) ya = !ya; return ya; };

const g = await (await fromFile(process.argv[2])).getImage();
const [ox, oy] = g.getOrigin(), [rx, ry] = g.getResolution(), kosong = g.getGDALNoData();
const jendela = [Math.floor((x0 - ox) / rx), Math.floor((y1 - oy) / ry), Math.ceil((x1 - ox) / rx), Math.ceil((y0 - oy) / ry)];
const [nilai] = await g.readRasters({ window: jendela });
const lebar = jendela[2] - jendela[0];
const baris = [], kec = {};
nilai.forEach((v, i) => {
    if (!(v > 0) || v === kosong) return;
    const x = ox + (jendela[0] + (i % lebar) + 0.5) * rx, y = oy + (jendela[1] + Math.floor(i / lebar) + 0.5) * ry;
    const k = kel.find((q) => didalam(x, y, q.c));
    if (!k) return;
    baris.push([y.toFixed(6), x.toFixed(6), k.kode, k.kec, v.toFixed(4)].join(','));
    kec[k.kec] = (kec[k.kec] ?? 0) + v;
});
fs.writeFileSync(D + 'penduduk_worldpop_2025.csv', ['lat,lon,kode_pum,kecamatan,jiwa', ...baris].join('\n') + '\n');
console.log({ resolusi: [rx, ry], sel: baris.length, total: Object.values(kec).reduce((a, b) => a + b, 0), kec });
