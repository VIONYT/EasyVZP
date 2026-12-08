# Editor

Der Editor zeigt links den **Schilderkatalog**, in der Mitte die **Karte**, oben die **Werkzeugleiste** und rechts
(über der Karte) die Bereiche **Eigenschaften**, **Ebenen**, **Lageplan** und **Export**. Die rechten Bereiche
lassen sich mit **‹ / ›** einklappen; die Karte springt dabei nicht.

## Karte bedienen

- **Verschieben:** mit der Maus ziehen; **Zoomen:** Mausrad oder Doppelklick.
- **Drehen:** Feld **Kartendrehung** (Grad) oder Alt+Shift+Ziehen; **Norden oben** setzt zurück. Neue
  Exportbereiche übernehmen die aktuelle Drehung – so lassen sich schräg verlaufende Straßen formatfüllend
  drucken.
- **Adresssuche:** Feld „Adresse oder Koordinaten suchen …“, mit **Enter** suchen, Treffer wählen. Koordinaten
  als „Breite, Länge“ (z. B. `52.37, 9.73`) springen direkt.
- **Karte / Luftbild:** Umschalter oben (nur bei Kartenplänen). Luftbilder erscheinen ab Zoomstufe 13, darunter
  die Grundkarte. Fällt ein Landesdienst aus, erscheint ein gelber Hinweis mit **Zur Karte wechseln**.

## Schilderkatalog

- **Suchen** nach Nummer oder Name („250“, „Baustelle“), **Kategorie** wählen: Gefahrzeichen, Vorfahrtzeichen,
  Vorschriftzeichen, Richtzeichen, Umleitung, Überleitungs- und Einengungstafeln, Verkehrseinrichtungen,
  Zusatzzeichen, Eigene Tafeln (Text), dazu **Favoriten**, **Häufig verwendet** und **Vorlagen**.
- **Setzen:** Zeichen in die Karte **ziehen** – oder Zeichen **anklicken** und dann in die Karte klicken (auf
  dem Tablet antippen). Esc beendet das Setzen.
- **Favoriten:** Stern ☆ an einem Zeichen; sie gehören zum Konto. „Häufig verwendet“ zählt je Person im
  jeweiligen Browser.
- **Kompakt** zeigt mehr Zeichen je Zeile. **Katalog einklappen** (‹) schafft Platz; auf Bildschirmen unter
  1100 px Breite ist er anfangs eingeklappt.
- Neue Schilder bekommen die **Standard-Schildergröße** der Firma (Standard 6 m, längere Seite).
- Die Schildnamen sind die amtlichen deutschen Bezeichnungen und werden auch in der englischen Oberfläche
  nicht übersetzt.

## Zeichenwerkzeuge

| Werkzeug | Kürzel | Ergebnis |
|---|---|---|
| Linie | Shift+L | Polylinie, Farbe und Strichstärke wählbar |
| Absperrung | Shift+B | rot-weiße Absperrung (0,8 m breit) |
| Schutzplanke | Shift+G | graue Schutzplanke |
| Markierung | Shift+Y | gelbe Baustellenmarkierung, gestrichelt 3 m / 6 m |
| Pfeil | Shift+P | Linie mit Pfeilspitze |
| Maßband | Shift+M | Messlinie mit Längenangabe (wird nicht in Legende/Übersicht gezählt) |
| Fläche | Shift+F | Polygon, Füllung keine / Farbe / Schraffur |
| Arbeitsbereich | Shift+W | rot schraffierte Fläche, in der Schilderübersicht mit m² |
| Rechteck | Shift+R | zwei Klicks für gegenüberliegende Ecken; Breite/Länge später exakt einstellbar |
| Kreis | Shift+K | Mittelpunkt und Radius; Radius später exakt einstellbar |
| Punkt | Shift+O | farbiger Punkt mit Durchmesser |
| Text | Shift+T | Textfeld mit Größe, fett/kursiv, Hintergrund, Rahmen |
| Schilder entlang Linie | Shift+S | Linie, an der ein Schild im festen Abstand wiederholt und ausgerichtet wird (z. B. Leitbaken) |

