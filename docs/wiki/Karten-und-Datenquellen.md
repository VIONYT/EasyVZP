# Karten und Datenquellen

## Grundsatz: nur der eigene Server

Der Browser lädt **nichts** von fremden Servern. Karten, Luftbilder, Schriften und die Adresssuche holt der
EasyVZP-Server bei Bedarf, speichert Kacheln zwischen und liefert sie aus. Die Dienste erfahren dadurch nur die IP
des Servers und die angefragten Kartenausschnitte, keine Nutzerdaten. Der Server ist kein offener Proxy: die
Liste der Quellen ist fest im Code.

## Grundkarte

**basemap.de** (Vektorkarte des Bundes und der Länder), © basemap.de / BKG, CC BY 4.0. Zoom bis Stufe 15,
darüber wird vergrößert. Schriften: Roboto und Noto Sans (SIL OFL 1.1), aus dem Image ausgeliefert.

## Luftbilder (DOP)

Digitale Orthophotos der Vermessungsverwaltungen aller 16 Länder, abgefragt per WMS in EPSG:3857:

| Land | Quellenvermerk |
|---|---|
| Schleswig-Holstein | © GeoBasis-DE/LVermGeo SH, CC BY 4.0 |
| Hamburg | © Freie und Hansestadt Hamburg, LGV, dl-de/by-2-0 |
| Niedersachsen | © LGLN, CC BY 4.0 |
| Bremen | © Landesamt GeoInformation Bremen, CC BY 4.0 |
| Nordrhein-Westfalen | © GeoBasis-DE / Geobasis NRW, dl-de/zero-2-0 |
| Hessen | © Hessische Verwaltung für Bodenmanagement und Geoinformation, dl-de/zero-2-0 |
| Rheinland-Pfalz | © GeoBasis-DE / LVermGeoRP, dl-de/by-2-0 |
| Baden-Württemberg | © LGL-BW, dl-de/by-2-0 |
| Bayern | © Bayerische Vermessungsverwaltung, CC BY 4.0 |
| Saarland | © GeoBasis DE/LVGL-SL, dl-de/by-2-0 |
| Berlin | © Geoportal Berlin, dl-de/zero-2-0 |
| Brandenburg | © GeoBasis-DE/LGB, dl-de/by-2-0 |
| Mecklenburg-Vorpommern | © GeoBasis-DE/M-V, CC BY 4.0 |
| Sachsen | © GeoSN, dl-de/by-2-0 |
| Sachsen-Anhalt | © GeoBasis-DE / LVermGeo ST, dl-de/by-2-0 |
| Thüringen | © GDI-Th, CC BY 4.0 |

Dienst-Adressen und Ebenen: `apps/server/src/tiles/sources.ts`. Im PDF steht automatisch der Vermerk der Länder,
die im Blatt vorkommen (mit Jahr).

- **Welches Land?** Der Server ermittelt das Land einer Kachel aus den Ländergrenzen (VG2500, © BKG,
  dl-de/by-2-0). Kacheln bis 1,5 km an einer Landesgrenze werden aus den Diensten **aller beteiligten Länder**
  zusammengesetzt (transparente PNGs übereinander, Hauptland oben), damit an Grenzen keine weißen Streifen
  bleiben.
- **Zoom:** Luftbilder ab Stufe 13 bis 20; darunter zeigt die Karte die Grundkarte.
- **Geschwindigkeit:** Landesdienste antworten teils langsam. Deshalb holt der Server Luftbilder als
  **Metakacheln**: ein Bild mit 1024 × 1024 px für 4 × 4 Kacheln, das er zerschneidet und einzeln speichert – je
  nach Land 1,3- bis 16-mal schneller als 16 Einzelabrufe. Außerdem lädt er beim Öffnen eines Plans die Umgebung
  (Ausdehnung + 1 km) im Hintergrund vor, begrenzt durch `TILE_PREFETCH_MAX_TILES`.
- **Störungen:** Antwortet ein Landesdienst nicht oder mit Fehler, bleiben die Kacheln leer; Editor und Export
  weisen darauf hin. Admins prüfen alle Dienste unter **Firmendaten → Luftbild-Dienste prüfen**. Bekannte
  Störungen und Änderungen der Dienste stehen in `Research.md` (z. B. U58: Baden-Württemberg im Dezember 2026).
  Ein bundesweiter Ersatzdienst ist nicht frei verfügbar.

## Adresssuche

**Nominatim** (OpenStreetMap), © OpenStreetMap-Mitwirkende, ODbL. Suche nur in Deutschland, höchstens sechs
Treffer, höchstens eine Anfrage je Sekunde an den Dienst; Ergebnisse werden kurz zwischengespeichert. Eine
eigene Nominatim-Instanz lässt sich mit `NOMINATIM_URL` eintragen. Gesucht wird erst bei Enter, nicht bei jedem
Tastendruck.

## Verkehrszeichen

Die Zeichen stammen von **Wikimedia Commons** und sind als amtliche Werke gemeinfrei; Einzelnachweise je Datei in
`catalog/LICENSES.md`. Die Auswahl steht in `catalog/selection.json` und wird mit dem Workflow „Katalog-Import“
geladen (siehe [Entwicklung](Entwicklung.md#schilderkatalog)). Eigene Tafeln (gelb, weiß, blau mit Text) erzeugt
EasyVZP selbst.

## Kachel-Cache

Alle abgerufenen Kacheln liegen im Volume `tilecache`, bis `TILE_CACHE_MAX_GB` erreicht ist; dann werden die am
längsten nicht benutzten gelöscht. Der Cache kann jederzeit geleert werden ([Betrieb](Betrieb.md#kachel-cache)).
