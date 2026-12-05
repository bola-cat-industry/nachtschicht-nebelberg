import {
  MAX_PLAYERS,
  BIG_GROUP,
  INVENTORY_SLOTS,
  TICK_RATE,
  TICK_DT,
  PLAYER_COLORS,
  PLAYER_HATS,
  PLAYER_ROLES,
  ITEMS,
  VENDING_STOCK,
  MATCH_PRESETS,
  CHAPTER_TITLES,
  BMOVIE_LINES,
  GUEST_NAMES,
  MOVE_SPEED,
  SPRINT_SPEED,
  CROUCH_SPEED,
  GHOST_SPEED,
  HEAVY_SOLO_SPEED,
  HEAVY_DUO_SPEED,
} from '../shared/constants.js';
import {
  DOORWAYS,
  ROOM_MAP,
  ROOMS,
  WORLD_TERMINALS,
  HIDING_SPOTS,
  SUPPLY_CRATES,
  LIGHT_SWITCHES,
  SCARE_PROPS,
  getRoomAt,
  getRoomCenter,
  getFloorY,
  hasLineOfSight,
  resolveMovement,
} from '../shared/mapData.js';
import { MSG } from '../shared/protocol.js';
import { QuestDirector, SECRET_TICS } from './quests.js';
import { EntityManager } from './entities.js';
import { DILEMMAS, resolveDilemma } from './dilemmas.js';
import { clearFates, fatesForClient, hasFate, updateFates } from './fates.js';
import { FURNACES, randomFloorSpot, setupMatchVariety } from './variety.js';
import { interactDog, petsForClient, spawnDog, updatePets } from './pets.js';
import {
  applyCharacterAtStart,
  canPick,
  choosePerk,
  defaultSettings,
  difficultyOf,
  hasModifier,
  hasPerk,
  offerPerks,
  setCharacter,
  skillState,
  updateSettings,
  updateSkills,
  useSkill,
} from './skills.js';
import {
  MOON_PHASES,
  createSpellState,
  getSpell,
  getSpellKind,
  pickWallSpot,
  rollBookPages,
  rollBookSpell,
  rollWallCount,
  rollWallSpellId,
} from './spells.js';

// Rooms behind locked, secret or breachable doors: no teleporting in there.
const SEALED_ROOM_IDS = new Set(DOORWAYS.filter((d) => ['locked', 'secret', 'breachable'].includes(d.type)).map((d) => d.b));

// Fate questions are rare: the first after 2.5 to 3.5 minutes, then every 4 to 6.
const firstDilemmaDelay = () => 150 + Math.random() * 60;
const nextDilemmaDelay = () => 240 + Math.random() * 120;

// Full world state every 2 seconds (at 20 ticks per second).
const FULL_STATE_EVERY = 40;

// Standing spots in the lobby: two rows of five, so ten people fit between
// the reception desk and the walls.
function lobbySpot(idx, z0 = 6.5) {
  const col = idx % 5;
  const row = Math.floor(idx / 5) % 2;
  return { x: (col - 2) * 1.3, z: z0 + row * 1.2 };
}

