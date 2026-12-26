// Pemeriksaan ketelitian koordinat: setiap puskesmas digeser 100 m ke arah acak, 200 ulangan, garis lurus.
// 100 m adalah ambang beda sumber pada audit data. Keluaran: data/ringkasan_geser_koordinat.json
import fs from 'node:fs';
import { wilayahPuskesmas } from '../aplikasi/resources/js/wilayah.js';
import { D, RAD, baca, vincenty } from './pustaka_jarak.mjs';

const GESER = 100, ULANG = 200;
let benih = 20261226;
const acak = () => { benih = (benih + 0x6d2b79f5) | 0; let t = Math.imul(benih ^ (benih >>> 15), 1 | benih); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const asli = baca('koordinat_puskesmas_diterima.csv').map((p) => ({ kode: p.kode_pkm, nama: p.nama, lat: +p.lat, lon: +p.lon }));
const pusat = new Map(baca('titik_wakil_kelurahan.csv').map((r) => [r.kode_pum, [+r.lat_wakil, +r.lon_wakil]]));
const fitur = JSON.parse(fs.readFileSync(D + 'batas_kelurahan_kota_serang_big_juni_2026.geojson', 'utf8')).features;
const X = 111320 * Math.cos(6.12 * RAD), Y = 110574;
const warga = baca('penduduk_worldpop_2025.csv').map((r) => [+r.lon * X, +r.lat * Y, r.kode_pum, +r.jiwa]);
const totalWarga = warga.reduce((s, t) => s + t[3], 0);
const luas = (c) => { let s = 0; for (let i = 0, j = c.length - 1; i < c.length; j = i++) s += c[j][1] * c[i][0] - c[i][1] * c[j][0]; return Math.abs(s / 2); };

function hitung(pkm) {
    const jawab = new Map([...pusat].map(([k, [lat, lon]]) => [k, pkm.map((p, i) => [vincenty(lat, lon, p.lat, p.lon), i]).sort((a, b) => a[0] - b[0])[0][1]]));
    let total = 0, cocok = 0;
    for (const f of fitur) for (const w of wilayahPuskesmas({ features: [f] }, pkm, [Infinity])) { const l = w.poligon.reduce((s, p) => s + luas(p[0]), 0); total += l; if (w.kode === pkm[jawab.get(f.properties.KDEPUM)].kode) cocok += l; }
    const q = pkm.map((p) => [p.lon * X, p.lat * Y]);
    let salah = 0;
    for (const [x, y, k, w] of warga) { let m = 0, d = Infinity; for (let i = 0; i < q.length; i++) { const e = (q[i][0] - x) ** 2 + (q[i][1] - y) ** 2; if (e < d) { d = e; m = i; } } if (m !== jawab.get(k)) salah += w; }
    return { luas: 100 * (1 - cocok / total), penduduk: (100 * salah) / totalWarga, jawab };
}
const dasar = hitung(asli);
const h = Array.from({ length: ULANG }, () => hitung(asli.map((p) => { const a = 2 * Math.PI * acak(); return { ...p, lat: p.lat + (GESER * Math.sin(a)) / Y, lon: p.lon + (GESER * Math.cos(a)) / X }; })));
const r = (a) => { const s = [...a].sort((x, y) => x - y); return { terkecil: +s[0].toFixed(2), median: +((s[ULANG / 2 - 1] + s[ULANG / 2]) / 2).toFixed(2), terbesar: +s.at(-1).toFixed(2) }; };
// Titik OSM yang juga memuat puskesmas, dibandingkan dengan titik Google Maps yang dipakai.
const osm = [['Walantaka', -6.1576466, 106.221739, 'way 1317060660'], ['Cikeusal', -6.2187079, 106.2422859, 'way 1317056742'], ['Kibin', -6.1514759, 106.3118993, 'node 11366640060'], ['Cibeber', -6.037797, 106.0706354, 'way 530185915']];
const maps = [...asli, ...baca('puskesmas_tetangga.csv').map((p) => ({ nama: p.nama, lat: +p.lat, lon: +p.lon }))];
const hasil = {
    geser_m: GESER, ulangan: ULANG, dasar: { luas_beda_persen: +dasar.luas.toFixed(2), penduduk_beda_persen: +dasar.penduduk.toFixed(2) },
    luas_beda_persen: r(h.map((x) => x.luas)), penduduk_beda_persen: r(h.map((x) => x.penduduk)),
    kelurahan_jawaban_titik_tengah_berubah_terbanyak: Math.max(...h.map((x) => [...x.jawab].filter(([k, v]) => v !== dasar.jawab.get(k)).length)),
    banding_osm_m: osm.map(([nama, lat, lon, objek]) => { const p = maps.find((q) => q.nama === nama); return { nama, objek, jarak_m: +vincenty(lat, lon, p.lat, p.lon).toFixed(1) }; }),
};
fs.writeFileSync(D + 'ringkasan_geser_koordinat.json', JSON.stringify(hasil, null, 2) + '\n');
console.log(JSON.stringify(hasil, null, 1));