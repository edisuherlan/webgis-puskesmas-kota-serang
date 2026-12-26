// Membagi kota menurut puskesmas terdekat garis lurus dari setiap titik, bukan dari titik tengah kelurahan.
// Hitungan memakai bidang datar lokal dalam meter. Kesesuaiannya dengan jarak MySQL
// diukur di catatan/uji_warna_titik.mjs.
const LINTANG = (-6.12 * Math.PI) / 180;
const M_LINTANG = 111132.954 - 559.822 * Math.cos(2 * LINTANG) + 1.175 * Math.cos(4 * LINTANG);
const M_BUJUR = 111412.84 * Math.cos(LINTANG) - 93.5 * Math.cos(3 * LINTANG) + 0.118 * Math.cos(5 * LINTANG);
const BUJUR_NOL = 106.15;
const LINTANG_NOL = -6.12;

const keMeter = ([lon, lat]) => [(lon - BUJUR_NOL) * M_BUJUR, (lat - LINTANG_NOL) * M_LINTANG];
const keLatLng = ([x, y]) => [y / M_LINTANG + LINTANG_NOL, x / M_BUJUR + BUJUR_NOL];

export function terdekatDariTitik(lat, lon, puskesmas) {
    const [x, y] = keMeter([lon, lat]);
    let hasil = null;
    for (const p of puskesmas) {
        const [px, py] = keMeter([p.lon, p.lat]);
        const jarak_m = Math.hypot(px - x, py - y);
        if (!hasil || jarak_m < hasil.jarak_m) hasil = { kode: p.kode, nama: p.nama, jarak_m };
    }
    return hasil;
}

// Bagian poligon di sisi a*x + b*y <= c.
function potong(poligon, [a, b, c]) {
    const hasil = [];
    for (let i = 0; i < poligon.length; i++) {
        const p = poligon[i];
        const q = poligon[(i + 1) % poligon.length];
        const dp = a * p[0] + b * p[1] - c;
        const dq = a * q[0] + b * q[1] - c;
        if (dp <= 0) hasil.push(p);
        if (dp < 0 !== dq < 0 && dp !== dq) {
            const t = dp / (dp - dq);
            hasil.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
        }
    }
    return hasil;
}

// Titik yang lebih dekat ke p daripada ke q.
const lebihDekat = (p, q) => [2 * (q[0] - p[0]), 2 * (q[1] - p[1]), q[0] ** 2 + q[1] ** 2 - p[0] ** 2 - p[1] ** 2];

function sisiLingkaran([x, y], jari, jumlah = 180) {
    return Array.from({ length: jumlah }, (_, i) => {
        const sudut = (2 * Math.PI * i) / jumlah;
        const a = Math.cos(sudut);
        const b = Math.sin(sudut);
        return [a, b, a * x + b * y + jari];
    });
}

const cincinMeter = (koleksi) => koleksi.features.map((f) => f.geometry.coordinates.map((c) => c.slice(0, -1).map(keMeter)));

/** Poligon per puskesmas dan kelas jarak, urut dari kelas terjauh supaya kelas dekat tergambar di atasnya. */
export function wilayahPuskesmas(koleksi, puskesmas, batasKelas) {
    const titik = puskesmas.map((p) => keMeter([p.lon, p.lat]));
    const kota = cincinMeter(koleksi);
    const hasil = [];
    puskesmas.forEach((p, i) => {
        const sisi = titik.flatMap((q, j) => (j === i ? [] : [lebihDekat(titik[i], q)]));
        let bagian = kota
            .map((cincin) => cincin.map((c) => sisi.reduce(potong, c)).filter((c) => c.length > 2))
            .filter((cincin) => cincin.length);
        for (let kelas = batasKelas.length - 1; kelas >= 0; kelas--) {
            if (Number.isFinite(batasKelas[kelas])) {
                const lingkaran = sisiLingkaran(titik[i], batasKelas[kelas]);
                bagian = bagian
                    .map((cincin) => cincin.map((c) => lingkaran.reduce(potong, c)).filter((c) => c.length > 2))
                    .filter((cincin) => cincin.length);
            }
            if (bagian.length) hasil.push({ kode: p.kode, kelas, poligon: bagian.map((cincin) => cincin.map((c) => c.map(keLatLng))) });
        }
    });
    return hasil.sort((a, b) => b.kelas - a.kelas);
}

function didalam([x, y], cincin) {
    let ya = false;
    for (const c of cincin) {
        for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
            if (c[i][1] > y !== c[j][1] > y && x < ((c[j][0] - c[i][0]) * (y - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) ya = !ya;
        }
    }
    return ya;
}

/** Ruas batas antarwilayah puskesmas yang berada di dalam kota. */
export function batasPuskesmas(koleksi, puskesmas) {
    const titik = puskesmas.map((p) => keMeter([p.lon, p.lat]));
    const kota = cincinMeter(koleksi);
    const JAUH = 60000;
    const hasil = [];
    for (let i = 0; i < titik.length; i++) {
        for (let j = i + 1; j < titik.length; j++) {
            const [a, b] = [titik[i], titik[j]];
            const panjang = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const arah = [-(b[1] - a[1]) / panjang, (b[0] - a[0]) / panjang];
            const tengah = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            let awal = -JAUH;
            let akhir = JAUH;
            for (let k = 0; k < titik.length; k++) {
                if (k === i || k === j) continue;
                const [na, nb, nc] = lebihDekat(a, titik[k]);
                const laju = na * arah[0] + nb * arah[1];
                const sisa = nc - na * tengah[0] - nb * tengah[1];
                if (laju > 0) akhir = Math.min(akhir, sisa / laju);
                else if (laju < 0) awal = Math.max(awal, sisa / laju);
                else if (sisa < 0) akhir = -Infinity;
            }
            if (awal >= akhir) continue;

            const di = (t) => [tengah[0] + t * arah[0], tengah[1] + t * arah[1]];
            const potongan = [awal, akhir];
            for (const cincin of kota) {
                for (const c of cincin) {
                    for (let k = 0, l = c.length - 1; k < c.length; l = k++) {
                        const [dx, dy] = [c[k][0] - c[l][0], c[k][1] - c[l][1]];
                        const [sx, sy] = [c[l][0] - tengah[0], c[l][1] - tengah[1]];
                        const penentu = arah[0] * dy - arah[1] * dx;
                        if (!penentu) continue;
                        const t = (sx * dy - sy * dx) / penentu;
                        const u = (sx * arah[1] - sy * arah[0]) / penentu;
                        if (u >= 0 && u <= 1 && t > awal && t < akhir) potongan.push(t);
                    }
                }
            }
            potongan.sort((x, y) => x - y);
            let mulai = null;
            for (let k = 1; k < potongan.length; k++) {
                const isi = kota.some((cincin) => didalam(di((potongan[k - 1] + potongan[k]) / 2), cincin));
                if (isi && mulai === null) mulai = potongan[k - 1];
                if (mulai !== null && (!isi || k === potongan.length - 1)) {
                    const ujung = isi ? potongan[k] : potongan[k - 1];
                    if (ujung - mulai > 1) hasil.push({ pasangan: [puskesmas[i].kode, puskesmas[j].kode], titik: [keLatLng(di(mulai)), keLatLng(di(ujung))] });
                    mulai = null;
                }
            }
        }
    }
    return hasil;
}
