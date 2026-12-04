import { FLOOR_HEIGHT, WALL_HEIGHT, PLAYER_RADIUS } from './constants.js';

/**
 * 3-Etagen-Architektur von "Haus Nebelberg" (Hotel & Sanatorium)
 * Etage 0 = Keller (y = -4.5)
 * Etage 1 = Erdgeschoss (y = 0)
 * Etage 2 = Obergeschoss & Dachboden (y = 4.5)
 */

export const ROOMS = [
  // ======================== ETAGE 1: ERDGESCHOSS (y = 0) ========================
  {
    id: 'lobby',
    name: 'Große Lobby & Rezeption',
    sign: 'REZEPTION',
    floor: 1,
    x1: -8, z1: -6, x2: 8, z2: 12,
    theme: 'hotel',
    surface: 'carpet',
    reverb: 0.45,
    lightColor: 0xffd29a,
    lightIntensity: 1.35,
  },
  {
    id: 'security',
    name: 'Sicherheitszentrale',
    sign: 'SICHERHEIT',
    floor: 1,
    x1: -16, z1: 4, x2: -8, z2: 12,
    theme: 'utility',
    surface: 'tile',
    reverb: 0.2,
    lightColor: 0x99e0b5,
    lightIntensity: 1.0,
  },
  {
    id: 'stair_west_eg',
    name: 'West-Treppenhaus (EG)',
    sign: 'TREPPE WEST',
    floor: 1,
    x1: -16, z1: -6, x2: -8, z2: 4,
    theme: 'hotel',
    surface: 'wood',
    reverb: 0.55,
    lightColor: 0xffc688,
    lightIntensity: 0.95,
  },
  {
    id: 'stair_east_eg',
    name: 'Ost-Treppenhaus (EG)',
    sign: 'TREPPE OST',
    floor: 1,
    x1: 8, z1: -6, x2: 16, z2: 4,
    theme: 'sanatorium',
    surface: 'tile',
    reverb: 0.58,
    lightColor: 0xbfe3ff,
    lightIntensity: 0.95,
  },
  {
    id: 'dining',
    name: 'Speisesaal',
    sign: 'SPEISESAAL',
    floor: 1,
    x1: -30, z1: -6, x2: -16, z2: 12,
    theme: 'hotel',
    surface: 'wood',
    reverb: 0.5,
    lightColor: 0xffbe7b,
    lightIntensity: 1.1,
  },
  {
    id: 'kitchen',
    name: 'Großküche',
    sign: 'KÜCHE',
    floor: 1,
    x1: -30, z1: -18, x2: -16, z2: -6,
    theme: 'kitchen',
    surface: 'tile',
    reverb: 0.42,
    lightColor: 0xdff5ff,
    lightIntensity: 1.15,
  },
  {
    id: 'freezer',
    name: 'Kühlhaus',
    sign: 'KÜHLHAUS',
    floor: 1,
    x1: -16, z1: -18, x2: -8, z2: -6,
    theme: 'freezer',
    surface: 'metal',
    reverb: 0.65,
    lightColor: 0x8be2ff,
    lightIntensity: 0.9,
  },
  {
    id: 'eg_north_hall',
    name: 'Nord-Galerie',
    sign: 'GALERIE',
    floor: 1,
    x1: -8, z1: -18, x2: 8, z2: -6,
    theme: 'hotel',
    surface: 'carpet',
    reverb: 0.48,
    lightColor: 0xffc78a,
    lightIntensity: 0.95,
  },
  {
    id: 'operating',
    name: 'OP-Saal',
    sign: 'OP-SAAL',
    floor: 1,
    x1: 8, z1: -18, x2: 24, z2: -6,
    theme: 'sanatorium',
    surface: 'tile',
    reverb: 0.62,
    lightColor: 0xc9f4ff,
    lightIntensity: 1.2,
  },
  {
    id: 'pharmacy',
    name: 'Apotheke',
    sign: 'APOTHEKE',
    floor: 1,
    x1: 8, z1: 4, x2: 16, z2: 12,
    theme: 'sanatorium',
    surface: 'tile',
    reverb: 0.3,
    lightColor: 0xd2ffe8,
    lightIntensity: 1.0,
  },
  {
    id: 'san_hall',
    name: 'Sanatoriums-Trakt',
    sign: 'SANATORIUM',
    floor: 1,
    x1: 16, z1: -6, x2: 24, z2: 12,
    theme: 'sanatorium',
    surface: 'tile',
    reverb: 0.52,
    lightColor: 0xbde8ff,
    lightIntensity: 1.05,
  },
  {
    id: 'ward_a',
    name: 'Krankenzimmer 1',
    sign: 'STATION A',
    floor: 1,
    x1: 24, z1: 3, x2: 32, z2: 12,
    theme: 'sanatorium',
    surface: 'tile',
    reverb: 0.35,
    lightColor: 0xb7d9f0,
    lightIntensity: 0.85,
  },
  {
    id: 'ward_b',
    name: 'Krankenzimmer 2',
    sign: 'STATION B',
    floor: 1,
    x1: 24, z1: -6, x2: 32, z2: 3,
    theme: 'sanatorium',
    surface: 'tile',
    reverb: 0.35,
    lightColor: 0xb7d9f0,
    lightIntensity: 0.85,
  },

  // ======================== ETAGE 0: KELLER (y = -4.5) ========================
  {
    id: 'stair_west_ug',
    name: 'West-Treppenhaus (Keller)',
    sign: 'KELLER WEST',
    floor: 0,
    x1: -16, z1: -6, x2: -8, z2: 4,
    theme: 'basement',
    surface: 'metal',
    reverb: 0.7,
    lightColor: 0xe6a36c,
    lightIntensity: 0.85,
  },
  {
    id: 'stair_east_ug',
    name: 'Ost-Treppenhaus (Keller)',
    sign: 'KELLER OST',
    floor: 0,
    x1: 8, z1: -6, x2: 16, z2: 4,
    theme: 'basement',
    surface: 'metal',
    reverb: 0.72,
    lightColor: 0x9ac5e0,
    lightIntensity: 0.85,
  },
  {
    id: 'flooded',
    name: 'Überfluteter Keller-Gang',
    sign: 'UNTERGESCHOSS',
    floor: 0,
    x1: -8, z1: -6, x2: 8, z2: 8,
    theme: 'basement',
    surface: 'water',
    reverb: 0.82,
    lightColor: 0x7cb8d1,
    lightIntensity: 0.85,
  },
  {
    id: 'boiler',
    name: 'Heizungskeller',
    sign: 'HEIZUNG',
    floor: 0,
    x1: -30, z1: -6, x2: -16, z2: 10,
    theme: 'basement',
    surface: 'metal',
    reverb: 0.75,
    lightColor: 0xff8c4a,
    lightIntensity: 1.05,
  },
  {
    id: 'laundry',
    name: 'Alte Wäscherei',
    sign: 'WÄSCHEREI',
    floor: 0,
    x1: -30, z1: -18, x2: -12, z2: -6,
    theme: 'basement',
    surface: 'tile',
    reverb: 0.65,
    lightColor: 0xb7d4c8,
    lightIntensity: 0.9,
  },
  {
    id: 'power',
    name: 'Stromzentrale',
    sign: 'STROMZENTRALE',
    floor: 0,
    x1: -12, z1: -18, x2: 16, z2: -6,
    theme: 'utility',
    surface: 'metal',
    reverb: 0.68,
    lightColor: 0xffe280,
    lightIntensity: 1.0,
  },
  {
    id: 'morgue',
    name: 'Leichenkühlraum',
    sign: 'KÜHLKAMMER',
    floor: 0,
    x1: 16, z1: -18, x2: 30, z2: 8,
    theme: 'freezer',
    surface: 'tile',
    reverb: 0.85,
    lightColor: 0x90d9ff,
    lightIntensity: 0.95,
  },
  {
    id: 'secret_passage',
    name: 'Verborgener Geheimgang',
    sign: 'GEHEIMGANG',
    floor: 0,
    x1: -20, z1: -26, x2: -4, z2: -18,
    theme: 'basement',
    surface: 'metal',
    reverb: 0.85,
    lightColor: 0xcc6644,
    lightIntensity: 0.8,
  },
  {
    id: 'secret_crypt',
    name: 'Verbotene Krypta & Krematorium',
    sign: 'KRYPTA',
    floor: 0,
    x1: -4, z1: -26, x2: 22, z2: -18,
    theme: 'basement',
    surface: 'tile',
    reverb: 0.92,
    lightColor: 0xff6633,
    lightIntensity: 0.95,
  },

  // ======================== ETAGE 2: OBERGESCHOSS & DACHBODEN (y = 4.5) ========================
  {
    id: 'stair_west_og',
    name: 'West-Treppenhaus (OG)',
    sign: 'OBERGESCHOSS',
    floor: 2,
    x1: -16, z1: -6, x2: -8, z2: 4,
    theme: 'hotel',
    surface: 'wood',
    reverb: 0.52,
    lightColor: 0xffc688,
    lightIntensity: 0.95,
  },
  {
    id: 'stair_east_og',
    name: 'Ost-Treppenhaus (OG)',
    sign: 'DACHGESCHOSS',
    floor: 2,
    x1: 8, z1: -6, x2: 16, z2: 4,
    theme: 'attic',
    surface: 'wood',
    reverb: 0.56,
    lightColor: 0xe3b888,
    lightIntensity: 0.9,
  },
  {
    id: 'corridor_og',
    name: 'Hotel-Korridor OG',
    sign: 'ZIMMER 101-13',
    floor: 2,
    x1: -8, z1: -6, x2: 8, z2: 6,
    theme: 'hotel',
    surface: 'carpet',
    reverb: 0.5,
    lightColor: 0xffbe7d,
    lightIntensity: 0.95,
  },
  {
    id: 'room_101',
    name: 'Zimmer 101',
    sign: 'ZIMMER 101',
    floor: 2,
    x1: -8, z1: 6, x2: 0, z2: 14,
    theme: 'hotel',
    surface: 'carpet',
    reverb: 0.3,
    lightColor: 0xffcc96,
    lightIntensity: 0.85,
  },
  {
    id: 'room_102',
    name: 'Zimmer 102',
    sign: 'ZIMMER 102',
    floor: 2,
    x1: 0, z1: 6, x2: 8, z2: 14,
    theme: 'hotel',
    surface: 'carpet',
    reverb: 0.3,
    lightColor: 0xffcc96,
    lightIntensity: 0.85,
  },
  {
    id: 'suite_13',
    name: 'Suite 13',
    sign: 'SUITE 13',
    floor: 2,
    x1: -16, z1: 4, x2: -8, z2: 14,
    theme: 'hotel',
    surface: 'carpet',
    reverb: 0.45,
    lightColor: 0xff7b6b,
    lightIntensity: 0.8,
  },
  {
    id: 'ballroom',
    name: 'Großer Ballsaal',
    sign: 'BALLSAAL',
    floor: 2,
    x1: -30, z1: -14, x2: -16, z2: 10,
    theme: 'hotel',
    surface: 'wood',
    reverb: 0.72,
    lightColor: 0xffcf94,
    lightIntensity: 1.15,
  },
  {
    id: 'secret_study',
    name: 'Geheimes Arbeitszimmer',
    sign: 'PRIVAT',
    floor: 2,
    x1: -28, z1: -22, x2: -16, z2: -14,
    theme: 'attic',
    surface: 'wood',
    reverb: 0.32,
    lightColor: 0xffae63,
    lightIntensity: 0.9,
  },
  {
    id: 'library',
    name: 'Bibliothek',
    sign: 'BIBLIOTHEK',
    floor: 2,
    x1: -16, z1: -18, x2: 8, z2: -6,
    theme: 'hotel',
    surface: 'wood',
    reverb: 0.46,
    lightColor: 0xffc780,
    lightIntensity: 1.0,
  },
  {
    id: 'attic_play',
    name: 'Dachboden-Spielzimmer',
    sign: 'DACHBODEN',
    floor: 2,
    x1: 8, z1: -18, x2: 22, z2: -6,
    theme: 'attic',
    surface: 'wood',
    reverb: 0.55,
    lightColor: 0xe6be8a,
    lightIntensity: 0.9,
  },
  {
    id: 'bell_tower',
    name: 'Glockenturm-Kammer',
    sign: 'GLOCKENTURM',
    floor: 2,
    x1: 22, z1: -18, x2: 32, z2: 4,
    theme: 'attic',
    surface: 'wood',
    reverb: 0.8,
    lightColor: 0x9ec0ff,
    lightIntensity: 0.95,
  },
  {
    id: 'og_east_gallery',
    name: 'Turm-Galerie',
    sign: 'TURMGANG',
    floor: 2,
    x1: 16, z1: -6, x2: 22, z2: 4,
    theme: 'attic',
    surface: 'wood',
    reverb: 0.5,
    lightColor: 0xd9b893,
    lightIntensity: 0.85,
  },

  // ======================== EG WESTFLÜGEL: GARTEN (seit 1.6.0) ========================
  {
    id: 'wintergarden',
    name: 'Wintergarten',
    sign: 'WINTERGARTEN',
    floor: 1,
    x1: -46, z1: -6, x2: -30, z2: 12,
    theme: 'garden',
    surface: 'tile',
    reverb: 0.5,
    lightColor: 0xa8d8a0,
    lightIntensity: 0.9,
  },
  {
    id: 'greenhouse',
    name: 'Gewächshaus',
    sign: 'GEWÄCHSHAUS',
    floor: 1,
    x1: -46, z1: -26, x2: -30, z2: -6,
    theme: 'garden',
    surface: 'wood',
    reverb: 0.4,
    lightColor: 0x86e07c,
    lightIntensity: 0.8,
  },
  {
    id: 'cemetery',
    name: 'Friedhofsweg',
    sign: 'FRIEDHOF',
    floor: 1,
    x1: -62, z1: -6, x2: -46, z2: 12,
    theme: 'garden',
    surface: 'wood',
    reverb: 0.6,
    lightColor: 0x8fa8d8,
    lightIntensity: 0.55,
  },
  {
    id: 'gardener_shed',
    name: 'Gärtnerhaus & Verbrennungsofen',
    sign: 'GÄRTNERHAUS',
    floor: 1,
    x1: -62, z1: -26, x2: -46, z2: -6,
    theme: 'attic',
    surface: 'wood',
    reverb: 0.3,
    lightColor: 0xffa24a,
    lightIntensity: 1.0,
  },

  // ======================== DRAUSSEN (seit 1.8.0) ========================
  // theme 'outdoor': no ceiling, low railings instead of walls (see client/world.js).
  {
    id: 'balcony',
    name: 'Balkon am Ballsaal',
    sign: 'BALKON',
    floor: 2,
    x1: -38, z1: -6, x2: -30, z2: 6,
    theme: 'outdoor',
    surface: 'tile',
    reverb: 0.1,
    lightColor: 0x8ea2d8,
    lightIntensity: 0.6,
  },
  {
    id: 'terrace',
    name: 'Terrasse',
    sign: 'TERRASSE',
    floor: 1,
    x1: -30, z1: 12, x2: -16, z2: 20,
    theme: 'outdoor',
    surface: 'wood',
    reverb: 0.1,
    lightColor: 0x8ea2d8,
    lightIntensity: 0.6,
  },
];

