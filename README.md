# K-alendar

**A K-pop comeback calendar for the artists you follow.** Releases, debuts, anniversaries and members' birthdays, in your own time zone. Mostly K-pop, but the catalog can hold any artist.

The app is in Italian and English. The full guide is inside the app, in the **Guide** tab.

> Work in progress. Step 1 of 5 (catalog and picking artists) is done.

## Privacy

- Your choices (artists, colors, theme, language) stay on your phone or in your browser. There is no account, no server holding user data, and no stats or tracking.
- The repository contains no personal data.

## Data

- **Catalog** (groups, members, sub-units, birthdays, debuts): [Wikidata](https://www.wikidata.org), CC0. Built by `scripts/build-catalog.mjs`.
- **Missing birth dates**: looked up on the English or Korean Wikipedia page, or the MusicBrainz page, linked to that same person on Wikidata. Used only when Wikidata has nothing, or something less precise and compatible.
- **Photos**: [Wikimedia Commons](https://commons.wikimedia.org), free licenses only (CC0, public domain, CC BY, CC BY-SA). Author and license are shown on each artist's page. Thumbnails are copied into `app/img/` by `scripts/fetch-photos.mjs`, so users' phones never contact other sites.
- **Comebacks, debuts, releases**: the monthly lists of [kprofiles.com](https://kprofiles.com/comebacks/), used with their permission (credit and a link to the original list on every event). Read daily by `scripts/fetch-events.mjs` (GitHub Actions, `.github/workflows/daily.yml`). Off switch: `catalog/sources.json`. Names that can't be linked with certainty to one catalog entry go to `catalog/da-collegare.json`; link them by hand in `catalog/links.json`.
- **Hand-made fixes**: `catalog/overrides.json`. Every fix must carry a `source` link, or the build stops.
- **Fixed rule**: no source, no data. Dates keep only the precision they have (day, month or year), and nothing is guessed. When two values disagree and neither is marked as preferred, the field stays empty and a warning goes to `catalog/report.json`.
- Every artist and person is identified by their Wikidata code (`Q…`), never by name, so people who share a name are never mixed up.

## For developers

- `app/`: the app itself, a PWA in plain HTML, CSS and JavaScript with no build step.
- `scripts/`: the catalog builder, the photo fetcher and a small local server (`npm run serve`, then open http://localhost:8080).
- `tests/`: automatic tests with invented data (`npm test`).
