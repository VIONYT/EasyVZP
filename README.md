<h1 align="center">EasyVZP</h1>

<p align="center">
  <strong>Verkehrszeichenpläne direkt auf Karte und Luftbild – selbst gehostet, datensparsam, Open Source.</strong>
</p>

<p align="center">
  <a href="https://github.com/vionyt/easyvzp/actions/workflows/ci.yml"><img src="https://github.com/vionyt/easyvzp/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Lizenz-AGPL--3.0-blue" alt="Lizenz: AGPL-3.0"></a>
  <img src="https://img.shields.io/badge/Docker-compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
  <img src="https://img.shields.io/badge/Sprache-Deutsch%20%7C%20English-555" alt="Deutsch | English">
</p>

<p align="center">
  <img src="docs/images/editor-luftbild.webp" alt="EasyVZP-Editor: halbseitige Sperrung auf dem Luftbild mit Schildern, Absperrung, Leitbaken und Arbeitsbereich" width="100%">
</p>

EasyVZP ist eine Web-Anwendung für Firmen der Verkehrssicherung. Pläne für Arbeitsstellen entstehen im Browser
auf der amtlichen Grundkarte oder dem Luftbild des jeweiligen Bundeslandes – mit Verkehrszeichen nach StVO,
Absperrungen und Arbeitsbereichen – und werden als maßstäbliches PDF mit Schriftfeld, Legende und
Schilderübersicht ausgegeben. Die Anwendung läuft per Docker auf einem eigenen Server; der Browser spricht
ausschließlich mit diesem Server.

## Inhalt

