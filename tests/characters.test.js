// Characters, skills, lobby readiness, chapter perks, difficulty and modifiers.
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/gameRoom.js';
import { CHARACTERS } from '../shared/characters.js';
import { ENTITY_META } from '../shared/constants.js';
import { getRoomCenter } from '../shared/mapData.js';

const rooms = [];
const fakeSocket = () => ({ readyState: 1, sent: [], send(raw) { this.sent.push(JSON.parse(raw)); }, close() {} });
const msgs = (ws, type) => ws.sent.filter((m) => m.type === type);

function lobby(names = ['Max', 'Lena']) {
  const room = new GameRoom('CHAR', () => {});
  rooms.push(room);
  const socks = names.map((name, i) => {
    const ws = fakeSocket();
    room.addPlayer(ws, `p${i}`, name, `client-char-${i}0000`);
    return ws;
  });
  const ps = names.map((_, i) => room.players.get(`p${i}`));
  const say = (i, msg) => room.handleMessage(`p${i}`, msg);
  return { room, ps, socks, say };
}

// A started match with the given characters, everyone in the dining room.
function playing(chars) {
  const { room, ps, socks, say } = lobby(chars.map((_, i) => ['Max', 'Lena', 'Tom', 'Mia'][i]));
  chars.forEach((c, i) => say(i, { type: 'update_profile', charId: c, ready: true }));
  say(0, { type: 'start_match' });
  room.stopLoop();
  room.entities.entities = [];
  room.traps = [];
  const c = getRoomCenter('dining');
  ps.forEach((p, i) => Object.assign(p, { x: c.x + i, y: 0, z: c.z, yaw: 0 }));
  for (const ws of socks) ws.sent.length = 0;
  return { room, ps, socks, say };
}

afterEach(() => {
  for (const r of rooms.splice(0)) r.stopLoop();
});

describe('lobby', () => {
  test('eight characters, each with passive, skill and cooldown', () => {
    assert.equal(CHARACTERS.length, 8);
    for (const c of CHARACTERS) {
      assert.ok(c.passive && c.skill.name && c.skill.text, c.id);
      assert.ok(c.skill.perChapter || c.skill.cooldown > 0, c.id);
    }
  });

  test('a character can only be taken once while others are free', () => {
    const { ps, socks, say } = lobby();
    say(0, { type: 'update_profile', charId: 'sanitaeter' });
    say(1, { type: 'update_profile', charId: 'sanitaeter' });
    assert.equal(ps[0].charId, 'sanitaeter');
    assert.equal(ps[1].charId, null);
    assert.match(msgs(socks[1], 'error').at(-1).message, /schon jemand/);
    const st = msgs(socks[1], 'room_state').at(-1);
    assert.equal(st.players.find((p) => p.id === 'p0').charId, 'sanitaeter');
  });

  test('with more players than characters, doubles are allowed', () => {
    const names = Array.from({ length: 9 }, (_, i) => `S${i}`);
    const { ps, say } = lobby(names);
    CHARACTERS.forEach((c, i) => say(i, { type: 'update_profile', charId: c.id }));
    say(8, { type: 'update_profile', charId: 'sicherheit' });
    assert.equal(ps[8].charId, 'sicherheit');
  });

  test('the host can only start once everyone has a character and is ready', () => {
    const { room, socks, say } = lobby();
    say(0, { type: 'update_profile', charId: 'sicherheit' });
    say(0, { type: 'start_match' });
    assert.equal(room.phase, 'lobby');
    assert.match(msgs(socks[0], 'error').at(-1).message, /Noch nicht bereit: Lena/);
    say(1, { type: 'update_profile', ready: true });
    assert.equal(room.players.get('p1').ready, false, 'no character, no ready');
    say(1, { type: 'update_profile', charId: 'archiv', ready: true });
    say(0, { type: 'start_match' });
    room.stopLoop();
    assert.equal(room.phase, 'playing');
  });

  test('picking another character takes the ready tick away', () => {
    const { ps, say } = lobby();
    say(1, { type: 'update_profile', charId: 'archiv', ready: true });
    assert.equal(ps[1].ready, true);
    say(1, { type: 'update_profile', charId: 'reinigung' });
    assert.equal(ps[1].ready, false);
  });

  test('only the host changes difficulty and modifiers', () => {
    const { room, socks, say } = lobby();
    say(1, { type: 'update_profile', difficulty: 'easy', modifiers: { oneLife: true } });
    assert.equal(room.settings.difficulty, 'normal');
    say(0, { type: 'update_profile', difficulty: 'nightmare', modifiers: { oneLife: true, bogus: true } });
    assert.equal(room.settings.difficulty, 'nightmare');
    assert.equal(room.settings.modifiers.oneLife, true);
    assert.ok(!('bogus' in room.settings.modifiers));
    assert.equal(msgs(socks[1], 'room_state').at(-1).settings.difficulty, 'nightmare');
  });
});

