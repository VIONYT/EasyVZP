# Research: beschilderungsplan.de → easyvzp (self-hosted)

Stand: 2026-12-03 · Grundlage: 53 gerenderte Seiten der Website, JS-Bundles der App, **57 Screenshots** und ein exportiertes PDF.
Ziel: **keine 1:1-Kopie** (kein Name, kein Branding, keine Texte/Grafiken/Symbole übernehmen), sondern eine eigene, selbst gehostete App (Docker) mit dem gleichen Kern-Workflow.

**So ist die Datei aufgebaut**
- **§0 Auf einen Blick:** Was fehlt noch? (offene Fragen, fehlende Screenshots, unbestätigte Annahmen, technische Prüfungen)
- **§1 Entscheidungen:** Alles, was feststeht. Bei Widersprüchen mit dem Anhang gilt §1.
- §2–§8: Produkt, Funktionen, Technik, Architektur, Recht, Risiken, Phasen
- **Anhang A:** Detailauswertung der Screenshots (Runden 1–9, historisch)
- **Anhang B:** Fragenkatalog 1–52 mit Status

Legende: ⛔ blockiert den Start · ⚠️ wird für das MVP gebraucht, aber nicht sofort · 💤 später/optional

---

## 0. Auf einen Blick: Was fehlt noch?

### 0.1 Offene Fragen

| Nr. | Frage | Dringlichkeit | Mein Vorschlag (gilt, wenn kein Einwand) |
|---|---|---|---|
| 33 | Welche RSA-21-Regelpläne zuerst (Teil B innerorts, C Landstraße, D Autobahn)? | ⚠️ | mit Teil B (innerorts) beginnen |
| 34 | Welche Symbole ohne amtliche Vorlage (Bagger, Pritschenwagen, Container, Kran, Hubarbeitsbühne, Baustellenampel …)? | ⚠️ | 6–8 schlichte eigene SVGs |
| 16 | GPX-Import/-Export | 💤 | später |
| 38 | Graustufen-Export | 💤 | später |
| 8 | Antrag auf verkehrsrechtliche Anordnung (§ 45 StVO) mit erzeugen? | 💤 | später, möglicher Mehrwert gegenüber dem Original |
| 11 | DXF/DWG-Import | 💤 | später (DXF machbar, DWG braucht Konverter) |

### 0.2 Fehlende Screenshots (nach Priorität)

Wenn ein Bild nicht kommt, gestalte ich den Punkt selbst (Spalte „Ersatz“).

| Prio | Was | Wofür | Ersatz ohne Bild |
|---|---|---|---|
| ⚠️ 1 | **⋮-Menü eines ausgewählten Schildes** | Schild-Aktionen (Spiegeln, Durchstreichen, Beschriftung, Graustufen, Ebene …) | eigenes Menü aus dem Datenmodell des Originals (Anhang A, Runde 6) |
| ⚠️ 2 | **Mehrfachauswahl**: wie (Rahmen ziehen? Shift-Klick?) und Panel **„Auswahl bearbeiten“** | Gruppen verschieben/drehen, Vorlagen speichern | Rahmen mit Shift, Shift-Klick zum Hinzufügen |
| ⚠️ 3 | **Ebenen-Verwaltung** (wo im Editor? bisher auf keinem Bild) | Ebenen benennen, ausblenden, sperren | kleines Ebenen-Panel |
| ⚠️ 4 | **Regelplan-Suche** (z. B. „B I/5“ eingeben) und Archiv-Icon rechts im Suchfeld | Zeichenpakete | Paketliste unter der Suche |
| ⚠️ 5 | **„Varianten anzeigen“** aufgeklappt (z. B. z.422) | Katalog mit Varianten | Popover mit Varianten-Raster |
| ⚠️ 6 | **„Häufig verwendet“** aktiv | Seitenleiste | zuletzt/oft genutzte Zeichen |
| ⚠️ 7 | Inhalt der Kategorien **Sonstiges** und **Markierungen** | Symbol-Liste (Frage 34) | — |
| ⚠️ 8 | **„Schilderkombination speichern“** und **Favorit** setzen | Kombinationen, Favoriten | Stern am Zeichen, Kombination = Hauptschild + Zusatzzeichen |
| ⚠️ 9 | **„Mit Externen teilen“** + geöffnete Nur-Lesen-Ansicht | Lese-Link | Link mit Zufalls-Token, Ansicht ohne Werkzeuge |
| ⚠️ 10 | **„Maßstab festlegen“** (Kalibrierung) beim PDF-Hintergrund | eigener Hintergrund | zwei Punkte klicken + Länge eingeben |
| ⚠️ 11 | **Rechtsklick** auf Karte/Element (falls es ein Kontextmenü gibt) | Bedienung | kein Kontextmenü |
| 💤 12 | **Schieberegler-Icon** neben der Kartenauswahl | Kartendetails? | — |
| 💤 13 | **„Eigene Hintergrundkarten“** und **„Bilder auf der Karte“** | eigene WMS, Bilder | — |
| 💤 14 | „Standard-Schildergröße“-Dialog, „Schilderlisten öffnen“, unterer Teil des Schild-Editors, Tab „Optionale Funktionen“ | spätere Funktionen | — |

### 0.3 Unbestätigte Annahmen (aus Screenshots erschlossen)

| Annahme | Quelle | Auswirkung, falls falsch |
|---|---|---|
| „Markieren“ im Element-Panel = Element hervorheben bzw. zur Auswahl hinzufügen | Runde 8 | gering |
| Kleiner Reiter links am Auswahlrahmen = Zusatzzeichen auf-/zuklappen | Runde 8 | gering (Zusatzzeichen lösen wir anders) |
| „Verbesserter Export“ = neuer Renderer mit höherer Auflösung | Runde 3 | keine (wir bauen eigenen Export) |
| Warn-Symbol am JPG-Button = Hinweis auf Größe/Qualität | Runde 3 | keine |
| Spalte „Menge / Länge“ zeigt bei Linienelementen die Länge in m | Runde 2/7 | gering |
| „Einfacher Stadtplan“ = graue Vektorkarte (basemap.de grau oder OpenFreeMap) | Runde 8 | keine (wir nutzen basemap.de) |

### 0.4 Technisch noch zu prüfen

