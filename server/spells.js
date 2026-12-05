// Spell system: book spells (common) and wall inscriptions (rare, very strong).
//
// Every match shuffles the code names, so nobody can learn "Kellerassel = rat"
// across rounds. Within one match a name always means the same spell, so a
// group can figure it out while playing. A random moon phase per match shifts
// the odds between good, funny and bad spells.
import {
  ROOMS,
  DOORWAYS,
  WORLD_TERMINALS,
  HIDING_SPOTS,
  SUPPLY_CRATES,
  LIGHT_SWITCHES,
  SCARE_PROPS,
  FURNITURE_COLLIDERS,
  getFloorY,
  getRoomCenter,
} from '../shared/mapData.js';
import { PLAYER_COLORS, PLAYER_HATS } from '../shared/constants.js';
import { addFate } from './fates.js';

const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const BOOK_CODENAMES = [
  'Flüstern der Kellerassel', 'Omas Kartoffelsegen', 'Der Tanz des Hausmeisters', 'Mondschein in Moll',
  'Das dritte Kissen', 'Kaffeesatz und Kerzenwachs', 'Die Ballade vom nassen Wischmopp', 'Siebenschläfers Gruß',
  'Der Schlüssel unter der Fußmatte', 'Rote Socke, blaue Nacht', 'Das Lied der Rohrpost', 'Tante Erikas Rezept',
  'Wispern im Wäscheschacht', 'Der vergessene Zimmerservice', 'Kleine Nachtmusik für Kakerlaken',
  'Staubkorn und Sternschnuppe', 'Das Gebet des Nachtportiers', 'Glühbirnen-Gedicht', 'Die Klage der Mitternachtskatze',
  'Pfefferminz und Pech', 'Das Echo im Fahrstuhlschacht', 'Der rückwärts gezählte Schlaf', 'Zuckerwatte aus Asche',
  'Die Melodie der Heizung', 'Das Testament des Liftboys', 'Nebelbrot', 'Der silberne Teelöffel',
  'Lavendel im Leichenkeller', 'Die Einladung ohne Absender', 'Das Schnarchen der Wände', 'Zwölf Glockenschläge',
  'Der gähnende Spiegel', 'Kerzenlicht und Kartoffelchips', 'Die Rechnung von Zimmer 13', 'Der feuchte Händedruck',
  'Ein Lied für die Mäuse', 'Das Kichern im Kamin', 'Der blaue Nachttopf', 'Wiegenlied aus Blech', 'Die Schuhe des Kochs',
];

const WALL_CODENAMES = [
  'Die Litanei des Siebten Pförtners', 'Das Siegel der versunkenen Glocke', 'Der Schwur von Zimmer Null',
  'Die Formel der Grauen Schwester', 'Das Lied, das man nicht summen darf', 'Das Testament des Gründers, 1924',
  'Die Worte unter der Tapete', 'Der Ruf aus dem Kühlraum', 'Die Zahl, die rückwärts läuft',
  'Das Gebet der letzten Schicht', 'Der Name der Nebelmutter', 'Die Inschrift ohne Anfang',
  'Der Fluch der Rezeptionsklingel', 'Das Versprechen der Wände',
];

export const MOON_PHASES = [
  { id: 'full', text: 'Vollmond über Nebelberg. Die Magie ist euch heute wohlgesonnen.', mul: { good: 1.5, funny: 1.0, bad: 0.7 }, wallBonus: 0 },
  { id: 'blood', text: 'Ein Blutmond steht über Nebelberg. Jeder Zauber ist heute ein Risiko.', mul: { good: 0.7, funny: 1.0, bad: 1.8 }, wallBonus: 0.25 },
  { id: 'new', text: 'Neumond. Die Magie ist launisch und albern.', mul: { good: 1.0, funny: 1.5, bad: 0.9 }, wallBonus: 0 },
  { id: 'fog', text: 'Der Mond versteckt sich im Nebel. Auf den Wänden flüstert es heute lauter.', mul: { good: 1.0, funny: 1.0, bad: 1.0 }, wallBonus: 0.45 },
];

