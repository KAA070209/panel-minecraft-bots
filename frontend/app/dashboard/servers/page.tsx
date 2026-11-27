'use client';

import { useCallback, useEffect, useState } from 'react';
import { Globe2, Pencil, Plus, Server, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { MinecraftServer } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import { Button, Card, DashboardHeader, EmptyState, Field, Input, Modal, PageLoader, Select } from '@/components/ui';

const VERSIONS = ['1.21.4', '1.21.1', '1.21', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.16.5', '1.12.2'];

const emptyForm = { name: '', host: '', port: '25565', minecraftVersion: '1.21.1' };

export default function ServersPage() {
  const [servers, setServers] = useState<MinecraftServer[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<MinecraftServer | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MinecraftServer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ servers: MinecraftServer[] }>('/api/servers');
      setServers(data.servers);
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat server.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setFormOpen(true);
  };

  const openEdit = (server: MinecraftServer) => {
    setEditing(server);
    setForm({
      name: server.name,
      host: server.host,
      port: String(server.port),
      minecraftVersion: server.minecraftVersion
    });
    setError('');
    setFormOpen(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        name: form.name,
        host: form.host,
        port: Number(form.port),
        minecraftVersion: form.minecraftVersion
      };
      if (editing) {
        await apiFetch(`/api/servers/${editing.id}`, { method: 'PATCH', body });
      } else {
        await apiFetch('/api/servers', { method: 'POST', body });
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan server.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/servers/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus server.');
    } finally {
      setBusy(false);
    }
  };

  if (!loaded && !error) return <PageLoader label="Memuat server..." />;

  return (
    <div className="space-y-7">
      <DashboardHeader
        title="Server Tersimpan"
        subtitle="Simpan alamat server favorit agar pembuatan bot lebih cepat."
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Tambah server</Button>
        }
      />

      {error && !formOpen ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}

      {servers.length === 0 ? (
        <EmptyState
          title="Belum ada server tersimpan"
          description="Tambahkan server Minecraft pertama Anda untuk memudahkan pembuatan bot."
          action={<Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Tambah server</Button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {servers.map((server) => (
            <Card key={server.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/20">
                    <Server className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{server.name}</p>
                    <p className="truncate text-xs text-slate-500">{server.minecraftVersion}</p>
                  </div>
                </div>
                <Globe2 className="h-4 w-4 shrink-0 text-slate-600" />
              </div>
              <div className="mt-5 rounded-xl border border-white/5 bg-black/20 px-3 py-2.5">
                <p className="font-mono text-sm text-brand-300">{server.host}:{server.port}</p>
              </div>
              <p className="mt-3 text-[11px] text-slate-600">Diperbarui {formatDate(server.updatedAt)}</p>
              <div className="mt-4 flex gap-2 border-t border-white/5 pt-4">
                <Button variant="outline" size="sm" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openEdit(server)}>Edit</Button>
                <Button variant="danger" size="sm" className="ml-auto" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeleteTarget(server)}>Hapus</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit server' : 'Tambah server'}>
        <form onSubmit={(event) => void save(event)} className="space-y-4">
          {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div> : null}
          <Field label="Nama server">
            <Input required minLength={2} maxLength={50} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Survival Server" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Host">
              <Input required value={form.host} onChange={(event) => setForm({ ...form, host: event.target.value })} placeholder="mc.example.com" />
            </Field>
            <Field label="Port">
              <Input required type="number" min={1} max={65535} value={form.port} onChange={(event) => setForm({ ...form, port: event.target.value })} />
            </Field>
          </div>
          <Field label="Versi Minecraft">
            <Select value={form.minecraftVersion} onChange={(event) => setForm({ ...form, minecraftVersion: event.target.value })}>
              {VERSIONS.map((version) => <option key={version} value={version}>{version}</option>)}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button type="submit" loading={busy}>{editing ? 'Simpan' : 'Tambah'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Hapus server?">
        <p className="text-sm leading-relaxed text-slate-400">
          Server <span className="font-medium text-white">{deleteTarget?.name}</span> akan dihapus. Bot yang sudah dibuat tidak ikut terhapus.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>Batal</Button>
          <Button variant="danger" loading={busy} onClick={() => void remove()}>Ya, hapus</Button>
        </div>
      </Modal>
    </div>
  );
}
