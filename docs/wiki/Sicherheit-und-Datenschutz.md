# Sicherheit und Datenschutz

## Konten und Anmeldung

- **Passwörter:** Argon2id (64 MiB Speicher, 3 Durchläufe) mit eigenem, zufälligem Salt je Passwort; ältere
  Hashes werden beim nächsten Login automatisch neu berechnet. Mindestlänge 12 Zeichen.
- **Startpasswörter** (neue Konten, Zurücksetzen) gelten nur bis zum ersten Login; dann muss ein eigenes Passwort
  gesetzt werden.
- **Login-Drosselung:** höchstens 10 Versuche je IP-Adresse und Minute und 5 Fehlversuche je Konto und IP in 15
  Minuten – so kann niemand ein fremdes Konto (etwa den Admin) durch absichtliche Fehlversuche aussperren.
  Beim **Passwort ändern** gilt für das aktuelle Passwort eine eigene Grenze (5 Fehlversuche je Person in
  15 Minuten): Wer eine fremde, offene Sitzung hat, kann es nicht durchprobieren; der Login bleibt davon unberührt.
  Fehlversuche und Drosselungen stehen im Protokoll (Seite **Protokoll**, Aktion „Anmeldung fehlgeschlagen“
  bzw. „Anmeldung gedrosselt“) – so fallen Angriffe auf.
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
- Der Kachel-Proxy liefert nur an angemeldete Nutzer oder Empfänger eines gültigen Lese-Links (Cookie, gilt nur für
  `/tiles`), akzeptiert nur feste Quellen und gültige Kachelnummern; Antworten werden auf Typ und Größe
  geprüft.

## Browser-Schutz

Strenge Content-Security-Policy (nur eigene Quellen, keine fremden Skripte, kein Einbetten in fremde Seiten),
weitere Sicherheits-Header über Helmet. HSTS setzt der Reverse-Proxy.

## Bearbeitungssperre

Planinhalt und Lageplan ändern nur, wer die Bearbeitungssperre des Plans hält (ein Bearbeiter je Plan).
Umbenennen, Verschieben, Archivieren und die verantwortliche Person ändern alle Nutzer – alle sehen alle Projekte.

## Bekannte, bewusst getragene Risiken

- **Unterschriften:** Eine Unterschrift gibt der Server nur über einen Plan heraus, für den die Person
  verantwortlich ist: der Person selbst immer, anderen nur, wenn sie das im Profil freigegeben hat und aktiv ist.
  Jede fremde Verwendung steht im Protokoll (`signature_used`). Wer eine Freigabe hat, kann die Person bei einem
  beliebigen Plan als verantwortlich eintragen und exportieren; die Freigabe deshalb nur unter Vertrauten
  erteilen. Das erzeugte PDF enthält die Unterschrift als Bild.
- **Gleiche Rechte für alle Nutzer:** Alle können alle Pläne lesen, Lese-Links erzeugen und widerrufen.
- **Drosselung im Prozess:** Login-, Lese-Link- und Suchgrenzen gelten je App-Container (eine Instanz).
- **Direkter Port hinter Proxy:** Mit `TRUST_PROXY=true` muss der App-Port vom Internet aus unerreichbar sein,
  sonst lassen sich die Client-IP fälschen und die Drosselung umgehen. Läuft der Proxy auf demselben Server,
  `PORT=127.0.0.1:3000` setzen; die Traefik-Vorlage veröffentlicht den Port gar nicht.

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
  IP-Adresse beim Login (IP-Adressen entfernt nach `AUDIT_IP_DAYS`, Standard 30 Tage; Einträge gelöscht nach
  `AUDIT_RETENTION_DAYS`, Standard 365 Tage); Ersteller von Projekten, Plänen, Exporten, Vorlagen und Lese-Links. Plan-Inhalte können
  Angaben zu Bauherren enthalten.
- **An Dritte:** Kartendienste und Nominatim erhalten vom Server nur Kartenausschnitte bzw. Suchbegriffe, keine
  Nutzerdaten.
- **Löschen:** Projekte über Papierkorb und „endgültig leeren“; Konten werden deaktiviert statt gelöscht, damit
  Pläne ihren Ersteller behalten. Für eine vollständige Löschung einer Person muss ein Admin die Daten in der
  Datenbank anonymisieren.
- **Sprache, Favoriten:** Sprachwahl und „Häufig verwendet“ liegen nur im Browser (`localStorage`), Favoriten im
  Konto.
