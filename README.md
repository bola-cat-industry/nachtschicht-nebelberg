# Nachtschicht: Haus Nebelberg

[![CI](https://github.com/bola-cat-industry/nachtschicht-nebelberg/actions/workflows/ci.yml/badge.svg)](https://github.com/bola-cat-industry/nachtschicht-nebelberg/actions/workflows/ci.yml)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-5a2a82)](LICENSE)
![Three.js](https://img.shields.io/badge/Three.js-0.174-5a2a82)
![Node](https://img.shields.io/badge/Node-%E2%89%A520.19-5a2a82)

> **In short (English):** A trashy 3D co-op horror game for up to 6 players that runs in the browser, with proximity voice chat, random night-shift tasks and a retro PS1 look. One person hosts it with Node.js, everyone else joins through a link. German only.

**Nachtschicht: Haus Nebelberg** ist ein trashiges 3D-Co-op-Horrorspiel für bis zu **6 Leute** direkt im Browser, mit **3D-Voice-Chat nach Entfernung**, zufälligen Aufträgen und Retro-PS1-Optik. Eine Person startet den Server auf ihrem Rechner, alle anderen spielen über einen Link mit, ohne etwas zu installieren.

## Inhalt

- [Schnellstart: Spieleabend](#schnellstart-spieleabend)
- [Herunterladen und starten](#herunterladen-und-starten)
- [Mit Freunden online spielen](#mit-freunden-online-spielen)
- [Steuerung](#steuerung)
- [Sicherheit und Datenschutz](#sicherheit-und-datenschutz)
- [Entwicklung](#entwicklung)
- [Projektstruktur](#projektstruktur)
- [Entstehung](#entstehung)
- [Lizenz](#lizenz)

## Schnellstart: Spieleabend

1. **Eine Person hostet:** Spiel herunterladen und starten (siehe unten), dann einen HTTPS-Tunnel öffnen.
2. **Link verschicken:** Im Spiel einen Raum erstellen, auf **„Einladungs-Link kopieren“** klicken und den Link in die Gruppe schicken.
3. **Alle anderen:** Link im Browser öffnen (am besten Chrome, Edge oder Firefox am PC), Mikrofon erlauben, fertig.

Nur wer hostet, braucht das Repo. Mitspielende brauchen nur den Link.

## Herunterladen und starten

**Voraussetzung:** [Node.js](https://nodejs.org/) ab Version 20.19 (empfohlen: 22 LTS).

Mit Git:

```bash
git clone https://github.com/bola-cat-industry/nachtschicht-nebelberg.git
cd nachtschicht-nebelberg
npm ci
npm run build
npm start
```

Ohne Git: oben auf **Code** → **Download ZIP**, entpacken, im Terminal in den Ordner wechseln und dieselben drei `npm`-Befehle ausführen.

Danach im Browser `http://localhost:3000` öffnen. Im selben WLAN zeigt der Server beim Start auch eine LAN-Adresse an; der Voice-Chat geht darüber aber nicht (siehe nächster Abschnitt).

**Aktualisieren:** `git pull`, dann `npm ci && npm run build` und neu starten.

## Mit Freunden online spielen

Browser erlauben das Mikrofon nur über `http://localhost` oder über **HTTPS**. Für Freunde im Internet braucht ihr deshalb einen HTTPS-Tunnel. Am schnellsten, kostenlos und ohne Konto:

```bash
# einmalig (macOS)
brew install cloudflared

# in einem zweiten Terminal, während npm start läuft
cloudflared tunnel --url http://localhost:3000
```

Es erscheint eine Adresse wie `https://xxxx-yyyy.trycloudflare.com`. Die öffnest du selbst, erstellst einen Raum und verschickst den Einladungs-Link. Nach dem Spielen den Tunnel mit `Ctrl+C` beenden.

Weitere Wege (Tailscale, festes Hosting bei Render.com) und Hilfe, wenn bei jemandem der Voice-Chat stumm bleibt: [ONLINE-SPIELEN.md](ONLINE-SPIELEN.md).

## Steuerung

| Taste | Aktion |
|---|---|
| W / A / S / D | Bewegen |
| Maus | Umsehen (Klick ins Bild zum Aktivieren) |
| Shift | Sprinten |
| C / Strg | Ducken und leise schleichen |
| E | Interagieren (Türen, Verstecke, Kisten, Lichtschalter, Notizen, Terminals) |
| F | Taschenlampe an/aus (oder Spezialaktion im Geister-Modus) |
| Linksklick | Schießen / aktives Item benutzen |
| R | Nachladen |
| 1 bis 4 | Inventar-Slot wählen |
| Q | Item ablegen |
| V (halten) | Funkgerät / Intercom |
| TAB | Schicht-Tafel (Aufträge) |
| T | Textchat (falls jemand kein Mikrofon hat) |
| ESC | Pause und Einstellungen (Grafik, Lautstärke, Mikrofon) |

## Sicherheit und Datenschutz

- **Keine Konten, keine Datenbank, kein Tracking.** Namen, Chat, Polaroid-Fotos und Spielstand liegen nur im Arbeitsspeicher des Servers und sind weg, sobald der Raum leer ist oder der Server stoppt.
- **Voice-Chat** läuft direkt zwischen den Browsern (WebRTC). Für den Verbindungsaufbau werden die öffentlichen STUN-Server von Google genutzt.
- **Kleiner Hinweis ohne großen Spoiler:** Das Spiel nimmt während einer Runde kurze Sprachschnipsel auf und kann sie im Spiel wieder abspielen. Sie hören nur die Leute im selben Raum, und gespeichert wird nichts. Wer das nicht will, spielt ohne Mikrofon und nutzt den Textchat.
- **Kein Passwort:** Wer den Link kennt, kann beitreten. Link nur an Mitspielende schicken und den Tunnel danach schließen.
- Sicherheitslücken bitte vertraulich melden, siehe [SECURITY.md](SECURITY.md).

### Optionale Einstellungen

Als Umgebungsvariablen beim Start, Vorlage in [.env.example](.env.example):

| Variable | Zweck |
|---|---|
| `PORT` | Port des Servers, Standard `3000` |
| `TURN_URL`, `TURN_USER`, `TURN_PASS` | TURN-Relay für Voice-Chat hinter strengen Routern |

## Entwicklung

```bash
npm ci
npm run dev:server   # Spielserver auf :3000
npm run dev:client   # Vite mit Hot Reload auf :5173 (leitet /ws an :3000 weiter)
```

Die CI baut das Spiel bei jedem Push mit Node 22 und 24 und prüft, ob der Server startet und die Seite ausliefert. Automatische Tests für die Spiellogik gibt es noch nicht.

## Projektstruktur

```
.
├── index.html          # Einstiegsseite mit allen UI-Overlays
├── client/             # Browser: 3D-Welt (Three.js), Steuerung, Audio, Voice-Chat, Oberfläche
├── server/             # Node: Räume, Gegner-KI, Aufträge, Events (Start: server/index.js)
├── shared/             # Karte, Gegenstände und Netzwerk-Protokoll für beide Seiten
├── vite.config.js      # Build des Clients nach dist/
└── ONLINE-SPIELEN.md   # Anleitung fürs Spielen übers Internet
```

## Entstehung

Entwickelt mit KI-Unterstützung (Claude). Idee, Architektur, Anforderungen, Tests und Betrieb liegen bei mir; jede Änderung ist geprüft und versioniert.

## Lizenz

[MIT](LICENSE), © 2026 Aaron Penalver Höfler. Ein Projekt von [bola cat industry](https://github.com/bola-cat-industry).
