// The checkout screen: customer, register display, and the work area that changes with each
// step (belt, scale and keypad, payment, cash drawer, card reader, receipt). Drives the pure
// checkout reducer in shared/checkout.ts.

import { CHARACTER, PRODUCE, PRODUCT, type Produce } from '../shared/catalog';
import {
  beltItems,
  changeDue,
  checkoutStep,
  itemByUid,
  lineText,
  progress,
  startCheckout,
  stepLabel,
  subtotal,
  trayTarget,
  type CheckoutAction,
  type CheckoutEvent,
  type CheckoutState,
} from '../shared/checkout';
import { LEVELS, type Customer } from '../shared/customer';
import { DRAWER, fmt, pieceLabel, sum } from '../shared/money';
import { barcode, cardArt, cluster, countRow, moneyArt, productArt, receiptArt } from './art';
import { audio } from './audio';
import { music } from './music';
import { haptic } from './mobile';
import { formatTime } from './save';
import { asset, esc, patch } from './util';

export interface RacerView {
  avatar: string;
  name: string;
  color: string;
  progress: number;
  label: string;
  done: boolean;
  you?: boolean;
}

export interface CheckoutResult {
  timeMs: number;
  penalty: number;
  mistakes: number;
}

export interface RegisterOptions {
  customer: Customer;
  mode: 'practice' | 'clock' | 'race';
  title: string;
  /** Already on the clock from earlier customers (Beat the Clock). */
  clockOffset?: number;
  penaltyOffset?: number;
  onProgress?(p: number, label: string): void;
  onDone(result: CheckoutResult): void;
  onQuit(): void;
}

export class Register {
  readonly el: HTMLElement;
  private s: CheckoutState;
  private started = performance.now();
  private timer: number | undefined;
  private pinTimer: number | undefined;
  private toastTimer: number | undefined;
  private finished = false;
  private bookOpen = false;
  private flash: string | null = null;
  private lastProgress = -1;

  constructor(
    root: HTMLElement,
    private opts: RegisterOptions,
  ) {
    this.s = startCheckout(opts.customer);
    root.innerHTML = '';
    this.el = document.createElement('div');
    this.el.className = `screen play mode-${opts.mode} level-${opts.customer.level}`;
    this.el.innerHTML = `
      <header class="hud">
        <button class="hud-btn" data-act="quit" aria-label="Leave this checkout">✕</button>
        <div class="hud-mid">
          <span class="hud-title">${esc(opts.title)}</span>
          ${opts.mode === 'practice' ? '' : '<span class="clock" aria-live="off">0:00.0</span><span class="pen"></span>'}
        </div>
        <button class="hud-btn${music.on ? '' : ' off'}" data-act="music" aria-label="Music on or off">🎵</button>
        <button class="hud-btn" data-act="sound" aria-label="Sound effects on or off">${audio.muted ? '🔇' : '🔊'}</button>
      </header>
      <div class="racers" hidden></div>
      <div class="play-body">
        <section class="counter">
          <div class="cust">
            <img class="cust-av" src="${asset(`avatar-${opts.customer.who}.webp`)}" alt="${esc(CHARACTER[opts.customer.who].name)}" width="72" height="72" />
            <div class="bubble" aria-live="polite"></div>
          </div>
          <div class="register" aria-label="Register">
            <div class="reg-lines"></div>
            <div class="reg-sum"></div>
          </div>
        </section>
        <section class="work">
          <div class="toast" role="alert" hidden></div>
          <div class="panel"></div>
        </section>
      </div>
      <div class="hint" aria-live="polite"></div>
      <div class="book" hidden></div>
      <div class="quit-sheet" hidden role="dialog" aria-label="Leave?">
        <div class="quit-card">
          <h2>${opts.mode === 'race' ? 'Leave the race?' : 'Stop the clock?'}</h2>
          <p>${opts.mode === 'race' ? "This round won't count for you." : 'This run will not be saved.'}</p>
          <div class="row-btns"><button class="small-btn" data-act="quit-yes">Leave</button><button class="big-btn go" data-act="quit-no">Keep playing ▶</button></div>
        </div>
      </div>`;
    root.appendChild(this.el);
    this.el.addEventListener('click', this.onClick);
    window.addEventListener('keydown', this.onKey);
    if (opts.mode !== 'practice') this.timer = window.setInterval(() => this.tickClock(), 100);
    audio.play('arrive');
    this.render();
  }

