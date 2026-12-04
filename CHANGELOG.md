# Changelog

Alle wichtigen Änderungen. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [SemVer](https://semver.org/lang/de/).

## [1.9.0] - 2026-12-04

### Neu
- **Neue Lobby:** drei Spalten mit Charakterwahl, Schicht-Team und Einstellungen. Wer einen Charakter hat, drückt auf **Bereit**. Der Host kann erst starten, wenn alle bereit sind, und sieht, auf wen noch gewartet wird.
- **Acht Charaktere:** Sicherheit, Sanitäter, Haustechnik, Nachtportier, Reinigung, Archiv, Küchenhilfe und Rezeption. Jeder hat eine passive Eigenschaft, eine Fähigkeit auf **X** mit Abklingzeit und teils eigene Startausrüstung. Pro Team ist jeder Charakter nur einmal da, solange noch welche frei sind.
- **Einsatzbesprechung** zu Beginn: Ziel, eigener Charakter, Team und die wichtigsten Tasten.
- **Neues HUD:** Team-Leiste mit HP und Aufenthaltsort der anderen, Fähigkeits-Anzeige neben dem Inventar und ein **Lageplan auf K**, auf dem erkundete Räume beschriftet sind.
- **Verbesserungen:** Zu Beginn jedes neuen Kapitels wählt jede Person eine von zwei Verbesserungen (zum Beispiel schnellere Fähigkeit, mehr Ausdauer, leiser oder zäher).
- **Schwierigkeit und Zusatzregeln:** Leicht, Normal oder Albtraum (Monster mit mehr oder weniger Leben und Schaden), dazu Blutmond erzwingen, keine sichere Lobby und nur ein Leben.

### Intern
- Lobby und HUD liegen in eigenen Modulen (`client/lobbyui.js`, `client/hudui.js`), die Charakter-Logik in `server/skills.js`. 28 neue Tests für Charakterwahl, Bereit-Status, Fähigkeiten, Verbesserungen und Einstellungen.

## [1.8.0] - 2026-12-04

### Neu
- **Teleporter:** drei Ladungen, holt eine andere Person direkt vor dich oder schickt dich in einen zufälligen Raum. Liegt einmal im Haus und steht im Automaten.
- **Ein Hund:** wohnt jede Runde woanders, folgt nach E, knurrt bei Monstern in der Nähe und erkennt Klone. Er braucht Hundeleckerli. Hungrig winselt er, sauer bellt er laut (lockt Monster an) und beißt. Wer ihn füttert, dem läuft er hinterher. Leckerli liegen im Haus und stehen im Automaten.
- **Monster-Baby:** Die Frage heißt jetzt „Annehmen oder Töten“. Angenommen sitzt das kleine Monster für immer in der Babytrage vor der Brust, für alle sichtbar, belegt einen Platz und macht sonst nichts. Kein Schreien mehr.
- **Klone:** Ab Kapitel 2 taucht ab und zu ein Klon eines Mitspielers auf. Er sieht genauso aus, ruft mit dessen aufgenommener Stimme (oder mit der Computerstimme) Sätze wie „Folg mir!“ und läuft voraus. Wer ihm zu dicht folgt, wird schwer getroffen. Ein Schuss entlarvt ihn.
- **Die eigene Stimme:** Manchmal hört man nur selbst einen eigenen Sprachschnipsel aus der Dunkelheit.
- **Draußen:** Balkon am Ballsaal (OG) und Terrasse am Speisesaal (EG) ohne Decke, mit Geländer, Sternenhimmel und Mond.

## [1.7.0] - 2026-12-03

### Neu
- **Eingerichtete Räume:** 20 vorher leere Räume haben jetzt Möbel passend zum Raum (Betten, Schränke, Regale, Kisten, Pflanzbeete, Grabsteine und mehr). Man läuft gegen sie, Geister schweben hindurch.
- **Jede Runde anders:** Ausgelost werden der brennende Ofen (Gärtnerhaus oder Glockenturm), die Orte von Krypta-Schlüsseln und Benzin, drei verbarrikadierte Türen und die Startplätze der Monster. Ein Zettel am alten Krematorium verrät, welcher Ofen brennt.
- **Barrikaden:** mit viermal E aufbrechen, mit der Axt zweimal. Das hört man im ganzen Flur.
- **Bärenfallen:** halten 3 Sekunden fest, kosten 15 HP und machen Lärm. Gesehene Fallen lassen sich mit E entschärfen (+10 Trinkgeld). Monster, die hineintappen, sind kurz betäubt.
- **Falltüren:** schicken einen eine Etage tiefer und schließen sich nach 25 Sekunden wieder. Alle erfahren, wer wo gelandet ist.

### Leistung
- Etagen, die man nicht sehen kann, werden nicht mehr gezeichnet. Trotz der neuen Möbel läuft das Spiel dadurch etwas flüssiger als 1.6.0.
- Geworfene Gegenstände teilen sich ihre 3D-Formen, und entfernte Figuren werden freigegeben. Vorher wuchs der Grafikspeicher bei langen Abenden immer weiter.

### Intern
- `npm run lint` prüft vor jedem Build auf nicht vorhandene Namen. Ein fehlender Import baute bisher fehlerfrei, ließ das Spiel aber im Browser abstürzen.

## [1.6.1] - 2026-12-03

### Behoben
- **Westflügel erreichbar:** Wintergarten, Gewächshaus, Friedhofsweg und Gärtnerhaus mit dem Verbrennungsofen sind wieder zu Fuß erreichbar. Vorher hielt eine unsichtbare Wand alle kurz hinter der alten Hausgrenze auf, und die Leiche ließ sich nicht verbrennen. Die Weltgrenze ergibt sich jetzt aus den Räumen der Karte.
- **Server-Absturz durch Blickrichtung:** Ein Client konnte mit einem extrem großen Blickwinkel den ganzen Server einfrieren. Blickwinkel werden jetzt beim Empfang normalisiert, und die Prüfung beim Portier kommt ohne Schleife aus.
- **Marathon hing in Kapitel 4:** Der Modus braucht mehr Hauptaufträge als es Vorlagen gibt. Kapitel 4 startete ohne Hauptauftrag und konnte so nie enden. Erledigte Vorlagen kommen jetzt wieder in den Topf.
- **Hässliches Baby:** Schaukeln beruhigt es weiterhin jederzeit, gibt Gold und Nerven aber nur noch alle 30 Sekunden statt bei jedem Klick.
- **Sprachchat zuverlässiger:** Signale zu einer Person werden jetzt der Reihe nach verarbeitet, und Verbindungsdaten, die zu früh ankommen, werden zwischengespeichert statt verworfen. Vorher blieben bei vielen Leuten gleichzeitig einzelne Verbindungen stumm.
- **Sprachchat erholt sich:** Bricht eine Verbindung ab oder kommt sie nach 10 Sekunden nicht zustande, wird sie neu ausgehandelt (bis zu viermal).
- Verlässt jemand den Raum, werden seine Audio-Bausteine im Browser wieder freigegeben.

## [1.6.0] - 2026-12-03

### Neu
- **Größere Karte:** ein Westflügel im Erdgeschoss mit Wintergarten, Gewächshaus, Friedhofsweg und Gärtnerhaus, mit eigenen Verstecken, Lichtschaltern und einer Überwachungskamera.
- **Schwerere Hauptmission:** Die Leiche liegt jede Runde an einer anderen Stelle im verborgenen Untergeschoss. Verbrennen geht nur noch im Ofen des Gärtnerhauses, rund 140 Meter und zwei Etagen entfernt. Beim Tragen stöhnt sie und lockt Monster an.
- **Monster mit Waffen:** Portier (Koffer), Puppe (Schere), Schlächter (Hackbeil), Direktor (Sektflasche) und Dämon (Feuerball) holen kurz aus und werfen. Wände halten Würfe auf, Ratten sind zu klein, um getroffen zu werden.
- **Der Springteufel:** ein seltenes, starkes Monster in einer Kiste. Seine Spieluhr („Pop Goes the Weasel“, gemeinfrei) wird immer schneller, dann springt er heraus und jagt. Die Kiste ist gepanzert, und Treffer lassen die Kurbel schneller drehen.
- **Witzigere Flüche:** Pups-Fluch, Kopfstand, Hasenplage und Disco-Inferno als Zauber, mit Anzeige, wer schuld ist.

### Geändert
- Monster haben 25 % mehr Lebenspunkte, machen 20 % mehr Schaden und sind 8 % schneller.
- Krypta-Krematorium und Heizungsofen verbrennen die Leiche nicht mehr, sie geben nur noch Hinweise.

### Leistung
- **Deutlich flüssiger:** Statt 34 Raumlampen und einer Lampe pro Mitspieler gleichzeitig rechnet das Spiel nur noch mit wenigen Lampen in der Nähe, und das Ein- und Ausschalten von Taschenlampen löst keine Ruckler mehr aus. Einfacheres Beleuchtungsmodell für alle Oberflächen. Gemessen mit Software-Grafik: 2 Spieler von 19,7 auf 43,6 Bilder pro Sekunde, 6 Spieler von 6,8 auf 19,1, schlimmster Ruckler von 317 auf 83 Millisekunden.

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