describe('starting gear and passives', () => {
  test('characters bring their starting items', () => {
    const { ps } = playing(['sicherheit', 'sanitaeter', 'kuechenhilfe', 'archiv']);
    const has = (p, id) => p.slots.some((s) => s?.itemId === id);
    assert.ok(has(ps[0], 'pistol'));
    assert.ok(has(ps[1], 'defib'));
    assert.ok(has(ps[2], 'treat'));
    assert.ok(has(ps[3], 'spellbook_chaos'));
  });

  test('security gets double reserve ammo', () => {
    const { room, ps } = playing(['sicherheit']);
    const normal = room.makeSlot('pistol');
    assert.equal(ps[0].slots.find((s) => s?.itemId === 'pistol').reserve, normal.reserve * 2);
  });

  test('without a pick, a free character is assigned at the start', () => {
    const { room, ps, say } = lobby();
    say(0, { type: 'update_profile', charId: 'sicherheit' });
    room.startMatch();
    room.stopLoop();
    assert.ok(ps[1].charId && ps[1].charId !== 'sicherheit');
  });

  test('a paramedic revives to full health', () => {
    const { room, ps } = playing(['sanitaeter', 'archiv']);
    room.harmPlayer(ps[1], 999);
    room.revivePlayer(ps[1], ps[0]);
    assert.equal(ps[1].hp, 100);
  });

  test('house tech breaks barricades twice as fast', () => {
    const { room, ps } = playing(['haustechnik']);
    const id = room.barricadedDoors[0];
    room.handleInteract(ps[0], { targetKind: 'door', targetId: id });
    room.handleInteract(ps[0], { targetKind: 'door', targetId: id });
    assert.equal(room.doorsState[id].locked, false);
  });

  test('archive sees what kind each book page is', () => {
    const { room, ps, socks } = playing(['archiv', 'sicherheit']);
    room.tick();
    const st = msgs(socks[1], 'world_state').at(-1);
    const book = st.players.find((p) => p.id === ps[0].id).slots.find((s) => s?.itemId === 'spellbook_chaos');
    assert.equal(book.pageKinds.length, book.pages.length);
    for (const k of book.pageKinds) assert.ok(['good', 'funny', 'bad'].includes(k));
  });
});