  destroy() {
    window.clearInterval(this.timer);
    window.clearTimeout(this.pinTimer);
    window.clearTimeout(this.toastTimer);
    window.removeEventListener('keydown', this.onKey);
    this.el.removeEventListener('click', this.onClick);
  }

  get state(): CheckoutState {
    return this.s;
  }

  elapsed(): number {
    return performance.now() - this.started;
  }

  setRacers(racers: RacerView[]) {
    const box = this.el.querySelector<HTMLElement>('.racers')!;
    box.hidden = racers.length === 0;
    patch(
      box,
      racers
        .map(
          (r) => `<div class="racer${r.you ? ' you' : ''}${r.done ? ' done' : ''}" style="--c:${r.color}">
            <img src="${asset(`avatar-${r.avatar}.webp`)}" alt="" width="28" height="28" />
            <div class="racer-main"><span class="racer-name">${esc(r.you ? 'You' : r.name)}</span><div class="bar"><i style="width:${Math.round(r.progress * 100)}%"></i></div></div>
            <span class="racer-label">${esc(r.done ? '✓ Done!' : r.label || 'Ready')}</span>
          </div>`,
        )
        .join(''),
    );
  }

  // --- input ---------------------------------------------------------------

  private onClick = (e: Event) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!t || !this.el.contains(t)) return;
    audio.unlock();
    const act = t.dataset.act!;
    switch (act) {
      case 'quit':
        if (this.opts.mode === 'practice' || this.finished) return this.opts.onQuit();
        return this.askQuit(true);
      case 'quit-yes':
        return this.opts.onQuit();
      case 'quit-no':
        return this.askQuit(false);
      case 'sound':
        audio.setMuted(!audio.muted);
        t.textContent = audio.muted ? '🔇' : '🔊';
        return;
      case 'music':
        music.setEnabled(!music.on);
        t.classList.toggle('off', !music.on);
        return;
      case 'book':
        this.bookOpen = true;
        audio.play('tap');
        return this.render();
      case 'book-close':
        this.bookOpen = false;
        return this.render();
      case 'book-pick': {
        this.bookOpen = false;
        let s = checkoutStep(this.s, { t: 'clear' }).state;
        for (const d of t.dataset.plu ?? '') s = checkoutStep(s, { t: 'key', d }).state;
        this.s = s;
        audio.play('key');
        return this.render();
      }
      case 'scan':
        return this.dispatch({ t: 'scan', uid: t.dataset.uid! });
      case 'key':
        return this.dispatch({ t: 'key', d: t.dataset.d! });
      case 'backspace':
        return this.dispatch({ t: 'backspace' });
      case 'enter':
        return this.dispatch({ t: 'enter' });
      case 'cancel':
        return this.dispatch({ t: 'cancel' });
      case 'total':
        return this.dispatch({ t: 'total' });
      case 'tender':
        return this.dispatch({ t: 'tender', kind: t.dataset.kind as 'cash' | 'card' });
      case 'take':
        return this.dispatch({ t: 'take' });
      case 'add':
        return this.dispatch({ t: 'add', cents: Number(t.dataset.cents) });
      case 'remove':
        return this.dispatch({ t: 'remove', index: Number(t.dataset.i) });
      case 'clearTray':
        return this.dispatch({ t: 'clearTray' });
      case 'give':
        return this.dispatch({ t: 'give' });
      case 'insert':
        return this.dispatch({ t: 'insert' });
      case 'cashback':
        return this.dispatch({ t: 'cashback', cents: Number(t.dataset.cents) });
      case 'receipt':
        return this.dispatch({ t: 'receipt' });
    }
  };

  private askQuit(show: boolean) {
    this.el.querySelector<HTMLElement>('.quit-sheet')!.hidden = !show;
  }

  private onKey = (e: KeyboardEvent) => {
    if (this.finished || e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as HTMLElement)?.closest?.('input, textarea')) return;
    const st = this.s.stage;
    if (st === 'plu' || st === 'qty') {
      if (/^[0-9]$/.test(e.key)) return this.dispatch({ t: 'key', d: e.key });
      if (e.key === 'Enter') return e.preventDefault(), this.dispatch({ t: 'enter' });
      if (e.key === 'Backspace') return this.dispatch({ t: 'backspace' });
      if (e.key === 'Escape') return this.dispatch({ t: 'cancel' });
    }
    if (st === 'scan' && (e.key === 't' || e.key === 'T')) return this.dispatch({ t: 'total' });
  };

  private dispatch(a: CheckoutAction) {
    if (this.finished) return;
    const before = this.s;
    const step = checkoutStep(this.s, a);
    this.s = step.state;
    for (const ev of step.events) this.react(ev);
    if (step.state !== before) this.render();
    const p = progress(this.s);
    if (p !== this.lastProgress) {
      this.lastProgress = p;
      this.opts.onProgress?.(p, stepLabel(this.s));
    }
    if (this.s.stage === 'card-pin' && before.stage !== 'card-pin') {
      this.pinTimer = window.setTimeout(() => this.dispatch({ t: 'pinDone' }), 1400);
    }
    if (this.s.stage === 'done' && !this.finished) {
      this.finished = true;
      const timeMs = Math.round(this.elapsed());
      window.clearInterval(this.timer);
      this.tickClock(timeMs);
      window.setTimeout(() => this.opts.onDone({ timeMs, penalty: this.s.penalty, mistakes: this.s.mistakes }), 900);
    }
  }

  private react(ev: CheckoutEvent) {
    switch (ev.t) {
      case 'beep':
      case 'rung':
        audio.play('beep');
        haptic('tap');
        this.flash = ev.uid;
        return;
      case 'scale':
        return audio.play('scale');
      case 'key':
        return audio.play('key');
      case 'total':
        return audio.play('total');
      case 'drawer':
        return audio.play('drawer');
      case 'coin':
        return audio.play(ev.cents >= 100 ? 'bill' : 'coin');
      case 'card':
        return audio.play('card');
      case 'approved':
        return audio.play('approved');
      case 'paid':
        haptic('coin');
        return audio.play('paid');
      case 'done':
        haptic('done');
        return audio.play('done');
      case 'oops':
        audio.play('oops');
        haptic('oops');
        return this.toast(ev.message, ev.penalty);
    }
  }

  private toast(message: string, penalty: number) {
    const box = this.el.querySelector<HTMLElement>('.toast')!;
    const showPen = this.opts.mode !== 'practice' && penalty > 0;
    box.innerHTML = `<span>${esc(message)}</span>${showPen ? `<b>+${penalty}s</b>` : ''}`;
    box.hidden = false;
    box.classList.remove('shake');
    void box.offsetWidth;
    box.classList.add('shake');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (box.hidden = true), 2600);
  }

  private tickClock(fixed?: number) {
    const clock = this.el.querySelector<HTMLElement>('.clock');
    if (!clock) return;
    const ms = (this.opts.clockOffset ?? 0) + (fixed ?? this.elapsed());
    clock.textContent = formatTime(ms);
    const pen = (this.opts.penaltyOffset ?? 0) + this.s.penalty;
    const penEl = this.el.querySelector<HTMLElement>('.pen')!;
    const txt = pen > 0 ? `+${pen}s` : '';
    if (penEl.textContent !== txt) penEl.textContent = txt;
  }

  // --- rendering -------------------------------------------------------------

  private render() {
    const s = this.s;
    this.el.dataset.stage = s.stage;
    patch(this.el.querySelector<HTMLElement>('.bubble')!, this.bubble());
    this.renderRegister();
    patch(this.el.querySelector<HTMLElement>('.panel')!, this.panel());
    patch(this.el.querySelector<HTMLElement>('.hint')!, esc(this.hintText()));
    const book = this.el.querySelector<HTMLElement>('.book')!;
    book.hidden = !this.bookOpen;
    if (this.bookOpen) patch(book, this.codeBook());
    if (this.flash) {
      const line = this.el.querySelector<HTMLElement>(`.reg-line[data-uid="${this.flash}"]`);
      line?.classList.add('new');
      this.el.querySelector('.work')?.classList.remove('laser');
      void (this.el.querySelector('.work') as HTMLElement | null)?.offsetWidth;
      this.el.querySelector('.work')?.classList.add('laser');
      this.flash = null;
    }
  }

  private bubble(): string {
    const s = this.s;
    const c = s.customer;
    const whole = LEVELS[c.level].wholeDollars;
    switch (s.stage) {
      case 'scan':
      case 'plu':
      case 'qty':
        return esc(c.hello);
      case 'tender':
        return c.pay.kind === 'cash'
          ? `<span>I'll pay with cash!</span><span class="bubble-money">${c.pay.tender.map((b) => moneyArt(b, 52)).join('')}</span>`
          : `<span>I'll pay with my card!</span><span class="bubble-money">${cardArt(64)}</span>`;
      case 'cash-take':
        return c.pay.kind === 'cash' ? `Here's ${fmt(sum(c.pay.tender), whole)}!` : '';
      case 'change':
        return 'Can I have my change, please?';
      case 'card-insert':
        return "Here's my card.";
      case 'card-cashback':
        return c.pay.kind === 'card' && c.pay.cashback > 0 ? `<b class="ask">${fmt(c.pay.cashback, true)} cash back, please!</b>` : '<b class="ask">No cash back, thanks!</b>';
      case 'card-pin':
        return 'Typing my secret PIN… 🤫';
      case 'cashback-give':
        return `Can I have my ${fmt(s.cashback ?? 0, true)}?`;
      case 'receipt':
        return 'Thank you! Can I have my receipt?';
      case 'done':
        return 'Bye-bye! See you soon! 👋';
    }
  }

  private renderRegister() {
    const s = this.s;
    const rules = LEVELS[s.customer.level];
    const whole = rules.wholeDollars;
    const lines = s.scanned
      .map((uid) => {
        const it = itemByUid(s, uid)!;
        const l = lineText(it, whole);
        return `<div class="reg-line" data-uid="${uid}"><span class="ln-name">${esc(l.name)}${l.detail ? `<small>${esc(l.detail)}</small>` : ''}</span><span class="ln-price">${l.price}</span></div>`;
      })
      .join('');
    const linesEl = this.el.querySelector<HTMLElement>('.reg-lines')!;
    if (patch(linesEl, lines || '<div class="reg-empty">Welcome to Capy Mart!</div>')) linesEl.scrollTop = linesEl.scrollHeight;
    const totalled = !['scan', 'plu', 'qty'].includes(s.stage);
    const rows: string[] = [
      `<div class="sum-row big"><span>${totalled ? 'TOTAL' : 'SUBTOTAL'}</span><b data-total="${totalled ? s.customer.total : ''}">${fmt(totalled ? s.customer.total : subtotal(s), whole)}</b></div>`,
    ];
    if (s.taken > 0) {
      rows.push(`<div class="sum-row"><span>CASH</span><b data-cash="${s.taken}">${fmt(s.taken, whole)}</b></div>`);
      const due = changeDue(s);
      rows.push(
        `<div class="sum-row change"><span>CHANGE</span><b data-change="${rules.showChange ? due : ''}">${rules.showChange || s.stage === 'receipt' || s.stage === 'done' ? fmt(due, whole) : '?'}</b></div>`,
      );
    }
    if (s.customer.pay.kind === 'card' && ['card-pin', 'cashback-give', 'receipt', 'done'].includes(s.stage)) {
      rows.push(`<div class="sum-row"><span>CARD</span><b>${s.stage === 'card-pin' ? '…' : '✓ PAID'}</b></div>`);
      if ((s.cashback ?? 0) > 0) rows.push(`<div class="sum-row change"><span>CASH BACK</span><b data-change="${s.cashback}">${fmt(s.cashback ?? 0, true)}</b></div>`);
    }
    patch(this.el.querySelector<HTMLElement>('.reg-sum')!, rows.join(''));
  }

  private panel(): string {
    const s = this.s;
    const rules = LEVELS[s.customer.level];
    switch (s.stage) {
      case 'scan': {
        const belt = beltItems(s);
        const tiles = belt
          .map((it) => {
            const p = PRODUCT[it.product];
            const tag =
              p.kind === 'packaged'
                ? barcode(p.upc, 58)
                : `<span class="sticker${rules.showSticker ? '' : ' blank'}" data-plu="${rules.showSticker ? p.plu : ''}">${rules.showSticker ? p.plu : '?'}</span>`;
            return `<button class="tile ${p.kind}" data-act="scan" data-uid="${it.uid}" data-key="t-${it.uid}" aria-label="${esc(p.name)}">
              <span class="tile-art">${it.weight === null && it.qty > 1 ? cluster(it.product, it.qty, 54) : productArt(it.product, 54)}</span>
              <span class="tile-name">${esc(p.name)}</span>
              ${tag}
            </button>`;
          })
          .join('');
        return `<div class="belt-wrap"><div class="belt">${tiles || '<div class="belt-empty">✨ The belt is empty!</div>'}</div></div>
          <button class="big-btn total-btn${belt.length ? '' : ' ready'}" data-act="total" data-key="total">TOTAL</button>`;
      }
      case 'plu':
      case 'qty': {
        const it = itemByUid(s, s.focus)!;
        const p = PRODUCT[it.product] as Produce;
        const isQty = s.stage === 'qty';
        const shown = isQty || it.weight === null ? countRow(it.product, it.qty, it.qty > 2 ? 46 : 60) : productArt(it.product, 84);
        const read = it.weight !== null ? `${(it.weight / 100).toFixed(2)} lb` : '— each —';
        const sticker = rules.showSticker
          ? `<span class="sticker big" data-plu="${p.plu}">${p.plu}</span>`
          : `<button class="book-btn" data-act="book" data-key="book">📖 Code book</button>`;
        const slots = isQty ? s.entry || '_' : (s.entry + '____').slice(0, 4).split('').join(' ');
        return `<div class="scale-panel${isQty ? ' qty' : ''}">
          <div class="scale">
            <div class="scale-item">${shown}</div>
            <div class="scale-plate"><span class="scale-read">${read}</span></div>
            <div class="scale-name">${esc(p.name)} ${isQty ? '' : sticker}</div>
          </div>
          <div class="keypad-side">
            <div class="entry"><span class="entry-label">${isQty ? `How many ${esc(p.many)}?` : 'PLU code'}</span><span class="entry-val" data-entry="${esc(s.entry)}">${esc(slots)}</span></div>
            <div class="keypad">
              ${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => `<button class="key" data-act="key" data-d="${d}" data-key="k${d}">${d}</button>`).join('')}
              <button class="key fn" data-act="backspace" aria-label="Delete" data-key="kb">⌫</button>
              <button class="key" data-act="key" data-d="0" data-key="k0">0</button>
              <button class="key enter" data-act="enter" data-key="ke">ENTER</button>
            </div>
            <button class="link-btn" data-act="cancel">↩ Back to the belt</button>
          </div>
        </div>`;
      }
      case 'tender':
        return `<div class="pay-panel">
          <p class="pay-q">How are they paying?</p>
          <div class="pay-btns">
            <button class="big-btn cash" data-act="tender" data-kind="cash" data-key="cash">💵 CASH</button>
            <button class="big-btn card" data-act="tender" data-kind="card" data-key="card">💳 CARD</button>
          </div>
        </div>`;
      case 'cash-take': {
        const tender = s.customer.pay.kind === 'cash' ? s.customer.pay.tender : [];
        return `<div class="pay-panel">
          <button class="hand-money" data-act="take" data-key="take">
            <span class="money-stack">${tender.map((b) => moneyArt(b, 120)).join('')}</span>
            <span class="hand-label">Take the ${fmt(sum(tender), rules.wholeDollars)}</span>
          </button>
        </div>`;
      }
      case 'change':
      case 'cashback-give':
        return this.drawer();
      case 'card-insert':
        return `<div class="reader-panel">
          ${this.reader('<span class="rs-big">INSERT CARD</span><span class="rs-small">Total ' + fmt(s.customer.total, rules.wholeDollars) + '</span>')}
          <button class="hand-card" data-act="insert" data-key="insert">${cardArt(130)}<span class="hand-label">Put the card in the reader</span></button>
        </div>`;
      case 'card-cashback': {
        const opts = rules.cashback;
        return `<div class="reader-panel">
          ${this.reader(
            `<span class="rs-big">CASH BACK?</span><div class="cb-grid">${opts
              .map(
                (c) => `<button class="cb-btn" data-act="cashback" data-cents="${c}" data-key="cb${c}">${c === 0 ? 'No' : fmt(c, true)}</button>`,
              )
              .join('')}</div>`,
          )}
        </div>`;
      }
      case 'card-pin':
        return `<div class="reader-panel">${this.reader('<span class="rs-big">ENTER PIN</span><span class="pin-dots"><i></i><i></i><i></i><i></i></span>')}</div>`;
      case 'receipt':
        return `<div class="pay-panel">
          <button class="hand-receipt" data-act="receipt" data-key="receipt">${receiptArt(110)}<span class="hand-label">Hand over the receipt</span></button>
        </div>`;
      case 'done':
        return `<div class="pay-panel done-panel"><div class="done-burst">⭐ Checked out! ⭐</div></div>`;
    }
  }

  private reader(screen: string): string {
    return `<div class="reader"><div class="reader-screen">${screen}</div><div class="reader-keys">${'123456789*0#'
      .split('')
      .map((k) => `<i>${k}</i>`)
      .join('')}</div><div class="reader-slot"></div></div>`;
  }

  private drawer(): string {
    const s = this.s;
    const rules = LEVELS[s.customer.level];
    const whole = rules.wholeDollars;
    const isChange = s.stage === 'change';
    const target = trayTarget(s);
    const showDue = !isChange || rules.showChange;
    const giving = sum(s.tray);
    const tray = s.tray
      .map((c, i) => `<button class="tray-piece" data-act="remove" data-i="${i}" aria-label="Take back ${pieceLabel(c)}">${moneyArt(c, 58)}</button>`)
      .join('');
    const pieces = DRAWER.filter((c) => !whole || c >= 100);
    const bills = pieces.filter((c) => c >= 100);
    const coins = pieces.filter((c) => c < 100);
    const btn = (c: number) =>
      `<button class="drawer-slot ${c >= 100 ? 'bill' : 'coin'}" data-act="add" data-cents="${c}" data-key="d${c}" aria-label="${pieceLabel(c)}">${moneyArt(c, 74)}</button>`;
    return `<div class="drawer-panel">
      <div class="drawer-head">
        <span>${isChange ? 'Change' : 'Cash back'}${showDue ? `: <b>${fmt(target, whole)}</b>` : ': <b>?</b>'}</span>
        <span class="giving">Giving <b class="${giving === target ? 'match' : ''}">${fmt(giving, whole)}</b></span>
      </div>
      <div class="tray">${tray || '<span class="tray-empty">Tap the money below to count it out</span>'}</div>
      <div class="drawer">
        <div class="drawer-row bills">${bills.map(btn).join('')}</div>
        ${coins.length ? `<div class="drawer-row coins">${coins.map(btn).join('')}</div>` : ''}
      </div>
      <div class="drawer-actions">
        <button class="small-btn" data-act="clearTray" data-key="clear">Clear</button>
        <button class="big-btn give" data-act="give" data-key="give">Give ${isChange ? 'change' : 'cash'} ✓</button>
      </div>
    </div>`;
  }

  private codeBook(): string {
    return `<div class="book-card" role="dialog" aria-label="Produce code book">
      <div class="book-head"><b>📖 Produce codes</b><button class="hud-btn" data-act="book-close" aria-label="Close the code book">✕</button></div>
      <div class="book-grid">${PRODUCE.map(
        (p) => `<button class="book-row" data-act="book-pick" data-plu="${p.plu}">${productArt(p.id, 40)}<span>${esc(p.name)}</span><b>${p.plu}</b></button>`,
      ).join('')}</div>
    </div>`;
  }

  private hintText(): string {
    const s = this.s;
    const rules = LEVELS[s.customer.level];
    switch (s.stage) {
      case 'scan':
        return beltItems(s).length
          ? 'Tap each item to scan it. Fruit and veggies go on the scale.'
          : "Everything's scanned. Press TOTAL!";
      case 'plu':
        return rules.showSticker ? 'Type the code from the sticker, then press ENTER.' : 'Find the code in the 📖 code book, type it, then ENTER.';
      case 'qty':
        return 'Count them, type how many, then press ENTER.';
      case 'tender':
        return 'What are they holding: cash or a card?';
      case 'cash-take':
        return 'Take the money and put it in the register.';
      case 'change':
        return rules.showChange ? 'Count the change out of the drawer, then give it.' : 'Work out the change, count it out, then give it.';
      case 'card-insert':
        return 'Tap the card to put it in the card reader.';
      case 'card-cashback':
        return 'Do they want cash back? Listen to what they say!';
      case 'card-pin':
        return 'Shh! The customer is typing their PIN.';
      case 'cashback-give':
        return 'Count out their cash back, then give it.';
      case 'receipt':
        return 'Last step: hand them the receipt!';
      case 'done':
        return '';
    }
  }
}
