// Per-match variety: which furnace burns, where keys and fuel lie, which doors
// are barricaded, and where traps wait. Called once per match from startMatch.
import {
  DOORWAYS,
  FLOOR_CUTOUTS,
  FURNITURE_COLLIDERS,
  ROOMS,
  ROOM_MAP,
  STAIRS,
  getFloorY,
  getRoomAt,
} from '../shared/mapData.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const FURNACES = {
  term_garden_furnace: {
    roomId: 'gardener_shed',
    hint: '„Der Gärtner verbrennt alles im Ofen hinter dem Gewächshaus.“',
  },
  term_tower_furnace: {
    roomId: 'bell_tower',
    hint: '„Oben im Glockenturm glüht der alte Kessel noch.“',
  },
};

const KEY_ROOMS_OPEN = ['morgue', 'room_102', 'ward_b', 'cemetery', 'greenhouse', 'library', 'attic_play', 'laundry', 'pharmacy'];
const KEY_ROOMS_ANY = [...KEY_ROOMS_OPEN, 'secret_study', 'suite_13'];
const FUEL_ROOMS = ['kitchen', 'boiler', 'laundry', 'power', 'attic_play', 'freezer', 'pharmacy', 'og_east_gallery', 'greenhouse'];
const TRAP_FREE = new Set(['lobby', 'security', 'secret_crypt']);

const STAIR_LINKS = [
  ['stair_west_ug', 'stair_west_eg'],
  ['stair_west_eg', 'stair_west_og'],
  ['stair_east_ug', 'stair_east_eg'],
  ['stair_east_eg', 'stair_east_og'],
];

const BARRICADES = 3;
const BEAR_TRAPS = 8;

// A free spot on the floor of a room: not in furniture, stairs or doorways.
export function randomFloorSpot(roomId, avoid = [], minGap = 2.5) {
  const r = ROOM_MAP[roomId];
  if (!r) return null;
  const y = getFloorY(r.floor);
  for (let i = 0; i < 40; i++) {
    const x = r.x1 + 1 + Math.random() * (r.x2 - r.x1 - 2);
    const z = r.z1 + 1 + Math.random() * (r.z2 - r.z1 - 2);
    const inRect = (o, m) => x > o.x1 - m && x < o.x2 + m && z > o.z1 - m && z < o.z2 + m;
    if (FURNITURE_COLLIDERS.some((f) => f.floor === r.floor && inRect(f, 0.7))) continue;
    if (FLOOR_CUTOUTS.some((c) => c.floor === r.floor && inRect(c, 1.0))) continue;
    if (STAIRS.some((s) => (s.fromFloor === r.floor || s.toFloor === r.floor) && inRect(s, 1.0))) continue;
    if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < minGap && Math.abs(a.y - y) < 2)) continue;
    return { x, y, z };
  }
  return null;
}

// Rooms reachable from the lobby through doors that are not locked.
function reachable(lockedIds) {
  const seen = new Set(['lobby']);
  const queue = ['lobby'];
  while (queue.length) {
    const cur = queue.shift();
    for (const d of DOORWAYS) {
      if (d.type === 'locked' || d.type === 'secret' || d.type === 'breachable' || lockedIds.has(d.id)) continue;
      const next = d.a === cur ? d.b : d.b === cur ? d.a : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
    // Stairs join the stairwells of different floors.
    for (const [a, b] of STAIR_LINKS) {
      const next = a === cur ? b : b === cur ? a : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

function chooseBarricades() {
  const eligible = DOORWAYS.filter((d) => d.type === 'door' && d.a !== 'lobby' && d.b !== 'lobby');
  // Stairwells are joined by stairs, not doors, so compare against the same rule.
  const base = reachable(new Set());
  for (let attempt = 0; attempt < 50; attempt++) {
    const chosen = shuffle(eligible).slice(0, BARRICADES);
    const ids = new Set(chosen.map((d) => d.id));
    const now = reachable(ids);
    if ([...base].every((r) => now.has(r))) return chosen.map((d) => d.id);
  }
  return [];
}

export function setupMatchVariety(room) {
  // 1. Which furnace still burns.
  room.activeFurnace = pick(Object.keys(FURNACES));
  const furnaceRoom = FURNACES[room.activeFurnace].roomId;

  // 2. Keys and fuel.
  const placed = [];
  const drop = (itemId, roomId) => {
    const spot = randomFloorSpot(roomId, placed, 1.5);
    if (!spot) return;
    placed.push(spot);
    room.spawnDroppedItem(itemId, spot.x, spot.y + 0.35, spot.z);
  };
  const key1 = pick(KEY_ROOMS_OPEN);
  drop('crypt_key', key1);
  drop('crypt_key', pick(KEY_ROOMS_ANY.filter((r) => r !== key1)));
  for (const r of shuffle(FUEL_ROOMS.filter((f) => f !== furnaceRoom)).slice(0, 2)) drop('lighter_fuel', r);
  // Dog treats and one teleporter somewhere in the house.
  for (const r of shuffle(['kitchen', 'dining', 'laundry', 'greenhouse', 'freezer', 'terrace']).slice(0, 2)) drop('treat', r);
  drop('teleporter', pick(['library', 'operating', 'power', 'attic_play', 'balcony', 'ward_a']));

  // 3. Barricaded doors (break them open with E, an axe is faster).
  room.barricadedDoors = chooseBarricades();
  for (const id of room.barricadedDoors) {
    Object.assign(room.doorsState[id], { open: false, locked: true, barricade: 4 });
  }

  // 4. Traps.
  room.traps = [];
  let seq = 1;
  const trapRooms = ROOMS.filter((r) => !r.id.startsWith('stair_') && !TRAP_FREE.has(r.id)).map((r) => r.id);
  const bears = BEAR_TRAPS + (room.players.size >= 7 ? 2 : 0);
  for (let i = 0; i < bears * 3 && room.traps.filter((t) => t.kind === 'bear').length < bears; i++) {
    const spot = randomFloorSpot(pick(trapRooms), room.traps, 3);
    if (spot) room.traps.push({ id: `trap_${seq++}`, kind: 'bear', ...spot, armed: true });
  }
  // Trapdoors: in a ground or upper floor room, above a room you can land in.
  const upper = ROOMS.filter((r) => r.floor >= 1 && !r.id.startsWith('stair_') && !TRAP_FREE.has(r.id));
  for (let i = 0; i < 60 && room.traps.filter((t) => t.kind === 'trapdoor').length < 3; i++) {
    const r = pick(upper);
    const spot = randomFloorSpot(r.id, room.traps, 4);
    if (!spot) continue;
    const belowY = getFloorY(r.floor - 1);
    const below = getRoomAt(spot.x, belowY, spot.z);
    if (!below || below.id.startsWith('stair_')) continue;
    const inBelowFurniture = FURNITURE_COLLIDERS.some(
      (f) => f.floor === r.floor - 1 && spot.x > f.x1 - 0.7 && spot.x < f.x2 + 0.7 && spot.z > f.z1 - 0.7 && spot.z < f.z2 + 0.7
    );
    if (inBelowFurniture) continue;
    room.traps.push({ id: `trap_${seq++}`, kind: 'trapdoor', ...spot, belowY, belowRoom: below.name, armed: true, reArm: 0 });
  }
}
