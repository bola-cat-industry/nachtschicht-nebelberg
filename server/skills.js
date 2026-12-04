// Character skills, chapter perks and the host's difficulty settings.
// Data (names, texts, cooldowns) lives in shared/characters.js.
import { CHARACTERS, CHARACTER_MAP, DIFFICULTIES, MODIFIERS, PERKS, PERK_MAP } from '../shared/characters.js';
import { DOORWAYS, ROOMS, getFloorFromY, getRoomCenter } from '../shared/mapData.js';
import { MSG } from '../shared/protocol.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function defaultSettings() {
  return { difficulty: 'normal', modifiers: { bloodMoon: false, noSafeLobby: false, oneLife: false } };
}

export function updateSettings(room, msg) {
  if (typeof msg.difficulty === 'string' && DIFFICULTIES[msg.difficulty]) room.settings.difficulty = msg.difficulty;
  if (msg.modifiers && typeof msg.modifiers === 'object') {
    for (const id of Object.keys(MODIFIERS)) {
      if (typeof msg.modifiers[id] === 'boolean') room.settings.modifiers[id] = msg.modifiers[id];
    }
  }
}

export const difficultyOf = (room) => DIFFICULTIES[room.settings?.difficulty] || DIFFICULTIES.normal;
export const hasModifier = (room, id) => Boolean(room.settings?.modifiers?.[id]);
export const hasPerk = (p, id) => Boolean(p.perks?.includes(id));

// ------------------------------------------------------------ choosing

// Every character once per room, as long as there are free ones left
// (with 9 or 10 players some have to be doubled).
export function canPick(room, p, charId) {
  if (!CHARACTER_MAP[charId]) return false;
  const others = [...room.players.values()].filter((o) => o.id !== p.id && !o.disconnected);
  const taken = new Set(others.map((o) => o.charId).filter(Boolean));
  if (!taken.has(charId)) return true;
  return CHARACTERS.every((c) => taken.has(c.id));
}

export function freeCharacter(room, p) {
  const free = CHARACTERS.filter((c) => canPick(room, p, c.id) && ![...room.players.values()].some((o) => o.id !== p.id && o.charId === c.id));
  return (free.length ? pick(free) : pick(CHARACTERS)).id;
}

export function setCharacter(p, charId) {
  p.charId = charId;
  p.role = CHARACTER_MAP[charId].name;
}

// ------------------------------------------------------------ match start

export function applyCharacterAtStart(room, p) {
  if (!p.charId) setCharacter(p, freeCharacter(room, p));
  const ch = CHARACTER_MAP[p.charId];
  p.skillCd = 0;
  p.keyUsedAct = 0;
  p.perks = [];
  p.perkOffer = null;
  p.regenTimer = 20;
  for (const itemId of ch.startItems) {
    const slot = room.giveItem(p, itemId, 100, itemId === 'treat' ? 5 : itemId === 'spellbook_chaos' ? 3 : 1);
    if (slot && itemId === 'pistol') slot.reserve = (slot.reserve || 0) * 2;
  }
}

// ------------------------------------------------------------ skills

export function skillState(room, p) {
  const ch = CHARACTER_MAP[p.charId];
  if (!ch) return null;
  if (ch.skill.perChapter) return { ready: p.keyUsedAct !== room.quests.act, cd: 0 };
  return { ready: (p.skillCd || 0) <= 0, cd: Math.ceil(p.skillCd || 0) };
}

function forward(p) {
  return { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };
}

function nearestDoor(p, maxDist, filter) {
  let best = null;
  let bestD = maxDist;
  for (const d of DOORWAYS) {
    if (d.type === 'open') continue;
    const dx = d.axis === 'x' ? d.pos : d.center;
    const dz = d.axis === 'z' ? d.pos : d.center;
    const dist = Math.hypot(dx - p.x, dz - p.z);
    const doorFloor = getFloorFromY(p.y);
    const roomA = ROOMS.find((r) => r.id === d.a);
    if (!roomA || roomA.floor !== doorFloor) continue;
    if (dist < bestD && filter(d)) {
      bestD = dist;
      best = d;
    }
  }
  return best;
}

