'use client';

import { useCallback, useEffect, useState } from 'react';
import { Ban, Check, ShieldAlert, X } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { api, wsUrl } from '@/lib/api';

interface ApprovalView {
  id: string;
  ip: string;
  userAgent: string | null;
  reason: 'LOGIN' | 'SESSION';
  status: 'PENDING' | 'APPROVED' | 'DENIED' | 'EXPIRED' | 'CONSUMED';
  expiresAt: string;
  createdAt: string;
  resolvedAt: string | null;
}

/** Notifikasi realtime persetujuan IP baru di dashboard (HP/laptop). */
export function LoginApprovalNotice() {
  const { language } = useLanguage();
  const [items, setItems] = useState<ApprovalView[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dismissed, setDismissed] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ approvals: ApprovalView[] }>('/api/auth/login-approvals');
      setItems(data.approvals);
    } catch {
      // bisa terjadi saat sesi baru saja dicabut setelah penolakan
    }
  }, []);

  useEffect(() => {
    void refresh();
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      try {
        socket = new WebSocket(wsUrl('/ws'));
      } catch {
        return;
      }
      socket.onmessage = (message) => {
        try {
          const data = JSON.parse(String(message.data)) as { event?: string };
          if (data.event === 'login:approval' || data.event === 'login:approval:resolved') void refresh();
        } catch {
          // abaikan pesan WebSocket yang tidak valid
        }
      };
      socket.onclose = () => {
        if (!disposed) timer = setTimeout(connect, 3000);
      };
    };
    connect();

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      socket?.close();
    };
  }, [refresh]);

  const decide = async (id: string, action: 'APPROVE' | 'DENY') => {
    setError('');
    setBusy(true);
    try {
      await api(`/api/auth/login-approvals/${encodeURIComponent(id)}/decision`, {
        method: 'POST',
        body: { action }
      });
      setDismissed(id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses persetujuan.');
    } finally {
      setBusy(false);
    }
  };

  const item = items.find((entry) => entry.id !== dismissed && entry.status === 'PENDING');
  if (!item) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] w-[min(92vw,380px)] rounded-2xl border border-brand-400/25 bg-ink-900/95 p-4 shadow-2xl backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-300">
          <ShieldAlert className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">
            {language === 'id' ? 'Ada akses baru dari IP belum dikenal' : 'New access from an unknown IP'}
          </p>
          <p className="mt-1 truncate font-mono text-xs text-brand-300">{item.ip}</p>
          <p className="mt-1 text-[11px] text-slate-400">
            {item.reason === 'LOGIN'
              ? (language === 'id' ? 'Menunggu persetujuan login.' : 'Waiting for sign-in approval.')
              : (language === 'id' ? 'Sesi aktif memakai IP ini.' : 'An active session is using this IP.')}
            {' '}{language === 'id' ? 'Berlaku sampai' : 'Valid until'} {new Date(item.expiresAt).toLocaleTimeString()}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(item.id)}
          className="-m-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/5 hover:text-white"
          aria-label={language === 'id' ? 'Tutup' : 'Dismiss'}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {error ? <p className="mt-2 text-[11px] text-rose-300">{error}</p> : null}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide(item.id, 'APPROVE')}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-brand-500/90 text-xs font-semibold text-white transition hover:bg-brand-400 disabled:opacity-60"
        >
          <Check className="h-3.5 w-3.5" /> {language === 'id' ? 'Setujui' : 'Approve'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide(item.id, 'DENY')}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
        >
          <Ban className="h-3.5 w-3.5" /> {language === 'id' ? 'Tolak' : 'Deny'}
        </button>
      </div>
    </div>
  );
}
