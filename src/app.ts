// Screens and game flow: title, Open Shop (practice and Beat the Clock), Multiplayer (take
// turns on one device, or race on two devices with a room code), settings and how to play.

import { CHARACTER, CHARACTERS, PRODUCE, type CharacterId } from '../shared/catalog';
import { LEVELS, LEVEL_IDS, makeCustomer, type Level } from '../shared/customer';
import { ROUND_CHOICES, normalizeCode, scoreOf, type Finish, type RoomView } from '../shared/protocol';
import { cartIcon, gearIcon, peopleIcon, productArt, cardArt, moneyArt, receiptArt } from './art';
import { audio } from './audio';
import { music, type Track } from './music';
import { resolveRoomServer } from './config';
import { awake, dismissHomeTip, homeTipWanted, install, installTouchGuards, isIos } from './mobile';
import { RaceClient, type NetStatus } from './net';
import { Register, type CheckoutResult, type RacerView } from './register';
import { formatTime, loadSave, recordBest, writeSave, type SaveData } from './save';
import { asset, esc } from './util';

type Handlers = Record<string, (el: HTMLElement, e: Event) => void>;

interface Seat {
  avatar: CharacterId;
  level: Level;
  wins: number;
}

interface HotRound {
  round: number;
  results: { index: number; finish: Finish }[];
  winner: number | null;
}

const avatarImg = (id: CharacterId, size = 64, cls = 'av') =>
  `<img class="${cls}" src="${asset(`avatar-${id}.webp`)}" alt="${esc(CHARACTER[id].name)}" width="${size}" height="${size}" style="--c:${CHARACTER[id].color}" />`;

const total = (f: Finish) => scoreOf(f);

function randomSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] >>> 1;
}

export class App {
  private save: SaveData = loadSave();
  private screen: HTMLElement | null = null;
  private handlers: Handlers = {};
  private reg: Register | null = null;
  private timers: number[] = [];
  // Online race state.
  private net: RaceClient | null = null;
  private room: RoomView | null = null;
  private onlineView: 'lobby' | 'countdown' | 'register' | 'wait' | 'results' | null = null;
  private raceRound = 0;
  private myFinish: Finish | null = null;

  constructor(private root: HTMLElement) {}

  async start() {
    installTouchGuards();
    this.root.addEventListener('click', (e) => {
      audio.unlock();
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
      if (!t || !this.root.contains(t)) return;
      const h = this.handlers[t.dataset.go!];
      if (h) {
        if (!t.classList.contains('quiet')) audio.play('tap');
        h(t, e);
      }
    });
    document.addEventListener('keydown', () => audio.unlock(), { capture: true });
    install.onChange(() => {
      if (this.screen?.classList.contains('title')) this.title();
    });
    this.title();
  }

  // --- plumbing --------------------------------------------------------------

  private clearTimers() {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(window.setTimeout(fn, ms));
  }

  private stopRegister() {
    this.reg?.destroy();
    this.reg = null;
  }

  private mount(cls: string, html: string, handlers: Handlers = {}) {
    this.stopRegister();
    this.clearTimers();
    document.documentElement.classList.remove('locked');
    this.root.innerHTML = `<div class="screen ${cls}">${html}</div>`;
    music.want(this.trackFor(cls));
    this.screen = this.root.firstElementChild as HTMLElement;
    this.handlers = handlers;
    this.screen.querySelector<HTMLElement>('h1, h2')?.setAttribute('tabindex', '-1');
    window.scrollTo(0, 0);
  }

  /** Title gets the theme, a countdown starts the checkout music, everything else is the lounge tune. */
  private trackFor(cls: string): Track {
    if (cls === 'title') return 'theme';
    if (cls === 'countdown') return 'checkout';
    return 'lobby';
  }

  private playRegister(opts: ConstructorParameters<typeof Register>[1]) {
    music.want(opts.mode === 'practice' ? 'lobby' : 'checkout');
    this.stopRegister();
    this.clearTimers();
    document.documentElement.classList.add('locked');
    this.handlers = {};
    this.reg = new Register(this.root, opts);
    this.screen = this.reg.el;
    awake.on();
  }

  private back(label = 'Back') {
    return `<button class="back-btn" data-go="back" aria-label="${esc(label)}">‹</button>`;
  }

  // --- title -----------------------------------------------------------------

  title() {
    awake.off();
    const tip = homeTipWanted()
      ? `<div class="home-tip"><span>${
          install.canPrompt
            ? 'Play full screen like an app:'
            : isIos()
              ? 'Play full screen: tap Share, then <b>Add to Home Screen</b>.'
              : 'Add Capy Mart to your home screen to play full screen.'
        }</span>${install.canPrompt ? '<button class="small-btn" data-go="install">Install</button>' : ''}<button class="small-btn tip-x" data-go="tipx" aria-label="Hide tip">✕</button></div>`
      : '';
    this.mount(
      'title',
      `<div class="title-bg" style="background-image:url('${asset('title-plate.jpg')}')"></div>
      ${tip}
      <div class="title-col">
        <h1 class="title-logo"><img src="${asset('logo.webp')}" alt="Capy Mart" width="900" height="590" /></h1>
        <div class="title-btns">
          <button class="menu-btn shop" data-go="solo">${cartIcon(34)}<span>OPEN SHOP</span></button>
          <button class="menu-btn multi" data-go="multi">${peopleIcon(34)}<span>MULTIPLAYER</span></button>
          <button class="menu-btn settings" data-go="settings">${gearIcon(32)}<span>SETTINGS</span></button>
        </div>
        <button class="link-btn on-dark" data-go="help">How to play</button>
      </div>`,
      {
        solo: () => this.soloSetup(),
        multi: () => this.multi(),
        settings: () => this.settings(),
        help: () => this.help(() => this.title()),
        install: () => void install.prompt(),
        tipx: () => {
          dismissHomeTip();
          this.title();
        },
      },
    );
  }