- [Funktionen](#funktionen)
- [Schnellstart](#schnellstart)
- [Dokumentation](#dokumentation)
- [Technik](#technik)
- [Mitentwickeln](#mitentwickeln)
- [Datenquellen und Lizenzen](#datenquellen-und-lizenzen)

## Funktionen

### Planen auf Karte und Luftbild

- **Hintergründe:** Grundkarte [basemap.de](https://basemap.de), Luftbilder aller 16 Bundesländer (an
  Landesgrenzen automatisch zusammengesetzt) oder ein weißes Blatt mit festen Maßen. Zusätzlich lässt sich ein
  eigener **Lageplan** (Bild oder PDF) mit zwei Passpunkten einpassen.
- **Schilderkatalog** mit Gefahr-, Vorschrift-, Richt- und Zusatzzeichen, Verkehrseinrichtungen und eigenen
  Texttafeln; Favoriten und häufig verwendete Zeichen.
- **Zeichenwerkzeuge:** Absperrung, Schutzplanke, Markierung, Linie, Pfeil, Maßband, Fläche, Arbeitsbereich,
  Rechteck, Kreis, Punkt, Text und *Schilder entlang einer Linie* (z. B. Leitbaken in festem Abstand).
- **Präzise arbeiten:** Längen und Flächen in echten Bodenmetern, 15°-Raster, Eingabe von Länge und Richtung,
  freie Kartendrehung, Einrasten an vorhandenen Elementen.
- **Ebenen** für Bestand und Bauphasen, **Vorlagen** mit Ordnern für wiederkehrende Anordnungen, Rückgängig bis
  100 Schritte, Tastenkürzel, auf Tablets bedienbar.

<p align="center">
  <img src="docs/images/editor-eigenschaften.webp" alt="Ausgewähltes Schild 123 Arbeitsstelle mit Zusatzzeichen „nach 100 m“ und Eigenschaften-Panel" width="100%">
</p>

### Maßstäblich exportieren

- **PDF A4 bis A0** in frei wählbarem Maßstab, gedreht passend zum Straßenverlauf, mehrere Blätter je Plan,
  je Blatt wählbare Ebenen.
- **Schriftfeld** unten rechts: Firmendaten mit Logo, Bauherr, Zeitraum, Mitte in UTM 32 (ETRS89),
  Maßstabsleiste, Revisionen und die **Unterschrift** der verantwortlichen Person.
- **Legende** und **Schilderübersicht** mit Stückzahlen, Metern und Quadratmetern – auch als **CSV** für Excel.
- **DXF** für CAD-Programme in UTM 32 mit Schildern als Blöcken.
- Hintergrund als Raster, alle Elemente als **Vektor**; frühere Exporte bleiben abrufbar und lassen sich als neuer
  Plan öffnen.

<p align="center">
  <img src="docs/images/export-bereiche.webp" alt="Export-Panel mit Blattbereich A2 1:250 auf der Grundkarte" width="100%">
</p>

<p align="center">
  <img src="docs/images/pdf-plan.webp" alt="Erzeugtes PDF im Format A2 mit Luftbild, Verkehrszeichen, Legende und Schriftfeld" width="100%">
</p>

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/pdf-schriftfeld.webp" alt="Legende und Schriftfeld des PDFs mit Firmendaten, Revision und Unterschrift"></td>
    <td width="50%" valign="top"><img src="docs/images/pdf-schilderuebersicht.webp" alt="Schilderübersicht mit Stückzahlen, Absperrung in Metern und Arbeitsbereich in Quadratmetern"></td>
  </tr>
  <tr>
    <td align="center"><sub>Legende und Schriftfeld</sub></td>
    <td align="center"><sub>Schilderübersicht (Anlage)</sub></td>
  </tr>
</table>

### Im Team arbeiten und teilen

- **Projekte und Pläne** für die ganze Firma, mit Archiv und Papierkorb; automatisches Speichern.
- **Ein Bearbeiter je Plan:** Sperre mit Anzeige, wer gerade arbeitet; Konflikte werden erkannt, nie still
  überschrieben.
- **Lese-Links** mit Ablaufdatum für Behörden und Bauherren – ansehen und PDF laden ohne Konto.
- **Rollen** Nutzer und Admin; Admins verwalten Nutzer, Firmendaten, Bereinigung alter Projekte und prüfen die
  Erreichbarkeit der Luftbild-Dienste.

<p align="center">
  <img src="docs/images/planuebersicht.webp" alt="Planübersicht mit Projekten, Plänen und Anzeige der aktuellen Bearbeitung" width="100%">
</p>

### Sicherheit und Datenschutz

- Karten, Luftbilder, Schriften und Adresssuche laufen über den **eigenen Server** – keine Drittanbieter im
  Browser, kein Tracking.
- Passwörter mit **Argon2id**, Sitzungen und Lese-Links nur als Hash gespeichert, CSRF-Schutz, Login-Drosselung,
  strenge Content-Security-Policy, schreibgeschützter Container.

Details: [Sicherheit und Datenschutz](docs/wiki/Sicherheit-und-Datenschutz.md).

## Schnellstart

Voraussetzungen: Linux-Server mit Docker und Compose-Plugin (≥ 2.24) sowie ausgehendem Internetzugang für die
Kartendienste.

```bash
mkdir easyvzp && cd easyvzp
```

`compose.yaml` und `.env.example` aus diesem Repository in den Ordner kopieren, dann:

```bash
cp .env.example .env
```

In `.env` mindestens `POSTGRES_PASSWORD` (nur Buchstaben und Ziffern, z. B. `openssl rand -hex 24`),
`ADMIN_EMAIL` und `ADMIN_INITIAL_PASSWORD` (mind. 12 Zeichen) setzen und starten:

```bash
docker compose up -d
```

EasyVZP ist danach unter `http://<server>:3000` erreichbar. Für den Betrieb im Internet gehört ein Reverse-Proxy
mit HTTPS davor (Beispiel für Traefik: `compose.traefik.example.yml`).

> [!NOTE]
> Fertige Images unter `ghcr.io/vionyt/easyvzp` entstehen mit dem ersten Release-Tag. Bis dahin das Image im
> geklonten Repository selbst bauen (`docker build -t ghcr.io/vionyt/easyvzp:dev .`) und in `.env`
> `EASYVZP_VERSION=dev` setzen.

Ausführlich – Reverse-Proxy, Sicherung, Update, Notfälle: [Installation](docs/wiki/Installation.md) und
[Betrieb und Wartung](docs/wiki/Betrieb.md).

## Dokumentation

Das vollständige Handbuch steht unter **[vionyt.github.io/easyvzp](https://vionyt.github.io/easyvzp/)** (Quelle:
[`docs/wiki`](docs/wiki/Home.md), wird automatisch veröffentlicht):

| Betrieb | Benutzung | Hintergrund |
|---|---|---|
| [Installation](docs/wiki/Installation.md) | [Erste Schritte](docs/wiki/Erste-Schritte.md) | [Karten und Datenquellen](docs/wiki/Karten-und-Datenquellen.md) |
| [Konfiguration](docs/wiki/Konfiguration.md) | [Projekte und Pläne](docs/wiki/Projekte-und-Plaene.md) | [Sicherheit und Datenschutz](docs/wiki/Sicherheit-und-Datenschutz.md) |
| [Betrieb und Wartung](docs/wiki/Betrieb.md) | [Editor](docs/wiki/Editor.md) · [Tastenkürzel](docs/wiki/Tastenkuerzel.md) | [Architektur](docs/wiki/Architektur.md) |
| [Fehlerbehebung und FAQ](docs/wiki/FAQ.md) | [Export](docs/wiki/Export.md) · [Teilen](docs/wiki/Teilen.md) | [API](docs/wiki/API.md) |
| | [Administration](docs/wiki/Administration.md) | [Entwicklung](docs/wiki/Entwicklung.md) |

Planung und Entscheidungen: [`Umsetzungsplan.md`](Umsetzungsplan.md) (Meilensteine) und
[`Research.md`](Research.md) (Recherche, offene Punkte).

## Technik

| Bereich | Eingesetzt |
|---|---|
| Server | Node.js 22, Fastify 5, Kysely, zod, Argon2, sharp |
| Datenbank | PostgreSQL 17 |
| Oberfläche | React 19, TypeScript, Mantine, OpenLayers, jsPDF + svg2pdf.js, pdf.js, i18next |
| Betrieb | Docker Compose, Images über GitHub Container Registry |
| Qualität | Vitest, Playwright (Chromium, Firefox, WebKit), ESLint, Prettier, GitHub Actions |

Aufbau: npm-Monorepo mit `apps/server`, `apps/web`, `packages/shared`, `catalog` und `e2e` – siehe
[Architektur](docs/wiki/Architektur.md).

## Mitentwickeln

```bash
npm install
```

```bash
npm run lint && npm run typecheck && npm test
```

Entwicklungsumgebung, Datenbank für Tests, Browsertests, Konventionen und Release-Ablauf:
[Entwicklung](docs/wiki/Entwicklung.md). Die Oberfläche ist über Sprachdateien übersetzbar (Deutsch und
Englisch vorhanden).

Fehler und Ideen bitte als [Issue](https://github.com/vionyt/easyvzp/issues/new/choose) melden (Vorlagen für
Fehler und Vorschläge), Regeln für Beiträge in [CONTRIBUTING.md](CONTRIBUTING.md), Sicherheitslücken vertraulich
nach [SECURITY.md](SECURITY.md).

## Datenquellen und Lizenzen

Alle Karten lädt ausschließlich der Server (Proxy mit Cache):

- **Grundkarte:** © basemap.de / BKG, CC BY 4.0
- **Luftbilder (DOP):** Vermessungsverwaltungen der 16 Länder, Lizenz je Land (CC BY 4.0, dl-de/by-2-0 oder
  dl-de/zero-2-0); im PDF steht automatisch der Vermerk der beteiligten Länder –
  [Liste](docs/wiki/Karten-und-Datenquellen.md#luftbilder-dop)
- **Adresssuche:** © OpenStreetMap-Mitwirkende (ODbL) über Nominatim
- **Ländergrenzen** zur Auswahl des Luftbild-Dienstes: © BKG (2026), dl-de/by-2-0 (VG2500)
- **Schriften der Grundkarte:** Roboto und Noto Sans (SIL Open Font License 1.1)
- **Verkehrszeichen:** Wikimedia Commons, gemeinfrei (amtliche Werke); Einzelnachweise in
  [`catalog/LICENSES.md`](catalog/LICENSES.md)

Die Screenshots zeigen einen erfundenen Beispielplan in Laatzen. Luftbild: © LGLN (2026), CC BY 4.0;
Grundkarte: © basemap.de / BKG, CC BY 4.0.

EasyVZP steht unter der [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). Wer eine veränderte
Fassung im Netz anbietet, muss den Nutzern den Quelltext zugänglich machen.
