'use client';

import { useEffect, useRef, useState } from 'react';
import { wsUrl } from '@/lib/api';

export function AnnouncementListener() {
  const [announcement, setAnnouncement] = useState<{ title: string; message: string } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      try {
        socket = new WebSocket(wsUrl('/ws'));
      } catch {
        return;
      }
      socket.onmessage = (message) => {
        try {
          const data = JSON.parse(String(message.data)) as { event?: string; payload?: { title?: string; message?: string } };
          if (data.event === 'announcement' && data.payload) {
            const p = data.payload;
            setAnnouncement({ title: p.title || 'Pengumuman', message: p.message || '' });
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setAnnouncement(null), 15000);
          }
        } catch {
          // ignore
        }
      };
      socket.onclose = () => {
        if (!disposed) reconnectTimer = setTimeout(connect, 3000);
      };
      socket.onerror = () => socket?.close();
    };
    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (timerRef.current) clearTimeout(timerRef.current);
      socket?.close();
    };
  }, []);

  if (!announcement) return null;
  return (
    <div className="fixed inset-x-4 top-20 z-50 mx-auto max-w-md rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 shadow-lg backdrop-blur sm:inset-x-auto sm:right-4">
      <p className="break-words text-sm font-semibold text-amber-200">{announcement.title}</p>
      <p className="mt-1 break-words text-sm text-amber-100/90 whitespace-pre-wrap">{announcement.message}</p>
      <button
        type="button"
        onClick={() => setAnnouncement(null)}
        className="mt-2 rounded-md p-1 text-xs text-amber-300 hover:text-amber-100"
      >
        Tutup
      </button>
    </div>
  );
}
