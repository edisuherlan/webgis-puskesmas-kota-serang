<?php

use App\Http\Controllers\AksesController;
use Illuminate\Support\Facades\Route;

Route::get('/kelurahan', [AksesController::class, 'kelurahan']);
Route::get('/puskesmas', [AksesController::class, 'puskesmas']);
Route::get('/terdekat', [AksesController::class, 'terdekat']);