| Punkt | Stand |
|---|---|
| Kachel-Proxy + PDF-Export in Teilbildern | ✅ M1 in **Chromium** (A4 300 dpi, A0 150 dpi, NI und BY, Luftbild und Grundkarte) |
| DOP Niedersachsen und Bayern | ✅ funktionieren über Proxy, Lizenz **CC BY 4.0** (Quellenvermerk „© LGLN (Jahr)“ bzw. „© Bayerische Vermessungsverwaltung (Jahr)“), Weitergabe/Cache erlaubt |
| basemap.de-Vektorkacheln + Stil über Proxy | ✅ (Stil, Kacheln, Sprites, Glyphen); Kacheln nur bis z15, darüber Overzoom |
| `svg2pdf.js` für Schilder-SVGs | ✅ für einfache SVGs (eigenes Z 250); Wikimedia-SVGs noch offen (M4) |
| DOP-Dienste NRW, HE, MV, ST, TH per `GetCapabilities` prüfen (Kandidaten in §4) | ✅ seit M5 angebunden; am 2026-12-08 alle 16 Länder per GetMap geprüft (M21) |
| Lizenzen der übrigen Landesdienste | offen |
| Nominatim-Nutzungsregeln | offen (M5) |
| Einheitliche Maße der Schilder-SVGs | offen (M4) |

### 0.5 Zu erarbeiten (aus der Umsetzung von M1)

