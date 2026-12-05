// Monster weapons, the Springteufel, the bigger map and the corpse mission.
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/gameRoom.js';
import { EntityManager } from '../server/entities.js';
import { ENEMY_WEAPONS, ENTITY_META, JESTER_MAX_TEMPO, JESTER_MIN_TEMPO } from '../shared/constants.js';
import { DOORWAYS, ROOM_MAP, WORLD_TERMINALS, findPath, getRoomCenter } from '../shared/mapData.js';

const rooms = [];
const fakeSocket = () => ({ readyState: 1, sent: [], send(raw) { this.sent.push(JSON.parse(raw)); }, close() {} });

function playing(names = ['Max', 'Lena']) {
  const room = new GameRoom('ENEMY', () => {});
  rooms.push(room);
  const socks = names.map((name, i) => {
    const ws = fakeSocket();
    room.addPlayer(ws, `p${i}`, name, `client-enemy-${i}000`);
    return ws;
  });
  // Fixed character without starting gear, so tests do not depend on chance.
  for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
  room.startMatch();
  room.stopLoop();
  const ps = names.map((_, i) => room.players.get(`p${i}`));
  for (const ws of socks) ws.sent.length = 0;
  return { room, ps, socks };
}

const msgs = (ws, type) => ws.sent.filter((m) => m.type === type);

// One monster alone in the dining room with one player at a given distance.
function duel(type, distance) {
  const { room, ps, socks } = playing(['Max']);
  const c = getRoomCenter('dining');
  const e = room.entities.createEntity(`test_${type}`, type, { x: c.x - distance / 2, y: c.y, z: c.z });
  room.entities.entities = [e];
  Object.assign(ps[0], { x: c.x + distance / 2, y: c.y, z: c.z, hp: 100 });
  return { room, me: ps[0], e, ws: socks[0] };
}

afterEach(() => {
  for (const r of rooms.splice(0)) r.stopLoop();
});

describe('tougher monsters', () => {
  test('have 25 % more health', () => {
    const { room } = playing(['Max']);
    const e = room.entities.createEntity('x', 'portier', 'dining');
    assert.equal(e.maxHp, Math.round(ENTITY_META.portier.hp * 1.25));
  });
});

describe('thrown weapons', () => {
  test('a monster with a weapon throws at a player in range and line of sight', () => {
    const { room, me, e, ws } = duel('schlaechter', 8);
    e.throwCooldown = 0;
    for (let i = 0; i < 40 && room.projectiles.length === 0; i++) room.tick();
    assert.equal(room.projectiles.length, 1, 'a cleaver should be in the air');
    assert.equal(room.projectiles[0].kind, 'cleaver');
    for (let i = 0; i < 40 && room.projectiles.length > 0; i++) room.tick();
    assert.ok(me.hp < 100, 'the cleaver should hit');
    const feed = msgs(ws, 'event_feed').map((m) => m.text).join(' ');
    assert.match(feed, /Getroffen von einem Hackbeil/);
  });

  test('no throws from up close, there they hit with their hands', () => {
    const { room, e } = duel('portier', 2);
    e.throwCooldown = 0;
    for (let i = 0; i < 10; i++) room.tick();
    assert.equal(room.projectiles.length, 0);
  });

  test('walls stop thrown weapons', () => {
    const { room } = playing(['Max']);
    const d = getRoomCenter('dining');
    // From the dining room straight into the security room wall.
    room.projectiles.push({ id: 'w', kind: 'bottle', label: 'einer Flasche', ownerType: 'direktor', x: d.x, y: 1.35, z: d.z, vx: 0, vz: 15, ttl: 3, dmg: 20 });
    for (let i = 0; i < 40; i++) room.tick();
    assert.equal(room.projectiles.length, 0);
  });

  test('rats are too small to be hit', () => {
    const { room, ps } = playing(['Max', 'Lena']);
    const c = getRoomCenter('dining');
    const lena = ps[1];
    Object.assign(lena, { x: c.x, y: 0, z: c.z, hp: 100 });
    room.turnIntoRat(lena, ps[0]);
    room.entities.entities = [];
    room.projectiles.push({ id: 'r', kind: 'suitcase', label: 'einem Koffer', ownerType: 'portier', x: c.x - 3, y: 1.35, z: c.z, vx: 12, vz: 0, ttl: 1, dmg: 16 });
    for (let i = 0; i < 20; i++) room.tick();
    assert.equal(lena.hp, 100);
  });

  test('every weapon monster carries a weapon, the others do not', () => {
    assert.deepEqual(Object.keys(ENEMY_WEAPONS).sort(), ['daemon', 'direktor', 'portier', 'puppe', 'schlaechter']);
  });
});

