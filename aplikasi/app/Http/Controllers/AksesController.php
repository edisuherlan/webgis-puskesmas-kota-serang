<?php

namespace App\Http\Controllers;

use App\Services\LayananJarak;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AksesController extends Controller
{
    public function __construct(private LayananJarak $jarak) {}

    public function kelurahan(): JsonResponse
    {
        $fitur = array_map(fn ($k) => [
            'type' => 'Feature',
            'id' => $k->kode_pum,
            'geometry' => json_decode($k->geometri),
            'properties' => [
                'kode_pum' => $k->kode_pum,
                'nama' => $k->nama,
                'kecamatan' => $k->kecamatan,
                'titik_wakil' => ['lat' => $k->lat, 'lon' => $k->lon],
                'geodesik' => [
                    'kode_puskesmas' => $k->kode_puskesmas,
                    'puskesmas' => $k->nama_puskesmas,
                    'jarak_m' => round($k->jarak_m, 3),
                ],
                'jalan' => $k->jarak_jalan_m === null ? null : [
                    'kode_puskesmas' => $k->kode_puskesmas_jalan,
                    'puskesmas' => $k->nama_puskesmas_jalan,
                    'jarak_m' => (float) $k->jarak_jalan_m,
                ],
            ],
        ], $this->jarak->terdekatSemuaKelurahan());

        return response()->json(['type' => 'FeatureCollection', 'features' => $fitur]);
    }

    public function puskesmas(): JsonResponse
    {
        return response()->json(['data' => $this->jarak->puskesmas()]);
    }

    public function terdekat(Request $request): JsonResponse
    {
        $data = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lon' => ['required', 'numeric', 'between:-180,180'],
        ]);
        $lat = (float) $data['lat'];
        $lon = (float) $data['lon'];

        $kelurahan = $this->jarak->kelurahanPada($lat, $lon);
        if ($kelurahan === null) {
            return response()->json(['message' => 'Titik berada di luar batas Kota Serang.'], 422);
        }

        return response()->json([
            'kelurahan' => $kelurahan,
            'puskesmas' => array_map(function ($p) {
                $p->jarak_m = round($p->jarak_m, 3);

                return $p;
            }, $this->jarak->terdekatDari($lat, $lon)),
        ]);
    }
}