export const OUTDOOR_THEMES = new Set(['outdoor']);

export const ROOM_MAP = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

// East-west edge of the playable world, half a metre inside the outermost rooms.
// Derived from the rooms so a new wing is reachable without touching resolveMovement.
export const WORLD_MIN_X = Math.min(...ROOMS.map((r) => r.x1)) + 0.5;
export const WORLD_MAX_X = Math.max(...ROOMS.map((r) => r.x2)) - 0.5;

/**
 * Durchgänge zwischen angrenzenden Räumen.
 * type: 'door' (schwenkbare Tür), 'open' (offener Durchgang), 'locked' (erst verschlossen), 'secret' (Geheimtür)
 */
export const DOORWAYS = [
  // EG
  { id: 'd_lobby_sec', a: 'lobby', b: 'security', axis: 'x', pos: -8, center: 8, width: 1.8, type: 'door' },
  { id: 'd_lobby_sw', a: 'lobby', b: 'stair_west_eg', axis: 'x', pos: -8, center: -1, width: 2.4, type: 'open' },
  { id: 'd_lobby_se', a: 'lobby', b: 'stair_east_eg', axis: 'x', pos: 8, center: -1, width: 2.4, type: 'open' },
  { id: 'd_lobby_pharm', a: 'lobby', b: 'pharmacy', axis: 'x', pos: 8, center: 8, width: 1.8, type: 'door' },
  { id: 'd_lobby_north', a: 'lobby', b: 'eg_north_hall', axis: 'z', pos: -6, center: 0, width: 2.6, type: 'open' },
  { id: 'd_sw_dining', a: 'stair_west_eg', b: 'dining', axis: 'x', pos: -16, center: -1.5, width: 2.2, type: 'door' },
  { id: 'd_dining_kitchen', a: 'dining', b: 'kitchen', axis: 'z', pos: -6, center: -23, width: 2.0, type: 'door' },
  // Draußen
  { id: 'd_ball_balcony', a: 'ballroom', b: 'balcony', axis: 'x', pos: -30, center: 0, width: 2.2, type: 'door' },
  { id: 'd_dining_terrace', a: 'dining', b: 'terrace', axis: 'z', pos: 12, center: -23, width: 2.4, type: 'door' },
  // Westflügel (Garten)
  { id: 'd_dining_winter', a: 'dining', b: 'wintergarden', axis: 'x', pos: -30, center: 3, width: 2.2, type: 'door' },
  { id: 'd_kitchen_green', a: 'kitchen', b: 'greenhouse', axis: 'x', pos: -30, center: -12, width: 1.8, type: 'door' },
  { id: 'd_winter_green', a: 'wintergarden', b: 'greenhouse', axis: 'z', pos: -6, center: -38, width: 2.4, type: 'open' },
  { id: 'd_winter_cem', a: 'wintergarden', b: 'cemetery', axis: 'x', pos: -46, center: 6, width: 2.0, type: 'door' },
  { id: 'd_cem_shed', a: 'cemetery', b: 'gardener_shed', axis: 'z', pos: -6, center: -56, width: 1.8, type: 'door' },
  { id: 'd_green_shed', a: 'greenhouse', b: 'gardener_shed', axis: 'x', pos: -46, center: -20, width: 1.8, type: 'door' },
  { id: 'd_kitchen_freezer', a: 'kitchen', b: 'freezer', axis: 'x', pos: -16, center: -12, width: 1.8, type: 'door' },
  { id: 'd_freezer_north', a: 'freezer', b: 'eg_north_hall', axis: 'x', pos: -8, center: -12, width: 1.8, type: 'door' },
  { id: 'd_north_op', a: 'eg_north_hall', b: 'operating', axis: 'x', pos: 8, center: -12, width: 2.0, type: 'door' },
  { id: 'd_op_san', a: 'operating', b: 'san_hall', axis: 'z', pos: -6, center: 20, width: 2.0, type: 'door' },
  { id: 'd_se_san', a: 'stair_east_eg', b: 'san_hall', axis: 'x', pos: 16, center: -1.5, width: 2.2, type: 'door' },
  { id: 'd_pharm_san', a: 'pharmacy', b: 'san_hall', axis: 'x', pos: 16, center: 8, width: 1.8, type: 'door' },
  { id: 'd_san_warda', a: 'san_hall', b: 'ward_a', axis: 'x', pos: 24, center: 7.5, width: 1.8, type: 'door' },
  { id: 'd_san_wardb', a: 'san_hall', b: 'ward_b', axis: 'x', pos: 24, center: -1.5, width: 1.8, type: 'door' },

  // UG (Keller)
  { id: 'd_swug_flooded', a: 'stair_west_ug', b: 'flooded', axis: 'x', pos: -8, center: 1.5, width: 2.2, type: 'door' },
  { id: 'd_seug_flooded', a: 'stair_east_ug', b: 'flooded', axis: 'x', pos: 8, center: 1.5, width: 2.2, type: 'door' },
  { id: 'd_swug_boiler', a: 'stair_west_ug', b: 'boiler', axis: 'x', pos: -16, center: 1.5, width: 2.0, type: 'door' },
  { id: 'd_boiler_laundry', a: 'boiler', b: 'laundry', axis: 'z', pos: -6, center: -23, width: 2.0, type: 'door' },
  { id: 'd_laundry_power', a: 'laundry', b: 'power', axis: 'x', pos: -12, center: -12, width: 2.0, type: 'door' },
  { id: 'd_flooded_power', a: 'flooded', b: 'power', axis: 'z', pos: -6, center: 0, width: 2.2, type: 'door' },
  { id: 'd_power_morgue', a: 'power', b: 'morgue', axis: 'x', pos: 16, center: -11, width: 2.0, type: 'door' },
  { id: 'd_seug_morgue', a: 'stair_east_ug', b: 'morgue', axis: 'x', pos: 16, center: 1.5, width: 2.0, type: 'door' },
  { id: 'd_laun_secret', a: 'laundry', b: 'secret_passage', axis: 'z', pos: -18, center: -16, width: 2.0, type: 'breachable' },
  { id: 'd_pow_secret', a: 'power', b: 'secret_passage', axis: 'z', pos: -18, center: -8, width: 2.0, type: 'locked' },
  { id: 'd_morg_crypt', a: 'morgue', b: 'secret_crypt', axis: 'z', pos: -18, center: 19, width: 2.0, type: 'locked' },
  { id: 'd_pass_crypt', a: 'secret_passage', b: 'secret_crypt', axis: 'x', pos: -4, center: -22, width: 2.2, type: 'open' },

  // OG & Dachboden
  { id: 'd_swog_corr', a: 'stair_west_og', b: 'corridor_og', axis: 'x', pos: -8, center: -2.5, width: 2.2, type: 'open' },
  { id: 'd_seog_corr', a: 'stair_east_og', b: 'corridor_og', axis: 'x', pos: 8, center: -2.5, width: 2.2, type: 'open' },
  { id: 'd_corr_r101', a: 'corridor_og', b: 'room_101', axis: 'z', pos: 6, center: -4, width: 1.8, type: 'door' },
  { id: 'd_corr_r102', a: 'corridor_og', b: 'room_102', axis: 'z', pos: 6, center: 4, width: 1.8, type: 'door' },
  { id: 'd_corr_suite13', a: 'corridor_og', b: 'suite_13', axis: 'x', pos: -8, center: 5, width: 1.8, type: 'locked' },
  { id: 'd_corr_lib', a: 'corridor_og', b: 'library', axis: 'z', pos: -6, center: 0, width: 2.4, type: 'door' },
  { id: 'd_swog_ball', a: 'stair_west_og', b: 'ballroom', axis: 'x', pos: -16, center: -2.5, width: 2.2, type: 'door' },
  { id: 'd_ball_lib', a: 'ballroom', b: 'library', axis: 'x', pos: -16, center: -10, width: 2.0, type: 'door' },
  { id: 'd_lib_secret', a: 'library', b: 'secret_study', axis: 'x', pos: -16, center: -16, width: 1.8, type: 'secret' },
  { id: 'd_lib_attic', a: 'library', b: 'attic_play', axis: 'x', pos: 8, center: -12, width: 2.0, type: 'door' },
  { id: 'd_seog_gallery', a: 'stair_east_og', b: 'og_east_gallery', axis: 'x', pos: 16, center: -2.5, width: 2.0, type: 'door' },
  { id: 'd_gallery_attic', a: 'og_east_gallery', b: 'attic_play', axis: 'z', pos: -6, center: 19, width: 2.0, type: 'door' },
  { id: 'd_attic_bell', a: 'attic_play', b: 'bell_tower', axis: 'x', pos: 22, center: -12, width: 2.0, type: 'door' },
  { id: 'd_gallery_bell', a: 'og_east_gallery', b: 'bell_tower', axis: 'x', pos: 22, center: -1, width: 2.0, type: 'door' },
];