| Nr. | Punkt | Dringlichkeit | Vorschlag |
|---|---|---|---|
| U1 | Firefox und Safari | ✅ (M13) | gelöst: Playwright-Browsertests (Zeichnen, Rückgängig, Neuladen, PDF-Export, Lese-Link) laufen in der CI in Chromium, Firefox und WebKit (Safari-Engine) – 7/7 grün; echtes Safari auf macOS/iOS weiterhin von Hand prüfen, Luftbild-/Kartenexport nur in Chromium getestet |
| U2 | Docker-Image | ✅ (M8) | gelöst: Image 0.1.0 gebaut (fehlendes `packages/shared` vor `npm ci` ergänzt), mit compose auf leerem Stand gestartet, Neustart behält Daten; CI startet den Stack bei jedem Lauf |
| U3 | **Luftbild NI langsam** (~1–2 s je Kachel): A0 ohne Cache ~2 min, mit Cache ~6 s | ✅ (M24) | gelöst mit **Metakacheln**: ein WMS-Bild 1024 px für 4×4 Kacheln, zerschnitten und einzeln gespeichert. Messung 2026-12-08 (16 Kacheln einzeln vs. 1 Metakachel): NI 6,9 → 2,4 s, HE 38 → 2,4 s, HH 21 → 0,5 s, SN 17 → 3,5 s, SL 13 → 10 s; alle 15 erreichbaren Länder liefern 1024 px. Grenzkacheln bleiben Einzelabrufe |
| U4 | Ländergrenzen aus VG2500 sind grob: Kacheln nahe einer Landesgrenze können dem Nachbarland zugeordnet werden (Luftbild fehlt dort) | ✅ (M23) | gelöst: Kacheln bis 1,5 km an einer Grenze werden aus den Diensten aller beteiligten Länder als transparente PNGs zusammengesetzt (Hauptland oben, `sharp`); fehlt ein Land (Störung), wird die Kachel geliefert, aber nicht gespeichert. Kosten: an Grenzen 2 Anfragen je Kachel, PNG größer als JPEG |
| U5 | OSM-Kacheln waren im Plan, sind aber nicht nötig: basemap.de deckt Deutschland ab, die OSM-Kachelrichtlinie ist streng | 💤 | **OSM streichen** (Bestätigung durch dich) |
| U6 | Schild-Drehung im PDF: `svg2pdf.js` kann nicht drehen | ✅ (M5) | gelöst: SVG in Hüll-SVG mit `rotate`/`scale(-1 1)` eingebettet (Drehen + Spiegeln) |
| U7 | PDF-Schrift ist Helvetica (Standard, Umlaute/–/² ok, Text durchsuchbar) | 💤 | Noto Sans einbetten für einheitliches Schriftbild (Zeichen außerhalb WinAnsi wie „≈“ fehlen sonst) |
| U8 | Web-Bundle ~1,6 MB (OpenLayers, jsPDF) | 💤 (M8) | Export-Bibliotheken erst beim Export nachladen |
| U9 | Quellenvermerk der Ländergrenzen (© BKG dl-de/by-2-0) und der Schriften muss in der App sichtbar sein | ⚠️ | „Über/Impressum“-Dialog mit allen Quellen (README hat sie bereits) |
| U11 | Login-Drosselung liegt im Prozessspeicher (M2) | 💤 | reicht für einen App-Container; bei mehreren Instanzen in die DB verlegen |
| U12 | Fehlgeschlagene Logins stehen nur im Server-Log, nicht im Audit-Log (M2) | 💤 | bei Bedarf Admin-Ansicht „Anmeldeversuche“ |
| U13 | Nutzer können nur deaktiviert, nicht gelöscht werden (M2, bewusst: Pläne behalten ihren Ersteller) | 💤 | Löschen mit Übertragung der Pläne, falls gewünscht |
| U14 | Erster Admin nur per `ADMIN_EMAIL`/`ADMIN_INITIAL_PASSWORD`; ohne diese Variablen kein Login möglich (Warnung im Log) | 💤 | optional Einrichtungsseite beim ersten Aufruf |
| U15 | Neue Kartenpläne starten in der Deutschland-Übersicht (M3) | ✅ (M5) | gelöst: Startort per Adresssuche im Dialog „Plan erstellen“ (optional); Firmen-Startort als Vorgabe seit M20 |
| U16 | Luftbild bei kleinem Zoom leer/langsam (Landesdienste bei Deutschland-Zoom) | ✅ (M5) | gelöst: Luftbild ab Zoom 13, darunter automatisch Grundkarte |
| U17 | Ungespeicherte Änderungen bei Netzfehler: Wiederholung alle 5 s + Warnung beim Schließen, aber keine Wiederherstellung nach Absturz (M3) | 💤 | bei Bedarf lokale Sicherung (`localStorage`) mit Wiederherstellungsdialog |
| U18 | Feld „Verantwortliche Person“ am Plan | ✅ (M7) | gelöst: Auswahl im Export-Panel (`PATCH /api/plans/:id`), Unterschrift im Schriftfeld |
| U19 | Navigation hat „Pläne“ (Dialog) und „Plan“ (Editor) nebeneinander – evtl. verwirrend | 💤 | später „Plan“ → aktueller Planname |
| U20 | **Wikimedia drosselt Original-Downloads** von geteilten Cloud-IPs („429, Retry-After 600 s“); die Metadaten-API funktioniert (M4) | ✅ gelöst | Import läuft per GitHub Actions (`.github/workflows/catalog.yml`, startet bei Änderung von `catalog/selection.json`) und committet Katalog + `LICENSES.md`; lokal: `npm run catalog:import` (fortsetzbar) |
| U21 | Darstellungsgröße neuer Schilder fest 6 m (längere Seite), unabhängig vom Zeichentyp (M4) | 💤 | im Schild-Panel änderbar (M5); seit M20 firmenweite Standard-Schildergröße (gilt für neu gesetzte Schilder, nicht für Schilderlinien und Vorlagen) |
| U22 | Wikimedia-SVGs uneinheitlich (Ränder/Proportionen); Zusatzzeichen-Breite passt nicht automatisch zum Hauptschild (M4) | ✅ (M5) | gelöst: Zusatzzeichen werden in Breite des Hauptschilds darunter gestapelt; Ränder der SVGs weiter uneinheitlich |
| U23 | Rechteck verformt sich beim Eckpunkt-Ziehen | ✅ (M14) | gelöst: Rechteck/Kreis nur verschieben, Maße (Breite/Länge, Radius) im Panel |
| U24 | Eigenschaften-Panel: jede Tasteneingabe (Beschriftung, Text) ist ein eigener Rückgängig-Schritt (M5) | 💤 | Schnappschuss erst beim Verlassen des Feldes |
| U25 | Werkzeugleiste bricht unter ca. 1600 px Breite um (M5) | ✅ (M7) | gelöst: Papier/Maßstab/dpi sind ins Export-Panel gewandert |
| U26 | Kartendrehung: Exportrahmen bleibt nordausgerichtet (M5) | ✅ (M7) | gelöst: Bereiche mit Drehung (übernimmt die Kartendrehung), Nordpfeil gedreht |
| U27 | Schilder gestapelt: Auswahlrahmen umfasst nur das Hauptschild-Quadrat, Zusatzzeichen-Treffer zählen nicht als Klick (M5) | 💤 | Trefferfläche über den ganzen Stapel |
| U28 | Schilder entlang einer Linie: Schild genau auf einer Ecke übernimmt die Richtung des ankommenden Segments; Ausrichtung „Linie nach Osten = Schild aufrecht“, andere Seite per 180°-Knopf (M6) | 💤 | bei Bedarf Winkelhalbierende an Ecken, Seite links/rechts als eigene Option |
| U29 | „Fortsetzen“ verlängert nur am Linienende, nicht am Anfang (M6) | 💤 | Richtung umkehren als Panel-Knopf |
| U30 | Export: keine Rastervorschau des Blatts; die Rahmen auf der Karte sind die Vorschau (M7) | 💤 | Vorschau-Bild der ersten Seite in niedriger Auflösung |
| U31 | Frühere Exporte | ✅ (M10) | gelöst: PDF im Volume `exports`, Liste/Download/Karte/Übernehmen/Löschen im Export-Panel |
| U32 | Legende: zu viele Einträge werden gekürzt („x von y“), Position fest über dem Schriftfeld; Schriftfeld nur als Box unten rechts (M7) | 💤 | weitere Layouts (klassische Fußzeile) |
| U33 | Schriftfeld-Angaben (Bauherr, Zeitraum, …) liegen im Plan-Inhalt und werden nur grob geprüft (Größe, Struktur); Texte nur im PDF/React ausgegeben | 💤 | genaueres zod-Schema für `meta` |
| U34 | **Release noch nicht veröffentlicht:** `release.yml` pusht erst bei Tag `v0.1.0`; das GHCR-Paket ist danach ggf. privat (Sichtbarkeit in den Paket-Einstellungen auf GitHub ändern) (M8) | ⚠️ | Tag setzen, sobald der Branch nach `main` übernommen ist; dann `docker compose pull` auf einem echten Server prüfen |
| U35 | Image nur für amd64 (kein arm64, z. B. Raspberry Pi) (M8) | 💤 | `platforms: linux/amd64,linux/arm64` im Release, argon2-Build für arm64 prüfen |
| U36 | Vorab-Laden: Luftbild bis z19, Grundkarte bis z15; läuft nur im Prozess (Neustart bricht ab), Fortschritt nicht in der Oberfläche (M8) | 💤 | Fortschrittsanzeige/Abbruch, falls gewünscht |
| U37 | Leere Variablen aus compose (`ADMIN_EMAIL=` nach dem ersten Start) ließen den Start scheitern (M8) | ✅ (M8) | gelöst: leere Werte gelten als nicht gesetzt |
| U38 | Kreis verformt sich beim Eckpunkt-Ziehen | ✅ (M14) | gelöst wie U23 |
| U39 | „Häufig verwendet“ zählt nur je Browser (localStorage), Favoriten dagegen am Konto (M9) | 💤 | Zähler bei Bedarf ebenfalls am Konto speichern |
| U40 | Mehrfachauswahl: gemeinsame Eigenschaften und Drehen | ✅ (M14/M16) | Größe, Farbe, Ebene, Drehen ±15° |
| U41 | Export-PDF wird beim Hochladen im Speicher gepuffert (Grenze `EXPORT_MAX_MB`, Standard 200) (M10) | 💤 | bei sehr großen A0-Exporten auf Streaming umstellen |
| U42 | Plan aus früherem Export wiederherstellen | ✅ (M14) | „Als neuen Plan öffnen“; Lageplan-Bild kommt im aktuellen Stand mit (nicht je Export gesichert) |
| U43 | Download-Dateiname ohne Umlaute (ä → ae …): Chromium verwirft UTF-8-Namen (`filename*`) teils ganz (M10) | 💤 | — |
| U44 | Eigene Tafeln: nur Text, keine Pfeile/Symbole | 💤 | Zusatzzeichen mit eigenem Text gibt es seit M14 |
| U45 | Vorlagen: Vorschaubild, Umbenennen | ✅ (M14/M16) | Ordner seit M20 |
| U46 | Regelplan-Pakete (RSA-Regelpläne als fertige Vorlagen) fehlen noch – Frage 33 offen (M11) | ⚠️ | mit Frage 33 klären; technisch sind es Vorlagen (M11) |
| U47 | Lageplan: nur erste PDF-Seite, max. 20 MB bzw. 4800 px Kantenlänge; Bild liegt in der Datenbank (von `pg_dump` erfasst) (M12) | 💤 | Seitenwahl bei mehrseitigen PDFs |
| U48 | Lese-Link-Ansicht zeigt Planinhalt inkl. Schriftfeld-Angaben (Bauherr, Zeitraum) – gewollt | ✅ (M25) | Kacheln seit M25 nur mit Sitzung oder gültigem Lese-Link (Cookie für `/tiles`); Schriften und Katalog bleiben öffentlich (statische Dateien) |
| U49 | Excel-Export als CSV (Semikolon, UTF-8 mit BOM) statt echter .xlsx-Datei – öffnet direkt in Excel, ohne neue Abhängigkeit (M12) | 💤 | .xlsx nur falls Formatierung gewünscht |
| U50 | Nachlaufender Einzelklick nach Enter hob die Auswahl auf | ✅ (M16) | gelöst: Einzelklicks bis 400 ms nach dem Zeichnen werden ignoriert |
| U51 | Rechte Panels liegen über der Karte | ✅ (M16) | einklappbar (‹/›) |
| U52 | Ebenen: Legende je Blatt, Ebenen-Änderungen rückgängig | ✅ (M16) | gelöst |
| U53 | Tablet: nur im Browser mit Touch-Emulation getestet (1024×768), nicht auf echten iPads/Android-Tablets; Rahmenauswahl per Touch seit M28 (Knopf „Rahmen“), Ziehen aus dem Katalog per Finger seit M29 (seitlich ziehen; senkrecht scrollt); Hinweistexte nennen weiter Tastenkürzel (M17) | ⚠️ | auf einem echten Tablet von Hand prüfen |
| U54 | Audit (nach M17) | ✅ | behoben: Lese-Links bei archiviertem/gelöschtem Projekt gesperrt; neues Projekt im Plan-Dialog vorgewählt; Kachel-Cache führt seine Größe mit statt den Ordner ständig zu durchsuchen; Leser, der die Sperre neu bekommt, wird bei veraltetem Stand zum Neuladen aufgefordert; Download-Namen mit deutschem Datum; fehlende Export-Datei → 404; Export-Ablauf und Lageplan aus dem Editor herausgelöst; dabei gefunden: „Lageplan entfernen“ blieb im Plan gespeichert |
| U55 | Englisch (M18) | ✅ | Sprache je Browser in `localStorage` (`easyvzp.lang`), Wechsel lädt die Seite neu. Katalog-Schildnamen bleiben deutsch (amtliche StVO-Bezeichnungen). Englische CSV mit Komma und Dezimalpunkt. Seit M26: Standard-Ebene, eigene Tafeln, Export-Fehlermeldungen, CSV-Dateiname, Namensvorschläge „Kopie“/„Stand …“ und Einzahl „1 pc.“ übersetzt; alle Seiten, Panels, Dialoge und das PDF auf Englisch bei 1440 und 1280 px durchgesehen. Gespeicherte Ebenen-, Plan- und Projektnamen bleiben Nutzertext; Datumsfelder zeigen das Format des Browsers |
| U56 | DXF-Export (M19, verbessert in M22, M32, M33 und M38) | ⚠️ | seit M22: Schilder als Block je Zeichen (Umriss aus Kategorie/Nummer/Seitenverhältnis + Nummer, Größe und Drehung am INSERT), Meridiankonvergenz berücksichtigt, gestrichelte Linien als Linientyp, Schraffur als Einzellinien (R12 kennt kein HATCH). Seit M32: Zusatzzeichen als eigene Blöcke unter dem Schild, Farbfüllung als SOLID (deckend), Absperrung rot-weiß. Seit M33: vereinfachte Schildgrafik (SOLID-Flächen, Linien; Clip-Pfade, Masken, Verläufe, `<use>` und `<text>` nicht übernommen). Seit M38: Lageplan als Bild mit Weltdatei und .prj im ZIP. Offen: Kartenhintergrund nicht enthalten; Weltdatei in AutoCAD/BricsCAD noch nicht von Hand geprüft. In echten CAD-Programmen (AutoCAD, BricsCAD, LibreCAD, QGIS) noch von Hand prüfen |
| U57 | Firmen-Vorgaben (M20) | ✅ | Startort wird beim Speichern der Firmendaten über die Adresssuche als Koordinate abgelegt (kein Nachschlagen beim Anlegen eines Plans). Standard-Beschreibung wird beim Export eingesetzt, nicht in den Plan geschrieben. Schildergröße gilt nur für neu gesetzte Einzelschilder |
| U58 | Luftbild-Ausfälle (M21) | ⚠️ | Prüfung am 2026-12-08: 15 von 16 Landesdiensten liefern Bilder; **Baden-Württemberg** (LGL, `WMS_LGL-BW_ATKIS_DOP_20_C`, auch Graustufen- und INSPIRE-Dienst) meldet „Dataset IMAGES_DOP_20_RGB not found“ – Störung beim Anbieter, Ebene steht weiter in GetCapabilities. Admins prüfen alle Dienste in den Firmendaten; Editor und PDF-Export warnen bei fehlenden Kacheln. Kein automatischer Ersatzdienst (bundesweites DOP des BKG ist nicht frei). BW später erneut prüfen |
| U59 | Grenzkacheln (M23) | 💤 | Alte Cache-Dateien `dop/<Land>/…` von Grenzkacheln werden nicht mehr benutzt und erst von der Größenbereinigung entfernt (nur mit `TILE_CACHE_MAX_GB`). Ist ein Landesdienst dauerhaft gestört (z. B. BW), werden Grenzkacheln dorthin bei jedem Abruf neu zusammengesetzt. Metakacheln seit M24 (nicht an Grenzen) |
| U60 | Sicherheits-Audit (M25) | ✅ | behoben: offener Kachel-Proxy (Luftbilder aller Länder ohne Anmeldung abrufbar); Konto-Aussperrung durch fremde Fehlversuche (Drosselung jetzt je Konto und IP); Lageplan ohne Bearbeitungssperre änderbar; unbegrenzte Warteschlange der Adresssuche; Doku zu `PORT=127.0.0.1:3000` hinter Proxy. Geprüft ohne Befund: Rechte aller Endpunkte, Sitzungen (Hash, neues Token beim Login, Ablauf), CSRF, Passwörter, Startpasswörter, Uploads (Magic Bytes, Größen, nur Ersteller), Pfade, Lese-Links, Fehlerausgaben, CSP, Container, `npm audit` (0). Unterschriften seit M34 nur über den Plan und für andere nur mit Freigabe der Person (protokolliert) |
| U10 | Diese Entwicklungsumgebung: Node braucht `NODE_USE_ENV_PROXY=1`, Docker-Builds den Proxy-Zusatz | — | nur Sitzungsthema, kein Code |

