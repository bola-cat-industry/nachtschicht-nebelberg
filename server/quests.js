import { ROOMS, ROOM_MAP, getRoomCenter, getFloorY } from '../shared/mapData.js';
import { BIG_GROUP, MATCH_PRESETS } from '../shared/constants.js';

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function randomPosInRoom(roomId, yOffset = 0.0) {
  const r = ROOM_MAP[roomId];
  if (!r) return { x: 0, y: 0, z: 4 };
  const margin = 1.4;
  const x = r.x1 + margin + Math.random() * Math.max(0.5, r.x2 - r.x1 - margin * 2);
  let z = r.z1 + margin + Math.random() * Math.max(0.5, r.z2 - r.z1 - margin * 2);
  if (r.id.startsWith('stair_') && r.id.endsWith('_ug')) z = 1.5;
  if (r.id.startsWith('stair_') && r.id.endsWith('_og')) z = -2.2;
  return {
    x: Number(x.toFixed(2)),
    y: Number((getFloorY(r.floor) + yOffset).toFixed(2)),
    z: Number(z.toFixed(2)),
  };
}

const EXPLORABLE_ROOMS = ROOMS.filter(
  (r) =>
    !r.id.startsWith('stair_') &&
    r.id !== 'lobby' &&
    r.id !== 'secret_study' &&
    r.id !== 'secret_passage' &&
    r.id !== 'secret_crypt'
).map((r) => r.id);

const COLOR_GERMAN = {
  rot: 'Rot',
  blau: 'Blau',
  gruen: 'Grün',
  gelb: 'Gelb',
};

const FLOOR_TAGS = ['[UG]', '[EG]', '[OG]'];
function roomTag(roomId) {
  const r = ROOM_MAP[roomId];
  return r ? `${FLOOR_TAGS[r.floor] || ''} ${r.name}` : roomId;
}

export const SECRET_TICS = [
  {
    id: 'secret_tp',
    title: 'Klopapier-Hamster',
    description: 'Schmuggle 3 versteckte Klopapierrollen zurück zur Rezeption.',
    reward: 35,
    target: 3,
  },
  {
    id: 'secret_photobomb',
    title: 'Paparazzo des Grauens',
    description: 'Mache ein Polaroid-Foto, während ein Kollege UND ein Wesen zu sehen sind (oder dicht dran).',
    reward: 40,
    target: 1,
  },
  {
    id: 'secret_horn',
    title: 'Nervensäge vom Dienst',
    description: 'Tröte einem Kollegen aus nächster Nähe mit der Clown-Tröte ins Ohr (oder drücke H beim Automaten-Test).',
    reward: 25,
    target: 1,
  },
  {
    id: 'secret_light_prank',
    title: 'Stromspar-Wahnsinn',
    description: 'Schalte 3-mal Türen direkt vor Kollegen auf und zu.',
    reward: 25,
    target: 3,
  },
  {
    id: 'secret_tinfoil',
    title: 'Strahlenschutz',
    description: 'Trage den Aluhut (in der Lobby wählbar) oder überlebe 60 Sek. im Keller.',
    reward: 30,
    target: 60,
  },
  {
    id: 'secret_walkie_dare',
    title: 'Funksprüche aus der Hölle',
    description: 'Funke per Walkie-Talkie oder Intercom, während eine Gefahr in deiner Nähe ist.',
    reward: 35,
    target: 1,
  },
  {
    id: 'secret_golden_duck',
    title: 'Die Goldene Quietsche-Ente',
    description: 'Finde die streng geheime Goldene Ente irgendwo im Haus.',
    reward: 50,
    target: 1,
  },
  {
    id: 'secret_dark_walker',
    title: 'Blinder Nachtwächter',
    description: 'Laufe 45 Sekunden am Stück ohne eingeschaltete Taschenlampe herum.',
    reward: 30,
    target: 45,
  },
  {
    id: 'secret_bell_spam',
    title: 'Ding-Dong-Terror',
    description: 'Klingele 5-mal an der Rezeptions-Klingel, bis alle wahnsinnig werden.',
    reward: 20,
    target: 5,
  },
  {
    id: 'secret_security_chill',
    title: 'Couch-Potato',
    description: 'Schau dir mindestens 15 Sekunden lang die CCTV-Kameras in der Sicherheitszentrale an.',
    reward: 25,
    target: 15,
  },
  {
    id: 'secret_piano_rock',
    title: 'Mitternachts-Pianist',
    description: 'Klimpere im Ballsaal auf dem verstimmten Flügel herum.',
    reward: 25,
    target: 1,
  },
  {
    id: 'secret_tea_time',
    title: 'Tea-Time im Chaos',
    description: 'Trinke eine Tasse Beruhigungstee aus dem Automaten.',
    reward: 25,
    target: 1,
  },
];

