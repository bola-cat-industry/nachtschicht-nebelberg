// Fates: long, mostly harmless and silly effects that a fate question (dilemma)
// puts on one person or on everyone. Everyone sees who caused them and how long
// they still last.
import { PLAYER_COLORS, PLAYER_HATS } from '../shared/constants.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const FATE_INFO = {
  bighead: { label: 'Riesenköpfe' },
  squeaky: { label: 'Quietschschuhe' },
  disco: { label: 'Disco-Taschenlampen' },
  clones: { label: 'Klon-Schicht' },
  tiny: { label: 'Gartenzwerge' },
  giant: { label: 'Riesenwuchs' },
  magnet: { label: 'Monster-Magnet' },
  duckwalk: { label: 'Watschelgang' },
  fart: { label: 'Pups-Fluch' },
  upsidedown: { label: 'Kopfstand' },
  bunny: { label: 'Hasenhüpfen' },
};

function targetsOf(room, fate) {
  return [...room.players.values()].filter((p) => !fate.targetIds || fate.targetIds.includes(p.id));
}

function applyStart(room, fate) {
  const targets = targetsOf(room, fate);
  if (fate.kind === 'tiny' || fate.kind === 'giant') {
    for (const p of targets) {
      if (p.isRat) continue;
      p.sizeScale = fate.kind === 'tiny' ? 0.55 : 1.6;
      p.sizeTimer = Math.max(p.sizeTimer || 0, fate.remaining);
    }
  }
  if (fate.kind === 'clones') {
    // Everyone looks the same. Original looks are restored when it ends.
    fate.looks = new Map(targets.map((p) => [p.id, { color: p.color, hat: p.hat }]));
    const color = pick(PLAYER_COLORS).id;
    const hat = pick(PLAYER_HATS).id;
    for (const p of targets) {
      p.color = color;
      p.hat = hat;
    }
  }
}

function applyEnd(room, fate) {
  if (fate.kind === 'clones' && fate.looks) {
    for (const [id, look] of fate.looks) {
      const p = room.players.get(id);
      if (p) Object.assign(p, look);
    }
  }
}

// Adds a fate, or extends a running one of the same kind for the same people.
export function addFate(room, kind, causer, targetIds, sec) {
  if (!FATE_INFO[kind]) return null;
  const sameTargets = (a, b) => (!a && !b) || (a && b && a.length === b.length && a.every((id) => b.includes(id)));
  const running = room.fates.find((f) => f.kind === kind && sameTargets(f.targetIds, targetIds));
  if (running) {
    running.remaining = Math.max(running.remaining, sec);
    running.causedBy = causer.name;
    if (kind === 'tiny' || kind === 'giant') applyStart(room, running);
    return running;
  }
  const fate = {
    id: `fate_${room.fateSeq++}`,
    kind,
    label: FATE_INFO[kind].label,
    causedBy: causer.name,
    targetIds: targetIds ? [...targetIds] : null,
    remaining: sec,
  };
  room.fates.push(fate);
  applyStart(room, fate);
  return fate;
}

export function updateFates(room, dt) {
  for (const fate of [...room.fates]) {
    fate.remaining -= dt;
    if (fate.remaining > 0) continue;
    applyEnd(room, fate);
    room.fates = room.fates.filter((f) => f !== fate);
    room.broadcastFeed(`Vorbei: ${fate.label} (Schuld: ${fate.causedBy}).`, 'info');
  }
}

export function clearFates(room) {
  for (const fate of room.fates) applyEnd(room, fate);
  room.fates = [];
}

export function hasFate(room, p, kind) {
  return room.fates.some((f) => f.kind === kind && (!f.targetIds || f.targetIds.includes(p.id)));
}

export function fatesForClient(room) {
  return room.fates.map((f) => ({
    id: f.id,
    kind: f.kind,
    label: f.label,
    causedBy: f.causedBy,
    targetIds: f.targetIds,
    sec: Math.ceil(f.remaining),
  }));
}