---

## 1. Entscheidungen (verbindlich)

| Bereich | Entscheidung | Folge für die Umsetzung |
|---|---|---|
| **Betrieb** | Self-hosted, normaler `docker compose`-Stack, darf ressourcenhungrig sein | kein ARM-Zwang |
| | Reverse-Proxy wählt der Nutzer (z. B. Traefik) | App lauscht per HTTP auf einem Port, Beispiel-Labels im README, Option `TRUST_PROXY` |
| | Daten nur in Docker-Volumes | PostgreSQL-Daten, Uploads, Kachel-Cache in benannten Volumes; kein Backup-Feature in der App |
| | **Datenbank: PostgreSQL** als eigener Container (Frage 3) | Plan-Inhalt als `jsonb`; Sperren/Transaktionen in der DB; Zugangsdaten nur per Umgebungsvariable/Secret |
| | Server: **Node.js (Fastify)** | Kachel-Proxy, Cache, Sperren und API in einem Prozess |
| | Mit **offenem Internet** planen (Frage 14) | Server lädt Karten auf Abruf |
| **Sicherheit** | **Passwörter mit Argon2id**, je Passwort eigener zufälliger Salt | Bibliothek `argon2` (Salt automatisch je Hash, im Hash-String gespeichert); Parameter mind. nach OWASP (z. B. m = 64 MiB, t = 3, p = 1) |
| | Daten so sicher wie möglich | Sessions per zufälligem Token (Cookie `httpOnly`, `Secure`, `SameSite=Lax`), Login-Drosselung, CSRF-Schutz, Validierung aller Eingaben und Uploads (Typ/Größe), keine Geheimnisse im Image/Repo, Lese-Links mit langen Zufalls-Tokens |
| **Projekt** | **Open Source (AGPL-3.0)**, Name **EasyVZP** | Schilder-SVG-Lizenzen müssen kompatibel sein (Lizenz je Datei vermerken) |
| | **i18n von Anfang an**, zunächst nur Deutsch | alle UI-Texte in Sprachdateien (`de.json`), keine festen Strings im Code |
| | **Desktop zuerst** (Frage 12) | Tablet später |
| | Schilder zunächst von **Wikimedia Commons** (Frage 5) | Lizenz und Quelle je Datei im Katalog vermerken |
| | Updates als fertiges Image über **GHCR** | GitHub-Actions-Workflow → `ghcr.io/vionyt/easyvzp` (`latest` + Version) |
| | Kein E-Mail-Versand | kein SMTP; Passwort-Reset durch Admin |
| | Browser: Chrome, Firefox, Safari | Tests in Chromium, Firefox, WebKit |
| **Datenschutz & Karten** | Browser spricht **nur mit dem eigenen Server** | Kacheln, Luftbilder, Adresssuche über Server-Proxy |
| | Kartendaten **auf Abruf**, nicht lokal importiert | kein Geofabrik-Import, kein eigener Geocoder |
| | Deutschlandweit | alle 16 DOP-Dienste; Fallback auf Grundkarte |
| | Grundkarte **basemap.de** (BKG), Luftbild = DOP der Länder, Adresssuche = Nominatim | Google-Satellitenbild entfällt |
| | Kachel-**Cache erlaubt, großzügig** | LRU-Cache im Volume (`TILE_CACHE_MAX_GB`), gedrosselt |
| | **Vorab-Laden**: Ausdehnung des Plans + 1 km Puffer | Obergrenze `TILE_PREFETCH_MAX_TILES`; Export lädt Fehlendes nach |
| **Nutzer** | Eine Firma pro Instanz (keine Mandanten) | Firmendaten = Instanz-Einstellungen |
| | Login mit Rollen `user` / `admin` | Cookie-Session, Passwort-Hash (argon2/bcrypt), erster Admin per Env oder Setup-Seite |
| | Admin: Übersicht aller Projekte, alte Projekte bereinigen, Nutzer verwalten | Admin-Seite mit Filter „älter als X Monate“, Massenaktionen, Papierkorb leeren |
| | **Alle Nutzer sehen alle Projekte** | keine Freigabe-Einstellungen pro Projekt |
| | Nur befähigte Personen (MVAS 99) sollen bearbeiten | nur Hinweistext für Admins, keine Logik |
| **Bearbeiten** | **Autosave** nach jeder Änderung | entprellt (~500 ms), Statusanzeige „speichert …/gespeichert“ |
| | **Eine Person** bearbeitet einen Plan gleichzeitig | Sperre mit Heartbeat (30 s, Ablauf 90 s) und **Token je Fenster**; andere sehen nur lesend; Admin kann übernehmen; Freigabe auch beim Schließen/Neuladen (`pagehide`) |
| | Zusatzzeichen **im Schild-Panel** (nicht per Ziehen) | `subSigns` am Hauptschild, gestapelt dargestellt (Runde 9) |
| | Linien/Absperrungen **anklickbar** | Eigenschaften-Panel + Eckpunkt-Griffe (Runde 9) |
| | Beschriftung an Schildern möglich | `label`, `labelPosition`, `labelVisible` |
| **Schriftfeld & Export** | Schriftfeld **unten rechts** (Kasten über der Karte), Legende darüber | keine Positionsauswahl im MVP |
| | Inhalt: Planname, Projekt, Adresse, **Bauherr**, **Zeitraum der Maßnahme**, Koordinaten **UTM 32**, Maßstab (Leiste + 1:N), Format, Datum/Version, **Revisionstabelle**, **verantwortliche Person + Unterschrift**, Logo, USt-IdNr., Zulassungsnummer, Firmen-E-Mail | proj4 für EPSG:25832 |
| | Unterschrift **pro Nutzer**; im Export die des im Plan gewählten **Verantwortlichen** | Feld „Verantwortlich“ = Nutzerauswahl |
| | Revisionen **von Hand** | Button „Revision hinzufügen“ |
| | Papier **A4 bis A0**, Maßstab **frei eingebbar** | Eingabe `1 : ___` mit Validierung |
| | Druckauflösung: A4/A3 300 dpi, A2 200 dpi, A1/A0 150 dpi (änderbar) | Hintergrund als Raster in Teilbildern, alles andere als Vektor |
| | **Maßstab exakt auf dem Ellipsoid** (Erkenntnis M1) | Web-Mercator streckt Ost-West und Nord-Süd unterschiedlich (~0,25 %); Export rechnet beide Richtungen getrennt → Abweichung < 0,02 % (Test gegen UTM 32) |
| | Vektor-Grundkarte im Export mit pixelRatio = dpi/96 (Erkenntnis M1) | Straßennamen und Symbole so groß wie am Bildschirm, sonst bei 300 dpi unlesbar klein |
| | Webfonts der Grundkarte **lokal** (Erkenntnis M1) | ol-mapbox-style lud sonst von cdn.jsdelivr.net; Server liefert Roboto/Noto Sans (OFL) aus |
| **Abgrenzung** | Kein Import aus beschilderungsplan.de | — |
| | **Street View und KI-Entwurf komplett gestrichen**; Satellitenbild entfällt | — |
| | Prinzipzeichnung, Volumen/Material | nicht im MVP |

