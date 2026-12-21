// Levels, and the seeded customer generator. Two players with the same seed and level get
// exactly the same customer, cart and payment, which is what makes a race fair.

import { CHARACTERS, PACKAGED, PRODUCE, PRODUCT, type CharacterId, type ProductId } from './catalog';
import { cashTender, type Cents } from './money';

export type Level = 'easy' | 'normal' | 'hard';

export interface LevelRules {
  id: Level;
  name: string;
  short: string;
  blurb: string;
  items: [number, number];
  /** Prices are whole dollars, produce is priced per piece, and the drawer has no coins. */
  wholeDollars: boolean;
  /** PLU code printed on each produce sticker (otherwise look it up in the code book). */
  showSticker: boolean;
  /** The register works out the change for you. */
  showChange: boolean;
  maxQty: number;
  cashback: Cents[];
}

export const LEVELS: Record<Level, LevelRules> = {
  easy: {
    id: 'easy',
    name: 'Little Helper',
    short: 'Easy',
    blurb: 'A few items, whole dollars, and the register tells you the change.',
    items: [3, 4],
    wholeDollars: true,
    showSticker: true,
    showChange: true,
    maxQty: 3,
    cashback: [0, 500, 1000, 2000],
  },
  normal: {
    id: 'normal',
    name: 'Cashier',
    short: 'Normal',
    blurb: 'Dollars and cents, fruit on the scale, and the register shows the change.',
    items: [5, 7],
    wholeDollars: false,
    showSticker: true,
    showChange: true,
    maxQty: 4,
    cashback: [0, 1000, 2000, 4000],
  },
  hard: {
    id: 'hard',
    name: 'Head Cashier',
    short: 'Hard',
    blurb: 'A full cart, codes from the code book, and you work out the change yourself.',
    items: [7, 9],
    wholeDollars: false,
    showSticker: false,
    showChange: false,
    maxQty: 4,
    cashback: [0, 1000, 2000, 4000],
  },
};

export const LEVEL_IDS: Level[] = ['easy', 'normal', 'hard'];

export function isLevel(v: unknown): v is Level {
  return v === 'easy' || v === 'normal' || v === 'hard';
}

export interface CartItem {
  uid: string;
  product: ProductId;
  /** Pieces (for produce sold each, and every produce item on the easy level). */
  qty: number;
  /** Hundredths of a pound, for produce sold by weight. */
  weight: number | null;
  /** Line price in cents. */
  price: Cents;
}

export type Payment = { kind: 'cash'; tender: Cents[] } | { kind: 'card'; cashback: Cents };

export interface Customer {
  seed: number;
  who: CharacterId;
  level: Level;
  hello: string;
  items: CartItem[];
  total: Cents;
  pay: Payment;
}

/** Small, fast, seedable PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HELLOS = [
  'Hi there! Just a few things today.',
  'Aloha! Ring me up, please!',
  'Hello! I found everything I needed.',
  "Hi! I'm making a fruit salad.",
  'Good morning! Picnic shopping today.',
  'Hey! Can you check me out quick?',
];

export function lineCount(c: Customer): number {
  return c.items.length;
}

/** `seed` picks the customer and how they pay; `seed` plus the level picks the cart. */
export function makeCustomer(seed: number, level: Level, avoid: CharacterId[] = []): Customer {
  const rules = LEVELS[level];
  const base = rng(seed);
  const pool = CHARACTERS.filter((c) => !avoid.includes(c.id));
  const who = (pool.length ? pool : CHARACTERS)[Math.floor(base() * (pool.length || CHARACTERS.length))].id;
  const hello = HELLOS[Math.floor(base() * HELLOS.length)];
  const payKind: 'cash' | 'card' = base() < 0.6 ? 'cash' : 'card';
  const payRoll = base();
  const cashbackRoll = base();

  const r = rng((seed ^ { easy: 0x1111, normal: 0x2222, hard: 0x3333 }[level]) >>> 0);
  const count = rules.items[0] + Math.floor(r() * (rules.items[1] - rules.items[0] + 1));
  const produceShare = level === 'easy' ? 0.5 : 0.45;
  const items: CartItem[] = [];
  const used = new Set<ProductId>();
  for (let i = 0; i < count; i++) {
    const wantProduce = r() < produceShare;
    let pick = wantProduce ? PRODUCE[Math.floor(r() * PRODUCE.length)] : PACKAGED[Math.floor(r() * PACKAGED.length)];
    // Produce shows up once per cart (one sticker per kind); packaged items may repeat.
    for (let tries = 0; pick.kind === 'produce' && used.has(pick.id) && tries < 12; tries++) {
      pick = PRODUCE[Math.floor(r() * PRODUCE.length)];
    }
    if (pick.kind === 'produce' && used.has(pick.id)) pick = PACKAGED[Math.floor(r() * PACKAGED.length)];
    used.add(pick.id);
    const uid = `i${i}`;
    if (pick.kind === 'packaged') {
      items.push({ uid, product: pick.id, qty: 1, weight: null, price: rules.wholeDollars ? pick.easy * 100 : pick.price });
    } else if (rules.wholeDollars) {
      const qty = 1 + Math.floor(r() * rules.maxQty);
      items.push({ uid, product: pick.id, qty, weight: null, price: qty * pick.easy * 100 });
    } else if (pick.unit === 'lb') {
      const [lo, hi] = pick.weight ?? [100, 200];
      const weight = lo + Math.floor(r() * (hi - lo + 1));
      items.push({ uid, product: pick.id, qty: 1, weight, price: Math.round((pick.price * weight) / 100) });
    } else {
      const big = pick.id === 'watermelon' || pick.id === 'pineapple';
      const qty = big ? 1 : 1 + Math.floor(r() * rules.maxQty);
      items.push({ uid, product: pick.id, qty, weight: null, price: qty * pick.price });
    }
  }
  const total = items.reduce((a, it) => a + it.price, 0);
  const pay: Payment =
    payKind === 'cash'
      ? { kind: 'cash', tender: cashTender(total, rng((seed ^ Math.floor(payRoll * 1e9)) >>> 0), !rules.wholeDollars) }
      : { kind: 'card', cashback: cashbackRoll < 0.55 ? 0 : rules.cashback[1 + Math.floor(cashbackRoll * 1000) % (rules.cashback.length - 1)] };
  return { seed, who, level, hello, items, total, pay };
}

export function productOf(item: CartItem) {
  return PRODUCT[item.product];
}
