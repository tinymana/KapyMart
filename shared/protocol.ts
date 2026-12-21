// Messages between the browser and the race room service.
//
// The server never plays the checkout itself: every racer gets the same seed, runs the
// checkout on their own device, and reports progress and their finish time. The server
// keeps the room, the rounds and the score.

import type { CharacterId } from './catalog';
import type { Level } from './customer';

export const PROTOCOL_VERSION = 1;
export const MAX_PLAYERS = 4;
export const ROUND_CHOICES = [1, 3, 5] as const;

export type Seat = number;

export interface Finish {
  /** Checkout time in ms, measured on the racer's device from GO to receipt. */
  timeMs: number;
  /** Penalty seconds for slips (wrong code, wrong change...). */
  penalty: number;
  mistakes: number;
}

export type ClientMsg =
  | { t: 'create'; v: number; avatar: CharacterId; level: Level }
  | { t: 'join'; v: number; code: string; avatar: CharacterId; level: Level }
  | { t: 'resume'; v: number; token: string }
  | { t: 'profile'; avatar: CharacterId; level: Level }
  | { t: 'rounds'; rounds: number }
  | { t: 'start' }
  | { t: 'progress'; round: number; p: number; label: string }
  | { t: 'finish'; round: number; finish: Finish }
  | { t: 'next' }
  | { t: 'again' }
  | { t: 'leave' }
  | { t: 'ping' };

export interface PlayerView {
  seat: Seat;
  avatar: CharacterId;
  level: Level;
  host: boolean;
  connected: boolean;
  /** This round: 0..1 and a short label like "Scanning 3/6". */
  progress: number;
  label: string;
  finish: Finish | null;
  /** Gave up waiting for this player this round. */
  dnf: boolean;
  wins: number;
}

export type RoomPhase = 'lobby' | 'racing' | 'round-over' | 'match-over';

export interface RoundResult {
  round: number;
  results: { seat: Seat; avatar: CharacterId; total: number | null; finish: Finish | null }[];
  /** Seat with the lowest total (time + penalties); null if nobody finished. */
  winner: Seat | null;
}

export interface RoomView {
  code: string;
  phase: RoomPhase;
  you: Seat;
  players: PlayerView[];
  rounds: number;
  /** 1-based round number (0 in the lobby). */
  round: number;
  seed: number | null;
  /** Server clock (ms) when this round's GO happens. */
  goAt: number | null;
  history: RoundResult[];
  /** Server clock (ms) when this view was sent. */
  now: number;
}

export type ServerErrorCode =
  | 'room-not-found'
  | 'room-full'
  | 'room-closed'
  | 'rate-limited'
  | 'bad-request'
  | 'version-mismatch'
  | 'need-two-players'
  | 'not-host'
  | 'wrong-phase'
  | 'session-replaced';

export type CloseReason = 'expired' | 'host-left' | 'server-shutdown';

export type ServerMsg =
  | { t: 'welcome'; code: string; token: string; seat: Seat }
  | { t: 'room'; room: RoomView }
  | { t: 'error'; code: ServerErrorCode; message: string }
  | { t: 'closed'; reason: CloseReason; message: string }
  | { t: 'pong' };

/** Letters that are hard to confuse when read aloud or typed by a kid (no I, L, O). */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;

export function normalizeCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, CODE_LENGTH);
}

export function isValidCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));
}

/** Race score: time plus penalty seconds. Lower wins. */
export function scoreOf(f: Finish): number {
  return f.timeMs + f.penalty * 1000;
}
