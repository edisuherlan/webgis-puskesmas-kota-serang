<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class LayananJarak
{
    private const TITIK = "ST_GeomFromText(?, 4326, 'axis-order=long-lat')";

    /** Puskesmas dengan jarak geodesik terpendek untuk setiap kelurahan. */
    public function terdekatSemuaKelurahan(): array
    {
        return DB::select(
            'SELECT k.kode_pum, k.nama, k.kecamatan,
                    ST_AsGeoJSON(k.batas, 6) AS geometri,
                    ST_Latitude(k.titik_wakil) AS lat, ST_Longitude(k.titik_wakil) AS lon,
                    t.kode_puskesmas, t.nama_puskesmas, t.jarak_m,
                    j.kode_puskesmas AS kode_puskesmas_jalan, pj.nama AS nama_puskesmas_jalan,
                    j.jarak_m AS jarak_jalan_m
             FROM kelurahan k
             JOIN (
                 SELECT d.*, ROW_NUMBER() OVER (PARTITION BY d.kode_pum ORDER BY d.jarak_m, d.kode_puskesmas) AS urutan
                 FROM (
                     SELECT k2.kode_pum, p.kode AS kode_puskesmas, p.nama AS nama_puskesmas,
                            ST_Distance(k2.titik_wakil, p.titik) AS jarak_m
                     FROM kelurahan k2 CROSS JOIN puskesmas p
                 ) d
             ) t ON t.kode_pum = k.kode_pum AND t.urutan = 1
             LEFT JOIN jarak_jalan j ON j.kode_pum = k.kode_pum
             LEFT JOIN puskesmas pj ON pj.kode = j.kode_puskesmas
             ORDER BY k.kode_pum'
        );
    }

    public function puskesmas(): array
    {
        return DB::select(
            'SELECT p.kode, p.nama, p.alamat_kemenkes, p.alamat_situs,
                    k.nama AS kelurahan, k.kecamatan,
                    ST_Latitude(p.titik) AS lat, ST_Longitude(p.titik) AS lon
             FROM puskesmas p JOIN kelurahan k ON k.kode_pum = p.kode_kelurahan
             ORDER BY p.nama'
        );
    }

    /** Kelurahan yang memuat titik, atau null jika titik di luar Kota Serang. */
    public function kelurahanPada(float $lat, float $lon): ?object
    {
        return DB::selectOne(
            'SELECT kode_pum, nama, kecamatan FROM kelurahan WHERE ST_Contains(batas, '.self::TITIK.') LIMIT 1',
            [$this->wkt($lat, $lon)],
        );
    }

    public function terdekatDari(float $lat, float $lon, int $jumlah = 3): array
    {
        return DB::select(
            'SELECT p.kode, p.nama, p.alamat_situs,
                    ST_Latitude(p.titik) AS lat, ST_Longitude(p.titik) AS lon,
                    ST_Distance(p.titik, '.self::TITIK.') AS jarak_m
             FROM puskesmas p ORDER BY jarak_m, p.kode LIMIT ?',
            [$this->wkt($lat, $lon), $jumlah],
        );
    }

    private function wkt(float $lat, float $lon): string
    {
        return sprintf('POINT(%.8F %.8F)', $lon, $lat);
    }
}