  // --- shared pickers -------------------------------------------------------

  private avatarPicker(selected: CharacterId, go = 'pick') {
    return `<div class="av-pick" role="radiogroup" aria-label="Pick your cashier">${CHARACTERS.map(
      (c) => `<button class="av-opt${c.id === selected ? ' on' : ''}" role="radio" aria-checked="${c.id === selected}" data-go="${go}" data-id="${c.id}">${avatarImg(c.id, 64)}<span>${esc(c.name)}</span></button>`,
    ).join('')}</div>`;
  }

  private levelPicker(selected: Level, go = 'level') {
    return `<div class="lv-pick" role="radiogroup" aria-label="Pick a level">${LEVEL_IDS.map((id) => {
      const l = LEVELS[id];
      return `<button class="lv-opt lv-${id}${id === selected ? ' on' : ''}" role="radio" aria-checked="${id === selected}" data-go="${go}" data-id="${id}"><b>${esc(l.name)}</b><small>${esc(l.short)}</small><span>${esc(l.blurb)}</span></button>`;
    }).join('')}</div>`;
  }

  private levelSeg(selected: Level, go: string, index: number) {
    return `<div class="seg" role="radiogroup" aria-label="Level">${LEVEL_IDS.map(
      (id) => `<button class="seg-opt lv-${id}${id === selected ? ' on' : ''}" role="radio" aria-checked="${id === selected}" data-go="${go}" data-id="${id}" data-i="${index}">${LEVELS[id].short}</button>`,
    ).join('')}</div>`;
  }

  // --- Open Shop (solo) ----------------------------------------------------

  soloSetup() {
    const s = this.save;
    const best = s.best[s.level];
    this.mount(
      'menu solo',
      `<header class="menu-head">${this.back()}<h2>Open Shop</h2></header>
      <div class="menu-body">
        <h3>Your cashier</h3>
        ${this.avatarPicker(s.avatar)}
        <h3>Level</h3>
        ${this.levelPicker(s.level)}
        <div class="mode-btns">
          <button class="mode-btn practice" data-go="practice"><b>🧺 Practice</b><span>No clock. Check out customers at your own pace.</span></button>
          <button class="mode-btn clock" data-go="clock"><b>⏱ Beat the Clock</b><span>3 customers in a row.${best ? ` Your best: <strong>${formatTime(best.score)}</strong>` : ' Set a best time!'}</span></button>
        </div>
      </div>`,
      {
        back: () => this.title(),
        pick: (el) => {
          s.avatar = el.dataset.id as CharacterId;
          writeSave(s);
          this.soloSetup();
        },
        level: (el) => {
          s.level = el.dataset.id as Level;
          writeSave(s);
          this.soloSetup();
        },
        practice: () => this.practice(1),
        clock: () => this.clockRun(1, 0, 0, 0),
      },
    );
  }

  private practice(n: number) {
    // ?seed=123 picks the first practice customer (website screenshots, bug reports).
    const fixed = Number(new URLSearchParams(location.search).get('seed'));
    const seed = n === 1 && Number.isInteger(fixed) && fixed > 0 ? fixed : randomSeed();
    const customer = makeCustomer(seed, this.save.level, [this.save.avatar]);
    this.playRegister({
      customer,
      mode: 'practice',
      title: `Practice · Customer ${n}`,
      onQuit: () => this.soloSetup(),
      onDone: (r) => {
        this.save.served++;
        writeSave(this.save);
        this.mount(
          'menu between',
          `<div class="between-card">
            ${avatarImg(customer.who, 96)}
            <h2>Checked out! 🎉</h2>
            <p>${esc(CHARACTER[customer.who].name)} is happy. ${r.mistakes === 0 ? 'Not a single slip!' : `${r.mistakes} oops${r.mistakes === 1 ? '' : 'es'}, and you fixed ${r.mistakes === 1 ? 'it' : 'them all'}.`}</p>
            <p class="fineprint">Customers served on this device: <b>${this.save.served}</b></p>
            <div class="row-btns">
              <button class="small-btn" data-go="done">Done</button>
              <button class="big-btn go" data-go="next">Next customer ▶</button>
            </div>
          </div>`,
          { done: () => this.soloSetup(), next: () => this.practice(n + 1) },
        );
      },
    });
  }

