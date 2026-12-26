// Mengukur kesalahan akibat memakai titik tengah kelurahan sebagai wakil seluruh wilayah.
// Data: batas BIG, 16 puskesmas, jaringan OSM v2. Tidak memerlukan aplikasi yang berjalan.
// Keluaran: data/kesalahan_titik_tengah_per_kelurahan.csv dan data/ringkasan_kesalahan_titik_tengah.json
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { D, RAD, baca, didalam, muatJaringan, vincenty } from './pustaka_jarak.mjs';
import { batasPuskesmas, wilayahPuskesmas } from '../aplikasi/resources/js/wilayah.js';

/* Data */
const pkm = baca('koordinat_puskesmas_diterima.csv').map((p) => ({ kode: p.kode_pkm, nama: p.nama, lat: +p.lat, lon: +p.lon }));
const idx = new Map(pkm.map((p, i) => [p.kode, i]));
const wakil = new Map(baca('titik_wakil_kelurahan.csv').map((r) => [r.kode_pum, { lat: +r.lat_wakil, lon: +r.lon_wakil }]));
const lurus = new Map(baca('jarak_kelurahan_puskesmas_terdekat.csv').map((r) => [r.kode_pum, r]));
const jalan = new Map(baca('jarak_jalan_kelurahan_puskesmas_terdekat.csv').map((r) => [r.kode_pum, r]));
const batas = JSON.parse(fs.readFileSync(D + 'batas_kelurahan_kota_serang_big_juni_2026.geojson', 'utf8'));
const kel = batas.features.map((f) => {
    const kode = f.properties.KDEPUM;
    const c = f.geometry.coordinates[0].map(([x, y]) => [x, y]);
    return { kode, fitur: f, cincin: c, kotak: [Math.min(...c.map((t) => t[0])), Math.min(...c.map((t) => t[1])), Math.max(...c.map((t) => t[0])), Math.max(...c.map((t) => t[1]))], ...wakil.get(kode), L: lurus.get(kode), J: jalan.get(kode) };
});
if (kel.some((k) => !k.L || !k.J || !k.lat || k.fitur.geometry.coordinates.length > 1)) throw new Error('Data kelurahan tidak lengkap atau punya lubang');

/* Jaringan jalan */
const { simpulTerdekat, dijkstra } = muatJaringan(fileURLToPath(new URL('../aset/osm_jalan_kota_serang_v2.json', import.meta.url)));
const sambung = pkm.map((p) => simpulTerdekat(p.lat, p.lon));
const dariPkm = sambung.map((s) => dijkstra(s.id));

const semuaLurus = (lat, lon) => pkm.map((p) => vincenty(lat, lon, p.lat, p.lon));
const semuaJalan = (lat, lon) => { const s = simpulTerdekat(lat, lon); return { s: s.d, d: dariPkm.map((j, i) => s.d + j[s.id] + sambung[i].d) }; };
const argmin = (a) => a.reduce((m, v, i) => (v < a[m] ? i : m), 0);

// Pemeriksaan: hitungan ini harus mengulang hasil 67 titik tengah yang sudah disimpan.
let selisihUlang = 0;
for (const k of kel) {
    const l = semuaLurus(k.lat, k.lon), j = semuaJalan(k.lat, k.lon).d;
    k.pl = argmin(l); k.pj = argmin(j); k.dl = l[k.pl]; k.dj = j[k.pj];
    const u = [...l].sort((a, b) => a - b);
    k.margin = u[1] - u[0];
    k.jari = Math.max(...k.cincin.map(([x, y]) => vincenty(k.lat, k.lon, y, x)));
    if (pkm[k.pl].kode !== k.L.kode_pkm || pkm[k.pj].kode !== k.J.kode_pkm) throw new Error('Tidak mengulang hasil ' + k.kode);
    selisihUlang = Math.max(selisihUlang, Math.abs(k.dl - k.L.jarak_m), Math.abs(k.dj - k.J.jarak_jalan_m));
}