describe('skills on X', () => {
  const useX = (room, p) => room.handleMessage(p.id, { type: 'use_skill' });

  test('cooldowns: a second use right away does nothing', () => {
    const { room, ps, socks } = playing(['sanitaeter']);
    ps[0].hp = 50;
    useX(room, ps[0]);
    assert.equal(ps[0].hp, 80);
    useX(room, ps[0]);
    assert.equal(ps[0].hp, 80);
    assert.match(msgs(socks[0], 'event_feed').at(-1).text, /lädt noch/);
    for (let i = 0; i < 20 * 46; i++) room.tick();
    useX(room, ps[0]);
    assert.equal(ps[0].hp, 100);
  });

  test('Blendlicht stuns a monster in front, not one behind', () => {
    const { room, ps } = playing(['sicherheit']);
    const me = ps[0];
    me.yaw = 0; // looking towards -z
    const front = room.entities.createEntity('f', 'horcher', { x: me.x, y: 0, z: me.z - 4 });
    const back = room.entities.createEntity('b', 'horcher', { x: me.x, y: 0, z: me.z + 4 });
    room.entities.entities = [front, back];
    useX(room, me);
    assert.ok(front.stunTimer >= 3);
    assert.ok(!(back.stunTimer > 0));
  });

  test('Tür verriegeln locks the nearest door for 15 s', () => {
    const { room, ps } = playing(['haustechnik']);
    const me = ps[0];
    Object.assign(me, { x: -16.6, y: 0, z: -1.5 });
    useX(room, me);
    const st = room.doorsState.d_sw_dining;
    assert.equal(st.locked, true);
    assert.ok(st.lockdownUntil > Date.now() + 14000);
  });

  test('Generalschlüssel opens a barricade once per chapter', () => {
    const { room, ps } = playing(['nachtportier']);
    const me = ps[0];
    room.barricadedDoors = ['d_sw_dining'];
    Object.assign(room.doorsState.d_sw_dining, { open: false, locked: true, barricade: 4 });
    Object.assign(me, { x: -16.6, y: 0, z: -1.5 });
    useX(room, me);
    assert.equal(room.doorsState.d_sw_dining.locked, false);
    Object.assign(room.doorsState.d_sw_dining, { open: false, locked: true, barricade: 4 });
    useX(room, me);
    assert.equal(room.doorsState.d_sw_dining.locked, true, 'only once per chapter');
    room.quests.act = 2;
    useX(room, me);
    assert.equal(room.doorsState.d_sw_dining.locked, false);
  });

  test('Seifenspur leaves three puddles, and cleaning staff never slip', () => {
    const { room, ps } = playing(['reinigung']);
    const before = room.oilPuddles.length;
    useX(room, ps[0]);
    assert.equal(room.oilPuddles.length, before + 3);
    room.oilPuddles.push({ id: 'o', x: ps[0].x, y: 0.03, z: ps[0].z - 0.3, ttl: 10 });
    ps[0].input = { f: 1, r: 0, sprint: false, crouch: false, yaw: 0, pitch: 0 };
    room.tick();
    assert.equal(ps[0].oilSlipTimer || 0, 0);
  });

  test('Entlarven reveals a clone nearby', () => {
    const { room, ps } = playing(['archiv', 'sicherheit']);
    const clone = room.entities.spawnClone(ps[1]);
    Object.assign(clone, { x: ps[0].x + 5, y: 0, z: ps[0].z });
    useX(room, ps[0]);
    assert.equal(clone.disguise.revealed, true);
  });

  test('Brotzeit refills stamina around you', () => {
    const { room, ps } = playing(['kuechenhilfe', 'sicherheit']);
    ps[1].stamina = 5;
    useX(room, ps[0]);
    assert.equal(ps[1].stamina, 100);
  });

  test('Durchsage sends the monsters of your floor somewhere far away', () => {
    const { room, ps } = playing(['rezeption']);
    const e = room.entities.createEntity('h', 'portier', { x: ps[0].x + 6, y: 0, z: ps[0].z });
    room.entities.entities = [e];
    useX(room, ps[0]);
    assert.ok(e.lureTimer > 10);
    assert.ok(Math.hypot(e.lure.x - ps[0].x, e.lure.z - ps[0].z) > 22);
  });

  test('every character has a working skill', () => {
    for (const c of CHARACTERS) {
      const { room, ps } = playing([c.id]);
      assert.doesNotThrow(() => room.handleMessage(ps[0].id, { type: 'use_skill' }), c.id);
      room.tick();
    }
  });
});

