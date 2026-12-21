// Race rooms. Transport-agnostic: the WebSocket layer feeds messages in through `handle` /
// `disconnect` and calls `tick` once a second.

import { isCharacterId, CHARACTERS, type CharacterId } from '../shared/catalog';
import { isLevel, type Level } from '../shared/customer';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  MAX_PLAYERS,
  PROTOCOL_VERSION,
  ROUND_CHOICES,
  isValidCode,
  normalizeCode,
  scoreOf,
  type ClientMsg,
  type CloseReason,
  type Finish,
  type RoomPhase,
  type RoomView,
  type RoundResult,
  type Seat,
  type ServerErrorCode,
  type ServerMsg,
} from '../shared/protocol';

export interface Conn {
  id: string;
  ip: string;
  send(msg: ServerMsg): void;
}

interface Player {
  seat: Seat;
  token: string;
  avatar: CharacterId;
  level: Level;
  host: boolean;
  conn: Conn | null;
  goneSince: number | null;
  progress: number;
  label: string;
  finish: Finish | null;
  dnf: boolean;
  wins: number;
}

interface Room {
  code: string;
  players: Player[];
  phase: RoomPhase;
  rounds: number;
  round: number;
  seed: number | null;
  goAt: number | null;
  history: RoundResult[];
  createdAt: number;
  lastActive: number;
}

export interface RoomOptions {
  now?: () => number;
  random?: () => number;
  randomToken?: () => string;
  /** Countdown before GO. */
  countdownMs?: number;
  /** A disconnected racer counts as "did not finish" after this long. */
  dnfMs?: number;
  /** Longest a round can run. */
  roundMaxMs?: number;
  /** The host's job passes on after they've been gone this long. */
  hostGraceMs?: number;
  /** Close a room after this long with no messages. */
  idleMs?: number;
  /** Drop a room this long after everyone disconnected. */
  emptyMs?: number;
  maxAgeMs?: number;
  joinFailLimit?: number;
  joinFailWindowMs?: number;
  log?: (msg: string) => void;
}

const LABEL_MAX = 40;

export class RoomManager {
  private rooms = new Map<string, Room>();
  private tokens = new Map<string, { code: string; seat: Seat }>();
  private byConn = new Map<string, { code: string; seat: Seat }>();
  private joinFails = new Map<string, { count: number; since: number }>();
  private now: () => number;
  private random: () => number;
  private randomToken: () => string;
  private o: Required<Omit<RoomOptions, 'now' | 'random' | 'randomToken' | 'log'>>;
  private log: (msg: string) => void;