describe('Springteufel', () => {
  test('is rare: appears in roughly a third to half of the matches', () => {
    let spawned = 0;
    const runs = 400;
    for (let i = 0; i < runs; i++) {
      const em = new EntityManager({ spellState: { moon: { id: 'full' } }, quests: { unlockedFlags: {} } });
      em.syncForAct(1);
      em.syncForAct(2);
      em.syncForAct(3);
      em.syncForAct(4);
      if (em.entities.some((e) => e.type === 'jester')) spawned++;
    }
    const share = spawned / runs;
    assert.ok(share > 0.35 && share < 0.65, `appeared in ${(share * 100).toFixed(0)} % of matches`);
  });

  test('never before act 2 and at most once', () => {
    const em = new EntityManager({ spellState: { moon: { id: 'blood' } }, quests: { unlockedFlags: {} } });
    em.syncForAct(1);
    assert.ok(!em.entities.some((e) => e.type === 'jester'));
    for (let i = 0; i < 5; i++) em.syncForAct(5);
    assert.ok(em.entities.filter((e) => e.type === 'jester').length <= 1);
  });

  test('the box cannot bite, plays faster and faster, then pops out and hunts', () => {
    const { room, me, e, ws } = duel('jester', 1.0);
    assert.equal(e.tempo, JESTER_MIN_TEMPO);
    for (let i = 0; i < 20; i++) room.tick();
    assert.equal(me.hp, 100, 'the closed box does not attack');
    const t1 = e.tempo;
    for (let i = 0; i < 20; i++) room.tick();
    assert.ok(e.tempo > t1, 'the tune speeds up');
    e.tempo = JESTER_MAX_TEMPO - 0.001;
    room.tick();
    assert.equal(e.popped, true);
    const feed = msgs(ws, 'event_feed').map((m) => m.text).join(' ');
    assert.match(feed, /SPRINGTEUFEL/);
    for (let i = 0; i < 40; i++) room.tick();
    assert.ok(me.hp < 100, 'once out, it attacks');
  });

  test('the closed box is armoured, and hitting it speeds the tune up', () => {
    const { room, e } = duel('jester', 10);
    const hp = e.hp;
    const tempo = e.tempo;
    room.entities.damageEntity(e, 100, false, null);
    assert.equal(hp - e.hp, 30);
    assert.ok(e.tempo > tempo);
    e.popped = true;
    const hp2 = e.hp;
    room.entities.damageEntity(e, 100, false, null);
    assert.equal(hp2 - e.hp, 100);
  });

  test('goes back into its box after a while', () => {
    const { room, e } = duel('jester', 20);
    e.popped = true;
    e.popTimer = 0.2;
    for (let i = 0; i < 10; i++) room.tick();
    assert.equal(e.popped, false);
    // Back in the box the crank starts again from the slow tempo.
    assert.ok(e.tempo < JESTER_MIN_TEMPO + 0.05, `tempo ${e.tempo}`);
  });

  test('the world state carries tempo and popped only for the jester', () => {
    const { room, ws } = duel('jester', 20);
    room.entities.entities.push(room.entities.createEntity('h', 'horcher', 'boiler'));
    room.tick();
    const st = msgs(ws, 'world_state').at(-1);
    const jester = st.entities.find((x) => x.type === 'jester');
    const other = st.entities.find((x) => x.type === 'horcher');
    assert.equal(typeof jester.tempo, 'number');
    assert.equal(jester.popped, false);
    assert.ok(!('tempo' in other));
  });
});

