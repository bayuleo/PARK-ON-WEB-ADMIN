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

## Deploy ke dev server kantor

Web admin berjalan permanen di dev server (laptop IDS_SI, WSL Ubuntu) dalam mode produksi, di samping API backend. Tim cukup membuka **http://192.168.100.37:8090**, tanpa menjalankan `npm run dev` sendiri.

Sekali di awal (terminal Ubuntu WSL):

```
cd ~
git clone https://github.com/bayuleo/PARK-ON-WEB-ADMIN.git park-on-web-admin
cd park-on-web-admin
./scripts/dev-server-up.sh
```

Memperbarui setelah ada merge ke `main`:

```
cd ~/park-on-web-admin && git pull && ./scripts/dev-server-up.sh
```

Script membangun image Docker (Next.js standalone), menjalankan container `parkon-web-admin` dengan `restart: unless-stopped` (ikut hidup lagi saat WSL menyala), lalu menunggu `/api/health`. Container memakai network host, jadi API dipanggil di `http://127.0.0.1:8080`. Port 8090 ada di rentang 8000-8099 yang sudah dibuka firewall untuk jaringan kantor; ganti dengan `PARKON_WEB_PORT=8091 ./scripts/dev-server-up.sh` bila perlu.

- Cek: `curl http://192.168.100.37:8090/api/health` → `{"status":"ok","version":"<commit>","backend":"ok"}`
- Log: `docker compose -f deploy/compose.dev.yml -p parkon-web logs -f`
- Berhenti: `docker compose -f deploy/compose.dev.yml -p parkon-web down`

Memori dibatasi 512 MB (laptop 8 GB, WSL 5 GB). Cookie sesi otomatis `Secure` hanya jika diakses lewat HTTPS.
