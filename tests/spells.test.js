// Unit tests for the spell system and the rat curse. They drive a GameRoom
// directly with fake sockets, no network involved.
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/gameRoom.js';
import {
  BOOK_SPELLS,
  WALL_SPELLS,
  createSpellState,
  pickWallSpot,
  rollBookPages,
  rollWallCount,
} from '../server/spells.js';
import { DOORWAYS, ROOMS, getRoomCenter } from '../shared/mapData.js';

const rooms = [];

function fakeSocket() {
  return {
    readyState: 1,
    sent: [],
    send(raw) {
      this.sent.push(JSON.parse(raw));
    },
    close() {
      this.readyState = 3;
    },
  };
}

// Room in "playing" phase with the given players standing next to each other.
function playingRoom(names) {
  const room = new GameRoom('TEST', () => {});
  rooms.push(room);
  const players = names.map((name, i) => {
    const ws = fakeSocket();
    const id = `p${i}`;
    room.addPlayer(ws, id, name, `client-test-${i}000`);
    return { id, ws, get p() { return room.players.get(id); } };
  });
  // Fixed character without starting gear, so tests do not depend on chance.
  for (const pl of room.players.values()) pl.charId ??= 'nachtportier';
  room.startMatch();
  room.stopLoop();
  players.forEach((pl, i) => {
    pl.p.x = i * 0.8;
    pl.p.y = 0;
    pl.p.z = 7;
  });
  for (const pl of players) pl.ws.sent.length = 0;
  return { room, players };
}

const messages = (ws, type) => ws.sent.filter((m) => m.type === type);

afterEach(() => {
  for (const r of rooms.splice(0)) r.stopLoop();
});

describe('spell state', () => {
  test('every spell gets its own code name, and names map back', () => {
    const st = createSpellState();
    const names = [...BOOK_SPELLS, ...WALL_SPELLS].map((s) => st.nameById[s.id]);
    assert.equal(new Set(names).size, names.length);
    for (const s of [...BOOK_SPELLS, ...WALL_SPELLS]) assert.equal(st.idByName[st.nameById[s.id]], s.id);
  });

  test('code names are shuffled between matches', () => {
    const seen = new Set();
    for (let i = 0; i < 20; i++) seen.add(createSpellState().nameById.rat);
    assert.ok(seen.size > 3, 'rat should not always have the same name');
  });

  test('book pages are code names of book spells', () => {
    const st = createSpellState();
    const bookNames = new Set(BOOK_SPELLS.map((s) => st.nameById[s.id]));
    const pages = rollBookPages(st, false, 3);
    assert.equal(pages.length, 3);
    for (const p of pages) assert.ok(bookNames.has(p));
  });

  test('wall inscriptions stay rare', () => {
    const st = createSpellState();
    st.moon = { ...st.moon, wallBonus: 0 };
    let total = 0;
    for (let i = 0; i < 2000; i++) {
      const n = rollWallCount(st);
      assert.ok(n >= 0 && n <= 3);
      total += n;
    }
    assert.ok(total / 2000 < 1.2, `average ${total / 2000} walls per match is too many`);
  });

  test('wall spots sit on a room wall and keep away from doorways', () => {
    for (let i = 0; i < 200; i++) {
      const spot = pickWallSpot();
      assert.ok(spot);
      const r = ROOMS.find((room) => room.id === spot.roomId);
      const [x, , z] = spot.pos;
      assert.ok(x >= r.x1 - 0.01 && x <= r.x2 + 0.01 && z >= r.z1 - 0.01 && z <= r.z2 + 0.01);
      const onX = Math.abs(x - r.x1) < 0.25 || Math.abs(x - r.x2) < 0.25;
      const onZ = Math.abs(z - r.z1) < 0.25 || Math.abs(z - r.z2) < 0.25;
      assert.ok(onX || onZ, 'spot must be on a wall');
      for (const d of DOORWAYS) {
        if (d.a !== r.id && d.b !== r.id) continue;
        const wallCoord = d.axis === 'x' ? x : z;
        const along = d.axis === 'x' ? z : x;
        if (Math.abs(wallCoord - d.pos) < 0.2) assert.ok(Math.abs(along - d.center) > d.width / 2, `blocks ${d.id}`);
      }
    }
  });
});

