# Architektur

## Überblick

```
Browser (React, OpenLayers)
   │  nur eigene Adresse: /api, /tiles, /fonts, /catalog
   ▼
EasyVZP-Server (Node.js 26, Fastify)  ── PostgreSQL 17 (Konten, Projekte, Pläne, …)
   │                                   ── Volume tilecache (Kacheln), Volume exports (PDFs)
   ▼
basemap.de · Luftbild-WMS der 16 Länder · Nominatim
```

Der Server liefert die gebaute Weboberfläche und den Schilderkatalog aus, stellt die JSON-API bereit und holt
Karten als Proxy mit Cache. Der Browser rechnet die Exporte (PDF, CSV, DXF) selbst; der Server speichert nur das
fertige PDF.

## Repository

npm-Workspaces-Monorepo:

| Ordner | Inhalt |
|---|---|
| `apps/server` | Fastify-Server: `src/routes/*` (API), `src/auth/*` (Passwörter, Sitzungen, Drosselung), `src/db/*` (Kysely, Migrationen), `src/tiles/*` (Kachel-Proxy, Cache, Vorab-Laden, Ländergrenzen, Dienst-Prüfung), `data/laender.json` (VG2500), `test/` |
| `apps/web` | React 19 + Vite, Mantine-Oberfläche, OpenLayers-Karte: `src/editor/*` (Editor und Hooks), `src/map/*` (Stile, Projektion, Lageplan, Hintergrund), `src/export/*` (PDF, CSV, DXF), `src/pages/*` (Seiten), `src/i18n/*` (de/en), `test/` |
| `packages/shared` | gemeinsame Rechnungen: Geometrie in Bodenmetern, Papierformate, Exportseiten |
| `catalog` | Schilder-SVGs, `catalog.json`, Auswahl `selection.json`, Lizenzen, Import-Skripte |
| `e2e` | Playwright-Browsertests |
| `.github/workflows` | CI, Release, Katalog-Import |

## Server

- **Fastify 5** mit Helmet (CSP), Cookies, eigener Fehlerbehandlung (`HttpError` → `{ error: code }`; die
  Oberfläche übersetzt die Codes).
- **Validierung** aller Eingaben mit zod v4 (`parse(schema, body)`).
- **Datenbank** über Kysely; Migrationen laufen beim Start (`src/db/migrations.ts`, nummeriert `001`–`010`).
- **Sitzungen** in der Tabelle `sessions` (Hash des Tokens, CSRF-Token, Zeitstempel).
- **Kacheln:** `TileCache` speichert Dateien im Volume, begrenzt gleichzeitige Anfragen je Anbieter, prüft
  Antworttyp und -größe, bündelt gleichzeitige Anfragen derselben Kachel und räumt nach LRU auf. Grenzkacheln setzt
  er mit `sharp` aus mehreren Landesdiensten zusammen.
- **Start:** `src/index.ts` lädt die Konfiguration, migriert, legt bei leerer Datenbank den ersten Admin an,
  entfernt verwaiste Export-Dateien und startet den Server.

### Datenbank

| Tabelle | Inhalt |
|---|---|
| `users` | E-Mail, Name, Rolle, Argon2id-Hash, Startpasswort-Pflicht, aktiv, Unterschrift (PNG) und deren Freigabe, Favoriten |
| `sessions` | SHA-256 des Sitzungs-Tokens, CSRF-Token, Erstellt/Zuletzt gesehen |
| `settings` | eine Zeile: Firmendaten als JSON, Logo |
| `audit_log` | Zeit, Person, Aktion, Details (JSON) |
| `projects` | Name, Status (`active`/`archived`/`deleted`), Ersteller, Zeitstempel |
| `plans` | Projekt, Name, Hintergrund (`map`/`blank`), **Inhalt (JSON)**, Version, verantwortliche Person, Status, Sperre (Person, Ablauf, Fenster-Token) |
| `exports` | Plan, Ersteller, Parameter, Plan-Stand (Snapshot), Größe der gespeicherten PDF |
| `templates` | Name, Ordner, Ersteller, Elemente (Meter-Versatz), Vorschaubild |
| `plan_images` | Lageplan je Plan (Bild, Typ) |
| `plan_versions` | Versionsverlauf: Zwischenstände des Planinhalts (höchstens 50 je Plan) |
| `share_links` | Hash des Link-Schlüssels, Plan, Ersteller, Ablauf |

### Plan-Inhalt (`plans.content`)

Ein JSON-Dokument mit `schemaVersion: 1`:

| Feld | Inhalt |
|---|---|
| `view` | Kartenmitte (Länge, Breite), Zoom, Drehung |
| `blankSize` | Breite/Länge in m (nur weißes Blatt) |
| `features` | GeoJSON-FeatureCollection in EPSG:3857 |
| `layers` | Ebenen `{ id, name, visible, locked }`; fehlt = eine Ebene „Standard“ |
| `exportAreas` | Blätter `{ id, center, paper, landscape, scale, rotation, layers? }` |
| `meta` | Schriftfeld: Bauherr, Adresse, Zeitraum, Beschreibung, Datum, Version, Revisionen |
| `legend` | abgewählte und umbenannte Legendeneinträge |
| `exportSettings` | Logo/Unterschrift/Legende/Übersicht an/aus, dpi |
| `overlay` | Lageplan: Größe, Mitte, Maßstab, Drehung, Deckkraft, sichtbar |

Jedes Element hat `properties.kind`: `sign`, `signLine`, `line` (Arten `line`, `barrier`, `guardrail`,
`roadMarking`, `arrow`, `ruler`), `area` (`area`, `workArea`, `rectangle`, `circle`), `text` oder `point`, dazu
Darstellungswerte (Größe, Farbe, Drehung, Zusatzzeichen …) und optional `layer`, `locked`.

**Speichern:** `PUT /api/plans/:id` mit dem ganzen Inhalt, der erwarteten Version und dem Sperr-Token des
Fensters. Passt die Version nicht, antwortet der Server mit 409 – so überschreibt niemand unbemerkt fremde
Änderungen. Die Sperre (`POST /api/plans/:id/lock`) wird alle 30 s erneuert und läuft nach 90 s ab.

## Weboberfläche

- **React 19**, **Mantine 9** (Bedienelemente), **OpenLayers 10** (Karte), **ol-mapbox-style** (Vektorkarte),
  **jsPDF + svg2pdf.js** (PDF), **pdf.js** (Lageplan aus PDF), **i18next** (Sprachen).
- `PlanEditor.tsx` setzt den Editor zusammen; Teilaufgaben liegen in Hooks: `usePlanSession` (Laden, Sperre,
  Autosave), `usePlanLayers` (Ebenen), `useDrawTool` (Zeichnen), `useOverlay` (Lageplan), `runExport`
  (PDF-Ablauf).
- Alle Elemente liegen in **einer** Vektorquelle; Stil, Reihenfolge und Auswählbarkeit hängen von der Ebene ab.
- **Rückgängig** speichert Schnappschüsse (Elemente + Ebenen), höchstens 100.
- **PDF-Export:** Hintergrund wird in einer unsichtbaren Karte in Teilbildern gerendert und als JPEG eingebettet;
  Elemente werden als Vektor gezeichnet, Schilder als SVG. Der Plan-Stand steht als XMP-Metadaten im PDF.

## Gemeinsames Paket

`packages/shared` rechnet Längen und Flächen in **Bodenmetern** (Web-Mercator verzerrt je Breitengrad),
Papierformate und Exportseiten (Rahmen, Auflösung, Maßstab) und verteilt Schilder entlang von Linien. Server und
Browser nutzen dieselben Funktionen.