/**
 * Treppenläufe (verbinden UG <-> EG und EG <-> OG nahtlos)
 */
export const STAIRS = [
  // West: UG <-> EG (x von -15 nach -9, z in [-5, -1.5])
  {
    id: 'st_west_ug_eg',
    x1: -15, z1: -5, x2: -9, z2: -1.5,
    axis: 'x',
    fromFloor: 0, toFloor: 1,
    yAtMin: -FLOOR_HEIGHT,
    yAtMax: 0,
    steps: 14,
  },
  // West: EG <-> OG (x von -9 nach -15, z in [0.5, 3.5])
  {
    id: 'st_west_eg_og',
    x1: -15, z1: 0.5, x2: -9, z2: 3.5,
    axis: 'x',
    fromFloor: 1, toFloor: 2,
    yAtMin: FLOOR_HEIGHT,
    yAtMax: 0,
    steps: 14,
  },
  // Ost: UG <-> EG (x von 15 nach 9, z in [-5, -1.5])
  {
    id: 'st_east_ug_eg',
    x1: 9, z1: -5, x2: 15, z2: -1.5,
    axis: 'x',
    fromFloor: 0, toFloor: 1,
    yAtMin: 0,
    yAtMax: -FLOOR_HEIGHT,
    steps: 14,
  },
  // Ost: EG <-> OG (x von 9 nach 15, z in [0.5, 3.5])
  {
    id: 'st_east_eg_og',
    x1: 9, z1: 0.5, x2: 15, z2: 3.5,
    axis: 'x',
    fromFloor: 1, toFloor: 2,
    yAtMin: 0,
    yAtMax: FLOOR_HEIGHT,
    steps: 14,
  },
];

/**
 * Boden/Decken-Aussparungen für Treppenhäuser (pro Etage, deren Decke durchbrochen ist)
 * Cutout liegt in Decke der unteren Etage (= Boden der oberen Etage)
 */
export const FLOOR_CUTOUTS = [
  // Loch in EG-Boden (Decke von UG)
  { floor: 1, x1: -15.2, z1: -5.2, x2: -8.8, z2: -1.3 },
  { floor: 1, x1: 8.8, z1: -5.2, x2: 15.2, z2: -1.3 },
  // Loch in OG-Boden (Decke von EG)
  { floor: 2, x1: -15.2, z1: 0.3, x2: -8.8, z2: 3.7 },
  { floor: 2, x1: 8.8, z1: 0.3, x2: 15.2, z2: 3.7 },
];

/**
 * 8 Überwachungskameras für den Sicherheitsraum
 */
export const CCTV_CAMERAS = [
  { id: 'cam_lobby', name: 'CAM 01 · REZEPTION', roomId: 'lobby', pos: [-6.8, 3.4, 10.8], lookAt: [2, 0.8, -2] },
  { id: 'cam_dining', name: 'CAM 02 · SPEISESAAL', roomId: 'dining', pos: [-28.8, 3.4, 10.8], lookAt: [-19, 1.0, -2] },
  { id: 'cam_san', name: 'CAM 03 · SANATORIUM', roomId: 'san_hall', pos: [17.0, 3.4, 10.8], lookAt: [21, 1.0, -3] },
  { id: 'cam_op', name: 'CAM 04 · OP-SAAL', roomId: 'operating', pos: [9.2, 3.4, -16.8], lookAt: [18, 1.0, -9] },
  { id: 'cam_boiler', name: 'CAM 05 · HEIZUNG (UG)', roomId: 'boiler', pos: [-28.8, -4.5 + 3.4, 8.8], lookAt: [-19, -3.5, -1] },
  { id: 'cam_morgue', name: 'CAM 06 · KÜHLKAMMER (UG)', roomId: 'morgue', pos: [28.8, -4.5 + 3.4, -14.8], lookAt: [20, -3.5, 2] },
  { id: 'cam_garden', name: 'CAM 07 · WINTERGARTEN', roomId: 'wintergarden', pos: [-44.8, 3.4, 10.8], lookAt: [-34, 1.0, -4] },
  { id: 'cam_ballroom', name: 'CAM 07 · BALLSAAL (OG)', roomId: 'ballroom', pos: [-28.8, 4.5 + 3.4, 8.8], lookAt: [-20, 5.5, -6] },
  { id: 'cam_attic', name: 'CAM 08 · DACHBODEN (OG)', roomId: 'attic_play', pos: [9.2, 4.5 + 3.4, -16.8], lookAt: [18, 5.5, -9] },
];