  private clockRun(n: number, timeSoFar: number, penSoFar: number, mistakes: number) {
    const level = this.save.level;
    const go = () => {
      const customer = makeCustomer(randomSeed(), level, [this.save.avatar]);
      this.playRegister({
        customer,
        mode: 'clock',
        title: `Customer ${n} of 3`,
        clockOffset: timeSoFar,
        penaltyOffset: penSoFar,
        onQuit: () => this.soloSetup(),
        onDone: (r) => {
          const t = timeSoFar + r.timeMs;
          const p = penSoFar + r.penalty;
          const m = mistakes + r.mistakes;
          if (n < 3) return this.clockRun(n + 1, t, p, m);
          this.clockResult(level, { timeMs: t, penalty: p, mistakes: m });
        },
      });
    };
    if (n === 1) this.countdown('Beat the Clock', `3 customers · ${LEVELS[level].name}`, Date.now() + 3000, go);
    else go();
  }

  private clockResult(level: Level, f: Finish) {
    const score = total(f);
    const isBest = recordBest(this.save, level, score);
    const best = this.save.best[level]!;
    if (isBest) audio.play('win');
    this.mount(
      'menu result',
      `<div class="between-card">
        ${avatarImg(this.save.avatar, 96)}
        <h2>${isBest ? '🏆 New best time!' : 'Shift done!'}</h2>
        <div class="score-big">${formatTime(score)}</div>
        <p>${formatTime(f.timeMs)} checking out${f.penalty ? ` + ${f.penalty}s for ${f.mistakes} slip${f.mistakes === 1 ? '' : 's'}` : ', no slips'}.</p>
        <p class="fineprint">${esc(LEVELS[level].name)} best: <b>${formatTime(best.score)}</b></p>
        <div class="row-btns">
          <button class="small-btn" data-go="done">Done</button>
          <button class="big-btn go" data-go="again">Try again ▶</button>
        </div>
      </div>`,
      { done: () => this.soloSetup(), again: () => this.clockRun(1, 0, 0, 0) },
    );
  }

  /** Full-screen 3-2-1-GO that lands on `goAt` (local ms). */
  private countdown(title: string, sub: string, goAt: number, then: () => void, extra = '') {
    this.mount(
      'countdown',
      `<div class="cd-card"><p class="cd-title">${esc(title)}</p><p class="cd-sub">${esc(sub)}</p>${extra}<div class="cd-num" aria-live="assertive"></div></div>`,
      {},
    );
    awake.on();
    const num = this.screen!.querySelector<HTMLElement>('.cd-num')!;
    let last = '';
    const step = () => {
      const left = goAt - Date.now();
      const label = left > 2000 ? '3' : left > 1000 ? '2' : left > 0 ? '1' : 'GO!';
      if (label !== last) {
        last = label;
        num.textContent = label;
        num.classList.remove('pop');
        void num.offsetWidth;
        num.classList.add('pop');
        audio.play(label === 'GO!' ? 'go' : 'count');
      }
      if (left <= -350) return then();
      this.later(50, step);
    };
    if (goAt - Date.now() > 3000) this.later(goAt - Date.now() - 3000, step);
    else step();
  }

  // --- Multiplayer: menu --------------------------------------------------------

  multi() {
    this.mount(
      'menu multi',
      `<header class="menu-head">${this.back()}<h2>Multiplayer</h2></header>
      <div class="menu-body">
        <p class="lede">Race to check out the same customer. Fastest checkout wins the round! Slips like a wrong code or wrong change add seconds.</p>
        <div class="mode-btns">
          <button class="mode-btn turns" data-go="turns"><b>📱 Take turns</b><span>One phone or tablet. Pass it back and forth: everyone checks out the same customer.</span></button>
          <button class="mode-btn online" data-go="online"><b>⚡ Race at the same time</b><span>Each player on their own phone or tablet. Make a room and share the 4-letter code.</span></button>
        </div>
      </div>`,
      { back: () => this.title(), turns: () => this.hotSetup(), online: () => this.onlineSetup() },
    );
  }

  // --- Take turns (one device) --------------------------------------------

  private hot: { seats: Seat[]; rounds: number; history: HotRound[] } = {
    seats: [
      { avatar: 'capy', level: 'normal', wins: 0 },
      { avatar: 'hibi', level: 'easy', wins: 0 },
    ],
    rounds: 3,
    history: [],
  };

