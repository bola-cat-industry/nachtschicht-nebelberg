// Fate questions (dilemmas), long-lasting fates and the bigger inventory.
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/gameRoom.js';
import { DILEMMAS, resolveDilemma } from '../server/dilemmas.js';
import { addFate, hasFate } from '../server/fates.js';
import { INVENTORY_SLOTS } from '../shared/constants.js';
import { getRoomCenter } from '../shared/mapData.js';

const rooms = [];
const fakeSocket = () => ({ readyState: 1, sent: [], send(raw) { this.sent.push(JSON.parse(raw)); }, close() {} });

function playing(names = ['Max', 'Lena', 'Tom']) {
  const room = new GameRoom('FATE', () => {});
  rooms.push(room);
  const socks = names.map((name, i) => {
    const ws = fakeSocket();
    room.addPlayer(ws, `p${i}`, name, `client-fate-${i}0000`);
    return ws;
  });
  // Fixed character without starting gear, so tests do not depend on chance.
  for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
  room.startMatch();
  room.stopLoop();
  const ps = names.map((_, i) => room.players.get(`p${i}`));
  ps.forEach((p, i) => Object.assign(p, { x: i * 0.8, y: 0, z: 7 }));
  for (const ws of socks) ws.sent.length = 0;
  return { room, ps, socks };
}

const msgs = (ws, type) => ws.sent.filter((m) => m.type === type);

afterEach(() => {
  for (const r of rooms.splice(0)) r.stopLoop();
});

describe('fate questions are rare', () => {
  test('the first one comes after 2.5 to 3.5 minutes', () => {
    for (let i = 0; i < 20; i++) {
      const { room } = playing(['Solo']);
      assert.ok(room.dilemmaTimer >= 150 && room.dilemmaTimer <= 210, `first after ${room.dilemmaTimer}s`);
    }
  });

  test('after that every 4 to 6 minutes', () => {
    const { room } = playing();
    room.dilemmaTimer = 0.01;
    room.tick();
    assert.ok(room.activeDilemma, 'a question should be open now');
    assert.ok(room.dilemmaTimer >= 240 && room.dilemmaTimer <= 360, `next after ${room.dilemmaTimer}s`);
  });
});

describe('every answer', () => {
  for (const d of DILEMMAS) {
    for (const opt of d.options) {
      test(`${d.id} → ${opt.id} works and names who chose it`, () => {
        for (let run = 0; run < 6; run++) {
          const { room, ps, socks } = playing();
          resolveDilemma(room, ps[0], d.id, opt.id);
          const result = msgs(socks[1], 'dilemma_result');
          assert.equal(result.length, 1);
          assert.equal(result[0].playerName, 'Max');
          assert.match(result[0].outcomeText, /Max/);
          for (let i = 0; i < 5; i++) room.tick();
        }
      });
    }
  }

  test('also work alone', () => {
    for (const d of DILEMMAS) {
      for (const opt of d.options) {
        const { room, ps } = playing(['Solo']);
        assert.doesNotThrow(() => resolveDilemma(room, ps[0], d.id, opt.id), `${d.id}:${opt.id}`);
        room.tick();
      }
    }
  });

  test('most answers start a fate that lasts at least a minute', () => {
    let withFate = 0;
    let total = 0;
    for (const d of DILEMMAS) {
      for (const opt of d.options) {
        const { room, ps } = playing();
        resolveDilemma(room, ps[0], d.id, opt.id);
        total++;
        if (room.fates.some((f) => f.remaining >= 60)) withFate++;
      }
    }
    assert.ok(withFate / total >= 0.5, `${withFate}/${total} answers start a long fate`);
  });
});