// ---------------------------------------------------------------- helpers

function alivePlayers(room) {
  return [...room.players.values()].filter((pl) => pl.alive && !pl.disconnected);
}

function othersAlive(room, caster, filter = () => true) {
  return alivePlayers(room).filter((pl) => pl.id !== caster.id && filter(pl));
}

// Rooms behind locked, secret or breachable doors. Teleports never land there,
// otherwise a spell could lock someone into a sealed room.
const SEALED_ROOMS = new Set(DOORWAYS.filter((d) => ['locked', 'secret', 'breachable'].includes(d.type)).map((d) => d.b));

function randomRoomPos() {
  const rooms = ROOMS.filter((r) => !r.id.startsWith('stair') && !SEALED_ROOMS.has(r.id));
  const r = pick(rooms);
  const c = getRoomCenter(r.id);
  return { x: c.x + rand(-1, 1), y: getFloorY(r.floor), z: c.z + rand(-1, 1), name: r.name };
}

function teleport(pl, pos) {
  pl.hidingSpotId = null;
  pl.x = pos.x;
  pl.y = pos.y;
  pl.z = pos.z;
}

function stunAllMonsters(room, sec) {
  for (const e of room.entities.entities) {
    if (e.hp <= 0) continue;
    e.stunTimer = Math.max(e.stunTimer || 0, sec);
    e.state = 'stunned';
  }
}

// ------------------------------------------------------------- book spells
// kind: good | funny | bad. weight: base chance. Effects return a short text.