---

## 2. Das Original: Produkt und Workflow

- **Anbieter:** Frost Services ApS, Odense (DK). Gleiche Codebasis wie *skilteplanen.dk* (DK) und Ableger für SE/NO; API unter `api.skilteplanen.dk`. Laut eigener Angabe 5 Leute, über 4.500 Nutzer in allen Programmen.
- **Zweck:** Verkehrszeichenpläne / Beschilderungspläne für Arbeitsstellen (RSA 21), Sondernutzung, Aufgrabung, Kran/Hubarbeitsbühne, Container, Gerüstbau, Veranstaltungen, Umleitungen, temporäre Absperrungen.
- **Ergebnis:** PDF/JPG-Plan für Behörde/Auftraggeber/Montageteam, dazu eine Schilderliste (PDF/Excel).
- **Preis:** 345 €/Jahr erster Nutzer, 159 €/Jahr jeder weitere, 14 Tage Test.

**Kern-Workflow:**
1. Projekte → „Neues Projekt“ → „Plan erstellen“ (Name, Projekt, Hintergrund: Karte | PDF/Bild | weiß | Prinzipzeichnung; nicht mehr änderbar).
2. Editor: Adresssuche, links Schilderkatalog, Zeichen per Drag & Drop auf die Karte, drehen/skalieren.
3. Menü „Zeichnen“: Absperrungen, Linien, Pfeile, Flächen, Maßband, Schilder entlang einer Linie …
4. Text-Werkzeug.
5. Datei → Exportieren: Bereich + Maßstab wählen, dann Schriftfeld/Legende/Layout mit Vorschau → PDF/JPG.
6. Prüfen und weitergeben (PDF, Lese-Link).

