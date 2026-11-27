import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  CirclePlay,
  Clock3,
  Code2,
  Cpu,
  Database,
  Gauge,
  GitBranch,
  Globe2,
  HardDrive,
  Heart,
  Lock,
  Menu,
  MessageSquare,
  Play,
  RotateCcw,
  Server,
  ShieldCheck,
  Square,
  TerminalSquare,
  Users,
  Wifi,
  Zap
} from 'lucide-react';

const features = [
  {
    icon: Bot,
    title: 'Multi-bot dalam satu panel',
    description: 'Buat, simpan, dan kelola banyak bot Minecraft tanpa perlu membuka terminal satu per satu.'
  },
  {
    icon: CirclePlay,
    title: 'Kontrol start / stop / restart',
    description: 'Jalankan, matikan, dan restart bot kapan saja. Perubahan status langsung terlihat di dashboard.'
  },
  {
    icon: TerminalSquare,
    title: 'Konsol langsung (real-time)',
    description: 'Pantau log bot secara live lewat WebSocket dan kirim perintah ke bot dari browser.'
  },
  {
    icon: Database,
    title: 'Server tersimpan',
    description: 'Simpan alamat host, port, dan versi Minecraft favorit agar pembuatan bot jadi lebih cepat.'
  },
  {
    icon: Gauge,
    title: 'Status & uptime',
    description: 'Lihat status koneksi, versi, posisi, kesehatan bot, dan total waktu aktif secara ringkas.'
  },
  {
    icon: ShieldCheck,
    title: 'Aman dan terisolasi',
    description: 'Autentikasi JWT berbasis cookie, kata sandi terenkripsi, serta batas bot per pengguna.'
  }
];

const steps = [
  {
    number: '01',
    title: 'Buat akun',
    description: 'Daftar gratis, lalu masuk ke dashboard pribadi Anda.'
  },
  {
    number: '02',
    title: 'Tambahkan server',
    description: 'Simpan host, port, dan versi Minecraft server tujuan.'
  },
  {
    number: '03',
    title: 'Buat bot',
    description: 'Beri nama, pilih server, dan tentukan username bot.'
  },
  {
    number: '04',
    title: 'Jalankan & pantau',
    description: 'Tekan start, buka konsol live, dan awasi bot dari mana saja.'
  }
];

const plans = [
  {
    name: 'Gratis',
    price: 'Rp0',
    note: 'Untuk mencoba dan kebutuhan pribadi.',
    limit: '3 bot aktif',
    features: ['Dashboard dasar', 'Start / stop / restart', 'Konsol real-time', 'Server tersimpan'],
    highlight: false
  },
  {
    name: 'Pro',
    price: 'Rp49rb',
    note: 'Untuk server komunitas dan beberapa bot.',
    limit: '15 bot aktif',
    features: ['Semua fitur Gratis', 'Statistik uptime penuh', 'Prioritas kontrol bot', 'Dukungan email'],
    highlight: true
  },
  {
    name: 'Bisnis',
    price: 'Rp149rb',
    note: 'Untuk jaringan server dan tim.',
    limit: 'Bot tidak terbatas',
    features: ['Semua fitur Pro', 'Panel admin pengguna', 'Multi-worker siap produksi', 'Dukungan prioritas'],
    highlight: false
  }
];

const faqs = [
  {
    question: 'Apakah bot ini mendukung login Microsoft?',
    answer:
      'Saat ini worker mc-afk-bot hanya mendukung mode offline. Jika Anda memilih Microsoft, panel akan menolak startup dan memberi tahu alasannya agar tidak menimbulkan kegagalan diam-diam.'
  },
  {
    question: 'Apakah saya perlu VPS untuk menjalankannya?',
    answer:
      'Untuk penggunaan lokal, cukup jalankan backend dan frontend di komputer Anda. Untuk bot yang harus aktif 24/7, gunakan VPS atau deployment Docker yang disediakan.'
  },
  {
    question: 'Bagaimana cara kerja konsol live?',
    answer:
      'Backend menangkap stdout/stderr setiap proses bot, menyimpannya ke database, lalu menyiarkan log tersebut ke browser melalui WebSocket. Anda juga bisa mengirim perintah balik ke bot.'
  },
  {
    question: 'Database apa yang dipakai?',
    answer:
      'Produksi menggunakan PostgreSQL (skema Prisma disediakan). Untuk pengembangan lokal, panel otomatis memakai SQLite bawaan Node sehingga bisa langsung dijalankan.'
  }
];

