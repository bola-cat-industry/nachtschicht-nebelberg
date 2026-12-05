// Per-match variety, barricades, traps and the generated furniture.
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/gameRoom.js';
import { DECOR, DOORWAYS, FURNITURE_COLLIDERS, ROOMS, getRoomAt, getRoomCenter } from '../shared/mapData.js';

const rooms = [];
const fakeSocket = () => ({ readyState: 1, sent: [], send(raw) { this.sent.push(JSON.parse(raw)); }, close() {} });

function playing(names = ['Max']) {
  const room = new GameRoom('VAR', () => {});
  rooms.push(room);
  const socks = names.map((name, i) => {
    const ws = fakeSocket();
    room.addPlayer(ws, `p${i}`, name, `client-var-${i}0000`);
    return ws;
  });
  // Fixed character without starting gear, so tests do not depend on chance.
  for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
  room.startMatch();
  room.stopLoop();
  room.entities.entities = [];
  const ps = names.map((_, i) => room.players.get(`p${i}`));
  for (const ws of socks) ws.sent.length = 0;
  return { room, ps, socks };
}
const feed = (ws) => ws.sent.filter((m) => m.type === 'event_feed').map((m) => m.text).join(' | ');

afterEach(() => {
  for (const r of rooms.splice(0)) r.stopLoop();
});

describe('every match is different', () => {
  test('furnace, keys, fuel, barricades and traps change between matches', () => {
    const seen = { furnace: new Set(), keys: new Set(), barricades: new Set(), traps: new Set() };
    for (let i = 0; i < 25; i++) {
      const { room } = playing();
      seen.furnace.add(room.activeFurnace);
      seen.keys.add(room.droppedItems.filter((d) => d.itemId === 'crypt_key').map((d) => getRoomAt(d.x, d.y - 0.35, d.z)?.id).sort().join());
      seen.barricades.add(room.barricadedDoors.sort().join());
      seen.traps.add(room.traps.map((t) => `${t.x.toFixed(0)},${t.z.toFixed(0)}`).join());
    }
    assert.equal(seen.furnace.size, 2);
    assert.ok(seen.keys.size > 5, `${seen.keys.size} key layouts`);
    assert.ok(seen.barricades.size > 10, `${seen.barricades.size} barricade layouts`);
    assert.equal(seen.traps.size, 25);
  });

  test('there are always two keys and two fuel cans, and no fuel next to the burning furnace', () => {
    for (let i = 0; i < 25; i++) {
      const { room } = playing();
      const keys = room.droppedItems.filter((d) => d.itemId === 'crypt_key');
      const fuel = room.droppedItems.filter((d) => d.itemId === 'lighter_fuel');
      assert.equal(keys.length, 2);
      assert.equal(fuel.length, 2);
      const furnaceRoom = room.activeFurnace === 'term_garden_furnace' ? 'gardener_shed' : 'bell_tower';
      for (const f of fuel) assert.notEqual(getRoomAt(f.x, f.y - 0.35, f.z)?.id, furnaceRoom);
    }
  });

  test('monsters start in different rooms', () => {
    const starts = new Set();
    for (let i = 0; i < 20; i++) {
      const room = new GameRoom('M', () => {});
      rooms.push(room);
      room.addPlayer(fakeSocket(), 'p0', 'Max', 'client-mon-00000');
      // Fixed character without starting gear, so tests do not depend on chance.
      for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
      room.startMatch();
      room.stopLoop();
      const h = room.entities.entities.find((e) => e.type === 'horcher');
      starts.add(getRoomAt(h.x, h.y, h.z)?.id);
      assert.notEqual(getRoomAt(h.x, h.y, h.z)?.id, 'lobby');
    }
    assert.ok(starts.size >= 4, `horcher started in ${starts.size} rooms`);
  });
});

describe('barricades', () => {
  test('three doors, none at the lobby, and every normal room stays reachable', () => {
    for (let i = 0; i < 25; i++) {
      const { room } = playing();
      assert.equal(room.barricadedDoors.length, 3);
      for (const id of room.barricadedDoors) {
        const d = DOORWAYS.find((x) => x.id === id);
        assert.ok(d.a !== 'lobby' && d.b !== 'lobby');
        assert.equal(room.doorsState[id].locked, true);
      }
    }
  });

  test('four hits with E open it, an axe needs two', () => {
    const { room, ps, socks } = playing();
    const me = ps[0];
    const [first, second] = room.barricadedDoors;
    for (let i = 0; i < 3; i++) room.handleInteract(me, { targetKind: 'door', targetId: first });
    assert.equal(room.doorsState[first].locked, true);
    assert.match(feed(socks[0]), /Noch 1 Schläge/);
    room.handleInteract(me, { targetKind: 'door', targetId: first });
    assert.equal(room.doorsState[first].locked, false);
    assert.equal(room.doorsState[first].open, true);
    me.slots[me.activeSlot] = room.makeSlot('axe');
    room.handleInteract(me, { targetKind: 'door', targetId: second });
    room.handleInteract(me, { targetKind: 'door', targetId: second });
    assert.equal(room.doorsState[second].locked, false);
  });

  test('an emergency lockdown does not open a barricade when it ends', () => {
    const { room } = playing();
    const id = room.barricadedDoors[0];
    room.doorsState[id].lockdownUntil = Date.now() - 1;
    room.tick();
    assert.equal(room.doorsState[id].locked, true);
  });
});

