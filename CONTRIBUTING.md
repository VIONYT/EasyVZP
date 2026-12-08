# Mitmachen

Danke für das Interesse an EasyVZP! Fehler und Ideen bitte als
[Issue](https://github.com/vionyt/easyvzp/issues/new/choose) melden, Sicherheitslücken vertraulich
(siehe [SECURITY.md](SECURITY.md)).

## Entwicklung

Aufbau, lokaler Start, Tests und Konventionen stehen im Handbuch unter [Entwicklung](docs/wiki/Entwicklung.md), die
Architektur unter [Architektur](docs/wiki/Architektur.md).

Kurz:

```bash
npm ci
npm run lint && npm run typecheck && npm test
npm run e2e
```

## Regeln

- Sprache von Oberfläche und Doku: Deutsch; jeder Oberflächentext auch in `apps/web/src/i18n/en.json`.
- Keine Texte, Grafiken oder Markenzeichen anderer Anbieter übernehmen; Schilder-SVGs nur mit freier Lizenz
  (in `catalog/LICENSES.md` vermerken).
- Keine Geheimnisse oder personenbezogenen Daten committen.
- Datenbankänderungen nur als neue Migration.
- Beiträge stehen unter der [AGPL-3.0](LICENSE).

Für Pull Requests gibt es eine Vorlage mit Checkliste.
