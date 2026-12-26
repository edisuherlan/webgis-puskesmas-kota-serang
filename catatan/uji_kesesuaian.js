// Membandingkan hasil API aplikasi dengan hitungan acuan Vincenty,
// lalu mengukur waktu jawab. Jalankan saat aplikasi aktif.
const fs = require("fs");
const path = require("path");
const os = require("os");

const URL_DASAR = process.argv[2] || "http://127.0.0.1:8099";
const ULANG = 100;
const BATAS_SELISIH_M = 1;

function bacaCsv(jalur) {
  const [kepala, ...baris] = fs.readFileSync(jalur, "utf8").trim().split(/\r?\n/).map((l) => l.split(","));
  return baris.map((b) => Object.fromEntries(kepala.map((k, i) => [k, b[i]])));
}

function persentil(urut, p) {
  return urut[Math.min(urut.length - 1, Math.ceil(p * urut.length) - 1)];
}

function median(urut) {
  const t = urut.length / 2;
  return urut.length % 2 ? urut[Math.floor(t)] : (urut[t - 1] + urut[t]) / 2;
}

async function ambil(jalur) {
  const mulai = performance.now();
  const res = await fetch(URL_DASAR + jalur);
  const isi = await res.text();
  const ms = performance.now() - mulai;
  if (!res.ok) throw new Error(`${jalur} menjawab ${res.status}`);
  return { ms, isi };
}

async function ukur(daftarJalur) {
  for (let i = 0; i < 5; i++) await ambil(daftarJalur[i % daftarJalur.length]);
  const waktu = [];
  let bita = 0;
  for (let i = 0; i < ULANG; i++) {
    const r = await ambil(daftarJalur[i % daftarJalur.length]);
    waktu.push(r.ms);
    bita = Math.max(bita, Buffer.byteLength(r.isi));
  }
  waktu.sort((a, b) => a - b);
  return {
    permintaan: ULANG,
    median_ms: Number(median(waktu).toFixed(1)),
    persentil_95_ms: Number(persentil(waktu, 0.95).toFixed(1)),
    maks_ms: Number(waktu[waktu.length - 1].toFixed(1)),
    ukuran_jawaban_maks_bita: bita,
  };
}

(async () => {
  const acuan = bacaCsv(path.join(__dirname, "../data/jarak_kelurahan_puskesmas_terdekat.csv"));
  const fitur = JSON.parse((await ambil("/api/kelurahan")).isi).features;
  const aplikasi = new Map(fitur.map((f) => [f.id, f.properties]));

  const baris = [["kode_pum", "kelurahan", "kode_pkm_acuan", "kode_pkm_aplikasi", "jarak_acuan_m", "jarak_aplikasi_m", "selisih_m", "puskesmas_sama"]];
  const selisih = [];
  let sama = 0;
  for (const a of acuan) {
    const p = aplikasi.get(a.kode_pum);
    if (!p) throw new Error("Kelurahan hilang dari aplikasi: " + a.kode_pum);
    const d = Math.abs(p.geodesik.jarak_m - Number(a.jarak_m));
    const cocok = p.geodesik.kode_puskesmas === a.kode_pkm;
    selisih.push(d);
    if (cocok) sama++;
    baris.push([a.kode_pum, a.kelurahan, a.kode_pkm, p.geodesik.kode_puskesmas, a.jarak_m, p.geodesik.jarak_m.toFixed(3), d.toFixed(3), cocok ? "ya" : "tidak"]);
  }
  selisih.sort((x, y) => x - y);

  const titik = acuan.map((a) => `/api/terdekat?lat=${a.lat_wakil}&lon=${a.lon_wakil}`);
  const ringkasan = {
    waktu_uji: new Date().toISOString(),
    jumlah_kelurahan_acuan: acuan.length,
    jumlah_kelurahan_aplikasi: fitur.length,
    puskesmas_terdekat_sama: sama,
    selisih_maks_m: Number(selisih[selisih.length - 1].toFixed(3)),
    selisih_median_m: Number(median(selisih).toFixed(3)),
    ketelitian_acuan_m: 0.1,
    batas_selisih_m: BATAS_SELISIH_M,
    lulus: sama === acuan.length && fitur.length === acuan.length && selisih[selisih.length - 1] <= BATAS_SELISIH_M,
    waktu_jawab: {
      "/api/kelurahan": await ukur(["/api/kelurahan"]),
      "/api/terdekat": await ukur(titik),
    },
    lingkungan: {
      prosesor: os.cpus()[0].model.trim(),
      memori_gb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
      sistem_operasi: `${os.type()} ${os.release()}`,
      klien: `Node ${process.version}, komputer yang sama dengan server`,
    },
  };

  fs.writeFileSync(path.join(__dirname, "../data/uji_kesesuaian_aplikasi.csv"), baris.map((b) => b.join(",")).join("\n") + "\n");
  fs.writeFileSync(path.join(__dirname, "../data/ringkasan_uji_kesesuaian.json"), JSON.stringify(ringkasan, null, 2) + "\n");
  console.log(JSON.stringify(ringkasan, null, 2));
  if (!ringkasan.lulus) process.exitCode = 1;
})();
