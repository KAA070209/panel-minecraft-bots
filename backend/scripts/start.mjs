import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');

// Pastikan schema dan akun ADMIN tersedia sebelum API menerima request.
// Aman dijalankan berulang pada setiap start.
await import('./setup-db.mjs');

if (process.env.BOOTSTRAP_ADMIN !== 'false') {
  const { bootstrapAdmin } = await import('./bootstrap-admin.mjs');
  const admin = await bootstrapAdmin();
  const label =
    admin.status === 'created'
      ? 'Admin dibuat'
      : admin.status === 'promoted'
        ? 'Akun existing dipromosikan menjadi ADMIN'
        : 'Admin sudah ada';
  console.log(`[bootstrap] ${label}: ${admin.email}`);
} else {
  console.log('[bootstrap] BOOTSTRAP_ADMIN=false, skip admin');
}

await import(pathToFileURL(path.join(backendDir, 'dist', 'server.js')).href);
