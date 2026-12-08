## Was und warum

<!-- Kurz: Was ändert sich für Nutzer oder Betrieb, und warum? -->

Bezug: <!-- Issue (z. B. #12) oder Meilenstein aus Umsetzungsplan.md -->

## Wie getestet

<!-- Welche Tests sind neu oder angepasst? Was wurde von Hand geprüft (Browser, Bildschirmgröße)? -->

## Screenshots

<!-- Bei Änderungen an der Oberfläche: vorher/nachher. Keine echten Personen- oder Kundendaten. -->

## Checkliste

- [ ] `npm run lint`, `npm run typecheck` und `npm test` laufen lokal durch
- [ ] Browsertests (`npm run e2e`) laufen, neue Abläufe haben einen eigenen Test
- [ ] Texte der Oberfläche in `apps/web/src/i18n/de.json` **und** `en.json`
- [ ] Doku angepasst: Handbuch (`docs/wiki`), bei Bedarf `Umsetzungsplan.md` / `Research.md`
- [ ] Neue Einstellungen in `compose.yaml`, `.env.example` und Handbuch „Konfiguration“
- [ ] Datenbankänderung als neue Migration (bestehende Migrationen nicht ändern)
- [ ] Keine Geheimnisse, Zugangsdaten oder personenbezogenen Daten im Commit
- [ ] Keine Texte, Grafiken oder Markenzeichen fremder Anbieter übernommen; neue Schilder-SVGs mit Lizenz in `catalog/LICENSES.md`
