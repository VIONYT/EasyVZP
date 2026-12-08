# EasyVZP – Umsetzungsplan

Stand: 2026-12-03 · Grundlage: `Research.md` (§1 Entscheidungen) · Lizenz: **AGPL-3.0**

Dieser Plan beschreibt, **wie** EasyVZP gebaut wird: Aufbau, Datenmodell, Schnittstellen, Kernalgorithmen und die Reihenfolge der Meilensteine mit Abnahmekriterien. Fachliche Entscheidungen stehen in `Research.md` §1; bei Widersprüchen gilt `Research.md`.

---

## 1. Leitplanken

- **Kleinster vollständiger Weg:** nur bauen, was ein Meilenstein braucht; P1/P2 erst danach.
- **Browser spricht nur mit dem eigenen Server** (Karten, Luftbilder, Adresssuche über den Server-Proxy).
- **Sicherheit von Anfang an:** Argon2id, sichere Sessions, CSRF, Rate-Limits, Validierung an jeder Grenze.
- **Alles auf Deutsch, aber über i18n-Sprachdateien.**
- **Jede nicht-triviale Logik bekommt einen Test** (Geometrie, Export-Berechnung, Auth, Sperren).
- **Desktop zuerst** (ab 1280 px Breite), Chrome/Firefox/Safari.

## 2. Technik-Stack

| Bereich | Wahl | Begründung |
|---|---|---|
| Sprache | **TypeScript** überall (Node 26 LTS, bis v0.1.0 Node 22) | eine Sprache, gemeinsame Typen Frontend/Backend |
| Server | **Fastify 5** | schnell, Plugin-Ökosystem für Cookies, Rate-Limit, Helmet, CSRF |
| Validierung | **zod** (Schemas in `packages/shared`) | gleiche Schemas im Browser und auf dem Server |
| Datenbank | **PostgreSQL 17** (eigener Container) | Mehrbenutzer, Transaktionen, `jsonb` |
| DB-Zugriff | **Kysely** + eingebauter Migrator | typsichere Queries ohne schweres ORM, SQL-nahe Migrationen |
| Passwörter | **argon2** (Argon2id, Salt je Hash automatisch) | Sicherheitsanforderung |
| Frontend | **React 19 + Vite** | Standard |
| UI-Komponenten | **Mantine** | fertige, barrierearme Dialoge/Menüs/Formulare → wenig eigener UI-Code |
| Zustand | **zustand** | klein, reicht für Editor-Zustand |
| Karte | **OpenLayers** + `ol-mapbox-style` + `proj4` | WMS, Vektorkacheln, EPSG:25832, Draw/Modify/Snap |
| Geometrie | **@turf/turf** (nur benötigte Module) | Längen, Flächen, Puffer |
| PDF | **jsPDF** + **svg2pdf.js** | Vektor-Export im Browser |
| Excel (P1) | **exceljs** | Schilderübersicht |
| i18n | **react-i18next** (Server: einfache Fehlercodes) | Sprachdateien `de.json` |
| Tests | **Vitest** (Unit/API), **Playwright** (E2E in Chromium, Firefox, WebKit) | |
| Qualität | ESLint, Prettier, `tsc --noEmit` | |
| Build/Release | Docker (multi-stage), GitHub Actions → **GHCR** | Entscheidung |

## 3. Repository-Struktur

```
easyvzp/
├─ apps/
│  ├─ server/            Fastify-API, Kachel-Proxy, Cache, Sperren, Auth
│  │  ├─ src/
│  │  │  ├─ routes/      auth, users, projects, plans, exports, settings, tiles, geocode, catalog
│  │  │  ├─ db/          Kysely-Setup, migrations/
│  │  │  ├─ tiles/       Proxy, Cache (LRU auf Disk), Drosselung, Länder-Zuordnung DOP
│  │  │  └─ security/    Sessions, CSRF, Rate-Limit, Passwort-Hashing
│  │  └─ test/
│  └─ web/               React-App
│     ├─ src/
│     │  ├─ editor/      Karte, Werkzeuge, Stile, Auswahl, Undo, Autosave
│     │  ├─ export/      Bereichswahl, Seitenaufbau, PDF-Erzeugung
│     │  ├─ projects/    Projektdialog, Archiv, Papierkorb
│     │  ├─ admin/       Nutzer, Projektübersicht, Bereinigung
│     │  ├─ settings/    Firmendaten, Profil, Unterschrift
│     │  └─ i18n/        de.json
│     └─ e2e/            Playwright-Tests
├─ packages/
│  └─ shared/            zod-Schemas (Plan, Feature-Arten), Geometrie-Funktionen (placeAlongLine, Papier/Maßstab), Typen
├─ catalog/
│  ├─ signs/             SVG-Dateien (normalisiert)
│  ├─ catalog.json       Metadaten je Zeichen (ID, Name, Kategorie, Größe, Varianten, Vorlage-Felder, Lizenz, Quelle)
│  ├─ LICENSES.md        Lizenz/Urheber je Datei (aus Wikimedia übernommen)
│  ├─ selection.json     Auswahl der Zeichennummern (Eingabe für den Import)
│  └─ scripts/           import.mjs (+ Test): Commons-Liste, neueste StVO-Fassung, Lizenzen, Bereinigung
├─ Dockerfile           multi-stage, Nicht-Root
├─ compose.yaml         app + db (+ später compose.traefik.example.yaml)
├─ .github/workflows/    ci.yml, release.yml
├─ LICENSE               AGPL-3.0
├─ README.md             Installation, Konfiguration, Reverse-Proxy-Beispiel
├─ Research.md
└─ Umsetzungsplan.md
```

Monorepo mit **npm workspaces** (kein zusätzliches Tool nötig). Kleine Bilder (Logo, Unterschriften, max. 512 KB) liegen als `bytea` in PostgreSQL statt im Upload-Volume: ein Backup (`pg_dump`) enthält damit alles. `packages/shared` entsteht erst mit dem ersten geteilten Code (M1), nicht leer im Voraus.

## 4. Betrieb (Docker)

**Container**
- `app`: Node-Prozess, liefert API **und** die gebaute Web-App (statische Dateien) aus. Läuft als **Nicht-Root-Nutzer**, schreibgeschütztes Dateisystem bis auf die Volumes.
- `db`: `postgres:17` mit Healthcheck.

**Volumes:** `db-data` (PostgreSQL); `uploads` (Logo, Unterschriften, PDF-Hintergründe, Exporte) und `tilecache` (Kachel-Cache) kommen mit den Meilensteinen, die sie brauchen.

**Umgebungsvariablen (`.env.example`)**

| Variable | Zweck | Standard |
|---|---|---|
| `DATABASE_URL` / `POSTGRES_PASSWORD` | DB-Zugang (nur per Env/Secret) | — (Pflicht) |
| `PUBLIC_URL` | z. B. `https://vzp.firma.de` (für Cookies, Links) | — |
| `TRUST_PROXY` | hinter Traefik/Nginx `true` | `false` |
| `PORT` | HTTP-Port | `3000` |
| `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD` | erster Admin beim ersten Start (danach ignoriert) | — |
| `TILE_CACHE_MAX_GB` | Größe Kachel-Cache | `20` |
| `TILE_PREFETCH_MAX_TILES` | Obergrenze Vorab-Laden je Plan | `20000` |
| `TILE_UPSTREAM_CONCURRENCY` | gleichzeitige Anfragen je Anbieter | `4` |
| `NOMINATIM_URL` / `NOMINATIM_EMAIL` | Adresssuche (eigene Instanz möglich) | öffentliche Instanz |
| `LOG_LEVEL` | | `info` |

**Reverse-Proxy:** Beispiel `compose.traefik.example.yml` mit Labels; ohne Proxy ist die App direkt auf `PORT` erreichbar (dann nur im LAN/über eigenes TLS empfehlen). `Secure`-Cookies setzen voraus, dass HTTPS vor der App terminiert wird.