/**
 * Wände programmatisch aus Raumkanten + Türöffnungen berechnen
 */
const WALL_THICK = 0.28;

function splitInterval(start, end, holes) {
  const sorted = [...holes].sort((a, b) => a[0] - b[0]);
  const segs = [];
  let cur = start;
  for (const [hStart, hEnd] of sorted) {
    if (hStart > cur + 0.05) {
      segs.push([cur, hStart]);
    }
    cur = Math.max(cur, hEnd);
  }
  if (end > cur + 0.05) {
    segs.push([cur, end]);
  }
  return segs;
}

function buildWalls() {
  const walls = [];
  const edgeMap = new Map();

  const addEdge = (floor, axis, pos, start, end, roomId, theme) => {
    const key = `${floor}:${axis}:${pos.toFixed(2)}`;
    if (!edgeMap.has(key)) edgeMap.set(key, []);
    edgeMap.get(key).push({ start, end, roomId, theme });
  };

  for (const r of ROOMS) {
    addEdge(r.floor, 'x', r.x1, r.z1, r.z2, r.id, r.theme);
    addEdge(r.floor, 'x', r.x2, r.z1, r.z2, r.id, r.theme);
    addEdge(r.floor, 'z', r.z1, r.x1, r.x2, r.id, r.theme);
    addEdge(r.floor, 'z', r.z2, r.x1, r.x2, r.id, r.theme);
  }

  for (const [key, segments] of edgeMap.entries()) {
    const [floorStr, axis, posStr] = key.split(':');
    const floor = Number(floorStr);
    const pos = Number(posStr);

    // Collect union intervals covered by rooms on this line
    const points = new Set();
    for (const s of segments) {
      points.add(s.start);
      points.add(s.end);
    }
    const sortedPts = [...points].sort((a, b) => a - b);

    // Find doorways lying on this exact floor + axis + pos
    const matchingDoors = DOORWAYS.filter((d) => {
      const ra = ROOM_MAP[d.a];
      return ra && ra.floor === floor && d.axis === axis && Math.abs(d.pos - pos) < 0.05;
    });

    for (let i = 0; i < sortedPts.length - 1; i++) {
      const a = sortedPts[i];
      const b = sortedPts[i + 1];
      const mid = (a + b) * 0.5;
      const touching = segments.filter((s) => s.start <= mid && s.end >= mid);
      if (touching.length === 0) continue;

      const holes = matchingDoors
        .filter((d) => d.center >= a && d.center <= b)
        .map((d) => [d.center - d.width * 0.5, d.center + d.width * 0.5]);

      const wallPieces = splitInterval(a, b, holes);
      const theme = touching[0].theme;
      // Only outdoor rooms on this stretch: draw a low railing, still solid.
      const railing = touching.every((s) => s.theme === 'outdoor');

      for (const [ws, we] of wallPieces) {
        if (axis === 'x') {
          walls.push({
            floor,
            x1: pos - WALL_THICK * 0.5,
            z1: ws,
            x2: pos + WALL_THICK * 0.5,
            z2: we,
            theme,
            railing,
            axis: 'x',
          });
        } else {
          walls.push({
            floor,
            x1: ws,
            z1: pos - WALL_THICK * 0.5,
            x2: we,
            z2: pos + WALL_THICK * 0.5,
            theme,
            railing,
            axis: 'z',
          });
        }
      }

      // Header beam above doorways (so doorways look framed)
      for (const d of matchingDoors) {
        if (d.center >= a && d.center <= b && d.type !== 'open') {
          const hs = d.center - d.width * 0.5;
          const he = d.center + d.width * 0.5;
          if (axis === 'x') {
            walls.push({
              floor,
              x1: pos - WALL_THICK * 0.5,
              z1: hs,
              x2: pos + WALL_THICK * 0.5,
              z2: he,
              theme,
              isHeader: true,
              axis: 'x',
            });
          } else {
            walls.push({
              floor,
              x1: hs,
              z1: pos - WALL_THICK * 0.5,
              x2: he,
              z2: pos + WALL_THICK * 0.5,
              theme,
              isHeader: true,
              axis: 'z',
            });
          }
        }
      }
    }
  }

  return walls;
}

export const WALLS = buildWalls();

// ========================== NAVIGATIONS-GRAPH ==========================

function buildNavGraph() {
  const nodes = [];
  const edges = new Map();

  const addNode = (id, x, y, z, floor, roomId) => {
    nodes.push({ id, x, y, z, floor, roomId });
    edges.set(id, []);
  };
  const connect = (a, b) => {
    const na = nodes.find((n) => n.id === a);
    const nb = nodes.find((n) => n.id === b);
    if (!na || !nb) return;
    const dist = Math.hypot(na.x - nb.x, (na.y - nb.y) * 1.4, na.z - nb.z);
    edges.get(a).push({ to: b, cost: dist });
    edges.get(b).push({ to: a, cost: dist });
  };

  // Room center nodes
  for (const r of ROOMS) {
    let cx = (r.x1 + r.x2) * 0.5;
    let cz = (r.z1 + r.z2) * 0.5;
    // Keep stair hall center node on the flat landing area
    if (r.id.startsWith('stair_') && r.id.endsWith('_ug')) {
      cz = 1.6;
    } else if (r.id.startsWith('stair_') && r.id.endsWith('_og')) {
      cz = -2.4;
    } else if (r.id.startsWith('stair_') && r.id.endsWith('_eg')) {
      cz = -0.3;
    }
    addNode(`room_${r.id}`, cx, getFloorY(r.floor), cz, r.floor, r.id);
  }

  // Doorway nodes connecting adjacent rooms
  for (const d of DOORWAYS) {
    const ra = ROOM_MAP[d.a];
    const x = d.axis === 'x' ? d.pos : d.center;
    const z = d.axis === 'z' ? d.pos : d.center;
    const nid = `door_${d.id}`;
    addNode(nid, x, getFloorY(ra.floor), z, ra.floor, d.a);
    connect(nid, `room_${d.a}`);
    connect(nid, `room_${d.b}`);
  }

  // Stair landing & stair connection nodes
  // West UG <-> EG
  addNode('st_w_ug_bot', -15.3, -FLOOR_HEIGHT, -3.25, 0, 'stair_west_ug');
  addNode('st_w_ug_flat', -15.3, -FLOOR_HEIGHT, 1.5, 0, 'stair_west_ug');
  addNode('st_w_eg_top', -8.7, 0, -3.25, 1, 'stair_west_eg');
  connect('room_stair_west_ug', 'st_w_ug_flat');
  connect('st_w_ug_flat', 'st_w_ug_bot');
  connect('st_w_ug_bot', 'st_w_eg_top');
  connect('st_w_eg_top', 'room_stair_west_eg');

  // West EG <-> OG
  addNode('st_w_eg_bot', -8.7, 0, 2.0, 1, 'stair_west_eg');
  addNode('st_w_og_top', -15.3, FLOOR_HEIGHT, 2.0, 2, 'stair_west_og');
  addNode('st_w_og_flat', -15.3, FLOOR_HEIGHT, -2.4, 2, 'stair_west_og');
  connect('room_stair_west_eg', 'st_w_eg_bot');
  connect('st_w_eg_bot', 'st_w_og_top');
  connect('st_w_og_top', 'st_w_og_flat');
  connect('st_w_og_flat', 'room_stair_west_og');

  // East UG <-> EG
  addNode('st_e_ug_bot', 15.3, -FLOOR_HEIGHT, -3.25, 0, 'stair_east_ug');
  addNode('st_e_ug_flat', 15.3, -FLOOR_HEIGHT, 1.5, 0, 'stair_east_ug');
  addNode('st_e_eg_top', 8.7, 0, -3.25, 1, 'stair_east_eg');
  connect('room_stair_east_ug', 'st_e_ug_flat');
  connect('st_e_ug_flat', 'st_e_ug_bot');
  connect('st_e_ug_bot', 'st_e_eg_top');
  connect('st_e_eg_top', 'room_stair_east_eg');

  // East EG <-> OG
  addNode('st_e_eg_bot', 8.7, 0, 2.0, 1, 'stair_east_eg');
  addNode('st_e_og_top', 15.3, FLOOR_HEIGHT, 2.0, 2, 'stair_east_og');
  addNode('st_e_og_flat', 15.3, FLOOR_HEIGHT, -2.4, 2, 'stair_east_og');
  connect('room_stair_east_eg', 'st_e_eg_bot');
  connect('st_e_eg_bot', 'st_e_og_top');
  connect('st_e_og_top', 'st_e_og_flat');
  connect('st_e_og_flat', 'room_stair_east_og');

  return { nodes, edges };
}

export const NAV_GRAPH = buildNavGraph();

export function getFloorY(floor) {
  return (floor - 1) * FLOOR_HEIGHT;
}

export function getFloorFromY(y) {
  if (y < -2.2) return 0;
  if (y > 2.2) return 2;
  return 1;
}

export function getRoomAt(x, y, z) {
  const floor = getFloorFromY(y);
  for (const r of ROOMS) {
    if (r.floor === floor && x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) {
      return r;
    }
  }
  return null;
}