const MLAT = 110574, MLON = 111320 * Math.cos(6.12 * RAD);
const kota = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...kel.map((k) => k.kotak[i])));
function kisi(m) {
    const t = [];
    for (let y = kota[1] + m / 2 / MLAT; y <= kota[3]; y += m / MLAT) for (let x = kota[0] + m / 2 / MLON; x <= kota[2]; x += m / MLON) {
        const k = kel.find((q) => x >= q.kotak[0] && x <= q.kotak[2] && y >= q.kotak[1] && y <= q.kotak[3] && didalam(x, y, q.cincin));
        if (k) t.push([y, x, k]);
    }
    return t;
}
const bulat = (v, n = 1) => +v.toFixed(n);
const kuantil = (a, q) => { const s = [...a].sort((x, y) => x - y); const h = (s.length - 1) * q, i = Math.floor(h); return s[i] + (h - i) * ((s[i + 1] ?? s[i]) - s[i]); };
const rata = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const ringkas = (a) => ({ rerata: bulat(rata(a)), median: bulat(kuantil(a, 0.5)), p90: bulat(kuantil(a, 0.9)), p95: bulat(kuantil(a, 0.95)), maks: bulat(Math.max(...a)) });
const persen = (a, b) => bulat((100 * a) / b, 2);
const kelas = (m) => [1000, 2000, 3000, 5000, Infinity].findIndex((b) => m < b);

/* 1. Kepekatan kisi, garis lurus */
const kepekaan = [50, 100, 200, 400].map((m) => { const t = kisi(m); return { kisi_m: m, titik: t.length, beda_persen: persen(t.filter(([y, x, k]) => argmin(semuaLurus(y, x)) !== k.pl).length, t.length) }; });

/* 2. Luas tepat dari perpotongan poligon, tanpa kisi */
const luas = (cincin) => { let s = 0; for (let i = 0, j = cincin.length - 1; i < cincin.length; j = i++) s += (cincin[j][1] * cincin[i][0] - cincin[i][1] * cincin[j][0]) * 110586 * 110692; return Math.abs(s / 2); };
let luasKota = 0, luasBeda = 0;
for (const k of kel) {
    k.luas = luas(k.cincin.slice(0, -1).map(([x, y]) => [y, x]));
    const w = wilayahPuskesmas({ features: [k.fitur] }, pkm, [Infinity]);
    const cocok = w.filter((q) => q.kode === pkm[k.pl].kode).flatMap((q) => q.poligon).reduce((s, p) => s + luas(p[0]), 0);
    const total = w.flatMap((q) => q.poligon).reduce((s, p) => s + luas(p[0]), 0);
    if (Math.abs(total / k.luas - 1) > 1e-6) throw new Error('Pembagian poligon tidak menutup ' + k.kode);
    k.bedaTepat = 1 - cocok / k.luas;
    luasKota += k.luas; luasBeda += k.luas - cocok;
}

/* 3. Kisi 100 m, garis lurus dan jalan */
const titik = kisi(100).map(([lat, lon, k]) => {
    const l = semuaLurus(lat, lon), { s, d: j } = semuaJalan(lat, lon);
    const pl = argmin(l), pj = argmin(j);
    return { lat, lon, pl, pj, k, s, bl: pl !== k.pl, bj: pj !== k.pj, xl: l[k.pl] - l[pl], xj: j[k.pj] - j[pj], el: k.dl - l[pl], ej: k.dj - j[pj], kl: kelas(k.dl) !== kelas(l[pl]), kj: kelas(k.dj) !== kelas(j[pj]), lj: pl !== pj, dl: l[pl], dj: j[pj], xlj: j[pl] - j[pj] };
});
const n = titik.length;
const bagian = (b, x, e, c, d) => ({
    beda_puskesmas_persen: persen(titik.filter((t) => t[b]).length, n),
    kelurahan_ada_beda: new Set(titik.filter((t) => t[b]).map((t) => t.k)).size,
    jarak_tambahan_pada_titik_beda_m: ringkas(titik.filter((t) => t[b]).map((t) => t[x])),
    selisih_jarak_mutlak_m: ringkas(titik.map((t) => Math.abs(t[e]))),
    selisih_jarak_bertanda_rerata_m: bulat(rata(titik.map((t) => t[e]))),
    beda_kelas_jarak_persen: persen(titik.filter((t) => t[c]).length, n),
    jarak_titik_m: ringkas(titik.map((t) => t[d])),
});

