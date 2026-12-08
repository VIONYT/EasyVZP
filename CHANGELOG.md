# Änderungen

Alle nennenswerten Änderungen an EasyVZP. Versionen folgen [Semantic Versioning](https://semver.org/lang/de/);
das Image liegt unter `ghcr.io/vionyt/easyvzp:<version>`.

## [0.1.0] – erste Veröffentlichung

### Pläne zeichnen

- Projekte und Pläne auf der Karte (basemap.de) oder auf einem weißen Blatt; Archiv und Papierkorb; Kopieren,
  Umbenennen, Verschieben.
- Schilderkatalog nach StVO (Gefahr-, Vorschrift-, Richt-, Zusatz- und Verkehrseinrichtungen) mit Suche,
  Favoriten, „Häufig benutzt“, eigenen Tafeln und Vorlagen in Ordnern; Ziehen per Maus oder Finger.
- Zeichenwerkzeuge: Linie, Absperrung, Schutzplanke, Markierung, Pfeil, Maßband, Fläche, Arbeitsbereich,
  Rechteck, Kreis, Punkt, Text, Schilder entlang einer Linie; Einrasten, 15°-Raster, Länge/Richtung per Eingabe.
- Schild-Eigenschaften: Größe, Drehung, Spiegeln, durchgestrichen, Zusatzzeichen, Beschriftung.
- Mehrfachauswahl (auch Rahmen), Ausrichten/Verteilen, Kopieren und Einfügen zwischen Plänen, Suche im Plan,
  Rückgängig/Wiederholen, Tastenkürzel.
- Ebenen mit Sichtbarkeit, Sperre und Reihenfolge; je Exportblatt wählbar.
- Luftbilder aller 16 Länder (DOP-WMS) als ein Hintergrund, auch über Landesgrenzen hinweg; Adresssuche
  (Nominatim); Lageplan (Bild oder PDF) mit zwei Passpunkten einpassen.
- Automatisches Speichern, ein Bearbeiter je Plan (Bearbeitungssperre), Versionsverlauf mit Wiederherstellen.
- Tablet-Bedienung (Touch), Oberfläche auf Deutsch und Englisch.

### Export

- PDF A4–A0 im frei wählbaren Maßstab, mehrere Blätter, gedreht; Hintergrund als Raster, alles andere als Vektor.
- Schriftfeld unten rechts (UTM 32, Revisionen, Zeitraum, Bauherr, Logo, Unterschrift der verantwortlichen
  Person), Legende, Schilderübersicht, Nordpfeil, Quellenvermerke.
- Schilderübersicht als CSV für Excel.
- DXF (R12) in UTM 32 für CAD: Ebenen als Layer, Schilder und Zusatzzeichen als Blöcke mit vereinfachter Grafik,
  Linientypen, Schraffuren, Farbfüllungen; mit Lageplan als ZIP inklusive Weltdatei.
- Frühere Exporte abrufbar und als Plan wiederherstellbar; Lese-Links ohne Konto mit Ablaufdatum.

### Betrieb und Sicherheit

- `docker compose` mit PostgreSQL, Daten nur in Volumes; Image über GHCR; hinter beliebigem Reverse-Proxy.
- Konten mit Rollen `user`/`admin`, Passwörter mit Argon2id, sichere Sitzungen, CSRF-Schutz,
  Login-Drosselung, Startpasswörter, Notfall-Zugang per Kommandozeile.
- Firmendaten und Vorgaben (Startort, Schildgröße, Beschreibung); Unterschriften nur mit Freigabe der Person.
- Admin: Bereinigung alter Projekte, Speicherplatz-Übersicht, Prüfung der Luftbild-Dienste, Protokoll mit Filter
  und CSV, Aufbewahrungsfristen (`AUDIT_RETENTION_DAYS`, `AUDIT_IP_DAYS`).
- Kachel-Cache im Volume mit Größengrenze und Vorab-Laden rund um den Plan; Kartenzugriff nur mit Sitzung oder
  Lese-Link.

### Bekannte Grenzen

- Tablets nur in der Browser-Emulation getestet, nicht auf echten Geräten.
- DXF in AutoCAD, BricsCAD und LibreCAD nicht von Hand geprüft (Datei besteht die Prüfung mit ezdxf).
- Luftbild Baden-Württemberg: Landesdienst meldete bei der letzten Prüfung einen Fehler beim Anbieter.
- Drosselungen gelten je App-Container (eine Instanz vorgesehen).

[0.1.0]: https://github.com/vionyt/easyvzp/releases/tag/v0.1.0
