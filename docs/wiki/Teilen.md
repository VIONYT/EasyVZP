# Teilen (Lese-Links)

Mit einem **Lese-Link** sehen Behörden, Bauherren oder Subunternehmer einen Plan **ohne Konto** – nur ansehen,
nicht bearbeiten.

## Link erzeugen

1. Im Editor **Teilen …** öffnen.
2. **Gültig (Tage)** wählen (1–365) und **Link erzeugen**.
3. Den Link **sofort kopieren**: Er wird aus Sicherheitsgründen nur einmal angezeigt.

## Was der Empfänger sieht

- den Plan mit allen Elementen auf Karte oder Luftbild (umschaltbar) bzw. weißem Blatt, inklusive Lageplan
- Plan- und Projektname, Gültigkeitsdatum des Links
- **PDF (Stand Datum)** – die neueste gespeicherte Export-PDF, falls vorhanden
- keine Bearbeitungsfunktionen und keinen Zugang zu anderen Plänen oder zu Nutzerkonten

Übertragen wird der ganze Planinhalt, also auch die Schriftfeld-Angaben (z. B. Bauherr, Zeitraum, Beschreibung).

## Verwalten und widerrufen

Im Dialog **Teilen …** stehen alle gültigen Links des Plans mit Ersteller und Ablaufdatum. **Widerrufen**
sperrt einen Link sofort.

Ein Link wird außerdem ungültig, wenn er abläuft oder wenn Plan bzw. Projekt archiviert oder in den Papierkorb
gelegt wird.

## Sicherheit

- Der Link enthält einen zufälligen Schlüssel aus 32 Byte; der Server speichert nur dessen SHA-256-Hash. Wer die
  Datenbank liest, kann daraus keine Links erzeugen.
- Abrufe über Lese-Links sind je IP-Adresse gedrosselt.
- Erzeugen und Widerrufen stehen im Protokoll.
- Wer den Link hat, kann ihn weitergeben – für vertrauliche Pläne kurze Laufzeiten wählen und nach Abschluss
  widerrufen.
