# Park-On Web Admin

Dashboard web admin sistem parkir digital Park-On. Next.js + TypeScript + Ant Design, memanggil backend [PARK-ON-BACKEND](https://github.com/bayuleo/PARK-ON-BACKEND) lewat route handler Next.js (token di cookie httpOnly, tanpa CORS).

Aturan untuk engineer dan AI agent: [AGENTS.md](AGENTS.md).

## Yang sudah ada

| Layar | Endpoint backend |
|---|---|
| Login (email/HP, pilih tenant, akun terkunci) | `/v1/auth/login`, `/refresh`, `/logout`, `/me` |
| Beranda (ringkasan master lokasi) | `/v1/admin/locations`, `/area-groups` |
| Lokasi: daftar + filter, tambah, ubah, peta titik + radius presensi | `/v1/admin/locations` |
| Grup area: daftar, tambah | `/v1/admin/area-groups` |
| Tarif: daftar, buat, riwayat versi, versi baru (terjadwal), contoh biaya | `/v1/admin/tariffs`, `/tariffs/{code}/versions` |
| Tarif lokasi (tab di detail lokasi): tarif berlaku per kendaraan, tetapkan/jadwalkan, riwayat, simulasi biaya | `/v1/admin/locations/{id}/tariffs`, `/tariffs/quote` |

| Pegawai: daftar, tambah (opsional langsung buat akun login), detail + penempatannya | `/v1/admin/employees` |
| Penempatan: berlaku pada tanggal / akan datang / semua, lokasi tanpa petugas, tambah | `/v1/admin/placements` |
| Presensi: rekap per tanggal, yang belum presensi, unduh CSV | `/v1/admin/attendance` |
| Perangkat HP jukir: daftar, daftarkan (kode aktivasi sekali tampil, salin/cetak), cabut | `/v1/admin/devices` |

Menu hanya menampilkan halaman yang boleh dibuka peran pengguna (lihat `src/lib/roles.ts`).

Semua endpoint admin yang ada di backend v0.3.x sudah punya layar. Berikutnya menunggu modul parkir (S2): kendaraan, kartu, saldo, sesi parkir, pendapatan, setoran.

## Menjalankan

Butuh Node.js 20+.

```
npm install
cp .env.example .env.local
npm run dev
```

Buka http://localhost:3000. `npm run dev` memakai Turbopack. Kunjungan pertama ke tiap halaman tetap butuh kompilasi; untuk sekadar mencoba, `npm run build && npm run start` jauh lebih cepat.

Windows: jika PowerShell menolak `npm` (execution policy), jalankan sekali `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, atau pakai `npm.cmd`.

- **Di kantor:** `PARKON_API_URL=http://192.168.100.37:8080` (dev server). Login dengan admin tenant KMLG.
- **Di luar kantor:** jalankan mock lalu arahkan ke sana:

  ```
  npm run mock                                   # terminal 1, port 8081
  PARKON_API_URL=http://127.0.0.1:8081 npm run dev   # terminal 2
  ```

  Akun mock (password `rahasia123`): `admin@contoh.id` (tenant_admin), `ops@contoh.id` (ops_admin, mode baca untuk lokasi), `keu@contoh.id` (finance), `multi@contoh.id` (dua tenant), `jukir@contoh.id` (ditolak). `MOCK_ACCESS_SECONDS=40 npm run mock` membuat token akses cepat kedaluwarsa untuk menguji refresh.

## Kontrak API

`api/openapi.yaml` disalin dari repo backend dan tipe client digenerate darinya:

```
npm run api:sync                 # dari ../PARK-ON-BACKEND
npm run api:sync -- --github     # dari GitHub (branch main)
```

Commit `api/openapi.yaml` dan `src/api/schema.d.ts` bersama.

## Deploy ke dev server

```
docker build -t parkon-web-admin .
docker run -d --name parkon-web-admin --network host -e PARKON_API_URL=http://127.0.0.1:8080 parkon-web-admin
```

Web admin terbuka di port 3000. Cookie sesi otomatis `Secure` hanya jika diakses lewat HTTPS.