**Linien zeichnen:** Klicks setzen Punkte; **Enter** oder Doppelklick beendet, **Backspace** entfernt den letzten
Punkt, **Esc** bricht ab. **Shift** gedrückt halten rastet die Richtung auf 15° ein (auf dem Tablet:
Schalter **15°-Raster**). Unten erscheinen **Länge** und **Richtung** des aktuellen Abschnitts; mit **Punkt
setzen** wird ein Abschnitt exakt nach eingegebenen Werten gesetzt, **Winkel sperren** hält die Richtung fest.
Punkte rasten an vorhandenen Elementen ein.

**Mehrere zeichnen:** Ist der Schalter an, bleibt das Werkzeug nach jedem Element aktiv.

## Auswählen und bearbeiten

- **Klick** wählt ein Element; **Shift+Klick** fügt hinzu oder entfernt; **Strg/Cmd + Rahmen ziehen** wählt
  alles im Rahmen. Auf dem Tablet: Schalter **Mehrfachauswahl (antippen)**.
- **Verschieben:** ausgewähltes Element ziehen (mehrere gemeinsam). **Eckpunkte** einer Linie/Fläche ziehen;
  Klick auf eine Kante fügt einen Punkt ein.
- **Entf** oder **Backspace** löscht die Auswahl.
- **Kopieren / Einfügen:** Strg+C kopiert die Auswahl, Strg+V fügt sie in der Kartenmitte ein – auch in einem
  anderen Plan oder Browser-Tab (die Zwischenablage liegt im Browser, Abstände bleiben in Metern erhalten).
- **Suche im Plan:** Feld „Im Plan suchen …“ findet Elemente nach Zeichennummer, Name, Zusatzzeichen oder Text;
  ein Treffer wird ausgewählt und angezeigt.
- **Rückgängig / Wiederholen:** Knöpfe oben oder Strg+Z / Strg+Shift+Z / Strg+Y; bis zu 100 Schritte, auch für
  Ebenen-Änderungen.

### Eigenschaften je Element

| Element | Einstellungen |
|---|---|
| Schild | Größe (längere Seite), Drehung (±15°-Knöpfe), Spiegeln, Durchstreichen, Beschriftung, **Zusatzzeichen** (hinzufügen, Reihenfolge, auch mit eigenem Text), Text eigener Tafeln |
| Schilder entlang Linie | Schild, Größe, Abstand, Drehung zur Linie, auf die andere Seite drehen (180°), Linie anzeigen, **Fortsetzen** (Linie verlängern); Anzeige der Schilderzahl und Länge |
| Linie | Art, Farbe, Strichstärke, gestrichelt, Länge anzeigen |
| Fläche / Arbeitsbereich | Farbe, Füllung, Seitenlängen anzeigen, Fläche anzeigen |
| Rechteck / Kreis | zusätzlich Breite × Länge bzw. Radius in Metern |
| Punkt | Farbe, Durchmesser, Beschriftung |
| Text | Text, Schriftgröße, fett, kursiv, Hintergrund, Rahmen, Farbe |

Für alle: **Ebene**, **Gesperrt** (nicht verschieben/ändern/löschen), **Duplizieren**, **Als Vorlage**,
Löschen.

**Mehrfachauswahl:** gemeinsame **Größe** aller Schilder und **Farbe** aller Elemente, **Gemeinsam drehen**
(15°-Schritte um die Mitte der Auswahl), **Ausrichten** (links, mittig, rechts, oben, mittig, unten – bezogen
auf den Bildschirm, also auch bei gedrehter Karte) und ab drei Elementen **gleichmäßig verteilen**, **Alle sperren / entsperren**, **Als Vorlage**.