  private hotSetup() {
    const h = this.hot;
    if (h.seats[0].avatar !== this.save.avatar && !h.seats.some((s) => s.avatar === this.save.avatar)) h.seats[0].avatar = this.save.avatar;
    const rows = h.seats
      .map(
        (s, i) => `<div class="hot-row">
          <button class="av-cycle" data-go="cycle" data-i="${i}" aria-label="Change player ${i + 1}'s cashier">${avatarImg(s.avatar, 56)}<span>${esc(CHARACTER[s.avatar].name)}</span></button>
          ${this.levelSeg(s.level, 'hotlevel', i)}
          ${h.seats.length > 2 ? `<button class="small-btn x" data-go="remove" data-i="${i}" aria-label="Remove player">✕</button>` : ''}
        </div>`,
      )
      .join('');
    this.mount(
      'menu hot',
      `<header class="menu-head">${this.back()}<h2>Take turns</h2></header>
      <div class="menu-body">
        <h3>Players</h3>
        <p class="fineprint">Tap a picture to change cashier. Each player picks their own level, so grown-ups can play Hard against kids on Easy.</p>
        <div class="hot-list">${rows}</div>
        ${h.seats.length < 4 ? '<button class="small-btn add" data-go="add">＋ Add a player</button>' : ''}
        <h3>Rounds</h3>
        ${this.roundsSeg(h.rounds, 'rounds')}
        <button class="big-btn go wide" data-go="start">Start the race ▶</button>
      </div>`,
      {
        back: () => this.multi(),
        cycle: (el) => {
          const i = Number(el.dataset.i);
          const taken = new Set(h.seats.map((s) => s.avatar));
          const ids = CHARACTERS.map((c) => c.id);
          let k = ids.indexOf(h.seats[i].avatar);
          for (let n = 0; n < ids.length; n++) {
            k = (k + 1) % ids.length;
            if (!taken.has(ids[k])) break;
          }
          h.seats[i].avatar = ids[k];
          this.hotSetup();
        },
        hotlevel: (el) => {
          h.seats[Number(el.dataset.i)].level = el.dataset.id as Level;
          this.hotSetup();
        },
        add: () => {
          const free = CHARACTERS.find((c) => !h.seats.some((s) => s.avatar === c.id))!;
          h.seats.push({ avatar: free.id, level: 'normal', wins: 0 });
          this.hotSetup();
        },
        remove: (el) => {
          h.seats.splice(Number(el.dataset.i), 1);
          this.hotSetup();
        },
        rounds: (el) => {
          h.rounds = Number(el.dataset.n);
          this.hotSetup();
        },
        start: () => {
          h.history = [];
          h.seats.forEach((s) => (s.wins = 0));
          this.hotRound(1);
        },
      },
    );
  }

  private roundsSeg(selected: number, go: string, disabled = false) {
    return `<div class="seg rounds" role="radiogroup" aria-label="Rounds">${ROUND_CHOICES.map(
      (n) => `<button class="seg-opt${n === selected ? ' on' : ''}" role="radio" aria-checked="${n === selected}" data-go="${go}" data-n="${n}" ${disabled ? 'disabled' : ''}>${n === 1 ? '1 round' : `Best of ${n}`}</button>`,
    ).join('')}</div>`;
  }

  private hotRound(round: number) {
    const seed = randomSeed();
    const results: HotRound['results'] = [];
    const turn = (i: number) => {
      if (i >= this.hot.seats.length) return this.hotRoundOver(round, results);
      const seat = this.hot.seats[i];
      const name = CHARACTER[seat.avatar].name;
      this.mount(
        'menu pass',
        `<div class="between-card">
          <p class="eyebrow">Round ${round} of ${this.hot.rounds}</p>
          ${avatarImg(seat.avatar, 120, 'av big')}
          <h2>${i === 0 ? `${esc(name)} goes first!` : `Pass to ${esc(name)}!`}</h2>
          <p>${esc(LEVELS[seat.level].name)} level. Everyone gets the same customer.</p>
          ${results.length ? `<p class="fineprint">Time to beat: <b>${formatTime(Math.min(...results.map((r) => total(r.finish))))}</b></p>` : ''}
          <button class="big-btn go wide" data-go="ready">I'm ready! ▶</button>
          <button class="link-btn" data-go="quit">Stop the race</button>
        </div>`,
        {
          ready: () =>
            this.countdown(`${name}'s turn`, `Round ${round} · ${LEVELS[seat.level].name}`, Date.now() + 3000, () => {
              this.playRegister({
                customer: makeCustomer(seed, seat.level),
                mode: 'race',
                title: `Round ${round} · ${name}`,
                onQuit: () => this.hotSetup(),
                onDone: (r: CheckoutResult) => {
                  results.push({ index: i, finish: r });
                  this.hotTurnDone(seat, r, () => turn(i + 1));
                },
              });
            }),
          quit: () => this.hotSetup(),
        },
      );
    };
    turn(0);
  }

  private hotTurnDone(seat: Seat, r: CheckoutResult, next: () => void) {
    this.mount(
      'menu between',
      `<div class="between-card">
        ${avatarImg(seat.avatar, 96)}
        <h2>${esc(CHARACTER[seat.avatar].name)}: ${formatTime(total(r))}</h2>
        <p>${formatTime(r.timeMs)}${r.penalty ? ` + ${r.penalty}s for slips` : ', no slips!'}</p>
        <button class="big-btn go wide" data-go="next">OK ▶</button>
      </div>`,
      { next },
    );
  }

  private hotRoundOver(round: number, results: HotRound['results']) {
    const h = this.hot;
    const scores = results.map((r) => total(r.finish));
    const best = Math.min(...scores);
    const winners = results.filter((r) => total(r.finish) === best);
    const winner = winners.length === 1 ? winners[0].index : null;
    if (winner !== null) h.seats[winner].wins++;
    h.history.push({ round, results, winner });
    const needed = Math.floor(h.rounds / 2) + 1;
    const over = round >= h.rounds || h.seats.some((s) => s.wins >= needed);
    audio.play('win');
    const rows = this.resultRows(
      results.map((r) => ({ avatar: h.seats[r.index].avatar, finish: r.finish, wins: h.seats[r.index].wins, you: false })),
    );
    if (over) return this.matchOver(h.seats.map((s) => ({ avatar: s.avatar, wins: s.wins })), () => this.hotSetup(), () => {
      h.history = [];
      h.seats.forEach((s) => (s.wins = 0));
      this.hotRound(1);
    });
    this.mount(
      'menu results',
      `<div class="between-card wide">
        <p class="eyebrow">Round ${round} of ${h.rounds}</p>
        <h2>${winner !== null ? `${esc(CHARACTER[h.seats[winner].avatar].name)} wins the round! 🏆` : "It's a tie!"}</h2>
        ${rows}
        <button class="big-btn go wide" data-go="next">Next customer ▶</button>
        <button class="link-btn" data-go="quit">Stop the race</button>
      </div>`,
      { next: () => this.hotRound(round + 1), quit: () => this.hotSetup() },
    );
  }

