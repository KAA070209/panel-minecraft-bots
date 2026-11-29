'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { t, type LandingLanguage } from './copy';
import {
  Activity,
  Apple,
  Bot,
  Box,
  BrainCircuit,
  Check,
  Clock3,
  Cpu,
  Database,
  Gauge,
  Gem,
  Heart,
  MemoryStick,
  MessageCircle,
  Network,
  Package,
  Pickaxe,
  Play,
  Radar,
  RotateCcw,
  Send,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Sprout,
  Square,
  SquareTerminal,
  Swords,
  TriangleAlert,
  Wheat,
  Wifi,
  Zap
} from 'lucide-react';

type LogLevel = 'INFO' | 'OK' | 'WARN' | 'AI';

interface LogLine {
  time: string;
  level: LogLevel;
  text: string;
}

const seedLogSeeds: Array<Omit<LogLine, 'time'>> = [
  { level: 'INFO', text: 'Menghubungkan ke survival.mc.id:25565...' },
  { level: 'OK', text: 'Autentikasi berhasil · username: SurvivalBot_01' },
  { level: 'INFO', text: 'Bergabung ke world Overworld (Paper 1.21.4)' },
  { level: 'AI', text: 'Scan terrain... 3 vein diamond terdeteksi di Y=-52' },
  { level: 'INFO', text: 'Rute auto-mining dibuat · 128 blok' },
  { level: 'OK', text: 'Mengumpulkan 12x Diamond Ore · efisiensi 98.4%' },
  { level: 'WARN', text: 'Raid terdeteksi di spawn · protokol pertahanan aktif' }
];

const logPoolSeeds: Array<Omit<LogLine, 'time'>> = [
  { level: 'AI', text: 'Menganalisis inventory · 2 slot kosong tersisa' },
  { level: 'OK', text: 'Auto-farming selesai · 64 wheat dipanen & ditanam ulang' },
  { level: 'INFO', text: 'Heartbeat dikirim · latency 24ms · TPS 19.9' },
  { level: 'OK', text: 'Anti-raid shield aktif · 4 hostile dinetralkan' },
  { level: 'AI', text: 'Prioritas ore diperbarui: diamond > emerald > iron' },
  { level: 'WARN', text: 'Food turun ke 14/20 · auto-eat dijalankan' },
  { level: 'OK', text: 'Auto-reconnect siap · backoff 2s + jitter' },
  { level: 'INFO', text: 'Sinkronisasi Discord bridge · 3 command masuk' },
  { level: 'OK', text: 'Auto Grinding Skill aktif · loop ke-12 berjalan' }
];

function createSeedLogs(language: LandingLanguage): LogLine[] {
  const times = ['12:04:21', '12:04:22', '12:04:23', '12:04:25', '12:04:31', '12:04:38', '12:04:44'];
  return seedLogSeeds.map((line, index) => ({ ...line, time: times[index], text: t(line.text, language) }));
}

function getLogPool(language: LandingLanguage): Array<Omit<LogLine, 'time'>> {
  return logPoolSeeds.map((line) => ({ ...line, text: t(line.text, language) }));
}

const levelStyles: Record<LogLevel, string> = {
  INFO: 'text-slate-500',
  OK: 'text-mint-300',
  WARN: 'text-amber-300',
  AI: 'text-sky-300'
};

const levelBadge: Record<LogLevel, string> = {
  INFO: 'bg-slate-500/10 text-slate-400',
  OK: 'bg-mint-500/10 text-mint-300',
  WARN: 'bg-amber-500/10 text-amber-300',
  AI: 'bg-sky-500/10 text-sky-300'
};

function timestamp(language: LandingLanguage) {
  return new Date().toLocaleTimeString(language === 'id' ? 'id-ID' : 'en-GB', { hour12: false });
}

function useLiveLogs(language: LandingLanguage) {
  const [lines, setLines] = useState<LogLine[]>(() => createSeedLogs(language));
  const [paused, setPaused] = useState(false);
  const cursor = useRef(0);

  useEffect(() => {
    setLines(createSeedLogs(language));
    cursor.current = 0;
  }, [language]);

  useEffect(() => {
    if (paused) return;
    const pool = getLogPool(language);
    const id = window.setInterval(() => {
      const next = pool[cursor.current % pool.length];
      cursor.current += 1;
      setLines((previous) => [...previous.slice(-6), { ...next, time: timestamp(language) }]);
    }, 1900);
    return () => window.clearInterval(id);
  }, [paused, language]);

  const push = (line: Omit<LogLine, 'time'>) => {
    setLines((previous) => [...previous.slice(-6), { ...line, time: timestamp(language) }]);
  };

  return { lines, push, paused, setPaused };
}