export const BOOK_SPELLS = [
  {
    id: 'exorcism', kind: 'good', weight: 3,
    cast(room, p) {
      const sec = rand(5, 9);
      room.entities.stunNear(p.x, p.y, p.z, 16, sec);
      room.awardScore(p, 300, true);
      return `Goldener Donner betäubt alle Monster in 16 m für ${Math.round(sec)} Sekunden!`;
    },
  },
  {
    id: 'janitor_blessing', kind: 'good', weight: 2,
    cast(room) {
      for (const pl of alivePlayers(room)) {
        pl.hp = 100;
        pl.sanity = 100;
        for (const s of pl.slots) if (s) s.battery = 100;
      }
      return 'Volle Gesundheit, Nerven und Akkus für das ganze Team!';
    },
  },
  {
    id: 'sesame', kind: 'good', weight: 1.5,
    cast(room, p) {
      for (const did of ['d_pow_secret', 'd_morg_crypt', 'd_corr_suite13', 'd_lib_secret']) {
        if (room.doorsState[did]) {
          room.doorsState[did].locked = false;
          room.doorsState[did].open = true;
        }
      }
      room.onCryptOpened(p);
      return 'Verschlossene Geheimtüren im Haus springen auf!';
    },
  },
  {
    id: 'gold_rain', kind: 'good', weight: 2,
    cast(room, p) {
      const amount = randInt(30, 80);
      for (const pl of room.players.values()) {
        pl.coins += amount;
        pl.stats.coinsEarned += amount;
      }
      room.spawnDroppedItem(pick(['shotgun', 'flare_gun', 'medkit']), p.x, p.y + 0.3, p.z);
      return `+${amount} Trinkgeld für alle und ein Geschenk fällt vom Himmel!`;
    },
  },
  {
    id: 'ghost_recall', kind: 'good', weight: 1.5,
    cast(room, p) {
      let revived = 0;
      for (const pl of room.players.values()) {
        if (!pl.alive && !pl.disconnected && room.revivePlayer(pl, p)) revived++;
      }
      if (revived === 0) {
        p.hp = 100;
        return 'Niemand war tot. Stattdessen volle Heilung für dich!';
      }
      return `${revived} gefallene Kollegen kehren ins Leben zurück!`;
    },
  },
  {
    id: 'healing_hands', kind: 'good', weight: 2,
    cast(room, p) {
      const amount = randInt(40, 70);
      let n = 0;
      for (const pl of alivePlayers(room)) {
        if (Math.hypot(pl.x - p.x, pl.z - p.z) < 8 && Math.abs(pl.y - p.y) < 2) {
          pl.hp = Math.min(100, pl.hp + amount);
          n++;
        }
      }
      return `Warme Hände heilen ${n} Personen in der Nähe um ${amount} HP.`;
    },
  },
  {
    id: 'steel_nerves', kind: 'good', weight: 2,
    cast(room) {
      for (const pl of alivePlayers(room)) {
        pl.sanity = 100;
        pl.blindTimer = 0;
        pl.invertTimer = 0;
        pl.screamTimer = 0;
      }
      return 'Nerven aus Stahl: alle Flüche auf Augen, Beine und Stimme sind weg!';
    },
  },
  {
    id: 'ammo_rain', kind: 'good', weight: 1.5,
    cast(room) {
      for (const pl of alivePlayers(room)) {
        for (const s of pl.slots) {
          if (s && typeof s.reserve === 'number') s.reserve += randInt(6, 14);
        }
      }
      return 'Munition regnet in alle Taschen!';
    },
  },
  {
    id: 'truth_sight', kind: 'good', weight: 1,
    cast(room) {
      let n = 0;
      for (const e of room.entities.entities) {
        if (e.hp > 0 && e.disguise && !e.disguise.revealed) {
          room.entities.revealDoppelganger(e);
          n++;
        }
      }
      return n > 0 ? 'Alle falschen Kollegen werden enttarnt!' : 'Wahrheitsblick: hier lügt gerade niemand. Glück gehabt.';
    },
  },
  {
    id: 'lucky_drop', kind: 'good', weight: 1.5,
    cast(room, p) {
      const n = randInt(1, 3);
      for (let i = 0; i < n; i++) {
        room.spawnDroppedItem(pick(['medkit', 'ammo_pack', 'salt', 'defib', 'turbo_lamp', 'soul_pouch']), p.x + rand(-0.6, 0.6), p.y + 0.3, p.z + rand(-0.6, 0.6));
      }
      return `${n} nützliche Dinge purzeln aus dem Buch!`;
    },
  },
  {
    id: 'pink', kind: 'funny', weight: 2,
    cast(room) {
      room.startPinkNightmare(randInt(25, 40));
      return 'Das ganze Hotel verfällt in einen pinken Albtraum!';
    },
  },
  {
    id: 'turbo_legs', kind: 'funny', weight: 2,
    cast(room) {
      const sec = randInt(10, 20);
      for (const pl of room.players.values()) pl.speedBoostTimer = sec;
      return `Alle rennen ${sec} Sekunden lang mit irrem Tempo!`;
    },
  },
  {
    id: 'door_poltergeist', kind: 'funny', weight: 2,
    cast(room, p) {
      for (const d of DOORWAYS) {
        if (d.type === 'door' && room.doorsState[d.id] && !room.doorsState[d.id].locked) {
          room.doorsState[d.id].open = Math.random() < 0.5;
        }
      }
      room.broadcastSound('door_slam', p.x, p.y, p.z, 30);
      return 'Sämtliche Türen knallen wild auf und zu!';
    },
  },
  {
    id: 'fashion_chaos', kind: 'funny', weight: 2,
    cast(room, p) {
      for (const pl of room.players.values()) {
        pl.hat = pick(PLAYER_HATS).id;
        pl.color = pick(PLAYER_COLORS).id;
      }
      room.spawnDroppedItem('horn', p.x, p.y + 0.25, p.z);
      return 'Alle Hüte und Farben werden durchgemischt!';
    },
  },
  {
    id: 'slip_party', kind: 'funny', weight: 2,
    cast(room, p) {
      const n = randInt(2, 5);
      for (let i = 0; i < n; i++) {
        room.oilPuddles.push({ id: `oil_${room.oilSeq++}`, x: p.x + rand(-1.8, 1.8), y: p.y + 0.03, z: p.z + rand(-1.8, 1.8), ttl: 25 });
      }
      return `${n} Ölpfützen erscheinen rund um dich!`;
    },
  },
  {
    id: 'giant', kind: 'funny', weight: 1.5,
    cast(room, p) {
      if (p.isRat) return 'Die Ratte bläht sich kurz auf und schrumpft wieder. Nichts passiert.';
      const sec = randInt(25, 40);
      p.sizeScale = rand(1.45, 1.7);
      p.sizeTimer = sec;
      return `${p.name} wächst für ${sec} Sekunden zum Riesen!`;
    },
  },
  {
    id: 'tiny', kind: 'funny', weight: 1.5,
    cast(room, p) {
      const target = pick(othersAlive(room, p, (pl) => !pl.isRat)) || p;
      if (target.isRat) return 'Kleiner geht es wirklich nicht mehr.';
      const sec = randInt(25, 45);
      target.sizeScale = rand(0.45, 0.6);
      target.sizeTimer = sec;
      return `${target.name} schrumpft für ${sec} Sekunden auf Gartenzwerg-Größe!`;
    },
  },
  {
    id: 'swap_places', kind: 'funny', weight: 1.5,
    cast(room, p) {
      const target = pick(othersAlive(room, p));
      if (!target) {
        teleport(p, randomRoomPos());
        return `${p.name} wird ans andere Ende des Hauses geschleudert!`;
      }
      const a = { x: p.x, y: p.y, z: p.z };
      teleport(p, target);
      teleport(target, a);
      return `${p.name} und ${target.name} tauschen schlagartig die Plätze!`;
    },
  },
  {
    id: 'random_teleport', kind: 'funny', weight: 1.5,
    cast(room, p) {
      const pos = randomRoomPos();
      teleport(p, pos);
      return `${p.name} verschwindet in einer Rauchwolke und landet in: ${pos.name}!`;
    },
  },
  {
    id: 'gamble', kind: 'funny', weight: 1.5,
    cast(room, p) {
      if (Math.random() < 0.5) {
        const win = randInt(80, 160);
        p.coins += win;
        p.stats.coinsEarned += win;
        return `Jackpot! ${p.name} gewinnt ${win} Trinkgeld!`;
      }
      const lost = p.coins;
      p.coins = 0;
      return `Pech gehabt! ${p.name} verliert alle ${lost} Münzen an das Haus.`;
    },
  },
  {
    id: 'pickpocket', kind: 'funny', weight: 1.2,
    cast(room, p) {
      let total = 0;
      for (const pl of othersAlive(room, p)) {
        const take = Math.min(pl.coins, randInt(10, 25));
        pl.coins -= take;
        total += take;
      }
      p.coins += total;
      return `Unsichtbare Finger klauen allen anderen Münzen: ${total} gehen an ${p.name}!`;
    },
  },
  {
    id: 'fart_curse', kind: 'funny', weight: 2,
    cast(room, p) {
      const target = pick(othersAlive(room, p)) || p;
      const sec = randInt(90, 150);
      addFate(room, 'fart', p, [target.id], sec);
      return `${target.name} hat jetzt den Pups-Fluch. Für ${Math.round(sec / 60)} Minuten hört das ganze Haus mit, die Monster auch.`;
    },
  },
  {
    id: 'headstand', kind: 'funny', weight: 1.6,
    cast(room, p) {
      const target = pick(othersAlive(room, p)) || p;
      const sec = randInt(25, 40);
      addFate(room, 'upsidedown', p, [target.id], sec);
      return `Für ${target.name} steht die Welt ${sec} Sekunden lang Kopf!`;
    },
  },
  {
    id: 'bunny_plague', kind: 'funny', weight: 1.6,
    cast(room, p) {
      const sec = randInt(60, 100);
      addFate(room, 'bunny', p, null, sec);
      return `Hasenplage! Alle hüpfen ${sec} Sekunden lang wie die Osterhasen.`;
    },
  },
  {
    id: 'disco_inferno', kind: 'funny', weight: 1.4,
    cast(room, p) {
      const sec = randInt(80, 120);
      addFate(room, 'disco', p, null, sec);
      addFate(room, 'bighead', p, null, sec);
      return `Disco-Inferno! Riesenköpfe und Regenbogen-Taschenlampen für alle, ${sec} Sekunden lang.`;
    },
  },
  {
    // The rat curse. Public text never names the caster or explains the cure.
    id: 'rat', kind: 'bad', weight: 2.6, anonymous: true,
    cast(room, p) {
      const target = pick(othersAlive(room, p, (pl) => !pl.isRat));
      if (!target) {
        room.turnIntoRat(p, p, { selfLoveSec: randInt(25, 40) });
        return `${p.name} wird in eine Ratte verwandelt! Nur durch einen Akt der Liebe kann der Fluch gebrochen werden.`;
      }
      room.turnIntoRat(target, p);
      return `${target.name} wird in eine Ratte verwandelt! Nur durch einen Akt der Liebe kann der Fluch gebrochen werden.`;
    },
  },
  {
    id: 'scream_curse', kind: 'bad', weight: 1.5,
    cast(room, p) {
      const target = pick(othersAlive(room, p)) || p;
      const sec = randInt(15, 25);
      target.screamTimer = sec;
      return `${target.name} muss ${sec} Sekunden lang unkontrolliert quieken!`;
    },
  },
  {
    id: 'mirror_world', kind: 'bad', weight: 1.5,
    cast(room, p) {
      const sec = randInt(10, 16);
      for (const pl of othersAlive(room, p)) pl.invertTimer = sec;
      return `Spiegelwelt! Alle anderen laufen ${sec} Sekunden lang verkehrt herum.`;
    },
  },
  {
    id: 'blind_others', kind: 'bad', weight: 1.5,
    cast(room, p) {
      const victims = shuffle(othersAlive(room, p)).slice(0, randInt(1, 2));
      if (victims.length === 0) {
        p.blindTimer = 6;
        return `${p.name} blendet sich selbst. Peinlich.`;
      }
      const sec = randInt(6, 10);
      for (const v of victims) v.blindTimer = sec;
      return `${victims.map((v) => v.name).join(' und ')} sehen ${sec} Sekunden lang gar nichts!`;
    },
  },
  {
    id: 'battery_drain', kind: 'bad', weight: 1.5,
    cast(room) {
      for (const pl of alivePlayers(room)) {
        for (const s of pl.slots) if (s && typeof s.battery === 'number') s.battery = Math.min(s.battery, randInt(5, 15));
      }
      return 'Alle Akkus saugen sich leer. Taschenlampen flackern!';
    },
  },
  {
    id: 'short_blackout', kind: 'bad', weight: 1.5,
    cast(room) {
      const sec = randInt(8, 14);
      room.globalBlackoutTimer = Math.max(room.globalBlackoutTimer, sec);
      return `Stromausfall im ganzen Haus für ${sec} Sekunden!`;
    },
  },
  {
    id: 'hp_swap', kind: 'funny', weight: 1,
    cast(room, p) {
      const target = pick(othersAlive(room, p));
      if (!target) return 'Das Buch sucht jemanden zum Tauschen und findet niemanden.';
      [p.hp, target.hp] = [target.hp, p.hp];
      return `${p.name} und ${target.name} tauschen ihre Lebenspunkte!`;
    },
  },
  {
    id: 'demon', kind: 'bad', weight: 1,
    cast(room, p) {
      room.globalBlackoutTimer = Math.max(room.globalBlackoutTimer, 10);
      room.entities.spawnDaemonNear({ x: p.x, y: p.y, z: p.z });
      return 'Aus Versehen einen Höllen-Dämon beschworen!!';
    },
  },
  {
    id: 'darkness_runners', kind: 'bad', weight: 1,
    cast(room, p) {
      room.globalBlackoutTimer = Math.max(room.globalBlackoutTimer, 14);
      const n = randInt(1, 3);
      for (let i = 0; i < n; i++) room.entities.spawnRunnerNear({ x: p.x, y: p.y, z: p.z });
      return `Stromausfall und ${n} Kreischer stürmen los!`;
    },
  },
];

