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

describe('critical fixes 1.6.1', () => {
  test('a huge yaw from a client is wrapped and cannot hang the server', () => {
    const room = roomWithPlayer();
    // Fixed character without starting gear, so tests do not depend on chance.
    for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
    room.startMatch();
    room.stopLoop();
    const p = room.players.get('p0');
    room.handleMessage('p0', { type: 'input_state', f: 0, r: 0, yaw: 1e300, pitch: 1e9 });
    assert.ok(p.yaw > -Math.PI - 1e-9 && p.yaw <= Math.PI + 1e-9, `yaw ${p.yaw}`);
    assert.ok(Math.abs(p.pitch) <= Math.PI / 2);
    // Even a huge angle that slips through must not make the portier check loop.
    p.yaw = 1e300;
    room.entities.entities.push(room.entities.createEntity('portier-test', 'portier', { x: p.x, y: p.y, z: p.z - 3 }));
    const start = Date.now();
    for (let i = 0; i < 5; i++) room.tick();
    assert.ok(Date.now() - start < 1000, 'tick returns quickly');
  });

  test('the west wing up to the gardener shed can be reached on foot', async () => {
    const { resolveMovement, WORLD_MIN_X, WORLD_TERMINALS } = await import('../shared/mapData.js');
    const furnace = WORLD_TERMINALS.find((t) => t.kind === 'garden_furnace');
    assert.ok(WORLD_MIN_X < furnace.pos[0], 'furnace inside the world bounds');
    const res = resolveMovement(-45, 0, -16, -60, -16, {});
    assert.ok(res.x < -55, `stopped at x=${res.x}`);
  });

  test('marathon has main quests in every act', async () => {
    const { QuestDirector } = await import('../server/quests.js');
    const q = new QuestDirector('marathon', 4);
    q.startAct(1);
    for (let act = 1; act < q.maxActs; act++) {
      if (act > 1) q.startAct(act);
      const mains = q.activeQuests.filter((x) => x.type === 'main');
      assert.ok(mains.length > 0, `act ${act} has main quests`);
      // Finish them, like players would.
      q.activeQuests = q.activeQuests.filter((x) => x.type !== 'main');
    }
  });

  // Since 1.8.0 the monster baby does nothing at all, so it cannot be farmed.
  test('using the monster baby never pays out', () => {
    const room = roomWithPlayer();
    // Fixed character without starting gear, so tests do not depend on chance.
    for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
    room.startMatch();
    room.stopLoop();
    const p = room.players.get('p0');
    p.slots[0] = { itemId: 'ugly_baby' };
    p.activeSlot = 0;
    const before = { coins: p.coins, sanity: p.sanity };
    for (let i = 0; i < 20; i++) room.useActiveItem(p, {});
    assert.deepEqual({ coins: p.coins, sanity: p.sanity }, before);
  });
});