export function getRoomCenter(roomId) {
  const r = ROOM_MAP[roomId];
  if (!r) return { x: 0, y: 0, z: 4 };
  let cz = (r.z1 + r.z2) * 0.5;
  if (r.id.endsWith('_ug') && r.id.startsWith('stair_')) cz = 1.6;
  if (r.id.endsWith('_og') && r.id.startsWith('stair_')) cz = -2.4;
  return {
    x: (r.x1 + r.x2) * 0.5,
    y: getFloorY(r.floor),
    z: cz,
  };
}

/**
 * Berechnet Bodenhöhe inklusive Treppenläufe
 */
export function getSupportY(x, z, currentY) {
  for (const st of STAIRS) {
    if (x >= st.x1 - 0.15 && x <= st.x2 + 0.15 && z >= st.z1 - 0.15 && z <= st.z2 + 0.15) {
      const minY = Math.min(st.yAtMin, st.yAtMax);
      const maxY = Math.max(st.yAtMin, st.yAtMax);
      if (currentY >= minY - 1.2 && currentY <= maxY + 1.4) {
        const t = Math.max(0, Math.min(1, (x - st.x1) / (st.x2 - st.x1)));
        return st.yAtMin + t * (st.yAtMax - st.yAtMin);
      }
    }
  }
  const floor = getFloorFromY(currentY);
  return getFloorY(floor);
}

/**
 * Feste Möbel-Kollisionsboxen (entsprechen den 3D-Möbeln in client/world.js)
 */
export const FURNITURE_COLLIDERS = [
  // EG (floor 1)
  { floor: 1, x1: -2.9, x2: 2.9, z1: 1.5, z2: 2.9 }, // Reception desk
  { floor: 1, x1: 4.85, x2: 6.15, z1: -5.65, z2: -4.75 }, // Vending machine
  { floor: 1, x1: -25.8, x2: -20.2, z1: -1.95, z2: -0.05 }, // Dining table 1
  { floor: 1, x1: -25.8, x2: -20.2, z1: 4.05, z2: 5.95 }, // Dining table 2
  { floor: 1, x1: -27.2, x2: -23.8, z1: -16.8, z2: -15.6 }, // Kitchen stove
  { floor: 1, x1: 28.4, x2: 30.6, z1: 4.95, z2: 6.05 }, // Hospital bed 1
  { floor: 1, x1: 28.4, x2: 30.6, z1: 8.95, z2: 9.95 }, // Hospital bed 2
  { floor: 1, x1: 14.8, x2: 17.2, z1: -12.55, z2: -11.45 }, // OP table
  // OG (floor 2)
  { floor: 2, x1: -14.3, x2: -11.7, z1: -17.6, z2: -17.0 }, // Library bookcase 1
  { floor: 2, x1: -9.1, x2: -6.5, z1: -17.6, z2: -17.0 }, // Library bookcase 2
  { floor: 2, x1: -3.9, x2: -1.3, z1: -17.6, z2: -17.0 }, // Library bookcase 3
  { floor: 2, x1: 1.3, x2: 3.9, z1: -17.6, z2: -17.0 }, // Library bookcase 4
  { floor: 2, x1: -25.1, x2: -22.9, z1: -12.85, z2: -11.4 }, // Ballroom piano
  // UG (floor 0)
  { floor: 0, x1: 18.3, x2: 20.7, z1: -25.7, z2: -23.5 }, // Crematorium furnace
  { floor: 0, x1: -26.2, x2: -23.8, z1: 1.9, z2: 4.1 }, // Boiler furnace
  { floor: 1, x1: -61.2, x2: -58.8, z1: -17.1, z2: -14.9 }, // Gardener's incinerator
  { floor: 2, x1: 28.8, x2: 31.2, z1: -16.7, z2: -14.3 }, // Bell tower boiler
];

/**
 * 2D Kreis-vs-AABB Kollisionsauflösung auf aktiver Etage + geschlossene Türen + Möbel
 */
export function resolveMovement(prevX, prevY, prevZ, nextX, nextZ, doorsState = {}, radius = PLAYER_RADIUS) {
  let x = nextX;
  let z = nextZ;
  const targetY = getSupportY(x, z, prevY);
  const floor = getFloorFromY(targetY);

  const colliders = [];
  for (const w of WALLS) {
    if (w.isHeader) continue;
    if (w.floor === floor) {
      colliders.push(w);
    }
  }

  // Living players collide with solid furniture (ghosts can phase through!)
  if (radius >= 0.3) {
    for (const f of FURNITURE_COLLIDERS) {
      if (f.floor === floor) {
        colliders.push(f);
      }
    }
  }

  // Closed/locked doors act as solid walls
  for (const d of DOORWAYS) {
    if (d.type === 'open') continue;
    const ra = ROOM_MAP[d.a];
    if (!ra || ra.floor !== floor) continue;
    const state = doorsState[d.id];
    const isOpen = state ? state.open : false;
    if (isOpen) continue;
    if (d.axis === 'x') {
      colliders.push({
        x1: d.pos - 0.14,
        x2: d.pos + 0.14,
        z1: d.center - d.width * 0.5,
        z2: d.center + d.width * 0.5,
      });
    } else {
      colliders.push({
        x1: d.center - d.width * 0.5,
        x2: d.center + d.width * 0.5,
        z1: d.pos - 0.14,
        z2: d.pos + 0.14,
      });
    }
  }

  // Also prevent walking off the open side of a stairwell drop if not on the stair
  // Resolve circles iteratively
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      const closestX = Math.max(c.x1, Math.min(x, c.x2));
      const closestZ = Math.max(c.z1, Math.min(z, c.z2));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          // Inside AABB fallback: push out along shallowest axis
          const penLeft = Math.abs(x - c.x1);
          const penRight = Math.abs(c.x2 - x);
          const penTop = Math.abs(z - c.z1);
          const penBot = Math.abs(c.z2 - z);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) x = c.x1 - radius;
          else if (minPen === penRight) x = c.x2 + radius;
          else if (minPen === penTop) z = c.z1 - radius;
          else z = c.z2 + radius;
        }
      }
    }
  }

  // Clamp outer world bounds (east-west from the room map, see WORLD_MIN_X)
  x = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, x));
  z = Math.max(-25.5, Math.min(21.5, z));

  const y = getSupportY(x, z, prevY);
  return { x, y, z };
}

function segmentsIntersect2D(ax, az, bx, bz, cx, cz, dx, dz) {
  const ccw = (p1x, p1z, p2x, p2z, p3x, p3z) =>
    (p3z - p1z) * (p2x - p1x) > (p2z - p1z) * (p3x - p1x);
  return (
    ccw(ax, az, cx, cz, dx, dz) !== ccw(bx, bz, cx, cz, dx, dz) &&
    ccw(ax, az, bx, bz, cx, cz) !== ccw(ax, az, bx, bz, dx, dz)
  );
}

function segmentHitsAABB2D(ax, az, bx, bz, box) {
  return (
    segmentsIntersect2D(ax, az, bx, bz, box.x1, box.z1, box.x2, box.z1) ||
    segmentsIntersect2D(ax, az, bx, bz, box.x2, box.z1, box.x2, box.z2) ||
    segmentsIntersect2D(ax, az, bx, bz, box.x2, box.z2, box.x1, box.z2) ||
    segmentsIntersect2D(ax, az, bx, bz, box.x1, box.z2, box.x1, box.z1)
  );
}

/**
 * Zählt wie viele Wände/Etagen zwischen zwei 3D-Punkten liegen (für Voice-Dämpfung & Sichtlinie)
 */
export function countWallOcclusions(p1, p2, doorsState = {}) {
  const f1 = getFloorFromY(p1.y);
  const f2 = getFloorFromY(p2.y);
  let count = Math.abs(f1 - f2) * 2;
  const checkFloor = f1;

  for (const w of WALLS) {
    if (w.isHeader || w.floor !== checkFloor) continue;
    if (segmentHitsAABB2D(p1.x, p1.z, p2.x, p2.z, w)) {
      count++;
      if (count >= 5) return count;
    }
  }

  for (const d of DOORWAYS) {
    if (d.type === 'open') continue;
    const ra = ROOM_MAP[d.a];
    if (!ra || ra.floor !== checkFloor) continue;
    const state = doorsState[d.id];
    if (state && state.open) continue;
    const box =
      d.axis === 'x'
        ? { x1: d.pos - 0.1, x2: d.pos + 0.1, z1: d.center - d.width * 0.5, z2: d.center + d.width * 0.5 }
        : { x1: d.center - d.width * 0.5, x2: d.center + d.width * 0.5, z1: d.pos - 0.1, z2: d.pos + 0.1 };
    if (segmentHitsAABB2D(p1.x, p1.z, p2.x, p2.z, box)) {
      count++;
    }
  }

  return count;
}

export function hasLineOfSight(p1, p2, doorsState = {}) {
  if (Math.abs(p1.y - p2.y) > 2.8) return false;
  return countWallOcclusions(p1, p2, doorsState) === 0;
}

export function findNearestNavNode(pos) {
  const floor = getFloorFromY(pos.y);
  let best = NAV_GRAPH.nodes[0];
  let bestScore = Infinity;
  for (const n of NAV_GRAPH.nodes) {
    const floorPen = n.floor === floor ? 0 : 100;
    const d = Math.hypot(n.x - pos.x, n.z - pos.z) + floorPen;
    if (d < bestScore) {
      bestScore = d;
      best = n;
    }
  }
  return best;
}

/**
 * A*-Pfadfindung über den 3-Etagen-Navigationsgraph
 */
