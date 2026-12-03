# EasyVZP

Selbst gehostete Web-App zum Erstellen von Verkehrszeichenplänen auf der Karte.

> Status: frühe Entwicklung (Meilenstein M1 – Prototyp Karte und PDF-Export). Siehe `Umsetzungsplan.md`.

## Installation (Docker)

Voraussetzungen: Docker mit Compose-Plugin.

```bash
cp .env.example .env
```

In `.env` ein Datenbank-Passwort eintragen (nur Buchstaben/Ziffern), z. B. erzeugt mit:

```bash
openssl rand -hex 24
```

Starten:

```bash
docker compose up -d
```

Die App ist danach unter `http://<server>:3000` erreichbar (Port über `PORT` in `.env`).
Alle Daten liegen im Docker-Volume `db-data`.

### Hinter einem Reverse-Proxy (z. B. Traefik)

`TRUST_PROXY=true` in `.env` setzen und den Proxy auf den Port der App zeigen lassen. HTTPS wird
vom Proxy terminiert. Ein fertiges Traefik-Beispiel folgt.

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
DATABASE_URL=postgres://easyvzp:dev@localhost:5432/easyvzp npm run dev --workspace @easyvzp/server
```

```bash
npm run dev --workspace @easyvzp/web
```

Prüfungen: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Datenquellen

Die App lädt Karten ausschließlich über den eigenen Server (Proxy mit Cache):

- Grundkarte: © basemap.de / BKG, CC BY 4.0
- Luftbilder (DOP20): Landesvermessungen, z. B. © LGLN (Niedersachsen) CC BY 4.0, © Bayerische Vermessungsverwaltung CC BY 4.0
- Ländergrenzen zur Auswahl des Luftbild-Dienstes: © BKG (2026) dl-de/by-2-0 (VG2500)
- Schriften der Grundkarte: Roboto und Noto Sans (SIL Open Font License 1.1, über Fontsource)

## Lizenz

[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
