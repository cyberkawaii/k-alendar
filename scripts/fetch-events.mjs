// Robot giornaliero: legge le liste di comeback di kprofiles.com e scrive app/data/events.json.
// Uso: node scripts/fetch-events.mjs
// - legge il mese scorso, questo e i due successivi
// - collega i nomi al catalogo; quelli incerti vanno in catalog/da-collegare.json
// - se la fonte non risponde, tiene i dati di ieri (l'app mostrerà "fonte non aggiornata dal…")
// - interruttore: catalog/sources.json → "kprofiles": { "enabled": false } spegne la fonte
import { readFile, writeFile } from 'node:fs/promises';
import { monthPageUrl, parseMonthPage, nameIndex, buildEvents, mergeWithPrevious } from './lib/kprofiles.mjs';

const ROOT = new URL('../', import.meta.url);
const UA = process.env.KALENDAR_UA || 'K-alendar/0.3 (calendario comeback, una visita al giorno)';
const readJson = async (p, fallback) => {
  try {
    return JSON.parse(await readFile(new URL(p, ROOT), 'utf8'));
  } catch {
    return fallback;
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const config = await readJson('catalog/sources.json', {});
const links = await readJson('catalog/links.json', {});
const catalog = await readJson('app/data/catalog.json');
const prev = await readJson('app/data/events.json', { schema: 1, sources: {}, events: [] });
const now = new Date();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);

const sources = { ...(prev.sources || {}) };
const kp = { name: 'kprofiles.com', url: 'https://kprofiles.com/comebacks/', ...(sources.kprofiles || {}) };
sources.kprofiles = kp;
let events = prev.events || [];
let unmatched = [];
const errors = [];

if (config.kprofiles?.enabled === false) {
  console.log('kprofiles spento da catalog/sources.json: tolgo i suoi eventi.');
  events = events.filter((e) => !e.id.startsWith('kp:'));
  delete sources.kprofiles;
} else {
  const [y, m] = today.split('-').map(Number);
  const pages = [-1, 0, 1, 2].map((off) => {
    const d = new Date(Date.UTC(y, m - 1 + off, 1));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
  });
  const items = [];
  let okPages = 0;
  const names = {};
  for (const p of pages) {
    const url = monthPageUrl(p.year, p.month);
    names[url] = `${MONTH_EN[p.month - 1]} ${p.year}`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (res.status === 404) {
        console.log(`  ${names[url]}: pagina non ancora pubblicata`);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const found = parseMonthPage(await res.text(), p.year, p.month, url);
      console.log(`  ${names[url]}: ${found.length} voci`);
      items.push(...found);
      okPages++;
    } catch (err) {
      errors.push(`${url}: ${err.message}`);
    }
    await sleep(2000);
  }
  // fonte "ok" solo se la pagina di questo mese è stata letta e contiene voci
  const sourceOk = okPages > 0 && items.some((i) => i.url === monthPageUrl(y, m));
  kp.lastTry = now.toISOString();
  if (sourceOk) {
    const built = buildEvents(items, nameIndex(catalog), { links, today, monthName: (u) => names[u] || u });
    unmatched = built.unmatched;
    events = mergeWithPrevious(events, built.events, { today, sourceOk });
    kp.lastOk = now.toISOString();
    delete kp.error;
    console.log(`Eventi: ${built.events.length} collegati, ${unmatched.length} nomi da collegare.`);
  } else {
    kp.error = errors[0] || 'nessuna voce trovata (la pagina potrebbe essere cambiata)';
    errors.push(`kprofiles: ${kp.error}. Tengo i dati di ieri.`);
  }
}

await writeFile(new URL('app/data/events.json', ROOT), JSON.stringify({ schema: 1, generated: now.toISOString(), sources, events, facts: prev.facts || [] }));
await writeFile(new URL('catalog/da-collegare.json', ROOT), JSON.stringify({ generated: now.toISOString(), note: 'Nomi delle fonti non collegati con certezza al catalogo. Per collegarli: catalog/links.json → "Nome": "Q-id" (oppure null per ignorarlo).', names: unmatched }, null, 1));
if (errors.length) {
  console.error('PROBLEMI:\n' + errors.join('\n'));
  process.exitCode = 2;
}
