# Product Requirements Document (PRD)

## Minecraft Bot Management Panel

**Version:** 1.0  
**Status:** Draft  
**Platform:** Web Application  
**Target:** Minecraft Bot Management SaaS  
**Architecture:** Frontend + Backend API + Bot Worker + Database

**Worker Architecture:** Worker Pool + Bot Scheduler + Docker + Worker Heartbeat

---

# 1. Overview

## 1.1 Product Name

**MineBotPanel**

MineBotPanel adalah platform berbasis web yang memungkinkan pengguna mengelola Minecraft bot melalui dashboard tanpa perlu menjalankan bot secara manual melalui terminal.

Pengguna dapat:

- Membuat akun.
- Login ke dashboard.
- Menambahkan konfigurasi Minecraft server.
- Membuat Minecraft bot.
- Menentukan nama bot.
- Menentukan server tujuan dan port.
- Menentukan versi Minecraft.
- Menyalakan bot.
- Mematikan bot.
- Restart bot.
- Melihat status bot secara real-time.
- Melihat console/log bot.
- Mengelola beberapa bot dari satu dashboard.

Bot dijalankan pada server/worker terpisah dari frontend website.

> Bot hanya ditujukan untuk server yang mengizinkan automation/bot dan tidak digunakan untuk menghindari anti-cheat, rate limit, atau pembatasan server.

---

# 2. Product Goals

## 2.1 Tujuan Utama

Menyediakan control panel yang sederhana untuk menjalankan dan mengelola Minecraft bot dari browser.

### Target user flow

```mermaid
flowchart TD
    A[Landing Page] --> B[Register / Login]
    B --> C[Dashboard]
    C --> D[Create Bot]
    D --> E[Bot Configuration]
    E --> F[Start Bot]
    F --> G[Bot Online]
    G --> H[Console]
    G --> I[Stop]
    G --> J[Restart]
```

---

# 3. User Roles

## 3.1 User

User biasa dapat:

- Register.
- Login.
- Logout.
- Mengubah profil.
- Membuat bot.
- Menghapus bot.
- Start bot.
- Stop bot.
- Restart bot.
- Melihat status bot.
- Melihat console bot.
- Mengatur konfigurasi bot.

## 3.2 Admin

Admin dapat:

- Melihat seluruh user.
- Melihat seluruh bot.
- Mengaktifkan/nonaktifkan user.
- Melihat penggunaan resource.
- Menghentikan bot tertentu.
- Mengelola server/worker.
- Melihat system logs.
- Mengatur limit bot.
- Mengelola paket/subscription jika fitur billing ditambahkan.

---

# 4. Website Flow

## 4.1 Landing Page

Route:

```text
/
```

Landing page dapat diakses tanpa login.

### Section

1. Navbar
2. Hero
3. Features
4. How It Works
5. Dashboard Preview
6. Pricing
7. FAQ
8. Call To Action
9. Footer

### Navbar

```text
MineBotPanel

Features
How It Works
Pricing
Login
Get Started
```

### Hero

```text
Control Your Minecraft Bots
From Anywhere.

Create, manage and monitor your Minecraft
bots from a powerful web dashboard.

[Get Started]
[View Demo]
```

### Features

- Easy Bot Management
- Multi Bot Support
- Real-Time Status
- Live Console
- Start / Stop / Restart
- Server Configuration
- Secure Authentication

---

# 5. Authentication

## 5.1 Register

Route:

```text
/register
```

Form:

```text
Name
Email
Password
Confirm Password

[Create Account]
```

Validasi:

- Email wajib valid.
- Password memiliki minimum panjang tertentu.
- Password dan confirmation harus sama.
- Email tidak boleh sudah terdaftar.

---

# 5.2 Login

Route:

```text
/login
```

Form:

```text
Email
Password

[Login]

Forgot Password?

Don't have an account?
Register
```

Jika login berhasil:

```mermaid
flowchart TD
    A[/login] --> B[/dashboard]
```

Jika gagal:

```text
Invalid email or password
```

---

# 5.3 Protected Routes

Halaman berikut wajib membutuhkan authentication:

```text
/dashboard
/dashboard/bots
/dashboard/bots/create
/dashboard/bots/:id
/dashboard/servers
/dashboard/settings
/dashboard/profile
```

User yang belum login akan diarahkan ke:

```text
/login
```

---

# 6. Dashboard

Route:

```text
/dashboard
```

## 6.1 Sidebar

```text
MineBotPanel

Dashboard
My Bots
Servers
Console
Settings
Profile

Logout
```

## 6.2 Dashboard Statistics

Menampilkan:

```text
Total Bots
Active Bots
Offline Bots
Total Uptime
```

Contoh:

```text
Total Bots       5
Active Bots      3
Offline Bots     2
Total Uptime     18h 42m
```

## 6.3 Bot List

Setiap bot memiliki:

```text
Bot Name
Server
Port
Minecraft Version
Status
Uptime
Actions
```

Contoh:

```text
AzkaBot

play.example.com:25565

Minecraft 1.21.1

🟢 Online

Uptime: 02:31:44

[Console]
[Stop]
[Restart]
```

---

# 7. Create Bot

Route:

```text
/dashboard/bots/create
```

## 7.1 Form

```text
Bot Name
[ AzkaBot ]

Minecraft Server
[ play.example.com ]

Port
[ 25565 ]

Minecraft Version
[ 1.21.1 ]

Authentication
[ Offline / Microsoft ]

[ Create Bot ]
```

## 7.2 Validasi

Sistem harus memvalidasi:

