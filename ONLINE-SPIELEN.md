# Nachtschicht: Haus Nebelberg: Online mit bis zu 10 Leuten spielen (kostenlos und sicher)

Damit alle Mitspielenden den **3D-Voice-Chat (Mikrofon im Browser)** nutzen können, blockieren moderne Browser das Mikrofon auf normalen unverschlüsselten IP-Adressen (`http://...`). Ihr braucht für Online-Spiele **HTTPS** (lokales `http://localhost:3000` funktioniert nur am eigenen PC).

Hier sind sichere und kostenlose Wege dafür:

---

## Option 1: `npm run online` (empfohlen)

Ein Befehl macht alles: Build, Server mit geheimem Zugangsschlüssel, HTTPS-Tunnel, fertiger Einladungslink in der Zwischenablage. Details im [README](README.md#mit-freunden-online-spielen). Einmalig vorher `brew install cloudflared`.

Wer es lieber von Hand macht, findet hier die Einzelschritte (dann **ohne** Zugangsschlüssel, jeder mit der Adresse kommt rein):

## Option 1b: Cloudflare Quick Tunnel von Hand
- **Kostenlos & ohne Account**
- **Sicher:** Dein Heimnetz/IP bleibt verborgen, du öffnest **keine Router-Ports**, und nach dem Spieleabend beendest du den Tunnel einfach wieder (`Ctrl+C`).
- **Echtes HTTPS:** Browser-Mikrofon + WebSocket laufen sofort bei allen Freunden.

### So geht's (macOS):
1. Einmalig installieren:
   ```bash
   brew install cloudflared
   ```
2. Spielserver starten (falls noch nicht aktiv, im Projektordner):
   ```bash
   npm start
   ```
3. In einem zweiten Terminal den sicheren Tunnel öffnen:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
4. Es erscheint eine zufällige HTTPS-Adresse wie `https://xxxx-yyyy.trycloudflare.com`.
5. Raum erstellen -> **"Einladungs-Link kopieren"** klicken -> Link an die Freunde schicken!

---

## Option 2: Tailscale
Falls du schon ein kostenloses Tailscale-Konto nutzt, hast du zwei Varianten:
- **Mit HTTPS-Link für alle (ohne Installation bei Freunden):**
  ```bash
  tailscale funnel 3000
  ```
- **Maximale Privatsphäre (nur eingeladene Freunde):**
  Alle installieren kostenlos Tailscale, treten demselben Tailnet bei und öffnen deine MagicDNS-HTTPS-Adresse (`tailscale serve 3000`).

---

## Option 3: Kostenloses Cloud-Hosting (z.B. Render.com)
Wenn dein Mac nicht laufen soll oder du einen festen Link willst:
- Dieses Repo forken und auf **Render.com** als *Free Web Service* verbinden:
  - **Build Command:** `npm ci && npm run build`
  - **Start Command:** `npm start`
- Vorteil: Feste kostenlose `https://...onrender.com`-URL, kein offener Heim-Rechner.
- Nachteil: Im kostenlosen Tarif schläft der Server nach Inaktivität kurz ein (~30–50 Sek. Aufwachzeit beim ersten Öffnen).

---

## Falls bei jemandem der Voice-Chat stumm bleibt (strenge Router / Hotspot)
Bei ca. 10–20 % der Internetanschlüsse (z.B. Handy-Hotspot, DS-Lite oder strenge Firmen-/Uni-Router) blockiert die Firewall direkte Peer-to-Peer-Verbindungen für WebRTC-Audio.
Dafür unterstützt der Server jetzt einen kostenlosen **TURN-Relay-Server** (z.B. kostenloser Tarif bei *Metered Open Relay* oder *Cloudflare Calls*):

```bash
TURN_URL="turn:dein-turn-server:3478" TURN_USER="dein-user" TURN_PASS="dein-pass" npm start
```
Der Client lädt diese Konfiguration automatisch über `/api/ice-config` (mit dem Einladungsschlüssel, ohne ihn bekommt niemand die TURN-Zugangsdaten). (Text-Funk über `T` und Horror-Sounds funktionieren auch komplett ohne Mikrofon.)
