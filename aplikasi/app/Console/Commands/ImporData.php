<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class ImporData extends Command
{
    protected $signature = 'jai:impor';

    protected $description = 'Mengisi basis data dari batas BIG, koordinat puskesmas diterima, dan jarak jalan';

    public function handle(): int
    {
        DB::transaction(function () {
            DB::table('jarak_jalan')->delete();
            DB::table('puskesmas')->delete();
            DB::table('kelurahan')->delete();

            $this->imporKelurahan();
            $this->imporPuskesmas();
            $this->imporJarakJalan();
            $this->periksa();
        });

        $this->info(sprintf(
            'Kelurahan %d, puskesmas %d, jarak jalan %d.',
            DB::table('kelurahan')->count(),
            DB::table('puskesmas')->count(),
            DB::table('jarak_jalan')->count(),
        ));

        return self::SUCCESS;
    }

    private function imporKelurahan(): void
    {
        $geojson = json_decode(
            file_get_contents($this->berkas('batas_kelurahan_kota_serang_big_juni_2026.geojson')),
            true,
            flags: JSON_THROW_ON_ERROR,
        );

        foreach ($geojson['features'] as $fitur) {
            $batas = json_encode($fitur['geometry'], JSON_THROW_ON_ERROR);

            // Opsi 2 membuang nilai Z. ST_Centroid belum mendukung SRID geografis,
            // jadi centroid dihitung pada SRID 0 lalu dikembalikan ke 4326.
            DB::insert(
                'INSERT INTO kelurahan (kode_pum, nama, kecamatan, batas, titik_wakil)
                 SELECT ?, ?, ?, g.batas, ST_SRID(ST_Centroid(ST_SRID(g.batas, 0)), 4326)
                 FROM (SELECT ST_GeomFromGeoJSON(?, 2, 4326) AS batas) AS g',
                [
                    $fitur['properties']['KDEPUM'],
                    $fitur['properties']['NAMOBJ'],
                    $fitur['properties']['WADMKC'],
                    $batas,
                ],
            );
        }
    }

    private function imporPuskesmas(): void
    {
        $alamat = [];
        foreach ($this->csv('verifikasi_puskesmas.csv') as $baris) {
            $alamat[$baris['kode_pkm']] = $baris;
        }

        foreach ($this->csv('koordinat_puskesmas_diterima.csv') as $baris) {
            DB::insert(
                "INSERT INTO puskesmas (kode, nama, kode_kelurahan, alamat_kemenkes, alamat_situs, titik)
                 VALUES (?, ?, ?, ?, ?, ST_GeomFromText(?, 4326, 'axis-order=long-lat'))",
                [
                    $baris['kode_pkm'],
                    $baris['nama'],
                    $baris['kode_kelurahan'],
                    $alamat[$baris['kode_pkm']]['alamat_kemenkes'],
                    $alamat[$baris['kode_pkm']]['alamat_situs'],
                    sprintf('POINT(%s %s)', $baris['lon'], $baris['lat']),
                ],
            );
        }
    }

    private function imporJarakJalan(): void
    {
        foreach ($this->csv('jarak_jalan_kelurahan_puskesmas_terdekat.csv') as $baris) {
            DB::table('jarak_jalan')->insert([
                'kode_pum' => $baris['kode_pum'],
                'kode_puskesmas' => $baris['kode_pkm'],
                'jarak_m' => $baris['jarak_jalan_m'],
            ]);
        }
    }

    private function periksa(): void
    {
        $centroidLuar = DB::select('SELECT kode_pum FROM kelurahan WHERE NOT ST_Contains(batas, titik_wakil)');
        if ($centroidLuar !== []) {
            throw new RuntimeException('Centroid di luar poligon: '.implode(', ', array_column($centroidLuar, 'kode_pum')));
        }

        $salahKelurahan = DB::select(
            'SELECT p.kode FROM puskesmas p
             JOIN kelurahan k ON k.kode_pum = p.kode_kelurahan
             WHERE NOT ST_Contains(k.batas, p.titik)'
        );
        if ($salahKelurahan !== []) {
            throw new RuntimeException('Puskesmas di luar poligon kelurahannya: '.implode(', ', array_column($salahKelurahan, 'kode')));
        }
    }

    private function berkas(string $nama): string
    {
        $jalur = config('jai.folder_data').DIRECTORY_SEPARATOR.$nama;
        if (! is_file($jalur)) {
            throw new RuntimeException("Berkas data tidak ditemukan: {$jalur}");
        }

        return $jalur;
    }

    private function csv(string $nama): iterable
    {
        $berkas = fopen($this->berkas($nama), 'r');
        $kepala = fgetcsv($berkas, escape: '');
        while (($baris = fgetcsv($berkas, escape: '')) !== false) {
            if ($baris !== [null]) {
                yield array_combine($kepala, $baris);
            }
        }
        fclose($berkas);
    }
}
