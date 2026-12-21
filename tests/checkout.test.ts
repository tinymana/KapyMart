import { describe, expect, it } from 'vitest';
import { PRODUCT, PRODUCE } from '../shared/catalog';
import { checkoutStep, perfectRun, progress, runActions, startCheckout, PENALTY, type CheckoutState } from '../shared/checkout';
import { LEVEL_IDS, makeCustomer } from '../shared/customer';
import { fmt, makeChange, sum } from '../shared/money';

describe('customers', () => {
  it('are identical for the same seed and level (fair races)', () => {
    for (const level of LEVEL_IDS) expect(makeCustomer(12345, level)).toEqual(makeCustomer(12345, level));
  });

  it('respect each level', () => {
    for (let seed = 1; seed < 400; seed++) {
      const easy = makeCustomer(seed, 'easy');
      expect(easy.items.length).toBeGreaterThanOrEqual(3);
      expect(easy.items.length).toBeLessThanOrEqual(4);
      expect(easy.total % 100).toBe(0);
      for (const it of easy.items) expect(it.weight).toBeNull();
      const hard = makeCustomer(seed, 'hard');
      expect(hard.items.length).toBeGreaterThanOrEqual(7);
      const kinds = hard.items.filter((i) => PRODUCT[i.product].kind === 'produce').map((i) => i.product);
      expect(new Set(kinds).size).toBe(kinds.length); // one sticker per kind of produce
      for (const c of [easy, hard, makeCustomer(seed, 'normal')]) {
        expect(c.total).toBe(sum(c.items.map((i) => i.price)));
        if (c.pay.kind === 'cash') expect(sum(c.pay.tender)).toBeGreaterThan(c.total);
      }
    }
  });

  it('pay with cash and card', () => {
    const kinds = new Set<string>();
    let cashback = 0;
    for (let seed = 1; seed < 100; seed++) {
      const c = makeCustomer(seed, 'normal');
      kinds.add(c.pay.kind);
      if (c.pay.kind === 'card' && c.pay.cashback > 0) cashback++;
    }
    expect(kinds).toEqual(new Set(['cash', 'card']));
    expect(cashback).toBeGreaterThan(0);
  });
});

describe('checkout', () => {
  it('a perfect run finishes with no penalty on every level', () => {
    for (const level of LEVEL_IDS) {
      for (let seed = 1; seed < 300; seed++) {
        const c = makeCustomer(seed, level);
        const { state } = runActions(startCheckout(c), perfectRun(c));
        expect(state.stage).toBe('done');
        expect(state.penalty).toBe(0);
        expect(progress(state)).toBe(1);
      }
    }
  });

  it('wrong PLU codes cost time and name the real fruit', () => {
    const c = { ...makeCustomer(1, 'normal') };
    const produce = PRODUCE[0];
    c.items = [{ uid: 'a', product: produce.id, qty: 1, weight: 200, price: 138 }];
    c.total = 138;
    let s: CheckoutState = startCheckout(c);
    s = checkoutStep(s, { t: 'scan', uid: 'a' }).state;
    expect(s.stage).toBe('plu');
    for (const d of '4046') s = checkoutStep(s, { t: 'key', d }).state;
    const step = checkoutStep(s, { t: 'enter' });
    expect(step.events[0]).toMatchObject({ t: 'oops', penalty: PENALTY.plu });
    expect((step.events[0] as { message: string }).message).toContain('Avocado');
    expect(step.state.entry).toBe('');
    expect(step.state.stage).toBe('plu');
  });

  it('asks how many for produce sold by the piece', () => {
    const c = makeCustomer(1, 'easy');
    c.items = [{ uid: 'a', product: 'lime', qty: 3, weight: null, price: 300 }];
    c.total = 300;
    let s = startCheckout(c);
    s = runActions(s, [{ t: 'scan', uid: 'a' }, { t: 'key', d: '4' }, { t: 'key', d: '0' }, { t: 'key', d: '4' }, { t: 'key', d: '8' }, { t: 'enter' }]).state;
    expect(s.stage).toBe('qty');
    const wrong = runActions(s, [{ t: 'key', d: '2' }, { t: 'enter' }]);
    expect(wrong.state.mistakes).toBe(1);
    const right = runActions(wrong.state, [{ t: 'key', d: '3' }, { t: 'enter' }]);
    expect(right.state.scanned).toEqual(['a']);
  });

  it('will not total with items left on the belt', () => {
    const c = makeCustomer(5, 'normal');
    const step = checkoutStep(startCheckout(c), { t: 'total' });
    expect(step.state.stage).toBe('scan');
    expect(step.state.penalty).toBe(PENALTY.early);
  });

  it('checks the change', () => {
    const c = makeCustomer(1, 'normal');
    c.pay = { kind: 'cash', tender: [2000] };
    c.items = [{ uid: 'a', product: 'milk', qty: 1, weight: null, price: 1347 }];
    c.total = 1347;
    let s = runActions(startCheckout(c), [{ t: 'scan', uid: 'a' }, { t: 'total' }, { t: 'tender', kind: 'card' }]).state;
    expect(s.mistakes).toBe(1);
    s = runActions(s, [{ t: 'tender', kind: 'cash' }, { t: 'take' }]).state;
    expect(s.stage).toBe('change');
    s = runActions(s, [{ t: 'add', cents: 500 }, { t: 'give' }]).state;
    expect(s.stage).toBe('change');
    expect(s.penalty).toBe(PENALTY.tender + PENALTY.change);
    const done = runActions(s, [...makeChange(153).map((cents) => ({ t: 'add' as const, cents })), { t: 'give' }, { t: 'receipt' }]).state;
    expect(done.stage).toBe('done');
    expect(fmt(653)).toBe('$6.53');
  });

  it('runs a card payment with cash back', () => {
    const c = makeCustomer(1, 'normal');
    c.pay = { kind: 'card', cashback: 2000 };
    c.items = [{ uid: 'a', product: 'milk', qty: 1, weight: null, price: 389 }];
    c.total = 389;
    let s = runActions(startCheckout(c), [{ t: 'scan', uid: 'a' }, { t: 'total' }, { t: 'tender', kind: 'card' }, { t: 'insert' }, { t: 'cashback', cents: 1000 }]).state;
    expect(s.stage).toBe('card-cashback');
    s = runActions(s, [{ t: 'cashback', cents: 2000 }, { t: 'pinDone' }]).state;
    expect(s.stage).toBe('cashback-give');
    s = runActions(s, [{ t: 'add', cents: 2000 }, { t: 'give' }, { t: 'receipt' }]).state;
    expect(s.stage).toBe('done');
    expect(s.penalty).toBe(PENALTY.cashback);
  });

  it('has no coins on the whole-dollar level', () => {
    const c = makeCustomer(3, 'easy');
    c.pay = { kind: 'cash', tender: [1000] };
    c.items = [{ uid: 'a', product: 'milk', qty: 1, weight: null, price: 400 }];
    c.total = 400;
    const s = runActions(startCheckout(c), [{ t: 'scan', uid: 'a' }, { t: 'total' }, { t: 'tender', kind: 'cash' }, { t: 'take' }, { t: 'add', cents: 25 }]).state;
    expect(s.tray).toEqual([]);
  });
});
