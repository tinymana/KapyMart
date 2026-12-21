// One checkout, start to finish, as a pure reducer: scan the belt, key in produce codes,
// press TOTAL, take the payment (cash and change, or card with optional cash back) and hand
// over the receipt. The UI and the tests drive it with actions; it never touches the DOM.

import { PRODUCT, produceByPlu, type Produce } from './catalog';
import { LEVELS, type CartItem, type Customer } from './customer';
import { fmt, makeChange, sum, type Cents } from './money';

export type Stage =
  | 'scan' // tap items on the belt
  | 'plu' // a produce item is on the scale: type its code
  | 'qty' // ... and how many
  | 'tender' // TOTAL pressed: cash or card?
  | 'cash-take' // tap the customer's money
  | 'change' // count the change out of the drawer
  | 'card-insert' // tap the customer's card into the reader
  | 'card-cashback' // pick the cash back the customer asked for
  | 'card-pin' // the customer types their PIN (timed by the UI)
  | 'cashback-give' // count out the cash back
  | 'receipt' // hand over the receipt
  | 'done';

export interface CheckoutState {
  customer: Customer;
  stage: Stage;
  /** Item uids rung up, in order. */
  scanned: string[];
  /** The produce item on the scale (stages plu / qty). */
  focus: string | null;
  entry: string;
  /** Cash taken from the customer. */
  taken: Cents;
  /** Bills and coins counted out so far (change or cash back). */
  tray: Cents[];
  cashback: Cents | null;
  penalty: number;
  mistakes: number;
}

export type CheckoutAction =
  | { t: 'scan'; uid: string }
  | { t: 'key'; d: string }
  | { t: 'backspace' }
  | { t: 'clear' }
  | { t: 'enter' }
  | { t: 'cancel' }
  | { t: 'total' }
  | { t: 'tender'; kind: 'cash' | 'card' }
  | { t: 'take' }
  | { t: 'add'; cents: Cents }
  | { t: 'remove'; index: number }
  | { t: 'clearTray' }
  | { t: 'give' }
  | { t: 'insert' }
  | { t: 'cashback'; cents: Cents }
  | { t: 'pinDone' }
  | { t: 'receipt' };

export type CheckoutEvent =
  | { t: 'beep'; uid: string }
  | { t: 'scale'; uid: string }
  | { t: 'rung'; uid: string }
  | { t: 'key' }
  | { t: 'total' }
  | { t: 'drawer' }
  | { t: 'coin'; cents: Cents }
  | { t: 'card' }
  | { t: 'approved' }
  | { t: 'paid' }
  | { t: 'done' }
  | { t: 'oops'; message: string; penalty: number };

/** Seconds added to a race time for each kind of slip. */
export const PENALTY = { plu: 2, qty: 2, early: 1, tender: 2, cashback: 2, change: 3 } as const;

export function startCheckout(customer: Customer): CheckoutState {
  return { customer, stage: 'scan', scanned: [], focus: null, entry: '', taken: 0, tray: [], cashback: null, penalty: 0, mistakes: 0 };
}

export function itemByUid(s: CheckoutState, uid: string | null): CartItem | undefined {
  return uid ? s.customer.items.find((i) => i.uid === uid) : undefined;
}

export function subtotal(s: CheckoutState): Cents {
  return s.scanned.reduce((a, uid) => a + (itemByUid(s, uid)?.price ?? 0), 0);
}

export function changeDue(s: CheckoutState): Cents {
  return Math.max(0, s.taken - s.customer.total);
}

/** How much should go in the tray right now (change or cash back). */
export function trayTarget(s: CheckoutState): Cents {
  if (s.stage === 'change') return changeDue(s);
  if (s.stage === 'cashback-give') return s.cashback ?? 0;
  return 0;
}

export function beltItems(s: CheckoutState): CartItem[] {
  return s.customer.items.filter((i) => !s.scanned.includes(i.uid));
}

/** 0..1, for the opponent progress bars. */
export function progress(s: CheckoutState): number {
  const n = s.customer.items.length || 1;
  const scanPart = (s.scanned.length / n) * 0.65;
  const after: Partial<Record<Stage, number>> = {
    tender: 0.7,
    'cash-take': 0.75,
    change: 0.82,
    'card-insert': 0.75,
    'card-cashback': 0.8,
    'card-pin': 0.85,
    'cashback-give': 0.88,
    receipt: 0.95,
    done: 1,
  };
  return Math.max(scanPart, after[s.stage] ?? 0);
}

export function stepLabel(s: CheckoutState): string {
  switch (s.stage) {
    case 'scan':
    case 'plu':
    case 'qty':
      return `Scanning ${s.scanned.length}/${s.customer.items.length}`;
    case 'tender':
    case 'cash-take':
    case 'card-insert':
    case 'card-cashback':
    case 'card-pin':
      return 'Taking payment';
    case 'change':
      return 'Counting change';
    case 'cashback-give':
      return 'Counting cash back';
    case 'receipt':
      return 'Printing receipt';
    case 'done':
      return 'Done!';
  }
}

