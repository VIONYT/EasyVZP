# EasyVZP-Handbuch

**EasyVZP** ist eine selbst gehostete Web-App, mit der Firmen der Verkehrssicherung **Verkehrszeichenpläne**
direkt auf der Karte erstellen: Schilder setzen, Absperrungen und Arbeitsbereiche zeichnen, maßstäblich als
PDF ausgeben und mit Behörden oder Bauherren teilen. Die App läuft per Docker auf einem eigenen Server; der
Browser spricht nur mit diesem Server. Lizenz: AGPL-3.0.

## Für wen ist welche Seite?

| Ich möchte … | Seite |
|---|---|
| EasyVZP auf einem Server installieren | [Installation](Installation.md) |
| Einstellungen (`.env`) nachschlagen | [Konfiguration](Konfiguration.md) |
| sichern, aktualisieren, Passwort retten | [Betrieb und Wartung](Betrieb.md) |
| nach der Installation loslegen | [Erste Schritte](Erste-Schritte.md) |
| Projekte und Pläne verwalten | [Projekte und Pläne](Projekte-und-Plaene.md) |
| im Editor zeichnen | [Editor](Editor.md) |
| Tastenkürzel nachschlagen | [Tastenkürzel](Tastenkuerzel.md) |
| PDF, CSV oder DXF erzeugen | [Export](Export.md) |
| einen Plan ohne Konto zeigen | [Teilen (Lese-Links)](Teilen.md) |
| Nutzer, Firmendaten, Bereinigung verwalten | [Administration](Administration.md) |
| wissen, woher Karten und Luftbilder kommen | [Karten und Datenquellen](Karten-und-Datenquellen.md) |
| Sicherheit und Datenschutz prüfen | [Sicherheit und Datenschutz](Sicherheit-und-Datenschutz.md) |
| den Aufbau der Software verstehen | [Architektur](Architektur.md) |
| die HTTP-Schnittstelle nachschlagen | [API](API.md) |
| mitentwickeln, testen, veröffentlichen | [Entwicklung](Entwicklung.md) |
| ein Problem lösen | [Fehlerbehebung und FAQ](FAQ.md) |

## Funktionen im Überblick

- **Hintergrund:** Grundkarte (basemap.de), Luftbilder aller 16 Bundesländer oder weißes Blatt mit festen Maßen;
  zusätzlich ein eigener **Lageplan** (Bild oder PDF), mit zwei Passpunkten eingepasst.
- **Zeichnen:** Schilderkatalog (StVO-Zeichen, Zusatzzeichen, eigene Texttafeln), Linien, Absperrungen,
  Schutzplanken, Markierungen, Pfeile, Maßband, Flächen, Arbeitsbereiche, Rechtecke, Kreise, Punkte, Texte und
  Schilder entlang einer Linie. Ebenen (z. B. Bauphasen), Vorlagen mit Ordnern, Favoriten.
- **Arbeiten im Team:** alle sehen alle Projekte; automatisches Speichern; ein Bearbeiter je Plan (Sperre).
- **Export:** maßstäbliche PDFs A4–A0 mit Schriftfeld (UTM 32, Revisionen, Unterschrift, Logo), Legende und
  Schilderübersicht; Schilderübersicht als CSV; Plan als DXF für CAD. Frühere Exporte bleiben abrufbar.
- **Teilen:** Lese-Links mit Ablaufdatum für Personen ohne Konto.
- **Sprachen:** Deutsch und Englisch.
- **Datenschutz:** Karten, Luftbilder und Adresssuche holt der Server; der Browser kontaktiert keine Dritten.

## Stand

Version **0.1.0** (Meilensteine M0–M45, siehe `Umsetzungsplan.md` im Repository). Offene Punkte und
Entscheidungen stehen in `Research.md`.

> Die Quelle dieses Handbuchs liegt im Repository unter `docs/wiki/`. Der Workflow „Handbuch“ veröffentlicht sie
> bei jeder Änderung auf `main` automatisch unter [https://vionyt.github.io/EasyVZP/](https://vionyt.github.io/EasyVZP/) – Änderungen bitte im
> Repository vornehmen (siehe [Entwicklung → Handbuch](Entwicklung.md#handbuch-github-pages)).
