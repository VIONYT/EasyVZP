# Research: beschilderungsplan.de → easyvzp (self-hosted)

Stand: 2026-12-03. Quellen: gerenderte Seiten aus der Sitemap (53 Seiten, per Playwright) und Analyse der öffentlich ausgelieferten JS-Bundles. Die Screenshots aus der App fehlen noch (siehe „Offene Punkte“).

Ziel: **keine 1:1-Kopie** (kein Name, kein Branding, keine Texte/Grafiken/Symbole übernehmen), sondern eine eigene, selbst gehostete App (Docker) mit dem gleichen Kern-Workflow.

---

## 1. Was das Produkt ist

- **Anbieter:** Frost Services ApS, Odense (DK). Gleiche Codebasis wie *skilteplanen.dk* (DK) und Ableger für SE/NO; die API läuft unter `api.skilteplanen.dk`. Laut eigener Angabe 5 Leute, über 4.500 Nutzer in allen Programmen.
- **Zweck:** Verkehrszeichenpläne / Beschilderungspläne für Arbeitsstellen (RSA 21), Sondernutzung, Aufgrabung, Kran/Hubarbeitsbühne, Container, Gerüstbau, Veranstaltungen, Umleitungen, temporäre Absperrungen.
- **Ergebnis:** PDF/JPG-Plan für Behörde/Auftraggeber/Montageteam, dazu eine Schilderliste (PDF/Excel).
- **Preis:** 345 €/Jahr erster Nutzer, 159 €/Jahr jeder weitere (Rabatt bei 2–3 Jahren), 14 Tage Test. Rechnung an Leitweg-ID möglich (XRechnung → öffentliche Auftraggeber sind Kunden).

## 2. Kern-Workflow (aus der offiziellen Anleitung)

1. **Projekte** → „Standardprojekt“ oder „Neues Projekt“ → „Plan erstellen“.
2. Dialog: Name, Projekt, **Hintergrund**: integrierte Karte (empfohlen) | eigener Hintergrund (PDF/Bild) | weißer Hintergrund.
3. Editor: Adresssuche oben rechts, links **Schilderkatalog** nach Kategorien (Gefahrzeichen, Vorschriftzeichen, Zusatzzeichen …), Drag & Drop auf die Karte, Schilder drehen, skalieren und spiegeln.
4. Menü **„Zeichnen“**: Absperrungen, Linien, Pfeile, Fahrbahnmarkierungen, Arbeitsbereiche (Flächen), Maßband.
5. **Text**-Werkzeug.
6. **Datei → Exportieren**: PDF/JPG, aktueller Ausschnitt oder gewählter Kartenbereich, Papierformat, Ausrichtung, Maßstab, Nordpfeil, Logo, Beschreibung (Infofeld / Plankopf).
7. Prüfen und weitergeben (PDF, Lese-Link).

## 3. Funktionsliste (vollständig laut /functions)

Priorität für unser MVP: **P0** = Kern, **P1** = bald danach, **P2** = später/optional.

