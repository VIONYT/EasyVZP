# easyvzp

Self-hosted (Docker) Web-App zum Erstellen von Verkehrszeichenplänen auf der Karte, inspiriert von beschilderungsplan.de, aber **keine 1:1-Kopie** (kein Branding, keine Texte/Grafiken übernehmen).

- Recherche, Funktionsliste, Architekturvorschlag und **offene Punkte**: siehe `Research.md`. Vor jeder größeren Entscheidung dort nachsehen und neue Erkenntnisse dort eintragen.
- Noch kein Code: Erst Screenshots auswerten und offene Punkte (Research.md §7) klären.
- Sprache der UI und Doku: Deutsch.

## Feste Entscheidungen (Details: Research.md §13)
- Betrieb: `docker compose`, Daten nur in Volumes, HTTP-Port hinter beliebigem Reverse-Proxy (z. B. Traefik). Kein SMTP.
- Datenschutz: Browser spricht **nur** mit dem eigenen Server. Karte/Geocoding lokal (OSM-Extrakt), Luftbilder nur über Server-Proxy.
- Autosave nach jeder Bearbeitung; pro Plan nur ein gleichzeitiger Bearbeiter (Lock).
- Schriftfeld: UTM 32 (EPSG:25832), Revisionstabelle, Zeitraum der Maßnahme. Papier ab A4, Maßstab frei eingebbar.
- Browser: Chrome, Firefox, Safari.
- Eine Firma pro Instanz (keine Mandanten). Login mit Rollen `user`/`admin`; der Admin sieht alle Projekte, bereinigt alte und verwaltet Nutzer.
- Kartendaten deutschlandweit. Kein Import aus beschilderungsplan.de.
