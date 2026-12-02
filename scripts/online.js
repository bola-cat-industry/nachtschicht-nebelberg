// One command for game night: build, start the server with a fresh access key,
// open a Cloudflare quick tunnel (HTTPS) and hand the host a ready invite link.
import { spawn, spawnSync } from 'child_process';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const children = [];
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) child.kill('SIGTERM');
  console.log('\nServer und Tunnel beendet. Der Einladungslink funktioniert ab jetzt nicht mehr.');
  process.exit(code);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

function fail(text) {
  console.error(`\n${text}\n`);
  shutdown(1);
}

function hasCloudflared() {
  const res = spawnSync('cloudflared', ['--version'], { stdio: 'ignore' });
  return !res.error && res.status === 0;
}

function copyToClipboard(text) {
  const tools =
    process.platform === 'darwin'
      ? [['pbcopy', []]]
      : process.platform === 'win32'
        ? [['clip', []]]
        : [['wl-copy', []], ['xclip', ['-selection', 'clipboard']]];
  for (const [cmd, args] of tools) {
    const res = spawnSync(cmd, args, { input: text });
    if (!res.error && res.status === 0) return true;
  }
  return false;
}

function openInBrowser(url) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
  spawn(cmd, [url], { stdio: 'ignore', detached: true }).unref();
}

async function waitUntilReachable(url, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (res.ok) return true;
    } catch {
      // Tunnel DNS is not ready yet
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

// Ask Cloudflare's DNS directly (DNS over HTTPS). Asking the local router too early
// would make it cache "not found" and the link would fail for a few minutes.
async function waitForPublicDns(host, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${host}&type=A`, {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json();
      if (Array.isArray(data.Answer) && data.Answer.length > 0) return true;
    } catch {
      // Try again
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}

if (!hasCloudflared()) {
  console.error(`
cloudflared fehlt (einmalig installieren, kostenlos, kein Konto nötig):

  macOS:    brew install cloudflared
  Windows:  winget install --id Cloudflare.cloudflared
  Linux:    https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/

Danach nochmal: npm run online
`);
  process.exit(1);
}

console.log('Baue das Spiel …');
const build = spawnSync('npm', ['run', 'build', '--silent'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
if (build.status !== 0) fail('Build fehlgeschlagen. Hast du vorher "npm ci" ausgeführt?');

const key = crypto.randomBytes(18).toString('base64url');
const room = Array.from(crypto.randomBytes(4), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

console.log('Starte Server …');
const server = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), GAME_KEY: key },
  stdio: ['ignore', 'ignore', 'pipe'],
});
children.push(server);
let serverErr = '';
server.stderr.on('data', (d) => (serverErr += d));
server.on('exit', (code) => {
  if (shuttingDown) return;
  if (serverErr.includes('EADDRINUSE')) {
    fail(`Port ${PORT} ist schon belegt (läuft das Spiel schon?). Alten Server beenden oder z. B. PORT=3001 npm run online`);
  }
  fail(`Server wurde beendet (Code ${code}).\n${serverErr}`);
});

if (!(await waitUntilReachable(`http://localhost:${PORT}/`, 15000))) fail('Server startet nicht.');

console.log('Öffne sicheren HTTPS-Tunnel …');
const tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], {
  stdio: ['ignore', 'ignore', 'pipe'],
});
children.push(tunnel);
tunnel.on('exit', () => {
  if (!shuttingDown) fail('Tunnel wurde beendet. Internet weg? Einfach neu starten: npm run online');
});

const publicUrl = await new Promise((resolve) => {
  let buf = '';
  const timer = setTimeout(() => resolve(null), 45000);
  tunnel.stderr.on('data', (d) => {
    buf += d;
    // Wait for the address AND a registered edge connection. Probing the address
    // earlier makes the OS cache "not found" for a while.
    const m = buf.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && /Registered tunnel connection/.test(buf)) {
      clearTimeout(timer);
      resolve(m[0]);
    }
  });
});
if (!publicUrl) fail('Tunnel hat keine Adresse geliefert. Nochmal versuchen: npm run online');

console.log('Warte, bis der Link im Internet bekannt ist (meist unter einer Minute) …');
if (await waitForPublicDns(new URL(publicUrl).hostname, 180000)) {
  // Give other DNS servers a moment to catch up.
  await new Promise((r) => setTimeout(r, 10000));
} else {
  console.log('(Cloudflare ist heute langsam. Schick den Link besser erst in ein, zwei Minuten.)');
}

const invite = `${publicUrl}/?room=${room}&key=${key}`;
const copied = copyToClipboard(invite);

console.log(`
======================================================
  NACHTSCHICHT: HAUS NEBELBERG ist online
======================================================

  Einladungslink${copied ? ' (schon in der Zwischenablage)' : ''}:

  ${invite}

  1. Link in eure Gruppe schicken.
  2. Freunde öffnen ihn, klicken "Beitreten", erlauben das Mikrofon.
  3. Wer zuerst drin ist, startet die Schicht.

  Nur wer diesen Link hat, kommt rein. Er gilt, bis du
  hier Ctrl+C drückst. Beim nächsten Mal gibt es einen neuen.

  In der Lobby kannst du den Raum abschließen, sobald alle
  da sind, und einzelne Leute entfernen.
======================================================
`);

if (!process.env.NO_OPEN) openInBrowser(invite);