| # | Funktion | Details laut Website | Prio |
|---|---|---|---|
| 1 | Verkehrszeichen platzieren | Suche nach Name/Nummer, drehen, skalieren, verschieben, Auswahlgriffe | P0 |
| 2 | Verkehrszeichenbibliothek | Deutscher Katalog nach Nummer (z. B. „605“ → Leitbaken-Varianten), Name, Gruppe; visueller Vergleich | P0 |
| 3 | Zeichenwerkzeuge | Flächen, Linien, Pfeile; Farbe/Füllung | P0 |
| 4 | Arbeitsbereiche | Polygon, Farbe/Füllung, Maße und **Fläche in m²** einblendbar | P0 |
| 5 | Linien | Polyline, durchgezogen/gestrichelt (Baugrenze, Leitungstrasse) | P0 |
| 6 | Texte | Farbe, Größe, Hintergrund; Text-Vorlagen speichern („saved-texts“) | P0 (Vorlagen P1) |
| 7 | Abstände messen | Maßband, maßstabsgetreu auf der Karte | P0 |
| 8 | Adresssuche | Adresse oder Koordinaten (Nominatim) | P0 |
| 9 | Karten & Luftbilder | Wechsel des Hintergrunds, Zeichnung bleibt | P0 |
| 10 | PDF/JPG-Export | Papierformat, Ausrichtung, Maßstab, Vorschau | P0 |
| 11 | Exportausschnitt | „Bereich auf Karte auswählen“ | P0 |
| 12 | Logo & Planangaben | Projektname, Adresse, Beschreibung, Logo; Standardbeschreibung in den Einstellungen | P0 |
| 13 | Projekte | Projekte → Zeichnungen, Suche/Filter, verschieben | P0 |
| 14 | Zeichnung kopieren | Duplikat mit neuem Namen | P0 (trivial) |
| 15 | Ebenen | benennen, ein-/ausblenden, sperren (Schloss) | P1 |
| 16 | Mehrere Elemente bearbeiten | Mehrfachauswahl, gemeinsam verschieben, spiegeln, umbenennen | P1 |
| 17 | Schilderliste | Typen und Stückzahlen, Export als PDF/**Excel** | P1 |
| 18 | Favoriten | Stern am Zeichen | P1 |
| 19 | Schilderkombinationen | Haupt- und Zusatzzeichen als benannte Kombination | P1 |
| 20 | Baustellenaufbauten als Vorlage | Auswahl als benannte Gruppe mit Vorschau speichern und einsetzen („selection-templates“) | P1 |
| 21 | Zeichenpakete für Regelpläne | Pakete je RSA-Regelplan (z. B. „B I/5“), Stichwortsuche („Baustellenampel“) | P1 |
| 22 | Eigene Schilder | Hinweistafeln mit Text, Schriftgröße, Ausrichtung → Galerie | P1 |
| 23 | Auf PDF/Bild zeichnen | Hintergrund aus PDF/Bild | P1 |
| 24 | Maßstab festlegen | Kalibrierung über bekannte Länge (für PDF/Bild-Hintergrund) | P1 |
| 25 | Bilder auf der Karte | Bild platzieren, Transparenz | P2 |
| 26 | Plan mit Lesezugriff teilen | Read-only-Link, auch pro Projekt; Versand per E-Mail | P1 (Link) / P2 (Mail) |
| 27 | Gespeicherte Exporte | Historie früherer Exporte (Snapshot) | P2 |
| 28 | Sicherungskopie | Plan als Datei herunterladen und wiederherstellen (JSON) | P1 (billig) |
| 29 | Organisation | Nutzer einladen, Pläne in der Organisation teilen, gemeinsame Einstellungen | P2 (self-hosted: einfache Nutzer/Rollen) |
| 30 | Street View | Google-Maps-Embed (Street View) neben der Karte | P2 (API-Key nötig → optional) |
| 31 | KI-Entwurf (Beta) | Arbeitsfläche als Polygon, Fahrbahnbreite, Gehweg frei? → Vorschlag zur Beschilderung (`signplan/automatic-planning`) | P2 |
| 32 | Persönlicher Support / Assistent | Hilfecenter + Chat-Assistent | entfällt (self-hosted) |
| — | Nicht beworben, aber im Code | DWG/DXF-Import (`dwg-import/convert`), Leitungs-WFS (`utility-pipe-wfs`), eigene Kartenquellen (`custom-map-sources`), „snap points“ für Schilder (`signSnapPoints`), Snapshots/Versionen (`ViewOnlySignPlanVersion`) | P2 |

## 4. Technik des Originals (aus den Bundles)

- **Frontend:** React (Vite/rolldown), MUI, Zustand, axios.
- **Karte:** **OpenLayers** + `ol-mapbox-style` (Vektor-Tiles), Projektionen EPSG:3857 und EPSG:25832, turf.js für Geometrie.
- **Canvas/Grafik:** fabric.js (vermutlich für eigene Schilder / PDF-Hintergrund).
- **Export:** jsPDF (PDF im Browser), exceljs (Schilderliste als Excel).
- **Kartendienste (alle offen/kostenlos nutzbar!):**
  - Grundkarte: **basemap.de Vektor** `sgx.geodatenzentrum.de/gdz_basemapde_vektor/tiles/v2/bm_web_de_3857/{z}/{x}/{y}.pbf` (BKG, CC BY 4.0)
  - Alternative: OpenFreeMap / OpenMapTiles, OSM-Raster `tile.openstreetmap.org`
  - **Luftbilder (DOP20) je Bundesland per WMS:** BY `geoservices.bayern.de/od/wms/dop/v1/dop20`, BW `owsproxy.lgl-bw.de/...DOP_20_C`, BE `gdi.berlin.de/services/wms/dop_2025_fruehjahr`, BB `isk.geobasis-bb.de/mapproxy/dop20c/service/wms`, HB `geodienste.bremen.de/wms_dop_lb`, HH `geodienste.hamburg.de/wms_dop_zeitreihe_unbelaubt`, NI `opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms`, RP `geo4.service24.rlp.de/wms/rp_dop20.fcgi`, SL `geoportal.saarland.de/freewms/truedop`, SN `geodienste.sachsen.de/wms_geosn_dop-rgb/guest`, SH `dienste.gdi-sh.de/WMS_SH_DOP20col_OpenGBD` (NRW, HE, MV, ST, TH: noch zu recherchieren)
  - Geocoding: Nominatim (OSM)
  - Street View: Google Maps Embed API (`/maps/embed/v1/streetview`), braucht einen API-Key
- **Backend:** eigene REST-API (Endpunkte u. a. `signplans`, `favorite-signs`, `commonly-used-signs`, `saved-texts`, `selection-templates`, `drawing-materials`, `exports`, `user-settings`, `custom-map-sources`, `scenarios/available`, `signplan/automatic-planning`, `dwg-import/convert`).

→ Wir können den **gleichen offenen Kartenstack** nutzen. Die Daten gehören den Ländern bzw. dem BKG, nicht dem Anbieter.

## 5. Vorschlag Architektur easyvzp (bewusst klein)

| Teil | Wahl | Begründung |
|---|---|---|
| Frontend | React + TypeScript + Vite | Standard, gutes Ökosystem für Karten |
| Karte | **OpenLayers** | kann WMS, WMTS, Vektor-Tiles und EPSG:25832 von Haus aus; Zeichnen, Modify, Snap und Messen sind eingebaut |
| Schilder auf der Karte | OL-Features mit SVG-Icon-Style (Rotation, Skalierung in Metern) | kein zweites Canvas-Framework nötig |
| Export | OL-Canvas → jsPDF (Client) | kein Server-Rendering nötig; Plankopf mit Logo im PDF |
| Backend | Node (Fastify) **oder** nur PocketBase | siehe offene Punkte; PocketBase = 1 Binary, Auth, SQLite, Datei-Uploads |
| DB | SQLite (Volume) | Self-hosted, kein extra Container; Postgres optional |
| Datenmodell | Plan = GeoJSON-FeatureCollection + Metadaten als JSON-Spalte | Backup/Restore = Datei-Download, trivial |
| Deployment | `docker compose up` (1 App-Container + Volume) | Ziel des Nutzers |
| Proxy | optionaler Tile-/WMS-Cache (später) | Datenschutz, Offline, Rate-Limits |

## 6. Rechtliches / Abgrenzung (wichtig!)

- **Keine** Übernahme von Name, Logo, Texten, Screenshots, Icons oder Schilder-Grafiken von beschilderungsplan.de. Nur Funktionsideen (nicht geschützt).
- **Verkehrszeichen-Grafiken:** Die amtlichen Zeichen (VzKat/StVO) sind als amtliche Werke gemeinfrei (§ 5 UrhG); SVGs gibt es auf Wikimedia Commons (meist gemeinfrei/CC0, **einzeln prüfen**). Eine eigene, gepflegte SVG-Sammlung mit VZ-Nummer, Name und Kategorie ist der größte Datenaufwand des Projekts.
- **RSA 21 / Regelpläne:** Der Richtlinientext ist urheberrechtlich geschützt (FGSV-Verlag). Wir dürfen **eigene** Zeichenpakete („Regelplan B I/5 → diese Zeichen“) als Liste anlegen, aber keine Regelplan-Grafiken kopieren.
- **Kartendaten:** Attribution beachten (© BKG basemap.de CC BY 4.0, © OSM-Mitwirkende ODbL, DOP-Lizenzen je Land, meist dl-de/by-2.0 oder zero). Nominatim-Policy: max. 1 req/s, User-Agent; für Produktivbetrieb eventuell eigenen Geocoder (Photon) als Container.
- Fachlicher Hinweis in der App: Der Plan ersetzt nicht die Prüfung durch eine nach MVAS qualifizierte Person bzw. die Anordnung der Behörde.

## 7. Offene Punkte / Fragen an dich

1. **Zielgruppe & Betrieb:** Nur du/deine Firma auf einem eigenen Server, oder mehrere Firmen (Mandanten)? → entscheidet, ob Organisation/Rollen ins MVP gehören.
2. **Login nötig?** Single-User ohne Login (hinter VPN/Reverse-Proxy) wäre am kleinsten. Oder einfache Nutzerkonten?
3. **Backend-Wahl:** PocketBase (am schnellsten, Go-Binary) vs. eigenes Node/TS-Backend (volle Kontrolle, eine Sprache). Meine Empfehlung: **Node/Fastify + SQLite** in einem Container, weil später KI-Entwurf und DXF-Import Server-Logik brauchen.
4. **Bundesland-Fokus:** Für welche Länder brauchst du Luftbilder zuerst? (NRW, HE, MV, ST, TH noch nicht recherchiert.)
5. **Schilderkatalog:** Welche Zeichen zuerst? Vorschlag MVP: ca. 80–120 Zeichen (Gefahrzeichen 1xx, Vorschriftzeichen 2xx, Richtzeichen 3xx/4xx, Verkehrseinrichtungen 600er: Absperrschranke 600, Leitbaken 605, Leitkegel 610, Warnleuchten, Zusatzzeichen 10xx). Quelle der SVGs abstimmen.
6. **Maßstabstreue Schildgröße:** Sollen Schilder in Metern (realer Größe) oder als Symbol mit fester Pixelgröße erscheinen? Laut Screenshot (§10) skalieren die Symbole mit dem Zoom, sind also an die Karte gebunden, aber überzeichnet. Offen ist nur noch, ob es einen globalen Größenfaktor gibt.
7. **Plankopf/PDF-Layout:** Gibt es eine Vorlage deiner Behörde/Firma (Pflichtangaben: Antragsteller, Ort, Zeitraum, Verantwortlicher, RSA-Regelplan-Nr., Maßstab, Nordpfeil)? Viele Städte (z. B. München, Frankfurt, Freiburg) haben eigene Anforderungen.
8. **Antragsformular:** Soll easyvzp zusätzlich den Antrag auf verkehrsrechtliche Anordnung (§ 45 StVO) erzeugen? Das Original macht das nicht → möglicher Mehrwert.
9. **Street View:** Brauchst du es? Benötigt einen Google-API-Key (Kosten, Datenschutz). Alternative: Link „in Google Maps öffnen“ (kostenlos, 1 Zeile).
10. **KI-Entwurf:** Später gewünscht? Dann mit welchem Modell und Hosting (Cloud-API vs. lokal)?
11. **DXF/DWG-Import:** Relevant für dich (CAD-Pläne von Ingenieurbüros)? DXF ist machbar, DWG braucht einen Konverter (ODA/LibreDWG).
12. **Mobile/Tablet:** Muss der Editor auf dem Tablet auf der Baustelle laufen oder nur am Desktop?
13. **Mehrsprachigkeit:** Nur Deutsch?
14. **Offline/Intranet:** Muss die App ohne Internet laufen (dann Tile-Cache bzw. eigener Tile-Server nötig)?

## 8. Denkanstöße / Risiken

- **Größter Aufwand ist nicht der Editor, sondern der Zeichenkatalog** (sauber benannte, korrekt dimensionierte SVGs inkl. Varianten, z. B. Leitbake 605-10/-11/-20/-21 links/rechts).
- **PDF-Export maßstabsgetreu** (1:250/1:500/1:1000 auf A4/A3) ist der fachlich heikelste Teil: Druckauflösung, Tile-Nachladen in höherer Auflösung, CORS der WMS-Dienste (Canvas wird sonst „tainted“) → eventuell serverseitiger Tile-Proxy nötig. **Früh prototypen.**
- CORS der Länder-WMS ist unterschiedlich; das Original lädt sie offenbar direkt (zu verifizieren).
- Rotation der Schilder relativ zur Fahrtrichtung: Snap an Straßenkanten (`signSnapPoints` im Original) wäre ein Komfort-Feature (P2).
- Undo/Redo ist auf der Website nicht erwähnt, gehört aber in jeden Editor (P0, Command-Stack).
- Versionierung = „gespeicherte Exporte“: billig umsetzbar, wenn jeder Export den Plan-JSON-Snapshot mitspeichert.

## 9. Vorgeschlagene Phasen

1. **Phase 0:** Screenshots auswerten → diese Datei ergänzen, offene Punkte klären.
2. **Phase 1 (MVP):** Docker-Setup, Projekte/Pläne (CRUD), Karte (basemap.de + 1–2 DOP-WMS + OSM), Adresssuche, Schilder platzieren/drehen/skalieren, Linie/Fläche/Pfeil/Text/Maßband, Undo/Redo, Speichern, PDF-Export mit Plankopf, Backup/Restore als JSON.
3. **Phase 2:** Ebenen, Mehrfachauswahl, Schilderliste (PDF/XLSX), Favoriten, Kombinationen, Vorlagen, Regelplan-Pakete, eigene Schilder, PDF/Bild-Hintergrund + Kalibrierung, Read-only-Link.
4. **Phase 3:** Nutzer/Organisation, Export-Historie, Bilder auf der Karte, Street View, DXF-Import, KI-Entwurf.

## 10. Screenshot-Auswertung

### Runde 1: Projekte, „Plan erstellen“, Editor-Grundlayout (5 Bilder)

**Projekte (modaler Dialog über dem Editor, Button „Pläne anzeigen“)**
- Kopf: „Projekte“, Links „Archiv anzeigen“ und „Papierkorb anzeigen“ → Pläne/Projekte haben die Zustände *aktiv / archiviert / gelöscht* (Soft-Delete).
- Buttons „Plan erstellen“ (Dropdown mit Plantyp; im Original auch „Entwässerungsplan“ → für uns irrelevant, nur 1 Typ) und „Neues Projekt“.
- Suchfeld „Projekte und Pläne suchen“ (sucht über beides).
- Projektkarte: Name, Besitzer (Name + E-Mail), Anzahl Pläne bzw. „Noch keine Zeichnungen“, Icons: Stern (Favorit-Projekt), Personen (Freigabe), ⋮-Menü, auf-/zuklappen. Darunter die Pläne als Liste (Name + Ersteller, ⋮-Menü); der aktive Plan ist hervorgehoben.
- „Neues Projekt erstellen“: Projektname + **Art der Freigabe**: Nicht teilen / Mit ausgewählten Kollegen teilen / Mit der gesamten Organisation teilen.
- Editor-URL: `/app?id=<planId>`.

**Editor-Layout**
- **Linke Seitenleiste (einklappbar):**
  - Umschalter „Häufig verwendet“ ↔ Kategorien, Schalter „Kompakt“ (dichtere Darstellung).
  - Suche „Zeichen oder Planr[egel…]“ (Zeichen und Regelplan-Pakete in einem Feld) + Icon für die Zeichenpakete.
  - „Vorlagen“ = Kategorien mit Icon: Vorfahrtzeichen, Gefahrzeichen, Vorschriftzeichen (Verbote), Gebotszeichen, Richtzeichen, Servicezeichen … (weitere sind abgeschnitten).
  - Darunter ein Raster mit 2 Spalten aus Zeichen-Kacheln, beschriftet mit der Nummer (z.205, z.206, z.208, z.301, z.201-51/-52/-53).
  - Unten: „Fehlt ein Schild? Schreiben Sie uns“ (für uns: entfällt bzw. eigenen Upload anbieten).
- **Werkzeugleiste oben:** Pläne anzeigen | Datei ▾ | KI-Entwurf erstellen | Ihre Schilder | Undo / Redo | Text hinzufügen | Zeichnen ▾ | Planname (inline) | Adresssuche mit Button „eigener Standort“.
- **Karte:** OpenFreeMap-Vektorstil (Attribution „OpenFreeMap © OpenMapTiles Data from OpenStreetMap“), Zoom +/−.
- **Unten links:** Umschalter für die Hintergrundkarte („OpenStreetMap“).
- **Unten Mitte:** **Kartendrehung**: drehen links, Nordpfeil (zurücksetzen), drehen rechts, Grad-Eingabe mit Spinner. → Neues P0-Feature: Karte so drehen, dass die Straße waagerecht liegt (OpenLayers: `view.setRotation`, Export muss die Drehung mitnehmen und einen Nordpfeil zeigen).
- **Unten rechts:** „Hilfe und Kontakt“ (entfällt).

**Platzierte Elemente (Bild 5)**
- Absperrschranke mit Warnleuchten (Z 600 + Leuchten) quer zur Fahrbahn, gedreht entlang der Straße; Z 250 davor.
- Die Elemente **skalieren mit dem Kartenzoom** (Größe in Karteneinheiten, nicht in festen Pixeln), sind aber deutlich größer als maßstäblich. → Offener Punkt 6 beantwortet: Größe in Metern speichern, Darstellung vergrößert. Eventuell gibt es einen globalen „Symbolgröße“-Faktor (in späteren Screenshots prüfen).

**Für easyvzp übernehmen (eigene Umsetzung):** Projekte als Dialog statt eigener Seite, Seitenleiste Katalog + Suche, Werkzeugleiste oben, Kartendrehung, Archiv/Papierkorb (Soft-Delete, wenig Aufwand).
**Weglassen:** Plantyp-Auswahl, Test-/Bestell-Banner, Browser-Hinweis, Hilfe-Chat, „Fehlt ein Schild?“.

### Runde 2: Datei-Menü, Karten, Plan erstellen, Schilderübersicht, Ihre Schilder (5 Bilder)

**„Datei ▾“**
- Exportieren („Als PDF oder Bild herunterladen“)
- Frühere Exporte
- Schilderübersicht
- **Standard-Schildergröße** (globaler Größenfaktor → offener Punkt 6 damit vollständig beantwortet)
- **Feste Textgrößen** (Schalter mit ?-Hilfe): Texte in fester Pixelgröße statt mitskalierend
- GPX-Datei exportieren (ausgegraut, vermutlich nur aktiv, wenn Linien vorhanden sind), GPX-Datei importieren → **neu**, P2
- PDF oder Bild importieren (Bild/PDF als Element auf die Karte legen)
- Link mit Lesezugriff abrufen

**„Karte und Ansichten“ (Panel über den Basemap-Button unten links)**
- Street View
- Hintergrundkarte: OpenStreetMap | Einfacher Stadtplan | **Amtliches Luftbild** (im Beispiel „© LGLN (2026) · CC BY 4.0“ → das Original wählt den DOP-Dienst automatisch nach Bundesland) | **Satellitenbild** (Attribution „Airbus, GeoBasis-DE/BKG, Maxar … Google“ → Google Map Tiles API, kostenpflichtig, Key nötig)
- Eigene Hintergrundkarten (eigene WMS/WMTS eintragen)
- Bilder auf der Karte ›
- Checkbox „Hintergrund anzeigen“ (Karte ausblenden, nur die Zeichnung zeigen)

**„Plan erstellen“-Dialog**
- Name des Beschilderungsplans, Projekt wählen (Dropdown)
- Hintergrund (Kacheln): Integrierte Karte (empfohlen) | Eigener Hintergrund (PDF/Bild) | Weißer Hintergrund | **Prinzipzeichnung** (neu, Inhalt unklar → Screenshot)
- Hinweis: „Die Auswahl kann später nicht geändert werden.“ → Hintergrundtyp ist ein festes Attribut des Plans (vereinfacht das Datenmodell).
- Der Erstellen-Button ist deaktiviert, solange kein Name eingegeben ist.

**Schilderübersicht (Dialog)**
- Tabelle: Auswahl (Checkbox) | Bild | Name | **Menge / Länge** (Länge für lineare Elemente wie Absperrgitter?) | Aktion „+“ (zur Schilderliste)
- Buttons: „Alle zur Schilderliste hinzufügen“, Export der markierten Zeilen als PDF oder Excel, „Schilderlisten öffnen“
- **Schilderlisten** sind planübergreifend (für Sammelbestellungen) → P2.
- Schwäche des Originals: z.250 erscheint zweimal als eigene Zeile (vermutlich unterschiedliche Größe oder Drehung). **Wir gruppieren nach Zeichen-ID**, optional nach Größe.

**„Ihre Schilder“ → „Schild als Ausgangspunkt auswählen“**
- Linke Kategorien: Alle Schilder, **Leere Vorlagen**, Vorfahrtzeichen, Gefahrzeichen, Vorschriftzeichen (Verbote), Gebotszeichen, Richtzeichen, Servicezeichen, Zusatzzeichen, Wegweisung, Verkehrseinrichtungen, … (weitere abgeschnitten)
- Suche „Nach Schild suchen (Name oder ID)“
- Leere Vorlagen: z.108/110 leer (Gefälle/Steigung ohne %), z.262/263/264/265 leer (Gewicht/Achslast/Breite/Höhe), z.274 leer (Geschwindigkeit), z.279, 310 (Ortstafel), 314, 354, 333 (Pfeilwegweiser), gelbe/grüne/braune Tafeln, Fahrstreifentafeln …
- → **Wichtiger Ansatz für uns:** Parametrierte Zeichen (274-30/50/…, 262-7,5 t, Ortstafeln, Zusatzzeichen mit Text) **nicht als hunderte SVGs**, sondern als *leere Vorlage + Textfelder*. Das spart den Großteil der Katalogarbeit.

**Seitenleiste (Kategorie-Inhalte)**
- Gefahrzeichen enthält auch Baken (z.153, 158, 160, 161).
- Die Kategorie Verkehrseinrichtungen nutzt **Namen statt Nummern**: „Absperrgitter mit roten Warnleuchten“, „Querabsperrung mit roten Warnleuchten“, „Sperrpfosten rot-weiß“, „Absperrgitter“.
- Sichtbar sind auch z.501-62/-64/-71/-72 (Überleitungstafeln).

**Abgeleitete Entscheidungen**
- Datenmodell Plan: `background: 'map' | 'image' | 'blank' | 'schematic'` (unveränderlich), `settings: { signScale, fixedTextSize }`
- Luftbild: DOP-WMS nach Bundesland automatisch über den Kartenmittelpunkt wählen (Bundesland-Grenzen als kleines GeoJSON oder per BBox-Liste).
- Satellitenbild (Google): **weglassen**. Amtliche DOPs sind besser und kostenlos.
- Katalog-Schema je Zeichen: `{ id: "274", name, category, svg, widthMeters, template?: { fields: [...] } }`

**Neue offene Fragen**
- 15. Was ist „Prinzipzeichnung“? (Screenshot nach der Auswahl)
- 16. Brauchst du GPX-Import/-Export (z. B. aus GPS-Aufmaß)?
- 17. Wie sieht der Editor für eigene Schilder nach der Auswahl einer leeren Vorlage aus? (Screenshot)

### Runde 3: Export (4 neue Bilder, eines doppelt)

**Schritt 1: „Beschilderungsplan exportieren“, Exporttyp wählen**
- **Aktueller Bildschirmausschnitt**: exportiert, was sichtbar ist. Exportqualität: Niedrig | Mittel (empfohlen) | Hoch | Extra hoch (= Pixeldichte).
- **Ausgewählter Kartenbereich**: Rechteck(e) auf der Karte festlegen. Papiergröße optional („Papiergröße ignorieren“), Querformat, Maßstab. **Mehrere Bereiche ergeben ein mehrseitiges PDF.**
- Schalter „Verbesserter Export“ (vermutlich neuer Renderer mit höherer DPI; Details unbekannt).

**Schritt 1b: „Kartenbereich exportieren“ (schwebendes Panel, Karte bleibt bedienbar)**
- Liste „Bereich 1, 2, …“, je mit „Entfernen“ und eigenem Maßstab (Eingabe `1: 500`).
- Auf der Karte: gestricheltes Rechteck mit Nummer und **Drehgriff**. Die Größe ergibt sich vermutlich aus Papierformat × Maßstab.
- Buttons: „Bereich hinzufügen“, „Neu beginnen“ (entfernt alle Bereiche), „Export starten“.

**Schritt 2: „Exporteinstellungen“ (links Vorschau, rechts Einstellungen)**
- **Vorschau** als Rasterbild mit Angabe „Bildgröße: 1553 × 1098 Pixel“ und „Empfohlene Papiergröße ist A3“ (wird aus der Pixelgröße berechnet), Button „Legenden bearbeiten“.
- **Einstellungen (Checkboxen):** Koordinaten anzeigen, Nordpfeil anzeigen, Maßstab anzeigen, Logo einbeziehen, Unterschrift einbeziehen. Logo und Unterschrift werden als Bild auf der Organisationsseite hochgeladen.
- **Projektinformationen:** Projektname, Projektadresse (mehrzeilig), Name des Plans, Beschreibung (mehrzeilig). Aufklappbar: **Datum, Version, USt-IdNr., Zulassungsnummer, Firmen-E-Mail, Verantwortlicher**.
- **Seitenlayout:** Papiergröße (A4, A3, …), Querformat, „Numerischen Maßstab anzeigen (1:N)“, **Position des Schriftfeldes** (z. B. unten rechts), **Position der Legenden** (z. B. ausgeblendet).
- **„Schilderübersicht als Seite 2 einbeziehen“** (nur PDF). Quelle: Schilderübersicht des aktuellen Plans oder eine Schilderliste.
- **Buttons:** JPG herunterladen (mit Warn-Icon, vermutlich wegen Größe oder Qualität), PDF herunterladen (je mit Dropdown für Varianten), Drucken, „Speichern und Vorschau aktualisieren“ (Enter).

**Aussehen des fertigen Plans (Vorschau)**
- Karte mit Elementen, Nordpfeil oben rechts.
- **Schriftfeld** unten rechts als Tabelle: Planname, Projekt, Adresse, Koordinaten (Dezimalgrad, z. B. 52.274247, 9.847220), Maßstabsleiste mit „1:500“, Format „A4“.
- Wasserzeichen „beschilderungsplan.de“ unten links (bei uns: kein Branding, optional das eigene Firmenlogo).
- **Legende** = Liste der verwendeten Zeichen mit Namen, als Block an einer wählbaren Position.

**Abgeleitete Entscheidungen für easyvzp**
- Export **zweistufig** wie im Original: (1) Bereich und Maßstab wählen, (2) Schriftfeld und Layout mit Vorschau. Dieser Ablauf ist fachlich richtig, weil Behörden maßstäbliche Pläne verlangen.
- Technik: Für den Exportbereich rendert eine eigene OpenLayers-Karte offscreen in der Zielauflösung (Papier mm × DPI / 25,4); Ausschnitt = Papiergröße × Maßstab; Drehung = Rotation des Rechtecks. Danach jsPDF: Kartenbild als Raster, **Schriftfeld, Legende, Nordpfeil und Maßstabsleiste als Vektor** (scharf beim Druck, kleine Dateien). Mehrere Bereiche = mehrere Seiten, die Schilderübersicht als letzte Seite (Tabelle).
- Firmenstammdaten (Logo, Unterschrift, USt-IdNr., Zulassungsnummer, E-Mail, Verantwortlicher) einmal in den **Einstellungen** speichern, im Export vorbelegt → P0 als einfache Einstellungsseite, keine echte Organisationsverwaltung nötig.
- „Frühere Exporte“: Beim Export das PDF **und** den Plan-Snapshot speichern → billig, P1.
- **Risiko CORS** (siehe §8): Für den Offscreen-Export müssen alle Kacheln CORS-fähig sein, sonst ist der Canvas gesperrt → **erster technischer Prototyp**.

**Neue offene Fragen**
- 18. Welche Pflichtfelder braucht dein Schriftfeld genau? Reichen die Felder des Originals (Datum, Version, USt-IdNr., Zulassungsnummer, E-Mail, Verantwortlicher), oder fehlen z. B. Zeitraum der Maßnahme, RSA-Regelplan-Nr., Antragsteller oder Bauherr?
- 19. ~~Braucht die Legende auch Linien und Flächen?~~ → Ja, siehe Runde 5.

### Runde 4: Konto & Organisation (`/organisation`, 7 Bilder)

**Tabs:** Benutzer- und Organisationsdaten | Einstellungen | Rechnungsdaten | Abonnement | Rechnungen | Optionale Funktionen

**Benutzer- und Organisationsdaten**
- Benutzer: E-Mail (nur lesen), Name, Telefonnummer, Passwort ändern (aktuell, neu, bestätigen). Jedes Feld hat einen eigenen „aktualisieren“-Button.
- Organisation: „Noch keine Organisation. Sie können eine Organisation anlegen oder eingeladen werden.“ → Button „Organisation anlegen“.

**Einstellungen → Allgemein**
- **Standard-Startadresse**: Adresssuche, wird bei neuen Plänen vorausgewählt.
- **Freigabeeinstellungen** (nur der Admin darf sie ändern): „Alle Pläne mit allen in der Organisation teilen“, „Frühere Texte organisationsweit teilen“ (gespeicherte Text-Vorlagen).

**Einstellungen → Exporteinstellungen** (= Vorbelegung für neue Exporte)
- **Logo für Exporte**: hochladen, „Logogröße beim Export“ in %.
- **Unterschrift für Exporte**: **zeichnen** (Signatur-Pad) oder hochladen, Größe in %.
- **„Klassische Fußzeile“ vs. „Überlagerte Box“**: zwei Layouts für das Schriftfeld (Fußzeile über die ganze Breite unter der Karte vs. Box über der Karte). Ein Schalter legt den Standard fest.
- **Standard USt-IdNr., Zulassungsnummer und E-Mail im Export** (pro Produkt; bei uns gibt es nur eines).
- **Standard-Exportbeschreibung** (mehrzeilig).
- **„In neuen Exporten anzeigen“**: Nordpfeil, Koordinaten, Maßstab, Firmenlogo, Unterschrift (Logo und Unterschrift erst nach dem Hochladen wählbar).
- **„Datum für neue Exporte“**: „Heutiges Datum als Zeichnungsdatum eintragen“, „… als Revisionsdatum eintragen“ → Das Schriftfeld hat also **Zeichnungsdatum und Revisionsdatum**.

**Rechnungsdaten / Abonnement / Rechnungen:** Firma, USt-IdNr., E-Rechnung, Adresse, Rechnungs-E-Mail, Bestellnummer, Leitweg-ID, Laufzeit → **entfällt komplett** (self-hosted, keine Abrechnung).

**Abgeleitete Entscheidungen für easyvzp**
- **Eine Seite „Einstellungen“** statt sechs Tabs:
  - (a) Konto: Name, Passwort (nur falls Login, siehe offene Frage 2)
  - (b) Standards: Startadresse, Kartenhintergrund
  - (c) Export-Vorlage: Logo + Größe, Unterschrift (zeichnen/hochladen) + Größe, Firmenfelder, Standardbeschreibung, Standard-Checkboxen, Layout des Schriftfelds, Datum automatisch eintragen
- Speichern als **eine** JSON-Zeile `settings` (pro Instanz bzw. pro Organisation). Logo und Unterschrift als Datei im Volume.
- Signatur-Pad: `<canvas>` mit Pointer-Events, ~30 Zeilen, keine Library → P1.
- Schriftfeld-Layout: **MVP nur eines** (Vorschlag: „Klassische Fußzeile“, weil sie keine Karte verdeckt). Die überlagerte Box kommt später.
- Datenschutz: Die Screenshots enthalten persönliche Daten (E-Mail, Telefon). Die gehören **nicht** ins Repo, und das bleibt so.

**Neue offene Fragen**
- 20. Klassische Fußzeile oder überlagerte Box als Standard-Schriftfeld?
- 21. Was steckt im Tab „Optionale Funktionen“? (Screenshot)

### Runde 5: Zeichnen-Menü, Legende, Schild-Editor (4 Bilder)

**„Zeichnen ▾“ (vollständig, mit Tastenkürzeln)**

| Werkzeug | Kürzel | Geometrie / Bedeutung | Prio |
|---|---|---|---|
| Absperrung | Shift+A | Linie mit rot-weißem Strichstil | P0 |
| Arbeitsbereich | Shift+O | Fläche mit Stil „Arbeitsbereich“ und m²-Anzeige | P0 |
| Fahrbahnmarkierung | Shift+B | Linie (gelbe/weiße Markierung) | P1 |
| **Schilder entlang einer Linie** | Shift+S | Linie zeichnen → Zeichen (z. B. Leitbake 605, Leitkegel) im festen Abstand verteilen und entlang der Linie ausrichten | **P0** (Kernfall der RSA: Leitbaken alle x m) |
| Linie | Shift+L | Polyline frei | P0 |
| Pfeil | Shift+P | Linie mit Pfeilspitze | P0 |
| Rechteck | Shift+F | Polygon | P0 |
| Fläche | Shift+N | Polygon frei | P0 |
| Kreis | Shift+C | Kreis | P1 |
| Punkt | Shift+K | Punkt | P1 |
| Maßband | Shift+M | Linie mit Längenbeschriftung | P0 |
| Revisionswolke | Shift+R | Wolkenförmige Umrandung für Änderungen | P2 |
| Schutzplanke | Shift+U | Linie mit Schutzplanken-Stil | P1 |
| GPX-Route | Shift+G | importierte Linie | P2 |

→ **Fast alle Werkzeuge sind Linie oder Fläche mit vordefiniertem Stil.** Umsetzung: *ein* Zeichen-Interaktionstyp je Geometrie (OpenLayers `Draw`: LineString, Polygon, Circle, Point) plus eine Stil-Tabelle `tool → style`. Die Kürzel übernehmen wir, sie kosten fast nichts.

**Seitenleiste (weitere Kategorien):** Servicezeichen, Zusatzzeichen, Wegweisung, Verkehrseinrichtungen, **Sonstiges**, **Markierungen**. Kacheln mit Varianten (z. B. z.422-16, z.432-20, Wegweiser-Tafeln) haben einen Button **„Varianten anzeigen“** → im Katalog-Schema `variants: [...]` je Zeichen.

**Karte:** Auf dem Satellitenbild liegen Straßennamen als Overlay (Hybrid). Neben dem Basemap-Button gibt es ein Schieberegler-Icon (vermutlich Ebenen oder Kartendetails, nicht geklärt).

**„Legenden bearbeiten“**
- Links „Vorgeschlagene Legenden aus der Zeichnung“: **Vorgeschlagene Schilder** (alle im Plan verwendeten, auch Fahrzeug-/Sonstiges-Symbole) und **Vorgeschlagene Linien** (z. B. „Absperrung“). Ein Klick nimmt den Eintrag in die Legende auf.
- „Zur Legende hinzufügen“ (manuell): Maßband, Linie, Rechteck, Fläche, Kreis, Punkt.
- Rechts die Vorschau: Liste aus Icon und Bezeichnung, Speichern.
- Im Export erscheint die Legende als Box über dem Schriftfeld (Layout „Überlagerte Box“).
- → **Offene Frage 19 beantwortet:** Die Legende enthält Schilder **und** Linien/Flächen. Unser MVP: Die Legende wird automatisch aus den verwendeten Zeichen und Stilen erzeugt; Einträge lassen sich abwählen und umbenennen. Manuelle Zusatzeinträge kommen in P1.

**„Schild bearbeiten“ (Editor für eigene Schilder)**
- Feld „Schildname“, große Zeichenfläche (Canvas, vermutlich fabric.js) mit dem Schild.
- Rechts: Suche, Kategorie, „Ihre eigenen Schilder“ und der ganze Katalog → **Schilder lassen sich aus mehreren Elementen zusammensetzen** (Zeichen und Text übereinander).
- Werkzeuge: Ausgewähltes Element löschen, In den Vordergrund, Horizontal spiegeln, 90° drehen, In Graustufen umwandeln, Ausrichten ▾ (+ vermutlich Text hinzufügen).
- „Schild speichern“ → landet unter „Ihre eigenen Schilder“.
- → Für easyvzp: P1. Minimal = Vorlage wählen + Textfelder (siehe Runde 2). Ein voller Komposit-Editor ist P2. Das gespeicherte Ergebnis ist ein **SVG** (Vorlage-SVG + `<text>`), damit es beim Druck scharf bleibt und keine zusätzliche Bibliothek braucht.

### Runde 6: Exportiertes PDF „Vollsperrung B6“ (A4 quer, 2 Seiten, 4,7 MB)

**Aufbau**
- **Seite 1** = Karte (Satellitenbild) mit Elementen, Nordpfeil oben rechts, **Legende** (überlagerte Box: nur Schilder, keine Fahrzeuge/Container) und **Schriftfeld** (überlagerte Box: Planname | Projekt, Adresse | Standort (WGS84-Dezimalgrad) | Maßstabsleiste 0–5–10 m, Maßstab 1:750, Format A4). Wasserzeichen-Logo unten links.
- **Seite 2** = „Schilderübersicht“ als Tabelle: Bild | Name | Menge/Länge. Auch Fahrzeuge erscheinen (Pritschenwagen mit Anhänger, Bagger, 20-Fuß-Container). z.250 steht doppelt, weil eines davon ein „eigenes Schild“ ist.

**Technik (per `pdfimages`, `pdffonts`, `pdfinfo` geprüft)**
- Erzeugt mit **pdf-lib**.
- **Seite 1 ist komplett Raster**, es gibt keinen Text im PDF: die Karte als JPEG mit 1675×1184 px ≈ **143 ppi** (für den Druck schwach), darüber Schilder als einzelne PNGs, Legende und Schriftfeld ebenfalls als Bilder. Seite 2: Text echt (Helvetica), Bilder als JPEG.
- → **Hier können wir es besser machen:** Karte mit ≥ 200–300 ppi für den gewählten Maßstab, Schriftfeld, Legende, Maßstabsleiste und Nordpfeil **als Vektor/Text** (durchsuchbar, scharf, kleiner).
- Im Export landet das Google-Satellitenbild (Lizenzfrage beim Anbieter; wir nutzen ohnehin nur DOP/OSM/basemap.de).

**Großer Fund: Das PDF enthält den kompletten Plan als JSON** (PDF-Metadatenfeld `Keywords`, Präfix `SP_META:`). Das zeigt das Datenmodell des Originals, Version 1.9:
- **Schild:** `signId`, `coordinates` [lon, lat] (WGS84), `rotation` (Radiant), `sizeInMeters` bzw. `widthInMeters`/`heightInMeters`, `aspectRatio`, `layerId`, **`subSigns`** (angehängte Zusatzzeichen), Beschriftung (`isNameDisplayed`, `namePosition`, `nameOffset`, `nameRotatesWithSign`, `nameTextAlign`, `name2/3`), **`isCrossedOut`** (durchgestrichen = Zeichen ungültig, Farbe `crossOutColor`), `isGrayscale`, `isPersonalSign`.
- **Je Elementtyp ein eigenes Array:** areas, lines, arrows, fences, walls, barriers (`widthInMeters`), guardrails, rectangles, circles, points, rulers, texts, workAreas, roadMarkings, revisionClouds, **lengthBarriers** (= Schilder entlang einer Linie: `spacing: 10` m, `relativeSizePercent`, `lineColor`), gpx, layers.
- **Werkzeug-Optionen** (`lastDrawableToolSettings`): Linienbreite **in Metern**, `dashed`, `dashGap`/`dashLength`, `endDot`, **`showLength`/`showRunningLength`** (Länge an der Linie), Arbeitsbereich `drawShape` + `fillPattern`, Rechteck `rightAngle`/`specificSize`, Kreis `specificRadius`, Zaun `aboveText`, Revisionswolke rot.
- **`exportAreas`:** Rechteck in EPSG:3857 (4 Ecken), `scale`, `pageSize`, `landscape` → wird mit dem Plan gespeichert.
- **`mapView`:** zoom, center, rotation, `activeMapLayerId`, `showRoadLabels`, `showBuildingOutline` und **`basemapDeVectorThemes`** (Themen der basemap.de-Karte einzeln schaltbar: Hausnummern, Straßennamen, Gebäude, Vegetation, Gewässer …).
- Flags: `useGeoLockedTextSize` (= „Feste Textgrößen“), `nonFixedSignSizes`, `supportsMapRotation`.

**Abgeleitete Entscheidungen für easyvzp**
- **Datenmodell:** Statt 20 Arrays **eine GeoJSON-FeatureCollection** mit `properties.kind` (sign, line, area, arrow, ruler, text, signLine …) und `properties.style`. OpenLayers liest und schreibt sie direkt (`ol/format/GeoJSON`), Undo/Redo = Snapshots der Collection. Koordinaten in WGS84 wie im Original (+ `rotation` in Grad, `sizeM`).
- **Plan-JSON ins eigene PDF einbetten** (z. B. jsPDF `setProperties({ keywords })` oder als Dateianhang). Damit ist jedes PDF zugleich die Sicherungskopie und lässt sich **wieder importieren** → billig, P1.
- **Zusatzzeichen** werden als `subSigns` an ein Hauptzeichen gehängt (gemeinsam verschieben und drehen) → P1.
- **„Durchgestrichen“** (bestehendes Zeichen wird ungültig) → P1, das ist im RSA-Alltag häufig.
- Linien mit **Längenanzeige** (`showLength`) → P0, das ist nur ein Label.
- Exportbereiche **mit dem Plan speichern** (nicht nur temporär).

### Runde 7: „Schilder entlang einer Linie“ (4 Bilder)

**Ablauf**
1. Zeichnen ▾ → „Schilder entlang einer Linie“ öffnet den Dialog **„Schild für die Linie wählen“**: links Kategorien (inkl. „Ihre eigenen Schilder“), Suche nach Name oder ID, Raster mit Zeichen. Vorausgewählt ist die Kategorie *Verkehrseinrichtungen*: Warnleuchte gelb, Leitbake rechts/links mit gelber Warnleuchte, Absperrschranke 600-30/-31/-32/-34/-60 mit gelben Warnleuchten, Absperrgitter mit gelben Warnleuchten.
2. Rechts die Detailansicht des gewählten Zeichens: Vorschau, Name, **Farbe** (der Verbindungslinie, Standard „Rot“), **„Größe jedes Schildes (m)“** (z. B. 20,14 mit −/+), **„Abstand zwischen Schildern (m)“** (Standard 10; Hilfetext: „Der Abstand ist die freie Lücke zwischen den Schildern. 0 platziert sie Kante an Kante.“) → „Zeichnen starten“.
3. Zeichenmodus: Hinweisbox „So zeichnen Sie: Klicken Sie, um die Linie zu zeichnen. Zum Abschließen doppelklicken oder Enter drücken.“ mit Schalter **„Mehrere zeichnen“** (Werkzeug bleibt nach dem Abschluss aktiv). Der Button „Zeichnen“ wird rot und bekommt ein ✕ zum Abbrechen.
4. Ergebnis: rot gestrichelte Polyline, die Zeichen werden **entlang jedes Segments ausgerichtet** und im Abstand verteilt, auch um Ecken herum. Das Seitenpanel bleibt offen (Schild wechseln, Farbe, Größe, Abstand) → Änderungen gelten vermutlich live für die gewählte Linie.

**Beobachtung:** „Größe 20,14 m“ für ein Absperrgitter (real ca. 2–3,5 m) bestätigt, dass Symbole **bewusst überzeichnet** werden. Die Größe ist ein Darstellungswert in Kartenmetern, keine reale Abmessung.

**Umsetzung easyvzp (P0)**
- Ein Feature `kind: "signLine"` mit Geometrie LineString und `properties: { signId, sizeM, gapM, color }`. Die einzelnen Zeichen werden **nicht gespeichert**, sondern beim Rendern berechnet → Linie bearbeiten = Zeichen wandern automatisch mit.
- Reine Funktion `placeAlongLine(coords, sizeM, gapM) → [{ x, y, rotation }]`: die Linie in Metern ablaufen (EPSG:3857 bzw. Turf-Distanzen), alle `sizeM + gapM` ein Zeichen in die Mitte des Abschnitts setzen, Rotation = Richtung des Segments. **Bekommt einen Unit-Test** (gerade Linie, Ecke, Linie kürzer als ein Zeichen, Abstand 0).
- Schilderübersicht: zählt die berechneten Zeichen einer `signLine` mit (Menge) und gibt zusätzlich die Länge aus → erklärt die Spalte „Menge / Länge“.
- Hinweisbox, „Mehrere zeichnen“, Enter/Doppelklick zum Abschließen und Esc zum Abbrechen gelten **für alle** Zeichenwerkzeuge (eine gemeinsame Komponente).

### Runde 8: Auswahl, Zeichenwerkzeuge, Text, Projekte, Hintergründe, Export-Details (27 Bilder, Nr. 31–57)

**Ausgewähltes Schild auf der Karte (31, 40, 54)**
- Gestrichelter Auswahlrahmen mit 4 runden Griffen: **Drehen** (oben links), **⋮-Menü** (oben rechts), **Verschieben** (unten links), **Skalieren** (unten rechts). Ein kleiner Reiter links am Rahmen (Funktion unklar, vermutlich Zusatzzeichen auf-/zuklappen).
- **Zusatzzeichen** (z. B. z.1028-30 „Baustellenfahrzeuge frei“) hängen direkt unter dem Hauptzeichen und haben **eigene Griffe** → Gruppe aus Haupt- und Zusatzzeichen, die einzeln bearbeitbar bleibt (`subSigns`).
- Bei einer Auswahl erscheinen oben rechts auf der Karte: **„Auswahl bearbeiten“**, **„Auswahl als Vorlage speichern“**, **„Auswahl löschen“**.
- Kategorie Zusatzzeichen enthält u. a. z.1026-61/-62/-63 (E-Bikes frei), z.1028-30 (Baustellenfahrzeuge frei), z.1028-31 (bis Baustelle frei), z.1028-32 (Anlieger bis Baustelle frei).

**Ausgewählte Fläche/Rechteck: Eigenschaften-Panel (43)**
- Kopfzeile: **Kopieren · Markieren · Sperren · Löschen** (Sperren = Element gegen Verschieben schützen; „Markieren“ vermutlich Hervorheben/Mehrfachauswahl).
- **Verschieben: „Strg gedrückt halten“** → Flächen werden nur mit Strg verschoben (schützt vor versehentlichem Verschieben beim Klicken).
- Farbe, **Füllung: Keine / Einfarbig / Schraffur**, Linienfarbe, **Linienabstand** (der Schraffur: Normal …), **Breite (m)** der Kontur.
- Schalter: **Seitenlängen** anzeigen (Beschriftung an jeder Kante, z. B. 4,84 m / 10,59 m), **Fläche** (m²).
- **„Volumen berechnen“** und **„Material“** (Aushub/Material, z. B. für Aufgrabungen) → P2.

**Zeichenwerkzeuge: gemeinsames Bedienkonzept (34, 35, 38, 45)**
- Hinweisbox „So zeichnen Sie“ je Werkzeug mit Schaltern **Winkel sperren**, **Mehrere zeichnen**, **An Linien einrasten** (Snapping) und Tastenhinweisen: **Doppelklick: beenden**, **Eingabe/Leertaste: beenden**, **Umschalttaste: in 15°-Schritten sperren**, Button „Beenden“.
- **Exakte Eingabe unten:** Felder **Winkel (°)** und **Länge (m)** + ✓ (und Rückgängig für den letzten Punkt) → Segmente CAD-artig mit genauen Maßen zeichnen.
- Rechts ein Panel „Einstellungen“, z. B. **Breite (m)** (Maßband 0,323 m, Absperrung 0,431 m) mit dem Hinweis „Der Standardwert ist normalerweise ausreichend.“
- **Maßband**: Linie mit Endstrichen und Längenbeschriftung („20,8 m“).
- **Absperrung**: dicke rot-weiß gestrichelte Linie, Ecken per Klick.
- **Rechteck** (Dialog „Rechteckeinstellungen auswählen“): Farbe, Füllung, Linienfarbe, Linienabstand, **Rechtwinklig**, **Größe angeben** → Seite 1 (m), Seite 2 (m), dann „einmal auf die Karte klicken, um das Rechteck zu platzieren“.

**Ausgewählte Schilderlinie (53)**
- Kopf: **Fortsetzen** (Linie verlängern), Kopieren, Löschen.
- Farbe, Größe jedes Schildes (±), Abstand (±), **„Linie anzeigen“** (Verbindungslinie ein/aus), **Drehregler −180° … 180°** (Drehung der Zeichen relativ zur Linie). → Bestätigt: Werte sind nachträglich live änderbar.

**Text (46, 50)**
- Panel: **Fett/Kursiv/Unterstrichen**, mehrzeiliges Textfeld (Enter = Zeilenumbruch), **Textfarbe**, **Hintergrundfarbe** (Standard Weiß), **„Mit schwarzem Rand“**.
- Zwei Wege: **„Text platzieren“** (Position auf der Karte wählen) oder **„Text hinzufügen“** (in der Kartenmitte einfügen).
- **„Frühere Texte“** mit Suche (wiederverwendbare Textbausteine).

**Projekte & Pläne (42, 48, 51, 52)**
- **⋮-Menü Plan:** Mit Externen teilen · Umbenennen · Kopieren · Sicherungskopie herunterladen · Verschieben (in anderes Projekt) · Archivieren · Löschen.
- **⋮-Menü Projekt:** Projekt umbenennen · Sicherungskopie herunterladen · **Sicherungskopie hochladen** · Projekt archivieren · Projekt löschen.
- **Archiv** und **Papierkorb** als eigene Ansichten im Projektdialog (Reiter „Zurück zu Projekten / Archiv anzeigen / Papierkorb anzeigen“, jeweils mit Suche). Archivierte Projekte lassen sich mit einem Icon wiederherstellen.

**Hintergründe (32, 33, 39, 41, 55, 56, 57)**
- **Weißer Hintergrund:** „weiße, maßstäbliche Zeichenfläche mit den angegebenen Maßen“ → **Breite (m)**, **Länge (m)**.
- **Eigener Hintergrund:** Ablagefeld „PDF oder Bild hier ablegen oder klicken“.
- **Prinzipzeichnung** = **Generator für schematische Straßen**, „für allgemeine Beschilderungspläne, die für mehrere verschiedene Straßen gelten“:
  - Schnellauswahl: Innerortsstraße, Landstraße, 2+1-Straße, Autobahn, Einmündung (T), Kreuzung, Kreisverkehr, Autobahnrampe, Kurve.
  - Straßentyp: Gerade Straße, Einmündung, Kreuzung, Kreisverkehr, Rampe, Kurve.
  - Fahrbahn: Anzahl Fahrstreifen (z. B. 2-streifig), Einbahnstraße, Mitteltrennung (z. B. Leitlinie gestrichelt).
  - Seitenbereiche (beidseitig gleich oder getrennt, Reihenfolge per Pfeilen): Seitenstreifen, Radfahrstreifen, Parkstreifen, Busbucht, Schutzplanke, Grünstreifen, Radweg, Gehweg.
  - Details: Streckenlänge Kurz 60 m / Standard 100 m / Lang 160 m; Fußgängerüberweg, Richtungspfeile, Bezeichnungen anzeigen.
  - Live-Vorschau mit Maßen (~116 m × 65 m) → „Als Hintergrund verwenden“.
- **„Einfacher Stadtplan“** (41) = graue, schlichte Vektorkarte (ähnlich basemap.de grau).
- Kompakt-Modus der Seitenleiste (32, 40): **3 Spalten**, Kategorien als **Dropdown „Kategorie auswählen“**, Suche „Zeichen oder **Planreferenz** suchen“.

**Export-Details (36, 37, 44, 47, 49)**
- Schritt 1 „Ausgewählter Kartenbereich“: Papiergröße (optional), Querformat, **Maßstab (optional) `1: ___`** („Geben Sie z. B. 200 ein, um eine Exportbox im Maßstab 1:200 zu platzieren“), Exportqualität; Hinweis „Einstellungen nach dem Erstellen wählbar“; Button **„Bereich auf Karte auswählen“** (Enter).
- Aufgeklappte Felder: **Zeichnungsdatum** (Datumsauswahl), **Version**, **Revisionsdatum**, USt-IdNr., Zulassungsnummer, **Verantwortlich** (Freitext), E-Mail.
- **Position der Legenden:** u. a. „Links vom Schriftfeld“ (neben „Ausgeblendet“).
- Download-Dropdowns (JPG/PDF): Herunterladen · Herunterladen und Speicherort wählen · An meine E-Mail senden (entfällt bei uns).
- **Frühere Exporte:** Tabelle Datum · Exporttyp · Einstellungen (Chips: Koordinaten, Nordpfeil, Maßstab, Verbesserter Export) · Aktionen: **auf Karte zeigen**, **Einstellungen erneut öffnen**, **↺ wiederherstellen/neu exportieren**, JPG, PDF.

**Abgeleitete Entscheidungen für easyvzp**
- **Auswahl-Griffe** wie beschrieben (Drehen, Verschieben, Skalieren, ⋮-Menü) als eigene OpenLayers-Overlay-Griffe; Linien und Flächen über `ol/interaction/Modify` (Eckpunkte) + Translate.
- **Ein gemeinsamer Zeichen-Controller** für alle Werkzeuge: Hinweisbox, Mehrere zeichnen, **Shift = 15°-Raster**, **Winkel sperren**, **Einrasten an Linien** (`ol/interaction/Snap`), **Winkel/Länge-Eingabe**, Enter/Leertaste/Doppelklick beenden, Esc abbrechen. → P0, weil das die Bedienqualität ausmacht.
- **Füllungen** Keine/Einfarbig/Schraffur (Schraffur als Canvas-Pattern, im PDF als Vektor-Linien) → P0.
- **Seitenlängen/Fläche** als Schalter pro Fläche → P0.
- **Text-Panel** mit B/I/U, Farbe, Hintergrund, Rand und „Frühere Texte“ → P0 (Textvorlagen P1).
- **Element sperren** und „Verschieben nur mit Strg“ für Flächen → P1 (wenig Aufwand, verhindert Fehlbedienung).
- **Plan- und Projektmenüs** wie im Original, „Mit Externen teilen“ = Lese-Link (P1). „Verschieben“ in anderes Projekt → P0 (trivial).
- **Weißer Hintergrund mit Breite × Länge** → P1 (lokales Koordinatensystem in Metern statt Karte).
- **Prinzipzeichnung** → **P2**: großer eigener Generator. Später als parametrische SVG/GeoJSON-Erzeugung (Querschnitt aus Streifen + Typ). Nicht im MVP.
- **Volumen/Material** → P2 bzw. weglassen.
- **Frühere Exporte** inkl. „auf Karte zeigen“ und „Einstellungen erneut öffnen“ → P1 (wir speichern Exportparameter + Plan-Snapshot).

### Runde 9: Hinweise vom Nutzer (ohne Bilder)

| Thema | Original | Entscheidung easyvzp |
|---|---|---|
| **Zusatzzeichen anhängen** | Ziehen/Anhängen auf der Karte funktioniert laut Nutzer **sehr schlecht** | Zusatzzeichen werden **im Schild-Panel** verwaltet: ein ausgewähltes **Hauptschild** (z. B. Z 250) bekommt die Liste „Zusatzzeichen“ mit **„+ Zusatzzeichen hinzufügen“** (öffnet den Katalog, gefiltert auf Zusatzzeichen, z. B. „Baustellenfahrzeuge frei“), Reihenfolge per Pfeilen, Entfernen per ✕. Darstellung: gestapelt unter dem Hauptschild, gemeinsam verschieben, drehen und skalieren. Datenmodell: `properties.subSigns: [signId, …]` am Hauptschild. Die Schilderübersicht zählt Zusatzzeichen einzeln. → **P0** (häufiger Fall, im Original eine Schwachstelle). |
| **Linien/Absperrungen auswählen** | Linien lassen sich **nicht auswählen**; beim Überfahren mit der Maus erscheint nur ein blauer Kreis zum Verschieben | Linien sind **wie Flächen anklickbar** (breitere unsichtbare Trefferzone) und öffnen ein Eigenschaften-Panel: Farbe, Breite (m), gestrichelt, Länge anzeigen, Kopieren/Sperren/Löschen; Eckpunkte über Griffe verschieben, Punkt einfügen/entfernen (`ol/interaction/Modify`). Der Hover-Kreis zum Verschieben bleibt als Abkürzung. → **P0**. |

**Noch offen (Rest, optional):** Inhalt des **⋮-Menüs eines ausgewählten Schildes**, Panel **„Auswahl bearbeiten“**, Bedeutung von „Markieren“, Dialog „Mit Externen teilen“, KI-Dialog, ein fertig exportiertes PDF (gern als Datei), ⋮-Menüs von Plan und Projekt, Prinzipzeichnung, Schieberegler-Icon neben dem Basemap-Button, Tab „Optionale Funktionen“.

## 11. Fehlende Screenshots (nach Priorität für das MVP)

Ergebnis der Durchsicht aller 30 Screenshots und des PDFs. Reihenfolge = Wichtigkeit für die Umsetzung.

> **Stand nach Runde 8 (57 Bilder):** Erledigt sind 1 (teilweise), 2, 3, 4, 6 (teilweise), 7 (teilweise), 10, 12, 13, 14, 16, 17, 19, 20, 21 (ohne Kalibrierung), 24. **Weiterhin offen:** ⋮-Menü eines ausgewählten Schildes, Panel „Auswahl bearbeiten“, Anhängen eines Zusatzzeichens, ausgewählte Linie/Absperrung, Rechtsklick (5), Regelplan-Suche (8), Varianten (9), Seitenleiste unten (11), Klassische Fußzeile (15), Freigabe „Mit Externen teilen“ + Nur-Lesen-Ansicht (18), Maßstab-Kalibrierung (21), Schieberegler-Icon (22), Eigene Hintergrundkarten/Bilder (23), Rest F.

**A. Kern-Editor (wird zuerst gebaut)**
1. **Ein ausgewähltes Schild auf der Karte**: Griffe (Drehen/Skalieren), Eigenschaften-Panel oder Kontextmenü (Größe, Drehung, Spiegeln, Name anzeigen, Zusatzzeichen anhängen, Durchstreichen, Graustufen, Ebene, Duplizieren, Löschen). Bisher nicht gesehen.
2. **Ausgewählte Linie oder Fläche** (z. B. Arbeitsbereich, Absperrung): Eigenschaften wie Farbe, Breite, gestrichelt, Länge anzeigen, Füllmuster, m²-Anzeige.
3. **„Text hinzufügen“**: der gesetzte Text und seine Eigenschaften (Farbe, Größe, Hintergrund, „Text als Vorlage speichern“).
4. **Maßband, Arbeitsbereich und Absperrung gezeichnet** (je ein Bild: wie sehen Beschriftung und Muster aus).
5. **Rechtsklick auf die Karte bzw. auf ein Element** (falls es ein Kontextmenü gibt).
6. **Mehrfachauswahl** (Auswahlrahmen) und die Aktionen dazu, inklusive „Als Vorlage speichern“ (Baustellenaufbau) und „Schilderkombination speichern“.
7. **Ein Zusatzzeichen, das an ein Hauptzeichen angehängt ist** (wie wird angehängt, wie sieht es aus).

**B. Katalog / Seitenleiste**
8. **Suche nach einem Regelplan** (z. B. „B I/5“ oder „Baustellenampel“ ins Suchfeld) und das Archiv-Icon rechts im Suchfeld (Zeichenpakete).
9. **„Varianten anzeigen“** aufgeklappt (z. B. bei z.422).
10. **Ansicht „Häufig verwendet“** und der Schalter **„Kompakt“** eingeschaltet.
11. Die Seitenleiste ganz nach unten gescrollt (letzte Kategorien unter „Markierungen“ und unter „Verkehrseinrichtungen“: Inhalte von *Sonstiges* und *Markierungen*).

**C. Export (Details)**
12. Export Schritt 1 **nach unten gescrollt**: Optionen bei „Ausgewählter Kartenbereich“ (Papiergröße, Maßstab-Auswahl, welche Werte).
13. Aufgeklappt: **„Datum, Version, USt-IdNr., Zulassungsnummer, Firmen-E-Mail und Verantwortlicher“**.
14. Dropdowns geöffnet: **Position des Schriftfeldes**, **Position der Legenden**, **Exportqualität**, die Pfeile neben **JPG/PDF herunterladen**.
15. Ein Export mit **„Klassische Fußzeile“** (Vorschau reicht).
16. **„Frühere Exporte“**-Dialog.

**D. Projekte & Pläne**
17. **⋮-Menü eines Plans** und **⋮-Menü eines Projekts**.
18. **Freigabe-Dialog** (Personen-Icon am Projekt) und **„Link mit Lesezugriff abrufen“** + die geöffnete Nur-Lesen-Ansicht.
19. **Archiv** und **Papierkorb** geöffnet.

**E. Hintergründe & Karte**
20. **„Prinzipzeichnung“** gewählt (Plan erstellen → Editor danach).
21. **„Eigener Hintergrund (PDF/Bild)“** + Kalibrierung „Maßstab festlegen“.
22. **Schieberegler-Icon** neben dem Basemap-Button (Bild 10/26) geöffnet.
23. **„Eigene Hintergrundkarten“** und **„Bilder auf der Karte“** geöffnet.
24. **„Einfacher Stadtplan“** als Hintergrund (vermutlich basemap.de).

**F. Rest (P2, nur bei Gelegenheit)**
25. „Standard-Schildergröße“-Dialog.
26. „Schilderlisten öffnen“.
27. KI-Entwurf-Dialog.
28. Schild-Editor: unterer Teil (Text hinzufügen, „Ausrichten ▾“).
29. Tab „Optionale Funktionen“.

## 12. Weitere offene Fragen (ohne weitere Screenshots)

**Betrieb & Technik**
- 22. **Wo läuft die App?** (eigener Server/VPS, NAS, Raspberry Pi → dann brauchen wir auch ein ARM-Image)
- 23. **HTTPS/Domain:** Hast du schon einen Reverse-Proxy (Traefik, Caddy, Nginx Proxy Manager), oder soll das Compose-File einen mitbringen?
- 24. **Backups:** Reicht „Volume sichern“ (SQLite + Dateien), oder soll die App selbst einen Komplett-Export (ZIP aller Pläne) anbieten?
- 25. **Updates:** Fertiges Docker-Image über GitHub Container Registry (gebaut per GitHub Actions) oder lokal selbst bauen?
- 26. **Speichern:** Automatisch speichern (wie im Original, dort gibt es keinen Speichern-Button) oder manuell? Vorschlag: Autosave + Undo.
- 27. **Gleichzeitiges Bearbeiten:** Bearbeiten mehrere Personen denselben Plan zur gleichen Zeit? Wenn nein: einfacher Schutz („Plan wird gerade von X bearbeitet“) statt Echtzeit-Zusammenarbeit.
- 28. **Datenschutz bei externen Diensten:** Kacheln und Adresssuche laufen über fremde Server (BKG, Länder, OSM/Nominatim), die damit den Planungsort sehen. Ist das ok, oder soll alles über den eigenen Server laufen (Proxy und Cache, eventuell eigener Geocoder)?
- 29. **Browser:** Reichen Chrome/Edge (wie im Original), oder muss Firefox/Safari voll unterstützt werden?
- 30. **E-Mail-Versand** (Lese-Link per Mail, Passwort vergessen): gewünscht? Dann wird ein SMTP-Zugang nötig.

**Fachliches**
- 31. **Koordinaten im Schriftfeld:** WGS84 dezimal (wie im Original) oder **UTM 32 (ETRS89, EPSG:25832)**, wie es viele Behörden verlangen? Oder beides?
- 32. **Maßstäbe und Papierformate:** Welche brauchst du? Vorschlag: 1:100, 1:200, 1:250, 1:500, 1:750, 1:1000, 1:2000; A4–A0. Druckst du auch auf einem Plotter?
- 33. **Regelpläne:** Welche RSA-21-Regelpläne brauchst du am häufigsten (Teil B innerorts, C Landstraße, D Autobahn)? Daraus bauen wir die ersten Zeichenpakete.
- 34. **Symbole ohne amtliche Vorlage** (Bagger, Pritschenwagen, Container, Kran, Hubarbeitsbühne, Baustellenampel …): Welche brauchst du? Die müssen wir selbst zeichnen (oder frei lizenzierte nutzen).
- 35. **Revisionen:** Braucht das Schriftfeld eine **Revisionstabelle** (Index, Datum, Änderung), oder reicht „Revisionsdatum“?
- 36. **Antrag/Begleitdokumente:** Sollen neben dem Plan weitere Angaben erfasst werden (Zeitraum der Maßnahme, Arbeitszeiten, Ansprechpartner vor Ort, Bauherr)? Das hängt mit Frage 8 und 18 zusammen.
- 37. **Beschriftung an Schildern** (Name oder Nummer am Schild im Plan anzeigen, wie `isNameDisplayed` im Original): nötig?
- 38. **Farbdruck oder Schwarzweiß:** Muss der Plan auch in Graustufen gut lesbar sein (Option „Graustufen-Export“)?

**Migration & Sonstiges**
- 39. **Import aus beschilderungsplan.de:** Deren PDFs enthalten den kompletten Plan als JSON (siehe Runde 6). Sollen wir einen Import bauen, damit du bestehende Pläne übernehmen kannst? (Das sind deine eigenen Daten; die `signId`s müssten wir auf unseren Katalog abbilden.)
- 40. **Projektlizenz/Sichtbarkeit:** Bleibt easyvzp privat, oder soll es Open Source werden? Das beeinflusst die Lizenzprüfung der Schilder-SVGs und Kartendaten.
- 41. **Name und Logo:** Bleibt es bei „easyvzp“? Gibt es ein eigenes Logo bzw. Farben?

## 13. Entscheidungen (Antworten vom 2026-12-03)

| Frage | Entscheidung | Folge für die Umsetzung |
|---|---|---|
| 22 Hosting | Self-hosted durch den Nutzer, normaler `docker compose`-Stack, darf ressourcenhungrig sein | Kein ARM-Zwang. Mehrere Container sind ok (z. B. App, Tile-Server, Geocoder). |
| 23 Reverse-Proxy | Entscheidet der Nutzer; muss mit z. B. Traefik funktionieren | App lauscht per HTTP auf einem Port. Beispiel-Labels für Traefik im README, Option `TRUST_PROXY`. Kein eigener Proxy im Stack. |
| 24 Daten | Alles im Docker-Volume | SQLite + Uploads + Kartendaten in benannten Volumes. Kein Backup-Feature in der App. |
| 26 Speichern | **Autosave nach jeder Bearbeitung** | Jede Aktion (Schild setzen, verschieben …) → `PUT /plans/:id` (entprellt, ~500 ms). Ein Statusanzeiger „gespeichert / speichert …“. |
| 27 Mehrbenutzer | **Nur eine Person bearbeitet einen Plan gleichzeitig** | Bearbeitungssperre (Lock mit Ablauf, z. B. Heartbeat alle 30 s). Andere Nutzer sehen den Plan nur lesend mit dem Hinweis „wird gerade von X bearbeitet“. |
| 28 Datenschutz | **Möglichst keine Daten an fremde Server** | Kartengrundlage **lokal** (siehe unten). Luftbilder und Adresssuche nur über den eigenen Server (Proxy/Cache), nie direkt vom Browser. |
| 29 Browser | Chrome, Firefox, Safari | Mit Playwright in allen drei Engines testen (Chromium, Firefox, WebKit). |
| 30 E-Mail | Nicht nötig | Kein SMTP. Passwort-Reset durch den Admin. |
| 31 Koordinaten | **UTM 32 (ETRS89 / EPSG:25832)** im Schriftfeld | proj4-Definition für 25832 (OpenLayers `register(proj4)`); Anzeige als Ost-/Nordwert in Metern. |
| 32 Formate/Maßstab | Papierformate **ab A4 aufwärts** (A4, A3, A2, A1, A0), **Maßstab frei als Zahl eingeben** | Eingabe `1 : [___]` mit Validierung (z. B. 50–10 000). Größere Formate = große Rasterbilder → serverseitiges Rendern oder Kacheln prüfen (siehe Risiken). |
| 35 Revisionen | **Revisionstabelle im Schriftfeld: ja** | Im Plan: `revisions: [{ index, date, text, author }]`; das Schriftfeld zeigt die letzten n Einträge. |
| 36 Zusatzangaben | **Zeitraum der Maßnahme: ja** | Plan-Metadaten: `period: { from, to }`, eventuell Arbeitszeiten; erscheinen im Schriftfeld. |
| 37 Beschriftung | **Beschriftung an Schildern: soll möglich sein** | `label`, `labelPosition`, `labelVisible` je Schild-Feature (ähnlich `isNameDisplayed` im Original). |

### Lokale Kartendaten (aus Frage 28) – Vorschlag

Die „OSM-API“ (api.openstreetmap.org) ist zum Editieren gedacht und erlaubt keinen Massen-Download. Der übliche Weg:

1. **OSM-Extrakt** von Geofabrik herunterladen (Deutschland oder ein Bundesland, `.osm.pbf`) – einmalig beim Setup und dann z. B. monatlich.
2. Daraus **Vektorkacheln** bauen (z. B. *Planetiler* → eine **PMTiles**-Datei) und vom eigenen Server ausliefern. Stil: eigener, schlichter OpenMapTiles-kompatibler Stil.
3. **Adresssuche lokal**: *Photon* oder *Nominatim* mit demselben Extrakt als eigener Container.
4. **Luftbilder (DOP)** lassen sich nicht sinnvoll komplett vorladen (Terabytes). Sie laufen über einen **Proxy mit Cache** auf dem eigenen Server: Der Browser fragt nur den eigenen Server, der Landesdienst sieht nur die Server-IP und die angefragten Kacheln. Das ist ein Kompromiss, deshalb ist er abschaltbar.
5. **basemap.de** (BKG) genauso über den Proxy/Cache oder als Alternative zur OSM-Karte.

Größenordnung (noch zu verifizieren): Deutschland-PBF ≈ 4–5 GB, daraus PMTiles mehrere GB, Geocoder-Index ebenfalls mehrere GB; der erste Import dauert je nach Hardware Stunden. Für ein einzelnes Bundesland deutlich weniger.

### Antworten vom 2026-12-03 (zweite Runde)

| Frage | Entscheidung | Folge für die Umsetzung |
|---|---|---|
| 1 Mandanten | **Eine Firma pro Instanz** | Keine Organisationen/Mandanten im Datenmodell. Firmenstammdaten (Logo, Unterschrift, USt-IdNr. …) = **Instanz-Einstellungen**. |
| 2 Login | **Benutzerkonten mit Login + Admin-Konten** | Rollen `user` und `admin`. Der Admin legt Nutzer an und setzt Passwörter zurück (kein SMTP). Sessions per Cookie (httpOnly, SameSite=Lax), Passwort-Hash mit argon2/bcrypt. Erster Admin beim ersten Start über Umgebungsvariablen oder Setup-Seite. |
| 2 Admin | **Übersicht über alle Projekte + alte Projekte bereinigen** | Admin-Seite: Tabelle aller Projekte/Pläne (Besitzer, zuletzt geändert, Größe), Filter „älter als X Monate“, Massenaktion archivieren/löschen, Papierkorb endgültig leeren. Sperren anderer aufheben (→ beantwortet 45 vermutlich mit „ja, Admin darf“). |
| 4 / 42 Kartenumfang | **Deutschlandweit** | Deutschland-Extrakt von Geofabrik, Vektorkacheln und Geocoder für ganz DE → Ressourcen einplanen (siehe Größenordnung oben). Alle 16 DOP-Dienste nötig. |
| 39 Import | **Nicht nötig** (bewusst keine Abwerbung) | Kein Import-Feature. Das Datenmodell des Originals dient nur als Orientierung. |

**DOP-Dienste der fehlenden Länder (Kandidaten, Erreichbarkeit noch per `GetCapabilities` prüfen; aus dieser Sitzung nicht erreichbar):**
- NRW: `https://www.wms.nrw.de/geobasis/wms_nw_dop` (Layer `nw_dop_rgb` bzw. `nw_dop_col`)
- Hessen: über geoportal.hessen.de (Layer `he_dop_rgb`; Basis-URL noch offen)
- Sachsen-Anhalt: `https://www.geodatenportal.sachsen-anhalt.de/wss/service/ST_LVermGeo_DOP_WMS_OpenData/guest` (Layer `lsa_lvermgeo_dop20_2`)
- Mecklenburg-Vorpommern: Layer `mv_dop` (alte URL `http://www.geodaten-mv.de/dienste/adv_dop`, vermutlich veraltet)
- Thüringen: Layer `th_dop` (URL noch offen, Einstieg geoportal-th.de)
- Fallback für Lücken: **basemap.de** bzw. die OSM-Karte; Luftbild ist dort dann nicht verfügbar.

### Antworten vom 2026-12-03 (dritte Runde)

| Thema | Entscheidung | Folge für die Umsetzung |
|---|---|---|
| Unterschrift | **Pro Nutzer**, weil nur Personen mit **MVAS-99-Schulung** Pläne erstellen sollen | Unterschrift (zeichnen/hochladen) liegt im **Nutzerprofil**, nicht in den Instanz-Einstellungen. Im Schriftfeld erscheinen Name und Unterschrift der verantwortlichen Person. Logo, USt-IdNr. und Zulassungsnummer bleiben Firmendaten. |
| Kartendaten | **Nicht lokal vorhalten, sondern auf Abruf** (ersetzt den Vorschlag „OSM-Extrakt lokal“) | **Kein** Geofabrik-Import, kein Planetiler, kein eigener Geocoder → der Stack wird deutlich kleiner. Kacheln, Luftbilder und Adresssuche werden **auf Abruf über den eigenen Server** geholt (Proxy). Der Browser spricht weiterhin nur mit dem eigenen Server; die Anbieter sehen nur die Server-IP und die angefragten Ausschnitte. |
| 48 Sichtbarkeit | **Alle Nutzer sehen alle Projekte** | Keine Freigabe-Einstellungen pro Projekt nötig (entfällt: „Mit Kollegen teilen“). Bearbeiten darf jeder, immer nur einer gleichzeitig (Lock). |

**Kartenquellen „auf Abruf“ (Vorschlag)**
- **Grundkarte:** **basemap.de Vektor** (BKG, deutschlandweit, CC BY 4.0, ohne Schlüssel) über den Server-Proxy. Die OSM-Standardkacheln (`tile.openstreetmap.org`) sind laut deren Nutzungsrichtlinie nicht für Anwendungen mit viel Verkehr gedacht, deshalb nur als Alternative (oder OpenFreeMap).
- **Luftbild:** DOP-WMS des jeweiligen Landes über den Server-Proxy (Liste in §4 und §13).
- **Adresssuche:** Nominatim über den Server-Proxy. Deren Richtlinie verlangt max. 1 Anfrage/s, einen eigenen User-Agent und kein Autocomplete bei jedem Tastendruck → Suche erst bei Enter bzw. nach einer Pause. Alternative mit Schlüssel: BKG-Geokodierungsdienst (kostenpflichtig für Private).
- **Cache:** Ein kurzer HTTP-Cache im Proxy (z. B. Tage, Größe begrenzt) entlastet die Dienste und beschleunigt den Export, ist aber kein „Vorhalten“. → Frage 49.
- Folge für die Fragen 42 und 44: Diese entfallen, weil es keinen Datenimport gibt.

### Antworten vom 2026-12-03 (vierte Runde)

| Frage | Entscheidung | Folge für die Umsetzung |
|---|---|---|
| 49 Cache | **Zwischenspeichern erlaubt, auch großzügig im Umkreis** | Kachel-Cache im Volume (LRU, Größe per `TILE_CACHE_MAX_GB`). Beim Öffnen eines Plans **Vorab-Laden im Umkreis** (Radius per `TILE_PREFETCH_RADIUS_M`, Vorschlag 1000 m, Zoomstufen bis zur Druckauflösung). Gedrosselt (z. B. max. 4 Anfragen gleichzeitig pro Anbieter), damit die Landesdienste nicht überlastet werden. |
| 50 MVAS | **Kein Nachweis im Profil, keine Sperre.** Nur ein **Hinweis für Admins**, dass nur befähigte Personen Pläne bearbeiten sollen | Hinweistext in der Nutzerverwaltung („Nur Personen mit MVAS-99-Schulung sollen Pläne bearbeiten“). Keine Logik. |
| 51 Unterschrift | **Die verantwortliche Person** | Im Plan ein Feld **„Verantwortlich“** = Auswahl eines Nutzers. Das Schriftfeld zeigt dessen Name und Unterschrift, unabhängig davon, wer exportiert. |
| 25 Updates | **Fertiges Image über GitHub Packages (GHCR)** | GitHub-Actions-Workflow: Image bauen und nach `ghcr.io/vionyt/easyvzp` pushen (Tags `latest` + Version). `docker-compose.yml` zeigt auf dieses Image. |
| 46 Revisionen | **Von Hand** | Button „Revision hinzufügen“ (Index automatisch hochzählen, Datum vorbelegt, Text frei). |

### Empfehlung Druckauflösung (zu Frage 47)

**Kernidee:** Nur der **Kartenhintergrund** ist ein Rasterbild. Schilder, Linien, Texte, Schriftfeld, Legende und Maßstab kommen als **Vektor** ins PDF und sind damit bei jeder Größe und auf jedem Plotter scharf. Die Auflösung betrifft also nur das Hintergrundbild.

**Physikalische Grenze beim Luftbild:** DOP20 hat 20 cm pro Pixel am Boden. Auf Papier im Maßstab 1:N entspricht ein Bodenpixel 200/N mm → mehr Detail als **≈ 0,127 × N dpi** gibt das Luftbild gar nicht her:

| Maßstab | echte Luftbild-Auflösung auf Papier |
|---|---|
| 1:250 | ≈ 32 dpi |
| 1:500 | ≈ 64 dpi |
| 1:1000 | ≈ 127 dpi |
| 1:2000 | ≈ 254 dpi |

Höhere Werte vergrößern bei den typischen Maßstäben (1:250–1:1000) nur die Datei, nicht die Schärfe. Bei der Vektorkarte (basemap.de) lohnt eine höhere Auflösung dagegen, weil Linien und Schrift sauber neu gezeichnet werden.

**Empfehlung (als Voreinstellung, im Export änderbar):**
| Format | Hintergrund | Begründung |
|---|---|---|
| A4, A3 | **300 dpi** | Bürodrucker, Betrachtung aus der Nähe |
| A2 | **200 dpi** | guter Kompromiss |
| A1, A0 | **150 dpi** | Plotter-Standard für Pläne mit Bildanteil, Betrachtung aus 0,5–1 m; Dateigröße bleibt beherrschbar (A0 ≈ 4 970 × 7 020 px ≈ 35 MP, als JPEG ≈ 10–20 MB) |

**Technische Folge:** Ein A0-Bild mit 35 MP überschreitet die Canvas-Grenzen mancher Browser (besonders Safari/iOS). Deshalb wird der Hintergrund **in Kacheln** gerendert (z. B. 2048 × 2048 px) und als mehrere Bildstücke nebeneinander ins PDF gesetzt. Vektor-Overlays per jsPDF-Zeichenbefehlen bzw. `svg2pdf.js` für die Schilder-SVGs. So braucht es kein serverseitiges Rendern. → Als **früher Prototyp** zusammen mit dem CORS/Proxy-Test.

### Antworten vom 2026-12-03 (fünfte Runde)

| Frage | Entscheidung | Folge für die Umsetzung |
|---|---|---|
| 47 Druckauflösung | **Empfehlung bestätigt** (A4/A3 300 dpi, A2 200 dpi, A1/A0 150 dpi; im Export änderbar) | Voreinstellungen wie in der Tabelle oben. |
| 52 Vorab-Laden | **1 km ist ok**, aber bei großen Bereichen (Autobahn-Baustellen) zu wenig | Vorab-Laden nicht um den Mittelpunkt, sondern um die **Ausdehnung aller Elemente des Plans + 1 km Puffer** (und bei leerem Plan um die Startadresse). Damit wächst der Bereich mit dem Plan mit. Schutz: Obergrenze an Kacheln pro Auftrag (`TILE_PREFETCH_MAX_TILES`); beim Export werden fehlende Kacheln ohnehin nachgeladen. |
| 18 Schriftfeld | **Bauherr** zusätzlich | Feld `client` (Bauherr) in den Plan-Metadaten und im Schriftfeld. |
| 20 Schriftfeld | **Unten rechts** | Schriftfeld als Kasten unten rechts auf jeder Kartenseite (wie die „Überlagerte Box“ des Originals); Legende darüber. Keine Positions-Auswahl im MVP. |

**Schriftfeld-Inhalt (Stand jetzt):** Planname · Projekt · Adresse · **Bauherr** · **Zeitraum der Maßnahme** · Koordinaten **UTM 32** · Maßstab (Leiste + 1:N) · Format · Datum/Version · **Revisionstabelle** · **Verantwortliche Person + Unterschrift** · Firmenlogo, USt-IdNr., Zulassungsnummer, Firmen-E-Mail.

### Neue Folgefragen

- 47. ~~Druckauflösung~~ → bestätigt.
- 52. ~~Vorab-Laden~~ → Ausdehnung des Plans + 1 km.
- 49. ~~Cache im Proxy~~ → erlaubt, großzügig.
- 49a. (alt) **Cache im Proxy:** Ist ein kurzer, größenbegrenzter Zwischenspeicher für bereits geladene Kacheln ok (schneller, weniger Last bei den Anbietern), oder soll wirklich gar nichts gespeichert werden?
- 50. **MVAS-Nachweis:** Soll im Nutzerprofil der Schulungsnachweis hinterlegt werden (z. B. Kursdatum, Nachweis-Nr., Ablaufdatum) und im Schriftfeld erscheinen? Sollen Nutzer **ohne** Nachweis nur ansehen, aber keine Pläne erstellen oder exportieren dürfen?
- 51. **Wer unterschreibt?** Die Person, die exportiert, oder die Person, die als „Verantwortlicher“ im Plan eingetragen ist (kann jemand anderes sein)?
- 48. ~~Sichtbarkeit~~ → Alle sehen alle Projekte.
- 48a. (alt) **Sichtbarkeit unter normalen Nutzern:** Sehen alle Nutzer alle Projekte (eine Firma), oder sieht jeder nur seine eigenen + freigegebene? (Vorschlag: alle sehen alle; bearbeiten darf jeder, aber immer nur einer gleichzeitig.)
- 42. ~~Kartenumfang~~ → Deutschlandweit. **Kartenumfang beim Setup:** ganz Deutschland oder einzelne Bundesländer wählbar? (Vorschlag: per Umgebungsvariable `OSM_REGIONS=niedersachsen,bremen`, Standard ein Bundesland.)
- 43. **Luftbilder über Proxy:** Ist der Kompromiss (Server lädt DOP-Kacheln beim Landesdienst und cacht sie) akzeptabel, oder sollen Luftbilder ganz entfallen bzw. nur nach ausdrücklichem Einschalten verfügbar sein?
- 44. **Updates der Kartendaten:** automatisch (z. B. monatlicher Job im Container) oder manuell per Befehl?
- 45. **Bearbeitungssperre:** Darf ein Admin eine fremde Sperre aufheben („Bearbeitung übernehmen“)?
- 46. **Revisionstabelle:** Neue Revision automatisch bei jedem Export, oder manuell durch den Nutzer?
- 47. **Größte Formate (A1/A0) bei kleinem Maßstab:** Das ergibt sehr große Bilder (A0 bei 300 dpi ≈ 9900 × 14000 px). Reicht für A1/A0 eine geringere Auflösung (z. B. 150 dpi), oder wird volle Druckqualität benötigt?

### Weiterhin offen (wichtig fürs MVP)

- 33, 34 Regelpläne und eigene Symbole (blockiert das MVP nicht; Vorschlag: mit den häufigsten Verkehrseinrichtungen und Zeichen starten, Pakete und Symbole danach ergänzen)

## Quellen

- https://beschilderungsplan.de/ und Sitemap (`/functions/*`, `/prices`, `/about`, `/guide/verkehrszeichenplan-erstellen-anleitung`, `/anwendungsbereiche/*`)
- JS-Bundles `/assets/SignPlanEditor-*.js`, `/assets/MapLayers-*.js`, `/assets/maps-*.js` (nur auf Libraries und Hosts ausgewertet)
- Weitere Anbieter zum Vergleich: verkehrszeichen-planer.de, roadkeeper.de, edv-dr-haller.de (RSA-Assistent), moravia-akademie.de (Baukasten RSA 21)
- Kommunale Anforderungen: Leitfaden Freiburg 2024, München „Verkehrszeichenplan Anforderungen“, Frankfurt „36_10 Verkehrszeichenplan Informationen“
