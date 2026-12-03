# EasyVZP

Selbst gehostete Web-App zum Erstellen von Verkehrszeichenplänen auf der Karte.

> Status: frühe Entwicklung (Meilenstein M0 – Grundgerüst). Siehe `Umsetzungsplan.md`.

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

Voraussetzungen: Node.js 22, eine PostgreSQL-Datenbank (z. B. `docker compose up -d db`).

```bash
npm install
```

```bash
DATABASE_URL=postgres://easyvzp:<passwort>@localhost:5432/easyvzp npm run dev --workspace @easyvzp/server
```

```bash
npm run dev --workspace @easyvzp/web
```

Prüfungen: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Lizenz

[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
