'use client';

import { useEffect, useRef } from 'react';
import { wsUrl } from '@/lib/api';
import type { BotLog, BotStatus, ControlResult } from '@/lib/types';

export interface BotStatusEvent {
  botId: string;
  status: BotStatus;
  detail?: Record<string, unknown>;
}

export interface BotLogEvent {
  botId: string;
  log: BotLog;
}

export interface BotCommandEvent {
  botId: string;
  line: string;
  result: ControlResult;
}

type Handler = {
  onStatus?: (event: BotStatusEvent) => void;
  onLog?: (event: BotLogEvent) => void;
  onCommand?: (event: BotCommandEvent) => void;
  onConnection?: (connected: boolean) => void;
};

/** Menyambungkan ke gateway WebSocket backend dan meneruskan event bot. */
export function useBotEvents({ onStatus, onLog, onCommand, onConnection }: Handler): void {
  const handlers = useRef({ onStatus, onLog, onCommand, onConnection });
  handlers.current = { onStatus, onLog, onCommand, onConnection };

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      try {
        socket = new WebSocket(wsUrl('/ws'));
      } catch {
        handlers.current.onConnection?.(false);
        return;
      }

      socket.onopen = () => handlers.current.onConnection?.(true);
      socket.onclose = () => {
        handlers.current.onConnection?.(false);
        if (!disposed) reconnectTimer = setTimeout(connect, 2000);
      };
      socket.onerror = () => socket?.close();
      socket.onmessage = (message) => {
        try {
          const data = JSON.parse(String(message.data)) as {
            event?: string;
            payload?: unknown;
          };
          if (data.event === 'connected') {
            handlers.current.onConnection?.(true);
            return;
          }
          if (data.event === 'bot:status' && data.payload) {
            handlers.current.onStatus?.(data.payload as BotStatusEvent);
          }
          if (data.event === 'bot:log' && data.payload) {
            handlers.current.onLog?.(data.payload as BotLogEvent);
          }
          if (data.event === 'bot:command' && data.payload) {
            handlers.current.onCommand?.(data.payload as BotCommandEvent);
          }
        } catch {
          // abaikan pesan WebSocket yang tidak valid
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);
}