  private resultRows(rows: { avatar: CharacterId; finish: Finish | null; wins: number; you: boolean }[]) {
    const sorted = [...rows].sort((a, b) => (a.finish ? total(a.finish) : Infinity) - (b.finish ? total(b.finish) : Infinity));
    return `<ol class="res-list">${sorted
      .map(
        (r, i) => `<li class="res-row${i === 0 && r.finish ? ' first' : ''}${r.you ? ' you' : ''}">
          <span class="res-place">${r.finish ? ['🥇', '🥈', '🥉', '4'][i] : '–'}</span>
          ${avatarImg(r.avatar, 44)}
          <span class="res-name">${esc(CHARACTER[r.avatar].name)}${r.you ? ' (you)' : ''}</span>
          <span class="res-time">${r.finish ? `<b>${formatTime(total(r.finish))}</b><small>${r.finish.penalty ? `+${r.finish.penalty}s slips` : 'no slips'}</small>` : '<b>—</b><small>didn’t finish</small>'}</span>
          <span class="res-wins" aria-label="${r.wins} round wins">${'🏆'.repeat(r.wins) || '·'}</span>
        </li>`,
      )
      .join('')}</ol>`;
  }

  private matchOver(seats: { avatar: CharacterId; wins: number; you?: boolean }[], done: () => void, again: (() => void) | null, note = '') {
    const most = Math.max(...seats.map((s) => s.wins));
    const champs = seats.filter((s) => s.wins === most);
    audio.play('win');
    this.mount(
      'menu results match',
      `<div class="between-card wide">
        <div class="trophy">🏆</div>
        <h2>${champs.length === 1 ? `${esc(CHARACTER[champs[0].avatar].name)} is the Champion Cashier!` : "It's a tie! Everyone's a champion!"}</h2>
        <div class="champs">${champs.map((c) => avatarImg(c.avatar, 110, 'av big')).join('')}</div>
        <ol class="res-list">${[...seats]
          .sort((a, b) => b.wins - a.wins)
          .map((s) => `<li class="res-row${s.you ? ' you' : ''}">${avatarImg(s.avatar, 40)}<span class="res-name">${esc(CHARACTER[s.avatar].name)}${s.you ? ' (you)' : ''}</span><span class="res-wins">${'🏆'.repeat(s.wins) || '·'}</span></li>`)
          .join('')}</ol>
        ${note}
        <div class="row-btns">
          <button class="small-btn" data-go="done">Done</button>
          ${again ? '<button class="big-btn go" data-go="again">Race again ▶</button>' : ''}
        </div>
      </div>`,
      { done, again: again ?? (() => {}) },
    );
  }

  // --- Race at the same time (online) -------------------------------------

  private onlineSetup() {
    const s = this.save;
    this.mount(
      'menu online',
      `<header class="menu-head">${this.back()}<h2>Race at the same time</h2></header>
      <div class="menu-body">
        <h3>Your cashier</h3>
        ${this.avatarPicker(s.avatar)}
        <h3>Your level</h3>
        ${this.levelPicker(s.level)}
        <div class="mode-btns">
          <button class="mode-btn make" data-go="make"><b>🏪 Make a room</b><span>You'll get a 4-letter code to share.</span></button>
          <div class="join-box">
            <label for="code"><b>🔑 Join a room</b></label>
            <div class="join-row">
              <input id="code" class="code-input" inputmode="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="4" size="4" placeholder="ABCD" aria-label="Room code" />
              <button class="big-btn go" data-go="join">Join</button>
            </div>
          </div>
        </div>
      </div>`,
      {
        back: () => this.multi(),
        pick: (el) => {
          s.avatar = el.dataset.id as CharacterId;
          writeSave(s);
          this.onlineSetup();
        },
        level: (el) => {
          s.level = el.dataset.id as Level;
          writeSave(s);
          this.onlineSetup();
        },
        make: () => void this.connect((c) => c.create(s.avatar, s.level)),
        join: () => {
          const input = this.screen!.querySelector<HTMLInputElement>('#code')!;
          const code = normalizeCode(input.value);
          if (code.length !== 4) {
            input.focus();
            input.classList.add('bad');
            return;
          }
          void this.connect((c) => c.join(code, s.avatar, s.level));
        },
      },
    );
    const input = this.screen!.querySelector<HTMLInputElement>('#code')!;
    input.addEventListener('input', () => {
      input.value = normalizeCode(input.value);
      input.classList.remove('bad');
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.handlers.join(input, e);
    });
  }

  private message(title: string, body: string, back: () => void, cls = '') {
    this.mount(
      `menu message ${cls}`,
      `<div class="between-card"><h2>${title}</h2>${body}<button class="big-btn go wide" data-go="ok">OK</button></div>`,
      { ok: back },
    );
  }

