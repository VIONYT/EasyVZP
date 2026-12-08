# Erste Schritte

## 1. Als Admin anmelden

Mit `ADMIN_EMAIL` und `ADMIN_INITIAL_PASSWORD` aus der `.env` anmelden. EasyVZP verlangt sofort ein eigenes
Passwort (mindestens 12 Zeichen).

Auf der Anmeldeseite und im Profil lässt sich die Sprache wählen (**Deutsch** / **English**). Ohne Wahl gilt
die Sprache des Browsers. Die Wahl wird im Browser gespeichert.

## 2. Firmendaten eintragen

Menü **Firmendaten** (nur Admins):

- Firmenname, USt-IdNr., Zulassungsnummer, Firmen-E-Mail – erscheinen im Schriftfeld jedes PDFs
- **Logo** (PNG/JPEG, max. 512 KB) – oben im Schriftfeld
- **Firmen-Startort** – neue Kartenpläne öffnen dort (Adresse suchen, mit Enter bestätigen, Treffer wählen)
- **Standard-Schildergröße** – Größe neu gesetzter Schilder (leer = 6 m)
- **Standardbeschreibung** – steht im Schriftfeld, wenn ein Plan keine eigene Beschreibung hat

Details: [Administration](Administration.md#firmendaten).

## 3. Nutzer anlegen

Menü **Nutzer → Nutzer anlegen**: Name, E-Mail, Rolle (**Nutzer** oder **Admin**). EasyVZP zeigt ein
**Startpasswort**, das nur jetzt sichtbar ist – an die Person weitergeben; beim ersten Login muss sie ein
eigenes Passwort setzen.

> Verkehrszeichenpläne sollen nur Personen mit **MVAS-99-Schulung** erstellen und bearbeiten. EasyVZP prüft
> das nicht; die Verantwortung liegt beim Admin.

## 4. Unterschrift hinterlegen

Jede Person, die Pläne verantwortet, öffnet **Profil** und zeichnet ihre Unterschrift (oder lädt ein Bild hoch).
Sie erscheint im Schriftfeld, wenn die Person im Export als **verantwortliche Person** gewählt ist und den Plan
selbst exportiert. Sollen auch Kolleginnen und Kollegen ihre Pläne mit dieser Unterschrift exportieren können,
schaltet die Person im Profil **„Andere dürfen meine Unterschrift verwenden“** ein; jede solche Verwendung wird
protokolliert.

## 5. Ersten Plan erstellen

1. **Pläne → Neues Projekt**, Namen vergeben (z. B. Baustelle oder Auftrag).
2. **Plan erstellen**: Name, Projekt, Hintergrund wählen
   - **Karte / Luftbild** – mit optionalem Startort (Adresse oder Koordinaten „52.37, 9.73“, Enter)
   - **Weißer Hintergrund** – Blatt mit Breite × Länge in Metern (z. B. Prinzipskizze)
   Der Hintergrund lässt sich später nicht mehr ändern.
3. Im [Editor](Editor.md) Schilder aus dem Katalog in die Karte ziehen oder anklicken und in die Karte klicken,
   Absperrungen und Arbeitsbereiche zeichnen. Alles wird automatisch gespeichert.
4. **Export …** öffnen, Blattbereich und Maßstab festlegen, Schriftfeld ausfüllen, **PDF erzeugen** –
   siehe [Export](Export.md).