## 3. Funktionsliste mit Priorität

**P0** = MVP, **P1** = bald danach, **P2** = später/optional.

| # | Funktion | Details | Prio |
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
| 19 | Schilderkombinationen | Haupt- und Zusatzzeichen als benannte Kombination | P1 (Zusatzzeichen selbst: P0, §1) |
| 20 | Baustellenaufbauten als Vorlage | Auswahl als benannte Gruppe mit Vorschau speichern und einsetzen („selection-templates“) | P1 |
| 21 | Zeichenpakete für Regelpläne | Pakete je RSA-Regelplan (z. B. „B I/5“), Stichwortsuche („Baustellenampel“) | P1 |
| 22 | Eigene Schilder | Hinweistafeln mit Text, Schriftgröße, Ausrichtung → Galerie | P1 |
| 23 | Auf PDF/Bild zeichnen | Hintergrund aus PDF/Bild | P1 |
| 24 | Maßstab festlegen | Kalibrierung über bekannte Länge (für PDF/Bild-Hintergrund) | P1 |
| 25 | Bilder auf der Karte | Bild platzieren, Transparenz | P2 |
| 26 | Plan mit Lesezugriff teilen | Read-only-Link, auch pro Projekt; Versand per E-Mail | P1 (Link) / P2 (Mail) |
| 27 | Gespeicherte Exporte | Historie früherer Exporte (Snapshot) | P2 |
| 28 | Sicherungskopie | Plan als Datei herunterladen und wiederherstellen (JSON) | P1 (billig) |
| 29 | Organisation | Nutzer einladen, Pläne in der Organisation teilen, gemeinsame Einstellungen | ersetzt durch Login + Admin (§1) |
| 30 | Street View | Google-Maps-Embed (Street View) neben der Karte | **gestrichen** |
| 31 | KI-Entwurf (Beta) | Arbeitsfläche als Polygon, Fahrbahnbreite, Gehweg frei? → Vorschlag zur Beschilderung (`signplan/automatic-planning`) | **gestrichen** |
| 32 | Persönlicher Support / Assistent | Hilfecenter + Chat-Assistent | entfällt (self-hosted) |
| — | Nicht beworben, aber im Code | DWG/DXF-Import (`dwg-import/convert`), Leitungs-WFS (`utility-pipe-wfs`), eigene Kartenquellen (`custom-map-sources`), „snap points“ für Schilder (`signSnapPoints`), Snapshots/Versionen (`ViewOnlySignPlanVersion`) | P2 |
| — | Aus den Screenshots ergänzt | Schilder entlang einer Linie, Kartendrehung, gemeinsamer Zeichen-Controller (15°-Raster, Einrasten, Winkel/Länge-Eingabe), Zusatzzeichen im Schild-Panel, Undo/Redo, Füllungen/Schraffur, Seitenlängen/Fläche | P0 |
| — | Aus den Screenshots ergänzt | Archiv/Papierkorb, Plan-/Projektmenüs, Frühere Exporte, Weißer Hintergrund (B × L), Element sperren | P1 |
| — | Aus den Screenshots ergänzt | Prinzipzeichnung (Straßen-Generator), Volumen/Material, GPX | P2 |

## 4. Technik des Originals (aus JS-Bundles und PDF)

