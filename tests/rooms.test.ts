import { describe, expect, it } from 'vitest';
import { RoomManager, type Conn } from '../server/rooms';
import { PROTOCOL_VERSION, type RoomView, type ServerMsg } from '../shared/protocol';

function conn(id: string) {
  const msgs: ServerMsg[] = [];
  const c: Conn & { msgs: ServerMsg[]; room(): RoomView; last(t: string): ServerMsg | undefined } = {
    id,
    ip: '1.2.3.4',
    msgs,
    send: (m) => msgs.push(m),
    room: () => (msgs.filter((m) => m.t === 'room').pop() as { room: RoomView }).room,
    last: (t) => msgs.filter((m) => m.t === t).pop(),
  };
  return c;
}

function setup() {
  let now = 1_000_000;
  const clock = { advance: (ms: number) => (now += ms) };
  let r = 0;
  const rooms = new RoomManager({ now: () => now, random: () => ((r = (r * 9301 + 49297) % 233280), r / 233280), countdownMs: 3000, dnfMs: 10_000 });
  const a = conn('a');
  const b = conn('b');
  rooms.handle(a, { t: 'create', v: PROTOCOL_VERSION, avatar: 'capy', level: 'hard' });
  const code = a.room().code;
  rooms.handle(b, { t: 'join', v: PROTOCOL_VERSION, code: code.toLowerCase(), avatar: 'capy', level: 'easy' });
  return { rooms, a, b, code, clock };
}

const fin = (timeMs: number, penalty = 0) => ({ timeMs, penalty, mistakes: penalty ? 1 : 0 });

