# Konfiguration

Alle Einstellungen stehen in der Datei `.env` neben `compose.yaml`. Nach einer Änderung neu starten:

```bash
docker compose up -d
```

Ungültige Werte verhindern den Start; die Fehlermeldung nennt die Variable (`docker compose logs app`).

## Variablen in `.env`

| Variable | Bedeutung | Standard |
|---|---|---|
| `POSTGRES_PASSWORD` | Passwort der Datenbank. Nur Buchstaben/Ziffern. **Pflicht.** | – |
| `ADMIN_EMAIL` | E-Mail des ersten Admins; nur beim allerersten Start (keine Konten vorhanden) | – |
| `ADMIN_INITIAL_PASSWORD` | dessen Startpasswort (12–200 Zeichen); muss beim ersten Login geändert werden | – |
| `EASYVZP_VERSION` | Image-Version, z. B. `0.1.0` | `latest` |
| `PORT` | Port auf dem Server; `127.0.0.1:3000` macht ihn nur lokal erreichbar (Reverse-Proxy auf demselben Server) | `3000` |
| `TRUST_PROXY` | `true`, wenn ein Reverse-Proxy davor sitzt (Client-IP, HTTPS-Erkennung) | `false` |
| `LOG_LEVEL` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` | `info` |
| `TILE_UPSTREAM_CONCURRENCY` | gleichzeitige Anfragen je Kartendienst (1–16) | `4` |
| `TILE_CACHE_MAX_GB` | Obergrenze des Kachel-Caches; älteste Kacheln werden gelöscht. `0` = unbegrenzt | `20` |
| `TILE_PREFETCH_MAX_TILES` | Obergrenze Vorab-Laden je Plan (0–500 000) | `20000` |
| `AUDIT_RETENTION_DAYS` | Protokoll: Einträge nach so vielen Tagen löschen (0–3650; 0 = nie). Geprüft beim Start und täglich; Anmeldungen enthalten IP-Adressen | `365` |
| `AUDIT_IP_DAYS` | Protokoll: IP-Adressen der Anmeldungen nach so vielen Tagen entfernen; die Einträge selbst bleiben bis `AUDIT_RETENTION_DAYS` (0–3650; 0 = nie) | `30` |
| `PLAN_VERSION_MINUTES` | Versionsverlauf: Mindestabstand der Zwischenstände je Plan in Minuten (0–1440; 0 = bei jedem Speichern) | `15` |
| `EXPORT_MAX_MB` | größte speicherbare Export-PDF für „Frühere Exporte“ (1–2000) | `200` |
| `NOMINATIM_URL` | Adresssuche; eigene Nominatim-Instanz möglich | öffentliche OSM-Instanz |
| `NOMINATIM_EMAIL` | Kontakt-E-Mail für Nominatim (laut deren Nutzungsregeln empfohlen) | leer |

## Variablen, die das Image setzt

Diese stehen nicht in `.env`, können aber bei eigenen Setups (ohne Docker) gebraucht werden:

| Variable | Bedeutung | im Image |
|---|---|---|
| `DATABASE_URL` | PostgreSQL-Verbindung | aus `POSTGRES_PASSWORD` gebaut |
| `TILE_CACHE_DIR` | Ordner des Kachel-Caches | `/data/tilecache` |
| `EXPORT_DIR` | Ordner der Export-PDFs | `/data/exports` |
| `WEB_ROOT` | Ordner der gebauten Weboberfläche | im Image vorgegeben |
| `CATALOG_DIR` | Ordner des Schilderkatalogs | im Image vorgegeben |

## Einstellungen in der Oberfläche

Firmenweite Vorgaben stellt ein Admin unter **Firmendaten** ein, nicht in `.env`:
Firmenname, USt-IdNr., Zulassungsnummer, Firmen-E-Mail, Logo, Firmen-Startort für neue Kartenpläne,
Standard-Schildergröße und Standard-Beschreibung. Siehe [Administration](Administration.md#firmendaten).

## Hinweise zu einzelnen Werten

- **`TILE_CACHE_MAX_GB`:** Die Bereinigung läuft stündlich und sobald neue Kacheln die Grenze überschreiten; sie
  löscht die am längsten nicht benutzten Kacheln, bis der Cache unter 90 % der Grenze liegt. Mit `0` wächst der
  Cache unbegrenzt.
- **`TILE_PREFETCH_MAX_TILES`:** Beim Öffnen eines Kartenplans lädt der Server die Kacheln rund um den Plan
  (Ausdehnung + 1 km) im Hintergrund vor, von kleinen zu großen Zoomstufen, und hört bei der Obergrenze auf.
  `0` schaltet das Vorab-Laden ab.
- **`TILE_UPSTREAM_CONCURRENCY`:** Höhere Werte beschleunigen das Laden, belasten aber die Landesdienste.
- **`NOMINATIM_URL`:** Die öffentliche Instanz erlaubt höchstens eine Anfrage je Sekunde; EasyVZP hält das ein.
  Für viele Nutzer lohnt eine eigene Instanz.
