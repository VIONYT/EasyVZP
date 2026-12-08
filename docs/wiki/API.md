# API

Die Weboberfläche nutzt eine JSON-API unter `/api`. Sie ist für die eigene Oberfläche gebaut, nicht als stabile
öffentliche Schnittstelle; Änderungen zwischen Versionen sind möglich.

## Grundregeln

- **Anmeldung** über `POST /api/auth/login` (`{ email, password }`); danach trägt der Browser das
  Sitzungs-Cookie mit.
- **CSRF:** Jede nicht lesende Anfrage (POST, PUT, PATCH, DELETE) braucht den Header `X-CSRF-Token` mit dem Wert
  des Cookies `easyvzp_csrf`.
- **Fehler** kommen als `{ "error": "<code>" }` mit passendem HTTP-Status, z. B. `400 invalid`,
  `401 unauthenticated`, `403 forbidden`, `403 csrf`, `404 not_found`, `409 version_conflict`, `423 not_locked`,
  `429 too_many_attempts`.
- **Rechte:** *öffentlich* = ohne Anmeldung, *Nutzer* = angemeldet, *Admin* = Rolle Admin, *Nutzer/Lese-Link* =
  angemeldet oder mit dem Cookie eines gültigen Lese-Links.

## Anmeldung und Profil

| Methode | Pfad | Recht | Zweck |
|---|---|---|---|
| POST | `/api/auth/login` | öffentlich | anmelden (gedrosselt) |
| POST | `/api/auth/logout` | öffentlich | abmelden |
| GET | `/api/auth/me` | Nutzer | eigenes Konto |
| POST | `/api/auth/password` | Nutzer | Passwort ändern (`{ current, next }`) |
| GET, PATCH | `/api/me` | Nutzer | eigenes Profil lesen / Name ändern |
| GET, PUT, DELETE | `/api/me/signature` | Nutzer | eigene Unterschrift (Bild lesen; speichern als PNG/JPEG-Data-URL) |
| PUT | `/api/me/signature/shared` | Nutzer | `{ shared }`: andere dürfen die Unterschrift im Export verwenden |
| GET, PUT | `/api/me/favorites` | Nutzer | Favoriten im Katalog |

## Nutzer und Firmendaten

| Methode | Pfad | Recht | Zweck |
|---|---|---|---|
| GET | `/api/users` | Admin | alle Konten |
| POST | `/api/users` | Admin | Konto anlegen; Antwort enthält einmalig das Startpasswort |
| PATCH | `/api/users/:id` | Admin | Name, Rolle, aktiv, `resetPassword: true` |
| GET | `/api/users/names` | Nutzer | Namen aller Nutzer (für Auswahllisten); `hasSignature` = für mich verwendbar |
| GET | `/api/settings` | Nutzer | Firmendaten |
| PUT | `/api/settings` | Admin | Firmendaten ändern |
| GET | `/api/settings/logo` | Nutzer | Logo |
| PUT, DELETE | `/api/settings/logo` | Admin | Logo setzen / entfernen |

## Projekte und Pläne

| Methode | Pfad | Recht | Zweck |
|---|---|---|---|
| GET | `/api/projects?status=active\|archived\|deleted` | Nutzer | Projekte mit Plänen der Ansicht |
| POST | `/api/projects` | Nutzer | Projekt anlegen (`{ name }`) |
| PATCH | `/api/projects/:id` | Nutzer | `name`, `status` |
| POST | `/api/plans` | Nutzer | Plan anlegen (`projectId`, `name`, `background`, `blankSize?`, `view?`) |
| GET | `/api/plans/:id` | Nutzer | Plan mit Inhalt, Version, Sperrzustand |
| PUT | `/api/plans/:id` | Nutzer | Inhalt speichern (`version`, `lockToken`, `content`) – nur mit eigener Sperre |
| PATCH | `/api/plans/:id` | Nutzer | `name`, `projectId`, `status`, `responsibleUserId` |
| GET | `/api/plans/:id/signature` | Nutzer | Unterschrift der verantwortlichen Person: die eigene immer, fremde nur mit Freigabe und aktiv (sonst 403), protokolliert |
| POST | `/api/plans/:id/copy` | Nutzer | Plan kopieren |
| POST | `/api/plans/:id/lock` | Nutzer | Sperre holen / erneuern (`{ token }`) |
| DELETE | `/api/plans/:id/lock` | Nutzer | Sperre freigeben |
| POST | `/api/plans/:id/lock/takeover` | Admin | Sperre übernehmen |
| PUT, GET, DELETE | `/api/plans/:id/background-image` | Nutzer | Lageplan-Bild (PNG/JPEG, max. 20 MB); PUT/DELETE nur mit eigener Sperre und `?token=` des Editor-Fensters |
| POST | `/api/plans/:id/prefetch` | Nutzer | Kacheln rund um den Plan vorab laden |
| GET | `/api/plans/:id/versions` | Nutzer | Versionsverlauf (Zwischenstände) |
| POST | `/api/plans/:id/versions/:vid/restore` | Nutzer | Stand wiederherstellen (`version`, `lockToken`) – nur mit eigener Sperre; der aktuelle Stand wird vorher gesichert |
| POST | `/api/plans/:id/versions/:vid/copy` | Nutzer | Stand als neuen Plan anlegen (`label` für den Namen) |