describe('race rooms', () => {
  it('creates and joins with a 4-letter code, never two of the same cashier', () => {
    const { a, b, code } = setup();
    expect(code).toMatch(/^[A-Z]{4}$/);
    const room = b.room();
    expect(room.players).toHaveLength(2);
    expect(room.players[1].avatar).not.toBe('capy');
    expect(room.players[1].level).toBe('easy');
    expect(a.room().you).toBe(0);
    expect(b.room().you).toBe(1);
  });

  it('runs a best-of-3 race: same seed for everyone, fastest total wins', () => {
    const { rooms, a, b } = setup();
    rooms.handle(b, { t: 'start' });
    expect(b.last('error')).toMatchObject({ code: 'not-host' });
    rooms.handle(a, { t: 'start' });
    const r1 = a.room();
    expect(r1.phase).toBe('racing');
    expect(r1.seed).toBe(b.room().seed);
    expect(r1.goAt).toBe(r1.now + 3000);
    rooms.handle(b, { t: 'progress', round: 1, p: 0.5, label: 'Scanning 2/4' });
    expect(a.room().players[1]).toMatchObject({ progress: 0.5, label: 'Scanning 2/4' });
    rooms.handle(a, { t: 'finish', round: 1, finish: fin(30_000, 3) }); // 33 s
    expect(a.room().phase).toBe('racing');
    rooms.handle(b, { t: 'finish', round: 1, finish: fin(32_000) }); // 32 s
    expect(a.room().phase).toBe('round-over');
    expect(a.room().history[0].winner).toBe(1);
    rooms.handle(a, { t: 'next' });
    expect(a.room().round).toBe(2);
    expect(a.room().seed).not.toBe(r1.seed);
    rooms.handle(a, { t: 'finish', round: 2, finish: fin(20_000) });
    rooms.handle(b, { t: 'finish', round: 2, finish: fin(25_000) });
    rooms.handle(a, { t: 'next' });
    rooms.handle(b, { t: 'finish', round: 3, finish: fin(19_000) });
    rooms.handle(a, { t: 'finish', round: 3, finish: fin(21_000) });
    const end = a.room();
    expect(end.phase).toBe('match-over');
    expect(end.players.map((p) => p.wins)).toEqual([1, 2]);
    rooms.handle(a, { t: 'again' });
    expect(a.room().phase).toBe('lobby');
  });

  it('ends a best-of-3 early once someone has won twice', () => {
    const { rooms, a, b } = setup();
    rooms.handle(a, { t: 'start' });
    for (const round of [1, 2]) {
      rooms.handle(a, { t: 'finish', round, finish: fin(10_000) });
      rooms.handle(b, { t: 'finish', round, finish: fin(20_000) });
      if (round === 1) rooms.handle(a, { t: 'next' });
    }
    expect(a.room().phase).toBe('match-over');
  });

  it('ignores a repeated or stale finish', () => {
    const { rooms, a, b } = setup();
    rooms.handle(a, { t: 'start' });
    rooms.handle(a, { t: 'finish', round: 1, finish: fin(10_000) });
    rooms.handle(a, { t: 'finish', round: 1, finish: fin(5_000) });
    rooms.handle(b, { t: 'finish', round: 0, finish: fin(1_000) });
    expect(a.room().players[0].finish?.timeMs).toBe(10_000);
    expect(a.room().players[1].finish).toBeNull();
    rooms.handle(b, { t: 'finish', round: 1, finish: { timeMs: 10, penalty: 0, mistakes: 0 } });
    expect(b.last('error')).toMatchObject({ code: 'bad-request' });
  });

  it('a racer who drops and comes back can still finish; one who never returns is DNF', () => {
    const { rooms, a, b, clock } = setup();
    const token = (b.msgs.find((m) => m.t === 'welcome') as { token: string }).token;
    rooms.handle(a, { t: 'start' });
    rooms.disconnect(b);
    clock.advance(5_000);
    rooms.tick();
    const b2 = conn('b2');
    rooms.handle(b2, { t: 'resume', v: PROTOCOL_VERSION, token });
    rooms.handle(b2, { t: 'finish', round: 1, finish: fin(9_000) });
    rooms.handle(a, { t: 'finish', round: 1, finish: fin(12_000) });
    expect(a.room().history[0].winner).toBe(1);
    rooms.handle(a, { t: 'next' });
    rooms.disconnect(b2);
    rooms.handle(a, { t: 'finish', round: 2, finish: fin(12_000) });
    clock.advance(11_000);
    rooms.tick();
    const r = a.room();
    expect(r.phase).toBe('round-over');
    expect(r.history[1].winner).toBe(0);
  });

  it('turns away wrong codes, full rooms and late joiners', () => {
    const { rooms, a, code } = setup();
    const x = conn('x');
    rooms.handle(x, { t: 'join', v: PROTOCOL_VERSION, code: 'ZZZZ', avatar: 'pip', level: 'normal' });
    expect(x.last('error')).toMatchObject({ code: 'room-not-found' });
    const c = conn('c');
    const d = conn('d');
    rooms.handle(c, { t: 'join', v: PROTOCOL_VERSION, code, avatar: 'pip', level: 'normal' });
    rooms.handle(d, { t: 'join', v: PROTOCOL_VERSION, code, avatar: 'pip', level: 'normal' });
    rooms.handle(x, { t: 'join', v: PROTOCOL_VERSION, code, avatar: 'pip', level: 'normal' });
    expect(x.last('error')).toMatchObject({ code: 'room-full' });
    expect(new Set(a.room().players.map((p) => p.avatar)).size).toBe(4);
    rooms.handle(a, { t: 'start' });
    const late = conn('late');
    rooms.handle(late, { t: 'join', v: PROTOCOL_VERSION, code, avatar: 'pip', level: 'normal' });
    expect(late.last('error')).toMatchObject({ code: 'wrong-phase' });
  });

  it('passes the host job on when the host leaves', () => {
    const { rooms, a, b } = setup();
    rooms.handle(a, { t: 'leave' });
    const r = b.room();
    expect(r.players).toHaveLength(1);
    expect(r.players[0].host).toBe(true);
  });
});