const SKILLS = {
  sicherheit(room, p) {
    const f = forward(p);
    const n = room.entities.stunNear(p.x, p.y, p.z, 9, 3, (e) => {
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      return (dx / len) * f.x + (dz / len) * f.z > 0.55;
    });
    room.broadcastSound('camera_flash', p.x, p.y, p.z, 16);
    return n > 0 ? `${p.name} blendet ${n} Monster!` : `${p.name} blendet ins Leere.`;
  },
  sanitaeter(room, p) {
    let n = 0;
    for (const pl of room.players.values()) {
      if (pl.alive && !pl.disconnected && Math.hypot(pl.x - p.x, pl.z - p.z) < 6 && Math.abs(pl.y - p.y) < 2) {
        pl.hp = Math.min(100, pl.hp + 30);
        n++;
      }
    }
    room.broadcastSound('revive', p.x, p.y, p.z, 12);
    return `${p.name} verarztet ${n} ${n === 1 ? 'Person' : 'Personen'} (+30 HP).`;
  },
  haustechnik(room, p) {
    const d = nearestDoor(p, 4, (door) => door.type === 'door' && !room.doorsState[door.id]?.barricade);
    if (!d) return null;
    Object.assign(room.doorsState[d.id], { open: false, locked: true, lockdownUntil: Date.now() + 15000 });
    room.broadcastSound('door_slam', p.x, p.y, p.z, 16);
    return `${p.name} verriegelt eine Tür für 15 Sekunden.`;
  },
  nachtportier(room, p) {
    const d = nearestDoor(p, 3.5, (door) => {
      const st = room.doorsState[door.id];
      return st && (st.barricade > 0 || st.lockdownUntil > 0);
    });
    if (!d) return null;
    Object.assign(room.doorsState[d.id], { barricade: 0, locked: false, open: true, lockdownUntil: 0 });
    room.broadcastSound('door_creak', p.x, p.y, p.z, 14);
    p.keyUsedAct = room.quests.act;
    return `${p.name} schließt mit dem Generalschlüssel auf.`;
  },
  reinigung(room, p) {
    const f = forward(p);
    for (let i = 1; i <= 3; i++) {
      room.oilPuddles.push({ id: `oil_${room.oilSeq++}`, x: p.x - f.x * (i * 1.4), y: p.y + 0.03, z: p.z - f.z * (i * 1.4), ttl: 30 });
    }
    room.broadcastSound('splash', p.x, p.y, p.z, 10);
    return `${p.name} legt eine Seifenspur.`;
  },
  archiv(room, p) {
    let n = 0;
    for (const e of room.entities.entities) {
      if (e.hp > 0 && e.disguise && !e.disguise.revealed && Math.hypot(e.x - p.x, e.z - p.z) < 20 && Math.abs(e.y - p.y) < 2.5) {
        room.entities.revealDoppelganger(e);
        n++;
      }
    }
    return n > 0 ? `${p.name} entlarvt ${n} Hochstapler!` : `${p.name} schaut genau hin: Hier ist niemand falsch.`;
  },
  kuechenhilfe(room, p) {
    for (const pl of room.players.values()) {
      if (pl.alive && !pl.disconnected && Math.hypot(pl.x - p.x, pl.z - p.z) < 8 && Math.abs(pl.y - p.y) < 2) {
        pl.stamina = 100;
        pl.sanity = Math.min(100, pl.sanity + 15);
      }
    }
    room.broadcastSound('pickup', p.x, p.y, p.z, 10);
    return `${p.name} verteilt Brotzeit. Alle in der Nähe sind wieder fit.`;
  },
  rezeption(room, p) {
    const floor = getFloorFromY(p.y);
    const far = ROOMS.filter((r) => r.floor === floor && !r.id.startsWith('stair_') && r.id !== 'lobby')
      .map((r) => ({ r, c: getRoomCenter(r.id) }))
      .filter(({ c }) => Math.hypot(c.x - p.x, c.z - p.z) > 22);
    const target = far.length ? pick(far) : { r: ROOMS.find((x) => x.floor === floor), c: getRoomCenter(ROOMS.find((x) => x.floor === floor).id) };
    let n = 0;
    for (const e of room.entities.entities) {
      if (e.hp > 0 && getFloorFromY(e.y) === floor && e.type !== 'klon') {
        e.lure = { x: target.c.x, y: target.c.y, z: target.c.z };
        e.lureTimer = 12;
        e.path = [];
        n++;
      }
    }
    room.entities.emitNoise(target.c.x, target.c.y, target.c.z, 60, 3, p.id);
    room.broadcastSound('alarm_siren', target.c.x, target.c.y, target.c.z, 40);
    return `Durchsage von ${p.name}: ${n} Monster laufen jetzt zu ${target.r.name}.`;
  },
};

export function useSkill(room, p) {
  if (!p.alive || p.isRat || !p.charId || room.phase !== 'playing') return;
  const ch = CHARACTER_MAP[p.charId];
  const st = skillState(room, p);
  if (!st.ready) {
    room.sendTo(p.id, MSG.EVENT_FEED, {
      text: ch.skill.perChapter ? `${ch.skill.name} ist in diesem Kapitel schon benutzt.` : `${ch.skill.name} lädt noch (${st.cd} s).`,
      level: 'info',
    });
    return;
  }
  const text = SKILLS[p.charId](room, p);
  if (text === null) {
    room.sendTo(p.id, MSG.EVENT_FEED, { text: `${ch.skill.name}: Hier ist nichts, wofür sich das lohnt.`, level: 'info' });
    return;
  }
  if (!ch.skill.perChapter) p.skillCd = ch.skill.cooldown * (hasPerk(p, 'cooldown') ? 0.75 : 1);
  room.broadcastFeed(text, 'info');
}

export function updateSkills(room, p, dt) {
  if (p.skillCd > 0) p.skillCd = Math.max(0, p.skillCd - dt);
  if (p.alive && hasPerk(p, 'regen')) {
    p.regenTimer = (p.regenTimer ?? 20) - dt;
    if (p.regenTimer <= 0) {
      p.regenTimer = 20;
      p.hp = Math.min(100, p.hp + 5);
    }
  }
}

// ------------------------------------------------------------ perks

export function offerPerks(room) {
  for (const p of room.players.values()) {
    if (p.disconnected) continue;
    const options = PERKS.filter((k) => !hasPerk(p, k.id) || k.id === 'rich');
    const a = pick(options);
    const b = pick(options.filter((k) => k.id !== a.id));
    if (!a || !b) continue;
    p.perkOffer = [a.id, b.id];
    room.sendTo(p.id, MSG.PERK_OFFER, { options: [a, b] });
  }
}

export function choosePerk(room, p, perkId) {
  if (!p.perkOffer || !p.perkOffer.includes(perkId) || !PERK_MAP[perkId]) return;
  p.perkOffer = null;
  p.perks = [...(p.perks || []), perkId];
  if (perkId === 'rich') {
    p.coins += 80;
    p.stats.coinsEarned += 80;
  }
  room.sendTo(p.id, MSG.EVENT_FEED, { text: `Aufstieg: ${PERK_MAP[perkId].name}. ${PERK_MAP[perkId].text}`, level: 'good' });
}

