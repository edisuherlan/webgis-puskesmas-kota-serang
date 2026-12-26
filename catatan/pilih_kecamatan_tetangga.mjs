// Kecamatan di luar Kota Serang yang mungkin memuat puskesmas lebih dekat bagi sebuah titik di kota.
// Dasar: jarak titik kisi ke poligon kecamatan < jarak titik itu ke puskesmas kota terdekat, memakai yang lebih besar
// antara garis lurus dan lewat jalan. Jarak jalan tidak pernah lebih pendek dari garis lurus, jadi saringan ini berlaku untuk kedua ukuran.
// Argumen: folder berisi unduhan BIG big_<kabupaten>_<offset>.json. Keluaran: data/kecamatan_tetangga.csv dan data/batas_kecamatan_tetangga.json
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const T = process.argv[2].replace(/\\/g, '/') + '/', D = fileURLToPath(new URL('../data/', import.meta.url));
const fitur = fs.readdirSync(T).filter((f) => /^big_.*_\d+\.json$/.test(f)).flatMap((f) => JSON.parse(fs.readFileSync(T + f, 'utf8')).features ?? []);
const kec = new Map();
for (const f of fitur) {
    const p = f.properties, k = `${p.WADMKK}|${p.WADMKC}`;
    if (!kec.has(k)) kec.set(k, []);
    const poli = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const c of poli) kec.get(k).push({ desa: p.WADMKD, kode: p.KDEPUM, cincin: c[0].map(([x, y]) => [x, y]) });
}
const [, ...b] = fs.readFileSync(D + 'titik_kisi_100_m.csv', 'utf8').trim().split(/\r?\n/).map((l) => l.split(','));
const X = 111320 * Math.cos((6.12 * Math.PI) / 180), Y = 110574;
const titik = b.map((r) => [+r[1] * X, +r[0] * Y, Math.max(+r[4], +r[6])]);
const jarakRuas = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0; return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
const hasil = [];
for (const [k, daftar] of kec) {
    let n = 0, dekat = Infinity;
    const cincin = daftar.map((d) => d.cincin.map(([x, y]) => [x * X, y * Y]));
    const kotak = cincin.map((c) => [Math.min(...c.map((t) => t[0])), Math.min(...c.map((t) => t[1])), Math.max(...c.map((t) => t[0])), Math.max(...c.map((t) => t[1]))]);
    for (const [x, y, d1] of titik) {
        let kena = false;
        for (let i = 0; i < cincin.length; i++) {
            const q = kotak[i];
            if (Math.hypot(Math.max(q[0] - x, 0, x - q[2]), Math.max(q[1] - y, 0, y - q[3])) >= Math.min(Math.max(d1, dekat), 1e9)) continue;
            const c = cincin[i];
            for (let j = 1; j < c.length; j++) { const d = jarakRuas(x, y, c[j - 1][0], c[j - 1][1], c[j][0], c[j][1]); if (d < dekat) dekat = d; if (d < d1) kena = true; }
        }
        if (kena) n++;
    }
    hasil.push({ kabupaten: k.split('|')[0], kecamatan: k.split('|')[1], jarak_terdekat_ke_kota_m: Math.round(dekat), titik_mungkin: n });
}
hasil.sort((a, b) => b.titik_mungkin - a.titik_mungkin || a.jarak_terdekat_ke_kota_m - b.jarak_terdekat_ke_kota_m);
fs.writeFileSync(D + 'kecamatan_tetangga.csv', ['kabupaten,kecamatan,jarak_terdekat_ke_kota_m,titik_mungkin', ...hasil.map((h) => Object.values(h).join(','))].join('\n') + '\n');
fs.writeFileSync(D + 'batas_kecamatan_tetangga.json', JSON.stringify(Object.fromEntries(hasil.filter((h) => h.titik_mungkin).map((h) => [`${h.kabupaten}|${h.kecamatan}`, kec.get(`${h.kabupaten}|${h.kecamatan}`)]))));
console.table(hasil.slice(0, 26));