import { env } from '../../config/env';
import { store } from '../../db/store';
import type { BotRecord, WorkerRecord } from '../../types';

export interface SchedulerDecision {
  worker: WorkerRecord;
}

export class BotScheduler {
  async selectWorker(bot: BotRecord): Promise<SchedulerDecision | null> {
    await store.markStaleWorkersOffline(env.workerHeartbeatTimeoutMs);
    const workers = await this.availableWorkers(bot.userId);
    if (!workers.length) return null;

    const scored = workers
      .map((worker) => {
        const capacityLeft = Math.max(0, worker.maxBots - worker.activeBots);
        const loadScore = worker.cpuUsage * 0.6 + worker.memoryUsage * 0.4 + worker.activeBots * 5;
        return { worker, capacityLeft, loadScore };
      })
      .filter((item) => item.capacityLeft > 0)
      .sort((a, b) => a.loadScore - b.loadScore || b.capacityLeft - a.capacityLeft);

    const selected = scored[0]?.worker;
    if (!selected) return null;
    return { worker: selected };
  }

  async availableWorkers(userId?: string): Promise<WorkerRecord[]> {
    const workers = await store.listWorkers();
    return workers.filter((worker) => {
      if (worker.status !== 'ONLINE' && worker.status !== 'BUSY') return false;
      if (worker.userId && userId && worker.userId !== userId) return false;
      if (worker.userId && !userId) return false;
      return true;
    });
  }

  async refreshWorkerLoad(workerId: string): Promise<void> {
    const worker = await store.getWorker(workerId);
    if (!worker) return;
    const activeBots = await store.countActiveBotsByWorker(workerId);
    const status =
      worker.status === 'DRAINING' || worker.status === 'OFFLINE' || worker.status === 'ERROR'
        ? worker.status
        : activeBots >= worker.maxBots
          ? 'BUSY'
          : 'ONLINE';
    await store.updateWorker(workerId, { active_bots: activeBots, status });
  }

  async releaseWorker(workerId: string | null | undefined): Promise<void> {
    if (!workerId) return;
    await this.refreshWorkerLoad(workerId);
  }
}

export const scheduler = new BotScheduler();