- Bot name tidak kosong.
- Server host tidak kosong.
- Port valid.
- Minecraft version tersedia.
- User memiliki permission untuk membuat bot.
- User sudah memilih paket saat pertama kali masuk panel.
- User tidak melebihi bot limit sesuai paketnya.

---

# 8. Bot Detail

Route:

```text
/dashboard/bots/:id
```

Halaman menampilkan:

```text
AzkaBot

Status: 🟢 ONLINE

Server
play.example.com:25565

Minecraft Version
1.21.1

Uptime
02:41:23

[ Stop Bot ]
[ Restart Bot ]
```

---

# 9. Bot Lifecycle

Status bot:

```text
CREATED
STARTING
ONLINE
STOPPING
STOPPED
RESTARTING
ERROR
```

### Start

```mermaid
flowchart TD
    A[User klik Start] --> B[Backend menerima request]
    B --> C[Validasi bot]
    C --> D[Bot Manager]
    D --> E[Start Bot Worker]
    E --> F[Connect ke Minecraft Server]
    F --> G[ONLINE]
```

### Stop

```mermaid
flowchart TD
    A[User klik Stop] --> B[Backend]
    B --> C[Bot Manager]
    C --> D[Stop Bot Process]
    D --> E[STOPPED]
```

---

# 10. Live Console

Route:

```text
/dashboard/bots/:id/console
```

Menampilkan log bot secara real-time.

Contoh:

```text
[14:30:01] Starting bot...
[14:30:02] Connecting to server...
[14:30:04] Connected successfully
[14:30:04] AzkaBot is now online
```

Console menggunakan koneksi real-time seperti:

```text
WebSocket
```

atau teknologi real-time lain yang sesuai.

---

# 11. Server Management

Route:

```text
/dashboard/servers
```

User dapat menyimpan server yang sering digunakan.

Contoh:

```text
My Servers

Survival Server
play.example.com:25565

Private Server
192.168.1.100:25565

[+ Add Server]
```

Form:

```text
Server Name
Host
Port
Minecraft Version

[Save Server]
```

Bot dapat menggunakan server yang sudah disimpan.

---

# 12. User Settings

Route:

```text
/dashboard/settings
```

Fitur:

- Edit profile.
- Change password.
- Notification settings.
- Delete account.

---

# 13. Backend Architecture

Backend bertanggung jawab terhadap:

- Authentication.
- User management.
- Bot management.
- Server management.
- Database.
- Start/stop bot.
- Bot status.
- Bot logs.
- Resource monitoring.
- Permission/authorization.

Architecture:

```mermaid
flowchart TD
    FE[Frontend] -->|HTTPS REST API| API[Backend API]
    API --> AUTH[Authentication]
    API --> USER[User Service]
    API --> BOT[Bot Service]
    API --> SERVER[Server Service]
    API --> ADMIN[Admin Service]
    BOT --> BM[Bot Manager]
    BM --> BW[Bot Worker]
    BW --> MC[Minecraft Server]
```

---

# 14. Programming Languages

## 14.1 Frontend

**TypeScript**

Framework:

**Next.js**

UI:

- React
- Tailwind CSS

Alasan menggunakan TypeScript:

- Type safety.
- Lebih aman untuk project besar.
- Cocok dengan Next.js.
- Mempermudah komunikasi frontend dengan REST API.

---

# 15. Backend

## 15.1 Recommended

**TypeScript + Node.js**

Framework:

- Fastify atau Express.js

Backend menangani REST API.

Contoh:

```text
POST   /api/auth/login
POST   /api/auth/register

GET    /api/bots
POST   /api/bots
GET    /api/bots/:id

POST   /api/bots/:id/start
POST   /api/bots/:id/stop
POST   /api/bots/:id/restart

DELETE /api/bots/:id
```

---

# 16. Minecraft Bot

Bot worker menggunakan:

**Node.js + TypeScript**

Library utama:

**Mineflayer**

Bot worker bertanggung jawab untuk:

- Connect ke Minecraft server.
- Login/authentication sesuai metode yang didukung.
- Menangani connection state.
- Menerima event.
- Mengirim log ke Bot Manager.
- Disconnect.
- Reconnect sesuai konfigurasi yang diizinkan.

Architecture:

```mermaid
flowchart TD
    BM[Bot Manager] --> MW[Mineflayer Worker]
    MW --> MC[Minecraft Server]
```

---

# 17. Database

Database yang digunakan:

**PostgreSQL**

ORM:

**Prisma**

Relasi utama:

```mermaid
erDiagram
    USER ||--o{ BOT : owns
    USER ||--o{ SERVER : owns
    SERVER ||--o{ BOT : used_by
    BOT ||--o{ BOT_LOG : has

    USER {
        string id
        string name
        string email
        string password_hash
        string role
        datetime created_at
        datetime updated_at
    }

    BOT {
        string id
        string user_id
        string name
        string server_id
        string minecraft_version
        string status
        string container_id
        datetime created_at
        datetime updated_at
    }

    SERVER {
        string id
        string user_id
        string name
        string host
        int port
        string minecraft_version
        datetime created_at
        datetime updated_at
    }

    BOT_LOG {
        string id
        string bot_id
        string level
        string message
        datetime created_at
    }
```

## 17.1 Users

```text
id
name
email
password_hash
role
created_at
updated_at
```

## 17.2 Bots

```text
id
user_id
name
server_id
minecraft_version
status
container_id
created_at
updated_at
```

## 17.3 Servers

```text
id
user_id
name
host
port
minecraft_version
created_at
updated_at
```

## 17.4 Bot Logs

```text
id
bot_id
level
message
created_at
```

---

# 18. Bot Execution Infrastructure

