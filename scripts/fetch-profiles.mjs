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
import { readJson as readJsonFile, sleep } from './lib/util.mjs';
import { parseProfile, titleMatches, matchMembers, verifyGroup, applyProfiles, profileSlug, slugCandidates, applyNewEntries, isKpopPage, memberOf } from './lib/kprofiles-profiles.mjs';
import { normalize } from '../app/js/core.js';

const ROOT = new URL('../', import.meta.url);
const UA = process.env.KALENDAR_UA || 'K-alendar/0.12 (https://github.com/cyberkawaii/k-alendar)';
const LIMIT = Number(process.env.LIMIT || 250);
const DAY = 24 * 3600 * 1000;
const MAX_AGE = 30 * DAY;
const MISSING_AGE = 7 * DAY;
const NEW_LIMIT = Number(process.env.NEW_LIMIT ?? 300); // pagine nuove (artisti che Wikidata non ha) lette per giro
const NEW_AGE = 60 * DAY;
const PAUSE = 1200;
const VERSION = 5; // cambia quando cambia quello che si salva di ogni pagina
const readJson = (p, fb) => readJsonFile(new URL(p, ROOT), fb);

const config = await readJson('catalog/sources.json', {});
const catalogPath = new URL('app/data/catalog.json', ROOT);
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const cache = await readJson('catalog/kprofiles-cache.json', {});
const fresh = await readJson('catalog/kprofiles-new.json', { list: null, pages: {} });
const moved = await readJson('catalog/moved.json', {});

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

let wpApiBlocked = false;
async function search(q) {
  if (wpApiBlocked) return [];
  try {
    const res = await get(`https://kprofiles.com/wp-json/wp/v2/search?search=${encodeURIComponent(q)}&per_page=10&subtype=post`);
    return res.json();
  } catch (err) {
    if (/HTTP 403/.test(err.message)) {
      wpApiBlocked = true;
      console.warn('Ricerca wp-json bloccata (HTTP 403): continuo usando solo gli indirizzi noti e l’elenco salvato.');
      return [];
    }
    throw err;
  }
}

// tutte le pagine profilo del sito, dalla sua sitemap (una volta per giro);
// se la sitemap risponde 403/errore, si usa come ripiego l'elenco salvato dalle categorie di WordPress
async function loadSlugs() {
  for (const idxUrl of ['https://kprofiles.com/sitemap_index.xml', 'https://kprofiles.com/wp-sitemap.xml']) {
    try {
      const index = await (await get(idxUrl)).text();
      const maps = [...index.matchAll(/<loc>([^<]*(?:post-sitemap|posts-post)[^<]*)<\/loc>/g)].map((m) => m[1]);
      if (!maps.length) continue;
      const slugs = [];
      for (const m of maps) {
        const xml = await (await get(m)).text();
        for (const u of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
          const s = profileSlug(u[1]);
          if (s) slugs.push(s);
        }
      }
      if (slugs.length) return slugs;
    } catch (err) {
      console.warn(`Sitemap non disponibile (${idxUrl}): ${err.message}`);
    }
  }
  const fallback = (fresh.list?.items || []).map((x) => profileSlug(x.url)).filter(Boolean);
  console.warn(`Uso l'elenco salvato come ripiego (${fallback.length} pagine).`);
  return fallback;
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
  return { v: VERSION, url: null, memberPages: await memberPages(a) };
}