  constructor(options: RoomOptions = {}) {
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
    this.randomToken =
      options.randomToken ??
      (() => {
        const bytes = new Uint8Array(16);
        globalThis.crypto.getRandomValues(bytes);
        return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
      });
    this.o = {
      countdownMs: options.countdownMs ?? 3800,
      dnfMs: options.dnfMs ?? 60_000,
      roundMaxMs: options.roundMaxMs ?? 8 * 60_000,
      hostGraceMs: options.hostGraceMs ?? 45_000,
      idleMs: options.idleMs ?? 30 * 60_000,
      emptyMs: options.emptyMs ?? 2 * 60_000,
      maxAgeMs: options.maxAgeMs ?? 4 * 60 * 60_000,
      joinFailLimit: options.joinFailLimit ?? 10,
      joinFailWindowMs: options.joinFailWindowMs ?? 60_000,
    };
    this.log = options.log ?? (() => {});
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  // ---------------------------------------------------------------------------

  handle(conn: Conn, msg: ClientMsg): void {
    if (!msg || typeof msg !== 'object' || typeof (msg as { t?: unknown }).t !== 'string') {
      return this.error(conn, 'bad-request', 'That message did not make sense.');
    }
    switch (msg.t) {
      case 'ping':
        return conn.send({ t: 'pong' });
      case 'create':
        return this.create(conn, msg.v, msg.avatar, msg.level);
      case 'join':
        return this.join(conn, msg.v, msg.code, msg.avatar, msg.level);
      case 'resume':
        return this.resume(conn, msg.v, msg.token);
      case 'profile':
        return this.profile(conn, msg.avatar, msg.level);
      case 'rounds':
        return this.setRounds(conn, msg.rounds);
      case 'start':
        return this.start(conn);
      case 'progress':
        return this.progress(conn, msg.round, msg.p, msg.label);
      case 'finish':
        return this.finish(conn, msg.round, msg.finish);
      case 'next':
        return this.next(conn);
      case 'again':
        return this.again(conn);
      case 'leave':
        return this.leave(conn);
      default:
        return this.error(conn, 'bad-request', 'Unknown message.');
    }
  }

  disconnect(conn: Conn): void {
    const at = this.byConn.get(conn.id);
    this.byConn.delete(conn.id);
    if (!at) return;
    const room = this.rooms.get(at.code);
    const p = room?.players.find((x) => x.seat === at.seat);
    if (!room || !p || p.conn?.id !== conn.id) return;
    p.conn = null;
    p.goneSince = this.now();
    this.broadcast(room);
  }

  /** Once a second: give up on missing racers, hand over the host job, close old rooms. */
  tick(): void {
    const now = this.now();
    for (const room of [...this.rooms.values()]) {
      const everyoneGone = room.players.every((p) => !p.conn);
      const goneFor = Math.min(...room.players.map((p) => (p.conn ? 0 : now - (p.goneSince ?? now))));
      if (everyoneGone && goneFor > this.o.emptyMs) {
        this.close(room, 'expired', 'The room closed.');
        continue;
      }
      if (now - room.lastActive > this.o.idleMs || now - room.createdAt > this.o.maxAgeMs) {
        this.close(room, 'expired', 'The room closed after a long break. Make a new one to race again!');
        continue;
      }
      let changed = false;
      const host = room.players.find((p) => p.host);
      if (host && !host.conn && now - (host.goneSince ?? now) > this.o.hostGraceMs) {
        const heir = room.players.find((p) => p.conn);
        if (heir) {
          host.host = false;
          heir.host = true;
          changed = true;
        }
      }
      if (room.phase === 'lobby') {
        // Someone who left the lobby for good gives their seat back.
        const before = room.players.length;
        room.players = room.players.filter((p) => p.host || p.conn || now - (p.goneSince ?? now) < this.o.emptyMs);
        for (const token of this.dropped(room)) this.tokens.delete(token);
        changed ||= room.players.length !== before;
      }
      if (room.phase === 'racing' && room.goAt !== null) {
        for (const p of room.players) {
          if (p.finish || p.dnf) continue;
          const lost = !p.conn && now - (p.goneSince ?? now) > this.o.dnfMs;
          if (lost || now - room.goAt > this.o.roundMaxMs) {
            p.dnf = true;
            changed = true;
          }
        }
        if (this.maybeEndRound(room)) changed = true;
      }
      if (changed) this.broadcast(room);
    }
  }

  shutdown(): void {
    for (const room of [...this.rooms.values()]) this.close(room, 'server-shutdown', 'The room service is restarting. Make a new room in a minute!');
  }

  // ---------------------------------------------------------------------------

  private dropped(room: Room): string[] {
    const live = new Set(room.players.map((p) => p.token));
    const out: string[] = [];
    for (const [token, at] of this.tokens) if (at.code === room.code && !live.has(token)) out.push(token);
    return out;
  }

  private failed(conn: Conn): boolean {
    const now = this.now();
    const f = this.joinFails.get(conn.ip);
    if (!f || now - f.since > this.o.joinFailWindowMs) {
      this.joinFails.set(conn.ip, { count: 1, since: now });
      return false;
    }
    f.count++;
    return f.count > this.o.joinFailLimit;
  }

  private blocked(conn: Conn): boolean {
    const f = this.joinFails.get(conn.ip);
    return !!f && this.now() - f.since <= this.o.joinFailWindowMs && f.count >= this.o.joinFailLimit;
  }

  private newCode(): string {
    for (let i = 0; i < 1000; i++) {
      let code = '';
      for (let j = 0; j < CODE_LENGTH; j++) code += CODE_ALPHABET[Math.floor(this.random() * CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('no free room codes');
  }

  private seatOf(conn: Conn): { room: Room; player: Player } | null {
    const at = this.byConn.get(conn.id);
    if (!at) return null;
    const room = this.rooms.get(at.code);
    const player = room?.players.find((p) => p.seat === at.seat);
    if (!room || !player || player.conn?.id !== conn.id) return null;
    room.lastActive = this.now();
    return { room, player };
  }

  private attach(conn: Conn, room: Room, player: Player) {
    // Leaving any other room this connection was in.
    const prev = this.byConn.get(conn.id);
    if (prev && (prev.code !== room.code || prev.seat !== player.seat)) this.leave(conn);
    if (player.conn && player.conn.id !== conn.id) {
      player.conn.send({ t: 'error', code: 'session-replaced', message: 'You joined this room from another tab.' });
      this.byConn.delete(player.conn.id);
    }
    player.conn = conn;
    player.goneSince = null;
    this.byConn.set(conn.id, { code: room.code, seat: player.seat });
    room.lastActive = this.now();
  }

  private freeAvatar(room: Room, want: CharacterId, except?: Player): CharacterId {
    const taken = new Set(room.players.filter((p) => p !== except).map((p) => p.avatar));
    if (!taken.has(want)) return want;
    return CHARACTERS.find((c) => !taken.has(c.id))?.id ?? want;
  }

  private create(conn: Conn, v: number, avatar: unknown, level: unknown) {
    if (v !== PROTOCOL_VERSION) return this.error(conn, 'version-mismatch', 'Please reload the page to get the newest Capy Mart.');
    if (!isCharacterId(avatar) || !isLevel(level)) return this.error(conn, 'bad-request', 'Pick a cashier first.');
    const now = this.now();
    const room: Room = {
      code: this.newCode(),
      players: [],
      phase: 'lobby',
      rounds: 3,
      round: 0,
      seed: null,
      goAt: null,
      history: [],
      createdAt: now,
      lastActive: now,
    };
    const player = this.newPlayer(0, avatar, level, true);
    room.players.push(player);
    this.rooms.set(room.code, room);
    this.tokens.set(player.token, { code: room.code, seat: 0 });
    this.attach(conn, room, player);
    this.log(`room ${room.code} created`);
    conn.send({ t: 'welcome', code: room.code, token: player.token, seat: 0 });
    this.broadcast(room);
  }

  private newPlayer(seat: Seat, avatar: CharacterId, level: Level, host: boolean): Player {
    return { seat, token: this.randomToken(), avatar, level, host, conn: null, goneSince: null, progress: 0, label: '', finish: null, dnf: false, wins: 0 };
  }

  private join(conn: Conn, v: number, rawCode: unknown, avatar: unknown, level: unknown) {
    if (v !== PROTOCOL_VERSION) return this.error(conn, 'version-mismatch', 'Please reload the page to get the newest Capy Mart.');
    if (this.blocked(conn)) return this.error(conn, 'rate-limited', 'Too many tries. Wait a minute and try again.');
    if (!isCharacterId(avatar) || !isLevel(level)) return this.error(conn, 'bad-request', 'Pick a cashier first.');
    const code = normalizeCode(String(rawCode ?? ''));
    const room = isValidCode(code) ? this.rooms.get(code) : undefined;
    if (!room) {
      this.failed(conn);
      return this.error(conn, 'room-not-found', `There's no room ${code || 'with that code'}. Check the letters and try again.`);
    }
    if (room.phase !== 'lobby') return this.error(conn, 'wrong-phase', 'That race has already started. Ask the host to finish it first.');
    if (room.players.length >= MAX_PLAYERS) return this.error(conn, 'room-full', 'That room already has 4 cashiers.');
    const seat = Math.max(...room.players.map((p) => p.seat)) + 1;
    const player = this.newPlayer(seat, this.freeAvatar(room, avatar), level, false);
    room.players.push(player);
    this.tokens.set(player.token, { code: room.code, seat });
    this.attach(conn, room, player);
    conn.send({ t: 'welcome', code: room.code, token: player.token, seat });
    this.broadcast(room);
  }

  private resume(conn: Conn, v: number, token: unknown) {
    if (v !== PROTOCOL_VERSION) return this.error(conn, 'version-mismatch', 'Please reload the page to get the newest Capy Mart.');
    const at = typeof token === 'string' ? this.tokens.get(token) : undefined;
    const room = at ? this.rooms.get(at.code) : undefined;
    const player = room?.players.find((p) => p.seat === at?.seat && p.token === token);
    if (!at || !room || !player) {
      this.failed(conn);
      return this.error(conn, 'room-closed', 'That room has closed.');
    }
    this.attach(conn, room, player);
    conn.send({ t: 'welcome', code: room.code, token: player.token, seat: player.seat });
    this.broadcast(room);
  }

  private profile(conn: Conn, avatar: unknown, level: unknown) {
    const s = this.seatOf(conn);
    if (!s) return this.error(conn, 'room-closed', 'You are not in a room.');
    if (s.room.phase !== 'lobby' && s.room.phase !== 'match-over') return this.error(conn, 'wrong-phase', 'You can change that between races.');
    if (!isCharacterId(avatar) || !isLevel(level)) return this.error(conn, 'bad-request', 'That is not a cashier.');
    s.player.avatar = this.freeAvatar(s.room, avatar, s.player);
    s.player.level = level;
    this.broadcast(s.room);
  }

  private setRounds(conn: Conn, rounds: unknown) {
    const s = this.seatOf(conn);
    if (!s) return this.error(conn, 'room-closed', 'You are not in a room.');
    if (!s.player.host) return this.error(conn, 'not-host', 'Only the host picks the number of rounds.');
    if (s.room.phase !== 'lobby') return this.error(conn, 'wrong-phase', 'You can change that in the lobby.');
    if (!ROUND_CHOICES.includes(rounds as 1 | 3 | 5)) return this.error(conn, 'bad-request', 'Pick 1, 3 or 5 rounds.');
    s.room.rounds = rounds as number;
    this.broadcast(s.room);
  }

  private start(conn: Conn) {
    const s = this.seatOf(conn);
    if (!s) return this.error(conn, 'room-closed', 'You are not in a room.');
    if (!s.player.host) return this.error(conn, 'not-host', 'The host starts the race.');
    if (s.room.phase !== 'lobby' && s.room.phase !== 'match-over') return this.error(conn, 'wrong-phase', 'The race is already going.');
    if (s.room.players.filter((p) => p.conn).length < 2) return this.error(conn, 'need-two-players', 'Wait for someone to join first.');
    s.room.history = [];
    s.room.round = 1;
    for (const p of s.room.players) p.wins = 0;
    this.beginRound(s.room);
  }

  private beginRound(room: Room) {
    room.phase = 'racing';
    room.seed = Math.floor(this.random() * 2 ** 31);
    room.goAt = this.now() + this.o.countdownMs;
    for (const p of room.players) {
      p.progress = 0;
      p.label = '';
      p.finish = null;
      p.dnf = false;
    }
    this.broadcast(room);
  }

  private progress(conn: Conn, round: unknown, p: unknown, label: unknown) {
    const s = this.seatOf(conn);
    if (!s || s.room.phase !== 'racing' || round !== s.room.round || s.player.finish) return;
    if (typeof p !== 'number' || !Number.isFinite(p)) return;
    s.player.progress = Math.max(0, Math.min(0.99, p));
    s.player.label = typeof label === 'string' ? label.replace(/[^\w ./!'-]/g, '').slice(0, LABEL_MAX) : '';
    this.broadcast(s.room);
  }

  private finish(conn: Conn, round: unknown, f: unknown) {
    const s = this.seatOf(conn);
    if (!s) return this.error(conn, 'room-closed', 'You are not in a room.');
    const { room, player } = s;
    // A finish for an old round (sent again after a reconnect) is simply ignored.
    if (room.phase !== 'racing' || round !== room.round || player.finish) return this.broadcast(room);
    const finish = f as Finish;
    const ok =
      finish &&
      Number.isFinite(finish.timeMs) &&
      finish.timeMs >= 1000 &&
      finish.timeMs <= this.o.roundMaxMs + 60_000 &&
      Number.isInteger(finish.penalty) &&
      finish.penalty >= 0 &&
      finish.penalty <= 600 &&
      Number.isInteger(finish.mistakes) &&
      finish.mistakes >= 0 &&
      finish.mistakes <= 300;
    if (!ok) return this.error(conn, 'bad-request', 'That finish time did not look right.');
    player.finish = { timeMs: Math.round(finish.timeMs), penalty: finish.penalty, mistakes: finish.mistakes };
    player.dnf = false;
    player.progress = 1;
    player.label = 'Done!';
    this.maybeEndRound(room);
    this.broadcast(room);
  }

  /** Ends the round once every racer has finished or dropped out. */
  private maybeEndRound(room: Room): boolean {
    if (room.phase !== 'racing') return false;
    if (!room.players.every((p) => p.finish || p.dnf)) return false;
    const results = room.players.map((p) => ({ seat: p.seat, avatar: p.avatar, total: p.finish ? scoreOf(p.finish) : null, finish: p.finish }));
    const finished = results.filter((r) => r.total !== null) as { seat: Seat; total: number }[];
    const best = finished.length ? Math.min(...finished.map((r) => r.total)) : null;
    const winners = best === null ? [] : finished.filter((r) => r.total === best);
    const winner = winners.length === 1 ? winners[0].seat : null; // exact ties: nobody gets the point
    if (winner !== null) {
      const w = room.players.find((p) => p.seat === winner);
      if (w) w.wins++;
    }
    room.history.push({ round: room.round, results, winner });
    const needed = Math.floor(room.rounds / 2) + 1;
    const decided = room.players.some((p) => p.wins >= needed);
    room.phase = room.round >= room.rounds || decided ? 'match-over' : 'round-over';
    room.goAt = null;
    return true;
  }

  private next(conn: Conn) {
    const s = this.seatOf(conn);
    if (!s) return this.error(conn, 'room-closed', 'You are not in a room.');
    if (!s.player.host) return this.error(conn, 'not-host', 'The host calls the next customer.');
    if (s.room.phase !== 'round-over') return this.error(conn, 'wrong-phase', 'Not yet!');
    s.room.round++;
    this.beginRound(s.room);
  }

  private again(conn: Conn) {
    const s = this.seatOf(conn);
    if (!s) return this.error(conn, 'room-closed', 'You are not in a room.');
    if (!s.player.host) return this.error(conn, 'not-host', 'The host sets up the next race.');
    if (s.room.phase !== 'match-over') return this.error(conn, 'wrong-phase', 'Finish this race first.');
    const room = s.room;
    room.phase = 'lobby';
    room.round = 0;
    room.seed = null;
    room.history = [];
    for (const p of room.players) {
      p.wins = 0;
      p.progress = 0;
      p.label = '';
      p.finish = null;
      p.dnf = false;
    }
    // Players who left during the race give their seats back now.
    room.players = room.players.filter((p) => p.conn || p.host);
    this.broadcast(room);
  }

  private leave(conn: Conn) {
    const at = this.byConn.get(conn.id);
    this.byConn.delete(conn.id);
    if (!at) return;
    const room = this.rooms.get(at.code);
    const player = room?.players.find((p) => p.seat === at.seat);
    if (!room || !player || player.conn?.id !== conn.id) return;
    this.tokens.delete(player.token);
    room.players = room.players.filter((p) => p !== player);
    if (room.players.length === 0) {
      this.rooms.delete(room.code);
      return;
    }
    if (player.host) {
      const heir = room.players.find((p) => p.conn) ?? room.players[0];
      if (!heir) return this.close(room, 'host-left', 'The host closed the room.');
      heir.host = true;
    }
    if (room.phase === 'racing') this.maybeEndRound(room);
    if (room.players.length === 1 && room.phase !== 'lobby') {
      // Nobody left to race against: back to the lobby to wait for someone new.
      room.phase = 'lobby';
      room.round = 0;
      room.history = [];
      room.players[0].wins = 0;
      room.players[0].finish = null;
    }
    this.broadcast(room);
  }

  private close(room: Room, reason: CloseReason, message: string) {
    for (const p of room.players) {
      if (p.conn) {
        p.conn.send({ t: 'closed', reason, message });
        this.byConn.delete(p.conn.id);
      }
      this.tokens.delete(p.token);
    }
    this.rooms.delete(room.code);
    this.log(`room ${room.code} closed (${reason})`);
  }

  private view(room: Room, you: Seat): RoomView {
    return {
      code: room.code,
      phase: room.phase,
      you,
      players: room.players.map((p) => ({
        seat: p.seat,
        avatar: p.avatar,
        level: p.level,
        host: p.host,
        connected: !!p.conn,
        progress: p.progress,
        label: p.label,
        finish: p.finish,
        dnf: p.dnf,
        wins: p.wins,
      })),
      rounds: room.rounds,
      round: room.round,
      seed: room.seed,
      goAt: room.goAt,
      history: room.history,
      now: this.now(),
    };
  }

  private broadcast(room: Room) {
    for (const p of room.players) p.conn?.send({ t: 'room', room: this.view(room, p.seat) });
  }

  private error(conn: Conn, code: ServerErrorCode, message: string) {
    conn.send({ t: 'error', code, message });
  }
}