**Release:** GitHub Actions baut bei Tag `v*` das Image und pusht nach `ghcr.io/vionyt/easyvzp:<version>` und `:latest`. Migrationen laufen beim Start automatisch (mit DB-Lock, damit nur ein Prozess migriert).

## 5. Datenmodell

### 5.1 Tabellen (PostgreSQL)

| Tabelle | Wichtige Spalten | Zweck |
|---|---|---|
| `users` | `id`, `email` (unique, lower), `name`, `role` (`user`/`admin`), `password_hash`, `must_change_password`, `signature` (`bytea`), `active`, `created_at`, `updated_at` | Konten |
| `sessions` | `id` (SHA-256 des Tokens), `user_id`, `csrf` (Synchronizer-Token), `created_at`, `last_seen_at` | serverseitige Sessions (12 h inaktiv, max. 30 Tage) |
| `settings` | eine Zeile: `data` (`jsonb`: Firmenname, USt-IdNr., Zulassungsnr., E-Mail, Startadresse, Standardbeschreibung), `logo` (`bytea`) | Instanz-Einstellungen |
| `audit_log` | `id`, `at`, `actor_id`, `action`, `details` (`jsonb`) | Protokoll von Logins und Admin-Aktionen |
| `projects` | `id`, `name`, `created_by`, `status` (`active`/`archived`/`deleted`), `deleted_at`, `updated_at` | Projekte |
| `plans` | `id`, `project_id`, `name`, `background` (`map`/`blank`; `image` folgt mit P1), `content` (`jsonb`), `version` (int), `responsible_user_id`, `status`, `deleted_at`, `locked_by`, `lock_token`, `lock_expires_at`, `created_by`, `updated_at` | Pläne |
| `plan_files` | `id`, `plan_id`, `kind` (`background`), `path`, `mime`, `size` | PDF/Bild-Hintergründe |
| `exports` | `id`, `plan_id`, `created_by`, `created_at`, `params` (`jsonb`), `snapshot` (`jsonb`), `pdf_path` | Frühere Exporte (P1, Tabelle schon im MVP) |
| `share_links` (P1) | `token_hash`, `plan_id`/`project_id`, `created_by`, `expires_at` | Lese-Links |
| `saved_texts` (P1), `templates` (P1), `favorites` (P1), `custom_signs` (P1) | | spätere Funktionen |

Gelöschte Projekte/Pläne landen im **Papierkorb** (`status = deleted`); endgültiges Löschen nur durch Admin oder nach Frist.

### 5.2 Plan-Inhalt (`plans.content`, per zod-Schema versioniert)

```jsonc
{
  "schemaVersion": 1,
  "meta": {
    "client": "Bauherr …",                 // Bauherr
    "address": "Musterstr. 1, Laatzen",
    "period": { "from": "2027-03-01", "to": "2027-03-14" },
    "description": "…",
    "revisions": [{ "index": "a", "date": "2027-02-20", "text": "Zufahrt ergänzt", "author": "…" }],
    "drawingDate": "2027-02-18", "version": "1"
  },
  "view": { "center": [lon, lat], "zoom": 18.2, "rotation": 0, "basemap": "basemap|dop|osm" },
  "settings": { "signScale": 1.0, "fixedTextSize": false },
  "blankSize": { "widthM": 100, "lengthM": 60 },  // nur bei background = blank
  "exportAreas": [{ "id": "…", "center": [lon, lat], "rotation": 0, "scale": 500, "paper": "A3", "landscape": true }],
  "features": { "type": "FeatureCollection", "features": [ /* siehe 5.3 */ ] }
}
```

### 5.3 Feature-Arten (`properties.kind`)

| `kind` | Geometrie | wichtige `properties` |
|---|---|---|
| `sign` | Point | `signId`, `sizeM`, `rotation` (Grad), `mirrored`, `crossedOut`, `subSigns: [signId…]`, `label`, `labelVisible`, `labelPosition`, `templateValues` (bei leeren Vorlagen), `locked` |
| `signLine` | LineString | `signId`, `sizeM`, `gapM`, `color`, `showLine`, `signRotation` |
| `line` | LineString | `style` (`line`/`barrier`/`guardrail`/`roadMarking`/`arrow`/`ruler`), `color`, `widthM`, `dashed`, `showLength` |
| `area` | Polygon | `style` (`area`/`workArea`/`rectangle`), `color`, `fill` (`none`/`solid`/`hatch`), `hatchSpacing`, `strokeColor`, `widthM`, `showSideLengths`, `showArea` |
| `circle` (P1) | Point + `radiusM` | wie `area` |
| `text` | Point | `text`, `bold`, `italic`, `underline`, `color`, `background`, `border`, `sizeM` bzw. feste Größe |

Koordinaten in **WGS84** (GeoJSON-Standard), Darstellung in EPSG:3857, Schriftfeld-Koordinaten in **EPSG:25832**.

## 6. Server-API (REST, JSON)

Alle Routen außer Login und Lese-Links erfordern eine Session. Schreibende Routen prüfen das **CSRF-Token** (Header). Eingaben werden mit zod validiert.