function Progress({ value, tone = 'mint' }: { value: number; tone?: 'mint' | 'sky' | 'amber' }) {
  const tones = {
    mint: 'from-mint-600 via-mint-400 to-mint-300',
    sky: 'from-sky-600 via-sky-400 to-sky-300',
    amber: 'from-amber-600 via-amber-400 to-amber-300'
  };
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
      <div className={`h-full rounded-full bg-gradient-to-r ${tones[tone]}`} style={{ width: `${value}%` }} />
      <div className="absolute inset-y-0 left-0 w-1/3 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/25 to-transparent" />
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'text-mint-300'
}: {
  icon: typeof Heart;
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-slate-500">
        <Icon className={`h-3 w-3 ${tone}`} /> {label}
      </div>
      <p className="mt-1.5 text-sm font-semibold text-white">{value}</p>
      {hint ? <p className="mt-0.5 text-[10px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

function ConsolePanel({
  lines,
  onCommand,
  language,
  compact = false
}: {
  lines: LogLine[];
  onCommand: (value: string) => void;
  language: LandingLanguage;
  compact?: boolean;
}) {
  const [command, setCommand] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = command.trim();
    if (!value) return;
    onCommand(value);
    setCommand('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-[#04090a]">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-white/[0.02] px-3 py-2">
        <div className="flex items-center gap-2">
          <SquareTerminal className="h-3.5 w-3.5 text-mint-300" />
          <p className="text-[11px] font-medium text-slate-300">Live Action Log Console</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden rounded bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-medium text-sky-300 sm:inline">AI Console</span>
          <span className="inline-flex items-center gap-1 text-[9px] text-mint-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
            </span>
            LIVE
          </span>
        </div>
      </div>

      <div className={`terminal-scan flex-1 space-y-1.5 overflow-hidden p-3 font-mono text-[10px] leading-relaxed sm:text-[11px] ${compact ? 'min-h-[260px]' : 'min-h-[220px]'}`}>
        {lines.map((line, index) => (
          <div key={`${line.time}-${index}-${line.text}`} className="flex animate-fade-in items-start gap-1.5">
            <span className="shrink-0 text-slate-600">[{line.time}]</span>
            <span className={`shrink-0 rounded px-1 text-[8px] font-semibold sm:text-[9px] ${levelBadge[line.level]}`}>{line.level}</span>
            <span className={`min-w-0 break-words ${levelStyles[line.level]}`}>{line.text}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5 pt-1 text-slate-600">
          <span className="text-mint-400">❯</span>
          <span className="h-3 w-1.5 animate-blink bg-mint-400/80" />
        </div>
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/[0.06] bg-white/[0.015] px-2.5 py-2">
        <span className="pl-1 font-mono text-xs text-mint-400">❯</span>
        <input
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder={t('Ketik command...', language)}
          aria-label={t('Ketik command bot', language)}
          className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-slate-200 placeholder:text-slate-600 focus:outline-none"
        />
        <span className="hidden rounded border border-white/10 px-1.5 py-0.5 text-[9px] text-slate-500 sm:inline">Enter ↵</span>
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-md bg-mint-500 px-2 py-1 text-[10px] font-semibold text-[#04120b] transition hover:bg-mint-400"
        >
          <Send className="h-3 w-3" /> {t('Kirim', language)}
        </button>
      </form>
    </div>
  );
}

function DashboardView({
  lines,
  onCommand,
  language
}: {
  lines: LogLine[];
  onCommand: (value: string) => void;
  language: LandingLanguage;
}) {
  const inventory = [
    { icon: Pickaxe, tint: 'text-mint-300', label: 'Netherite Pickaxe' },
    { icon: Gem, tint: 'text-cyan-300', label: 'Diamond x64' },
    { icon: Swords, tint: 'text-rose-300', label: 'Netherite Sword' },
    { icon: Apple, tint: 'text-rose-300', label: 'Golden Apple x8' },
    { icon: Wheat, tint: 'text-amber-300', label: 'Wheat x64' },
    { icon: Shield, tint: 'text-sky-300', label: 'Shield' },
    { icon: Box, tint: 'text-slate-300', label: 'Cobblestone x64' },
    { icon: Package, tint: 'text-violet-300', label: 'Ender Pearl x16' }
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-[0.92fr_1.08fr]">
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-mint-500/10 text-mint-300 ring-1 ring-mint-500/20">
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">Bot Survival #01</p>
                <p className="truncate text-[10px] text-slate-500">survival.mc.id · Paper 1.21.4</p>
              </div>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-mint-500/10 px-2 py-0.5 text-[9px] font-medium text-mint-300 ring-1 ring-mint-500/25">
            <span className="h-1 w-1 rounded-full bg-mint-400" /> Online
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <Metric icon={Heart} label="Health" value="20 / 20" hint="Full" />
          <Metric icon={Apple} label="Food" value="18 / 20" hint="Auto-eat" tone="text-amber-300" />
          <Metric icon={Wifi} label="Ping" value="24 ms" hint={t('Stabil', language)} tone="text-sky-300" />
          <Metric icon={Clock3} label="Uptime" value={t('14j 32m', language)} hint="24/7" tone="text-violet-300" />
        </div>

        <div className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
          <div className="flex items-center justify-between text-[10px]">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <Sprout className="h-3 w-3 text-mint-300" /> Auto-Farming · Wheat Farm
            </span>
            <span className="font-mono text-mint-300">68%</span>
          </div>
          <div className="mt-2">
            <Progress value={68} />
          </div>
          <div className="mt-2 flex items-center justify-between text-[9px] text-slate-500">
            <span>64 / 94 crops</span>
            <span className="text-mint-300">{t('+12 stack/jam', language)}</span>
          </div>
        </div>

        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-500">
            <span>Inventory</span>
            <span className="text-mint-300">{t('2 slot kosong', language)}</span>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {inventory.map((item) => (
              <span
                key={item.label}
                title={item.label}
                className="grid aspect-square place-items-center rounded-md border border-white/[0.07] bg-white/[0.03] transition hover:border-mint-400/30 hover:bg-mint-500/[0.07]"
              >
                <item.icon className={`h-3.5 w-3.5 ${item.tint}`} />
              </span>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <button type="button" className="inline-flex items-center justify-center gap-1 rounded-lg bg-mint-500/10 py-1.5 text-[10px] font-medium text-mint-300 ring-1 ring-mint-500/20 transition hover:bg-mint-500/20">
            <Play className="h-3 w-3" /> Start
          </button>
          <button type="button" className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-500/10 py-1.5 text-[10px] font-medium text-rose-300 ring-1 ring-rose-500/20 transition hover:bg-rose-500/20">
            <Square className="h-3 w-3" /> Stop
          </button>
          <button type="button" className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-500/10 py-1.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/20 transition hover:bg-sky-500/20">
            <RotateCcw className="h-3 w-3" /> Restart
          </button>
        </div>
      </div>

      <ConsolePanel lines={lines} onCommand={onCommand} language={language} />
    </div>
  );
}

function BotsView({
  onCommand,
  seedLogs,
  language
}: {
  onCommand: (value: string) => void;
  seedLogs: LogLine[];
  language: LandingLanguage;
}) {
  const bots = [
    { name: 'SurvivalBot_01', server: 'survival.mc.id', status: 'Online', uptime: t('14j 32m', language), progress: 92 },
    { name: 'MinerBot_02', server: 'play.craftland.id', status: 'Online', uptime: t('9j 12m', language), progress: 74 },
    { name: 'FarmBot_03', server: 'skyblock.mc.id', status: 'Restarting', uptime: t('2j 05m', language), progress: 38 },
    { name: 'GuardBot_04', server: 'clan.mc.id', status: 'Offline', uptime: '00:00:00', progress: 0 }
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-white">Bot Manager</p>
          <span className="landing-chip">4 bot · 2 online</span>
        </div>
        <div className="mt-3 space-y-2">
          {bots.map((bot) => (
            <div key={bot.name} className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-mint-500/10 text-mint-300">
                <Bot className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium text-white">{bot.name}</p>
                <p className="truncate text-[9px] text-slate-500">{bot.server} · {bot.uptime}</p>
                <div className="mt-1.5">
                  <Progress value={bot.progress} tone={bot.progress > 60 ? 'mint' : bot.progress > 20 ? 'amber' : 'sky'} />
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] ring-1 ${
                  bot.status === 'Online'
                    ? 'bg-mint-500/10 text-mint-300 ring-mint-500/25'
                    : bot.status === 'Restarting'
                      ? 'bg-amber-500/10 text-amber-300 ring-amber-500/25'
                      : 'bg-slate-500/10 text-slate-400 ring-slate-500/25'
                }`}
              >
                {bot.status}
              </span>
            </div>
          ))}
        </div>
      </div>
      <ConsolePanel lines={seedLogs.slice(0, 4)} onCommand={onCommand} language={language} compact />
    </div>
  );
}

function FarmingView({ language }: { language: LandingLanguage }) {
  const crops = [
    { icon: Wheat, name: 'Wheat Farm', progress: 68, detail: '64 / 94 crops', tint: 'text-amber-300' },
    { icon: Sprout, name: 'Carrot Farm', progress: 84, detail: '128 / 152 crops', tint: 'text-mint-300' },
    { icon: Apple, name: 'Melon Farm', progress: 42, detail: '36 / 86 crops', tint: 'text-rose-300' }
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-[0.95fr_1.05fr]">
      <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-white">Auto-Farming Control</p>
          <span className="landing-chip"><Sparkles className="h-3 w-3" /> {t('AI Aktif', language)}</span>
        </div>
        {crops.map((crop) => (
          <div key={crop.name} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-slate-200">
                <crop.icon className={`h-3.5 w-3.5 ${crop.tint}`} /> {crop.name}
              </span>
              <span className="font-mono text-slate-400">{crop.progress}%</span>
            </div>
            <div className="mt-2">
              <Progress value={crop.progress} tone={crop.progress > 60 ? 'mint' : 'amber'} />
            </div>
            <p className="mt-1.5 text-[9px] text-slate-500">{crop.detail}</p>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
        <p className="text-xs font-semibold text-white">Task Queue</p>
        <div className="mt-3 space-y-2">
          {[
            { label: t('Panen wheat blok 128–194', language), done: true },
            { label: t('Tanam ulang 64 seed', language), done: true },
            { label: t('Ambil drop & sortir inventory', language), done: true },
            { label: t('Breeding 8 sapi di pen kandang', language), done: false },
            { label: t('Sinkronisasi chest penyimpanan', language), done: false }
          ].map((task) => (
            <div key={task.label} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[10px]">
              <span className={`grid h-4 w-4 place-items-center rounded ${task.done ? 'bg-mint-500/20 text-mint-300' : 'bg-white/5 text-slate-500'}`}>
                <Check className="h-2.5 w-2.5" />
              </span>
              <span className={task.done ? 'text-slate-400 line-through' : 'text-slate-300'}>{task.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-lg border border-mint-400/15 bg-mint-500/[0.05] p-2.5 text-[10px] text-mint-200">
          {t('AI Insight: rotasi tanaman berikutnya direkomendasikan dalam 12 menit.', language)}
        </div>
      </div>
    </div>
  );
}

function SettingsView({ language }: { language: LandingLanguage }) {
  const [toggles, setToggles] = useState({ farming: true, antiRaid: true, reconnect: true, ai: false });
  const items = [
    { key: 'farming' as const, label: 'Auto-Farming', hint: t('Panen, tanam ulang, dan breeding otomatis', language) },
    { key: 'antiRaid' as const, label: 'Anti-Raid Shield', hint: t('Deteksi ancaman & pertahanan real-time', language) },
    { key: 'reconnect' as const, label: 'Auto-Reconnect', hint: t('Backoff eksponensial + jitter saat disconnect', language) },
    { key: 'ai' as const, label: 'AI Companion', hint: t('Saran strategi dan chat context-aware', language) }
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
        <p className="text-xs font-semibold text-white">{t('Pengaturan Bot', language)}</p>
        <div className="mt-3 space-y-2">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setToggles((previous) => ({ ...previous, [item.key]: !previous[item.key] }))}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-left transition hover:border-mint-400/20"
            >
              <span>
                <span className="block text-[11px] font-medium text-slate-200">{item.label}</span>
                <span className="mt-0.5 block text-[9px] text-slate-500">{item.hint}</span>
              </span>
              <span className={`relative h-4 w-7 shrink-0 rounded-full transition ${toggles[item.key] ? 'bg-mint-500' : 'bg-slate-700'}`}>
                <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${toggles[item.key] ? 'left-3.5' : 'left-0.5'}`} />
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
        <p className="text-xs font-semibold text-white">Resource Monitor</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Metric icon={Cpu} label="CPU" value="12.4%" hint="2 vCPU" tone="text-sky-300" />
          <Metric icon={MemoryStick} label="RAM" value="60 MB" hint="Ultra-low" />
          <Metric icon={Network} label="Network" value="24 ms" hint="Stabil" tone="text-violet-300" />
          <Metric icon={Database} label="Log DB" value="1.2 K" hint={t('Tersimpan', language)} tone="text-amber-300" />
        </div>
        <div className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-400">{t('Memori terpakai', language)}</span>
            <span className="font-mono text-mint-300">60 / 512 MB</span>
          </div>
          <div className="mt-2">
            <Progress value={18} />
          </div>
        </div>
      </div>
    </div>
  );
}

function SkillsView({ language }: { language: LandingLanguage }) {
  const skills = [
    { icon: Zap, title: 'Auto Grinding Skill', detail: t('Ulangi task grinding tanpa henti dengan jeda human-like.', language), status: t('Aktif', language) },
    { icon: Package, title: 'Semua Skill', detail: t('Akses semua modul: mining, farming, defense, Discord, dan AI.', language), status: t('Aktif', language) },
    { icon: Pickaxe, title: 'Auto-Mining AI', detail: t('Prioritas bijih berharga dengan pathfinding adaptif.', language), status: t('Aktif', language) },
    { icon: Sprout, title: 'Auto-Farming', detail: t('Tanam, panen, dan tanam ulang tanaman otomatis.', language), status: t('Aktif', language) },
    { icon: Shield, title: 'Anti-Raid', detail: t('Deteksi raid dan netralisasi ancaman secara otomatis.', language), status: t('Aktif', language) },
    { icon: BrainCircuit, title: 'AI Companion', detail: t('Chat context-aware dan saran strategi 24/7.', language), status: t('Siap', language) }
  ];

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-white">Skill Center</p>
        <span className="landing-chip"><Zap className="h-3 w-3" /> {t('Semua Skill', language)}</span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {skills.map((skill) => (
          <div key={skill.title} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-mint-500/10 text-mint-300">
                <skill.icon className="h-3.5 w-3.5" />
              </span>
              <p className="min-w-0 truncate text-[11px] font-semibold text-white">{t(skill.title, language)}</p>
              <span className="ml-auto shrink-0 rounded-full bg-mint-500/10 px-2 py-0.5 text-[8px] text-mint-300 ring-1 ring-mint-500/25">
                {skill.status}
              </span>
            </div>
            <p className="mt-1.5 text-[9px] leading-relaxed text-slate-500">{skill.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const tabs = [
  { id: 'dashboard', label: 'Dashboard', icon: Activity },
  { id: 'bots', label: 'Bot Manager', icon: Bot },
  { id: 'console', label: 'Live Console', icon: SquareTerminal },
  { id: 'farming', label: 'Auto-Farming', icon: Sprout },
  { id: 'skills', label: 'Skill', icon: Sparkles },
  { id: 'settings', label: 'Pengaturan', icon: Settings }
] as const;

type TabId = (typeof tabs)[number]['id'];

export function DashboardPreview({ language }: { language: LandingLanguage }) {
  const [tab, setTab] = useState<TabId>('dashboard');
  const { lines, push, paused, setPaused } = useLiveLogs(language);
  const seedLogs = createSeedLogs(language);

  const handleCommand = (value: string) => {
    push({ level: 'INFO', text: `> ${value}` });
    push({ level: 'OK', text: t('Perintah diterima · mengeksekusi...', language) });
  };

  return (
    <div className="relative">
      <div className="pointer-events-none absolute -inset-10 -z-10 rounded-[48px] bg-[radial-gradient(ellipse_at_center,rgba(62,229,138,0.16),transparent_65%)] blur-2xl" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[70%] w-[85%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-mint-500/[0.07] blur-[100px]" />

      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#060d0f]/95 shadow-[0_50px_120px_-40px_rgba(0,0,0,1)] backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] bg-white/[0.02] px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-mint-400/80" />
          </div>
          <div className="flex min-w-0 items-center gap-2 rounded-md border border-white/[0.06] bg-black/30 px-2.5 py-1 text-[10px] text-slate-500">
            <ShieldCheck className="h-3 w-3 text-mint-400" />
            <span className="truncate font-mono">app.minebotpanel.local/dashboard</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
            </span>
            <span className="hidden sm:inline">Live</span>
          </div>
        </div>

        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-white/[0.06] bg-[#050b0c] px-2 py-1.5 sm:px-3">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10px] font-medium transition sm:text-[11px] ${
                tab === item.id
                  ? 'bg-mint-500/10 text-mint-300 ring-1 ring-mint-500/20'
                  : 'text-slate-500 hover:bg-white/[0.04] hover:text-slate-300'
              }`}
            >
              <item.icon className="h-3 w-3" /> {t(item.label, language)}
            </button>
          ))}
          <span className="ml-auto hidden shrink-0 items-center gap-1 rounded-md border border-white/[0.06] px-2 py-1 text-[9px] text-slate-500 sm:inline-flex">
            <Server className="h-3 w-3 text-mint-400" /> {t('7/8 worker aktif', language)}
          </span>
        </div>

        <div className="min-h-[350px] p-3 sm:p-4">
          {tab === 'dashboard' ? <DashboardView lines={lines} onCommand={handleCommand} language={language} /> : null}
          {tab === 'bots' ? <BotsView onCommand={handleCommand} seedLogs={seedLogs} language={language} /> : null}
          {tab === 'console' ? (
            <div className="grid gap-3 lg:grid-cols-[0.7fr_1.3fr]">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <p className="text-xs font-semibold text-white">{t('Koneksi Bot', language)}</p>
                <div className="mt-3 space-y-2">
                  {[
                    { icon: Server, label: 'Server', value: 'survival.mc.id:25565' },
                    { icon: ShieldCheck, label: 'Status', value: t('Online · terverifikasi', language) },
                    { icon: Gauge, label: 'Latency', value: '24 ms · TPS 19.9' },
                    { icon: Radar, label: 'Anti-Cheat', value: t('Human-like · aman', language) }
                  ].map((row) => (
                    <div key={row.label} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <div className="flex items-center gap-1.5 text-[9px] uppercase tracking-wide text-slate-500">
                        <row.icon className="h-3 w-3 text-mint-300" /> {row.label}
                      </div>
                      <p className="mt-1 truncate font-mono text-[10px] text-slate-300">{row.value}</p>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPaused((previous) => !previous)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] py-1.5 text-[10px] text-slate-300 transition hover:border-mint-400/30 hover:text-white"
                >
                  {paused ? <Play className="h-3 w-3" /> : <Square className="h-3 w-3" />}
                  {t(paused ? 'Lanjutkan stream' : 'Jeda stream', language)}
                </button>
              </div>
              <ConsolePanel lines={lines} onCommand={handleCommand} language={language} compact />
            </div>
          ) : null}
          {tab === 'farming' ? <FarmingView language={language} /> : null}
          {tab === 'skills' ? <SkillsView language={language} /> : null}
          {tab === 'settings' ? <SettingsView language={language} /> : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#050b0c] px-3 py-2 text-[9px] text-slate-500 sm:px-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1"><Sprout className="h-3 w-3 text-mint-400" /> Auto-Farming</span>
            <span className="inline-flex items-center gap-1"><Shield className="h-3 w-3 text-mint-400" /> Anti-Raid</span>
            <span className="inline-flex items-center gap-1"><RotateCcw className="h-3 w-3 text-mint-400" /> Auto-Reconnect</span>
            <span className="inline-flex items-center gap-1"><BrainCircuit className="h-3 w-3 text-sky-400" /> AI Companion</span>
            <span className="inline-flex items-center gap-1"><Zap className="h-3 w-3 text-mint-400" /> {t('Auto Grinding Skill', language)}</span>
            <span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3 text-violet-400" /> {t('Semua Skill', language)}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><Wifi className="h-3 w-3 text-mint-400" /> 24 ms</span>
            <span className="inline-flex items-center gap-1"><Zap className="h-3 w-3 text-amber-300" /> 24/7</span>
            <span className="hidden items-center gap-1 text-mint-300 sm:inline-flex"><MessageCircle className="h-3 w-3" /> Discord sync</span>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute -right-3 top-16 hidden items-center gap-2 rounded-xl border border-mint-400/20 bg-[#08120f]/90 px-3 py-2 shadow-mint-sm backdrop-blur xl:flex">
        <TriangleAlert className="h-3.5 w-3.5 text-amber-300" />
        <div>
          <p className="text-[10px] font-semibold text-white">{t('Anti-Raid aktif', language)}</p>
          <p className="text-[9px] text-slate-500">{t('4 ancaman dinetralkan', language)}</p>
        </div>
      </div>
    </div>
  );
}