  private async connect(then: (c: RaceClient) => void) {
    const cfg = await resolveRoomServer();
    if (!cfg.url) {
      const why =
        cfg.problem === 'insecure'
          ? 'This page is on https, so the room service needs a wss:// address.'
          : cfg.problem === 'invalid'
            ? "The room service address doesn't look right."
            : 'The room service for racing on two devices isn’t switched on yet.';
      return this.message(
        'Online rooms aren’t set up yet',
        `<p>${why}</p><p>You can still race on one phone or tablet with <b>Take turns</b>.</p>`,
        () => this.multi(),
      );
    }
    this.mount('menu connecting', `<div class="between-card"><div class="spinner" aria-hidden="true"></div><h2>Opening the store…</h2><p class="fineprint">The first race of the day can take up to a minute while the room service wakes up.</p><button class="link-btn" data-go="cancel">Cancel</button></div>`, {
      cancel: () => this.leaveOnline(),
    });
    this.net?.leave();
    this.room = null;
    this.onlineView = null;
    this.raceRound = 0;
    const client = new RaceClient(cfg.url, {
      room: (room) => this.onRoom(room),
      error: (_code, message) => this.onNetError(message),
      closed: (message) => {
        this.net = null;
        this.message('The room closed', `<p>${esc(message)}</p>`, () => this.multi());
      },
      status: (st) => this.onStatus(st),
    });
    this.net = client;
    const ok = await client.connect();
    if (this.net !== client) return;
    if (!ok) {
      client.leave();
      this.net = null;
      return this.message("Can't reach the store", '<p>The room service didn’t answer. Check your internet and try again, or race with <b>Take turns</b>.</p>', () => this.multi());
    }
    then(client);
  }

  private leaveOnline() {
    this.net?.leave();
    this.net = null;
    this.room = null;
    this.onlineView = null;
    awake.off();
    this.multi();
  }

  private onNetError(message: string) {
    if (!this.room) {
      // Couldn't create or join: back to the setup screen with the reason.
      this.net?.leave();
      this.net = null;
      return this.message('Hmm…', `<p>${esc(message)}</p>`, () => this.onlineSetup());
    }
    const bar = document.createElement('div');
    bar.className = 'net-toast';
    bar.textContent = message;
    this.root.appendChild(bar);
    window.setTimeout(() => bar.remove(), 3000);
  }

  private onStatus(st: NetStatus) {
    let banner = this.root.querySelector<HTMLElement>('.net-banner');
    if (st === 'reconnecting') {
      if (!banner) {
        banner = document.createElement('div');
        banner.className = 'net-banner';
        banner.setAttribute('role', 'status');
        this.root.appendChild(banner);
      }
      banner.textContent = 'Reconnecting… keep going, your time still counts!';
    } else banner?.remove();
  }

  private me(room: RoomView) {
    return room.players.find((p) => p.seat === room.you)!;
  }

  private racers(room: RoomView): RacerView[] {
    return room.players.map((p) => ({
      avatar: p.avatar,
      name: CHARACTER[p.avatar].name,
      color: CHARACTER[p.avatar].color,
      progress: p.progress,
      label: p.connected ? p.label : 'Reconnecting…',
      done: !!p.finish,
      you: p.seat === room.you,
    }));
  }

  private onRoom(room: RoomView) {
    const prev = this.room;
    this.room = room;
    if (prev && room.players.length > prev.players.length) audio.play('join');
    switch (room.phase) {
      case 'lobby':
        this.raceRound = 0;
        return this.lobby(room);
      case 'racing': {
        if (room.round !== this.raceRound && room.seed !== null && room.goAt !== null) {
          this.raceRound = room.round;
          this.myFinish = null;
          return this.startOnlineRound(room);
        }
        if (this.onlineView === 'register') this.reg?.setRacers(this.racers(room).filter((r) => !r.you));
        if (this.onlineView === 'wait') this.waitScreen(room);
        return;
      }
      case 'round-over':
      case 'match-over':
        return this.onlineResults(room);
    }
  }