describe('chapter perks', () => {
  test('every player gets two choices at a new chapter and can take one', () => {
    const { room, ps, socks } = playing(['sicherheit', 'archiv']);
    room.pendingNextAct = 2;
    room.advanceToNextChapter('stealth', 'Team');
    const offer = msgs(socks[0], 'perk_offer').at(-1);
    assert.equal(offer.options.length, 2);
    assert.notEqual(offer.options[0].id, offer.options[1].id);
    room.handleMessage(ps[0].id, { type: 'choose_perk', perkId: offer.options[0].id });
    assert.deepEqual(ps[0].perks, [offer.options[0].id]);
    room.handleMessage(ps[0].id, { type: 'choose_perk', perkId: offer.options[1].id });
    assert.equal(ps[0].perks.length, 1, 'only one per offer');
  });

  test('perks cannot be chosen without an offer', () => {
    const { room, ps } = playing(['sicherheit']);
    room.handleMessage(ps[0].id, { type: 'choose_perk', perkId: 'tough' });
    assert.deepEqual(ps[0].perks, []);
  });

  test('Dickes Fell takes 15 % off monster damage, Routine shortens the cooldown', () => {
    const { room, ps } = playing(['sanitaeter', 'archiv']);
    ps[1].perks = ['tough'];
    room.damagePlayer(ps[1], 40, { type: 'horcher' });
    assert.equal(ps[1].hp, 100 - 34);
    ps[0].perks = ['cooldown'];
    room.handleMessage(ps[0].id, { type: 'use_skill' });
    assert.equal(ps[0].skillCd, 45 * 0.75);
  });
});

describe('difficulty and modifiers', () => {
  function withSettings(settings) {
    const { room, say } = lobby(['Max']);
    say(0, { type: 'update_profile', charId: 'archiv', ...settings });
    say(0, { type: 'start_match' });
    room.stopLoop();
    room.entities.entities = [];
    return { room, me: room.players.get('p0') };
  }

  test('nightmare: monsters have more health and hit harder, easy the other way round', () => {
    const hard = withSettings({ difficulty: 'nightmare' });
    const easy = withSettings({ difficulty: 'easy' });
    const hp = (r) => r.entities.createEntity('x', 'portier', 'dining').maxHp;
    assert.ok(hp(hard.room) > hp(easy.room));
    hard.room.damagePlayer(hard.me, 20, { type: 'portier' });
    easy.room.damagePlayer(easy.me, 20, { type: 'portier' });
    assert.equal(hard.me.hp, 100 - 27);
    assert.equal(easy.me.hp, 100 - 14);
    assert.ok(ENTITY_META.portier.hp > 0);
  });

  test('blood moon modifier forces the blood moon', () => {
    for (let i = 0; i < 5; i++) assert.equal(withSettings({ modifiers: { bloodMoon: true } }).room.spellState.moon.id, 'blood');
  });

  test('one life: nobody can be revived', () => {
    const { room } = withSettings({ modifiers: { oneLife: true } });
    const ws = fakeSocket();
    room.addPlayer(ws, 'p9', 'Lena', 'client-char-90000');
    const lena = room.players.get('p9');
    room.harmPlayer(lena, 999);
    assert.equal(room.revivePlayer(lena, room.players.get('p0')), false);
    assert.equal(lena.alive, false);
  });

  test('no safe lobby: monsters notice players in the lobby', () => {
    const safe = withSettings({});
    const unsafe = withSettings({ modifiers: { noSafeLobby: true } });
    for (const { room, me } of [safe, unsafe]) Object.assign(me, { ...getRoomCenter('lobby') });
    const monster = (room) => ({ x: room.players.get('p0').x + 3, y: 0, z: room.players.get('p0').z });
    assert.equal(safe.room.entities.findDetectablePlayer(monster(safe.room), [safe.me], 20, safe.room.doorsState), null);
    assert.equal(unsafe.room.entities.findDetectablePlayer(monster(unsafe.room), [unsafe.me], 20, unsafe.room.doorsState), unsafe.me);
  });
});
