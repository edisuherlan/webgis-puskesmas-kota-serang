<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AksesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->artisan('jai:impor')->assertSuccessful();
    }

    public function test_kelurahan_memuat_67_poligon_dengan_puskesmas_terdekat(): void
    {
        $fitur = $this->getJson('/api/kelurahan')->assertOk()->assertJsonCount(67, 'features')->json('features');

        foreach ($fitur as $f) {
            $this->assertSame('Polygon', $f['geometry']['type']);
            $this->assertCount(2, $f['geometry']['coordinates'][0][0]);
            $this->assertEqualsWithDelta(106.16, $f['geometry']['coordinates'][0][0][0], 0.15);
            $this->assertGreaterThan(0, $f['properties']['geodesik']['jarak_m']);
        }
    }

    public function test_dua_sukawana_tetap_terpisah(): void
    {
        $sukawana = collect($this->getJson('/api/kelurahan')->json('features'))
            ->where('properties.nama', 'Sukawana')
            ->pluck('properties.kecamatan', 'id');

        $this->assertEquals(['36.73.01.1008' => 'Serang', '36.73.04.1007' => 'Curug'], $sukawana->sortKeys()->all());
    }

    public function test_halaman_peta_terbuka(): void
    {
        $this->withoutVite()->get('/')->assertOk()->assertSee('Puskesmas terdekat di Kota Serang');
    }

    public function test_puskesmas_berjumlah_16(): void
    {
        $this->getJson('/api/puskesmas')->assertOk()->assertJsonCount(16, 'data');
    }

    public function test_titik_puskesmas_mengembalikan_dirinya_sendiri(): void
    {
        $this->getJson('/api/terdekat?lat=-6.1184992&lon=106.2128603')
            ->assertOk()
            ->assertJsonPath('kelurahan.kode_pum', '36.73.03.1009')
            ->assertJsonPath('puskesmas.0.nama', 'Kalodran')
            ->assertJsonPath('puskesmas.0.jarak_m', 0)
            ->assertJsonCount(3, 'puskesmas');
    }

    public function test_titik_di_luar_kota_ditolak(): void
    {
        $this->getJson('/api/terdekat?lat=-6.2088&lon=106.8456')
            ->assertStatus(422)
            ->assertJsonPath('message', 'Titik berada di luar batas Kota Serang.');
    }

    public function test_koordinat_tidak_sah_ditolak(): void
    {
        $this->getJson('/api/terdekat?lat=abc')->assertStatus(422)->assertJsonValidationErrors(['lat', 'lon']);
    }
}
