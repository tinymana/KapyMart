import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startServer } from '../server/index';
import { PROTOCOL_VERSION, type ServerMsg } from '../shared/protocol';

let server: ReturnType<typeof startServer>;
let port = 0;

beforeAll(async () => {
  server = startServer({ port: 0, quiet: true });
  port = await server.ready;
});
afterAll(async () => {
  await server.stop();
});

function client() {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const msgs: ServerMsg[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  const wait = async (pred: (m: ServerMsg) => boolean) => {
    for (let i = 0; i < 200; i++) {
      const hit = msgs.find(pred);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('timed out');
  };
  return { ws, msgs, wait, open: new Promise((r) => ws.on('open', r)) };
}

describe('room service over real sockets', () => {
  it('answers the health check', async () => {
    const res = await fetch(`http://localhost:${port}/healthz`);
    expect(await res.json()).toMatchObject({ ok: true, service: 'capy-mart-rooms' });
  });

  it('two players can join and start a race', async () => {
    const a = client();
    const b = client();
    await Promise.all([a.open, b.open]);
    a.ws.send(JSON.stringify({ t: 'create', v: PROTOCOL_VERSION, avatar: 'hibi', level: 'easy' }));
    const welcome = (await a.wait((m) => m.t === 'welcome')) as { code: string };
    b.ws.send(JSON.stringify({ t: 'join', v: PROTOCOL_VERSION, code: welcome.code, avatar: 'capy', level: 'hard' }));
    await b.wait((m) => m.t === 'welcome');
    a.ws.send(JSON.stringify({ t: 'start' }));
    const racing = (await b.wait((m) => m.t === 'room' && m.room.phase === 'racing')) as { room: { seed: number } };
    expect(typeof racing.room.seed).toBe('number');
    a.ws.send('not json');
    await a.wait((m) => m.t === 'error');
    a.ws.close();
    b.ws.close();
  });
});
