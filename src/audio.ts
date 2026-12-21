// Sound: a few Capy Club recordings (public/sfx/, shared with Capy Café) plus synthesized
// register sounds (scanner beep, keypad clicks, coins, the card reader). The AudioContext
// is only created after a tap or key press, as phones require.

export type Sfx =
  | 'beep' // scanner
  | 'key' // keypad
  | 'scale'
  | 'tap'
  | 'oops'
  | 'total'
  | 'drawer'
  | 'coin'
  | 'bill'
  | 'card'
  | 'approved'
  | 'paid'
  | 'done'
  | 'arrive'
  | 'count'
  | 'go'
  | 'win'
  | 'join';

/** Recorded sounds (file stem → takes). */
const FILES: Partial<Record<Sfx, { stem: string; takes: number; level: number }>> = {
  tap: { stem: 'tap', takes: 2, level: 0.45 },
  oops: { stem: 'oops', takes: 2, level: 0.6 },
  total: { stem: 'buy', takes: 2, level: 0.6 },
  paid: { stem: 'tip_coins', takes: 2, level: 0.7 },
  arrive: { stem: 'customer_arrive', takes: 2, level: 0.45 },
  win: { stem: 'shift_complete', takes: 2, level: 0.8 },
  join: { stem: 'partner_join', takes: 1, level: 0.6 },
  approved: { stem: 'bell', takes: 1, level: 0.6 },
};

const KEY = 'capymart.muted';

class Audio {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private buffers = new Map<string, AudioBuffer>();
  private unlockListeners = new Set<() => void>();
  muted = false;

  /** The shared AudioContext (music plays through it too), once unlocked by a tap. */
  context(): AudioContext | null {
    return this.ctx;
  }

  onUnlock(fn: () => void) {
    this.unlockListeners.add(fn);
  }

  constructor() {
    try {
      this.muted = localStorage.getItem(KEY) === '1';
    } catch {
      /* ignore */
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem(KEY, m ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  /** Call from tap / key handlers. Safe to call often. */
  unlock(): void {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      if (!this.ctx) this.ctx = new Ctor();
      if (this.ctx.state !== 'running') void this.ctx.resume();
      if (!this.unlocked) {
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
        this.unlocked = true;
        void this.load();
      }
    } catch {
      /* audio is best-effort */
    }
    this.unlockListeners.forEach((f) => f());
  }

  private async load() {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const f of Object.values(FILES)) {
      if (!f) continue;
      for (let i = 1; i <= f.takes; i++) {
        const name = `${f.stem}-${i}`;
        if (this.buffers.has(name)) continue;
        try {
          const res = await fetch(`${import.meta.env.BASE_URL}sfx/${name}.mp3`);
          if (!res.ok) continue;
          const data = await res.arrayBuffer();
          this.buffers.set(name, await ctx.decodeAudioData(data));
        } catch {
          /* fall back to synth */
        }
      }
    }
  }

  play(name: Sfx): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const file = FILES[name];
    if (file) {
      const take = 1 + Math.floor(Math.random() * file.takes);
      const buf = this.buffers.get(`${file.stem}-${take}`) ?? this.buffers.get(`${file.stem}-1`);
      if (buf) return this.sample(buf, file.level);
    }
    this.synth(name);
  }

  private sample(buf: AudioBuffer, level: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    g.gain.value = level;
    src.buffer = buf;
    src.connect(g).connect(ctx.destination);
    src.start();
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number, delay = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    f.type = 'bandpass';
    f.frequency.value = freq;
    g.gain.value = vol;
    src.buffer = buf;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
  }

  private synth(name: Sfx) {
    switch (name) {
      case 'beep':
        return this.tone(2093, 0.11, 'square', 0.09);
      case 'key':
        return this.tone(1320, 0.04, 'triangle', 0.08);
      case 'scale':
        return this.tone(660, 0.08, 'sine', 0.12), this.tone(990, 0.1, 'sine', 0.1, 0.07);
      case 'tap':
        return this.tone(880, 0.05, 'triangle', 0.08);
      case 'oops':
        return this.tone(220, 0.22, 'sawtooth', 0.06, 0, 160);
      case 'total':
        return this.tone(1046, 0.1, 'square', 0.06), this.tone(1568, 0.16, 'square', 0.06, 0.09);
      case 'drawer':
        return this.noise(0.18, 0.5, 700), this.tone(1760, 0.3, 'sine', 0.1, 0.12);
      case 'coin':
        return this.tone(2637, 0.07, 'sine', 0.12), this.tone(3520, 0.12, 'sine', 0.08, 0.04);
      case 'bill':
        return this.noise(0.12, 0.35, 2400);
      case 'card':
        return this.noise(0.1, 0.3, 1200), this.tone(1200, 0.06, 'square', 0.05, 0.1);
      case 'approved':
        return this.tone(1318, 0.12, 'sine', 0.12), this.tone(1760, 0.2, 'sine', 0.12, 0.12);
      case 'paid':
        return [0, 0.06, 0.12].forEach((d) => this.tone(2637 + d * 2000, 0.09, 'sine', 0.1, d));
      case 'done':
        return [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.1, i * 0.09));
      case 'arrive':
        return this.tone(784, 0.1, 'sine', 0.08), this.tone(988, 0.12, 'sine', 0.08, 0.1);
      case 'count':
        return this.tone(880, 0.14, 'square', 0.07);
      case 'go':
        return this.tone(1760, 0.35, 'square', 0.08);
      case 'win':
        return [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.11, i * 0.11));
      case 'join':
        return this.tone(660, 0.1, 'sine', 0.1), this.tone(880, 0.14, 'sine', 0.1, 0.1);
    }
  }
}

export const audio = new Audio();
