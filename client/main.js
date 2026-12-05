import * as THREE from 'three';
import {
  PLAYER_COLORS,
  PLAYER_HATS,
  MATCH_PRESETS,
  ITEMS,
  VENDING_STOCK,
  ACT_CLOCK_LABELS,
  MAX_PLAYERS,
  INVENTORY_SLOTS,
} from '../shared/constants.js';
import { CCTV_CAMERAS, getRoomAt } from '../shared/mapData.js';
import { MSG } from '../shared/protocol.js';
import { NetworkClient } from './network.js';
import { SoundEngine } from './audio.js';
import { VoiceManager } from './voice.js';
import { WorldScene } from './world.js';
import { initLobby, renderLobby } from './lobbyui.js';
import { drawMap, perkOfferBody, renderSkillBox, renderTeamBar, resetHudForMatch, showBriefing, toggleMap, trackExplored } from './hudui.js';
import { disposeObject } from './materials.js';
import { createPlayerAvatar, updatePlayerAvatar } from './avatars.js';
import { PlayerController } from './player.js';

// ======================== SETUP RENDERER & SCENE ========================
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
let ps1Mode = true;

function applyResolution() {
  const scale = ps1Mode ? 0.58 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(scale);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  document.getElementById('crt-overlay').classList.toggle('hidden', !ps1Mode);
}
applyResolution();
window.addEventListener('resize', applyResolution);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050608);
scene.fog = new THREE.FogExp2(0x050608, 0.055);
scene.add(new THREE.AmbientLight(0x28303d, 0.48));
scene.add(new THREE.HemisphereLight(0x3b4454, 0x161210, 0.32));

const mainCamera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 65);
const cctvCamera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.1, 65);
window.addEventListener('resize', () => {
  const aspect = window.innerWidth / window.innerHeight;
  mainCamera.aspect = aspect;
  mainCamera.updateProjectionMatrix();
  cctvCamera.aspect = aspect;
  cctvCamera.updateProjectionMatrix();
});

const net = new NetworkClient();
const sound = new SoundEngine();
const voice = new VoiceManager(net, sound);
const world = new WorldScene(scene);
const controller = new PlayerController(mainCamera, scene, sound);

// ======================== STATE ========================
let myId = null;
let isHost = false;
let currentPhase = 'lobby';
let lastJoinName = '';
let lastRoomCode = '';
let reconnecting = false;
let kicked = false;
// Rats this player cursed: only the caster gets to know (id -> { name, seenAsRat }).
const myRatVictims = new Map();
let ratSecretTimer = null;
let roomLocked = false;
let latestWorld = null;
let remoteAvatars = new Map();
let polaroids = [];
let activeModal = null; // null | 'shift' | 'vending' | 'polaroids' | 'puzzle' | 'pause' | 'dilemma'
let activeDilemmaId = null;
let dilemmaCountdownInterval = null;
let cctvActive = false;
let cctvIndex = 0;
let chatOpen = false;
let currentInteractTarget = null;
let secretTicState = null;
let lastEmfBeep = 0;
let lastInputSent = 0;
let lastLobbyMicSample = 0;

// ======================== DOM ELEMENTS ========================
const lobbyScreen = document.getElementById('lobby-screen');
const joinPanel = document.getElementById('join-panel');
const roomPanel = document.getElementById('room-panel');
const hud = document.getElementById('hud');
const pointerHint = document.getElementById('pointer-hint');
const interactPrompt = document.getElementById('interact-prompt');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const cctvOverlay = document.getElementById('cctv-overlay');
const endScreen = document.getElementById('end-screen');
const chatBox = document.getElementById('chat-box');
const chatInput = document.getElementById('chat-input');
const chatLog = document.getElementById('chat-log');

// ======================== INVITE LINK ========================
// Builds a DOM element whose children are nodes or plain text. Text from the
// server is never parsed as HTML, so a name or caption cannot inject markup.
function h(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.map((c) => c ?? ''));
  return node;
}

// Only JPEG data URLs (what the server accepts) may become an image source.
function polaroidCardContent(ph) {
  const img = document.createElement('img');
  if (typeof ph.dataUrl === 'string' && ph.dataUrl.startsWith('data:image/jpeg;base64,')) img.src = ph.dataUrl;
  return [img, h('strong', {}, ph.caption), h('br'), `von ${ph.authorName}`];
}

// An invite link looks like /?room=ABCD&key=... . Friends only type nothing and click once.
const urlParams = new URLSearchParams(location.search);
const inviteRoom = (urlParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
net.key = urlParams.get('key') || '';

// Random id for this browser. The host's "Entfernen" bans this id for the room.
// getRandomValues also works on plain http, randomUUID would not.
function loadClientId() {
  let id = '';
  try {
    id = localStorage.getItem('nn-client') || '';
  } catch {
    // Storage blocked, the id then only lives until the page is closed
  }
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    try {
      localStorage.setItem('nn-client', id);
    } catch {
      // Not important
    }
  }
  return id;
}
const clientId = loadClientId();

const RANDOM_NAMES = [
  'Nachtwächter', 'Hausmeisterin', 'Pagenjunge', 'Zimmermädchen', 'Portier',
  'Nachtschwester', 'Liftboy', 'Köchin', 'Gärtner', 'Praktikantin',
];
const nameInput = document.getElementById('input-name');
let savedName = '';
try {
  savedName = localStorage.getItem('nn-name') || '';
} catch {
  // Storage blocked, fall back to a random name
}
nameInput.value =
  savedName || `${RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)]} ${Math.floor(10 + Math.random() * 90)}`;

if (inviteRoom) {
  document.getElementById('input-room').value = inviteRoom;
  document.getElementById('room-row').classList.add('hidden');
  document.getElementById('invite-hint').classList.remove('hidden');
  document.getElementById('invite-room-code').textContent = inviteRoom;
  document.getElementById('btn-join').textContent = 'Beitreten';
}
nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('btn-join').click();
});
document.getElementById('input-room').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('btn-join').click();
});

document.getElementById('player-max').textContent = String(MAX_PLAYERS);

// Populate Lobby dropdowns
const selColor = document.getElementById('select-color');
PLAYER_COLORS.forEach((c) => {
  const o = document.createElement('option');
  o.value = c.id;
  o.textContent = c.name;
  selColor.appendChild(o);
});
const selHat = document.getElementById('select-hat');
PLAYER_HATS.forEach((h) => {
  const o = document.createElement('option');
  o.value = h.id;
  o.textContent = h.name;
  selHat.appendChild(o);
});
const selPreset = document.getElementById('select-preset');
Object.values(MATCH_PRESETS).forEach((pr) => {
  const o = document.createElement('option');
  o.value = pr.id;
  o.textContent = pr.label;
  selPreset.appendChild(o);
});
selPreset.value = 'standard';

// ======================== LOBBY HANDLERS ========================
voice.onStatusChange = (st) => {
  const badge = document.getElementById('mic-status-badge');
  badge.textContent = st.text;
};

document.getElementById('btn-join').addEventListener('click', async () => {
  const name = document.getElementById('input-name').value.trim();
  const roomCode = document.getElementById('input-room').value.trim().toUpperCase();
  const errEl = document.getElementById('join-error');
  errEl.textContent = '';

  lastJoinName = name;
  lastRoomCode = roomCode;
  try {
    if (name) localStorage.setItem('nn-name', name);
  } catch {
    // Storage blocked, not important
  }

  const ctx = sound.init();
  await voice.init(ctx);

  try {
    await net.connect();
    net.send(MSG.JOIN_ROOM, { name, roomCode, clientId });
  } catch {
    errEl.textContent = net.key
      ? 'Kein Zugang: Der Einladungslink ist abgelaufen oder unvollständig. Frag nach einem neuen Link.'
      : 'Verbindung zum Server fehlgeschlagen. Brauchst du einen Einladungslink?';
  }
});

const sendProfileUpdate = () => {
  net.send(MSG.UPDATE_PROFILE, {
    color: selColor.value,
    hat: selHat.value,
    presetId: selPreset.value,
  });
};
initLobby(net);
selColor.addEventListener('change', sendProfileUpdate);
selHat.addEventListener('change', sendProfileUpdate);
selPreset.addEventListener('change', sendProfileUpdate);

document.getElementById('btn-copy-link').addEventListener('click', () => {
  const code = document.getElementById('room-code-display').textContent;
  const params = new URLSearchParams({ room: code });
  if (net.key) params.set('key', net.key);
  const link = `${location.origin}/?${params}`;
  navigator.clipboard?.writeText(link).catch(() => {});
  pushFeed(`Einladungs-Link kopiert: ${link}`, 'good');
});

document.getElementById('btn-lock').addEventListener('click', () => {
  net.send(MSG.LOCK_ROOM, { locked: !roomLocked });
});

document.getElementById('btn-lobby-mute').addEventListener('click', () => {
  voice.setMuted(!voice.micMuted);
  document.getElementById('btn-lobby-mute').textContent = `Mikrofon: ${voice.micMuted ? 'AUS' : 'AN'}`;
});