Bot tidak dijalankan di browser dan tidak dijalankan langsung dari frontend hosting.

Sistem menggunakan **Worker Pool** untuk menjalankan bot Minecraft secara terpisah dari Frontend dan Backend API.

### Architecture

```mermaid
flowchart TD
    INTERNET[Internet] --> FE[Next.js Frontend<br/>Vercel]
    FE -->|HTTPS| API[Backend API<br/>Node.js + TypeScript]

    API --> DB[(PostgreSQL)]
    API --> BS[Bot Scheduler]

    BS --> WP[Worker Pool]

    WP --> W1[Worker 1]
    WP --> W2[Worker 2]
    WP --> W3[Worker 3]

    W1 --> D1[Docker]
    W2 --> D2[Docker]
    W3 --> D3[Docker]

    D1 --> B1[Bot Containers]
    D2 --> B2[Bot Containers]
    D3 --> B3[Bot Containers]

    B1 --> MC[Minecraft Servers]
    B2 --> MC
    B3 --> MC
```

### Komponen

**Frontend**

Bertanggung jawab terhadap:

- Dashboard.
- Bot management.
- Server management.
- Bot status.
- Live console.

**Backend API**

Bertanggung jawab terhadap:

- Authentication.
- Authorization.
- Bot CRUD.
- Worker registration.
- Worker health monitoring.
- Bot assignment.
- Bot lifecycle.
- Resource management.

**Bot Scheduler**

Bertanggung jawab memilih worker yang sesuai ketika bot dijalankan.

Scheduler mempertimbangkan:

- Worker status.
- CPU usage.
- RAM usage.
- Jumlah bot aktif.
- Kapasitas worker.
- Availability worker.

**Worker**

Worker adalah server/proses terpisah yang bertugas menjalankan bot Minecraft.

Worker tidak menangani:

- Login user.
- Dashboard.
- Authentication user.
- Database utama.

Worker fokus pada:

- Menjalankan bot.
- Menghentikan bot.
- Restart bot.
- Mengirim status.
- Mengirim log.
- Menjalankan Docker container.

---

# 19. Worker Pool

Sistem menggunakan beberapa worker yang tergabung dalam satu **Worker Pool**.

Contoh:

```text
Worker Pool

├── Worker 1
│   ├── Bot 1
│   ├── Bot 2
│   └── Bot 3
│
├── Worker 2
│   ├── Bot 4
│   └── Bot 5
│
└── Worker 3
    ├── Bot 6
    ├── Bot 7
    └── Bot 8
```

Setiap worker mempunyai kapasitas bot dan resource yang berbeda sesuai spesifikasi server.

### Worker Status

```text
ONLINE
BUSY
OFFLINE
DRAINING
ERROR
```

**DRAINING** berarti worker tidak menerima bot baru, tetapi bot yang sedang berjalan masih dapat menyelesaikan prosesnya.

### Worker Heartbeat

Worker mengirim heartbeat secara berkala ke Backend.

Data yang dikirim:

```text
worker_id
status
cpu_usage
memory_usage
active_bot_count
max_bot_count
last_heartbeat
```

Jika heartbeat tidak diterima dalam waktu tertentu, worker dianggap tidak tersedia dan Scheduler tidak memberikan bot baru kepada worker tersebut.

---

# 20. Bot Scheduler

Bot Scheduler bertugas memilih worker yang sesuai ketika user menjalankan bot.

### Start Bot Flow

```mermaid
flowchart TD
    A[User klik Start] --> B[Backend]
    B --> C[Validasi Bot]
    C --> D[Check User Bot Limit]
    D --> E[Bot Scheduler]
    E --> F{Worker Available?}

    F -->|Yes| G[Pilih Worker]
    F -->|No| H[Queue / Error]

    G --> I[Create Bot Container]
    I --> J[Start Bot]
    J --> K[Connect Minecraft Server]
    K --> L[ONLINE]
```

### Worker Selection

Scheduler memilih worker berdasarkan prioritas:

```text
1. Worker ONLINE
2. Capacity masih tersedia
3. Resource mencukupi
4. Tidak sedang DRAINING
5. Beban worker paling rendah
```

Contoh:

```text
Worker 1
CPU: 80%
RAM: 75%
Bots: 10/10
→ Tidak tersedia

Worker 2
CPU: 35%
RAM: 40%
Bots: 3/10
→ Dipilih

Worker 3
CPU: 60%
RAM: 55%
Bots: 7/10
→ Tidak diprioritaskan
```

---

# 21. Bot Assignment

Setiap bot memiliki worker yang menjalankannya.

Database `BOT` menyimpan:

```text
id
user_id
name
server_id
worker_id
container_id
minecraft_version
status
created_at
updated_at
```

### Assignment Flow

```mermaid
flowchart LR
    USER[User] --> API[Backend API]
    API --> SCH[Bot Scheduler]
    SCH --> W[Worker]
    W --> C[Docker Container]
    C --> BOT[Mineflayer Bot]
    BOT --> MC[Minecraft Server]
```

Scheduler harus mencatat worker yang dipilih agar Backend mengetahui lokasi eksekusi setiap bot.

---

# 22. Docker

Setiap bot dapat dijalankan dalam container terpisah pada worker.

Contoh:

```text
Worker 1
│
├── Container Bot 001
├── Container Bot 002
└── Container Bot 003
```

### Keuntungan

- Isolasi antar bot.
- Bot mudah dihentikan.
- Bot mudah di-restart.
- Resource dapat dibatasi.
- Crash satu bot tidak harus menghentikan bot lain.
- Deployment lebih mudah.
- Tidak membuat semua bot berada dalam satu proses.

