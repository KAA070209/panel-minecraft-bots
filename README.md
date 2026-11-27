# MineBotPanel

Panel web untuk membuat, menjalankan, dan memantau bot Minecraft `mc-afk-bot` dari satu dashboard. Proyek ini menggabungkan frontend Next.js, backend Express/TypeScript, WebSocket real-time, dan database (PostgreSQL di produksi, SQLite untuk pengembangan lokal).

## Daftar isi

- [Fitur](#fitur)
- [Struktur proyek](#struktur-proyek)
- [Menjalankan secara lokal](#menjalankan-secara-lokal)
- [Akun demo](#akun-demo)
- [Variabel lingkungan](#variabel-lingkungan)
- [Endpoint API](#endpoint-api)
- [Arsitektur bot](#arsitektur-bot)
- [Menjalankan dengan Docker](#menjalankan-dengan-docker)
- [Catatan kompatibilitas](#catatan-kompatibilitas)
- [Troubleshooting](#troubleshooting)

## Fitur

- Landing page lengkap dengan penjelasan fitur, cara kerja, harga, FAQ, dan CTA.
- Autentikasi register/login/logout memakai JWT dalam cookie `httpOnly`.
- Dashboard terlindungi dengan statistik bot, uptime, dan aktivitas terbaru.
- CRUD bot: buat, edit, hapus, dan lihat detail bot.
- Kontrol `start`, `stop`, dan `restart` bot dari panel.
- Status bot live dan konsol log real-time melalui WebSocket.
- Pengiriman perintah bot langsung dari browser (misalnya `status`, `pos`, `inv`, `farm`).
- Server tersimpan: host, port, dan versi Minecraft favorit.
- Halaman profil, pengaturan notifikasi, dan ubah password.
- Panel admin untuk melihat pengguna, bot, worker, dan log sistem.
- Enkripsi password bot di database dan isolasi token kontrol per proses.
- Skema Prisma + SQL untuk PostgreSQL, dengan fallback SQLite memakai `node:sqlite` bawaan Node.js.

## Struktur proyek

```text
.
├── app/                    # (tidak dipakai; frontend ada di frontend/)
├── backend/
│   ├── db/schema.sql       # skema SQLite/PostgreSQL yang dipakai runtime
│   ├── prisma/schema.prisma# skema Prisma untuk deployment PostgreSQL
│   ├── scripts/            # setup database & seed akun demo
│   └── src/
│       ├── bots/           # BotManager + worker client
│       ├── db/store.ts     # adapter SQL (SQLite/Postgres)
│       ├── modules/        # route auth, bot, server, stat, admin
│       ├── realtime/ws.ts  # gateway WebSocket
│       └── server.ts       # bootstrap Express + WebSocket
├── frontend/
│   ├── app/                # App Router: landing, auth, dashboard, admin
│   ├── components/         # AuthProvider, UI, shell, hook WebSocket
│   └── lib/                # API client, tipe, utilitas
├── mc-afk-bot/             # worker existing yang dipanggil backend
├── docker-compose.yml
├── Dockerfile (backend/, frontend/)
├── prd.md
└── package.json            # npm workspaces root
```

## Menjalankan secara lokal

### Prasyarat

- Node.js **24.x** direkomendasikan (diperlukan `node:sqlite` untuk SQLite).
- npm 10+.
- Tidak memerlukan PostgreSQL untuk development; SQLite dipakai otomatis.

### Langkah

```bash
npm install
npm run setup
npm run seed
npm run dev
```

- Frontend: http://localhost:3000
- Backend API: http://localhost:4000/api/health
- WebSocket: `ws://localhost:4000/ws`

Jalankan hanya backend atau frontend:

```bash
npm run dev:backend
npm run dev:frontend
```

Build dan typecheck:

```bash
npm run typecheck
npm run build
```

Production lokal (setelah build):

```bash
npm run start
npm run start:frontend
```

## Akun demo

Seed menciptakan dua akun:

| Role  | Email                       | Password    |
| ----- | --------------------------- | ----------- |
| ADMIN | `admin@minebotpanel.local`  | `Admin12345`|
| USER  | `demo@minebotpanel.local`   | `Demo12345` |

Kredensial ini bisa diisi otomatis dari halaman `/login`. Untuk produksi, jalankan tanpa `npm run seed` atau ubah variabel seed.

## Variabel lingkungan

Salin `.env.example` menjadi `.env` lalu sesuaikan.

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Alamat backend yang dipakai frontend |
| `PORT` | `4000` | Port backend |
| `JWT_SECRET` | random dev | Rahasia signing JWT |
| `JWT_EXPIRES_IN` | `7d` | Masa berlaku token |
| `CORS_ORIGIN` | `http://localhost:3000` | Origin frontend yang diizinkan, dipisah koma |
| `DATABASE_URL` | `file:./data/minebotpanel.db` | `file:` untuk SQLite, `postgres://...` untuk PostgreSQL |
| `BOT_ENCRYPTION_KEY` | `JWT_SECRET` | Kunci enkripsi password bot |
| `BOT_WORKER_DIR` | `./mc-afk-bot` | Direktori worker relatif terhadap root proyek |
| `BOT_WORKER_ENTRY` | `./index.js` | Entry point worker |
| `BOT_CONTROL_PORT_START` | `8790` | Port awal API kontrol tiap bot |
| `BOT_RUNTIME_DIR` | `./backend/runtime` | Tempat konfigurasi bot yang dihasilkan |
| `RESTORE_BOTS_ON_BOOT` | `true` | Nyalakan ulang bot yang sebelumnya aktif saat backend start |
| `MAX_LOGS_PER_BOT` | `1000` | Maksimal log yang disimpan per bot |

Untuk PostgreSQL:

```env
DATABASE_URL=postgres://minebotpanel:password@localhost:5432/minebotpanel
npm run setup
npm run seed
```

## Endpoint API

Semua endpoint diawali `/api`. Cookie `mbp_token` dikirim otomatis oleh browser.

### Auth

| Method | Path | Fungsi |
| --- | --- | --- |
| POST | `/auth/register` | Daftar akun |
| POST | `/auth/login` | Masuk |
| POST | `/auth/logout` | Keluar |
| GET | `/auth/me` | Data user aktif |
| PATCH | `/auth/profile` | Ubah nama/email/preferensi notifikasi |
| POST | `/auth/password` | Ubah password |
| DELETE | `/auth/account` | Hapus akun beserta bot |

### Bot & server

| Method | Path | Fungsi |
| --- | --- | --- |
| GET/POST | `/bots` | Daftar / buat bot |
| GET/PATCH/DELETE | `/bots/:id` | Detail / edit / hapus bot |
| POST | `/bots/:id/start` | Jalankan bot |
| POST | `/bots/:id/stop` | Matikan bot |
| POST | `/bots/:id/restart` | Restart bot |
| GET | `/bots/:id/status` | Status terbaru dari worker |
| GET | `/bots/:id/logs` | Riwayat log bot |
| POST | `/bots/:id/command` | Kirim perintah ke bot |
| GET/POST | `/servers` | Daftar / buat server |
| PATCH/DELETE | `/servers/:id` | Edit / hapus server |
| GET | `/stats` | Statistik dashboard user |

### Admin

| Method | Path | Fungsi |
| --- | --- | --- |
| GET | `/admin/overview` | Ringkasan pengguna, bot, worker |
| GET | `/admin/users` | Daftar pengguna |
| PATCH | `/admin/users/:id` | Ubah role/aktif/limit/plan |
| GET | `/admin/bots` | Semua bot |
| POST | `/admin/bots/:id/start` | Jalankan bot pengguna |
| POST | `/admin/bots/:id/stop` | Matikan bot pengguna |
| POST | `/admin/bots/:id/restart` | Restart bot pengguna |
| DELETE | `/admin/bots/:id` | Hapus bot pengguna |
| GET | `/admin/logs` | Log sistem |
| GET | `/admin/workers` | Informasi worker |

## Arsitektur bot

Backend tidak memodifikasi source `mc-afk-bot`. Setiap kali bot dijalankan:

1. Backend membuat file konfigurasi sementara di `backend/runtime/<botId>.json` berisi server, username, dan API kontrol.
2. Proses worker di-spawn dengan `MC_CONFIG`, `MC_NO_ENV_FILE=1`, `MC_API=1`, serta port dan token kontrol unik.
3. Backend membaca stdout/stderr, mem-parse log, lalu menyimpannya ke database.
4. Event `bot:log` dan `bot:status` disiarkan ke browser pemilik bot melalui WebSocket `/ws`.
5. Perintah dari konsol diteruskan ke `POST /api/command` worker dan hasilnya dikembalikan sebagai log.

Status yang dikenal: `CREATED`, `STARTING`, `ONLINE`, `STOPPING`, `STOPPED`, `RESTARTING`, `ERROR`.

## Menjalankan dengan Docker

```bash
cp .env.example .env
# ubah JWT_SECRET, POSTGRES_PASSWORD, BOT_ENCRYPTION_KEY
docker compose up --build -d
```

- Frontend: http://localhost:3000
- Backend: http://localhost:4000/api/health

Seed demo bisa diaktifkan dengan `SEED_DEMO=true` saat `docker compose up`.

Jika panel diakses dari host lain, ubah `NEXT_PUBLIC_API_URL` dan `CORS_ORIGIN` ke alamat IP/domain yang sesuai sebelum rebuild frontend.

Batas resource container diatur di `docker-compose.yml` (`cpus` dan `mem_limit` untuk backend).

## Catatan kompatibilitas

- `mc-afk-bot` hanya mendukung login Minecraft **offline**. Panel menyimpan bot dengan mode `microsoft`, tetapi `start` akan ditolak dengan kode `MICROSOFT_UNSUPPORTED`.
- Database produksi memakai PostgreSQL. Adapter runtime juga mendukung SQLite melalui `node:sqlite` agar development lokal tidak memerlukan server database.
- Skema Prisma tersedia di `backend/prisma/schema.prisma` sebagai referensi deployment; runtime memakai `backend/db/schema.sql` agar adapter yang sama bisa dipakai untuk kedua database.
- File konfigurasi worker dibuat per bot dan tidak memakai `mc-afk-bot/config.json` yang sudah berisi kredensial lama.

## Troubleshooting

**Port 4000 sudah dipakai.** Hentikan proses lama atau ubah `PORT` di `.env` dan `NEXT_PUBLIC_API_URL` di frontend.

**WebSocket tidak tersambung.** Pastikan cookie `mbp_token` terkirim ke origin backend dan `CORS_ORIGIN` mencakup alamat frontend. Gateway menolak koneksi tanpa token yang valid.

**Bot gagal start dengan `WORKER_MISSING`.** Pastikan folder `mc-afk-bot` dan `index.js` tersedia di path yang ditentukan `BOT_WORKER_DIR`.

**Bot gagal start dengan `MICROSOFT_UNSUPPORTED`.** Ganti mode login menjadi `offline` dan pastikan server mengizinkan koneksi offline.

**Log tidak muncul.** Pastikan bot berstatus `ONLINE`, lalu buka halaman konsol. Log lama tetap tersedia lewat endpoint `/api/bots/:id/logs`.

**Database SQLite belum ada.** Jalankan `npm run setup` untuk membuat tabel, lalu `npm run seed` untuk akun demo.
