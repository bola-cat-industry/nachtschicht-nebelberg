export const MAX_PLAYERS = 10;
// From this many players on, the house gets extra monsters and tasks.
export const BIG_GROUP = 7;
// Inventory places per player (keys 1 to 6 and the mouse wheel).
export const INVENTORY_SLOTS = 6;
export const TICK_RATE = 20;
export const TICK_DT = 1 / TICK_RATE;

export const FLOOR_HEIGHT = 4.5;
export const WALL_HEIGHT = 4.0;
export const PLAYER_RADIUS = 0.36;
export const PLAYER_EYE_HEIGHT = 1.62;
export const PLAYER_CROUCH_HEIGHT = 1.02;

export const MOVE_SPEED = 4.6;
export const SPRINT_SPEED = 7.4;
export const CROUCH_SPEED = 2.6;
export const GHOST_SPEED = 6.2;
export const HEAVY_SOLO_SPEED = 2.1;
export const HEAVY_DUO_SPEED = 5.4;

export const CHAPTER_TITLES = [
  'KAPITEL 1: NACHTSCHICHT BEGINNT',
  'KAPITEL 2: FLÜSTERNDER TRAKT',
  'KAPITEL 3: TIEFENRAUSCH',
  'KAPITEL 4: DIE MASKE FÄLLT',
  'KAPITEL 5: LETZTER AUSGANG',
];

export const ENTITY_META = {
  horcher: { code: 'TYPE-01', title: 'DER HORCHER', hp: 140, boss: false, weakpoint: 'OHREN / KOPF' },
  portier: { code: 'TYPE-02', title: 'DER SCHATTEN-PORTIER', hp: 160, boss: false, weakpoint: 'MASKE / KOPF' },
  puppe: { code: 'TYPE-05', title: 'DIE KICHER-PUPPE', hp: 70, boss: false, weakpoint: 'PORZELLANKOPF' },
  schlaechter: { code: 'TYPE-08', title: 'DER SCHLÄCHTER', hp: 260, boss: true, weakpoint: 'GLÜHENDER BRUST-KERN / KOPF' },
  doppelgaenger: { code: 'TYPE-13', title: 'DER VERSCHLINGER', hp: 185, boss: false, weakpoint: 'KOPF (VORSICHT: VERKLEIDUNG!)' },
  kreischer: { code: 'TYPE-19', title: 'DER KREISCHER', hp: 65, boss: false, weakpoint: 'KOPF' },
  direktor: { code: 'TYPE-00', title: 'DER DIREKTOR', hp: 420, boss: true, weakpoint: 'ROTES MONOKEL / KOPF' },
  daemon: { code: 'TYPE-66', title: 'BESCHWORENER HÖLLEN-DÄMON', hp: 220, boss: true, weakpoint: 'HÖRNER / GLÜHENDES HERZ' },
  klon: { code: 'TYPE-??', title: 'DER KLON', hp: 80, boss: false, weakpoint: 'ER IST NICHT DEIN FREUND' },
  jester: { code: 'TYPE-77', title: 'DER SPRINGTEUFEL', hp: 340, boss: true, weakpoint: 'NUR WENN ER DRAUSSEN IST: KOPF' },
};

// Since 1.6.0 monsters are tougher across the board.
export const ENEMY_HP_MUL = 1.25;
export const ENEMY_DMG_MUL = 1.2;
export const ENEMY_SPEED_MUL = 1.08;

// Thrown weapons. range in m, cooldown in s, speed in m/s.
export const ENEMY_WEAPONS = {
  portier: { kind: 'suitcase', label: 'einem Koffer', dmg: 16, range: 14, cooldown: [6, 9], speed: 12 },
  puppe: { kind: 'scissors', label: 'einer Schere', dmg: 11, range: 11, cooldown: [7, 11], speed: 17 },
  schlaechter: { kind: 'cleaver', label: 'einem Hackbeil', dmg: 26, range: 13, cooldown: [6, 9], speed: 15 },
  direktor: { kind: 'bottle', label: 'einer Sektflasche', dmg: 20, range: 16, cooldown: [4, 6], speed: 14 },
  daemon: { kind: 'fireball', label: 'einem Feuerball', dmg: 22, range: 15, cooldown: [4, 6.5], speed: 11 },
};

// Springteufel: the music box tune speeds up from MIN to MAX tempo, then it pops out.
export const JESTER_MIN_TEMPO = 0.55;
export const JESTER_MAX_TEMPO = 2.4;