export class QuestDirector {
  constructor(presetId = 'standard', playerCount = 1) {
    this.preset = MATCH_PRESETS[presetId] || MATCH_PRESETS.standard;
    this.playerCount = playerCount;
    this.act = 1;
    this.maxActs = this.preset.acts;
    this.activeQuests = [];
    this.completedQuests = [];
    this.props = []; // Interactive quest props in the world
    this.propIdSeq = 1;
    this.questIdSeq = 1;
    this.usedMainTemplates = new Set();
    this.unlockedFlags = {
      suite13: false,
      secretStudy: false,
      cryptOpened: false,
      corpseBurned: false,
      exitUnlocked: false,
      finalSyncActive: false,
    };
    this.cctvAnomaly = null;
    this.nextEmergencyTimer = 55;
  }

  initMainCampaign() {
    const qid = `q_campaign_${this.questIdSeq++}`;
    // The founder never lies in the same place twice.
    const corpseSpot = pick([
      { roomId: 'secret_crypt', x: 8.0, z: -22.5 },
      { roomId: 'secret_crypt', x: 18.5, z: -20.0 },
      { roomId: 'secret_crypt', x: -1.5, z: -24.5 },
      { roomId: 'secret_passage', x: -17.0, z: -22.0 },
      { roomId: 'secret_passage', x: -8.0, z: -24.5 },
    ]);
    this.spawnProp({
      questId: qid,
      persistent: true,
      kind: 'heavy_relic',
      isCorpse: true,
      roomId: corpseSpot.roomId,
      pos: { x: corpseSpot.x, y: -4.5 + 0.5, z: corpseSpot.z },
      label: 'Verfluchte Leiche des Gründers (schwer, zum brennenden Ofen tragen!)',
      carriers: [],
    });
    // Pink Nightmare trigger record in Ballroom
    this.spawnProp({
      questId: 'pink_vinyl_prop',
      persistent: true,
      kind: 'pink_vinyl',
      roomId: 'ballroom',
      pos: { x: -20.5, y: 4.5 + 0.95, z: -9.5 },
      label: 'Seltsame Pinke Schallplatte (Auflegen mit E)',
    });
    this.activeQuests.push({
      id: qid,
      template: 'burn_corpse_campaign',
      type: 'campaign',
      title: 'HAUPTMISSION: Der verborgene Fluch',
      description:
        'Irgendwo hinter einem verborgenen Gang im Untergeschoss [UG] liegt die Leiche des Gründers. Findet sie, schleppt sie (am besten zu zweit) zu dem einzigen Ofen im Haus, der noch brennt, und verbrennt sie mit Weih-Benzin. Welcher Ofen das ist, verrät ein Zettel am alten Krematorium. Vorsicht: Die Leiche stöhnt beim Tragen und lockt Monster an.',
      progress: 0,
      target: 3,
      reward: 150,
      data: { stage: 0 },
    });
  }

  spawnProp(def) {
    const id = `prop_${this.propIdSeq++}`;
    const prop = {
      id,
      pickedUpBy: null,
      completed: false,
      ...def,
    };
    this.props.push(prop);
    return prop;
  }

  removeQuestProps(questId) {
    this.props = this.props.filter((p) => p.questId !== questId || p.persistent);
  }