### Resource Limit

Setiap container dapat memiliki:

```text
CPU Limit
Memory Limit
Process Limit
```

---

# 23. Worker Registration

Worker harus melakukan registration ke Backend ketika pertama kali dijalankan.

### Registration Flow

```mermaid
sequenceDiagram
    participant W as Worker
    participant API as Backend API
    participant DB as PostgreSQL

    W->>API: Register Worker
    API->>DB: Save Worker
    API-->>W: Worker Registered

    loop Heartbeat
        W->>API: Heartbeat + Resource Status
        API->>DB: Update Worker Status
    end
```

Worker menggunakan credential khusus worker.

Credential worker tidak boleh disimpan di frontend.

---

# 24. Worker Monitoring

Admin dapat melihat kondisi seluruh worker.

Contoh informasi:

```text
Worker ID
Status
CPU Usage
RAM Usage
Active Bots
Maximum Bots
Last Heartbeat
```

Contoh:

```text
Worker 1
Status: ONLINE
CPU: 32%
RAM: 45%
Bots: 4 / 10

Worker 2
Status: ONLINE
CPU: 61%
RAM: 67%
Bots: 7 / 10

Worker 3
Status: OFFLINE
Last Heartbeat: 5 minutes ago
Bots: 0
```

Admin dapat:

- Melihat worker.
- Mengaktifkan worker.
- Menonaktifkan worker.
- Melakukan drain worker.
- Melihat resource usage.
- Melihat bot yang sedang berjalan.
- Menghentikan bot tertentu.

---

# 25. Worker Scaling

Worker dapat ditambahkan apabila jumlah bot meningkat.

Contoh:

```text
10 Bot
↓
2 Worker

30 Bot
↓
4 Worker

60 Bot
↓
8 Worker
```

Penambahan worker tidak mengubah Frontend dan Backend.

```mermaid
flowchart TD
    API[Backend API] --> SCH[Bot Scheduler]

    SCH --> W1[Worker 1]
    SCH --> W2[Worker 2]
    SCH --> W3[Worker 3]
    SCH --> W4[Worker 4]
    SCH --> W5[Worker 5]
```

Kapasitas sistem dapat ditingkatkan secara horizontal dengan menambah worker.

---

# 26. Worker Failure & Recovery

Jika worker mati atau tidak mengirim heartbeat:

```mermaid
flowchart TD
    A[Worker Heartbeat Lost] --> B[Mark Worker Offline]
    B --> C[Stop New Bot Assignment]
    C --> D[Check Running Bots]
    D --> E{Bot Recoverable?}

    E -->|Yes| F[Assign to Available Worker]
    E -->|No| G[Set Bot ERROR]
```

Status recovery:

```text
ONLINE
↓
WORKER_UNAVAILABLE
↓
RECOVERING
↓
STARTING
↓
ONLINE
```

atau:

```text
ONLINE
↓
WORKER_UNAVAILABLE
↓
ERROR
```

jika recovery gagal.

Sistem tidak boleh menandai bot `ONLINE` sebelum worker baru berhasil menjalankan bot.

---

# 27. Worker Security

Worker memiliki akses terbatas.

Worker hanya boleh berkomunikasi dengan Backend melalui API yang terautentikasi.

```text
Worker
   │
   │ Worker Authentication
   ↓
Backend API
```

Security:

- Worker authentication.
- Worker secret.
- HTTPS/TLS.
- Request authentication.
- Authorization.
- Rate limiting.
- Input validation.
- Log monitoring.
- Secret tidak disimpan di frontend.

Worker tidak perlu memiliki akses langsung ke database kecuali memang diperlukan oleh implementasi.

---

# 28. Server Credentials

Credential Minecraft merupakan data sensitif.

Credential:

- Tidak dikirim ke frontend secara sembarangan.
- Tidak disimpan plain text jika memungkinkan.
- Tidak dimasukkan ke source code.
- Tidak ditampilkan pada console/log.
- Menggunakan secret management atau encryption sesuai kebutuhan.

Flow:

```mermaid
flowchart LR
    FE[Frontend] --> API[Backend]
    API --> SCH[Bot Scheduler]
    SCH --> W[Worker]
    W --> BOT[Bot Container]
    BOT --> MC[Minecraft Server]
```

---

# 29. Worker & Multi-User Execution

Sistem harus mendukung banyak user yang menjalankan banyak bot secara bersamaan sesuai batas resource dan paket.

Contoh:

```text
User A
├── Bot A1
├── Bot A2
└── Bot A3

User B
├── Bot B1
└── Bot B2

User C
├── Bot C1
├── Bot C2
└── Bot C3
```

Scheduler mendistribusikan bot ke worker:

```text
Worker 1
├── Bot A1
├── Bot B1
└── Bot C1

Worker 2
├── Bot A2
├── Bot C2
└── Bot C3

Worker 3
├── Bot A3
└── Bot B2
```

Distribusi worker dilakukan otomatis oleh Scheduler.

**Worker digunakan untuk scaling dan isolasi resource, bukan untuk menghindari atau melewati pembatasan IP, anti-cheat, rate limit, ban, atau access restriction dari Minecraft server.**

Jika sebuah server membatasi jumlah akun/koneksi dari sumber tertentu, sistem harus menghormati batas tersebut atau menggunakan konfigurasi/izin resmi dari administrator server.

---

# 30. Deployment

## Frontend

```text
Next.js
↓
Vercel
```

## Backend

```text
Node.js + TypeScript
↓
Docker
↓
Linux VPS
```

## Database

```text
PostgreSQL
↓
Managed PostgreSQL
```

