import type { Server } from 'node:http';
import { isSessionValid, parseCookies, verifyToken } from '../lib/auth';
import { env } from '../config/env';
import { store } from '../db/store';
import { getClientIp, isIpAllowed } from '../lib/ip';
import { requestLoginApproval } from '../lib/loginApproval';
import { WebSocket, WebSocketServer } from 'ws';

class RealtimeGateway {
  private wss = new WebSocketServer({ noServer: true });
  private clients = new Map<WebSocket, string>();

  attach(server: Server): void {
    server.on('upgrade', (request, socket, head) => {
      let pathname = '';
      try {
        pathname = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`).pathname;
      } catch {
        socket.destroy();
        return;
      }
      if (pathname !== '/ws') {
        socket.destroy();
        return;
      }

      const cookies = parseCookies(request.headers.cookie);
      const queryToken = new URL(request.url || '/', 'http://localhost').searchParams.get('token');
      const token = cookies[env.cookieName] || queryToken || '';
      const payload = token ? verifyToken(token) : null;
      if (!payload?.sub) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      void store.findUserById(payload.sub).then((user) => {
        if (!user || !user.active || !isSessionValid(payload, user.sessionVersion)) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        const clientIp = getClientIp(request);
        if (!isIpAllowed(user.allowedIps, clientIp)) {
          void requestLoginApproval(user, clientIp, request.headers['user-agent'] || null, 'SESSION').catch(
            (error: unknown) => console.error('[ws] gagal membuat permintaan persetujuan IP:', error)
          );
        }
        this.wss.handleUpgrade(request, socket, head, (ws) => {
          this.clients.set(ws, user.id);
          ws.on('close', () => this.clients.delete(ws));
          ws.on('error', () => this.clients.delete(ws));
          ws.send(JSON.stringify({ event: 'connected', payload: { at: Date.now() } }));
        });
      });
    });

    const heartbeat = setInterval(() => {
      for (const ws of this.clients.keys()) {
        if (ws.readyState === WebSocket.OPEN) ws.ping();
      }
    }, 30000);
    heartbeat.unref?.();
  }

  broadcast(userId: string, event: string, payload: unknown): void {
    const message = JSON.stringify({ event, payload });
    for (const [ws, owner] of this.clients) {
      if (owner === userId && ws.readyState === WebSocket.OPEN) ws.send(message);
    }
  }

  broadcastAll(event: string, payload: unknown): void {
    const message = JSON.stringify({ event, payload });
    for (const [ws] of this.clients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(message);
    }
  }

  /** Putuskan WebSocket milik user yang sesinya baru saja dicabut. */
  closeUser(userId: string): void {
    for (const [ws, owner] of this.clients) {
      if (owner === userId) ws.close(1000, 'SESSION_ENDED');
    }
  }

  close(): void {
    for (const ws of this.clients.keys()) ws.close();
    this.clients.clear();
    this.wss.close();
  }
}

export const realtime = new RealtimeGateway();
export type RealtimeEmitter = (userId: string, event: string, payload: unknown) => void;
