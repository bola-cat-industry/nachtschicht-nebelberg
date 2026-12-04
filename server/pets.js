// The dog: lives somewhere in the house, follows whoever adopts or feeds it,
// gets hungry, and turns grumpy (barks, bites) without treats. When it is
// happy it growls at monsters nearby, which is a useful warning.
import { getFloorFromY, getRoomAt, resolveMovement } from '../shared/mapData.js';
import { MSG } from '../shared/protocol.js';
import { randomFloorSpot } from './variety.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const DOG_NAMES = ['Bello', 'Hasso', 'Waldi', 'Rex', 'Fiffi', 'Brutus', 'Knödel', 'Graf Wuffula'];
const DOG_ROOMS = ['kitchen', 'dining', 'greenhouse', 'cemetery', 'laundry', 'gardener_shed', 'terrace'];

// Hunger runs from 100 (full) to 0 (angry) in about 3.5 minutes.
export const DOG_HUNGER_PER_SEC = 0.48;
const HUNGRY_BELOW = 35;

export function spawnDog(room) {
  const roomId = pick(DOG_ROOMS);
  const spot = randomFloorSpot(roomId) || randomFloorSpot('dining');
  room.pets = [
    {
      id: 'dog_1',
      kind: 'dog',
      name: pick(DOG_NAMES),
      x: spot.x,
      y: spot.y,
      z: spot.z,
      yaw: 0,
      ownerId: null,
      hunger: 100,
      mood: 'happy',
      barkTimer: 4,
      biteTimer: 4,
      whineTimer: 8,
      growlTimer: 0,
    },
  ];
}

function moodFor(dog) {
  if (!dog.ownerId) return 'happy';
  if (dog.hunger <= 0) return 'angry';
  if (dog.hunger < HUNGRY_BELOW) return 'hungry';
  return 'happy';
}

export function interactDog(room, p, dogId) {
  const dog = room.pets.find((d) => d.id === dogId);
  if (!dog || !p.alive || p.isRat) return;
  if (Math.hypot(dog.x - p.x, dog.z - p.z) > 2.6 || Math.abs(dog.y - p.y) > 1.6) return;

  const treatSlot = p.slots.find((s) => s && s.itemId === 'treat');
  if (treatSlot) {
    treatSlot.charges = (treatSlot.charges ?? 1) - 1;
    if (treatSlot.charges <= 0) p.slots[p.slots.indexOf(treatSlot)] = null;
    const switched = dog.ownerId !== p.id;
    const wasAngry = dog.mood === 'angry';
    dog.ownerId = p.id;
    dog.hunger = 100;
    dog.mood = 'happy';
    room.broadcastSound('dog_happy', dog.x, dog.y, dog.z, 14);
    if (switched) {
      room.broadcastFeed(`${p.name} gibt ${dog.name} ein Leckerli. ${dog.name} läuft jetzt ${p.name} hinterher!`, 'good');
    } else {
      room.sendTo(p.id, MSG.EVENT_FEED, {
        text: wasAngry ? `${dog.name} schlingt das Leckerli runter und ist wieder lieb.` : `${dog.name} schmatzt zufrieden.`,
        level: 'good',
      });
    }
    return;
  }

  if (!dog.ownerId) {
    dog.ownerId = p.id;
    dog.hunger = 70;
    room.broadcastSound('dog_happy', dog.x, dog.y, dog.z, 14);
    room.broadcastFeed(`${dog.name} schnüffelt an ${p.name} und läuft jetzt hinterher. Er hätte gern Leckerli.`, 'info');
    return;
  }
  if (dog.ownerId !== p.id) {
    const owner = room.players.get(dog.ownerId);
    room.broadcastSound('dog_growl', dog.x, dog.y, dog.z, 10);
    room.sendTo(p.id, MSG.EVENT_FEED, { text: `${dog.name} knurrt dich an. Er gehört zu ${owner?.name || 'jemand anderem'}. Mit einem Leckerli lässt er sich vielleicht überreden.`, level: 'info' });
    return;
  }
  if (dog.mood === 'angry') {
    room.harmPlayer(p, 6);
    room.broadcastSound('dog_bark', dog.x, dog.y, dog.z, 16);
    room.sendTo(p.id, MSG.EVENT_FEED, { text: `${dog.name} schnappt nach deiner Hand! Ohne Leckerli lässt er sich nicht streicheln.`, level: 'danger' });
    return;
  }
  p.sanity = Math.min(100, p.sanity + 5);
  room.broadcastSound('dog_happy', dog.x, dog.y, dog.z, 10);
  room.sendTo(p.id, MSG.EVENT_FEED, { text: `Du kraulst ${dog.name} hinter den Ohren. +5 Nerven.`, level: 'good' });
}