| Bereich | Routen |
|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/password` |
| Nutzer (Admin) | `GET/POST /api/users`, `PATCH /api/users/:id` (Rolle, aktiv, Passwort zurücksetzen), `DELETE /api/users/:id` |
| Profil | `PUT /api/me/signature` (Bild-Upload oder gezeichnet als PNG), `DELETE /api/me/signature` |
| Einstellungen | `GET /api/settings`, `PUT /api/settings` (Admin), `PUT /api/settings/logo` (Admin) |
| Projekte | `GET /api/projects?status=&q=`, `POST`, `PATCH /:id` (Name, Status), `DELETE /:id` (→ Papierkorb), `POST /:id/restore` |
| Pläne | `GET /api/plans/:id`, `POST /api/plans`, `PUT /api/plans/:id` (mit `version` → bei Konflikt 409), `PATCH /:id` (Name, Projekt verschieben, Status), `POST /:id/copy`, `DELETE /:id`, `POST /:id/restore` |
| Sperre | `POST /api/plans/:id/lock` `{ token }` (holen/verlängern, Heartbeat 30 s, Ablauf 90 s), `DELETE /api/plans/:id/lock?token=`, `POST /api/plans/:id/lock/takeover` `{ token }` (Admin). **Token je Editor-Fenster**: Neuladen/zweiter Tab übernimmt die eigene Sperre sauber, verspätete Freigaben alter Fenster wirken nicht. Speichern (`PUT`) verlangt `lockToken` + `version`. |
| Hintergrund | `POST /api/plans/:id/background` (PDF/Bild, Typ und Größe geprüft) |
| Exporte | `POST /api/plans/:id/exports` (PDF + Parameter + Snapshot), `GET /api/plans/:id/exports`, `GET /api/exports/:id/pdf` |
| Admin | `GET /api/admin/projects?olderThan=`, `POST /api/admin/cleanup` (archivieren/löschen), `POST /api/admin/trash/empty` |
| Katalog | `GET /api/catalog` (catalog.json), `GET /catalog/signs/:file.svg` (statisch, lange Cache-Zeit) |
| Karten | `GET /tiles/basemap/style.json`, `GET /tiles/basemap/:z/:x/:y.pbf`, `GET /tiles/basemap/sprite*.json|png`, `GET /tiles/basemap/fonts/:font/:range.pbf`, `GET /tiles/dop/:z/:x/:y.jpg`, `GET /tiles/attribution?bbox=`, `GET /fonts/:family/…` (Webfonts) |
| Adresssuche | `GET /api/geocode?q=` (auch Koordinaten-Erkennung lokal, ohne Anfrage nach außen) |
| Vorab-Laden | `POST /api/plans/:id/prefetch` (startet Hintergrundjob, gedrosselt) |
| Betrieb | `GET /healthz` |

## 7. Kachel-Proxy und Cache

- **Kein offener Proxy:** Der Server kennt eine feste Liste von Quellen (basemap.de, 16 DOP-Dienste, OSM, Nominatim). Der Browser übergibt nur `z/x/y` bzw. die Suchanfrage, nie eine URL.
- **basemap.de:** Stil-JSON wird beim Ausliefern umgeschrieben, sodass alle Kachel-, Font- und Sprite-URLs auf `/tiles/basemap/…` zeigen.
- **DOP als eine einzige Kachelschicht:** Für `GET /tiles/dop/z/x/y.jpg` berechnet der Server die Kachelgrenzen, ermittelt das **Bundesland** über den Kachelmittelpunkt (vereinfachte Ländergrenzen als GeoJSON im Repo) und ruft beim zuständigen Landes-WMS ein `GetMap` mit genau dieser BBox in EPSG:3857 ab. Der Browser sieht nur eine XYZ-Schicht.
  - `shortcut:` Kacheln an Landesgrenzen kommen komplett vom Land des Mittelpunkts; an der Grenze kann ein kleiner Streifen fehlen. Upgrade: Kachel aus zwei WMS-Bildern zusammensetzen, falls es stört.
  - Fehlt ein Dienst oder antwortet er nicht → transparente Kachel + Hinweis in der Oberfläche („Luftbild hier nicht verfügbar“).
- **Cache:** Dateien unter `tilecache/<quelle>/<z>/<x>/<y>`; Index (Pfad, Größe, letzter Zugriff) in einer kleinen DB-Tabelle oder in einer Datei; **LRU-Bereinigung**, sobald `TILE_CACHE_MAX_GB` überschritten ist. Antwort an den Browser mit `Cache-Control` und `ETag`.
- **Drosselung:** je Quelle höchstens `TILE_UPSTREAM_CONCURRENCY` gleichzeitige Anfragen, eigener `User-Agent` (`EasyVZP/<version>`), Wiederholung mit Backoff bei 5xx/429.
- **Vorab-Laden:** Ausdehnung aller Features eines Plans + 1 km Puffer, Zoomstufen bis zur Druckauflösung (für DOP ca. z19–z20), begrenzt durch `TILE_PREFETCH_MAX_TILES`; läuft als Hintergrundjob im Prozess (einfache Warteschlange), niedrigere Priorität als interaktive Anfragen.
- **Adresssuche:** Nominatim über den Server, **höchstens 1 Anfrage/s** (Warteschlange), Ergebnisse 30 Tage gecacht, Suche erst bei Enter. Koordinateneingaben (WGS84 oder UTM 32) werden lokal erkannt und gar nicht weitergeschickt.

## 8. Editor (Frontend)

### 8.1 Aufbau

- **Layout:** links Katalog-Seitenleiste (einklappbar, Kompakt-Modus), oben Werkzeugleiste (Pläne, Datei ▾, Eigene Schilder, Undo/Redo, Text, Zeichnen ▾, Planname, Speicherstatus, Adresssuche), rechts kontextabhängiges **Eigenschaften-Panel**, unten Kartenauswahl und Kartendrehung.
- **Karte:** OpenLayers-Map mit Hintergrundschicht (basemap.de / DOP / OSM, bei `blank` keine) und einer **Vektorschicht** mit allen Features (eine `VectorSource`, Stile per Style-Funktion nach `kind`).
- **Zustand:** zustand-Store hält `content`, Auswahl, aktives Werkzeug, Speicherstatus. Die OL-Source ist die einzige Quelle der Geometrien; der Store serialisiert bei Änderungen.

### 8.2 Kernfunktionen

| Funktion | Umsetzung |
|---|---|
| **Schild platzieren** | Drag aus der Seitenleiste (HTML5-DnD) → Koordinate über `map.getEventCoordinate`; Klick auf Kachel + Klick auf Karte als Alternative |
| **Schild darstellen** | SVG als `ol/style/Icon`, Skalierung = `sizeM × signScale / resolution`; Rotation in Bogenmaß (+ Kartendrehung); `crossedOut` als zusätzlicher Stil (rotes Kreuz); Beschriftung als `Text`-Stil |
| **Zusatzzeichen** | Hauptschild-Panel: Liste `subSigns` mit „+ Zusatzzeichen hinzufügen“ (Katalog gefiltert), Pfeile für Reihenfolge, ✕; Darstellung als weitere Icon-Stile mit Versatz unter dem Hauptschild (gleiche Rotation/Skalierung) |
| **Auswahl & Griffe** | Klick wählt Feature (Linien mit breiter Trefferzone, `hitTolerance`); Overlay mit 4 Griffen (Drehen, Verschieben, Skalieren, ⋮-Menü); Linien/Flächen: `Modify` für Eckpunkte, `Translate` zum Verschieben (Flächen nur mit Strg) |
| **Zeichen-Controller** | gemeinsam für alle Zeichenwerkzeuge: `Draw`-Interaktion je Geometrie, Hinweisbox, **Shift = 15°-Raster**, **Winkel sperren**, **Einrasten** (`Snap` auf alle Features), **Winkel/Länge-Eingabe** für das nächste Segment, Enter/Leertaste/Doppelklick = fertig, Esc = abbrechen, Backspace = letzten Punkt entfernen, „Mehrere zeichnen“, Tastenkürzel Shift+A … |
| **Linien-Stile** | Stil-Tabelle `style → OL-Stil`: Absperrung (rot/weiß, Breite in m), Schutzplanke, Fahrbahnmarkierung, Pfeil (Pfeilspitze am Ende), Maßband (Endstriche + Länge) |
| **Flächen** | Füllung keine/einfarbig/**Schraffur** (Canvas-Pattern), Seitenlängen und m² als Labels (turf) |
| **Text** | Panel mit B/I/U, Farbe, Hintergrund, Rand; „Text platzieren“ / „in Kartenmitte“ |
| **Schilder entlang einer Linie** | `signLine`-Feature; Stil-Funktion ruft `placeAlongLine()` aus `packages/shared` und erzeugt je Position einen Icon-Stil; Panel: Schild wechseln, Farbe, Größe, Abstand, Linie anzeigen, Drehung, Fortsetzen |
| **Kartendrehung** | `view.setRotation`, Buttons ±15°, Nordpfeil, Grad-Eingabe; wird in `content.view` gespeichert |
| **Undo/Redo** | Stapel aus `content.features`-Snapshots (JSON) nach jeder abgeschlossenen Aktion, max. 100 Schritte; `Strg+Z`/`Strg+Y` |
| **Autosave** | nach jeder abgeschlossenen Aktion, entprellt 500 ms: `PUT /api/plans/:id` mit `version`; Statusanzeige; bei 409 (Konflikt) Hinweis und Neuladen; bei Netzfehler Wiederholung + Warnung, **ungespeicherte Änderungen bleiben im Speicher und in `localStorage`** |
| **Sperre** | beim Öffnen `POST …/lock`, Heartbeat alle 30 s, Ablauf nach 90 s; ohne Sperre → Nur-Lesen-Modus mit Hinweis „wird von X bearbeitet“; Admin: „Bearbeitung übernehmen“ |
| **Adresssuche** | Eingabefeld, Suche bei Enter, Trefferliste, Koordinaten direkt |

### 8.3 Kernalgorithmus `placeAlongLine`

Eingabe: Linie in Metern (projizierte Koordinaten), `sizeM`, `gapM`. Ablauf: Linie vom Anfang ablaufen; jedes Zeichen belegt `sizeM`, danach `gapM` Lücke; Zeichenmitte bei `sizeM/2` des jeweiligen Abschnitts; Rotation = Richtung des Segments an dieser Stelle (an Ecken: Segment der Mitte). Passt kein ganzes Zeichen mehr, endet die Reihe. **Tests:** gerade Linie, Ecke 90°, Linie kürzer als ein Zeichen, `gapM = 0`, sehr kleine Segmente.

## 9. Schilderkatalog

- **Quelle:** Wikimedia Commons (Kategorie der Verkehrszeichen Deutschlands). Ein Skript in `catalog/scripts/` lädt die gewünschten Dateien über die Commons-API, liest **Lizenz und Urheber** aus den Metadaten und schreibt sie in `catalog.json` und `LICENSES.md`. Die SVGs werden **im Repo versioniert** (keine Laufzeit-Abhängigkeit von Wikimedia).
- **Normalisierung:** einheitliche `viewBox`, Ursprung in der Mitte, Breite in mm laut VzKat (Regelgröße) → daraus Seitenverhältnis; Zusatzzeichen in passender Breite zum Hauptschild.
- **`catalog.json` je Eintrag:** `id` (z. B. `250`, `1028-30`), `name`, `category`, `file`, `aspect`, `defaultSizeM`, `variants` (IDs), `isSupplementary` (Zusatzzeichen), `template` (bei leeren Vorlagen: Textfelder mit Position/Schrift), `license`, `author`, `sourceUrl`.
- **Start-Umfang (ca. 100 Zeichen):** Verkehrseinrichtungen (600er: Absperrschranken, Leitbaken 605 links/rechts, Leitkegel 610, Warnleuchten), häufige Gefahrzeichen (123 Arbeitsstelle, 101, 120/121 Verengung, 131 Lichtzeichenanlage …), Vorschriftzeichen (205, 206, 208, 250, 251, 253, 254, 259, 260, 262–266, 267, 274-xx als Vorlage, 276, 283, 286, 299), Gebots-/Richtzeichen (209, 211, 214, 222, 239–241, 306, 308, 314, 325/326, 357), Umleitung (454–459), Überleitungstafeln (501–546 Auswahl), Zusatzzeichen 10xx (1000er Richtungspfeile, 1020/1026/1028-xx, 1040/1042 Zeiten, 1053/1060).
- Eigene Symbole ohne amtliche Vorlage (Frage 34) und Regelplan-Pakete (Frage 33) folgen nach Antwort.
- **Hinweis Entwicklungsumgebung:** Für den Import muss `commons.wikimedia.org`/`upload.wikimedia.org` erreichbar sein (Netzwerkfreigabe der Sitzung).

## 10. Export

### 10.1 Ablauf (UI)

1. **Bereich wählen:** Papier (A4–A0), Hoch/Quer, Maßstab `1 : ___` → Rechteck der passenden Bodengröße erscheint auf der Karte (verschiebbar, drehbar); mehrere Bereiche = mehrere Seiten; Bereiche werden im Plan gespeichert.
2. **Einstellungen + Vorschau:** Schriftfeld-Felder (vorbelegt aus Plan, Firmendaten, Verantwortlichem), Häkchen (Koordinaten, Nordpfeil, Maßstab, Logo, Unterschrift), Legende (automatisch, Einträge abwählbar/umbenennbar), Revisionen, „Schilderübersicht als letzte Seite“, Auflösung (Voreinstellung nach Format).
3. **PDF herunterladen** (und serverseitig als „früherer Export“ mit Parametern + Snapshot speichern).

### 10.2 Berechnung

- Bodengröße = Papier (mm) × Maßstab / 1000 → Meter; Bildgröße (px) = Papier (mm) / 25,4 × dpi.
- **Hintergrund in Teilbildern:** Seite wird in Teile ≤ 2048 × 2048 px zerlegt; für jedes Teil rendert eine **unsichtbare OL-Karte** (nur Hintergrundschicht) mit passender Mitte, Auflösung und Rotation; nach `rendercomplete` → JPEG → `pdf.addImage` an der richtigen Stelle. Da alle Kacheln vom eigenen Server kommen, ist der Canvas nicht „tainted“.
- **Vektor-Overlay:** Alle Features werden in Papierkoordinaten (mm) umgerechnet (inkl. Rotation) und direkt mit jsPDF gezeichnet: Linien/Flächen/Schraffur/Pfeile/Maßbänder als Pfade, Texte als Text, **Schilder per svg2pdf.js** an Position/Größe/Rotation. Zuschnitt auf den Kartenrahmen per Clip-Pfad.
- **Schriftfeld unten rechts (Vektor):** Planname, Projekt, Adresse, Bauherr, Zeitraum, Koordinaten **UTM 32** (Mittelpunkt des Bereichs, Ost/Nord), Maßstabsleiste + 1:N, Format, Zeichnungsdatum/Version, Revisionstabelle (letzte n Einträge), Verantwortliche/r + Unterschrift (Bild), Logo, USt-IdNr., Zulassungsnr., E-Mail. **Legende** darüber. **Nordpfeil** oben rechts, gedreht nach Kartendrehung. Attribution der Kartenquelle klein unten links.
- **Schilderübersicht** als letzte Seite: Tabelle Bild | Name/ID | Menge (Schilder inkl. Zusatzzeichen und berechnete Zeichen aus `signLine`; Linienelemente mit Länge in m).
- **Plan-JSON** in die PDF-Metadaten (`keywords` bzw. Dateianhang) einbetten.
- Schriftart: eingebettete freie Schrift (z. B. Noto Sans) für Umlaute und gleiches Aussehen.

## 11. Verwaltung & Einstellungen

- **Einstellungen (Admin):** Firmenname, Logo (+ Größe), USt-IdNr., Zulassungsnummer, Firmen-E-Mail, Standard-Startadresse, Standard-Beschreibung, Standard-Häkchen für Exporte, „Datum automatisch eintragen“.
- **Profil (jeder Nutzer):** Name, Passwort ändern, **Unterschrift** zeichnen (Canvas, Pointer-Events) oder hochladen.
- **Admin-Seite:** Nutzerliste (anlegen, Rolle, deaktivieren, Passwort zurücksetzen → einmaliges Startpasswort), Hinweis „Nur Personen mit MVAS-99-Schulung sollen Pläne bearbeiten“, Projektübersicht aller Projekte mit Filter „zuletzt geändert vor > X Monaten“, Massenaktion archivieren/in Papierkorb, Papierkorb endgültig leeren, aktive Sperren sehen/aufheben.

## 12. Sicherheit (Checkliste)

- [x] Passwörter: **Argon2id** (Salt je Hash automatisch), Parameter m = 64 MiB, t = 3, p = 1; Mindestlänge 12 Zeichen; Rehash bei Parameteränderung.
- [x] Sessions: 32 Byte Zufallstoken, in DB **nur als SHA-256-Hash**; Cookie `httpOnly`, `Secure` (bei HTTPS), `SameSite=Lax`; Ablauf (z. B. 12 h inaktiv, 30 Tage max.); Logout löscht serverseitig; neue Session nach Login (Session-Fixation).
- [x] **CSRF:** Synchronizer-Token je Session (Cookie lesbar, Header `x-csrf-token` muss passen) für alle schreibenden Anfragen; zusätzlich `SameSite=Lax`.
- [x] **Rate-Limit:** Login (z. B. 5/min je IP + je Konto), Geocoding, Uploads.
- [x] **Security-Header** (`@fastify/helmet`): CSP (nur eigene Herkunft), `frame-ancestors 'none'`, `X-Content-Type-Options`.
- [x] **Validierung** aller Eingaben mit zod; Plan-Inhalt gegen Schema + Größenlimit (z. B. 5 MB).
- [x] **Uploads:** Logo/Unterschrift: Typ per Magic Bytes (PNG, JPEG), max. 512 KB, in der DB statt im Dateisystem, Auslieferung mit korrektem Typ und `nosniff`. PDF-Hintergründe und SVG-Uploads (P1) folgen mit eigener Prüfung.
- [x] **Rechte:** jede Route prüft Rolle; Admin-Routen getrennt; Sperre wird serverseitig erzwungen (Speichern ohne gültige Sperre → 423).
- [x] **Kein offener Proxy** (feste Quellenliste), Timeouts, Größenlimits für Upstream-Antworten.
- [x] **Geheimnisse** nur per Env/Docker-Secret; nichts im Image/Repo; `.env` in `.gitignore`.
- [x] Datenbank nur im internen Docker-Netz, nicht nach außen veröffentlicht.
- [x] Logging ohne Passwörter/Tokens; Audit-Log für Admin-Aktionen (Nutzer, Bereinigung, Sperre übernehmen).
- [x] Abhängigkeiten: `npm audit --audit-level=high` in CI, Dependabot (npm, Actions, Docker).
- [x] Notfall-Zugang nur per Kommando im Container (`reset-admin.js`), nicht über HTTP; im Audit-Log.

## 13. Tests & CI

- **Unit (Vitest):** `placeAlongLine`, Papier/Maßstab/Pixel-Berechnung, UTM-Umrechnung, Länder-Zuordnung DOP, Schema-Validierung, Passwort-Hashing, LRU-Cache.
- **API (Vitest + echte PostgreSQL im CI-Service):** Auth-Ablauf, Rechte, Sperren (holen/ablaufen/übernehmen), Speichern mit Versionskonflikt, Papierkorb/Archiv.
- **E2E (Playwright, Chromium/Firefox/WebKit):** Login → Projekt → Plan → Schild + Zusatzzeichen → Absperrung → Schilder entlang einer Linie → Export-PDF wird erzeugt (Seitenzahl, Text im Schriftfeld prüfbar, da Vektor).
- **CI (`ci.yml`):** Lint, Typecheck, Unit, API-Tests, Docker-Build, E2E gegen den gebauten Stack (Karten-Upstreams im CI durch Fixtures ersetzt).
- **Release (`release.yml`):** Tag `v*` → Image bauen, nach GHCR pushen.

## 14. Meilensteine

Jeder Meilenstein endet mit lauffähigem Stand, Tests und kurzer Notiz in `Research.md`, falls sich etwas ändert.

| # | Meilenstein | Inhalt | Abnahme |
|---|---|---|---|
| **M0** ✅ | Gerüst | Monorepo, TypeScript, ESLint/Prettier, Vitest, Fastify-Hello, Vite-App, Dockerfile, compose (app + db), CI, `LICENSE` (AGPL-3.0), README-Grundgerüst, i18n-Grundlage | `docker compose up` zeigt die leere App; CI grün |
| **M1** ✅ (Chromium; Firefox/Safari offen, Research.md §0.5 U1) | **Prototyp Karte + Export** (Go/No-Go) | Kachel-Proxy + Cache für basemap.de, OSM und 2 DOP-Länder (NI, BY), DOP-Länderzuordnung, Karte im Browser, ein hart codiertes Schild + Linie, PDF-Export eines Bereichs in A4 und **A0** mit Teilbildern und Vektor-Schriftfeld | PDF A4 und A0 in Chrome, Firefox, Safari erzeugbar; Maßstab nachgemessen korrekt; Browser lädt nichts von fremden Hosts (Netzwerk-Tab) |
| **M2** ✅ | Konten & Sicherheit | DB-Schema + Migrationen, erster Admin, Login/Logout, Sessions, CSRF, Rate-Limit, Nutzerverwaltung, Profil + Unterschrift, Einstellungen (Firmendaten, Logo) | Sicherheits-Checkliste §12 (Konten-Teil) erfüllt, API-Tests grün |
| **M3** ✅ | Projekte & Pläne | Projektdialog (Suche, Archiv, Papierkorb, Menüs), Plan anlegen (Karte/weiß), umbenennen, kopieren, verschieben, löschen/wiederherstellen; Sperre mit Heartbeat + Nur-Lesen; Autosave mit Versionskonflikt; Admin-Projektübersicht + Bereinigung | Zwei Browser: zweiter sieht Nur-Lesen; Admin übernimmt Sperre; Änderungen überleben Neuladen |
| **M4** ✅ | Katalog v1 | Import-Skript Wikimedia, ca. 100 Zeichen normalisiert, `catalog.json`, `LICENSES.md`, Seitenleiste (Kategorien, Suche nach Name/Nummer, Kompakt-Modus) | Alle Zeichen mit Lizenzangabe; Suche „605“ findet Leitbaken |
| **M5** ✅ | Editor-Kern | Schilder platzieren/auswählen/drehen/skalieren/spiegeln/durchstreichen/beschriften, **Zusatzzeichen-Panel**, Zeichen-Controller (15°, Winkel sperren, Einrasten, Winkel/Länge), Linie, Absperrung, Pfeil, Maßband, Fläche, Rechteck (mit Maß), Arbeitsbereich, Schraffur, Seitenlängen/Fläche, Text, Kartendrehung, Undo/Redo, Adresssuche, Hintergrundwahl inkl. DOP aller verfügbaren Länder | E2E-Szenario „Vollsperrung“ in allen drei Browsern (Chromium ✅, Firefox/Safari offen → Research.md U1) |
| **M6** ✅ | Schilder entlang einer Linie | `placeAlongLine` + Tests, Auswahl-Dialog, Panel (Größe, Abstand, Drehung, Linie anzeigen, Fortsetzen) | Leitbaken alle 10 m um eine Ecke korrekt ausgerichtet |
| **M7** ✅ | Export komplett | Zwei-Stufen-Dialog, mehrere Bereiche, Schriftfeld mit allen Feldern + Revisionen + UTM 32, Legende (auto, abwählbar), Schilderübersicht-Seite, Plan-JSON im PDF, Export-Datensatz speichern | Behördentauglicher Beispielplan A3 1:500; Text im PDF durchsuchbar |
| **M8** ✅ (Tag/GHCR-Veröffentlichung offen → Research.md U34) | Härtung & Release v0.1.0 | Restliche Sicherheits-Checkliste, Vorab-Laden, LRU-Bereinigung, Fehlerseiten, README (Installation, Traefik, Backup mit `pg_dump`), Release-Workflow GHCR | `docker compose pull && up` mit GHCR-Image auf frischem Server funktioniert |
| **M9** ✅ | Arbeitsfluss (aus P1) | Mehrfachauswahl (Strg/Cmd + Rahmen, Shift + Klick; gemeinsam verschieben, duplizieren, löschen, sperren), Favoriten (am Konto) + „Häufig verwendet“ (je Browser), Element sperren, Kreis, Punkt, Schutzplanke, Fahrbahnmarkierung (gelb, 3/6 m) – in Karte, Legende, Übersicht und PDF | Browsertest „Arbeitsfluss“ (Chromium) |
| **M10** ✅ | Frühere Exporte (aus P1) | PDF nach jedem Export im Volume `exports` (Name = Export-ID), Reiter „Frühere“ im Export-Panel: PDF erneut laden, Blätter auf der Karte zeigen, Bereiche übernehmen, löschen (Ersteller/Admin); verwaiste Dateien werden nach dem Leeren des Papierkorbs und beim Start entfernt | Browsertest „Frühere Exporte“ (Chromium), API-Tests |
| **M11** ✅ | Eigene Schilder & Vorlagen (aus P1) | Eigene Tafeln gelb/weiß/blau mit frei wählbarem, mehrzeiligem Text (Katalog „Eigene Tafeln“, Karte, PDF als Vektor mit durchsuchbarem Text, Legende/Übersicht je Text); Vorlagen: Auswahl als Vorlage speichern (firmenweit, Koordinaten als Meter-Versatz), im Katalog „Vorlagen“ per Klick/Ziehen einsetzen, löschen durch Ersteller/Admin – deckt Schilderkombinationen und Textvorlagen ab | Browsertest „Vorlagen“ (Chromium), API-Tests |
| **M12** ✅ | Hintergrund & Teilen (aus P1) | Lageplan als Hintergrund: PNG/JPEG oder PDF (erste Seite, im Browser mit pdf.js gerendert), Einpassen über 2 Passpunkte (Maßstab, Drehung, Lage), Deckkraft, im PDF-Export mitgerastert, beim Plan-Kopieren mitkopiert; Lese-Links ohne Konto (Token nur als SHA-256 gespeichert, 1–365 Tage, widerrufbar, Nur-Ansicht + neuestes Export-PDF); Schilderübersicht als Excel-CSV | Browsertest „Lageplan & Teilen“ (Chromium), API-Tests |
| **M13** ✅ | Browsertests & Release-Vorbereitung | Playwright-Tests im Repo (`e2e/`), CI-Job für Chromium, Firefox, WebKit gegen den gebauten Server mit frischer Datenbank; CI bei jedem Push; Release v0.1.0 nach Freigabe | CI grün in allen drei Browsern |
| **M14** ✅ | Pläne verbessern | Plan aus früherem Export als neuen Plan öffnen; gemeinsame Größe/Farbe bei Mehrfachauswahl; Rechteck/Kreis formstabil (Maße im Panel statt Eckpunkte); Vorlagen umbenennen; Zusatzzeichen mit eigenem Text; Panels liegen über der Karte (kein Springen beim Auswählen) | Browsertest „Verbesserungen“ in Chromium/Firefox/WebKit |
| **M15** ✅ | Ebenen (aus P1) | Ebenen je Plan (`content.layers`, Element-Eigenschaft `layer`): anlegen, umbenennen, Reihenfolge = Zeichenreihenfolge, ein-/ausblenden, sperren, löschen (Elemente wandern in die erste Ebene); aktive Ebene für neue Elemente; Ebene im Element-/Mehrfach-Panel ändern; ausgeblendete/gesperrte Ebenen nicht auswählbar; je Exportblatt wählbare Ebenen; Lese-Link zeigt nur sichtbare Ebenen | Browsertest „Ebenen“ in Chromium/Firefox/WebKit |
| **M16** ✅ | Bedienung verfeinern | Auswahl gemeinsam drehen (±15°); rechte Seitenleiste einklappbar; Vorlagen mit Vorschaubild; Ebenen-Änderungen im Rückgängig-Stapel; Legende je Exportblatt; nachlaufender Einzelklick nach dem Zeichnen ignoriert | Browsertest „Feinschliff“ in Chromium/Firefox/WebKit |
| **M17** ✅ | Tablet-Bedienung | Zeichnen ohne Tastatur (Fertig, Letzten Punkt entfernen, Abbrechen, 15°-Raster als Schalter), Hinweis mit „Fertig“ beim Schildsetzen, Mehrfachauswahl per Antippen, Katalog einklappbar (unter 1100 px automatisch eingeklappt), größere Bedienelemente bei Touch; Länge/Richtung nur noch bei Werkzeugen mit mehreren Punkten | Browsertest „Tablet“ (1024×768, Touch) in Chromium/Firefox/WebKit |
| **M18** ✅ | Englisch & Editor aufteilen | Oberfläche auf Englisch (`en.json`), Sprachwahl in Profil und Anmeldung (sonst Browsersprache), PDF-Schriftfeld/Legende/Schilderübersicht/CSV und Zahlen-/Datumsformat folgen der Sprache; Schildnamen bleiben amtlich deutsch. Ebenen (`usePlanLayers`) und Zeichen-Controller (`useDrawTool`) aus dem Editor herausgelöst | Unit-Test englische CSV, Browsertest „Sprache“; alle bisherigen Browsertests unverändert grün |
| **M19** ✅ | DXF-Export | Plan als DXF (R12, ASCII) für CAD-Programme im Export-Panel: Koordinaten in UTM 32 / ETRS89 (Meter), je Planebene ein DXF-Layer (ausgeblendete Ebenen ausgeschaltet), Linien/Flächen als Polylinien mit Strichbreite, Schilder als Kreis in Schildgröße mit Zeichennummer und Zusatzzeichen, Texte als TEXT; Farben auf AutoCAD-Grundfarben abgebildet, Umlaute als `\U+XXXX` | Unit-Test (Aufbau, UTM-Koordinaten, Layer, Farben), Browsertest lädt die DXF herunter; Datei von ezdxf ohne Fehler gelesen |
| **M20** ✅ | Firmen-Vorgaben | Firmen-Startort (Adresssuche in den Firmendaten) für neue Kartenpläne, firmenweite Standard-Schildergröße für neu gesetzte Schilder, Standard-Beschreibung erscheint im Schriftfeld, wenn der Plan keine eigene hat; Vorlagen in Ordnern (beim Speichern wählbar, im Katalog verschieben, gruppierte Anzeige) | Servertests (Firmendaten prüfen Größe/Koordinaten, Ordner setzen/leeren), Browsertest „Firmen-Vorgaben“ |
| **M21** ✅ | Luftbilder der Länder absichern | Alle 16 Landesdienste live geprüft (BW derzeit gestört, U58); Admin-Prüfung „Luftbild-Dienste prüfen“ in den Firmendaten (Testbild je Land, Fehlermeldung des Dienstes, Ergebnis 30 s zwischengespeichert); Hinweis im Editor mit „Zur Karte wechseln“, wenn Luftbildkacheln nicht laden; Warnung nach dem PDF-Export bei fehlenden Kacheln | Servertests (Auswertung, nur Admins), Browsertest mit simuliertem Ausfall |
| **M22** ✅ | DXF verbessern | Schilder als Blöcke (`VZ_<Nummer>`: Umriss Dreieck/umgekehrtes Dreieck/Achteck/Raute/Kreis/Rechteck + Nummer; Größe und Drehung am INSERT, Text eigener Tafeln im Schild), Drehwinkel auf UTM-Gitternord umgerechnet (Meridiankonvergenz), gestrichelte Linien als Linientypen in Metern, Schraffur der Arbeitsbereiche als 45°-Linien | Unit-Tests (Blöcke, Formen aus dem Katalog, Linientyp, Schraffur liegt in der Fläche, Konvergenz Berlin/Hannover); Beispieldatei von ezdxf ohne Audit-Fehler gelesen |
| **M23** ✅ | Luftbild an Landesgrenzen | Grenzkacheln (bis 1,5 km an einer Landesgrenze, VG2500) aus den Diensten aller beteiligten Länder als transparente PNGs zusammensetzen (Hauptland oben), als JPEG zwischenspeichern; unvollständige Kacheln bei Störung nicht speichern; Grenzsuche auf festem Raster mit Merker (Vorab-Laden bleibt schnell) | Servertests (Grenzerkennung Ulm/Neu-Ulm, Zusammensetzen mit Reihenfolge, Störung nicht gespeichert); Grenzkacheln BE/BB, HB/NI, BY/BW live erzeugt |
| **M24** ✅ | Schnelleres Luftbild | Metakacheln: Luftbild-Kacheln in Gruppen von 4×4 mit einem WMS-Bild (1024 px) laden, zerschneiden, alle 16 speichern; gleichzeitige Anfragen teilen sich den Abruf; nur wenn die ganze Gruppe in einem Land liegt (sonst Grenzkachel wie bisher); Cache-Dateinamen unverändert | Servertests (ein Abruf, richtiger Ausschnitt, falsche Bildgröße abgelehnt, Grenzkacheln ohne Metakachel); Live-Messung je Land |
| **M25** ✅ | Sicherheits-Audit | Alle Endpunkte, Sitzungen, CSRF, Uploads, Lese-Links, Kachel-Proxy, Container und Abhängigkeiten geprüft; behoben: Kacheln nur mit Sitzung oder Lese-Link, Login-Drosselung je Konto und IP, Lageplan nur mit Bearbeitungssperre, Grenze für die Warteschlange der Adresssuche; Doku zu Port und Proxy sowie zu bewusst getragenen Risiken | Servertests je Befund (Kachel-Zugang mit/ohne Sitzung, Lese-Link, widerrufener Link; fremde IP nach Aussperrung; Lageplan ohne Sperre 423; 25 parallele Suchen → 5× 429) |
| **M26** ✅ | Englische Oberfläche prüfen | Alle Seiten, Panels, Dialoge und das PDF auf Englisch durchgesehen (1440 und 1280 px); übersetzt: Standard-Ebene (auch in bereits deutsch gespeicherten Plänen), eigene Tafeln, Fehlermeldungen beim Export, CSV-Dateiname, Namensvorschläge beim Kopieren und Wiederherstellen; Einzahl in der Schilderübersicht („1 pc.“) | Unit-Test (Standard-Ebene je Sprache, umbenannte Ebene bleibt, Einzahl/Mehrzahl); alle deutschen Browsertests unverändert grün |
| **M27** ✅ | Bedienung verbessern | Kopieren/Einfügen (Strg+C/V) auch zwischen Plänen (Zwischenablage im Browser, Abstände in Metern wie bei Vorlagen); Ausrichten und gleichmäßig Verteilen der Mehrfachauswahl entlang der Bildschirmachsen (auch bei gedrehter Karte); Suche im Plan nach Zeichen, Namen, Zusatzzeichen und Text; Tastenkürzel-Übersicht („?“ bzw. Knopf) | Unit-Tests (Ausrichten/Verteilen mit und ohne Drehung, Suche); Browsertest „Komfort“ (ausrichten, kopieren, einfügen in anderen Plan, suchen, Übersicht) |
| **M28** ✅ | Tablet: Kopieren & Einfügen | Knopf „Kopieren“ bei Einzel- und Mehrfachauswahl, Knopf „Einfügen“ mit Platzierung an der angetippten Stelle (mehrfach, „Fertig“ beendet), Knopf „Rahmen“ für eine Rahmenauswahl per Finger (Karte wird dabei nicht verschoben, danach automatisch aus) | Browsertests: Einfügen an zwei getippten Stellen (Abstände stimmen), Rahmen ohne Taste; Tablet-Test mit echten Touch-Ereignissen (Rahmen per Finger, Kopieren, Einfügen per Antippen, nur Chromium) |
| **M29** ✅ | Katalog per Finger ziehen | Schilder und Vorlagen mit dem Finger aus dem Katalog auf die Karte ziehen: seitlich ziehen nimmt den Eintrag mit (Vorschaubild folgt dem Finger), senkrecht wischen scrollt die Liste, Loslassen über der Karte setzt ihn genau dort; Antippen und Maus-Drag & Drop unverändert | Tablet-Test mit echten Touch-Ereignissen (Vorschaubild, Ablegen an der Fingerposition, kein Setz-Modus danach; nur Chromium) |
| **M30** ✅ | Versionsverlauf je Plan | Beim Speichern höchstens alle 15 min (`PLAN_VERSION_MINUTES`) ein Zwischenstand des bisherigen Inhalts (Migration 011, je Plan die letzten 50, leere Stände nicht); Dialog „Verlauf“ mit Wiederherstellen (nur mit Sperre, aktueller Stand wird vorher gesichert, danach Neuladen) und „Als neuen Plan öffnen“ | Servertests (Ablage, Mindestabstand, höchstens 50, Wiederherstellen nur mit Sperre und reversibel, als neuer Plan); Browsertest (alles gelöscht → Stand zurückgeholt → als neuer Plan geöffnet) |
| **M31** ✅ | Speicherplatz im Blick | Admin-Übersicht auf „Bereinigung“: Datenbank gesamt und je Bereich (Pläne, Versionsverlauf, Lagepläne, Export-Datensätze, Übriges), Export-PDFs, Kachel-Cache mit Grenze; Zwischenstände älter als N Tage löschen (protokolliert); Wiki zu `vacuumdb --full` | Servertest (Übersicht und Ausdünnen nur für Admins, richtige Anzahlen, alte Stände gelöscht); Browsertest „Speicherplatz“ |
| **M32** ✅ | DXF: Zusatzzeichen & Farben | Zusatzzeichen als eigene Blöcke `VZ_<Nummer>` unter dem Schild (so breit wie das Schild, mitgedreht, Text eigener Tafeln darin; unbekannte Zeichen fehlen wie auf der Karte); Farbfüllung als SOLID-Trapeze (R12 kennt kein HATCH); Absperrung rot-weiß (weiße Polylinie + rot gestrichelt 1,5/1,5 m) | Unit-Tests (Lage und Breite der Zusatzzeichen, Trapeze decken eine L-Fläche genau ab, SOLID-Farbe, Absperrung); Beispieldatei von ezdxf ohne Audit-Fehler gelesen und angesehen |
| **M33** ✅ | DXF: Schildgrafik | Schilder-SVGs im Browser in Flächen und Linien zerlegt (Pfade über `getPointAtLength` abgetastet, Transformationen/CSS über `getScreenCTM`/`getComputedStyle`), Flächen als SOLID-Trapeze mit Füllregel nonzero/gerade-ungerade, Linien als Polylinien mit Breite; Blöcke mit eigenen Farben (Weiß als ACI 255); Teile außerhalb des Schilds weggelassen; Grafiken je Sitzung zwischengespeichert, DXF-Knopf mit Ladeanzeige | Unit-Tests (Füllregeln mit Loch, Grafik im Block); Browsertest prüft Flächen im Block; alle 141 Katalog-SVGs in Chromium umgerechnet (keines leer, im Schnitt ~0,4 s); Beispieldatei von ezdxf ohne Audit-Fehler gelesen und angesehen |
| **M34** ✅ | Unterschriften schützen | Direktabruf `/api/users/:id/signature` entfernt; Unterschrift nur noch über `/api/plans/:id/signature` (verantwortliche Person): selbst immer, andere nur mit Freigabe im Profil („Andere dürfen meine Unterschrift verwenden“, Standard aus) und solange aktiv, fremde Verwendung protokolliert (`signature_used`); eigene über `GET /api/me/signature`; Hinweis im Export-Panel, wenn keine Unterschrift verfügbar; dabei behoben: Profil zeigte nach dem Neuladen eine gespeicherte Unterschrift nicht an | Servertest (eigene/fremde, Freigabe, Protokoll, deaktiviert, Direktabruf weg); Browsertest Freigabe-Schalter |
| **M35** ✅ | Protokoll in der Oberfläche | Admin-Seite „Protokoll“: Einträge aus `audit_log` neueste zuerst (je 100, „Ältere laden“), Filter Aktion/Person/Zeitraum (Tagesgrenzen in Ortszeit des Browsers), Aktionen übersetzt (de/en), Nutzer-IDs in Details als Name; `GET /api/admin/audit` | Servertest (nur Admins, Filter, Blättern, ungültige Eingaben); Browsertest „Protokoll“ |
| **M36** ✅ | Protokoll als CSV | Knopf „Als CSV herunterladen“ auf der Protokoll-Seite: alle Einträge zum aktuellen Filter (seitenweise geholt), Spalten Zeit/Person/Aktion/Schlüssel/Details, Excel-Format wie die Schilderübersicht (gemeinsame `csv()`-Hilfe: Trenner je Sprache, BOM, Formeln entschärft; Anführungszeichen nur noch bei Trenner, Anführungszeichen oder Zeilenumbruch) | Unit-Test `csv()`; Browsertest lädt die gefilterte CSV und prüft Kopfzeile, Zeilenzahl und Inhalt |
| **M37** ✅ | Protokoll aufbewahren | `AUDIT_RETENTION_DAYS` (Standard 365, 0 = nie): Server löscht ältere Protokolleinträge beim Start und täglich und protokolliert das („Protokoll bereinigt“, `audit_pruned`); Frist auf der Protokoll-Seite angezeigt; Doku Konfiguration/Administration/Datenschutz | Servertest (alte Einträge beim Start gelöscht, neue bleiben, Löschung protokolliert); Browsertest zeigt die Frist |
| **M38** ✅ | DXF: Lageplan mitgeben | Hat der Plan einen Lageplan, lädt „DXF + Lageplan (ZIP, UTM 32)“ ein ZIP (fflate, bereits über jsPDF installiert) mit DXF, Lageplan-Bild wie hochgeladen, Weltdatei `.pgw`/`.jgw` (affine Abbildung Bildpixel → UTM 32 aus drei Bildecken) und `.prj` (EPSG:25832); ohne Lageplan wie bisher nur die DXF | Unit-Test Weltdatei (gedreht, Abweichung unter einem drittel Pixel); Browsertest lädt das ZIP und prüft Dateien und Weltdatei |
| **M39** ✅ | Protokoll: kurze Frist für IPs | `AUDIT_IP_DAYS` (Standard 30, 0 = nie): IP-Adressen der Anmeldungen werden beim Start und täglich aus älteren Protokolleinträgen entfernt, die Einträge bleiben bis `AUDIT_RETENTION_DAYS`; Frist auf der Protokoll-Seite | Servertest (alte IP entfernt, neue bleibt, andere Einträge unverändert); Browsertest zeigt die Frist |
| **M40** ✅ | Fehlgeschlagene Logins protokollieren | `login_failed` (eingegebene E-Mail, IP, Grund `unknown_account`/`wrong_password`/`inactive`, ohne Person, nie das Passwort) und `login_throttled` (höchstens einmal je E-Mail/IP und Minute, damit Angriffe das Protokoll nicht fluten); IPs fallen unter `AUDIT_IP_DAYS`; Aktionen in der Protokoll-Seite übersetzt. Dabei: WebKit meldet Leerzeichen im Downloadnamen als „_“ (Browsertest Lageplan-ZIP angepasst) | Servertest (5 Fehlversuche + 1 Drosselungseintrag bei 2 gedrosselten Versuchen, Grund, kein Passwort, unbekanntes Konto) |
| **M41** ✅ | Befunde aus dem Audit | „Als neuen Plan öffnen“ im Versionsverlauf übernimmt jetzt das Lageplan-Bild (gemeinsame `copyPlanImage` für Kopieren, Export wiederherstellen, Version kopieren); Passwort ändern gedrosselt (5 Fehlversuche je Person in 15 min, eigener Zähler – sperrt den Login nicht mit, protokolliert); Lageplan ändern/entfernen nur mit dem Sperr-Token des Fensters (wie Speichern); Wiederherstellen eines Zwischenstands verlängert die Sperre; Protokoll-Seite verwirft veraltete Antworten und Fehler nach Filterwechsel; Sperrdauer `LOCK_SECONDS` nur noch an einer Stelle | Servertests (Bild bei Version kopieren, Drosselung Passwortwechsel, fremdes Token → 423); Browsertests unverändert grün |
| **M42** ✅ | Audit der Oberfläche, GitHub-Vorlagen | Behoben: Nach verlorener Sperre (z. B. Netzausfall > 90 s) blieben Änderungen ungespeichert, die Anzeige stand aber auf „Gespeichert“ – jetzt bleiben sie vorgemerkt und werden gespeichert, sobald die Sperre zurück ist; verantwortliche Person wird erst nach dem Speichern übernommen (Name und Unterschrift im PDF passen immer zusammen), Ablehnung wird angezeigt; DXF-Export und Lageplan-Entfernen melden Fehler; PDF-Download nutzt die gemeinsame `download()`-Hilfe. Neu: Vorlagen für Pull Requests und Issues (Fehler, Vorschlag, Sicherheitslücke vertraulich), `SECURITY.md`, `CONTRIBUTING.md` | Browsertests: Sperre kurz verloren → Ungespeichertes wird nachgeholt; abgelehnte verantwortliche Person wird nicht übernommen |
| **M43** ✅ | Audit der PDF-/Zeichen-Logik | Geprüft: Zeichenwerkzeuge, PDF-Erzeugung (Maßstab, Drehung, Schilder, Legende, Quellenvermerk), gemeinsame Geometrie, Katalog, Lese-Link-Ansicht – ohne echten Fehler. Verbessert: Favoriten werden nacheinander gespeichert (schnelles Markieren überholte sich), bei Fehler gilt der Stand vom Server; Farbe/Füllung von Flächen ohne Angaben als gemeinsame Regel `areaLook` für Karte, PDF und DXF (PDF wich ab); veralteter Kommentar entfernt | Unit-Test `areaLook` und DXF-Arbeitsbereich ohne Angaben; Browsertest „Favoriten schnell nacheinander“ |
| **M44** ✅ | CI stabiler machen | Auswertung der letzten 30 CI-Läufe: wackelig war nur Firefox (6× Lese-Link, 2× Tablet, 1× Versionsverlauf – jeweils `page.goto` wartet bis zum Zeitlimit), dazu ein abgebrochener Browser-Download. Behoben: Kartenkacheln in allen Browsertests außer `dop.spec` durch leere Antworten ersetzt (`e2e/fixtures.ts`, `stubTiles`); Browser im Actions-Cache je Playwright-Version, Installation mit 5-min-Abbruch und bis zu 3 Versuchen | lokal alle Browsertests grün; Wirkung zeigt sich über die nächsten CI-Läufe |
| **M45** ✅ | Release v0.1.0 vorbereiten | `CHANGELOG.md` (Funktionen, Export, Betrieb/Sicherheit, bekannte Grenzen), Versionen überall 0.1.0, Release-Ablauf im Wiki um den Changelog ergänzt; Pull Request nach `main` (VIONYT/easyvzp#1), gemergt und als `v0.1.0` getaggt | CI auf dem Pull Request |
| **M46** ✅ | Handbuch auf GitHub Pages | `docs/wiki` erscheint als Handbuch unter https://vionyt.github.io/EasyVZP/ (Jekyll mit Theme „Just the Docs“: Navigation, Suche); `docs/build-docs.mjs` (vorher `build-wiki.mjs`) prüft Links und schreibt Titel, Reihenfolge (aus `_Sidebar.md`) und Jekyll-Einstellungen; Workflow „Handbuch“ (`pages.yml`) ersetzt den Wiki-Workflow; Links in README, Vorlagen und Doku angepasst | Unit-Test (Reihenfolge, Titel, Startseite); lokal mit Jekyll gebaut: 664 Links, keiner defekt (auch Sprungmarken mit Umlauten), Basispfad `/easyvzp` geprüft, Navigation und Suche angesehen |
| **M47** ✅ | Abhängigkeiten: Node 26 | Docker-Image, CI, Handbuch- und Katalog-Workflow auf Node 26 (aktuelle LTS; Node 22 nur noch bis 04/2027), `engines` `>=26`, `@types/node` 26 (ersetzt Dependabot #2 und #11); TypeScript 7 in Dependabot ausgenommen, bis `typescript-eslint` es unterstützt (ersetzt #10). Übrige Dependabot-Updates (#3–#9) direkt gemergt | CI auf Node 26 inkl. Docker-Rauchtest |

**Danach (P1, Reihenfolge nach Bedarf):** Regelplan-Pakete.
**P2:** Prinzipzeichnung, GPX, DXF-Import, Volumen/Material, Graustufen-Export, Antrag § 45 StVO, weitere Sprachen.

## 15. Risiken und Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| Landes-DOP-Dienste ändern URLs/fallen aus | Quellenliste in einer Konfigurationsdatei, Healthcheck-Skript, Fallback auf Grundkarte mit Hinweis |
| Lizenzbedingungen eines Landes verbieten Cache/Weitergabe | in M1 je Land prüfen; Cache pro Quelle abschaltbar |
| Export großer Formate zu langsam/Speicher | Teilbilder, Fortschrittsanzeige, Abbruch; notfalls serverseitiges Rendern (headless) als Plan B |
| Nominatim-Limits | Suche nur bei Enter, Cache, `NOMINATIM_URL` für eigene Instanz |
| Uneinheitliche Wikimedia-SVGs | Normalisierungsskript + Sichtprüfung je Kategorie; fehlerhafte Zeichen selbst nachzeichnen |
| Gleichzeitiges Bearbeiten trotz Sperre (Netzabbruch) | Versionsnummer beim Speichern (409), Sperre serverseitig erzwungen |
| Umfang wächst | strikt nach Meilensteinen, P1/P2 erst nach v0.1.0 |

## 16. Offene Punkte mit Einfluss auf den Plan

- **Frage 33** (Regelpläne) und **34** (eigene Symbole): betreffen erst P1 bzw. M4-Erweiterung.
- **Netzwerk der Entwicklungsumgebung:** Für M1/M4 müssen basemap.de, die DOP-Dienste, Nominatim und Wikimedia aus der Sitzung erreichbar sein (Freigabe nötig).
- Restliche Screenshots (Research.md §0.2) fließen in M5/P1 ein; ohne sie gilt die dort genannte Ersatzlösung.
