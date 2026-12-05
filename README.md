# Nachtschicht: Haus Nebelberg

[![CI](https://github.com/bola-cat-industry/nachtschicht-nebelberg/actions/workflows/ci.yml/badge.svg)](https://github.com/bola-cat-industry/nachtschicht-nebelberg/actions/workflows/ci.yml)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-5a2a82)](LICENSE)
![Three.js](https://img.shields.io/badge/Three.js-0.174-5a2a82)
![Node](https://img.shields.io/badge/Node-%E2%89%A520.19-5a2a82)

> **In short (English):** A trashy 3D co-op horror game for up to 10 players that runs in the browser, with proximity voice chat, random night-shift tasks and a retro PS1 look. One person runs `npm run online`, everyone else opens the invite link and clicks join. German only.

**Nachtschicht: Haus Nebelberg** ist ein trashiges 3D-Co-op-Horrorspiel für bis zu **10 Leute** direkt im Browser, mit **3D-Voice-Chat nach Entfernung**, zufälligen Aufträgen und Retro-PS1-Optik. Eine Person startet den Server auf ihrem Rechner, alle anderen spielen über einen Link mit, ohne etwas zu installieren.

<p align="center">
  <img src="docs/screenshots/lobby.png" alt="Lobby mit drei Spalten: Charakterwahl, Schicht-Team mit Bereit-Status und Einstellungen des Hosts" width="720">
</p>
<p align="center">
  <img src="docs/screenshots/einladung.png" alt="Einladungsansicht: Name ist vorausgefüllt, ein Klick auf Beitreten" width="355">
  <img src="docs/screenshots/schicht-tafel.png" alt="Schicht-Tafel mit Haupt- und Nebenaufträgen im Spiel" width="355">
</p>
<sub>Screenshots mit erfundenen Namen. Oben die Lobby aus Sicht des Hosts mit Charakterwahl, Team und Einstellungen, unten links die Ansicht für Eingeladene und rechts die Schicht-Tafel im Spiel. Aktuelle Version: 1.9.0.</sub>

## Inhalt

- [Schnellstart: Spieleabend](#schnellstart-spieleabend)
- [Herunterladen und starten](#herunterladen-und-starten)
- [Mit Freunden online spielen](#mit-freunden-online-spielen)
- [Steuerung](#steuerung)
- [Charaktere](#charaktere)
- [Mit vielen Leuten spielen](#mit-vielen-leuten-spielen)
- [Das Haus und seine Bewohner](#das-haus-und-seine-bewohner)
- [Schicksalsfragen](#schicksalsfragen)
- [Zauber](#zauber)
- [Wer darf mitspielen?](#wer-darf-mitspielen)
- [Sicherheit und Datenschutz](#sicherheit-und-datenschutz)
- [Entwicklung](#entwicklung)
- [Versionen](#versionen)
- [Projektstruktur](#projektstruktur)
- [Entstehung](#entstehung)
- [Lizenz](#lizenz)

## Schnellstart: Spieleabend

**Wer hostet** (einmalig eingerichtet, siehe unten):

```bash
npm run online
```

Der Befehl baut das Spiel, startet den Server, öffnet einen sicheren HTTPS-Tunnel und legt den fertigen Einladungslink in die Zwischenablage. Link in die Gruppe schicken, fertig. Mit `Ctrl+C` ist alles wieder zu.

**Alle anderen:** Link öffnen (am besten Chrome, Edge oder Firefox am PC), auf **Beitreten** klicken, Mikrofon erlauben. Kein Download, kein Konto, kein Raum-Code. Der Name ist schon ausgefüllt und lässt sich ändern.

Nur wer hostet, braucht das Repo.

## Herunterladen und starten

**Voraussetzungen:** [Node.js](https://nodejs.org/) ab Version 20.19 (empfohlen: 22 LTS) und für `npm run online` einmalig [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (kostenlos, kein Konto):

```bash
brew install cloudflared                        # macOS
winget install --id Cloudflare.cloudflared      # Windows
```

Mit Git:

```bash
git clone https://github.com/bola-cat-industry/nachtschicht-nebelberg.git
cd nachtschicht-nebelberg
npm ci
npm run build
npm start
```

Ohne Git: die [neueste Version](https://github.com/bola-cat-industry/nachtschicht-nebelberg/releases/latest) öffnen, unten **Source code (zip)** laden, entpacken, im Terminal in den Ordner wechseln und `npm ci` ausführen.

Danach entweder `npm run online` (mit Freunden übers Internet) oder nur `npm start` und `http://localhost:3000` öffnen (allein am eigenen Rechner testen).

**Aktualisieren:** `git pull` (oder neue ZIP laden), dann `npm ci` und neu starten (`npm run online` baut automatisch neu).

## Mit Freunden online spielen

Browser erlauben das Mikrofon nur über `http://localhost` oder über **HTTPS**. `npm run online` kümmert sich darum:

1. Es öffnet einen [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/). Deine Freunde bekommen echtes HTTPS, dein Router bleibt zu, deine IP-Adresse bleibt verborgen.
2. Es erzeugt einen **geheimen Schlüssel**, der nur im Einladungslink steht. Wer die Tunnel-Adresse ohne Schlüssel aufruft, kommt nicht ins Spiel.
3. Es wartet, bis die neue Adresse im Internet bekannt ist (meist unter einer Minute), und zeigt erst dann den Link. So bekommt niemand „Seite nicht gefunden“.

Bei jedem Start gibt es eine neue Adresse und einen neuen Schlüssel. Alte Links funktionieren danach nicht mehr.

Anderen Port nutzen: `PORT=3001 npm run online`. Weitere Wege (Tailscale, festes Hosting bei Render.com) und Hilfe, wenn bei jemandem der Voice-Chat stumm bleibt: [ONLINE-SPIELEN.md](ONLINE-SPIELEN.md).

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
| 1 bis 6 / Mausrad | Inventar-Platz wählen (6 Plätze) |
| Q | Item ablegen |
| V (halten) | Funkgerät / Intercom |
| X | Fähigkeit des eigenen Charakters |
| K | Lageplan der aktuellen Etage |
| TAB | Schicht-Tafel (Aufträge) |
| T | Textchat (falls jemand kein Mikrofon hat) |
| ESC | Pause und Einstellungen (Grafik, Lautstärke, Mikrofon) |

## Charaktere

In der Lobby wählt jede Person einen von acht Charakteren. Jeder ist pro Team nur einmal da, solange noch welche frei sind (ab 9 Leuten gibt es Doppelte). Alle Charaktere haben eine passive Eigenschaft, eine Fähigkeit auf **X** und teils eigene Startausrüstung. Die Details stehen in der Lobby beim Darüberfahren.

| Charakter | Fähigkeit (X) |
|---|---|
| Sicherheit | Blendlicht: betäubt Monster vor einem |
| Sanitäter | Erste Hilfe: heilt alle in der Nähe |
| Haustechnik | Tür verriegeln: hält eine Tür kurz dicht |
| Nachtportier | Generalschlüssel: öffnet einmal pro Kapitel eine verbarrikadierte oder verriegelte Tür |
| Reinigung | Seifenspur: legt rutschige Pfützen hinter sich |
| Archiv | Entlarven: zeigt verkleidete Monster in der Nähe |
| Küchenhilfe | Brotzeit: füllt Ausdauer und Nerven in der Nähe auf |
| Rezeption | Durchsage: lockt die Monster der Etage in einen fernen Raum |

Gestartet wird erst, wenn alle einen Charakter haben und auf **Bereit** gedrückt haben. Der Host legt außerdem Dauer, Schwierigkeit (Leicht, Normal, Albtraum) und Zusatzregeln fest (Blutmond erzwingen, keine sichere Lobby, nur ein Leben). Zu Beginn jedes neuen Kapitels wählt jede Person eine von zwei Verbesserungen.

## Mit vielen Leuten spielen

Bis zu **10 Leute** passen in einen Raum. Ab 7 Personen wird das Haus voller: ein zusätzlicher Kreischer von Anfang an, ab Kapitel 2 eine zweite Puppe, mehr Kreischer auf einmal und pro Kapitel ein Nebenauftrag mehr, damit alle etwas zu tun haben.

Was das für die Technik heißt:

| Wer | Was bei 10 Leuten anfällt |
|---|---|
| **Host** (startet `npm run online`) | Spielserver auf dem eigenen Rechner. Gemessen rund **0,6 Mbit/s Upload** für den Spielzustand an alle, dazu der eigene Voice-Chat. Ein normaler Heim-Anschluss reicht. |
| **Alle** | Der Voice-Chat läuft direkt zwischen den Browsern: Jeder hält 9 Verbindungen und schickt seine Stimme an jede, etwa 0,3 bis 0,4 Mbit/s Upload. Über WLAN oder Handy-Hotspot kann es bei 10 Leuten knacken, dann hilft ein Kabel oder ein Platz näher am Router. |

Je mehr Leute, desto mehr Grafik auf einmal (Taschenlampen, Figuren). Auf schwachen Laptops in **ESC → Einstellungen** die Grafik herunterstellen.

## Das Haus und seine Bewohner

- **Haus Nebelberg** hat drei Etagen und seit 1.6.0 einen Westflügel mit Wintergarten, Gewächshaus, Friedhofsweg und Gärtnerhaus.
- **Die Hauptmission:** Die verfluchte Leiche des Gründers liegt irgendwo im verborgenen Untergeschoss, jede Runde woanders. Verbrannt werden kann sie nur in einem einzigen Ofen, der noch brennt, und der steht nicht in der Nähe. Beim Tragen stöhnt sie und lockt Monster an.
- **Jede Runde anders:** Welcher Ofen brennt, wo Schlüssel und Benzin liegen, welche Türen verbarrikadiert sind, wo die Monster starten und wo Fallen lauern, wird jede Runde neu ausgelost.
- **Fallen:** Bärenfallen halten fest und machen Lärm, Falltüren schicken einen eine Etage tiefer. Wer mit der Taschenlampe auf den Boden schaut, sieht sie rechtzeitig. Monster tappen übrigens auch hinein.
- **Die Monster** halten mehr aus und treffen härter. Einige werfen mit dem, was sie in der Hand haben. Wer früh genug zur Seite springt, weicht aus.
- **Der Springteufel** ist selten und gefährlich. Wer eine Spieluhr hört, die immer schneller wird, sollte sich beeilen.
- **Draußen:** ein Balkon am Ballsaal und eine Terrasse am Speisesaal, mit Sternenhimmel und Mond.
- **Ein Hund** wohnt im Haus. Mit E lockt man ihn an, dann läuft er hinterher und knurrt, wenn etwas in der Nähe ist. Er braucht aber regelmäßig Hundeleckerli. Ohne wird er sauer, bellt das ganze Haus zusammen und beißt. Wer ihn füttert, dem gehört er.
- **Der Teleporter** holt jemanden zu dir oder schleudert dich selbst irgendwohin. Drei Ladungen.
- **Das Monster-Baby:** Wer es annimmt, trägt es für immer in der Babytrage vor der Brust. Es belegt einen Platz und macht sonst nichts.
- **Nicht jeder, der wie ein Freund aussieht und „Folg mir!“ ruft, ist auch einer.** Und manchmal hört man im Dunkeln seine eigene Stimme.

## Schicksalsfragen

Ab und zu, etwa alle 4 bis 6 Minuten, bekommt eine zufällige Person eine absurde Frage gestellt (Nutella mit oder ohne Butter? Schlager oder Heavy Metal?) und hat 18 Sekunden Zeit. Die Antwort löst meistens ein **Schicksal** aus, das ein paar Minuten anhält und oft alle trifft: Riesenköpfe, Disco-Taschenlampen, Watschelgang, Quietschschuhe, Gartenzwerge, eine Klon-Schicht ohne Namensschilder oder ein Monster-Magnet.

Links im Bild steht, welche Schicksale gerade laufen, wen sie treffen, wie lange noch und **wer schuld ist**.

## Zauber

Zauberbücher liegen im Haus, fallen von Monstern oder stehen im Automaten. Jede Seite trägt nur einen **Decknamen**. Was er bewirkt, merkt man erst beim Vorlesen, und **jede Runde werden die Namen neu ausgelost**. Innerhalb einer Runde bedeutet ein Name aber immer dasselbe, also lohnt es sich, gemeinsam mitzuschreiben.

- **34 Buchzauber**, von Heilung und Goldregen über Riesenwuchs, Platztausch, Pups-Fluch, Kopfstand und Hasenplage bis zum versehentlich beschworenen Dämon. Viele Effekte würfeln zusätzlich ihre Stärke, Dauer oder ihr Opfer aus.
- **9 Wandinschriften**, deutlich stärker und deutlich seltener: In den meisten Runden taucht keine oder eine auf, manchmal erscheint mitten im Spiel eine neue. Sie können euch retten oder alles ruinieren.
- **Mondphase:** Jede Runde steht ein anderer Mond über dem Haus. Er verschiebt, ob Zauber eher helfen, eher albern sind oder eher schaden, und wie viele Inschriften es gibt.
- **Flüche** treffen manchmal andere. Manche lassen sich nur auf eine ganz bestimmte Weise brechen, und nicht jeder erfährt, wie.

## Wer darf mitspielen?

Die Person, die `npm run online` startet, hat die Kontrolle:

| Schutz | Wirkung |
|---|---|
| **Geheimer Schlüssel im Link** | Wer die Adresse ohne Schlüssel aufruft, kommt nicht ins Spiel. Bei jedem Start gibt es einen neuen Link. |
| **Raum abschließen** | Knopf in der Lobby (nur für den Host). Danach kommt niemand Neues mehr rein. Wer schon im Raum war und kurz die Verbindung verliert, darf zurück. Mit **Raum wieder öffnen** geht es wieder auf. |
| **Entfernen** | Knopf neben jedem Namen in der Lobby (nur für den Host). Die Person fliegt raus und kommt mit diesem Browser und diesem Raum-Code nicht wieder rein. |
| **Strg+C im Terminal** | Beendet Server und Tunnel. Der Link ist sofort ungültig. |

Ehrlich gesagt: „Entfernen“ merkt sich den Browser, nicht die Person. Wer in einem anderen Browser oder im Inkognito-Fenster mit dem Link kommt, ist wieder da. Wenn jemand den Link weitergegeben hat, ist der sichere Weg: Spiel beenden und neu starten, dann gibt es einen neuen Link.

## Sicherheit und Datenschutz

- **Keine Konten, keine Datenbank, kein Tracking.** Namen, Chat, Polaroid-Fotos und Spielstand liegen nur im Arbeitsspeicher des Servers und sind weg, sobald der Raum leer ist oder der Server stoppt.
- **Voice-Chat** läuft direkt zwischen den Browsern (WebRTC). Für den Verbindungsaufbau werden die öffentlichen STUN-Server von Google genutzt.
- **Kleiner Hinweis ohne großen Spoiler:** Das Spiel nimmt während einer Runde kurze Sprachschnipsel auf und kann sie im Spiel wieder abspielen. Sie hören nur die Leute im selben Raum, und gespeichert wird nichts. Wer das nicht will, spielt ohne Mikrofon und nutzt den Textchat.
- **Zugang nur mit Einladungslink:** Mit `npm run online` braucht jeder den geheimen Schlüssel aus dem Link. Den Link also nur in eure Gruppe schicken. Mit `Ctrl+C` ist der Zugang sofort zu. Mehr dazu oben unter [Wer darf mitspielen?](#wer-darf-mitspielen).
- **Abgesichert gegen Unfug:** Namen werden als reiner Text behandelt, Fotos und Sprachschnipsel auf ihr Format geprüft, zu große oder kaputte Nachrichten verworfen, ohne dass der Server abstürzt.
- Sicherheitslücken bitte vertraulich melden, siehe [SECURITY.md](SECURITY.md).

### Optionale Einstellungen

Als Umgebungsvariablen beim Start, Vorlage in [.env.example](.env.example):

| Variable | Zweck |
|---|---|
| `PORT` | Port des Servers, Standard `3000` |
| `GAME_KEY` | Zugangsschlüssel. Gesetzt: nur Links mit `?key=…` kommen rein. Setzt `npm run online` automatisch |
| `TURN_URL`, `TURN_USER`, `TURN_PASS` | TURN-Relay für Voice-Chat hinter strengen Routern |

## Entwicklung

```bash
npm ci
npm run dev:server   # Spielserver auf :3000
npm run dev:client   # Vite mit Hot Reload auf :5173 (leitet /ws an :3000 weiter)
```

```bash
npm run lint   # findet Tippfehler und fehlende Imports, bevor sie das Spiel im Browser abstürzen lassen
npm test       # Zugang, Abschließen, Entfernen, Zauber, Monster, Karte, Fallen
```

Die CI baut das Spiel bei jedem Push mit Node 22 und 24, prüft, ob der Server startet und die Seite ausliefert, und führt `npm test` aus: Integrationstests gegen den echten Server (Zugangsschlüssel, Namen, Raum abschließen, Entfernen, kaputte Nachrichten) und Tests für Zauber, Schicksale, Monster-Waffen, den Springteufel, die Karte und die Leichen-Mission. Die übrigen Aufträge und die Gegner-KI im Detail sind noch nicht getestet.

## Versionen

Änderungen stehen im [CHANGELOG.md](CHANGELOG.md), Versionen nach [SemVer](https://semver.org/lang/de/). Tag (`vX.Y.Z`) und [GitHub Release](https://github.com/bola-cat-industry/nachtschicht-nebelberg/releases) mit ZIP entstehen automatisch, sobald eine neue Version in `package.json` auf `main` landet und die CI grün ist. Für eine neue Version also nur `version` in `package.json` und `package-lock.json` erhöhen und einen passenden Abschnitt im Changelog anlegen.

## Projektstruktur

```
.
├── index.html          # Einstiegsseite mit allen UI-Overlays
├── client/             # Browser: 3D-Welt (Three.js), Steuerung, Audio, Voice-Chat, Oberfläche
├── server/             # Node: Räume, Gegner-KI, Aufträge, Events (Start: server/index.js)
│   ├── spells.js       # Zauber, Decknamen, Mondphasen, Wandinschriften
│   ├── fates.js        # Lang anhaltende Schicksale mit Schuldigem
│   ├── skills.js       # Charakter-Fähigkeiten, Verbesserungen, Schwierigkeit
│   └── entities.js     # Monster-KI, Waffen, Springteufel
├── shared/             # Karte, Gegenstände und Netzwerk-Protokoll für beide Seiten
├── scripts/online.js   # npm run online: Build, Server mit Schlüssel, HTTPS-Tunnel, Einladungslink
├── tests/              # npm test: Integrationstests gegen den echten Server
├── docs/screenshots/   # Bilder für das README
├── vite.config.js      # Build des Clients nach dist/
└── ONLINE-SPIELEN.md   # Anleitung fürs Spielen übers Internet
```

## Entstehung

Entwickelt mit KI-Unterstützung (Claude). Idee, Architektur, Anforderungen, Tests und Betrieb liegen bei mir; jede Änderung ist geprüft und versioniert.

## Lizenz

[MIT](LICENSE), © 2026 Aaron Penalver Höfler. Ein Projekt von [bola cat industry](https://github.com/bola-cat-industry).