describe('bigger map and corpse mission', () => {
  const open = Object.fromEntries(DOORWAYS.map((d) => [d.id, { open: true, locked: false }]));
  const length = (path) => path.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0);

  test('every room of the new west wing can be reached from the lobby', () => {
    for (const id of ['wintergarden', 'greenhouse', 'cemetery', 'gardener_shed']) {
      assert.ok(ROOM_MAP[id], id);
      const path = findPath(getRoomCenter('lobby'), getRoomCenter(id), open);
      assert.ok(path && path.length > 0, `no way to ${id}`);
    }
  });

  test('both possible furnaces are far away from every corpse spot', () => {
    const furnaces = WORLD_TERMINALS.filter((t) => t.kind === 'garden_furnace');
    assert.deepEqual(furnaces.map((f) => f.roomId).sort(), ['bell_tower', 'gardener_shed']);
    for (let i = 0; i < 30; i++) {
      const { room } = playing(['Max']);
      const corpse = room.quests.props.find((p) => p.isCorpse);
      for (const f of furnaces) {
        const path = findPath(corpse.pos, { x: f.pos[0], y: f.pos[1], z: f.pos[2] }, open);
        assert.ok(length(path) > 75, `${f.id}: route only ${Math.round(length(path))} m`);
      }
    }
  });

  test('the corpse spot changes between matches', () => {
    const spots = new Set();
    for (let i = 0; i < 30; i++) {
      const { room } = playing(['Max']);
      const c = room.quests.props.find((p) => p.isCorpse);
      spots.add(`${c.pos.x},${c.pos.z}`);
    }
    assert.ok(spots.size >= 3);
  });

  test('the crypt crematorium and the boiler no longer burn the corpse', () => {
    const { room, ps } = playing(['Max']);
    const me = ps[0];
    const corpse = room.quests.props.find((p) => p.isCorpse);
    Object.assign(me, { x: corpse.pos.x, y: -4.5, z: corpse.pos.z });
    room.giveItem(me, 'lighter_fuel');
    room.interactTerminal(me, 'term_crematorium');
    room.interactTerminal(me, 'term_boiler_furnace');
    assert.equal(room.quests.unlockedFlags.corpseBurned, false);
  });

  for (const [active, other, at] of [
    ['term_garden_furnace', 'term_tower_furnace', { x: -59, y: 0, z: -14 }],
    ['term_tower_furnace', 'term_garden_furnace', { x: 29, y: 4.5, z: -13.5 }],
  ]) {
    test(`only the burning furnace works (${active})`, () => {
      const { room, ps } = playing(['Max']);
      room.activeFurnace = active;
      const me = ps[0];
      const corpse = room.quests.props.find((p) => p.isCorpse);
      Object.assign(me, at);
      corpse.pos = { x: at.x, y: at.y + 0.55, z: at.z + 0.5 };
      room.interactTerminal(me, active);
      assert.equal(room.quests.unlockedFlags.corpseBurned, false, 'no fuel, no fire');
      room.giveItem(me, 'lighter_fuel');
      room.interactTerminal(me, other);
      assert.equal(room.quests.unlockedFlags.corpseBurned, false, 'the cold furnace does nothing');
      room.interactTerminal(me, active);
      assert.equal(room.quests.unlockedFlags.corpseBurned, true);
      assert.equal(room.quests.unlockedFlags.exitUnlocked, true);
    });
  }

  test('the crypt note names the furnace that burns', () => {
    const { room, ps, socks } = playing(['Max']);
    room.activeFurnace = 'term_tower_furnace';
    room.interactTerminal(ps[0], 'term_crematorium');
    const text = msgs(socks[0], 'event_feed').at(-1).text;
    assert.match(text, /Glockenturm/);
  });

  test('the corpse groans and makes noise while it is carried', () => {
    const { room, ps, socks } = playing(['Max']);
    const me = ps[0];
    const corpse = room.quests.props.find((p) => p.isCorpse);
    Object.assign(me, { x: corpse.pos.x, y: -4.5, z: corpse.pos.z });
    corpse.carriers = [me.id];
    me.carryingHeavyId = corpse.id;
    for (let i = 0; i < 20 * 16; i++) room.tick();
    const groans = msgs(socks[0], 'sound_event').filter((m) => m.sound === 'whisper_mimic');
    assert.ok(groans.length >= 1);
  });
});
