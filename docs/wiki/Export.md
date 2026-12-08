# Export

**Export …** (oben rechts im Editor) öffnet das Export-Panel mit drei Reitern: **1 · Bereiche**,
**2 · Schriftfeld** und **Frühere**. Darunter liegen die Knöpfe für PDF, CSV und DXF.

## PDF

### 1 · Bereiche (Blätter)

Jeder **Bereich** wird eine PDF-Seite. Er erscheint als Rahmen auf der Karte und lässt sich dort verschieben.

- **Bereich in Kartenmitte hinzufügen** – übernimmt die aktuelle Kartendrehung
- je Bereich: **Papierformat** A4–A0, **quer/hoch**, **Maßstab** frei (z. B. 1:250, 1:500, 1:1000),
  **Drehung**, **Zeigen** (Karte dorthin), **Ebenen auf diesem Blatt**, Entfernen
- **Auflösung** des Hintergrunds: Standard A4/A3 300 dpi, A2 200 dpi, A1/A0 150 dpi; änderbar

Der Kartenhintergrund (Grundkarte, Luftbild, Lageplan) wird als Raster gedruckt, alle gezeichneten Elemente,
Schilder und Texte als **Vektor** – sie bleiben beim Vergrößern scharf.

### 2 · Schriftfeld

Das Schriftfeld steht **unten rechts** auf jedem Kartenblatt:

- **Plan** und **Projekt**, **Ort / Adresse**, **Bauherr**, **Maßnahme von … bis**, **Beschreibung** (leer =
  Standardbeschreibung der Firma)
- **Maßstab / Format**, **Mitte in UTM 32 (ETRS89)**, **Maßstabsleiste**
- **Zeichnungsdatum**, **Version**, Blattnummer
- **Revisionen** (Index, Datum, Änderung, Name) – von Hand gepflegt
- Firmendaten mit **Logo**, USt-IdNr. und Zulassungsnummer
- **Verantwortliche Person (unterschreibt)** mit deren gespeicherter **Unterschrift**

Unter **Inhalt** lassen sich Logo, Unterschrift, Legende und Schilderübersicht abwählen.

### Legende

Über dem Schriftfeld steht die **Legende** mit allen auf dem Blatt gedruckten Zeichen, Linien- und Flächenarten.
Einträge lassen sich abwählen und umbenennen. Reicht der Platz nicht, steht „Legende (x von y)“.

### Schilderübersicht

Die letzte Seite (A4 hoch) listet alle Schilder mit Bild, Nummer, Bezeichnung und **Stückzahl** (auch
Zusatzzeichen und Schilder entlang Linien), Absperrungen, Schutzplanken und Markierungen in **Metern** und
Arbeitsbereiche in **m²**.

### PDF erzeugen

**PDF erzeugen (n Blätter)** baut das PDF im Browser (Fortschrittsbalken), lädt es herunter und speichert es
zusätzlich unter **Frühere**. Große Formate mit Luftbild brauchen einige Zeit; vorher geladene Kacheln (der Server
lädt die Umgebung eines Plans im Hintergrund vor) beschleunigen das deutlich.

Im PDF steht automatisch der **Quellenvermerk** der Grundkarte bzw. der Luftbilder aller beteiligten Länder.
Fehlten beim Erzeugen Luftbildkacheln (Landesdienst gestört), warnt EasyVZP nach dem Export.

Das PDF enthält den Plan-Stand als Metadaten; daraus kann ein früherer Stand wiederhergestellt werden.

## Schilderübersicht als CSV

**Schilderübersicht als Excel (CSV)** lädt dieselbe Liste als CSV: Zeichen, Bezeichnung, Menge, Einheit.
Deutsch mit Semikolon und Dezimalkomma, Englisch mit Komma und Dezimalpunkt – so öffnet Excel die Datei direkt.
Zellen, die mit `=`, `+`, `-` oder `@` beginnen, werden entschärft (keine Formeln aus Planinhalten).

## DXF für CAD

**DXF für CAD (UTM 32)** lädt den ganzen Plan als DXF-Datei (Format R12, ASCII), die praktisch jedes
CAD-Programm öffnet:

- Koordinaten in **UTM Zone 32 / ETRS89 (EPSG:25832)** in Metern – passt zu amtlichen Lageplänen
- je **Planebene ein DXF-Layer**; ausgeblendete Ebenen sind ausgeschaltet
- **Schilder als Blöcke** `VZ_<Nummer>` mit **vereinfachter Schildgrafik** aus dem Katalog: farbige Flächen
  (SOLID) und Linien, Kurven in kurze Stücke zerlegt, Farben auf AutoCAD-Grundfarben gerundet. Eigene Tafeln
  (und Schilder, deren Grafik sich nicht laden lässt) bekommen nur einen Umriss mit Nummer bzw. Text. Größe
  und Drehung stehen an der Einfügung, Drehungen sind auf Gitternord umgerechnet. **Zusatzzeichen** sind eigene Blöcke darunter, so breit wie das Schild und mitgedreht;
  Tafeltexte stehen als Text im Schild.
- Linien und Flächen als Polylinien mit Strichbreite; gestrichelte Linien als eigener Linientyp in Metern;
  Schraffuren als 45°-Linien
- **Absperrung rot-weiß**: weiße Polylinie, darüber rot gestrichelt (1,5 m / 1,5 m)
- **Farbfüllung** als gefüllte Flächen (SOLID) in der Farbe der Fläche – deckend, nicht durchscheinend
  wie auf der Karte
- Farben auf die AutoCAD-Grundfarben gerundet

Das Umrechnen der Grafiken dauert beim ersten DXF je Schild etwa eine halbe Sekunde; danach sind sie bis zum
Neuladen der Seite zwischengespeichert. Der Kartenhintergrund (Grundkarte, Luftbild) ist nicht enthalten.

**Mit Lageplan** heißt der Knopf **DXF + Lageplan (ZIP, UTM 32)** und lädt ein ZIP:

| Datei | Inhalt |
|---|---|
| `<Plan>.dxf` | der Plan wie oben |
| `<Plan>-lageplan.png` bzw. `.jpg` | das Lageplan-Bild wie hochgeladen |
| `<Plan>-lageplan.pgw` bzw. `.jgw` | Weltdatei: Lage, Maßstab und Drehung des Bildes in UTM 32 |
| `<Plan>-lageplan.prj` | Koordinatensystem ETRS89 / UTM 32N (EPSG:25832) |

Das Format R12 kann keine Bilder einbetten. CAD- und GIS-Programme lesen Bild und Weltdatei als georeferenziertes
Raster ein (z. B. QGIS direkt, AutoCAD Map über „Bild einfügen“ mit Weltdatei, BricsCAD ebenso); es liegt dann
deckungsgleich unter der DXF. Die Lage stammt aus dem Einpassen mit zwei Punkten im Editor.

## Frühere Exporte

Reiter **Frühere** listet alle gespeicherten PDF-Exporte des Plans mit Datum, Person und Blättern:

- **PDF** – erneut herunterladen
- **Auf Karte** – die damaligen Blattbereiche anzeigen; **Bereiche übernehmen** setzt sie als aktuelle Bereiche
- **Als neuen Plan öffnen** – den damaligen Plan-Stand als neuen Plan im selben Projekt anlegen
- Löschen (Ersteller oder Admins)

Die neueste gespeicherte PDF ist auch über Lese-Links abrufbar ([Teilen](Teilen.md)). Die maximale Größe einer
gespeicherten PDF legt `EXPORT_MAX_MB` fest.