## Exporte, Vorlagen, Lese-Links

| Methode | Pfad | Recht | Zweck |
|---|---|---|---|
| GET | `/api/plans/:id/exports` | Nutzer | frühere Exporte |
| POST | `/api/plans/:id/exports` | Nutzer | Export-Datensatz anlegen (Parameter + Plan-Stand) |
| PUT | `/api/exports/:id/pdf` | Nutzer | PDF dazu hochladen (max. `EXPORT_MAX_MB`) |
| GET | `/api/exports/:id/pdf` | Nutzer | PDF laden |
| POST | `/api/exports/:id/restore` | Nutzer | Stand als neuen Plan anlegen |
| DELETE | `/api/exports/:id` | Ersteller/Admin | Export löschen |
| GET, POST | `/api/templates` | Nutzer | Vorlagen lesen / anlegen (`name`, `folder?`, `data`, `preview?`) |
| PATCH, DELETE | `/api/templates/:id` | Ersteller/Admin | umbenennen, Ordner ändern / löschen |
| GET, POST | `/api/plans/:id/shares` | Nutzer | Lese-Links eines Plans / neuen Link (`{ days }`, Antwort einmalig mit Schlüssel) |
| DELETE | `/api/shares/:id` | Nutzer | Lese-Link widerrufen |
| GET | `/api/share/:token` | öffentlich | Plan über Lese-Link (gedrosselt); setzt das Lese-Link-Cookie für `/tiles` |
| GET | `/api/share/:token/background-image` | öffentlich | Lageplan über Lese-Link |
| GET | `/api/share/:token/pdf` | öffentlich | neueste Export-PDF über Lese-Link |

## Administration

| Methode | Pfad | Recht | Zweck |
|---|---|---|---|
| GET | `/api/admin/projects` | Admin | alle Projekte mit Ersteller, Planzahl und letzter Aktivität |
| POST | `/api/admin/cleanup` | Admin | `{ projectIds, action: archive\|delete }` |
| POST | `/api/admin/trash/empty` | Admin | Papierkorb endgültig leeren |
| GET | `/api/admin/dop-status` | Admin | alle Luftbild-Dienste prüfen |
| GET | `/api/admin/audit` | Admin | Protokoll, neueste zuerst, 100 je Seite: `action`, `actor` (Nutzer-ID), `from`/`to` (ISO-Zeitpunkte, `to` ausschließlich), `before` (ID zum Weiterblättern); Antwort `{ entries, more, actions }` |
| GET | `/api/admin/storage` | Admin | Speicherplatz: Datenbank je Bereich, Anzahlen, Export-PDFs |
| GET | `/api/admin/storage/tiles` | Admin | Größe und Grenze des Kachel-Caches |
| POST | `/api/admin/versions/prune` | Admin | Zwischenstände älter als `olderThanDays` löschen |

## Karten, Suche und Sonstiges

| Methode | Pfad | Recht | Zweck |
|---|---|---|---|
| GET | `/api/geocode?q=…` | Nutzer | Adresssuche (Nominatim, nur Deutschland) |
| GET | `/tiles/basemap/style.json`, `/tiles/basemap/…` | Nutzer/Lese-Link | Grundkarte: Stil, Vektorkacheln, Sprites, Schriften |
| GET | `/tiles/dop/:z/:x/:y.jpg` | Nutzer/Lese-Link | Luftbildkachel (Land automatisch) |
| GET | `/tiles/attribution?bbox=…` | Nutzer/Lese-Link | Quellenvermerke für einen Bereich |
| GET | `/fonts/…` | öffentlich | Webschriften |
| GET | `/catalog/…` | öffentlich | Schilderkatalog und SVGs |
| GET | `/healthz` | öffentlich | Gesundheitsprüfung |

Kartenkacheln gibt es nur mit Sitzung oder gültigem Lese-Link (sonst wäre der Server ein offener Proxy für die
Luftbilder aller Länder). Schriften und Schilderkatalog sind statische Dateien und ohne Anmeldung abrufbar.
