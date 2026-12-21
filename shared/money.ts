// Money in Capy Mart is always whole cents (integers), never floating-point dollars.

/** Everything in the cash drawer, biggest first (cents). */
export const DRAWER = [2000, 1000, 500, 100, 25, 10, 5, 1] as const;
export const BILLS = [10000, 5000, 2000, 1000, 500, 100] as const;

export type Cents = number;

export function fmt(c: Cents, wholeDollars = false): string {
  const neg = c < 0 ? '-' : '';
  const v = Math.abs(c);
  if (wholeDollars && v % 100 === 0) return `${neg}$${v / 100}`;
  return `${neg}$${Math.floor(v / 100)}.${String(v % 100).padStart(2, '0')}`;
}

/** Short label for one bill or coin: "$20", "25¢". */
export function pieceLabel(c: Cents): string {
  return c >= 100 ? `$${c / 100}` : `${c}¢`;
}

export function sum(pieces: readonly Cents[]): Cents {
  return pieces.reduce((a, b) => a + b, 0);
}

/** The fewest bills and coins from the drawer that make `amount`. */
export function makeChange(amount: Cents, coins = true): Cents[] {
  const out: Cents[] = [];
  let left = amount;
  for (const d of DRAWER) {
    if (!coins && d < 100) continue;
    while (left >= d) {
      out.push(d);
      left -= d;
    }
  }
  if (left !== 0) throw new Error(`cannot make ${amount} without coins`);
  return out;
}

/** Bills that add up to `amount` (a whole number of dollars), biggest first. */
export function billsFor(amount: Cents): Cents[] {
  const out: Cents[] = [];
  let left = amount;
  for (const b of BILLS) {
    while (left >= b) {
      out.push(b);
      left -= b;
    }
  }
  if (left !== 0) throw new Error(`${amount} is not whole dollars`);
  return out;
}

/**
 * What a customer hands over for a cash purchase. Usually the next bill up, sometimes bills
 * that round up to the next $5, sometimes the next whole dollar (so the change is just coins).
 */
export function cashTender(total: Cents, rand: () => number, allowCoinChange: boolean): Cents[] {
  const nextBill = [500, 1000, 2000, 5000, 10000].find((b) => b > total);
  const roundTo = (step: number) => Math.ceil((total + 1) / step) * step;
  const options: Cents[][] = [];
  if (nextBill) options.push([nextBill], [nextBill]);
  options.push(billsFor(roundTo(500)));
  if (allowCoinChange && total % 100 !== 0) options.push(billsFor(Math.ceil(total / 100) * 100));
  if (!nextBill) options.push(billsFor(roundTo(1000)));
  return options[Math.floor(rand() * options.length)];
}