## Worker

Worker dijalankan pada Linux server/VPS.

```text
Linux VPS
↓
Worker Service
↓
Docker
↓
Bot Containers
```

Jika diperlukan lebih banyak kapasitas:

```text
VPS 1
└── Worker 1

VPS 2
└── Worker 2

VPS 3
└── Worker 3
```

Semua worker terhubung ke Backend yang sama.

---

# 31. Environment Variables

Frontend:

```env
NEXT_PUBLIC_API_URL=
```

Backend:

```env
DATABASE_URL=
JWT_SECRET=
CORS_ORIGIN=
```

Worker:

```env
BOT_MANAGER_URL=
BOT_SECRET=
WORKER_ID=
```

Credential sensitif tidak boleh dimasukkan langsung ke source code.

---

# 32. Recommended Project Structure

```text
minebot-panel/
│
├── frontend/
│   ├── app/
│   │   ├── page.tsx
│   │   ├── login/
│   │   ├── register/
│   │   └── dashboard/
│   │
│   ├── components/
│   ├── lib/
│   └── types/
│
├── backend/
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── bots/
│   │   │   ├── servers/
│   │   │   ├── workers/
│   │   │   └── scheduler/
│   │   │
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── server.ts
│   │
│   └── prisma/
│       └── schema.prisma
│
├── worker/
│   ├── src/
│   │   ├── bot/
│   │   ├── docker/
│   │   ├── heartbeat/
│   │   └── index.ts
│   │
│   └── Dockerfile
│
├── docker/
│   └── bot/
│       └── Dockerfile
│
├── docker-compose.yml
└── README.md
```

---

# 33. Database Worker

Tambahkan tabel `WORKER`.

```mermaid
erDiagram
    USER ||--o{ BOT : owns
    USER ||--o{ SERVER : owns
    SERVER ||--o{ BOT : used_by
    WORKER ||--o{ BOT : runs
    BOT ||--o{ BOT_LOG : has

    USER {
        string id
        string name
        string email
        string password_hash
        string role
        datetime created_at
        datetime updated_at
    }

    BOT {
        string id
        string user_id
        string server_id
        string worker_id
        string container_id
        string name
        string minecraft_version
        string status
        datetime created_at
        datetime updated_at
    }

    SERVER {
        string id
        string user_id
        string name
        string host
        int port
        string minecraft_version
        datetime created_at
        datetime updated_at
    }

    WORKER {
        string id
        string name
        string status
        string host
        int max_bots
        int active_bots
        float cpu_usage
        float memory_usage
        datetime last_heartbeat
        datetime created_at
        datetime updated_at
    }

    BOT_LOG {
        string id
        string bot_id
        string level
        string message
        datetime created_at
    }
```

### Worker Fields

```text
id
name
status
host
max_bots
active_bots
cpu_usage
memory_usage
last_heartbeat
created_at
updated_at
```

---

# 34. Bot Manager

Bot Manager berada di Backend dan berkomunikasi dengan Worker.

```mermaid
flowchart TD
    API[Backend API] --> BM[Bot Manager]
    BM --> SCH[Bot Scheduler]
    SCH --> W[Selected Worker]
    W --> DC[Docker]
    DC --> BOT[Mineflayer Bot]
    BOT --> MC[Minecraft Server]
```

Bot Manager bertanggung jawab terhadap:

- Start bot.
- Stop bot.
- Restart bot.
- Assign worker.
- Release worker.
- Monitoring status.
- Recovery.
- Logging.

---

# 35. Bot Lifecycle

```mermaid
stateDiagram-v2
    [*] --> CREATED

    CREATED --> QUEUED
    QUEUED --> STARTING
    STARTING --> ONLINE

    ONLINE --> STOPPING
    STOPPING --> STOPPED

    ONLINE --> DISCONNECTED
    DISCONNECTED --> RECOVERING

    RECOVERING --> STARTING
    RECOVERING --> ERROR

    ONLINE --> RESTARTING
    RESTARTING --> STARTING

    ERROR --> STARTING
```

---

# 36. Resource Management

Setiap worker memiliki kapasitas tertentu.

Contoh:

```text
Worker 1
Maximum Bots: 10
Active Bots: 7
CPU: 55%
RAM: 60%
Status: ONLINE
```

Scheduler tidak boleh memberikan bot baru jika:

```text
active_bots >= max_bots
```

atau resource worker sudah melewati batas yang ditentukan.

Flow:

```mermaid
flowchart TD
    A[Start Bot] --> B[Check User Bot Limit]
    B --> C{Allowed?}

    C -->|No| D[Bot Limit Error]
    C -->|Yes| E[Find Available Worker]

    E --> F{Worker Available?}

    F -->|No| G[Queue Bot]
    F -->|Yes| H[Assign Worker]

    H --> I[Create Container]
    I --> J[Start Bot]
```

---

# 37. Admin Panel Worker

Admin panel menampilkan monitoring worker:

```text
Worker ID
Status
Host
CPU Usage
RAM Usage
Active Bots
Maximum Bots
Last Heartbeat
```

Admin dapat:

- Melihat worker.
- Melihat bot pada worker.
- Mengaktifkan/nonaktifkan worker.
- Melakukan drain worker.
- Melihat resource usage.
- Menghentikan bot tertentu.
- Melihat system logs.

---

# 38. Scalability

Arsitektur Worker Pool memungkinkan sistem berkembang secara horizontal.

