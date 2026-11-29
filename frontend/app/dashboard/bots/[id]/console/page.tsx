'use client';

import { useParams } from 'next/navigation';
import { BotConsoleView } from '@/components/BotConsoleView';

export default function BotConsolePage() {
  const params = useParams();
  const id = String(params.id || '');
  return <BotConsoleView botId={id} mode="user" backHref="/dashboard/bots" />;
}