export const BMOVIE_LINES = {
  director: [
    'Der Lebenszyklus dieses Hotels ist… UNAUFHALTSAM!',
    'Leide… wie der Nachtportier von 1984!',
    'Niemand checkt aus Haus Nebelberg lebendig aus!',
    'Das Nebelberg-Gebäude?! Was macht das denn hier?!',
    'Meine Schöpfung wird eure Nachtschicht… BEENDEN!',
  ],
  plea: [
    'HILFE! NICHT SCHIESSEN! ICH BIN GAST AUS ZIMMER 104!',
    'Meine Freunde gingen in den Keller – ich sagte ihnen noch, geht da nicht rein!!',
    'Ich sehe morgens immer so aus, NICHT SCHIESSEN!',
    'Bitte! Ich habe Halbpension gebucht, keine Monster!',
  ],
  shot: [
    'WARUM?! ICH HATTE NOCH HALBPENSION!',
    'FÜNF STERNE ABZUG! ICH MELDE DAS DER REZEPTION!',
    'AUTSCH! SEID IHR VOM SICHERHEITSDIENST ODER WAS?!',
  ],
  saved: [
    'DANKE! FÜNF STERNE AUF TRIPADVISOR!',
    'IHR SEID BESSER ALS DER ZIMMERSERVICE!',
    'ENDLICH PROFIS! ICH GEHE SCHON MAL ZUR LOBBY!',
  ],
};

export const GUEST_NAMES = [
  'Herr Müller (Zi. 104)',
  'Frau Schulze (Zi. 202)',
  'Opa Heinrich (Bademantel)',
  'Influencer Kevin (Verirrt)',
  'Tante Gertrude (Koffer)',
];

export const MATCH_PRESETS = {
  short: {
    id: 'short',
    label: 'Kurz (~20 Min)',
    acts: 3,
    mainPerAct: 2,
    sidePerAct: 2,
    description: 'Kompakte 3-Kapitel-Schicht für schnelle Runden.',
  },
  standard: {
    id: 'standard',
    label: 'Standard (~60 Min)',
    acts: 5,
    mainPerAct: 2,
    sidePerAct: 3,
    description: 'Volle 5-Kapitel-Nachtschicht von 00:00 bis 05:00 Uhr.',
  },
  marathon: {
    id: 'marathon',
    label: 'Marathon (~90 Min)',
    acts: 5,
    mainPerAct: 3,
    sidePerAct: 4,
    description: 'Maximale Anzahl an Protokollen, Pannen und Paranoia.',
  },
};

export const PLAYER_COLORS = [
  { id: 'amber', name: 'Warnwesten-Gelb', hex: '#e5a93c' },
  { id: 'crimson', name: 'Nachtschicht-Rot', hex: '#d94848' },
  { id: 'teal', name: 'Sanatorium-Türkis', hex: '#3cb5a0' },
  { id: 'cobalt', name: 'Sicherheits-Blau', hex: '#4f7ee8' },
  { id: 'plum', name: 'Samt-Violett', hex: '#a45de2' },
  { id: 'moss', name: 'Hausmeister-Grün', hex: '#5da657' },
  { id: 'pumpkin', name: 'Kürbis-Orange', hex: '#e8742c' },
  { id: 'rose', name: 'Rezeptions-Rosa', hex: '#e06aa8' },
  { id: 'bone', name: 'Laken-Weiß', hex: '#d9d4c7' },
  { id: 'coffee', name: 'Kaffee-Braun', hex: '#8a5a3c' },
];

export const PLAYER_HATS = [
  { id: 'none', name: 'Ohne Hut' },
  { id: 'cap', name: 'Nachtwächter-Kappe' },
  { id: 'tinfoil', name: 'Aluhut (Schützt vor Gedanken?)' },
  { id: 'cone', name: 'Pylon-Helm' },
  { id: 'nurse', name: 'Schwestern-Haube' },
  { id: 'bellhop', name: 'Pagen-Mütze' },
];

export const PLAYER_ROLES = [
  'Nachtportier',
  'Haustechnik',
  'Reinigung',
  'Sicherheit',
  'Sanitäter',
  'Küchenhilfe',
  'Liftboy',
  'Rezeption',
  'Gärtnerei',
  'Archiv',
];

