import L from 'leaflet';
import { WARNA } from './warna';
import { batasPuskesmas, terdekatDariTitik, wilayahPuskesmas } from './wilayah';

// Rona menunjukkan puskesmas terdekat, tua muda menunjukkan kelas jarak.
const KELAS = [
    { batas: 1000, contoh: '#dedede', label: 'kurang dari 1 km' },
    { batas: 2000, contoh: '#b8b8b8', label: '1 sampai 2 km' },
    { batas: 3000, contoh: '#929292', label: '2 sampai 3 km' },
    { batas: 5000, contoh: '#676767', label: '3 sampai 5 km' },
    { batas: Infinity, contoh: '#3d3d3d', label: '5 km atau lebih' },
];
const KEPEKATAN = 0.85;
const ZUM_LABEL = 13;
const DASAR_WARNA = {
    geodesik: 'Warna dihitung dari setiap titik di peta, jadi satu kelurahan bisa berisi beberapa warna.',
    jalan: 'Warna dihitung dari titik tengah kelurahan, jadi satu kelurahan berisi satu warna.',
};
const NAMA_UKURAN = { geodesik: 'garis lurus', jalan: 'lewat jalan' };
const SEGI_ENAM = '<svg viewBox="0 0 24 26" aria-hidden="true"><path d="M12 1.5 22.5 7.3v11.4L12 24.5 1.5 18.7V7.3z"/></svg>';

const $ = (id) => document.getElementById(id);
const pilihan = $('kelurahan');
const tombolLokasi = $('lokasi');
const areaHasil = $('hasil');
const status = $('status');

const kelurahan = new Map();
const puskesmas = new Map();
const penanda = new Map();
let ukuran = 'geodesik';
let hasil = null;
let nomorPermintaan = 0;
let lapisanKelurahan;
let batasKota;
let ruasBersama = [];
let batasGarisLurus = [];
const lapisanWilayah = L.layerGroup();
const lapisanBatas = L.polyline([], { color: '#16302f', weight: 3, smoothFactor: 0, interactive: false });
const lapisanJawaban = L.layerGroup();

const angka = (nilai, desimal) => nilai.toLocaleString('id-ID', { minimumFractionDigits: desimal, maximumFractionDigits: desimal });
const teksJarak = (m) => (m < 999.5 ? `${angka(m, 0)} m` : `${angka(m / 1000, 1)} km`);
const warnaWilayah = (jarak) => WARNA[jarak.kode_puskesmas][KELAS.findIndex((k) => jarak.jarak_m < k.batas)];
const warnaPuskesmas = (kode) => WARNA[kode][3];

function el(tag, atribut = {}, ...anak) {
    const simpul = document.createElement(tag);
    for (const [kunci, nilai] of Object.entries(atribut)) {
        if (kunci === 'class') simpul.className = nilai;
        else if (kunci.startsWith('on')) simpul.addEventListener(kunci.slice(2), nilai);
        else simpul.setAttribute(kunci, nilai);
    }
    simpul.append(...anak);
    return simpul;
}

/* Peta */
const peta = L.map('peta', { zoomSnap: 0.5, zoomControl: false, fadeAnimation: false, zoomAnimation: false, markerZoomAnimation: false });
L.control.zoom({ zoomInTitle: 'Perbesar peta', zoomOutTitle: 'Perkecil peta', position: 'topright' }).addTo(peta);
peta.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; Kontributor <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, batas kelurahan BIG',
}).addTo(peta);
peta.setView([-6.117, 106.16], 12);
new ResizeObserver(() => peta.invalidateSize({ pan: false })).observe($('peta'));

const kelurahanFitur = (kode) => lapisanKelurahan.getLayers().find((l) => l.feature.id === kode).feature;

function gaya(fitur) {
    return {
        fillColor: warnaWilayah(fitur.properties.jalan),
        fillOpacity: ukuran === 'jalan' ? KEPEKATAN : 0,
        color: '#16302f',
        weight: 1,
        opacity: 0.6,
    };
}

