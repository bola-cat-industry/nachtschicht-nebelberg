# Changelog

Alle wichtigen Änderungen. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [SemVer](https://semver.org/lang/de/).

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