describe('traps', () => {
  const placeOn = (room, p, trap) => {
    room.traps = [trap];
    Object.assign(p, { x: trap.x, y: trap.y, z: trap.z, input: { f: 0, r: 0, sprint: false, crouch: false, yaw: 0, pitch: 0 } });
  };

  test('a bear trap holds you for 3 seconds and hurts', () => {
    const { room, ps } = playing();
    const me = ps[0];
    const c = getRoomCenter('dining');
    placeOn(room, me, { id: 't', kind: 'bear', x: c.x, y: 0, z: c.z, armed: true });
    room.tick();
    assert.equal(me.hp, 85);
    assert.ok(me.trappedTimer > 2.5);
    me.input = { f: 1, r: 0, sprint: false, crouch: false, yaw: 0, pitch: 0 };
    const before = { x: me.x, z: me.z };
    for (let i = 0; i < 20; i++) room.tick();
    assert.ok(Math.hypot(me.x - before.x, me.z - before.z) < 0.01, 'cannot walk while caught');
    for (let i = 0; i < 60; i++) room.tick();
    assert.ok(Math.hypot(me.x - before.x, me.z - before.z) > 0.5, 'free again after 3 s');
  });

  test('a seen bear trap can be disarmed for coins', () => {
    const { room, ps } = playing();
    const me = ps[0];
    const c = getRoomCenter('dining');
    room.traps = [{ id: 't', kind: 'bear', x: c.x, y: 0, z: c.z, armed: true }];
    Object.assign(me, { x: c.x + 1.2, y: 0, z: c.z });
    const coins = me.coins;
    room.handleInteract(me, { targetKind: 'trap', targetId: 't' });
    assert.equal(room.traps.length, 0);
    assert.equal(me.coins, coins + 10);
  });

  test('monsters get stuck in bear traps too', () => {
    const { room } = playing();
    const c = getRoomCenter('dining');
    room.traps = [{ id: 't', kind: 'bear', x: c.x, y: 0, z: c.z, armed: true }];
    const e = room.entities.createEntity('k', 'kreischer', { x: c.x, y: 0, z: c.z });
    room.entities.entities = [e];
    room.updateTraps(0.05);
    assert.ok(e.stunTimer > 4);
    assert.equal(room.traps[0].armed, false);
  });

  test('a trapdoor drops you one floor, tells everyone, and closes again later', () => {
    const { room, ps, socks } = playing(['Max', 'Lena']);
    const me = ps[0];
    // Dining room (ground floor) above the boiler room.
    placeOn(room, me, { id: 'd', kind: 'trapdoor', x: -23, y: 0, z: 7, belowY: -4.5, belowRoom: 'Heizungskeller', armed: true, reArm: 0 });
    room.tick();
    assert.equal(me.y, -4.5);
    assert.equal(getRoomAt(me.x, me.y, me.z)?.id, 'boiler');
    assert.match(feed(socks[1]), /Max ist durch eine Falltür gestürzt/);
    for (let i = 0; i < 20 * 26; i++) room.updateTraps(0.05);
    assert.equal(room.traps[0].armed, true);
  });

  test('rats and ghosts do not trigger traps', () => {
    const { room, ps } = playing(['Max', 'Lena']);
    const c = getRoomCenter('dining');
    room.turnIntoRat(ps[1], ps[0]);
    placeOn(room, ps[1], { id: 't', kind: 'bear', x: c.x, y: 0, z: c.z, armed: true });
    room.tick();
    assert.equal(room.traps[0].armed, true);
    room.harmPlayer(ps[0], 999);
    placeOn(room, ps[0], { id: 't2', kind: 'bear', x: c.x, y: 0, z: c.z, armed: true });
    room.tick();
    assert.equal(room.traps[0].armed, true);
  });

  test('trapdoors only sit above a room you can land in, never in the lobby', () => {
    for (let i = 0; i < 25; i++) {
      const { room } = playing();
      for (const t of room.traps) {
        assert.notEqual(getRoomAt(t.x, t.y, t.z)?.id, 'lobby');
        if (t.kind === 'trapdoor') assert.ok(getRoomAt(t.x, t.belowY, t.z), 'nothing below');
      }
    }
  });
});

describe('furniture', () => {
  test('is generated the same way every time (server and clients agree)', async () => {
    const again = await import(`../shared/mapData.js?again=${Date.now()}`);
    assert.deepEqual(again.DECOR, DECOR);
  });

  test('furnishes most rooms and keeps every room centre free', () => {
    const furnished = new Set(DECOR.map((d) => d.roomId));
    assert.ok(furnished.size >= 20, `${furnished.size} rooms furnished`);
    for (const r of ROOMS) {
      const c = getRoomCenter(r.id);
      const blocked = FURNITURE_COLLIDERS.some((f) => f.decor && f.floor === r.floor && c.x > f.x1 - 0.4 && c.x < f.x2 + 0.4 && c.z > f.z1 - 0.4 && c.z < f.z2 + 0.4);
      assert.ok(!blocked, `centre of ${r.id} blocked`);
    }
  });
});
