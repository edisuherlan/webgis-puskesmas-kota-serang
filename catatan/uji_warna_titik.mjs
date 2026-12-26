// Menguji apakah warna peta "Garis lurus" sama dengan jawaban klik.
// 1. Titik acak dibandingkan dengan /api/terdekat (MySQL).
// 2. Poligon warna yang menutup titik dibandingkan dengan jawaban yang sama, termasuk kelas jaraknya.
// Aplikasi harus sedang berjalan.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { terdekatDariTitik, wilayahPuskesmas } from '../aplikasi/resources/js/wilayah.js';

const DASAR = process.argv[2] || 'http://127.0.0.1:8099';
const JUMLAH = +(process.argv[3] || 500);
const BATAS = [1000, 2000, 3000, 5000, Infinity];
const ambil = async (jalur) => (await fetch(DASAR + jalur)).json();

let biji = 20261226;
const acak = () => (biji = (biji * 1664525 + 1013904223) >>> 0) / 2 ** 32;

const didalam = (lat, lon, cincin) => {
    let ya = false;
    for (const c of cincin) {
        for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
            const [yi, xi] = c[i];
            const [yj, xj] = c[j];
            if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) ya = !ya;
        }
    }
    return ya;
};

const koleksi = await ambil('/api/kelurahan');
const puskesmas = (await ambil('/api/puskesmas')).data;
const wilayah = wilayahPuskesmas(koleksi, puskesmas, BATAS);
const kota = koleksi.features.map((f) => f.geometry.coordinates.map((c) => c.map(([x, y]) => [y, x])));
const semua = kota.flat(2);
const [y0, y1] = [Math.min(...semua.map((t) => t[0])), Math.max(...semua.map((t) => t[0]))];
const [x0, x1] = [Math.min(...semua.map((t) => t[1])), Math.max(...semua.map((t) => t[1]))];

let n = 0;
let bedaPuskesmas = 0;
let bedaWarna = 0;
let bedaKelas = 0;
let selisih = 0;
while (n < JUMLAH) {
    const lat = +(y0 + acak() * (y1 - y0)).toFixed(6);
    const lon = +(x0 + acak() * (x1 - x0)).toFixed(6);
    if (!kota.some((c) => didalam(lat, lon, c))) continue;
    const api = await ambil(`/api/terdekat?lat=${lat}&lon=${lon}`);
    if (!api.puskesmas) continue;
    n++;
    const utama = api.puskesmas[0];
    const lokal = terdekatDariTitik(lat, lon, puskesmas);
    // Poligon terakhir yang menutup titik adalah yang terlihat.
    const warna = wilayah.filter((w) => w.poligon.some((c) => didalam(lat, lon, c))).at(-1);
    const catat = (jenis) => console.log(jenis, lat, lon, utama.nama, utama.jarak_m, 'kedua', api.puskesmas[1].jarak_m);
    selisih = Math.max(selisih, Math.abs(lokal.jarak_m - utama.jarak_m));
    if (lokal.kode !== utama.kode) { bedaPuskesmas++; catat('PUSKESMAS'); }
    if (warna?.kode !== utama.kode) { bedaWarna++; catat('WARNA'); }
    else if (warna.kelas !== BATAS.findIndex((b) => utama.jarak_m < b)) { bedaKelas++; catat('KELAS'); }
}
console.log({ titik: n, bedaPuskesmas, bedaWarna, bedaKelas, selisihJarakTerbesarM: +selisih.toFixed(2) });

let bedaTengah = 0;
for (const { properties: p } of koleksi.features) {
    const t = terdekatDariTitik(p.titik_wakil.lat, p.titik_wakil.lon, puskesmas);
    if (t.kode !== p.geodesik.kode_puskesmas) bedaTengah++;
}
console.log({ kelurahan: koleksi.features.length, bedaDiTitikTengah: bedaTengah });
fs.writeFileSync(fileURLToPath(new URL('../data/ringkasan_uji_warna_titik.json', import.meta.url)), JSON.stringify({ waktu_uji: new Date().toISOString(), biji_acak: 20261226, titik: n, beda_puskesmas: bedaPuskesmas, beda_warna: bedaWarna, beda_kelas_jarak: bedaKelas, selisih_jarak_terbesar_m: +selisih.toFixed(2), kelurahan: koleksi.features.length, beda_di_titik_tengah: bedaTengah }, null, 2) + '\n');