export function updatePets(room, dt) {
  for (const dog of room.pets) {
    const owner = dog.ownerId ? room.players.get(dog.ownerId) : null;
    if (dog.ownerId && (!owner || owner.disconnected || !owner.alive)) {
      if (owner && !owner.alive) room.broadcastFeed(`${dog.name} setzt sich hin und jault. Sein Mensch ist ein Geist.`, 'warn');
      dog.ownerId = null;
    }

    // The kitchen help always has a snack: the dog gets hungry half as fast.
    if (dog.ownerId) dog.hunger = Math.max(0, dog.hunger - DOG_HUNGER_PER_SEC * dt * (owner?.charId === 'kuechenhilfe' ? 0.5 : 1));
    const before = dog.mood;
    dog.mood = moodFor(dog);
    if (before !== 'angry' && dog.mood === 'angry') {
      room.broadcastFeed(`${dog.name} hat zu lange kein Leckerli bekommen und ist jetzt richtig sauer auf ${owner.name}!`, 'danger');
    }

    // Follow the owner: sit just behind them, run to catch up, or appear next
    // to them if they are on another floor or very far away.
    if (owner) {
      const tx = owner.x + Math.sin(owner.yaw) * 1.5;
      const tz = owner.z + Math.cos(owner.yaw) * 1.5;
      const dist = Math.hypot(tx - dog.x, tz - dog.z);
      if (getFloorFromY(owner.y) !== getFloorFromY(dog.y) || dist > 14) {
        Object.assign(dog, { x: owner.x, y: owner.y, z: owner.z });
      } else if (dist > 0.4) {
        const step = Math.min(dist, Math.min(7.5, 1.5 + dist * 2) * dt);
        const res = resolveMovement(dog.x, dog.y, dog.z, dog.x + ((tx - dog.x) / dist) * step, dog.z + ((tz - dog.z) / dist) * step, room.doorsState, 0.3);
        dog.x = res.x;
        dog.y = res.y;
        dog.z = res.z;
        dog.yaw = Math.atan2(-(tx - dog.x), -(tz - dog.z));
      }
    }

    if (!owner) continue;

    if (dog.mood === 'hungry') {
      dog.whineTimer -= dt;
      if (dog.whineTimer <= 0) {
        dog.whineTimer = 14;
        room.broadcastSound('dog_whine', dog.x, dog.y, dog.z, 14);
        room.sendTo(owner.id, MSG.EVENT_FEED, { text: `${dog.name} winselt und schaut dich an. Er will ein Leckerli.`, level: 'warn' });
      }
    } else if (dog.mood === 'angry') {
      dog.barkTimer -= dt;
      if (dog.barkTimer <= 0) {
        dog.barkTimer = 3.5;
        room.broadcastSound('dog_bark', dog.x, dog.y, dog.z, 22);
        room.entities.emitNoise(dog.x, dog.y, dog.z, 18, 1.3, owner.id);
      }
      dog.biteTimer -= dt;
      if (dog.biteTimer <= 0 && Math.hypot(owner.x - dog.x, owner.z - dog.z) < 2.2) {
        dog.biteTimer = 9;
        room.harmPlayer(owner, 8);
        room.sendTo(owner.id, MSG.EVENT_FEED, { text: `${dog.name} beißt dich ins Bein! Gib ihm endlich ein Leckerli.`, level: 'danger' });
      }
    } else {
      // Happy: growl when a monster is close, as a warning for the group.
      dog.growlTimer -= dt;
      if (dog.growlTimer <= 0) {
        // The Verschlinger fools the dog, a clone does not: dogs smell the fake.
        const monster = room.entities.entities.find(
          (e) =>
            e.hp > 0 &&
            !(e.type === 'doppelgaenger' && e.disguise && !e.disguise.revealed) &&
            Math.abs(e.y - dog.y) < 2 &&
            Math.hypot(e.x - dog.x, e.z - dog.z) < 10
        );
        if (monster) {
          dog.growlTimer = 7;
          room.broadcastSound('dog_growl', dog.x, dog.y, dog.z, 16);
          const isClone = monster.type === 'klon' && !monster.disguise?.revealed;
          room.sendTo(owner.id, MSG.EVENT_FEED, {
            text: isClone
              ? `${dog.name} knurrt ${monster.disguise.name} an und sträubt das Fell. Komisch.`
              : `${dog.name} knurrt in die Dunkelheit. Da ist etwas.`,
            level: 'warn',
          });
        }
      }
    }
  }
}

export function petsForClient(room) {
  return room.pets.map((d) => ({
    id: d.id,
    kind: d.kind,
    name: d.name,
    x: Number(d.x.toFixed(2)),
    y: Number(d.y.toFixed(2)),
    z: Number(d.z.toFixed(2)),
    yaw: Number(d.yaw.toFixed(2)),
    ownerId: d.ownerId,
    mood: d.mood,
    room: getRoomAt(d.x, d.y, d.z)?.id || null,
  }));
}
