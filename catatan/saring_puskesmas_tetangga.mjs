// Menyaring puskesmas di luar Kota Serang yang mungkin menjadi terdekat bagi titik di kota, dan memeriksa kecamatannya.
// Koordinat dibaca dari URL tempat Google Maps (!3d lintang, !4d bujur) pada 26 Desember 2026. Kode dari KMK HK.01.07/MENKES/1206/2026.
// Keluaran: data/puskesmas_tetangga.csv
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const D = fileURLToPath(new URL('../data/', import.meta.url)), RAD = Math.PI / 180;
const calon = [
    ['1000128735', 'Kramatwatu', 'Kramatwatu', 'Serang', -6.0648854, 106.1205091, '0x2e418d503a4276f9:0x1d044fd96a935ee8'],
    ['1000128917', 'Waringinkurung', 'Waringinkurung', 'Serang', -6.0654655, 106.06412, '0x2e418c1d6188eae3:0x6d5b8b8efc6146cc'],
    ['1000128723', 'Ciruas', 'Ciruas', 'Serang', -6.1253933, 106.2344778, '0x2e41f5c5d99b5091:0xa112b60ff1e02ca5'],
    ['1000128826', 'Baros', 'Baros', 'Serang', -6.2149267, 106.1327734, '0x2e4221bf160633a7:0xdc2d1bb50c0c6aa8'],
    ['1000128931', 'Pabuaran', 'Pabuaran', 'Serang', -6.2050792, 106.0720978, '0x2e42212932083ccb:0x862ebbb9b9b54b91'],
    ['1000128668', 'Cikeusal', 'Cikeusal', 'Serang', -6.2188087, 106.2423713, '0x2e421ea310e32d77:0xc24e8f0dd32aa454'],
    ['1000128709', 'Petir', 'Petir', 'Serang', -6.2324008, 106.2081313, '0x2e421ed42d9d2d67:0x229cec111aaa6989'],
    ['1000128888', 'Gunungsari', 'Gunungsari', 'Serang', -6.1584631, 106.0584802, '0x2e4189fe0d75afb3:0xd84c2adf38809631'],
    ['1000128773', 'Kragilan', 'Kragilan', 'Serang', -6.1395884, 106.289495, '0x2e41f630f6be2cbf:0x57e64c818377568a'],
    ['1000128943', 'Pematang', 'Kragilan', 'Serang', -6.1662647, 106.2644312, '0x2e421def794156b1:0xcd14318f52ec8ed5'],
    ['1000128802', 'Pontang', 'Pontang', 'Serang', -6.0230418, 106.2818898, '0x2e41f15fe56f66e3:0x84c25b78da797f7b'],
    ['1000128890', 'Lebakwangi', 'Lebak Wangi', 'Serang', -6.0910833, 106.275423, '0x2e41f6e9d8e8df2d:0x3c551573907fbc7d'],
    ['1000128785', 'Ciomas', 'Ciomas', 'Serang', -6.2193219, 106.0428613, '0x2e4226c0523f2711:0x739e2ef454b01d5'],
    ['1000128852', 'Mancak', 'Mancak', 'Serang', -6.0959512, 105.9929439, '0x2e4188bf5ae712a3:0x132f3378d223675e'],
    ['1000128838', 'Padarincang', 'Padarincang', 'Serang', -6.2087507, 105.9679868, '0x2e4228818824bb2d:0xd6aaf9afec06f883'],
    ['1000128929', 'Kibin', 'Kibin', 'Serang', -6.1517158, 106.311926, '0x2e41f7d8093cd311:0x6ea807062308ab04'],
    ['1000128814', 'Tunjung Teja', 'Tunjung Teja', 'Serang', -6.2690075, 106.2171881, '0x2e42190f8c2e97f1:0x4ada214a1d74f7d0'],
    ['1000128905', 'Bandung', 'Bandung', 'Serang', -6.2185672, 106.3073326, '0x2e421d0da531eefb:0x56bb394e8815cc93'],
    ['1000128747', 'Carenang', 'Carenang', 'Serang', -6.0899946, 106.3245801, '0x2e41f740205990e9:0xcb9ed9e1a2ea6d98'],
    ['1000128955', 'Binuang', 'Binuang', 'Serang', -6.1185741, 106.3362535, '0x2e41f7851774e66d:0xdbad2a79db04b571'],
    ['1000091114', 'Cadasari', 'Cadasari', 'Pandeglang', -6.2640287, 106.1206867, '0x2e422248dd4b0e2f:0x40c83e2cf9144302'],
    ['1000090964', 'Bangkonol', 'Koroncong', 'Pandeglang', -6.3218967, 106.132816, '0x2e423d35368e449f:0x3daa6e595cf22583'],
    ['1000090976', 'Pagadungan', 'Karang Tanjung', 'Pandeglang', -6.2873326, 106.1259583, '0x2e4222f11da34db3:0x5c5da2ba0fd96c57'],
    ['1000091102', 'Majasari', 'Majasari', 'Pandeglang', -6.3202318, 106.0887694, '0x2e4223359e260fc3:0x3f0b19752fa7802c'],
    ['1000091085', 'Kaduhejo', 'Kaduhejo', 'Pandeglang', -6.3322329, 106.0619517, '0x2e423b57baeaddad:0x6b07879ef1d8a3e'],
    ['1000090902', 'Mandalawangi', 'Mandalawangi', 'Pandeglang', -6.3097699, 105.9895353, '0x2e422541305c8d85:0xb522c262bd33a9a2'],
    ['1000093174', 'Cibeber', 'Cibeber', 'Kota Cilegon', -6.0378727, 106.0707692, '0x2e418c2c9668a1e5:0x9020fbca8b134444'],
];
const B = JSON.parse(fs.readFileSync(D + 'batas_kecamatan_tetangga.json', 'utf8'));
const luput = Object.keys(B).filter((k) => !calon.some((c) => `${c[3]}|${c[2]}` === k));
if (luput.length) throw new Error('Kecamatan tanpa calon: ' + luput);
const dalam = (x, y, c) => { let ya = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if (c[i][1] > y !== c[j][1] > y && x < ((c[j][0] - c[i][0]) * (y - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) ya = !ya; return ya; };
const X = 111320 * Math.cos(6.12 * RAD), Y = 110574;
const [, ...b] = fs.readFileSync(D + 'titik_kisi_100_m.csv', 'utf8').trim().split(/\r?\n/).map((l) => l.split(','));
const hasil = calon.map(([kode, nama, kec, kab, lat, lon, id]) => {
    const letak = Object.entries(B).flatMap(([k, d]) => d.filter((p) => dalam(lon, lat, p.cincin)).map((p) => [k, p.desa]))[0] ?? ['?', '?'];
    let lurus = 0, jalan = 0;
    for (const r of b) { const d = Math.hypot((lon - r[1]) * X, (lat - r[0]) * Y) * 0.998; if (d < +r[4]) lurus++; if (d < +r[6]) jalan++; }
    return { kode_pkm: kode, nama, kecamatan: kec, kabupaten: kab, lat, lon, id_tempat_maps: id, desa_big: letak[1], kecamatan_cocok: letak[0] === `${kab}|${kec}` ? 'ya' : 'tidak: ' + letak[0], titik_lebih_dekat_lurus: lurus, titik_mungkin_jalan: jalan };
});
fs.writeFileSync(D + 'puskesmas_tetangga.csv', [Object.keys(hasil[0]).join(','), ...hasil.map((h) => Object.values(h).join(','))].join('\n') + '\n');
console.table(hasil.map(({ id_tempat_maps, ...h }) => h));