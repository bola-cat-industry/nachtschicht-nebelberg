// In-game HUD additions: team bar, skill box (X), floor plan (K), mission
// briefing at the start, and the perk choice at each new chapter.
import { CHARACTER_MAP } from '../shared/characters.js';
import { PLAYER_COLORS } from '../shared/constants.js';
import { ROOMS, getFloorFromY, getRoomAt } from '../shared/mapData.js';

const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.map((c) => c ?? ''));
  return node;
}

const FLOOR_NAMES = { 0: 'Keller (UG)', 1: 'Erdgeschoss (EG)', 2: 'Obergeschoss (OG)' };
const explored = new Set();
let teamSig = '';
let skillSig = '';
let briefingTimer = null;

export function resetHudForMatch() {
  explored.clear();
  teamSig = '';
  skillSig = '';
}

// ------------------------------------------------------------- team bar
export function renderTeamBar(players, myId) {
  const others = players.filter((p) => p.id !== myId);
  const sig = others.map((p) => `${p.id}:${p.name}:${Math.round(p.hp / 5)}:${p.alive}:${p.isRat}:${getRoomAt(p.x, p.y, p.z)?.id}`).join('|');
  if (sig === teamSig) return;
  teamSig = sig;
  const bar = $('team-bar');
  bar.classList.toggle('hidden', others.length === 0);
  bar.replaceChildren(
    ...others.map((p) => {
      const c = CHARACTER_MAP[p.charId];
      const col = PLAYER_COLORS.find((x) => x.id === p.color)?.hex || '#e5a93c';
      const status = !p.alive ? 'Geist' : p.isRat ? 'Ratte' : `${p.hp} HP`;
      const row = el(
        'div',
        { className: `team-row${p.alive ? '' : ' ghost'}` },
        el('div', { className: 'team-top' }, el('strong', {}, p.name), el('span', {}, c ? c.name : '')),
        el('div', { className: 'team-hp' }, el('div', { className: 'team-hp-fill' })),
        el('div', { className: 'team-sub' }, `${status} · ${getRoomAt(p.x, p.y, p.z)?.name || 'unterwegs'}`)
      );
      row.style.borderLeftColor = col;
      row.querySelector('.team-hp-fill').style.width = `${p.alive ? p.hp : 0}%`;
      return row;
    })
  );
}

// ------------------------------------------------------------- skill box
export function renderSkillBox(me) {
  const c = CHARACTER_MAP[me?.charId];
  const box = $('skill-box');
  if (!c || !me.skill) {
    box.classList.add('hidden');
    return;
  }
  const ready = me.skill.ready && me.alive && !me.isRat;
  const status = !me.alive || me.isRat ? 'gesperrt' : me.skill.ready ? 'bereit' : c.skill.perChapter ? 'nächstes Kapitel' : `${me.skill.cd} s`;
  const sig = `${c.id}:${status}`;
  if (sig === skillSig) return;
  skillSig = sig;
  box.classList.remove('hidden');
  box.classList.toggle('ready', ready);
  box.style.setProperty('--accent', c.accent);
  box.replaceChildren(el('strong', {}, `[X] ${c.skill.name}`), el('span', {}, status));
  box.title = c.skill.text;
}

// ------------------------------------------------------------- floor plan
export function trackExplored(pos) {
  const r = getRoomAt(pos.x, pos.y, pos.z);
  if (r) explored.add(r.id);
}

export function toggleMap(force) {
  const m = $('map-overlay');
  m.classList.toggle('hidden', force === undefined ? !m.classList.contains('hidden') : !force);
}

export function mapOpen() {
  return !$('map-overlay').classList.contains('hidden');
}

