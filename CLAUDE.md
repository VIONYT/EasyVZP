# easyvzp

Self-hosted (Docker) Web-App zum Erstellen von Verkehrszeichenplänen auf der Karte, inspiriert von beschilderungsplan.de, aber **keine 1:1-Kopie** (kein Branding, keine Texte/Grafiken übernehmen).

- Recherche, Funktionsliste, Architekturvorschlag und **offene Punkte**: siehe `Research.md`. Vor jeder größeren Entscheidung dort nachsehen und neue Erkenntnisse dort eintragen.
- Umsetzung nach `Umsetzungsplan.md` (Meilensteine M0–M8). Offene Punkte: Research.md §0; aus der Umsetzung entstandene Aufgaben: Research.md §0.5.
- Entwicklung in dieser Cloud-Sitzung: Node-Server mit `NODE_USE_ENV_PROXY=1` starten (sonst kein Zugriff auf Kartendienste).
- Sprache der UI und Doku: Deutsch.

## Feste Entscheidungen (Details: Research.md §1)
- Betrieb: `docker compose`, Daten nur in Volumes, HTTP-Port hinter beliebigem Reverse-Proxy (z. B. Traefik). Kein SMTP.
- Datenschutz: Browser spricht **nur** mit dem eigenen Server. Karten, Luftbilder und Adresssuche **auf Abruf über Server-Proxy** (basemap.de, DOP-WMS der Länder, Nominatim). Keine lokal importierten Kartendaten.
- Autosave nach jeder Bearbeitung; pro Plan nur ein gleichzeitiger Bearbeiter (Lock).
- Schriftfeld **unten rechts**: UTM 32 (EPSG:25832), Revisionstabelle, Zeitraum der Maßnahme, Bauherr. Papier ab A4, Maßstab frei eingebbar. Druck: A4/A3 300 dpi, A2 200, A1/A0 150 (änderbar).
- Vorab-Laden der Kacheln: Ausdehnung des Plans + 1 km Puffer, mit Obergrenze.
- Browser: Chrome, Firefox, Safari.
- Eine Firma pro Instanz (keine Mandanten). Login mit Rollen `user`/`admin`; der Admin bereinigt alte Projekte und verwaltet Nutzer. **Alle Nutzer sehen alle Projekte.**
- Unterschrift **pro Nutzer** (Pläne nur von Personen mit MVAS-99-Schulung). Logo/USt-IdNr./Zulassungsnr. = Firmendaten.
- Kartendaten deutschlandweit. Kein Import aus beschilderungsplan.de.
- Kachel-Cache im Volume erlaubt (großzügig, mit Vorab-Laden im Umkreis, gedrosselt).
- Unterschrift im Export = die im Plan gewählte **verantwortliche Person** (Nutzer). Kein MVAS-Nachweis im Profil, nur Hinweis für Admins.
- Revisionen von Hand. Releases als Image über GHCR (GitHub Actions).
- Export: Hintergrund als Raster in Kacheln, alles andere als Vektor im PDF (Auflösung siehe Research.md §1).
- Technik: Node.js (Fastify) + **PostgreSQL** (eigener Container), Frontend React + TypeScript + OpenLayers.
- Sicherheit: Passwörter **Argon2id** mit eigenem Salt je Passwort; sichere Sessions, Login-Drosselung, CSRF-Schutz, Eingaben/Uploads validieren, keine Geheimnisse im Repo.
- **Open Source (AGPL-3.0)**, Name **EasyVZP**. UI über i18n-Sprachdateien (zunächst nur Deutsch). Desktop zuerst. Schilder-SVGs von Wikimedia Commons (Lizenz je Datei vermerken).
- Gestrichen: Street View, KI-Entwurf, Satellitenbild (Google).