describe('every spell', () => {
  for (const spell of [...BOOK_SPELLS, ...WALL_SPELLS]) {
    test(`${spell.id} runs and announces only its code name`, () => {
      const { room, players } = playingRoom(['Max', 'Lena', 'Tom']);
      const [caster, other] = players;
      room.castSpell(caster.p, spell.id, WALL_SPELLS.includes(spell) ? 'wall' : 'book');
      const cast = messages(other.ws, 'spell_cast');
      assert.equal(cast.length, 1);
      assert.equal(cast[0].codename, room.spellState.nameById[spell.id]);
      assert.equal(typeof cast[0].effectText, 'string');
      assert.ok(cast[0].effectText.length > 5);
      assert.ok(!('spellId' in cast[0]));
      // The tick must keep working after any spell.
      room.tick();
    });
  }

  test('also work alone (no other players)', () => {
    for (const spell of [...BOOK_SPELLS, ...WALL_SPELLS]) {
      const { room, players } = playingRoom(['Solo']);
      assert.doesNotThrow(() => room.castSpell(players[0].p, spell.id, 'book'), spell.id);
      room.tick();
    }
  });
});

describe('spellbook', () => {
  test('using the book spends the shown page', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    const me = players[0].p;
    const slot = room.makeSlot('spellbook_chaos');
    me.slots[2] = slot;
    me.activeSlot = 2;
    const firstPage = slot.pages[0];
    room.castSpellbook(me, false, slot);
    const cast = messages(players[1].ws, 'spell_cast')[0];
    assert.equal(cast.codename, firstPage);
    assert.equal(slot.charges, 2);
    assert.equal(slot.pages.length, 2);
  });

  test('pages survive dropping and picking up the book', () => {
    const { room, players } = playingRoom(['Max']);
    const me = players[0].p;
    me.slots[2] = room.makeSlot('spellbook_cursed');
    const pages = [...me.slots[2].pages];
    me.activeSlot = 2;
    room.dropActiveItem(me);
    const drop = room.droppedItems.at(-1);
    room.handleInteract(me, { targetKind: 'dropped_item', targetId: drop.id });
    const picked = me.slots.find((s) => s && s.itemId === 'spellbook_cursed');
    assert.deepEqual(picked.pages, pages);
  });
});