// ------------------------------------------------------------- wall spells
// Rare and strong. Wall weights are flat: the moon only changes how many appear.

export const WALL_SPELLS = [
  {
    id: 'divine_grace', kind: 'good', weight: 1,
    cast(room, p) {
      for (const pl of room.players.values()) {
        if (!pl.alive && !pl.disconnected) room.revivePlayer(pl, p);
        if (pl.alive) {
          pl.hp = 100;
          pl.sanity = 100;
          pl.coins += 100;
        }
      }
      stunAllMonsters(room, 12);
      return 'Göttliche Gnade! Alle leben, sind geheilt, reich, und jedes Monster im Haus erstarrt!';
    },
  },
  {
    id: 'sanctuary', kind: 'good', weight: 1,
    cast(room) {
      stunAllMonsters(room, 20);
      for (const pl of alivePlayers(room)) pl.speedBoostTimer = 20;
      return 'Heilige Stille! Alle Monster erstarren 20 Sekunden lang, und ihr seid schneller als je zuvor!';
    },
  },
  {
    id: 'time_skip', kind: 'good', weight: 1,
    cast(room, p) {
      const side = room.quests.activeQuests.filter((q) => q.type !== 'main' && q.progress < q.target);
      const main = room.quests.activeQuests.find((q) => q.type === 'main' && q.progress < q.target);
      const done = [];
      if (side.length) {
        const q = pick(side);
        room.advanceQuest(q.id, q.target - q.progress, p);
        done.push(q.title);
      }
      if (main) {
        room.advanceQuest(main.id, 1, p);
        done.push(`${main.title} (+1)`);
      }
      return done.length ? `Die Zeit springt! Erledigt: ${done.join(', ')}.` : 'Die Zeit springt, aber es gab gerade nichts zu erledigen.';
    },
  },
  {
    id: 'midas', kind: 'good', weight: 1,
    cast(room, p) {
      for (const pl of room.players.values()) {
        pl.coins += 200;
        pl.stats.coinsEarned += 200;
      }
      for (let i = 0; i < 3; i++) {
        room.spawnDroppedItem(pick(['shotgun', 'medkit', 'defib', 'turbo_lamp', 'spellbook_chaos']), p.x + rand(-0.8, 0.8), p.y + 0.3, p.z + rand(-0.8, 0.8));
      }
      return 'Midas-Fluch, aber im Guten: +200 Trinkgeld für alle und Schätze überall!';
    },
  },
  {
    id: 'apocalypse', kind: 'bad', weight: 1,
    cast(room, p) {
      room.globalBlackoutTimer = Math.max(room.globalBlackoutTimer, 25);
      room.entities.spawnDaemonNear({ x: p.x, y: p.y, z: p.z });
      for (let i = 0; i < 3; i++) room.entities.spawnRunnerNear({ x: p.x, y: p.y, z: p.z });
      for (const pl of alivePlayers(room)) pl.sanity = Math.max(0, pl.sanity - 50);
      return 'DIE APOKALYPSE! Dunkelheit, ein Dämon und drei Kreischer. Lauft!';
    },
  },
  {
    id: 'rat_king', kind: 'bad', weight: 1, anonymous: true,
    cast(room, p) {
      const victims = shuffle(othersAlive(room, p, (pl) => !pl.isRat)).slice(0, 2);
      if (victims.length === 0) {
        room.turnIntoRat(p, p, { selfLoveSec: 60 });
        return `${p.name} wird zur Ratte! Nur durch einen Akt der Liebe kann der Fluch gebrochen werden.`;
      }
      for (const v of victims) room.turnIntoRat(v, p);
      return `${victims.map((v) => v.name).join(' und ')} ${victims.length > 1 ? 'werden' : 'wird'} zu Ratten! Nur durch einen Akt der Liebe kann der Fluch gebrochen werden.`;
    },
  },
  {
    id: 'scatter', kind: 'bad', weight: 1,
    cast(room) {
      for (const pl of alivePlayers(room)) teleport(pl, randomRoomPos());
      room.globalBlackoutTimer = Math.max(room.globalBlackoutTimer, 12);
      return 'Das Haus spuckt euch aus! Alle landen in zufälligen Räumen, und das Licht geht aus.';
    },
  },
  {
    id: 'madness', kind: 'bad', weight: 1,
    cast(room, p) {
      for (const pl of alivePlayers(room)) {
        pl.sanity = 0;
        pl.invertTimer = 15;
      }
      p.screamTimer = 20;
      return 'Wahnsinn! Alle Nerven auf null, alle laufen verkehrt, und jemand quiekt ohne Pause.';
    },
  },
  {
    id: 'soul_pact', kind: 'bad', weight: 1,
    cast(room, p) {
      p.hp = 100;
      p.sanity = 100;
      p.coins += 150;
      for (let i = 0; i < 3; i++) room.spawnDroppedItem(pick(['shotgun', 'medkit', 'defib', 'flare_gun']), p.x + rand(-0.8, 0.8), p.y + 0.3, p.z + rand(-0.8, 0.8));
      const victim = pick(othersAlive(room, p));
      if (victim) {
        room.harmPlayer(victim, 999);
        return `Seelenpakt! ${p.name} bekommt alles, aber ${victim.name} bezahlt mit dem Leben.`;
      }
      return `Seelenpakt! ${p.name} bekommt alles. Zum Glück war niemand da, der bezahlen musste.`;
    },
  },
];

