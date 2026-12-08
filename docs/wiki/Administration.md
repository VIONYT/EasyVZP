# Administration

Die Menüs **Firmendaten**, **Nutzer** und **Bereinigung** sehen nur Admins.

## Nutzer

- **Nutzer anlegen:** Name, E-Mail, Rolle. EasyVZP erzeugt ein **Startpasswort**, das nur einmal angezeigt wird;
  beim ersten Login muss die Person ein eigenes Passwort (mind. 12 Zeichen) setzen.
- **Rolle:** **Nutzer** (Pläne bearbeiten) oder **Admin** (zusätzlich Firmendaten, Nutzer, Bereinigung, Sperren
  übernehmen, fremde Vorlagen und Exporte löschen).
- **Aktiv:** deaktivierte Konten können sich nicht anmelden; ihre Sitzungen enden sofort. Ihre Pläne bleiben.
  Konten werden nicht gelöscht, damit Pläne und Exporte ihren Ersteller behalten.
- **Passwort zurücksetzen:** neues Startpasswort, alle Sitzungen der Person enden.
- Schutz: Niemand kann sich selbst deaktivieren oder die eigene Admin-Rolle entfernen, und es bleibt immer
  mindestens ein aktiver Admin.

> Hinweis: Verkehrszeichenpläne sollen nur Personen mit **MVAS-99-Schulung** erstellen und bearbeiten.

Jede Person pflegt selbst unter **Profil**: Name, Unterschrift, Sprache, Passwort.

## Firmendaten

| Feld | Wirkung |
|---|---|
| Firmenname, USt-IdNr., Zulassungsnummer, Firmen-E-Mail | im Schriftfeld jedes PDFs |
| Logo | im Schriftfeld (PNG/JPEG, max. 512 KB) |
| Firmen-Startort für neue Kartenpläne | über die Adresssuche gewählt; neue Kartenpläne öffnen dort, solange im Dialog kein eigener Ort gewählt wird |
| Standard-Schildergröße | längere Seite neu gesetzter Schilder in Metern (0,5–20; leer = 6 m). Gilt nicht für Schilder entlang Linien und Vorlagen |
| Standardbeschreibung für Exporte | erscheint im Schriftfeld, wenn der Plan keine eigene Beschreibung hat |

### Luftbild-Dienste prüfen

Unten auf der Seite: **Jetzt prüfen** fragt bei allen 16 Landesdiensten ein kleines Testbild ab (am
Kachel-Cache vorbei) und zeigt je Land **erreichbar** oder **gestört**, die Antwortzeit und die Fehlermeldung des
Dienstes. Wiederholte Klicks innerhalb von 30 Sekunden zeigen das letzte Ergebnis. Bei einer Störung fehlen in
dem Land Luftbilder in Karte und PDF; die Grundkarte funktioniert weiter. Siehe
[Karten und Datenquellen](Karten-und-Datenquellen.md).

## Bereinigung

Für das Aufräumen alter Projekte:

1. **Keine Aktivität seit (Monaten)** einstellen – die Liste zeigt Projekte ohne Änderung in diesem Zeitraum mit
   Ersteller, Planzahl, letzter Aktivität und Status.
2. Projekte auswählen und **Archivieren** oder **In den Papierkorb** legen. Beides ist umkehrbar (in der
   Planübersicht unter Archiv bzw. Papierkorb → Wiederherstellen).
3. **Papierkorb endgültig leeren** löscht alle Projekte und Pläne im Papierkorb **unwiderruflich** – mit
   Export-Datensätzen und -PDFs, Lageplänen und Lese-Links.

Alle Nutzer können Projekte und Pläne archivieren und in den Papierkorb legen; endgültig löschen können nur
Admins.

## Speicherplatz

Unten auf der Seite **Bereinigung**: Größe der Datenbank (aufgeteilt in Pläne, Versionsverlauf, Lagepläne,
Export-Datensätze, Übriges), der Export-PDFs und des Kachel-Caches mit seiner Grenze.

**Ältere Zwischenstände löschen** entfernt alle Zwischenstände im Versionsverlauf, die älter als die angegebene Zahl
von Tagen sind (Standard 180). Die Pläne selbst bleiben unverändert; die Aktion steht im Protokoll. Die Datenbank
gibt den Platz zur Wiederverwendung frei; die Datei auf der Platte schrumpft erst nach einem vollständigen Vacuum
(siehe [Betrieb](Betrieb.md#speicherbedarf-aufräumen)).

## Bearbeitung übernehmen

Ist ein Plan von jemandem gesperrt (z. B. offen gelassen), erscheint für Admins **Bearbeitung übernehmen**. Die
Übernahme wird protokolliert; ungespeicherte Änderungen der bisherigen Person gehen verloren, wenn sie danach
weiterarbeitet (sie sieht dann „Konflikt“).

## Protokoll

Sicherheitsrelevante Vorgänge stehen in der Datenbanktabelle `audit_log`: Logins, fehlgeschlagene Logins (mit
eingegebener E-Mail, IP und Grund: `unknown_account`, `wrong_password` oder `inactive`; nie das Passwort),
gedrosselte Logins (höchstens ein Eintrag je E-Mail/IP und Minute), Passwortänderungen und falsch eingegebene
aktuelle Passwörter beim Ändern, angelegte
und geänderte Nutzer, Firmendaten und Logo, Status von Projekten und Plänen, Bereinigung, geleerter Papierkorb,
Sperr-Übernahmen, Lese-Links, gelöschte Vorlagen und Exporte, wiederhergestellte Exporte und Zwischenstände, fremd
verwendete Unterschriften (`signature_used`).

Admins sehen es in der Oberfläche unter **Protokoll**: neueste Einträge zuerst (je 100, „Ältere laden“), filterbar nach
Aktion, Person und Zeitraum (Tage in Ortszeit des Browsers). **Als CSV herunterladen** speichert alle Einträge zum
aktuellen Filter (nicht nur die angezeigten) als CSV für Excel – mit Zeit, Person, Aktion, Schlüssel der Aktion
(z. B. `login`) und Details.

**Aufbewahrung:** Einträge älter als `AUDIT_RETENTION_DAYS` Tage (Standard 365, 0 = nie) löscht der Server beim
Start und danach täglich; die Löschung steht selbst im Protokoll („Protokoll bereinigt“). Die IP-Adressen der
Anmeldungen entfernt er schon nach `AUDIT_IP_DAYS` Tagen (Standard 30, 0 = nie); die Anmeldung bleibt ohne IP im
Protokoll. Die Frist steht auf der
Protokoll-Seite. Wer das Protokoll länger braucht, lädt es vorher als CSV herunter. Nutzer-IDs in den Details erscheinen als Name, solange
das Konto existiert; Einträge gelöschter Konten stehen unter „System / gelöschtes Konto“. Direkt in der Datenbank
z. B. mit:

```bash
docker compose exec db psql -U easyvzp -c "select at, action, details from audit_log order by at desc limit 50"
```
