# Installation

EasyVZP läuft als zwei Container: die App (Node.js) und eine PostgreSQL-Datenbank. Gestartet wird beides mit
Docker Compose.

## Voraussetzungen

- Linux-Server mit **Docker** und dem **Compose-Plugin** (Compose ≥ 2.24)
- ausgehender Internetzugang vom Server (Karten, Luftbilder, Adresssuche – siehe
  [Karten und Datenquellen](Karten-und-Datenquellen.md))
- für den Betrieb im Internet: ein Reverse-Proxy mit HTTPS (z. B. Traefik, Nginx, Caddy)
- Speicher: Datenbank klein (MB bis wenige GB), Kachel-Cache bis zur eingestellten Grenze (Standard 20 GB),
  Export-PDFs je nach Nutzung

## 1. Dateien holen

Aus dem Repository werden nur `compose.yaml` und `.env.example` gebraucht (für Traefik zusätzlich
`compose.traefik.example.yml`).

```bash
mkdir easyvzp && cd easyvzp
```

`compose.yaml` und `.env.example` in diesen Ordner kopieren, dann:

```bash
cp .env.example .env
```

## 2. `.env` ausfüllen

Pflicht:

| Variable | Inhalt |
|---|---|
| `POSTGRES_PASSWORD` | Datenbank-Passwort, **nur Buchstaben und Ziffern** (wird in eine URL eingesetzt) |
| `ADMIN_EMAIL` | E-Mail des ersten Admin-Kontos |
| `ADMIN_INITIAL_PASSWORD` | Startpasswort des ersten Admins, mindestens 12 Zeichen |

Ein sicheres Datenbank-Passwort erzeugt:

```bash
openssl rand -hex 24
```

Empfohlen: `EASYVZP_VERSION` auf eine feste Version setzen (z. B. `0.1.0`) statt `latest`. Alle weiteren
Einstellungen: [Konfiguration](Konfiguration.md).

`ADMIN_EMAIL` und `ADMIN_INITIAL_PASSWORD` werden **nur beim allerersten Start** verwendet, solange es noch
kein Konto gibt. Danach können sie aus der `.env` entfernt werden.

## 3. Starten

```bash
docker compose pull
```

```bash
docker compose up -d
```

Die App ist dann unter `http://<server>:3000` erreichbar (Port über `PORT`). Datenbank-Migrationen laufen beim
Start automatisch. Weiter mit den [ersten Schritten](Erste-Schritte.md).

> **Noch kein veröffentlichtes Image?** Fertige Images entstehen erst, wenn ein Release-Tag (`v0.1.0` …)
> gesetzt ist (siehe [Entwicklung → Release](Entwicklung.md#release)). Bis dahin das Image selbst bauen – im
> geklonten Repository:
>
> ```bash
> docker build -t ghcr.io/vionyt/easyvzp:dev .
> ```
>
> und in `.env` `EASYVZP_VERSION=dev` setzen; `docker compose pull` entfällt dann.

## Hinter einem Reverse-Proxy

Der Proxy übernimmt HTTPS. In `.env` muss dann `TRUST_PROXY=true` stehen – erst damit erkennt EasyVZP, dass
die Verbindung verschlüsselt ist, setzt die Sitzungs-Cookies als `Secure` und sieht die echte Client-IP
(wichtig für die Login-Drosselung).

### Traefik

Im Repository liegt ein fertiges Beispiel:

```bash
cp compose.traefik.example.yml compose.traefik.yml
```

Darin Domain, Name des Traefik-Netzes und Zertifikats-Resolver anpassen und starten mit:

```bash
docker compose -f compose.yaml -f compose.traefik.yml up -d
```

### Nginx, Caddy und andere

Auf `http://<app>:3000` weiterleiten und `X-Forwarded-For` sowie `X-Forwarded-Proto` setzen. Uploads können
bis 20 MB (Lageplan) bzw. `EXPORT_MAX_MB` (Export-PDF, Standard 200 MB) groß sein – die Grenze für
Anfragegrößen im Proxy entsprechend einstellen (Nginx: `client_max_body_size`). HSTS setzt der Proxy, nicht die
App.

Läuft der Proxy auf demselben Server, in `.env` `PORT=127.0.0.1:3000` setzen: Dann ist die App nur noch über den
Proxy erreichbar und die Client-IP lässt sich nicht fälschen. Ohne Proxy nur im internen Netz betreiben.

## Was wo liegt

| Volume | Inhalt | sichern? |
|---|---|---|
| `db-data` | Datenbank: Konten, Projekte, Pläne, Vorlagen, Lagepläne, Lese-Links, Export-Datensätze | **ja** |
| `exports` | PDF-Dateien früherer Exporte | **ja** |
| `tilecache` | zwischengespeicherte Karten und Luftbilder | nein (füllt sich neu) |

Der App-Container läuft schreibgeschützt (`read_only`) als Nutzer `node`; beschreibbar sind nur die beiden
Volumes und `/tmp`. Die Datenbank ist von außen nicht erreichbar.

Sicherung, Updates und Notfälle: [Betrieb und Wartung](Betrieb.md).
