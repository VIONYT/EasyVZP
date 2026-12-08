# Fehlerbehebung und FAQ

## Installation und Betrieb

**Der App-Container startet nicht, im Log steht „Ungültige Konfiguration“.**
Die Meldung nennt die Variable. Häufig: `ADMIN_INITIAL_PASSWORD` kürzer als 12 Zeichen, `ADMIN_EMAIL` keine
gültige Adresse, Tippfehler bei Zahlenwerten. Log ansehen:

```bash
docker compose logs app
```

**„POSTGRES_PASSWORD fehlt in .env“.** `.env` liegt nicht neben `compose.yaml` oder die Zeile ist leer.

**Die Datenbank verbindet nicht, das Passwort stimmt aber.** Das Passwort wird in eine URL eingesetzt – nur
Buchstaben und Ziffern verwenden. Wurde es nach dem ersten Start geändert, gilt in der Datenbank weiter das alte
(PostgreSQL übernimmt es nur bei leerem Volume).

**`docker compose pull` findet das Image nicht.** Es gibt noch kein veröffentlichtes Release für diese Version.
Image selbst bauen (siehe [Installation](Installation.md#3-starten)).

**Login klappt nicht, es kommt sofort „Zu viele Versuche“.** Die Drosselung greift je IP. Hinter einem
Reverse-Proxy ohne `TRUST_PROXY=true` teilen sich alle Nutzer die IP des Proxys – Einstellung setzen.

**Kein Admin kann sich mehr anmelden.** Siehe [Betrieb → Passwort vergessen](Betrieb.md#passwort-vergessen).

**Der Speicher läuft voll.** Meist der Kachel-Cache: `TILE_CACHE_MAX_GB` senken oder den Cache leeren
([Betrieb](Betrieb.md#kachel-cache)). Danach Export-PDFs und alte Projekte ([Bereinigung](Administration.md#bereinigung)).

## Karte und Luftbild

**Die Karte bleibt grau oder leer.** Der Server erreicht basemap.de nicht. Ausgehenden Internetzugang und ggf.
Firewall/Proxy des Servers prüfen; im Log stehen Fehler zu `sgx.geodatenzentrum.de`.

**Luftbild bleibt weiß oder es erscheint „Luftbild teilweise nicht verfügbar“.** Der Landesdienst ist gestört
oder langsam. **Firmendaten → Luftbild-Dienste prüfen** zeigt, welches Land betroffen ist. Bis zur Behebung auf
**Karte** umschalten. Unterhalb von Zoomstufe 13 zeigt EasyVZP absichtlich die Grundkarte.

**Luftbild lädt sehr langsam.** Einige Landesdienste brauchen 1–2 Sekunden je Kachel. Beim zweiten Öffnen ist es
schneller (Cache, Vorab-Laden). `TILE_UPSTREAM_CONCURRENCY` vorsichtig erhöhen hilft etwas.

**Die Adresssuche findet nichts.** Suche startet erst mit **Enter**. Gesucht wird nur in Deutschland. Die
öffentliche Nominatim-Instanz kann zeitweise ablehnen; Koordinaten („52.37, 9.73“) funktionieren immer.

## Bearbeiten

**„Nur lesen: … bearbeitet diesen Plan gerade“, obwohl niemand dran ist.** Die Sperre verfällt 90 Sekunden nach
dem Schließen des Fensters. Ein Admin kann sie sofort übernehmen.

**„Nur lesen: Sie bearbeiten diesen Plan bereits in einem anderen Fenster.“** Den Plan im anderen Fenster
schließen; danach hier **Bearbeiten**.

**„Konflikt“ oder „Veraltet“.** Der Plan wurde anderswo geändert (z. B. Sperre übernommen). **Neu laden** – die
eigene letzte Änderung muss dann erneut gemacht werden.

**„Nicht gespeichert – neuer Versuch …“.** Netzproblem oder Server nicht erreichbar; EasyVZP versucht es alle
5 Sekunden weiter. Fenster nicht schließen, bis wieder „Gespeichert“ steht.

**Ein Element lässt sich nicht auswählen.** Es ist gesperrt (Eigenschaft **Gesperrt**) oder liegt in einer
ausgeblendeten bzw. gesperrten Ebene.

**Tastenkürzel reagieren nicht.** Ein Eingabefeld hat den Fokus – in die Karte klicken.

**Ein Lageplan aus PDF sieht unscharf aus.** Es wird nur die erste Seite gerendert; hochauflösende Bilder
(PNG/JPEG) liefern bessere Ergebnisse. Größe max. 20 MB.

## Export

**Das PDF dauert lange.** Große Formate (A1/A0) mit Luftbild brauchen viele Kacheln. Plan vorher einmal öffnen
(Vorab-Laden), Auflösung prüfen (Standard A1/A0 150 dpi).

**Im PDF fehlen Teile des Luftbilds.** EasyVZP meldet das nach dem Export. Später erneut erzeugen oder Hintergrund
**Karte** wählen.

**„PDF wurde erzeugt, aber nicht unter ‚Frühere‘ gespeichert“.** Das PDF ist größer als `EXPORT_MAX_MB`, oder der
Reverse-Proxy begrenzt die Anfragegröße (Nginx `client_max_body_size`).

**Keine Unterschrift im Schriftfeld.** Im Schriftfeld eine **verantwortliche Person** wählen; diese Person muss im
Profil eine Unterschrift gespeichert haben und – wenn jemand anderes exportiert – „Andere dürfen meine Unterschrift
verwenden“ eingeschaltet haben. Unter **Inhalt** darf „Unterschrift“ nicht abgewählt sein.

**Die CSV öffnet in Excel in einer Spalte.** Die CSV folgt der Oberflächensprache (Deutsch: Semikolon). Bei
anderer Excel-Sprache die Oberfläche passend umstellen oder in Excel über „Daten → Aus Text/CSV“ importieren.

**Im DXF sehen Schilder etwas gröber aus als im PDF.** Die Schildgrafik wird in farbige Flächen und kurze
Linienstücke zerlegt, Farben auf die AutoCAD-Grundfarben gerundet; eigene Tafeln haben nur Umriss und Text
([Export](Export.md#dxf-für-cad)).

## Allgemein

**Gibt es eine Smartphone-App?** Nein. EasyVZP ist für den Desktop gebaut und auf Tablets bedienbar.

**Können mehrere Firmen eine Installation teilen?** Nein, eine Firma je Installation; alle Nutzer sehen alle
Projekte.

**Werden Pläne aus anderen Programmen importiert?** Nein. Lagepläne lassen sich als Bild/PDF hinterlegen.

**Welche Browser?** Aktuelle Versionen von Chrome, Edge, Firefox und Safari.
