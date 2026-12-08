# EasyVZP

Selbst gehostete Web-App zum Erstellen von Verkehrszeichenplänen auf der Karte.

> Status: Version **0.1.0** (Meilensteine M0–M23, siehe `Umsetzungsplan.md`).
>
> Ausführliche Dokumentation für Betrieb, Benutzung und Entwicklung: **[Wiki](docs/wiki/Home.md)**.

Funktionen: Pläne auf basemap.de-Karte oder Luftbild (alle Länder) bzw. weißem Blatt, Schilderkatalog
mit Zusatzzeichen, Absperrungen, Flächen, Maßband, Texte, Schilder entlang einer Linie, maßstäblicher
PDF-Export (A4–A0) mit Schriftfeld (UTM 32, Revisionen, Unterschrift), Legende und Schilderübersicht.
Lageplan (Bild/PDF) als kalibrierter Hintergrund, Lese-Links für Behörden/Bauherren ohne Konto,
frühere Exporte, Vorlagen und eigene Tafeln. Mehrere Nutzer (Rollen Nutzer/Admin), automatisches Speichern, ein Bearbeiter je Plan.

## Installation (Docker)

Voraussetzungen: Linux-Server mit Docker und Compose-Plugin (Compose ≥ 2.24), ausgehender Internetzugang
(Kartendienste, Adresssuche). Es wird nichts gebaut – das fertige Image kommt aus der GitHub Container
Registry (`ghcr.io/vionyt/easyvzp`).

1. Verzeichnis anlegen und `compose.yaml` sowie `.env.example` aus diesem Repository hineinkopieren:

   ```bash
   mkdir easyvzp && cd easyvzp
   ```

   ```bash
   cp .env.example .env
   ```

2. In `.env` mindestens eintragen:
   - `POSTGRES_PASSWORD` – nur Buchstaben/Ziffern, z. B. aus `openssl rand -hex 24`
   - `ADMIN_EMAIL` und `ADMIN_INITIAL_PASSWORD` (mind. 12 Zeichen) für das erste Admin-Konto
   - optional `EASYVZP_VERSION` (Standard `latest`, empfohlen: feste Version wie `0.1.0`)

3. Starten:

   ```bash
   docker compose pull
   ```

   ```bash
   docker compose up -d
   ```

Die App ist danach unter `http://<server>:3000` erreichbar (Port über `PORT`). Beim ersten Login muss das
Startpasswort geändert werden; danach legt der Admin unter „Nutzer“ weitere Konten an und trägt unter
„Firmendaten“ Firmenname, Logo, USt-IdNr. und Zulassungsnummer ein. Jede Person, die Pläne
verantwortet, hinterlegt im Profil ihre Unterschrift.

### Einstellungen (`.env`)

| Variable | Bedeutung | Standard |
|---|---|---|
| `POSTGRES_PASSWORD` | Passwort der Datenbank (Pflicht) | – |
| `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD` | erstes Admin-Konto, nur beim allerersten Start | – |
| `EASYVZP_VERSION` | Image-Version | `latest` |
| `PORT` | Port der App auf dem Server | `3000` |
| `TRUST_PROXY` | `true` hinter einem Reverse-Proxy | `false` |
| `TILE_CACHE_MAX_GB` | Obergrenze Kachel-Cache, älteste Kacheln werden gelöscht (`0` = unbegrenzt) | `20` |
| `TILE_PREFETCH_MAX_TILES` | Obergrenze Vorab-Laden je Plan (Plan-Ausdehnung + 1 km) | `20000` |
| `EXPORT_MAX_MB` | größte speicherbare Export-PDF („Frühere Exporte“) | `200` |
| `TILE_UPSTREAM_CONCURRENCY` | gleichzeitige Anfragen je Kartendienst | `4` |
| `NOMINATIM_URL`, `NOMINATIM_EMAIL` | Adresssuche (eigene Instanz möglich; Kontakt-E-Mail empfohlen) | öffentliche Instanz |
| `LOG_LEVEL` | Protokoll-Detailgrad | `info` |

Daten liegen in drei Docker-Volumes: `db-data` (Datenbank: Konten, Projekte, Pläne, Export-Datensätze),
`exports` (PDF-Dateien früherer Exporte) und `tilecache` (zwischengespeicherte Karten, jederzeit löschbar). Der Browser spricht nur mit diesem
Server; Karten, Luftbilder und Adresssuche holt der Server bei Bedarf.

### Hinter einem Reverse-Proxy (z. B. Traefik)

HTTPS wird vom Proxy terminiert; Sitzungs-Cookies sind dann automatisch `Secure`. Für Traefik liegt
ein fertiges Beispiel bei:

```bash
cp compose.traefik.example.yml compose.traefik.yml
```

Domain, Traefik-Netz und Zertifikats-Resolver darin anpassen, in `.env` `TRUST_PROXY=true` setzen und
starten mit:

```bash
docker compose -f compose.yaml -f compose.traefik.yml up -d
```

