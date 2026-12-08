# Sicherheit und Datenschutz

## Konten und Anmeldung

- **Passwörter:** Argon2id (64 MiB Speicher, 3 Durchläufe) mit eigenem, zufälligem Salt je Passwort; ältere
  Hashes werden beim nächsten Login automatisch neu berechnet. Mindestlänge 12 Zeichen.
- **Startpasswörter** (neue Konten, Zurücksetzen) gelten nur bis zum ersten Login; dann muss ein eigenes Passwort
  gesetzt werden.
- **Login-Drosselung:** höchstens 10 Versuche je IP-Adresse und Minute und 5 Fehlversuche je Konto in 15 Minuten.
  Hinter einem Proxy dafür `TRUST_PROXY=true` setzen, sonst sieht die App nur die Proxy-IP.
- **Sitzungen:** zufälliger Schlüssel im Cookie (`HttpOnly`, `SameSite=Lax`, `Secure` bei HTTPS); in der Datenbank
  steht nur dessen SHA-256-Hash. Ende nach 12 Stunden Inaktivität, spätestens nach 30 Tagen, sofort beim
  Abmelden, Deaktivieren oder Zurücksetzen des Passworts.
- **CSRF-Schutz:** Jede ändernde Anfrage braucht einen Sitzungs-Token im Header `X-CSRF-Token`
  (Double-Submit-Cookie).
- **Rollen:** `user` und `admin`; Admin-Endpunkte prüfen die Rolle auf dem Server.

## Eingaben und Uploads

- Alle Anfragen werden mit festen Schemas (zod) geprüft: Längen, Wertebereiche, bekannte Elementarten.
- Plan-Inhalte höchstens 5 MB und 20 000 Elemente.
- Bilder (Logo, Unterschrift max. 512 KB; Lageplan max. 20 MB) werden am Dateiinhalt als PNG oder JPEG erkannt,
  nicht an der Endung. Vorlagen-Vorschauen nur als PNG.
- Texte aus Plänen werden nie als HTML ausgegeben; CSV-Zellen werden gegen Formel-Einschleusung entschärft.
- Der Kachel-Proxy akzeptiert nur feste Quellen und gültige Kachelnummern; Antworten werden auf Typ und Größe
  geprüft.

## Browser-Schutz

Strenge Content-Security-Policy (nur eigene Quellen, keine fremden Skripte, kein Einbetten in fremde Seiten),
weitere Sicherheits-Header über Helmet. HSTS setzt der Reverse-Proxy.

## Lese-Links

32 zufällige Bytes; gespeichert wird nur der SHA-256-Hash. Laufzeit 1–365 Tage, widerrufbar, ungültig bei
archiviertem oder gelöschtem Plan/Projekt, je IP gedrosselt. Details: [Teilen](Teilen.md).

## Betrieb

- App-Container schreibgeschützt, läuft nicht als root; Datenbank nicht von außen erreichbar.
- Keine Geheimnisse im Repository oder Image; Passwörter nur in `.env`.
- Sicherheitsrelevante Aktionen im Protokoll `audit_log` ([Administration](Administration.md#protokoll)).
- Abhängigkeiten: `npm audit` in der CI, Dependabot für Updates.

## Datenschutz

- **Keine Drittanbieter im Browser:** Karten, Luftbilder, Schriften und Adresssuche laufen über den eigenen
  Server. Keine Analyse-, Tracking- oder Werbedienste, keine externen CDNs.
- **Gespeicherte personenbezogene Daten:** Name, E-Mail, Rolle und Unterschrift der Nutzer; Protokolleinträge mit
  IP-Adresse beim Login; Ersteller von Projekten, Plänen, Exporten, Vorlagen und Lese-Links. Plan-Inhalte können
  Angaben zu Bauherren enthalten.
- **An Dritte:** Kartendienste und Nominatim erhalten vom Server nur Kartenausschnitte bzw. Suchbegriffe, keine
  Nutzerdaten.
- **Löschen:** Projekte über Papierkorb und „endgültig leeren“; Konten werden deaktiviert statt gelöscht, damit
  Pläne ihren Ersteller behalten. Für eine vollständige Löschung einer Person muss ein Admin die Daten in der
  Datenbank anonymisieren.
- **Sprache, Favoriten:** Sprachwahl und „Häufig verwendet“ liegen nur im Browser (`localStorage`), Favoriten im
  Konto.