/* 3b. Penduduk: sel WorldPop 2025 sebagai titik asal, diberi bobot jumlah jiwa.
   Angka utama memakai WorldPop apa adanya. Pemeriksaan: tiap kecamatan disesuaikan ke jumlah resmi 2025. */
const resmi = new Map(baca('penduduk_resmi_kecamatan_2025.csv').map((r) => [r.kecamatan, +r.jiwa_2025]));
const kelMenurutKode = new Map(kel.map((k) => [k.kode, k]));
const warga = baca('penduduk_worldpop_2025.csv').map((r) => {
    const [lat, lon, k, w] = [+r.lat, +r.lon, kelMenurutKode.get(r.kode_pum), +r.jiwa];
    const l = semuaLurus(lat, lon), { d: j } = semuaJalan(lat, lon);
    const pl = argmin(l), pj = argmin(j);
    return { k, w, lat, lon, pl, pj, kec: r.kecamatan, bl: pl !== k.pl, bj: pj !== k.pj, xl: l[k.pl] - l[pl], xj: j[k.pj] - j[pj], kl: kelas(k.dl) !== kelas(l[pl]), kj: kelas(k.dj) !== kelas(j[pj]) };
});
const jumlah = (a, f) => a.reduce((s, v) => s + f(v), 0);
const kecWP = {};
for (const t of warga) kecWP[t.kec] = (kecWP[t.kec] ?? 0) + t.w;
for (const t of warga) t.v = (t.w * resmi.get(t.kec)) / kecWP[t.kec];
const kuantilBobot = (a, x, b, q) => { const s = [...a].sort((p, r) => p[x] - r[x]); const batas = q * jumlah(s, (t) => t[b]); let c = 0; for (const t of s) { c += t[b]; if (c >= batas) return t[x]; } return s.at(-1)[x]; };
const wargaBagian = (b, x, c) => Object.fromEntries([['worldpop', 'w'], ['disesuaikan', 'v']].map(([nama, bobot]) => {
    const total = jumlah(warga, (t) => t[bobot]), salah = warga.filter((t) => t[b]);
    return [nama, { jiwa_beda: Math.round(jumlah(salah, (t) => t[bobot])), beda_persen: persen(jumlah(salah, (t) => t[bobot]), total), jarak_tambahan_median_m: bulat(kuantilBobot(salah, x, bobot, 0.5)), jarak_tambahan_p95_m: bulat(kuantilBobot(salah, x, bobot, 0.95)), beda_kelas_jarak_persen: persen(jumlah(warga.filter((t) => t[c]), (t) => t[bobot]), total) }];
}));
const penduduk = {
    sel: warga.length, total_worldpop: Math.round(jumlah(warga, (t) => t.w)), total_resmi: jumlah([...resmi.values()], (v) => v),
    kecamatan: Object.fromEntries([...resmi].map(([k, v]) => [k, { worldpop: Math.round(kecWP[k]), resmi: v, rasio: bulat(kecWP[k] / v, 2) }])),
    garis_lurus: wargaBagian('bl', 'xl', 'kl'), lewat_jalan: wargaBagian('bj', 'xj', 'kj'),
};
/* 3c. Titik tengah berbobot penduduk: rerata koordinat sel WorldPop, sebagai pilihan lain selain centroid poligon. */
let luarPoligon = 0;
for (const k of kel) {
    const t = warga.filter((q) => q.k === k), total = jumlah(t, (q) => q.w);
    const lat = jumlah(t, (q) => q.w * q.lat) / total, lon = jumlah(t, (q) => q.w * q.lon) / total;
    if (!didalam(lon, lat, k.cincin)) luarPoligon++;
    k.wl = argmin(semuaLurus(lat, lon)); k.wj = argmin(semuaJalan(lat, lon).d); k.geser = vincenty(k.lat, k.lon, lat, lon);
}
const berbobot = {
    di_luar_poligon: luarPoligon, pergeseran_m: ringkas(kel.map((k) => k.geser)),
    kelurahan_jawaban_berubah: { lurus: kel.filter((k) => k.wl !== k.pl).length, jalan: kel.filter((k) => k.wj !== k.pj).length },
    penduduk_beda_persen: { lurus: persen(jumlah(warga.filter((t) => t.pl !== t.k.wl), (t) => t.w), penduduk.total_worldpop), jalan: persen(jumlah(warga.filter((t) => t.pj !== t.k.wj), (t) => t.w), penduduk.total_worldpop) },
    titik_kisi_beda_persen: { lurus: persen(titik.filter((t) => t.pl !== t.k.wl).length, n), jalan: persen(titik.filter((t) => t.pj !== t.k.wj).length, n) },
};
for (const k of kel) {
    const t = warga.filter((q) => q.k === k), total = jumlah(t, (q) => q.w);
    k.jiwa = total; k.jiwaBl = jumlah(t.filter((q) => q.bl), (q) => q.w); k.jiwaBj = jumlah(t.filter((q) => q.bj), (q) => q.w);
}