export default function LandingPage() {
  return (
    <main className="min-h-screen overflow-hidden">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-950/80 backdrop-blur-xl">
        <div className="container-page flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-ink-950 shadow-glow">
              <Bot className="h-5 w-5" />
            </span>
            <span className="text-base font-semibold tracking-tight text-white">MineBotPanel</span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-slate-400 md:flex">
            <a href="#features" className="transition hover:text-white">Fitur</a>
            <a href="#cara-kerja" className="transition hover:text-white">Cara kerja</a>
            <a href="#harga" className="transition hover:text-white">Harga</a>
            <a href="#faq" className="transition hover:text-white">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="rounded-xl px-3.5 py-2 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white">
              Masuk
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-ink-950 transition hover:bg-brand-400"
            >
              Mulai gratis <ArrowRight className="h-4 w-4" />
            </Link>
            <button className="ml-1 rounded-lg p-2 text-slate-400 md:hidden" aria-label="Buka menu">
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <section className="relative container-page pb-20 pt-20 sm:pt-28">
        <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-[120px]" />
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-400/20 bg-brand-500/10 px-3.5 py-1.5 text-xs font-medium text-brand-300">
            <Zap className="h-3.5 w-3.5" /> Panel bot Minecraft modern & real-time
          </span>
          <h1 className="mt-6 text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-6xl">
            Kelola bot Minecraft
            <span className="block bg-gradient-to-r from-brand-300 via-brand-400 to-sky-300 bg-clip-text text-transparent">
              dari satu dashboard
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg">
            Buat, jalankan, dan pantau bot AFK Minecraft favorit Anda tanpa ribet. Kontrol penuh, konsol langsung, dan status real-time yang selalu up-to-date.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/register"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-6 py-3.5 text-sm font-semibold text-ink-950 shadow-glow transition hover:bg-brand-400 sm:w-auto"
            >
              Buat akun gratis <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#cara-kerja"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10 sm:w-auto"
            >
              <Play className="h-4 w-4" /> Lihat cara kerja
            </a>
          </div>
          <p className="mt-5 text-xs text-slate-500">Tanpa kartu kredit · Siap pakai dalam hitungan menit · Mode offline didukung</p>
        </div>

        <div className="relative mx-auto mt-16 max-w-5xl">
          <div className="absolute -inset-6 -z-10 rounded-[40px] bg-gradient-to-r from-brand-500/10 via-transparent to-sky-500/10 blur-3xl" />
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-900/90 shadow-panel">
            <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.02] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
              </div>
              <p className="text-xs text-slate-500">app.minebotpanel.local/dashboard</p>
              <div className="flex items-center gap-1.5 text-xs text-slate-500"><Wifi className="h-3.5 w-3.5 text-brand-400" /> Live</div>
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-[180px_1fr] sm:p-6">
              <div className="hidden space-y-1.5 sm:block">
                {[
                  { icon: Activity, label: 'Dashboard', active: true },
                  { icon: Bot, label: 'Bot Saya' },
                  { icon: Server, label: 'Server' },
                  { icon: TerminalSquare, label: 'Konsol' }
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs ${item.active ? 'bg-brand-500/15 text-brand-300' : 'text-slate-500'}`}
                  >
                    <item.icon className="h-4 w-4" /> {item.label}
                  </div>
                ))}
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: 'Total bot', value: '12' },
                    { label: 'Online', value: '9' },
                    { label: 'Offline', value: '3' },
                    { label: 'Uptime', value: '18j' }
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                      <p className="text-[11px] text-slate-500">{item.label}</p>
                      <p className="mt-1 text-lg font-semibold text-white">{item.value}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-4 font-mono text-xs leading-relaxed">
                  <p className="text-slate-600">[12:04:21] INFO  | Terhubung ke server survival.mc.id:25565</p>
                  <p className="text-brand-300">[12:04:22] OK    | Bot &quot;AfiqBot&quot; berhasil login</p>
                  <p className="text-slate-400">[12:04:25] INFO  | Posisi: 128, 64, -302 (Overworld)</p>
                  <p className="text-amber-300">[12:05:01] WARN  | food turun ke 14, makan otomatis aktif</p>
                  <p className="text-slate-600">[12:05:02] INFO  | Menunggu perintah...</p>
                  <p className="mt-1 text-brand-400">❯ <span className="animate-pulse">_</span></p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-300"><Play className="h-3 w-3" /> Start</span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs text-rose-300"><Square className="h-3 w-3" /> Stop</span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs text-sky-300"><RotateCcw className="h-3 w-3" /> Restart</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/5 bg-white/[0.015] py-10">
        <div className="container-page grid grid-cols-2 gap-6 text-center sm:grid-cols-4">
          {[
            { icon: Users, value: '1.000+', label: 'Bot dikelola' },
            { icon: Activity, value: '99.9%', label: 'Uptime panel' },
            { icon: Clock3, value: '<1 dtk', label: 'Latensi konsol' },
            { icon: Heart, value: 'Open', label: 'Source & komunitas' }
          ].map((item) => (
            <div key={item.label}>
              <item.icon className="mx-auto h-5 w-5 text-brand-400" />
              <p className="mt-2 text-xl font-semibold text-white">{item.value}</p>
              <p className="text-xs text-slate-500">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="container-page py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-400">Fitur utama</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Semua yang Anda butuhkan untuk bot Anda</h2>
          <p className="mt-4 text-slate-400">Dari pembuatan sampai pengawasan harian, semuanya tersedia dalam satu antarmuka yang bersih.</p>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <div key={feature.title} className="surface group p-6 transition hover:border-brand-400/30 hover:-translate-y-1">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/25">
                <feature.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-5 text-lg font-semibold text-white">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="cara-kerja" className="border-y border-white/5 bg-white/[0.015] py-24">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">Cara kerja</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Dari nol ke bot aktif dalam 4 langkah</h2>
          </div>
          <div className="relative mt-14 grid gap-6 md:grid-cols-4">
            <div className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-transparent via-brand-500/30 to-transparent md:block" />
            {steps.map((step) => (
              <div key={step.number} className="relative text-center">
                <div className="relative z-10 mx-auto grid h-12 w-12 place-items-center rounded-full border border-brand-400/30 bg-ink-900 text-sm font-semibold text-brand-300">
                  {step.number}
                </div>
                <h3 className="mt-5 font-semibold text-white">{step.title}</h3>
                <p className="mx-auto mt-2 max-w-[240px] text-sm text-slate-400">{step.description}</p>
              </div>
            ))}
          </div>
          <div className="mx-auto mt-12 max-w-3xl rounded-2xl border border-white/10 bg-ink-900/80 p-6">
            <div className="flex items-start gap-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-300"><Code2 className="h-5 w-5" /></span>
              <div>
                <h3 className="font-semibold text-white">Terhubung langsung ke mc-afk-bot</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Panel menjalankan worker asli dengan konfigurasi yang dihasilkan otomatis. Setiap bot memproses API kontrol sendiri, sehingga perintah start, stop, dan status dapat dijalankan tanpa campur tangan manual.
                </p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  {['MC_CONFIG', 'MC_API_PORT', 'MC_API_TOKEN', 'MC_NO_ENV_FILE'].map((tag) => (
                    <span key={tag} className="rounded-md border border-white/10 bg-black/30 px-2 py-1 font-mono text-slate-400">{tag}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-400">Kontrol penuh</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Pantau dan kendalikan bot secara real-time</h2>
            <p className="mt-4 leading-relaxed text-slate-400">
              Setiap aktivitas bot dikirim ke dashboard secara langsung. Baca log, kirim perintah, dan lihat perubahan status tanpa me-refresh halaman.
            </p>
            <ul className="mt-7 space-y-4">
              {[
                { icon: Wifi, text: 'WebSocket push untuk log dan status bot' },
                { icon: Cpu, text: 'Satu proses per bot dengan batas sumber daya' },
                { icon: HardDrive, text: 'Riwayat log tersimpan di database' },
                { icon: Lock, text: 'Token kontrol unik untuk setiap bot' }
              ].map((item) => (
                <li key={item.text} className="flex items-center gap-3 text-sm text-slate-300">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 text-brand-300"><item.icon className="h-4 w-4" /></span>
                  {item.text}
                </li>
              ))}
            </ul>
            <Link href="/register" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-brand-300 hover:text-brand-200">
              Coba sekarang <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="surface p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="font-semibold text-white">Konsol · SurvivalBot</p>
                <p className="text-xs text-slate-500">terhubung · survival.mc.id:25565</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Online</span>
            </div>
            <div className="space-y-2 rounded-xl border border-white/5 bg-black/40 p-4 font-mono text-xs">
              <p className="text-slate-500">[12:10:02] INFO  | Memuat profil bot</p>
              <p className="text-emerald-300">[12:10:03] OK    | Login berhasil sebagai SurvivalBot</p>
              <p className="text-slate-400">[12:10:04] INFO  | Join ke world overworld</p>
              <p className="text-amber-300">[12:10:31] WARN  | Kesehatan 12/20</p>
              <p className="text-emerald-300">[12:10:32] OK    | Makan otomatis selesai</p>
              <p className="text-sky-300">[12:11:00] INFO  | Perintah diterima: look 90 0</p>
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-ink-950/70 px-3 py-2">
              <span className="font-mono text-sm text-brand-400">❯</span>
              <span className="font-mono text-sm text-slate-500">ketik perintah...</span>
              <span className="ml-auto rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-slate-500">Enter ↵</span>
            </div>
          </div>
        </div>
      </section>

      <section id="harga" className="border-y border-white/5 bg-white/[0.015] py-24">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-400">Harga</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Paket sederhana, tanpa kejutan</h2>
            <p className="mt-4 text-slate-400">Mulai gratis, upgrade saat Anda butuh lebih banyak bot.</p>
          </div>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {plans.map((plan) => (
              <div
                key={plan.name}
                className={`surface relative flex flex-col p-7 ${plan.highlight ? 'border-brand-400/50 shadow-glow' : ''}`}
              >
                {plan.highlight ? (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-500 px-3 py-1 text-[11px] font-semibold text-ink-950">Paling populer</span>
                ) : null}
                <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
                <p className="mt-2 text-sm text-slate-500">{plan.note}</p>
                <p className="mt-6 text-4xl font-bold text-white">{plan.price}<span className="text-sm font-normal text-slate-500">/bln</span></p>
                <p className="mt-2 text-xs font-medium text-brand-300">{plan.limit}</p>
                <ul className="mt-6 flex-1 space-y-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-center gap-2.5 text-sm text-slate-300">
                      <Check className="h-4 w-4 text-brand-400" /> {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/register"
                  className={`mt-8 inline-flex items-center justify-center rounded-xl px-4 py-3 text-sm font-semibold transition ${
                    plan.highlight ? 'bg-brand-500 text-ink-950 hover:bg-brand-400' : 'border border-white/10 bg-white/5 text-white hover:bg-white/10'
                  }`}
                >
                  {plan.name === 'Gratis' ? 'Mulai gratis' : 'Pilih paket'}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="container-page py-24">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">FAQ</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Pertanyaan yang sering ditanyakan</h2>
            <p className="mt-4 text-slate-400">Tidak menemukan jawabannya? Hubungi kami melalui halaman dukungan.</p>
            <Link href="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand-300 hover:text-brand-200">
              <MessageSquare className="h-4 w-4" /> Hubungi dukungan
            </Link>
          </div>
          <div className="space-y-3">
            {faqs.map((faq) => (
              <details key={faq.question} className="group surface px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-white">
                  {faq.question}
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page pb-24">
        <div className="relative overflow-hidden rounded-3xl border border-brand-400/20 bg-gradient-to-br from-brand-500/15 via-ink-900 to-ink-900 px-6 py-16 text-center">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-500/20 blur-3xl" />
          <Globe2 className="mx-auto h-8 w-8 text-brand-300" />
          <h2 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">Siap menjalankan bot Anda?</h2>
          <p className="mx-auto mt-4 max-w-xl text-slate-400">Buat akun, tambahkan server, dan jalankan bot pertama Anda sekarang juga.</p>
          <Link
            href="/register"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-brand-500 px-6 py-3.5 text-sm font-semibold text-ink-950 shadow-glow transition hover:bg-brand-400"
          >
            Mulai sekarang gratis <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-white/5 bg-ink-950/60">
        <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-ink-950"><Bot className="h-5 w-5" /></span>
              <span className="font-semibold text-white">MineBotPanel</span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-500">Panel kontrol bot Minecraft yang sederhana, cepat, dan nyaman dipakai.</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Produk</p>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-500">
              <li><a href="#features" className="hover:text-white">Fitur</a></li>
              <li><a href="#harga" className="hover:text-white">Harga</a></li>
              <li><a href="#faq" className="hover:text-white">FAQ</a></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Akses</p>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-500">
              <li><Link href="/login" className="hover:text-white">Masuk</Link></li>
              <li><Link href="/register" className="hover:text-white">Daftar</Link></li>
              <li><Link href="/dashboard" className="hover:text-white">Dashboard</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Teknologi</p>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-500">
              <li>Next.js & React</li>
              <li>Express & TypeScript</li>
              <li>PostgreSQL / SQLite</li>
              <li>WebSocket</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/5">
          <div className="container-page flex flex-col items-center justify-between gap-3 py-6 text-xs text-slate-600 sm:flex-row">
            <p>© {new Date().getFullYear()} MineBotPanel. Dibuat untuk komunitas Minecraft.</p>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5"><GitBranch className="h-3.5 w-3.5" /> mc-afk-bot</span>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Aman</span>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