// Ruas batas yang dipakai dua kelurahan. Data BIG memakai titik yang sama di kedua sisi.
function siapkanRuasBersama(koleksi) {
    const ruas = new Map();
    for (const fitur of koleksi.features) {
        for (const cincin of fitur.geometry.coordinates) {
            for (let i = 1; i < cincin.length; i++) {
                const a = cincin[i - 1];
                const b = cincin[i];
                const kunci = [a.join(), b.join()].sort().join('|');
                const ada = ruas.get(kunci);
                if (ada) ada.pemilik.push(fitur.id);
                else ruas.set(kunci, { titik: [[a[1], a[0]], [b[1], b[0]]], pemilik: [fitur.id] });
            }
        }
    }
    ruasBersama = [...ruas.values()].filter((r) => r.pemilik.length === 2 && r.pemilik[0] !== r.pemilik[1]);
}

// Garis lurus diwarnai per titik supaya warna sama dengan jawaban saat peta diklik.
function siapkanWilayahGarisLurus(koleksi) {
    const daftar = [...puskesmas.values()];
    // Kepekatan dipasang pada panel, karena poligon kelas jarak saling menumpuk.
    const panel = peta.createPane('wilayah');
    Object.assign(panel.style, { zIndex: 390, opacity: KEPEKATAN, pointerEvents: 'none' });
    const renderer = L.svg({ pane: 'wilayah' });
    for (const w of wilayahPuskesmas(koleksi, daftar, KELAS.map((k) => k.batas))) {
        const warna = WARNA[w.kode][w.kelas];
        L.polygon(w.poligon, { pane: 'wilayah', renderer, stroke: false, fillColor: warna, fillOpacity: 1, smoothFactor: 0, interactive: false }).addTo(lapisanWilayah);
    }
    batasGarisLurus = batasPuskesmas(koleksi, daftar).map((r) => r.titik);
}

function gambarBatasWilayah() {
    if (ukuran === 'geodesik') {
        lapisanWilayah.addTo(peta);
        lapisanBatas.setLatLngs(batasGarisLurus);
        return;
    }
    lapisanWilayah.remove();
    lapisanBatas.setLatLngs(ruasBersama
        .filter(({ pemilik: [a, b] }) => kelurahan.get(a).jalan.kode_puskesmas !== kelurahan.get(b).jalan.kode_puskesmas)
        .map((r) => r.titik));
}

function isiKeterangan(p, latlng) {
    const jarak = ukuran === 'jalan'
        ? `Puskesmas ${p.jalan.puskesmas}, ${teksJarak(p.jalan.jarak_m)} dari titik tengah`
        : (({ nama, jarak_m }) => `Puskesmas ${nama}, ${teksJarak(jarak_m)} dari titik ini`)(terdekatDariTitik(latlng.lat, latlng.lng, puskesmas.values()));
    return el('span', {}, `${p.nama}, Kec. ${p.kecamatan}`, el('br'), jarak);
}

