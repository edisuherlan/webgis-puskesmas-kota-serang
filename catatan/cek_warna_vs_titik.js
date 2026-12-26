// Mengukur seberapa sering puskesmas terdekat dari sebuah titik berbeda dengan
// puskesmas yang menentukan warna kelurahannya (dihitung dari titik tengah).
// Contoh titik: kisi 100 m di dalam batas kelurahan. Aplikasi harus sedang berjalan.
const DASAR = process.argv[2] || 'http://127.0.0.1:8099';
const LANGKAH_M = 100;
const LAT0 = -6.12;
const MLAT = 110574;
const MLON = 111320 * Math.cos((LAT0 * Math.PI) / 180);

const ambil = async (jalur) => (await fetch(DASAR + jalur)).json();

function didalam([x, y], cincin) {
    let hasil = false;
    for (let i = 0, j = cincin.length - 1; i < cincin.length; j = i++) {
        const [xi, yi] = cincin[i];
        const [xj, yj] = cincin[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hasil = !hasil;
    }
    return hasil;
}

(async () => {
    const kel = await ambil('/api/kelurahan');
    const mentah = await ambil('/api/puskesmas');
    const daftar = mentah.features
        ? mentah.features.map((f) => ({ ...f.properties, kode: f.properties.kode ?? f.id, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }))
        : (mentah.data ?? mentah);
    const pkm = daftar.map((p) => ({ kode: String(p.kode), nama: p.nama, lat: +p.lat, lon: +(p.lon ?? p.lng) }));
    if (pkm.length !== 16 || pkm.some((p) => !Number.isFinite(p.lat + p.lon))) throw new Error('Format puskesmas tidak dikenali: ' + JSON.stringify(daftar[0]));

    let total = 0;
    let beda = 0;
    const baris = [];
    for (const f of kel.features) {
        const cincin = f.geometry.coordinates;
        const xs = cincin[0].map((t) => t[0]);
        const ys = cincin[0].map((t) => t[1]);
        let n = 0;
        let b = 0;
        const lain = {};
        for (let y = Math.min(...ys); y <= Math.max(...ys); y += LANGKAH_M / MLAT) {
            for (let x = Math.min(...xs); x <= Math.max(...xs); x += LANGKAH_M / MLON) {
                if (!didalam([x, y], cincin[0]) || cincin.slice(1).some((c) => didalam([x, y], c))) continue;
                n++;
                let dekat = null;
                for (const p of pkm) {
                    const d = Math.hypot((p.lon - x) * MLON, (p.lat - y) * MLAT);
                    if (!dekat || d < dekat.d) dekat = { d, p };
                }
                if (dekat.p.kode !== String(f.properties.geodesik.kode_puskesmas)) {
                    b++;
                    lain[dekat.p.nama] = (lain[dekat.p.nama] || 0) + 1;
                }
            }
        }
        total += n;
        beda += b;
        baris.push({ kelurahan: f.properties.nama, kecamatan: f.properties.kecamatan, warna: f.properties.geodesik.puskesmas, titik: n, beda_persen: +((100 * b) / n).toFixed(1), lain: Object.keys(lain).join(', ') });
    }
    baris.sort((a, b) => b.beda_persen - a.beda_persen);
    console.table(baris.slice(0, 15));
    console.log('TITIK', total, 'BEDA', beda, 'PERSEN', ((100 * beda) / total).toFixed(1));
    console.log('KELURAHAN_ADA_BEDA', baris.filter((r) => r.beda_persen > 0).length, 'DARI', baris.length);
    console.log('CURUG', JSON.stringify(baris.filter((r) => r.warna === 'Curug')));
})();