const BOOK_BY_ID = Object.fromEntries(BOOK_SPELLS.map((s) => [s.id, s]));
const WALL_BY_ID = Object.fromEntries(WALL_SPELLS.map((s) => [s.id, s]));

export function getSpell(id) {
  return BOOK_BY_ID[id] || WALL_BY_ID[id] || null;
}

export function getSpellKind(id) {
  return getSpell(id)?.kind || null;
}

// ------------------------------------------------------- per-match state

export function createSpellState() {
  const bookNames = shuffle(BOOK_CODENAMES);
  const wallNames = shuffle(WALL_CODENAMES);
  const nameById = {};
  BOOK_SPELLS.forEach((s, i) => (nameById[s.id] = bookNames[i]));
  WALL_SPELLS.forEach((s, i) => (nameById[s.id] = wallNames[i]));
  const idByName = Object.fromEntries(Object.entries(nameById).map(([id, n]) => [n, id]));
  return { moon: pick(MOON_PHASES), nameById, idByName };
}

export function rollBookSpell(state, isCursed) {
  const moon = state.moon;
  const weighted = BOOK_SPELLS.map((s) => {
    let w = s.weight * (moon.mul[s.kind] || 1);
    if (isCursed) w *= s.kind === 'bad' ? 2.2 : s.kind === 'good' ? 0.5 : 1;
    return [s.id, w];
  });
  const total = weighted.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [id, w] of weighted) {
    r -= w;
    if (r <= 0) return id;
  }
  return weighted[weighted.length - 1][0];
}