function gambarPeta(koleksi) {
    siapkanRuasBersama(koleksi);
    siapkanWilayahGarisLurus(koleksi);
    lapisanKelurahan = L.geoJSON(koleksi, {
        style: gaya,
        onEachFeature(fitur, lapisan) {
            if (!window.matchMedia('(hover: hover)').matches) return;
            lapisan.bindTooltip('', { sticky: true });
            lapisan.on('mouseover mousemove', (e) => lapisan.setTooltipContent(isiKeterangan(fitur.properties, e.latlng)));
        },
    }).addTo(peta);
    lapisanBatas.addTo(peta);
    gambarBatasWilayah();
    lapisanJawaban.addTo(peta);
    batasKota = lapisanKelurahan.getBounds();
    peta.fitBounds(batasKota, { padding: [4, 4], animate: false });

    const sisi = window.matchMedia('(pointer: coarse)').matches ? 44 : 34;
    for (const p of puskesmas.values()) {
        const m = L.marker([p.lat, p.lon], {
            icon: L.divIcon({ className: 'penanda', html: SEGI_ENAM, iconSize: [sisi, sisi] }),
            keyboard: true,
        }).addTo(peta);
        m.bindPopup(el('div', {}, el('strong', {}, `Puskesmas ${p.nama}`), el('br'), p.alamat_situs));
        m.getElement().setAttribute('aria-label', `Puskesmas ${p.nama}`);
        m.getElement().style.setProperty('--warna', warnaPuskesmas(p.kode));
        m.getElement().append(el('span', { class: 'nama', 'aria-hidden': 'true' }, p.nama));
        penanda.set(p.kode, m);
    }
    const aturLabel = () => $('peta').classList.toggle('berlabel', peta.getZoom() >= ZUM_LABEL);
    peta.on('zoomend', aturLabel);
    aturLabel();

    peta.on('click', (e) => cariDariTitik(e.latlng.lat, e.latlng.lng, 'titik yang Anda klik'));
}

