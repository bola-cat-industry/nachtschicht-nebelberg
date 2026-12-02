// Integration tests for the access key, room lock and kick. They start the real
// server on a free port and talk to it over WebSocket. Run with: npm test
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'test-key-123';

let port;
let server;
let roomCounter = 0;
const openSockets = new Set();

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port: p } = srv.address();
      srv.close(() => resolve(p));
    });
    srv.on('error', reject);
  });
}

before(async () => {
  port = await freePort();
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), GAME_KEY: KEY },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/ice-config?key=${KEY}`);
      if (res.ok) return;
    } catch {
      // Not up yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server did not start');
});

after(() => {
  for (const ws of openSockets) ws.terminate();
  server.kill('SIGTERM');
});

function newRoomCode() {
  return `T${String(++roomCounter).padStart(3, '0')}`;
}

// Small test client that records every message the server sends.
async function connect(key = KEY) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${key === null ? '' : `?key=${key}`}`);
  openSockets.add(ws);
  const messages = [];
  ws.on('message', (raw) => messages.push(JSON.parse(raw.toString())));
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
    ws.once('unexpected-response', (_req, res) => reject(new Error(`HTTP ${res.statusCode}`)));
  });
  const client = {
    ws,
    messages,
    send: (type, extra = {}) => ws.send(JSON.stringify({ type, ...extra })),
    last: (type) => [...messages].reverse().find((m) => m.type === type),
    async waitFor(predicate, label) {
      for (let i = 0; i < 60; i++) {
        const hit = messages.find(predicate);
        if (hit) return hit;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error(`Timed out waiting for ${label}`);
    },
    close: () => ws.close(),
  };
  return client;
}

// Close code of a socket, or 'still open' if the server does not close it in time.
function closeCode(ws, ms = 3000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve('still open'), ms);
    ws.once('close', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

async function join(room, name, clientId, key = KEY) {
  const c = await connect(key);
  c.send('join_room', { roomCode: room, name, clientId });
  const result = await c.waitFor((m) => m.type === 'welcome' || m.type === 'error', 'welcome or error');
  return { c, result };
}

describe('access key', () => {
  test('rejects a connection without key', async () => {
    await assert.rejects(connect(null), /HTTP 401/);
  });

  test('rejects a connection with the wrong key', async () => {
    await assert.rejects(connect('wrong'), /HTTP 401/);
  });

  test('accepts a connection with the right key', async () => {
    const c = await connect();
    c.close();
  });

  test('page itself stays reachable without key', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  });
});

