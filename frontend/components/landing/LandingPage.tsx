'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Boxes,
  BrainCircuit,
  Cable,
  Check,
  ChevronDown,
  Clock3,
  CodeXml,
  Copy,
  CreditCard,
  Crown,
  Database,
  Download,
  FileText,
  Globe,
  Globe2,
  Heart,
  Infinity as InfinityIcon,
  Languages,
  Layers,
  LifeBuoy,
  Lock,
  Mail,
  MemoryStick,
  Menu,
  MessageCircle,
  Network,
  Pickaxe,
  Play,
  Quote,
  Rocket,
  Send,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sprout,
  Star,
  Swords,
  Waves,
  Webhook,
  X,
  Zap
} from 'lucide-react';
import { CountUp } from './CountUp';
import { t, type LandingLanguage } from './copy';
import { useLanguage } from '@/components/LanguageProvider';
import { DashboardPreview } from './DashboardPreview';
import { Reveal } from './Reveal';

const navLinks = [
  { label: 'Fitur', href: '#fitur' },
  { label: 'Demo Live', href: '#demo' },
  { label: 'Harga', href: '#harga' },
  { label: 'Dokumentasi', href: '#konfigurasi' },
  { label: 'FAQ', href: '#faq' },
  { label: 'Status', href: '#status' },
  { label: 'Kontak', href: '/contact' }
];

const features = [
  {
    icon: Pickaxe,
    title: 'Smart Auto-Mining (AI)',
    description:
      'Algoritma cerdas menemukan bijih berharga dengan efisiensi tinggi. Deteksi diamond, netherite, dan emerald dalam radius 64 blok.',
    tags: ['Auto Pathfinding', 'Ore Priority'],
    accent: 'from-mint-400/20 to-emerald-500/5 text-mint-300'
  },
  {
    icon: Sprout,
    title: 'Autonomous Farming & Breeding',
    description:
      'Sistem pertanian otomatis yang menanam, memanen, dan beternak. Mendukung tanaman modded dan peternakan skala besar.',
    tags: ['Crop Rotation', 'Auto Breeder'],
    accent: 'from-lime-400/20 to-mint-500/5 text-lime-300'
  },
  {
    icon: ShieldAlert,
    title: '24/7 Sentinel & Anti-Raid',
    description:
      'Perlindungan penuh terhadap serangan, raid, dan grief. Membangun pertahanan otomatis dan melawan ancaman secara real-time.',
    tags: ['Auto Defense', 'Threat Detect'],
    accent: 'from-rose-400/20 to-orange-500/5 text-rose-300'
  },
  {
    icon: MessageCircle,
    title: 'Discord-to-In-Game Bridge',
    description:
      'Hubungkan Discord dengan server Minecraft. Perintah chat langsung, notifikasi event, dan kontrol bot dari Discord.',
    tags: ['Discord Rich', 'Command Sync'],
    accent: 'from-indigo-400/20 to-sky-500/5 text-indigo-300'
  },
  {
    icon: BrainCircuit,
    title: 'AI MCP Companion & Chat',
    description:
      'Pendamping cerdas yang menjawab pertanyaan, memberikan saran strategi, dan berinteraksi seperti pemain sungguhan.',
    tags: ['Context Aware', 'Personality'],
    accent: 'from-sky-400/20 to-violet-500/5 text-sky-300'
  },
  {
    icon: MemoryStick,
    title: 'Ultra-Low Resource (60MB RAM)',
    description:
      'Berjalan efisien di VPS rendah resource. Optimasi memori dan CPU untuk operasi 24/7 tanpa lag dan tanpa downtime.',
    tags: ['Memory Optimized', 'Lightweight'],
    accent: 'from-amber-400/20 to-yellow-500/5 text-amber-300'
  },
  {
    icon: Zap,
    title: 'Auto Grinding Skill',
    description:
      'Skill grinding otomatis yang mengulang task berulang—mining, Fighting, Archery, Foraging, Fishing, farming, dan pengumpulan drop—tanpa perlu campur tangan.',
    tags: ['Auto Loop', 'Grind 24/7'],
    accent: 'from-mint-400/20 to-lime-500/5 text-mint-300'
  },
  {
    icon: Boxes,
    title: 'Semua Skill',
    description:
      'Satu paket skill siap pakai: mining, farming, pertahanan, Discord, dan AI companion. Aktifkan hanya yang Anda butuhkan.',
    tags: ['Skill Pack', 'Modular'],
    accent: 'from-violet-400/20 to-indigo-500/5 text-violet-300'
  }
];

const logos = [
  { name: 'LiteFactions', icon: Zap },
  { name: 'Barracks / AuroraMC', icon: Boxes },
  { name: 'Hermes 1.2', icon: Cable },
  { name: 'Purpur / Waterfall', icon: Waves },
  { name: 'PaperMC', icon: FileText },
  { name: 'SpigotMC', icon: Layers },
  { name: 'Fabric', icon: CodeXml },
  { name: 'Forge', icon: Server }
];

const configTabs = [
  { id: 'mining', label: 'Auto-Mining', icon: Pickaxe },
  { id: 'farming', label: 'Auto-Farming', icon: Sprout },
  { id: 'network', label: 'Network', icon: Network },
  { id: 'clan', label: 'Clan', icon: Swords }
] as const;

type ConfigId = (typeof configTabs)[number]['id'];