// What the caster of a rat curse is told, privately. Everyone else only hears
// that "an act of love" breaks it.
function ratHint(victimName) {
  return `Dein Zauber hat ${victimName} in eine Ratte verwandelt. Der Fluch gehorcht nur den Lippen, die ihn gesprochen haben: Schleich dich an und beweise deine Zuneigung mit einem zarten Schmatz auf die Schnauze.`;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function rayHitsSphere(ox, oy, oz, dx, dy, dz, sx, sy, sz, radius, maxRange) {
  const vx = sx - ox;
  const vy = sy - oy;
  const vz = sz - oz;
  const proj = vx * dx + vy * dy + vz * dz;
  if (proj < 0 || proj > maxRange) return null;
  const px = ox + dx * proj;
  const py = oy + dy * proj;
  const pz = oz + dz * proj;
  const distSq = (px - sx) ** 2 + (py - sy) ** 2 + (pz - sz) ** 2;
  if (distSq <= radius * radius) return proj;
  return null;
}

// Player names end up in other players' UI, so only allow plain text.
function sanitizeName(name) {
  if (typeof name !== 'string') return '';
  return name
    .replace(/[<>&"'`\\\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 18);
}

// Angle in (-PI, PI]. Clients may send any finite number; huge values would
// otherwise make angle maths elsewhere loop for a very long time.
function wrapAngle(a) {
  const t = (a + Math.PI) % (Math.PI * 2);
  return (t <= 0 ? t + Math.PI * 2 : t) - Math.PI;
}

// Minimum gap per player for messages that every other player receives.
const CHAT_COOLDOWN_MS = 400;
const POLAROID_COOLDOWN_MS = 2000;
const VOICE_CLIP_COOLDOWN_MS = 8000; // the client sends at most one every 9.5 s

// True (and the time is recorded) when enough time passed since the last action.
function cooldownOk(p, field, ms) {
  const now = Date.now();
  if (p[field] && now - p[field] < ms) return false;
  p[field] = now;
  return true;
}

// Random id a browser keeps in localStorage. Used to recognise someone who was
// removed by the host or who may rejoin a locked room.
const CLIENT_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

export class GameRoom {
  constructor(code, onEmpty) {
    this.code = code;
    this.onEmpty = onEmpty;
    this.hostId = null;
    // When locked, only browsers that already were in this room can (re)join.
    this.locked = false;
    this.memberClients = new Set();
    this.bannedClients = new Set();
    // Spells: per-match code names and moon, plus rare wall inscriptions.
    this.spellState = null;
    this.wallSpells = [];
    this.wallSpellIds = new Map();
    this.wallSeq = 1;
    // Long, silly effects from fate questions, with who caused them.
    this.fates = [];
    this.fateSeq = 1;
    // Weapons thrown by monsters.
    this.projectiles = [];
    this.projectileSeq = 1;
    // Per match: active furnace, barricaded doors, traps (see variety.js).
    this.activeFurnace = 'term_garden_furnace';
    this.pets = [];
    this.cloneTimer = 0;
    // Host settings from the lobby: difficulty and modifiers.
    this.settings = defaultSettings();
    this.barricadedDoors = [];
    this.traps = [];
    // World state: slow-changing parts are only sent when they change, when
    // someone joins, and every FULL_STATE_EVERY ticks as a safety net.
    this.slowStateCache = new Map();
    this.forceFullState = true;
    this.stateTick = 0;
    this.phase = 'lobby';
    this.presetId = 'standard';
    this.players = new Map();
    this.sockets = new Map();
    this.doorsState = {};
    this.cratesState = [];
    this.manualLightsOff = {};
    this.droppedItems = [];
    this.saltPatches = [];
    this.flares = [];
    this.oilPuddles = [];
    this.civilians = [];
    this.polaroids = [];
    this.roomPower = {};
    this.globalBlackoutTimer = 0;
    this.alarmTimer = 0;
    this.pinkNightmareTimer = 0;
    this.pinkTriggeredAuto = false;
    this.dilemmaTimer = firstDilemmaDelay();
    this.activeDilemma = null;
    this.usedDilemmas = new Set();
    this.ambientScareTimer = 32;
    this.bmovieTimer = 38;
    this.pendingBranchTimer = 0;
    this.pendingNextAct = null;
    this.branchMode = 'normal';
    this.voiceClips = [];
    this.voiceClipsByPlayer = new Map();
    this.quests = new QuestDirector(this.presetId, 1);
    this.entities = new EntityManager(this);
    this.elapsedSec = 0;
    this.tickHandle = null;
    this.emptyTimer = null;
    this.dropSeq = 1;
    this.saltSeq = 1;
    this.flareSeq = 1;
    this.oilSeq = 1;
    this.civSeq = 1;
    this.polaroidSeq = 1;
    this.initDoors();
  }

  initDoors() {
    this.doorsState = {};
    for (const d of DOORWAYS) {
      this.doorsState[d.id] = {
        open: d.type === 'open',
        locked: d.type === 'locked' || d.type === 'secret' || d.type === 'breachable',
        breachable: d.type === 'breachable',
        lockdownUntil: 0,
      };
    }
  }

  initCrates() {
    const cursedPool = ['cursed_box', 'gas_can', 'blood_chalice', 'alarm_horn', 'oil_slick'];
    const goodPool = ['ammo_pack', 'medkit', 'battery', 'salt', 'tea', 'pistol', 'taser', 'axe'];
    this.cratesState = SUPPLY_CRATES.map((c) => {
      let loot = c.guaranteed || null;
      let isMimic = false;
      if (!loot) {
        const roll = Math.random();
        if (roll < 0.14) isMimic = true;
        else if (roll < 0.44) loot = pick(cursedPool);
        else loot = pick(goodPool);
      }
      return { ...c, broken: false, loot, isMimic };
    });
  }

  sendTo(playerId, type, payload = {}) {
    const ws = this.sockets.get(playerId);
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type, ...payload }));
    }
  }

  broadcast(type, payload = {}, excludeId = null) {
    const msg = JSON.stringify({ type, ...payload });
    for (const [id, ws] of this.sockets.entries()) {
      if (id !== excludeId && ws.readyState === 1) {
        ws.send(msg);
      }
    }
  }

  broadcastFeed(text, level = 'info') {
    this.broadcast(MSG.EVENT_FEED, { text, level, ts: Date.now() });
  }

  broadcastSound(sound, x, y, z, radius = 16, extra = {}) {
    this.broadcast(MSG.SOUND_EVENT, { sound, x, y, z, radius, ...extra });
  }

  starterSlots() {
    const slots = Array(INVENTORY_SLOTS).fill(null);
    slots[0] = this.makeSlot('flashlight');
    slots[1] = this.makeSlot('mop');
    return slots;
  }

  makeSlot(itemId, battery = 100, charges = 3) {
    const def = ITEMS[itemId];
    if (!def) return null;
    if (def.isWeapon) {
      return {
        itemId,
        battery: 100,
        charges: 1,
        ammo: def.magSize || 0,
        reserve: def.reserveMax ? Math.ceil(def.reserveMax * 0.65) : 0,
      };
    }
    const slot = { itemId, battery, charges };
    if (def.isSpellbook && this.spellState) {
      slot.pages = rollBookPages(this.spellState, Boolean(def.cursed), charges);
    }
    return slot;
  }

  addPlayer(ws, id, name, rawClientId) {
    const clientId = typeof rawClientId === 'string' && CLIENT_ID_RE.test(rawClientId) ? rawClientId : '';
    if (clientId && this.bannedClients.has(clientId)) {
      return { error: 'Du wurdest vom Host aus diesem Raum entfernt.' };
    }
    if (this.locked && !(clientId && this.memberClients.has(clientId))) {
      return { error: 'Dieser Raum ist abgeschlossen. Frag die Person, die ihn erstellt hat.' };
    }

    if (this.emptyTimer) {
      clearTimeout(this.emptyTimer);
      this.emptyTimer = null;
    }

    const cleanName = sanitizeName(name);
    const connectedPlayers = [...this.players.values()].filter((pl) => !pl.disconnected);
    const disconnectedList = [...this.players.values()].filter((pl) => pl.disconnected);

    // Allow reclaiming a disconnected teammate slot or late-joining an ongoing shift!
    if (this.phase === 'playing') {
      let reclaim = cleanName
        ? disconnectedList.find((pl) => pl.name.toLowerCase() === cleanName.toLowerCase())
        : null;
      if (!reclaim && connectedPlayers.length < MAX_PLAYERS && this.players.size >= MAX_PLAYERS) {
        reclaim = disconnectedList[0] || null;
      }
      if (reclaim) {
        const oldId = reclaim.id;
        this.players.delete(oldId);
        reclaim.id = id;
        reclaim.disconnected = false;
        reclaim.clientId = clientId;
        this.forceFullState = true;
        if (clientId) this.memberClients.add(clientId);
        reclaim.input = { f: 0, r: 0, sprint: false, crouch: false, yaw: reclaim.yaw, pitch: reclaim.pitch };
        this.players.set(id, reclaim);
        this.sockets.set(id, ws);
        if (!this.hostId) this.hostId = id;
        // Rats cursed by this player follow the new connection id.
        for (const other of this.players.values()) {
          if (other.isRat && other.ratCasterId === oldId) {
            other.ratCasterId = id;
            if (other.id !== id) {
              this.sendTo(id, MSG.RAT_SECRET, { victimId: other.id, victimName: other.name, text: ratHint(other.name) });
            }
          }
        }

        this.sendTo(id, MSG.WELCOME, {
          playerId: id,
          roomCode: this.code,
          isHost: this.hostId === id,
        });
        this.broadcastRoomState();
        if (reclaim.secretTic) {
          this.sendTo(id, MSG.SECRET_TIC, {
            tic: reclaim.secretTic,
            progress: reclaim.secretProgress,
            done: reclaim.secretDone,
          });
        }
        for (const photo of this.polaroids) {
          this.sendTo(id, MSG.POLAROID_ADDED, { photo });
        }
        if (this.pinkNightmareTimer > 0) {
          this.sendTo(id, MSG.PINK_NIGHTMARE, { active: true, duration: Math.ceil(this.pinkNightmareTimer) });
        }
        if (this.activeDilemma && this.activeDilemma.playerId === oldId) {
          this.activeDilemma.playerId = id;
          const remSec = Math.max(2, Math.ceil((this.activeDilemma.expiresAt - Date.now()) / 1000));
          const d = this.activeDilemma.dilemma;
          this.sendTo(id, MSG.DILEMMA_PROMPT, {
            id: d.id,
            portrait: d.portrait,
            title: d.title,
            prompt: d.prompt,
            timeoutSec: remSec,
            options: d.options,
          });
        }
        this.broadcastFeed(`${reclaim.name} ist wieder zurück in der Nachtschicht!`, 'good');
        return { player: reclaim };
      }
    }

    if (connectedPlayers.length >= MAX_PLAYERS) {
      return { error: `Raum ist bereits voll (max. ${MAX_PLAYERS} Spieler).` };
    }
    if (this.phase === 'ended') {
      return { error: 'Die Runde ist gerade vorbei. Bitte kurz warten bis der Host neu startet.' };
    }

    const idx = this.players.size;
    const spot = lobbySpot(idx);
    const isPlayingJoin = this.phase === 'playing';
    const player = {
      id,
      name: cleanName || `Mitarbeiter ${idx + 1}`,
      role: PLAYER_ROLES[idx % PLAYER_ROLES.length],
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length].id,
      hat: PLAYER_HATS[idx % PLAYER_HATS.length].id,
      x: isPlayingJoin ? 0 : spot.x,
      y: 0,
      z: isPlayingJoin ? 7.2 : spot.z,
      yaw: Math.PI,
      pitch: 0,
      crouching: false,
      sprinting: false,
      flashlightOn: true,
      talkingRadio: false,
      inIntercom: false,
      inCctv: false,
      voiceLevel: 0,
      alive: true,
      disconnected: false,
      hp: 100,
      stamina: 100,
      sanity: 100,
      coins: 50,
      score: 0,
      combo: 1,
      comboTimer: 0,
      slots: this.starterSlots(),
      activeSlot: 0,
      carryingQuestItems: [],
      carryingHeavyId: null,
      hidingSpotId: null,
      spottedWhileHiding: false,
      oilSlipTimer: 0,
      lastShotAt: 0,
      cursedHoldTimer: 0,
      blindTimer: 0,
      invertTimer: 0,
      screamTimer: 0,
      screamTick: 0,
      slowTimer: 0,
      charId: null,
      ready: false,
      skillCd: 0,
      perks: [],
      isRat: false,
      ratCasterId: null,
      ratSelfLoveTimer: 0,
      ratOrphanTimer: 0,
      sizeScale: 1,
      sizeTimer: 0,
      secretTic: isPlayingJoin ? pick(SECRET_TICS) : null,
      secretProgress: 0,
      secretDone: false,
      stats: {
        loudSeconds: 0,
        damageTaken: 0,
        deaths: 0,
        revives: 0,
        doorsSlammed: 0,
        photosTaken: 0,
        questsHelped: 0,
        spooksDone: 0,
        coinsEarned: 0,
        teamCarrySec: 0,
        kills: 0,
        headshots: 0,
        civiliansSaved: 0,
        civiliansShot: 0,
        dilemmasBad: 0,
        babiesSaved: 0,
      },
      input: { f: 0, r: 0, sprint: false, crouch: false, yaw: Math.PI, pitch: 0 },
    };

    player.clientId = clientId;
    if (clientId) this.memberClients.add(clientId);
    this.forceFullState = true;
    if (!this.hostId) this.hostId = id;
    this.players.set(id, player);
    this.sockets.set(id, ws);
    if (isPlayingJoin) applyCharacterAtStart(this, player);

    this.sendTo(id, MSG.WELCOME, {
      playerId: id,
      roomCode: this.code,
      isHost: this.hostId === id,
    });
    this.broadcastRoomState();
    if (isPlayingJoin) {
      if (player.secretTic) {
        this.sendTo(id, MSG.SECRET_TIC, { tic: player.secretTic, progress: 0, done: false });
      }
      for (const photo of this.polaroids) {
        this.sendTo(id, MSG.POLAROID_ADDED, { photo });
      }
      if (this.pinkNightmareTimer > 0) {
        this.sendTo(id, MSG.PINK_NIGHTMARE, { active: true, duration: Math.ceil(this.pinkNightmareTimer) });
      }
      this.broadcastFeed(`${player.name} stößt zur laufenden Nachtschicht hinzu!`, 'good');
    } else {
      this.broadcastFeed(`${player.name} hat die Nachtschicht betreten.`, 'info');
    }
    return { player };
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p || p.disconnected) return;

    if (p.carryingHeavyId) {
      const prop = this.quests.props.find((pr) => pr.id === p.carryingHeavyId);
      if (prop && prop.carriers) prop.carriers = prop.carriers.filter((cid) => cid !== id);
      p.carryingHeavyId = null;
    }

    if (this.phase === 'playing') {
      p.disconnected = true;
      p.input = { f: 0, r: 0, sprint: false, crouch: false, yaw: p.yaw, pitch: p.pitch };
      this.sockets.delete(id);

      if (this.hostId === id) {
        const nextConnected = [...this.players.values()].find((pl) => !pl.disconnected);
        this.hostId = nextConnected ? nextConnected.id : null;
      }

      if (this.sockets.size === 0) {
        if (this.emptyTimer) clearTimeout(this.emptyTimer);
        this.emptyTimer = setTimeout(() => {
          if (this.sockets.size === 0) {
            this.stopLoop();
            if (this.onEmpty) this.onEmpty(this.code);
          }
        }, 60000);
        return;
      }

      this.broadcastRoomState();
      this.broadcastFeed(`${p.name} hat die Verbindung verloren (Wiedereinstieg möglich).`, 'warn');
      return;
    }

    this.players.delete(id);
    this.sockets.delete(id);

    if (this.hostId === id) {
      const next = this.players.keys().next();
      this.hostId = next.done ? null : next.value;
    }

    if (this.players.size === 0) {
      if (this.emptyTimer) {
        clearTimeout(this.emptyTimer);
        this.emptyTimer = null;
      }
      this.stopLoop();
      if (this.onEmpty) this.onEmpty(this.code);
      return;
    }

    this.broadcastRoomState();
    this.broadcastFeed(`${p.name} hat das Gebäude verlassen.`, 'warn');
  }

  // Host only. The person is removed and their browser cannot come back with this room code.
  kickPlayer(targetId) {
    const target = this.players.get(targetId);
    if (!target || target.disconnected) return;
    if (target.clientId) {
      this.bannedClients.add(target.clientId);
      this.memberClients.delete(target.clientId);
    }
    const ws = this.sockets.get(targetId);
    this.sendTo(targetId, MSG.KICKED, {});
    this.removePlayer(targetId);
    if (ws) ws.close();
  }

  broadcastRoomState() {
    const list = [...this.players.values()]
      .filter((p) => !p.disconnected)
      .map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        color: p.color,
        hat: p.hat,
        isHost: p.id === this.hostId,
        charId: p.charId,
        ready: p.ready,
      }));
    this.broadcast(MSG.ROOM_STATE, {
      settings: this.settings,
      roomCode: this.code,
      phase: this.phase,
      presetId: this.presetId,
      hostId: this.hostId,
      locked: this.locked,
      players: list,
    });
  }

  handleMessage(playerId, msg) {
    const p = this.players.get(playerId);
    if (!p) return;

    switch (msg.type) {
      case MSG.UPDATE_PROFILE: {
        if (this.phase !== 'lobby') return;
        if (sanitizeName(msg.name)) p.name = sanitizeName(msg.name);
        if (PLAYER_COLORS.some((c) => c.id === msg.color)) p.color = msg.color;
        if (PLAYER_HATS.some((h) => h.id === msg.hat)) p.hat = msg.hat;
        if (msg.presetId && MATCH_PRESETS[msg.presetId] && playerId === this.hostId) {
          this.presetId = msg.presetId;
        }
        if (playerId === this.hostId) updateSettings(this, msg);
        if (typeof msg.charId === 'string' && msg.charId !== p.charId) {
          if (canPick(this, p, msg.charId)) {
            setCharacter(p, msg.charId);
            p.ready = false;
          } else {
            this.sendTo(p.id, MSG.ERROR, { message: 'Diesen Charakter hat schon jemand anderes.' });
          }
        }
        if (typeof msg.ready === 'boolean') p.ready = msg.ready && Boolean(p.charId);
        this.broadcastRoomState();
        break;
      }

      case MSG.USE_SKILL:
        useSkill(this, p);
        break;

      case MSG.CHOOSE_PERK:
        choosePerk(this, p, msg.perkId);
        break;

      case MSG.LOCK_ROOM: {
        if (playerId !== this.hostId) return;
        this.locked = msg.locked === true;
        this.broadcastRoomState();
        this.broadcastFeed(
          this.locked ? 'Der Raum ist abgeschlossen. Niemand Neues kommt rein.' : 'Der Raum ist wieder offen.',
          'important'
        );
        break;
      }

      case MSG.KICK_PLAYER: {
        if (playerId !== this.hostId) return;
        if (typeof msg.targetId !== 'string' || msg.targetId === playerId) return;
        this.kickPlayer(msg.targetId);
        break;
      }

      case MSG.START_MATCH: {
        if (playerId !== this.hostId || this.phase === 'playing') return;
        {
          // Everyone needs a character, and everyone except the host must be ready.
          const waiting = [...this.players.values()].filter(
            (pl) => !pl.disconnected && (!pl.charId || (!pl.ready && pl.id !== this.hostId))
          );
          if (waiting.length) {
            this.sendTo(p.id, MSG.ERROR, { message: `Noch nicht bereit: ${waiting.map((w) => w.name).join(', ')}` });
            return;
          }
        }
        this.startMatch();
        break;
      }

      case MSG.PLAY_AGAIN: {
        if (playerId !== this.hostId) return;
        this.resetToLobby();
        break;
      }

      case MSG.INPUT_STATE: {
        if (this.phase !== 'playing') return;
        p.input = {
          f: Math.max(-1, Math.min(1, Number(msg.f) || 0)),
          r: Math.max(-1, Math.min(1, Number(msg.r) || 0)),
          sprint: Boolean(msg.sprint),
          crouch: Boolean(msg.crouch),
          yaw: Number.isFinite(msg.yaw) ? wrapAngle(msg.yaw) : p.yaw,
          pitch: Number.isFinite(msg.pitch) ? Math.max(-Math.PI / 2, Math.min(Math.PI / 2, msg.pitch)) : p.pitch,
        };
        p.yaw = p.input.yaw;
        p.pitch = p.input.pitch;
        p.crouching = p.input.crouch;
        if (typeof msg.flashlightOn === 'boolean') p.flashlightOn = msg.flashlightOn;
        if (typeof msg.voiceLevel === 'number') {
          p.voiceLevel = Math.max(0, Math.min(1, msg.voiceLevel));
        }
        if (typeof msg.talkingRadio === 'boolean') {
          const hasWalkie = p.slots.some((s) => s && s.itemId === 'walkie' && s.battery > 0);
          p.talkingRadio = msg.talkingRadio && (hasWalkie || p.inIntercom);
        }
        if (typeof msg.inCctv === 'boolean') p.inCctv = msg.inCctv && p.alive;
        if (typeof msg.inIntercom === 'boolean') p.inIntercom = msg.inIntercom && p.alive;
        break;
      }

      case MSG.SELECT_SLOT: {
        const idx = Number(msg.slot);
        if (Number.isInteger(idx) && idx >= 0 && idx < p.slots.length) p.activeSlot = idx;
        break;
      }

      case MSG.DROP_ITEM:
        this.dropActiveItem(p);
        break;

      case MSG.BUY_ITEM:
        this.buyItem(p, msg.itemId);
        break;

      case MSG.USE_ITEM:
        this.useActiveItem(p, msg);
        break;

      case MSG.SHOOT:
        this.handleShoot(p, msg);
        break;

      case MSG.RELOAD:
        this.handleReload(p);
        break;

      case MSG.HIDE_TOGGLE:
        this.toggleHiding(p, msg.spotId);
        break;

      case MSG.TOGGLE_LIGHT:
        this.toggleRoomLight(p, msg.switchId);
        break;

      case MSG.LOCKDOWN_BTN:
        this.triggerLockdownButton(p, msg.propId);
        break;

      case MSG.CHOOSE_BRANCH:
        if (this.pendingNextAct) {
          this.advanceToNextChapter(msg.branch === 'risk' ? 'risk' : 'stealth', p.name);
        }
        break;

      case MSG.INTERACT:
        this.handleInteract(p, msg);
        break;

      case MSG.SUBMIT_PUZZLE:
        this.handlePuzzleSubmit(p, msg);
        break;

      case MSG.POLAROID_UPLOAD:
        this.handlePolaroidUpload(p, msg);
        break;

      case MSG.GHOST_SPOOK:
        if (!p.alive) this.handleGhostSpook(p);
        break;

      case MSG.DILEMMA_CHOICE:
        this.handleDilemmaChoice(p, msg);
        break;

      case MSG.CHAT_MESSAGE: {
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 140) : '';
        if (!text || !cooldownOk(p, 'lastChatAt', CHAT_COOLDOWN_MS)) return;
        this.broadcast(MSG.CHAT_MESSAGE, {
          fromId: p.id,
          fromName: p.name,
          alive: p.alive,
          text,
        });
        break;
      }

      case MSG.VOICE_CLIP: {
        if (
          typeof msg.data === 'string' &&
          msg.data.length > 64 &&
          msg.data.length < 180000 &&
          /^[A-Za-z0-9+/]+={0,2}$/.test(msg.data) &&
          cooldownOk(p, 'lastVoiceClipAt', VOICE_CLIP_COOLDOWN_MS)
        ) {
          const entry = {
            fromId: p.id,
            fromName: p.name,
            mime: typeof msg.mime === 'string' && /^audio\/[a-z0-9.+-]+(;\s*codecs=[a-z0-9.,-]+)?$/i.test(msg.mime) ? msg.mime : 'audio/webm',
            data: msg.data,
          };
          this.voiceClips.push(entry);
          if (this.voiceClips.length > 10) this.voiceClips.shift();

          if (!this.voiceClipsByPlayer.has(p.id)) this.voiceClipsByPlayer.set(p.id, []);
          const list = this.voiceClipsByPlayer.get(p.id);
          list.push(entry);
          if (list.length > 3) list.shift();
        }
        break;
      }

      case MSG.WEBRTC_OFFER:
      case MSG.WEBRTC_ANSWER:
      case MSG.WEBRTC_ICE: {
        if (msg.targetId && this.sockets.has(msg.targetId)) {
          this.sendTo(msg.targetId, msg.type, {
            fromId: playerId,
            sdp: msg.sdp,
            candidate: msg.candidate,
          });
        }
        break;
      }
    }
  }

  startMatch() {
    clearFates(this);
    this.projectiles = [];
    this.phase = 'playing';
    this.elapsedSec = 0;
    this.initDoors();
    this.initCrates();
    this.manualLightsOff = {};
    this.droppedItems = [];
    this.saltPatches = [];
    this.flares = [];
    this.oilPuddles = [];
    this.civilians = [];
    this.polaroids = [];
    this.roomPower = {};
    this.globalBlackoutTimer = 0;
    this.alarmTimer = 0;
    this.pinkNightmareTimer = 0;
    this.pinkTriggeredAuto = false;
    this.dilemmaTimer = firstDilemmaDelay();
    this.activeDilemma = null;
    this.usedDilemmas.clear();
    this.ambientScareTimer = 28;
    this.bmovieTimer = 35;
    this.pendingBranchTimer = 0;
    this.pendingNextAct = null;
    this.branchMode = 'normal';
    this.voiceClips = [];
    this.voiceClipsByPlayer.clear();
    this.spellState = createSpellState();
    if (hasModifier(this, 'bloodMoon')) this.spellState.moon = MOON_PHASES.find((m) => m.id === 'blood');
    this.wallSpells = [];
    this.wallSpellIds.clear();
    this.forceFullState = true;

    this.quests = new QuestDirector(this.presetId, this.players.size);
    this.quests.initMainCampaign();
    this.quests.startAct(1);
    this.spawnCiviliansForAct(1);

    // Secret-tic props
    const tpRooms = ['room_101', 'san_hall', 'laundry', 'ward_a'];
    for (let i = 0; i < 3; i++) {
      const rm = tpRooms[i];
      const c = getRoomCenter(rm);
      this.quests.spawnProp({
        questId: 'secret_tp',
        persistent: true,
        kind: 'secret_tp',
        roomId: rm,
        pos: { x: c.x + (i - 1) * 1.1, y: c.y + 0.35, z: c.z },
        label: 'Verdächtig weiches Klopapier',
      });
    }
    const duckRoom = pick(['freezer', 'morgue', 'bell_tower', 'boiler']);
    const dc = getRoomCenter(duckRoom);
    this.quests.spawnProp({
      questId: 'secret_duck',
      persistent: true,
      kind: 'secret_duck',
      roomId: duckRoom,
      pos: { x: dc.x, y: dc.y + 0.35, z: dc.z },
      label: 'Die Goldene Quietsche-Ente',
    });

    // Starter desk gear + Campaign items (keys, fuel, spellbook)
    this.spawnDroppedItem('walkie', -1.6, 0.9, 1.8);
    this.spawnDroppedItem('polaroid', 1.4, 0.9, 1.8);
    this.spawnDroppedItem('emf', 0.2, 0.9, 1.8);
    this.spawnDroppedItem('pistol', -0.6, 0.9, 1.8);
    this.spawnDroppedItem('spellbook_chaos', 2.1, 0.9, 1.8);

    // Furnace, keys, fuel, barricades and traps differ every match.
    setupMatchVariety(this);
    spawnDog(this);
    this.cloneTimer = 150 + Math.random() * 90;

    this.entities = new EntityManager(this);
    this.entities.bigGroup = this.players.size >= BIG_GROUP;
    this.entities.syncForAct(1);

    const wallCount = rollWallCount(this.spellState);
    for (let i = 0; i < wallCount; i++) this.spawnWallSpell(false);
    const moonText = this.spellState.moon.text;
    const moonTimer = setTimeout(() => {
      if (this.phase === 'playing') this.broadcastFeed(moonText, 'important');
    }, 4000);
    moonTimer.unref?.();

    const shuffledTics = [...SECRET_TICS].sort(() => Math.random() - 0.5);
    let idx = 0;
    for (const p of this.players.values()) {
      const start = lobbySpot(idx, 7.2);
      p.x = start.x;
      p.y = 0;
      p.z = start.z;
      p.yaw = Math.PI;
      p.alive = true;
      p.hp = 100;
      p.stamina = 100;
      p.sanity = 100;
      p.coins = 50;
      p.score = 0;
      p.combo = 1;
      p.comboTimer = 0;
      p.activeSlot = 0;
      p.carryingQuestItems = [];
      p.carryingHeavyId = null;
      p.hidingSpotId = null;
      p.spottedWhileHiding = false;
      p.cursedHoldTimer = 0;
      p.blindTimer = 0;
      p.invertTimer = 0;
      p.screamTimer = 0;
      p.screamTick = 0;
      p.slowTimer = 0;
      this.clearPlayerMagic(p);
      p.stats = {
        loudSeconds: 0,
        damageTaken: 0,
        deaths: 0,
        revives: 0,
        doorsSlammed: 0,
        photosTaken: 0,
        questsHelped: 0,
        spooksDone: 0,
        coinsEarned: 0,
        teamCarrySec: 0,
        kills: 0,
        headshots: 0,
        civiliansSaved: 0,
        civiliansShot: 0,
        dilemmasBad: 0,
        babiesSaved: 0,
      };
      p.slots = this.starterSlots();
      const tic = shuffledTics[idx % shuffledTics.length];
      p.secretTic = tic;
      p.secretProgress = 0;
      p.secretDone = false;
      this.sendTo(p.id, MSG.SECRET_TIC, { tic, progress: 0, done: false });
      idx++;
    }
    for (const p of this.players.values()) applyCharacterAtStart(this, p);

    this.broadcastRoomState();
    this.broadcast(MSG.CHAPTER_BANNER, {
      act: 1,
      title: CHAPTER_TITLES[0],
      subtitle: 'Sucht Ausrüstung, nutzt Verstecke (E) und schaut auf die Schicht-Tafel (TAB)!',
    });
    this.broadcastSound('chapter_gong', 0, 0, 0, 100);
    this.broadcastBMovie('DIREKTOR', pick(BMOVIE_LINES.director), 0.72, 0.92);
    this.startLoop();
  }

  awardScore(p, basePoints, bumpCombo = false) {
    if (!p) return;
    if (bumpCombo) {
      p.combo = Math.min(5, (p.combo || 1) + 1);
      p.comboTimer = 7.0;
    } else if (p.comboTimer > 0) {
      p.comboTimer = Math.max(p.comboTimer, 4.5);
    }
    const mult = (p.combo || 1) * (this.branchMode === 'risk' ? 2 : 1);
    p.score = Math.max(0, (p.score || 0) + Math.round(basePoints * mult));
  }

  broadcastBMovie(speaker, text, voicePitch = 1.0, voiceRate = 1.0) {
    this.broadcast(MSG.BMOVIE_LINE, { speaker, text, voicePitch, voiceRate });
  }

  spawnCiviliansForAct(act) {
    const rooms = ['dining', 'san_hall', 'room_101', 'room_102', 'boiler', 'library', 'ballroom'];
    const count = act === 1 ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const rm = pick(rooms);
      const c = getRoomCenter(rm);
      this.civilians.push({
        id: `civ_${this.civSeq++}`,
        name: pick(GUEST_NAMES),
        roomId: rm,
        x: Number((c.x + (Math.random() - 0.5) * 2.2).toFixed(2)),
        y: c.y,
        z: Number((c.z + (Math.random() - 0.5) * 2.2).toFixed(2)),
        yaw: Math.random() * Math.PI * 2,
        plea: pick(BMOVIE_LINES.plea),
        state: 'panic',
        pleaCooldown: 4 + Math.random() * 6,
      });
    }
  }

  rescueCivilian(civ, rescuer) {
    if (!civ || civ.state !== 'panic') return;
    civ.state = 'saved';
    this.civilians = this.civilians.filter((c) => c.id !== civ.id);
    if (rescuer) {
      rescuer.coins += 60;
      rescuer.stats.coinsEarned += 60;
      rescuer.stats.civiliansSaved = (rescuer.stats.civiliansSaved || 0) + 1;
      rescuer.hp = Math.min(100, rescuer.hp + 25);
      this.awardScore(rescuer, 500, true);
    }
    const line = pick(BMOVIE_LINES.saved);
    this.broadcastSound('rescue_fanfare', civ.x, civ.y, civ.z, 20);
    this.broadcastBMovie(civ.name, line, 1.15, 1.12);
    this.broadcast(MSG.CIVILIAN_EVENT, {
      kind: 'saved',
      actorName: rescuer?.name || 'Die Crew',
      guestName: civ.name,
      deltaScore: 500,
    });
  }

  shootCivilian(civ, shooter) {
    if (!civ || civ.state !== 'panic') return;
    civ.state = 'shot';
    this.civilians = this.civilians.filter((c) => c.id !== civ.id);
    if (shooter) {
      shooter.hp = Math.max(5, shooter.hp - 15);
      shooter.score = Math.max(0, (shooter.score || 0) - 250);
      shooter.combo = 1;
      shooter.stats.civiliansShot = (shooter.stats.civiliansShot || 0) + 1;
    }
    const line = pick(BMOVIE_LINES.shot);
    this.broadcastSound('jumpscare', civ.x, civ.y, civ.z, 18);
    this.broadcastBMovie(civ.name, line, 1.25, 1.2);
    this.broadcast(MSG.CIVILIAN_EVENT, {
      kind: 'shot',
      actorName: shooter?.name || 'Jemand',
      guestName: civ.name,
      deltaScore: -250,
    });
    this.broadcastFeed(`${shooter?.name || 'Jemand'} hat ${civ.name} angeschossen! (-250 Pkt & -15 HP)`, 'danger');
  }

  tryRescueCivilianByCombat(entity, attacker) {
    const nearCiv = this.civilians.find(
      (c) => c.state === 'panic' && Math.hypot(c.x - entity.x, c.z - entity.z) < 6.5 && Math.abs(c.y - entity.y) < 2.0
    );
    if (nearCiv) this.rescueCivilian(nearCiv, attacker);
  }

  spawnDroppedItem(itemId, x, y, z) {
    const slot = this.makeSlot(itemId);
    if (!slot) return;
    this.droppedItems.push({
      id: `drop_${this.dropSeq++}`,
      ...slot,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(z.toFixed(2)),
    });
  }

  resetToLobby() {
    this.stopLoop();
    for (const pl of this.players.values()) pl.ready = false;
    clearFates(this);
    this.pets = [];
    this.phase = 'lobby';
    this.pinkNightmareTimer = 0;
    this.alarmTimer = 0;
    this.globalBlackoutTimer = 0;
    this.activeDilemma = null;
    this.civilians = [];
    for (const [pid, pl] of [...this.players.entries()]) {
      if (pl.disconnected) this.players.delete(pid);
    }
    if (!this.players.has(this.hostId)) {
      const first = this.players.keys().next();
      this.hostId = first.done ? null : first.value;
    }
    let idx = 0;
    for (const p of this.players.values()) {
      p.alive = true;
      p.hp = 100;
      p.sanity = 100;
      p.stamina = 100;
      p.hidingSpotId = null;
      const spot = lobbySpot(idx);
      p.x = spot.x;
      p.y = 0;
      p.z = spot.z;
      p.carryingHeavyId = null;
      p.carryingQuestItems = [];
      p.blindTimer = 0;
      p.invertTimer = 0;
      p.screamTimer = 0;
      p.slowTimer = 0;
      this.clearPlayerMagic(p);
      idx++;
    }
    this.broadcastRoomState();
  }

  startLoop() {
    this.stopLoop();
    this.tickHandle = setInterval(() => {
      try {
        this.tick();
      } catch (err) {
        // An uncaught error here would end the process and every room with it.
        // Log at most every 5 s so a recurring error cannot flood the log.
        const now = Date.now();
        if (!this.lastTickErrorAt || now - this.lastTickErrorAt > 5000) {
          this.lastTickErrorAt = now;
          console.error(`Room ${this.code}: tick failed:`, err?.stack || err);
        }
      }
    }, 1000 / TICK_RATE);
  }

  stopLoop() {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  tick() {
    if (this.phase !== 'playing') return;
    const dt = TICK_DT;
    this.elapsedSec += dt;

    if (this.globalBlackoutTimer > 0) this.globalBlackoutTimer = Math.max(0, this.globalBlackoutTimer - dt);
    if (this.alarmTimer > 0) this.alarmTimer = Math.max(0, this.alarmTimer - dt);
    updateFates(this, dt);
    if (this.pinkNightmareTimer > 0) {
      this.pinkNightmareTimer = Math.max(0, this.pinkNightmareTimer - dt);
      if (this.pinkNightmareTimer <= 0) {
        this.broadcast(MSG.PINK_NIGHTMARE, { active: false, duration: 0 });
        this.broadcastFeed('Der rosa Spuk verzieht sich wieder… fürs Erste.', 'info');
      }
    }
    if (!this.pinkTriggeredAuto && this.quests.act >= 2 && this.elapsedSec > 110) {
      this.pinkTriggeredAuto = true;
      this.startPinkNightmare(36);
    }

    for (const rm of Object.keys(this.roomPower)) {
      if (this.roomPower[rm] > 0) this.roomPower[rm] = Math.max(0, this.roomPower[rm] - dt);
    }

    // Unlock temporary lockdown doors when timer expires
    const nowMs = Date.now();
    for (const dState of Object.values(this.doorsState)) {
      if (dState.lockdownUntil && nowMs >= dState.lockdownUntil) {
        dState.lockdownUntil = 0;
        // A barricade stays shut even after an emergency lockdown ends.
        if (!(dState.barricade > 0)) dState.locked = false;
      }
    }

    this.saltPatches = this.saltPatches.filter((s) => s.charges > 0);

    // Decay flares & oil puddles
    for (let i = this.flares.length - 1; i >= 0; i--) {
      this.flares[i].ttl -= dt;
      if (this.flares[i].ttl <= 0) this.flares.splice(i, 1);
    }
    for (let i = this.oilPuddles.length - 1; i >= 0; i--) {
      this.oilPuddles[i].ttl -= dt;
      if (this.oilPuddles[i].ttl <= 0) this.oilPuddles.splice(i, 1);
    }

    // Random ambient scare director & B-Movie Director monologues
    this.ambientScareTimer -= dt;
    if (this.ambientScareTimer <= 0) {
      this.ambientScareTimer = 26 + Math.random() * 18;
      this.triggerAmbientScare();
    }

    this.bmovieTimer -= dt;
    if (this.bmovieTimer <= 0) {
      this.bmovieTimer = 42 + Math.random() * 20;
      this.broadcastBMovie('DIREKTOR', pick(BMOVIE_LINES.director), 0.72, 0.92);
    }

    // Chaotic Moral Dilemmas / Decisions director!
    if (this.activeDilemma) {
      const targetPl = this.players.get(this.activeDilemma.playerId);
      if (nowMs >= this.activeDilemma.expiresAt || !targetPl || targetPl.disconnected || !targetPl.alive) {
        const cur = this.activeDilemma;
        this.activeDilemma = null;
        if (targetPl) {
          const fallbackOpt = cur.dilemma.options[cur.dilemma.options.length - 1];
          resolveDilemma(this, targetPl, cur.id, fallbackOpt.id);
        }
      }
    } else {
      this.dilemmaTimer -= dt;
      if (this.dilemmaTimer <= 0) {
        this.dilemmaTimer = nextDilemmaDelay();
        this.triggerRandomDilemma();
      }
    }

    // Panicked hotel guests waving & shouting pleas when a player is nearby
    for (const civ of this.civilians) {
      civ.pleaCooldown -= dt;
      if (civ.pleaCooldown <= 0) {
        civ.pleaCooldown = 14 + Math.random() * 10;
        const near = [...this.players.values()].some(
          (pl) => pl.alive && Math.hypot(pl.x - civ.x, pl.z - civ.z) < 11 && Math.abs(pl.y - civ.y) < 2.2
        );
        if (near) {
          this.broadcastBMovie(civ.name, civ.plea, 1.18, 1.12);
        }
      }
    }

    // Pending Chapter Branching Route countdown
    if (this.pendingNextAct && this.pendingBranchTimer > 0) {
      this.pendingBranchTimer -= dt;
      if (this.pendingBranchTimer <= 0) {
        this.advanceToNextChapter(Math.random() < 0.5 ? 'risk' : 'stealth', 'Zeitablauf');
      }
    }

    // Quest timers
    for (const q of this.quests.activeQuests) {
      if (typeof q.timeLeft === 'number' && q.timeLeft > 0) {
        q.timeLeft -= dt;
        if (q.timeLeft <= 0) {
          q.timeLeft = 0;
          this.globalBlackoutTimer = 14;
          this.broadcastFeed('Niemand ist ans Telefon gegangen – Stromschwankung im ganzen Haus!', 'warn');
          this.quests.removeQuestProps(q.id);
          this.quests.activeQuests = this.quests.activeQuests.filter((aq) => aq.id !== q.id);
          break;
        }
      }
    }

    for (const p of this.players.values()) {
      if (p.disconnected) continue;
      this.updatePlayer(p, dt);
    }

    // Heavy relic carrier sync
    for (const prop of this.quests.props) {
      if (prop.kind === 'heavy_relic' && prop.carriers && prop.carriers.length > 0) {
        prop.carriers = prop.carriers.filter((cid) => {
          const cp = this.players.get(cid);
          return cp && cp.alive && !cp.hidingSpotId && Math.hypot(cp.x - prop.pos.x, cp.z - prop.pos.z) < 3.4;
        });
        if (prop.carriers.length > 0) {
          let ax = 0, ay = 0, az = 0;
          for (const cid of prop.carriers) {
            const cp = this.players.get(cid);
            ax += cp.x;
            ay += cp.y;
            az += cp.z;
          }
          prop.pos.x = ax / prop.carriers.length;
          prop.pos.y = ay / prop.carriers.length + 0.55;
          prop.pos.z = az / prop.carriers.length;
          if (prop.carriers.length >= 2) {
            for (const cid of prop.carriers) {
              const cp = this.players.get(cid);
              if (cp) cp.stats.teamCarrySec += dt;
            }
          }
          // The cursed corpse groans while it is carried and draws monsters in.
          if (prop.isCorpse) {
            prop.groanTimer = (prop.groanTimer ?? 6) - dt;
            if (prop.groanTimer <= 0) {
              prop.groanTimer = 9 + Math.random() * 6;
              this.entities.emitNoise(prop.pos.x, prop.pos.y, prop.pos.z, 30, 1.6, prop.carriers[0]);
              this.broadcastSound('whisper_mimic', prop.pos.x, prop.pos.y, prop.pos.z, 24);
            }
          }
          const rm = getRoomAt(prop.pos.x, prop.pos.y, prop.pos.z);
          if (!prop.isCorpse && rm && rm.id === 'lobby' && prop.pos.z < 5.0) {
            prop.carriers.forEach((cid) => {
              const cp = this.players.get(cid);
              if (cp) cp.carryingHeavyId = null;
            });
            prop.carriers = [];
            this.completeQuestById(prop.questId, prop.id);
          }
        }
      }
    }

    this.updateProjectiles(dt);
    this.updateTraps(dt);
    updatePets(this, dt);
    this.updateClones(dt);

    this.entities.update(
      dt,
      [...this.players.values()],
      this.doorsState,
      this.saltPatches,
      this.flares,
      this.oilPuddles
    );

    const connected = [...this.players.values()].filter((p) => !p.disconnected);
    const anyAlive = connected.some((p) => p.alive);
    if (!anyAlive && connected.length > 0) {
      this.endMatch(false, 'Die gesamte Nachtschicht wurde übernommen.');
      return;
    }

    this.broadcastWorldState();
  }

  triggerAmbientScare() {
    const candidates = [...this.players.values()].filter((p) => {
      if (!p.alive || p.hidingSpotId) return false;
      const rm = getRoomAt(p.x, p.y, p.z);
      return rm && rm.id !== 'lobby';
    });
    if (candidates.length === 0) return;
    const p = pick(candidates);
    const kind = pick(['whisper_behind', 'fake_footsteps', 'light_flicker']);
    if (kind === 'whisper_behind') {
      this.sendTo(p.id, MSG.SOUND_EVENT, {
        sound: 'whisper_mimic',
        x: p.x + Math.sin(p.yaw) * 2.2,
        y: p.y,
        z: p.z + Math.cos(p.yaw) * 2.2,
        radius: 10,
      });
    } else if (kind === 'fake_footsteps') {
      this.sendTo(p.id, MSG.SOUND_EVENT, {
        sound: 'door_slam',
        x: p.x + (Math.random() - 0.5) * 6,
        y: p.y,
        z: p.z + (Math.random() - 0.5) * 6,
        radius: 14,
      });
    } else {
      const rm = getRoomAt(p.x, p.y, p.z);
      if (rm) this.roomPower[rm.id] = 4.0;
    }
  }

  triggerRandomDilemma(forcedPlayer = null, forcedDilemmaId = null) {
    if (this.activeDilemma) return null;
    const candidates = [...this.players.values()].filter((pl) => pl.alive && !pl.disconnected && !pl.hidingSpotId);
    const target = forcedPlayer || (candidates.length > 0 ? pick(candidates) : null);
    if (!target) return null;

    let pool = DILEMMAS.filter((d) => !this.usedDilemmas.has(d.id));
    if (pool.length === 0) {
      this.usedDilemmas.clear();
      pool = DILEMMAS;
    }
    const dilemma = forcedDilemmaId ? DILEMMAS.find((d) => d.id === forcedDilemmaId) || pick(pool) : pick(pool);
    this.usedDilemmas.add(dilemma.id);

    const timeoutSec = dilemma.timeoutSec || 18;
    this.activeDilemma = {
      id: dilemma.id,
      playerId: target.id,
      expiresAt: Date.now() + timeoutSec * 1000,
      dilemma,
    };

    this.sendTo(target.id, MSG.DILEMMA_PROMPT, {
      id: dilemma.id,
      portrait: dilemma.portrait,
      title: dilemma.title,
      prompt: dilemma.prompt,
      timeoutSec,
      options: dilemma.options,
    });
    this.broadcastSound('dilemma_gong', target.x, target.y, target.z, 60);
    this.broadcastFeed(`SCHICKSALSFRAGE: ${target.name} muss in ${timeoutSec}s eine Entscheidung treffen!`, 'important');
    return dilemma;
  }

  handleDilemmaChoice(p, msg) {
    if (!this.activeDilemma) return;
    if (this.activeDilemma.playerId !== p.id || this.activeDilemma.id !== msg.dilemmaId) return;
    const dId = this.activeDilemma.id;
    this.activeDilemma = null;
    resolveDilemma(this, p, dId, msg.choiceId);
  }

  updatePlayer(p, dt) {
    if (p.oilSlipTimer > 0) p.oilSlipTimer = Math.max(0, p.oilSlipTimer - dt);
    if (p.speedBoostTimer > 0) p.speedBoostTimer = Math.max(0, p.speedBoostTimer - dt);
    if (p.blindTimer > 0) p.blindTimer = Math.max(0, p.blindTimer - dt);
    if (p.invertTimer > 0) p.invertTimer = Math.max(0, p.invertTimer - dt);
    if (p.screamTimer > 0) p.screamTimer = Math.max(0, p.screamTimer - dt);
    if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);
    this.updatePlayerMagic(p, dt);
    updateSkills(this, p, dt);
    if (p.comboTimer > 0) {
      p.comboTimer = Math.max(0, p.comboTimer - dt);
      if (p.comboTimer <= 0) p.combo = 1;
    }

    // Loud involuntary squeaks/screams curse
    if (p.alive && p.screamTimer > 0) {
      p.screamTick = (p.screamTick || 0) + dt;
      if (p.screamTick >= 5.0) {
        p.screamTick = 0;
        this.entities.emitNoise(p.x, p.y, p.z, 22, 1.5, p.id);
        this.broadcastSound('squeak', p.x, p.y, p.z, 20);
      }
    }

    // If hiding inside a locker/bed, player stays stationary inside spot
    if (p.hidingSpotId) {
      p.sprinting = false;
      p.flashlightOn = false;
      p.stamina = Math.min(100, p.stamina + 18 * dt);
      if (p.voiceLevel > 0.35) p.stats.loudSeconds += dt;
      return;
    }

    const inp = p.input;
    const forward = p.invertTimer > 0 ? -inp.f : inp.f;
    const strafe = p.invertTimer > 0 ? -inp.r : inp.r;
    const moving = Math.abs(forward) > 0.05 || Math.abs(strafe) > 0.05;

    let speed = MOVE_SPEED;
    if (!p.alive) {
      speed = GHOST_SPEED;
      p.sprinting = false;
    } else if (p.carryingHeavyId) {
      const prop = this.quests.props.find((pr) => pr.id === p.carryingHeavyId);
      const count = prop && prop.carriers ? prop.carriers.length : 1;
      speed = count >= 2 ? HEAVY_DUO_SPEED : HEAVY_SOLO_SPEED;
      p.sprinting = false;
    } else if (inp.crouch) {
      speed = CROUCH_SPEED;
      p.sprinting = false;
    } else if (inp.sprint && moving && p.stamina > 3) {
      speed = SPRINT_SPEED;
      p.sprinting = true;
      p.stamina = Math.max(0, p.stamina - 22 * dt);
    } else {
      p.sprinting = false;
      p.stamina = Math.min(100, p.stamina + 16 * dt * (hasPerk(p, 'stamina') ? 1.4 : 1));
    }

    if (p.oilSlipTimer > 0) speed *= 0.4;
    if (p.slowTimer > 0) speed *= 0.52;
    if (p.speedBoostTimer > 0) speed *= 1.65;
    if (p.isRat && p.alive) speed *= 1.2;
    if (p.trappedTimer > 0) {
      p.trappedTimer = Math.max(0, p.trappedTimer - dt);
      speed = 0;
    }

    if (moving) {
      const sin = Math.sin(p.yaw);
      const cos = Math.cos(p.yaw);
      const dirX = -sin * forward + cos * strafe;
      const dirZ = -cos * forward - sin * strafe;
      const len = Math.hypot(dirX, dirZ) || 1;
      const nx = p.x + (dirX / len) * speed * dt;
      const nz = p.z + (dirZ / len) * speed * dt;
      const res = resolveMovement(p.x, p.y, p.z, nx, nz, p.alive ? this.doorsState : {}, p.alive ? 0.36 : 0.25);
      p.x = res.x;
      p.y = res.y;
      p.z = res.z;
    }

    // Fart curse (fate): every few seconds, audible to everyone near, and to monsters.
    if (p.alive && hasFate(this, p, 'fart')) {
      p.fartTimer = (p.fartTimer ?? 3) - dt;
      if (p.fartTimer <= 0) {
        p.fartTimer = 5 + Math.random() * 5;
        this.broadcastSound('fart', p.x, p.y, p.z, 16, { pitch: 0.7 + Math.random() * 0.8 });
        this.entities.emitNoise(p.x, p.y, p.z, 11, 0.9, p.id);
      }
    }

    this.checkTraps(p);

    // Squeaky shoes (fate): every few steps a squeak that everyone nearby hears.
    if (p.alive && moving && hasFate(this, p, 'squeaky')) {
      p.squeakTick = (p.squeakTick || 0) + dt;
      if (p.squeakTick >= (p.sprinting ? 0.38 : 0.55)) {
        p.squeakTick = 0;
        this.broadcastSound('squeak', p.x, p.y, p.z, 14);
        this.entities.emitNoise(p.x, p.y, p.z, 7, 0.6, p.id);
      }
    }

    // Check oil puddle slip for living players
    if (p.alive && p.oilSlipTimer <= 0 && moving && p.charId !== 'reinigung') {
      const oil = this.oilPuddles.find(
        (o) => Math.hypot(o.x - p.x, o.z - p.z) < 1.1 && Math.abs(o.y - p.y) < 1.4
      );
      if (oil) {
        p.oilSlipTimer = 2.6;
        this.broadcastSound('oil_slip', p.x, p.y, p.z, 12);
        this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Ausrutscher auf der Ölpfütze!', level: 'warn' });
      }
    }

    // Cursed music box ticking while carried
    if (p.alive && p.slots.some((s) => s && s.itemId === 'cursed_box')) {
      p.cursedHoldTimer += dt;
      if (p.cursedHoldTimer >= 22) {
        p.cursedHoldTimer = 0;
        this.triggerCursedBox(p);
      }
    }

    const active = p.slots[p.activeSlot];
    if (p.alive && p.flashlightOn && active && (active.itemId === 'flashlight' || active.itemId === 'turbo_lamp')) {
      const drain = active.itemId === 'turbo_lamp' ? 0.55 : 0.9;
      active.battery = Math.max(0, active.battery - drain * dt);
    }
    if (p.alive && active && active.itemId === 'emf' && active.battery > 0) {
      active.battery = Math.max(0, active.battery - 0.6 * dt);
    }

    if (p.voiceLevel > 0.35) p.stats.loudSeconds += dt;
    if (p.alive) {
      const curRoom = getRoomAt(p.x, p.y, p.z);
      const inDark =
        !p.flashlightOn ||
        this.globalBlackoutTimer > 0 ||
        (curRoom && ((this.roomPower[curRoom.id] || 0) > 0 || this.manualLightsOff[curRoom.id]));
      const nearEnt = this.entities.entities.some(
        (e) => e.hp > 0 && Math.hypot(e.x - p.x, (e.y - p.y) * 1.4, e.z - p.z) < 7.5
      );
      if (nearEnt) p.sanity = Math.max(0, p.sanity - 3.6 * dt);
      else if (curRoom && curRoom.id === 'lobby' && !inDark) p.sanity = Math.min(100, p.sanity + 4.5 * dt);
      else if (inDark) p.sanity = Math.max(10, p.sanity - 0.9 * dt);

      if (p.secretTic && !p.secretDone) {
        if (p.secretTic.id === 'secret_dark_walker' && !p.flashlightOn && moving) this.advanceSecretTic(p, dt);
        if (p.secretTic.id === 'secret_tinfoil' && curRoom && curRoom.floor === 0) this.advanceSecretTic(p, dt);
        if (p.secretTic.id === 'secret_security_chill' && p.inCctv) this.advanceSecretTic(p, dt);
        if (p.secretTic.id === 'secret_walkie_dare' && p.talkingRadio && nearEnt) this.advanceSecretTic(p, 1);
      }
    }
  }

  toggleHiding(p, spotId) {
    if (!p.alive) return;
    if (p.hidingSpotId) {
      const cur = HIDING_SPOTS.find((h) => h.id === p.hidingSpotId);
      p.hidingSpotId = null;
      p.spottedWhileHiding = false;
      if (cur) {
        p.x = cur.exitPos[0];
        p.y = cur.exitPos[1];
        p.z = cur.exitPos[2];
      }
      this.broadcastSound('locker_creak', p.x, p.y, p.z, 10);
      return;
    }

    const spot = HIDING_SPOTS.find((h) => h.id === spotId);
    if (!spot) return;
    const occupied = [...this.players.values()].some((o) => o.hidingSpotId === spot.id);
    if (occupied) {
      this.sendTo(p.id, MSG.ERROR, { message: 'In diesem Versteck sitzt schon jemand!' });
      return;
    }
    if (Math.hypot(spot.pos[0] - p.x, spot.pos[2] - p.z) > 3.8) return;

    // Check if an active monster saw them dive into the locker
    const spotted = this.entities.entities.some(
      (e) =>
        e.hp > 0 &&
        Math.hypot(e.x - p.x, (e.y - p.y) * 1.4, e.z - p.z) < 6.5 &&
        hasLineOfSight(e, p, this.doorsState)
    );

    p.hidingSpotId = spot.id;
    p.spottedWhileHiding = spotted;
    p.x = spot.pos[0];
    p.y = spot.pos[1];
    p.z = spot.pos[2];
    p.yaw = spot.peekYaw;
    p.flashlightOn = false;
    this.broadcastSound('locker_creak', p.x, p.y, p.z, 10);
    if (spotted) {
      this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Oh nein – es hat gesehen, wie du dich versteckt hast!', level: 'danger' });
    }
  }

  toggleRoomLight(p, switchId) {
    if (!p.alive) return;
    const sw = LIGHT_SWITCHES.find((s) => s.id === switchId);
    if (!sw) return;
    this.manualLightsOff[sw.roomId] = !this.manualLightsOff[sw.roomId];
    this.broadcastSound('beep', sw.pos[0], sw.pos[1], sw.pos[2], 8);
  }

  triggerLockdownButton(p, propId) {
    if (!p.alive) return;
    const sp = SCARE_PROPS.find((s) => s.id === propId && s.kind === 'lockdown_btn');
    if (!sp) return;
    const now = Date.now();
    let count = 0;
    for (const d of DOORWAYS) {
      if (d.type !== 'door') continue;
      const ra = ROOM_MAP[d.a];
      const rb = ROOM_MAP[d.b];
      if ((ra && ra.id === sp.roomId) || (rb && rb.id === sp.roomId)) {
        this.doorsState[d.id].open = false;
        this.doorsState[d.id].locked = true;
        this.doorsState[d.id].lockdownUntil = now + 10000;
        count++;
      }
    }
    this.broadcastSound('door_slam', sp.pos[0], sp.pos[1], sp.pos[2], 20);
    this.broadcastFeed(`NOT-SCHOTT ausgelöst (${ROOM_MAP[sp.roomId]?.name}) — ${count} Türen für 10s verriegelt!`, 'warn');
  }

  handleReload(p) {
    if (p.isRat) return this.ratRefuse(p);
    if (!p.alive) return;
    const slot = p.slots[p.activeSlot];
    if (!slot) return;
    const def = ITEMS[slot.itemId];
    if (!def || !def.isWeapon || def.isMelee) return;
    const needed = def.magSize - (slot.ammo || 0);
    if (needed <= 0 || (slot.reserve || 0) <= 0) {
      this.sendTo(p.id, MSG.SOUND_EVENT, { sound: 'empty_click', x: p.x, y: p.y, z: p.z, radius: 6 });
      return;
    }
    const take = Math.min(needed, slot.reserve);
    slot.ammo += take;
    slot.reserve -= take;
    this.broadcastSound('reload_click', p.x, p.y, p.z, 10);
  }

  handleShoot(p, msg) {
    if (p.isRat) return this.ratRefuse(p);
    if (!p.alive || p.hidingSpotId) return;
    const slot = p.slots[p.activeSlot];
    if (!slot) return;
    const def = ITEMS[slot.itemId];
    if (!def || !def.isWeapon) return;

    const now = Date.now();
    if (now - p.lastShotAt < (def.fireRate || 0.3) * 1000 * 0.85) return;
    p.lastShotAt = now;

    if (!def.isMelee) {
      if ((slot.ammo || 0) <= 0) {
        this.sendTo(p.id, MSG.SOUND_EVENT, { sound: 'empty_click', x: p.x, y: p.y, z: p.z, radius: 6 });
        this.sendTo(p.id, MSG.HIT_FEEDBACK, { empty: true });
        return;
      }
      slot.ammo -= 1;
    }

    const ox = Number.isFinite(msg.ox) ? msg.ox : p.x;
    const oy = Number.isFinite(msg.oy) ? msg.oy : p.y + 1.55;
    const oz = Number.isFinite(msg.oz) ? msg.oz : p.z;
    const dx = Number(msg.dx) || -Math.sin(p.yaw);
    const dy = Number(msg.dy) || 0;
    const dz = Number(msg.dz) || -Math.cos(p.yaw);
    const len = Math.hypot(dx, dy, dz) || 1;
    const ndx = dx / len, ndy = dy / len, ndz = dz / len;

    const sndMap = {
      pistol: 'pistol_shot',
      shotgun: 'shotgun_shot',
      flare_gun: 'flare_shot',
      taser: 'taser_zap',
      axe: 'axe_swing',
    };
    this.broadcastSound(sndMap[def.id] || 'pistol_shot', p.x, p.y, p.z, def.noise || 20);
    this.entities.emitNoise(p.x, p.y, p.z, def.noise || 20, 1.5, p.id);

    const range = def.range || 24;
    const shooterEye = { x: ox, y: oy, z: oz };

    // 1. Check breakable crates
    for (const c of this.cratesState) {
      if (c.broken) continue;
      if (!hasLineOfSight(shooterEye, { x: c.pos[0], y: c.pos[1] + 0.5, z: c.pos[2] }, this.doorsState)) continue;
      const hitDist = rayHitsSphere(ox, oy, oz, ndx, ndy, ndz, c.pos[0], c.pos[1] + 0.5, c.pos[2], 0.72, range);
      if (hitDist !== null) {
        this.breakCrate(p, c);
        this.sendTo(p.id, MSG.HIT_FEEDBACK, { crit: false, crate: true });
        return;
      }
    }

    // 1b. Check breachable Crypt wall (d_laun_secret) with heavy weapons / axe
    if ((def.id === 'axe' || def.id === 'shotgun' || def.id === 'flare_gun') && this.doorsState['d_laun_secret']?.locked) {
      const wallTarget = { x: -16, y: -4.5 + 1.5, z: -17.4 };
      const distWall = Math.hypot(ox - (-16), oy - (-4.5 + 1.5), oz - (-18));
      if (
        Math.abs(oy - (-4.5 + 1.5)) < 2.2 &&
        distWall < (def.range || 10) &&
        hasLineOfSight(shooterEye, wallTarget, this.doorsState)
      ) {
        const wallHit = rayHitsSphere(ox, oy, oz, ndx, ndy, ndz, -16, -4.5 + 1.3, -18, 1.3, def.range || 10);
        if (wallHit !== null) {
          this.breachSecretWall(p);
          this.sendTo(p.id, MSG.HIT_FEEDBACK, { crit: true, crate: true });
          return;
        }
      }
    }

    // 2. Check shootable infected_node quest props
    for (const pr of this.quests.props) {
      if (pr.completed || pr.kind !== 'infected_node') continue;
      if (!hasLineOfSight(shooterEye, pr.pos, this.doorsState)) continue;
      const hitDist = rayHitsSphere(ox, oy, oz, ndx, ndy, ndz, pr.pos.x, pr.pos.y, pr.pos.z, 0.7, range);
      if (hitDist !== null) {
        pr.completed = true;
        this.broadcastSound('crate_smash', pr.pos.x, pr.pos.y, pr.pos.z, 14);
        this.advanceQuest(pr.questId, 1, p);
        this.sendTo(p.id, MSG.HIT_FEEDBACK, { crit: true });
        return;
      }
    }

    // 3. Check entities (Head weak-point first, then torso) with wall-occlusion
    let hitBest = null;
    let hitDistBest = range;
    let isHeadBest = false;

    for (const e of this.entities.entities) {
      if (e.hp <= 0) continue;
      if (!hasLineOfSight(shooterEye, { x: e.x, y: e.y + 1.0, z: e.z }, this.doorsState)) continue;
      const headH = e.type === 'puppe' ? 0.95 : 1.85;
      const headDist = rayHitsSphere(ox, oy, oz, ndx, ndy, ndz, e.x, e.y + headH, e.z, 0.42, range);
      if (headDist !== null && headDist < hitDistBest) {
        hitBest = e;
        hitDistBest = headDist;
        isHeadBest = true;
        continue;
      }
      const bodyDist = rayHitsSphere(ox, oy, oz, ndx, ndy, ndz, e.x, e.y + 0.95, e.z, 0.62, range);
      if (bodyDist !== null && bodyDist < hitDistBest) {
        hitBest = e;
        hitDistBest = bodyDist;
        isHeadBest = false;
      }
    }

    if (hitBest) {
      const res = this.entities.damageEntity(hitBest, def.damage, isHeadBest, p, {
        headshotMult: def.headshotMult,
        knockback: def.knockback,
        stunSec: def.stunSec,
      });
      if (res.killed) p.stats.kills += 1;
      if (def.spawnsFlare) {
        this.flares.push({ id: `fl_${this.flareSeq++}`, x: hitBest.x, y: hitBest.y + 0.3, z: hitBest.z, ttl: 12 });
      }
      if (isHeadBest) {
        this.sendTo(p.id, MSG.SOUND_EVENT, { sound: 'hit_crit', x: p.x, y: p.y, z: p.z, radius: 6 });
      }
      this.sendTo(p.id, MSG.HIT_FEEDBACK, {
        crit: isHeadBest,
        killed: res.killed,
        dmg: res.dmg,
        entityType: hitBest.type,
        bossHp: hitBest.boss ? hitBest.hp : null,
        bossMaxHp: hitBest.boss ? hitBest.maxHp : null,
        bossTitle: hitBest.boss ? hitBest.title : null,
      });
      return;
    }

    // 4. Flare spawn on wall/floor travel if nothing hit
    if (def.spawnsFlare) {
      const fx = ox + ndx * 8;
      const fz = oz + ndz * 8;
      this.flares.push({ id: `fl_${this.flareSeq++}`, x: fx, y: p.y + 0.2, z: fz, ttl: 12 });
    }

    // 5. Check panicked hotel guests (HOTD2 accidental civilian shoot blame!)
    for (const civ of this.civilians) {
      if (civ.state !== 'panic') continue;
      if (!hasLineOfSight(shooterEye, { x: civ.x, y: civ.y + 1.0, z: civ.z }, this.doorsState)) continue;
      const hitCiv = rayHitsSphere(ox, oy, oz, ndx, ndy, ndz, civ.x, civ.y + 1.1, civ.z, 0.55, range);
      if (hitCiv !== null) {
        this.shootCivilian(civ, p);
        this.sendTo(p.id, MSG.HIT_FEEDBACK, { crit: false });
        return;
      }
    }

    // 6. Friendly fire check for chaotic weapons (shotgun / taser / flare_gun / axe)
    if (def.friendlyDmg > 0) {
      for (const other of this.players.values()) {
        if (other.id === p.id || !other.alive || other.disconnected) continue;
        if (!hasLineOfSight(shooterEye, { x: other.x, y: other.y + 1.0, z: other.z }, this.doorsState)) continue;
        const fd = rayHitsSphere(ox, oy, oz, ndx, ndy, ndz, other.x, other.y + 1.1, other.z, 0.5, range);
        if (fd !== null) {
          other.hp = Math.max(1, other.hp - def.friendlyDmg);
          this.sendTo(other.id, MSG.EVENT_FEED, {
            text: `AUTSCH! ${p.name} hat dich mit ${def.name} erwischt!`,
            level: 'danger',
          });
          this.sendTo(p.id, MSG.HIT_FEEDBACK, { crit: false });
          break;
        }
      }
    }
  }

  breakCrate(p, crate) {
    if (crate.broken) return;
    crate.broken = true;
    this.broadcastSound('crate_smash', crate.pos[0], crate.pos[1], crate.pos[2], 16);
    if (crate.isMimic) {
      this.sendTo(p.id, MSG.SCARE_EVENT, { kind: 'crate_mimic' });
      this.broadcastSound('jumpscare', crate.pos[0], crate.pos[1], crate.pos[2], 18);
      this.entities.spawnRunnerNear({ x: crate.pos[0], y: crate.pos[1], z: crate.pos[2] });
      this.broadcastFeed('FALLE! Aus der Kiste springt ein Kreischer!', 'danger');
      return;
    }
    if (crate.loot) {
      this.spawnDroppedItem(crate.loot, crate.pos[0], crate.pos[1] + 0.25, crate.pos[2]);
      const def = ITEMS[crate.loot];
      if (def?.cursed) {
        this.sendTo(p.id, MSG.EVENT_FEED, {
          text: `Gefunden: ${def.name} (Sieht… ungesund für die Gruppe aus!)`,
          level: 'warn',
        });
      } else {
        this.sendTo(p.id, MSG.EVENT_FEED, { text: `Kiste geöffnet: ${def?.name || crate.loot}`, level: 'good' });
      }
    }
  }

  triggerCursedBox(p) {
    this.broadcastSound('music_box', p.x, p.y, p.z, 26);
    this.globalBlackoutTimer = 12;
    this.entities.spawnRunnerNear({ x: p.x, y: p.y, z: p.z });
    for (const pl of this.players.values()) {
      if (pl.alive) pl.sanity = Math.max(5, pl.sanity - 15);
    }
    this.broadcastFeed('Die Verfluchte Spieluhr spielt… STROMAUSFALL & JAGD!', 'danger');
  }

  advanceSecretTic(p, amount) {
    if (!p.secretTic || p.secretDone) return;
    p.secretProgress += amount;
    if (p.secretProgress >= p.secretTic.target) {
      p.secretProgress = p.secretTic.target;
      p.secretDone = true;
      p.coins += p.secretTic.reward;
      p.stats.coinsEarned += p.secretTic.reward;
      this.sendTo(p.id, MSG.SECRET_TIC, { tic: p.secretTic, progress: p.secretProgress, done: true });
      this.sendTo(p.id, MSG.EVENT_FEED, {
        text: `Geheime Macke erfüllt! +${p.secretTic.reward} Trinkgeld-Münzen`,
        level: 'good',
      });
    }
  }

  damagePlayer(p, rawDmg, entity, opts = {}) {
    if (!p.alive) return;
    const dmg = Math.round(rawDmg * difficultyOf(this).enemyDmg * (hasPerk(p, 'tough') ? 0.85 : 1));
    p.hp = Math.max(0, p.hp - dmg);
    p.sanity = Math.max(0, p.sanity - (opts.ranged ? 6 : 15));
    p.stats.damageTaken += dmg;

    if (opts.ranged) {
      // A thrown weapon: no full-screen jumpscare, just a hit.
      this.sendTo(p.id, MSG.EVENT_FEED, { text: `Getroffen von ${opts.label}! -${dmg} HP`, level: 'danger' });
      this.broadcastSound('hit_crit', p.x, p.y, p.z, 12);
    } else {
      this.sendTo(p.id, MSG.JUMPSCARE, { entityType: entity.type, hp: p.hp });
      this.broadcastSound('jumpscare', p.x, p.y, p.z, 18, { entityType: entity.type });
    }

    if (p.hp <= 0) this.handlePlayerDeath(p);
  }

  // Archiv sees what kind of spell sits on each book page.
  withPageHints(slot) {
    if (!slot?.pages || !this.spellState) return slot;
    const pageKinds = slot.pages.map((name) => getSpellKind(this.spellState.idByName[name]));
    return { ...slot, pageKinds };
  }

  // ---------------------------------------------------------- teleporter
  // mode 'pull': bring another living player to you. mode 'random': fling
  // yourself to a random open room. Each use costs one charge.
  useTeleporter(p, slot, msg) {
    const mode = msg?.mode === 'pull' ? 'pull' : msg?.mode === 'random' ? 'random' : null;
    if (!mode) return;
    let target = null;
    if (mode === 'pull') {
      target = this.players.get(msg.targetId);
      if (!target || target.id === p.id || !target.alive || target.disconnected) {
        this.sendTo(p.id, MSG.ERROR, { message: 'Diese Person kann der Teleporter gerade nicht greifen.' });
        return;
      }
    }
    slot.charges = (slot.charges ?? 1) - 1;
    if (slot.charges <= 0) p.slots[p.slots.indexOf(slot)] = null;

    const dropCarry = (pl) => {
      if (!pl.carryingHeavyId) return;
      const prop = this.quests.props.find((pr) => pr.id === pl.carryingHeavyId);
      if (prop?.carriers) prop.carriers = prop.carriers.filter((c) => c !== pl.id);
      pl.carryingHeavyId = null;
    };

    if (mode === 'pull') {
      dropCarry(target);
      target.hidingSpotId = null;
      this.broadcastSound('teleport', target.x, target.y, target.z, 18);
      // Land just in front of the user, but never inside a wall.
      const fx = p.x - Math.sin(p.yaw) * 1.2;
      const fz = p.z - Math.cos(p.yaw) * 1.2;
      const res = resolveMovement(p.x, p.y, p.z, fx, fz, this.doorsState, 0.36);
      Object.assign(target, { x: res.x, y: res.y, z: res.z });
      this.broadcastSound('teleport', target.x, target.y, target.z, 18);
      this.broadcastFeed(`${p.name} hat ${target.name} mit dem Teleporter zu sich geholt!`, 'important');
      return;
    }

    const open = ROOMS.filter((r) => !r.id.startsWith('stair_') && !SEALED_ROOM_IDS.has(r.id));
    let spot = null;
    let roomName = '';
    for (let i = 0; i < 10 && !spot; i++) {
      const r = open[Math.floor(Math.random() * open.length)];
      spot = randomFloorSpot(r.id);
      roomName = r.name;
    }
    if (!spot) return;
    dropCarry(p);
    p.hidingSpotId = null;
    this.broadcastSound('teleport', p.x, p.y, p.z, 18);
    Object.assign(p, { x: spot.x, y: spot.y, z: spot.z });
    this.broadcastSound('teleport', p.x, p.y, p.z, 18);
    this.broadcastFeed(`${p.name} hat sich wegteleportiert und ist jetzt in: ${roomName}.`, 'info');
  }

  // ------------------------------------------------------------- clones
  updateClones(dt) {
    if (this.quests.act < 2) return;
    this.cloneTimer -= dt;
    if (this.cloneTimer > 0) return;
    this.cloneTimer = 180 + Math.random() * 120;
    const candidates = [...this.players.values()].filter((p) => p.alive && !p.disconnected && !p.isRat);
    if (candidates.length === 0) return;
    const original = candidates[Math.floor(Math.random() * candidates.length)];
    if (this.entities.spawnClone(original)) {
      // No announcement on purpose: the clone should be a surprise.
    }
  }

  // The clone says "follow me" with the copied person's real recorded voice,
  // or with the browser's speech voice if that person has no recording.
  cloneSpeak(e) {
    const lines = ['Hey, hier lang!', 'Folg mir, schnell!', 'Komm, ich hab den Ausgang gefunden!', 'Bleib dicht hinter mir.', 'Psst. Folg mir.', 'Hier ist es sicher, komm!'];
    e.sayText = lines[Math.floor(Math.random() * lines.length)];
    e.sayTimer = 3.5;
    const clips = this.voiceClipsByPlayer.get(e.disguise.playerId);
    if (clips && clips.length > 0) {
      const clip = clips[Math.floor(Math.random() * clips.length)];
      this.broadcast(MSG.VOICE_MIMIC, { x: e.x, y: e.y, z: e.z, fromName: e.disguise.name, mime: clip.mime, data: clip.data, disguised: true });
    } else {
      this.broadcastSound('clone_say', e.x, e.y, e.z, 18, { text: e.sayText });
    }
  }

  // ---------------------------------------------------------- barricades
  hitBarricade(p, d, st) {
    if (!p.alive || p.isRat) return;
    const tool = p.slots[p.activeSlot]?.itemId;
    const hits = (tool === 'axe' ? 2 : 1) * (p.charId === 'haustechnik' ? 2 : 1);
    st.barricade = Math.max(0, st.barricade - hits);
    const dx = d.axis === 'x' ? d.pos : d.center;
    const dz = d.axis === 'z' ? d.pos : d.center;
    this.broadcastSound('crate_smash', dx, p.y, dz, 18);
    this.entities.emitNoise(dx, p.y, dz, 18, 1.2, p.id);
    if (st.barricade > 0) {
      this.sendTo(p.id, MSG.EVENT_FEED, {
        text: `Verbarrikadiert! Noch ${st.barricade} Schläge (E)${tool === 'axe' ? '' : ', mit der Axt geht es schneller'}.`,
        level: 'info',
      });
      return;
    }
    st.barricade = 0;
    st.locked = false;
    st.open = true;
    this.broadcastFeed(`${p.name} hat eine Barrikade zerlegt!`, 'info');
  }

  // ---------------------------------------------------------------- traps
  checkTraps(p) {
    // Ghosts float, rats are too light, and someone already caught stays put.
    if (!p.alive || p.isRat || p.trappedTimer > 0 || p.hidingSpotId) return;
    for (const t of this.traps) {
      if (!t.armed || Math.abs(t.y - p.y) > 1.2) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (t.kind === 'bear' && d < 0.55) {
        t.armed = false;
        p.trappedTimer = 3;
        this.broadcastSound('bear_trap', t.x, t.y, t.z, 22);
        this.entities.emitNoise(t.x, t.y, t.z, 22, 1.5, p.id);
        this.sendTo(p.id, MSG.EVENT_FEED, { text: 'BÄRENFALLE! Du steckst 3 Sekunden fest.', level: 'danger' });
        this.harmPlayer(p, 15);
        return;
      }
      if (t.kind === 'trapdoor' && d < 0.7) {
        t.armed = false;
        t.reArm = 25;
        if (p.carryingHeavyId) {
          const prop = this.quests.props.find((pr) => pr.id === p.carryingHeavyId);
          if (prop?.carriers) prop.carriers = prop.carriers.filter((c) => c !== p.id);
          p.carryingHeavyId = null;
        }
        this.broadcastSound('trapdoor', t.x, t.y, t.z, 18);
        p.y = t.belowY;
        this.broadcastSound('crash', p.x, p.y, p.z, 14);
        this.broadcastFeed(`${p.name} ist durch eine Falltür gestürzt und liegt jetzt in: ${t.belowRoom}!`, 'warn');
        this.harmPlayer(p, 10);
        return;
      }
    }
  }

  updateTraps(dt) {
    for (const t of this.traps) {
      if (t.kind === 'trapdoor' && !t.armed && t.reArm > 0) {
        t.reArm -= dt;
        if (t.reArm <= 0) t.armed = true;
      }
      // Monsters step into bear traps too, which stuns them.
      if (t.kind === 'bear' && t.armed) {
        const e = this.entities.entities.find(
          (en) => en.hp > 0 && en.type !== 'jester' && Math.abs(en.y - t.y) < 1.2 && Math.hypot(en.x - t.x, en.z - t.z) < 0.7
        );
        if (e) {
          t.armed = false;
          e.stunTimer = Math.max(e.stunTimer || 0, 4.5);
          e.state = 'stunned';
          this.broadcastSound('bear_trap', t.x, t.y, t.z, 22);
          this.broadcastFeed(`${e.title} ist in eine Bärenfalle getappt!`, 'good');
        }
      }
    }
  }

  disarmTrap(p, trapId) {
    const t = this.traps.find((x) => x.id === trapId);
    if (!t || !t.armed || t.kind !== 'bear' || !p.alive || p.isRat) return;
    if (Math.hypot(t.x - p.x, t.z - p.z) > 1.8 || Math.abs(t.y - p.y) > 1.2) return;
    this.traps = this.traps.filter((x) => x !== t);
    p.coins += 10;
    p.stats.coinsEarned += 10;
    this.broadcastSound('reload_click', t.x, t.y, t.z, 8);
    this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Bärenfalle entschärft. +10 Trinkgeld.', level: 'good' });
  }

  updateProjectiles(dt) {
    for (const pr of [...this.projectiles]) {
      const nx = pr.x + pr.vx * dt;
      const nz = pr.z + pr.vz * dt;
      pr.ttl -= dt;
      const gone = () => (this.projectiles = this.projectiles.filter((x) => x !== pr));
      if (!hasLineOfSight({ x: pr.x, y: pr.y - 1.2, z: pr.z }, { x: nx, y: pr.y - 1.2, z: nz }, this.doorsState)) {
        this.broadcastSound('crash', nx, pr.y, nz, 10);
        gone();
        continue;
      }
      pr.x = nx;
      pr.z = nz;
      const victim = [...this.players.values()].find(
        (p) =>
          p.alive &&
          !p.disconnected &&
          !p.hidingSpotId &&
          // Rats are too small: everything flies right over them.
          !p.isRat &&
          Math.abs(p.y + 1.2 - pr.y) < 1.0 &&
          Math.hypot(p.x - pr.x, p.z - pr.z) < 0.6
      );
      if (victim) {
        this.damagePlayer(victim, pr.dmg, { type: pr.ownerType }, { ranged: true, label: pr.label });
        gone();
        continue;
      }
      if (pr.ttl <= 0) gone();
    }
  }

  handlePlayerDeath(p) {
    p.alive = false;
    p.hidingSpotId = null;
    p.stats.deaths += 1;
    if (p.carryingHeavyId) {
      const prop = this.quests.props.find((pr) => pr.id === p.carryingHeavyId);
      if (prop && prop.carriers) prop.carriers = prop.carriers.filter((cid) => cid !== p.id);
      p.carryingHeavyId = null;
    }
    this.broadcastFeed(`${p.name} ist jetzt ein Geist! Belebt die Person per Defibrillator oder im Sanatorium wieder.`, 'danger');
  }

  // Damage from spells and curses (no monster involved).
  harmPlayer(p, dmg) {
    if (!p.alive) return;
    p.hp = Math.max(0, p.hp - dmg);
    p.stats.damageTaken += dmg;
    this.broadcastSound('jumpscare', p.x, p.y, p.z, 18);
    if (p.hp <= 0) this.handlePlayerDeath(p);
  }

  revivePlayer(target, reviver) {
    if (!target || target.alive) return false;
    if (hasModifier(this, 'oneLife')) {
      if (reviver) this.sendTo(reviver.id, MSG.EVENT_FEED, { text: 'Nur ein Leben: In dieser Runde kommt niemand zurück.', level: 'warn' });
      return false;
    }
    target.alive = true;
    target.hp = reviver?.charId === 'sanitaeter' ? 100 : 70;
    target.sanity = 65;
    target.hidingSpotId = null;
    if (reviver) {
      target.x = reviver.x;
      target.y = reviver.y;
      target.z = reviver.z;
      reviver.stats.revives += 1;
      reviver.coins += 15;
    }
    this.broadcastSound('revive', target.x, target.y, target.z, 16);
    this.broadcastFeed(`${target.name} wurde erfolgreich wiederbelebt!`, 'good');
    return true;
  }

  giveItem(p, itemId, battery = 100, charges = 3, ammo = null, reserve = null) {
    const emptyIdx = p.slots.findIndex((s) => s === null);
    if (emptyIdx === -1) return false;
    const slot = this.makeSlot(itemId, battery, charges);
    if (!slot) return false;
    if (ammo !== null) slot.ammo = ammo;
    if (reserve !== null) slot.reserve = reserve;
    p.slots[emptyIdx] = slot;

    if (itemId === 'cursed_box') {
      p.coins += 30;
      this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Verfluchte Spieluhr (+30 Trinkgeld)… sie tickt!', level: 'warn' });
    }
    return slot;
  }

  dropActiveItem(p) {
    if (!p.alive || p.hidingSpotId) return;
    if (p.carryingHeavyId) {
      const prop = this.quests.props.find((pr) => pr.id === p.carryingHeavyId);
      if (prop && prop.carriers) prop.carriers = prop.carriers.filter((c) => c !== p.id);
      p.carryingHeavyId = null;
      this.entities.emitNoise(p.x, p.y, p.z, 16, 1.0, p.id);
      this.broadcastSound('crash', p.x, p.y, p.z, 16);
      return;
    }
    const slot = p.slots[p.activeSlot];
    if (!slot) return;
    if (ITEMS[slot.itemId]?.undroppable) {
      this.sendTo(p.id, MSG.ERROR, { message: 'Du hast geschworen es zu retten! Ein Baby wirft man nicht einfach weg!' });
      return;
    }
    p.slots[p.activeSlot] = null;
    this.droppedItems.push({
      id: `drop_${this.dropSeq++}`,
      itemId: slot.itemId,
      battery: slot.battery,
      charges: slot.charges,
      ammo: slot.ammo,
      reserve: slot.reserve,
      pages: slot.pages,
      x: p.x - Math.sin(p.yaw) * 0.7,
      y: p.y + 0.15,
      z: p.z - Math.cos(p.yaw) * 0.7,
    });
  }

  buyItem(p, itemId) {
    if (p.isRat) return this.ratRefuse(p);
    if (!p.alive || !VENDING_STOCK.includes(itemId)) return;
    const def = ITEMS[itemId];
    if (!def) return;
    if (p.coins < def.price) {
      this.sendTo(p.id, MSG.ERROR, { message: 'Nicht genug Trinkgeld-Münzen!' });
      return;
    }
    if (!this.giveItem(p, itemId, 100, def.charges || ((itemId === 'salt' || def.isSpellbook) ? 3 : 1))) {
      this.sendTo(p.id, MSG.ERROR, { message: 'Inventar voll! Wirf erst etwas mit Q weg.' });
      return;
    }
    p.coins -= def.price;
    this.broadcastSound('vending', p.x, p.y, p.z, 10);
    this.sendTo(p.id, MSG.EVENT_FEED, { text: `Gekauft: ${def.name}`, level: 'good' });
  }

  useActiveItem(p, msg) {
    if (p.isRat) return this.ratRefuse(p);
    if (!p.alive || p.hidingSpotId) return;
    const slot = p.slots[p.activeSlot];
    if (!slot) return;
    const def = ITEMS[slot.itemId];
    if (def?.isWeapon) {
      this.handleShoot(p, msg);
      return;
    }

    switch (slot.itemId) {
      case 'ammo_pack': {
        let refilled = 0;
        for (const s of p.slots) {
          if (s && ITEMS[s.itemId]?.isWeapon && !ITEMS[s.itemId]?.isMelee) {
            s.reserve = ITEMS[s.itemId].reserveMax;
            refilled++;
          }
        }
        if (refilled > 0) {
          p.slots[p.activeSlot] = null;
          this.broadcastSound('reload_click', p.x, p.y, p.z, 8);
          this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Waffen-Munition komplett aufgefüllt!', level: 'good' });
        } else {
          this.sendTo(p.id, MSG.ERROR, { message: 'Du trägst keine Schusswaffe!' });
        }
        break;
      }

      case 'medkit': {
        const hurtFriend = [...this.players.values()].find(
          (o) => o.id !== p.id && o.alive && o.hp < 85 && Math.hypot(o.x - p.x, o.z - p.z) < 2.5
        );
        if (hurtFriend) {
          hurtFriend.hp = Math.min(100, hurtFriend.hp + 70);
          hurtFriend.sanity = Math.min(100, hurtFriend.sanity + 25);
          this.sendTo(hurtFriend.id, MSG.EVENT_FEED, { text: `${p.name} hat dich verarztet!`, level: 'good' });
        } else {
          p.hp = Math.min(100, p.hp + 65);
          p.sanity = Math.min(100, p.sanity + 25);
        }
        p.slots[p.activeSlot] = null;
        this.broadcastSound('revive', p.x, p.y, p.z, 8);
        break;
      }

      case 'cursed_box': {
        p.slots[p.activeSlot] = null;
        this.triggerCursedBox(p);
        break;
      }

      case 'gas_can': {
        p.slots[p.activeSlot] = null;
        const ex = p.x - Math.sin(p.yaw) * 1.8;
        const ez = p.z - Math.cos(p.yaw) * 1.8;
        this.broadcastSound('explosion', ex, p.y, ez, 30);
        this.entities.emitNoise(ex, p.y, ez, 32, 2.0, p.id);
        for (const e of this.entities.entities) {
          if (e.hp > 0 && Math.hypot(e.x - ex, e.z - ez) < 5.5 && Math.abs(e.y - p.y) < 2.5) {
            this.entities.damageEntity(e, 145, false, p, { knockback: true });
          }
        }
        for (const pl of this.players.values()) {
          if (pl.alive && Math.hypot(pl.x - ex, pl.z - ez) < 4.5 && Math.abs(pl.y - p.y) < 2.2) {
            pl.hp = Math.max(5, pl.hp - 24);
            this.sendTo(pl.id, MSG.SCARE_EVENT, { kind: 'explosion_shake' });
          }
        }
        if (Math.hypot(ex - (-16), ez - (-18)) < 6.0 && p.y < -2.0) {
          this.breachSecretWall(p);
        }
        this.broadcastFeed(`EXPLOSION durch ${p.name}s Gas-Kanister!`, 'danger');
        break;
      }

      case 'spellbook_chaos':
      case 'spellbook_cursed': {
        this.castSpellbook(p, Boolean(def?.cursed), slot);
        break;
      }

      case 'soul_pouch': {
        p.slots[p.activeSlot] = null;
        p.coins += 55;
        p.stats.coinsEarned += 55;
        p.hp = Math.min(100, p.hp + 15);
        p.sanity = Math.min(100, p.sanity + 25);
        this.awardScore(p, 200, false);
        this.broadcastSound('rescue_fanfare', p.x, p.y, p.z, 10);
        this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Seelen-Beutel geöffnet: +55 Trinkgeld, +15 HP, +25 Nerven!', level: 'good' });
        break;
      }

      case 'cursed_trophy': {
        p.slots[p.activeSlot] = null;
        p.coins += 80;
        p.stats.coinsEarned += 80;
        const curseRoll = Math.random();
        if (curseRoll < 0.3) {
          this.startPinkNightmare(36);
        } else if (curseRoll < 0.6) {
          this.globalBlackoutTimer = 10;
          this.broadcastSound('jumpscare', p.x, p.y, p.z, 22);
          this.sendTo(p.id, MSG.SCARE_EVENT, { kind: 'blood_flash' });
          this.broadcastFeed(`${p.name} hat eine Verfluchte Trophäe geplündert (+80 Gold) — STROMAUSFALL!`, 'danger');
        } else {
          this.entities.spawnRunnerNear({ x: p.x, y: p.y, z: p.z });
          this.sendTo(p.id, MSG.SCARE_EVENT, { kind: 'crate_mimic' });
          this.broadcastFeed(`${p.name}s Monster-Trophäe war verflucht (+80 Gold) — KREISCHER BESCHWOREN!`, 'danger');
        }
        break;
      }

      case 'blood_chalice': {
        p.slots[p.activeSlot] = null;
        p.coins += 50;
        p.stats.coinsEarned += 50;
        for (const pl of this.players.values()) {
          if (pl.alive) {
            pl.sanity = Math.max(5, pl.sanity - 22);
            this.sendTo(pl.id, MSG.SCARE_EVENT, { kind: 'blood_flash' });
          }
        }
        const now = Date.now();
        for (const d of DOORWAYS) {
          if (d.type === 'door' && Math.random() < 0.4) {
            this.doorsState[d.id].open = false;
            this.doorsState[d.id].locked = true;
            this.doorsState[d.id].lockdownUntil = now + 8000;
          }
        }
        this.broadcastSound('jumpscare', p.x, p.y, p.z, 26);
        this.broadcastFeed(`${p.name} trinkt aus dem Blut-Kelch (+50 Gold) – Fluch auf die ganze Gruppe!`, 'danger');
        break;
      }

      case 'alarm_horn': {
        p.slots[p.activeSlot] = null;
        this.alarmTimer = 20;
        this.broadcastSound('alarm_siren', p.x, p.y, p.z, 35);
        this.entities.emitNoise(p.x, p.y, p.z, 40, 2.2, p.id);
        this.entities.spawnRunnerNear({ x: p.x, y: p.y, z: p.z });
        this.broadcastFeed(`FEHLALARM ausgelöst von ${p.name}! Alle Monster hören euch!`, 'danger');
        break;
      }

      case 'oil_slick': {
        p.slots[p.activeSlot] = null;
        this.oilPuddles.push({
          id: `oil_${this.oilSeq++}`,
          x: p.x - Math.sin(p.yaw) * 0.9,
          y: p.y + 0.03,
          z: p.z - Math.cos(p.yaw) * 0.9,
          ttl: 30,
        });
        this.broadcastSound('splash', p.x, p.y, p.z, 8);
        break;
      }

      case 'horn': {
        this.broadcastSound('clown_horn', p.x, p.y, p.z, 26);
        this.entities.emitNoise(p.x, p.y, p.z, 26, 1.8, p.id);
        if (p.secretTic?.id === 'secret_horn' && !p.secretDone) {
          const nearFriend = [...this.players.values()].some(
            (o) => o.id !== p.id && Math.hypot(o.x - p.x, o.z - p.z) < 4.5
          );
          if (nearFriend) this.advanceSecretTic(p, 1);
        }
        break;
      }

      case 'salt': {
        if (slot.charges > 0) {
          slot.charges--;
          this.saltPatches.push({
            id: `salt_${this.saltSeq++}`,
            x: p.x - Math.sin(p.yaw) * 0.8,
            y: p.y + 0.04,
            z: p.z - Math.cos(p.yaw) * 0.8,
            charges: 2,
          });
          this.broadcastSound('salt_drop', p.x, p.y, p.z, 8);
          if (slot.charges <= 0) p.slots[p.activeSlot] = null;
        }
        break;
      }

      case 'tea': {
        p.hp = Math.min(100, p.hp + 35);
        p.sanity = Math.min(100, p.sanity + 45);
        p.slots[p.activeSlot] = null;
        this.broadcastSound('sip', p.x, p.y, p.z, 6);
        if (p.secretTic?.id === 'secret_tea_time' && !p.secretDone) this.advanceSecretTic(p, 1);
        break;
      }

      case 'battery': {
        for (const s of p.slots) if (s) s.battery = 100;
        p.slots[p.activeSlot] = null;
        this.broadcastSound('beep', p.x, p.y, p.z, 6);
        break;
      }

      case 'defib': {
        const ghost = [...this.players.values()].find(
          (o) => !o.alive && Math.hypot(o.x - p.x, (o.y - p.y) * 1.3, o.z - p.z) < 3.2
        );
        if (ghost) {
          if (this.revivePlayer(ghost, p)) p.slots[p.activeSlot] = null;
        } else {
          this.sendTo(p.id, MSG.ERROR, { message: 'Kein gefallener Kollege in Reichweite!' });
        }
        break;
      }

      case 'mop': {
        this.broadcastSound('whoosh', p.x, p.y, p.z, 8);
        const bonked = this.entities.stunNear(p.x, p.y, p.z, 2.8, 4.0, (e) => e.type === 'puppe');
        if (bonked > 0) this.broadcastFeed('Die Kicher-Puppe wurde mit dem Wischmopp verscheucht!', 'good');
        const ecto = this.quests.props.find(
          (pr) => pr.kind === 'ectoplasm' && !pr.completed && Math.hypot(pr.pos.x - p.x, pr.pos.z - p.z) < 2.6 && Math.abs(pr.pos.y - p.y) < 1.5
        );
        if (ecto) this.cleanEctoplasm(p, ecto);
        break;
      }

      case 'polaroid': {
        this.broadcastSound('camera_flash', p.x, p.y, p.z, 16);
        const stunned = this.entities.stunNear(
          p.x, p.y, p.z, 7.5, 3.8,
          (e) => e.type === 'schlaechter' || e.type === 'puppe' || e.type === 'doppelgaenger'
        );
        if (stunned > 0) this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Blitzlicht-Treffer!', level: 'good' });
        break;
      }

      case 'teleporter': {
        this.useTeleporter(p, slot, msg);
        break;
      }

      case 'treat': {
        const dog = this.pets.find((d) => Math.hypot(d.x - p.x, d.z - p.z) < 2.6 && Math.abs(d.y - p.y) < 1.6);
        if (dog) interactDog(this, p, dog.id);
        else this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Hier ist kein Hund. Du isst kurz selbst eins. Schmeckt nach Pappe.', level: 'info' });
        break;
      }

      case 'ugly_baby': {
        // The monster baby does nothing. That is the joke.
        this.sendTo(p.id, MSG.EVENT_FEED, {
          text: pick(['Das Monster-Baby glotzt dich an und sabbert.', 'Das Monster-Baby blinzelt mit seinem einen Auge.', 'Das Monster-Baby macht nichts. Wie immer.']),
          level: 'info',
        });
        break;
      }
    }
  }

  handlePolaroidUpload(p, msg) {
    if (!p.alive || typeof msg.dataUrl !== 'string') return;
    if (msg.dataUrl.length > 90000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(msg.dataUrl)) return;
    if (!cooldownOk(p, 'lastPolaroidAt', POLAROID_COOLDOWN_MS)) return;

    p.stats.photosTaken += 1;
    const rm = getRoomAt(p.x, p.y, p.z);
    const caption = rm ? rm.name : 'Unbekannter Gang';
    const photo = { id: `pol_${this.polaroidSeq++}`, authorName: p.name, dataUrl: msg.dataUrl, caption, act: this.quests.act };
    this.polaroids.push(photo);
    if (this.polaroids.length > 20) this.polaroids.shift();

    this.broadcast(MSG.POLAROID_ADDED, { photo });

    const orb = this.quests.props.find(
      (pr) => pr.kind === 'anomaly_orb' && !pr.completed && Math.hypot(pr.pos.x - p.x, pr.pos.z - p.z) < 9.0 && Math.abs(pr.pos.y - p.y) < 2.0
    );
    if (orb) {
      orb.completed = true;
      this.advanceQuest(orb.questId, 1, p);
    }

    if (p.secretTic?.id === 'secret_photobomb' && !p.secretDone) {
      const nearFriend = [...this.players.values()].some((o) => o.id !== p.id && Math.hypot(o.x - p.x, o.z - p.z) < 9.0);
      const nearEnt = this.entities.entities.some((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.z - p.z) < 11.0);
      if (nearFriend && nearEnt) this.advanceSecretTic(p, 1);
    }
  }

  handleGhostSpook(p) {
    if (p.alive) return;
    p.stats.spooksDone += 1;
    this.broadcastSound('ghost_spook', p.x, p.y, p.z, 15);
    for (const d of DOORWAYS) {
      if (d.type !== 'door') continue;
      const dx = d.axis === 'x' ? d.pos : d.center;
      const dz = d.axis === 'z' ? d.pos : d.center;
      const ra = ROOM_MAP[d.a];
      if (ra && Math.abs(getFloorY(ra.floor) - p.y) < 2.0 && Math.hypot(dx - p.x, dz - p.z) < 3.5) {
        this.doorsState[d.id].open = !this.doorsState[d.id].open;
        break;
      }
    }
  }

  handleInteract(p, msg) {
    const targetKind = msg.targetKind;
    const targetId = msg.targetId;

    // Even ghosts can love.
    if (targetKind === 'rat') {
      this.handleRatInteract(p, targetId);
      return;
    }

    if (!p.alive) {
      if (targetKind === 'door') this.handleGhostSpook(p);
      return;
    }

    if (p.isRat && ['crate', 'dropped_item', 'prop', 'civilian', 'wall_spell'].includes(targetKind)) {
      this.ratRefuse(p);
      return;
    }

    if (targetKind === 'dog') {
      interactDog(this, p, targetId);
      return;
    }

    if (targetKind === 'trap') {
      this.disarmTrap(p, targetId);
      return;
    }

    if (targetKind === 'wall_spell') {
      this.readWallSpell(p, targetId);
      return;
    }

    if (targetKind === 'hiding_spot') {
      this.toggleHiding(p, targetId);
      return;
    }

    if (targetKind === 'civilian') {
      const civ = this.civilians.find((c) => c.id === targetId && c.state === 'panic');
      if (civ) this.rescueCivilian(civ, p);
      return;
    }

    if (targetKind === 'crate') {
      const crate = this.cratesState.find((c) => c.id === targetId && !c.broken);
      if (crate) this.breakCrate(p, crate);
      return;
    }

    if (targetKind === 'light_switch') {
      this.toggleRoomLight(p, targetId);
      return;
    }

    if (targetKind === 'scare_prop') {
      const sp = SCARE_PROPS.find((s) => s.id === targetId);
      if (!sp) return;
      if (sp.kind === 'lockdown_btn') {
        this.triggerLockdownButton(p, sp.id);
      } else {
        this.broadcastSound('jumpscare', sp.pos[0], sp.pos[1], sp.pos[2], 14);
        this.sendTo(p.id, MSG.SCARE_EVENT, { kind: 'mirror_face' });
        p.sanity = Math.max(0, p.sanity - 10);
      }
      return;
    }

    if (targetKind === 'door') {
      const d = DOORWAYS.find((dw) => dw.id === targetId);
      if (!d || !this.doorsState[d.id]) return;
      const st0 = this.doorsState[d.id];
      if (st0.barricade > 0) {
        this.hitBarricade(p, d, st0);
        return;
      }
      if (this.doorsState[d.id].locked) {
        // Multi-path unlock: Crypt Key unlocks Crypt doors, or Axe smashes breachable wall!
        const hasCryptKey = p.slots.some((s) => s && s.itemId === 'crypt_key');
        const holdingAxe = p.slots[p.activeSlot]?.itemId === 'axe';
        if ((d.id === 'd_pow_secret' || d.id === 'd_morg_crypt') && hasCryptKey) {
          this.doorsState[d.id].locked = false;
          this.doorsState[d.id].open = true;
          this.onCryptOpened(p);
          this.broadcastSound('door_creak', p.x, p.y, p.z, 16);
          this.broadcastFeed(`${p.name} hat den Geheimgang mit dem Krypta-Schlüssel aufgeschlossen!`, 'important');
          return;
        }
        if (d.id === 'd_laun_secret' && holdingAxe) {
          this.breachSecretWall(p);
          return;
        }
        this.sendTo(p.id, MSG.ERROR, {
          message: d.id === 'd_corr_suite13'
            ? 'Suite 13 ist verschlossen! Prüft das Gäste-Register in der Lobby.'
            : d.id === 'd_laun_secret'
            ? 'Brüchige Geheimwand! Mit Feueraxt, Gas-Kanister oder Schrotflinte einschlagen!'
            : this.doorsState[d.id].lockdownUntil
            ? 'Tür durch Not-Schott kurzzeitig verriegelt!'
            : 'Verschlossener Krypta-Zugang! Krypta-Schlüssel finden oder Zauberbuch nutzen.',
        });
        this.broadcastSound('locked', p.x, p.y, p.z, 8);
        return;
      }
      const st = this.doorsState[d.id];
      st.open = !st.open;
      this.broadcastSound(st.open ? 'door_creak' : 'door_slam', p.x, p.y, p.z, 14);
      if (!st.open) {
        p.stats.doorsSlammed += 1;
        if (p.secretTic?.id === 'secret_light_prank' && !p.secretDone) {
          const nearFriend = [...this.players.values()].some((o) => o.id !== p.id && Math.hypot(o.x - p.x, o.z - p.z) < 4.5);
          if (nearFriend) this.advanceSecretTic(p, 1);
        }
      }
      return;
    }

    if (targetKind === 'dropped_item') {
      const idx = this.droppedItems.findIndex((di) => di.id === targetId);
      if (idx === -1) return;
      const di = this.droppedItems[idx];
      const newSlot = this.giveItem(p, di.itemId, di.battery, di.charges || 1, di.ammo ?? null, di.reserve ?? null);
      if (newSlot) {
        if (Array.isArray(di.pages)) newSlot.pages = [...di.pages];
        this.droppedItems.splice(idx, 1);
        this.broadcastSound('pickup', p.x, p.y, p.z, 6);
      } else {
        this.sendTo(p.id, MSG.ERROR, { message: 'Inventar voll! Mit Q ablegen.' });
      }
      return;
    }

    if (targetKind === 'terminal') {
      this.interactTerminal(p, targetId);
      return;
    }

    if (targetKind === 'prop') {
      const prop = this.quests.props.find((pr) => pr.id === targetId);
      if (!prop || prop.completed) return;
      this.interactProp(p, prop);
    }
  }

  interactTerminal(p, termId) {
    const term = WORLD_TERMINALS.find((t) => t.id === termId);
    if (!term) return;

    switch (term.kind) {
      case 'service_bell': {
        this.broadcastSound('service_bell', term.pos[0], term.pos[1], term.pos[2], 24);
        this.entities.emitNoise(term.pos[0], term.pos[1], term.pos[2], 24, 1.5, p.id);
        if (p.secretTic?.id === 'secret_bell_spam' && !p.secretDone) this.advanceSecretTic(p, 1);
        break;
      }

      case 'revival_station': {
        const ghost = [...this.players.values()].find((o) => !o.alive);
        if (!ghost) {
          this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Alle Kollegen sind aktuell am Leben.', level: 'info' });
          return;
        }
        this.revivePlayer(ghost, p);
        break;
      }

      case 'power_board': {
        const fuseQuest = this.quests.activeQuests.find((q) => q.template === 'fuse_harmony');
        if (!fuseQuest) {
          this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Sicherungskasten brummt ruhig vor sich hin.', level: 'info' });
          return;
        }
        const heldFuse = p.carryingQuestItems.find((tag) => tag.startsWith('fuse_'));
        if (!heldFuse) {
          this.sendTo(p.id, MSG.ERROR, { message: 'Du trägst keine Sicherung! Suche zuerst eine farbige Sicherung.' });
          return;
        }
        const col = heldFuse.replace('fuse_', '');
        const expectedCol = fuseQuest.data.expectedOrder[fuseQuest.data.inserted.length];
        if (col === expectedCol) {
          p.carryingQuestItems = p.carryingQuestItems.filter((t) => t !== heldFuse);
          fuseQuest.data.inserted.push(col);
          this.broadcastSound('beep', p.x, p.y, p.z, 10);
          this.advanceQuest(fuseQuest.id, 1, p);
        } else {
          this.broadcastSound('spark', p.x, p.y, p.z, 18);
          this.globalBlackoutTimer = 8;
          this.sendTo(p.id, MSG.ERROR, { message: `Falsche Farbe! Erwartet wird gerade Sicherung Nr. ${fuseQuest.data.inserted.length + 1} vom Schaltplan.` });
        }
        break;
      }

      case 'boiler_gauge': {
        const q = this.quests.activeQuests.find((aq) => aq.template === 'boiler_pressure');
        if (!q) {
          this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Kesseldruck normal (2,1 bar).', level: 'info' });
          return;
        }
        this.sendTo(p.id, MSG.PUZZLE_PROMPT, {
          mode: 'note',
          title: 'Kessel-Druckanzeige (Live-Werte)',
          body: `Soll-Stufen für die 3 Keller-Ventile:\n\n• Ventil A (Heizung): Stufe ${q.data.targets[0]} (aktuell ${q.data.current[0]})\n• Ventil B (Wäscherei): Stufe ${q.data.targets[1]} (aktuell ${q.data.current[1]})\n• Ventil C (Keller-Gang): Stufe ${q.data.targets[2]} (aktuell ${q.data.current[2]})`,
        });
        break;
      }

      case 'piano': {
        if (p.secretTic?.id === 'secret_piano_rock' && !p.secretDone) this.advanceSecretTic(p, 1);
        const q = this.quests.activeQuests.find((aq) => aq.template === 'ballroom_melody');
        this.sendTo(p.id, MSG.PUZZLE_PROMPT, {
          mode: 'piano',
          questId: q ? q.id : null,
          title: 'Verstimmter Flügel (Ballsaal)',
        });
        break;
      }

      case 'projector': {
        const q = this.quests.activeQuests.find((aq) => aq.template === 'attic_projector');
        if (!q) {
          this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Alter Projektor ohne Filmrollen.', level: 'info' });
          return;
        }
        const reels = p.carryingQuestItems.filter((t) => t === 'film_reel').length;
        if (reels > 0) {
          p.carryingQuestItems = p.carryingQuestItems.filter((t) => t !== 'film_reel');
          q.data.reelsInserted += reels;
          this.broadcastSound('pickup', p.x, p.y, p.z, 10);
        }
        if (q.data.reelsInserted >= 3) {
          this.sendTo(p.id, MSG.PUZZLE_PROMPT, {
            mode: 'note',
            title: 'Leinwand-Projektion (Glockenturm-Code)',
            body: `Auf der flimmernden Leinwand erscheinen 3 Symbole für die Totems im Glockenturm:\n\n1. ${q.data.symbols[0]}\n2. ${q.data.symbols[1]}\n3. ${q.data.symbols[2]}`,
          });
        } else {
          this.sendTo(p.id, MSG.EVENT_FEED, { text: `Filmrollen eingelegt: ${q.data.reelsInserted}/3`, level: 'info' });
        }
        break;
      }

      case 'exit_door': {
        if (!this.quests.unlockedFlags.exitUnlocked) {
          this.sendTo(p.id, MSG.ERROR, { message: 'Die Ausgangstür ist verriegelt! Verbrennt zuerst die verfluchte Leiche im Ofen des Gärtnerhauses (EG, ganz im Westen)!' });
          this.broadcastSound('locked', p.x, p.y, p.z, 10);
          return;
        }
        this.endMatch(true, 'Die Leiche des Gründers ist zu Asche zerfallen — ihr seid aus Haus Nebelberg entkommen!');
        break;
      }

      case 'crematorium': {
        this.sendTo(p.id, MSG.EVENT_FEED, {
          text: `Das Krematorium ist seit 1924 erloschen. Auf einem verkohlten Zettel steht: ${FURNACES[this.activeFurnace].hint}`,
          level: 'info',
        });
        break;
      }
      case 'boiler_furnace': {
        this.sendTo(p.id, MSG.EVENT_FEED, {
          text: 'Viel zu klein für eine ganze Leiche. In der Krypta soll ein Zettel verraten, welcher Ofen im Haus noch brennt.',
          level: 'info',
        });
        break;
      }
      case 'garden_furnace': {
        if (term.id !== this.activeFurnace) {
          this.sendTo(p.id, MSG.EVENT_FEED, {
            text: 'Dieser Ofen ist eingerostet und eiskalt. Irgendwo im Haus muss noch einer brennen.',
            level: 'info',
          });
          break;
        }
        this.burnFounderCorpse(p, term.kind);
        break;
      }
    }
  }

  interactProp(p, prop) {
    switch (prop.kind) {
      case 'clue_note':
        this.sendTo(p.id, MSG.PUZZLE_PROMPT, { mode: 'note', title: prop.noteTitle, body: prop.noteBody });
        break;

      case 'quest_item':
        prop.completed = true;
        p.carryingQuestItems.push(prop.itemTag);
        this.broadcastSound('pickup', p.x, p.y, p.z, 6);
        this.sendTo(p.id, MSG.EVENT_FEED, { text: `Eingesammelt: ${prop.label}`, level: 'good' });
        break;

      case 'keypad_safe':
      case 'keypad_pharmacy':
        this.sendTo(p.id, MSG.PUZZLE_PROMPT, {
          mode: 'keypad',
          questId: prop.questId,
          propId: prop.id,
          title: prop.label,
        });
        break;

      case 'cooking_pot': {
        const q = this.quests.activeQuests.find((aq) => aq.id === prop.questId);
        if (!q) return;
        const match = p.carryingQuestItems.find((t) => q.data.needed.includes(t));
        if (!match) {
          this.sendTo(p.id, MSG.ERROR, { message: 'Du hast keine passende Zutat von der Speisekarte!' });
          return;
        }
        p.carryingQuestItems = p.carryingQuestItems.filter((t) => t !== match);
        q.data.added.push(match);
        this.broadcastSound('splash', p.x, p.y, p.z, 10);
        this.advanceQuest(q.id, 1, p);
        break;
      }

      case 'puzzle_book': {
        const q = this.quests.activeQuests.find((aq) => aq.id === prop.questId);
        if (!q) return;
        const expected = q.data.expected[q.data.currentIdx];
        if (prop.bookTag === expected) {
          prop.completed = true;
          q.data.currentIdx++;
          this.broadcastSound('door_creak', p.x, p.y, p.z, 10);
          const done = this.advanceQuest(q.id, 1, p);
          if (done) {
            this.doorsState['d_lib_secret'].locked = false;
            this.doorsState['d_lib_secret'].open = true;
            this.broadcastFeed('Ein verborgenes Bücherregal in der Bibliothek gleitet zur Seite!', 'important');
          }
        } else {
          q.data.currentIdx = 0;
          this.quests.props
            .filter((pr) => pr.questId === q.id && pr.kind === 'puzzle_book')
            .forEach((pr) => (pr.completed = false));
          q.progress = 0;
          this.broadcastSound('locked', p.x, p.y, p.z, 12);
          this.sendTo(p.id, MSG.ERROR, { message: 'Falsches Buch! Tipp: Prüfe die römischen Zahlen I–IV auf den Gemälden.' });
        }
        break;
      }

      case 'gramophone':
        this.broadcastSound('gramophone', prop.pos.x, prop.pos.y, prop.pos.z, 18, { melody: prop.melody });
        this.sendTo(p.id, MSG.PUZZLE_PROMPT, {
          mode: 'note',
          title: 'Kratzendes Grammophon',
          body: `Aus dem Trichter klingt deutlich diese 5-Ton-Melodie für den Ballsaal-Flügel:\n\n${prop.melody.join(' — ')}`,
        });
        break;

      case 'steam_valve': {
        const q = this.quests.activeQuests.find((aq) => aq.id === prop.questId);
        if (!q) return;
        prop.level = (prop.level % 3) + 1;
        prop.label = prop.label.replace(/\[Stufe \d\]/, `[Stufe ${prop.level}]`);
        q.data.current[prop.valveIdx] = prop.level;
        this.broadcastSound('steam', prop.pos.x, prop.pos.y, prop.pos.z, 14);
        let matches = 0;
        for (let i = 0; i < 3; i++) if (q.data.current[i] === q.data.targets[i]) matches++;
        q.progress = matches;
        if (matches === 3) this.completeQuestById(q.id, null, p);
        break;
      }

      case 'morgue_drawer':
        if (prop.isCorrect) {
          prop.completed = true;
          this.broadcastSound('pickup', p.x, p.y, p.z, 8);
          this.completeQuestById(prop.questId, null, p);
        } else {
          this.broadcastSound('jumpscare', prop.pos.x, prop.pos.y, prop.pos.z, 22);
          this.entities.emitNoise(prop.pos.x, prop.pos.y, prop.pos.z, 24, 1.5, p.id);
          p.sanity = Math.max(0, p.sanity - 18);
          this.sendTo(p.id, MSG.SCARE_EVENT, { kind: 'locker_rip' });
          this.sendTo(p.id, MSG.ERROR, { message: 'Falscher Schub! Etwas klopft wütend von innen!' });
        }
        break;

      case 'bell_totem': {
        const q = this.quests.activeQuests.find((aq) => aq.id === prop.questId);
        if (!q) return;
        const symbols = ['SONNE', 'MOND', 'AUGEN', 'SCHÄDEL'];
        const nextIdx = (symbols.indexOf(prop.symbol) + 1) % symbols.length;
        prop.symbol = symbols[nextIdx];
        prop.label = `Totem ${prop.totemIdx + 1}: ${prop.symbol}`;
        q.data.current[prop.totemIdx] = prop.symbol;
        this.broadcastSound('stone_turn', prop.pos.x, prop.pos.y, prop.pos.z, 12);
        let ok = 0;
        for (let i = 0; i < 3; i++) if (q.data.current[i] === q.data.symbols[i]) ok++;
        q.progress = ok;
        if (ok === 3) this.completeQuestById(q.id, null, p);
        break;
      }

      case 'heavy_relic':
        if (!prop.carriers) prop.carriers = [];
        if (prop.carriers.includes(p.id)) {
          prop.carriers = prop.carriers.filter((c) => c !== p.id);
          p.carryingHeavyId = null;
        } else {
          prop.carriers.push(p.id);
          p.carryingHeavyId = prop.id;
          this.sendTo(p.id, MSG.EVENT_FEED, {
            text: prop.carriers.length >= 2
              ? prop.isCorpse
                ? 'Zu zweit tragt ihr die Last flott weiter!'
                : 'Zu zweit tragt ihr das Objekt flott zur Lobby!'
              : 'Sehr schwer! Ein zweiter Spieler kann ebenfalls E drücken zum Mittragen.',
            level: 'info',
          });
        }
        break;

      case 'ringing_phone':
        prop.completed = true;
        this.broadcastSound('pickup', p.x, p.y, p.z, 8);
        this.completeQuestById(prop.questId, null, p);
        break;

      case 'ectoplasm':
        this.cleanEctoplasm(p, prop);
        break;

      case 'broken_lamp':
        prop.completed = true;
        this.broadcastSound('beep', p.x, p.y, p.z, 8);
        this.advanceQuest(prop.questId, 1, p);
        break;

      case 'squeak_doll':
        prop.completed = true;
        this.broadcastSound('squeak', p.x, p.y, p.z, 22);
        this.entities.emitNoise(p.x, p.y, p.z, 22, 1.4, p.id);
        this.advanceQuest(prop.questId, 1, p);
        break;

      case 'delivery_table':
        if (p.carryingQuestItems.includes('silver_cloche')) {
          p.carryingQuestItems = p.carryingQuestItems.filter((t) => t !== 'silver_cloche');
          prop.completed = true;
          this.broadcastSound('service_bell', p.x, p.y, p.z, 12);
          this.completeQuestById(prop.questId, null, p);
        } else {
          this.sendTo(p.id, MSG.ERROR, { message: 'Hole zuerst die silberne Servierglocke aus der Großküche!' });
        }
        break;

      case 'quest_bell': {
        const q = this.quests.activeQuests.find((aq) => aq.id === prop.questId);
        if (!q) return;
        this.broadcastSound('service_bell', prop.pos.x, prop.pos.y, prop.pos.z, 26);
        this.entities.emitNoise(prop.pos.x, prop.pos.y, prop.pos.z, 26, 1.6, p.id);
        if (prop.bellOrder === q.data.currentIdx) {
          prop.completed = true;
          q.data.currentIdx++;
          this.advanceQuest(q.id, 1, p);
        } else {
          this.sendTo(p.id, MSG.ERROR, { message: 'Falsche Klingel-Reihenfolge! Schau auf die Schicht-Tafel.' });
        }
        break;
      }

      case 'cctv_sigil':
        prop.completed = true;
        this.quests.cctvAnomaly = null;
        this.broadcastSound('beep', p.x, p.y, p.z, 12);
        this.completeQuestById(prop.questId, null, p);
        break;

      case 'infected_node':
        prop.completed = true;
        this.broadcastSound('crate_smash', prop.pos.x, prop.pos.y, prop.pos.z, 16);
        if (Math.random() < 0.45) this.entities.spawnRunnerNear(prop.pos);
        this.advanceQuest(prop.questId, 1, p);
        break;

      case 'distress_beacon':
        prop.completed = true;
        this.broadcastSound('alarm_siren', prop.pos.x, prop.pos.y, prop.pos.z, 28);
        this.entities.emitNoise(prop.pos.x, prop.pos.y, prop.pos.z, 34, 2.0, p.id);
        this.entities.spawnRunnerNear(prop.pos);
        this.completeQuestById(prop.questId, null, p);
        break;

      case 'final_breaker': {
        if (prop.pulled) return;
        prop.pulled = true;
        prop.completed = true;
        this.broadcastSound('spark', prop.pos.x, prop.pos.y, prop.pos.z, 22);
        this.entities.emitNoise(prop.pos.x, prop.pos.y, prop.pos.z, 26, 1.7, p.id);
        const done = this.advanceQuest(prop.questId, 1, p);
        if (done) {
          this.quests.unlockedFlags.exitUnlocked = true;
          this.broadcastFeed('NOT-ENTRIEGELUNG KOMPLETT! Alle sofort zum Haupteingang in der Lobby!', 'important');
        }
        break;
      }

      case 'secret_tp':
        prop.completed = true;
        this.broadcastSound('pickup', p.x, p.y, p.z, 6);
        if (p.secretTic?.id === 'secret_tp') this.advanceSecretTic(p, 1);
        break;

      case 'secret_duck':
        prop.completed = true;
        this.broadcastSound('squeak', p.x, p.y, p.z, 18);
        if (p.secretTic?.id === 'secret_golden_duck') this.advanceSecretTic(p, 1);
        else {
          p.coins += 20;
          this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Du hast die Goldene Ente gefunden! +20 Trinkgeld', level: 'good' });
        }
        break;

      case 'pink_vinyl':
        prop.completed = true;
        this.startPinkNightmare(36);
        break;
    }
  }

  onCryptOpened(actor) {
    if (this.quests.unlockedFlags.cryptOpened) return;
    this.quests.unlockedFlags.cryptOpened = true;
    const camp = this.quests.activeQuests.find((q) => q.template === 'burn_corpse_campaign');
    if (camp && camp.progress < 1) {
      camp.progress = 1;
    }
    if (actor) this.awardScore(actor, 300, true);
  }

  breachSecretWall(actor) {
    const d = this.doorsState['d_laun_secret'];
    if (!d || !d.locked) return;
    d.locked = false;
    d.open = true;
    this.broadcastSound('brick_break', -16, -4.5, -18, 26);
    this.entities.emitNoise(-16, -4.5, -18, 28, 1.8, actor?.id);
    this.onCryptOpened(actor);
    this.broadcastFeed(`${actor?.name || 'Jemand'} hat den Geheimgang in der Wäscherei aufgebrochen!`, 'important');
  }

  burnFounderCorpse(p, furnaceKind) {
    if (this.quests.unlockedFlags.corpseBurned) return;
    const corpse = this.quests.props.find((pr) => pr.isCorpse && !pr.completed);
    if (!corpse) return;
    const nearFurnace =
      p.carryingHeavyId === corpse.id ||
      Math.hypot(corpse.pos.x - p.x, corpse.pos.z - p.z) < 5.5;
    if (!nearFurnace) {
      this.sendTo(p.id, MSG.ERROR, { message: 'Bringt zuerst die verfluchte Leiche aus dem Untergeschoss hierher!' });
      return;
    }

    if (furnaceKind === 'garden_furnace') {
      const hasFuel = p.slots.some((s) => s && (s.itemId === 'lighter_fuel' || s.itemId === 'flare_gun'));
      if (!hasFuel) {
        this.sendTo(p.id, MSG.ERROR, {
          message: 'Der Ofen ist kalt! Holt Weih-Benzin und Zünder (liegen in Küche und Heizungskeller) oder schießt mit der Leuchtpistole hinein.',
        });
        return;
      }
      const fuelIdx = p.slots.findIndex((s) => s && s.itemId === 'lighter_fuel');
      if (fuelIdx !== -1) p.slots[fuelIdx] = null;
    }

    // Burn complete! Unlock Main Lobby Escape!
    corpse.completed = true;
    if (corpse.carriers) {
      corpse.carriers.forEach((cid) => {
        const cp = this.players.get(cid);
        if (cp) cp.carryingHeavyId = null;
      });
      corpse.carriers = [];
    }

    this.quests.unlockedFlags.corpseBurned = true;
    this.quests.unlockedFlags.exitUnlocked = true;
    this.alarmTimer = 35;

    const camp = this.quests.activeQuests.find((q) => q.template === 'burn_corpse_campaign');
    if (camp) {
      this.completeQuestById(camp.id, null, p);
    }

    this.awardScore(p, 1000, true);
    this.broadcastSound('fire_roar', p.x, p.y, p.z, 35);
    this.broadcastSound('alarm_siren', 0, 0, 0, 50);
    this.broadcastBMovie('DIREKTOR', 'NEIN!! MEINE ÜBERRESTE!! FLIEHT, WENN IHR KÖNNT!!', 0.65, 0.88);
    this.broadcast(MSG.CHAPTER_BANNER, {
      act: this.quests.act,
      title: 'FLUCH GEBROCHEN — FLUCHT ZUR LOBBY!',
      subtitle: 'Der Haupteingang im Erdgeschoss ist OFFEN! Rennt um euer Leben!',
    });
    this.broadcastFeed('DIE LEICHE BRENNT! Haupteingang [EG Lobby] ist entriegelt — ALLE RAUS HIER!', 'important');
  }

  startPinkNightmare(durationSec = 36) {
    this.pinkNightmareTimer = Math.max(this.pinkNightmareTimer, durationSec);
    this.broadcast(MSG.PINK_NIGHTMARE, { active: true, duration: durationSec });
    this.broadcastFeed('♥ OH NEIN… ALLES WIRD PINK! ♥', 'important');
  }

  spawnMonsterKillLoot(e) {
    const positivePool = ['soul_pouch', 'medkit', 'ammo_pack', 'spellbook_chaos', 'defib', 'salt', 'flare_gun', 'turbo_lamp'];
    const cursedPool = ['cursed_trophy', 'cursed_box', 'blood_chalice', 'gas_can', 'alarm_horn', 'oil_slick', 'spellbook_cursed'];
    const isPositive = Math.random() < 0.6;
    const itemId = pick(isPositive ? positivePool : cursedPool);
    this.spawnDroppedItem(itemId, e.x + 0.35, e.y + 0.2, e.z);
  }

  castSpellbook(p, isCursed = false, slot = null) {
    if (!this.spellState) return;
    let codename = null;
    if (slot) {
      if (!Array.isArray(slot.pages) || slot.pages.length === 0) {
        slot.pages = rollBookPages(this.spellState, isCursed, Math.max(1, slot.charges ?? 3));
      }
      codename = slot.pages.shift();
      slot.charges = (slot.charges ?? 3) - 1;
      if (slot.charges <= 0) {
        const idx = p.slots.indexOf(slot);
        if (idx !== -1) p.slots[idx] = null;
      }
    }
    const spellId = (codename && this.spellState.idByName[codename]) || rollBookSpell(this.spellState, isCursed);
    this.castSpell(p, spellId, 'book');
  }

  // Runs a spell and tells everyone. Only the code name and the visible effect
  // are announced. Anonymous spells (the rat) hide who cast them.
  castSpell(p, spellId, source = 'book') {
    const spell = getSpell(spellId);
    if (!spell || !this.spellState) return;
    const codename = this.spellState.nameById[spellId];
    const effectText = spell.cast(this, p);
    const fromWall = source === 'wall';
    const casterName = spell.anonymous ? null : p.name;

    this.broadcastSound(spell.kind === 'bad' ? 'jumpscare' : 'spell_good', p.x, p.y, p.z, fromWall ? 60 : 26);
    this.broadcast(MSG.SPELL_CAST, {
      casterName,
      codename,
      effectText,
      kind: spell.kind,
      source,
      x: p.x,
      y: p.y,
      z: p.z,
    });
    const who = casterName ? `${casterName} ${fromWall ? 'liest die Wandinschrift' : 'liest'}` : 'Jemand flüstert';
    this.broadcastFeed(`${who} »${codename}«: ${effectText}`, spell.kind === 'bad' ? 'danger' : 'important');
    if (spell.kind === 'good') this.awardScore(p, fromWall ? 250 : 60, false);
  }

  spawnWallSpell(announce = false) {
    if (!this.spellState) return;
    const spot = pickWallSpot(new Set(this.wallSpells.map((w) => w.roomId)));
    if (!spot) return;
    const spellId = rollWallSpellId();
    const wall = { id: `wall_${this.wallSeq++}`, codename: this.spellState.nameById[spellId], ...spot };
    this.wallSpells.push(wall);
    this.wallSpellIds.set(wall.id, spellId);
    if (announce) this.broadcastFeed('Irgendwo im Haus sind neue Worte an einer Wand erschienen…', 'important');
  }

  readWallSpell(p, wallId) {
    const idx = this.wallSpells.findIndex((w) => w.id === wallId);
    if (idx === -1) return;
    const wall = this.wallSpells[idx];
    const near = Math.hypot(wall.pos[0] - p.x, wall.pos[2] - p.z) < 3.5 && Math.abs(wall.pos[1] - 1.65 - p.y) < 1.8;
    if (!near) return;
    this.wallSpells.splice(idx, 1);
    const spellId = this.wallSpellIds.get(wallId);
    this.wallSpellIds.delete(wallId);
    this.castSpell(p, spellId, 'wall');
  }

  // ------------------------------------------------------------ rat curse

  turnIntoRat(victim, caster, opts = {}) {
    victim.isRat = true;
    victim.ratCasterId = caster.id;
    victim.ratSelfLoveTimer = opts.selfLoveSec || 0;
    victim.ratOrphanTimer = 0;
    victim.sizeScale = 1;
    victim.sizeTimer = 0;
    victim.hidingSpotId = null;
    if (victim.carryingHeavyId) {
      const prop = this.quests.props.find((pr) => pr.id === victim.carryingHeavyId);
      if (prop && prop.carriers) prop.carriers = prop.carriers.filter((cid) => cid !== victim.id);
      victim.carryingHeavyId = null;
    }
    this.broadcastSound('squeak', victim.x, victim.y, victim.z, 18);
    this.sendTo(victim.id, MSG.EVENT_FEED, {
      text: 'Du bist eine Ratte! Nur durch einen Akt der Liebe kannst du zurückverwandelt werden.',
      level: 'danger',
    });
    if (caster.id !== victim.id) {
      this.sendTo(caster.id, MSG.RAT_SECRET, { victimId: victim.id, victimName: victim.name, text: ratHint(victim.name) });
    }
  }

  cureRat(victim, text) {
    victim.isRat = false;
    victim.ratCasterId = null;
    victim.ratSelfLoveTimer = 0;
    victim.ratOrphanTimer = 0;
    this.broadcastSound('rescue_fanfare', victim.x, victim.y, victim.z, 20);
    this.broadcastFeed(text, 'good');
  }

  handleRatInteract(p, targetId) {
    const rat = this.players.get(targetId);
    if (!rat || !rat.isRat || rat.id === p.id) return;
    if (Math.hypot(rat.x - p.x, rat.z - p.z) > 2.4 || Math.abs(rat.y - p.y) > 1.8) return;
    if (rat.ratCasterId === p.id) {
      this.cureRat(rat, `Ein Akt der Liebe! ${rat.name} ist wieder ein Mensch.`);
      this.awardScore(p, 150, false);
      return;
    }
    this.broadcastSound('squeak', rat.x, rat.y, rat.z, 10);
    this.sendTo(p.id, MSG.EVENT_FEED, {
      text: pick(['Die Ratte quiekt empört.', 'Die Ratte schnuppert an dir. Mehr passiert nicht.', 'Du streichelst die Ratte. Sie bleibt eine Ratte.']),
      level: 'info',
    });
  }

  ratRefuse(p) {
    const now = Date.now();
    if (now - (p.lastRatRefuse || 0) < 1500) return;
    p.lastRatRefuse = now;
    this.sendTo(p.id, MSG.EVENT_FEED, { text: 'Als Ratte kommst du da nicht ran. Quiek.', level: 'warn' });
  }

  updatePlayerMagic(p, dt) {
    if (p.sizeTimer > 0) {
      p.sizeTimer -= dt;
      if (p.sizeTimer <= 0) {
        p.sizeTimer = 0;
        p.sizeScale = 1;
      }
    }
    if (!p.isRat) return;
    if (p.ratSelfLoveTimer > 0) {
      p.ratSelfLoveTimer -= dt;
      if (p.ratSelfLoveTimer <= 0) this.cureRat(p, `${p.name} hat gelernt, sich selbst zu lieben, und ist wieder ein Mensch.`);
      return;
    }
    // If the caster left the game, nobody could ever break the curse.
    const caster = this.players.get(p.ratCasterId);
    if (!caster || caster.disconnected) {
      p.ratOrphanTimer += dt;
      if (p.ratOrphanTimer > 30) this.cureRat(p, `Der Fluch auf ${p.name} verblasst. Niemand ist mehr da, der ihn brechen könnte.`);
    } else {
      p.ratOrphanTimer = 0;
    }
  }

  clearPlayerMagic(p) {
    p.isRat = false;
    p.ratCasterId = null;
    p.ratSelfLoveTimer = 0;
    p.ratOrphanTimer = 0;
    p.sizeScale = 1;
    p.sizeTimer = 0;
  }

  cleanEctoplasm(p, prop) {
    prop.completed = true;
    this.broadcastSound('splash', p.x, p.y, p.z, 8);
    this.advanceQuest(prop.questId, 1, p);
  }

  handlePuzzleSubmit(p, msg) {
    if (msg.mode === 'keypad') {
      const q = this.quests.activeQuests.find((aq) => aq.id === msg.questId);
      if (!q) return;
      if (String(msg.code).trim() === q.data.code) {
        this.broadcastSound('beep', p.x, p.y, p.z, 12);
        if (q.template === 'guest_ledger') {
          this.doorsState['d_corr_suite13'].locked = false;
          this.broadcastFeed('Rezeptions-Safe geknackt! Der Schlüssel zu Suite 13 (OG) wurde freigeschaltet!', 'important');
        }
        this.completeQuestById(q.id, msg.propId, p);
      } else {
        this.broadcastSound('locked', p.x, p.y, p.z, 10);
        this.sendTo(p.id, MSG.ERROR, { message: 'Falscher Zahlencode!' });
      }
    } else if (msg.mode === 'piano_note') {
      const note = String(msg.note || '');
      this.broadcastSound('piano_note', p.x, p.y, p.z, 22, { note });
      this.entities.emitNoise(p.x, p.y, p.z, 20, 1.3, p.id);
      const q = this.quests.activeQuests.find((aq) => aq.template === 'ballroom_melody');
      if (!q) return;
      if (note === q.data.expected[q.data.currentIdx]) {
        q.data.currentIdx++;
        this.advanceQuest(q.id, 1, p);
      } else {
        q.data.currentIdx = 0;
        q.progress = 0;
        this.sendTo(p.id, MSG.ERROR, { message: `Schiefer Ton! Erwartet war "${q.data.expected[0]}" – Melodie beginnt von vorn.` });
      }
    } else if (msg.mode === 'pa_callout') {
      const q = this.quests.activeQuests.find((aq) => aq.template === 'pa_calibration');
      if (q) this.completeQuestById(q.id, null, p);
    }
  }

  advanceQuest(questId, amount, actor) {
    const q = this.quests.activeQuests.find((aq) => aq.id === questId);
    if (!q) return false;
    q.progress = Math.min(q.target, q.progress + amount);
    if (actor) actor.stats.questsHelped += 1;
    if (q.progress >= q.target) {
      this.completeQuestById(questId, null, actor);
      return true;
    }
    return false;
  }

  completeQuestById(questId, specificPropId = null, actor = null) {
    const idx = this.quests.activeQuests.findIndex((q) => q.id === questId);
    if (idx === -1) return;
    const [q] = this.quests.activeQuests.splice(idx, 1);
    q.progress = q.target;
    this.quests.completedQuests.push(q);
    this.quests.removeQuestProps(questId);

    for (const pl of this.players.values()) {
      pl.coins += q.reward;
      pl.stats.coinsEarned += q.reward;
      this.awardScore(pl, 150, false);
    }
    if (actor) {
      actor.stats.questsHelped += 1;
      this.awardScore(actor, 100, false);
    }

    this.broadcastSound('quest_done', 0, 0, 0, 100);
    this.broadcastFeed(`Auftrag erledigt: "${q.title}" (+${q.reward} Trinkgeld für alle!)`, 'good');

    const remainingMain = this.quests.activeQuests.filter((aq) => aq.type === 'main').length;
    if (remainingMain === 0 && this.quests.act < this.quests.maxActs && !this.pendingNextAct) {
      this.pendingNextAct = this.quests.act + 1;
      this.pendingBranchTimer = 12;

      const sorted = [...this.players.values()]
        .map((pl) => ({
          name: pl.name,
          score: pl.score || 0,
          headshots: pl.stats.headshots || 0,
          civiliansSaved: pl.stats.civiliansSaved || 0,
          civiliansShot: pl.stats.civiliansShot || 0,
        }))
        .sort((a, b) => b.score - a.score);
      const totalShotsBad = sorted.reduce((acc, s) => acc + s.civiliansShot, 0);
      const totalSaved = sorted.reduce((acc, s) => acc + s.civiliansSaved, 0);
      const rank = totalShotsBad > 0 ? 'B' : totalSaved > 0 ? 'S' : 'A';

      this.broadcast(MSG.STAGE_CLEAR, {
        act: this.quests.act,
        nextAct: this.pendingNextAct,
        rank,
        mvp: sorted[0]?.name || 'Team',
        rankings: sorted,
      });
    }
  }

  advanceToNextChapter(branch = 'stealth', chosenBy = 'Team') {
    if (!this.pendingNextAct) return;
    const nextAct = this.pendingNextAct;
    this.pendingNextAct = null;
    this.pendingBranchTimer = 0;
    this.branchMode = branch;

    if (branch === 'risk') {
      const rm = pick(['dining', 'boiler', 'library', 'san_hall']);
      const c = getRoomCenter(rm);
      this.spawnDroppedItem(pick(['shotgun', 'flare_gun', 'ammo_pack']), c.x, c.y + 0.3, c.z);
      this.entities.spawnRunnerNear(c);
    } else {
      for (const pl of this.players.values()) {
        if (pl.alive) {
          pl.hp = Math.min(100, pl.hp + 30);
          pl.sanity = Math.min(100, pl.sanity + 30);
        }
      }
    }

    this.quests.startAct(nextAct);
    offerPerks(this);
    this.entities.syncForAct(nextAct);
    this.spawnCiviliansForAct(nextAct);
    if (this.spellState && Math.random() < 0.15 + this.spellState.moon.wallBonus * 0.5) {
      this.spawnWallSpell(true);
    }

    const chapTitle = CHAPTER_TITLES[nextAct - 1] || `KAPITEL ${nextAct}`;
    const routeText =
      branch === 'risk'
        ? `RISIKO-ROUTE gewählt (${chosenBy}) — Doppelte Punkte & mehr Action!`
        : `SCHLEICH-ROUTE gewählt (${chosenBy}) — +30 HP & Nerven für alle!`;

    this.broadcast(MSG.CHAPTER_BANNER, {
      act: nextAct,
      title: chapTitle,
      subtitle: nextAct === this.quests.maxActs
        ? 'FINALE! Entriegelt die 3 Not-Schalter und flieht zur Lobby!'
        : routeText,
    });
    this.broadcastSound('chapter_gong', 0, 0, 0, 100);
    this.broadcastBMovie('DIREKTOR', pick(BMOVIE_LINES.director), 0.72, 0.92);
  }

  tripRoomPower(roomId, duration = 18) {
    this.roomPower[roomId] = duration;
    const c = getRoomCenter(roomId);
    this.broadcastSound('power_down', c.x, c.y, c.z, 20);
  }

  triggerVoiceMimic(entity, targetPlayer) {
    // Sometimes the house copies you: only you hear your own voice, from the dark.
    const own = this.voiceClipsByPlayer.get(targetPlayer.id);
    if (own && own.length > 0 && Math.random() < 0.35) {
      const clip = own[Math.floor(Math.random() * own.length)];
      this.sendTo(targetPlayer.id, MSG.VOICE_MIMIC, {
        x: entity.x,
        y: entity.y,
        z: entity.z,
        fromName: targetPlayer.name,
        mime: clip.mime,
        data: clip.data,
        disguised: true,
      });
      return;
    }
    if (this.voiceClips.length > 0) {
      const otherClips = this.voiceClips.filter((c) => c.fromId !== targetPlayer.id);
      const clip = pick(otherClips.length > 0 ? otherClips : this.voiceClips);
      this.broadcast(MSG.VOICE_MIMIC, {
        x: entity.x,
        y: entity.y,
        z: entity.z,
        fromName: clip.fromName,
        mime: clip.mime,
        data: clip.data,
        disguised: false,
      });
    } else {
      this.broadcastSound('whisper_mimic', entity.x, entity.y, entity.z, 20);
    }
  }

  triggerDoppelgangerVoice(entity, victimId, victimName) {
    const specific = this.voiceClipsByPlayer.get(victimId);
    if (specific && specific.length > 0) {
      const clip = pick(specific);
      this.broadcast(MSG.VOICE_MIMIC, {
        x: entity.x,
        y: entity.y,
        z: entity.z,
        fromName: victimName,
        mime: clip.mime,
        data: clip.data,
        disguised: true,
      });
    } else {
      this.broadcastSound('whisper_mimic', entity.x, entity.y, entity.z, 20);
    }
  }

  endMatch(victory, summary) {
    this.stopLoop();
    this.phase = 'ended';

    const list = [...this.players.values()];
    const pickAward = (title, fn, fmt) => {
      let best = list[0];
      let bestVal = -Infinity;
      for (const pl of list) {
        const val = fn(pl);
        if (val > bestVal) {
          bestVal = val;
          best = pl;
        }
      }
      return best ? { title, playerName: best.name, value: fmt(bestVal) } : null;
    };

    const awards = [
      pickAward('Arcade-Punktekönig', (pl) => pl.score || 0, (v) => `${v} Punkte`),
      pickAward('Scharfschütze (Headshots)', (pl) => pl.stats.headshots || 0, (v) => `${v} Treffer`),
      pickAward('Gäste-Schreck (Fehl-Schüsse)', (pl) => pl.stats.civiliansShot || 0, (v) => `${v} Gäste getroffen`),
      pickAward('Lautester Schreihals', (pl) => pl.stats.loudSeconds, (v) => `${v.toFixed(1)}s Gebrüll`),
      pickAward('Bester Tatort-Fotograf', (pl) => pl.stats.photosTaken, (v) => `${v} Fotos`),
      pickAward('Schutzengel der Schicht', (pl) => pl.stats.revives, (v) => `${v} Wiederbelebungen`),
      pickAward('Moralischer Totalausfall', (pl) => pl.stats.dilemmasBad || 0, (v) => `${v} Chaos-Entscheidungen`),
      ...(list.some((pl) => (pl.stats.babiesSaved || 0) > 0)
        ? [pickAward('Babysitter des Grauens', (pl) => pl.stats.babiesSaved || 0, (v) => `${v} Baby gerettet`)]
        : []),
    ].filter(Boolean);

    this.broadcast(MSG.MATCH_OVER, {
      victory,
      summary,
      elapsedSec: Math.round(this.elapsedSec),
      completedCount: this.quests.completedQuests.length,
      polaroids: this.polaroids,
      awards,
    });
  }

  broadcastWorldState() {
    const playersState = [...this.players.values()]
      .filter((p) => !p.disconnected)
      .map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      color: p.color,
      hat: p.hat,
      x: Number(p.x.toFixed(3)),
      y: Number(p.y.toFixed(3)),
      z: Number(p.z.toFixed(3)),
      yaw: Number(p.yaw.toFixed(3)),
      pitch: Number(p.pitch.toFixed(3)),
      crouching: p.crouching,
      sprinting: p.sprinting,
      flashlightOn: p.flashlightOn,
      talkingRadio: p.talkingRadio,
      inIntercom: p.inIntercom,
      voiceLevel: Number(p.voiceLevel.toFixed(2)),
      alive: p.alive,
      hp: Math.round(p.hp),
      stamina: Math.round(p.stamina),
      sanity: Math.round(p.sanity),
      coins: p.coins,
      score: p.score || 0,
      combo: p.combo || 1,
      slots: p.charId === 'archiv' ? p.slots.map((sl) => this.withPageHints(sl)) : p.slots,
      charId: p.charId,
      skill: skillState(this, p),
      perks: p.perks || [],
      activeSlot: p.activeSlot,
      carryingHeavyId: p.carryingHeavyId,
      carryingQuestItems: p.carryingQuestItems,
      hidingSpotId: p.hidingSpotId,
      speedBoost: (p.speedBoostTimer || 0) > 0,
      blindSec: Math.ceil(p.blindTimer || 0),
      invertSec: Math.ceil(p.invertTimer || 0),
      screamSec: Math.ceil(p.screamTimer || 0),
      slowSec: Math.ceil(p.slowTimer || 0),
      trappedSec: Math.ceil(p.trappedTimer || 0),
      isRat: Boolean(p.isRat),
      size: Number((p.sizeScale || 1).toFixed(2)),
    }));

    const entitiesState = this.entities.entities
      .filter((e) => e.hp > 0)
      .map((e) => ({
        id: e.id,
        type: e.type,
        code: e.code,
        title: e.title,
        boss: e.boss,
        hp: e.hp,
        maxHp: e.maxHp,
        x: Number(e.x.toFixed(2)),
        y: Number(e.y.toFixed(2)),
        z: Number(e.z.toFixed(2)),
        yaw: Number(e.yaw.toFixed(2)),
        state: e.state,
        frozen: e.frozen,
        disguise: e.disguise,
        speaking: e.speakingTimer > 0,
        windup: e.windupTimer > 0,
        say: e.sayTimer > 0 ? e.sayText : null,
        ...(e.type === 'jester' ? { tempo: Number(e.tempo.toFixed(2)), popped: e.popped } : {}),
      }));

    const propsState = this.quests.props
      .filter((pr) => !pr.completed)
      .map((pr) => ({
        id: pr.id,
        kind: pr.kind,
        roomId: pr.roomId,
        pos: pr.pos,
        label: pr.label,
        cctvOnly: Boolean(pr.cctvOnly),
        isCorpse: Boolean(pr.isCorpse),
        colorTag: pr.colorTag,
        carriers: pr.carriers || [],
      }));

    const cratesOut = this.cratesState
      .filter((c) => !c.broken)
      .map((c) => ({ id: c.id, kind: c.kind, pos: c.pos, label: c.label }));

    const questsState = this.quests.activeQuests.map((q) => ({
      id: q.id,
      type: q.type,
      title: q.title,
      description: q.description,
      progress: q.progress,
      target: q.target,
      timeLeft: typeof q.timeLeft === 'number' ? Math.ceil(q.timeLeft) : null,
    }));

    const slow = {
      roomPower: this.roomPower,
      manualLightsOff: this.manualLightsOff,
      doors: this.doorsState,
      crates: cratesOut,
      props: propsState,
      droppedItems: this.droppedItems,
      wallSpells: this.wallSpells.map(({ id, codename, pos, rotY }) => ({ id, codename, pos, rotY })),
      saltPatches: this.saltPatches,
      quests: questsState,
      traps: this.traps.map(({ id, kind, x, y, z, armed }) => ({ id, kind, x, y, z, armed })),
      activeFurnace: this.activeFurnace,
    };
    this.stateTick++;
    const full = this.forceFullState || this.stateTick % FULL_STATE_EVERY === 0;
    this.forceFullState = false;
    const changed = {};
    for (const [key, value] of Object.entries(slow)) {
      const json = JSON.stringify(value);
      if (full || this.slowStateCache.get(key) !== json) {
        changed[key] = value;
        this.slowStateCache.set(key, json);
      }
    }

    this.broadcast(MSG.WORLD_STATE, {
      full,
      ...changed,
      act: this.quests.act,
      maxActs: this.quests.maxActs,
      elapsedSec: Math.round(this.elapsedSec),
      exitUnlocked: this.quests.unlockedFlags.exitUnlocked,
      globalBlackout: this.globalBlackoutTimer > 0,
      alarmActive: this.alarmTimer > 0,
      pinkNightmare: this.pinkNightmareTimer > 0,
      fates: fatesForClient(this),
      pets: petsForClient(this),
      projectiles: this.projectiles.map((pr) => ({
        id: pr.id,
        kind: pr.kind,
        x: Number(pr.x.toFixed(2)),
        y: Number(pr.y.toFixed(2)),
        z: Number(pr.z.toFixed(2)),
        vx: Number(pr.vx.toFixed(2)),
        vz: Number(pr.vz.toFixed(2)),
      })),
      players: playersState,
      entities: entitiesState,
      flares: this.flares,
      oilPuddles: this.oilPuddles,
      civilians: this.civilians,
    });
  }
}