export function findPath(startPos, endPos, doorsState = null) {
  const start = findNearestNavNode(startPos);
  const goal = findNearestNavNode(endPos);
  if (!start || !goal) return [endPos];
  if (start.id === goal.id) return [{ x: endPos.x, y: endPos.y, z: endPos.z }];

  const open = new Set([start.id]);
  const cameFrom = new Map();
  const gScore = new Map([[start.id, 0]]);
  const fScore = new Map([[start.id, Math.hypot(start.x - goal.x, start.y - goal.y, start.z - goal.z)]]);
  const nodeById = new Map(NAV_GRAPH.nodes.map((n) => [n.id, n]));

  while (open.size > 0) {
    let currentId = null;
    let lowest = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowest) {
        lowest = f;
        currentId = id;
      }
    }
    if (currentId === goal.id) {
      const path = [];
      let cur = currentId;
      while (cur) {
        const n = nodeById.get(cur);
        path.unshift({ x: n.x, y: n.y, z: n.z });
        cur = cameFrom.get(cur);
      }
      path.push({ x: endPos.x, y: endPos.y, z: endPos.z });
      return path;
    }

    open.delete(currentId);
    const neighbors = NAV_GRAPH.edges.get(currentId) || [];
    for (const edge of neighbors) {
      if (doorsState && edge.to.startsWith('door_')) {
        const did = edge.to.slice(5);
        if (doorsState[did]?.locked) continue;
      }
      const tentative = (gScore.get(currentId) ?? Infinity) + edge.cost;
      if (tentative < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, currentId);
        gScore.set(edge.to, tentative);
        const nb = nodeById.get(edge.to);
        fScore.set(edge.to, tentative + Math.hypot(nb.x - goal.x, nb.y - goal.y, nb.z - goal.z));
        open.add(edge.to);
      }
    }
  }

  return [{ x: endPos.x, y: endPos.y, z: endPos.z }];
}

/**
 * Feste Stationen / Terminals in der Welt
 */
export const WORLD_TERMINALS = [
  { id: 'term_shift_board', kind: 'shift_board', roomId: 'lobby', pos: [-3.5, 0, -5.4], label: 'Schicht-Tafel (TAB)' },
  { id: 'term_vending', kind: 'vending', roomId: 'lobby', pos: [5.5, 0, -5.2], label: 'Trinkgeld-Automat' },
  { id: 'term_polaroid_wall', kind: 'polaroid_wall', roomId: 'lobby', pos: [1.5, 0, -5.4], label: 'Beweisfoto-Wand' },
  { id: 'term_bell_lobby', kind: 'service_bell', roomId: 'lobby', pos: [-0.8, 0.9, 2.5], label: 'Rezeptions-Klingel' },
  { id: 'term_exit_door', kind: 'exit_door', roomId: 'lobby', pos: [0, 0, 11.4], label: 'Haupteingang (Not-Verriegelung)' },
  { id: 'term_cctv', kind: 'cctv', roomId: 'security', pos: [-12.0, 0, 10.6], label: 'Überwachungs-Monitor & Intercom' },
  { id: 'term_revival', kind: 'revival_station', roomId: 'san_hall', pos: [20.0, 0, 11.2], label: 'Wiederbelebungs-Station' },
  { id: 'term_power_board', kind: 'power_board', roomId: 'power', pos: [0, -FLOOR_HEIGHT, -17.2], label: 'Haupt-Sicherungskasten' },
  { id: 'term_boiler_gauge', kind: 'boiler_gauge', roomId: 'boiler', pos: [-23.0, -FLOOR_HEIGHT, 9.0], label: 'Kessel-Druckanzeige' },
  { id: 'term_piano', kind: 'piano', roomId: 'ballroom', pos: [-24.0, FLOOR_HEIGHT, -12.2], label: 'Verstimmter Flügel' },
  { id: 'term_projector', kind: 'projector', roomId: 'attic_play', pos: [15.0, FLOOR_HEIGHT, -16.8], label: 'Alter Filmprojektor' },
  { id: 'term_crematorium', kind: 'crematorium', roomId: 'secret_crypt', pos: [19.5, -FLOOR_HEIGHT, -24.6], label: 'Krematoriums-Ofen (Leiche verbrennen!)' },
  { id: 'term_boiler_furnace', kind: 'boiler_furnace', roomId: 'boiler', pos: [-25.0, -FLOOR_HEIGHT, 3.0], label: 'Heizungs-Hochofen' },
  { id: 'term_garden_furnace', kind: 'garden_furnace', roomId: 'gardener_shed', pos: [-60.0, 0, -16.0], label: 'Verbrennungsofen des Gärtners' },
  { id: 'term_tower_furnace', kind: 'garden_furnace', roomId: 'bell_tower', pos: [30.0, FLOOR_HEIGHT, -15.5], label: 'Alter Kessel im Glockenturm' },
];

/**
 * 24 Verstecke (Spinde, Kleiderschränke, Krankenhausbetten) auf allen 3 Etagen
 */
export const HIDING_SPOTS = [
  // EG (y = 0)
  { id: 'hide_shed', roomId: 'gardener_shed', kind: 'locker', pos: [-47.0, 0, -24.8], exitPos: [-48.4, 0, -24.0], peekYaw: Math.PI / 2, label: 'Geräteschrank' },
  { id: 'hide_cem', roomId: 'cemetery', kind: 'locker', pos: [-60.8, 0, 10.8], exitPos: [-59.4, 0, 9.6], peekYaw: -Math.PI / 4, label: 'Offenes Grab' },
  { id: 'hide_sec', roomId: 'security', kind: 'locker', pos: [-15.2, 0, 10.6], exitPos: [-13.9, 0, 10.6], peekYaw: -Math.PI / 2, label: 'Sicherheits-Spind' },
  { id: 'hide_din1', roomId: 'dining', kind: 'wardrobe', pos: [-29.2, 0, 9.5], exitPos: [-27.8, 0, 9.5], peekYaw: -Math.PI / 2, label: 'Alter Eichenschrank' },
  { id: 'hide_din2', roomId: 'dining', kind: 'wardrobe', pos: [-17.2, 0, 10.8], exitPos: [-17.2, 0, 9.4], peekYaw: Math.PI, label: 'Buffet-Schrank' },
  { id: 'hide_kit', roomId: 'kitchen', kind: 'locker', pos: [-29.2, 0, -16.5], exitPos: [-27.8, 0, -16.5], peekYaw: -Math.PI / 2, label: 'Kühl-Spind' },
  { id: 'hide_frz', roomId: 'freezer', kind: 'locker', pos: [-11.5, 0, -17.2], exitPos: [-11.5, 0, -15.8], peekYaw: 0, label: 'Fleischkammer-Schrank' },
  { id: 'hide_san', roomId: 'san_hall', kind: 'locker', pos: [17.2, 0, 10.8], exitPos: [17.2, 0, 9.4], peekYaw: Math.PI, label: 'Personal-Spind' },
  { id: 'hide_wa', roomId: 'ward_a', kind: 'bed', pos: [30.6, 0, 10.5], exitPos: [29.2, 0, 10.5], peekYaw: Math.PI / 2, label: 'Unter Krankenbett A' },
  { id: 'hide_wb', roomId: 'ward_b', kind: 'bed', pos: [30.6, 0, -4.5], exitPos: [29.2, 0, -4.5], peekYaw: Math.PI / 2, label: 'Unter Krankenbett B' },
  { id: 'hide_op', roomId: 'operating', kind: 'locker', pos: [22.8, 0, -16.8], exitPos: [21.4, 0, -16.8], peekYaw: Math.PI / 2, label: 'OP-Metallspind' },
  { id: 'hide_phm', roomId: 'pharmacy', kind: 'wardrobe', pos: [9.2, 0, 10.8], exitPos: [9.2, 0, 9.4], peekYaw: Math.PI, label: 'Medizin-Schrank' },

  // UG / Keller (y = -4.5)
  { id: 'hide_boil1', roomId: 'boiler', kind: 'locker', pos: [-29.2, -FLOOR_HEIGHT, 8.2], exitPos: [-27.8, -FLOOR_HEIGHT, 8.2], peekYaw: -Math.PI / 2, label: 'Wartungs-Spind' },
  { id: 'hide_boil2', roomId: 'boiler', kind: 'locker', pos: [-17.2, -FLOOR_HEIGHT, 8.2], exitPos: [-17.2, -FLOOR_HEIGHT, 6.8], peekYaw: Math.PI, label: 'Werkzeug-Spind' },
  { id: 'hide_laun', roomId: 'laundry', kind: 'wardrobe', pos: [-29.2, -FLOOR_HEIGHT, -16.5], exitPos: [-27.8, -FLOOR_HEIGHT, -16.5], peekYaw: -Math.PI / 2, label: 'Wäsche-Schrank' },
  { id: 'hide_pow', roomId: 'power', kind: 'locker', pos: [-10.8, -FLOOR_HEIGHT, -16.8], exitPos: [-9.4, -FLOOR_HEIGHT, -16.8], peekYaw: -Math.PI / 2, label: 'Schalt-Spind' },
  { id: 'hide_morg', roomId: 'morgue', kind: 'locker', pos: [17.2, -FLOOR_HEIGHT, 6.6], exitPos: [17.2, -FLOOR_HEIGHT, 5.2], peekYaw: Math.PI, label: 'Kühlraum-Spind' },
  { id: 'hide_crypt', roomId: 'secret_crypt', kind: 'locker', pos: [-2.8, -FLOOR_HEIGHT, -24.6], exitPos: [-2.8, -FLOOR_HEIGHT, -23.2], peekYaw: 0, label: 'Krypta-Nische' },
  { id: 'hide_fld', roomId: 'flooded', kind: 'locker', pos: [-6.8, -FLOOR_HEIGHT, 6.8], exitPos: [-6.8, -FLOOR_HEIGHT, 5.4], peekYaw: Math.PI, label: 'Rostiger Keller-Spind' },

  // OG & Dachboden (y = 4.5)
  { id: 'hide_cog', roomId: 'corridor_og', kind: 'wardrobe', pos: [6.8, FLOOR_HEIGHT, 4.6], exitPos: [5.4, FLOOR_HEIGHT, 4.6], peekYaw: Math.PI / 2, label: 'Flur-Garderobe' },
  { id: 'hide_101', roomId: 'room_101', kind: 'wardrobe', pos: [-6.8, FLOOR_HEIGHT, 12.6], exitPos: [-6.8, FLOOR_HEIGHT, 11.2], peekYaw: Math.PI, label: 'Kleiderschrank 101' },
  { id: 'hide_102', roomId: 'room_102', kind: 'wardrobe', pos: [6.8, FLOOR_HEIGHT, 12.6], exitPos: [6.8, FLOOR_HEIGHT, 11.2], peekYaw: Math.PI, label: 'Kleiderschrank 102' },
  { id: 'hide_s13', roomId: 'suite_13', kind: 'wardrobe', pos: [-14.8, FLOOR_HEIGHT, 12.6], exitPos: [-14.8, FLOOR_HEIGHT, 11.2], peekYaw: Math.PI, label: 'Schrank in Suite 13' },
  { id: 'hide_lib', roomId: 'library', kind: 'wardrobe', pos: [6.8, FLOOR_HEIGHT, -16.8], exitPos: [5.4, FLOOR_HEIGHT, -16.8], peekYaw: Math.PI / 2, label: 'Hohles Bücherregal' },
  { id: 'hide_ball', roomId: 'ballroom', kind: 'wardrobe', pos: [-29.2, FLOOR_HEIGHT, 8.6], exitPos: [-27.8, FLOOR_HEIGHT, 8.6], peekYaw: -Math.PI / 2, label: 'Bühnen-Requisitenschrank' },
  { id: 'hide_att', roomId: 'attic_play', kind: 'wardrobe', pos: [9.2, FLOOR_HEIGHT, -16.8], exitPos: [9.2, FLOOR_HEIGHT, -15.4], peekYaw: 0, label: 'Alter Spielzeug-Schrank' },
  { id: 'hide_bell', roomId: 'bell_tower', kind: 'locker', pos: [30.8, FLOOR_HEIGHT, 2.6], exitPos: [29.4, FLOOR_HEIGHT, 2.6], peekYaw: Math.PI / 2, label: 'Turmwächter-Spind' },
];