const configs: Record<ConfigId, string[]> = {
  mining: [
    '{',
    '  "module": "auto-mining",',
    '  "enabled": true,',
    '  "priority": ["diamond", "netherite", "emerald"],',
    '  "radius": 64,',
    '  "yLevel": -58,',
    '  "pathfinding": { "mode": "a-star", "avoidLava": true },',
    '  "safety": { "antiCheat": "human-like", "maxSpeed": 0.8 },',
    '  "webhook": "discord://mining-alerts"',
    '}'
  ],
  farming: [
    '{',
    '  "module": "auto-farming",',
    '  "enabled": true,',
    '  "crops": ["wheat", "carrot", "potato"],',
    '  "radius": 32,',
    '  "replant": true,',
    '  "storage": { "chest": [128, 64, -302], "sort": true },',
    '  "breeding": { "enabled": true, "animals": ["cow", "sheep"] },',
    '  "schedule": "0 */2 * * *"',
    '}'
  ],
  network: [
    '{',
    '  "module": "network-bridge",',
    '  "transport": "websocket",',
    '  "reconnect": { "backoff": "exponential", "jitter": true },',
    '  "discord": { "enabled": true, "prefix": "!" },',
    '  "channels": ["#bot-control", "#alerts"],',
    '  "heartbeat": 5000,',
    '  "encryption": "aes-256-gcm"',
    '}'
  ],
  clan: [
    '{',
    '  "module": "clan-orchestrator",',
    '  "members": 5,',
    '  "roles": { "miner": 2, "farmer": 1, "guard": 2 },',
    '  "shared": { "base": [128, 64, -302], "storage": true },',
    '  "defense": { "autoRaid": true, "patrol": true },',
    '  "ai": { "strategy": "balanced", "chat": true }',
    '}'
  ]
};

const plans = [
  {
    name: 'Free',
    price: 'Gratis',
    period: '',
    note: 'Untuk mencoba panel dan kebutuhan pribadi.',
    highlight: false,
    badge: null,
    cta: 'Gunakan Versi Free',
    features: ['1 bot instance aktif', 'Auto Grinding Skill', 'Semua Skill', 'Konsol live real-time', 'Server tersimpan']
  },
  {
    name: 'Pro',
    price: 'Rp 50.000',
    period: 'sekali',
    note: 'Untuk pemain serius dan clan kecil.',
    highlight: true,
    badge: 'Paling Populer',
    cta: 'Bayar Pro Sekarang',
    features: [
      '5 bot instance aktif',
      'Semua fitur Free',
      'AI auto-mining & farming',
      'Auto Grinding Skill',
      'Semua Skill',
      'Anti-raid & auto-defense',
      'Custom configuration',
      'Prioritas support 24/7'
    ]
  },
  {
    name: 'Enterprise',
    price: 'Rp 149.000',
    period: 'sekali',
    note: 'Untuk jaringan server besar dan komunitas.',
    highlight: false,
    badge: null,
    cta: 'Hubungi Tim Enterprise',
    features: [
      '20 bot instance',
      'Semua fitur Pro',
      'Auto Grinding Skill',
      'Semua Skill',
      'Dedicated server proxy',
      'Custom AI training',
      'SLA 99.99% uptime',
      'Support 24/7 prioritas'
    ]
  }
];

const testimonials = [
  {
    quote:
      'MineBotPanel benar-benar game changer. Bot AFK saya jalan 24/7 tanpa drop, anti-cheat aman, dan farming jadi otomatis. Saya bisa fokus ke strategi clan.',
    name: 'Rean Vantera',
    role: 'Owner Vantera SMP',
    initials: 'RV',
    tone: 'from-mint-400 to-emerald-600'
  },
  {
    quote:
      'Integrasi Discord-nya luar biasa. Sekarang saya kontrol server langsung dari Discord. AI companion-nya sangat membantu clan saya setiap hari.',
    name: 'Adit Cakrawala',
    role: 'Owner Cakrawala Server',
    initials: 'AC',
    tone: 'from-sky-400 to-indigo-600'
  },
  {
    quote:
      'RAM usage cuma 60MB per bot! Saya jalankan 20 bot di VPS 1GB tanpa lag. Highly recommended untuk semua server owner yang butuh otomasi.',
    name: 'Bagas Wicaksono',
    role: 'Tech Admin Wicaksono Network',
    initials: 'BW',
    tone: 'from-amber-400 to-orange-600'
  }
];

const faqs = [
  {
    question: 'Apakah bot aman dari deteksi Anti-Cheat (Vulcan, GrimAC, Matrix)?',
    answer:
      'Bot dirancang dengan pola gerakan human-like, jeda acak, dan batas kecepatan yang dapat diatur. Tetap gunakan konfigurasi yang wajar dan patuhi aturan server tujuan — tidak ada sistem yang bisa menjamin 100% bebas dari deteksi.'
  },
  {
    question: 'Apakah saya harus memiliki akun Minecraft sendiri?',
    answer:
      'Ya. Setiap bot memakai username yang Anda tentukan. Saat ini worker berjalan pada mode offline (cracked), sehingga server tujuan harus mengizinkan koneksi offline. Dukungan akun Microsoft resmi sedang dalam roadmap.'
  },
  {
    question: 'Bagaimana cara menghubungkan bot dengan Discord?',
    answer:
      'Aktifkan modul Discord pada konfigurasi bot, lalu isi token bot Discord dan channel yang diizinkan. Setelah aktif, Anda bisa mengirim perintah, menerima notifikasi event, dan memantau status langsung dari Discord.'
  },
  {
    question: 'Apakah mendukung akun Microsoft resmi & akun Non-Premium (Offline)?',
    answer:
      'Saat ini koneksi dioptimalkan untuk akun Non-Premium (offline-mode). Jika Anda memilih mode Microsoft, panel akan menolak startup dengan pesan yang jelas agar tidak terjadi kegagalan diam-diam.'
  },
  {
    question: 'Apakah Auto Grinding Skill tersedia di semua paket?',
    answer:
      'Setiap paket mendapat Auto Grinding Skill dan kumpulan skill dasar. Paket Pro dan Enterprise membuka lebih banyak instance bot dan prioritas dukungan.'
  }
];

const footerColumns = [
  {
    title: 'Produk',
    links: [
      { label: 'Fitur', href: '#fitur' },
      { label: 'Demo Live', href: '#demo' },
      { label: 'Harga', href: '#harga' },
      { label: 'Dokumentasi', href: '#konfigurasi' },
      { label: 'Changelog', href: '#status' }
    ]
  },
  {
    title: 'Developers & Docs',
    links: [
      { label: 'API Reference', href: '#konfigurasi' },
      { label: 'Panduan Instalasi', href: '#konfigurasi' },
      { label: 'Integrasi Discord', href: '#faq' },
      { label: 'Status Server', href: '#status' }
    ]
  },
  {
    title: 'Komunitas & Info',
    links: [
      { label: 'Discord Server', href: '/register' },
      { label: 'Tutorial', href: '#demo' },
      { label: 'Blog', href: '#fitur' },
      { label: 'FAQ', href: '#faq' },
      { label: 'Roadmap', href: '#fitur' }
    ]
  },
  {
    title: 'Perusahaan',
    links: [
      { label: 'Tentang Kami', href: '#fitur' },
      { label: 'Kontak', href: '/contact' },
      { label: 'Kebijakan Privasi', href: '/privacy' },
      { label: 'Syarat & Ketentuan', href: '/terms' }
    ]
  }
];

