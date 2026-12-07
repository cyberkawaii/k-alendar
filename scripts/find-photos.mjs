// Cerca una foto libera per gli artisti che su Wikidata non ne hanno una.
// Solo Wikimedia Commons e solo licenze libere: la foto passa poi da fetch-photos.mjs, che la scarica
// con autore e licenza. Dove cerca, in quest'ordine:
//   1. la foto principale della voce di Wikipedia (inglese, coreano, giapponese, cinese): Wikipedia
//      stessa indica quali sono libere (page_image_free);
//   2. la categoria di Commons dell'artista indicata su Wikidata;
//   3. la ricerca di Commons, ma solo file il cui nome contiene il nome dell'artista
//      (per i membri anche quello del gruppo), così non si prende la persona sbagliata.
// Ricorda cosa ha trovato (e cosa no) in catalog/photos-extra.json: chi non ha foto si ricerca ogni 30 giorni.
// Uso: node scripts/find-photos.mjs      (LIMIT=n per cercarne al massimo n)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { normalize, hasHangul } from '../app/js/core.js';
import { isFreeLicense } from './lib/commons.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const CATALOG = `${root}app/data/catalog.json`;
const PHOTOS = `${root}app/data/photos.json`;
const EXTRA = `${root}catalog/photos-extra.json`;
const UA = process.env.KALENDAR_UA || 'K-alendar/0.5 (K-pop calendar photo finder; open source)';
const LIMIT = Number(process.env.LIMIT || 5000);
const RETRY = 30 * 24 * 3600 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = async (p, fb) => {
  try {
    return JSON.parse(await readFile(p, 'utf8'));
  } catch {
    return fb;
  }
};

async function getJson(url) {
  let why = '';
  for (let i = 0; i < 5; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(90_000) });
      if (res.ok) {
        const json = await res.json();
        await sleep(200);
        return json;
      }
      why = `HTTP ${res.status}`;
      if (res.status === 429) await sleep(20_000);
    } catch (err) {
      why = err.message;
    }
    await sleep(4000 * (i + 1));
  }
  throw new Error(`non risponde (${why}): ${url.slice(0, 120)}`);
}
const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

// ---------- regole (esportate per le prove)

const PHOTO_EXT = /\.(jpe?g|png|webp|tiff?)$/i;
const NOT_PHOTO = /logo|album|cover|signature|autograph|poster|wordmark|emblem|\bicon\b|map\b|flag|chart|screenshot of (a )?(website|tweet)/i;
export const isPhotoTitle = (t) => PHOTO_EXT.test(t) && !NOT_PHOTO.test(t);

// il nome compare nel titolo come parola intera ("IU at…" sì, "Stadium" no)
export function nameInTitle(name, title) {
  if (!name) return false;
  if (hasHangul(name)) return title.replace(/\s/g, '').includes(name.replace(/\s/g, ''));
  const words = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const want = words(name);
  if (!want.length || want.join('').length < 2) return false;
  const have = words(title);
  for (let i = 0; i + want.length <= have.length; i++) if (want.every((w, j) => have[i + j] === w)) return true;
  // nomi scritti attaccati nel titolo ("StrayKids", "Bang_Chan")
  return want.join('').length >= 4 && normalize(title).includes(want.join(''));
}

/**
 * Il file è di questo artista? Il nome dell'artista nel titolo e, per un membro, anche il gruppo
 * (o il nome coreano / il nome vero), così "Jay" degli ENHYPEN non diventa un altro Jay.
 */
export function titleFits(title, who) {
  if (!isPhotoTitle(title)) return false;
  const names = who.names.filter(Boolean);
  if (!names.some((n) => nameInTitle(n, title))) return false;
  if (who.kind === 'group') return true;
  if (who.extra.length) return who.extra.some((n) => nameInTitle(n, title));
  // solista senza gruppo: basta il nome se è lungo e non comune
  return names.some((n) => nameInTitle(n, title) && (hasHangul(n) || n.replace(/\s/g, '').length >= 5));
}