export function drawMap(me, players, entities, pets) {
  if (!mapOpen() || !me) return;
  const cv = $('map-canvas');
  const ctx = cv.getContext('2d');
  const floor = getFloorFromY(me.y);
  const rooms = ROOMS.filter((r) => r.floor === floor);
  const minX = Math.min(...ROOMS.map((r) => r.x1)) - 2;
  const maxX = Math.max(...ROOMS.map((r) => r.x2)) + 2;
  const minZ = Math.min(...ROOMS.map((r) => r.z1)) - 2;
  const maxZ = Math.max(...ROOMS.map((r) => r.z2)) + 2;
  const scale = Math.min(cv.width / (maxX - minX), (cv.height - 30) / (maxZ - minZ));
  const tx = (x) => (x - minX) * scale;
  const tz = (z) => 30 + (z - minZ) * scale;

  ctx.fillStyle = '#0b0a0c';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#f2d59b';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`LAGEPLAN · ${FLOOR_NAMES[floor] || ''}`, 10, 19);

  ctx.font = '10px monospace';
  for (const r of rooms) {
    const seen = explored.has(r.id);
    ctx.fillStyle = seen ? (r.theme === 'outdoor' ? '#1d2a3a' : '#2a2320') : '#121012';
    ctx.strokeStyle = seen ? '#8a7356' : '#3a3026';
    ctx.fillRect(tx(r.x1), tz(r.z1), (r.x2 - r.x1) * scale, (r.z2 - r.z1) * scale);
    ctx.strokeRect(tx(r.x1), tz(r.z1), (r.x2 - r.x1) * scale, (r.z2 - r.z1) * scale);
    if (seen && !r.id.startsWith('stair_')) {
      ctx.fillStyle = '#b9a785';
      ctx.fillText(r.name.slice(0, 18), tx(r.x1) + 3, tz(r.z1) + 12);
    }
  }

  // Rezeption sees the monsters too.
  if (me.charId === 'rezeption') {
    for (const e of entities || []) {
      if (getFloorFromY(e.y) !== floor || (e.disguise && !e.disguise.revealed)) continue;
      ctx.fillStyle = '#ff3b3b';
      ctx.beginPath();
      ctx.arc(tx(e.x), tz(e.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const d of pets || []) {
    if (getFloorFromY(d.y) !== floor) continue;
    ctx.fillStyle = '#c9a27a';
    ctx.fillRect(tx(d.x) - 2, tz(d.z) - 2, 4, 4);
  }
  for (const p of players) {
    if (p.id === me.id || getFloorFromY(p.y) !== floor) continue;
    ctx.fillStyle = p.alive ? PLAYER_COLORS.find((c) => c.id === p.color)?.hex || '#fff' : '#777';
    ctx.beginPath();
    ctx.arc(tx(p.x), tz(p.z), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(p.name.slice(0, 8), tx(p.x) + 6, tz(p.z) + 3);
  }
  // Me: an arrow in the direction I am looking.
  const x = tx(me.x);
  const z = tz(me.z);
  const fx = -Math.sin(me.yaw);
  const fz = -Math.cos(me.yaw);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x + fx * 9, z + fz * 9);
  ctx.lineTo(x - fz * 5 - fx * 4, z + fx * 5 - fz * 4);
  ctx.lineTo(x + fz * 5 - fx * 4, z - fx * 5 - fz * 4);
  ctx.closePath();
  ctx.fill();
}

// ------------------------------------------------------------- briefing
export function showBriefing(me, players) {
  const c = CHARACTER_MAP[me?.charId];
  const box = $('briefing-screen');
  const team = players.map((p) => `${p.name}: ${CHARACTER_MAP[p.charId]?.name || '?'}`).join(' · ');
  const close = () => {
    box.classList.add('hidden');
    if (briefingTimer) clearTimeout(briefingTimer);
  };
  const btn = el('button', { className: 'btn-primary', textContent: 'Los geht’s' });
  btn.addEventListener('click', close);
  box.querySelector('.briefing-card').replaceChildren(
    el('span', { className: 'tag-badge' }, 'EINSATZBESPRECHUNG'),
    el('h2', {}, 'Die Nachtschicht beginnt'),
    el('p', {}, 'Ziel: Findet die verfluchte Leiche des Gründers im verborgenen Untergeschoss und verbrennt sie im einzigen Ofen, der noch brennt. Ein Zettel am alten Krematorium verrät, welcher das ist. Danach öffnet sich der Ausgang in der Lobby.'),
    c
      ? el(
          'div',
          { className: 'briefing-char' },
          el('h3', {}, `Du bist: ${c.name}`),
          el('p', {}, el('strong', {}, 'Passiv: '), c.passive),
          el('p', {}, el('strong', {}, `[X] ${c.skill.name}: `), c.skill.text)
        )
      : '',
    el('p', { className: 'muted' }, `Team: ${team}`),
    el('p', { className: 'muted' }, 'Tasten: X Fähigkeit · K Lageplan · TAB Aufträge · E Benutzen · 1–6 Inventar'),
    btn
  );
  box.style.setProperty('--accent', c?.accent || '#e5a93c');
  box.classList.remove('hidden');
  if (briefingTimer) clearTimeout(briefingTimer);
  briefingTimer = setTimeout(close, 12000);
}

// ------------------------------------------------------------- perks
export function perkOfferBody(options, onPick) {
  return [
    el('p', {}, 'Neues Kapitel, neue Kraft. Wähle eine Verbesserung für den Rest der Schicht:'),
    el(
      'div',
      { className: 'dilemma-options' },
      ...options.map((o) => {
        const btn = el('button', { className: 'dilemma-btn' }, el('strong', {}, o.name), el('br'), o.text);
        btn.addEventListener('click', () => onPick(o.id));
        return btn;
      })
    ),
  ];
}