// nessuna pagina di gruppo: pagine dei membri il cui indirizzo finisce col nome del gruppo
// ("woojin-lngshot-profile-and-facts") e il cui titolo lo dice ("Woojin (LNGSHOT) Profile")
const slugKey = (t) => normalize(String(t || '').replace(/&/g, ' and ')).replace(/[^a-z0-9]/g, '');
async function memberPages(a) {
  const names = [a.n, ...(a.al || [])];
  const keys = names.map(slugKey).filter((k) => k.length >= 3);
  const flat = (s) => s.base.replace(/-/g, '');
  const cands = SLUGS.filter((s) => !s.group && keys.some((k) => flat(s).endsWith(k) && flat(s) !== k)).slice(0, 15);
  const out = [];
  for (const c of cands) {
    const page = parseProfile(await (await get(c.url)).text());
    const role = memberOf(page.pageTitle, names);
    if (!role || page.members.length !== 1) continue;
    out.push({ url: c.url, role, member: page.members[0] });
  }
  return out.length ? out : undefined;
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
  ...Object.keys(catalog.artists).filter((id) => !catalog.artists[id].kpOnly).map((id) => ({ id, kind: 'g', w: catalog.artists[id].w || 0 })),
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

// ---- artisti che ha solo kprofiles: gruppi, duo, sotto-gruppi e solisti K-pop delle sue categorie
// L'elenco si chiede per categoria (poche richieste, una volta a settimana); si leggono solo le pagine
// che non sono già di un artista del catalogo, al massimo NEW_LIMIT per giro.
const CATS = { g: [12, 28, 741, 244, 207157], p: [249] }; // boy, girl, co-ed, duo, unit · solisti
const SKIP = [6660, 145717, 14330, 175364, 16739]; // sciolti, pre-debutto, bambini, temporanei, trainee
async function listCategory(kind) {
  const out = [];
  for (let page = 1; page < 60; page++) {
    const res = await fetch(`https://kprofiles.com/wp-json/wp/v2/posts?categories=${CATS[kind].join(',')}&categories_exclude=${SKIP.join(',')}&per_page=100&page=${page}&_fields=link`, { headers: { 'User-Agent': UA } });
    await sleep(PAUSE);
    if (res.status === 400) break; // pagine finite
    if (!res.ok) throw new Error(`HTTP ${res.status} elenco ${kind}`);
    const rows = await res.json();
    for (const r of rows) {
      const s = profileSlug(r.link);
      if (s && s.group === (kind === 'g')) out.push({ url: s.url, base: s.base, kind });
    }
    if (rows.length < 100) break;
  }
  return out;
}
let claimed = new Set();
if (NEW_LIMIT > 0) {
  try {
    if (!fresh.list || now - Date.parse(fresh.list.checked) > 7 * DAY) {
      if (!wpApiBlocked) {
        try {
          fresh.list = { checked: new Date().toISOString(), items: [...(await listCategory('g')), ...(await listCategory('p'))] };
          console.log(`Elenco kprofiles: ${fresh.list.items.length} pagine di artisti K-pop.`);
        } catch (err) {
          if (/HTTP 403/.test(err.message) && fresh.list?.items?.length) {
            wpApiBlocked = true;
            console.warn(`Elenco wp-json bloccato (HTTP 403): continuo con l'elenco salvato (${fresh.list.items.length} pagine).`);
          } else {
            throw err;
          }
        }
      }
    }
    claimed = new Set([...Object.values(cache).map((c) => c?.url), ...Object.values(catalog.artists).filter((a) => !a.kpOnly).map((a) => a.kp), ...Object.values(catalog.people).filter((p) => !p.kpOnly).map((p) => p.kp)].filter(Boolean));
    const due = fresh.list.items
      .filter((x) => !claimed.has(x.url))
      .filter((x) => !fresh.pages[x.url] || fresh.pages[x.url].v !== VERSION || now - Date.parse(fresh.pages[x.url].checked) > NEW_AGE)
      .slice(0, NEW_LIMIT);
    console.log(`Pagine nuove da leggere: ${due.length}.`);
    let n = 0;
    for (const x of due) {
      try {
        const page = parseProfile(await (await get(x.url)).text());
        // si salva solo quello che serve (niente testi)
        fresh.pages[x.url] = { v: VERSION, checked: new Date().toISOString(), base: x.base, kind: x.kind, page: isKpopPage(page, x.kind) ? page : null };
      } catch (err) {
        errors++;
        console.error(`  ${x.url}: ${err.message}`);
        if (errors > 20) break;
      }
      if (++n % 50 === 0) {
        console.log(`  ${n}/${due.length} pagine nuove lette`);
        await writeFile(new URL('catalog/kprofiles-new.json', ROOT), JSON.stringify(fresh));
      }
    }
  } catch (err) {
    console.error(`Artisti nuovi da kprofiles: ${err.message}`);
    process.exitCode = 2;
  }
}

// pagine di gruppo dell'elenco per categorie che portano il nome di un gruppo del catalogo rimasto
// senza pagina (l'indirizzo usa un vecchio nome, es. LNGSHOT → "more-vision-boys-members-profile"):
// si usano per quel gruppo, se i membri combaciano
{
  const byName = new Map();
  for (const [id, a] of Object.entries(catalog.artists)) {
    if (a.kpOnly || cache[id]?.url) continue;
    for (const n of [a.n, ...(a.al || [])]) {
      const k = normalize(n || '');
      if (k.length >= 2) byName.set(k, byName.has(k) && byName.get(k) !== id ? null : id);
    }
  }
  for (const [url, c] of Object.entries(fresh.pages || {})) {
    if (c.kind !== 'g' || !c.page?.name) continue;
    const gid = byName.get(normalize(c.page.name.replace(/\s+Members?$/i, '')));
    if (!gid || cache[gid]?.url) continue;
    // stesso nome: basta che i membri riconosciuti abbiano lo stesso compleanno (LNGSHOT: Wikidata conosce solo Ryul)
    const matched = matchMembers(c.page, catalog, gid);
    const sameBirth = matched.length && matched.every(({ id, page: pm }) => !pm.birth || !catalog.people[id].b || pm.birth.startsWith(catalog.people[id].b));
    if (!sameBirth && !verifyGroup(c.page, catalog, gid, matched)) continue;
    cache[gid] = { v: VERSION, url, page: c.page, checked: c.checked };
    console.log(`  ${catalog.artists[gid].n}: pagina trovata dall'elenco per categorie (${url})`);
  }
}

const { conflicts, lineup } = applyProfiles(catalog, cache);

let added = [];
if (NEW_LIMIT > 0 && fresh.list) {
  for (const c of Object.values(cache)) if (c?.url) claimed.add(c.url); // anche le pagine appena collegate
  // le schede fatte solo da kprofiles si rifanno da capo a ogni giro (così una pagina ora collegata a un
  // artista di Wikidata non lascia doppioni); le persone che un altro gruppo usa restano
  const before = new Set(Object.keys(catalog.artists).concat(Object.keys(catalog.people)).filter((id) => id.startsWith('kp-')));
  const gone = new Set(Object.values(fresh.pages).map((c) => `kp-${c.base}`));
  for (const id of gone) delete catalog.artists[id];
  const used = new Set(Object.values(catalog.artists).flatMap((a) => (a.m || []).map((r) => r[0])));
  for (const [pid, p] of Object.entries(catalog.people)) {
    if (!p.kpOnly || used.has(pid)) continue;
    if (gone.has(pid) || [...gone].some((g) => pid.startsWith(`${g}-`))) delete catalog.people[pid];
  }
  const listed = new Set(fresh.list.items.map((x) => x.url));
  const entries = Object.entries(fresh.pages)
    .filter(([url]) => listed.has(url) && !claimed.has(url))
    .map(([url, c]) => ({ url, ...c }));
  added = applyNewEntries(catalog, entries);
  // codici spariti: dove sono finiti? (pagina ora di un artista di Wikidata, o solista riconosciuto
  // come una persona già nel catalogo). Si ricorda in catalog/moved.json, così l'app sposta chi li seguiva
  const owner = new Map(Object.entries(cache).filter(([, c]) => c?.url).map(([id, c]) => [c.url, id]));
  for (const x of added) if (x.change === 'solo') owner.set(x.url, x.id);
  for (const [url, c] of Object.entries(fresh.pages)) {
    const old = `kp-${c.base}`;
    if (!before.has(old) || catalog.artists[old] || catalog.people[old]) continue;
    const to = owner.get(url);
    if (to && to !== old) moved[old] = to;
  }
}
await writeFile(new URL('catalog/kprofiles-new.json', ROOT), JSON.stringify(fresh));

await writeFile(new URL('catalog/kprofiles-cache.json', ROOT), JSON.stringify(cache));
// codici cambiati: solo verso schede che esistono
catalog.moved = Object.fromEntries(Object.entries(moved).filter(([from, to]) => !catalog.artists[from] && !catalog.people[from] && (catalog.artists[to] || catalog.people[to])));
await writeFile(new URL('catalog/moved.json', ROOT), JSON.stringify(moved, null, 1));
await writeFile(catalogPath, JSON.stringify(catalog));
await writeFile(new URL('catalog/kprofiles-conflicts.json', ROOT), JSON.stringify({ note: 'Dati di kprofiles diversi dal catalogo: si tiene il valore del catalogo. Da controllare a mano.', conflicts }, null, 1));
await writeFile(new URL('catalog/kprofiles-lineup.json', ROOT), JSON.stringify({ note: 'Cambi di formazione presi da kprofiles (membri usciti o entrati che Wikidata non ha ancora).', lineup }, null, 1));
const withUrl = Object.values(cache).filter((c) => c.url).length;
console.log(`Fatto: ${todo.length} controllati ora (${found} trovati), ${withUrl} profili in tutto, ${lineup.length} cambi di formazione, ${conflicts.length} conflitti.`);
const count = (c) => added.filter((x) => x.change === c).length;
console.log(`Solo su kprofiles: ${count('new-group')} gruppi e ${count('new-solo')} solisti aggiunti, ${count('solo')} membri segnati anche come solisti.`);
if (errors > 20) process.exitCode = 2;
