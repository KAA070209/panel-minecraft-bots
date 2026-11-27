# Product Requirements Document (PRD)

## Minecraft Bot Management Panel

**Version:** 1.0  
**Status:** Draft  
**Platform:** Web Application  
**Target:** Minecraft Bot Management SaaS  
**Architecture:** Frontend + Backend API + Bot Worker + Database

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
- User tidak melebihi bot limit.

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

Recommended architecture:

```mermaid
flowchart TD
    INTERNET[Internet] --> FE[Next.js Frontend<br/>Vercel / Similar]
    FE -->|HTTPS| API[Backend API<br/>Node.js/TS]
    API --> DB[(PostgreSQL)]
    API --> BM[Bot Manager]
    BM --> DC[Docker Containers]
    DC --> B1[Bot #1]
    DC --> B2[Bot #2]
    DC --> B3[Bot #3]
    B1 --> M1[Minecraft Server]
    B2 --> M2[Minecraft Server]
    B3 --> M3[Minecraft Server]
```

---

# 19. Docker

Setiap bot dapat dijalankan dalam container terpisah.

Contoh:

```text
minecraft-bot-001
minecraft-bot-002
minecraft-bot-003
```

Keuntungan:

- Isolasi antar bot.
- Bot mudah dihentikan.
- Bot mudah di-restart.
- Resource dapat dibatasi.
- Deployment lebih mudah.
- Tidak membuat semua bot berada dalam satu proses.

---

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

Contoh:

```text
Free Plan
Maximum 1 bot

Premium
Maximum 5 bots
```

Backend harus memeriksa limit sebelum menjalankan bot.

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