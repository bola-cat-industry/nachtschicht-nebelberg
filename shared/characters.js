// Playable characters. Each has a passive strength, an active skill on X with a
// cooldown, and some starting gear. Every character can be picked once per room.
// Effects live in server/skills.js; this file is shared so the lobby can show it.

export const CHARACTERS = [
  {
    id: 'sicherheit',
    name: 'Sicherheit',
    accent: '#4f7ee8',
    tagline: 'Hält die Monster auf Abstand.',
    passive: 'Startet mit Pistole und doppelter Reservemunition.',
    skill: { name: 'Blendlicht', text: 'Betäubt Monster vor dir für 3 Sekunden.', cooldown: 35 },
    startItems: ['pistol'],
  },
  {
    id: 'sanitaeter',
    name: 'Sanitäter',
    accent: '#5da657',
    tagline: 'Hält das Team am Leben.',
    passive: 'Startet mit Defibrillator. Wiederbelebte stehen mit voller Gesundheit auf.',
    skill: { name: 'Erste Hilfe', text: '+30 HP für dich und alle in 6 m.', cooldown: 45 },
    startItems: ['defib'],
  },
  {
    id: 'haustechnik',
    name: 'Haustechnik',
    accent: '#e8742c',
    tagline: 'Kennt jede Tür und jede Schraube.',
    passive: 'Bricht Barrikaden doppelt so schnell auf.',
    skill: { name: 'Tür verriegeln', text: 'Die nächste Tür ist 15 Sekunden lang dicht, auch für Monster.', cooldown: 40 },
    startItems: [],
  },
  {
    id: 'nachtportier',
    name: 'Nachtportier',
    accent: '#e5a93c',
    tagline: 'Arbeitet hier seit 1984.',
    passive: 'Sieht Bärenfallen und Falltüren rot leuchten.',
    skill: { name: 'Generalschlüssel', text: 'Öffnet eine verbarrikadierte oder verriegelte Tür. Einmal pro Kapitel.', cooldown: 0, perChapter: true },
    startItems: [],
  },
  {
    id: 'reinigung',
    name: 'Reinigung',
    accent: '#3cb5a0',
    tagline: 'Leise wie ein nasser Wischmopp.',
    passive: 'Rennen ist für Monster kaum zu hören. Rutscht nie auf Öl aus.',
    skill: { name: 'Seifenspur', text: 'Hinterlässt drei Seifenpfützen, auf denen Monster ausrutschen.', cooldown: 30 },
    startItems: [],
  },
  {
    id: 'archiv',
    name: 'Archiv',
    accent: '#a45de2',
    tagline: 'Hat jedes Buch im Haus gelesen.',
    passive: 'Sieht bei Zauberbuch-Seiten, ob sie helfen, albern sind oder schaden.',
    skill: { name: 'Entlarven', text: 'Enttarnt alle Klone und falschen Kollegen in 20 m.', cooldown: 60 },
    startItems: ['spellbook_chaos'],
  },
  {
    id: 'kuechenhilfe',
    name: 'Küchenhilfe',
    accent: '#d94848',
    tagline: 'Hat immer etwas zu essen dabei.',
    passive: 'Der Hund mag dich: Er wird nur halb so schnell hungrig. Startet mit Leckerli.',
    skill: { name: 'Brotzeit', text: 'Volle Ausdauer und +15 Nerven für alle in 8 m.', cooldown: 40 },
    startItems: ['treat'],
  },
  {
    id: 'rezeption',
    name: 'Rezeption',
    accent: '#e06aa8',
    tagline: 'Weiß immer, wer wo ist.',
    passive: 'Sieht auf dem Lageplan (K) auch die Monster.',
    skill: { name: 'Durchsage', text: 'Lockt alle Monster der Etage in einen weit entfernten Raum.', cooldown: 50 },
    startItems: ['walkie'],
  },
];

export const CHARACTER_MAP = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

// Chosen at the end of every chapter: one of two random upgrades.
export const PERKS = [
  { id: 'cooldown', name: 'Routine', text: 'Fähigkeit lädt 25 % schneller.' },
  { id: 'stamina', name: 'Kondition', text: 'Ausdauer lädt 40 % schneller.' },
  { id: 'sneaky', name: 'Unauffällig', text: 'Monster bemerken dich erst 20 % später.' },
  { id: 'regen', name: 'Zähigkeit', text: 'Alle 20 Sekunden +5 HP.' },
  { id: 'tough', name: 'Dickes Fell', text: 'Monster machen 15 % weniger Schaden.' },
  { id: 'rich', name: 'Trinkgeldkönig', text: 'Sofort +80 Trinkgeld.' },
];
export const PERK_MAP = Object.fromEntries(PERKS.map((p) => [p.id, p]));

export const DIFFICULTIES = {
  easy: { id: 'easy', label: 'Leicht', enemyHp: 0.8, enemyDmg: 0.7 },
  normal: { id: 'normal', label: 'Normal', enemyHp: 1, enemyDmg: 1 },
  nightmare: { id: 'nightmare', label: 'Albtraum', enemyHp: 1.3, enemyDmg: 1.35 },
};

export const MODIFIERS = {
  bloodMoon: { id: 'bloodMoon', label: 'Blutmond erzwingen', text: 'Jede Runde Blutmond: Zauber gehen öfter schief.' },
  noSafeLobby: { id: 'noSafeLobby', label: 'Keine sichere Lobby', text: 'Monster greifen auch in der Lobby an.' },
  oneLife: { id: 'oneLife', label: 'Nur ein Leben', text: 'Wer stirbt, bleibt Geist. Kein Wiederbeleben.' },
};
