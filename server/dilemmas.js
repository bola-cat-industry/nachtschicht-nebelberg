// Fate questions (dilemmas): rare, silly choices for one player. Most answers
// start a long, harmless "fate" (see fates.js) for the chooser or for everyone,
// and everybody sees who chose it.
import { DOORWAYS } from '../shared/mapData.js';
import { MSG } from '../shared/protocol.js';
import { FATE_INFO, addFate } from './fates.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const sec = (min, max) => Math.round(min + Math.random() * (max - min));
const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} Min.`;

export const DILEMMAS = [
  {
    id: 'ugly_baby',
    portrait: 'ugly_baby',
    title: 'SCHICKSALSWAHL: DAS MONSTER-BABY',
    prompt: 'In einem Wäschekorb liegt ein kleines Monster-Baby mit einem riesigen Auge und zwei Hörnchen. Es grunzt dich hoffnungsvoll an. Was tust du?',
    timeoutSec: 20,
    options: [
      { id: 'save', label: 'Annehmen (es kommt in die Babytrage und bleibt für immer)' },
      { id: 'abandon', label: 'Töten' },
    ],
  },
  {
    id: 'nutella_butter',
    portrait: 'nutella',
    title: 'GLAUBENSFRAGE DES FRÜHSTÜCKS-GEISTS',
    prompt: 'Der Geist des Frühstücks-Kochs friert deine Gedanken ein: NUTELLA-BROT, MIT ODER OHNE BUTTER?!',
    options: [
      { id: 'mit', label: 'MIT Butter' },
      { id: 'ohne', label: 'OHNE Butter' },
    ],
  },
  {
    id: 'pizza_hawaii',
    portrait: 'pizza',
    title: 'KULINARISCHES VERHÖR',
    prompt: 'Eine noch warme Pizza Hawaii dampft auf einem Tablett im Gang. Isst du ein Stück?',
    options: [
      { id: 'eat', label: 'Her damit, Ananas-Power!' },
      { id: 'refuse', label: 'Niemals! Ananas gehört nicht auf Pizza!' },
    ],
  },
  {
    id: 'red_button',
    portrait: 'button',
    title: 'DER VERBOTENE KNOPF',
    prompt: 'Ein riesiger roter Knopf blinkt vor dir. Auf dem Schild steht: „NICHT DRÜCKEN! (Definitiv KEINE 100 Gold dahinter)“',
    options: [
      { id: 'press', label: 'Trotzdem drücken!' },
      { id: 'ignore', label: 'Vernünftig bleiben' },
    ],
  },
  {
    id: 'devil_betray',
    portrait: 'devil',
    title: 'PAKT DES DIREKTORS',
    prompt: 'Eine Stimme flüstert: „Nimm 80 Gold und eine Waffe. Dafür hetze ich ein bisschen Monster auf einen deiner Kollegen.“',
    options: [
      { id: 'betray', label: 'Deal! (jemand anderes wird zum Monster-Magneten)' },
      { id: 'loyal', label: 'Niemals! Team geht vor!' },
    ],
  },
  {
    id: 'toilet_paper',
    portrait: 'tp',
    title: 'VERHÖR DES HAUSMEISTERS',
    prompt: 'Der Geist des Hausmeisters fragt streng mit erhobenem Besen: Wie hängt man Klopapier richtig auf?!',
    options: [
      { id: 'front', label: 'Nach VORNE abrollend' },
      { id: 'back', label: 'Nach HINTEN zur Wand' },
    ],
  },
  {
    id: 'mystery_soup',
    portrait: 'soup',
    title: 'SUPPE DES TAGES',
    prompt: 'Ein Kessel verdächtig neongrüner „Suppe des Tages“ blubbert vor dir.',
    options: [
      { id: 'drink', label: 'Mutig probieren!' },
      { id: 'skip', label: 'Lieber nicht…' },
    ],
  },
  {
    id: 'vain_mirror',
    portrait: 'mirror',
    title: 'DER EITLE SPIEGEL',
    prompt: 'Ein flüsternder Wandspiegel fragt: „Spieglein, Spieglein, wer ist das furchterregendste Wesen im Hotel?“',
    options: [
      { id: 'me', label: 'Ganz klar ICH!' },
      { id: 'mirror', label: 'Natürlich der große Direktor!' },
    ],
  },
  {
    id: 'ghost_coinflip',
    portrait: 'coin',
    title: 'GEISTER-WETTE',
    prompt: 'Ein Poltergeist wirft eine glühende Münze: „Wetten? Kopf: Geld und Heilung für alle. Zahl: Ihr werdet alle ganz klein.“',
    options: [
      { id: 'bet', label: 'Münze werfen!' },
      { id: 'pass', label: 'Kein Glücksspiel im Dienst' },
    ],
  },
  {
    id: 'socks_sandals',
    portrait: 'sandals',
    title: 'DIE MODE-POLIZEI',
    prompt: 'Das uralte Stil-Tribunal erscheint: „Weiße Tennissocken in Sandalen: genial oder Verbrechen?“',
    options: [
      { id: 'yes', label: 'Absolut legendär!' },
      { id: 'no', label: 'Reines Mode-Verbrechen!' },
    ],
  },
  {
    id: 'karaoke',
    portrait: 'mic',
    title: 'DER GEISTER-DJ',
    prompt: 'Ein durchsichtiger DJ hält dir ein Mikrofon hin: „Was läuft heute Nacht im Hotel? Schlager oder Heavy Metal?“',
    options: [
      { id: 'schlager', label: 'Schlager!' },
      { id: 'metal', label: 'Heavy Metal!' },
    ],
  },
  {
    id: 'cats_dogs',
    portrait: 'cat',
    title: 'DIE MITTERNACHTSKATZE',
    prompt: 'Eine schwarze Katze mit glühenden Augen versperrt den Weg und faucht: „Katzen oder Hunde?“',
    options: [
      { id: 'cats', label: 'Katzen, natürlich' },
      { id: 'dogs', label: 'Hunde!' },
    ],
  },
  {
    id: 'shower',
    portrait: 'shower',
    title: 'DER GEIST DER HOTELDUSCHE',
    prompt: 'Aus dem Abfluss blubbert eine Stimme: „Ehrliche Antwort: Duschst du morgens oder abends?“',
    options: [
      { id: 'morning', label: 'Morgens, wie ein Mensch' },
      { id: 'evening', label: 'Abends, wie ein Genießer' },
    ],
  },
  {
    id: 'conga',
    portrait: 'conga',
    title: 'DIE GEISTER-POLONAISE',
    prompt: 'Eine Polonaise aus durchsichtigen Hotelgästen tanzt durch den Flur und winkt dir zu. Machst du mit?',
    options: [
      { id: 'join', label: 'Na klar, Hände auf die Schultern!' },
      { id: 'decline', label: 'Ich habe Dienst.' },
    ],
  },
];

function giveLivingTeam(room, fn) {
  for (const pl of room.players.values()) {
    if (pl.alive && !pl.disconnected) fn(pl);
  }
}

function otherAlive(room, p) {
  return [...room.players.values()].filter((o) => o.id !== p.id && o.alive && !o.disconnected);
}

function addCoins(pl, n) {
  pl.coins += n;
  pl.stats.coinsEarned += n;
}

// Starts a fate for everyone (targets = null) or the given people, returns its length.
function fate(room, kind, p, targets, min, max) {
  const s = sec(min, max);
  addFate(room, kind, p, targets ? targets.map((t) => t.id) : null, s);
  return s;
}

function holdBaby(room, p) {
  let slot = p.slots.findIndex((s) => s === null);
  if (slot === -1) {
    slot = p.slots.length - 1;
    for (let i = p.slots.length - 1; i >= 0; i--) {
      if (p.slots[i]?.itemId !== 'ugly_baby') {
        slot = i;
        break;
      }
    }
    const dropped = p.slots[slot];
    if (dropped) {
      room.droppedItems.push({
        id: `drop_${room.dropSeq++}`,
        itemId: dropped.itemId,
        battery: dropped.battery ?? 100,
        charges: dropped.charges ?? 1,
        ammo: dropped.ammo ?? null,
        reserve: dropped.reserve ?? null,
        pages: dropped.pages,
        x: p.x,
        y: p.y + 0.15,
        z: p.z,
      });
    }
  }
  p.slots[slot] = room.makeSlot('ugly_baby');
}

export function resolveDilemma(room, p, dilemmaId, choiceId) {
  const d = DILEMMAS.find((x) => x.id === dilemmaId);
  if (!d) return;
  const opt = d.options.find((o) => o.id === choiceId) || d.options[d.options.length - 1];
  const n = p.name;
  let outcomeText = '';
  let severity = 'chaos';
  let chaosForOthers = false;

  switch (`${d.id}:${opt.id}`) {
    case 'ugly_baby:save': {
      holdBaby(room, p);
      p.stats.babiesSaved = (p.stats.babiesSaved || 0) + 1;
      giveLivingTeam(room, (pl) => {
        addCoins(pl, 60);
        pl.hp = Math.min(100, pl.hp + 20);
      });
      room.awardScore(p, 400, true);
      room.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 22);
      severity = 'good';
      outcomeText = `${n} nimmt das Monster-Baby an. Es sitzt jetzt für immer in der Babytrage vor ${n}s Brust. +60 Gold und +20 HP für alle.`;
      break;
    }
    case 'ugly_baby:abandon': {
      const s = fate(room, 'bighead', p, [p], 150, 210);
      fate(room, 'squeaky', p, [p], 150, 210);
      room.broadcastSound('baby_cry', p.x, p.y, p.z, 30);
      outcomeText = `${n} hat das Monster-Baby getötet. Seine Monster-Mama verflucht ${n} mit Riesenkopf und Quietschschuhen, damit alle es sehen (${fmt(s)}).`;
      break;
    }

    case 'nutella_butter:mit': {
      addCoins(p, 45);
      p.hp = Math.min(100, p.hp + 25);
      const s = fate(room, 'bighead', p, null, 140, 180);
      room.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 18);
      severity = 'good';
      chaosForOthers = true;
      outcomeText = `${n} sagt MIT Butter! +45 Gold für ${n}, und vor Freude bekommen ALLE Riesenköpfe (${fmt(s)}).`;
      break;
    }
    case 'nutella_butter:ohne': {
      const s = fate(room, 'squeaky', p, [p], 140, 180);
      outcomeText = `${n} sagt OHNE Butter. Der Frühstücks-Geist ist beleidigt: ${n} quietscht bei jedem Schritt (${fmt(s)}).`;
      break;
    }

    case 'pizza_hawaii:eat': {
      const s = fate(room, 'disco', p, null, 150, 200);
      p.hp = Math.min(100, p.hp + 20);
      chaosForOthers = true;
      outcomeText = `${n} isst Pizza Hawaii! Ananas-Party: Disco-Taschenlampen für ALLE (${fmt(s)}).`;
      break;
    }
    case 'pizza_hawaii:refuse': {
      const s = fate(room, 'tiny', p, [p], 100, 140);
      addCoins(p, 30);
      outcomeText = `${n} verweigert die Pizza. Der Pizza-Geist schrumpft ${n} zum Gartenzwerg (${fmt(s)}), lässt aber 30 Gold da.`;
      break;
    }

    case 'red_button:press': {
      addCoins(p, 100);
      const kind = pick(['bighead', 'disco', 'duckwalk', 'clones', 'tiny']);
      const s = fate(room, kind, p, null, 120, 180);
      chaosForOthers = true;
      room.broadcastSound('alarm_siren', p.x, p.y, p.z, 30);
      outcomeText = `${n} drückt den Knopf: +100 Gold für ${n} und für ALLE: ${FATE_INFO[kind].label} (${fmt(s)})!`;
      break;
    }
    case 'red_button:ignore': {
      giveLivingTeam(room, (pl) => (pl.sanity = Math.min(100, pl.sanity + 20)));
      room.awardScore(p, 150, false);
      severity = 'good';
      outcomeText = `${n} bleibt vernünftig. +20 Nerven für alle.`;
      break;
    }

    case 'devil_betray:betray': {
      addCoins(p, 80);
      room.spawnDroppedItem(pick(['shotgun', 'medkit']), p.x, p.y + 0.25, p.z);
      const victim = pick(otherAlive(room, p)) || p;
      const s = fate(room, 'magnet', p, [victim], 75, 100);
      chaosForOthers = victim !== p;
      severity = 'bad';
      outcomeText = `VERRAT! ${n} kassiert 80 Gold und eine Waffe. Dafür ist ${victim.name} jetzt Monster-Magnet (${fmt(s)}).`;
      break;
    }
    case 'devil_betray:loyal': {
      giveLivingTeam(room, (pl) => {
        addCoins(pl, 30);
        pl.sanity = Math.min(100, pl.sanity + 20);
      });
      severity = 'good';
      outcomeText = `${n} lehnt den Pakt ab: +30 Gold und +20 Nerven für alle!`;
      break;
    }

    case 'toilet_paper:front': {
      giveLivingTeam(room, (pl) => {
        addCoins(pl, 20);
        for (const s of pl.slots) if (s) s.battery = 100;
      });
      room.broadcastSound('quest_done', 0, 0, 0, 100);
      severity = 'good';
      outcomeText = `${n} weiß, wie Klopapier hängt. Alle Akkus voll und +20 Gold für jeden.`;
      break;
    }
    case 'toilet_paper:back': {
      const s = fate(room, 'clones', p, null, 80, 110);
      chaosForOthers = true;
      outcomeText = `${n} sagt NACH HINTEN. Der Hausmeister ist so verwirrt, dass jetzt ALLE gleich aussehen. Keine Namensschilder (${fmt(s)})!`;
      break;
    }

    case 'mystery_soup:drink': {
      if (Math.random() < 0.5) {
        p.hp = 100;
        p.speedBoostTimer = Math.max(p.speedBoostTimer || 0, 22);
        severity = 'good';
        outcomeText = `${n} trinkt die Suppe: volle HP und 22 Sekunden Turbo-Beine!`;
      } else {
        const s = fate(room, 'giant', p, [p], 100, 140);
        outcomeText = `${n} trinkt die Suppe und wächst zum Riesen (${fmt(s)}).`;
      }
      break;
    }
    case 'mystery_soup:skip': {
      for (let i = 0; i < 2; i++) {
        room.oilPuddles.push({ id: `oil_${room.oilSeq++}`, x: p.x + (Math.random() - 0.5) * 2.4, y: p.y + 0.03, z: p.z + (Math.random() - 0.5) * 2.4, ttl: 28 });
      }
      room.broadcastSound('splash', p.x, p.y, p.z, 12);
      outcomeText = `${n} lässt die Suppe stehen. Der Koch kippt sie beleidigt auf den Boden. Vorsicht, rutschig!`;
      break;
    }

    case 'vain_mirror:me': {
      const s = fate(room, 'giant', p, [p], 110, 150);
      fate(room, 'bighead', p, [p], 110, 150);
      room.broadcastSound('clown_horn', p.x, p.y, p.z, 22);
      outcomeText = `${n} hält sich für das Furchterregendste im Hotel. Der Spiegel macht ${n} riesig, mit Riesenkopf (${fmt(s)}).`;
      break;
    }
    case 'vain_mirror:mirror': {
      addCoins(p, 35);
      room.entities.stunNear(p.x, p.y, p.z, 14, 6.0);
      severity = 'good';
      outcomeText = `${n} schmeichelt dem Direktor: +35 Gold, und Monster in der Nähe erstarren kurz.`;
      break;
    }

    case 'ghost_coinflip:bet': {
      if (Math.random() < 0.5) {
        giveLivingTeam(room, (pl) => {
          addCoins(pl, 60);
          pl.hp = Math.min(100, pl.hp + 30);
        });
        room.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 20);
        severity = 'good';
        outcomeText = `${n} wettet: KOPF! +60 Gold und +30 HP für alle.`;
      } else {
        const s = fate(room, 'tiny', p, null, 100, 140);
        chaosForOthers = true;
        outcomeText = `${n} wettet: ZAHL! Alle werden zu Gartenzwergen (${fmt(s)}).`;
      }
      break;
    }
    case 'ghost_coinflip:pass': {
      room.awardScore(p, 200, false);
      p.stamina = 100;
      severity = 'good';
      outcomeText = `${n} wettet nicht. +200 Punkte und volle Ausdauer.`;
      break;
    }

    case 'socks_sandals:yes': {
      const s = fate(room, 'duckwalk', p, null, 140, 180);
      chaosForOthers = true;
      outcomeText = `${n} findet Socken in Sandalen legendär. Ab jetzt watscheln ALLE (${fmt(s)}).`;
      break;
    }
    case 'socks_sandals:no': {
      const s = fate(room, 'squeaky', p, [p], 120, 160);
      addCoins(p, 35);
      outcomeText = `${n} nennt es Mode-Verbrechen. Das Tribunal schenkt ${n} 35 Gold und Quietschschuhe (${fmt(s)}).`;
      break;
    }

    case 'karaoke:schlager': {
      const s = fate(room, 'disco', p, null, 120, 160);
      fate(room, 'duckwalk', p, null, 120, 160);
      chaosForOthers = true;
      outcomeText = `${n} wählt Schlager! Disco-Lampen und Watschelgang für ALLE (${fmt(s)}).`;
      break;
    }
    case 'karaoke:metal': {
      const s = fate(room, 'bighead', p, null, 140, 180);
      chaosForOthers = true;
      outcomeText = `${n} wählt Heavy Metal! Vom Headbangen bekommen ALLE Riesenköpfe (${fmt(s)}).`;
      break;
    }

    case 'cats_dogs:cats': {
      addCoins(p, 50);
      room.entities.stunNear(p.x, p.y, p.z, 10, 4.0);
      severity = 'good';
      outcomeText = `${n} mag Katzen. Die Katze schnurrt: +50 Gold für ${n}.`;
      break;
    }
    case 'cats_dogs:dogs': {
      const s = fate(room, 'magnet', p, [p], 60, 80);
      severity = 'bad';
      outcomeText = `${n} sagt Hunde. Die Katze faucht und macht ${n} zum Monster-Magneten (${fmt(s)}).`;
      break;
    }

    case 'shower:morning': {
      const others = otherAlive(room, p);
      if (others.length) {
        const s = fate(room, 'tiny', p, others, 90, 120);
        chaosForOthers = true;
        outcomeText = `${n} duscht morgens. Der Abfluss-Geist schrumpft alle ANDEREN zu Gartenzwergen (${fmt(s)}).`;
      } else {
        const s = fate(room, 'giant', p, [p], 90, 120);
        outcomeText = `${n} duscht morgens und wächst vor Stolz (${fmt(s)}).`;
      }
      break;
    }
    case 'shower:evening': {
      const s = fate(room, 'tiny', p, [p], 100, 140);
      fate(room, 'squeaky', p, [p], 100, 140);
      outcomeText = `${n} duscht abends. ${n} ist jetzt ein quietschender Gartenzwerg (${fmt(s)}).`;
      break;
    }

    case 'conga:join': {
      const s = fate(room, 'duckwalk', p, null, 160, 200);
      giveLivingTeam(room, (pl) => (pl.sanity = Math.min(100, pl.sanity + 20)));
      chaosForOthers = true;
      outcomeText = `${n} tanzt mit! Die Polonaise steckt an: ALLE watscheln (${fmt(s)}), dafür +20 Nerven.`;
      break;
    }
    case 'conga:decline': {
      const s = fate(room, 'bighead', p, [p], 110, 150);
      for (const dDoor of DOORWAYS) {
        if (dDoor.type === 'door' && !room.doorsState[dDoor.id]?.locked && Math.random() < 0.2) {
          room.doorsState[dDoor.id].open = !room.doorsState[dDoor.id].open;
        }
      }
      outcomeText = `${n} hat keine Lust. Die beleidigten Geister verpassen ${n} einen Riesenkopf (${fmt(s)}).`;
      break;
    }
  }

  if (chaosForOthers) p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;

  room.broadcast(MSG.DILEMMA_RESULT, {
    playerName: n,
    dilemmaTitle: d.title,
    choiceLabel: opt.label,
    outcomeText,
    severity,
  });
  room.broadcastFeed(
    `SCHICKSAL (${n}): ${outcomeText}`,
    severity === 'bad' ? 'danger' : severity === 'good' ? 'good' : 'important'
  );
}
