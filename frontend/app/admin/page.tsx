'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Bot,
  CheckCircle2,
  Cpu,
  HardDrive,
  Server,
  ShieldCheck,
  UserCheck,
  Users
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { planLabel } from '@/lib/plans';
import type { Plan } from '@/lib/plans';
import type { AdminOverview, Bot as BotType, SystemLog, User, WorkerInfo } from '@/lib/types';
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
  StatusBadge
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
}

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editPlan, setEditPlan] = useState('free');
  const [editLimit, setEditLimit] = useState('2');
  const [logOffset, setLogOffset] = useState(0);
  const [workerOffset, setWorkerOffset] = useState(0);

  const load = useCallback(async () => {
    setError('');
    try {
      const [overview, users, bots, logs, workers, plans] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview'),
        apiFetch<{ users: User[] }>('/api/admin/users'),
        apiFetch<{ bots: BotType[] }>('/api/admin/bots'),
        apiFetch<{ logs: SystemLog[]; total: number }>(`/api/admin/logs?limit=${PAGE_SIZE}&offset=${logOffset}`),
        apiFetch<{ workers: WorkerInfo[]; total: number }>(`/api/admin/workers?limit=${PAGE_SIZE}&offset=${workerOffset}`),
        apiFetch<{ plans: Plan[] }>('/api/plans')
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
        plans: plans.plans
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
    patch: { active?: boolean; role?: 'USER' | 'ADMIN'; plan?: string; botLimit?: number }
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
  };

  const savePlan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingUser) return;
    const limit = Number(editLimit);
    if (!Number.isFinite(limit) || limit < 1 || limit > 100) {
      setError('Batas bot harus antara 1 dan 100.');
      return;
    }
    const knownPlan = data?.plans.some((plan) => plan.id === editPlan) ?? false;
    const target = editingUser;
    const ok = await updateUser(target, {
      ...(knownPlan ? { plan: editPlan } : {}),
      botLimit: limit
    });
    if (ok) {
      setEditingUser(null);
      setSuccess(`Paket ${target.name} berhasil diperbarui ke ${planLabel(editPlan)} (${limit} bot).`);
    }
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
          Atur paket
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 stagger-in">
        <StatCard label="Total pengguna" value={overview.totalUsers} icon={Users} tone="sky" hint={`${overview.activeUsers} aktif`} />
        <StatCard label="Total bot" value={overview.totalBots} icon={Bot} tone="violet" hint={`${overview.onlineBots} online`} />
        <StatCard label="Worker" value={overview.workers} icon={Server} tone="emerald" hint="Local process worker" />
        <StatCard label="Beban sistem" value={`${Math.round(overview.cpuUsage)}%`} icon={Cpu} tone="amber" hint={`RAM ${Math.round(overview.ramUsage)}%`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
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

        <div className="space-y-5">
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
          <h2 className="font-semibold text-white">Semua bot</h2>
          <p className="mt-1 text-xs text-slate-500">Kelola bot milik pengguna dari panel admin.</p>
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
                    {bot.owner?.email || '—'} · {bot.host}:{bot.port} · {bot.username}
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
        title={`Atur paket — ${editingUser?.name || ''}`}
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
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>Batal</Button>
            <Button type="submit" loading={busyId === editingUser?.id}>Simpan</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(success)} onClose={() => setSuccess('')} title="Paket diperbarui">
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
