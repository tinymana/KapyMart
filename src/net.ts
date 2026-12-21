// WebSocket client for race rooms: joins, reconnects with a private token, keeps a clock
// offset to the server so every racer's countdown hits GO together, and re-sends a finish
// time until the server has it.

import type { CharacterId } from '../shared/catalog';
import type { Level } from '../shared/customer';
import { PROTOCOL_VERSION, type ClientMsg, type Finish, type RoomView, type ServerErrorCode, type ServerMsg } from '../shared/protocol';

export type NetStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

const TOKEN_KEY = 'capymart.roomToken';

export interface NetHandlers {
  room(room: RoomView): void;
  error(code: ServerErrorCode, message: string): void;
  closed(message: string): void;
  status(s: NetStatus): void;
}

export class RaceClient {
  status: NetStatus = 'connecting';
  room: RoomView | null = null;
  /** Server clock minus local clock (ms). */
  offset = 0;
  private ws: WebSocket | null = null;
  private wanted = true;
  private retries = 0;
  private retryTimer: number | undefined;
  private pingTimer: number | undefined;
  private pendingFinish: { round: number; finish: Finish } | null = null;
  private firstOpen: ((ok: boolean) => void) | null = null;

  constructor(
    private url: string,
    private h: NetHandlers,
  ) {}

  /** Resolves true once connected, false if the server can't be reached. */
  connect(): Promise<boolean> {
    return new Promise((resolve) => {
      this.firstOpen = resolve;
      this.open();
      window.setTimeout(() => {
        if (this.firstOpen) {
          this.firstOpen = null;
          resolve(false);
        }
      }, 25_000);
    });
  }

  static savedToken(): string | null {
    try {
      return sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  private setToken(token: string | null) {
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  }

  private open() {
    window.clearTimeout(this.retryTimer);
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      return this.scheduleRetry();
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retries = 0;
      this.setStatus('open');
      const token = RaceClient.savedToken();
      if (token && this.room) this.send({ t: 'resume', v: PROTOCOL_VERSION, token });
      if (this.firstOpen) {
        this.firstOpen(true);
        this.firstOpen = null;
      }
      window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => this.send({ t: 'ping' }), 20_000);
    };
    ws.onmessage = (e) => {
      let msg: ServerMsg;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      this.receive(msg);
    };
    ws.onclose = () => {
      window.clearInterval(this.pingTimer);
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.wanted) this.scheduleRetry();
      else this.setStatus('closed');
    };
    ws.onerror = () => {
      /* onclose follows */
    };
  }

  private scheduleRetry() {
    this.setStatus(this.room ? 'reconnecting' : 'connecting');
    const wait = Math.min(8000, 800 * 2 ** this.retries++);
    this.retryTimer = window.setTimeout(() => this.open(), wait);
  }

  private setStatus(s: NetStatus) {
    if (this.status === s) return;
    this.status = s;
    this.h.status(s);
  }

  private receive(msg: ServerMsg) {
    switch (msg.t) {
      case 'welcome':
        this.setToken(msg.token);
        return;
      case 'room': {
        // Clock offset: assume the message took a moment to arrive; good enough for a countdown.
        this.offset = msg.room.now - Date.now();
        this.room = msg.room;
        const me = msg.room.players.find((p) => p.seat === msg.room.you);
        if (this.pendingFinish) {
          const stale = msg.room.round !== this.pendingFinish.round || msg.room.phase !== 'racing';
          if (me?.finish || stale) this.pendingFinish = null;
          else this.send({ t: 'finish', ...this.pendingFinish });
        }
        this.h.room(msg.room);
        return;
      }
      case 'error':
        if (msg.code === 'room-closed' || msg.code === 'session-replaced') {
          this.setToken(null);
          this.wanted = false;
          this.ws?.close();
          this.h.closed(msg.message);
          return;
        }
        this.h.error(msg.code, msg.message);
        return;
      case 'closed':
        this.setToken(null);
        this.wanted = false;
        this.ws?.close();
        this.h.closed(msg.message);
        return;
      case 'pong':
        return;
    }
  }

  send(msg: ClientMsg): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  create(avatar: CharacterId, level: Level) {
    this.send({ t: 'create', v: PROTOCOL_VERSION, avatar, level });
  }

  join(code: string, avatar: CharacterId, level: Level) {
    this.send({ t: 'join', v: PROTOCOL_VERSION, code, avatar, level });
  }

  finish(round: number, finish: Finish) {
    this.pendingFinish = { round, finish };
    this.send({ t: 'finish', round, finish });
  }

  /** Local time (ms since epoch) for a server timestamp. */
  toLocal(serverMs: number): number {
    return serverMs - this.offset;
  }

  leave() {
    this.wanted = false;
    this.send({ t: 'leave' });
    this.setToken(null);
    window.clearTimeout(this.retryTimer);
    window.clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    window.setTimeout(() => ws?.close(), 50);
    this.setStatus('closed');
  }
}
