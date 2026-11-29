import type { BotStatus } from './types';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00:00';
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  if (days > 0) return `${days}h ${pad(hours)}m ${pad(minutes)}s`;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function formatDate(value: string, language: 'id' | 'en' = 'id'): string {
  try {
    return new Date(value).toLocaleString(language === 'id' ? 'id-ID' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  } catch {
    return value;
  }
}

export function formatTime(value: string, language: 'id' | 'en' = 'id'): string {
  try {
    return new Date(value).toLocaleTimeString(language === 'id' ? 'id-ID' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return value;
  }
}

export function statusLabel(status: BotStatus, language: 'id' | 'en' = 'id'): string {
  const labels: Record<BotStatus, Record<'id' | 'en', string>> = {
    CREATED: { id: 'Dibuat', en: 'Created' },
    STARTING: { id: 'Memulai', en: 'Starting' },
    ONLINE: { id: 'Online', en: 'Online' },
    STOPPING: { id: 'Menghentikan', en: 'Stopping' },
    STOPPED: { id: 'Offline', en: 'Offline' },
    RESTARTING: { id: 'Memulai ulang', en: 'Restarting' },
    ERROR: { id: 'Error', en: 'Error' }
  };
  return labels[status]?.[language] || status;
}

export function statusTone(status: BotStatus): string {
  switch (status) {
    case 'ONLINE':
      return 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30';
    case 'STARTING':
    case 'RESTARTING':
      return 'bg-amber-400/15 text-amber-300 ring-amber-400/30';
    case 'ERROR':
      return 'bg-rose-500/15 text-rose-300 ring-rose-500/30';
    case 'STOPPING':
      return 'bg-sky-400/15 text-sky-300 ring-sky-400/30';
    default:
      return 'bg-slate-500/15 text-slate-300 ring-slate-500/30';
  }
}

export function logTone(level: string): string {
  switch (level.toUpperCase()) {
    case 'ERROR':
      return 'text-rose-300';
    case 'WARN':
      return 'text-amber-300';
    case 'DEBUG':
      return 'text-slate-500';
    case 'OK':
    case 'SUCCESS':
      return 'text-emerald-300';
    default:
      return 'text-slate-300';
  }
}
