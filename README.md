# K-alendar

**A K-pop comeback calendar for the artists you follow.** Releases, debuts, anniversaries and members' birthdays, in your own time zone. Mostly K-pop, but the catalog can hold any artist.

The app is in Italian and English. The full guide is inside the app, in the **Guide** tab.

> All 5 steps are done: catalog, calendar, daily data, Android app and reminders, reports.

## Reports

Every event and artist page has **Report a mistake**, and Settings has **Report a missing event**. The app writes a short message (event or artist, code, source, app version: nothing about the person or the phone) and opens the phone's share menu, so people send it to whoever they want. No server, no account.

## Reminders

- **Android app**: a phone notification on the day of each event of the artists you follow (Settings → Reminders). The app reads fresh data from the website every day and works offline with its own copy.
- **iPhone and any browser**: Settings → **Add to calendar** downloads a `.ics` file with the next 12 months of events, with alerts. Open it and the phone calendar adds them.

## Privacy

- Your choices (artists, colors, theme, language) stay on your phone or in your browser. There is no account, no server holding user data, and no stats or tracking.
- The repository contains no personal data.

## Data

- **Catalog** (groups, members, sub-units, birthdays, debuts): [Wikidata](https://www.wikidata.org), CC0. Built by `scripts/build-catalog.mjs`.
- **Missing birth dates**: looked up on the English or Korean Wikipedia page, or the MusicBrainz page, linked to that same person on Wikidata. Used only when Wikidata has nothing, or something less precise and compatible.
- **Photos**: [Wikimedia Commons](https://commons.wikimedia.org), free licenses only (CC0, public domain, CC BY, CC BY-SA). Author and license are shown on each artist's page. Thumbnails are copied into `app/img/` by `scripts/fetch-photos.mjs`, so users' phones never contact other sites.
- **Comebacks, debuts, releases**: the monthly lists of [kprofiles.com](https://kprofiles.com/comebacks/), used with their permission (credit and a link to the original list on every event). Read daily by `scripts/fetch-events.mjs` (GitHub Actions, `.github/workflows/daily.yml`). Off switch: `catalog/sources.json`. Names that can't be linked with certainty to one catalog entry go to `catalog/da-collegare.json`; link them by hand in `catalog/links.json`.
- **Main source for groups and members**: kprofiles.com profile pages (lineups, current and former members, stage names, birthdays, debut, fandom, official color), with a link to the profile on every artist. Read by `scripts/fetch-profiles.mjs` and applied on top of the Wikidata catalog: kprofiles wins, and a differing Wikidata date stays visible as a warning (`catalog/kprofiles-conflicts.json`). Lineup changes are logged in `catalog/kprofiles-lineup.json`. A page is used only if its members match the group; lineup changes only if the page is consistent ("is a 5-member group" and 5 current members listed) and no catalog member is left unrecognized (no duplicates). Members only kprofiles knows get a `kp-…` code. Pages are found through the site's sitemap, cached in `catalog/kprofiles-cache.json` and re-read every 30 days. Texts are never copied, as the note on every kprofiles page asks. Wikidata remains for photos, unique codes, groups kprofiles doesn't have, and as the fallback when the kprofiles switch is off.
- **Hand-made fixes**: `catalog/overrides.json`. Every fix must carry a `source` link, or the build stops.
- **Fixed rule**: no source, no data. Dates keep only the precision they have (day, month or year), and nothing is guessed. When two values disagree and neither is marked as preferred, the field stays empty and a warning goes to `catalog/report.json`.
- Every artist and person is identified by their Wikidata code (`Q…`), never by name, so people who share a name are never mixed up.

## For developers

- `app/`: the app itself, a PWA in plain HTML, CSS and JavaScript with no build step.
- `scripts/`: the catalog builder, the photo fetcher and a small local server (`npm run serve`, then open http://localhost:8080).
- `tests/`: automatic tests with invented data (`npm test`).
- `android/`: the Android app (Capacitor). `.github/workflows/android.yml` builds a signed APK when the app code changes, opens it on an Android emulator (`.github/emulator/run.sh`) and publishes it in Releases only if it stays open. The signing key comes from the repository secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`, never from the code. Icons and splash screens: `npm run android-icons`.