// la foto è proprio di questo artista? Una voce di Wikipedia che rimanda al gruppo dà la foto del gruppo
// intero: se il nome del file porta il nome del gruppo (o del gruppo principale di un sotto-gruppo)
// e non quello dell'artista, non è la sua foto
export function ownPhoto(title, who) {
  const others = (who.others || []).filter(Boolean);
  if (!others.some((n) => nameInTitle(n, title))) return true;
  return who.names.filter(Boolean).some((n) => !others.some((o) => normalize(o) === normalize(n)) && nameInTitle(n, title));
}

// ---------- ricerca

async function main() {
  const catalog = JSON.parse(await readFile(CATALOG, 'utf8'));
  const photos = (await readJson(PHOTOS, {})).photos || {};
  const extra = await readJson(EXTRA, {});
  const now = Date.now();

  const groupsOf = new Map();
  for (const [gid, a] of Object.entries(catalog.artists)) for (const r of a.m || []) groupsOf.set(r[0], [...(groupsOf.get(r[0]) || []), a]);
  const who = (id) => {
    const a = catalog.artists[id];
    const parent = a?.p ? catalog.artists[a.p] : null;
    if (a) return { id, kind: 'group', names: [a.n, ...(a.al || []), a.ko], extra: [], others: parent ? [parent.n, ...(parent.al || []), parent.ko] : [] };
    const p = catalog.people[id];
    const groups = groupsOf.get(id) || [];
    return { id, kind: 'person', names: [p.n, ...(p.al || []), p.ko, p.full], extra: [...groups.flatMap((g) => [g.n, ...(g.al || []), g.ko]), p.ko, p.full].filter(Boolean), others: groups.flatMap((g) => [g.n, ...(g.al || []), g.ko]) };
  };

  const todo = [...Object.keys(catalog.artists), ...Object.keys(catalog.people)]
    .filter((id) => !photos[id]) // senza foto, o con una foto di Wikidata non libera
    .filter((id) => !extra[id] || (!extra[id].file && now - Date.parse(extra[id].checked) > RETRY))
    .slice(0, LIMIT);
  console.log(`Senza foto: ${todo.length} da cercare`);

  const cands = new Map(todo.map((id) => [id, []])); // id → [{ file, how }]
  const add = (id, file, how) => {
    const f = file.replace(/^File:/, '');
    if (!ownPhoto(f, who(id))) return;
    if (!cands.get(id).some((c) => c.file === f)) cands.get(id).push({ file: f, how });
  };

  // 1-2. Wikidata: voci di Wikipedia e categoria di Commons
  const qids = todo.filter((id) => /^Q\d+$/.test(id));
  const links = {}; // id → { enwiki: title, ... , cat }
  for (const part of chunks(qids, 12)) { // pochi alla volta: le schede complete sono grandi
    const j = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks|claims&ids=${part.join('|')}`);
    for (const [id, e] of Object.entries(j.entities || {})) {
      const s = e.sitelinks || {};
      links[id] = { cat: e.claims?.P373?.[0]?.mainsnak?.datavalue?.value || null };
      for (const w of ['enwiki', 'kowiki', 'jawiki', 'zhwiki']) if (s[w]) links[id][w] = s[w].title;
    }
  }
  console.log(`  Wikidata letto (${qids.length})`);
  for (const w of ['enwiki', 'kowiki', 'jawiki', 'zhwiki']) {
    const host = `${w.slice(0, 2)}.wikipedia.org`;
    const list = qids.filter((id) => links[id]?.[w]);
    for (const part of chunks(list, 50)) {
      const titles = part.map((id) => links[id][w]);
      const j = await getJson(`https://${host}/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageprops&ppprop=page_image_free&titles=${encodeURIComponent(titles.join('|'))}`);
      const back = new Map();
      for (const n of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) back.set(n.to, back.get(n.from) || n.from);
      for (const pg of j.query?.pages || []) {
        const file = pg.pageprops?.page_image_free;
        if (!file || !isPhotoTitle(file)) continue;
        let t = pg.title;
        while (back.has(t)) t = back.get(t);
        const id = part.find((x) => links[x][w] === t || links[x][w] === pg.title);
        if (id) add(id, file, `Wikipedia (${w.slice(0, 2)})`);
      }
    }
    console.log(`  ${w}: ${list.length} voci`);
  }
  for (const id of qids.filter((x) => links[x]?.cat)) {
    if (cands.get(id).length) continue;
    const j = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&list=categorymembers&cmtype=file&cmlimit=50&cmtitle=${encodeURIComponent(`Category:${links[id].cat}`)}`);
    const files = (j.query?.categorymembers || []).map((m) => m.title).filter(isPhotoTitle);
    // nella sua categoria, ma solo file col suo nome (nella categoria di un gruppo ci sono anche
    // le foto dei singoli membri, in quella di una persona anche foto di gruppo)
    const w = who(id);
    for (const f of files.filter((f) => w.names.some((n) => nameInTitle(n, f)))) add(id, f, 'Commons (categoria)');
  }
  console.log('  categorie di Commons lette');

  // licenza: per ogni artista si tiene il primo file con licenza libera, e si salva subito
  // (così, se il robot si ferma a metà, quello che ha trovato non va perso)
  const checked = new Date().toISOString();
  let found = 0;
  const how = {};
  async function settle(ids, { keepEmpty }) {
    const files = [...new Set(ids.flatMap((id) => cands.get(id).map((c) => c.file)))];
    const lic = new Map();
    for (const part of chunks(files, 50)) {
      const j = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=extmetadata|size&iiextmetadatafilter=LicenseShortName&titles=${encodeURIComponent(part.map((f) => `File:${f}`).join('|'))}`);
      const back = new Map((j.query?.normalized || []).map((x) => [x.to, x.from]));
      for (const pg of j.query?.pages || []) {
        const info = pg.imageinfo?.[0];
        const ok = info && isFreeLicense(info.extmetadata?.LicenseShortName?.value) && info.width >= 200 && info.height >= 200;
        lic.set((back.get(pg.title) || pg.title).replace(/^File:/, ''), ok);
      }
    }
    const left = [];
    for (const id of ids) {
      const c = cands.get(id).find((x) => lic.get(x.file));
      if (c) {
        extra[id] = { file: c.file, how: c.how, checked };
        found++;
        how[c.how] = (how[c.how] || 0) + 1;
      } else if (keepEmpty) extra[id] = { file: null, checked };
      else left.push(id);
    }
    await writeFile(EXTRA, JSON.stringify(extra));
    return left;
  }
  // chi ha già un candidato da Wikipedia o dalla categoria; gli altri passano alla ricerca
  const fromWiki = todo.filter((id) => cands.get(id).length);
  const noFree = await settle(fromWiki, { keepEmpty: false });
  for (const id of noFree) cands.set(id, []);
  console.log(`  salvate ${found} foto da Wikipedia e categorie`);

  // 3. ricerca su Commons, con controllo severo del nome. STOP_AT=02:52 → si ferma a quell'ora (dopo aver salvato)
  const stopAt = process.env.STOP_AT ? (() => { const [h, m] = process.env.STOP_AT.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); })() : Infinity;
  // spenta di base: con nomi comuni ("Unicorn", "BAIKAL") trova foto di tutt'altro. COMMONS_SEARCH=1 per provarla
  const toSearch = process.env.COMMONS_SEARCH === '1' ? todo.filter((id) => !extra[id] || extra[id].checked !== checked) : [];
  let n = 0;
  let batch = [];
  let stopped = false;
  for (const id of toSearch) {
    if (Date.now() > stopAt) {
      stopped = true;
      break;
    }
    const w = who(id);
    const name = w.names.find((x) => x && !hasHangul(x)) || w.names[0];
    const q = w.kind === 'group' ? `"${name}"` : `"${name}" ${w.extra.find((x) => x && !hasHangul(x)) || ''}`.trim();
    const j = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&list=search&srnamespace=6&srlimit=20&srsearch=${encodeURIComponent(q)}`);
    for (const r of j.query?.search || []) if (titleFits(r.title, w)) add(id, r.title, 'Commons (ricerca)');
    batch.push(id);
    if (batch.length === 25) {
      await settle(batch, { keepEmpty: true });
      batch = [];
    }
    if (++n % 100 === 0) console.log(`  ricerca: ${n}/${toSearch.length}, foto trovate finora ${found}`);
  }
  if (batch.length) await settle(batch, { keepEmpty: true });
  console.log(`Fatto: ${found} foto trovate${stopped ? ` (fermato all'ora stabilita: ${toSearch.length - n} ricerche rimandate al prossimo giro)` : ''}.`, how);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(`ERRORE: ${err.message}`);
    process.exit(1);
  });
}
