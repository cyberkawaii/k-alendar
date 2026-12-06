// Costruisce il catalogo (gruppi, solisti, membri, compleanni, debutti) da Wikidata.
// Uso:  node scripts/build-catalog.mjs
// Scrive app/data/catalog.json e catalog/report.json (avvisi, senza dati personali di nessuno).

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sparql, chunks, values } from './lib/wikidata.mjs';
import { buildCatalog, looksIncomplete } from './lib/catalog-build.mjs';
import { parseBirthTemplate, better, fetchWikitexts, musicbrainzBirth } from './lib/birthdays.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${root}app/data/catalog.json`;
const REPORT = `${root}catalog/report.json`;
const OVERRIDES = `${root}catalog/overrides.json`;

const KPOP = 'wd:Q213665';

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return null;
  }
}

async function main() {
  const overrides = (await readJson(OVERRIDES)) || {};
  const extra = (overrides.extra || []).filter((x) => /^Q\d+$/.test(x.id || ''));

  console.log('1/5 Gruppi e solisti K-pop…');
  const seedRows = await sparql(`
    SELECT DISTINCT ?a ?kind WHERE {
      { ?a wdt:P136 ${KPOP} ; wdt:P31/wdt:P279* wd:Q215380 . BIND("group" AS ?kind) }
      UNION
      # girl group e boy band coreani che su Wikidata non hanno il genere "K-pop" (es. Mamamoo)
      { VALUES ?t { wd:Q641066 wd:Q216337 } ?a wdt:P31 ?t .
        { ?a wdt:P495 wd:Q884 } UNION { ?a wdt:P17 wd:Q884 } UNION { ?a wdt:P740/wdt:P17 wd:Q884 }
        BIND("group" AS ?kind) }
      UNION
      # band e solisti delle agenzie coreane del K-pop (es. Xdinary Heroes e DAY6 della JYP)
      { { SELECT DISTINCT ?label WHERE { ?k wdt:P136 ${KPOP} ; wdt:P264 ?label . ?label wdt:P17 wd:Q884 . } }
        ?a wdt:P264 ?label ; wdt:P31/wdt:P279* wd:Q215380 . BIND("group" AS ?kind) }
      UNION
      { { SELECT DISTINCT ?label WHERE { ?k wdt:P136 ${KPOP} ; wdt:P264 ?label . ?label wdt:P17 wd:Q884 . } }
        ?a wdt:P264 ?label ; wdt:P31 wd:Q5 ; wdt:P27 wd:Q884 . BIND("person" AS ?kind) }
      UNION
      { ?a wdt:P31 wd:Q5 ; wdt:P136 ${KPOP} . BIND("person" AS ?kind) }
    }`);
  const seeds = seedRows.map((r) => ({ a: r.a, kind: r.kind }));
  // artisti aggiunti a mano (anche non K-pop): in catalog/overrides.json, "extra"
  for (const x of extra) seeds.push({ a: x.id, kind: x.kind === 'person' ? 'person' : 'group' });
  const groupIds = [...new Set(seeds.filter((s) => s.kind === 'group').map((s) => s.a))];
  console.log(`   ${groupIds.length} gruppi, ${seeds.length - groupIds.length} persone`);

  console.log('2/5 Membri dei gruppi…');
  const members = [];
  for (const part of chunks(groupIds, 200)) {
    members.push(
      ...(await sparql(`
      SELECT ?g ?m ?rank ?s ?sP ?e ?eP ?human WHERE {
        VALUES ?g { ${values(part)} }
        { ?m p:P463 ?st . ?st ps:P463 ?g . } UNION { ?g p:P527 ?st . ?st ps:P527 ?m . }
        ?st wikibase:rank ?rank .
        OPTIONAL { ?st pqv:P580 [ wikibase:timeValue ?s ; wikibase:timePrecision ?sP ] }
        OPTIONAL { ?st pqv:P582 [ wikibase:timeValue ?e ; wikibase:timePrecision ?eP ] }
        BIND(EXISTS { ?m wdt:P31 wd:Q5 } AS ?human)
      }`)),
    );
  }

  const everyone = new Set(seeds.map((s) => s.a));
  for (const r of members) everyone.add(r.m);
  const ids = [...everyone];
  console.log(`3/5 Nomi di ${ids.length} artisti e persone…`);
  const labels = [];
  for (const part of chunks(ids, 300)) {
    labels.push(
      ...(await sparql(`
      SELECT ?a ?l ?t WHERE {
        VALUES ?a { ${values(part)} }
        { ?a rdfs:label ?l . BIND("label" AS ?t)
          FILTER(LANG(?l) IN ("en", "mul", "ko", "it", "fr", "es", "de", "pt", "nl", "id", "sv", "pl", "tr", "vi", "ja", "zh")) }
        UNION
        { ?a skos:altLabel ?l . BIND("alt" AS ?t) FILTER(LANG(?l) IN ("en", "mul", "ko")) }
      }`)),
    );
  }

  console.log('4/5 Date (nascite, debutti, scioglimenti)…');
  const times = [];
  for (const part of chunks(ids, 300)) {
    times.push(
      ...(await sparql(`
      SELECT ?a ?prop ?t ?p ?rank WHERE {
        VALUES ?a { ${values(part)} }
        VALUES (?prop ?pp ?psv) {
          ("P569" p:P569 psv:P569) ("P571" p:P571 psv:P571)
          ("P2031" p:P2031 psv:P2031) ("P576" p:P576 psv:P576)
        }
        ?a ?pp ?st . ?st ?psv [ wikibase:timeValue ?t ; wikibase:timePrecision ?p ] .
        ?st wikibase:rank ?rank .
      }`)),
    );
  }

  console.log('5/5 Colori, foto, codici MusicBrainz…');
  const items = [];
  for (const part of chunks(ids, 300)) {
    items.push(
      ...(await sparql(`
      SELECT ?a ?prop ?v ?vLabel ?hex WHERE {
        VALUES ?a { ${values(part)} }
        VALUES (?prop ?wdt) { ("P462" wdt:P462) ("P434" wdt:P434) ("P361" wdt:P361) ("P1477" wdt:P1477) ("P18" wdt:P18) }
        ?a ?wdt ?v .
        OPTIONAL { ?v wdt:P465 ?hex }
        OPTIONAL { ?v rdfs:label ?vLabel FILTER(LANG(?vLabel) = "en") }
      }`)),
    );
  }

  // popolarità: in quante Wikipedia c'è una voce (serve solo a mettere prima i più conosciuti)
  const fame = [];
  for (const part of chunks(ids, 400)) {
    fame.push(...(await sparql(`SELECT ?a ?n WHERE { VALUES ?a { ${values(part)} } ?a wikibase:sitelinks ?n . }`)));
  }
  for (const r of fame) items.push({ a: r.a, prop: 'sitelinks', v: r.n });

  const { catalog, warnings } = buildCatalog({
    seeds,
    labels,
    times,
    items,
    members,
    overrides,
    generated: new Date().toISOString(),
  });

  await fillBirthdays(catalog);

  const previous = await readJson(OUT);
  if (looksIncomplete(previous, catalog)) {
    throw new Error(
      `Il nuovo catalogo ha molti meno artisti di prima (${Object.keys(catalog.artists).length} contro ${Object.keys(previous.artists).length}): tengo quello vecchio.`,
    );
  }

  await writeFile(OUT, JSON.stringify(catalog));
  await writeFile(REPORT, JSON.stringify({ generated: catalog.generated, warnings }, null, 1));
  console.log(
    `Fatto: ${Object.keys(catalog.artists).length} gruppi, ${Object.keys(catalog.people).length} persone, ${warnings.length} avvisi.`,
  );
}