document.getElementById('btn-start-match').addEventListener('click', () => {
  sound.init();
  net.send(MSG.START_MATCH);
});

document.getElementById('btn-play-again').addEventListener('click', () => {
  net.send(MSG.PLAY_AGAIN);
});

// ======================== NETWORK EVENTS ========================
net.on(MSG.WELCOME, (msg) => {
  myId = msg.playerId;
  isHost = msg.isHost;
  lastRoomCode = msg.roomCode || lastRoomCode;
  reconnecting = false;
  joinPanel.classList.add('hidden');
  roomPanel.classList.remove('hidden');
  document.getElementById('room-code-display').textContent = msg.roomCode;
});

net.on(MSG.KICKED, () => {
  kicked = true;
  document.exitPointerLock?.();
  hud.classList.add('hidden');
  lobbyScreen.classList.add('hidden');
  endScreen.classList.add('hidden');
  document.getElementById('kicked-screen').classList.remove('hidden');
});

net.on('_disconnected', () => {
  if (kicked) return;
  if (currentPhase !== 'playing' || !lastRoomCode || reconnecting) return;
  reconnecting = true;
  pushFeed('Verbindung kurz unterbrochen – versuche Wiedereinstieg…', 'warn');
  setTimeout(async () => {
    try {
      await net.connect();
      net.send(MSG.JOIN_ROOM, { name: lastJoinName, roomCode: lastRoomCode, clientId });
    } catch {
      reconnecting = false;
    }
  }, 2500);
});

net.on(MSG.ROOM_STATE, (msg) => {
  const wasPlaying = currentPhase === 'playing';
  currentPhase = msg.phase;
  isHost = msg.hostId === myId;
  document.getElementById('player-count').textContent = msg.players.length;
  document.getElementById('btn-start-match').classList.toggle('hidden', !isHost);
  document.getElementById('host-settings').classList.toggle('hidden', !isHost);
  selPreset.value = msg.presetId || 'standard';

  roomLocked = Boolean(msg.locked);
  document.getElementById('lock-badge').classList.toggle('hidden', !roomLocked);
  const lockBtn = document.getElementById('btn-lock');
  lockBtn.classList.toggle('hidden', !isHost);
  lockBtn.textContent = roomLocked ? 'Raum wieder öffnen' : 'Raum abschließen';

  renderLobby(msg, myId, isHost);
  voice.syncPeers(myId, msg.players);

  if (msg.phase === 'playing') {
    lobbyScreen.classList.add('hidden');
    endScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    pointerHint.classList.remove('hidden');
    if (!wasPlaying) {
      world.polaroidWallGroup.clear();
      world.polaroidCount = 0;
      polaroids = [];
      controller.reset(0, 0, 7.2, Math.PI);
      resetHudForMatch();
      showBriefing(msg.players.find((p) => p.id === myId), msg.players);
    }
  } else if (msg.phase === 'lobby') {
    endScreen.classList.add('hidden');
    hud.classList.add('hidden');
    lobbyScreen.classList.remove('hidden');
    document.getElementById('pink-overlay').classList.add('hidden');
    document.getElementById('blind-overlay').classList.add('hidden');
    document.getElementById('invert-overlay').classList.add('hidden');
    document.getElementById('dilemma-banner').classList.add('hidden');
    sound.stopPinkNightmareMusic();
    closeModal();
    exitCctv();
    if (document.pointerLockElement) document.exitPointerLock();
  }
});

// The server leaves out parts that did not change (doors, quests, items...),
// so merge each update into what we already have. A full update replaces all.
net.on(MSG.WORLD_STATE, (state) => {
  latestWorld = state.full || !latestWorld ? state : { ...latestWorld, ...state };
});

net.on(MSG.EVENT_FEED, (msg) => {
  pushFeed(msg.text, msg.level || 'info');
});

net.on(MSG.ERROR, (msg) => {
  if (currentPhase === 'lobby') {
    document.getElementById('join-error').textContent = msg.message;
  } else {
    pushFeed(msg.message, 'danger');
  }
});

net.on(MSG.SECRET_TIC, (msg) => {
  secretTicState = msg;
  const card = document.getElementById('hud-secret-card');
  const txt = document.getElementById('hud-secret-text');
  if (msg.tic) {
    card.classList.remove('hidden');
    txt.textContent = msg.done
      ? `✓ ${msg.tic.title} (Erledigt! +${msg.tic.reward})`
      : `${msg.tic.title}: ${msg.tic.description}`;
  }
});

net.on(MSG.POLAROID_ADDED, (msg) => {
  polaroids.push(msg.photo);
  world.addPolaroidToLobbyWall(msg.photo);
  pushFeed(`Neues Beweisfoto von ${msg.photo.authorName} (${msg.photo.caption})`, 'info');
});

net.on(MSG.SOUND_EVENT, (msg) => {
  sound.playWorldSound(msg.sound, msg.x, msg.y, msg.z, msg.radius, msg);
});

net.on(MSG.VOICE_MIMIC, (msg) => {
  voice.playMimicClip(msg.x, msg.y, msg.z, msg.mime, msg.data, Boolean(msg.disguised));
});

