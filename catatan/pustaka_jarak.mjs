// Fungsi bersama: baca CSV, jarak Vincenty, jaringan jalan OSM, dan Dijkstra.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const D = fileURLToPath(new URL('../data/', import.meta.url));
export const RAD = Math.PI / 180;
export const baca = (f) => {
    const [k, ...b] = fs.readFileSync(D + f, 'utf8').trim().split(/\r?\n/).map((l) => l.split(','));
    return b.map((r) => Object.fromEntries(k.map((n, i) => [n, r[i]])));
};

export function vincenty(lat1, lon1, lat2, lon2) {
    const a = 6378137, f = 1 / 298.257223563, b = (1 - f) * a;
    const U1 = Math.atan((1 - f) * Math.tan(lat1 * RAD)), U2 = Math.atan((1 - f) * Math.tan(lat2 * RAD));
    const L = (lon2 - lon1) * RAD;
    const [s1, c1, s2, c2] = [Math.sin(U1), Math.cos(U1), Math.sin(U2), Math.cos(U2)];
    let l = L, lp, sS, cS, sg, sA, c2A, cM, n = 0;
    do {
        const sl = Math.sin(l), cl = Math.cos(l);
        sS = Math.sqrt((c2 * sl) ** 2 + (c1 * s2 - s1 * c2 * cl) ** 2);
        if (!sS) return 0;
        cS = s1 * s2 + c1 * c2 * cl;
        sg = Math.atan2(sS, cS);
        sA = (c1 * c2 * sl) / sS;
        c2A = 1 - sA ** 2;
        cM = c2A ? cS - (2 * s1 * s2) / c2A : 0;
        const C = (f / 16) * c2A * (4 + f * (4 - 3 * c2A));
        lp = l;
        l = L + (1 - C) * f * sA * (sg + C * sS * (cM + C * cS * (-1 + 2 * cM ** 2)));
    } while (Math.abs(l - lp) > 1e-12 && ++n < 100);
    const u = (c2A * (a ** 2 - b ** 2)) / b ** 2;
    const A = 1 + (u / 16384) * (4096 + u * (-768 + u * (320 - 175 * u)));
    const B = (u / 1024) * (256 + u * (-128 + u * (74 - 47 * u)));
    return b * A * (sg - B * sS * (cM + (B / 4) * (cS * (-1 + 2 * cM ** 2) - (B / 6) * cM * (-3 + 4 * sS ** 2) * (-3 + 4 * cM ** 2))));
}

export function didalam(x, y, c) {
    let ya = false;
    for (let i = 0, j = c.length - 1; i < c.length; j = i++) if (c[i][1] > y !== c[j][1] > y && x < ((c[j][0] - c[i][0]) * (y - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) ya = !ya;
    return ya;
}

/** Memuat jaringan jalan. Aturannya sama dengan hitung_jarak_jalan.js: dua arah, titik disambungkan ke simpul terdekat pada komponen terbesar. */
export function muatJaringan(berkas) {
    const osm = JSON.parse(fs.readFileSync(berkas, 'utf8'));
    const nomor = new Map();
    const NL = [], NB = [], tetangga = [];
    for (const w of osm.elements) {
        if (w.type !== 'way' || !w.nodes || !w.geometry || w.nodes.length !== w.geometry.length) continue;
        const id = w.nodes.map((n, i) => {
            if (!nomor.has(n)) { nomor.set(n, NL.length); NL.push(w.geometry[i].lat); NB.push(w.geometry[i].lon); tetangga.push([]); }
            return nomor.get(n);
        });
        for (let i = 1; i < id.length; i++) {
            const [a, b] = [id[i - 1], id[i]];
            const d = vincenty(NL[a], NB[a], NL[b], NB[b]);
            tetangga[a].push(b, d);
            tetangga[b].push(a, d);
        }
    }
    const komponen = new Int32Array(NL.length).fill(-1);
    const ukuran = [];
    for (let i = 0; i < NL.length; i++) {
        if (komponen[i] >= 0) continue;
        const tumpuk = [i]; komponen[i] = ukuran.length; let n = 0;
        while (tumpuk.length) { const v = tumpuk.pop(); n++; for (let k = 0; k < tetangga[v].length; k += 2) if (komponen[tetangga[v][k]] < 0) { komponen[tetangga[v][k]] = ukuran.length; tumpuk.push(tetangga[v][k]); } }
        ukuran.push(n);
    }
    const utama = ukuran.indexOf(Math.max(...ukuran));
    const SEL = 0.002;
    const petak = new Map();
    NL.forEach((lat, i) => { if (komponen[i] === utama) { const k = `${Math.floor(NB[i] / SEL)},${Math.floor(lat / SEL)}`; if (!petak.has(k)) petak.set(k, []); petak.get(k).push(i); } });
    function simpulTerdekat(lat, lon) {
        const [cx, cy] = [Math.floor(lon / SEL), Math.floor(lat / SEL)];
        let id = -1, d = Infinity;
        for (let r = 0; r < 60; r++) {
            for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) {
                if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
                for (const i of petak.get(`${x},${y}`) ?? []) { const e = vincenty(lat, lon, NL[i], NB[i]); if (e < d) { d = e; id = i; } }
            }
            if (d <= r * SEL * 110000) break;
        }
        return { id, d };
    }
    function dijkstra(asal) {
        const jarak = new Float64Array(NL.length).fill(Infinity);
        const H = [[0, asal]];
        jarak[asal] = 0;
        while (H.length) {
            const [d, v] = H[0];
            const z = H.pop();
            if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= z[0]) break; H[i] = H[c]; i = c; } H[i] = z; }
            if (d > jarak[v]) continue;
            const t = tetangga[v];
            for (let k = 0; k < t.length; k += 2) {
                const nd = d + t[k + 1];
                if (nd < jarak[t[k]]) { jarak[t[k]] = nd; let i = H.length; H.push(null); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= nd) break; H[i] = H[p]; i = p; } H[i] = [nd, t[k]]; }
            }
        }
        return jarak;
    }
    return { simpulTerdekat, dijkstra, ruas: osm.elements.length, simpul: NL.length, bagian_komponen_utama: Math.max(...ukuran) / NL.length };
}