// Pages are stored as code names so the client never sees which spell hides behind them.
export function rollBookPages(state, isCursed, count = 3) {
  return Array.from({ length: count }, () => state.nameById[rollBookSpell(state, isCursed)]);
}

// How many wall inscriptions this match gets: usually 0 or 1, sometimes 2 or 3.
export function rollWallCount(state) {
  let n = 0;
  const chances = [0.55, 0.22, 0.08];
  for (const c of chances) if (Math.random() < Math.min(0.95, c + state.moon.wallBonus)) n++;
  return n;
}

// Paintings drawn by client/world.js. Keep in sync if they move.
const PAINTINGS = [
  [-4, 6.6, -5.8],
  [4, 6.6, -5.8],
  [-22, 6.6, 9.8],
  [0, 2.2, -17.8],
];

// Things on walls that an inscription must not cover.
const WALL_OBSTACLES = [...WORLD_TERMINALS, ...HIDING_SPOTS, ...SUPPLY_CRATES, ...LIGHT_SWITCHES, ...SCARE_PROPS]
  .filter((o) => Array.isArray(o.pos))
  .map((o) => o.pos)
  .concat(PAINTINGS);

// Finds a free spot on a room wall, away from doorways, corners and wall objects.
export function pickWallSpot(usedRoomIds = new Set()) {
  const rooms = ROOMS.filter((r) => !r.id.startsWith('stair') && r.id !== 'lobby' && r.theme !== 'outdoor' && !usedRoomIds.has(r.id));
  for (let attempt = 0; attempt < 60; attempt++) {
    const r = pick(rooms);
    if (!r) return null;
    const side = pick(['n', 's', 'w', 'e']);
    const alongX = side === 'n' || side === 's';
    const lo = (alongX ? r.x1 : r.z1) + 1.2;
    const hi = (alongX ? r.x2 : r.z2) - 1.2;
    if (hi <= lo) continue;
    const t = rand(lo, hi);
    const wallCoord = side === 'n' ? r.z1 : side === 's' ? r.z2 : side === 'w' ? r.x1 : r.x2;
    const axis = alongX ? 'z' : 'x';
    const blocked = DOORWAYS.some(
      (d) => d.axis === axis && Math.abs(d.pos - wallCoord) < 0.01 && Math.abs(d.center - t) < d.width / 2 + 0.9 && (d.a === r.id || d.b === r.id)
    );
    if (blocked) continue;
    const wx = alongX ? t : wallCoord;
    const wz = alongX ? wallCoord : t;
    const floorY = getFloorY(r.floor);
    const crowded = WALL_OBSTACLES.some(
      ([ox, oy, oz]) => Math.abs(oy - floorY) < 3 && Math.hypot(ox - wx, oz - wz) < 1.8
    );
    if (crowded) continue;
    const behindFurniture = FURNITURE_COLLIDERS.some(
      (f) => f.floor === r.floor && wx > f.x1 - 0.9 && wx < f.x2 + 0.9 && wz > f.z1 - 0.9 && wz < f.z2 + 0.9
    );
    if (behindFurniture) continue;
    // Walls are 0.28 thick and centred on the room edge: their surface is 0.14 inside.
    const inset = 0.17;
    const y = getFloorY(r.floor) + 1.65;
    let x;
    let z;
    let rotY;
    if (side === 'n') [x, z, rotY] = [t, r.z1 + inset, 0];
    else if (side === 's') [x, z, rotY] = [t, r.z2 - inset, Math.PI];
    else if (side === 'w') [x, z, rotY] = [r.x1 + inset, t, Math.PI / 2];
    else [x, z, rotY] = [r.x2 - inset, t, -Math.PI / 2];
    return { roomId: r.id, roomName: r.name, pos: [Number(x.toFixed(2)), Number(y.toFixed(2)), Number(z.toFixed(2))], rotY };
  }
  return null;
}

export function rollWallSpellId() {
  return pick(WALL_SPELLS).id;
}