```mermaid
flowchart TD
    API[Backend] --> SCH[Bot Scheduler]

    SCH --> W1[Worker 1]
    SCH --> W2[Worker 2]
    SCH --> W3[Worker 3]
    SCH --> W4[Worker 4]
    SCH --> W5[Worker 5]

    W1 --> B1[Bot Containers]
    W2 --> B2[Bot Containers]
    W3 --> B3[Bot Containers]
    W4 --> B4[Bot Containers]
    W5 --> B5[Bot Containers]
```

Penambahan worker tidak memerlukan perubahan pada Frontend.

Kapasitas sistem bergantung pada:

- Jumlah worker.
- CPU.
- RAM.
- Network capacity.
- Maximum bot per worker.
- Limit yang ditetapkan oleh server Minecraft.

---

# 39. Development Phases

## Phase 1 — Landing Page

Implement:

- Navbar.
- Hero.
- Features.
- How It Works.
- CTA.
- Login/Register buttons.
- Responsive design.

## Phase 2 — Authentication

Implement:

- Register.
- Login.
- Logout.
- Session.
- Protected routes.
- User profile.

## Phase 3 — Dashboard

Implement:

- Sidebar.
- Dashboard statistics.
- Bot list.
- Server list.
- Responsive layout.

## Phase 4 — Bot CRUD

Implement:

- Create bot.
- Edit bot.
- Delete bot.
- Bot detail.
- Server configuration.

## Phase 5 — Backend Bot Manager

Implement:

- Start bot.
- Stop bot.
- Restart bot.
- Status detection.
- Process management.

## Phase 6 — Worker

Implement:

- Worker registration.
- Worker authentication.
- Heartbeat.
- Resource reporting.
- Worker status.
- Worker capacity.

## Phase 7 — Bot Scheduler

Implement:

- Worker selection.
- Bot assignment.
- Capacity check.
- Queue.
- Worker release.

## Phase 8 — Minecraft Integration

Implement:

- Mineflayer.
- Minecraft connection.
- Bot authentication.
- Connection status.
- Disconnect handling.
- Basic bot events.

## Phase 9 — Real-Time Console

Implement:

- WebSocket.
- Live status.
- Live logs.
- Connection events.

## Phase 10 — Docker

Implement:

- Dockerfile.
- Bot container.
- Container lifecycle.
- Resource limits.
- Container monitoring.

## Phase 11 — Worker Recovery

Implement:

- Heartbeat timeout.
- Worker offline detection.
- Bot recovery.
- Reassignment to available worker.
- Error state.

## Phase 12 — Admin Panel

Implement:

- User management.
- Bot monitoring.
- Worker monitoring.
- Resource monitoring.
- System logs.

## Phase 13 — Production

Implement:

- HTTPS.
- Domain.
- Database backup.
- Monitoring.
- Error logging.
- Rate limiting.
- Security hardening.

---

# 40. MVP Scope

Versi pertama tidak perlu langsung memiliki semua fitur.

### MVP

```mermaid
flowchart TD
    A[Landing Page] --> B[Register]
    B --> C[Login]
    C --> D[Dashboard]
    D --> E[Create Bot]
    E --> F[Bot Scheduler]
    F --> G[Worker]
    G --> H[Docker Container]
    H --> I[Minecraft Server]
    I --> J[Online]
    J --> K[Stop Bot]
```

Fitur MVP:

- Landing page.
- Register/login.
- Dashboard.
- Create bot.
- Bot configuration.
- Start bot.
- Stop bot.
- Restart bot.
- Bot status.
- Basic console.
- PostgreSQL.
- Mineflayer.
- Node.js backend.
- Docker.
- Minimal 1 worker.
- Worker registration.
- Worker heartbeat.
- Bot Scheduler.

### Setelah MVP

Tambahkan:

- Multiple workers.
- Auto worker scaling.
- WebSocket.
- Admin panel.
- Resource monitoring.
- Subscription.
- Pricing.
- Payment.
- Auto restart.
- Advanced logs.
- Notification.
- Server templates.
- Worker recovery.

---

# 41. Success Metrics

Produk dianggap berhasil apabila:

- User dapat register tanpa error.
- User dapat login.
- User dapat membuat bot.
- User dapat menjalankan bot.
- Bot dapat terhubung ke server yang diizinkan.
- Status bot dapat ditampilkan dengan benar.
- User dapat menghentikan bot.
- User dapat melihat console.
- Satu user dapat memiliki lebih dari satu bot sesuai limit.
- Banyak bot dapat didistribusikan ke worker sesuai kapasitas.
- Worker dapat mengirim heartbeat.
- Backend dapat mendeteksi worker offline.
- Bot tidak dapat diakses atau dikontrol oleh user lain.
- Worker tidak digunakan untuk menghindari pembatasan server Minecraft.

---

# 42. Final Architecture

```mermaid
flowchart TD
    USER[Users] --> LANDING[Landing Page<br/>Next.js]
    LANDING --> AUTH[Authentication]
    AUTH --> DASH[Dashboard<br/>Next.js + React]

    DASH -->|REST / WebSocket| API[Backend API<br/>Node.js + TypeScript]

    API --> DB[(PostgreSQL)]
    API --> AS[Auth Service]
    API --> BM[Bot Manager]
    API --> WS[WebSocket Service]

    BM --> SCH[Bot Scheduler]
    SCH --> WP[Worker Pool]

    WP --> W1[Worker 1]
    WP --> W2[Worker 2]
    WP --> W3[Worker 3]

    W1 --> D1[Docker]
    W2 --> D2[Docker]
    W3 --> D3[Docker]

    D1 --> B1[Bot Containers]
    D2 --> B2[Bot Containers]
    D3 --> B3[Bot Containers]

    B1 --> MC[Minecraft Servers]
    B2 --> MC
    B3 --> MC
```

