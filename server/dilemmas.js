import { PLAYER_COLORS, PLAYER_HATS } from '../shared/constants.js';
import { DOORWAYS, getRoomAt } from '../shared/mapData.js';
import { MSG } from '../shared/protocol.js';

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export const DILEMMAS = [
  {
    id: 'ugly_baby',
    portrait: 'ugly_baby',
    title: 'SCHICKSALSWAHL: DAS HÄSSLICHE BABY',
    prompt: 'In einem verstaubten Wäschekorb liegt ein unfassbar hässliches, schielendes Baby. Es grunzt dich hoffnungsvoll an. Was tust du?',
    timeoutSec: 20,
    options: [
      { id: 'save', label: 'Baby retten (kostet dauerhaft 1 Inventar-Slot!)' },
      { id: 'abandon', label: 'Opfern / liegen lassen' },
    ],
  },
  {
    id: 'nutella_butter',
    portrait: 'nutella',
    title: 'GLAUBENSFRAGE DES FRÜHSTÜCKS-GEISTS',
    prompt: 'Der Geist des Frühstücks-Kochs friert deine Gedanken ein: NUTELLA-BROT — MIT ODER OHNE BUTTER?!',
    timeoutSec: 18,
    options: [
      { id: 'mit', label: 'MIT Butter' },
      { id: 'ohne', label: 'OHNE Butter' },
    ],
  },
  {
    id: 'pizza_hawaii',
    portrait: 'pizza',
    title: 'KULINARISCHES VERHÖR',
    prompt: 'Eine noch warme Pizza Hawaii steht dampfend auf einem Tablett im Gang. Isst du ein Stück?',
    timeoutSec: 18,
    options: [
      { id: 'eat', label: 'Ja, her damit! (Ananas-Power)' },
      { id: 'refuse', label: 'Niemals! Ananas gehört nicht auf Pizza!' },
    ],
  },
  {
    id: 'red_button',
    portrait: 'button',
    title: 'DER VERBOTENE KNOPF',
    prompt: 'Ein riesiger roter Knopf blinkt vor dir mit einem Schild: „NICHT DRÜCKEN! (Definitiv KEINE 100 Gold dahinter)“',
    timeoutSec: 18,
    options: [
      { id: 'press', label: 'Trotzdem drücken!' },
      { id: 'ignore', label: 'Vernünftig bleiben' },
    ],
  },
  {
    id: 'devil_betray',
    portrait: 'devil',
    title: 'PAKT DES DIREKTORS',
    prompt: 'Eine Stimme flüstert: „Nimm +80 Gold & volle HP — dafür verfluche ich einen zufälligen Kollegen!“',
    timeoutSec: 18,
    options: [
      { id: 'betray', label: 'Deal annehmen (Freund verfluchen!)' },
      { id: 'loyal', label: 'Niemals! Team geht vor!' },
    ],
  },
  {
    id: 'toilet_paper',
    portrait: 'tp',
    title: 'VERHÖR DES HAUSMEISTERS',
    prompt: 'Der Geist des Hausmeisters fragt dich streng mit erhobenem Besen: Wie hängt man Klopapier richtig auf?!',
    timeoutSec: 18,
    options: [
      { id: 'front', label: 'Nach VORNE abrollend' },
      { id: 'back', label: 'Nach HINTEN zur Wand' },
    ],
  },
  {
    id: 'mystery_soup',
    portrait: 'soup',
    title: 'SUPPE DES TAGES',
    prompt: 'Ein Kessel dampfender, verdächtig neongrüner „Suppe des Tages“ blubbert vor dir.',
    timeoutSec: 18,
    options: [
      { id: 'drink', label: 'Mutig probieren!' },
      { id: 'skip', label: 'Lieber nicht…' },
    ],
  },
  {
    id: 'vain_mirror',
    portrait: 'mirror',
    title: 'DER EITLE SPIEGEL',
    prompt: 'Ein flüsternder Wandspiegel fragt: „Spieglein, Spieglein — wer ist das furchterregendste Wesen im Hotel?“',
    timeoutSec: 18,
    options: [
      { id: 'me', label: 'Ganz klar ICH!' },
      { id: 'mirror', label: 'Natürlich der große Direktor!' },
    ],
  },
  {
    id: 'ghost_coinflip',
    portrait: 'coin',
    title: 'GEISTER-WETTE',
    prompt: 'Ein Poltergeist wirft eine glühende Münze in die Luft: „Wetten? Alles für die Crew oder reines Chaos!“',
    timeoutSec: 18,
    options: [
      { id: 'bet', label: 'Münze werfen! (50/50 Risiko)' },
      { id: 'pass', label: 'Kein Glücksspiel im Dienst' },
    ],
  },
  {
    id: 'socks_sandals',
    portrait: 'sandals',
    title: 'DIE MODE-POLIZEI',
    prompt: 'Aus den Schatten erscheint das uralte Stil-Tribunal: „Weiße Tennissocken in Sandalen — genial oder Verbrechen?“',
    timeoutSec: 18,
    options: [
      { id: 'yes', label: 'Absolut legendär!' },
      { id: 'no', label: 'Reines Mode-Verbrechen!' },
    ],
  },
];