function gambarJawaban() {
    if (!lapisanKelurahan) return;
    lapisanKelurahan.setStyle(gaya);
    gambarBatasWilayah();
    lapisanJawaban.clearLayers();
    for (const m of penanda.values()) {
        m.getElement().classList.remove('jawaban');
        m.setZIndexOffset(0);
    }
    if (!hasil) return;

    const utama = jawabanUtama();
    const m = penanda.get(utama.kode);
    m.getElement().classList.add('jawaban');
    m.setZIndexOffset(1000);

    const asal = [hasil.lat, hasil.lon];
    if (hasil.kodeKelurahan) {
        // Garis ganda membedakan kelurahan terpilih dari batas antarwilayah puskesmas.
        const tepi = L.GeoJSON.coordsToLatLngs(kelurahanFitur(hasil.kodeKelurahan).geometry.coordinates, 1);
        L.polyline(tepi, { color: '#16302f', weight: 8, interactive: false }).addTo(lapisanJawaban);
        L.polyline(tepi, { color: '#ffffff', weight: 3, interactive: false }).addTo(lapisanJawaban);
    }
    // Garis hanya untuk ukuran garis lurus. Geometri rute jalan tidak tersedia.
    if (utama.ukuran === 'geodesik') {
        L.polyline([asal, m.getLatLng()], { color: '#ffffff', weight: 7, interactive: false }).addTo(lapisanJawaban);
        L.polyline([asal, m.getLatLng()], { color: '#16302f', weight: 4, dashArray: '8 6', interactive: false }).addTo(lapisanJawaban);
    }
    L.circleMarker(asal, { radius: 7, color: '#16302f', weight: 3, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(lapisanJawaban);
    peta.fitBounds(L.latLngBounds([asal, m.getLatLng()]).pad(0.5), { maxZoom: 15, animate: false });
}

/* Jawaban */
// Jarak jalan hanya ada per kelurahan, jadi titik yang diklik memakai kelurahannya.
const jalanDariTitikTengah = () => ukuran === 'jalan' && !hasil.kodeKelurahan;

function jawabanUtama() {
    if (ukuran === 'jalan') {
        const { jalan } = kelurahan.get(hasil.kodeKelurahan ?? hasil.kodeKelurahanTitik);
        return { ...puskesmas.get(jalan.kode_puskesmas), jarak_m: jalan.jarak_m, ukuran: 'jalan' };
    }
    return { ...hasil.terdekat[0], ukuran: 'geodesik' };
}

function tampilkanHasil() {
    if (!hasil) return;
    const utama = jawabanUtama();
    const isi = [
        el('p', { class: 'asal' }, `Dari ${jalanDariTitikTengah() ? `titik tengah Kelurahan ${kelurahan.get(hasil.kodeKelurahanTitik).nama}` : hasil.asal}`),
        el('h2', {}, tandaPuskesmas(utama.kode), `Puskesmas ${utama.nama}`),
        el('p', { class: 'jarak' }, teksJarak(utama.jarak_m), ' ', el('small', {}, NAMA_UKURAN[utama.ukuran])),
        el('p', { class: 'alamat' }, utama.alamat_situs),
        el('a', {
            class: 'rute',
            href: `https://www.google.com/maps/dir/?api=1&origin=${hasil.lat},${hasil.lon}&destination=${utama.lat},${utama.lon}`,
            target: '_blank',
            rel: 'noopener',
        }, 'Buka rute di Google Maps'),
    ];

    if (hasil.catatan) isi.push(el('p', { class: 'bantuan' }, hasil.catatan));
    if (jalanDariTitikTengah()) {
        const lurus = hasil.terdekat[0];
        isi.push(el('p', {}, 'Jarak lewat jalan hanya tersedia dari titik tengah kelurahan, bukan dari titik Anda.'));
        isi.push(el('p', {}, `Garis lurus dari titik Anda, yang terdekat adalah Puskesmas ${lurus.nama}, ${teksJarak(lurus.jarak_m)}.`));
    }
    if (hasil.jalan) {
        const lain = utama.ukuran === 'jalan'
            ? { nama: hasil.terdekat[0].nama, jarak_m: hasil.terdekat[0].jarak_m, ukuran: 'geodesik' }
            : { nama: hasil.jalan.puskesmas, jarak_m: hasil.jalan.jarak_m, ukuran: 'jalan' };
        const beda = lain.nama !== utama.nama;
        isi.push(el('p', {}, beda
            ? `Jika diukur ${NAMA_UKURAN[lain.ukuran]}, yang terdekat adalah Puskesmas ${lain.nama}, ${teksJarak(lain.jarak_m)}.`
            : `Jika diukur ${NAMA_UKURAN[lain.ukuran]}, jaraknya ${teksJarak(lain.jarak_m)}.`));
    }

    const berikut = hasil.terdekat.filter((p) => p.kode !== utama.kode).slice(0, 2);
    isi.push(el('div', { class: 'lain' },
        el('h3', {}, 'Pilihan lain, garis lurus'),
        el('ul', {}, ...berikut.map((p) => el('li', {}, el('span', {}, `Puskesmas ${p.nama}`), el('span', {}, teksJarak(p.jarak_m)))))));
    areaHasil.replaceChildren(...isi);
}

function tampilkanGalat(pesan) {
    hasil = null;
    areaHasil.replaceChildren(el('p', { class: 'galat' }, pesan));
    gambarJawaban();
    tandaiBaris();
}

async function mintaTerdekat(lat, lon) {
    let jawaban;
    try {
        jawaban = await fetch(`/api/terdekat?lat=${lat}&lon=${lon}`, { headers: { Accept: 'application/json' } });
    } catch {
        throw new Error('Server tidak dapat dihubungi. Periksa sambungan internet, lalu coba lagi.');
    }
    if (jawaban.status === 422) {
        throw new Error('Titik itu berada di luar Kota Serang. Pilih titik di dalam batas kota.');
    }
    if (!jawaban.ok) throw new Error('Jarak gagal dihitung. Coba lagi beberapa saat lagi.');
    return jawaban.json();
}

async function cari({ lat, lon, buatHasil }) {
    const nomor = ++nomorPermintaan;
    const perluDiPeta = panelDiLuarLayar();
    peta.closePopup();
    areaHasil.replaceChildren(el('p', { class: 'kosong' }, 'Menghitung jarak...'));
    try {
        const data = await mintaTerdekat(lat, lon);
        if (nomor !== nomorPermintaan) return;
        hasil = { lat, lon, terdekat: data.puskesmas, ...buatHasil(data) };
        tampilkanHasil();
        gambarJawaban();
        tandaiBaris();
        const utama = jawabanUtama();
        if (perluDiPeta) jawabDiPeta(lat, lon, `Puskesmas ${utama.nama}, ${teksJarak(utama.jarak_m)} ${NAMA_UKURAN[utama.ukuran]}${jalanDariTitikTengah() ? ' dari titik tengah kelurahan' : ''}`);
    } catch (galat) {
        if (nomor !== nomorPermintaan) return;
        tampilkanGalat(galat.message);
        if (perluDiPeta) jawabDiPeta(lat, lon, galat.message);
    }
}

// Pada ponsel panel jawaban bisa berada di luar layar saat peta diklik.
// Dicek sebelum isi panel berubah, karena isi baru menggeser tata letak.
function panelDiLuarLayar() {
    const panel = areaHasil.getBoundingClientRect();
    return panel.bottom < 80 || panel.top > window.innerHeight - 80;
}

function jawabDiPeta(lat, lon, teks) {
    L.popup().setLatLng([lat, lon]).setContent(el('strong', {}, teks)).openOn(peta);
}

function cariDariKelurahan(kode) {
    const p = kelurahan.get(kode);
    pilihan.value = kode;
    return cari({
        ...p.titik_wakil,
        buatHasil: () => ({ asal: `titik tengah Kelurahan ${p.nama}, Kec. ${p.kecamatan}`, kodeKelurahan: kode, jalan: p.jalan }),
    });
}

function cariDariTitik(lat, lon, sebutan, catatan) {
    pilihan.value = '';
    return cari({
        lat,
        lon,
        buatHasil: (data) => ({ asal: `${sebutan}, Kelurahan ${data.kelurahan.nama}`, kodeKelurahanTitik: data.kelurahan.kode_pum, catatan }),
    });
}

/* Tabel, pilihan, dan legenda */
function isiPilihan() {
    const perKecamatan = Map.groupBy
        ? Map.groupBy(kelurahan.values(), (p) => p.kecamatan)
        : [...kelurahan.values()].reduce((m, p) => m.set(p.kecamatan, [...(m.get(p.kecamatan) ?? []), p]), new Map());
    const grup = [...perKecamatan].sort(([a], [b]) => a.localeCompare(b, 'id')).map(([nama, daftar]) =>
        el('optgroup', { label: `Kecamatan ${nama}` }, ...daftar
            .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
            .map((p) => el('option', { value: p.kode_pum }, p.nama))));
    pilihan.replaceChildren(el('option', { value: '' }, 'Pilih kelurahan'), ...grup);
    pilihan.disabled = false;
}

function isiTabel() {
    const urut = [...kelurahan.values()].sort((a, b) => b[ukuran].jarak_m - a[ukuran].jarak_m);
    $('isi-daftar').replaceChildren(...urut.map((p) => el('tr', { 'data-kode': p.kode_pum },
        el('th', { scope: 'row' }, el('button', {
            type: 'button',
            onclick: () => {
                document.querySelector('.alat').scrollIntoView();
                cariDariKelurahan(p.kode_pum);
                pilihan.focus({ preventScroll: true });
            },
        }, p.nama, el('span', {}, `Kec. ${p.kecamatan}`))),
        el('td', {}, el('span', { class: 'sel-puskesmas' }, tandaPuskesmas(p[ukuran].kode_puskesmas), p[ukuran].puskesmas)),
        el('td', { class: 'angka' }, teksJarak(p[ukuran].jarak_m)))));
    $('judul-daftar').textContent = `Jarak dari setiap kelurahan, ${NAMA_UKURAN[ukuran]}`;
    tandaiBaris();
}

function tandaiBaris() {
    for (const baris of $('isi-daftar').rows) {
        if (hasil?.kodeKelurahan && baris.dataset.kode === hasil.kodeKelurahan) baris.setAttribute('aria-current', 'true');
        else baris.removeAttribute('aria-current');
    }
}

function tandaPuskesmas(kode) {
    const tanda = el('span', { class: 'segi-enam', 'aria-hidden': 'true' });
    tanda.style.background = warnaPuskesmas(kode);
    return tanda;
}

function isiLegendaJarak() {
    $('legenda').replaceChildren(...KELAS.map((k) => {
        const kotak = el('span', { class: 'warna', 'aria-hidden': 'true' });
        kotak.style.background = k.contoh;
        return el('li', {}, kotak, k.label);
    }));
}

function isiLegendaPuskesmas() {
    $('legenda-puskesmas').replaceChildren(...[...puskesmas.values()].map((p) => el('li', {}, tandaPuskesmas(p.kode), p.nama)));
}

/* Kejadian */
$('form-asal').addEventListener('submit', (e) => e.preventDefault());

pilihan.addEventListener('change', () => {
    if (pilihan.value) cariDariKelurahan(pilihan.value);
});

for (const radio of document.querySelectorAll('input[name="ukuran"]')) {
    radio.addEventListener('change', () => {
        ukuran = radio.value;
        $('dasar-warna').textContent = DASAR_WARNA[ukuran];
        if (!lapisanKelurahan) return;
        isiTabel();
        tampilkanHasil();
        gambarJawaban();
    });
}

tombolLokasi.disabled = true;
tombolLokasi.addEventListener('click', () => {
    if (!navigator.geolocation) {
        tampilkanGalat('Peramban ini tidak mendukung lokasi. Pilih kelurahan dari daftar.');
        return;
    }
    tombolLokasi.disabled = true;
    tombolLokasi.textContent = 'Mencari lokasi...';
    const selesai = () => {
        tombolLokasi.disabled = false;
        tombolLokasi.textContent = 'Pakai lokasi saya';
    };
    navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
            selesai();
            cariDariTitik(coords.latitude, coords.longitude, 'lokasi Anda', `Ketelitian lokasi dari perangkat sekitar ${teksJarak(coords.accuracy)}.`);
        },
        (galat) => {
            selesai();
            tampilkanGalat(galat.code === galat.PERMISSION_DENIED
                ? 'Izin lokasi ditolak. Izinkan lokasi di peramban, atau pilih kelurahan dari daftar.'
                : 'Lokasi tidak ditemukan. Pilih kelurahan dari daftar atau klik peta.');
        },
        { enableHighAccuracy: true, timeout: 15000 },
    );
});

