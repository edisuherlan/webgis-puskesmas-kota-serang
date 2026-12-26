// Pemeriksaan batas kota: apa yang berubah jika puskesmas di luar Kota Serang ikut dihitung.
// Hasil utama tetap 16 puskesmas kota. Aturan ini ditetapkan sebelum hasil pemeriksaan dilihat.
// Jalankan sesudah saring_puskesmas_tetangga.mjs. Keluaran: data/ringkasan_batas_kota.json dan data/titik_kisi_batas_kota.csv
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { D, baca, muatJaringan, vincenty } from './pustaka_jarak.mjs';

const angka = (p) => ({ kode: p.kode_pkm, nama: p.nama, lat: +p.lat, lon: +p.lon });
const kota = baca('koordinat_puskesmas_diterima.csv').map(angka);
const luar = baca('puskesmas_tetangga.csv').filter((p) => +p.titik_mungkin_jalan || +p.titik_lebih_dekat_lurus).map((p) => ({ ...angka(p), kabupaten: p.kabupaten }));
const pkm = [...kota, ...luar], N = kota.length;
const J = muatJaringan(fileURLToPath(new URL('../aset/osm_jalan_sekitar_kota.json', import.meta.url)));
const sambung = pkm.map((p) => J.simpulTerdekat(p.lat, p.lon));
const dari = sambung.map((s) => J.dijkstra(s.id));
const jarak = (lat, lon) => { const s = J.simpulTerdekat(lat, lon); return { l: pkm.map((p) => vincenty(lat, lon, p.lat, p.lon)), j: dari.map((d, i) => s.d + d[s.id] + sambung[i].d) }; };
const argmin = (a) => a.reduce((m, v, i) => (v < a[m] ? i : m), 0);
const jawab = (lat, lon) => { const { l, j } = jarak(lat, lon); return { l, j, kl: argmin(l.slice(0, N)), kj: argmin(j.slice(0, N)), sl: argmin(l), sj: argmin(j) }; };

const wakil = new Map(baca('titik_wakil_kelurahan.csv').map((r) => [r.kode_pum, { nama: r.kelurahan, ...jawab(+r.lat_wakil, +r.lon_wakil) }]));
const olah = (lat, lon, kode, w) => { const a = jawab(lat, lon), k = wakil.get(kode); return { lat, lon, kode, w, a, k }; };
const titik = baca('titik_kisi_100_m.csv').map((r) => olah(+r.lat, +r.lon, r.kode_pum, 1));
const warga = baca('penduduk_worldpop_2025.csv').map((r) => olah(+r.lat, +r.lon, r.kode_pum, +r.jiwa));

const bagian = (a, f) => { const t = a.reduce((s, v) => s + v.w, 0); return +((100 * a.filter(f).reduce((s, v) => s + v.w, 0)) / t).toFixed(2); };
const median = (a, x) => { const s = [...a].sort((p, r) => x(p) - x(r)); const batas = 0.5 * s.reduce((q, v) => q + v.w, 0); let c = 0; for (const t of s) { c += t.w; if (c >= batas) return +x(t).toFixed(1); } return null; };
const ukur = (s, m, k) => Object.fromEntries([['titik', titik], ['penduduk', warga]].map(([nama, a]) => {
    const diLuar = (t) => t.a[s] >= N;
    return [nama, {
        terdekat_di_luar_kota_persen: bagian(a, diLuar),
        jumlah_di_luar: Math.round(a.filter(diLuar).reduce((q, v) => q + v.w, 0)),
        jarak_lebih_pendek_median_m: median(a.filter(diLuar), (t) => t.a[m][t.a[k]] - t.a[m][t.a[s]]),
        salah_titik_tengah_kota_saja_persen: bagian(a, (t) => t.a[k] !== t.k[k]),
        salah_titik_tengah_dengan_luar_persen: bagian(a, (t) => t.a[s] !== t.k[s]),
        jarak_tambahan_dengan_luar_median_m: median(a.filter((t) => t.a[s] !== t.k[s]), (t) => t.a[m][t.k[s]] - t.a[m][t.a[s]]),
    }];
}));
const hitung = (s) => Object.fromEntries(luar.map((p, i) => [p.nama, titik.filter((t) => t.a[s] === N + i).length]).filter(([, v]) => v).sort((a, b) => b[1] - a[1]));
const berubah = (s, k) => [...wakil.values()].filter((v) => v[s] !== v[k]).map((v) => `${v.nama}: ${pkm[v[k]].nama} -> ${pkm[v[s]].nama}`);
const kelDiLuar = (s) => new Set(titik.filter((t) => t.a[s] >= N).map((t) => t.kode)).size;
// Pengaruh jaringan yang lebih luas pada jarak jalan ke puskesmas kota.
const lama = baca('titik_kisi_100_m.csv');
const beda = lama.map((r, i) => +r.jarak_jalan_m - titik[i].a.j[titik[i].a.kj]);
// Margin dan syarat aman jika puskesmas luar ikut dihitung, garis lurus.
const batas = JSON.parse(fs.readFileSync(D + 'batas_kelurahan_kota_serang_big_juni_2026.geojson', 'utf8'));
const pusat = new Map(baca('titik_wakil_kelurahan.csv').map((r) => [r.kode_pum, r]));
const aman = batas.features.filter((f) => { const c = pusat.get(f.properties.KDEPUM); const r = Math.max(...f.geometry.coordinates[0].map(([x, y]) => vincenty(+c.lat_wakil, +c.lon_wakil, y, x))); const u = [...wakil.get(f.properties.KDEPUM).l].sort((a, b) => a - b); return u[1] - u[0] >= 2 * r; }).map((f) => f.properties.WADMKD);

const hasil = {
    puskesmas_luar_diperiksa: baca('puskesmas_tetangga.csv').length, puskesmas_luar_dihitung: luar.length,
    jaringan: { ruas: J.ruas, simpul: J.simpul, bagian_komponen_utama: +J.bagian_komponen_utama.toFixed(4) },
    sambungan_puskesmas_luar_terjauh_m: +Math.max(...sambung.slice(N).map((s) => s.d)).toFixed(1),
    pengaruh_jaringan_luas: { titik_jarak_berkurang_lebih_1_m: beda.filter((v) => v > 1).length, pengurangan_terbesar_m: +Math.max(...beda).toFixed(1), titik_jarak_bertambah_lebih_1_m: beda.filter((v) => v < -1).length },
    garis_lurus: { ...ukur('sl', 'l', 'kl'), kelurahan_memuat_titik_di_luar: kelDiLuar('sl'), titik_menurut_puskesmas: hitung('sl'), titik_tengah_berubah: berubah('sl', 'kl') },
    lewat_jalan: { ...ukur('sj', 'j', 'kj'), kelurahan_memuat_titik_di_luar: kelDiLuar('sj'), titik_menurut_puskesmas: hitung('sj'), titik_tengah_berubah: berubah('sj', 'kj') },
    syarat_aman_dengan_luar: aman,
};
fs.writeFileSync(D + 'ringkasan_batas_kota.json', JSON.stringify(hasil, null, 2) + '\n');
fs.writeFileSync(D + 'titik_kisi_batas_kota.csv', ['lat,lon,kode_pum,pkm_lurus_semua,pkm_jalan_semua,lurus_di_luar,jalan_di_luar', ...titik.map((t) => [t.lat, t.lon, t.kode, pkm[t.a.sl].kode, pkm[t.a.sj].kode, +(t.a.sl >= N), +(t.a.sj >= N)].join(','))].join('\n') + '\n');
console.log(JSON.stringify(hasil, null, 1));