describe('rat curse', () => {
  test('turns someone else into a rat, without naming the caster', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    const [caster, victim] = players;
    room.castSpell(caster.p, 'rat', 'book');

    assert.equal(victim.p.isRat, true);
    assert.equal(caster.p.isRat, false);

    const pub = messages(victim.ws, 'spell_cast')[0];
    assert.equal(pub.casterName, null);
    assert.match(pub.effectText, /Akt der Liebe/);
    assert.doesNotMatch(pub.effectText, /Max/);
    assert.doesNotMatch(pub.effectText, /[Kk]üss|[Ss]chmatz/);

    const feed = messages(victim.ws, 'event_feed').map((m) => m.text).join(' ');
    assert.doesNotMatch(feed, /Max/);

    // Only the caster gets the private hint.
    const secret = messages(caster.ws, 'rat_secret');
    assert.equal(secret.length, 1);
    assert.equal(secret[0].victimId, victim.id);
    assert.match(secret[0].text, /Schmatz/);
    assert.equal(messages(victim.ws, 'rat_secret').length, 0);
  });

  test('the world state shows the rat but not who cast it', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    room.castSpell(players[0].p, 'rat', 'book');
    players[1].ws.sent.length = 0;
    room.tick();
    const state = messages(players[1].ws, 'world_state').at(-1);
    const rat = state.players.find((p) => p.id === players[1].id);
    assert.equal(rat.isRat, true);
    assert.ok(!JSON.stringify(state).includes('ratCasterId'));
  });

  test('a rat cannot use items, shoot or pick things up', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    room.castSpell(players[0].p, 'rat', 'book');
    const rat = players[1].p;
    rat.slots[2] = room.makeSlot('medkit');
    rat.activeSlot = 2;
    rat.hp = 40;
    room.useActiveItem(rat, {});
    assert.equal(rat.hp, 40);
    assert.ok(rat.slots[2]);
    const before = room.droppedItems.length;
    room.handleInteract(rat, { targetKind: 'dropped_item', targetId: room.droppedItems[0].id });
    assert.equal(room.droppedItems.length, before);
  });

  test('petting by someone else does nothing', () => {
    const { room, players } = playingRoom(['Max', 'Lena', 'Tom']);
    room.castSpell(players[0].p, 'rat', 'book');
    const rat = [players[1], players[2]].find((pl) => pl.p.isRat);
    const bystander = [players[1], players[2]].find((pl) => !pl.p.isRat);
    room.handleInteract(bystander.p, { targetKind: 'rat', targetId: rat.id });
    assert.equal(rat.p.isRat, true);
  });

  test('a kiss from the caster breaks the curse', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    const [caster, victim] = players;
    room.castSpell(caster.p, 'rat', 'book');
    room.handleInteract(caster.p, { targetKind: 'rat', targetId: victim.id });
    assert.equal(victim.p.isRat, false);
    const feed = messages(victim.ws, 'event_feed').map((m) => m.text).join(' ');
    assert.match(feed, /Akt der Liebe/);
  });

  test('the kiss only works up close', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    const [caster, victim] = players;
    room.castSpell(caster.p, 'rat', 'book');
    caster.p.x = victim.p.x + 10;
    room.handleInteract(caster.p, { targetKind: 'rat', targetId: victim.id });
    assert.equal(victim.p.isRat, true);
  });

  test('even a dead caster can still break it as a ghost', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    const [caster, victim] = players;
    room.castSpell(caster.p, 'rat', 'book');
    room.harmPlayer(caster.p, 999);
    assert.equal(caster.p.alive, false);
    room.handleInteract(caster.p, { targetKind: 'rat', targetId: victim.id });
    assert.equal(victim.p.isRat, false);
  });

  test('if the caster leaves for good, the curse fades after 30 s', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    const [caster, victim] = players;
    room.castSpell(caster.p, 'rat', 'book');
    room.players.delete(caster.id);
    room.updatePlayerMagic(victim.p, 20);
    assert.equal(victim.p.isRat, true);
    room.updatePlayerMagic(victim.p, 11);
    assert.equal(victim.p.isRat, false);
  });

  test('alone, the caster becomes the rat and is freed by self-love', () => {
    const { room, players } = playingRoom(['Solo']);
    const me = players[0].p;
    room.castSpell(me, 'rat', 'book');
    assert.equal(me.isRat, true);
    room.updatePlayerMagic(me, 61);
    assert.equal(me.isRat, false);
  });

  test('a rat is noticed by monsters only up close', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    room.castSpell(players[0].p, 'rat', 'book');
    const rat = players[1].p;
    // The lobby is a safe zone, so test in the dining room.
    const c = getRoomCenter('dining');
    Object.assign(rat, { x: c.x, y: c.y, z: c.z });
    const monster = { x: rat.x + 6, y: 0, z: rat.z };
    assert.equal(room.entities.findDetectablePlayer(monster, [rat], 10, room.doorsState), null);
    monster.x = rat.x + 3;
    assert.equal(room.entities.findDetectablePlayer(monster, [rat], 10, room.doorsState), rat);
  });
});

describe('wall inscriptions', () => {
  test('can only be read up close, then disappear', () => {
    const { room, players } = playingRoom(['Max', 'Lena']);
    room.wallSpells = [];
    room.spawnWallSpell(false);
    const wall = room.wallSpells[0];
    const me = players[0].p;

    room.handleInteract(me, { targetKind: 'wall_spell', targetId: wall.id });
    if (Math.hypot(wall.pos[0] - me.x, wall.pos[2] - me.z) >= 3.5) assert.equal(room.wallSpells.length, 1);

    me.x = wall.pos[0];
    me.y = wall.pos[1] - 1.65;
    me.z = wall.pos[2];
    room.handleInteract(me, { targetKind: 'wall_spell', targetId: wall.id });
    assert.equal(room.wallSpells.length, 0);
    const cast = messages(players[1].ws, 'spell_cast').at(-1);
    assert.equal(cast.source, 'wall');
    assert.equal(cast.codename, wall.codename);
  });

  test('the world state shows the code name, not the spell', () => {
    const { room, players } = playingRoom(['Max']);
    room.wallSpells = [];
    room.spawnWallSpell(false);
    room.tick();
    const state = messages(players[0].ws, 'world_state').at(-1);
    assert.equal(state.wallSpells.length, 1);
    assert.deepEqual(Object.keys(state.wallSpells[0]).sort(), ['codename', 'id', 'pos', 'rotY']);
  });
});
