// Teleporter, dog, monster baby, clones, self-copying voices and outdoor areas.
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/gameRoom.js';
import { resolveDilemma } from '../server/dilemmas.js';
import { DOG_HUNGER_PER_SEC } from '../server/pets.js';
import { pickWallSpot } from '../server/spells.js';
import { DOORWAYS, ROOM_MAP, WALLS, findPath, getRoomAt, getRoomCenter } from '../shared/mapData.js';

const rooms = [];
const fakeSocket = () => ({ readyState: 1, sent: [], send(raw) { this.sent.push(JSON.parse(raw)); }, close() {} });

function playing(names = ['Max', 'Lena']) {
  const room = new GameRoom('FUN', () => {});
  rooms.push(room);
  const socks = names.map((name, i) => {
    const ws = fakeSocket();
    room.addPlayer(ws, `p${i}`, name, `client-fun-${i}00000`);
    return ws;
  });
  // Fixed character without starting gear, so tests do not depend on chance.
  for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
  room.startMatch();
  room.stopLoop();
  room.entities.entities = [];
  room.traps = [];
  const ps = names.map((_, i) => room.players.get(`p${i}`));
  const c = getRoomCenter('dining');
  ps.forEach((p, i) => Object.assign(p, { x: c.x + i * 1.5, y: 0, z: c.z, yaw: 0 }));
  for (const ws of socks) ws.sent.length = 0;
  return { room, ps, socks };
}
const msgs = (ws, type) => ws.sent.filter((m) => m.type === type);
const feed = (ws) => msgs(ws, 'event_feed').map((m) => m.text).join(' | ');

afterEach(() => {
  for (const r of rooms.splice(0)) r.stopLoop();
});

describe('teleporter', () => {
  function withTeleporter(room, p) {
    p.slots[2] = room.makeSlot('teleporter', 100, 3);
    p.activeSlot = 2;
    return p.slots[2];
  }

  test('pulls another player right next to you and costs one charge', () => {
    const { room, ps, socks } = playing();
    const [max, lena] = ps;
    Object.assign(lena, { ...getRoomCenter('morgue') });
    const slot = withTeleporter(room, max);
    room.useActiveItem(max, { mode: 'pull', targetId: lena.id });
    assert.ok(Math.hypot(lena.x - max.x, lena.z - max.z) < 1.5);
    assert.equal(lena.y, max.y);
    assert.equal(slot.charges, 2);
    assert.match(feed(socks[1]), /Max hat Lena mit dem Teleporter zu sich geholt/);
  });

  test('random mode lands in an open room, never in a sealed one', () => {
    for (let i = 0; i < 30; i++) {
      const { room, ps } = playing(['Max']);
      const max = ps[0];
      withTeleporter(room, max);
      room.useActiveItem(max, { mode: 'random' });
      const r = getRoomAt(max.x, max.y, max.z);
      assert.ok(r, 'must land inside a room');
      assert.ok(!['secret_passage', 'secret_crypt', 'suite_13', 'secret_study'].includes(r.id), r.id);
    }
  });

  test('the last charge uses it up, bad targets cost nothing', () => {
    const { room, ps } = playing();
    const [max, lena] = ps;
    const slot = withTeleporter(room, max);
    room.useActiveItem(max, { mode: 'pull', targetId: max.id });
    room.useActiveItem(max, { mode: 'pull', targetId: 'nobody' });
    room.useActiveItem(max, {});
    assert.equal(slot.charges, 3);
    room.harmPlayer(lena, 999);
    room.useActiveItem(max, { mode: 'pull', targetId: lena.id });
    assert.equal(slot.charges, 3, 'ghosts cannot be pulled');
    for (let i = 0; i < 3; i++) room.useActiveItem(max, { mode: 'random' });
    assert.equal(max.slots[2], null);
  });

  test('pulling someone out of hiding or while carrying drops the corpse', () => {
    const { room, ps } = playing();
    const [max, lena] = ps;
    const corpse = room.quests.props.find((p) => p.isCorpse);
    corpse.carriers = [lena.id];
    lena.carryingHeavyId = corpse.id;
    withTeleporter(room, max);
    room.useActiveItem(max, { mode: 'pull', targetId: lena.id });
    assert.equal(lena.carryingHeavyId, null);
    assert.deepEqual(corpse.carriers, []);
  });
});

