// Calendari in abbonamento: un file .ics per ogni artista e persona del catalogo, in italiano e in inglese
// (app/cal/it/<codice>.ics, app/cal/en/<codice>.ics). Il calendario del telefono li ricontrolla da solo.
// Si preparano a ogni pubblicazione del sito (pages.yml) e non si salvano nel repository.
// Dentro: le uscite (con fonte) e le ricorrenze dell'artista, da 30 giorni fa a 13 mesi da oggi.

import { mkdir, rm, writeFile } from 'node:fs/promises';
import { readJson } from './lib/util.mjs';
import { indexCatalog } from '../app/js/core.js';
import { eventsInRange, todayIn, addDays } from '../app/js/events.js';
import { buildIcs, eventUtc } from '../app/js/reminders.js';
import { eventTitle, eventSub, EV_ICON } from '../app/js/labels.js';
import { tIn } from '../app/js/i18n.js';

const ROOT = new URL('../', import.meta.url);
const TZ = 'Asia/Seoul'; // gli orari diventano istanti esatti: il telefono li mostra nel suo fuso
const LANGS = ['it', 'en'];

const catalog = await readJson(new URL('app/data/catalog.json', ROOT));
const events = await readJson(new URL('app/data/events.json', ROOT), { events: [] });
if (!catalog) throw new Error('Manca app/data/catalog.json');
const index = indexCatalog(catalog);
const name = (id) => catalog.artists[id]?.n || index.personLabel(id);
const isGroup = (id) => Boolean(catalog.artists[id]);

const today = todayIn(TZ);
const from = addDays(today, -30);
const to = addDays(today, 395);
const now = new Date();

const out = new URL('app/cal/', ROOT);
await rm(out, { recursive: true, force: true });
for (const l of LANGS) await mkdir(new URL(`${l}/`, out), { recursive: true });

let files = 0;
for (const id of [...Object.keys(catalog.artists), ...Object.keys(catalog.people)]) {
  const { dated } = eventsInRange({ catalog, followedIds: [id], releases: events.events || [], from, to, tz: TZ });
  for (const l of LANGS) {
    const ctx = { t: (k, v) => tIn(l, k, v), name, personLabel: index.personLabel, isGroup };
    const items = dated.map((ev) => ({
      key: ev.key,
      date: ev.date,
      utc: eventUtc(ev, TZ),
      title: `${EV_ICON[ev.type] || ''} ${eventTitle(ev, ctx)}`.trim(),
      desc: eventSub(ev, ctx),
      url: ev.src?.[0]?.url || null,
    }));
    await writeFile(new URL(`${l}/${id}.ics`, out), buildIcs(items, { name: `K-alendar · ${name(id)}`, now, refresh: 'PT12H' }));
    files++;
  }
}
console.log(`Calendari in abbonamento: ${files} file in app/cal/`);