  private lobby(room: RoomView) {
    this.onlineView = 'lobby';
    awake.on();
    const me = this.me(room);
    const host = me.host;
    const rows = room.players
      .map((p) => {
        const mine = p.seat === room.you;
        return `<li class="lobby-row${mine ? ' you' : ''}${p.connected ? '' : ' away'}">
          ${mine ? `<button class="av-cycle" data-go="cycle" aria-label="Change your cashier">${avatarImg(p.avatar, 52)}</button>` : avatarImg(p.avatar, 52)}
          <span class="lobby-name">${esc(CHARACTER[p.avatar].name)}${mine ? ' (you)' : ''}${p.host ? ' <i class="badge">HOST</i>' : ''}${p.connected ? '' : ' <i class="badge away">away</i>'}</span>
          ${mine ? this.levelSeg(p.level, 'mylevel', 0) : `<span class="lv-tag lv-${p.level}">${LEVELS[p.level].short}</span>`}
        </li>`;
      })
      .join('');
    const enough = room.players.filter((p) => p.connected).length >= 2;
    this.mount(
      'menu lobby',
      `<header class="menu-head">${this.back('Leave the room')}<h2>Race room</h2></header>
      <div class="menu-body">
        <div class="code-card">
          <span>Room code</span>
          <b class="room-code" aria-label="Room code ${room.code.split('').join(' ')}">${room.code}</b>
          <small>On the other phone or tablet: Multiplayer → Race at the same time → type this code.</small>
        </div>
        <h3>Cashiers (${room.players.length}/4)</h3>
        <ul class="lobby-list">${rows}</ul>
        <p class="fineprint">Tap your picture to change cashier. Everyone can pick their own level.</p>
        <h3>Rounds</h3>
        ${this.roundsSeg(room.rounds, 'rounds', !host)}
        ${
          host
            ? `<button class="big-btn go wide" data-go="start" ${enough ? '' : 'disabled'}>${enough ? 'Start the race ▶' : 'Waiting for someone to join…'}</button>`
            : '<p class="waiting">Waiting for the host to start the race…</p>'
        }
      </div>`,
      {
        back: () => this.leaveOnline(),
        cycle: () => {
          const taken = new Set(room.players.map((p) => p.avatar));
          const ids = CHARACTERS.map((c) => c.id);
          let k = ids.indexOf(me.avatar);
          for (let n = 0; n < ids.length; n++) {
            k = (k + 1) % ids.length;
            if (!taken.has(ids[k])) break;
          }
          this.save.avatar = ids[k];
          writeSave(this.save);
          this.net?.send({ t: 'profile', avatar: ids[k], level: me.level });
        },
        mylevel: (el) => {
          this.save.level = el.dataset.id as Level;
          writeSave(this.save);
          this.net?.send({ t: 'profile', avatar: me.avatar, level: this.save.level });
        },
        rounds: (el) => this.net?.send({ t: 'rounds', rounds: Number(el.dataset.n) }),
        start: () => this.net?.send({ t: 'start' }),
      },
    );
  }

  private startOnlineRound(room: RoomView) {
    const net = this.net!;
    const me = this.me(room);
    const seed = room.seed!;
    const round = room.round;
    this.onlineView = 'countdown';
    const goLocal = net.toLocal(room.goAt!);
    const faces = room.players.map((p) => avatarImg(p.avatar, 48)).join('');
    this.countdown(`Round ${round} of ${room.rounds}`, `${LEVELS[me.level].name} · same customer for everyone`, goLocal, () => {
      if (!this.net || this.room?.phase !== 'racing' || this.room.round !== round) return;
      this.onlineView = 'register';
      this.playRegister({
        customer: makeCustomer(seed, me.level),
        mode: 'race',
        title: `Round ${round} of ${room.rounds}`,
        onProgress: (p, label) => this.net?.send({ t: 'progress', round, p, label }),
        onQuit: () => this.leaveOnline(),
        onDone: (r) => {
          this.myFinish = r;
          this.net?.finish(round, r);
          if (this.room?.phase === 'racing' && this.room.round === round) this.waitScreen(this.room);
        },
      });
      this.reg!.setRacers(this.racers(this.room).filter((r) => !r.you));
    }, `<div class="cd-faces">${faces}</div>`);
  }

  private waitScreen(room: RoomView) {
    this.onlineView = 'wait';
    const mine = this.myFinish;
    const bars = this.racers(room)
      .map(
        (r) => `<div class="racer big${r.you ? ' you' : ''}${r.done ? ' done' : ''}" style="--c:${r.color}">
          <img src="${asset(`avatar-${r.avatar}.webp`)}" alt="" width="40" height="40" />
          <div class="racer-main"><span class="racer-name">${esc(r.you ? 'You' : r.name)}</span><div class="bar"><i style="width:${Math.round(r.progress * 100)}%"></i></div></div>
          <span class="racer-label">${esc(r.done ? '✓ Done!' : r.label || 'Ready')}</span>
        </div>`,
      )
      .join('');
    const html = `<div class="between-card wide">
        <h2>${mine ? `Done in ${formatTime(total(mine))}!` : 'Done!'}</h2>
        ${mine?.penalty ? `<p>${formatTime(mine.timeMs)} + ${mine.penalty}s for slips</p>` : '<p>No slips!</p>'}
        <p class="fineprint">Waiting for everyone to finish…</p>
        <div class="wait-bars">${bars}</div>
      </div>`;
    if (this.screen?.classList.contains('wait')) {
      const card = this.screen.querySelector('.between-card');
      if (card) card.outerHTML = html;
    } else this.mount('menu wait', html, {});
  }

  private onlineResults(room: RoomView) {
    this.onlineView = 'results';
    const last = room.history[room.history.length - 1];
    const me = this.me(room);
    const rows = this.resultRows(
      room.players.map((p) => ({
        avatar: p.avatar,
        finish: last?.results.find((r) => r.seat === p.seat)?.finish ?? null,
        wins: p.wins,
        you: p.seat === room.you,
      })),
    );
    const winner = last?.winner !== null && last ? room.players.find((p) => p.seat === last.winner) : undefined;
    if (room.phase === 'match-over') {
      return this.matchOver(
        room.players.map((p) => ({ avatar: p.avatar, wins: p.wins, you: p.seat === room.you })),
        () => this.leaveOnline(),
        me.host ? () => this.net?.send({ t: 'again' }) : null,
        `<details class="last-round"><summary>Last round</summary>${rows}</details>${me.host ? '' : '<p class="waiting">The host can start a new race.</p>'}`,
      );
    }
    if (winner?.seat === room.you) audio.play('win');
    this.mount(
      'menu results',
      `<div class="between-card wide">
        <p class="eyebrow">Round ${room.round} of ${room.rounds}</p>
        <h2>${winner ? (winner.seat === room.you ? 'You win the round! 🏆' : `${esc(CHARACTER[winner.avatar].name)} wins the round! 🏆`) : "It's a tie!"}</h2>
        ${rows}
        ${me.host ? '<button class="big-btn go wide" data-go="next">Next customer ▶</button>' : '<p class="waiting">Waiting for the host to call the next customer…</p>'}
        <button class="link-btn" data-go="leave">Leave the room</button>
      </div>`,
      { next: () => this.net?.send({ t: 'next' }), leave: () => this.leaveOnline() },
    );
  }

