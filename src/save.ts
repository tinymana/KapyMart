// What this device remembers: your cashier, your level, and best Beat-the-Clock times.

import { isCharacterId, type CharacterId } from '../shared/catalog';
import { isLevel, type Level } from '../shared/customer';

const KEY = 'capymart.save';
const VERSION = 1;

export interface Best {
  /** Total score in ms (time plus penalty seconds) for 3 customers. */
  score: number;
  at: number;
}

export interface SaveData {
  v: number;
  avatar: CharacterId;
  level: Level;
  best: Partial<Record<Level, Best>>;
  served: number;
  guideDone: boolean;
}

function fresh(): SaveData {
  return { v: VERSION, avatar: 'capy', level: 'normal', best: {}, served: 0, guideDone: false };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw) as Partial<SaveData>;
    const out = fresh();
    if (isCharacterId(d.avatar)) out.avatar = d.avatar;
    if (isLevel(d.level)) out.level = d.level;
    if (d.best && typeof d.best === 'object') {
      for (const lv of ['easy', 'normal', 'hard'] as const) {
        const b = d.best[lv];
        if (b && Number.isFinite(b.score) && b.score > 0) out.best[lv] = { score: b.score, at: Number(b.at) || 0 };
      }
    }
    if (Number.isInteger(d.served) && (d.served as number) >= 0) out.served = d.served as number;
    out.guideDone = d.guideDone === true;
    return out;
  } catch {
    return fresh();
  }
}

export function writeSave(d: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* private mode or full: play on without saving */
  }
}

/** Records a Beat-the-Clock score; returns true if it's a new best. */
export function recordBest(d: SaveData, level: Level, score: number): boolean {
  const old = d.best[level];
  if (old && old.score <= score) return false;
  d.best[level] = { score, at: Date.now() };
  writeSave(d);
  return true;
}

export function formatTime(ms: number, tenths = true): string {
  const total = Math.max(0, ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const t = Math.floor((total % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}${tenths ? `.${t}` : ''}`;
}
