<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Puskesmas terdekat di Kota Serang</title>
    <meta name="description" content="Peta 16 puskesmas Kota Serang dan jaraknya dari 67 kelurahan.">
    <link rel="icon" href="data:,">
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body>
<a class="lompat" href="#daftar">Lompat ke daftar jarak</a>

<main>
    <div class="alat">
        <div class="panel">
            <header>
                <h1>Puskesmas terdekat di Kota Serang</h1>
                <p>Pilih kelurahan, pakai lokasi Anda, atau klik peta.</p>
                <p>Peta ini hanya memuat puskesmas di Kota Serang. Jika Anda tinggal dekat batas kota, puskesmas di luar kota bisa lebih dekat.</p>
            </header>

            <form id="form-asal">
                <label for="kelurahan">Kelurahan</label>
                <select id="kelurahan" disabled>
                    <option value="">Memuat kelurahan...</option>
                </select>
                <button type="button" id="lokasi">Pakai lokasi saya</button>
                <p class="bantuan">Lokasi dikirim ke server aplikasi ini untuk dihitung.</p>
            </form>

            <section id="hasil" aria-live="polite" aria-label="Hasil pencarian">
                <p class="kosong">Belum ada lokasi yang dipilih. Puskesmas terdekat akan tampil di sini.</p>
            </section>
        </div>

        <div class="kolom-peta">
            <div class="bilah">
                <fieldset>
                    <legend>Ukuran jarak</legend>
                    <label><input type="radio" name="ukuran" value="geodesik" checked> Garis lurus</label>
                    <label><input type="radio" name="ukuran" value="jalan"> Lewat jalan</label>
                </fieldset>
                <div class="legenda">
                    <p id="judul-legenda">Makin tua warnanya, makin jauh dari puskesmas</p>
                    <ul id="legenda" aria-labelledby="judul-legenda"></ul>
                    <p id="dasar-warna" class="keterangan"></p>
                </div>
                <details id="rincian-puskesmas" class="legenda">
                    <summary>Satu warna untuk satu puskesmas terdekat</summary>
                    <ul id="legenda-puskesmas"><li>Memuat puskesmas...</li></ul>
                </details>
            </div>
            <div class="bingkai-peta">
                <div id="peta" role="region" aria-label="Peta puskesmas dan kelurahan Kota Serang"></div>
                <div id="status" role="status">Memuat batas kelurahan dan puskesmas...</div>
            </div>
        </div>
    </div>

    <div class="bawah">
        <section id="daftar" tabindex="-1" aria-labelledby="judul-daftar">
            <h2 id="judul-daftar">Jarak dari setiap kelurahan</h2>
            <p id="ket-daftar">Diurutkan dari yang terjauh. Pilih nama kelurahan untuk melihatnya di peta.</p>
            <table aria-describedby="ket-daftar">
                <thead>
                <tr>
                    <th scope="col">Kelurahan</th>
                    <th scope="col">Puskesmas terdekat</th>
                    <th scope="col" class="angka">Jarak</th>
                </tr>
                </thead>
                <tbody id="isi-daftar">
                <tr><td colspan="3">Memuat jarak...</td></tr>
                </tbody>
            </table>
        </section>

        <section aria-labelledby="judul-cara">
            <h2 id="judul-cara">Cara jarak dihitung</h2>
            <p><strong>Titik awal.</strong> Jarak per kelurahan dihitung dari titik tengah wilayah kelurahan, bukan dari rumah Anda. Lokasi Anda atau titik yang Anda klik dihitung dari titik itu sendiri.</p>
            <p><strong>Garis lurus.</strong> Jarak terpendek di permukaan bumi antara dua titik. Warna peta dihitung dari setiap titik, sedangkan daftar jarak memakai titik tengah kelurahan.</p>
            <p><strong>Lewat jalan.</strong> Jarak mengikuti jaringan jalan OpenStreetMap. Jalan tol dan jalan setapak tidak dipakai. Aturan satu arah dan kemacetan tidak dihitung. Ukuran ini tersedia per kelurahan.</p>
            <h3>Sumber data</h3>
            <ul>
                <li>Batas kelurahan: Badan Informasi Geospasial, Juni 2026</li>
                <li>Daftar 16 puskesmas: Keputusan Menteri Kesehatan HK.01.07/MENKES/1206/2026</li>
                <li>Koordinat puskesmas: Google Maps, dicocokkan dengan halaman resmi puskesmas pada 26 Desember 2026</li>
                <li>Jaringan jalan dan peta dasar: OpenStreetMap</li>
            </ul>
            <p>Jam buka dan layanan tidak tersedia di peta ini. Hubungi puskesmas sebelum berangkat.</p>
        </section>
    </div>
</main>

<footer>
    <p>Aplikasi penelitian. Bukan situs resmi Pemerintah Kota Serang.</p>
</footer>

<noscript><p>Peta ini memerlukan JavaScript.</p></noscript>
</body>
</html>