function showJumpscareFace(kind = 'generic', caption = '') {
  const ov = document.getElementById('jumpscare-overlay');
  const cv = document.getElementById('jumpscare-canvas');
  const capEl = document.getElementById('jumpscare-caption');
  const ctx = cv.getContext('2d');
  ctx.fillStyle = kind === 'blood_flash' ? '#2e0000' : '#080508';
  ctx.fillRect(0, 0, cv.width, cv.height);

  // Creepy high-contrast procedural face
  ctx.fillStyle = kind === 'mimic_reveal' ? '#cfc4b6' : '#ded6cb';
  ctx.beginPath();
  ctx.ellipse(210, 150, 95, 125, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hollow eye sockets + pinpoint glowing pupils
  ctx.fillStyle = '#050205';
  ctx.beginPath();
  ctx.ellipse(165, 118, 28, 32, -0.1, 0, Math.PI * 2);
  ctx.ellipse(255, 118, 28, 32, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kind === 'mirror_face' ? '#ffffff' : '#ff2222';
  ctx.fillRect(161, 114, 8, 8);
  ctx.fillRect(251, 114, 8, 8);

  // Screaming jaw
  ctx.fillStyle = '#090002';
  ctx.beginPath();
  ctx.ellipse(210, 224, 46, 62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2eadc';
  for (let i = -3; i <= 3; i++) {
    ctx.fillRect(204 + i * 11, 170, 7, 18);
    ctx.fillRect(204 + i * 11, 258, 7, 18);
  }

  capEl.textContent = caption;
  ov.classList.remove('hidden');
  controller.triggerShake(0.45);
  setTimeout(() => ov.classList.add('hidden'), 620);
}

net.on(MSG.JUMPSCARE, () => {
  showJumpscareFace('entity_hit', '');
});

net.on(MSG.SCARE_EVENT, (msg) => {
  if (msg.kind === 'explosion_shake') {
    controller.triggerShake(0.6);
    return;
  }
  const captions = {
    devour: 'VERSCHLUNGEN!',
    mimic_reveal: `${msg.label || 'DAS'} WAR KEIN FREUND!`,
    locker_rip: 'GEFUNDEN!',
    mirror_face: 'SCHAU NICHT HIN!',
    crate_mimic: 'FALLE!',
    blood_flash: 'DER KELCH FORDERT SEINEN PREIS',
  };
  showJumpscareFace(msg.kind, captions[msg.kind] || '');
});

let chapterTimer = null;
net.on(MSG.CHAPTER_BANNER, (msg) => {
  const el = document.getElementById('chapter-banner');
  document.getElementById('chapter-title').textContent = msg.title || `KAPITEL ${msg.act}`;
  document.getElementById('chapter-sub').textContent = msg.subtitle || '';
  el.classList.remove('hidden');
  if (chapterTimer) clearTimeout(chapterTimer);
  chapterTimer = setTimeout(() => el.classList.add('hidden'), 4200);
});

let bossBannerTimer = null;
net.on(MSG.BOSS_INTRO, (msg) => {
  const el = document.getElementById('boss-banner');
  document.getElementById('boss-code').textContent = msg.code || 'TYPE-XX';
  document.getElementById('boss-name').textContent = msg.title || 'UNBEKANNT';
  document.getElementById('boss-weakpoint').textContent = `SCHWACHPUNKT: ${msg.weakpoint || 'KOPF'}`;
  el.classList.remove('hidden');
  if (bossBannerTimer) clearTimeout(bossBannerTimer);
  bossBannerTimer = setTimeout(() => el.classList.add('hidden'), 3400);
});

let bmovieTimer = null;
net.on(MSG.BMOVIE_LINE, (msg) => {
  const el = document.getElementById('bmovie-sub');
  el.textContent = `[${msg.speaker}]: „${msg.text}“`;
  el.classList.remove('hidden');
  sound.speakBMovie(msg.text, msg.voicePitch || 1.0, msg.voiceRate || 1.05);
  if (bmovieTimer) clearTimeout(bmovieTimer);
  bmovieTimer = setTimeout(() => el.classList.add('hidden'), 4800);
});

let civBannerTimer = null;
net.on(MSG.CIVILIAN_EVENT, (msg) => {
  const el = document.getElementById('civilian-banner');
  el.classList.toggle('saved', msg.kind === 'saved');
  el.textContent =
    msg.kind === 'saved'
      ? `GAST GERETTET (${msg.actorName})! +${msg.deltaScore} PKT`
      : `FEHLER! ${msg.actorName} HAT ${msg.guestName.toUpperCase()} ANGESCHOSSEN! (${msg.deltaScore} PKT)`;
  el.classList.remove('hidden');
  if (civBannerTimer) clearTimeout(civBannerTimer);
  civBannerTimer = setTimeout(() => el.classList.add('hidden'), 3800);
});

net.on(MSG.STAGE_CLEAR, (msg) => {
  openStageClearModal(msg);
});

net.on(MSG.PINK_NIGHTMARE, (msg) => {
  document.getElementById('pink-overlay').classList.toggle('hidden', !msg.active);
  if (msg.active) {
    sound.startPinkNightmareMusic(msg.duration || 36);
  } else {
    sound.stopPinkNightmareMusic();
  }
});

// ======================== FLASHLIGHT POOL ========================
// A fixed number of SpotLights for other players' flashlights, given to the
// nearest ones each frame. A fixed count means no shader recompiles.
const FLASHLIGHT_POOL = 3;
const flashPool = [];
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
function assignFlashlightPool(remotePlayers) {
  if (flashPool.length === 0) {
    for (let i = 0; i < FLASHLIGHT_POOL; i++) {
      const s = new THREE.SpotLight(0xfff0cc, 0, 16, Math.PI / 5, 0.55, 1.5);
      scene.add(s, s.target);
      flashPool.push(s);
    }
  }
  const lit = [];
  for (const rp of remotePlayers) {
    const av = remoteAvatars.get(rp.id);
    if (!av || !av.userData.flashSpot.visible || !av.visible) continue;
    av.userData.flashSpot.getWorldPosition(tmpA);
    lit.push({ av, d: tmpA.distanceTo(controller.pos) });
  }
  lit.sort((a, b) => a.d - b.d);
  flashPool.forEach((s, i) => {
    const item = lit[i];
    if (!item || item.d > 30) {
      s.intensity = 0;
      return;
    }
    const anchor = item.av.userData.flashSpot;
    anchor.getWorldPosition(s.position);
    anchor.userData.target.getWorldPosition(tmpB);
    s.target.position.copy(tmpB);
    s.color.copy(anchor.color);
    s.intensity = 2.2;
  });
}

// ======================== FATES ========================
// Which fates hit a player: { bighead, disco, duckwalk, hideName, ... }.
function fatesFx(playerId) {
  const fx = {};
  for (const f of latestWorld?.fates || []) {
    if (f.kind === 'clones') fx.hideName = true;
    if (!f.targetIds || f.targetIds.includes(playerId)) fx[f.kind] = true;
  }
  return fx;
}

let lastFatesSig = '';
function renderFatesPanel(fates, players) {
  const panel = document.getElementById('hud-fates');
  const sig = fates.map((f) => `${f.id}:${f.sec}:${f.causedBy}`).join('|');
  if (sig === lastFatesSig) return;
  lastFatesSig = sig;
  panel.classList.toggle('hidden', fates.length === 0);
  const title = document.createElement('div');
  title.className = 'fates-title';
  title.textContent = 'Laufende Schicksale';
  const rows = fates.map((f) => {
    const row = document.createElement('div');
    row.className = 'fate-row';
    const who = f.targetIds
      ? f.targetIds.map((id) => players.find((p) => p.id === id)?.name || '?').join(', ')
      : 'alle';
    const top = document.createElement('div');
    top.textContent = `${f.label} · ${who} · ${Math.floor(f.sec / 60)}:${String(f.sec % 60).padStart(2, '0')}`;
    const blame = document.createElement('div');
    blame.className = 'fate-blame';
    blame.textContent = `Schuld: ${f.causedBy}`;
    row.append(top, blame);
    return row;
  });
  panel.replaceChildren(title, ...rows);
}

let spellBannerTimer = null;
net.on(MSG.SPELL_CAST, (msg) => {
  const el = document.getElementById('spell-banner');
  el.classList.toggle('bad', msg.kind === 'bad');
  el.classList.toggle('wall', msg.source === 'wall');
  const head = document.createElement('div');
  const who = msg.casterName
    ? `${msg.casterName} ${msg.source === 'wall' ? 'liest die Wandinschrift' : 'liest'}`
    : 'Jemand flüstert';
  head.textContent = `${who} »${msg.codename}«`;
  const body = document.createElement('div');
  body.className = 'spell-effect';
  body.textContent = msg.effectText;
  el.replaceChildren(head, body);
  el.classList.remove('hidden');
  if (spellBannerTimer) clearTimeout(spellBannerTimer);
  spellBannerTimer = setTimeout(() => el.classList.add('hidden'), msg.source === 'wall' ? 7000 : 4500);
});

net.on(MSG.PERK_OFFER, (msg) => {
  if (!Array.isArray(msg.options)) return;
  openModal('Aufstieg', (body) => {
    body.append(
      ...perkOfferBody(msg.options, (perkId) => {
        net.send(MSG.CHOOSE_PERK, { perkId });
        closeModal();
      })
    );
  });
});

net.on(MSG.RAT_SECRET, (msg) => {
  if (typeof msg.victimId !== 'string') return;
  myRatVictims.set(msg.victimId, { name: msg.victimName, seenAsRat: false });
  const box = document.getElementById('rat-secret');
  document.getElementById('rat-secret-text').textContent = msg.text;
  box.classList.remove('hidden');
  if (ratSecretTimer) clearTimeout(ratSecretTimer);
  ratSecretTimer = setTimeout(() => box.classList.add('hidden'), 14000);
});

let hitTimer = null;
let popupTimer = null;
let bossHpTimer = null;
let bossHpHideAfter = 0;
let lastReloadVoiceAt = 0;
net.on(MSG.HIT_FEEDBACK, (msg) => {
  if (msg.empty) {
    const pop = document.getElementById('arcade-popup');
    pop.textContent = 'NACHLADEN! [R]';
    pop.classList.remove('hidden');
    if (performance.now() - lastReloadVoiceAt > 2400) {
      lastReloadVoiceAt = performance.now();
      sound.speakBMovie('Nachladen!', 0.9, 1.25);
    }
    if (popupTimer) clearTimeout(popupTimer);
    popupTimer = setTimeout(() => pop.classList.add('hidden'), 1100);
    return;
  }
  const hm = document.getElementById('hitmarker');
  hm.classList.toggle('crit', Boolean(msg.crit));
  hm.classList.remove('hidden');
  if (hitTimer) clearTimeout(hitTimer);
  hitTimer = setTimeout(() => hm.classList.add('hidden'), 180);

  if (msg.crit || msg.killed) {
    const pop = document.getElementById('arcade-popup');
    pop.textContent = msg.killed ? 'BEZWUNGEN!' : 'SCHWACHPUNKT!';
    pop.classList.remove('hidden');
    if (popupTimer) clearTimeout(popupTimer);
    popupTimer = setTimeout(() => pop.classList.add('hidden'), 1000);
  }

  if (msg.bossHp !== null && msg.bossMaxHp) {
    const wrap = document.getElementById('boss-hp-wrap');
    document.getElementById('boss-hp-label').textContent = msg.bossTitle || 'BOSS';
    document.getElementById('boss-hp-fill').style.width = `${Math.max(0, (msg.bossHp / msg.bossMaxHp) * 100)}%`;
    wrap.classList.toggle('hidden', msg.bossHp <= 0);
    bossHpHideAfter = performance.now() + 5000;
  }
});

net.on(MSG.PUZZLE_PROMPT, (msg) => {
  openPuzzleModal(msg);
});

net.on(MSG.DILEMMA_PROMPT, (msg) => {
  openDilemmaModal(msg);
});

let dilemmaBannerTimer = null;
net.on(MSG.DILEMMA_RESULT, (msg) => {
  if (activeModal === 'dilemma') closeModal();
  const el = document.getElementById('dilemma-banner');
  el.classList.toggle('bad', msg.severity === 'bad');
  el.classList.toggle('good', msg.severity === 'good');
  const outcome = h('div', {}, msg.outcomeText);
  outcome.style.cssText = 'font-size:13px;font-weight:normal;margin-top:4px';
  el.replaceChildren(h('div', {}, `${msg.playerName}: „${msg.choiceLabel}“`), outcome);
  el.classList.remove('hidden');
  if (dilemmaBannerTimer) clearTimeout(dilemmaBannerTimer);
  dilemmaBannerTimer = setTimeout(() => el.classList.add('hidden'), 5200);
});

net.on(MSG.CHAT_MESSAGE, (msg) => {
  const row = document.createElement('div');
  row.textContent = `${msg.alive ? '' : '[Geist] '}${msg.fromName}: ${msg.text}`;
  chatLog.appendChild(row);
  chatLog.scrollTop = chatLog.scrollHeight;
  pushFeed(`Funk von ${msg.fromName}: ${msg.text}`, 'info');
});

net.on(MSG.MATCH_OVER, (msg) => {
  currentPhase = 'ended';
  hud.classList.add('hidden');
  document.getElementById('pink-overlay').classList.add('hidden');
  document.getElementById('blind-overlay').classList.add('hidden');
  document.getElementById('invert-overlay').classList.add('hidden');
  document.getElementById('dilemma-banner').classList.add('hidden');
  sound.stopPinkNightmareMusic();
  closeModal();
  exitCctv();
  if (document.pointerLockElement) document.exitPointerLock();

  document.getElementById('end-headline').textContent = msg.victory
    ? 'NACHTSCHICHT ÜBERLEBT – CREW ENTKOMMEN!'
    : 'TRAGÖDIE IM HAUS NEBELBERG!';
  document.getElementById('end-summary').textContent =
    `${msg.summary} (${Math.floor(msg.elapsedSec / 60)}m ${msg.elapsedSec % 60}s · ${msg.completedCount} Aufträge abgeschlossen)`;

  const awardsEl = document.getElementById('end-awards');
  awardsEl.innerHTML = '';
  for (const aw of msg.awards || []) {
    const div = document.createElement('div');
    div.className = 'award-box';
    div.append(h('strong', {}, aw.title), h('br'), `${aw.playerName} (${aw.value})`);
    awardsEl.appendChild(div);
  }

  const polEl = document.getElementById('end-polaroids');
  polEl.innerHTML = '';
  for (const ph of msg.polaroids || []) {
    const card = document.createElement('div');
    card.className = 'polaroid-frame';
    card.append(...polaroidCardContent(ph));
    polEl.appendChild(card);
  }

  document.getElementById('btn-play-again').classList.toggle('hidden', !isHost);
  document.getElementById('end-wait-msg').classList.toggle('hidden', isHost);
  endScreen.classList.remove('hidden');
});

net.on(MSG.WEBRTC_OFFER, (m) => voice.handleSignal(m));
net.on(MSG.WEBRTC_ANSWER, (m) => voice.handleSignal(m));
net.on(MSG.WEBRTC_ICE, (m) => voice.handleSignal(m));

function pushFeed(text, level = 'info') {
  const feed = document.getElementById('hud-feed');
  const item = document.createElement('div');
  item.className = `feed-item ${level}`;
  item.textContent = text;
  feed.prepend(item);
  while (feed.children.length > 5) feed.lastChild.remove();
  setTimeout(() => item.remove(), 8000);
}

// ======================== MODALS & INTERACTION ========================
document.getElementById('modal-close').addEventListener('click', closeModal);

function openModal(title, renderFn) {
  activeModal = title;
  modalTitle.textContent = title;
  modalBody.innerHTML = '';
  document.getElementById('modal-close').classList.remove('hidden');
  renderFn(modalBody);
  modalBackdrop.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

function closeModal() {
  activeModal = null;
  activeDilemmaId = null;
  if (dilemmaCountdownInterval) {
    clearInterval(dilemmaCountdownInterval);
    dilemmaCountdownInterval = null;
  }
  document.getElementById('modal-close').classList.remove('hidden');
  modalBackdrop.classList.add('hidden');
}

function drawDilemmaPortrait(cv, portrait) {
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#120d14';
  ctx.fillRect(0, 0, cv.width, cv.height);

  if (portrait === 'ugly_baby') {
    ctx.fillStyle = '#5c7048';
    ctx.fillRect(36, 76, 88, 40); // swaddle blanket
    ctx.fillStyle = '#dec0a4';
    ctx.beginPath();
    ctx.ellipse(80, 52, 34, 30, 0.08, 0, Math.PI * 2); // lumpy baby head
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 46, 11, 0, Math.PI * 2); // huge left eye
    ctx.arc(96, 52, 6, 0, Math.PI * 2); // tiny squinted right eye
    ctx.fill();
    ctx.fillStyle = '#1a0f0c';
    ctx.fillRect(67, 45, 4, 4);
    ctx.fillRect(93, 50, 3, 3);
    ctx.fillRect(54, 30, 48, 5); // thick unibrow
    ctx.fillStyle = '#3d0c11';
    ctx.fillRect(66, 66, 26, 10);
    ctx.fillStyle = '#fff9d6';
    ctx.fillRect(72, 66, 7, 8); // single buck tooth
  } else if (portrait === 'nutella') {
    ctx.fillStyle = '#c99455';
    ctx.fillRect(34, 24, 92, 76); // toast slice
    ctx.fillStyle = '#ffe96b';
    ctx.fillRect(46, 36, 68, 50); // golden butter glow
    ctx.fillStyle = '#4a2310';
    ctx.fillRect(44, 42, 72, 42); // chocolate spread
    ctx.fillStyle = '#fff3c4';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('NUTELLA?', 49, 112);
  } else if (portrait === 'pizza') {
    ctx.fillStyle = '#e0a94f';
    ctx.beginPath();
    ctx.moveTo(80, 14);
    ctx.lineTo(126, 104);
    ctx.lineTo(34, 104);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffdf38';
    ctx.fillRect(72, 54, 14, 12);
    ctx.fillRect(88, 76, 14, 12);
    ctx.fillStyle = '#c42b2b';
    ctx.beginPath();
    ctx.arc(66, 82, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (portrait === 'button') {
    ctx.fillStyle = '#2c2f36';
    ctx.fillRect(36, 22, 88, 80);
    ctx.fillStyle = '#d92121';
    ctx.beginPath();
    ctx.arc(80, 62, 28, 0, Math.PI * 2);
    ctx.fill();
  } else if (portrait === 'tp') {
    ctx.fillStyle = '#f2ede2';
    ctx.fillRect(44, 28, 72, 56);
    ctx.fillRect(44, 72, 32, 36);
    ctx.fillStyle = '#7d6e60';
    ctx.beginPath();
    ctx.arc(80, 52, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (portrait === 'soup') {
    ctx.fillStyle = '#2e3338';
    ctx.fillRect(36, 52, 88, 52);
    ctx.fillStyle = '#3bff5e';
    ctx.fillRect(42, 46, 76, 14);
  } else if (portrait === 'coin') {
    ctx.fillStyle = '#f2c144';
    ctx.beginPath();
    ctx.arc(80, 60, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c3c09';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('?', 72, 70);
  } else if (portrait === 'mic') {
    ctx.fillStyle = '#9aa3ad';
    ctx.beginPath();
    ctx.arc(80, 42, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2f36';
    ctx.fillRect(74, 62, 12, 46);
    ctx.fillStyle = '#ff4fd8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('♪', 26, 40);
    ctx.fillText('♫', 124, 72);
  } else if (portrait === 'cat') {
    ctx.fillStyle = '#16131a';
    ctx.beginPath();
    ctx.arc(80, 66, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(52, 46); ctx.lineTo(58, 18); ctx.lineTo(72, 38);
    ctx.moveTo(108, 46); ctx.lineTo(102, 18); ctx.lineTo(88, 38);
    ctx.fill();
    ctx.fillStyle = '#e8ff3a';
    ctx.fillRect(62, 58, 12, 8);
    ctx.fillRect(86, 58, 12, 8);
  } else if (portrait === 'shower') {
    ctx.fillStyle = '#b9c2c9';
    ctx.fillRect(60, 18, 40, 10);
    ctx.fillRect(76, 8, 8, 12);
    ctx.fillStyle = '#6fc3ff';
    for (let i = 0; i < 14; i++) ctx.fillRect(58 + (i % 7) * 7, 36 + Math.floor(i / 7) * 30 + (i % 3) * 6, 2, 18);
  } else if (portrait === 'conga') {
    const cols = ['#9ad7ff', '#c9f0c0', '#ffd6a0', '#e7b6ff'];
    cols.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(30 + i * 34, 50 + (i % 2) * 8, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(22 + i * 34, 62 + (i % 2) * 8, 16, 34);
    });
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = '#a82235';
    ctx.beginPath();
    ctx.arc(80, 60, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(62, 48, 10, 10);
    ctx.fillRect(88, 48, 10, 10);
  }
}

function openDilemmaModal(msg) {
  openModal(msg.title || 'SCHICKSALSWAHL', (body) => {
    activeModal = 'dilemma';
    activeDilemmaId = msg.id;
    document.getElementById('modal-close').classList.add('hidden');

    const wrap = document.createElement('div');
    wrap.className = 'dilemma-portrait-wrap';
    const cv = document.createElement('canvas');
    cv.className = 'dilemma-portrait';
    cv.width = 160;
    cv.height = 120;
    drawDilemmaPortrait(cv, msg.portrait);
    wrap.appendChild(cv);

    const promptEl = document.createElement('div');
    promptEl.className = 'dilemma-prompt';
    promptEl.textContent = msg.prompt;

    const timerEl = document.createElement('div');
    timerEl.className = 'dilemma-timer';
    let left = msg.timeoutSec || 18;
    timerEl.textContent = `Entscheide schnell: ${left}s`;
    if (dilemmaCountdownInterval) clearInterval(dilemmaCountdownInterval);
    dilemmaCountdownInterval = setInterval(() => {
      left = Math.max(0, left - 1);
      timerEl.textContent = `Entscheide schnell: ${left}s`;
    }, 1000);

    const opts = document.createElement('div');
    opts.className = 'dilemma-options';
    (msg.options || []).forEach((o) => {
      const btn = document.createElement('button');
      btn.className = 'dilemma-btn';
      btn.textContent = o.label;
      btn.onclick = () => {
        net.send(MSG.DILEMMA_CHOICE, { dilemmaId: activeDilemmaId, choiceId: o.id });
        closeModal();
      };
      opts.appendChild(btn);
    });

    body.append(wrap, promptEl, timerEl, opts);
  });
}

function openTeleporterModal() {
  const others = (latestWorld?.players || []).filter((p) => p.id !== myId && p.alive);
  openModal('Teleporter', (body) => {
    const info = document.createElement('p');
    info.textContent = 'Eine Ladung. Wen holst du zu dir, oder willst du selbst irgendwohin?';
    body.appendChild(info);
    const opts = document.createElement('div');
    opts.className = 'dilemma-options';
    const button = (label, payload) => {
      const btn = document.createElement('button');
      btn.className = 'dilemma-btn';
      btn.textContent = label;
      btn.onclick = () => {
        net.send(MSG.USE_ITEM, payload);
        closeModal();
      };
      opts.appendChild(btn);
    };
    for (const p of others) button(`${p.name} herholen`, { mode: 'pull', targetId: p.id });
    button('Mich zufällig wegteleportieren', { mode: 'random' });
    body.appendChild(opts);
  });
}

function openShiftBoardModal() {
  if (!latestWorld) return;
  openModal('Schicht-Tafel · Laufende Protokolle', (body) => {
    const qList = latestWorld.quests || [];
    if (qList.length === 0) {
      body.innerHTML = '<p>Alle Protokolle dieses Akts sind abgeschlossen!</p>';
    } else {
      qList.forEach((q) => {
        const div = document.createElement('div');
        div.className = 'shop-item';
        const tag = q.type === 'main' ? '[HAUPTPROTOKOLL]' : '[NEBENAUFTRAG]';
        const timer = q.timeLeft !== null ? ` · Zeit: ${q.timeLeft}s` : '';
        div.append(h('strong', {}, `${tag} ${q.title} (${q.progress}/${q.target})${timer}`), h('span', {}, q.description));
        body.appendChild(div);
      });
    }
    if (secretTicState?.tic) {
      const s = document.createElement('div');
      s.className = 'shop-item';
      s.style.borderColor = '#a45de2';
      s.append(h('strong', {}, `[GEHEIME MACKE] ${secretTicState.tic.title}`), h('span', {}, secretTicState.tic.description));
      body.appendChild(s);
    }
  });
}

function openVendingModal() {
  const me = latestWorld?.players?.find((p) => p.id === myId);
  openModal(`Trinkgeld-Automat (Dein Guthaben: ${me ? me.coins : 0} Münzen)`, (body) => {
    const grid = document.createElement('div');
    grid.className = 'shop-grid';
    VENDING_STOCK.forEach((itemId) => {
      const it = ITEMS[itemId];
      const box = document.createElement('div');
      box.className = 'shop-item';
      box.append(h('strong', {}, `${it.name} · ${it.price} Münzen`), h('span', {}, it.description));
      const btn = document.createElement('button');
      btn.className = 'btn-small';
      btn.textContent = 'Kaufen';
      btn.onclick = () => {
        net.send(MSG.BUY_ITEM, { itemId });
        closeModal();
      };
      box.appendChild(btn);
      grid.appendChild(box);
    });
    body.appendChild(grid);
  });
}

function openPolaroidsModal() {
  openModal('Beweisfoto-Wand der Lobby', (body) => {
    if (polaroids.length === 0) {
      body.innerHTML = '<p>Noch keine Fotos aufgenommen! Kauft eine Polaroid-Kamera oder nehmt sie von der Rezeption.</p>';
      return;
    }
    const strip = document.createElement('div');
    strip.className = 'polaroid-strip';
    polaroids.forEach((ph) => {
      const card = document.createElement('div');
      card.className = 'polaroid-frame';
      card.append(...polaroidCardContent(ph));
      strip.appendChild(card);
    });
    body.appendChild(strip);
  });
}

function openPuzzleModal(msg) {
  openModal(msg.title || 'Hinweis', (body) => {
    if (msg.mode === 'note') {
      const pre = document.createElement('pre');
      pre.style.whiteSpace = 'pre-wrap';
      pre.style.fontFamily = 'inherit';
      pre.style.fontSize = '15px';
      pre.textContent = msg.body;
      body.appendChild(pre);
    } else if (msg.mode === 'keypad') {
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.maxLength = 6;
      inp.placeholder = '4-stelligen Code eingeben…';
      const btn = document.createElement('button');
      btn.className = 'btn-primary';
      btn.textContent = 'Bestätigen';
      btn.onclick = () => {
        net.send(MSG.SUBMIT_PUZZLE, {
          mode: 'keypad',
          questId: msg.questId,
          propId: msg.propId,
          code: inp.value,
        });
        closeModal();
      };
      body.append(inp, btn);
      setTimeout(() => inp.focus(), 40);
    } else if (msg.mode === 'piano') {
      const hint = document.createElement('p');
      hint.textContent = 'Klicke die Tasten (C, D, E, F, G) in der richtigen Melodie:';
      const row = document.createElement('div');
      row.className = 'piano-keys';
      ['C', 'D', 'E', 'F', 'G'].forEach((n) => {
        const b = document.createElement('button');
        b.className = 'piano-btn';
        b.textContent = n;
        b.onclick = () => {
          net.send(MSG.SUBMIT_PUZZLE, { mode: 'piano_note', note: n });
        };
        row.appendChild(b);
      });
      body.append(hint, row);
    }
  });
}

function openStageClearModal(msg) {
  openModal(`KAPITEL ${msg.act} ABGESCHLOSSEN!`, (body) => {
    const rank = document.createElement('div');
    rank.className = 'rank-badge';
    rank.textContent = `RANG: ${msg.rank || 'A'}`;

    const mvp = document.createElement('p');
    mvp.style.textAlign = 'center';
    mvp.textContent = `MVP dieses Kapitels: ${msg.mvp}`;

    const table = document.createElement('div');
    table.style.display = 'flex';
    table.style.flexDirection = 'column';
    table.style.gap = '6px';
    (msg.rankings || []).forEach((r, idx) => {
      const row = document.createElement('div');
      row.className = 'shop-item';
      row.append(
        h('strong', {}, `#${idx + 1} ${r.name} — ${r.score} PKT`),
        h('span', {}, `Headshots: ${r.headshots} · Gäste gerettet: ${r.civiliansSaved} · Fehl-Schüsse: ${r.civiliansShot}`)
      );
      table.appendChild(row);
    });

    const routeTitle = document.createElement('strong');
    routeTitle.textContent = `Wählt euren Weg in Kapitel ${msg.nextAct} (Auto-Wahl in 12s):`;

    const grid = document.createElement('div');
    grid.className = 'branch-grid';

    const btnRisk = document.createElement('button');
    btnRisk.className = 'branch-btn risk';
    btnRisk.innerHTML = '<strong>WEG A: RISIKO-ROUTE</strong><br/>Doppelte Punkte, extra Waffen-Nachschub & mehr Action!';
    btnRisk.onclick = () => {
      net.send(MSG.CHOOSE_BRANCH, { branch: 'risk' });
      closeModal();
    };

    const btnStealth = document.createElement('button');
    btnStealth.className = 'branch-btn stealth';
    btnStealth.innerHTML = '<strong>WEG B: SCHLEICH-ROUTE</strong><br/>+30 HP & Nerven für das gesamte Team!';
    btnStealth.onclick = () => {
      net.send(MSG.CHOOSE_BRANCH, { branch: 'stealth' });
      closeModal();
    };

    grid.append(btnRisk, btnStealth);
    body.append(rank, mvp, table, routeTitle, grid);
  });
}

function openPauseMenu() {
  openModal('Einstellungen & Pause', (body) => {
    const ps1Btn = document.createElement('button');
    ps1Btn.className = 'btn-small';
    ps1Btn.textContent = `Grafik-Stil: ${ps1Mode ? 'PS1 Retro (Pixel & CRT)' : 'Scharf (HD)'}`;
    ps1Btn.onclick = () => {
      ps1Mode = !ps1Mode;
      applyResolution();
      ps1Btn.textContent = `Grafik-Stil: ${ps1Mode ? 'PS1 Retro (Pixel & CRT)' : 'Scharf (HD)'}`;
    };

    const muteBtn = document.createElement('button');
    muteBtn.className = 'btn-small';
    muteBtn.textContent = `Mikrofon: ${voice.micMuted ? 'STUMM' : 'AKTIV'}`;
    muteBtn.onclick = () => {
      voice.setMuted(!voice.micMuted);
      muteBtn.textContent = `Mikrofon: ${voice.micMuted ? 'STUMM' : 'AKTIV'}`;
    };

    const voiceActorBtn = document.createElement('button');
    voiceActorBtn.className = 'btn-small';
    voiceActorBtn.textContent = `B-Movie Sprachausgabe: ${sound.bmovieVoiceEnabled ? 'AN' : 'AUS'}`;
    voiceActorBtn.onclick = () => {
      sound.bmovieVoiceEnabled = !sound.bmovieVoiceEnabled;
      voiceActorBtn.textContent = `B-Movie Sprachausgabe: ${sound.bmovieVoiceEnabled ? 'AN' : 'AUS'}`;
    };

    const sensLabel = document.createElement('label');
    sensLabel.textContent = 'Maus-Empfindlichkeit';
    const sensRange = document.createElement('input');
    sensRange.type = 'range';
    sensRange.min = '0.0008';
    sensRange.max = '0.005';
    sensRange.step = '0.0002';
    sensRange.value = String(controller.sensitivity);
    sensRange.oninput = () => (controller.sensitivity = Number(sensRange.value));

    const volLabel = document.createElement('label');
    volLabel.textContent = 'Voice-Chat Lautstärke';
    const volRange = document.createElement('input');
    volRange.type = 'range';
    volRange.min = '0';
    volRange.max = '1.5';
    volRange.step = '0.05';
    volRange.value = String(voice.voiceVolume);
    volRange.oninput = () => voice.setVolume(Number(volRange.value));

    const sfxLabel = document.createElement('label');
    sfxLabel.textContent = 'Spiel-Lautstärke (SFX & Musik)';
    const sfxRange = document.createElement('input');
    sfxRange.type = 'range';
    sfxRange.min = '0';
    sfxRange.max = '1.4';
    sfxRange.step = '0.05';
    sfxRange.value = String(sound.volume);
    sfxRange.oninput = () => sound.setVolume(Number(sfxRange.value));

    body.append(ps1Btn, muteBtn, voiceActorBtn, sensLabel, sensRange, volLabel, volRange, sfxLabel, sfxRange);
  });
}

function enterCctv() {
  cctvActive = true;
  cctvOverlay.classList.remove('hidden');
  updateCctvCam();
}

function exitCctv() {
  if (!cctvActive) return;
  cctvActive = false;
  cctvOverlay.classList.add('hidden');
}

function updateCctvCam() {
  const cam = CCTV_CAMERAS[cctvIndex % CCTV_CAMERAS.length];
  cctvCamera.position.set(...cam.pos);
  cctvCamera.lookAt(...cam.lookAt);
  document.getElementById('cctv-cam-name').textContent = cam.name;
}

function takePolaroidSnapshot() {
  const fl = document.getElementById('flash-overlay');
  fl.style.opacity = '0.9';
  setTimeout(() => (fl.style.opacity = '0'), 180);

  renderer.render(scene, mainCamera);
  const off = document.createElement('canvas');
  off.width = 240;
  off.height = 180;
  const ctx = off.getContext('2d');
  ctx.filter = 'contrast(1.12) sepia(0.28)';
  ctx.drawImage(canvas, 0, 0, 240, 180);
  const dataUrl = off.toDataURL('image/jpeg', 0.65);
  net.send(MSG.POLAROID_UPLOAD, { dataUrl });
}

// ======================== INPUT & POINTER LOCK ========================
canvas.addEventListener('click', () => {
  if (currentPhase === 'playing' && !activeModal && !cctvActive && !chatOpen) {
    sound.init();
    canvas.requestPointerLock?.();
  }
});

document.addEventListener('pointerlockchange', () => {
  controller.locked = document.pointerLockElement === canvas;
  pointerHint.classList.toggle('hidden', controller.locked || currentPhase !== 'playing' || Boolean(activeModal));
});

document.addEventListener('mousemove', (e) => {
  if (controller.locked && currentPhase === 'playing' && !activeModal && !cctvActive) {
    const me = latestWorld?.players?.find((p) => p.id === myId);
    controller.onMouseMove(e.movementX, e.movementY, me);
  }
});

document.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !controller.locked || currentPhase !== 'playing' || activeModal || cctvActive) return;
  const me = latestWorld?.players?.find((p) => p.id === myId);
  if (!me || !me.alive || me.hidingSpotId) return;
  const activeSlot = me.slots?.[me.activeSlot];
  const def = activeSlot ? ITEMS[activeSlot.itemId] : null;

  if (def?.isWeapon) {
    const ray = controller.getAimRay();
    if (def.isMelee || (activeSlot.ammo || 0) > 0) {
      controller.triggerRecoil(def.id === 'shotgun' ? 0.25 : 0.12, !def.isMelee);
      if (!def.isMelee) {
        world.spawnTracer(
          ray.ox + ray.dx * 0.6,
          ray.oy - 0.1,
          ray.oz + ray.dz * 0.6,
          ray.dx,
          ray.dy,
          ray.dz,
          def.range || 20,
          def.id === 'flare_gun' ? 0xff4433 : 0xffe488
        );
      }
    }
    net.send(MSG.SHOOT, ray);
    return;
  }

  if (activeSlot?.itemId === 'polaroid') {
    takePolaroidSnapshot();
  }
  if (activeSlot?.itemId === 'teleporter') {
    openTeleporterModal();
    return;
  }
  net.send(MSG.USE_ITEM, {});
});

window.addEventListener('keydown', (e) => {
  if (currentPhase !== 'playing') return;

  if (chatOpen) {
    if (e.code === 'Escape') {
      chatOpen = false;
      chatBox.classList.add('hidden');
    } else if (e.code === 'Enter') {
      const txt = chatInput.value.trim();
      if (txt) net.send(MSG.CHAT_MESSAGE, { text: txt });
      chatInput.value = '';
      chatOpen = false;
      chatBox.classList.add('hidden');
    }
    return;
  }

  controller.keys.add(e.code);

  if (e.code === 'Tab') {
    e.preventDefault();
    if (activeModal === 'dilemma') return;
    if (activeModal === 'Schicht-Tafel · Laufende Protokolle') closeModal();
    else openShiftBoardModal();
    return;
  }

  if (e.code === 'Escape') {
    if (activeModal === 'dilemma') return;
    if (cctvActive) {
      exitCctv();
    } else if (activeModal) {
      closeModal();
    } else {
      openPauseMenu();
    }
    return;
  }

  if (cctvActive) {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      cctvIndex = (cctvIndex - 1 + CCTV_CAMERAS.length) % CCTV_CAMERAS.length;
      updateCctvCam();
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      cctvIndex = (cctvIndex + 1) % CCTV_CAMERAS.length;
      updateCctvCam();
    } else if (e.code === 'KeyE') {
      exitCctv();
    } else if (e.code === 'KeyV') {
      controller.talkingRadio = true;
      net.send(MSG.SUBMIT_PUZZLE, { mode: 'pa_callout' });
    }
    return;
  }

  if (activeModal) return;

  if (e.code === 'KeyT') {
    e.preventDefault();
    chatOpen = true;
    chatBox.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => chatInput.focus(), 20);
    return;
  }

  if (e.code === 'KeyF') {
    const me = latestWorld?.players?.find((p) => p.id === myId);
    if (me && !me.alive) {
      net.send(MSG.GHOST_SPOOK);
    } else {
      controller.flashlightOn = !controller.flashlightOn;
    }
  } else if (e.code === 'KeyX') {
    net.send(MSG.USE_SKILL);
  } else if (e.code === 'KeyK') {
    toggleMap();
  } else if (e.code === 'KeyM') {
    voice.setMuted(!voice.micMuted);
    pushFeed(`Mikrofon: ${voice.micMuted ? 'STUMM (M)' : 'AKTIV (M)'}`, 'info');
  } else if (e.code === 'KeyR') {
    net.send(MSG.RELOAD);
  } else if (e.code === 'KeyQ') {
    net.send(MSG.DROP_ITEM);
  } else if (e.code === 'KeyV') {
    controller.talkingRadio = true;
  } else if (/^Digit[1-9]$/.test(e.code)) {
    const slot = Number(e.code.slice(5)) - 1;
    if (slot < INVENTORY_SLOTS) net.send(MSG.SELECT_SLOT, { slot });
  }
  else if (e.code === 'KeyE') {
    const me = latestWorld?.players?.find((p) => p.id === myId);
    if (me?.hidingSpotId) {
      net.send(MSG.HIDE_TOGGLE, { spotId: me.hidingSpotId });
      return;
    }
    if (!currentInteractTarget) return;
    const t = currentInteractTarget;
    if (t.interactKind === 'terminal' && t.interactId === 'term_shift_board') {
      openShiftBoardModal();
    } else if (t.interactKind === 'terminal' && t.interactId === 'term_vending') {
      openVendingModal();
    } else if (t.interactKind === 'terminal' && t.interactId === 'term_polaroid_wall') {
      openPolaroidsModal();
    } else if (t.interactKind === 'terminal' && t.interactId === 'term_cctv') {
      enterCctv();
    } else {
      net.send(MSG.INTERACT, { targetKind: t.interactKind, targetId: t.interactId });
    }
  }
});

// Mouse wheel cycles through the inventory.
let lastWheelAt = 0;
window.addEventListener(
  'wheel',
  (e) => {
    if (currentPhase !== 'playing' || activeModal || chatOpen || !latestWorld) return;
    const now = performance.now();
    if (now - lastWheelAt < 110 || Math.abs(e.deltaY) < 1) return;
    lastWheelAt = now;
    const me = latestWorld.players?.find((p) => p.id === myId);
    if (!me?.slots?.length) return;
    const n = me.slots.length;
    const next = (me.activeSlot + (e.deltaY > 0 ? 1 : -1) + n) % n;
    net.send(MSG.SELECT_SLOT, { slot: next });
  },
  { passive: true }
);

window.addEventListener('keyup', (e) => {
  controller.keys.delete(e.code);
  if (e.code === 'KeyV') controller.talkingRadio = false;
});

// ======================== HUD UPDATE ========================
let lastQuestSig = '';
let lastInvSig = '';

function updateHud(me) {
  if (!latestWorld || !me) return;

  const actIdx = Math.max(0, (latestWorld.act || 1) - 1);
  document.getElementById('hud-clock').textContent = ACT_CLOCK_LABELS[actIdx] || '05:00 Uhr';
  document.getElementById('hud-act').textContent = `Kapitel ${latestWorld.act}/${latestWorld.maxActs}`;

  // Live Arcade Score & Combo
  document.getElementById('hud-score').textContent = String(me.score || 0).padStart(6, '0');
  document.getElementById('hud-combo').textContent = `x${me.combo || 1}`;

  // Curse overlays (Blindness & Inverted Controls)
  const blindOv = document.getElementById('blind-overlay');
  const isBlind = me.alive && (me.blindSec || 0) > 0;
  blindOv.classList.toggle('hidden', !isBlind);
  if (isBlind) {
    document.getElementById('blind-text').textContent = `STOCKDUNKEL! DU BIST BLIND! (${me.blindSec}s)`;
  }

  document.getElementById('rat-overlay').classList.toggle('hidden', !me.isRat);
  const trapped = me.alive && (me.trappedSec || 0) > 0;
  document.getElementById('trap-overlay').classList.toggle('hidden', !trapped);
  if (trapped) document.getElementById('trap-tag').textContent = `BÄRENFALLE! (${me.trappedSec}s)`;
  renderFatesPanel(latestWorld.fates || [], latestWorld.players || []);
  renderTeamBar(latestWorld.players || [], myId);
  renderSkillBox(me);
  trackExplored(controller.pos);
  drawMap({ ...me, x: controller.pos.x, y: controller.pos.y, z: controller.pos.z, yaw: controller.yaw }, latestWorld.players || [], latestWorld.entities, latestWorld.pets);
  // Night porter sees traps glow.
  world.trapGlow = me.charId === 'nachtportier';

  const invOv = document.getElementById('invert-overlay');
  const isInv = me.alive && (me.invertSec || 0) > 0;
  invOv.classList.toggle('hidden', !isInv);
  if (isInv) {
    document.getElementById('invert-tag').textContent = `STEUERUNG INVERTIERT! (${me.invertSec}s)`;
  }

  // Locker hiding overlay + noise warning + heartbeat pulse when entity is nearby!
  const lockerOv = document.getElementById('locker-overlay');
  lockerOv.classList.toggle('hidden', !me.hidingSpotId);
  if (me.hidingSpotId) {
    const loud = voice.voiceLevel > 0.28;
    const hint = document.getElementById('locker-hint');
    hint.textContent = loud
      ? 'PSST! MIKROFON ZU LAUT – DU WIRST GEHÖRT!'
      : 'VERSTECKT · [E] Verlassen · Bleib leise!';
    hint.style.borderColor = loud ? '#ff2222' : '#c94e4e';

    let nearestEnt = 999;
    for (const e of latestWorld.entities || []) {
      nearestEnt = Math.min(nearestEnt, Math.hypot(e.x - controller.pos.x, (e.y - controller.pos.y) * 1.4, e.z - controller.pos.z));
    }
    if (nearestEnt < 11.5) {
      sound.playHeartbeat(Math.max(0.15, 1 - nearestEnt / 11.5));
    }
  }

  const rm = getRoomAt(controller.pos.x, controller.pos.y, controller.pos.z);
  document.getElementById('hud-room').textContent = me.alive
    ? rm ? rm.name : 'Treppenhaus / Gang'
    : 'GEISTER-MODUS (F = Spuken, lass dich wiederbeleben!)';

  // Quests mini list (DOM updated only on change)
  const allQuests = latestWorld.quests || [];
  const qList = allQuests.slice(0, 3);
  const qSig = `${allQuests.length}|` + qList.map((q) => `${q.id}:${q.progress}/${q.target}`).join('|');
  if (qSig !== lastQuestSig) {
    lastQuestSig = qSig;
    const mini = document.getElementById('hud-quests-mini');
    mini.innerHTML = '';
    qList.forEach((q) => {
      const line = document.createElement('div');
      line.textContent = `${q.type === 'main' ? '★' : '•'} ${q.title} (${q.progress}/${q.target})`;
      mini.appendChild(line);
    });
    if (allQuests.length > 3) {
      const more = document.createElement('div');
      more.className = 'muted';
      more.textContent = `+${allQuests.length - 3} weitere Aufträge [TAB]`;
      mini.appendChild(more);
    }
  }

  document.getElementById('bar-hp').style.width = `${me.hp}%`;
  document.getElementById('bar-stamina').style.width = `${me.stamina}%`;
  document.getElementById('bar-sanity').style.width = `${me.sanity}%`;
  document.getElementById('hud-coins').textContent = String(me.coins);

  const micInd = document.getElementById('hud-mic-indicator');
  if (!voice.voiceAvailable) micInd.textContent = 'Kein Mikro';
  else if (voice.micMuted) micInd.textContent = 'Mikro: STUMM';
  else if (controller.talkingRadio || cctvActive) micInd.textContent = 'FUNK AKTIV';
  else micInd.textContent = voice.voiceLevel > 0.12 ? 'Spricht…' : 'Mikro: Bereit';

  // Sanity vignette pulse
  const sanAlpha = Math.max(0.55, 1.0 - (me.sanity / 100) * 0.4);
  const redTint = me.sanity < 40 ? 'rgba(90, 5, 10, 0.55)' : 'rgba(0, 0, 0, 0.78)';
  document.getElementById('sanity-vignette').style.boxShadow = `inset 0 0 ${Math.round(90 + (100 - me.sanity) * 1.1)}px ${redTint}`;
  document.getElementById('sanity-vignette').style.opacity = String(sanAlpha);

  // Inventory bar (DOM updated only on change)
  const invSig = `${me.activeSlot}|` + (me.slots || []).map((s) => (s ? `${s.itemId}:${Math.round(s.battery || 0)}:${s.ammo ?? ''}:${s.reserve ?? ''}:${s.charges ?? ''}:${s.pages?.[0] ?? ''}:${s.pageKinds?.[0] ?? ''}` : 'empty')).join(',');
  if (invSig !== lastInvSig) {
    lastInvSig = invSig;
    const invBar = document.getElementById('inventory-bar');
    invBar.innerHTML = '';
    (me.slots || []).forEach((s, idx) => {
      const div = document.createElement('div');
      div.className = `inv-slot ${idx === me.activeSlot ? 'active' : ''}`;
      if (s && ITEMS[s.itemId]) {
        const def = ITEMS[s.itemId];
        const extra = def.isWeapon
          ? def.isMelee
            ? 'Nahkampf'
            : `${s.ammo ?? 0}/${s.reserve ?? 0}`
          : def.battery
          ? `${Math.round(s.battery)}%`
          : (s.itemId === 'salt' || def.isSpellbook || def.charges)
          ? `${s.charges ?? 3}x`
          : 'Bereit';
        div.append(h('strong', {}, `[${idx + 1}] ${def.name}`), h('br'), h('span', { className: 'muted' }, extra));
        if (def.isSpellbook && s.pages?.[0]) {
          // Next page of the book: only the code name, never the effect.
          const page = document.createElement('div');
          page.className = 'spell-page';
          // Archiv also sees whether the page helps, is silly or hurts.
          const kind = { good: ' (hilft)', funny: ' (albern)', bad: ' (übel)' }[s.pageKinds?.[0]] || '';
          page.textContent = `»${s.pages[0]}«${kind}`;
          page.title = `Nächste Seite: ${s.pages[0]}`;
          div.appendChild(page);
        }
      } else {
        div.append(h('span', { className: 'muted' }, `[${idx + 1}] Leer`));
      }
      invBar.appendChild(div);
    });
  }

  // Boss HP bar automatically visible when an active boss is within 18m on the same floor
  const nearBoss = (latestWorld.entities || []).find(
    (e) => e.boss && e.hp > 0 && Math.abs(e.y - controller.pos.y) < 2.2 && Math.hypot(e.x - controller.pos.x, e.z - controller.pos.z) < 18
  );
  if (nearBoss) {
    const wrap = document.getElementById('boss-hp-wrap');
    document.getElementById('boss-hp-label').textContent = `${nearBoss.code} · ${nearBoss.title}`;
    document.getElementById('boss-hp-fill').style.width = `${Math.max(0, (nearBoss.hp / nearBoss.maxHp) * 100)}%`;
    wrap.classList.remove('hidden');
  } else if (performance.now() > (bossHpHideAfter || 0)) {
    document.getElementById('boss-hp-wrap').classList.add('hidden');
  }

  // Weapon ammo box
  const activeSlot = me.slots?.[me.activeSlot];
  const activeDef = activeSlot ? ITEMS[activeSlot.itemId] : null;
  const ammoBox = document.getElementById('ammo-box');
  if (me.alive && activeDef?.isWeapon && !activeDef.isMelee) {
    ammoBox.classList.remove('hidden');
    document.getElementById('ammo-count').textContent = `${activeSlot.ammo ?? 0} / ${activeSlot.reserve ?? 0}`;
    document.getElementById('ammo-hint').textContent =
      (activeSlot.ammo || 0) <= 0 ? 'LEER! [R] Nachladen' : '[Linksklick] Feuern · [R] Nachladen';
  } else {
    ammoBox.classList.add('hidden');
  }

  // EMF Detector live readout & beep
  const emfEl = document.getElementById('hud-emf-readout');
  if (me.alive && activeSlot?.itemId === 'emf' && activeSlot.battery > 0) {
    let minDist = 999;
    for (const e of latestWorld.entities || []) {
      minDist = Math.min(minDist, Math.hypot(e.x - controller.pos.x, e.y - controller.pos.y, e.z - controller.pos.z));
    }
    const level = minDist < 4 ? 5 : minDist < 7 ? 4 : minDist < 11 ? 3 : minDist < 16 ? 2 : 1;
    emfEl.textContent = `EMF: ${level}/5`;
    emfEl.classList.remove('hidden');
    const interval = level >= 4 ? 260 : level === 3 ? 520 : level === 2 ? 950 : 99999;
    if (performance.now() - lastEmfBeep > interval) {
      lastEmfBeep = performance.now();
      sound.playTone(750 + level * 140, 0.06, 'square', 0.08);
    }
  } else {
    emfEl.classList.add('hidden');
  }
}

// ======================== MAIN LOOP ========================
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const micLvl = voice.sampleMicLevel();

  if (currentPhase === 'lobby') {
    if (now - lastLobbyMicSample > 50) {
      lastLobbyMicSample = now;
      document.getElementById('lobby-mic-meter').style.width = `${Math.min(100, micLvl * 140)}%`;
    }
    renderer.render(scene, mainCamera);
    return;
  }

  if (currentPhase !== 'playing' || !latestWorld) {
    renderer.render(scene, mainCamera);
    return;
  }

  const me = latestWorld.players?.find((p) => p.id === myId);
  const blocked = Boolean(activeModal) || cctvActive || chatOpen;
  const moveInp = controller.update(dt, me, latestWorld.doors, blocked);

  sound.updateListener(controller.pos, controller.yaw);

  // Fates on myself: rainbow flashlight and a waddling camera.
  const myFx = fatesFx(myId);
  if (myFx.disco) controller.flashlight.color.setHSL((now * 0.0004) % 1, 1, 0.62);
  else controller.flashlight.color.setHex(0xfff1cf);
  controller.camera.rotation.z = (myFx.duckwalk ? Math.sin(now * 0.012) * 0.045 : 0) + (myFx.upsidedown ? Math.PI : 0);
  if (myFx.bunny) controller.camera.position.y += Math.abs(Math.sin(now * 0.009)) * 0.5;

  // Springteufel music boxes play while the box is closed.
  for (const e of latestWorld.entities || []) {
    if (e.type === 'jester' && !e.popped) sound.tickMusicBox(e.id, e.tempo, e.x, e.y + 0.6, e.z);
  }
  sound.pruneMusicBoxes();

  // Sync remote players
  const remotePlayers = (latestWorld.players || []).filter((p) => p.id !== myId);
  const seenRemote = new Set();
  for (const rp of remotePlayers) {
    seenRemote.add(rp.id);
    let av = remoteAvatars.get(rp.id);
    // Colour or hat changed (spells, clone shift): rebuild the figure.
    if (av && (av.userData.colorId !== rp.color || av.userData.hatId !== rp.hat)) {
      scene.remove(av);
      disposeObject(av);
      remoteAvatars.delete(rp.id);
      av = null;
    }
    if (!av) {
      av = createPlayerAvatar(rp);
      scene.add(av);
      remoteAvatars.set(rp.id, av);
    }
    updatePlayerAvatar(av, rp, dt, fatesFx(rp.id));
  }
  for (const [id, av] of remoteAvatars.entries()) {
    if (!seenRemote.has(id)) {
      scene.remove(av);
      disposeObject(av);
      remoteAvatars.delete(id);
    }
  }

  assignFlashlightPool(remotePlayers);

  voice.updateSpatialAudio(me || controller.pos, remotePlayers, latestWorld.doors);
  world.syncWorldState(latestWorld, controller.pos, cctvActive, dt);

  // Rats can be aimed at with E. Only the caster sees the "kiss" option.
  const ratHits = [];
  for (const rp of remotePlayers) {
    const av = remoteAvatars.get(rp.id);
    if (!av || !rp.isRat) continue;
    const hit = av.userData.rat.hit;
    hit.userData.label = myRatVictims.has(rp.id)
      ? 'E: Einen zarten Schmatz auf die Schnauze geben'
      : 'E: Ratte streicheln';
    ratHits.push(hit);
  }
  // The secret can arrive before the world state shows the rat, so only forget
  // a victim once it was seen as a rat and is human again (or gone).
  for (const [id, info] of myRatVictims.entries()) {
    const rp = remotePlayers.find((p) => p.id === id);
    if (rp?.isRat) info.seenAsRat = true;
    else if (info.seenAsRat) myRatVictims.delete(id);
  }

  // Dog label depends on who you are to it.
  for (const pet of latestWorld.pets || []) {
    const hit = world.petMeshes.get(pet.id)?.userData.hit;
    if (!hit) continue;
    const hasTreat = me?.slots?.some((s) => s && s.itemId === 'treat');
    const ownerName = (latestWorld.players || []).find((p) => p.id === pet.ownerId)?.name;
    hit.userData.label = hasTreat
      ? `E: ${pet.name} ein Leckerli geben`
      : !pet.ownerId
      ? `E: ${pet.name} anlocken`
      : pet.ownerId === myId
      ? `E: ${pet.name} kraulen`
      : `${pet.name} gehört ${ownerName || 'jemand anderem'} (Leckerli zum Überreden)`;
  }

  // Raycast interaction target
  if (!blocked && !cctvActive) {
    currentInteractTarget = controller.raycastInteractable([...world.getAllInteractables(), ...ratHits]);
    if (currentInteractTarget) {
      interactPrompt.textContent = currentInteractTarget.label;
      interactPrompt.classList.remove('hidden');
    } else {
      interactPrompt.classList.add('hidden');
    }
  } else {
    interactPrompt.classList.add('hidden');
  }

  // Send input state to server at 20Hz
  if (now - lastInputSent > 50) {
    lastInputSent = now;
    net.send(MSG.INPUT_STATE, {
      f: moveInp.f,
      r: moveInp.r,
      sprint: moveInp.sprint,
      crouch: moveInp.crouch,
      yaw: controller.yaw,
      pitch: controller.pitch,
      flashlightOn: controller.flashlightOn,
      voiceLevel: micLvl,
      talkingRadio: controller.talkingRadio,
      inCctv: cctvActive,
      inIntercom: cctvActive && controller.talkingRadio,
    });
  }

  updateHud(me);
  renderer.render(scene, cctvActive ? cctvCamera : mainCamera);
}

requestAnimationFrame(animate);