  startAct(actNumber) {
    this.act = actNumber;
    const isFinalAct = actNumber >= this.maxActs;

    if (isFinalAct) {
      // Spawn main protocols if needed + Act Finale
      const q1 = this.createMainQuest();
      if (q1) this.activeQuests.push(q1);
      const side = this.createSideQuest();
      if (side) this.activeQuests.push(side);
      // Final sync starts once act main/side or directly if final act
      const finale = this.createFinalSyncQuest();
      this.activeQuests.push(finale);
      return;
    }

    for (let i = 0; i < this.preset.mainPerAct; i++) {
      const q = this.createMainQuest();
      if (q) this.activeQuests.push(q);
    }
    // One extra side task per act for big groups, so everyone has something to do.
    const extraSide = this.playerCount >= BIG_GROUP ? 1 : 0;
    for (let i = 0; i < this.preset.sidePerAct + extraSide; i++) {
      const sq = this.createSideQuest();
      if (sq) this.activeQuests.push(sq);
    }
  }

  createMainQuest() {
    const templates = [
      'fuse_harmony',
      'guest_ledger',
      'kitchen_banquet',
      'patient_13',
      'library_books',
      'ballroom_melody',
      'boiler_pressure',
      'morgue_id',
      'attic_projector',
    ];
    let pool = templates.filter((t) => !this.usedMainTemplates.has(t));
    if (pool.length === 0) {
      // Long presets need more main quests than there are templates. An act
      // without main quests could never end, so reuse ones not running now.
      const running = new Set(this.activeQuests.map((q) => q.template));
      this.usedMainTemplates = new Set([...this.usedMainTemplates].filter((t) => running.has(t)));
      pool = templates.filter((t) => !running.has(t));
    }

    if (pool.length === 0) return null;
    const tpl = pick(pool);
    this.usedMainTemplates.add(tpl);
    const qid = `q_${this.questIdSeq++}`;

    switch (tpl) {
      case 'fuse_harmony': {
        const order = shuffle(['rot', 'blau', 'gelb']);
        const rooms = shuffle(EXPLORABLE_ROOMS.filter((r) => r !== 'power')).slice(0, 4);
        this.spawnProp({
          questId: qid,
          kind: 'clue_note',
          roomId: rooms[3],
          pos: randomPosInRoom(rooms[3], 0.85),
          label: 'Schaltplan-Notiz',
          noteTitle: 'Notstrom-Reihenfolge (Stromzentrale)',
          noteBody: `WICHTIG: Sicherungen in exakt dieser Reihenfolge in den Haupt-Sicherungskasten einsetzen:\n1. ${COLOR_GERMAN[order[0]]}\n2. ${COLOR_GERMAN[order[1]]}\n3. ${COLOR_GERMAN[order[2]]}`,
        });
        order.forEach((col, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'quest_item',
            itemTag: `fuse_${col}`,
            colorTag: col,
            roomId: rooms[idx],
            pos: randomPosInRoom(rooms[idx], 0.35),
            label: `${COLOR_GERMAN[col]}e Sicherung`,
          });
        });
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Sicherungs-Harmonie [UG]',
          description: `Hole den Schaltplan (${roomTag(rooms[3])}) & die 3 Sicherungen (${rooms.slice(0, 3).map(roomTag).join(', ')}) und setze sie in der Stromzentrale [UG] ein.`,
          progress: 0,
          target: 3,
          reward: 45,
          data: { expectedOrder: order, inserted: [] },
        };
      }

      case 'guest_ledger': {
        const digits = [randInt(1, 9), randInt(0, 9), randInt(0, 9), randInt(1, 9)];
        const code = digits.join('');
        const clueRooms = shuffle(['room_101', 'room_102', 'dining', 'library', 'security']).slice(0, 3);
        this.spawnProp({
          questId: qid,
          kind: 'clue_note',
          roomId: clueRooms[0],
          pos: randomPosInRoom(clueRooms[0], 0.85),
          label: 'Gästebeschwerde #1',
          noteTitle: 'Koffer-Anhänger',
          noteBody: `Zimmer-Notiz: Die ersten beiden Ziffern des Rezeptions-Safes sind ${digits[0]} und ${digits[1]}.`,
        });
        this.spawnProp({
          questId: qid,
          kind: 'clue_note',
          roomId: clueRooms[1],
          pos: randomPosInRoom(clueRooms[1], 0.85),
          label: 'Gästebeschwerde #2',
          noteTitle: 'Abgerissene Quittung',
          noteBody: `Rezeption-Notiz: Die dritte Ziffer ist ${digits[2]}. Beschwerde wegen seltsamer Geräusche aus Suite 13.`,
        });
        this.spawnProp({
          questId: qid,
          kind: 'clue_note',
          roomId: clueRooms[2],
          pos: randomPosInRoom(clueRooms[2], 0.85),
          label: 'Gästebeschwerde #3',
          noteTitle: 'Nachtportier-Zettel',
          noteBody: `Letzte Ziffer vom Safe in der Lobby: ${digits[3]}. Darin liegt der Schlüssel zu Suite 13!`,
        });
        this.spawnProp({
          questId: qid,
          kind: 'keypad_safe',
          roomId: 'lobby',
          pos: { x: -2.2, y: 0.9, z: 2.8 },
          label: 'Rezeptions-Safe (Code eingeben)',
          code,
        });
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Das Gäste-Register [EG]',
          description: `Lies die 3 Zettel (${clueRooms.map(roomTag).join(', ')}) für den 4-stelligen Code am Rezeptions-Safe [EG].`,
          progress: 0,
          target: 1,
          reward: 50,
          data: { code },
        };
      }

      case 'kitchen_banquet': {
        const ingredients = shuffle([
          { tag: 'ing_salt', name: 'Verfluchtes Steinsalz', room: 'freezer' },
          { tag: 'ing_mushroom', name: 'Leucht-Pilze', room: 'flooded' },
          { tag: 'ing_wine', name: 'Jahrgangs-Essig (1899)', room: 'dining' },
          { tag: 'ing_herb', name: 'Nachtschatten-Kraut', room: 'pharmacy' },
        ]).slice(0, 3);
        this.spawnProp({
          questId: qid,
          kind: 'clue_note',
          roomId: 'kitchen',
          pos: { x: -25.5, y: 0.95, z: -10.5 },
          label: 'Speisekarte des Grauens',
          noteTitle: 'Mitternachts-Menü (Großküche)',
          noteBody: `Der "Geister-Gast" verlangt nach seinem Mitternachts-Menü! Bringt diese 3 Zutaten zum Kochtopf in der Großküche:\n- ${ingredients.map((i) => i.name).join('\n- ')}`,
        });
        ingredients.forEach((ing) => {
          this.spawnProp({
            questId: qid,
            kind: 'quest_item',
            itemTag: ing.tag,
            roomId: ing.room,
            pos: randomPosInRoom(ing.room, 0.4),
            label: ing.name,
          });
        });
        this.spawnProp({
          questId: qid,
          kind: 'cooking_pot',
          roomId: 'kitchen',
          pos: { x: -28.0, y: 0.9, z: -15.5 },
          label: 'Brodelnder Kochtopf (Zutat einwerfen)',
        });
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Mitternachts-Bankett [EG]',
          description: `Lies die Karte in der Großküche [EG], sammle die 3 Zutaten (${ingredients.map((i) => roomTag(i.room)).join(', ')}) und wirf sie in den Kochtopf [EG].`,
          progress: 0,
          target: 3,
          reward: 45,
          data: { needed: ingredients.map((i) => i.tag), added: [] },
        };
      }

      case 'patient_13': {
        const code = `${randInt(1, 9)}${randInt(1, 9)}${randInt(1, 9)}${randInt(1, 9)}`;
        this.spawnProp({
          questId: qid,
          kind: 'clue_note',
          roomId: 'operating',
          pos: { x: 16.0, y: 1.0, z: -12.0 },
          label: 'Röntgenbild-Kasten',
          noteTitle: 'OP-Befund: Patient #13',
          noteBody: `Auf dem Röntgenbild sind die ersten beiden Ziffern eingeritzt: ${code.slice(0, 2)}__`,
        });
        const wardRoom = pick(['ward_a', 'ward_b']);
        this.spawnProp({
          questId: qid,
          kind: 'clue_note',
          roomId: wardRoom,
          pos: randomPosInRoom(wardRoom, 0.85),
          label: 'Krankenakte (Station)',
          noteTitle: 'Schwestern-Notiz',
          noteBody: `Apotheken-Schrank wurde umgestellt! Die letzten beiden Ziffern lauten: __${code.slice(2, 4)}`,
        });
        this.spawnProp({
          questId: qid,
          kind: 'keypad_pharmacy',
          roomId: 'pharmacy',
          pos: { x: 14.8, y: 1.1, z: 10.6 },
          label: 'Apotheken-Tresor (Code eingeben)',
          code,
        });
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Akte Patient 13 [EG]',
          description: `Prüfe das Röntgenbild (OP-Saal [EG]) und die Krankenakte (${roomTag(wardRoom)}) für den Code am Apotheken-Tresor [EG].`,
          progress: 0,
          target: 1,
          reward: 45,
          data: { code },
        };
      }

      case 'library_books': {
        const themes = shuffle([
          { tag: 'book_moon', title: 'Buch: Mondfinsternis', painting: 'Gemälde des Blutmonds', room: 'corridor_og' },
          { tag: 'book_raven', title: 'Buch: Der Rabe', painting: 'Porträt mit schwarzem Raben', room: 'ballroom' },
          { tag: 'book_key', title: 'Buch: Eiserne Schlüssel', painting: 'Stillleben mit rostigem Schlüssel', room: 'room_101' },
          { tag: 'book_clock', title: 'Buch: Stehende Uhren', painting: 'Bild der zerbrochenen Standuhr', room: 'room_102' },
        ]);
        themes.forEach((t, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'clue_note',
            roomId: t.room,
            pos: randomPosInRoom(t.room, 1.3),
            label: t.painting,
            noteTitle: t.painting,
            noteBody: `In den Rahmen ist eine römische Zahl geritzt: "${['I', 'II', 'III', 'IV'][idx]}" -> Thema: ${t.title.replace('Buch: ', '')}`,
          });
          this.spawnProp({
            questId: qid,
            kind: 'puzzle_book',
            bookTag: t.tag,
            orderIdx: idx,
            roomId: 'library',
            pos: { x: -13 + idx * 5.2, y: 4.5 + 1.2, z: -17.1 },
            label: t.title,
          });
        });
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Flüsternde Bücher [OG]',
          description: 'Prüfe die Gemälde-Notizen im OG (Korridor, Ballsaal, Zimmer 101 & 102) für die Reihenfolge I–IV der 4 Bücher in der Bibliothek [OG].',
          progress: 0,
          target: 4,
          reward: 55,
          data: { expected: themes.map((t) => t.tag), currentIdx: 0 },
        };
      }

      case 'ballroom_melody': {
        const notes = ['C', 'D', 'E', 'F', 'G'];
        const seq = Array.from({ length: 5 }, () => pick(notes));
        const gramRoom = pick(['room_102', 'dining', 'library', 'lobby']);
        this.spawnProp({
          questId: qid,
          kind: 'gramophone',
          roomId: gramRoom,
          pos: randomPosInRoom(gramRoom, 0.9),
          label: 'Verstaubtes Grammophon (Melodie abhören)',
          melody: seq,
        });
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Walzer der Toten',
          description: `Lausche der 5-Ton-Melodie am Grammophon (${ROOM_MAP[gramRoom].name}) und gib sie dem Team für den Flügel im Ballsaal durch.`,
          progress: 0,
          target: 5,
          reward: 50,
          data: { expected: seq, currentIdx: 0 },
        };
      }

      case 'boiler_pressure': {
        const targets = [randInt(1, 3), randInt(1, 3), randInt(1, 3)];
        const valveRooms = ['boiler', 'laundry', 'flooded'];
        const labels = ['Ventil A (Heizung)', 'Ventil B (Wäscherei)', 'Ventil C (Keller-Gang)'];
        valveRooms.forEach((rm, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'steam_valve',
            valveIdx: idx,
            roomId: rm,
            pos: randomPosInRoom(rm, 1.0),
            label: `${labels[idx]} [Stufe 1]`,
            level: 1,
          });
        });
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Überdruck im Keller',
          description: 'Lies die Ziel-Stufen an der Kessel-Druckanzeige (Heizungskeller) ab und drehe alle 3 Dampfventile im Keller entsprechend ein.',
          progress: 0,
          target: 3,
          reward: 50,
          data: { targets, current: [1, 1, 1] },
        };
      }

      case 'morgue_id': {
        const targetDrawer = randInt(1, 6);
        const clueRoom = pick(['san_hall', 'operating', 'ward_b']);
        this.spawnProp({
          questId: qid,
          kind: 'clue_note',
          roomId: clueRoom,
          pos: randomPosInRoom(clueRoom, 0.85),
          label: 'Kühlkammer-Protokoll',
          noteTitle: 'Verlegungs-Schein',
          noteBody: `Das gesuchte Beweisstück liegt im Leichenkühlraum (UG) in Schubfach Nr. ${targetDrawer}. Die anderen Fächer NICHT öffnen – Extrem empfindlich!`,
        });
        for (let i = 1; i <= 6; i++) {
          this.spawnProp({
            questId: qid,
            kind: 'morgue_drawer',
            drawerNum: i,
            isCorrect: i === targetDrawer,
            roomId: 'morgue',
            pos: { x: 29.0, y: -4.5 + 0.9, z: -13 + i * 3.0 },
            label: `Kühlfach #${i}`,
          });
        }
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Kühlfach-Verwechslung',
          description: 'Finde den Verlegungs-Schein im Sanatorium und öffne im Leichenkühlraum (UG) das richtige Kühlfach.',
          progress: 0,
          target: 1,
          reward: 45,
          data: { targetDrawer },
        };
      }

      case 'attic_projector': {
        const symbols = ['SONNE', 'MOND', 'AUGEN', 'SCHÄDEL'];
        const code = [pick(symbols), pick(symbols), pick(symbols)];
        const reelRooms = shuffle(EXPLORABLE_ROOMS.filter((r) => r !== 'attic_play')).slice(0, 3);
        reelRooms.forEach((rm, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'quest_item',
            itemTag: `film_reel`,
            roomId: rm,
            pos: randomPosInRoom(rm, 0.35),
            label: `Alte Filmrolle #${idx + 1}`,
          });
        });
        for (let t = 0; t < 3; t++) {
          this.spawnProp({
            questId: qid,
            kind: 'bell_totem',
            totemIdx: t,
            roomId: 'bell_tower',
            pos: { x: 25.0 + t * 2.5, y: 4.5 + 0.9, z: -15.0 },
            label: `Totem ${t + 1}: SONNE`,
            symbol: 'SONNE',
          });
        }
        return {
          id: qid,
          template: tpl,
          type: 'main',
          title: 'Geister-Kino & Glockenturm [OG]',
          description: `Bringe 3 Filmrollen (${reelRooms.map(roomTag).join(', ')}) zum Projektor (Dachboden [OG]) und stelle danach die 3 Totems im Glockenturm [OG] ein.`,
          progress: 0,
          target: 3,
          reward: 60,
          data: { reelsInserted: 0, symbols: code, current: ['SONNE', 'SONNE', 'SONNE'] },
        };
      }
    }
    return null;
  }

  createSideQuest() {
    const pool = [
      'heavy_carry',
      'spook_polaroid',
      'phantom_phone',
      'ectoplasm_cleanup',
      'bulb_swap',
      'squeak_roundup',
      'room_service',
      'bell_sequence',
      'cctv_anomaly',
      'pa_calibration',
      'crate_sweep',
      'rescue_beacon',
    ];
    const tpl = pick(pool);
    const qid = `sq_${this.questIdSeq++}`;

    switch (tpl) {
      case 'heavy_carry': {
        const rm = pick(['ballroom', 'morgue', 'operating', 'dining', 'attic_play']);
        const names = ['Antike Standuhr', 'Goldene Hausherren-Büste', 'Instabiler Chemikalien-Tank', 'Schwerer Kuriositäten-Koffer'];
        const name = pick(names);
        this.spawnProp({
          questId: qid,
          kind: 'heavy_relic',
          roomId: rm,
          pos: randomPosInRoom(rm, 0.45),
          label: `${name} (Schwer — zu zweit schneller!)`,
          carriers: [],
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: `Schwertransport: ${name}`,
          description: `Schleppt das schwere Objekt aus "${ROOM_MAP[rm].name}" zurück zur Lobby-Rezeption. Zu zweit tragt ihr es doppelt so schnell!`,
          progress: 0,
          target: 1,
          reward: 40,
          data: { roomId: rm },
        };
      }

      case 'spook_polaroid': {
        const rm = pick(['morgue', 'suite_13', 'operating', 'freezer', 'bell_tower']);
        this.spawnProp({
          questId: qid,
          kind: 'anomaly_orb',
          roomId: rm,
          pos: randomPosInRoom(rm, 1.3),
          label: 'Schwebende Geister-Erscheinung',
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Beweisfoto für die Versicherung',
          description: `Fotografiere mit der Polaroid-Kamera die Anomalie in "${ROOM_MAP[rm].name}" (Kamera gibt es am Automaten).`,
          progress: 0,
          target: 1,
          reward: 35,
          data: { targetRoom: rm },
        };
      }

      case 'phantom_phone': {
        const rm = pick(['lobby', 'security', 'corridor_og', 'san_hall', 'dining']);
        this.spawnProp({
          questId: qid,
          kind: 'ringing_phone',
          roomId: rm,
          pos: randomPosInRoom(rm, 0.9),
          label: 'Klingelndes Wählscheiben-Telefon',
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Ruf aus dem Jenseits',
          description: `Ein altes Telefon klingelt unaufhörlich in "${ROOM_MAP[rm].name}"! Nimm ab, bevor es den Strom stört.`,
          progress: 0,
          target: 1,
          reward: 25,
          timeLeft: 65,
          data: { roomId: rm },
        };
      }

      case 'ectoplasm_cleanup': {
        const rooms = shuffle(EXPLORABLE_ROOMS).slice(0, 4);
        rooms.forEach((rm, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'ectoplasm',
            roomId: rm,
            pos: randomPosInRoom(rm, 0.05),
            label: `Ektoplasma-Pfütze #${idx + 1} (Wischmopp oder E)`,
          });
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Schleim-Alarm!',
          description: `Wische 4 glühende Ektoplasma-Pfützen im Haus auf (${rooms.map((r) => ROOM_MAP[r].sign).join(', ')}).`,
          progress: 0,
          target: 4,
          reward: 35,
          data: {},
        };
      }

      case 'bulb_swap': {
        const rooms = shuffle(['corridor_og', 'eg_north_hall', 'flooded']).slice(0, 3);
        rooms.forEach((rm, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'broken_lamp',
            roomId: rm,
            pos: randomPosInRoom(rm, 1.3),
            label: `Defekter Lichtschalter #${idx + 1}`,
          });
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Wackelkontakt-Patrouille',
          description: 'Repariere 3 flackernde Lichtschalter in den Korridoren.',
          progress: 0,
          target: 3,
          reward: 30,
          data: {},
        };
      }

      case 'squeak_roundup': {
        const rooms = shuffle(EXPLORABLE_ROOMS).slice(0, 3);
        rooms.forEach((rm, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'squeak_doll',
            roomId: rm,
            pos: randomPosInRoom(rm, 0.3),
            label: `Kichernde Porzellanpuppe #${idx + 1}`,
          });
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Puppen-Einfangaktion',
          description: 'Sammle 3 kichernde Puppen ein – Vorsicht: Sie quietschen beim Tragen und locken Ohren an!',
          progress: 0,
          target: 3,
          reward: 40,
          data: {},
        };
      }

      case 'room_service': {
        this.spawnProp({
          questId: qid,
          kind: 'quest_item',
          itemTag: 'silver_cloche',
          roomId: 'kitchen',
          pos: randomPosInRoom('kitchen', 0.9),
          label: 'Silberne Servierglocke (Zimmer-Service)',
        });
        this.spawnProp({
          questId: qid,
          kind: 'delivery_table',
          roomId: 'room_102',
          pos: randomPosInRoom('room_102', 0.8),
          label: 'Servier-Tisch (Zimmer 102)',
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Eil-Zimmerservice',
          description: 'Bringe die silberne Servierglocke aus der Großküche zum Servier-Tisch in Zimmer 102 (OG).',
          progress: 0,
          target: 1,
          reward: 35,
          data: {},
        };
      }

      case 'bell_sequence': {
        const rooms = shuffle(['kitchen', 'san_hall', 'ballroom']);
        rooms.forEach((rm, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'quest_bell',
            bellOrder: idx,
            roomId: rm,
            pos: randomPosInRoom(rm, 0.9),
            label: `Service-Klingel #${idx + 1}`,
          });
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Klingel-Test',
          description: `Läute die 3 Service-Klingeln in dieser Reihenfolge: 1. ${ROOM_MAP[rooms[0]].sign} -> 2. ${ROOM_MAP[rooms[1]].sign} -> 3. ${ROOM_MAP[rooms[2]].sign}.`,
          progress: 0,
          target: 3,
          reward: 35,
          data: { currentIdx: 0 },
        };
      }

      case 'cctv_anomaly': {
        const camRooms = ['dining', 'san_hall', 'operating', 'boiler', 'morgue', 'ballroom', 'attic_play'];
        const rm = pick(camRooms);
        const pos = randomPosInRoom(rm, 0.2);
        this.cctvAnomaly = { questId: qid, roomId: rm, pos };
        this.spawnProp({
          questId: qid,
          kind: 'cctv_sigil',
          roomId: rm,
          pos,
          label: 'Unsichtbares Kamerasymbol (nur auf CCTV sichtbar!)',
          cctvOnly: true,
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Geister-Signal auf CCTV',
          description: 'Einer muss am Sicherheits-Monitor nach der Störung suchen und einen Kollegen über Funk genau dorthin lotsen!',
          progress: 0,
          target: 1,
          reward: 45,
          data: { roomId: rm },
        };
      }

      case 'pa_calibration': {
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Durchsage gegen den Spuk [EG]',
          description: 'Gehe zur Sicherheitszentrale [EG], öffne den Monitor und mache per Intercom (Taste V) eine Durchsage!',
          progress: 0,
          target: 1,
          reward: 25,
          data: {},
        };
      }

      case 'crate_sweep': {
        const rooms = shuffle(['dining', 'boiler', 'attic_play', 'san_hall', 'morgue']).slice(0, 3);
        rooms.forEach((rm, idx) => {
          this.spawnProp({
            questId: qid,
            kind: 'infected_node',
            roomId: rm,
            pos: randomPosInRoom(rm, 0.45),
            label: `Spuk-Nest #${idx + 1} (E oder drauf schießen!)`,
          });
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: 'Säuberung im Arcade-Stil',
          description: `Zerstöre 3 aktive Spuk-Nester (${rooms.map(roomTag).join(', ')}) – mit Waffe, Axt oder Taste E!`,
          progress: 0,
          target: 3,
          reward: 45,
          data: {},
        };
      }

      case 'rescue_beacon': {
        const rm = pick(['operating', 'ballroom', 'morgue', 'boiler']);
        this.spawnProp({
          questId: qid,
          kind: 'distress_beacon',
          roomId: rm,
          pos: randomPosInRoom(rm, 0.8),
          label: 'Notruf-Sender (E zum Aktivieren — Achtung: Lärm!)',
        });
        return {
          id: qid,
          template: tpl,
          type: 'side',
          title: `Notruf-Signal (${roomTag(rm)})`,
          description: `Aktiviere den Notruf-Sender in ${roomTag(rm)} und halte kurz die Stellung!`,
          progress: 0,
          target: 1,
          reward: 50,
          data: { roomId: rm },
        };
      }
    }
    return null;
  }

  createFinalSyncQuest() {
    const qid = `q_final_${this.questIdSeq++}`;
    this.unlockedFlags.finalSyncActive = true;
    const spots = [
      { roomId: 'power', label: 'Not-Schalter A (Keller - Stromzentrale)', pos: { x: 4.0, y: -4.5 + 1.1, z: -17.0 } },
      { roomId: 'san_hall', label: 'Not-Schalter B (EG - Sanatorium)', pos: { x: 22.0, y: 1.1, z: 2.0 } },
      { roomId: 'bell_tower', label: 'Not-Schalter C (OG - Glockenturm)', pos: { x: 29.0, y: 4.5 + 1.1, z: -4.0 } },
    ];
    spots.forEach((s, idx) => {
      this.spawnProp({
        questId: qid,
        kind: 'final_breaker',
        breakerIdx: idx,
        roomId: s.roomId,
        pos: s.pos,
        label: s.label,
        pulled: false,
      });
    });
    return {
      id: qid,
      template: 'final_sync',
      type: 'main',
      title: 'FINALE: Not-Entriegelung',
      description: 'Legt alle 3 Not-Schalter (Keller, Sanatorium, Glockenturm) um und flüchtet durch den Haupteingang der Lobby!',
      progress: 0,
      target: 3,
      reward: 100,
      data: { pulledCount: 0 },
    };
  }
}
