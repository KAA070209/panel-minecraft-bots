import { apiFetch } from './api';

export type BotAction = 'start' | 'stop' | 'restart';

export async function controlBot(id: string, action: BotAction): Promise<void> {
  await apiFetch(`/api/bots/${id}/${action}`, { method: 'POST' });
}
