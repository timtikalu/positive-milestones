# Positive milestones v2.0 – Countdowns für die guten Dinge

PWA für iPhone, iPad und Mac plus Countdown-Widget über Scriptable. Gebaut wie die Wetter-App (wedda): statisch auf **GitHub Pages**, kein Server, kein Build-Schritt.

- **Etappen:** einmalig (Ziel/Deadline), Dauer-Event (mit Ende oder offen) oder wiederkehrend (wöchentlich, monatlich, jährlich, z. B. „3. Geburtstag“).
- **Kleine Milestones** innerhalb einer Etappe, mit Datum, Uhrzeit und Notiz.
- **Timeline** zum Ziehen und Zoomen, mit Mini-Übersicht.
- **Countdown** in Tagen, unter 48 Stunden in Stunden und Minuten.
- **Sync über GitHub:** Die Daten liegen als `milestones.json` in einem **privaten** Repo. App und Widget lesen dieselbe Datei.

## Aufbau
| Was | Wo |
|---|---|
| App (HTML/CSS/JS in einer Datei) | `index.html` |
| Offline-Modus | `sw.js` (App-Shell im Cache, GitHub-API nie) |
| PWA | `manifest.webmanifest`, `icons/` |
| Widget | `widget/positive-milestones-widget.js` (Scriptable), Installationsseite `widget/index.html` |

## Zwei Repos
1. **`positive-milestones`** (öffentlich): dieser Ordner, GitHub Pages aus `main` / Root
   → https://timtikalu.github.io/positive-milestones/
2. **`milestones-data`** (privat): enthält nur `milestones.json`. Die App legt die Datei beim ersten Speichern selbst an.

Die Etappen landen also nie im öffentlichen Repo.

## Tokens (Fine-grained, github.com → Settings → Developer settings)
| Für | Repository access | Permission |
|---|---|---|
| App | nur `milestones-data` | Contents: **Read and write** |
| Widget | nur `milestones-data` | Contents: **Read-only** |

Das App-Token liegt im `localStorage` des jeweiligen Geräts, das Widget-Token in der Scriptable-Keychain. Im Code steht keins von beiden.

## Sync-Verhalten
- Laden beim Öffnen, beim Zurückkehren in die App, wenn das Netz zurückkommt und bei geöffnetem Fenster alle 90 s (neu gezeichnet wird nur, wenn sich die Datei geändert hat). Speichern 1,5 s nach einer Änderung (= ein Commit im Daten-Repo).
- Offline bleibt alles lokal und wird später hochgeladen.
- Zwei Geräte gleichzeitig: Wer zuletzt speichert, gewinnt. Wurde auf beiden Geräten offline geändert, gewinnt der Stand im Repo. Die lokale Version bleibt dann als `et-backup` im localStorage.
- Mit jedem Speichern schreibt die App auch einen **Feed** für das Widget: die nächsten Termine der kommenden 400 Tage, je wiederkehrender Etappe höchstens 8. Wurde länger als 7 Tage nicht gespeichert, frischt die App den Feed beim Öffnen auf.

## Lokal starten
```bash
cd ~/Claude-Code/Positive\ milestones && python3 -m http.server 5190
```
→ http://localhost:5190

## Installieren
- **iPhone/iPad:** Safari → Teilen → „Zum Home-Bildschirm“
- **Mac:** Safari → Ablage → „Zum Dock hinzufügen“
- Danach in der App unten unter **Sync über GitHub** Repo und App-Token eintragen, auf jedem Gerät einmal.

## Widget
**https://timtikalu.github.io/positive-milestones/widget/** auf dem iPhone oder iPad öffnen, „Skript kopieren“ tippen und der Anleitung folgen.
Größen: klein, mittel, groß (mit 60-Tage-Messband), Sperrbildschirm (rechteckig, rund, Textzeile). Mittel und groß im Countdown-Layout: nächste Etappe groß links, die folgenden rechts. Parameter: Kategorie → nur diese Etappen, Titel-Stichwort → diese Etappe groß links. `einzeln` bzw. `einzeln: Luisa` → eine Etappe mit Details (Notiz, Fortschritt, Eckdaten, kleine Milestones) über die ganze Kachel.
**Mac:** Ab macOS 14 lassen sich iPhone-Widgets direkt auf den Schreibtisch legen (Rechtsklick → Widgets bearbeiten → „Von iPhone“).

## Umzug aus dem Claude-Artefakt
Im Artefakt „Daten sichern oder importieren“ → **Kopieren**. In der PWA dasselbe Feld → einfügen → **Importieren**. Danach synchronisiert die App auf alle Geräte.