- **Frontend:** React (Vite/rolldown), MUI, Zustand, axios.
- **Karte:** OpenLayers + `ol-mapbox-style` (Vektorkacheln), EPSG:3857 und EPSG:25832, turf.js.
- **Grafik/Export:** fabric.js (Schild-Editor), jsPDF bzw. pdf-lib (PDF), exceljs (Schilderliste).
- **Datenmodell:** im exportierten PDF als JSON eingebettet (Details: Anhang A, Runde 6).
- **Kartendienste (alle offen nutzbar):**
  - Grundkarte: **basemap.de Vektor** `sgx.geodatenzentrum.de/gdz_basemapde_vektor/tiles/v2/bm_web_de_3857/{z}/{x}/{y}.pbf` (BKG, CC BY 4.0); Alternative OpenFreeMap/OpenMapTiles
  - **Luftbilder (DOP20) per WMS:** BY `geoservices.bayern.de/od/wms/dop/v1/dop20`, BW `owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C`, BE `gdi.berlin.de/services/wms/dop_2025_fruehjahr`, BB `isk.geobasis-bb.de/mapproxy/dop20c/service/wms`, HB `geodienste.bremen.de/wms_dop_lb`, HH `geodienste.hamburg.de/wms_dop_zeitreihe_unbelaubt`, NI `opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms`, RP `geo4.service24.rlp.de/wms/rp_dop20.fcgi`, SL `geoportal.saarland.de/freewms/truedop`, SN `geodienste.sachsen.de/wms_geosn_dop-rgb/guest`, SH `dienste.gdi-sh.de/WMS_SH_DOP20col_OpenGBD`
  - **Seit M5 angebunden (früher Kandidaten):** NRW `https://www.wms.nrw.de/geobasis/wms_nw_dop` (Layer `nw_dop_rgb`), ST `https://www.geodatenportal.sachsen-anhalt.de/wss/service/ST_LVermGeo_DOP_WMS_OpenData/guest` (Layer `lsa_lvermgeo_dop20_2`), HE (Layer `he_dop_rgb`, URL offen), MV (Layer `mv_dop`, alte URL `http://www.geodaten-mv.de/dienste/adv_dop`), TH (Layer `th_dop`, URL offen)
  - Geocoding: Nominatim · Street View: Google Maps Embed API (Key nötig)
- **Backend-Endpunkte** (Hinweis auf Funktionen): `signplans`, `favorite-signs`, `commonly-used-signs`, `saved-texts`, `selection-templates`, `exports`, `user-settings`, `custom-map-sources`, `signplan/automatic-planning`, `dwg-import/convert`.

## 5. Architektur easyvzp

| Teil | Wahl | Begründung |
|---|---|---|
| Frontend | React + TypeScript + Vite | Standard, gutes Ökosystem |
| Karte | **OpenLayers** | WMS, Vektorkacheln, EPSG:25832, Draw/Modify/Snap eingebaut |
| Schilder auf der Karte | OL-Features mit SVG-Icon-Stil (Rotation, Größe in Metern) | kein zweites Canvas-Framework |
| Datenmodell | Plan = Metadaten + **eine GeoJSON-FeatureCollection** (`properties.kind`, `properties.style`) | direkt von OL les-/schreibbar, Undo = Snapshots, Backup = Datei |
| Backend | **Node.js (Fastify)** | eine Sprache, Server-Logik für Proxy/Cache/Locks |
| Datenbank | **PostgreSQL** (eigener Container) | gleichzeitige Schreibzugriffe vieler Nutzer, Transaktionen, `jsonb` für Plan-Inhalte, `pg_dump` für Backups |
| Passwörter | **Argon2id** mit Salt je Passwort | Sicherheitsanforderung |
| Texte | i18n (Sprachdateien) | zunächst nur Deutsch |
| Kachel-Proxy + Cache | im Backend, Cache im Volume | Datenschutz-Entscheidung, gleiche Herkunft → keine CORS-Probleme beim Export |
| Export | im Browser: Hintergrund in Teilbildern + jsPDF/svg2pdf für Vektoren | kein Server-Rendering nötig |
| Deployment | `docker compose up`: App-Container + PostgreSQL-Container + Volumes, Image aus GHCR | Ziel des Nutzers |

## 6. Rechtliches / Abgrenzung

- **Keine** Übernahme von Name, Logo, Texten, Screenshots, Icons oder Schilder-Grafiken von beschilderungsplan.de. Nur Funktionsideen.
- **Verkehrszeichen-Grafiken:** amtliche Zeichen sind gemeinfrei (§ 5 UrhG); SVGs z. B. von Wikimedia Commons, **Lizenz je Datei prüfen**.
- **RSA 21 / Regelpläne:** Richtlinientext ist geschützt (FGSV). Eigene Zeichenpakete („B I/5 → diese Zeichen“) ja, Regelplan-Grafiken nein.
- **Kartendaten:** Attribution beachten (BKG CC BY 4.0, OSM ODbL, DOP-Lizenzen je Land). Nominatim: max. 1 Anfrage/s, eigener User-Agent.
- Hinweis in der App: Der Plan ersetzt nicht die Prüfung durch eine nach MVAS qualifizierte Person bzw. die Anordnung der Behörde.

## 7. Risiken

- **Zeichenkatalog** ist der größte Datenaufwand (benannte, einheitlich dimensionierte SVGs inkl. Varianten). Leere Vorlagen + Textfelder (Anhang A, Runde 2) reduzieren ihn stark.
- **Maßstäblicher PDF-Export bis A0** (Auflösung, Canvas-Grenzen, Teilbilder) → erster Prototyp.
- **Verfügbarkeit/Lizenz der Landes-DOP-Dienste** über Proxy und Cache.
- **Nominatim-Limits** bei vielen Nutzern → Suche nur bei Enter, Cache der Ergebnisse.

## 8. Phasen

1. **Phase 0 (fast fertig):** Recherche, offene Punkte aus §0 klären.
2. **Prototyp:** Kachel-Proxy + Cache, basemap.de + 1–2 DOP-Dienste, Export einer Teilbild-Karte mit Vektor-Schriftfeld als PDF (A4 und A0).
3. **MVP (P0):** Docker/GHCR, Login + Admin, Projekte/Pläne inkl. Archiv/Papierkorb, Sperre, Autosave, Editor (Katalog, Schilder mit Zusatzzeichen, Zeichen-Controller, Linien/Flächen/Pfeile/Text/Maßband, Schilder entlang einer Linie, Kartendrehung, Undo/Redo), Export mit Schriftfeld/Legende/Revisionen, Schilderübersicht.
4. **P1:** Ebenen, Mehrfachauswahl + Vorlagen, Favoriten, Kombinationen, Regelplan-Pakete, eigene Schilder, PDF/Bild- und weißer Hintergrund, Lese-Link, frühere Exporte, Element sperren.
5. **P2:** Prinzipzeichnung, GPX, DXF-Import (Export seit M19), Volumen/Material, Antrag § 45 StVO.

