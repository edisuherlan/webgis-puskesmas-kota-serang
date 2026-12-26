# Web GIS Puskesmas Kota Serang

Aplikasi peta untuk mencari puskesmas terdekat di Kota Serang, Banten, beserta data dan skrip penelitian tentang kesalahan yang muncul jika satu kelurahan diwakili oleh titik tengahnya.

![Peta puskesmas terdekat di Kota Serang](aset/aplikasi_kota.png)

## Fitur

- Mencari puskesmas terdekat dari kelurahan, dari lokasi perangkat, atau dari titik yang diklik di peta
- Dua ukuran jarak: garis lurus (geodesik) dan lewat jalan
- Peta garis lurus diwarnai menurut puskesmas terdekat dari setiap titik, bukan dari titik tengah kelurahan
- Tabel jarak dari 67 kelurahan ke puskesmas terdekat, dari 16 puskesmas kota

Jarak lewat jalan hanya tersedia per kelurahan. Puskesmas di luar Kota Serang tidak ditampilkan, padahal bisa lebih dekat bagi warga di dekat batas kota. Jam buka dan layanan juga tidak tersedia.

## Teknologi

Laravel 12, PHP 8.2 atau lebih baru, MySQL 8.0, Leaflet, dan Vite. Diuji dengan PHP 8.3.9 dan MySQL 8.0.37. Skrip penelitian memakai Node.js.

## Struktur

| Folder | Isi |
| --- | --- |
| `aplikasi/` | Aplikasi Laravel |
| `data/` | Data masukan dan hasil hitungan |
| `catatan/` | Skrip analisis dan pengujian |
| `aset/` | Jaringan jalan OpenStreetMap dan tangkapan layar |
| `basisdata/` | SQL untuk membuat basis data |

## Menjalankan aplikasi

Jalankan dari folder utama repo. Sesuaikan akun MySQL di `aplikasi/.env` sebelum `php artisan migrate`.

```bash
mysql -u root -p -e "source basisdata/siapkan.sql"

cd aplikasi
composer install
npm install
npm run build
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan jai:impor
php artisan serve --host=127.0.0.1 --port=8099
```

Buka `http://127.0.0.1:8099`. Peta dasar memerlukan koneksi internet.

`jai:impor` mengisi 67 kelurahan, 16 puskesmas, dan 67 jarak jalan. Perintah ini berhenti jika ada titik di luar poligon kelurahannya.

## API

| Alamat | Isi |
| --- | --- |
| `GET /api/kelurahan` | GeoJSON 67 kelurahan dan puskesmas terdekatnya |
| `GET /api/puskesmas` | Daftar 16 puskesmas |
| `GET /api/terdekat?lat=-6.12&lon=106.15` | Tiga puskesmas terdekat dari satu titik |

Titik di luar Kota Serang dijawab dengan status 422.

## Pengujian

Pengujian otomatis memakai basis data `webgis_puskesmas_uji`, yang dibuat oleh `siapkan.sql`:

```bash
cd aplikasi
php artisan test
```

Perbandingan hasil aplikasi dengan hitungan Vincenty di luar aplikasi, dari folder utama repo saat aplikasi berjalan:

```bash
node catatan/uji_kesesuaian.js
node catatan/uji_warna_titik.mjs http://127.0.0.1:8099 1000
```

Hasil 26 Desember 2026: puskesmas terdekat sama pada 67 dari 67 kelurahan, dengan selisih jarak terbesar 0,094 m. Uji ini memeriksa ketepatan hitungan, bukan kebenaran koordinat di lapangan.

## Mengulang analisis

Tanpa menjalankan aplikasi, dari folder utama repo:

```bash
node catatan/hitung_titik_wakil_kelurahan.js
node catatan/hitung_jarak_geodesik.js
node catatan/hitung_jarak_jalan.js
node catatan/analisis_titik_tengah.mjs
node catatan/analisis_batas_kota.mjs
node catatan/uji_geser_koordinat.mjs
node catatan/analisis_ambang_jarak.mjs
```

Hasil di folder `data/` akan ditimpa. Angka waktu proses bisa berbeda di setiap komputer.

`ambil_penduduk_worldpop.mjs` dan `pilih_kecamatan_tetangga.mjs` memerlukan unduhan sumber yang tidak disimpan di repo ini. Hasil keduanya sudah ada di `data/`. Untuk menjalankan `ambil_penduduk_worldpop.mjs`, pasang dulu pustakanya dengan `npm install` di folder `catatan/`.

## Sumber data

| Data | Sumber |
| --- | --- |
| Batas kelurahan | Badan Informasi Geospasial, edisi Juni 2026 |
| Daftar puskesmas | Keputusan Menteri Kesehatan HK.01.07/MENKES/1206/2026 |
| Koordinat puskesmas | Google Maps, dicocokkan dengan halaman kontak resmi puskesmas, 26 Desember 2026 |
| Jaringan jalan | © Kontributor OpenStreetMap, lisensi ODbL, 26 Desember 2026 |
| Penduduk | WorldPop R2025A, [doi:10.5258/SOTON/WP00839](https://doi.org/10.5258/SOTON/WP00839) |

Setiap data mengikuti ketentuan sumbernya.

## Status

Aplikasi penelitian, bukan situs resmi Pemerintah Kota Serang. Artikel ilmiahnya sedang disiapkan.

## Lisensi

Kode di repo ini memakai [lisensi MIT](LICENSE). Lisensi itu tidak berlaku untuk data di folder `data/` dan `aset/`, yang mengikuti ketentuan sumber masing-masing.

Pengelola: Edi Suherlan, S1 Informatika, Universitas Faletehan.
