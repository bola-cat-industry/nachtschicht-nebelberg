// Lobby: character cards, team list with ready state, host settings.
// main.js calls renderLobby() on every ROOM_STATE.
import { CHARACTERS, CHARACTER_MAP, DIFFICULTIES, MODIFIERS } from '../shared/characters.js';
import { PLAYER_COLORS } from '../shared/constants.js';
import { MSG } from '../shared/protocol.js';

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.map((c) => c ?? ''));
  return node;
}

let net = null;
let lastState = null;
let myId = null;
let hoverChar = null;

export function initLobby(netClient) {
  net = netClient;
  const diff = $('select-difficulty');
  for (const d of Object.values(DIFFICULTIES)) diff.appendChild(el('option', { value: d.id, textContent: d.label }));
  diff.addEventListener('change', () => net.send(MSG.UPDATE_PROFILE, { difficulty: diff.value }));

  const list = $('modifier-list');
  for (const m of Object.values(MODIFIERS)) {
    const box = el('input', { type: 'checkbox', id: `mod-${m.id}` });
    box.addEventListener('change', () => net.send(MSG.UPDATE_PROFILE, { modifiers: { [m.id]: box.checked } }));
    list.appendChild(el('label', { className: 'modifier', title: m.text }, box, ` ${m.label}`, el('small', {}, m.text)));
  }

  $('btn-ready').addEventListener('click', () => {
    const me = lastState?.players.find((p) => p.id === myId);
    if (!me?.charId) return;
    net.send(MSG.UPDATE_PROFILE, { ready: !me.ready });
  });

  // Character grid is built once; renderLobby only updates its classes.
  const grid = $('char-grid');
  for (const c of CHARACTERS) {
    const card = el(
      'button',
      { className: 'char-card', type: 'button' },
      el('span', { className: 'char-name' }, c.name),
      el('span', { className: 'char-tag' }, c.tagline),
      el('span', { className: 'char-owner' })
    );
    card.dataset.char = c.id;
    card.style.setProperty('--accent', c.accent);
    card.addEventListener('click', () => {
      if (card.classList.contains('taken')) return;
      net.send(MSG.UPDATE_PROFILE, { charId: c.id });
    });
    card.addEventListener('mouseenter', () => showDetail(c.id));
    card.addEventListener('mouseleave', () => showDetail(null));
    grid.appendChild(card);
  }
  showDetail(null);
}

function showDetail(charId) {
  hoverChar = charId;
  const me = lastState?.players.find((p) => p.id === myId);
  const c = CHARACTER_MAP[charId || me?.charId];
  const box = $('char-detail');
  if (!c) {
    box.replaceChildren(el('p', { className: 'muted' }, 'Fahre über einen Charakter, um seine Fähigkeiten zu sehen. Jeder Charakter ist pro Team nur einmal da.'));
    return;
  }
  const cd = c.skill.perChapter ? '' : ` (alle ${c.skill.cooldown} s)`;
  box.style.setProperty('--accent', c.accent);
  box.replaceChildren(
    el('h4', {}, c.name),
    el('p', {}, el('strong', {}, 'Passiv: '), c.passive),
    el('p', {}, el('strong', {}, `[X] ${c.skill.name}: `), `${c.skill.text}${cd}`),
    c.startItems.length ? el('p', { className: 'muted' }, `Startausrüstung: ${c.startItems.length} Gegenstand${c.startItems.length > 1 ? 'e' : ''}`) : ''
  );
}

export function renderLobby(msg, ownId, isHost) {
  lastState = msg;
  myId = ownId;
  const me = msg.players.find((p) => p.id === myId);

  // Character cards: mine, taken by someone else, free.
  const takenBy = new Map(msg.players.filter((p) => p.charId && p.id !== myId).map((p) => [p.charId, p.name]));
  const allTaken = CHARACTERS.every((c) => takenBy.has(c.id) || c.id === me?.charId);
  for (const card of document.querySelectorAll('.char-card')) {
    const id = card.dataset.char;
    card.classList.toggle('mine', me?.charId === id);
    card.classList.toggle('taken', takenBy.has(id) && !allTaken);
    card.querySelector('.char-owner').textContent = me?.charId === id ? 'Du' : takenBy.get(id) || '';
  }
  showDetail(hoverChar);

  // Team list.
  const ul = $('lobby-players');
  ul.innerHTML = '';
  for (const pl of msg.players) {
    const c = CHARACTER_MAP[pl.charId];
    const col = PLAYER_COLORS.find((x) => x.id === pl.color);
    const li = el(
      'li',
      { className: pl.ready || (pl.isHost && pl.charId) ? 'is-ready' : '' },
      el('span', { className: 'pl-name' }, `${pl.name}${pl.isHost ? ' ★' : ''}`),
      el('span', { className: 'pl-char' }, c ? c.name : 'wählt noch…'),
      el('span', { className: 'pl-ready' }, pl.isHost ? (pl.charId ? 'Host' : '') : pl.ready ? 'BEREIT' : '')
    );
    if (col) li.style.borderLeftColor = col.hex;
    if (isHost && pl.id !== myId && msg.phase === 'lobby') {
      const kick = el('button', { className: 'btn-kick', textContent: 'Entfernen' });
      kick.addEventListener('click', () => {
        if (confirm(`${pl.name} aus dem Raum entfernen? Die Person kommt mit diesem Raum-Code nicht wieder rein.`)) {
          net.send(MSG.KICK_PLAYER, { targetId: pl.id });
        }
      });
      li.appendChild(kick);
    }
    ul.appendChild(li);
  }

  // Settings: editable for the host, a summary for everyone else.
  const st = msg.settings || { difficulty: 'normal', modifiers: {} };
  $('select-difficulty').value = st.difficulty;
  for (const m of Object.values(MODIFIERS)) $(`mod-${m.id}`).checked = Boolean(st.modifiers?.[m.id]);
  const active = Object.values(MODIFIERS).filter((m) => st.modifiers?.[m.id]).map((m) => m.label);
  const preset = document.querySelector(`#select-preset option[value="${msg.presetId}"]`)?.textContent || '';
  $('settings-view').replaceChildren(
    el('p', {}, el('strong', {}, 'Dauer: '), preset),
    el('p', {}, el('strong', {}, 'Schwierigkeit: '), DIFFICULTIES[st.difficulty]?.label || ''),
    el('p', {}, el('strong', {}, 'Zusatzregeln: '), active.length ? active.join(', ') : 'keine')
  );
  $('settings-view').classList.toggle('hidden', isHost);

  // Ready and start.
  const readyBtn = $('btn-ready');
  readyBtn.classList.toggle('hidden', isHost);
  readyBtn.disabled = !me?.charId;
  readyBtn.textContent = me?.ready ? 'BEREIT ✓ (zurücknehmen)' : me?.charId ? 'BEREIT' : 'ERST CHARAKTER WÄHLEN';
  readyBtn.classList.toggle('on', Boolean(me?.ready));

  const waiting = msg.players.filter((p) => !p.charId || (!p.ready && !p.isHost));
  const startBtn = $('btn-start-match');
  startBtn.disabled = isHost && waiting.length > 0;
  $('start-hint').textContent = waiting.length
    ? `Warten auf: ${waiting.map((p) => (p.charId ? p.name : `${p.name} (Charakter fehlt)`)).join(', ')}`
    : isHost
    ? 'Alle sind bereit. Los geht die Schicht!'
    : 'Alle sind bereit. Der Host startet gleich.';
}