---

# 43. Recommended Final Stack

Untuk project ini, stack utama yang direkomendasikan adalah:

**Frontend**

- Next.js
- React
- TypeScript
- Tailwind CSS

**Backend**

- Node.js
- TypeScript
- Fastify/Express

**Database**

- PostgreSQL
- Prisma

**Minecraft**

- Mineflayer
- Node.js
- TypeScript

**Infrastructure**

- Docker
- Linux VPS
- Worker Pool
- Bot Scheduler
- WebSocket

**Deployment**

- Vercel → Frontend
- VPS → Backend API
- Linux VPS/Server → Worker
- Managed PostgreSQL → Database
- GitHub → Source Code

Dengan arsitektur ini, sistem dapat menggunakan **TypeScript end-to-end** untuk frontend, backend, worker, dan bot sehingga lebih mudah dipelihara dan dikembangkan.
# 20. Real-Time Communication

Frontend membutuhkan informasi status bot secara real-time.

Contoh:

```mermaid
flowchart LR
    BE[Backend] -->|WebSocket| FE[Frontend]
```

Status:

```mermaid
stateDiagram-v2
    [*] --> STARTING
    STARTING --> CONNECTING
    CONNECTING --> ONLINE
```

Jika disconnect:

```mermaid
stateDiagram-v2
    ONLINE --> DISCONNECTED
    DISCONNECTED --> ERROR
    DISCONNECTED --> STOPPED
```

Console juga dapat dikirim melalui WebSocket.

---

# 21. API Architecture

## Authentication

```http
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/me
```

## Bots

```http
GET    /api/bots
POST   /api/bots
GET    /api/bots/:id
PATCH  /api/bots/:id
DELETE /api/bots/:id
```

## Bot Control

```http
POST /api/bots/:id/start
POST /api/bots/:id/stop
POST /api/bots/:id/restart
GET  /api/bots/:id/status
GET  /api/bots/:id/logs
```

## Servers

```http
GET    /api/servers
POST   /api/servers
PATCH  /api/servers/:id
DELETE /api/servers/:id
```

---

# 22. Security

Security menjadi bagian penting karena backend memiliki kemampuan menjalankan proses.

## Authentication

- Password harus di-hash.
- Jangan menyimpan password dalam plain text.
- Session/JWT harus memiliki expiration.
- Gunakan HTTPS.

## Authorization

User hanya boleh mengakses bot miliknya sendiri.

Contoh:

```text
User A
   │
   └── Bot A

User B
   │
   └── Bot B
```

User A tidak boleh:

```text
GET /api/bots/BOT_B
```

## API Security

- Rate limiting.
- Input validation.
- Authentication middleware.
- Authorization middleware.
- CORS configuration.
- Request logging.

## Server Credentials

Credential yang sensitif tidak boleh dikirim ke frontend atau disimpan sebagai plain text.

Gunakan:

- Environment variables.
- Secret management.
- Encryption untuk data sensitif jika diperlukan.

---

# 23. Resource Management

Karena setiap bot menggunakan CPU/RAM, sistem harus mempunyai limit.

User baru wajib memilih paket setelah login sebelum membuat bot.

```text
Free
Maximum 2 bot

Pro
Maximum 5 bots

Enterprise
Maximum 20 bots
```

Paket dapat diganti user kapan saja; admin dapat menyesuaikan batas bot per user. Backend harus memeriksa limit sebelum membuat dan menjalankan bot.

```mermaid
flowchart TD
    A[User klik Start] --> B[Check Bot Limit]
    B --> C{Allowed?}
    C -->|Allowed| D[Start Bot]
    C -->|Denied| E[Error]
```

---

# 24. Admin Panel

Route:

```text
/admin
```

Admin dapat melihat:

```text
Total Users
Active Users
Total Bots
Online Bots
Server Workers
CPU Usage
RAM Usage
```

Bot monitoring:

```text
Bot ID
Owner
Server
Status
Uptime
CPU
RAM
```

Admin dapat:

- Stop bot.
- Restart bot.
- Disable user.
- Delete bot.
- Melihat system logs.

---

# 25. Error Handling

Contoh error:

### Server tidak ditemukan

```text
Unable to connect to Minecraft server.
```

### Port salah

```text
Unable to establish connection.
Please check your server host and port.
```

### Bot gagal login

```text
Authentication failed.
```

### Bot crash

```text
Bot process stopped unexpectedly.
```

### Resource limit

```text
Bot limit reached.
Upgrade your plan or stop another bot.
```

---

# 26. Deployment

## Frontend

Recommended:

```text
Next.js
   ↓
Vercel
```

## Backend

Recommended:

```text
Node.js
   ↓
Docker
   ↓
VPS
```

## Database

```text
PostgreSQL
```

Dapat menggunakan managed PostgreSQL.

## Bot Worker

```text
Linux VPS
   ↓
Docker
   ↓
Minecraft Bot Containers
```

---

# 27. Environment Variables

Frontend:

```env
NEXT_PUBLIC_API_URL=
```

Backend:

```env
DATABASE_URL=
JWT_SECRET=
CORS_ORIGIN=
```

Bot worker:

```env
BOT_MANAGER_URL=
BOT_SECRET=
```

Credential sensitif tidak boleh dimasukkan langsung ke source code.

---

# 28. Recommended Project Structure