function SectionHeader({ kicker, title, description }: { kicker: string; title: ReactNode; description?: string }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <Reveal>
        <p className="landing-kicker">{kicker}</p>
      </Reveal>
      <Reveal delay={70}>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
          {title}
        </h2>
      </Reveal>
      {description ? (
        <Reveal delay={140}>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">{description}</p>
        </Reveal>
      ) : null}
    </div>
  );
}

function highlightLine(line: string) {
  const tokens = line.split(/("(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?)/g);
  return tokens.map((token, index) => {
    if (!token) return null;
    if (token.startsWith('"')) {
      const nextChar = line.charAt(line.indexOf(token) + token.length);
      return (
        <span key={index} className={nextChar === ':' ? 'text-mint-300' : 'text-amber-200'}>
          {token}
        </span>
      );
    }
    if (/^(true|false|null)$/.test(token)) {
      return (
        <span key={index} className="text-violet-300">
          {token}
        </span>
      );
    }
    if (/^-?\d/.test(token)) {
      return (
        <span key={index} className="text-sky-300">
          {token}
        </span>
      );
    }
    return (
      <span key={index} className="text-slate-500">
        {token}
      </span>
    );
  });
}

function SimulationCard({ language }: { language: LandingLanguage }) {
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState(0);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, []);

  const run = () => {
    if (running) return;
    setRunning(true);
    setDone(false);
    setProgress(0);
    const started = performance.now();

    const tick = (now: number) => {
      const value = Math.min(100, ((now - started) / 2400) * 100);
      setProgress(value);
      if (value < 100) {
        frame.current = requestAnimationFrame(tick);
      } else {
        setRunning(false);
        setDone(true);
      }
    };

    frame.current = requestAnimationFrame(tick);
  };

  const nodes = [
    { icon: Pickaxe, label: 'Mining', position: 'left-[14%] top-[18%]' },
    { icon: Sprout, label: 'Farming', position: 'right-[14%] top-[18%]' },
    { icon: Shield, label: 'Defense', position: 'left-[14%] bottom-[14%]' },
    { icon: MessageCircle, label: 'Discord', position: 'right-[14%] bottom-[14%]' }
  ];

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#060d0f]/90">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-mint-500/10 text-mint-300">
            <Network className="h-3.5 w-3.5" />
          </span>
          <p className="min-w-0 truncate text-xs font-semibold text-white">{t('Simulasi MineBot Network', language)}</p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium ring-1 ${
            running
              ? 'bg-amber-500/10 text-amber-300 ring-amber-500/25'
              : done
                ? 'bg-mint-500/10 text-mint-300 ring-mint-500/25'
                : 'bg-slate-500/10 text-slate-400 ring-slate-500/25'
          }`}
        >
          <span className={`h-1 w-1 rounded-full ${running ? 'animate-pulse bg-amber-400' : done ? 'bg-mint-400' : 'bg-slate-400'}`} />
          {running ? 'RUNNING' : done ? t('SELESAI', language) : 'IDLE'}
        </span>
      </div>

      <div className="relative flex-1 p-4">
        <div className="relative mx-auto h-44 max-w-sm">
          <svg viewBox="0 0 320 176" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <radialGradient id="simGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(62,229,138,0.22)" />
                <stop offset="100%" stopColor="rgba(62,229,138,0)" />
              </radialGradient>
            </defs>
            <circle cx="160" cy="88" r="74" fill="url(#simGlow)" />
            <g stroke="rgba(110,240,168,0.22)" strokeWidth="1" fill="none">
              <line x1="160" y1="88" x2="66" y2="46" strokeDasharray="4 5" className="animate-dash" />
              <line x1="160" y1="88" x2="254" y2="46" strokeDasharray="4 5" className="animate-dash" />
              <line x1="160" y1="88" x2="66" y2="140" strokeDasharray="4 5" className="animate-dash" />
              <line x1="160" y1="88" x2="254" y2="140" strokeDasharray="4 5" className="animate-dash" />
            </g>
            <circle cx="160" cy="88" r="32" fill="rgba(62,229,138,0.06)" stroke="rgba(110,240,168,0.35)" strokeWidth="1" />
            <circle cx="160" cy="88" r="42" fill="none" stroke="rgba(110,240,168,0.12)" strokeWidth="1" strokeDasharray="2 6" className="origin-center animate-spin-slow" />
          </svg>

          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <span className="relative grid h-12 w-12 place-items-center rounded-2xl border border-mint-400/30 bg-[#081712] text-mint-300 shadow-mint-sm">
              <span className="absolute inset-0 animate-ping-slow rounded-2xl border border-mint-400/30" />
              <BrainCircuit className="h-5 w-5" />
            </span>
            <p className="mt-1.5 text-center text-[8px] font-semibold uppercase tracking-widest text-mint-300">AI Core</p>
          </div>

          {nodes.map((node) => (
            <div key={node.label} className={`absolute ${node.position} -translate-x-1/2 -translate-y-1/2`}>
              <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#08110f]/95 px-2 py-1.5 shadow-panel">
                <node.icon className="h-3 w-3 text-mint-300" />
                <span className="text-[9px] font-medium text-slate-300">{node.label}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 space-y-1.5">
          {[
            { icon: Server, label: t('Koneksi Server', language), value: t('Terhubung · 24 ms', language) },
            { icon: BrainCircuit, label: t('Sinkronisasi AI', language), value: t('Aktif · 12 task', language) },
            { icon: ShieldCheck, label: 'Anti-Detection', value: t('Aman · human-like', language) }
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
                <row.icon className="h-3 w-3 text-mint-400" /> {row.label}
              </span>
              <span className="font-mono text-[9px] text-mint-300">{row.value}</span>
            </div>
          ))}
        </div>

        {running || done ? (
          <div className="mt-3 rounded-lg border border-mint-400/15 bg-mint-500/[0.04] p-2.5">
            <div className="flex items-center justify-between text-[9px]">
              <span className="text-slate-400">
                {done ? t('Simulasi selesai · 12 task dieksekusi', language) : t('Menjalankan simulasi...', language)}
              </span>
              <span className="font-mono text-mint-300">{Math.round(progress)}%</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full rounded-full bg-gradient-to-r from-mint-600 to-mint-300 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 border-t border-white/[0.06] p-3 sm:flex-row">
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-mint-400 px-3 py-2 text-[11px] font-semibold text-[#04120b] transition hover:bg-mint-300 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:flex-1"
        >
          {running ? <Sparkles className="h-3.5 w-3.5 animate-pulse" /> : <Play className="h-3.5 w-3.5" />}
          {running ? t('Berjalan...', language) : t('Jalankan Simulasi', language)}
        </button>
        <button
          type="button"
          onClick={() => setDone(false)}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:border-mint-400/30 hover:text-white sm:w-auto sm:shrink-0"
        >
          <ArrowRight className="h-3.5 w-3.5" /> {t('Lihat Hasil', language)}
        </button>
      </div>
    </div>
  );
}

export function LandingPage() {
  const [announcementOpen, setAnnouncementOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const { language, setLanguage } = useLanguage();
  const [scrolled, setScrolled] = useState(false);
  const [configTab, setConfigTab] = useState<ConfigId>('mining');
  const [copied, setCopied] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const copyConfig = async () => {
    try {
      await navigator.clipboard.writeText(configs[configTab].join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#04090a] text-slate-200">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[900px] overflow-hidden">
        <div className="absolute inset-0 landing-grid opacity-70" />
        <div className="absolute left-1/2 top-[-260px] h-[560px] w-[980px] -translate-x-1/2 rounded-full bg-mint-500/[0.10] blur-[140px]" />
        <div className="absolute left-[-120px] top-[240px] h-[340px] w-[340px] rounded-full bg-emerald-500/[0.07] blur-[120px]" />
        <div className="absolute right-[-100px] top-[120px] h-[380px] w-[380px] rounded-full bg-sky-500/[0.05] blur-[130px]" />
      </div>

      {announcementOpen ? (
        <div className="relative z-50 border-b border-mint-400/10 bg-[#06110d]">
          <div className="container-page flex h-9 items-center justify-center gap-2 pr-9 text-[10px] sm:pr-10 sm:text-[11px]">
            <span className="inline-flex items-center gap-1 rounded bg-mint-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-mint-300">
              <Sparkles className="h-2.5 w-2.5" /> {t('Baru', language)}
            </span>
            <p className="min-w-0 truncate text-slate-400">
              {t('Pembaruan {version} telah rilis — AI Auto-Mining & anti-detection lebih pintar.', language, { version: 'v2.4' })}
            </p>
            <a href="#fitur" className="hidden shrink-0 font-medium text-mint-300 hover:text-mint-200 sm:inline">
              {t('Lihat changelog', language)}
            </a>
            <button
              type="button"
              aria-label={t('Tutup pengumuman', language)}
              onClick={() => setAnnouncementOpen(false)}
              className="absolute right-3 rounded p-1 text-slate-500 transition hover:bg-white/5 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled ? 'border-b border-white/[0.07] bg-[#04090a]/85 backdrop-blur-xl' : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div className="container-page flex h-16 items-center justify-between gap-3">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5">
            <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-mint-300 via-mint-400 to-mint-600 text-[#04120b] shadow-mint-sm transition group-hover:shadow-mint">
              <Pickaxe className="h-5 w-5" />
              <span className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/30" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-bold tracking-[0.18em] text-white">MINEBOT</span>
              <span className="mt-1 text-[8px] font-semibold tracking-[0.42em] text-mint-400">PANEL</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-6 text-[13px] text-slate-400 lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="relative py-1 transition hover:text-white after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-0 after:bg-mint-400 after:transition-all after:duration-300 hover:after:w-full"
              >
                {t(link.label, language)}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <div className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setLangOpen((value) => !value)}
                aria-expanded={langOpen}
                aria-label={t('Pilih bahasa', language)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:border-mint-400/25 hover:text-white"
              >
                <Globe2 className="h-3.5 w-3.5" /> {language === 'id' ? 'ID' : 'EN'}
                <ChevronDown className={`h-3 w-3 transition ${langOpen ? 'rotate-180' : ''}`} />
              </button>
              {langOpen ? (
                <div className="absolute right-0 mt-2 w-44 animate-fade-in rounded-xl border border-white/[0.08] bg-[#08110f] p-1.5 shadow-panel">
                  {(['id', 'en'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        setLanguage(option);
                        setLangOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[11px] transition ${
                        language === option ? 'bg-mint-500/10 text-mint-300' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {option === 'id' ? <Languages className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                        {option === 'id' ? t('Indonesia', language) : 'English'}
                      </span>
                      {language === option ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <Link
              href="/login"
              className="hidden rounded-lg px-3 py-2 text-[12px] font-medium text-slate-300 transition hover:bg-white/5 hover:text-white sm:inline-flex"
            >
              {t('Masuk', language)}
            </Link>
            <Link
              href="/register"
              className="group inline-flex items-center gap-1.5 rounded-lg bg-mint-400 px-3.5 py-2 text-[12px] font-semibold text-[#04120b] shadow-mint-sm transition-all hover:-translate-y-0.5 hover:bg-mint-300 hover:shadow-mint"
            >
              {t('Mulai Gratis', language)}
              <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((value) => !value)}
              aria-label={t(mobileOpen ? 'Tutup menu' : 'Buka menu', language)}
              aria-expanded={mobileOpen}
              className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="animate-fade-in border-t border-white/[0.07] bg-[#04090a]/95 backdrop-blur-xl lg:hidden">
            <div className="container-page space-y-1 py-4">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white"
                >
                  {t(link.label, language)}
                  <ArrowRight className="h-3.5 w-3.5 text-slate-600" />
                </a>
              ))}
              <div className="flex items-center gap-2 border-t border-white/[0.06] px-3 pt-3 text-[11px]">
                <Globe2 className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-slate-500">{t('Bahasa', language)}</span>
                {(['id', 'en'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setLanguage(option)}
                    className={`rounded-md px-2 py-1 font-medium transition ${
                      language === option ? 'bg-mint-500/10 text-mint-300' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {option.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 pt-2">
                <Link
                  href="/login"
                  className="flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-center text-sm font-medium text-white"
                >
                  {t('Masuk', language)}
                </Link>
                <Link
                  href="/register"
                  className="flex-1 rounded-lg bg-mint-400 px-3 py-2.5 text-center text-sm font-semibold text-[#04120b]"
                >
                  {t('Mulai Gratis', language)}
                </Link>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <section className="relative z-10 pb-16 pt-14 sm:pt-20 lg:pb-20 lg:pt-24">
        <div className="container-page">
          <div className="mx-auto max-w-4xl text-center">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-mint-400/20 bg-mint-400/[0.06] px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.22em] text-mint-300 sm:text-[10px]">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
                </span>
                {t('Beta Publik · Versi 2.0', language)}
                <span className="h-3 w-px bg-mint-400/25" />
                <span className="text-slate-400">AI-Ready</span>
              </span>
            </Reveal>

            <Reveal delay={80}>
              <h1 className="mt-6 text-balance text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl lg:text-[64px]">
                {t('Otomatisasi Server Minecraft Anda', language)}
                <span className="mt-1 block text-gradient-mint animate-gradient-x sm:mt-2">
                  {t('Tanpa Batas dengan AI Mutakhir', language)}
                </span>
              </h1>
            </Reveal>

            <Reveal delay={160}>
              <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-slate-400 sm:mt-6 sm:text-base lg:text-[17px]">
                {t(
                  'Bot Minecraft cerdas generasi berikutnya. Auto-farming presisi, keamanan anti-griefing 24/7, AI auto-mining, dan integrasi Discord instan — semua tanpa perlu coding.',
                  language
                )}
              </p>
            </Reveal>

            <Reveal delay={240}>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/register"
                  className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-mint-400 px-6 py-3.5 text-sm font-semibold text-[#04120b] shadow-mint-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-mint-300 hover:shadow-mint sm:w-auto"
                >
                  <Rocket className="h-4 w-4" />
                  {t('Mulai Gratis 14 Hari', language)}
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </Link>
                <a
                  href="#demo"
                  className="group inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.10] bg-white/[0.03] px-6 py-3.5 text-sm font-medium text-white transition-all duration-300 hover:-translate-y-0.5 hover:border-mint-400/30 hover:bg-white/[0.06] sm:w-auto"
                >
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-white/10 transition group-hover:bg-mint-400/20">
                    <Play className="ml-0.5 h-3 w-3" />
                  </span>
                  {t('Tonton Demo Live', language)}
                </a>
              </div>
            </Reveal>

            <Reveal delay={300}>
              <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[10px] text-slate-500 sm:text-[11px]">
                <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3 text-mint-400" /> {t('Tanpa kartu kredit', language)}</span>
                <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3 text-mint-400" /> {t('Batalkan kapan saja', language)}</span>
                <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3 text-mint-400" /> {t('Setup 2 menit', language)}</span>
              </p>
            </Reveal>
          </div>

          <Reveal delay={200} className="mx-auto mt-10 max-w-4xl sm:mt-12">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.06] sm:grid-cols-4">
              {[
                { value: 120, suffix: 'K+', decimals: 0, label: 'Bot Aktif Global' },
                { value: 99.98, suffix: '%', decimals: 2, label: 'Server Uptime' },
                { value: 4.9, suffix: '/5', decimals: 1, label: 'Rating Pengguna' },
                { value: 0, suffix: '%', decimals: 0, label: 'Terdeteksi Anti-Cheat' }
              ].map((stat) => (
                <div key={stat.label} className="bg-[#050c0d]/90 px-4 py-5 text-center backdrop-blur">
                  <p className="text-2xl font-semibold tracking-tight text-white tabular-nums sm:text-[30px]">
                    <CountUp end={stat.value} decimals={stat.decimals} suffix={stat.suffix} />
                  </p>
                  <p className="mt-1 text-[9px] uppercase tracking-[0.16em] text-slate-500 sm:text-[10px]">{t(stat.label, language)}</p>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal delay={150} className="relative mx-auto mt-12 max-w-6xl sm:mt-16">
            <div id="demo" className="absolute -top-24" aria-hidden="true" />
            <DashboardPreview language={language} />
          </Reveal>
        </div>
      </section>

      <section className="relative z-10 border-y border-white/[0.06] bg-white/[0.012] py-7">
        <p className="text-center text-[9px] font-medium uppercase tracking-[0.3em] text-slate-600 sm:text-[10px]">
          {t('Dipercaya oleh 1.000+ server di seluruh dunia', language)}
        </p>
        <div className="mask-fade-x relative mt-5 overflow-hidden">
          <div className="flex w-max animate-marquee items-center gap-10 hover:[animation-play-state:paused] sm:gap-14">
            {[...logos, ...logos].map((logo, index) => (
              <div key={`${logo.name}-${index}`} className="flex shrink-0 items-center gap-2 text-slate-500 transition hover:text-slate-300">
                <logo.icon className="h-4 w-4 text-slate-600" />
                <span className="whitespace-nowrap text-[12px] font-medium sm:text-[13px]">{logo.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="fitur" className="relative scroll-mt-24 py-20 sm:py-24 lg:py-28">
        <div className="container-page">
          <SectionHeader
            kicker={t('Fitur Utama', language)}
            title={
              <>
                {t('Teknologi Otomasi Tingkat Lanjut', language)}
                <br className="hidden sm:block" /> {t('untuk Dominasi Server', language)}
              </>
            }
            description={t(
              'Dirancang dengan performa terbaik, keamanan berlapis, dan pengalaman tanpa hambatan. Lebih dari 60 fitur bekerja secara sinergis di balik satu panel.',
              language
            )}
          />

          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:mt-14 lg:grid-cols-3">
            {features.map((feature, index) => (
              <Reveal key={feature.title} delay={index * 60} className="h-full">
                <article className="hover-glow group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-gradient-to-b from-white/[0.035] to-white/[0.01] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-mint-400/25 hover:shadow-[0_30px_60px_-40px_rgba(62,229,138,0.45)]">
                  <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/40 to-transparent opacity-0 transition group-hover:opacity-100" />
                  <div className="flex items-start justify-between">
                    <span className={`grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br ${feature.accent} ring-1 ring-inset ring-white/10 transition duration-300 group-hover:scale-110`}>
                      <feature.icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-[10px] text-slate-700 transition group-hover:text-mint-400/60">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="mt-5 text-[17px] font-semibold text-white">{t(feature.title, language)}</h3>
                  <p className="mt-2 flex-1 text-[13px] leading-relaxed text-slate-400">{t(feature.description, language)}</p>
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {feature.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-white/[0.06] bg-white/[0.02] px-2 py-1 font-mono text-[9px] text-slate-500 transition group-hover:border-mint-400/15 group-hover:text-slate-400"
                      >
                        {t(tag, language)}
                      </span>
                    ))}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>

          <Reveal delay={120}>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.015] px-5 py-4 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-mint-400" /> {t('60+ modul otomasi', language)}</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-mint-400" /> {t('Konfigurasi tanpa coding', language)}</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-mint-400" /> {t('Update mingguan', language)}</span>
              <Link href="/register" className="inline-flex items-center gap-1.5 font-medium text-mint-300 transition hover:text-mint-200">
                {t('Coba semua fitur', language)} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section id="konfigurasi" className="relative scroll-mt-24 border-y border-white/[0.06] bg-white/[0.012] py-20 sm:py-24 lg:py-28">
        <div className="pointer-events-none absolute left-1/2 top-0 h-[400px] w-[800px] -translate-x-1/2 rounded-full bg-mint-500/[0.05] blur-[120px]" />
        <div className="container-page relative">
          <SectionHeader
            kicker={t('Integrasi & Konfigurasi', language)}
            title={t('Konfigurasi Modular Tanpa Batas', language)}
            description={t(
              'Satu perintah untuk mengubah apa pun: setup server, prioritas mining, integrasi Discord, hingga orkestrasi clan. Semua tersimpan otomatis.',
              language
            )}
          />

          <Reveal delay={120}>
            <div className="no-scrollbar mt-10 flex items-center justify-center gap-1.5 overflow-x-auto sm:gap-2">
              {configTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setConfigTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-medium transition sm:text-xs ${
                    configTab === tab.id
                      ? 'bg-mint-500/10 text-mint-300 ring-1 ring-mint-500/25'
                      : 'text-slate-500 hover:bg-white/[0.04] hover:text-slate-300'
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5" /> {t(tab.label, language)}
                </button>
              ))}
            </div>
          </Reveal>

          <div className="mt-6 grid items-stretch gap-5 lg:grid-cols-[1.05fr_0.95fr]">
            <Reveal>
              <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#04090a]">
                <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-rose-400/70" />
                      <span className="h-2 w-2 rounded-full bg-amber-400/70" />
                      <span className="h-2 w-2 rounded-full bg-mint-400/70" />
                    </div>
                    <span className="ml-1 font-mono text-[10px] text-slate-500">bot-config.json</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyConfig()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[9px] text-slate-400 transition hover:border-mint-400/30 hover:text-mint-300"
                  >
                    {copied ? <Check className="h-3 w-3 text-mint-400" /> : <Copy className="h-3 w-3" />}
                    {t(copied ? 'Tersalin' : 'Salin', language)}
                  </button>
                </div>
                <div className="terminal-scan flex-1 overflow-x-auto p-4 font-mono text-[10.5px] leading-[1.85] sm:text-[11.5px]">
                  {configs[configTab].map((line, index) => (
                    <div key={`${configTab}-${index}`} className="flex min-w-max gap-3">
                      <span className="w-4 shrink-0 select-none text-right text-slate-700">{index + 1}</span>
                      <code className="whitespace-pre">{highlightLine(line)}</code>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between border-t border-white/[0.06] bg-white/[0.015] px-3.5 py-2.5 text-[9px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3 w-3 text-mint-400" /> {t('Validasi otomatis sebelum deploy', language)}</span>
                  <span className="font-mono text-slate-600">UTF-8 · JSON</span>
                </div>
              </div>
            </Reveal>

            <Reveal delay={100} className="h-full">
              <SimulationCard language={language} />
            </Reveal>
          </div>

          <Reveal delay={160}>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                { icon: Webhook, title: 'REST & WebSocket API', text: 'Kontrol bot dari aplikasi lain dengan token per bot.' },
                { icon: Database, title: 'Riwayat log tersimpan', text: 'Semua output worker disimpan dan bisa dicari ulang.' },
                { icon: Lock, title: 'Isolasi per bot', text: 'Token unik, proses terpisah, dan enkripsi kredensial.' }
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-mint-500/10 text-mint-300">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-white">{t(item.title, language)}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{t(item.text, language)}</p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section id="harga" className="relative scroll-mt-24 py-20 sm:py-24 lg:py-28">
        <div className="container-page">
          <SectionHeader
            kicker={t('Harga & Paket', language)}
            title={t('Pilihan Paket Langganan Terjangkau', language)}
            description={t(
              'Mulai gratis untuk 1 bot hingga 20 bot untuk jaringan besar. Pilih paket saat pertama kali masuk ke panel.',
              language
            )}
          />

          <div className="mt-12 grid gap-5 lg:mt-16 lg:grid-cols-3 lg:items-stretch">
            {plans.map((plan, index) => (
              <Reveal key={plan.name} delay={index * 80} className="h-full">
                <div
                  className={`relative h-full rounded-3xl ${
                    plan.highlight
                      ? 'pricing-popular p-px shadow-mint lg:-translate-y-2'
                      : 'border border-white/[0.07] bg-white/[0.02]'
                  }`}
                >
                  {plan.highlight ? (
                    <span className="absolute -top-3 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-mint-400 px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-[#04120b] shadow-mint-sm">
                      <Crown className="h-3 w-3" /> {plan.badge ? t(plan.badge, language) : null}
                    </span>
                  ) : null}
                  <div className="flex h-full flex-col rounded-[23px] bg-[#060d0f] p-6 sm:p-7">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-white">{t(plan.name, language)}</h3>
                      {plan.highlight ? <span className="landing-chip">Best Value</span> : null}
                    </div>
                    <p className="mt-2 min-h-[34px] text-[11px] leading-relaxed text-slate-500">{t(plan.note, language)}</p>
                    <div className="mt-5 flex items-end gap-1">
                      <span className={`font-semibold tracking-tight text-white ${plan.price === 'Gratis' ? 'text-4xl' : 'text-[34px]'}`}>
                        {t(plan.price, language)}
                      </span>
                      {plan.period ? <span className="mb-1 text-xs text-slate-500">{t(plan.period, language)}</span> : null}
                    </div>
                    <div className="my-5 h-px bg-gradient-to-r from-white/[0.08] to-transparent" />
                    <ul className="flex-1 space-y-2.5">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2 text-[12px] text-slate-300">
                          <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-mint-500/10 text-mint-300">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                          {t(feature, language)}
                        </li>
                      ))}
                    </ul>
                    <Link
                      href={plan.name === 'Enterprise' ? '/contact' : '/register'}
                      className={`mt-6 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-[12px] font-semibold transition-all duration-300 hover:-translate-y-0.5 ${
                        plan.highlight
                          ? 'bg-mint-400 text-[#04120b] shadow-mint-sm hover:bg-mint-300 hover:shadow-mint'
                          : 'border border-white/[0.10] bg-white/[0.03] text-white hover:border-mint-400/30 hover:bg-white/[0.06]'
                      }`}
                    >
                      {t(plan.cta, language)} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delay={140}>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-mint-400" /> {t('Garansi 7 hari uang kembali', language)}</span>
              <span className="inline-flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5 text-mint-400" /> {t('Pembayaran aman', language)}</span>
              <span className="inline-flex items-center gap-1.5"><InfinityIcon className="h-3.5 w-3.5 text-mint-400" /> {t('Tanpa kontrak jangka panjang', language)}</span>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="relative border-y border-white/[0.06] bg-white/[0.012] py-20 sm:py-24 lg:py-28">
        <div className="container-page">
          <SectionHeader
            kicker={t('Testimoni', language)}
            title={t('Dipercaya Ribuan Admin Server & Clan Leader', language)}
            description={t('Ribuan pengguna MineBotPanel menghemat 40+ jam per minggu dari tugas rutin. Ini kata mereka.', language)}
          />

          <Reveal delay={100}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Star key={index} className="h-3.5 w-3.5 fill-mint-400 text-mint-400" />
                ))}
              </span>
              <span className="font-semibold text-white">4.9/5</span>
              <span>{t('dari 12.450 ulasan terverifikasi', language)}</span>
            </div>
          </Reveal>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {testimonials.map((testimonial, index) => (
              <Reveal key={testimonial.name} delay={index * 80} className="h-full">
                <figure className="group relative flex h-full flex-col rounded-2xl border border-white/[0.07] bg-gradient-to-b from-white/[0.035] to-white/[0.01] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-mint-400/25">
                  <Quote className="h-6 w-6 text-mint-400/25 transition group-hover:text-mint-400/40" />
                  <div className="mt-3 flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, starIndex) => (
                      <Star key={starIndex} className="h-3 w-3 fill-mint-400 text-mint-400" />
                    ))}
                  </div>
                  <blockquote className="mt-4 flex-1 text-[12.5px] leading-relaxed text-slate-300">
                    “{t(testimonial.quote, language)}”
                  </blockquote>
                  <figcaption className="mt-6 flex items-center gap-3 border-t border-white/[0.06] pt-4">
                    <span className={`grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br ${testimonial.tone} text-[11px] font-bold text-[#04120b]`}>
                      {testimonial.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[12px] font-semibold text-white">
                        {testimonial.name}
                        <BadgeCheck className="h-3.5 w-3.5 text-mint-400" />
                      </p>
                      <p className="truncate text-[10px] text-slate-500">{t(testimonial.role, language)}</p>
                    </div>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="relative scroll-mt-24 py-20 sm:py-24 lg:py-28">
        <div className="container-page">
          <SectionHeader
            kicker="Frequently Asked Questions"
            title={t('Pertanyaan yang Sering Diajukan', language)}
            description={t('Belum menemukan jawaban? Tim support kami siap membantu melalui Discord atau email.', language)}
          />

          <div className="mx-auto mt-10 max-w-3xl space-y-2.5">
            {faqs.map((faq, index) => {
              const isOpen = openFaq === index;
              return (
                <Reveal key={faq.question} delay={index * 50}>
                  <div
                    className={`overflow-hidden rounded-xl border bg-white/[0.02] transition-all duration-300 ${
                      isOpen ? 'border-mint-400/25 bg-mint-500/[0.03]' : 'border-white/[0.07] hover:border-white/[0.14]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : index)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <span className="flex min-w-0 items-center gap-3 text-[13px] font-medium text-white">
                        <span className={`font-mono text-[10px] ${isOpen ? 'text-mint-400' : 'text-slate-600'}`}>0{index + 1}</span>
                        {t(faq.question, language)}
                      </span>
                      <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-all duration-300 ${isOpen ? 'rotate-180 border-mint-400/30 bg-mint-500/10 text-mint-300' : 'border-white/10 text-slate-500'}`}>
                        <ChevronDown className="h-3.5 w-3.5" />
                      </span>
                    </button>
                    <div className={`grid transition-all duration-300 ease-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                      <div className="overflow-hidden">
                        <p className="px-5 pb-4 pl-[52px] text-[12px] leading-relaxed text-slate-400">{t(faq.answer, language)}</p>
                      </div>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>

          <Reveal delay={140}>
            <div className="mx-auto mt-6 flex max-w-3xl flex-col items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-5 py-4 sm:flex-row">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint-500/10 text-mint-300"><LifeBuoy className="h-4 w-4" /></span>
                <div>
                  <p className="text-xs font-semibold text-white">{t('Masih punya pertanyaan?', language)}</p>
                  <p className="text-[10px] text-slate-500">{t('Tim kami biasanya membalas dalam 15 menit.', language)}</p>
                </div>
              </div>
              <Link href="/login" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-mint-300 transition hover:text-mint-200">
                {t('Hubungi support', language)} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="container-page pb-20 sm:pb-24">
        <Reveal>
          <div className="relative overflow-hidden rounded-[28px] border border-mint-400/15 bg-gradient-to-br from-[#0a1a14] via-[#06100e] to-[#04090a] px-5 py-14 text-center sm:px-8 sm:py-16">
            <div className="pointer-events-none absolute inset-0 landing-dots opacity-30" />
            <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-mint-500/15 blur-[100px]" />
            <div className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-sky-500/10 blur-[100px]" />
            <div className="pointer-events-none absolute left-1/2 top-0 h-px w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-mint-400/50 to-transparent" />

            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full border border-mint-400/20 bg-mint-500/10 px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-mint-300">
                <Sparkles className="h-3 w-3" /> {t('Siap Mulai?', language)}
              </span>

              <div className="relative mx-auto mt-6 grid h-14 w-14 place-items-center rounded-2xl border border-mint-400/25 bg-mint-500/10 text-mint-300">
                <span className="absolute inset-0 animate-ping-slow rounded-2xl border border-mint-400/30" />
                <Pickaxe className="h-6 w-6" />
              </div>

              <h2 className="mx-auto mt-5 max-w-2xl text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                {t('Siap Menguasai Server Minecraft Anda Secara Otomatis?', language)}
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[13px] leading-relaxed text-slate-400 sm:text-sm">
                {t(
                  'Tinggalkan tugas manual. Biarkan AI bekerja untuk Anda — dapatkan akses bot tanpa batas, kustomisasi penuh, dan kontrol server dari mana saja.',
                  language
                )}
              </p>

              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/register"
                  className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-mint-400 px-6 py-3.5 text-sm font-semibold text-[#04120b] shadow-mint-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-mint-300 hover:shadow-mint sm:w-auto"
                >
                  <Rocket className="h-4 w-4" /> {t('Ayo Cobalah MineBotPanel', language)}
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="https://chat.whatsapp.com/REPLACE_WITH_MINEBOT_GROUP"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.10] bg-white/[0.04] px-6 py-3.5 text-sm font-medium text-white transition-all duration-300 hover:-translate-y-0.5 hover:border-mint-400/30 hover:bg-white/[0.07] sm:w-auto"
                >
                  <MessageCircle className="h-4 w-4 text-mint-300" /> {t('Gabung Grup WhatsApp MineBot', language)}
                </Link>
              </div>

              <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[10px] text-slate-500">
                <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3 text-mint-400" /> {t('Gratis 14 hari', language)}</span>
                <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3 text-mint-400" /> {t('Tanpa kartu kredit', language)}</span>
                <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3 text-mint-400" /> {t('Setup instan', language)}</span>
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      <div id="status" className="scroll-mt-24 border-y border-white/[0.06] bg-white/[0.012]">
        <div className="container-page flex flex-col items-center justify-between gap-3 py-4 text-[10px] sm:flex-row sm:text-[11px]">
          <span className="inline-flex items-center gap-2 text-slate-400">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-mint-400" />
            </span>
            {t('Semua sistem operasional', language)}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-slate-500">
            <span className="inline-flex items-center gap-1.5"><Activity className="h-3 w-3 text-mint-400" /> 99.98% uptime</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3 w-3 text-mint-400" /> 24 ms latency</span>
            <span className="inline-flex items-center gap-1.5"><Server className="h-3 w-3 text-mint-400" /> {t('7/8 worker aktif', language)}</span>
          </div>
        </div>
      </div>

      <footer className="relative overflow-hidden bg-[#030708]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-mint-300 to-mint-600 text-[#04120b]">
                <Pickaxe className="h-5 w-5" />
              </span>
              <span className="flex flex-col leading-none">
                <span className="text-[15px] font-bold tracking-[0.18em] text-white">MINEBOT</span>
                <span className="mt-1 text-[8px] font-semibold tracking-[0.42em] text-mint-400">PANEL</span>
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-[11px] leading-relaxed text-slate-500">
              {t('Panel bot Minecraft untuk otomasi server, farming, dan keamanan. Dibuat oleh gamers, untuk gamers.', language)}
            </p>
            <div className="mt-5 flex items-center gap-2">
              {[
                { icon: MessageCircle, label: 'Discord', href: '/register' },
                { icon: Send, label: 'Telegram', href: '/register' },
                { icon: Globe, label: 'Website', href: '/' },
                { icon: Mail, label: 'Email', href: '/login' }
              ].map((social) => (
                <Link
                  key={social.label}
                  href={social.href}
                  aria-label={social.label}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.02] text-slate-500 transition hover:border-mint-400/30 hover:text-mint-300"
                >
                  <social.icon className="h-3.5 w-3.5" />
                </Link>
              ))}
            </div>
          </div>

          {footerColumns.map((column) => (
            <div key={column.title}>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">{t(column.title, language)}</p>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={`${column.title}-${link.label}`}>
                    <Link href={link.href} className="text-[11px] text-slate-500 transition hover:text-mint-300">
                      {t(link.label, language)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-t border-white/[0.06]">
          <div className="container-page flex flex-col items-center justify-between gap-3 py-5 text-[10px] text-slate-600 sm:flex-row">
            <p>© {new Date().getFullYear()} MineBotPanel. {t('Seluruh hak cipta dilindungi.', language)}</p>
            <p className="inline-flex items-center gap-1.5">
              {t('Dibuat dengan', language)} <Heart className="h-3 w-3 fill-rose-400 text-rose-400" /> {t('untuk komunitas Minecraft', language)}
            </p>
            <div className="flex items-center gap-4">
              <Link href="/privacy" className="transition hover:text-slate-400">{t('Privasi', language)}</Link>
              <Link href="/terms" className="transition hover:text-slate-400">{t('Syarat', language)}</Link>
              <Link href="#status" className="transition hover:text-slate-400">{t('Sitemap', language)}</Link>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
