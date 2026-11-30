import { env } from '../config/env';
import { store } from '../db/store';

/**
 * Membersihkan log bot lama secara berkala agar database tidak terus bertambah.
 * Interval dan usia maksimal log dikonfigurasi lewat environment.
 */
export class BotLogCleanup {
  private timer: NodeJS.Timeout | null = null;

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.run().catch((error) => console.error('[log-cleanup] gagal membersihkan log bot:', error));
    }, env.logCleanupIntervalMs);
    this.timer.unref?.();
    console.log(
      `[log-cleanup] aktif: hapus log bot lebih tua dari ${env.botLogRetentionMs}ms setiap ${env.logCleanupIntervalMs}ms`
    );
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  /** Menghapus log yang lebih tua dari retention dan mengembalikan jumlah baris yang dihapus. */
  async run(): Promise<number> {
    const cutoff = new Date(Date.now() - env.botLogRetentionMs).toISOString();
    const deleted = await store.deleteBotLogsUpTo(cutoff);
    if (deleted > 0) console.log(`[log-cleanup] ${deleted} log bot dihapus (cutoff ${cutoff})`);
    return deleted;
  }
}

export const botLogCleanup = new BotLogCleanup();