---

## Anhang A: Screenshot-Auswertung (Runden 1–9)

> Historische Detailnotizen in der Reihenfolge der Auswertung. **Bei Widersprüchen gilt §1.** Offene Fragen und fehlende Bilder stehen gesammelt in §0.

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

---

## Anhang B: Fragenkatalog mit Status

✅ beantwortet · ❓ offen (siehe §0.1) · ➖ entfallen

| Nr. | Frage (kurz) | Status |
|---|---|---|
| 1 | Eine Firma oder mehrere? | ✅ eine Firma |
| 2 | Login? | ✅ Login, Rollen user/admin |
| 3 | Backend-Technik | ✅ Node.js/Fastify + PostgreSQL |
| 4 | Bundesländer zuerst | ✅ deutschlandweit |
| 5 | Schilderkatalog: Quelle/Umfang | ✅ Wikimedia Commons |
| 6 | Schildgröße maßstäblich? | ✅ in Kartenmetern, überzeichnet, globaler Faktor |
| 7 | Plankopf-Vorlage | ✅ durch 18/20 geklärt |
| 8 | Antrag § 45 StVO | ❓ 💤 |
| 9 | Street View | ✅ gestrichen |
| 10 | KI-Entwurf | ✅ gestrichen |
| 11 | DXF/DWG | Export ✅ (M19), Import ❓ 💤 |
| 12 | Tablet | ✅ Desktop zuerst |
| 13 | Nur Deutsch | ✅ Deutsch, seit M18 auch Englisch |
| 14 | Offline/Intranet | ✅ offenes Internet |
| 15 | Was ist „Prinzipzeichnung“? | ✅ Straßen-Generator (Runde 8), P2 |
| 16 | GPX | ❓ 💤 |
| 17 | Schild-Editor nach Vorlagenwahl | ✅ teilweise (Runde 5) |
| 18 | Pflichtfelder Schriftfeld | ✅ + Bauherr, Zeitraum, Revisionen |
| 19 | Legende mit Linien/Flächen? | ✅ ja |
| 20 | Fußzeile oder Box | ✅ Box unten rechts |
| 21 | Tab „Optionale Funktionen“ | ❓ Screenshot (💤) |
| 22 | Hosting | ✅ docker compose |
| 23 | Reverse-Proxy | ✅ Nutzer wählt |
| 24 | Backups | ✅ Volume |
| 25 | Updates | ✅ GHCR |
| 26 | Speichern | ✅ Autosave |
| 27 | Gleichzeitiges Bearbeiten | ✅ eine Person (Sperre) |
| 28 | Datenschutz externe Dienste | ✅ nur über Server-Proxy |
| 29 | Browser | ✅ Chrome, Firefox, Safari |
| 30 | E-Mail-Versand | ✅ nein |
| 31 | Koordinaten | ✅ UTM 32 |
| 32 | Maßstäbe/Formate | ✅ A4–A0, Maßstab frei |
| 33 | Regelpläne | ❓ |
| 34 | Eigene Symbole | ❓ |
| 35 | Revisionstabelle | ✅ ja |
| 36 | Zusatzangaben | ✅ Zeitraum der Maßnahme |
| 37 | Beschriftung an Schildern | ✅ ja |
| 38 | Graustufen-Export | ❓ 💤 |
| 39 | Import aus beschilderungsplan.de | ✅ nein |
| 40 | Privat/Open Source | ✅ Open Source |
| 41 | Name/Logo | ✅ EasyVZP |
| 42 | Kartenumfang beim Setup | ➖ (Karten auf Abruf) |
| 43 | Luftbilder über Proxy ok? | ✅ ja |
| 44 | Updates der Kartendaten | ➖ (kein Import) |
| 45 | Admin darf Sperre aufheben | ✅ ja |
| 46 | Revisionen automatisch/manuell | ✅ manuell |
| 47 | Druckauflösung A1/A0 | ✅ 150 dpi (Tabelle in §1) |
| 48 | Sichtbarkeit der Projekte | ✅ alle sehen alle |
| 49 | Proxy-Cache | ✅ ja, großzügig |
| 50 | MVAS-Nachweis | ✅ nur Hinweis für Admins |
| 51 | Wer unterschreibt | ✅ verantwortliche Person |
| 52 | Radius Vorab-Laden | ✅ Planausdehnung + 1 km |
| 53 | Open-Source-Lizenz | ✅ AGPL-3.0 |

**Begründung der Druckauflösung (zu 47):** Nur der Kartenhintergrund ist Raster; Schilder, Linien, Texte, Schriftfeld, Legende und Maßstab sind Vektor. DOP20 liefert auf Papier höchstens ≈ 0,127 × N dpi (1:250 ≈ 32, 1:500 ≈ 64, 1:1000 ≈ 127, 1:2000 ≈ 254 dpi); mehr dpi vergrößern bei Luftbildern nur die Datei. A0 bei 150 dpi ≈ 4 970 × 7 020 px (≈ 35 MP) → Hintergrund in Teilbildern (z. B. 2048 px) rendern.

## Quellen

- https://beschilderungsplan.de/ und Sitemap (`/functions/*`, `/prices`, `/about`, `/guide/verkehrszeichenplan-erstellen-anleitung`, `/anwendungsbereiche/*`)
- JS-Bundles `/assets/SignPlanEditor-*.js`, `/assets/MapLayers-*.js`, `/assets/maps-*.js` (nur auf Libraries und Hosts ausgewertet)
- 57 Screenshots und ein exportiertes PDF aus der App (nicht im Repo, enthalten persönliche Daten)
- DOP-Übersichten: gauss.whz.de/veribus/dop.html, manual.eneka.de (WMS-Dienste), help.emd.dk (WMS-Server Deutschland), AdV-MIS
- Weitere Anbieter zum Vergleich: verkehrszeichen-planer.de, roadkeeper.de, edv-dr-haller.de (RSA-Assistent), moravia-akademie.de (Baukasten RSA 21)
- Kommunale Anforderungen: Leitfaden Freiburg 2024, München „Verkehrszeichenplan Anforderungen“, Frankfurt „36_10 Verkehrszeichenplan Informationen“