  // --- settings & help -----------------------------------------------------

  settings() {
    const s = this.save;
    const bests = LEVEL_IDS.map((id) => `<li><span>${esc(LEVELS[id].name)}</span><b>${s.best[id] ? formatTime(s.best[id]!.score) : '—'}</b></li>`).join('');
    this.mount(
      'menu settings',
      `<header class="menu-head">${this.back()}<h2>Settings</h2></header>
      <div class="menu-body">
        <button class="toggle${music.on ? ' on' : ''}" data-go="music" role="switch" aria-checked="${music.on}"><span>🎵 Music</span><i></i></button>
        <button class="toggle${audio.muted ? '' : ' on'}" data-go="sound" role="switch" aria-checked="${!audio.muted}"><span>🔊 Sound effects and buzzes</span><i></i></button>
        <h3>Your cashier</h3>
        ${this.avatarPicker(s.avatar)}
        <h3>Your level</h3>
        ${this.levelPicker(s.level)}
        <h3>Best Beat-the-Clock times</h3>
        <ul class="best-list">${bests}</ul>
        <button class="small-btn" data-go="reset">Reset best times</button>
        <h3>Help</h3>
        <button class="small-btn" data-go="help">How to play</button>
        ${install.canPrompt ? '<button class="small-btn" data-go="install">Install Capy Mart</button>' : ''}
        <p class="fineprint">Capy Mart is a Capy Club game from Tiny Mana Studios. No ads, no accounts. Everything is saved on this device. v${__APP_VERSION__}</p>
      </div>`,
      {
        back: () => this.title(),
        sound: () => {
          audio.setMuted(!audio.muted);
          this.settings();
        },
        music: () => {
          music.setEnabled(!music.on);
          this.settings();
        },
        pick: (el) => {
          s.avatar = el.dataset.id as CharacterId;
          writeSave(s);
          this.settings();
        },
        level: (el) => {
          s.level = el.dataset.id as Level;
          writeSave(s);
          this.settings();
        },
        reset: (el) => {
          if (el.dataset.sure !== '1') {
            el.dataset.sure = '1';
            el.textContent = 'Tap again to reset';
            return;
          }
          s.best = {};
          writeSave(s);
          this.settings();
        },
        help: () => this.help(() => this.settings()),
        install: () => void install.prompt(),
      },
    );
  }

  help(back: () => void) {
    const banana = PRODUCE.find((p) => p.id === 'bananas')!;
    this.mount(
      'menu help',
      `<header class="menu-head">${this.back()}<h2>How to play</h2></header>
      <div class="menu-body">
        <ol class="how">
          <li><span class="how-art">${productArt('milk', 56)}</span><div><b>Scan it</b><p>Tap each item on the belt. Beep! It goes on the receipt.</p></div></li>
          <li><span class="how-art">${productArt('bananas', 56)}<span class="sticker">${banana.plu}</span></span><div><b>Type the code</b><p>Fruit and veggies go on the scale. Type the 4-digit code from the sticker, then ENTER. If they're sold by the piece, count them too.</p></div></li>
          <li><span class="how-art total-mini">TOTAL</span><div><b>Press TOTAL</b><p>When the belt is empty, press TOTAL and see how they're paying.</p></div></li>
          <li><span class="how-art">${moneyArt(2000, 70)}</span><div><b>Cash? Make change</b><p>Take their money, then tap bills and coins in the drawer until you're giving the right change.</p></div></li>
          <li><span class="how-art">${cardArt(70)}</span><div><b>Card? Use the reader</b><p>Put the card in, pick the cash back they ask for, wait for their PIN, then count out any cash back.</p></div></li>
          <li><span class="how-art">${receiptArt(44)}</span><div><b>Receipt!</b><p>Hand over the receipt. Done!</p></div></li>
        </ol>
        <h3>Racing</h3>
        <p>Everyone checks out the same customer. The fastest checkout wins the round. Every slip (a wrong code, wrong count, wrong change or pressing TOTAL too early) adds 1 to 3 seconds to your time.</p>
        <h3>Levels</h3>
        <ul class="levels-help">${LEVEL_IDS.map((id) => `<li><b>${esc(LEVELS[id].name)}</b> (${LEVELS[id].short}): ${esc(LEVELS[id].blurb)}</li>`).join('')}</ul>
        <p class="fineprint">Keyboard: type the code with the number keys, Enter, Backspace. T presses TOTAL.</p>
      </div>`,
      { back },
    );
  }
}

declare const __APP_VERSION__: string;
