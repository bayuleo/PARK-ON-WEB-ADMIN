# Panduan untuk AI agent dan engineer

Berlaku untuk semua AI coding agent (Claude, Codex, Gemini, Copilot, dll.) dan anggota tim.
Bahasa dokumentasi, komentar kode, dan teks UI: Indonesia. Nama identifier kode: Inggris.

## Konteks

- Web admin (dashboard) Park-On untuk peran `tenant_admin`, `ops_admin`, `supervisor`, `finance`. Akun `jukir` tidak bisa login di sini.
- Backend: `bayuleo/PARK-ON-BACKEND` (Go). Aturan bisnis: repo knowledge `bayuleo/PARK-ON` dan `AGENTS.md` backend.
- Hanya buat layar untuk data yang endpoint-nya sudah ada di backend. Kendaraan, kartu, saldo, sesi parkir, pendapatan, setoran belum ada: jangan dibuat dengan data palsu.

## Stack

- Next.js 15 (App Router) + TypeScript strict, Ant Design 5 (locale `id_ID`), TanStack Query, Leaflet (peta OpenStreetMap).
- Client API: `openapi-fetch` dengan tipe dari `api/openapi.yaml` (spec-first). **Jangan menulis tipe request/response API dengan tangan.**

## Kontrak API

- `api/openapi.yaml` adalah salinan dari repo backend. Perbarui dengan `npm run api:sync` (dari `../PARK-ON-BACKEND`) atau `npm run api:sync -- --github`, lalu commit `api/openapi.yaml` dan `src/api/schema.d.ts` bersama. CI gagal jika keduanya tidak sinkron.
- Endpoint belum ada di spec → ubah spec di repo backend dulu, bukan di sini.
- Error API: `{"code","message","request_id"}`. Tampilkan `message` ke pengguna; pakai `code` untuk logika (mis. memetakan ke field form). Jangan mencocokkan teks `message`.

## Autentikasi (BFF)

- Browser **tidak pernah** memegang token. Login lewat `POST /api/auth/login` (route handler) yang menyimpan token di cookie httpOnly `po_access` dan `po_refresh`.
- Semua panggilan API dari browser lewat `/api/backend/<path backend>` (`src/app/api/backend/[...path]/route.ts`). Proxy menempelkan token, refresh saat `token_expired`, lalu mengulang sekali. Backend tidak perlu CORS.
- Refresh token sekali pakai (rotasi). Refresh diserialkan per token di `src/lib/server/session.ts`; jangan memanggil `/v1/auth/refresh` dari tempat lain. Jika web admin dijalankan lebih dari satu instance, cache refresh harus pindah ke Redis atau pakai sticky session.
- Proxy hanya meneruskan path yang ada di daftar `ALLOWED`. Tambahkan prefix baru di sana bila perlu (mis. `/v1/me/` tidak boleh).
- Respons 401 `session_expired` → client mengarahkan ke `/login?next=...` (middleware `sessionGuard` di `src/api/client.ts`).
- Kode di `src/lib/server/` hanya untuk server (`import "server-only"`).

## Peran

- `src/lib/roles.ts` (`PERMISSIONS`) mencerminkan aturan peran di handler backend (`internal/<modul>/http.go`). Dipakai untuk menyaring menu, menampilkan `NoAccess`, dan menyembunyikan tombol; backend tetap penentu (403 `forbidden`). Saat backend mengubah peran sebuah endpoint, ubah juga di sini.
- Catatan: Keuangan (`finance`) boleh membaca presensi tetapi tidak boleh membaca pegawai/penempatan. Halaman yang memakai keduanya harus tetap jalan tanpa data pegawai.

## Aturan UI dari backend

- Uang: rupiah integer. Format dengan `Intl.NumberFormat("id-ID")`, jangan float.
- Lokasi tanpa lat/lng → presensi jukir ditolak (`location_no_coordinates`); tampilkan peringatan jelas.
- `PUT` lokasi mengganti seluruh isi: kirim semua field.
- Kode (lokasi, grup area, tarif): `^[A-Z0-9][A-Z0-9_-]{1,39}$`, huruf besar.
- Tarif: perubahan = versi baru, tidak boleh mundur ke masa lalu, versi lama read-only. Field yang tidak dipakai skema harus dikirim kosong (lihat `fromForm` di `TariffForm.tsx`).
- Biaya resmi hanya dari backend (`POST /v1/admin/tariffs/quote`). `src/lib/tariff-preview.ts` adalah salinan `tariff.Calculate` khusus untuk contoh biaya di form; test-nya menyalin kasus `calc_test.go`. Jika calc.go berubah, ubah keduanya.
- Kode enrollment perangkat hanya muncul sekali (24 jam): tampilkan jelas dan bisa disalin/dicetak.
- Nomor HP dikirim dalam E.164 (`+62...`); pengguna boleh mengetik `08...` (`src/lib/phone.ts`).
- Web admin di dev server diakses lewat HTTP, jadi `navigator.clipboard` tidak ada; pakai `copyText` (`src/lib/clipboard.ts`).
- Modal form: `form.validateFields()` melempar error saat tidak valid; tangkap (`.catch(() => null)`) supaya tidak jadi unhandled rejection.

## Struktur

```
api/openapi.yaml            salinan kontrak backend
src/api/                    client openapi-fetch + tipe hasil generate (schema.d.ts, jangan diedit)
src/app/(admin)/            halaman setelah login (layout = AdminShell)
src/app/login/              halaman login
src/app/api/                route handler BFF (auth, proxy)
src/components/             komponen UI bersama
src/lib/queries.ts          hook TanStack Query per endpoint
src/lib/server/             kode khusus server (sesi, refresh)
mock/server.mjs             mock backend untuk dev di luar kantor
```

- Halaman baru: tambahkan hook di `src/lib/queries.ts`, halaman di `src/app/(admin)/<nama>/`, dan menu di `src/components/AdminShell.tsx`.
- Path URL dalam bahasa Indonesia (`/lokasi`, `/grup-area`, `/pegawai`).

## Perintah

```
npm run dev         # http://localhost:3000, butuh PARKON_API_URL di .env.local
npm run mock        # mock backend di :8081
npm run typecheck
npm run lint
npm test            # vitest
npm run build
npm run api:sync    # salin spec dari backend + generate tipe
./scripts/dev-server-up.sh   # di dev server kantor (WSL): build + jalankan mode produksi di :8090
```

## Keamanan

- Tidak ada password, token, atau URL rahasia di repo. `.env*` diabaikan git kecuali `.env.example`.
- Jangan menyimpan token atau data pribadi (NIK, nomor HP pemilik) di `localStorage`.
- Redirect setelah login hanya ke path internal (lihat `safeNext`).
