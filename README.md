# Fußball lernen – Köln, BVB & Co.

Lern-App (Progressive Web App) für Laien: In 2–3 Wochen mit 15 Minuten am Tag genug über den
deutschen Fußball, den **1. FC Köln** und **Borussia Dortmund** wissen, um mit Fans mitreden zu können.

Läuft auf iPhone und Android, nach dem ersten Öffnen komplett offline. Kein Server, kein Konto:
Der Lernstand liegt nur im Speicher des Handys (Sicherung als Datei unter „Fortschritt“).

## Lernmethode

| Baustein | Umsetzung |
|---|---|
| Reihenfolge nach Wichtigkeit | Stufen **Muss → Sollte → Kann**; Lernplan mischt die Bereiche (Köln 45 % / BVB 30 % / Allgemein 25 %) |
| Kurze Lektionen als Geschichten | 2–5 Story-Karten pro Lektion, ca. 3–5 Minuten |
| Aktives Abrufen | Direkt danach ein Quiz: Multiple Choice, Wahr/Falsch, Lückentext, Reihenfolge, Zuordnen, Karteikarte |
| Verteiltes Wiederholen | Falsch → in 10 Min. nochmal; richtig → 1, 3, 7, 14, 30, 60 Tage (`js/srs.js`) |
| Themen mischen | Wiederholungen kommen aus allen Bereichen gemischt |
| Anwendung | Smalltalk-Bereich mit Fan-Begriffen (werden abgefragt), Gesprächssätzen und No-Gos |
| Wer ist wer | Bereich „Köpfe“: Trainer, Führung und wichtigste Spieler mit Rolle; daraus entstehen automatisch Abfragekarten |
| Lieder | „Lieder lernen“ (im Smalltalk-Bereich): eigenen Liedtext einfügen, dann Lesen, Anfangsbuchstaben, Lücken in drei Stufen und Zeile für Zeile; die Zeilen laufen in die Wiederholung. Die Texte bleiben nur auf dem Gerät – geschützte Liedtexte gehören nicht in dieses öffentliche Repository |
| Bilder | Fotos der Köpfe: „Wer ist das?“ (Foto → Name), „Welches Foto zeigt …?“ (Name → Foto), Gesichter-Test, Foto in jeder Auflösung |

## Auf dem Handy installieren

1. Die veröffentlichte Adresse im Browser öffnen (iPhone: **Safari**, Android: **Chrome**).
2. iPhone: Teilen-Symbol → **Zum Home-Bildschirm**. Android: Menü ⋮ → **App installieren**.
3. Einmal mit Internet starten, danach funktioniert alles offline (außer den News).

## Veröffentlichen

Die App besteht nur aus statischen Dateien und kann auf jedem Static Hosting liegen:

- **GitHub Pages**: Settings → Pages → Branch wählen, Ordner `/ (root)`.
  Bei privaten Repositorys nur mit einem kostenpflichtigen GitHub-Tarif möglich.
- **Netlify / Cloudflare Pages**: Ordner hochladen oder Repository verbinden, kein Build-Befehl nötig.

Lokal testen: `python3 -m http.server 8000` im Projektordner, dann <http://localhost:8000> öffnen.

## News

`.github/workflows/news.yml` holt täglich Schlagzeilen (Google-News-RSS) und schreibt `news.json`.
Die App zeigt sie im Bereich „News“ an; abgefragt werden sie nicht.
Zeitgesteuerte Workflows laufen nur auf dem **Standard-Branch**; manuell starten geht unter
Actions → „News aktualisieren“ → Run workflow.

## Inhalte pflegen

- Inhalte: `content/allgemein.json`, `content/koeln.json`, `content/bvb.json`
- Köpfe (Wer ist wer): `content/koepfe/koeln.json`, `content/koepfe/bvb.json`, `content/koepfe/allgemein.json` –
  bei Trainerwechsel oder Transfer hier anpassen (Personen-`id` nie ändern)
- Fotos: `content/koepfe/fotos.json` (Bildnachweise) und `img/koepfe/<id>.jpg`, nur frei lizenziert von Wikimedia Commons.
  Neue Person: `NODE_USE_ENV_PROXY=1 node tools/fetch-photos.mjs resolve` (Treffer prüfen!), dann
  `… fetch-photos.mjs download` und `node tools/crop-photos.mjs` (Ausschnitt über `crop` in fotos.json).
  Ohne Foto funktioniert alles weiter, es fehlen nur die Foto-Fragen.
- Format: [`content/SCHEMA.md`](content/SCHEMA.md)
- Prüfen: `node tools/validate-content.mjs`
- Zeitabhängige Lektionen (Kader, Trainer, Tabelle) sind mit `"volatile": true` markiert und zeigen „Stand …“.
  Zum Aktualisieren diese Lektionen überarbeiten und `stand` in der Datei anpassen.
- IDs von Lektionen und Karten nie umnummerieren, sonst geht der Lernstand dieser Karten verloren.
- Nach Änderungen an App-Dateien `CACHE` in `sw.js` hochzählen, damit Handys die neue Version sicher laden.

## Aufbau

```
index.html, css/app.css      Oberfläche
js/app.js                    Bildschirme und Ablauf
js/quiz.js                   Kartentypen
js/srs.js                    Wiederholungsplan
js/store.js                  Lernstand (localStorage)
js/content.js                Inhalte laden, Lernplan
sw.js, manifest.webmanifest  Offline-Fähigkeit und Installation
img/koepfe/                  Fotos der Köpfe (Bildnachweise in der App unter Köpfe → Bildnachweise)
tools/                       Inhalts-Prüfung, News-Abruf, Fotos holen und zuschneiden
```
