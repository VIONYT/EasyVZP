# Betrieb und Wartung

Alle Befehle im Ordner mit `compose.yaml` ausführen.

## Status und Protokolle

```bash
docker compose ps
```

```bash
docker compose logs -f app
```

Der App-Container hat einen eingebauten Healthcheck (`GET /healthz`); `docker compose ps` zeigt `healthy`.
Der Detailgrad der Protokolle wird mit `LOG_LEVEL` eingestellt. Sicherheitsrelevante Aktionen (Logins, Nutzer-
und Rechteänderungen, Übernahme einer Sperre, Lese-Links, Löschungen) stehen zusätzlich in der Datenbanktabelle
`audit_log`.

## Update

1. Sicherung anlegen (siehe unten).
2. Bei fester Version `EASYVZP_VERSION` in `.env` erhöhen.
3. Neues Image holen und starten:

```bash
docker compose pull
```

```bash
docker compose up -d
```

Datenbank-Migrationen laufen beim Start automatisch und nur vorwärts. Ein Zurück auf eine ältere Version ist
nur mit der vorher angelegten Sicherung möglich.

## Sicherung

Wichtig sind die **Datenbank** und die **Export-PDFs**. Der Kachel-Cache muss nicht gesichert werden.

Datenbank im laufenden Betrieb sichern:

```bash
docker compose exec -T db pg_dump -U easyvzp -Fc easyvzp > easyvzp-$(date +%F).dump
```

Export-PDFs sichern (der Volume-Name trägt das Compose-Projekt als Präfix, meist den Ordnernamen, z. B.
`easyvzp_exports`; nachsehen mit `docker volume ls`):

```bash
docker run --rm -v easyvzp_exports:/data:ro -v "$PWD":/backup alpine tar czf /backup/exports-$(date +%F).tgz -C /data .
```

Die Sicherungen enthalten Konten (Passwort-Hashes), Unterschriften, Firmendaten und Pläne – verschlüsselt bzw.
zugriffsgeschützt aufbewahren. Für regelmäßige Sicherungen die beiden Befehle z. B. per `cron` täglich ausführen
und alte Dateien rotieren.

## Wiederherstellung

Überschreibt den aktuellen Stand der Datenbank:

```bash
docker compose stop app
```

```bash
docker compose exec -T db pg_restore -U easyvzp -d easyvzp --clean --if-exists < easyvzp-2027-01-31.dump
```

```bash
docker compose start app
```

Export-PDFs zurückspielen:

```bash
docker run --rm -v easyvzp_exports:/data -v "$PWD":/backup alpine tar xzf /backup/exports-2027-01-31.tgz -C /data
```

Export-Datensätze ohne passende PDF-Datei zeigen unter „Frühere“ „kein PDF gespeichert“; der Plan-Stand des
Exports lässt sich trotzdem öffnen.

## Umzug auf einen neuen Server

1. Auf dem alten Server sichern (Datenbank und Exporte).
2. Auf dem neuen Server [installieren](Installation.md) mit **gleichem** `POSTGRES_PASSWORD`, App einmal starten
   (legt die Tabellen an), dann wiederherstellen wie oben.
3. Der Kachel-Cache füllt sich beim Benutzen neu.

## Passwort vergessen

- **Nutzer:** Ein Admin setzt das Passwort unter **Nutzer → Passwort zurücksetzen** zurück. Das angezeigte
  Startpasswort gilt einmal; beim nächsten Login muss ein eigenes gesetzt werden. Es gibt bewusst kein
  „Passwort vergessen“ per E-Mail (kein Mailserver nötig).
- **Kein Admin kommt mehr hinein:** Dieser Befehl macht ein bestehendes Konto zum aktiven Admin, gibt ein neues
  Startpasswort aus und beendet alle Sitzungen dieses Kontos. Die Aktion steht im Protokoll.

```bash
docker compose exec app node apps/server/dist/reset-admin.js admin@firma.de
```

## Kachel-Cache

- Ort: Volume `tilecache`. Größe begrenzt durch `TILE_CACHE_MAX_GB` (Standard 20 GB).
- Leeren ist jederzeit gefahrlos möglich (Karten werden neu geladen):

```bash
docker compose down
```

```bash
docker volume rm easyvzp_tilecache
```

```bash
docker compose up -d
```

- Luftbilder an Landesgrenzen werden aus zwei Landesdiensten zusammengesetzt; ist ein Dienst gestört, werden
  solche Kacheln nicht gespeichert und später neu versucht. Den Zustand aller Landesdienste zeigt
  **Firmendaten → Luftbild-Dienste prüfen** ([Administration](Administration.md#luftbild-dienste-prüfen)).

## Speicherbedarf aufräumen

- **Alte Projekte:** unter **Bereinigung** archivieren oder in den Papierkorb legen; erst „Papierkorb endgültig
  leeren“ löscht sie wirklich – mit allen Plänen, Exporten (Datensätze und PDFs), Lageplänen und Lese-Links.
- **Export-PDFs** einzelner Exporte löschen Ersteller oder Admins unter **Export → Frühere**.
- **Versionsverlauf ausdünnen:** **Bereinigung → Ältere Zwischenstände löschen** (Übersicht über den Platzbedarf
  ebenda, siehe [Administration](Administration.md#speicherplatz)).
- Datenbank nach großen Löschungen aufräumen; freigegebener Platz wird danach wiederverwendet:

```bash
docker compose exec db vacuumdb -U easyvzp --analyze easyvzp
```

Damit die Datei auf der Platte tatsächlich kleiner wird, ist ein vollständiges Vacuum nötig. Es sperrt die Tabellen
während des Laufs – am besten bei gestoppter App:

```bash
docker compose stop app
```

```bash
docker compose exec db vacuumdb -U easyvzp --full --analyze easyvzp
```

```bash
docker compose start app
```

## Sitzungen

Sitzungen enden nach 12 Stunden ohne Aktivität, spätestens nach 30 Tagen. Deaktivieren eines Kontos oder
Zurücksetzen des Passworts beendet dessen Sitzungen.
