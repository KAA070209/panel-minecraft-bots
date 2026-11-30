# MineBotPanel

Panel web untuk membuat, menjalankan, dan memantau bot Minecraft `mc-afk-bot` dari satu dashboard. Proyek ini menggabungkan frontend Next.js, backend Express/TypeScript, WebSocket real-time, dan database (PostgreSQL di produksi, SQLite untuk pengembangan lokal).

## Daftar isi

- [Fitur](#fitur)
- [Struktur proyek](#struktur-proyek)
- [Menjalankan secara lokal](#menjalankan-secara-lokal)
- [Akun demo](#akun-demo)
- [Paket & kuota bot](#paket--kuota-bot)
- [Variabel lingkungan](#variabel-lingkungan)
- [Endpoint API](#endpoint-api)
- [Arsitektur bot](#arsitektur-bot)
- [Menjalankan dengan Docker](#menjalankan-dengan-docker)
- [Catatan kompatibilitas](#catatan-kompatibilitas)
- [Troubleshooting](#troubleshooting)

## Fitur

- Landing page lengkap dengan penjelasan fitur, cara kerja, harga, FAQ, dan CTA.
- Autentikasi register/login/logout memakai JWT dalam cookie `httpOnly`; logout mencabut token di server sehingga sesi lama tidak bisa dipakai lagi.
- Login Discord (OAuth2 + PKCE): akun baru dibuat otomatis atau ditautkan lewat email Discord yang terverifikasi, dengan alur persetujuan IP baru yang sama.
- Pemilihan paket saat pertama kali login; kuota bot divalidasi backend saat create/start.
- Dashboard terlindungi dengan statistik bot, uptime, dan aktivitas terbaru.
- CRUD bot: buat, edit, hapus, dan lihat detail bot.
- Kontrol `start`, `stop`, dan `restart` bot dari panel.
- Status bot live dan konsol log real-time melalui WebSocket.
- Pengiriman perintah bot langsung dari browser (misalnya `status`, `pos`, `inv`, `farm`).
- Auto `/back` saat bot mati di dalam game (setelah respawn), bisa dinonaktifkan/diganti lewat konfigurasi worker.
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
│   ├── scripts/            # setup database, bootstrap admin & seed akun demo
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
npm run seed:admin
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

`npm run start` pada backend menjalankan `setup` dan bootstrap admin otomatis sebelum API aktif, jadi tetap bekerja pada platform deploy yang hanya memanggil perintah `start`. Set `BOOTSTRAP_ADMIN=false` untuk menonaktifkannya.

## Akun admin & demo

Jalankan `npm run seed:admin` untuk memastikan satu akun ADMIN tersedia. Di Docker, perintah ini dijalankan otomatis saat container backend start selama `BOOTSTRAP_ADMIN=true` (default). Perintah ini idempoten: password admin yang sudah ada tidak akan ditimpa.

| Role       | Email                       | Password (default) |
| ---------- | --------------------------- | ------------------ |
| ADMIN      | `admin@minebotpanel.local`  | `Admin12345`       |
| USER/demo  | `demo@minebotpanel.local`   | `Demo12345`        |

Akun USER/demo hanya dibuat jika Anda menjalankan `npm run seed` atau `SEED_DEMO=true` pada Docker. Untuk produksi, ubah `SEED_ADMIN_PASSWORD` di `.env` sebelum pertama kali backend dijalankan. Kredensial default bisa diisi otomatis dari halaman `/login`.

## Paket & kuota bot

Paket `free` diaktifkan otomatis saat login/verifikasi email (atau saat sesi lama dimuat ulang), sehingga user langsung masuk dashboard tanpa perlu mengonfirmasi paket. Halaman `/dashboard/plans` tetap tersedia untuk upgrade ke paket berbayar. Pembuatan dan menyalakan bot ditolak dengan kode `PLAN_REQUIRED` hanya bila paket benar-benar belum terpilih (mis. data lama yang belum tersinkron).

| Paket | Kuota bot | Harga |
| --- | --- | --- |
| `free` | 1 bot | Gratis |
| `pro` | 5 bot | Rp 50.000 (sekali / permanen) |
| `enterprise` | 20 bot | Rp 149.000 (sekali / permanen) |

- Kuota dihitung dari total bot milik user saat membuat bot, dan dari jumlah bot aktif saat menyalakan bot.
- Memilih paket lebih kecil dari jumlah bot yang sudah dimiliki ditolak; hapus bot atau pilih paket lebih besar.
- Paket berbayar (`pro`, `enterprise`) permanen (pembayaran sekali) dan diproses via Duitku: user memilih paket → muncul form pembayaran (pilih metode) → backend membuat invoice Duitku → user menyelesaikan pembayaran → callback Duitku mengonfirmasi status → paket diaktifkan otomatis.
- Klik paket berbayar **tidak langsung mengganti paket**; paket baru aktif hanya setelah pembayaran terverifikasi.
- User bisa mengganti paket sendiri lewat menu **Paket** di sidebar (paket berbayar melewati pembayaran Duitku).
- Admin bisa mengubah paket **dan** batas bot per user lewat panel admin; batas manual mengalahkan kuota default paket.
- database yang sudah ada otomatis mendapat kolom `plan_selected`; baris lama dianggap sudah memilih paket.

## Pembayaran Duitku (paket berbayar)

1. Daftar/aktivasi merchant di [Duitku](https://passport.duitku.com/merchant), lalu buat proyek untuk mendapat **Merchant Code** dan **API Key**.
2. Isi di `.env`:

```env
DUITKU_MERCHANT_CODE=<merchant code dari duitku>
DUITKU_API_KEY=<api key dari duitku>
DUITKU_ENV=sandbox
DUITKU_CALLBACK_URL=https://api.example.com/api/payments/duitku/callback
DUITKU_RETURN_URL=https://panel.example.com/dashboard/plans
FRONTEND_URL=https://panel.example.com
```

`DUITKU_ENV` bernilai `sandbox` (default) atau `production`. Callback wajib berupa URL publik dengan port 80/443.
3. Arahkan callback Duitku ke backend:

```
POST https://<backend-host>/api/payments/duitku/callback
```

4. Alur di halaman `/dashboard/plans`: klik paket berbayar → form pembayaran muncul (user pilih QRIS / VA / e-wallet) → backend membuat invoice Duitku V2 `/v2/inquiry` → user diarahkan ke halaman pembayaran Duitku. Callback Duitku (`resultCode=00`, signature HMAC-SHA256) memverifikasi pembayaran dan mengaktifkan paket secara otomatis. Tombol **"Saya sudah bayar — cek sekarang"** memanggil `/transactionStatus` Duitku sebagai cadangan bila callback belum sampai. Endpoint `/api/plans/select` menolak paket berbayar tanpa order `PAID`.

## Variabel lingkungan

Salin `.env.example` menjadi `.env` lalu sesuaikan.

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Alamat backend yang dipakai frontend |
| `PORT` | `4000` | Port backend |
| `JWT_SECRET` | random dev | Rahasia signing JWT |
| `JWT_EXPIRES_IN` | `7d` | Masa berlaku token |
| `CORS_ORIGIN` | `http://localhost:3000` | Origin frontend yang diizinkan, dipisah koma |
| `TRUST_PROXY` | `1` | Percaya reverse proxy agar IP client dari `X-Forwarded-For` terbaca; `false` untuk disable, atau angka/IP/CIDR |
| `DATABASE_URL` | `file:./data/minebotpanel.db` | `file:` untuk SQLite, `postgres://...` untuk PostgreSQL |
| `BOT_ENCRYPTION_KEY` | `JWT_SECRET` | Kunci enkripsi password bot |
| `BOT_WORKER_DIR` | `./mc-afk-bot` | Direktori worker relatif terhadap root proyek |
| `BOT_WORKER_ENTRY` | `./index.js` | Entry point worker Java (dipakai worker) |
| `BOT_WORKER_BEDROCK_ENTRY` | `./bedrock.js` | Entry point spike Bedrock (dipakai worker) |
| `BOT_CONTROL_PORT_START` | `8790` | Port awal API kontrol tiap bot |
| `BOT_RUNTIME_DIR` | `./backend/runtime` | Tempat konfigurasi bot yang dihasilkan |
| `RESTORE_BOTS_ON_BOOT` | `true` | Nyalakan ulang bot yang sebelumnya aktif saat backend start |
| `MAX_LOGS_PER_BOT` | `1000` | Maksimal log yang disimpan per bot |
| `LOG_CLEANUP_INTERVAL_MS` | `3600000` | Interval pembersihan otomatis log bot dalam ms (default 1 jam); cleanup juga dijalankan sekali saat backend start |
| `BOT_LOG_RETENTION_MS` | `3600000` | Usia maksimal log bot sebelum dihapus dalam ms (default 1 jam); isi `0` untuk menghapus semua log tiap cleanup |
| `DUITKU_MERCHANT_CODE` | kosong | Merchant Code Duitku (jika kosong, pembayaran dinonaktifkan) |
| `DUITKU_API_KEY` | kosong | API Key Duitku untuk signature HMAC-SHA256 |
| `DUITKU_ENV` | `sandbox` | `sandbox` atau `production` |
| `DUITKU_CALLBACK_URL` | kosong | URL publik callback Duitku (production wajib diisi) |
| `DUITKU_RETURN_URL` | kosong | URL halaman tujuan setelah user selesai bayar |
| `FRONTEND_URL` | `http://localhost:3000` | Base URL frontend untuk return URL default dan redirect login Discord |
| `DISCORD_CLIENT_ID` | kosong | Client ID aplikasi Discord untuk login panel (kosong = tombol Discord menampilkan pesan belum dikonfigurasi) |
| `DISCORD_CLIENT_SECRET` | kosong | Client Secret Discord; hanya dipakai backend untuk menukar authorization code |
| `DISCORD_REDIRECT_URI` | kosong | Callback backend yang didaftarkan di Discord, mis. `http://localhost:4000/api/auth/discord/callback` |
| `RESEND_API_KEY` | kosong | API key Resend; jika diisi, email dikirim lewat HTTPS dan SMTP diabaikan (disarankan di Railway/Render/Fly) |
| `RESEND_FROM` | kosong | Alamat pengirim Resend yang sudah diverifikasi |
| `RESEND_API_URL` | `https://api.resend.com/emails` | Endpoint API Resend (biasanya tidak perlu diubah) |
| `SMTP_HOST` | kosong | Host SMTP untuk mengirim kode OTP; jika kosong, OTP hanya dicetak di log backend (mode simulasi) |
| `SMTP_PORT` | `587` | Port SMTP |
| `SMTP_TIMEOUT_MS` | `8000` | Timeout koneksi SMTP dalam ms; naikkan jika SMTP lambat |
| `SMTP_SECURE` | `false` | Gunakan TLS langsung (biasanya `true` untuk port 465) |
| `SMTP_USER` | kosong | Username SMTP |
| `SMTP_PASS` | kosong | Password/app password SMTP |
| `SMTP_FROM` | `MineBotPanel <no-reply@example.com>` | Alamat pengirim email OTP (pakai domain yang sudah diverifikasi) |
| `SMTP_DKIM_DOMAIN` | kosong | Domain untuk tanda tangan DKIM (opsional, tapi sangat disarankan) |
| `SMTP_DKIM_SELECTOR` | kosong | Selector record DKIM dari provider email |
| `SMTP_DKIM_PRIVATE_KEY` | kosong | Private key DKIM; newline boleh ditulis sebagai `\n` |
| `MAIL_UNSUBSCRIBE_URL` | kosong | URL `List-Unsubscribe` untuk email otomatis (opsional) |
| `OTP_EXPIRES_MINUTES` | `10` | Masa berlaku kode OTP |
| `OTP_LOG_ON_SMTP_ERROR` | `false` | Darurat: cetak OTP ke log backend saat SMTP gagal; jangan dipakai di produksi normal |
| `LOGIN_APPROVAL_EXPIRES_MINUTES` | `10` | Masa berlaku permintaan persetujuan login dari IP baru |
| `LOGIN_APPROVAL_RESEND_COOLDOWN_SECONDS` | `60` | Jeda minimum pengiriman ulang notifikasi persetujuan yang sama |
| `LOGIN_APPROVAL_MAX_PENDING` | `5` | Maksimal permintaan persetujuan aktif per user |
| `APP_NAME` | `MineBotPanel` | Nama aplikasi pada subjek email OTP |

### Agar email OTP masuk inbox (bukan spam)

Email OTP dikirim sebagai pesan transaksional: ada preheader, `Auto-Submitted`,
`X-Auto-Response-Suppress`, `Message-ID` yang memakai domain pengirim, dan
`X-Entity-Ref-ID` agar tiap kode tidak digabung dalam satu thread. Tidak ada
tautan/HTML promosi di dalam email. Selain itu, siapkan DNS domain pengirim:

1. **SPF** — tambahkan TXT record di domain `SMTP_FROM`, misalnya
   `v=spf1 include:<domain-penyedia-smtp> ~all` (sesuaikan dengan provider).
2. **DKIM** — ambil selector dan private key dari provider, lalu isi
   `SMTP_DKIM_DOMAIN`, `SMTP_DKIM_SELECTOR`, `SMTP_DKIM_PRIVATE_KEY`.
3. **DMARC** — mulai dengan `v=DMARC1; p=none; rua=mailto:laporan@domain Anda`
   sebelum memperketat ke `quarantine`/`reject`.
4. Pastikan domain & IP pengirim memiliki reputasi baik (jangan mengirim OTP
   lewat IP shared yang sering dipakai bulk mail) dan hindari kata promosi
   pada subjek.

Penempatan di inbox tidak bisa dijamin 100% oleh aplikasi—provider email
tetap memakai reputasi domain, hasil autentikasi SPF/DKIM/DMARC, dan preferensi
penerima. Setelah diperbarui, cek hasilnya dengan Gmail "Show original" atau
tools seperti mail-tester.com.

Untuk PostgreSQL:

```env
DATABASE_URL=postgres://minebotpanel:password@localhost:5432/minebotpanel
npm run setup
npm run seed
```

## Endpoint API

Semua endpoint diawali `/api`. Cookie `mbp_token` dikirim otomatis oleh browser.

Pendaftaran wajib melalui dua langkah: `POST /auth/register` menyimpan data pendaftaran sementara dan mengirim kode OTP 6 digit ke email (belum membuat user/session), lalu `POST /auth/verify-email` memverifikasi kode tersebut, membuat akun, dan menghasilkan token. Data akun baru masuk database hanya setelah OTP benar. Email OTP dikirim di background supaya request tidak lama saat SMTP lambat; `POST /auth/resend-verification` bisa dipakai jika email belum sampai (cooldown 60 detik). User yang belum verifikasi tidak bisa login (`EMAIL_NOT_VERIFIED`). Lupa kata sandi memakai tiga langkah: `POST /auth/forgot-password` mengirim OTP, `POST /auth/verify-password-reset-otp` menukar OTP dengan token reset sekali pakai, lalu `POST /auth/reset-password` menyimpan kata sandi baru memakai token tersebut. Tanpa `SMTP_HOST`, kode OTP dicetak di log backend untuk keperluan development.

### Auth

| Method | Path | Fungsi |
| --- | --- | --- |
| POST | `/auth/register` | Daftar akun dan kirim kode OTP ke email |
| POST | `/auth/verify-email` | Verifikasi kode OTP dan buat session |
| POST | `/auth/resend-verification` | Kirim ulang kode OTP (cooldown 60 detik) |
| POST | `/auth/forgot-password` | Kirim kode OTP reset kata sandi |
| POST | `/auth/verify-password-reset-otp` | Verifikasi OTP dan hasilkan token reset sekali pakai |
| POST | `/auth/reset-password` | Simpan kata sandi baru memakai token reset (bukan OTP langsung) |
| POST | `/auth/login` | Masuk (IP baru → `202 APPROVAL_REQUIRED`, bukan 403) |
| GET | `/auth/login-approval/:id` | Cek status permintaan persetujuan (dipakai halaman login saat polling) |
| GET | `/auth/login-approval/token/view?token=...` | Lihat detail permintaan lewat token dari email |
| POST | `/auth/login-approval/token/decision` | Setujui/tolak lewat token email (`{ token, action }`) |
| GET | `/auth/login-approvals` | Daftar permintaan menunggu (butuh session) |
| POST | `/auth/login-approvals/:id/decision` | Setujui/tolak dari dashboard (`{ action }`) |
| POST | `/auth/logout` | Keluar |
| GET | `/auth/me` | Data user aktif |
| PATCH | `/auth/profile` | Ubah nama/email/preferensi notifikasi |
| POST | `/auth/password` | Ubah password |
| DELETE | `/auth/account` | Hapus akun beserta bot |
| GET | `/auth/discord/start?next=/dashboard` | Mulai OAuth Discord (redirect ke Discord; butuh 3 variabel `DISCORD_*`) |
| GET | `/auth/discord/callback?code=...&state=...` | Callback Discord: tukar code, buat/tautkan user, lalu redirect ke frontend |
| POST | `/auth/discord/complete` | Selesaikan login Discord setelah IP baru disetujui (`{ approvalId }`) |

### Login dengan Discord

Tombol **Login Discord** di `/login` memakai OAuth2 authorization code + PKCE.
State dan PKCE verifier disimpan di cookie `httpOnly`, sedangkan `client_secret`
hanya dipakai backend saat menukar kode ke Discord. Langkah menyiapkannya:

1. Buat aplikasi di https://discord.com/developers/applications → **OAuth2**.
2. Tambahkan redirect URI di **OAuth2 → Redirects**, misalnya
   `http://localhost:4000/api/auth/discord/callback` saat development, atau
   `https://api.domain-anda.com/api/auth/discord/callback` di produksi.
   URL ini harus sama persis dengan `DISCORD_REDIRECT_URI`.
3. Isi `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, dan `DISCORD_REDIRECT_URI`
   di `.env`, lalu restart backend. Tanpa ketiganya, tombol Discord menampilkan
   pesan "belum dikonfigurasi".
4. Pastikan `FRONTEND_URL` menunjuk ke alamat panel yang bisa diakses browser,
   karena Discord akan mengembalikan user ke halaman `/auth/discord` di sana.

Perilaku akun:

- Email Discord **harus terverifikasi** (`scope=identify email`); jika tidak,
  login ditolak dengan `DISCORD_EMAIL_NOT_VERIFIED`.
- Jika `discord_id` sudah dikenal, akun tersebut langsung dipakai.
- Jika belum, akun dicari berdasarkan email Discord. Email yang sama akan
  ditautkan otomatis (dan ditandai terverifikasi). Link gagal bila email itu
  sudah ditautkan ke ID Discord lain (`DISCORD_ALREADY_LINKED`).
- User benar-benar baru dibuat otomatis dengan password acak, worker miliknya,
  dan paket Free aktif. Untuk bisa login dengan password, user perlu reset
  password lewat email OTP (pastikan SMTP/Resend aktif).
- Login Discord tetap memakai persetujuan IP baru. Setelah disetujui lewat email
  atau dashboard, halaman `/auth/discord` memanggil `/auth/discord/complete`
  secara otomatis (cookie pending berumur 10 menit).

### Persetujuan IP baru (menggantikan blokir IP)

Jika `allowed_ips` user tidak kosong dan permintaan datang dari IP/CIDR lain,
akses **tidak langsung ditolak**. Sistem membuat permintaan persetujuan:

1. Notifikasi dikirim ke email (link Setujui/Tolak, jadi sampai di HP/laptop)
   dan ke WebSocket `/ws` (toast di dashboard yang sedang terbuka).
2. Halaman login menampilkan status "menunggu persetujuan" dan melakukan
   polling `GET /auth/login-approval/:id`. Sesi **belum** dibuat sebelum
   persetujuan diberikan.
3. Setelah disetujui, IP otomatis ditambahkan ke `allowed_ips` secara permanen.
   Halaman login memakai `approvalId` sekali pakai lewat `POST /auth/login` untuk
   menyelesaikan login. Jika ditolak, semua sesi user dicabut.
4. Permintaan kedaluwarsa setelah `LOGIN_APPROVAL_EXPIRES_MINUTES` menit.
   Notifikasi di-throttle per IP (`LOGIN_APPROVAL_RESEND_COOLDOWN_SECONDS`).

Aturan yang sama dipakai saat JWT valid dipakai dari IP baru: request tetap
dilayani, tetapi owner mendapat notifikasi persetujuan (event WebSocket
`login:approval` / `login:approval:resolved`).

### Paket

| Method | Path | Fungsi |
| --- | --- | --- |
| GET | `/plans` | Daftar paket dan kuota bot (publik) |
| POST | `/plans/select` | Pilih/ganti paket akun sendiri |
| GET | `/payments/methods?plan=pro` | Daftar metode pembayaran Duitku aktif |
| POST | `/payments` | Buat checkout Duitku (`{ plan, paymentMethod }`) |
| GET | `/payments/:id` | Cek status order lokal; `?verify=1` mengecek status ke Duitku |
| POST | `/payments/duitku/callback` | Callback Duitku (verifikasi signature + aktifkan paket otomatis) |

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

Log bot dibersihkan otomatis setiap `LOG_CLEANUP_INTERVAL_MS` (default 1 jam): log yang lebih tua dari `BOT_LOG_RETENTION_MS` (default 1 jam) dihapus dari database, termasuk saat backend pertama kali start. Log sistem (admin) tidak ikut terhapus.

Status yang dikenal: `CREATED`, `STARTING`, `ONLINE`, `STOPPING`, `STOPPED`, `RESTARTING`, `ERROR`.

## Menjalankan dengan Docker

```bash
cp .env.example .env
# ubah JWT_SECRET, POSTGRES_PASSWORD, BOT_ENCRYPTION_KEY
docker compose up --build -d
```

- Frontend: http://localhost:3000
- Backend: http://localhost:4000/api/health

Akun ADMIN dibootstrap otomatis saat backend start (`BOOTSTRAP_ADMIN=true`). Atur `SEED_ADMIN_EMAIL` dan `SEED_ADMIN_PASSWORD` di `.env` sebelum `docker compose up` pertama kali. Seed akun demo bersifat opsional dan bisa diaktifkan dengan `SEED_DEMO=true` saat `docker compose up`.

Jika panel diakses dari host lain, ubah `NEXT_PUBLIC_API_URL` dan `CORS_ORIGIN` ke alamat IP/domain yang sesuai sebelum rebuild frontend.

Batas resource container diatur di `docker-compose.yml` (`cpus` dan `mem_limit` untuk backend).

## Catatan kompatibilitas

- `mc-afk-bot` hanya mendukung login Minecraft **offline**. Panel menyimpan bot dengan mode `microsoft`, tetapi `start` akan ditolak dengan kode `MICROSOFT_UNSUPPORTED`.
- Bot bisa dibuat dengan edisi `java` (default) atau `bedrock`. Engine Java memakai `mineflayer`; engine Bedrock (`mc-afk-bot/bedrock.js`) masih **spike**: koneksi offline, join, chat masuk/keluar, reconnect, dan status ke panel. Fitur AFK/farm/combat belum tersedia untuk Bedrock. Dependency `bedrock-protocol` dipasang sebagai optional dependency dan server online-mode/Realm belum didukung.
- Database produksi memakai PostgreSQL. Adapter runtime juga mendukung SQLite melalui `node:sqlite` agar development lokal tidak memerlukan server database.
- Skema Prisma tersedia di `backend/prisma/schema.prisma` sebagai referensi deployment; runtime memakai `backend/db/schema.sql` agar adapter yang sama bisa dipakai untuk kedua database.
- File konfigurasi worker dibuat per bot dan tidak memakai `mc-afk-bot/config.json` yang sudah berisi kredensial lama.

## Troubleshooting

**Port 4000 sudah dipakai.** Hentikan proses lama atau ubah `PORT` di `.env` dan `NEXT_PUBLIC_API_URL` di frontend.

**WebSocket tidak tersambung.** Pastikan cookie `mbp_token` terkirim ke origin backend dan `CORS_ORIGIN` mencakup alamat frontend. Gateway menolak koneksi tanpa token yang valid.

**Login berhasil tapi halaman kembali ke `/login` (loading terus / stuck).** Ini terjadi kalau frontend dan backend di-deploy sebagai dua service/domain berbeda (mis. dua app Railway): cookie sesi httpOnly milik backend tidak tersedia di origin frontend, sehingga guard lama di `middleware.ts` membuat redirect loop. Guard sekarang ada di `AuthProvider` lewat `/api/auth/me` (middleware lama sudah dihapus). Pastikan `NEXT_PUBLIC_API_URL` di frontend sudah di-build dengan URL backend publik dan `CORS_ORIGIN` di backend mencantumkan URL frontend (https), lalu rebuild frontend setelah mengubahnya.

**Bot gagal start dengan `WORKER_MISSING`.** Pastikan folder `mc-afk-bot` dan `index.js` tersedia di path yang ditentukan `BOT_WORKER_DIR`.

**Bot gagal start dengan `MICROSOFT_UNSUPPORTED`.** Ganti mode login menjadi `offline` dan pastikan server mengizinkan koneksi offline.

**Log tidak muncul.** Pastikan bot berstatus `ONLINE`, lalu buka halaman konsol. Log dari lebih dari 1 jam lalu sudah dihapus otomatis (lihat `BOT_LOG_RETENTION_MS`), jadi tidak bisa lagi diambil lewat endpoint `/api/bots/:id/logs`.

**Database SQLite belum ada.** Jalankan `npm run setup` untuk membuat tabel, lalu `npm run seed:admin` untuk akun admin (`npm run seed` jika ingin akun demo).

**Admin tidak masuk ke database.** Saat Docker, pastikan `BOOTSTRAP_ADMIN=true` (default) dan container backend sudah restart setelah `npm run setup`. Untuk lokal atau database yang sudah ada, jalankan `npm run seed:admin`. Log backend akan mencetak `Admin dibuat: ...` atau `Admin sudah ada: ...`.

**`ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`.** Aplikasi berada di balik reverse proxy tetapi `trust proxy` masih false. Set `TRUST_PROXY=1` (default) agar `express-rate-limit` membaca IP asli dari `X-Forwarded-For`. Jika backend memang diakses langsung tanpa proxy, set `TRUST_PROXY=false` dan pastikan proxy tidak menyisipkan header tersebut.

**OTP tidak terkirim dengan `ETIMEDOUT`.** Jalankan diagnosa dari container/host yang sama dengan backend:

```bash
docker compose exec backend npm run mail:check --workspace backend
# atau: npm run mail:check
```

Perintah ini hanya menguji koneksi/autentikasi dan tidak mencetak password. Cek `SMTP_HOST`, `SMTP_PORT`, dan `SMTP_SECURE` (587 + `false`, atau 465 + `true`) serta kredensial/app password.

Di Railway paket Free/Trial/Hobby dan RenderFree, seluruh SMTP diblokir; di Render paid, port 25 tetap diblokir. Gunakan HTTPS API dengan mengisi `RESEND_API_KEY` dan `RESEND_FROM`—jalan lewat port 443 tanpa perlu SMTP. Alternatifnya, upgrade ke paket yang mengizinkan SMTP lalu redeploy. Jika SMTP hanya lambat, naikkan `SMTP_TIMEOUT_MS`. Untuk kondisi darurat, `OTP_LOG_ON_SMTP_ERROR=true` akan mencetak OTP ke log backend supaya verifikasi tetap bisa dilakukan; matikan lagi setelah selesai. Pengiriman OTP berjalan di background sehingga request tetap cepat; user bisa minta kirim ulang setelah cooldown 60 detik.

**Perbaikan cepat di Railway/Render (disarankan):**

1. Buat akun di [resend.com](https://resend.com), lalu verifikasi domain pengirim di **Domains** (tambahkan record DNS SPF/DKIM yang diberikan). Untuk percobaan tanpa domain sendiri, gunakan alamat `onboarding@resend.dev` sebagai `RESEND_FROM` (hanya bisa mengirim ke email akun Resend Anda).
2. Buat API key di **API Keys**, lalu tambahkan environment variable berikut di service backend (bukan frontend):
   - `RESEND_API_KEY=re_...`
   - `RESEND_FROM=MineBotPanel <no-reply@domain-terverifikasi Anda>`
   - `RESEND_API_URL=https://api.resend.com/emails` (opsional, sudah menjadi default)
3. Redeploy service backend. Kode akan otomatis memakai Resend dan mengabaikan `SMTP_*` selama `RESEND_API_KEY` terisi.
4. Cek log saat mendaftar: tidak boleh lagi ada `[mail] Gagal mengirim OTP ... [ETIMEDOUT]`. Jalankan `npm run mail:check` di service untuk memastikan konfigurasi terbaca (script akan melaporkan bahwa pengecekan SMTP dilewati karena Resend aktif).