describe('fates', () => {
  test('everyone sees the fate, its targets, the remaining time and who caused it', () => {
    const { room, ps, socks } = playing();
    addFate(room, 'bighead', ps[0], null, 120);
    room.tick();
    const state = msgs(socks[2], 'world_state').at(-1);
    assert.equal(state.fates.length, 1);
    assert.equal(state.fates[0].causedBy, 'Max');
    assert.equal(state.fates[0].targetIds, null);
    assert.ok(state.fates[0].sec > 100);
  });

  test('ends on time and says who it was', () => {
    const { room, ps, socks } = playing();
    addFate(room, 'disco', ps[1], null, 2);
    for (let i = 0; i < 50; i++) room.tick();
    assert.equal(room.fates.length, 0);
    const feed = msgs(socks[0], 'event_feed').map((m) => m.text).join(' ');
    assert.match(feed, /Vorbei: Disco-Taschenlampen \(Schuld: Lena\)/);
  });

  test('the same fate again extends it instead of stacking', () => {
    const { room, ps } = playing();
    addFate(room, 'bighead', ps[0], null, 60);
    addFate(room, 'bighead', ps[1], null, 150);
    assert.equal(room.fates.length, 1);
    assert.equal(room.fates[0].remaining, 150);
    assert.equal(room.fates[0].causedBy, 'Lena');
  });

  test('clone shift makes everyone look alike and restores the looks afterwards', () => {
    const { room, ps } = playing();
    ps[1].color = 'teal';
    ps[1].hat = 'cone';
    const before = ps.map((p) => `${p.color}/${p.hat}`);
    addFate(room, 'clones', ps[0], null, 1);
    assert.equal(new Set(ps.map((p) => `${p.color}/${p.hat}`)).size, 1);
    for (let i = 0; i < 30; i++) room.tick();
    assert.deepEqual(ps.map((p) => `${p.color}/${p.hat}`), before);
  });

  test('gnomes shrink their targets and grow back', () => {
    const { room, ps } = playing();
    addFate(room, 'tiny', ps[0], [ps[1].id], 1);
    assert.ok(ps[1].sizeScale < 1);
    assert.equal(ps[0].sizeScale, 1);
    for (let i = 0; i < 30; i++) room.tick();
    assert.equal(ps[1].sizeScale, 1);
  });

  test('squeaky shoes squeak while walking', () => {
    const { room, ps, socks } = playing();
    addFate(room, 'squeaky', ps[0], [ps[0].id], 60);
    ps[0].input = { f: 1, r: 0, sprint: false, crouch: false, yaw: ps[0].yaw, pitch: 0 };
    for (let i = 0; i < 30; i++) room.tick();
    const squeaks = msgs(socks[1], 'sound_event').filter((m) => m.sound === 'squeak');
    assert.ok(squeaks.length >= 2, `${squeaks.length} squeaks`);
  });

  test('a monster magnet is noticed from further away and preferred', () => {
    const { room, ps } = playing(['Max', 'Lena']);
    const c = getRoomCenter('dining');
    Object.assign(ps[0], { x: c.x + 3, y: c.y, z: c.z });
    Object.assign(ps[1], { x: c.x + 7, y: c.y, z: c.z });
    const monster = { x: c.x, y: c.y, z: c.z };
    assert.equal(room.entities.findDetectablePlayer(monster, ps, 10, room.doorsState), ps[0]);
    addFate(room, 'magnet', ps[0], [ps[1].id], 60);
    assert.equal(room.entities.findDetectablePlayer(monster, ps, 10, room.doorsState), ps[1]);
    ps[1].x = c.x + 14;
    assert.equal(room.entities.findDetectablePlayer(monster, [ps[1]], 10, room.doorsState), ps[1], 'noticed beyond normal range');
    assert.ok(hasFate(room, ps[1], 'magnet'));
    assert.ok(!hasFate(room, ps[0], 'magnet'));
  });

  test('a new match clears all fates', () => {
    const { room, ps } = playing();
    addFate(room, 'clones', ps[0], null, 300);
    // Fixed character without starting gear, so tests do not depend on chance.
    for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
    room.startMatch();
    room.stopLoop();
    assert.equal(room.fates.length, 0);
  });
});

describe('inventory', () => {
  test(`everyone has ${INVENTORY_SLOTS} places`, () => {
    assert.equal(INVENTORY_SLOTS, 6);
    const { ps } = playing();
    for (const p of ps) assert.equal(p.slots.length, 6);
  });

  test('all six places can be filled and selected', () => {
    const { room, ps } = playing(['Max']);
    const me = ps[0];
    let added = 0;
    while (room.giveItem(me, 'medkit')) added++;
    assert.equal(added, 4, 'four free places next to lamp and mop');
    room.handleMessage(me.id, { type: 'select_slot', slot: 5 });
    assert.equal(me.activeSlot, 5);
    room.handleMessage(me.id, { type: 'select_slot', slot: 6 });
    assert.equal(me.activeSlot, 5, 'slot 7 does not exist');
  });

  test('the ugly baby takes the last free place when the bag is full', () => {
    const { room, ps } = playing(['Max']);
    const me = ps[0];
    while (room.giveItem(me, 'medkit'));
    const drops = room.droppedItems.length;
    resolveDilemma(room, me, 'ugly_baby', 'save');
    assert.equal(me.slots.filter((s) => s?.itemId === 'ugly_baby').length, 1);
    assert.equal(room.droppedItems.length, drops + 1, 'one item was put down for the baby');
  });
});