async function ambilJson(jalur) {
    const jawaban = await fetch(jalur, { headers: { Accept: 'application/json' } });
    if (!jawaban.ok) throw new Error(`${jalur} menjawab ${jawaban.status}`);
    return jawaban.json();
}

async function mulai() {
    status.hidden = false;
    status.textContent = 'Memuat batas kelurahan dan puskesmas...';
    try {
        const [koleksi, daftar] = await Promise.all([ambilJson('/api/kelurahan'), ambilJson('/api/puskesmas')]);
        if (!koleksi.features.length || !daftar.data.length) {
            status.textContent = 'Data kelurahan atau puskesmas masih kosong. Pengelola perlu menjalankan php artisan jai:impor.';
            return;
        }
        koleksi.features.forEach((f) => kelurahan.set(f.id, f.properties));
        daftar.data.forEach((p) => puskesmas.set(p.kode, p));
        gambarPeta(koleksi);
        isiLegendaPuskesmas();
        isiPilihan();
        isiTabel();
        tombolLokasi.disabled = false;
        status.hidden = true;
    } catch (galat) {
        console.error(galat);
        pilihan.replaceChildren(el('option', { value: '' }, 'Kelurahan belum dimuat'));
        $('isi-daftar').replaceChildren(el('tr', {}, el('td', { colspan: '3' }, 'Jarak belum dimuat.')));
        status.replaceChildren('Data peta gagal dimuat. ', el('button', { type: 'button', onclick: mulai }, 'Muat ulang data'));
    }
}

$('rincian-puskesmas').open = window.matchMedia('(min-width: 64rem)').matches;
$('dasar-warna').textContent = DASAR_WARNA[ukuran];
isiLegendaJarak();
mulai();
