# K-alendar

**Il calendario dei comeback K-pop per gli artisti che segui.** Uscite, debutti, compleanni dei membri e anniversari, nel tuo fuso orario. Gratis, senza account, senza pubblicità e senza tracciamento.

**The K-pop comeback calendar for the artists you follow.** Releases, debuts, members' birthdays and anniversaries, in your own time zone. Free, no account, no ads, no tracking.

| | |
|---|---|
| 🌐 **Sito · Website** (iPhone, computer, Android) | https://cyberkawaii.github.io/k-alendar/ |
| 🤖 **App Android** | [Releases → `K-alendar-….apk`](https://github.com/cyberkawaii/k-alendar/releases/latest) |
| 📝 **Novità di ogni versione · What's new in each version** | [Releases](https://github.com/cyberkawaii/k-alendar/releases) · [`app/changelog.json`](app/changelog.json) |

---

## Italiano

### Cosa fa

- **Catalogo** di gruppi, solisti e membri, con ricerca anche per nome coreano e foto con licenza libera. Scegli chi segui e il colore di ognuno. Nel catalogo trovi anche gli **artisti consigliati** in base a chi segui già (sottogruppi, membri solisti, gruppi popolari).
- **Calendario** in due viste: **Uscite** (comeback, album, singoli, debutti) e **Ricorrenze** (compleanni e anniversari). Si guarda **mese per mese** o come lista dei **prossimi 30 giorni**, con il filtro per artista.
- **Si aggiorna da solo**: un robot ogni giorno legge le liste dei comeback e aggiorna il calendario. Se si sa solo il mese, si mostra solo il mese: nessuna data inventata.
- **Promemoria** a scelta (una settimana prima, il giorno prima, il giorno stesso): nell'app Android come notifiche; sul sito e su iPhone il bottone **Aggiungi al calendario** scarica un file per il calendario del telefono.
- **Calendario che si aggiorna da solo**: per ogni artista un calendario in abbonamento (iPhone o Google Calendar), che riceve da solo le uscite nuove.
- **Novità dall'ultima volta** in cima al calendario, **uscite passate** dell'ultimo anno, link di ricerca per **ascoltare** (Spotify, YouTube, Apple Music).
- **Condividi la mia lista** con un link (dentro ci sono solo i codici degli artisti) e **cartolina** di un evento da mandare in chat.
- **Widget** per la schermata del telefono (app Android) con il conto alla rovescia per il prossimo evento.
- **Funziona anche senza connessione**, in italiano e in inglese, con tema scuro OLED.
- **Segnalazioni**: «Segnala un errore» prepara un messaggio e apre la condivisione del telefono, così lo mandi a chi vuoi.
- **Avviso di aggiornamento**: quando esce una versione nuova, l'app mostra le novità e il bottone per aggiornare.
- **Salva le tue scelte** in un file, per esempio per passarle a un altro telefono.
- La guida completa è dentro l'app, nella scheda **Guida**.

### Come installarla

- **iPhone**: apri il sito in Safari, poi *Condividi → Aggiungi alla schermata Home*.
- **Android**: dalla pagina [Releases](https://github.com/cyberkawaii/k-alendar/releases/latest) scarica il file `K-alendar-….apk` e aprilo. La prima volta il telefono chiede il permesso di installare app da quella fonte. Gli aggiornamenti si installano sopra e tengono le tue scelte.
- **Computer**: basta il sito.

### Privacy

Le tue scelte restano solo sul tuo telefono o nel tuo browser. Non ci sono account, server con dati degli utenti, statistiche o tracciamento. Il repository non contiene dati personali. Le foto sono copiate sul sito stesso, così il telefono non contatta altri siti mentre usi l'app.

### Da dove vengono i dati

- **Comeback, debutti e uscite**: le liste mensili di [kprofiles.com](https://kprofiles.com/comebacks/), usate con il loro permesso; ogni evento ha il link alla lista originale.
- **Gruppi, solisti e membri**: soprattutto i profili di kprofiles (formazioni, nomi d'arte, compleanni, fandom, colori ufficiali), con il link al profilo; il robot aggiunge da solo gli artisti K-pop attivi che hanno un profilo lì. Poi [Wikidata](https://www.wikidata.org) (dati liberi), che dà i codici fissi degli artisti e le foto.
- **Foto**: [Wikimedia Commons](https://commons.wikimedia.org), solo con licenza libera; autore e licenza sono nella scheda di ogni artista.
- **Regola fissa**: se non c'è una fonte, l'evento non c'è. Mai inventare o indovinare una data.

---

## English

### What it does

- **Catalog** of groups, soloists and members, searchable also by Korean name, with freely licensed photos. Pick who you follow and a color for each. The catalog also shows **recommended artists** based on who you already follow (sub-units, solo members, popular groups).
- **Calendar** in two views: **Releases** (comebacks, albums, singles, debuts) and **Occasions** (birthdays and anniversaries). See it **month by month** or as a **next 30 days** list, with an artist filter.
- **Updates itself**: a robot reads the comeback lists every day and updates the calendar. If only the month is known, only the month is shown: no made-up dates.
- **Reminders** your way (a week before, the day before, on the day): notifications in the Android app; on the website and iPhone, **Add to calendar** downloads a file for your phone's calendar.
- **Self-updating calendar**: a subscription calendar for each artist (iPhone or Google Calendar) that gets new releases by itself.
- **New since last time** at the top of the calendar, **past releases** of the last year, search links to **listen** (Spotify, YouTube, Apple Music).
- **Share my list** with a link (it only holds artist codes) and an event **postcard** to send in a chat.
- Home-screen **widget** (Android app) with a countdown to the next event.
- **Works offline**, in Italian and English, with an OLED dark theme.
- **Reports**: “Report a mistake” writes a message and opens your phone's share menu, so you send it to whoever you want.
- **Update notice**: when a new version is out, the app shows what's new and a button to update.
- **Save your choices** to a file, for example to move them to another phone.
- The full guide is inside the app, in the **Guide** tab.

### How to install

- **iPhone**: open the website in Safari, then *Share → Add to Home Screen*.
- **Android**: download `K-alendar-….apk` from [Releases](https://github.com/cyberkawaii/k-alendar/releases/latest) and open it. The first time, your phone asks for permission to install apps from that source. Updates install over it and keep your choices.
- **Computer**: just use the website.

### Privacy

Your choices stay only on your phone or in your browser. No account, no server holding user data, no stats or tracking. The repository contains no personal data. Photos are copied onto the website itself, so your phone doesn't contact other sites while you use the app.

---

## Data sources (technical)

- **Comebacks, debuts, releases**: the monthly lists of [kprofiles.com](https://kprofiles.com/comebacks/), used with their permission (credit and a link to the original list on every event). Read daily by `scripts/fetch-events.mjs`. Off switch: `catalog/sources.json`. Names that can't be linked with certainty to one catalog entry go to `catalog/da-collegare.json`; link them by hand in `catalog/links.json`.
- **Groups and members, main source**: kprofiles.com profile pages (lineups, current and former members, stage names, birthdays, debut, fandom, official color, disbanded groups), with a link to the profile on every artist. Read by `scripts/fetch-profiles.mjs` and applied on top of the Wikidata catalog: kprofiles wins, and a differing Wikidata date stays visible as a warning (`catalog/kprofiles-conflicts.json`); lineup changes are logged in `catalog/kprofiles-lineup.json`. A page is used only if its members match the group; lineup changes only if the page is consistent and no catalog member is left unrecognized. Duplicate Wikidata entries for one person are removed only when name and birthday (or Korean name) match. Members only kprofiles knows get a `kp-…` code. Pages are found through the site's sitemap, cached in `catalog/kprofiles-cache.json` and re-read every 30 days. Texts are never copied, as the note on every kprofiles page asks: artist pages link to the kprofiles profile for fun facts instead.
- **Artists only kprofiles has**: the robot asks kprofiles for its lists of K-pop boy groups, girl groups, co-ed groups, duos, units and soloists (skipping disbanded, pre-debut, temporary groups and trainees), reads the pages not yet linked to a catalog entry (at most 300 a day, re-read every 60 days, cache in `catalog/kprofiles-new.json`) and adds them with a `kp-…` code. Members already in the catalog (same birthday and Korean name) are reused, the main group of a sub-unit is taken from the page title, and a group with the same name as a catalog entry is never added twice.
- **Catalog base** (groups, members, sub-units, birthdays, debuts): [Wikidata](https://www.wikidata.org), CC0, built by `scripts/build-catalog.mjs`. Missing birth dates are looked up on the Wikipedia or MusicBrainz page linked to that same person on Wikidata.
- **Photos**: [Wikimedia Commons](https://commons.wikimedia.org), free licenses only (CC0, public domain, CC BY, CC BY-SA); author and license on each artist page. First the Wikidata image. If there is none, `scripts/find-photos.mjs` tries the free lead image of the Wikipedia article (en, ko, ja, zh), then the artist's Commons category. A photo whose file name has the group's name but not the artist's (an article that redirects to the group) is skipped. A free Commons search exists but is off by default (COMMONS_SEARCH=1): with common names it found unrelated pictures. Results go to `catalog/photos-extra.json`. Thumbnails are copied into `app/img/` by `scripts/fetch-photos.mjs`.
- **Codes that change**: when an artist made from kprofiles gets a Wikidata entry (or a soloist turns out to be a person already in the catalog), the old `kp-…` code is recorded in `catalog/moved.json` and in the catalog as `moved`; the app then moves followers to the new code. A followed code that is simply gone is listed in “Mine”, where it can be removed.
- **Hand-made fixes**: `catalog/overrides.json`. Every fix must carry a `source` link, or the build stops.
- **Fixed rule**: no source, no data. Dates keep only the precision they have (day, month or year), and nothing is guessed. Every artist and person is identified by a unique code (`Q…` from Wikidata or `kp-…`), never by name, so people who share a name are never mixed up.

## For developers

- `app/`: the app, a PWA in plain HTML, CSS and JavaScript with no build step.
- `app/changelog.json`: what's new in every version, in Italian and English. The app reads it for the update notice, and the Android build turns it into the release notes (`scripts/release-notes.mjs`). For every release: bump `APP_VERSION` in `app/js/main.js`, add an entry on top of the changelog (a test checks they match), and bump `VERSION` in `app/sw.js`.
- `scripts/`: catalog builder, kprofiles readers, photo finder and fetcher, release notes, and a small local server (`npm run serve`, then open http://localhost:8080).
- `tests/`: automatic tests with invented data (`npm test`).
- `android/`: the Android app (Capacitor). `.github/workflows/android.yml` builds a signed APK when the app code changes, opens it on an Android emulator (`.github/emulator/run.sh`) and publishes it in Releases, with full notes, only if it stays open. The signing key comes from the repository secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`, never from the code. Icons and splash screens: `npm run android-icons`.
- `.github/workflows/daily.yml`: the daily robot (tests, weekly catalog, kprofiles profiles and comebacks, photos on Sundays). If something fails it opens an issue labeled `robot`.
- `.github/workflows/pages.yml`: publishes `app/` on GitHub Pages. Before publishing it runs `scripts/build-feeds.mjs`, which writes the subscription calendars `app/cal/<it|en>/<code>.ics` (one per artist and person; not stored in the repository).
- Android widget: `android/app/src/main/java/.../KWidgetProvider.java` (draws it) and `KWidgetPlugin.java` (the app sends it the next events).
