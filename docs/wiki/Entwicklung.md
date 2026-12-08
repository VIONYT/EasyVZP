# Entwicklung

## Voraussetzungen

- Node.js 26, npm
- PostgreSQL (am einfachsten als Container)
- für Browsertests: Playwright (installiert mit `npm install`; Browser mit `npx playwright install`)

## Einrichten

Datenbank starten (nur auf `127.0.0.1` erreichbar):

```bash
docker run -d --name easyvzp-dev-db -e POSTGRES_USER=easyvzp -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=easyvzp -p 127.0.0.1:5432:5432 postgres:17-alpine
```

Datenbanken für Tests anlegen:

```bash
docker exec easyvzp-dev-db psql -U easyvzp -c "create database easyvzp_test"
```

```bash
docker exec easyvzp-dev-db psql -U easyvzp -c "create database easyvzp_e2e"
```

Abhängigkeiten installieren:

```bash
npm install
```

## Starten im Entwicklungsmodus

Server (Port 3000, `tsx watch` lädt bei Änderungen neu):

```bash
DATABASE_URL=postgres://easyvzp:dev@localhost:5432/easyvzp ADMIN_EMAIL=admin@example.org ADMIN_INITIAL_PASSWORD=start-passwort-123 npm run dev --workspace @easyvzp/server
```

Weboberfläche (Vite-Entwicklungsserver, leitet `/api` und `/healthz` an den Server weiter):

```bash
npm run dev --workspace @easyvzp/web
```

Hinweis: Karten, Schriften und Katalog (`/tiles`, `/fonts`, `/catalog`) leitet der Vite-Server derzeit **nicht**
weiter. Für die vollständige Oberfläche mit Karte `npm run build` ausführen und den Server direkt unter
`http://localhost:3000` öffnen (er liefert die gebaute Oberfläche aus), oder die Pfade in
`apps/web/vite.config.ts` unter `proxy` ergänzen.

Steht der Rechner hinter einem Proxy, braucht Node für die Kartendienste `NODE_USE_ENV_PROXY=1`.

## Prüfungen

| Befehl | Prüft |
|---|---|
| `npm run lint` | ESLint (inkl. React-Hooks-Regeln) und Prettier |
| `npm run typecheck` | TypeScript in allen Paketen |
| `npm test` | Unit- und API-Tests (Vitest); braucht `TEST_DATABASE_URL`, Standard `postgres://easyvzp:dev@127.0.0.1:5432/easyvzp_test` |
| `npm run build` | Bauen von Server, Web und Shared |
| `npm run e2e` | Browsertests (Playwright) |
| `npm run format` | Formatieren mit Prettier |

Browsertests laufen gegen den **gebauten** Server auf einer eigenen Datenbank, die bei jedem Lauf geleert wird,
in Chromium, Firefox und WebKit; die Oberfläche läuft dabei auf Deutsch (`locale: de-DE`):

```bash
npm run build && E2E_DATABASE_URL=postgres://easyvzp:dev@127.0.0.1:5432/easyvzp_e2e npm run e2e -- --project=chromium
```

Die Tests brauchen keine externen Kartendienste: Specs importieren `test` und `expect` aus `e2e/fixtures.ts`, das
Kartenkacheln (`/tiles/basemap/…`, `/tiles/dop/…`) im Browser durch leere Antworten ersetzt. Echte Kacheln machten
die Tests langsam und in Firefox wackelig (Firefox teilt seine Verbindungen je Server über alle Fenster). Nur
`dop.spec.ts` nutzt `@playwright/test` direkt und simuliert Ausfälle selbst. Ein weiterer Browser-Kontext im Test
(z. B. Gast für Lese-Links) bekommt die Ersatz-Kacheln mit `stubTiles(context)`.

### Wo welche Tests liegen

| Ordner | Inhalt |
|---|---|
| `apps/server/test` | API (Anmeldung, Rechte, Pläne, Sperre, Exporte, Lese-Links, Vorlagen, Firmendaten), Kachel-Cache, Ländergrenzen, Dienst-Prüfung, Adresssuche |
| `apps/web/test` | Export-Modell (Legende, Übersicht, CSV), DXF, Lageplan-Kalibrierung, Editor-Helfer |
| `packages/shared/test` | Geometrie, Papierformate |
| `catalog/scripts/import.test.mjs` | Katalog-Import |
| `e2e/*.spec.ts` | Zeichnen, Rückgängig, Export, Lese-Link, Ebenen, Lageplan, Tablet, Sprache, Firmen-Vorgaben, Luftbild-Ausfall |

## Konventionen

- **Sprache:** Oberfläche, Kommentare, Commits und Doku auf Deutsch.
- **Texte der Oberfläche** nie fest im Code, sondern in `apps/web/src/i18n/de.json` und `en.json` (gleiche
  Schlüssel). Mehrzahl über `_one`/`_other`. PDF-, CSV- und Legendentexte stehen im Abschnitt `pdf`. Zahlen und
  Datumsangaben über `locale()` formatieren.