describe('dog', () => {
  test('every match has one dog, in different places', () => {
    const where = new Set();
    for (let i = 0; i < 15; i++) {
      const { room } = playing(['Max']);
      assert.equal(room.pets.length, 1);
      where.add(getRoomAt(room.pets[0].x, room.pets[0].y, room.pets[0].z)?.id);
    }
    assert.ok(where.size >= 3);
  });

  function dogAt(room, p) {
    const dog = room.pets[0];
    Object.assign(dog, { x: p.x + 1, y: p.y, z: p.z, ownerId: null, hunger: 100, mood: 'happy' });
    return dog;
  }

  test('E adopts it and it follows you around, also to other floors', () => {
    const { room, ps } = playing(['Max']);
    const max = ps[0];
    const dog = dogAt(room, max);
    room.handleInteract(max, { targetKind: 'dog', targetId: dog.id });
    assert.equal(dog.ownerId, max.id);
    Object.assign(max, { x: max.x + 4 });
    for (let i = 0; i < 40; i++) room.tick();
    assert.ok(Math.hypot(dog.x - max.x, dog.z - max.z) < 2.5, 'dog walked after its owner');
    Object.assign(max, { ...getRoomCenter('library') });
    room.tick();
    assert.ok(Math.abs(dog.y - max.y) < 0.1, 'dog came along to the other floor');
  });

  test('gets hungry, then angry: barks and bites until it gets a treat', () => {
    const { room, ps, socks } = playing(['Max']);
    const max = ps[0];
    const dog = dogAt(room, max);
    room.handleInteract(max, { targetKind: 'dog', targetId: dog.id });
    dog.hunger = 30;
    room.tick();
    assert.equal(dog.mood, 'hungry');
    dog.hunger = 0.01;
    for (let i = 0; i < 20 * 10; i++) room.tick();
    assert.equal(dog.mood, 'angry');
    assert.ok(max.hp < 100, 'bitten');
    assert.match(feed(socks[0]), /richtig sauer/);
    const barks = msgs(socks[0], 'sound_event').filter((m) => m.sound === 'dog_bark');
    assert.ok(barks.length >= 2);
    max.slots[3] = room.makeSlot('treat', 100, 5);
    room.handleInteract(max, { targetKind: 'dog', targetId: dog.id });
    assert.equal(dog.mood, 'happy');
    assert.equal(dog.hunger, 100);
    assert.equal(max.slots[3].charges, 4);
  });

  test('from full to angry takes a few minutes', () => {
    const seconds = 100 / DOG_HUNGER_PER_SEC;
    assert.ok(seconds > 150 && seconds < 300, `${Math.round(seconds)} s`);
  });

  test('a treat from someone else wins the dog over', () => {
    const { room, ps, socks } = playing();
    const [max, lena] = ps;
    const dog = dogAt(room, max);
    room.handleInteract(max, { targetKind: 'dog', targetId: dog.id });
    room.handleInteract(lena, { targetKind: 'dog', targetId: dog.id });
    assert.equal(dog.ownerId, max.id, 'without a treat it stays with Max');
    lena.slots[3] = room.makeSlot('treat', 100, 5);
    room.handleInteract(lena, { targetKind: 'dog', targetId: dog.id });
    assert.equal(dog.ownerId, lena.id);
    assert.match(feed(socks[0]), /läuft jetzt Lena hinterher/);
  });

  test('sniffs out a clone and tells its owner', () => {
    const { room, ps, socks } = playing();
    const [max, lena] = ps;
    const dog = dogAt(room, max);
    room.handleInteract(max, { targetKind: 'dog', targetId: dog.id });
    const clone = room.entities.spawnClone(lena);
    Object.assign(clone, { x: dog.x + 3, y: dog.y, z: dog.z });
    for (let i = 0; i < 5; i++) room.tick();
    assert.match(feed(socks[0]), /knurrt Lena an/);
  });
});