export interface Step {
  state: CheckoutState;
  events: CheckoutEvent[];
}

function oops(s: CheckoutState, message: string, penalty: number): Step {
  return { state: { ...s, penalty: s.penalty + penalty, mistakes: s.mistakes + 1 }, events: [{ t: 'oops', message, penalty }] };
}

function same(s: CheckoutState): Step {
  return { state: s, events: [] };
}

function rungUp(s: CheckoutState, uid: string): CheckoutState {
  return { ...s, scanned: [...s.scanned, uid], focus: null, entry: '', stage: 'scan' };
}

export function checkoutStep(s: CheckoutState, a: CheckoutAction): Step {
  const rules = LEVELS[s.customer.level];
  switch (a.t) {
    case 'scan': {
      if (s.stage !== 'scan') return same(s);
      const item = itemByUid(s, a.uid);
      if (!item || s.scanned.includes(item.uid)) return same(s);
      if (PRODUCT[item.product].kind === 'packaged') {
        return { state: rungUp(s, item.uid), events: [{ t: 'beep', uid: item.uid }] };
      }
      return { state: { ...s, stage: 'plu', focus: item.uid, entry: '' }, events: [{ t: 'scale', uid: item.uid }] };
    }
    case 'cancel': {
      if (s.stage !== 'plu' && s.stage !== 'qty') return same(s);
      return { state: { ...s, stage: 'scan', focus: null, entry: '' }, events: [] };
    }
    case 'key': {
      if (s.stage !== 'plu' && s.stage !== 'qty') return same(s);
      if (!/^[0-9]$/.test(a.d)) return same(s);
      const max = s.stage === 'plu' ? 4 : 2;
      if (s.entry.length >= max) return same(s);
      return { state: { ...s, entry: s.entry + a.d }, events: [{ t: 'key' }] };
    }
    case 'backspace':
      if (s.stage !== 'plu' && s.stage !== 'qty') return same(s);
      return { state: { ...s, entry: s.entry.slice(0, -1) }, events: [] };
    case 'clear':
      if (s.stage !== 'plu' && s.stage !== 'qty') return same(s);
      return { state: { ...s, entry: '' }, events: [] };
    case 'enter': {
      const item = itemByUid(s, s.focus);
      if (!item) return same(s);
      const p = PRODUCT[item.product] as Produce;
      if (s.stage === 'plu') {
        if (!s.entry) return same(s);
        if (s.entry !== p.plu) {
          const other = produceByPlu(s.entry);
          const msg = other
            ? `${s.entry} is the code for ${other.name}. Look at the sticker again!`
            : `There's no ${s.entry}. Check the code and try again.`;
          return oops({ ...s, entry: '' }, rules.showSticker ? msg : `${msg.split('.')[0]}. Find ${p.name} in the code book.`, PENALTY.plu);
        }
        const asksQty = item.weight === null;
        if (asksQty) return { state: { ...s, stage: 'qty', entry: '' }, events: [{ t: 'key' }] };
        return { state: rungUp(s, item.uid), events: [{ t: 'rung', uid: item.uid }] };
      }
      if (s.stage === 'qty') {
        if (!s.entry) return same(s);
        if (Number(s.entry) !== item.qty) {
          return oops({ ...s, entry: '' }, `Count again: how many ${item.qty === 1 ? p.one : p.many} are on the scale?`, PENALTY.qty);
        }
        return { state: rungUp(s, item.uid), events: [{ t: 'rung', uid: item.uid }] };
      }
      return same(s);
    }
    case 'total': {
      if (s.stage !== 'scan') return same(s);
      const left = s.customer.items.length - s.scanned.length;
      if (left > 0) return oops(s, `There ${left === 1 ? 'is still 1 item' : `are still ${left} items`} on the belt!`, PENALTY.early);
      return { state: { ...s, stage: 'tender' }, events: [{ t: 'total' }] };
    }
    case 'tender': {
      if (s.stage !== 'tender') return same(s);
      const pay = s.customer.pay;
      if (a.kind !== pay.kind) {
        return oops(s, pay.kind === 'cash' ? 'They want to pay with cash!' : 'They want to pay with their card!', PENALTY.tender);
      }
      return { state: { ...s, stage: pay.kind === 'cash' ? 'cash-take' : 'card-insert' }, events: [] };
    }
    case 'take': {
      if (s.stage !== 'cash-take' || s.customer.pay.kind !== 'cash') return same(s);
      const taken = sum(s.customer.pay.tender);
      const next = { ...s, taken, tray: [] };
      if (taken === s.customer.total) return { state: { ...next, stage: 'receipt' }, events: [{ t: 'drawer' }, { t: 'paid' }] };
      return { state: { ...next, stage: 'change' }, events: [{ t: 'drawer' }] };
    }
    case 'add': {
      if (s.stage !== 'change' && s.stage !== 'cashback-give') return same(s);
      if (s.tray.length >= 40 || a.cents <= 0) return same(s);
      if (rules.wholeDollars && a.cents < 100) return same(s);
      return { state: { ...s, tray: [...s.tray, a.cents] }, events: [{ t: 'coin', cents: a.cents }] };
    }
    case 'remove': {
      if (s.stage !== 'change' && s.stage !== 'cashback-give') return same(s);
      if (a.index < 0 || a.index >= s.tray.length) return same(s);
      return { state: { ...s, tray: s.tray.filter((_, i) => i !== a.index) }, events: [] };
    }
    case 'clearTray':
      if (s.stage !== 'change' && s.stage !== 'cashback-give') return same(s);
      return { state: { ...s, tray: [] }, events: [] };
    case 'give': {
      if (s.stage !== 'change' && s.stage !== 'cashback-give') return same(s);
      const target = trayTarget(s);
      const giving = sum(s.tray);
      if (giving !== target) {
        const what = s.stage === 'change' ? 'change' : 'cash back';
        const dir = giving < target ? 'too little' : 'too much';
        const hint = rules.showChange || s.stage === 'cashback-give' ? ` It should be ${fmt(target, rules.wholeDollars)}.` : '';
        return oops(s, `That's ${dir} ${what}.${hint}`, PENALTY.change);
      }
      return { state: { ...s, stage: 'receipt' }, events: [{ t: 'paid' }] };
    }
    case 'insert':
      if (s.stage !== 'card-insert') return same(s);
      return { state: { ...s, stage: 'card-cashback' }, events: [{ t: 'card' }] };
    case 'cashback': {
      if (s.stage !== 'card-cashback' || s.customer.pay.kind !== 'card') return same(s);
      const want = s.customer.pay.cashback;
      if (a.cents !== want) {
        return oops(s, want === 0 ? 'They said no cash back, thanks!' : `Listen again: they asked for ${fmt(want, true)} cash back.`, PENALTY.cashback);
      }
      return { state: { ...s, stage: 'card-pin', cashback: want }, events: [] };
    }
    case 'pinDone': {
      if (s.stage !== 'card-pin') return same(s);
      const cb = s.cashback ?? 0;
      return {
        state: { ...s, stage: cb > 0 ? 'cashback-give' : 'receipt', tray: [] },
        events: cb > 0 ? [{ t: 'approved' }, { t: 'drawer' }] : [{ t: 'approved' }, { t: 'paid' }],
      };
    }
    case 'receipt':
      if (s.stage !== 'receipt') return same(s);
      return { state: { ...s, stage: 'done' }, events: [{ t: 'done' }] };
  }
}