## Ebenen

Knopf **Ebene: Name** öffnet die Ebenenliste. Typische Nutzung: Bestand, Bauphase 1, Bauphase 2 …

- **●** macht eine Ebene **aktiv** – neue Elemente landen dort.
- Ebenen lassen sich **ausblenden**, **sperren**, **umbenennen**, **nach oben/unten** schieben (oben = obenauf
  gezeichnet) und **löschen** (ihre Elemente wandern in die erste verbleibende Ebene).
- Elemente ausgeblendeter oder gesperrter Ebenen sind nicht auswählbar.
- Ein Element wechselt die Ebene über das Feld **Ebene** in den Eigenschaften.
- Im Export wählt man **je Blatt**, welche Ebenen gedruckt werden – so entsteht aus einem Plan ein PDF mit einem
  Blatt je Bauphase.

## Vorlagen

Wiederkehrende Anordnungen (z. B. „Halbseitige Sperrung mit Ampel“) als Vorlage speichern:

1. Elemente auswählen, **Als Vorlage** wählen.
2. Name und optional **Ordner** eingeben (vorhandene Ordner werden vorgeschlagen). Ein Vorschaubild entsteht
   automatisch.
3. Im Katalog unter **Vorlagen** erscheint sie für **alle** Nutzer, nach Ordnern gruppiert; setzen wie ein Schild.

Ersteller und Admins können eine Vorlage umbenennen (✎), in einen anderen Ordner verschieben (📁) und löschen (✕).
Vorlagen speichern Abstände in Metern, nicht den Ort – sie passen überall.

## Lageplan als Hintergrund

Knopf **Lageplan** (rechts): ein Bild (PNG/JPEG) oder die erste Seite eines PDFs (max. 20 MB) über die Karte
legen, z. B. einen Ausführungsplan.

1. **Bild oder PDF wählen …**
2. **Mit 2 Punkten einpassen:** Punkt 1 im Lageplan anklicken (z. B. Gebäudeecke), denselben Punkt in der
   Karte anklicken; dasselbe für Punkt 2. Der Lageplan wird verschoben, gedreht und skaliert.
3. **Deckkraft** einstellen, **Anzeigen** ein/aus, **Lageplan entfernen**.

Der Lageplan wird im PDF-Export mitgedruckt, beim DXF-Export als Bild mit Weltdatei beigelegt
([Export](Export.md#dxf-für-cad)) und in Lese-Links angezeigt. Er gehört zum Plan (eine Datei je
Plan).

## Tablet

EasyVZP ist für den Desktop gebaut, lässt sich aber auf Tablets (ab ca. 1024 × 768) ohne Tastatur bedienen:

- **Zeichnen:** Knöpfe **Fertig**, **Letzten Punkt entfernen**, **Abbrechen** und **15°-Raster**.
- **Schilder setzen:** Zeichen antippen, dann die Stelle in der Karte; **Fertig** beendet das Setzen. Oder das
  Zeichen (bzw. eine Vorlage) mit dem Finger **seitlich aus dem Katalog auf die Karte ziehen** – senkrecht wischen
  scrollt weiter die Liste.
- **Auswählen:** **Mehrfachauswahl (antippen)** ergänzt die Auswahl je Antippen; **Rahmen** schaltet für einen Zug
  die Rahmenauswahl ein – mit dem Finger ziehen wählt alles darin aus, statt die Karte zu verschieben.
- **Kopieren und Einfügen:** **Kopieren** in den Eigenschaften (auch bei Mehrfachauswahl), dann **Einfügen** in der
  Werkzeugleiste und die Zielstelle antippen – auch in einem anderen Plan; **Fertig** beendet das Einfügen.
- Katalog einklappbar, größere Bedienelemente bei Touch.

Siehe auch [Tastenkürzel](Tastenkuerzel.md) und [Export](Export.md).
