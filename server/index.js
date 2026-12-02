import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { MSG } from '../shared/protocol.js';
import { GameRoom } from './gameRoom.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT) || 3000;
// Optional access key. When set, only clients whose invite link carries ?key=<GAME_KEY> can join.
const GAME_KEY = process.env.GAME_KEY || '';
const MAX_ROOMS = 20;
const ROOM_CODE_RE = /^[A-Z0-9]{1,6}$/;

// Per-connection flood guard (token buckets). A normal client sends input at 20 Hz
// plus short bursts: joining a full room of 10 opens voice to 9 peers at once,
// each with an offer or answer and a handful of ICE candidates.
const MSG_BURST = 300; // messages
const MSG_PER_SEC = 100;
const BYTES_BURST = 768 * 1024; // room for a few voice clips or photos at once
const BYTES_PER_SEC = 192 * 1024;

// Content-Security-Policy: scripts and styles only from this server. Inline styles
// stay allowed for the style="" attributes in index.html; photos are data: URLs.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function keyMatches(given) {
  if (!GAME_KEY) return true;
  if (typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(GAME_KEY).digest();
  return crypto.timingSafeEqual(a, b);
}

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Keeps the invite key in the URL from leaking to other sites.
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.setHeader('Content-Security-Policy', CSP);
  next();
});

const server = http.createServer(app);
const wss = new WebSocketServer({
  server,
  path: '/ws',
  // Largest legit message is a voice clip (< 180 kB base64).
  maxPayload: 256 * 1024,
  // The world state is repetitive JSON and shrinks a lot when compressed.
  // That matters because it all goes through the host's home upload.
  perMessageDeflate: {
    zlibDeflateOptions: { level: 3 },
    threshold: 1024,
  },
  verifyClient: ({ req }) => {
    const url = new URL(req.url, 'http://localhost');
    return keyMatches(url.searchParams.get('key'));
  },
});

app.get('/api/ice-config', (req, res) => {
  // TURN credentials are only for invited players.
  if (!keyMatches(req.query.key)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  if (process.env.TURN_URL) {
    iceServers.push({
      urls: process.env.TURN_URL,
      username: process.env.TURN_USER || '',
      credential: process.env.TURN_PASS || '',
    });
  }
  res.json({ iceServers });
});

const rooms = new Map(); // roomCode -> GameRoom

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  // Read the page once at startup: no disk access per request, so flooding
  // the fallback route cannot load the disk. Restart after rebuilding.
  const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  // Express 5 syntax for "every other path" (SPA fallback).
  app.get('/{*splat}', (_req, res) => {
    res.type('html').send(indexHtml);
  });
} else {
  app.get('/', (_req, res) => {
    res.status(200).send(
      '<h1>Nachtschicht: Haus Nebelberg</h1><p>Bitte zuerst <code>npm run build</code> ausführen oder über Vite (Port 5173) öffnen.</p>'
    );
  });
}

wss.on('connection', (ws) => {
  const playerId = crypto.randomUUID().slice(0, 8);
  let currentRoom = null;

  // Without this, one broken or oversized frame would crash the whole server.
  ws.on('error', () => ws.terminate());

  const bucket = { msgs: MSG_BURST, bytes: BYTES_BURST, at: Date.now() };
  function allowMessage(size) {
    const now = Date.now();
    const sec = (now - bucket.at) / 1000;
    bucket.at = now;
    bucket.msgs = Math.min(MSG_BURST, bucket.msgs + sec * MSG_PER_SEC) - 1;
    bucket.bytes = Math.min(BYTES_BURST, bucket.bytes + sec * BYTES_PER_SEC) - size;
    // Someone who keeps flooding long after the bucket ran dry is dropped.
    if (bucket.msgs < -MSG_BURST || bucket.bytes < -BYTES_BURST) {
      ws.close(1008, 'Zu viele Nachrichten');
      return false;
    }
    return bucket.msgs >= 0 && bucket.bytes >= 0;
  }

  ws.on('message', (raw) => {
    if (!allowMessage(raw.length ?? 0)) return;
    try {
      handleMessage(raw);
    } catch (err) {
      // A bug in one handler must not take down every room on this server.
      console.error('Message failed:', err.message);
    }
  });

  function handleMessage(raw) {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (!msg || typeof msg !== 'object') return;

    if (msg.type === MSG.JOIN_ROOM) {
      if (currentRoom) {
        currentRoom.removePlayer(playerId);
        currentRoom = null;
      }

      let code = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
      if (code && !ROOM_CODE_RE.test(code)) {
        ws.send(JSON.stringify({ type: MSG.ERROR, message: 'Ungültiger Raum-Code.' }));
        return;
      }
      if (!code) {
        code = generateRoomCode();
      }
      if (!rooms.has(code) && rooms.size >= MAX_ROOMS) {
        ws.send(JSON.stringify({ type: MSG.ERROR, message: 'Server ist voll, bitte später nochmal.' }));
        return;
      }
      if (!rooms.has(code)) {
        rooms.set(
          code,
          new GameRoom(code, (emptyCode) => {
            rooms.delete(emptyCode);
          })
        );
      }

      const room = rooms.get(code);
      const result = room.addPlayer(ws, playerId, msg.name, msg.clientId);
      if (result.error) {
        ws.send(JSON.stringify({ type: MSG.ERROR, message: result.error }));
        return;
      }
      currentRoom = room;
      return;
    }

    if (currentRoom) {
      try {
        currentRoom.handleMessage(playerId, msg);
      } catch (err) {
        console.error(`Message ${String(msg?.type).slice(0, 32)} failed:`, err.message);
      }
    }
  }

  ws.on('close', () => {
    if (currentRoom) {
      currentRoom.removePlayer(playerId);
      currentRoom = null;
    }
  });
});

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n======================================================');
  console.log('  NACHTSCHICHT: HAUS NEBELBERG (Server aktiv)');
  console.log('======================================================');
  console.log(`  Lokal:   http://localhost:${PORT}`);
  for (const ip of getLanIps()) {
    console.log(`  LAN:     http://${ip}:${PORT}`);
  }
  if (GAME_KEY) {
    console.log('  Zugang:  nur mit Einladungslink (Schlüssel aktiv)');
  } else {
    console.log('  Tipp:    Mit Freunden übers Internet spielen:');
    console.log('           npm run online');
  }
  console.log('======================================================\n');
});

export { app, server, rooms };