/* 4. Syarat aman: jika selisih dua puskesmas terdekat dari titik tengah >= 2 x jari-jari, tidak ada titik yang salah */
for (const k of kel) {
    const t = titik.filter((q) => q.k === k);
    k.n = t.length;
    k.bl = t.filter((q) => q.bl).length / t.length;
    k.bj = t.filter((q) => q.bj).length / t.length;
    k.mae = rata(t.map((q) => Math.abs(q.el)));
    k.rasio = k.margin / (2 * k.jari);
}
const peringkat = (a) => { const s = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = []; for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j][0] === s[i][0]) j++; for (let q = i; q < j; q++) r[s[q][1]] = (i + j - 1) / 2; i = j; } return r; };
const spearman = (a, b) => { const [p, q] = [peringkat(a), peringkat(b)], [mp, mq] = [rata(p), rata(q)]; return bulat(p.reduce((s, v, i) => s + (v - mp) * (q[i] - mq), 0) / Math.sqrt(p.reduce((s, v) => s + (v - mp) ** 2, 0) * q.reduce((s, v) => s + (v - mq) ** 2, 0)), 3); };
const aman = kel.filter((k) => k.rasio >= 1);
if (aman.some((k) => k.bedaTepat > 1e-9)) throw new Error('Syarat aman dilanggar');
const tepat = kel.map((k) => k.bedaTepat);

/* 5. Waktu pembagian wilayah */
const koleksi = { features: kel.map((k) => k.fitur) };
const waktu = [];
for (let i = 0; i < 55; i++) { const a = performance.now(); wilayahPuskesmas(koleksi, pkm, [1000, 2000, 3000, 5000, Infinity]); batasPuskesmas(koleksi, pkm); if (i >= 5) waktu.push(performance.now() - a); }