// Date di nascita che mancano su Wikidata: Wikipedia (inglese, poi coreana) e MusicBrainz.
async function fillBirthdays(catalog) {
  const missing = Object.keys(catalog.people).filter((id) => !catalog.people[id].b || catalog.people[id].b.length < 10);
  if (!missing.length) return;
  console.log(`+  Date di nascita mancanti: ${missing.length}, cerco su Wikipedia e MusicBrainz…`);
  const links = await sparql(`
    SELECT ?a ?site ?title WHERE {
      VALUES ?a { ${values(missing)} }
      VALUES ?site { <https://en.wikipedia.org/> <https://ko.wikipedia.org/> }
      ?page schema:about ?a ; schema:isPartOf ?site ; schema:name ?title .
    }`);
  let filled = 0;
  const use = (id, date, source) => {
    const p = catalog.people[id];
    const b = better(p.b, date);
    if (!b) return false;
    p.b = b;
    p.src = { ...(p.src || {}), b: source };
    filled++;
    return b.length === 10;
  };
  for (const site of ['en.wikipedia.org', 'ko.wikipedia.org']) {
    const titles = {};
    for (const l of links) {
      const p = catalog.people[l.a];
      if (l.site === `https://${site}/` && (!p.b || p.b.length < 10)) titles[l.a] = l.title;
    }
    const texts = await fetchWikitexts(site, titles);
    for (const [id, text] of Object.entries(texts)) {
      use(id, parseBirthTemplate(text), `https://${site}/wiki/${encodeURIComponent(titles[id].replace(/ /g, '_'))}`);
    }
  }
  for (const id of missing) {
    const p = catalog.people[id];
    if ((!p.b || p.b.length < 10) && p.mb) use(id, await musicbrainzBirth(p.mb), `https://musicbrainz.org/artist/${p.mb}`);
  }
  console.log(`   trovate ${filled} date in più`);
}

main().catch((err) => {
  console.error(`ERRORE: ${err.message}`);
  process.exit(1);
});
