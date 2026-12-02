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

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

app.get('/api/ice-config', (_req, res) => {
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
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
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

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === MSG.JOIN_ROOM) {
      if (currentRoom) {
        currentRoom.removePlayer(playerId);
        currentRoom = null;
      }

      let code = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
      if (!code) {
        code = generateRoomCode();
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
      const result = room.addPlayer(ws, playerId, msg.name);
      if (result.error) {
        ws.send(JSON.stringify({ type: MSG.ERROR, message: result.error }));
        return;
      }
      currentRoom = room;
      return;
    }

    if (currentRoom) {
      currentRoom.handleMessage(playerId, msg);
    }
  });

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
  console.log('  Hinweis: Für Mikrofon/Voice-Chat mit Freunden übers');
  console.log('           Internet einfach per HTTPS tunneln, z.B.:');
  console.log(`           cloudflared tunnel --url http://localhost:${PORT}`);
  console.log('======================================================\n');
});

export { app, server, rooms };