- **Server-Fehler** als Codes (`HttpError(status, 'code')`), übersetzt im Abschnitt `errors`.
- **Eingaben** am Server immer mit zod prüfen.
- **Abkürzungen mit bekannter Grenze** im Code als `// shortcut: <Grenze>, <wann ändern>` markieren.
- **Neue Datenbankfelder** nur über eine neue, nummerierte Migration in `apps/server/src/db/migrations.ts`,
  nie bestehende ändern.
- Entscheidungen und offene Punkte in `Research.md`, Meilensteine in `Umsetzungsplan.md` eintragen.

## Neue Sprache hinzufügen

1. `apps/web/src/i18n/de.json` nach `<code>.json` kopieren und übersetzen.
2. In `apps/web/src/i18n/index.ts` in `LANGUAGES` und `resources` eintragen und bei `locale()` das passende
   Zahlenformat ergänzen.
3. Schlüssel `lang.<code>` in allen Sprachdateien ergänzen (Anzeige im Sprachwähler).

## Schilderkatalog

- Auswahl: `catalog/selection.json` (Liste von Zeichennummern nach VzKat/StVO).
- Import: Workflow **Katalog-Import** (läuft bei Änderungen an der Auswahl oder von Hand) lädt die SVGs von
  Wikimedia Commons, bereinigt sie, schreibt `catalog/catalog.json` und `catalog/LICENSES.md` und committet das
  Ergebnis. Lokal: `npm run catalog:import` (Wikimedia drosselt Cloud-IPs, daher besser über GitHub).
- Eigene Tafeln (gelb/weiß/blau mit Text) sind in `apps/web/src/catalog.ts` definiert.

## Luftbild-Dienste ändern

Adressen, Ebenen und Quellenvermerke stehen in `apps/server/src/tiles/sources.ts` (Schlüssel = Landesschlüssel
01–16). Nach einer Änderung mit **Firmendaten → Luftbild-Dienste prüfen** oder `checkDop` testen; Prüfpunkte je
Land in `apps/server/src/tiles/status.ts`.

## Handbuch (GitHub Pages)

Das Handbuch liegt als Markdown in `docs/wiki/` (Startseite `Home.md`, Reihenfolge der Navigation `_Sidebar.md`)
und erscheint unter [https://vionyt.github.io/easyvzp/](https://vionyt.github.io/easyvzp/). Links zwischen Seiten schreibt man als `[Text](Seite.md)` bzw.
`[Text](Seite.md#überschrift)` – so funktionieren sie auch beim Durchsehen des Repositorys.

- **Prüfen:** `node docs/build-docs.mjs --check` findet Links auf fehlende Seiten oder Überschriften; die CI
  führt das bei jedem Push aus.
- **Veröffentlichen:** Workflow **Handbuch** (`.github/workflows/pages.yml`) läuft bei Änderungen an `docs/` auf
  `main` oder von Hand. `node docs/build-docs.mjs <ordner> <baseurl>` ergänzt je Seite Titel und Platz in der
  Navigation und schreibt die Jekyll-Einstellungen (Theme „Just the Docs“ mit Suche); GitHub baut daraus die
  Seiten und veröffentlicht sie.
- **Einmalig einrichten:** Settings → Pages → *Build and deployment* → Source **GitHub Actions**.
- **Lokal ansehen** (Ruby nötig): `gem install jekyll jekyll-relative-links just-the-docs`, dann
  `node docs/build-docs.mjs /tmp/handbuch ""`, in `/tmp/handbuch` die Zeile `remote_theme` durch
  `theme: just-the-docs` ersetzen und `jekyll serve` starten.

## CI

Workflow **CI** (`.github/workflows/ci.yml`) bei jedem Push und Pull Request:

- **check:** `npm audit`, Lint, Handbuch-Links, Typecheck, Tests (mit PostgreSQL-Dienst), Build
- **docker:** Image bauen und mit Compose starten (Rauchtest)
- **e2e:** Browsertests in Chromium, Firefox und WebKit; die Browser kommen aus dem Actions-Cache (je
  Playwright-Version), der Download wird bei Hängern nach 5 min abgebrochen und bis zu dreimal versucht

Dependabot schlägt Updates der Abhängigkeiten vor.

## Release

1. Version in allen `package.json` setzen (Wurzel, `apps/*`, `packages/*`), z. B. `0.2.0`, und in
   `CHANGELOG.md` einen Abschnitt `[0.2.0]` mit den Änderungen anlegen.
2. Auf `main` einen Tag `v0.2.0` setzen und pushen.
3. Workflow **Release** prüft, dass Tag und `package.json` übereinstimmen, baut das Image und pusht
   `ghcr.io/vionyt/easyvzp:0.2.0` und `:latest`.

Zum Testen lässt sich der Workflow auch von Hand mit einer Version starten; dann wird `:latest` nicht gesetzt.

Image lokal bauen:

```bash
docker build -t ghcr.io/vionyt/easyvzp:dev .
```

## Lizenz

AGPL-3.0-only. Wer eine geänderte Fassung im Netz betreibt, muss den Quelltext den Nutzern zugänglich machen.