const hasil = {
    titik_kisi_100_m: n,
    luas_kota_km2: bulat(luasKota / 1e6, 2),
    pengulangan_67_titik_selisih_maks_m: bulat(selisihUlang, 3),
    kepekaan_kisi: kepekaan,
    luas_beda_tepat_persen: persen(luasBeda, luasKota),
    luas_beda_tepat_km2: bulat(luasBeda / 1e6, 2),
    kelurahan_luas_beda_lebih_dari_nol: kel.filter((k) => k.bedaTepat > 1e-9).length,
    kelurahan_luas_beda_minimal: Object.fromEntries([0.1, 0.25, 0.5].map((b) => [`${b * 100}%`, kel.filter((k) => k.bedaTepat >= b).length])),
    garis_lurus: bagian('bl', 'xl', 'el', 'kl', 'dl'),
    lewat_jalan: bagian('bj', 'xj', 'ej', 'kj', 'dj'),
    penduduk,
    titik_tengah_berbobot_penduduk: berbobot,
    lurus_banding_jalan_per_titik: { beda_puskesmas_persen: persen(titik.filter((t) => t.lj).length, n), jarak_jalan_tambahan_jika_ikut_garis_lurus_m: ringkas(titik.filter((t) => t.lj).map((t) => t.xlj)), median_rasio_jalan_lurus: bulat(kuantil(titik.map((t) => t.dj / t.dl), 0.5), 2) },
    sambungan_titik_ke_jalan_m: ringkas(titik.map((t) => t.s)),
    // Pemeriksaan tambahan sesudah hasil utama dilihat: hanya titik yang dekat simpul jalan.
    titik_dekat_jalan: [100, 200].map((m) => { const t = titik.filter((q) => q.s <= m); return { sambungan_maks_m: m, titik: t.length, bagian_titik_persen: persen(t.length, n), beda_lurus_persen: persen(t.filter((q) => q.bl).length, t.length), beda_jalan_persen: persen(t.filter((q) => q.bj).length, t.length) }; }),
    syarat_aman: { kelurahan_memenuhi: aman.length, kelurahan_tidak_memenuhi: kel.length - aman.length, tidak_memenuhi_dan_ada_beda: kel.filter((k) => k.rasio < 1 && k.bedaTepat > 1e-9).length },
    korelasi_spearman_dengan_luas_beda: { rasio_margin_jari: spearman(kel.map((k) => k.rasio), tepat), margin: spearman(kel.map((k) => k.margin), tepat), luas: spearman(kel.map((k) => k.luas), tepat), jarak_titik_tengah: spearman(kel.map((k) => k.dl), tepat) },
    waktu_pembagian_wilayah_ms: { pengulangan: waktu.length, median: bulat(kuantil(waktu, 0.5)), p95: bulat(kuantil(waktu, 0.95)) },
};
fs.writeFileSync(D + 'ringkasan_kesalahan_titik_tengah.json', JSON.stringify(hasil, null, 2) + '\n');
kel.sort((a, b) => b.bedaTepat - a.bedaTepat);
fs.writeFileSync(D + 'kesalahan_titik_tengah_per_kelurahan.csv', ['kode_pum,kecamatan,kelurahan,luas_km2,puskesmas_titik_tengah,jarak_titik_tengah_m,margin_m,jari_m,rasio_margin_2jari,luas_beda_persen,titik_kisi,beda_kisi_lurus_persen,beda_kisi_jalan_persen,selisih_mutlak_rerata_m,jiwa_worldpop,jiwa_beda_lurus,jiwa_beda_jalan',
    ...kel.map((k) => [k.kode, k.L.kecamatan, k.L.kelurahan, (k.luas / 1e6).toFixed(3), pkm[k.pl].nama, k.dl.toFixed(1), k.margin.toFixed(1), k.jari.toFixed(1), k.rasio.toFixed(3), (100 * k.bedaTepat).toFixed(2), k.n, (100 * k.bl).toFixed(2), (100 * k.bj).toFixed(2), k.mae.toFixed(1), Math.round(k.jiwa), Math.round(k.jiwaBl), Math.round(k.jiwaBj)].join(','))].join('\n') + '\n');
fs.writeFileSync(D + 'titik_kisi_100_m.csv', ['lat,lon,kode_pum,pkm_lurus,jarak_lurus_m,pkm_jalan,jarak_jalan_m,sambungan_m,beda_lurus,beda_jalan',
    ...titik.map((t) => [t.lat.toFixed(6), t.lon.toFixed(6), t.k.kode, pkm[t.pl].kode, t.dl.toFixed(1), pkm[t.pj].kode, t.dj.toFixed(1), t.s.toFixed(1), +t.bl, +t.bj].join(','))].join('\n') + '\n');
console.log(JSON.stringify(hasil, null, 1));
console.table(kel.slice(0, 12).map((k) => ({ kel: k.L.kelurahan, kec: k.L.kecamatan, km2: bulat(k.luas / 1e6, 2), margin: bulat(k.margin), jari: bulat(k.jari), rasio: bulat(k.rasio, 2), tepat: persen(k.bedaTepat, 1), jalan: persen(k.bj, 1) })));