Andere Proxys (Nginx, Caddy): auf `http://<app>:3000` weiterleiten und `X-Forwarded-For`/`-Proto` setzen.
Ohne Proxy nur im internen Netz betreiben.

### Update

```bash
docker compose pull
```

```bash
docker compose up -d
```

Datenbank-Migrationen laufen beim Start automatisch. Vorher eine Sicherung anlegen (siehe unten). Bei
fester Version `EASYVZP_VERSION` in `.env` erhöhen.

### Sicherung und Wiederherstellung

Wichtig sind die Datenbank und die Export-PDFs (der Kachel-Cache füllt sich von selbst neu).
Sicherung im laufenden Betrieb:

```bash
docker compose exec -T db pg_dump -U easyvzp -Fc easyvzp > easyvzp-$(date +%F).dump
```

Export-PDFs (Volume `exports`, Name mit Projektpräfix, z. B. `easyvzp_exports`) als Archiv sichern:

```bash
docker run --rm -v easyvzp_exports:/data:ro -v "$PWD":/backup alpine tar czf /backup/exports-$(date +%F).tgz -C /data .
```

Wiederherstellen der Datenbank (überschreibt den aktuellen Stand):

```bash
docker compose stop app
```

```bash
docker compose exec -T db pg_restore -U easyvzp -d easyvzp --clean --if-exists < easyvzp-2027-01-31.dump
```

```bash
docker compose start app
```

Die Sicherungsdateien enthalten Konten (Passwort-Hashes), Unterschriften und Pläne – sicher aufbewahren.

### Passwort vergessen / kein Admin-Zugang mehr

Admins setzen Passwörter unter „Nutzer“ zurück (einmaliges Startpasswort). Kommt kein Admin mehr hinein,
macht dieses Kommando ein bestehendes Konto zum aktiven Admin und gibt ein neues Startpasswort aus
(alle Sitzungen dieses Kontos werden beendet, die Aktion steht im Protokoll):

```bash
docker compose exec app node apps/server/dist/reset-admin.js admin@firma.de
```

## Entwicklung

Voraussetzungen: Node.js 22 und eine PostgreSQL-Datenbank. Die Datenbank des Compose-Stacks ist
absichtlich nicht von außen erreichbar; für die Entwicklung eine eigene starten:

```bash
docker run -d --name easyvzp-dev-db -e POSTGRES_USER=easyvzp -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=easyvzp -p 127.0.0.1:5432:5432 postgres:17-alpine
```

```bash
npm install
```

```bash
DATABASE_URL=postgres://easyvzp:dev@localhost:5432/easyvzp ADMIN_EMAIL=admin@example.org ADMIN_INITIAL_PASSWORD=start-passwort-123 npm run dev --workspace @easyvzp/server
```

```bash
npm run dev --workspace @easyvzp/web
```

Image lokal bauen: `docker build -t ghcr.io/vionyt/easyvzp:dev .` (in `.env` dann `EASYVZP_VERSION=dev`).
Releases: Tag `vX.Y.Z` (passend zu `package.json`) → Workflow „Release“ pusht das Image nach GHCR.

Browsertests (Playwright; Chromium, Firefox, WebKit) laufen gegen den gebauten Server auf einer
eigenen, bei jedem Lauf geleerten Datenbank:

```bash
docker exec easyvzp-dev-db psql -U easyvzp -c "create database easyvzp_e2e"
```

```bash
npm run build && E2E_DATABASE_URL=postgres://easyvzp:dev@127.0.0.1:5432/easyvzp_e2e npm run e2e -- --project=chromium
```

Prüfungen: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Die API-Tests brauchen eine
Test-Datenbank (`TEST_DATABASE_URL`, Standard `postgres://easyvzp:dev@127.0.0.1:5432/easyvzp_test`):

```bash
docker exec easyvzp-dev-db psql -U easyvzp -c "create database easyvzp_test"
```

## Datenquellen

Die App lädt Karten ausschließlich über den eigenen Server (Proxy mit Cache):

- Grundkarte: © basemap.de / BKG, CC BY 4.0
- Luftbilder (DOP): die Vermessungsverwaltungen aller 16 Länder (Lizenz je Land, z. B. CC BY 4.0 oder dl-de/zero-2.0;
  im PDF steht automatisch der Vermerk der beteiligten Länder; Liste in `apps/server/src/tiles/sources.ts`)
- Adresssuche: © OpenStreetMap-Mitwirkende (ODbL) über Nominatim
- Ländergrenzen zur Auswahl des Luftbild-Dienstes: © BKG (2026) dl-de/by-2-0 (VG2500)
- Schriften der Grundkarte: Roboto und Noto Sans (SIL Open Font License 1.1, über Fontsource)
- Verkehrszeichen: Wikimedia Commons, gemeinfrei (amtliche Werke); Einzelnachweise in `catalog/LICENSES.md`.
  Auswahl erweitern: Nummern in `catalog/selection.json` ergänzen – der Workflow „Katalog-Import“ lädt sie.

## Lizenz

[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
