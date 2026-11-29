'use client';

import { useParams } from 'next/navigation';
import { BotConsoleView } from '@/components/BotConsoleView';

export default function AdminBotConsolePage() {
  const params = useParams();
  const id = String(params.id || '');
  return <BotConsoleView botId={id} mode="admin" backHref="/admin" />;
}