/** Runs a list of actions (tests, replays). */
export function runActions(s: CheckoutState, actions: CheckoutAction[]): Step {
  const events: CheckoutEvent[] = [];
  let state = s;
  for (const a of actions) {
    const step = checkoutStep(state, a);
    state = step.state;
    events.push(...step.events);
  }
  return { state, events };
}

/** The perfect run for a customer: every action a flawless cashier would take (tests, demo). */
export function perfectRun(c: Customer): CheckoutAction[] {
  const out: CheckoutAction[] = [];
  for (const it of c.items) {
    out.push({ t: 'scan', uid: it.uid });
    const p = PRODUCT[it.product];
    if (p.kind === 'produce') {
      for (const d of p.plu) out.push({ t: 'key', d });
      out.push({ t: 'enter' });
      if (it.weight === null) {
        for (const d of String(it.qty)) out.push({ t: 'key', d });
        out.push({ t: 'enter' });
      }
    }
  }
  out.push({ t: 'total' });
  if (c.pay.kind === 'cash') {
    out.push({ t: 'tender', kind: 'cash' }, { t: 'take' });
    const change = sum(c.pay.tender) - c.total;
    if (change > 0) {
      for (const piece of makeChange(change)) out.push({ t: 'add', cents: piece });
      out.push({ t: 'give' });
    }
  } else {
    out.push({ t: 'tender', kind: 'card' }, { t: 'insert' }, { t: 'cashback', cents: c.pay.cashback }, { t: 'pinDone' });
    if (c.pay.cashback > 0) {
      for (const piece of makeChange(c.pay.cashback)) out.push({ t: 'add', cents: piece });
      out.push({ t: 'give' });
    }
  }
  out.push({ t: 'receipt' });
  return out;
}

/** Receipt line text for an item. */
export function lineText(item: CartItem, wholeDollars: boolean): { name: string; detail: string; price: string } {
  const p = PRODUCT[item.product];
  let detail = '';
  if (p.kind === 'produce') {
    if (item.weight !== null) detail = `${(item.weight / 100).toFixed(2)} lb @ ${fmt(p.price)}/lb`;
    else if (item.qty > 1) detail = `${item.qty} @ ${fmt(item.price / item.qty, wholeDollars)}`;
  }
  return { name: p.name, detail, price: fmt(item.price, wholeDollars) };
}
