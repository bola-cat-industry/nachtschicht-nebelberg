// Server hardening without a network: the room loop survives errors, and photos
// and voice clips have a per-player cooldown.
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/gameRoom.js';

const rooms = [];
const fakeSocket = () => ({ readyState: 1, sent: [], send(raw) { this.sent.push(JSON.parse(raw)); }, close() {} });

function roomWithPlayer() {
  const room = new GameRoom('SEC', () => {});
  rooms.push(room);
  room.addPlayer(fakeSocket(), 'p0', 'Anna', 'client-sec-00000');
  return room;
}

afterEach(() => {
  for (const r of rooms.splice(0)) r.stopLoop();
});

const PHOTO = `data:image/jpeg;base64,${'A'.repeat(200)}`;
const CLIP = 'A'.repeat(200);

describe('room loop', () => {
  test('an error in tick does not stop the loop and is logged only once per 5 s', async (t) => {
    const room = roomWithPlayer();
    let calls = 0;
    room.tick = () => {
      calls += 1;
      throw new Error('boom');
    };
    const logged = t.mock.method(console, 'error', () => {});
    room.startLoop();
    await new Promise((r) => setTimeout(r, 250));
    assert.ok(calls >= 3, `tick ran ${calls} times`);
    assert.ok(room.tickHandle, 'loop is still running');
    assert.equal(logged.mock.callCount(), 1);
  });
});

describe('cooldowns', () => {
  test('a second photo right after the first is ignored, later it counts', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    const room = roomWithPlayer();
    room.handleMessage('p0', { type: 'polaroid_upload', dataUrl: PHOTO });
    room.handleMessage('p0', { type: 'polaroid_upload', dataUrl: PHOTO });
    assert.equal(room.polaroids.length, 1);
    t.mock.timers.tick(2001);
    room.handleMessage('p0', { type: 'polaroid_upload', dataUrl: PHOTO });
    assert.equal(room.polaroids.length, 2);
  });

  test('a second voice clip within 8 s is ignored, later it counts', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    const room = roomWithPlayer();
    room.handleMessage('p0', { type: 'voice_clip', data: CLIP, mime: 'audio/webm' });
    room.handleMessage('p0', { type: 'voice_clip', data: CLIP, mime: 'audio/webm' });
    assert.equal(room.voiceClips.length, 1);
    t.mock.timers.tick(8001);
    room.handleMessage('p0', { type: 'voice_clip', data: CLIP, mime: 'audio/webm' });
    assert.equal(room.voiceClips.length, 2);
  });

  test('an invalid photo does not use up the cooldown', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    const room = roomWithPlayer();
    room.handleMessage('p0', { type: 'polaroid_upload', dataUrl: 'data:image/png;base64,AAAA' });
    room.handleMessage('p0', { type: 'polaroid_upload', dataUrl: PHOTO });
    assert.equal(room.polaroids.length, 1);
  });
});