describe('monster baby', () => {
  test('accepting puts it in the bag for good, and it does nothing', () => {
    const { room, ps, socks } = playing(['Max']);
    const max = ps[0];
    resolveDilemma(room, max, 'ugly_baby', 'save');
    const idx = max.slots.findIndex((s) => s?.itemId === 'ugly_baby');
    assert.ok(idx >= 0);
    max.activeSlot = idx;
    room.dropActiveItem(max);
    assert.equal(max.slots[idx]?.itemId, 'ugly_baby', 'cannot be dropped');
    const before = { hp: max.hp, coins: max.coins, sanity: max.sanity };
    room.useActiveItem(max, {});
    assert.deepEqual({ hp: max.hp, coins: max.coins, sanity: max.sanity }, before);
    socks[0].sent.length = 0;
    for (let i = 0; i < 20 * 60; i++) room.tick();
    assert.equal(msgs(socks[0], 'sound_event').filter((m) => m.sound === 'baby_cry').length, 0, 'no crying');
  });

  test('the other answer is "Töten", and everyone sees who did it', () => {
    const { room, ps, socks } = playing();
    resolveDilemma(room, ps[0], 'ugly_baby', 'abandon');
    assert.match(msgs(socks[1], 'dilemma_result')[0].outcomeText, /Max hat das Monster-Baby getötet/);
    assert.ok(room.fates.some((f) => f.kind === 'bighead' && f.causedBy === 'Max'));
  });
});

describe('clones', () => {
  test('look like a real player and spawn far away from everyone', () => {
    const { room, ps } = playing();
    const clone = room.entities.spawnClone(ps[1]);
    assert.equal(clone.disguise.name, 'Lena');
    assert.equal(clone.disguise.color, ps[1].color);
    for (const p of ps) assert.ok(Math.hypot(p.x - clone.x, (p.y - clone.y) * 2, p.z - clone.z) > 20);
    assert.equal(room.entities.spawnClone(ps[0]), null, 'only one clone at a time');
  });

  test('says "follow me" with the copied voice, or with the speech voice', () => {
    const { room, ps, socks } = playing();
    const clone = room.entities.spawnClone(ps[1]);
    room.cloneSpeak(clone);
    const say = msgs(socks[0], 'sound_event').find((m) => m.sound === 'clone_say');
    assert.ok(say && say.text.length > 3, 'no recording yet: speech voice');
    room.voiceClipsByPlayer.set(ps[1].id, [{ fromId: ps[1].id, fromName: 'Lena', mime: 'audio/webm', data: 'A'.repeat(100) }]);
    room.cloneSpeak(clone);
    const mimic = msgs(socks[0], 'voice_mimic').at(-1);
    assert.equal(mimic.fromName, 'Lena');
    room.tick();
    const st = msgs(socks[0], 'world_state').at(-1).entities.find((e) => e.type === 'klon');
    assert.ok(st.say, 'speech bubble text');
    assert.equal(st.disguise.name, 'Lena');
  });

  test('whoever follows it too closely gets hit hard, then it vanishes', () => {
    const { room, ps, socks } = playing();
    const [max, lena] = ps;
    const clone = room.entities.spawnClone(lena);
    Object.assign(max, { x: clone.x, y: clone.y, z: clone.z + 2 });
    clone.speakTimer = 99;
    for (let i = 0; i < 40 && max.hp === 100; i++) {
      Object.assign(max, { x: clone.x, z: clone.z + 2 });
      room.tick();
    }
    assert.ok(max.hp <= 100 - 70, `hp ${max.hp}`);
    assert.match(feed(socks[1]), /Das war nicht Lena! Max ist einem Klon gefolgt/);
    for (let i = 0; i < 40; i++) room.tick();
    assert.ok(!room.entities.entities.some((e) => e.type === 'klon' && e.hp > 0), 'gone');
  });

  test('keeps walking away when you come close, so you have to follow it', () => {
    const { room, ps } = playing(['Max']);
    const max = ps[0];
    const clone = room.entities.spawnClone({ ...max, id: 'ghost-original', name: 'Lena' });
    Object.assign(max, { x: clone.x + 4, y: clone.y, z: clone.z });
    const start = { x: clone.x, z: clone.z };
    clone.speakTimer = 99;
    for (let i = 0; i < 30; i++) room.tick();
    assert.ok(Math.hypot(clone.x - start.x, clone.z - start.z) > 0.8, 'it moved');
  });

  test('no first-sight intro card that would give it away', () => {
    const { room, ps, socks } = playing();
    const clone = room.entities.spawnClone(ps[1]);
    Object.assign(ps[0], { x: clone.x + 5, y: clone.y, z: clone.z });
    for (let i = 0; i < 5; i++) room.tick();
    assert.equal(msgs(socks[0], 'boss_intro').length, 0);
  });

  test('a shot reveals it', () => {
    const { room, ps, socks } = playing();
    const clone = room.entities.spawnClone(ps[1]);
    room.entities.damageEntity(clone, 10, false, ps[0]);
    assert.equal(clone.disguise.revealed, true);
    assert.match(feed(socks[0]), /nur ein Klon von Lena/);
  });

  test('only from act 2 on', () => {
    const { room } = playing();
    room.cloneTimer = 0;
    room.updateClones(0.05);
    assert.ok(!room.entities.entities.some((e) => e.type === 'klon'));
    room.quests.act = 2;
    room.updateClones(0.05);
    assert.ok(room.entities.entities.some((e) => e.type === 'klon'));
  });
});

