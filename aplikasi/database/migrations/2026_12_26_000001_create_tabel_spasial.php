<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kelurahan', function (Blueprint $table) {
            $table->string('kode_pum', 13)->primary();
            $table->string('nama', 100);
            $table->string('kecamatan', 100)->index();
            $table->geometry('batas', subtype: 'polygon', srid: 4326);
            $table->geometry('titik_wakil', subtype: 'point', srid: 4326);
            $table->spatialIndex('batas');
        });

        Schema::create('puskesmas', function (Blueprint $table) {
            $table->string('kode', 10)->primary();
            $table->string('nama', 100);
            $table->string('kode_kelurahan', 13);
            $table->string('alamat_kemenkes');
            $table->string('alamat_situs');
            $table->geometry('titik', subtype: 'point', srid: 4326);
            $table->spatialIndex('titik');
            $table->foreign('kode_kelurahan')->references('kode_pum')->on('kelurahan');
        });

        Schema::create('jarak_jalan', function (Blueprint $table) {
            $table->string('kode_pum', 13)->primary();
            $table->string('kode_puskesmas', 10);
            $table->decimal('jarak_m', 8, 1);
            $table->foreign('kode_pum')->references('kode_pum')->on('kelurahan');
            $table->foreign('kode_puskesmas')->references('kode')->on('puskesmas');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('jarak_jalan');
        Schema::dropIfExists('puskesmas');
        Schema::dropIfExists('kelurahan');
    }
};