```text
minebot-panel/
│
├── frontend/
│   ├── app/
│   │   ├── page.tsx
│   │   ├── login/
│   │   ├── register/
│   │   └── dashboard/
│   │
│   ├── components/
│   ├── lib/
│   └── types/
│
├── backend/
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── bots/
│   │   │   └── servers/
│   │   │
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── server.ts
│   │
│   └── prisma/
│       └── schema.prisma
│
├── bot-worker/
│   ├── src/
│   │   ├── bot/
│   │   ├── manager/
│   │   └── index.ts
│   │
│   └── Dockerfile
│
├── docker-compose.yml
└── README.md
```

---

# 29. Technology Stack

| Layer | Technology |
|---|---|
| Landing Page | Next.js |
| Frontend | React + TypeScript |
| Styling | Tailwind CSS |
| Backend | Node.js + TypeScript |
| API | Fastify / Express |
| Authentication | Session/JWT |
| Database | PostgreSQL |
| ORM | Prisma |
| Minecraft Bot | Mineflayer |
| Real-time | WebSocket |
| Container | Docker |
| Server | Linux VPS |
| Frontend Deployment | Vercel |
| Backend Deployment | VPS |
| Database Deployment | Managed PostgreSQL |
| Version Control | Git + GitHub |

---

# 30. Development Phases

## Phase 1 — Landing Page

Implement:

- Navbar.
- Hero.
- Features.
- How It Works.
- CTA.
- Login/Register buttons.
- Responsive design.

## Phase 2 — Authentication

Implement:

- Register.
- Login.
- Logout.
- Session.
- Protected routes.
- User profile.

## Phase 3 — Dashboard

Implement:

- Sidebar.
- Dashboard statistics.
- Bot list.
- Server list.
- Responsive layout.

## Phase 4 — Bot CRUD

Implement:

- Create bot.
- Edit bot.
- Delete bot.
- Bot detail.
- Server configuration.

## Phase 5 — Bot Manager

Implement:

- Start bot.
- Stop bot.
- Restart bot.
- Status detection.
- Process management.

## Phase 6 — Minecraft Integration

Implement:

- Mineflayer.
- Minecraft connection.
- Bot authentication.
- Connection status.
- Disconnect handling.
- Basic bot events.

## Phase 7 — Real-Time Console

Implement:

- WebSocket.
- Live status.
- Live logs.
- Connection events.

## Phase 8 — Docker

Implement:

- Dockerfile.
- Bot container.
- Container lifecycle.
- Resource limits.
- Container monitoring.

## Phase 9 — Admin Panel

Implement:

- User management.
- Bot monitoring.
- Server monitoring.
- Resource monitoring.
- System logs.

## Phase 10 — Production

Implement:

- HTTPS.
- Domain.
- Database backup.
- Monitoring.
- Error logging.
- Rate limiting.
- Security hardening.

---

# 31. MVP Scope

Versi pertama tidak perlu langsung memiliki semua fitur.

### MVP

```mermaid
flowchart TD
    A[Landing Page] --> B[Register]
    B --> C[Login]
    C --> D[Dashboard]
    D --> E[Create Bot]
    E --> F[Start Bot]
    F --> G[Minecraft Server]
    G --> H[Online]
    H --> I[Stop Bot]
```

Fitur MVP:

- Landing page.
- Register/login.
- Dashboard.
- Create bot.
- Bot configuration.
- Start bot.
- Stop bot.
- Restart bot.
- Bot status.
- Basic console.
- PostgreSQL.
- Mineflayer.
- Node.js backend.
- Docker.

### Setelah MVP

Tambahkan:

- Multi-bot.
- WebSocket.
- Admin panel.
- Resource monitoring.
- Subscription.
- Pricing.
- Payment.
- Auto restart.
- Advanced logs.
- Notification.
- Server templates.

---

# 32. Success Metrics

Produk dianggap berhasil apabila:

- User dapat register tanpa error.
- User dapat login.
- User dapat membuat bot.
- User dapat menjalankan bot.
- Bot dapat terhubung ke server yang diizinkan.
- Status bot dapat ditampilkan dengan benar.
- User dapat menghentikan bot.
- User dapat melihat console.
- Satu user dapat memiliki lebih dari satu bot sesuai limit.
- Bot tidak dapat diakses atau dikontrol oleh user lain.

---

# 33. Final Architecture

```mermaid
flowchart TD
    USER[USER] --> LANDING[LANDING PAGE<br/>Next.js]
    LANDING --> AUTH[AUTHENTICATION]
    AUTH --> DASH[Dashboard<br/>Next.js + React]
    DASH -->|REST / WebSocket| API[BACKEND API<br/>Node.js + TS]
    API --> DB[(PostgreSQL)]
    API --> BM[Bot Manager]
    API --> AS[Auth]
    BM --> DOCKER[Docker]
    DOCKER --> B1[Bot 1]
    DOCKER --> B2[Bot 2]
    DOCKER --> B3[Bot 3]
    B1 --> MC[Minecraft Servers]
    B2 --> MC
    B3 --> MC
```

---

# 34. Recommended Final Stack

Untuk project ini, stack utama yang direkomendasikan adalah:

**Frontend**
- Next.js
- React
- TypeScript
- Tailwind CSS

**Backend**
- Node.js
- TypeScript
- Fastify/Express

**Database**
- PostgreSQL
- Prisma

**Minecraft**
- Mineflayer
- Node.js
- TypeScript

**Infrastructure**
- Docker
- Linux VPS
- WebSocket

**Deployment**
- Vercel → Frontend
- VPS → Backend + Bot Worker
- Managed PostgreSQL → Database
- GitHub → Source Code

Dengan stack tersebut, seluruh sistem dapat menggunakan **TypeScript end-to-end** untuk frontend, backend, dan bot sehingga lebih mudah dipelihara dan dikembangkan.