'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Ban,
  Bot,
  CheckCircle2,
  Cpu,
  Globe,
  HardDrive,
  Plus,
  Server,
  ShieldCheck,
  TerminalSquare,
  Trash2,
  UserCheck,
  Users
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { planLabel } from '@/lib/plans';
import type { Plan } from '@/lib/plans';
import type { AdminOverview, Bot as BotType, ProxyPoolEntry, SystemLog, User, WorkerInfo } from '@/lib/types';
import { formatDate, logTone } from '@/lib/utils';
import {
  Button,
  Card,
  DashboardHeader,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
  StatCard,
  StatusBadge,
  Textarea
} from '@/components/ui';

const PAGE_SIZE = 5;

interface AdminData {
  overview: AdminOverview;
  users: User[];
  bots: BotType[];
  logs: SystemLog[];
  logTotal: number;
  workers: WorkerInfo[];
  workerTotal: number;
  plans: Plan[];
  proxies: ProxyPoolEntry[];
}

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editPlan, setEditPlan] = useState('free');
  const [editLimit, setEditLimit] = useState('2');
  const [editAllowedIps, setEditAllowedIps] = useState('');
  const [editProxyEnabled, setEditProxyEnabled] = useState(false);
  const [editProxyType, setEditProxyType] = useState<'socks4' | 'socks5'>('socks5');
  const [editProxyHost, setEditProxyHost] = useState('');
  const [editProxyPort, setEditProxyPort] = useState('');
  const [editProxyUsername, setEditProxyUsername] = useState('');
  const [editProxyPassword, setEditProxyPassword] = useState('');
  const [editClearProxyPassword, setEditClearProxyPassword] = useState(false);
  const [editProxyPoolId, setEditProxyPoolId] = useState('');
  const [logOffset, setLogOffset] = useState(0);
  const [workerOffset, setWorkerOffset] = useState(0);
  const [proxyType, setProxyType] = useState<'socks4' | 'socks5'>('socks5');
  const [proxyHost, setProxyHost] = useState('');
  const [proxyPort, setProxyPort] = useState('');
  const [proxyUsername, setProxyUsername] = useState('');
  const [proxyPassword, setProxyPassword] = useState('');
  const [proxyNote, setProxyNote] = useState('');
  const [proxyBulk, setProxyBulk] = useState('');
  const [proxyBusy, setProxyBusy] = useState(false);
  const [announceTitle, setAnnounceTitle] = useState('Pengumuman');
  const [announceMessage, setAnnounceMessage] = useState('');
  const [announceBusy, setAnnounceBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [overview, users, bots, logs, workers, plans, proxies] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview'),
        apiFetch<{ users: User[] }>('/api/admin/users'),
        apiFetch<{ bots: BotType[] }>('/api/admin/bots'),
        apiFetch<{ logs: SystemLog[]; total: number }>(`/api/admin/logs?limit=${PAGE_SIZE}&offset=${logOffset}`),
        apiFetch<{ workers: WorkerInfo[]; total: number }>(`/api/admin/workers?limit=${PAGE_SIZE}&offset=${workerOffset}`),
        apiFetch<{ plans: Plan[] }>('/api/plans'),
        apiFetch<{ proxies: ProxyPoolEntry[] }>('/api/admin/proxy-pool')
      ]);
      if (logOffset > 0 && logs.logs.length === 0 && logs.total > 0) {
        setLogOffset(Math.max(0, Math.floor((logs.total - 1) / PAGE_SIZE) * PAGE_SIZE));
        return;
      }
      if (workerOffset > 0 && workers.workers.length === 0 && workers.total > 0) {
        setWorkerOffset(Math.max(0, Math.floor((workers.total - 1) / PAGE_SIZE) * PAGE_SIZE));
        return;
      }
      setData({
        overview,
        users: users.users,
        bots: bots.bots,
        logs: logs.logs,
        logTotal: logs.total,
        workers: workers.workers,
        workerTotal: workers.total,
        plans: plans.plans,
        proxies: proxies.proxies
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data admin.');
    }
  }, [logOffset, workerOffset]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(id);
  }, [load]);

  const updateUser = async (
    user: User,
    patch: {
      active?: boolean;
      role?: 'USER' | 'ADMIN';
      plan?: string;
      botLimit?: number;
      allowedIps?: string[];
      proxyEnabled?: boolean;
      proxyType?: 'socks4' | 'socks5';
      proxyHost?: string | null;
      proxyPort?: number | null;
      proxyUsername?: string | null;
      proxyPassword?: string | null;
    }
  ) => {
    setBusyId(user.id);
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/admin/users/${user.id}`, { method: 'PATCH', body: patch });
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui pengguna.');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const openPlanEditor = (user: User) => {
    setError('');
    setSuccess('');
    setEditingUser(user);
    setEditPlan(user.plan);
    setEditLimit(String(user.botLimit));
    setEditAllowedIps((user.allowedIps || []).join('\n'));
    setEditProxyEnabled(user.proxyEnabled || false);
    setEditProxyType(user.proxyType || 'socks5');
    setEditProxyHost(user.proxyHost || '');
    setEditProxyPort(user.proxyPort ? String(user.proxyPort) : '');
    setEditProxyUsername(user.proxyUsername || '');
    setEditProxyPassword('');
    setEditClearProxyPassword(false);
    setEditProxyPoolId(data?.proxies.find((p) => p.assignedUserId === user.id)?.id || '');
  };

  const fillMyIp = async () => {
    try {
      const data = await apiFetch<{ ip: string }>('/api/auth/ip');
      const ip = String(data.ip || '').trim();
      if (!ip) return;
      setEditAllowedIps((prev) => {
        const items = prev.split(/[\n,]+/).map((v) => v.trim()).filter(Boolean);
        if (items.includes(ip)) return prev;
        return [...items, ip].join('\n');
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendeteksi IP saat ini.');
    }
  };

  const addProxy = async (event: React.FormEvent) => {
    event.preventDefault();
    setProxyBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/admin/proxy-pool', {
        method: 'POST',
        body: {
          type: proxyType,
          host: proxyHost.trim(),
          port: Number(proxyPort),
          username: proxyUsername.trim() || null,
          password: proxyPassword || null,
          note: proxyNote.trim() || null,
          enabled: true
        }
      });
      setProxyHost('');
      setProxyPort('');
      setProxyUsername('');
      setProxyPassword('');
      setProxyNote('');
      setSuccess('Proxy ditambahkan ke pool.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah proxy.');
    } finally {
      setProxyBusy(false);
    }
  };

  const sendAnnouncement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!announceMessage.trim()) {
      setError('Pesan pengumuman wajib diisi');
      return;
    }
    setAnnounceBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/admin/announce', { method: 'POST', body: { title: announceTitle, message: announceMessage } });
      setSuccess('Pengumuman terkirim ke semua user yang sedang online (realtime).');
      setAnnounceMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengumuman.');
    } finally {
      setAnnounceBusy(false);
    }
  };

  const bulkAddProxies = async () => {
    if (!proxyBulk.trim()) return;
    setProxyBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await apiFetch<{ created: number; errors: string[] }>('/api/admin/proxy-pool/bulk', {
        method: 'POST',
        body: { entries: proxyBulk, type: proxyType, enabled: true }
      });
      if (result.errors.length) {
        setProxyBulk(result.errors.join('\n'));
        const preview = result.errors.slice(0, 2).join(' | ');
        setError(`Import: ${result.created} ditambahkan, ${result.errors.length} gagal. Contoh gagal: ${preview}`);
      } else {
        setProxyBulk('');
        setSuccess(`Import proxy selesai: ${result.created} ditambahkan.`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal import proxy.');
    } finally {
      setProxyBusy(false);
    }
  };

  const deleteProxy = async (id: string) => {
    setProxyBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/admin/proxy-pool/${id}`, { method: 'DELETE' });
      setSuccess('Proxy dihapus dari pool.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus proxy.');
    } finally {
      setProxyBusy(false);
    }
  };

  const assignAllProxies = async () => {
    setProxyBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await apiFetch<{ assigned: number }>('/api/admin/proxy-pool/assign-all', { method: 'POST' });
      setSuccess(`Auto-assign selesai: ${result.assigned} user mendapat proxy.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal auto-assign proxy.');
    } finally {
      setProxyBusy(false);
    }
  };

  const savePlan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingUser) return;
    const limit = Number(editLimit);
    if (!Number.isFinite(limit) || limit < 1 || limit > 100) {
      setError('Batas bot harus antara 1 dan 100.');
      return;
    }
    const allowedIps = editAllowedIps
      .split(/[\n,]+/)
      .map((value) => value.trim())
      .filter(Boolean);
    const patch: Record<string, unknown> = {
      botLimit: limit,
      allowedIps
    };

    const knownPlan = data?.plans.some((plan) => plan.id === editPlan) ?? false;
    if (knownPlan) patch.plan = editPlan;

    if (editProxyPoolId) {
      // proxy akan di-assign dari pool; jangan kirim proxy manual agar pool assignment tidak terlepas
    } else {
      patch.proxyEnabled = editProxyEnabled;
      patch.proxyType = editProxyType;
      patch.proxyHost = editProxyHost.trim() || null;
      patch.proxyPort = editProxyPort.trim() ? Number(editProxyPort) : null;
      patch.proxyUsername = editProxyUsername.trim() || null;
      if (editClearProxyPassword) patch.proxyPassword = null;
      else if (editProxyPassword) patch.proxyPassword = editProxyPassword;
    }

    const ok = await updateUser(editingUser, patch);
    if (!ok) return;

    if (editProxyPoolId) {
      setBusyId(editingUser.id);
      try {
        await apiFetch(`/api/admin/proxy-pool/${editProxyPoolId}`, {
          method: 'PATCH',
          body: { assignedUserId: editingUser.id }
        });
        await load();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal assign proxy pool.');
        setBusyId(null);
        return;
      } finally {
        setBusyId(null);
      }
    }

    setEditingUser(null);
    setSuccess(`Pengaturan ${editingUser.name} berhasil diperbarui.`);
  };

  const controlBot = async (id: string, action: 'start' | 'stop' | 'restart') => {
    setBusyId(id);
    setError('');
    try {
      await apiFetch(`/api/admin/bots/${id}/${action}`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Gagal ${action} bot.`);
    } finally {
      setBusyId(null);
    }
  };

  if (!data) return <PageLoader label="Memuat panel admin..." error={error} />;

  const { overview } = data;
  const botCountByUser = new Map<string, number>();
  for (const bot of data.bots) {
    const ownerId = bot.owner?.id;
    if (ownerId) botCountByUser.set(ownerId, (botCountByUser.get(ownerId) || 0) + 1);
  }

  const renderUserActions = (user: User) => {
    const busy = busyId === user.id;
    return (
      <div className="flex flex-wrap gap-2 md:justify-end">
        <Button
          variant="outline"
          size="sm"
          className="min-w-[108px] flex-1 md:flex-none"
          disabled={busy}
          onClick={() => openPlanEditor(user)}
        >
          Atur user
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="min-w-[108px] flex-1 md:flex-none"
          disabled={busy}
          onClick={() => void updateUser(user, { active: !user.active })}
        >
          {user.active ? 'Nonaktifkan' : 'Aktifkan'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="min-w-[108px] flex-1 md:flex-none"
          disabled={busy}
          onClick={() => void updateUser(user, { role: user.role === 'ADMIN' ? 'USER' : 'ADMIN' })}
        >
          {user.role === 'ADMIN' ? 'Jadikan user' : 'Jadikan admin'}
        </Button>
      </div>
    );
  };

  return (
    <div className="space-y-7">
      <DashboardHeader
        title="Admin Panel"
        subtitle="Pantau dan kelola seluruh pengguna, bot, serta worker dari satu tempat."
        actions={
          <>
            <span className="inline-flex items-center gap-2 rounded-full bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-300 ring-1 ring-violet-500/25">
              <ShieldCheck className="h-3.5 w-3.5" /> Administrator
            </span>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Refresh
            </Button>
          </>
        }
      />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 stagger-in">
        <StatCard label="Total pengguna" value={overview.totalUsers} icon={Users} tone="sky" hint={`${overview.activeUsers} aktif`} />
        <StatCard label="Total bot" value={overview.totalBots} icon={Bot} tone="violet" hint={`${overview.onlineBots} online`} />
        <StatCard label="Worker" value={overview.workers} icon={Server} tone="emerald" hint="Local process worker" />
        <StatCard label="Beban sistem" value={`${Math.round(overview.cpuUsage)}%`} icon={Cpu} tone="amber" hint={`RAM ${Math.round(overview.ramUsage)}%`} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="smooth-card overflow-hidden">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-semibold text-white">Semua pengguna</h2>
            <p className="mt-1 text-xs text-slate-500">{data.users.length} akun terdaftar.</p>
          </div>
          {data.users.length === 0 ? (
            <EmptyState title="Belum ada pengguna" description="Pengguna yang mendaftar akan tampil di sini." />
          ) : (
            <>
              <div className="space-y-3 p-4 md:hidden">
                {data.users.map((user) => (
                  <div key={user.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">{user.name}</p>
                        <p className="truncate text-xs text-slate-500">{user.email}</p>
                        <p className="truncate text-xs text-slate-600">IP: {user.lastIp || '-'}</p>
                        <p className="truncate text-xs text-slate-600">Proxy: {user.proxyEnabled && user.proxyHost ? `${user.proxyHost}:${user.proxyPort}` : '-'}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                          user.role === 'ADMIN'
                            ? 'bg-violet-500/15 text-violet-300'
                            : 'bg-white/5 text-slate-300'
                        }`}
                      >
                        {user.role}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${user.active ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {user.active ? <UserCheck className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                        {user.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                      <span>{planLabel(user.plan)} · {user.botLimit} bot</span>
                      <span>{botCountByUser.get(user.id) || 0} bot dibuat</span>
                    </div>
                    <div className="mt-4">{renderUserActions(user)}</div>
                  </div>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[880px] text-left text-sm">
                  <thead className="bg-white/[0.02] text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Pengguna</th>
                      <th className="px-5 py-3">Role</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Paket</th>
                      <th className="px-5 py-3">Bot</th>
                      <th className="px-5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {data.users.map((user) => (
                      <tr key={user.id} className="transition-colors duration-200 hover:bg-white/[0.02]">
                        <td className="px-5 py-4">
                          <p className="font-medium text-white">{user.name}</p>
                          <p className="text-xs text-slate-500">{user.email}</p>
                          <p className="text-xs text-slate-600">IP: {user.lastIp || '-'}</p>
                          <p className="text-xs text-slate-600">Proxy: {user.proxyEnabled && user.proxyHost ? `${user.proxyHost}:${user.proxyPort}` : '-'}</p>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              user.role === 'ADMIN'
                                ? 'bg-violet-500/15 text-violet-300'
                                : 'bg-white/5 text-slate-300'
                            }`}
                          >
                            {user.role}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${user.active ? 'text-emerald-300' : 'text-rose-300'}`}>
                            {user.active ? <UserCheck className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                            {user.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <p className="text-slate-300">{planLabel(user.plan)}</p>
                          <p className="text-xs text-slate-500">{user.botLimit} bot</p>
                        </td>
                        <td className="px-5 py-4 text-slate-300">{botCountByUser.get(user.id) || 0}</td>
                        <td className="px-5 py-4">{renderUserActions(user)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>

        <div className="min-w-0 space-y-5">
          <Card className="smooth-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-white">Worker</h2>
              <span className="text-xs text-slate-500">{data.workerTotal} total</span>
            </div>
            <div className="mt-4 space-y-3">
              {data.workers.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada worker.</p>
              ) : (
                data.workers.map((worker) => (
                  <div key={worker.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-4 transition-colors duration-300 hover:border-white/20">
                    <div className="flex items-center justify-between gap-3">
                      <p className="min-w-0 truncate text-sm font-medium text-white">{worker.name}</p>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> {worker.status}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">{worker.bots} bot berjalan</p>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1.5"><Cpu className="h-3.5 w-3.5" /> CPU {Math.round(worker.cpuUsage)}%</span>
                      <span className="inline-flex items-center gap-1.5"><HardDrive className="h-3.5 w-3.5" /> RAM {Math.round(worker.ramUsage)}%</span>
                    </div>
                  </div>
                ))
              )}
            </div>
            {data.workerTotal > PAGE_SIZE ? (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                <Button variant="outline" size="sm" disabled={workerOffset === 0} onClick={() => setWorkerOffset((v) => Math.max(0, v - PAGE_SIZE))}>
                  Sebelumnya
                </Button>
                <span className="text-xs text-slate-500">
                  {workerOffset + 1}-{Math.min(workerOffset + data.workers.length, data.workerTotal)} dari {data.workerTotal}
                </span>
                <Button variant="outline" size="sm" disabled={workerOffset + PAGE_SIZE >= data.workerTotal} onClick={() => setWorkerOffset((v) => v + PAGE_SIZE)}>
                  Berikutnya
                </Button>
              </div>
            ) : null}
          </Card>

          <Card className="smooth-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-white">Log sistem terbaru</h2>
              <span className="text-xs text-slate-500">{data.logTotal} total</span>
            </div>
            <div className="mt-4 space-y-2.5">
              {data.logs.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada aktivitas sistem.</p>
              ) : (
                data.logs.map((log) => (
                  <div key={log.id} className="rounded-lg border border-white/5 bg-black/20 px-3 py-2 transition-colors duration-200 hover:bg-black/30">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`shrink-0 ${logTone(log.level)}`}>{log.level}</span>
                      <span className="min-w-0 truncate text-right text-slate-600">{formatDate(log.createdAt)}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-300">{log.message}</p>
                  </div>
                ))
              )}
            </div>
            {data.logTotal > PAGE_SIZE ? (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                <Button variant="outline" size="sm" disabled={logOffset === 0} onClick={() => setLogOffset((v) => Math.max(0, v - PAGE_SIZE))}>
                  Sebelumnya
                </Button>
                <span className="text-xs text-slate-500">
                  {logOffset + 1}-{Math.min(logOffset + data.logs.length, data.logTotal)} dari {data.logTotal}
                </span>
                <Button variant="outline" size="sm" disabled={logOffset + PAGE_SIZE >= data.logTotal} onClick={() => setLogOffset((v) => v + PAGE_SIZE)}>
                  Berikutnya
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      <Card className="smooth-card overflow-hidden">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-semibold text-white">Kirim Pengumuman ke Semua User</h2>
          <p className="mt-1 text-xs text-slate-500">Pengumuman dikirim realtime ke semua user yang sedang online (via WebSocket). Mereka akan menerima event notifikasi.</p>
        </div>
        <form onSubmit={(event) => void sendAnnouncement(event)} className="space-y-4 p-5">
          <Field label="Judul">
            <Input value={announceTitle} onChange={(e) => setAnnounceTitle(e.target.value)} placeholder="Pengumuman" maxLength={120} />
          </Field>
          <Field label="Pesan">
            <Textarea value={announceMessage} onChange={(e) => setAnnounceMessage(e.target.value)} placeholder="Tulis pesan pengumuman..." rows={4} required />
          </Field>
          <Button type="submit" loading={announceBusy}>Kirim ke semua user</Button>
        </form>
      </Card>

      <Card className="smooth-card overflow-hidden mt-6">
        <div className="flex flex-col gap-3 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-white">Proxy Pool</h2>
            <p className="mt-1 text-xs text-slate-500">Tambahkan proxy SOCKS4/SOCKS5. Saat user login, sistem otomatis assign proxy yang tersedia dan mengaktifkannya.</p>
          </div>
          <Button variant="outline" size="sm" loading={proxyBusy} onClick={() => void assignAllProxies()} icon={<Globe className="h-3.5 w-3.5" />}>
            Auto-assign semua
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-2">
          <form onSubmit={(event) => void addProxy(event)} className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <p className="text-sm font-medium text-white">Tambah proxy</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Tipe">
                <Select value={proxyType} onChange={(e) => setProxyType(e.target.value as 'socks4' | 'socks5')}>
                  <option value="socks5">SOCKS5</option>
                  <option value="socks4">SOCKS4</option>
                </Select>
              </Field>
              <Field label="Port">
                <Input type="number" min={1} max={65535} value={proxyPort} onChange={(e) => setProxyPort(e.target.value)} required />
              </Field>
            </div>
            <Field label="Host">
              <Input value={proxyHost} onChange={(e) => setProxyHost(e.target.value)} placeholder="1.2.3.4 atau proxy.example.com" required />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Username (opsional)">
                <Input value={proxyUsername} onChange={(e) => setProxyUsername(e.target.value)} />
              </Field>
              <Field label="Password (opsional)">
                <Input type="password" value={proxyPassword} onChange={(e) => setProxyPassword(e.target.value)} />
              </Field>
            </div>
            <Field label="Catatan (opsional)">
              <Input value={proxyNote} onChange={(e) => setProxyNote(e.target.value)} placeholder="SG-1 / user tertentu" />
            </Field>
            <Button type="submit" loading={proxyBusy} icon={<Plus className="h-4 w-4" />}>Tambah ke pool</Button>
          </form>

          <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <p className="text-sm font-medium text-white">Import bulk</p>
            <p className="text-xs text-slate-500">Satu proxy per baris. Format: <code>socks5://user:pass@host:port</code> atau <code>host:port:user:pass</code> atau <code>host:port</code>.</p>
            <Textarea
              value={proxyBulk}
              onChange={(e) => setProxyBulk(e.target.value)}
              placeholder={'socks5://user:pass@1.2.3.4:1080\n5.6.7.8:1080'}
              className="min-h-[160px] font-mono text-xs"
            />
            <Button type="button" variant="outline" loading={proxyBusy} onClick={() => void bulkAddProxies()}>Import</Button>
          </div>
        </div>

        <div className="border-t border-white/10">
          {data.proxies.length === 0 ? (
            <EmptyState title="Proxy pool kosong" description="Tambahkan proxy agar bisa di-assign otomatis ke user saat login." />
          ) : (
            <div className="divide-y divide-white/5">
              {data.proxies.map((proxy) => (
                <div key={proxy.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">
                      <span className="mr-2 rounded bg-white/10 px-1.5 py-0.5 text-[11px] uppercase text-slate-300">{proxy.type}</span>
                      {proxy.host}:{proxy.port}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {proxy.username ? `user: ${proxy.username}` : 'tanpa auth'}
                      {proxy.hasPassword ? ' · password set' : ''}
                      {proxy.note ? ` · ${proxy.note}` : ''}
                    </p>
                    <p className="truncate text-xs text-slate-600">
                      {proxy.assignedUserEmail ? `Assigned: ${proxy.assignedUserName || ''} (${proxy.assignedUserEmail})` : 'Belum di-assign'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs ${proxy.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-500/15 text-slate-300'}`}>
                      {proxy.enabled ? 'Aktif' : 'Nonaktif'}
                    </span>
                    <Button variant="outline" size="sm" loading={proxyBusy} onClick={() => void deleteProxy(proxy.id)} icon={<Trash2 className="h-3.5 w-3.5" />}>
                      Hapus
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Card className="smooth-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-white">Semua bot</h2>
            <p className="mt-1 text-xs text-slate-500">Kelola bot milik pengguna dari panel admin.</p>
          </div>
          <Link href="/admin/console">
            <Button variant="outline" size="sm" icon={<TerminalSquare className="h-3.5 w-3.5" />}>
              Konsol Semua Bot
            </Button>
          </Link>
        </div>
        {data.bots.length === 0 ? (
          <EmptyState title="Belum ada bot" description="Bot yang dibuat pengguna akan tampil di sini." />
        ) : (
          <div className="divide-y divide-white/5">
            {data.bots.map((bot) => (
              <div key={bot.id} className="flex flex-col gap-3 px-5 py-4 transition-colors duration-200 hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-medium text-white">{bot.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {bot.owner?.email || '—'} · {bot.host}:{bot.port} · {bot.edition} · {bot.username}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={bot.status} />
                  {bot.status === 'ONLINE' ? (
                    <Button variant="outline" size="sm" disabled={busyId === bot.id} onClick={() => void controlBot(bot.id, 'stop')}>
                      Stop
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled={busyId === bot.id} onClick={() => void controlBot(bot.id, 'start')}>
                      Start
                    </Button>
                  )}
                  <Button variant="outline" size="sm" disabled={busyId === bot.id} onClick={() => void controlBot(bot.id, 'restart')}>
                    Restart
                  </Button>
                  <Link href={`/admin/bots/${bot.id}/console`}>
                    <Button variant="outline" size="sm" icon={<TerminalSquare className="h-3.5 w-3.5" />}>
                      Konsol
                    </Button>
                  </Link>
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><Activity className="h-3.5 w-3.5" /> #{bot.pid || '—'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Atur user — ${editingUser?.name || ''}`}
      >
        <form onSubmit={(event) => void savePlan(event)} className="space-y-5">
          {error ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">
              {error}
            </div>
          ) : null}
          <Field label="Paket">
            <Select
              value={editPlan}
              onChange={(event) => {
                const planId = event.target.value;
                setEditPlan(planId);
                const plan = data.plans.find((item) => item.id === planId);
                if (plan) setEditLimit(String(plan.botLimit));
              }}
            >
              {data.plans.map((plan) => (
                <option key={plan.id} value={plan.id}>{plan.name} — {plan.botLimit} bot</option>
              ))}
              {editingUser && !data.plans.some((plan) => plan.id === editingUser.plan) ? (
                <option value={editingUser.plan}>{planLabel(editingUser.plan)} (lama)</option>
              ) : null}
            </Select>
          </Field>
          <Field label="Batas bot" hint="Isi 1-100. Nilai ini mengganti kuota default paket.">
            <Input
              type="number"
              min={1}
              max={100}
              required
              value={editLimit}
              onChange={(event) => setEditLimit(event.target.value)}
            />
          </Field>
          <Field
            label="Whitelist IP"
            hint="Kosongkan untuk mengizinkan semua IP. Satu IP atau CIDR per baris."
          >
            <Textarea
              value={editAllowedIps}
              onChange={(event) => setEditAllowedIps(event.target.value)}
              placeholder={'203.0.113.10\n10.0.0.0/24'}
              className="min-h-[110px] font-mono text-xs"
            />
            <div className="mt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void fillMyIp()}>
                Gunakan IP saya
              </Button>
            </div>
          </Field>

          <div className="space-y-4 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-200">Proxy bot</p>
                <p className="text-xs text-slate-500">Bot user ini akan konek ke server Minecraft lewat proxy.</p>
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={editProxyEnabled}
                  onChange={(event) => setEditProxyEnabled(event.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-ink-950/70"
                />
                Aktifkan
              </label>
            </div>

            <Field label="Pilih dari Proxy Pool" hint="Pilih proxy pool untuk di-assign ke user ini, atau kosongkan untuk atur manual.">
              <Select
                value={editProxyPoolId}
                onChange={(event) => {
                  const id = event.target.value;
                  setEditProxyPoolId(id);
                  const selected = data?.proxies.find((p) => p.id === id);
                  if (selected) {
                    setEditProxyEnabled(true);
                    setEditProxyType(selected.type);
                    setEditProxyHost(selected.host);
                    setEditProxyPort(String(selected.port));
                    setEditProxyUsername(selected.username || '');
                    setEditProxyPassword('');
                    setEditClearProxyPassword(false);
                  }
                }}
              >
                <option value="">— Manual / tidak dari pool —</option>
                {(data?.proxies || []).map((p) => (
                  <option key={p.id} value={p.id} disabled={Boolean(p.assignedUserId && p.assignedUserId !== editingUser?.id)}>
                    {p.type.toUpperCase()} {p.host}:{p.port}{p.note ? ` (${p.note})` : ''}{p.assignedUserEmail && p.assignedUserId !== editingUser?.id ? ` — dipakai ${p.assignedUserEmail}` : ''}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Tipe proxy">
                <Select value={editProxyType} onChange={(event) => setEditProxyType(event.target.value as 'socks4' | 'socks5')} disabled={!editProxyEnabled}>
                  <option value="socks5">SOCKS5</option>
                  <option value="socks4">SOCKS4</option>
                </Select>
              </Field>
              <Field label="Port proxy">
                <Input type="number" min={1} max={65535} value={editProxyPort} onChange={(event) => setEditProxyPort(event.target.value)} placeholder="1080" disabled={!editProxyEnabled} />
              </Field>
            </div>

            <Field label="Host proxy">
              <Input value={editProxyHost} onChange={(event) => setEditProxyHost(event.target.value)} placeholder="proxy.example.com" disabled={!editProxyEnabled} />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Username proxy (opsional)">
                <Input value={editProxyUsername} onChange={(event) => setEditProxyUsername(event.target.value)} placeholder="username" disabled={!editProxyEnabled} />
              </Field>
              <Field label="Password proxy (opsional)" hint={editingUser?.proxyPasswordSet ? 'Password sudah disetel. Isi untuk mengganti.' : undefined}>
                <Input
                  type="password"
                  value={editProxyPassword}
                  onChange={(event) => {
                    setEditProxyPassword(event.target.value);
                    if (event.target.value) setEditClearProxyPassword(false);
                  }}
                  placeholder={editingUser?.proxyPasswordSet ? '••••••••' : 'password'}
                  disabled={!editProxyEnabled || editClearProxyPassword}
                />
              </Field>
            </div>

            {editingUser?.proxyPasswordSet ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-400">
                <input
                  type="checkbox"
                  checked={editClearProxyPassword}
                  onChange={(event) => {
                    setEditClearProxyPassword(event.target.checked);
                    if (event.target.checked) setEditProxyPassword('');
                  }}
                  disabled={!editProxyEnabled}
                />
                Hapus password proxy yang tersimpan
              </label>
            ) : null}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>Batal</Button>
            <Button type="submit" loading={busyId === editingUser?.id}>Simpan</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(success)} onClose={() => setSuccess('')} title="Pengaturan diperbarui">
        <div className="space-y-5">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 animate-fade-in">
            {success}
          </div>
          <div className="flex justify-end">
            <Button type="button" onClick={() => setSuccess('')}>Tutup</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