/**
 * 16 Aufbrechbare Vorratskisten & Notfall-Waffenschränke
 */
export const SUPPLY_CRATES = [
  // Garantierte Waffenschränke (HOTD2-Style Notfall-Waffen!)
  { id: 'crate_sec_pistol', roomId: 'security', kind: 'weapon_cabinet', guaranteed: 'pistol', pos: [-9.2, 0, 10.6], label: 'Waffenschrank (Sicherheit)' },
  { id: 'crate_boil_shotgun', roomId: 'boiler', kind: 'weapon_cabinet', guaranteed: 'shotgun', pos: [-20.0, -FLOOR_HEIGHT, -4.4], label: 'Notfall-Schrank (Heizung)' },
  { id: 'crate_san_taser', roomId: 'san_hall', kind: 'weapon_cabinet', guaranteed: 'taser', pos: [22.4, 0, -4.4], label: 'Sicherheits-Box (Sanatorium)' },
  { id: 'crate_kit_axe', roomId: 'kitchen', kind: 'weapon_cabinet', guaranteed: 'axe', pos: [-17.5, 0, -16.5], label: 'Feuerwehr-Kasten (Küche)' },
  { id: 'crate_bell_flare', roomId: 'bell_tower', kind: 'weapon_cabinet', guaranteed: 'flare_gun', pos: [30.6, FLOOR_HEIGHT, -16.2], label: 'Signal-Kiste (Glockenturm)' },
  { id: 'crate_lib_spellbook', roomId: 'library', kind: 'weapon_cabinet', guaranteed: 'spellbook_chaos', pos: [-13.5, FLOOR_HEIGHT, -7.8], label: 'Alte Vitrine (Bibliothek)' },
  { id: 'crate_attic_spellbook', roomId: 'attic_play', kind: 'wood_crate', guaranteed: 'spellbook_cursed', pos: [19.8, FLOOR_HEIGHT, -8.2], label: 'Seltsame Truhe (Dachboden)' },

  // Zufalls-Vorratskisten (Waffen, Munition, Medkits ODER verfluchte Chaos-Items!)
  { id: 'crate_1', roomId: 'dining', kind: 'wood_crate', pos: [-26.5, 0, 10.5], label: 'Holzkiste (Speisesaal)' },
  { id: 'crate_2', roomId: 'freezer', kind: 'wood_crate', pos: [-14.5, 0, -10.0], label: 'Gefrier-Kiste (Kühlhaus)' },
  { id: 'crate_3', roomId: 'operating', kind: 'wood_crate', pos: [11.5, 0, -16.5], label: 'OP-Vorratskiste' },
  { id: 'crate_4', roomId: 'ward_a', kind: 'wood_crate', pos: [25.5, 0, 10.5], label: 'Krankenzimmer-Kiste' },
  { id: 'crate_5', roomId: 'laundry', kind: 'wood_crate', pos: [-15.5, -FLOOR_HEIGHT, -16.5], label: 'Wäschekorb-Kiste' },
  { id: 'crate_6', roomId: 'power', kind: 'wood_crate', pos: [11.0, -FLOOR_HEIGHT, -16.5], label: 'Werkzeug-Kiste (Strom)' },
  { id: 'crate_7', roomId: 'morgue', kind: 'wood_crate', pos: [18.5, -FLOOR_HEIGHT, -14.5], label: 'Alte Transport-Kiste' },
  { id: 'crate_8', roomId: 'room_101', kind: 'wood_crate', pos: [-2.0, FLOOR_HEIGHT, 12.2], label: 'Gepäck-Kiste (101)' },
  { id: 'crate_9', roomId: 'library', kind: 'wood_crate', pos: [-4.5, FLOOR_HEIGHT, -16.5], label: 'Bücher-Kiste (Bibliothek)' },
  { id: 'crate_10', roomId: 'ballroom', kind: 'wood_crate', pos: [-18.5, FLOOR_HEIGHT, 8.2], label: 'Requisiten-Kiste' },
  { id: 'crate_11', roomId: 'attic_play', kind: 'wood_crate', pos: [20.5, FLOOR_HEIGHT, -16.2], label: 'Dachboden-Kiste' },
];

/**
 * 16 Lichtschalter an den Wänden (zum Verstecken im Dunkeln oder Ärgern der Crew)
 */
export const LIGHT_SWITCHES = [
  { id: 'sw_winter', roomId: 'wintergarden', pos: [-30.3, 1.35, 8.5] },
  { id: 'sw_shed', roomId: 'gardener_shed', pos: [-46.3, 1.35, -10.0] },
  { id: 'sw_dining', roomId: 'dining', pos: [-16.3, 1.35, 1.5] },
  { id: 'sw_kitchen', roomId: 'kitchen', pos: [-20.5, 1.35, -6.3] },
  { id: 'sw_san', roomId: 'san_hall', pos: [16.3, 1.35, 1.5] },
  { id: 'sw_op', roomId: 'operating', pos: [8.3, 1.35, -9.5] },
  { id: 'sw_warda', roomId: 'ward_a', pos: [24.3, 1.35, 9.5] },
  { id: 'sw_boiler', roomId: 'boiler', pos: [-16.3, -FLOOR_HEIGHT + 1.35, -1.0] },
  { id: 'sw_laundry', roomId: 'laundry', pos: [-20.5, -FLOOR_HEIGHT + 1.35, -6.3] },
  { id: 'sw_power', roomId: 'power', pos: [-3.0, -FLOOR_HEIGHT + 1.35, -6.3] },
  { id: 'sw_morgue', roomId: 'morgue', pos: [16.3, -FLOOR_HEIGHT + 1.35, -1.0] },
  { id: 'sw_flooded', roomId: 'flooded', pos: [-7.7, -FLOOR_HEIGHT + 1.35, 4.0] },
  { id: 'sw_corrog', roomId: 'corridor_og', pos: [-6.5, FLOOR_HEIGHT + 1.35, -5.7] },
  { id: 'sw_101', roomId: 'room_101', pos: [-1.5, FLOOR_HEIGHT + 1.35, 6.3] },
  { id: 'sw_library', roomId: 'library', pos: [-2.5, FLOOR_HEIGHT + 1.35, -6.3] },
  { id: 'sw_ballroom', roomId: 'ballroom', pos: [-16.3, FLOOR_HEIGHT + 1.35, -5.0] },
  { id: 'sw_attic', roomId: 'attic_play', pos: [10.0, FLOOR_HEIGHT + 1.35, -6.3] },
  { id: 'sw_bell', roomId: 'bell_tower', pos: [22.3, FLOOR_HEIGHT + 1.35, -9.0] },
];

/**
 * Grusel-Requisiten & Not-Verriegelungs-Knöpfe
 */
