// Ten players: capacity, distinct looks, lobby spots and difficulty scaling.
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/gameRoom.js';
import { BIG_GROUP, MAX_PLAYERS } from '../shared/constants.js';
import { FURNITURE_COLLIDERS, ROOM_MAP } from '../shared/mapData.js';

const rooms = [];
const fakeSocket = () => ({ readyState: 1, sent: [], send(raw) { this.sent.push(JSON.parse(raw)); }, close() {} });

function roomWith(n) {
  const room = new GameRoom('CAP', () => {});
  rooms.push(room);
  const results = [];
  for (let i = 0; i < n; i++) results.push(room.addPlayer(fakeSocket(), `p${i}`, `Spieler ${i + 1}`, `client-cap-${i}0000`));
  return { room, results };
}

afterEach(() => {
  for (const r of rooms.splice(0)) r.stopLoop();
});

describe('ten players', () => {
  test('the limit is 10', () => {
    assert.equal(MAX_PLAYERS, 10);
  });

  test('ten can join, the eleventh is turned away', () => {
    const { room, results } = roomWith(10);
    assert.ok(results.every((r) => !r.error));
    const eleventh = room.addPlayer(fakeSocket(), 'p10', 'Elf', 'client-cap-elf000');
    assert.match(eleventh.error, /max\. 10/);
  });

  test('everyone starts with a different colour', () => {
    const { room } = roomWith(10);
    const colours = [...room.players.values()].map((p) => p.color);
    assert.equal(new Set(colours).size, 10);
  });

  test('nobody spawns inside a wall or the reception desk, and nobody on top of someone else', () => {
    const lobby = ROOM_MAP.lobby;
    for (const phase of ['lobby', 'match']) {
      const { room } = roomWith(10);
      if (phase === 'match') {
        // Fixed character without starting gear, so tests do not depend on chance.
        for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
        room.startMatch();
        room.stopLoop();
      }
      const ps = [...room.players.values()];
      for (const p of ps) {
        assert.ok(p.x > lobby.x1 + 0.6 && p.x < lobby.x2 - 0.6, `${phase}: x ${p.x} too close to a wall`);
        assert.ok(p.z > lobby.z1 + 0.6 && p.z < lobby.z2 - 0.6, `${phase}: z ${p.z} too close to a wall`);
        const inFurniture = FURNITURE_COLLIDERS.some(
          (f) => f.floor === 1 && p.x > f.x1 - 0.4 && p.x < f.x2 + 0.4 && p.z > f.z1 - 0.4 && p.z < f.z2 + 0.4
        );
        assert.ok(!inFurniture, `${phase}: spawn inside furniture at ${p.x},${p.z}`);
      }
      for (let i = 0; i < ps.length; i++) {
        for (let j = i + 1; j < ps.length; j++) {
          assert.ok(Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z) > 0.8, `${phase}: players ${i} and ${j} overlap`);
        }
      }
    }
  });
});

describe('difficulty grows with the group', () => {
  function startedWith(n) {
    const { room } = roomWith(n);
    // Fixed character without starting gear, so tests do not depend on chance.
    for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
    room.startMatch();
    room.stopLoop();
    return room;
  }

  test(`${BIG_GROUP}+ players get an extra Kreischer and one more side task`, () => {
    const small = startedWith(BIG_GROUP - 1);
    const big = startedWith(BIG_GROUP);
    const count = (r, type) => r.entities.entities.filter((e) => e.type === type).length;
    assert.equal(count(big, 'kreischer'), count(small, 'kreischer') + 1);
    const side = (r) => r.quests.activeQuests.filter((q) => q.type === 'side').length;
    assert.equal(side(big), side(small) + 1);
  });

  test('a big group gets a second Puppe from act 2', () => {
    const big = startedWith(10);
    big.entities.syncForAct(2);
    assert.equal(big.entities.entities.filter((e) => e.type === 'puppe').length, 2);
    const small = startedWith(4);
    small.entities.syncForAct(2);
    assert.equal(small.entities.entities.filter((e) => e.type === 'puppe').length, 1);
  });

  test('ten players survive a full server tick', () => {
    const room = startedWith(10);
    for (let i = 0; i < 20; i++) room.tick();
    assert.equal(room.players.size, 10);
  });
});