function giveLivingTeam(room, fn) {
  for (const pl of room.players.values()) {
    if (pl.alive && !pl.disconnected) fn(pl);
  }
}

export function resolveDilemma(room, p, dilemmaId, choiceId) {
  const d = DILEMMAS.find((x) => x.id === dilemmaId);
  if (!d) return;
  const opt = d.options.find((o) => o.id === choiceId) || d.options[d.options.length - 1];
  const chosenId = opt.id;

  let outcomeText = '';
  let severity = 'chaos';

  switch (d.id) {
    case 'ugly_baby': {
      if (chosenId === 'save') {
        // Free a slot if full (drop item in last non-baby slot)
        let targetSlot = p.slots.findIndex((s) => s === null);
        if (targetSlot === -1) {
          for (let i = p.slots.length - 1; i >= 0; i--) {
            if (p.slots[i]?.itemId !== 'ugly_baby') {
              targetSlot = i;
              break;
            }
          }
          if (targetSlot === -1) targetSlot = 3;
          const dropped = p.slots[targetSlot];
          if (dropped) {
            room.droppedItems.push({
              id: `drop_${room.dropSeq++}`,
              itemId: dropped.itemId,
              battery: dropped.battery ?? 100,
              charges: dropped.charges ?? 1,
              ammo: dropped.ammo ?? null,
              reserve: dropped.reserve ?? null,
              x: p.x,
              y: p.y + 0.15,
              z: p.z,
            });
            p.slots[targetSlot] = null;
          }
        }
        p.slots[targetSlot] = room.makeSlot('ugly_baby');
        p.stats.babiesSaved = (p.stats.babiesSaved || 0) + 1;
        giveLivingTeam(room, (pl) => {
          pl.coins += 60;
          pl.stats.coinsEarned += 60;
          pl.hp = Math.min(100, pl.hp + 20);
        });
        room.awardScore(p, 400, true);
        room.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 22);
        severity = 'good';
        outcomeText = `${p.name} rettet das hässliche Baby und opfert 1 Slot! +60 Gold & +20 HP fürs Team!`;
      } else {
        p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
        room.globalBlackoutTimer = Math.max(room.globalBlackoutTimer, 14);
        giveLivingTeam(room, (pl) => {
          pl.hp = Math.max(10, pl.hp - 25);
          pl.sanity = Math.max(5, pl.sanity - 25);
        });
        room.entities.spawnRunnerNear({ x: p.x, y: p.y, z: p.z });
        room.entities.spawnRunnerNear({ x: p.x, y: p.y, z: p.z });
        room.broadcastSound('baby_cry', p.x, p.y, p.z, 30);
        room.broadcastSound('jumpscare', p.x, p.y, p.z, 26);
        room.broadcastBMovie('BABY-GEIST', 'DU HERZLOSES MONSTER! DER FLUCH TRIFFT ALLE!', 1.5, 0.9);
        severity = 'bad';
        outcomeText = `${p.name} lässt das Baby im Stich! FLUCH AUF ALLE: Stromausfall, -25 HP/-25 Nerven & 2 Kreischer!`;
      }
      break;
    }

    case 'nutella_butter': {
      if (chosenId === 'mit') {
        p.coins += 45;
        p.stats.coinsEarned += 45;
        p.hp = Math.min(100, p.hp + 25);
        p.sanity = Math.min(100, p.sanity + 25);
        room.spawnDroppedItem(pick(['medkit', 'tea']), p.x, p.y + 0.25, p.z);
        room.awardScore(p, 300, true);
        room.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 18);
        severity = 'good';
        outcomeText = 'EINZIG RICHTIGE WAHL! +45 Gold, Heilung & Vorrat für den Kenner!';
      } else {
        p.blindTimer = Math.max(p.blindTimer || 0, 45);
        p.hp = Math.max(10, p.hp - 20);
        p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
        for (const pl of room.players.values()) {
          if (pl.id !== p.id && pl.alive && !pl.disconnected) {
            pl.hp = Math.max(15, pl.hp - 8);
            pl.sanity = Math.max(10, pl.sanity - 15);
          }
        }
        room.globalBlackoutTimer = Math.max(room.globalBlackoutTimer, 6);
        room.broadcastSound('jumpscare', p.x, p.y, p.z, 26);
        room.broadcastBMovie('FRÜHSTÜCKS-GEIST', 'NUTELLA OHNE BUTTER?! UNVERZEIHLICH! DU VERLIERST DEIN AUGENLICHT!', 0.7, 0.9);
        severity = 'bad';
        outcomeText = `${p.name} wählt OHNE BUTTER — 45s STOCKBLIND & -20 HP (Crew bekommt -15 Nerven)!`;
      }
      break;
    }

    case 'pizza_hawaii': {
      if (chosenId === 'eat') {
        if (Math.random() < 0.5) {
          giveLivingTeam(room, (pl) => {
            pl.hp = Math.min(100, pl.hp + 35);
            pl.sanity = Math.min(100, pl.sanity + 20);
          });
          room.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 18);
          severity = 'good';
          outcomeText = 'Überraschend köstlich! +35 HP & +20 Nerven für das ganze Team!';
        } else {
          p.invertTimer = Math.max(p.invertTimer || 0, 25);
          p.screamTimer = Math.max(p.screamTimer || 0, 20);
          p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
          room.broadcastSound('jumpscare', p.x, p.y, p.z, 20);
          severity = 'bad';
          outcomeText = 'Verdorbene Ananas!! Steuerung invertiert (25s) & Schluckauf-Geschrei!';
        }
      } else {
        p.coins += 30;
        p.stats.coinsEarned += 30;
        for (const dDoor of DOORWAYS) {
          if (dDoor.type === 'door' && !room.doorsState[dDoor.id]?.locked && Math.random() < 0.3) {
            room.doorsState[dDoor.id].open = false;
          }
        }
        giveLivingTeam(room, (pl) => {
          pl.sanity = Math.max(10, pl.sanity - 10);
        });
        room.broadcastSound('door_slam', p.x, p.y, p.z, 24);
        severity = 'chaos';
        outcomeText = 'Italienischer Pizza-Geist nickt (+30 Gold), knallt aber vor Wut Türen zu (-10 Nerven für alle)!';
      }
      break;
    }

    case 'red_button': {
      if (chosenId === 'press') {
        p.coins += 100;
        p.stats.coinsEarned += 100;
        p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
        if (Math.random() < 0.5) {
          room.startPinkNightmare(32);
          severity = 'chaos';
          outcomeText = '+100 Gold abgestaubt — ABER der Knopf startet den ROSA ALBTRAUM!';
        } else {
          room.alarmTimer = Math.max(room.alarmTimer, 15);
          room.entities.spawnRunnerNear({ x: p.x, y: p.y, z: p.z });
          room.broadcastSound('alarm_siren', p.x, p.y, p.z, 30);
          severity = 'bad';
          outcomeText = '+100 Gold kassiert — dafür heult der Haus-Alarm & ein Kreischer jagt euch!';
        }
      } else {
        giveLivingTeam(room, (pl) => {
          pl.sanity = Math.min(100, pl.sanity + 20);
        });
        room.awardScore(p, 150, false);
        room.broadcastSound('quest_done', 0, 0, 0, 100);
        severity = 'good';
        outcomeText = 'Vernünftig geblieben! +20 Nerven fürs gesamte Team & +150 Punkte!';
      }
      break;
    }

    case 'devil_betray': {
      if (chosenId === 'betray') {
        p.hp = 100;
        p.coins += 80;
        p.stats.coinsEarned += 80;
        p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
        room.spawnDroppedItem(pick(['shotgun', 'medkit']), p.x, p.y + 0.25, p.z);
        const others = [...room.players.values()].filter((o) => o.id !== p.id && o.alive && !o.disconnected);
        const victim = others.length > 0 ? pick(others) : p;
        victim.invertTimer = Math.max(victim.invertTimer || 0, 22);
        victim.sanity = Math.max(5, victim.sanity - 20);
        const vRoom = getRoomAt(victim.x, victim.y, victim.z);
        if (vRoom && vRoom.id !== 'lobby') room.tripRoomPower(vRoom.id, 14);
        room.broadcastSound('jumpscare', victim.x, victim.y, victim.z, 22);
        severity = 'bad';
        outcomeText = `VERRAT! ${p.name} kassiert +80 Gold & Waffe — dafür wird ${victim.name} 22s verflucht (Steuerung invertiert + Dunkelheit)!`;
      } else {
        giveLivingTeam(room, (pl) => {
          pl.coins += 30;
          pl.stats.coinsEarned += 30;
          pl.sanity = Math.min(100, pl.sanity + 20);
        });
        room.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 18);
        severity = 'good';
        outcomeText = `Team-Ehre! ${p.name} lehnt den Pakt ab: +30 Gold & +20 Nerven für ALLE!`;
      }
      break;
    }

    case 'toilet_paper': {
      if (chosenId === 'front') {
        giveLivingTeam(room, (pl) => {
          pl.coins += 20;
          pl.stats.coinsEarned += 20;
          for (const s of pl.slots) if (s) s.battery = 100;
        });
        room.broadcastSound('quest_done', 0, 0, 0, 100);
        severity = 'good';
        outcomeText = 'Einzig zivilisierte Antwort! Alle Akkus auf 100% & +20 Gold für jeden!';
      } else {
        p.invertTimer = Math.max(p.invertTimer || 0, 20);
        p.hp = Math.max(15, p.hp - 15);
        p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
        for (const pl of room.players.values()) {
          if (pl.id !== p.id && pl.alive && !pl.disconnected) {
            pl.sanity = Math.max(10, pl.sanity - 10);
          }
        }
        for (const dDoor of DOORWAYS) {
          if (dDoor.type === 'door' && !room.doorsState[dDoor.id]?.locked && Math.random() < 0.4) {
            room.doorsState[dDoor.id].open = Math.random() < 0.5;
          }
        }
        room.broadcastSound('door_slam', p.x, p.y, p.z, 26);
        severity = 'bad';
        outcomeText = `BARBAREI! ${p.name} wird für 20s komplett verwirrt (-15 HP, Steuerung invertiert) & Türen knallen!`;
      }
      break;
    }

    case 'mystery_soup': {
      if (chosenId === 'drink') {
        if (Math.random() < 0.5) {
          p.hp = 100;
          p.speedBoostTimer = Math.max(p.speedBoostTimer || 0, 22);
          room.broadcastSound('spell_good', p.x, p.y, p.z, 16);
          severity = 'good';
          outcomeText = 'Radioaktiver Zaubertrank! Volle HP & 22s Turbo-Beine!';
        } else {
          p.slowTimer = Math.max(p.slowTimer || 0, 25);
          p.blindTimer = Math.max(p.blindTimer || 0, 14);
          p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
          room.broadcastSound('jumpscare', p.x, p.y, p.z, 18);
          severity = 'bad';
          outcomeText = 'SCHLECHTE IDEE! 14s Blindheit & 25s Blei-Beine!';
        }
      } else {
        for (let i = 0; i < 2; i++) {
          room.oilPuddles.push({
            id: `oil_${room.oilSeq++}`,
            x: p.x + (Math.random() - 0.5) * 2.4,
            y: p.y + 0.03,
            z: p.z + (Math.random() - 0.5) * 2.4,
            ttl: 28,
          });
        }
        p.sanity = Math.min(100, p.sanity + 10);
        room.broadcastSound('splash', p.x, p.y, p.z, 12);
        severity = 'chaos';
        outcomeText = 'Der Suppenkoch ist beleidigt und schüttet Öllachen um dich aus (+10 Nerven)!';
      }
      break;
    }

    case 'vain_mirror': {
      if (chosenId === 'me') {
        p.hat = pick(PLAYER_HATS).id;
        p.color = pick(PLAYER_COLORS).id;
        p.screamTimer = Math.max(p.screamTimer || 0, 25);
        p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
        room.broadcastSound('clown_horn', p.x, p.y, p.z, 22);
        severity = 'chaos';
        outcomeText = 'Hochmut! Neuer Peinlich-Look & 25s unkontrolliertes Quietschen lockt Monster an!';
      } else {
        p.coins += 35;
        p.stats.coinsEarned += 35;
        room.entities.stunNear(p.x, p.y, p.z, 14, 6.0);
        room.broadcastSound('spell_good', p.x, p.y, p.z, 16);
        severity = 'good';
        outcomeText = 'Geschmeichelt! +35 Gold & nahe Monster für 6s eingefroren!';
      }
      break;
    }

    case 'ghost_coinflip': {
      if (chosenId === 'bet') {
        if (Math.random() < 0.5) {
          giveLivingTeam(room, (pl) => {
            pl.coins += 60;
            pl.stats.coinsEarned += 60;
            pl.hp = Math.min(100, pl.hp + 30);
          });
          room.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 20);
          severity = 'good';
          outcomeText = 'KOPF GEWINNT! +60 Gold & +30 HP für das gesamte Team!';
        } else {
          p.stats.dilemmasBad = (p.stats.dilemmasBad || 0) + 1;
          room.entities.spawnDaemonNear({ x: p.x, y: p.y, z: p.z });
          room.broadcastSound('jumpscare', p.x, p.y, p.z, 24);
          severity = 'bad';
          outcomeText = 'ZAHL VERLIERT!! Ein Höllen-Dämon erscheint im Hotel!!';
        }
      } else {
        room.awardScore(p, 200, false);
        p.stamina = 100;
        severity = 'good';
        outcomeText = 'Disziplinierter Dienst! +200 Punkte & volle Ausdauer!';
      }
      break;
    }

    case 'socks_sandals': {
      if (chosenId === 'yes') {
        p.hp = Math.min(100, p.hp + 30);
        p.speedBoostTimer = Math.max(p.speedBoostTimer || 0, 14);
        p.screamTimer = Math.max(p.screamTimer || 0, 24);
        room.broadcastSound('squeak', p.x, p.y, p.z, 22);
        severity = 'chaos';
        outcomeText = 'Alman-Power! +30 HP & Turbo-Tempo — aber 24s lautes Quietschen bei jedem Schritt!';
      } else {
        p.coins += 35;
        p.stats.coinsEarned += 35;
        room.entities.stunNear(p.x, p.y, p.z, 10, 4.0);
        room.broadcastSound('quest_done', 0, 0, 0, 100);
        severity = 'good';
        outcomeText = 'Stil bewiesen! +35 Gold & nahe Wesen kurz verblüfft!';
      }
      break;
    }
  }

  room.broadcast(MSG.DILEMMA_RESULT, {
    playerName: p.name,
    dilemmaTitle: d.title,
    choiceLabel: opt.label,
    outcomeText,
    severity,
  });
  room.broadcastFeed(
    `SCHICKSAL (${p.name}): ${outcomeText}`,
    severity === 'bad' ? 'danger' : severity === 'good' ? 'good' : 'important'
  );
}
