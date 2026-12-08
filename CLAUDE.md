# Positive milestones – Notizen für Claude Code

Countdown- und Timeline-PWA für positive Meilensteine, gebaut wie die Wetter-App `~/Claude-Code/Wetter` (wedda): statisch auf GitHub Pages, kein Server, kein Build-Schritt, Widget über Scriptable.
Diese Version (v2) ersetzt die VPS-Variante aus `positive-milestones.zip` (Node-Server, PM2, Nginx); die liegt nur noch als Archiv im Ordner und ist nicht im Git.

- App-Repo (öffentlich, Pages): `timtikalu/positive-milestones` → https://timtikalu.github.io/positive-milestones/
- Daten-Repo (privat): z. B. `timtikalu/milestones-data`, enthält nur `milestones.json`
- Lokal: `python3 -m http.server 5190`

## Datenmodell `milestones.json`
```json
{ "app": "positive-milestones", "v": 1, "updated": 1796660000000,
  "items": [ /* Etappen, Schema wie im Artefakt: id, title, kind once|ongoing|recurring, recur, noun, start, date, time, cat, color, note, done, subs[] */ ],
  "feed":  [ { "t": 1796754600000, "allDay": false, "title": "…", "label": "3. Geburtstag", "color": "#ff2d78", "cat": "Familie" } ] }
```
Das Widget liest nur `feed`, damit es die Wiederholungslogik nicht kennen muss. Der Feed wird in `feed()` in `index.html` erzeugt (400 Tage, höchstens 8 Termine je wiederkehrender Etappe, maximal 150).

## Sync (index.html, Block „Storage: GitHub“)
- Contents-API `GET/PUT /repos/{repo}/contents/milestones.json`, Fine-grained PAT im localStorage (`et-token`, `et-gh-repo`).
- `et-dirty` = lokale Änderung noch nicht hochgeladen; `et-synced` = `updated` des zuletzt gesehenen oder geschriebenen Stands; `et-sha` = sha der Datei.
- Bei 409/422 sha neu holen, dann erneut schreiben (letzter Schreiber gewinnt).
- Alle 90 s `pull()` bei sichtbarem Fenster (nicht bei offenem Formular oder laufendem Upload); gleicher sha und nichts lokal offen → kein `render()`.
- Läuft die Seite als Claude-Artefakt (`window.claude`), speichert sie stattdessen im Claude-Konto. Dieser Zweig bleibt erhalten.

## Widget (`widget/positive-milestones-widget.js`)
- Repo und Token in der Scriptable-Keychain (`positive-milestones.repo` / `.token`); beim ersten Start in der App fragt ein Alert danach.
- `Accept: application/vnd.github.raw+json` liefert die Datei direkt. Offline-Cache liegt im Documents-Ordner.
- Nach Änderungen am Widget: Versionsnummer im Kopf erhöhen. Nach Änderungen an der App: `CACHE` in `sw.js` erhöhen.

## Ideen
- Wetter zum Datum per Open-Meteo-Archiv als Button im Milestone-Formular.
- Erinnerung am Vortag per n8n → Telegram (n8n liest `milestones.json` mit dem Lese-Token).
- Kalender-Abo (.ics) per GitHub Action aus dem Feed.
