// Berapa penduduk yang tinggal lebih jauh dari suatu ambang jarak: menurut titik tengah kelurahan dan menurut sel WorldPop.
// Ambang ditetapkan sebelum hasil dilihat: 3 km (jangkauan puskesmas pada SNI) dan 5 km (ambang tutorial OSGeo untuk Sumba).
// Hanya 16 puskesmas kota. Keluaran: data/ringkasan_ambang_jarak.json
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { D, baca, vincenty, muatJaringan } from './pustaka_jarak.mjs';

const pkm = baca('koordinat_puskesmas_diterima.csv').map((p) => ({ lat: +p.lat, lon: +p.lon }));
const { simpulTerdekat, dijkstra } = muatJaringan(fileURLToPath(new URL('../aset/osm_jalan_kota_serang_v2.json', import.meta.url)));
const sambung = pkm.map((p) => simpulTerdekat(p.lat, p.lon));
const dari = sambung.map((s) => dijkstra(s.id));
const lurus = new Map(baca('jarak_kelurahan_puskesmas_terdekat.csv').map((r) => [r.kode_pum, +r.jarak_m]));
const jalan = new Map(baca('jarak_jalan_kelurahan_puskesmas_terdekat.csv').map((r) => [r.kode_pum, +r.jarak_jalan_m]));
const sel = baca('penduduk_worldpop_2025.csv').map((r) => {
    const [lat, lon] = [+r.lat, +r.lon], s = simpulTerdekat(lat, lon);
    return { w: +r.jiwa, kl: lurus.get(r.kode_pum), kj: jalan.get(r.kode_pum), l: Math.min(...pkm.map((p) => vincenty(lat, lon, p.lat, p.lon))), j: Math.min(...dari.map((d, i) => s.d + d[s.id] + sambung[i].d)) };
});
if (sel.some((t) => !(t.kl > 0 && t.kj > 0 && t.l >= 0 && Number.isFinite(t.j)))) throw new Error('Jarak tidak lengkap');
const total = sel.reduce((a, t) => a + t.w, 0);
const bagian = (f) => { const v = sel.filter(f).reduce((a, t) => a + t.w, 0); return { jiwa: Math.round(v), persen: +((100 * v) / total).toFixed(2) }; };
const hitung = (kel, titik) => Object.fromEntries([3000, 5000].map((m) => [m, {
    kelurahan_di_luar: [...(kel === 'kl' ? lurus : jalan).values()].filter((d) => d > m).length,
    menurut_titik_tengah: bagian((t) => t[kel] > m), menurut_sel: bagian((t) => t[titik] > m),
    jauh_tetapi_dihitung_dekat: bagian((t) => t[titik] > m && t[kel] <= m), dekat_tetapi_dihitung_jauh: bagian((t) => t[titik] <= m && t[kel] > m),
}]));
const rerata = (k) => +(sel.reduce((s, t) => s + t.w * t[k], 0) / total).toFixed(1);
const hasil = { total_worldpop: Math.round(total), garis_lurus: hitung('kl', 'l'), lewat_jalan: hitung('kj', 'j'),
    rerata_jarak_penduduk_m: { lurus_titik_tengah: rerata('kl'), lurus_sel: rerata('l'), jalan_titik_tengah: rerata('kj'), jalan_sel: rerata('j') } };
fs.writeFileSync(D + 'ringkasan_ambang_jarak.json', JSON.stringify(hasil, null, 2) + '\n');
console.log(JSON.stringify(hasil, null, 1));