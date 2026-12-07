// Completa il catalogo con i profili di kprofiles.com: fandom, colore ufficiale, debutto,
// compleanni e formazione (membri entrati e usciti, che Wikidata spesso aggiorna in ritardo).
// Uso: node scripts/fetch-profiles.mjs          (LIMIT=n per controllare al massimo n artisti)
// - trova la pagina dalla lista delle pagine del sito (sitemap) e controlla che sia davvero
//   quell'artista guardando i membri; la ricerca del sito serve solo come ultima possibilità
// - ricorda quello che ha letto in catalog/kprofiles-cache.json: ogni gruppo si rilegge ogni 30 giorni
//   (quelli non trovati ogni 7), così il sito riceve poche visite al giorno
// - applica i dati ad app/data/catalog.json; conflitti in catalog/kprofiles-conflicts.json,
//   cambi di formazione in catalog/kprofiles-lineup.json (da controllare a mano se serve)
// - interruttore: catalog/sources.json → "kprofiles": { "enabled": false }
import { readFile, writeFile } from 'node:fs/promises';
import { parseProfile, titleMatches, matchMembers, verifyGroup, applyProfiles, profileSlug, slugCandidates } from './lib/kprofiles-profiles.mjs';

const ROOT = new URL('../', import.meta.url);
const UA = process.env.KALENDAR_UA || 'K-alendar/0.4 (calendario comeback, poche visite al giorno)';
const LIMIT = Number(process.env.LIMIT || 250);
const DAY = 24 * 3600 * 1000;
const MAX_AGE = 30 * DAY;
const MISSING_AGE = 7 * DAY;
const PAUSE = 1200;
const VERSION = 4; // cambia quando cambia quello che si salva di ogni pagina
const readJson = async (p, fb) => {
  try {
    return JSON.parse(await readFile(new URL(p, ROOT), 'utf8'));
  } catch {
    return fb;
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const config = await readJson('catalog/sources.json', {});
const catalogPath = new URL('app/data/catalog.json', ROOT);
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const cache = await readJson('catalog/kprofiles-cache.json', {});

if (config.kprofiles?.enabled === false) {
  console.log('kprofiles spento: non applico i profili.');
  process.exit(0);
}

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  await sleep(PAUSE);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res;
}

async function search(q) {
  const res = await get(`https://kprofiles.com/wp-json/wp/v2/search?search=${encodeURIComponent(q)}&per_page=10&subtype=post`);
  return res.json();
}

// tutte le pagine profilo del sito, dalla sua sitemap (una volta per giro)
async function loadSlugs() {
  const index = await (await get('https://kprofiles.com/sitemap_index.xml')).text();
  const maps = [...index.matchAll(/<loc>([^<]*post-sitemap[^<]*)<\/loc>/g)].map((m) => m[1]);
  const slugs = [];
  for (const m of maps) {
    const xml = await (await get(m)).text();
    for (const u of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const s = profileSlug(u[1]);
      if (s) slugs.push(s);
    }
  }
  return slugs;
}
let SLUGS = [];

const groupNames = (pid) => Object.entries(catalog.artists).filter(([, a]) => (a.m || []).some((m) => m[0] === pid)).map(([, a]) => a.n);

async function checkGroup(gid) {
  const a = catalog.artists[gid];
  const tried = new Set();
  const list = [];
  if (cache[gid]?.url) list.push({ url: cache[gid].url, title: null }); // pagina già trovata: prima quella
  for (const c of slugCandidates(SLUGS, [a.n, ...(a.al || [])], { group: true })) list.push({ url: c.url, title: null });
  if (list.length === 0) list.push(...(await search(`${a.n} members profile`)));
  for (const r of list) {
    if (tried.has(r.url)) continue;
    tried.add(r.url);
    if (r.title !== null && (!titleMatches(r.title, a.n, [], true) || !/members/i.test(r.title))) continue;
    const page = parseProfile(await (await get(r.url)).text());
    if (!verifyGroup(page, catalog, gid, matchMembers(page, catalog, gid))) continue;
    return { v: VERSION, url: r.url, page };
  }
  return { v: VERSION, url: null };
}

async function checkPerson(pid) {
  const p = catalog.people[pid];
  const groups = groupNames(pid);
  const fromMap = slugCandidates(SLUGS, [p.n, ...(p.al || [])], { group: false }).map((c) => ({ url: c.url, title: null }));
  const results = fromMap.length ? fromMap : await search(`${p.n} profile`);
  for (const r of results) {
    if (r.title !== null && (!titleMatches(r.title, p.n, groups) || /members/i.test(r.title))) continue;
    const page = parseProfile(await (await get(r.url)).text());
    const birth = page.members[0]?.birth;
    // verifica: compleanno uguale a quello che sappiamo, oppure il gruppo tra parentesi nel titolo
    const sure = (p.b && birth && (p.b === birth || (p.b.length < 10 && birth.startsWith(p.b)))) || (groups.length && r.title && /\(/.test(r.title));
    if (!sure) continue;
    return { url: r.url, births: birth ? { [pid]: birth } : {} };
  }
  return { url: null };
}

// chi controllare: prima chi non è mai stato controllato, poi i più vecchi
const now = Date.now();
const age = (c) => now - Date.parse(c.checked);
const stale = (x) => {
  const c = cache[x.id];
  if (!c) return true;
  if (x.kind === 'g' && c.url && c.v !== VERSION) return true; // pagina da rileggere col nuovo modo di leggerla
  return age(c) > (c.url ? MAX_AGE : MISSING_AGE);
};
const todo = [
  ...Object.keys(catalog.artists).map((id) => ({ id, kind: 'g', w: catalog.artists[id].w || 0 })),
  ...Object.entries(catalog.people)
    .filter(([id, p]) => p.solo && !p.kpOnly && !groupNames(id).length)
    .map(([id, p]) => ({ id, kind: 'p', w: p.w || 0 })),
]
  .filter((x) => stale(x) && (!process.env.ONLY || x.kind === process.env.ONLY))
  .sort((a, b) => (cache[a.id] ? 1 : 0) - (cache[b.id] ? 1 : 0) || b.w - a.w)
  .slice(0, LIMIT);

if (todo.length) {
  SLUGS = await loadSlugs();
  console.log(`Pagine profilo nella sitemap: ${SLUGS.length}. Da controllare: ${todo.length}.`);
}
let found = 0;
let errors = 0;
for (const [i, x] of todo.entries()) {
  try {
    const r = x.kind === 'g' ? await checkGroup(x.id) : await checkPerson(x.id);
    cache[x.id] = { ...r, checked: new Date().toISOString() };
    if (r.url) found++;
  } catch (err) {
    errors++;
    console.error(`  ${x.id}: ${err.message}`);
    if (errors > 20) break; // il sito non risponde: riprova domani
  }
  if ((i + 1) % 25 === 0) {
    console.log(`  ${i + 1}/${todo.length} controllati, ${found} profili trovati`);
    await writeFile(new URL('catalog/kprofiles-cache.json', ROOT), JSON.stringify(cache));
  }
}

const { conflicts, lineup } = applyProfiles(catalog, cache);

await writeFile(new URL('catalog/kprofiles-cache.json', ROOT), JSON.stringify(cache));
await writeFile(catalogPath, JSON.stringify(catalog));
await writeFile(new URL('catalog/kprofiles-conflicts.json', ROOT), JSON.stringify({ note: 'Dati di kprofiles diversi dal catalogo: si tiene il valore del catalogo. Da controllare a mano.', conflicts }, null, 1));
await writeFile(new URL('catalog/kprofiles-lineup.json', ROOT), JSON.stringify({ note: 'Cambi di formazione presi da kprofiles (membri usciti o entrati che Wikidata non ha ancora).', lineup }, null, 1));
const withUrl = Object.values(cache).filter((c) => c.url).length;
console.log(`Fatto: ${todo.length} controllati ora (${found} trovati), ${withUrl} profili in tutto, ${lineup.length} cambi di formazione, ${conflicts.length} conflitti.`);
if (errors > 20) process.exitCode = 2;
