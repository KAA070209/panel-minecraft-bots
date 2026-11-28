'use client';

import { useEffect, useState } from 'react';
import { useNow } from '@/lib/useNow';
import { formatDuration } from '@/lib/utils';

export function LiveClock({ className = '' }: { className?: string }) {
  const [mounted, setMounted] = useState(false);
  const now = useNow(1000, mounted);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <span className={className}>--:--:--</span>;
  }

  const text = new Date(now).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  return <span className={className}>{text}</span>;
}

export function LiveDateTime({ value, className = '' }: { value: string; className?: string }) {
  const [mounted, setMounted] = useState(false);
  useNow(30000, mounted); // refresh relative feel / keep fresh formatting context

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return <span className={className}>{value ? '...' : '-'}</span>;

  try {
    const text = new Date(value).toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
    return <span className={className}>{text}</span>;
  } catch {
    return <span className={className}>{value}</span>;
  }
}

interface LiveDurationProps {
  /** Base duration in ms captured at baseAt. */
  ms: number;
  /** When true, ticks forward from baseAt. */
  running?: boolean;
  /** Timestamp (Date.now()) when ms was captured. Defaults to mount time behavior via static. */
  baseAt?: number;
  className?: string;
}

export function LiveDuration({ ms, running = false, baseAt, className = '' }: LiveDurationProps) {
  const now = useNow(1000, running);
  const base = typeof baseAt === 'number' ? baseAt : now;
  const extra = running ? Math.max(0, now - base) : 0;
  return <span className={className}>{formatDuration(ms + extra)}</span>;
}
