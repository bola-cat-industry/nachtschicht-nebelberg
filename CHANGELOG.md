# Changelog

Alle wichtigen Änderungen. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [SemVer](https://semver.org/lang/de/).

## [1.5.0] - 2026-12-02

### Neu
- **Schicksale:** Die Schicksalsfragen lösen jetzt lustige Effekte aus, die 1 bis 3 Minuten anhalten und oft alle treffen: Riesenköpfe, Disco-Taschenlampen, Watschelgang, Quietschschuhe, Gartenzwerge, Riesenwuchs, Klon-Schicht (alle sehen gleich aus, keine Namensschilder) und Monster-Magnet.
- Eine Liste im Bild zeigt alle laufenden Schicksale mit Ziel, Restzeit und wer schuld ist.
- Vier neue Fragen: Geister-DJ, Mitternachtskatze, Hotel-Dusche und Geister-Polonaise.
- **6 statt 4 Inventarplätze**, wählbar mit den Tasten 1 bis 6 oder dem Mausrad.

### Geändert
- Schicksalsfragen kommen viel seltener: die erste nach 2,5 bis 3,5 Minuten, danach alle 4 bis 6 Minuten statt etwa jede anderthalb Minuten.
- Harte Strafen (45 Sekunden blind, Dämon, Stromausfall für alle) sind durch lustige Schicksale ersetzt.

### Behoben
- Ändert sich Farbe oder Hut eines Spielers (zum Beispiel durch einen Zauber), sehen das jetzt auch alle anderen.

### Sicherheit
- **Flutschutz:** Jede Verbindung darf nur eine begrenzte Zahl an Nachrichten und Daten pro Sekunde schicken. Wer dauerhaft flutet, wird getrennt. Chat, Beweisfotos und Sprachclips haben zusätzlich eine kurze Abklingzeit pro Person.
- **Absturzschutz:** Ein Fehler in der Spielschleife eines Raums beendet nicht mehr den ganzen Server.
- `/api/ice-config` gibt die TURN-Zugangsdaten nur noch mit Einladungsschlüssel heraus.
- Content-Security-Policy für alle Seiten. Namen, Bildunterschriften und andere Texte vom Server landen nur noch als reiner Text im Spiel, nie als HTML.

## [1.4.0] - 2026-12-02

### Neu
- **Bis zu 10 Leute** pro Raum statt 6.
- Vier neue Farben und Rollen, damit alle 10 unterschiedlich aussehen.
- Große Gruppen (ab 7) bekommen mehr Gegenwehr: ein zusätzlicher Kreischer von Anfang an, ab Kapitel 2 eine zweite Puppe, mehr Kreischer gleichzeitig und ein Nebenauftrag mehr pro Kapitel.

### Geändert
- **Viel weniger Datenverkehr für den Host:** Türen, Aufträge, Kisten und Gegenstände werden nur noch geschickt, wenn sie sich ändern, und alle Nachrichten werden komprimiert. Gemessen: von rund 15 Mbit/s auf 0,3 Mbit/s Upload bei 6 Leuten, 0,6 Mbit/s bei 10.
- Startplätze in der Lobby in zwei Reihen, damit niemand in der Wand steht.

## [1.3.0] - 2026-12-02

### Neu
- **Neues Zaubersystem:** 30 Buchzauber statt 12. Jede Buchseite zeigt nur einen Decknamen, die Namen werden jede Runde neu ausgelost. Viele Zauber würfeln ihre Stärke, Dauer oder ihr Opfer aus.
- **Wandinschriften:** 9 seltene, sehr starke Zauber stehen in blutroter Schrift an zufälligen Wänden. Meist gibt es keine oder eine pro Runde, manchmal erscheint im Spiel eine neue.
- **Mondphasen:** Jede Runde steht ein anderer Mond über dem Haus und verschiebt die Chancen der Zauber.
- **Flüche gegen andere:** Manche Zauber treffen Mitspieler. Einer davon verwandelt jemanden in ein kleines Tier, das weiter sprechen kann und sich nur auf eine besondere Weise erlösen lässt.
- Spielerinnen und Spieler können wachsen und schrumpfen.

### Geändert
- Beschreibungen der Zauberbücher im Automaten.
- Tests für jeden einzelnen Zauber, mit und ohne Mitspieler.

## [1.2.0] - 2026-12-02

### Neu
- **Raum abschließen:** Der Host sperrt in der Lobby den Raum für Neue. Wer schon im Raum war und kurz die Verbindung verliert, darf zurück. Alle sehen ein Schild „ABGESCHLOSSEN“.
- **Entfernen:** Der Host wirft in der Lobby Leute raus. Der Browser der Person kommt mit diesem Raum-Code nicht wieder rein, sie sieht eine Meldung statt eines Verbindungsfehlers.
- Screenshots im README.
- Fehler- und Ideen-Formulare für Issues, Vorlage für Pull Requests.
- `npm test` mit 13 Integrationstests (Zugangsschlüssel, Namen, Abschließen, Entfernen, kaputte Nachrichten). Die CI führt sie aus.

### Geändert
- `engines` verlangt jetzt `^20.19.0 || >=22.12.0`, so wie Vite 8 es braucht (Node 21 ging vorher nicht, wurde aber erlaubt).
- `.gitleaks.toml` nimmt den öffentlichen Beispielwert aus dem WebSocket-Standard von der Prüfung aus (Fehlalarm in der CI-Prüfung).

## [1.1.1] - 2026-12-02

### Geändert
- Express 5 statt 4 (Express 4 bekommt nur noch Wartungsupdates).
- Vite 8 statt 6 (schnellerer Build) und three.js 0.187 statt 0.174.
- Neue Versionen bekommen automatisch einen Tag und ein GitHub Release mit ZIP zum Herunterladen.

### Sicherheit
- Die Spielseite wird einmal beim Start geladen statt bei jedem Aufruf von der Festplatte gelesen (Fund von CodeQL: viele Anfragen hätten den Server ausbremsen können).
- Raum-Codes entstehen mit sicherem Zufall.

## [1.1.0] - 2026-12-02

### Neu
- `npm run online`: baut das Spiel, startet den Server mit geheimem Zugangsschlüssel, öffnet einen HTTPS-Tunnel und legt den fertigen Einladungslink in die Zwischenablage.
- Einladungslink mit Raum und Schlüssel: Freunde öffnen ihn und klicken nur noch auf „Beitreten“. Der Name ist vorausgefüllt und wird für das nächste Mal gemerkt, Enter tritt bei.

### Sicherheit
- Spielernamen werden als reiner Text gespeichert (vorher konnte ein Name HTML in die Seiten der anderen einschleusen).
- Fotos und Sprachschnipsel werden streng auf ihr Format geprüft.
- Zu große (über 256 KB) oder kaputte Nachrichten bringen den Server nicht mehr zum Absturz.
- Raum-Codes werden geprüft, höchstens 20 Räume gleichzeitig.
- Sicherheits-Header, unter anderem damit der Schlüssel im Link nicht an fremde Seiten weitergegeben wird.

## [1.0.0] - 2026-12-02

### Neu
- Erste Veröffentlichung.