describe('the house copies you', () => {
  test('sometimes only you hear your own voice from the dark', () => {
    const { room, ps, socks } = playing();
    const [max] = ps;
    room.voiceClipsByPlayer.set(max.id, [{ fromId: max.id, fromName: 'Max', mime: 'audio/webm', data: 'B'.repeat(100) }]);
    const orig = Math.random;
    Math.random = () => 0.1;
    try {
      room.triggerVoiceMimic({ x: 0, y: 0, z: 0 }, max);
    } finally {
      Math.random = orig;
    }
    assert.equal(msgs(socks[0], 'voice_mimic').at(-1)?.fromName, 'Max');
    assert.equal(msgs(socks[1], 'voice_mimic').length, 0, 'nobody else hears it');
  });
});

describe('outdoor areas', () => {
  const open = Object.fromEntries(DOORWAYS.map((d) => [d.id, { open: true, locked: false }]));

  test('balcony and terrace exist, are outdoors and can be reached', () => {
    for (const id of ['balcony', 'terrace']) {
      assert.equal(ROOM_MAP[id].theme, 'outdoor');
      assert.ok(findPath(getRoomCenter('lobby'), getRoomCenter(id), open), id);
    }
  });

  test('their outer edges are railings, the house side stays a wall', () => {
    const railings = WALLS.filter((w) => w.railing);
    assert.ok(railings.length >= 5);
    for (const w of railings) assert.ok(w.theme === 'outdoor');
    const ballroomSide = WALLS.filter((w) => w.floor === 2 && w.axis === 'x' && Math.abs((w.x1 + w.x2) / 2 + 30) < 0.2 && w.z1 >= -6 && w.z2 <= 6);
    assert.ok(ballroomSide.length > 0 && ballroomSide.every((w) => !w.railing));
  });

  test('no wall inscriptions on a railing', () => {
    for (let i = 0; i < 300; i++) assert.notEqual(ROOM_MAP[pickWallSpot().roomId].theme, 'outdoor');
  });
});