export const SCARE_PROPS = [
  // Verfluchte Spiegel & flimmernde TVs
  { id: 'scare_mir_101', kind: 'mirror', roomId: 'room_101', pos: [-4.0, FLOOR_HEIGHT + 1.6, 13.75], label: 'Blinder Wandspiegel' },
  { id: 'scare_mir_s13', kind: 'mirror', roomId: 'suite_13', pos: [-12.0, FLOOR_HEIGHT + 1.6, 13.75], label: 'Gesprungener Spiegel' },
  { id: 'scare_mir_morg', kind: 'mirror', roomId: 'morgue', pos: [23.0, -FLOOR_HEIGHT + 1.6, 7.75], label: 'Kalte Metall-Scheibe' },
  { id: 'scare_tv_sec', kind: 'haunted_tv', roomId: 'security', pos: [-14.5, 1.3, 4.4], label: 'Alter Röhren-Fernseher' },
  { id: 'scare_tv_102', kind: 'haunted_tv', roomId: 'room_102', pos: [4.0, FLOOR_HEIGHT + 1.1, 13.5], label: 'Rauschender Hotel-TV' },

  // Not-Schott-Knöpfe (schließen & verriegeln Türen im Umkreis für 10s!)
  { id: 'lock_btn_eg_w', kind: 'lockdown_btn', roomId: 'dining', pos: [-16.3, 1.3, -4.0], label: 'Not-Schott-Knopf (Speisesaal)' },
  { id: 'lock_btn_eg_e', kind: 'lockdown_btn', roomId: 'san_hall', pos: [16.3, 1.3, -4.0], label: 'Not-Schott-Knopf (Sanatorium)' },
  { id: 'lock_btn_ug', kind: 'lockdown_btn', roomId: 'flooded', pos: [7.7, -FLOOR_HEIGHT + 1.3, 4.0], label: 'Not-Schott-Knopf (Keller)' },
];

// ========================== EINRICHTUNG (seit 1.7.0) ==========================
// Most rooms were empty. Every room without hand-placed furniture now gets
// furniture along its walls, matching its theme. The layout comes from a
// seeded random generator, so server and every client build exactly the same
// rooms and the same colliders without sending anything over the network.

function seededRandom(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// w = along the wall, d = away from the wall, h = height
const DECOR_KINDS = {
  wardrobe: { w: 1.2, d: 0.6, h: 2.0 },
  bed: { w: 1.4, d: 2.0, h: 0.6 },
  armchair: { w: 0.8, d: 0.8, h: 0.9 },
  side_table: { w: 0.6, d: 0.5, h: 0.7 },
  plant: { w: 0.5, d: 0.5, h: 1.3 },
  hospital_bed: { w: 1.0, d: 2.0, h: 0.8 },
  med_cabinet: { w: 1.0, d: 0.5, h: 1.8 },
  crate: { w: 0.9, d: 0.9, h: 0.9 },
  barrel: { w: 0.7, d: 0.7, h: 1.0 },
  shelf: { w: 1.6, d: 0.5, h: 2.0 },
  steel_shelf: { w: 1.6, d: 0.6, h: 2.0 },
  counter: { w: 1.8, d: 0.7, h: 0.95 },
  trunk: { w: 1.0, d: 0.6, h: 0.6 },
  rocking_horse: { w: 0.5, d: 1.0, h: 0.9 },
  plant_bed: { w: 2.0, d: 0.8, h: 0.5 },
  planter: { w: 0.6, d: 0.6, h: 1.4 },
  potting_table: { w: 1.6, d: 0.7, h: 0.9 },
  gravestone: { w: 0.8, d: 0.25, h: 1.1 },
  bench: { w: 1.6, d: 0.5, h: 0.5 },
};

const DECOR_BY_THEME = {
  hotel: ['wardrobe', 'bed', 'armchair', 'side_table', 'plant', 'armchair'],
  sanatorium: ['hospital_bed', 'med_cabinet', 'hospital_bed', 'side_table'],
  basement: ['crate', 'barrel', 'shelf', 'crate'],
  utility: ['shelf', 'crate', 'barrel', 'steel_shelf'],
  freezer: ['steel_shelf', 'crate', 'steel_shelf'],
  kitchen: ['counter', 'shelf', 'counter'],
  attic: ['trunk', 'crate', 'rocking_horse', 'wardrobe', 'crate'],
  garden: ['plant_bed', 'planter', 'potting_table', 'planter', 'plant_bed'],
  outdoor: ['bench', 'planter', 'plant', 'bench'],
};

// Halls and corridors only get small things, so nobody gets stuck.
const HALLWAYS = new Set(['corridor_og', 'eg_north_hall', 'og_east_gallery', 'secret_passage']);
const NO_DECOR = new Set(['lobby', 'flooded']);

function overlaps(a, b, margin = 0) {
  return a.x1 < b.x2 + margin && a.x2 > b.x1 - margin && a.z1 < b.z2 + margin && a.z2 > b.z1 - margin;
}

function buildDecor() {
  const handPlaced = [...FURNITURE_COLLIDERS];
  const points = [
    ...WORLD_TERMINALS, ...HIDING_SPOTS, ...SUPPLY_CRATES, ...LIGHT_SWITCHES, ...SCARE_PROPS,
  ].filter((o) => Array.isArray(o.pos)).map((o) => o.pos)
    .concat(HIDING_SPOTS.map((h) => h.exitPos).filter(Boolean));
  const items = [];

  for (const r of ROOMS) {
    if (r.id.startsWith('stair_') || NO_DECOR.has(r.id)) continue;
    const roomRect = { x1: r.x1, x2: r.x2, z1: r.z1, z2: r.z2 };
    // Rooms with real hand-placed furniture keep their own look.
    if (handPlaced.filter((f) => f.floor === r.floor && overlaps(f, roomRect, -0.5)).length >= 2) continue;
    const rand = seededRandom(r.id);
    const floorY = getFloorY(r.floor);
    const kinds = HALLWAYS.has(r.id) ? ['plant', 'bench', 'side_table'] : r.id === 'cemetery' ? ['gravestone', 'bench'] : DECOR_BY_THEME[r.theme] || ['crate'];

    const blocked = (rect) =>
      handPlaced.some((f) => f.floor === r.floor && overlaps(f, rect, 0.2)) ||
      items.some((f) => f.floor === r.floor && overlaps(f, rect, 0.35)) ||
      FLOOR_CUTOUTS.some((c) => c.floor === r.floor && overlaps(c, rect, 1.2)) ||
      STAIRS.some((st) => (st.fromFloor === r.floor || st.toFloor === r.floor) && overlaps(st, rect, 1.2)) ||
      points.some(([px, py, pz]) => Math.abs(py - floorY) < 3 && px > rect.x1 - 1.3 && px < rect.x2 + 1.3 && pz > rect.z1 - 1.3 && pz < rect.z2 + 1.3) ||
      DOORWAYS.some((d) => {
        if (d.a !== r.id && d.b !== r.id) return false;
        const half = d.width / 2 + 1.0;
        const door = d.axis === 'x'
          ? { x1: d.pos - 1.6, x2: d.pos + 1.6, z1: d.center - half, z2: d.center + half }
          : { x1: d.center - half, x2: d.center + half, z1: d.pos - 1.6, z2: d.pos + 1.6 };
        return overlaps(door, rect);
      });

    for (const side of ['n', 's', 'w', 'e']) {
      const alongX = side === 'n' || side === 's';
      const lo = (alongX ? r.x1 : r.z1) + 0.9;
      const hi = (alongX ? r.x2 : r.z2) - 0.9;
      let t = lo + rand() * 1.5;
      while (t < hi) {
        const kind = kinds[Math.floor(rand() * kinds.length)];
        const k = DECOR_KINDS[kind];
        if (t + k.w > hi) break;
        const inset = 0.2;
        let rect;
        if (side === 'n') rect = { x1: t, x2: t + k.w, z1: r.z1 + inset, z2: r.z1 + inset + k.d };
        else if (side === 's') rect = { x1: t, x2: t + k.w, z1: r.z2 - inset - k.d, z2: r.z2 - inset };
        else if (side === 'w') rect = { x1: r.x1 + inset, x2: r.x1 + inset + k.d, z1: t, z2: t + k.w };
        else rect = { x1: r.x2 - inset - k.d, x2: r.x2 - inset, z1: t, z2: t + k.w };
        if (!blocked(rect)) {
          const rotY = side === 'n' ? 0 : side === 's' ? Math.PI : side === 'w' ? Math.PI / 2 : -Math.PI / 2;
          items.push({ floor: r.floor, roomId: r.id, theme: r.theme, kind, ...rect, y: floorY, h: k.h, rotY });
        }
        t += k.w + 0.8 + rand() * 2.2;
      }
    }

    // The cemetery gets two rows of graves in the middle.
    if (r.id === 'cemetery') {
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 4; i++) {
          const cx = r.x1 + 4 + i * 2.6 + (rand() - 0.5) * 0.4;
          const cz = r.z1 + 5 + row * 6;
          const rect = { x1: cx - 0.4, x2: cx + 0.4, z1: cz - 0.12, z2: cz + 0.13 };
          if (!blocked(rect)) items.push({ floor: r.floor, roomId: r.id, theme: r.theme, kind: 'gravestone', ...rect, y: floorY, h: 1.1, rotY: 0 });
        }
      }
    }
  }
  return items;
}

export const DECOR = buildDecor();
// Decor is solid for living players (ghosts phase through, like other furniture).
for (const d of DECOR) FURNITURE_COLLIDERS.push({ floor: d.floor, x1: d.x1, x2: d.x2, z1: d.z1, z2: d.z2, decor: true });
