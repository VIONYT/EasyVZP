# Projekte und Pläne

Ein **Projekt** fasst zusammengehörige **Pläne** zusammen (z. B. eine Baumaßnahme mit mehreren Bauphasen oder
Varianten). Es gibt eine Firma je Installation: **alle Nutzer sehen alle Projekte**.

## Die Planübersicht

Über **Pläne** (oben links) öffnet sich die Übersicht:

- **Ansichten:** **Projekte** (aktiv), **Archiv**, **Papierkorb**
- **Suche** über Projekt- und Plannamen
- je Plan: wer ihn gerade bearbeitet („in Bearbeitung: Name“)
- Klick auf einen Plan öffnet ihn im Editor. Die Adresse im Browser (`#plan=…`) lässt sich als Lesezeichen
  speichern oder an Kollegen schicken.

## Anlegen

- **Neues Projekt:** nur ein Name.
- **Plan erstellen:** Name, Projekt (vorgewählt ist das zuletzt geänderte), Hintergrund:
  - **Karte / Luftbild:** Grundkarte und Luftbild umschaltbar. **Startort:** Adresse suchen und mit Enter
    bestätigen oder Koordinaten eingeben („Breite, Länge“). Ohne eigene Wahl gilt der Firmen-Startort, sonst die
    Deutschlandübersicht.
  - **Weißer Hintergrund:** Blatt mit Breite und Länge in Metern (1–5000 m), z. B. für Prinzipzeichnungen.
  - Der Hintergrund kann später nicht geändert werden.

## Menü eines Projekts / Plans

| Aktion | Projekt | Plan |
|---|---|---|
| Umbenennen | ✓ | ✓ |
| Kopieren | – | ✓ (Kopie im selben Projekt, Name „… (Kopie)“) |
| Verschieben | – | ✓ (in ein anderes Projekt) |
| Archivieren | ✓ (mit allen Plänen) | ✓ |
| In den Papierkorb | ✓ (mit allen Plänen) | ✓ |
| Wiederherstellen | im Archiv / Papierkorb | im Archiv / Papierkorb |

Archivierte Pläne und Pläne im Papierkorb lassen sich ansehen, aber nicht bearbeiten. **Endgültig gelöscht**
wird nur über **Bereinigung → Papierkorb endgültig leeren** (Admins), siehe
[Administration](Administration.md#bereinigung).

## Gleichzeitiges Arbeiten

- Jeder Plan hat höchstens **einen Bearbeiter**. Wer einen freien Plan öffnet, bekommt die Sperre automatisch.
- Alle anderen sehen den Plan **nur lesend** mit dem Hinweis „Nur lesen: Name bearbeitet diesen Plan gerade“.
  Sobald der Plan frei ist, erscheint **Bearbeiten**.
- Öffnet dieselbe Person den Plan in einem zweiten Fenster, ist das zweite Fenster nur lesend.
- Die Sperre wird alle 30 Sekunden erneuert und verfällt 90 Sekunden nach dem Schließen des Fensters (oder wenn
  der Rechner schläft).
- **Admins** können eine Sperre übernehmen (**Bearbeitung übernehmen**), z. B. wenn jemand den Plan offen
  gelassen hat. Das steht im Protokoll; die bisherige Person kann danach nicht mehr speichern.
- Hat jemand anderes den Plan inzwischen geändert, meldet EasyVZP **Konflikt** bzw. **Veraltet** und bietet
  **Neu laden** an – es wird nie unbemerkt fremde Arbeit überschrieben.

## Speichern

Jede Änderung wird nach einer halben Sekunde automatisch gespeichert. Der Zustand steht oben rechts:
**Gespeichert**, **Speichert …**, **Nicht gespeichert – neuer Versuch …** (alle 5 Sekunden, z. B. bei
Netzproblemen), **Konflikt**, **Nur lesen**. Einen Speichern-Knopf gibt es nicht.

## Versionsverlauf

Beim Speichern legt EasyVZP in Abständen von höchstens 15 Minuten (einstellbar mit `PLAN_VERSION_MINUTES`)
einen **Zwischenstand** des Plans an; je Plan bleiben die letzten 50 erhalten. **Verlauf** im Editor zeigt sie mit
Zeitpunkt, Person und Elementzahl:

- **Wiederherstellen** (nur mit Bearbeitungssperre) setzt den Plan auf diesen Stand zurück. Der aktuelle Stand wird
  vorher selbst ein Zwischenstand – das Wiederherstellen lässt sich also wieder rückgängig machen.
- **Als neuen Plan öffnen** legt den Stand als neuen Plan im selben Projekt an, ohne etwas zu überschreiben.

Anders als **Rückgängig** (bis 100 Schritte, nur im offenen Fenster) bleibt der Verlauf über Sitzungen und für alle
Nutzer erhalten – etwa wenn versehentlich viel gelöscht und gespeichert wurde. Leere Stände werden nicht abgelegt.