export const ITEMS = {
  flashlight: {
    id: 'flashlight',
    name: 'Taschenlampe',
    price: 0,
    battery: true,
    description: 'Standard-Lampe. Flackert, wenn der Akku schwach wird.',
  },
  turbo_lamp: {
    id: 'turbo_lamp',
    name: 'Turbo-Scheinwerfer',
    price: 35,
    battery: true,
    description: 'Heller, weiter Lichtkegel mit längerer Laufzeit.',
  },
  walkie: {
    id: 'walkie',
    name: 'Walkie-Talkie',
    price: 20,
    battery: true,
    description: 'Taste V halten zum Funken quer durchs Haus.',
  },
  polaroid: {
    id: 'polaroid',
    name: 'Polaroid-Kamera',
    price: 25,
    battery: false,
    description: 'Linksklick macht echte Beweisfotos für die Lobby-Wand.',
  },
  emf: {
    id: 'emf',
    name: 'EMF-Detektor',
    price: 30,
    battery: true,
    description: 'Piept bei Anomalien und macht Geisterstimmen hörbar.',
  },
  mop: {
    id: 'mop',
    name: 'Wischmopp',
    price: 0,
    battery: false,
    description: 'Zum Aufwischen – und zur Notwehr gegen Kleinkram.',
  },
  defib: {
    id: 'defib',
    name: 'Defibrillator',
    price: 45,
    battery: false,
    description: 'Belebt gefallene Kollegen direkt vor Ort wieder.',
  },
  salt: {
    id: 'salt',
    name: 'Schutz-Salz',
    price: 20,
    battery: false,
    description: 'Streut eine Barriere am Boden (3 Ladungen).',
  },
  horn: {
    id: 'horn',
    name: 'Clown-Tröte',
    price: 15,
    battery: false,
    description: 'Extrem laut. Katastrophale Entscheidung in jeder Situation.',
  },
  tea: {
    id: 'tea',
    name: 'Beruhigungstee',
    price: 15,
    battery: false,
    description: 'Stellt Nerven und Gesundheit ein Stück wieder her.',
  },
  battery: {
    id: 'battery',
    name: 'Akku-Pack',
    price: 15,
    battery: false,
    description: 'Lädt alle mitgeführten Geräte sofort wieder auf.',
  },

  // Waffen (im Haus findbar / teilweise kaufbar)
  pistol: {
    id: 'pistol',
    name: 'Sicherheits-Pistole',
    price: 45,
    isWeapon: true,
    magSize: 12,
    reserveMax: 36,
    damage: 28,
    headshotMult: 2.2,
    fireRate: 0.28,
    range: 28,
    noise: 22,
    pellets: 1,
    friendlyDmg: 0,
    description: 'Zuverlässige 9mm-Dienstwaffe. Taste R zum Nachladen.',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Schrotflinte',
    price: 85,
    isWeapon: true,
    magSize: 5,
    reserveMax: 15,
    damage: 68,
    headshotMult: 1.7,
    fireRate: 0.85,
    range: 14,
    noise: 32,
    pellets: 6,
    knockback: true,
    friendlyDmg: 10,
    description: 'Enorme Stoppkraft auf kurze Distanz! Vorsicht: Streuung!',
  },
  flare_gun: {
    id: 'flare_gun',
    name: 'Leuchtpistole',
    price: 45,
    isWeapon: true,
    magSize: 1,
    reserveMax: 5,
    damage: 45,
    headshotMult: 1.5,
    fireRate: 1.1,
    range: 26,
    noise: 24,
    pellets: 1,
    spawnsFlare: true,
    friendlyDmg: 6,
    description: 'Schießt eine brennende Signal-Fackel, die Schatten blendet.',
  },
  taser: {
    id: 'taser',
    name: 'Schock-Stab',
    price: 40,
    isWeapon: true,
    magSize: 3,
    reserveMax: 99,
    damage: 18,
    headshotMult: 1.3,
    fireRate: 0.9,
    range: 3.8,
    noise: 10,
    pellets: 1,
    stunSec: 4.5,
    friendlyDmg: 8,
    description: 'Betäubt Bedrohungen kurzzeitig mit Elektroschock.',
  },
  axe: {
    id: 'axe',
    name: 'Feueraxt',
    price: 35,
    isWeapon: true,
    isMelee: true,
    magSize: 0,
    reserveMax: 0,
    damage: 42,
    headshotMult: 1.5,
    fireRate: 0.65,
    range: 2.8,
    noise: 12,
    pellets: 1,
    smashCrate: true,
    friendlyDmg: 6,
    description: 'Stark im Nahkampf und schlägt Kisten sofort auf.',
  },

  // Nachschub
  ammo_pack: {
    id: 'ammo_pack',
    name: 'Munitions-Kiste',
    price: 25,
    battery: false,
    description: 'Füllt die Reserve-Munition aller getragenen Waffen auf.',
  },
  medkit: {
    id: 'medkit',
    name: 'Erste-Hilfe-Koffer',
    price: 30,
    battery: false,
    description: 'Heilt +65 HP & Nerven (oder einen nahen Kollegen).',
  },

  // Verfluchte / Gruppen-gefährdende Chaos-Gegenstände
  cursed_box: {
    id: 'cursed_box',
    name: 'Verfluchte Spieluhr',
    price: 0,
    cursed: true,
    description: 'Bringt beim Aufheben Münzen – aber weckt Böses im Haus!',
  },
  gas_can: {
    id: 'gas_can',
    name: 'Instabiler Gas-Kanister',
    price: 0,
    cursed: true,
    description: 'Linksklick zündet eine gewaltige Explosion (trifft ALLE in 4,5m)!',
  },
  blood_chalice: {
    id: 'blood_chalice',
    name: 'Blut-Kelch',
    price: 0,
    cursed: true,
    description: 'Linksklick: +50 Trinkgeld für DICH – aber -22 Nerven & Türsperre für ALLE!',
  },
  alarm_horn: {
    id: 'alarm_horn',
    name: 'Fehlalarm-Sirene',
    price: 0,
    cursed: true,
    description: 'Löst einen lauten Haus-Alarm aus und lockt alles herbei!',
  },
  oil_slick: {
    id: 'oil_slick',
    name: 'Rutschiges Öl',
    price: 0,
    cursed: true,
    description: 'Verteilt eine rutschige Lache – bringt Monster UND Kollegen zu Fall!',
  },

  // Zauberbücher, Kampagnen-Werkzeuge & Monster-Beute
  spellbook_chaos: {
    id: 'spellbook_chaos',
    name: 'Zauberbuch des Chaos',
    price: 40,
    isSpellbook: true,
    description: '3 Seiten mit rätselhaften Namen. Was sie bewirken, verrät erst das Vorlesen.',
  },
  spellbook_cursed: {
    id: 'spellbook_cursed',
    name: 'Verbotenes Grimoire',
    price: 0,
    isSpellbook: true,
    cursed: true,
    description: '3 verbotene Seiten aus der Krypta. Meistens bereut man es.',
  },
  lighter_fuel: {
    id: 'lighter_fuel',
    name: 'Weih-Benzin & Zünder',
    price: 0,
    description: 'Entzündet verfluchte Überreste im Ofen des Gärtnerhauses.',
  },
  crypt_key: {
    id: 'crypt_key',
    name: 'Rostiger Krypta-Schlüssel',
    price: 0,
    description: 'Öffnet den verschlossenen Zugang zum unterirdischen Geheimgang.',
  },
  soul_pouch: {
    id: 'soul_pouch',
    name: 'Seelen-Beutel',
    price: 0,
    description: 'Positive Monster-Beute: Linksklick gibt +55 Trinkgeld & +20 Nerven!',
  },
  cursed_trophy: {
    id: 'cursed_trophy',
    name: 'Verfluchte Monster-Trophäe',
    price: 0,
    cursed: true,
    description: 'Linksklick bringt +80 Trinkgeld… aber löst garantiert einen Fluch aus!',
  },
  ugly_baby: {
    id: 'ugly_baby',
    name: 'Monster-Baby',
    price: 0,
    undroppable: true,
    description: 'Hängt dir für immer in der Babytrage vor der Brust und belegt einen Platz. Sonst macht es nichts. Es glotzt nur.',
  },
  teleporter: {
    id: 'teleporter',
    name: 'Teleporter',
    price: 60,
    charges: 3,
    description: '3 Ladungen. Linksklick: jemanden zu dir holen oder dich selbst irgendwohin im Haus schleudern.',
  },
  treat: {
    id: 'treat',
    name: 'Hundeleckerli',
    price: 12,
    charges: 5,
    description: '5 Stück. Mit E am Hund verfüttern. Wer füttert, dem läuft der Hund hinterher.',
  },
};

export const VENDING_STOCK = [
  'walkie',
  'polaroid',
  'emf',
  'turbo_lamp',
  'spellbook_chaos',
  'ammo_pack',
  'medkit',
  'pistol',
  'salt',
  'defib',
  'tea',
  'battery',
  'horn',
  'teleporter',
  'treat',
];

export const ACT_CLOCK_LABELS = [
  '00:00 Uhr',
  '01:00 Uhr',
  '02:00 Uhr',
  '03:00 Uhr',
  '04:00 Uhr',
  '05:00 Uhr',
];