describe('joining', () => {
  test('strips markup characters from names', async () => {
    const { c } = await join(newRoomCode(), '<img src=x onerror=alert(1)>', 'client-name-0001');
    const state = await c.waitFor((m) => m.type === 'room_state', 'room_state');
    assert.doesNotMatch(state.players[0].name, /[<>&"'`]/);
    c.close();
  });

  test('rejects malformed room codes', async () => {
    const { result } = await join('../BAD', 'Max', 'client-room-0001');
    assert.equal(result.type, 'error');
  });

  test('first player is host', async () => {
    const { c, result } = await join(newRoomCode(), 'Host', 'client-host-0001');
    assert.equal(result.isHost, true);
    c.close();
  });
});

describe('room lock', () => {
  test('only the host can lock', async () => {
    const room = newRoomCode();
    const host = await join(room, 'Host', 'client-lock-h001');
    const guest = await join(room, 'Gast', 'client-lock-g001');
    guest.c.send('lock_room', { locked: true });
    await new Promise((r) => setTimeout(r, 300));
    assert.notEqual(host.c.last('room_state')?.locked, true);
    host.c.close();
    guest.c.close();
  });

  test('a locked room refuses newcomers but lets members back in', async () => {
    const room = newRoomCode();
    const host = await join(room, 'Host', 'client-lock-h002');
    const guest = await join(room, 'Gast', 'client-lock-g002');

    host.c.send('lock_room', { locked: true });
    await host.c.waitFor((m) => m.type === 'room_state' && m.locked === true, 'locked state');

    const stranger = await join(room, 'Fremder', 'client-lock-s002');
    assert.equal(stranger.result.type, 'error');
    assert.match(stranger.result.message, /abgeschlossen/);
    stranger.c.close();

    // A member whose connection dropped can return.
    guest.c.close();
    await host.c.waitFor((m) => m.type === 'room_state' && m.players.length === 1, 'guest left');
    const back = await join(room, 'Gast', 'client-lock-g002');
    assert.equal(back.result.type, 'welcome');

    // Unlocking lets strangers in again.
    host.c.send('lock_room', { locked: false });
    await host.c.waitFor((m) => m.type === 'room_state' && m.locked === false, 'unlocked state');
    const later = await join(room, 'Fremder', 'client-lock-s002');
    assert.equal(later.result.type, 'welcome');

    for (const p of [host, back, later]) p.c.close();
  });
});

describe('kick', () => {
  test('host removes a player, who cannot come back', async () => {
    const room = newRoomCode();
    const host = await join(room, 'Host', 'client-kick-h001');
    const guest = await join(room, 'Gast', 'client-kick-g001');
    const guestId = guest.result.playerId;

    host.c.send('kick_player', { targetId: guestId });
    await guest.c.waitFor((m) => m.type === 'kicked', 'kicked message');
    await host.c.waitFor((m) => m.type === 'room_state' && m.players.length === 1, 'guest removed');

    const retry = await join(room, 'Gast', 'client-kick-g001');
    assert.equal(retry.result.type, 'error');
    assert.match(retry.result.message, /entfernt/);
    retry.c.close();

    // Another browser is not affected by the ban.
    const other = await join(room, 'Anderer', 'client-kick-o001');
    assert.equal(other.result.type, 'welcome');

    host.c.close();
    other.c.close();
  });

  test('a normal player cannot kick', async () => {
    const room = newRoomCode();
    const host = await join(room, 'Host', 'client-kick-h002');
    const guest = await join(room, 'Gast', 'client-kick-g002');

    guest.c.send('kick_player', { targetId: host.result.playerId });
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(host.c.last('kicked'), undefined);
    assert.equal(host.c.ws.readyState, WebSocket.OPEN);

    host.c.close();
    guest.c.close();
  });

  test('host cannot kick themselves', async () => {
    const host = await join(newRoomCode(), 'Host', 'client-kick-h003');
    host.c.send('kick_player', { targetId: host.result.playerId });
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(host.c.last('kicked'), undefined);
    host.c.close();
  });
});

describe('robustness', () => {
  test('oversized and broken messages do not crash the server', async () => {
    const c = await connect();
    c.ws.send('x'.repeat(400 * 1024));
    await new Promise((r) => setTimeout(r, 300));

    const d = await connect();
    for (const junk of ['null', '42', '"text"', '{"type":"join_room","roomCode":123,"name":{}}', '{"type":"use_item"}']) {
      d.ws.send(junk);
    }
    await new Promise((r) => setTimeout(r, 300));
    d.close();

    const res = await fetch(`http://127.0.0.1:${port}/api/ice-config?key=${KEY}`);
    assert.equal(res.status, 200);
  });

  test('a flooding connection gets dropped, the server stays up', async () => {
    const c = await connect();
    const closed = closeCode(c.ws);
    for (let i = 0; i < 1000; i++) c.send('chat_message', { text: 'spam' });
    assert.equal(await closed, 1008);

    const other = await connect();
    other.close();
  });

  test('a few large frames in a row hit the byte limit', async () => {
    const c = await connect();
    const closed = closeCode(c.ws);
    // 10 frames of 200 kB: far below the message limit, far above the byte budget.
    const big = 'x'.repeat(200 * 1024);
    for (let i = 0; i < 10; i++) c.ws.send(big);
    assert.equal(await closed, 1008);
  });

  test('chat messages are rate limited per player', async () => {
    const room = newRoomCode();
    const a = await join(room, 'Anna', 'client-chat-a001');
    const b = await join(room, 'Ben', 'client-chat-b001');
    for (let i = 0; i < 5; i++) a.c.send('chat_message', { text: `hallo ${i}` });
    await new Promise((r) => setTimeout(r, 300));
    const got = b.c.messages.filter((m) => m.type === 'chat_message');
    assert.equal(got.length, 1);
    a.c.close();
    b.c.close();
  });
});

describe('http hardening', () => {
  test('ICE config with TURN credentials needs the key', async () => {
    const without = await fetch(`http://127.0.0.1:${port}/api/ice-config`);
    assert.equal(without.status, 401);
    const wrong = await fetch(`http://127.0.0.1:${port}/api/ice-config?key=wrong`);
    assert.equal(wrong.status, 401);
    const right = await fetch(`http://127.0.0.1:${port}/api/ice-config?key=${KEY}`);
    assert.equal(right.status, 200);
  });

  test('pages carry a Content-Security-Policy', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /object-src 'none'/);
  });
});
