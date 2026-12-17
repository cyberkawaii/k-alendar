// Trasforma le risposte di Wikidata nel catalogo dell'app (app/data/catalog.json).
// Qui non c'è nessun accesso a internet: solo regole, così si possono provare con dati inventati.
//
// Regole importanti:
// - ogni artista e ogni persona si riconosce dal suo codice Wikidata (Q...), mai dal nome
//   (Hyunjin degli Stray Kids e Hyunjin delle LOONA sono due persone diverse);
// - una data si tiene solo con la precisione che ha: "2000-03-20", "2000-03" o "2000";
// - se Wikidata dà due date diverse e nessuna è indicata come preferita, non si sceglie a caso:
//   la data resta vuota e finisce tra gli avvisi;
// - ogni correzione a mano (catalog/overrides.json) deve avere la sua fonte.

export function toDate(time, precision) {
  if (!time) return null;
  const m = /^\+?(\d{4})-(\d{2})-(\d{2})/.exec(time);
  if (!m) return null; // date prima di Cristo o strane: ignorate
  const p = Number(precision);
  if (p >= 11) return `${m[1]}-${m[2]}-${m[3]}`;
  if (p === 10) return `${m[1]}-${m[2]}`;
  if (p === 9) return m[1];
  return null; // decennio, secolo...: troppo vago
}

// Due date sono compatibili se una è la versione più precisa dell'altra ("2000" e "2000-03-20").
export const compatible = (a, b) => a.startsWith(b) || b.startsWith(a);

// values: [{ date, rank }] -> { date } oppure { conflict: [...] }
export function resolveDates(values) {
  let list = values.filter((v) => v.date && v.rank !== 'deprecated');
  if (!list.length) return { date: null };
  const preferred = list.filter((v) => v.rank === 'preferred');
  if (preferred.length) list = preferred;
  const dates = [...new Set(list.map((v) => v.date))].sort((a, b) => b.length - a.length);
  const best = dates[0];
  if (dates.every((d) => compatible(best, d))) return { date: best };
  return { date: null, conflict: dates };
}

export function cleanName(label) {
  if (!label) return label;
  // "아이엔 (가수)" -> "아이엔": le parentesi servono solo a Wikipedia per distinguere le voci
  return label.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

export const isLatin = (text) => /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u.test(text);

// "http://commons.wikimedia.org/wiki/Special:FilePath/Foo%20bar.jpg" -> "Foo bar.jpg"
export function commonsFile(url) {
  if (!url) return null;
  const m = /Special:FilePath\/(.+)$/.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

function memberRow(id, start, end) {
  const row = [id, start || '', end || ''];
  while (row.length > 1 && row[row.length - 1] === '') row.pop();
  return row;
}

const rankOf = (uri = '') =>
  uri.endsWith('PreferredRank') ? 'preferred' : uri.endsWith('DeprecatedRank') ? 'deprecated' : 'normal';

/**
 * @param {object} input
 * @param {{a:string, kind:'group'|'person'}[]} input.seeds   gruppi e solisti di partenza
 * @param {{a:string, l:string, lLang:string, t:'label'|'alt'}[]} input.labels
 * @param {{a:string, prop:string, t:string, p:string, rank:string}[]} input.times
 * @param {{a:string, prop:string, v:string, hex?:string}[]} input.items
 * @param {{g:string, m:string, via:string, s?:string, sP?:string, e?:string, eP?:string, rank:string, human:string}[]} input.members
 * @param {object} input.overrides  contenuto di catalog/overrides.json
 * @param {string} input.generated  data e ora dell'aggiornamento
 */
export function buildCatalog({ seeds, labels, times, items, members, overrides = {}, generated }) {
  const warnings = [];
  const groups = new Set(seeds.filter((s) => s.kind === 'group').map((s) => s.a));
  const solos = new Set(seeds.filter((s) => s.kind === 'person' && !groups.has(s.a)).map((s) => s.a));

  // --- membri: le due direzioni di Wikidata ("è membro di" e "ha come parte") unite in una
  const excluded = new Set((overrides.excludeMembers || []).map((x) => `${x.group}|${x.person}`));
  const links = new Map();
  for (const r of members) {
    if (!groups.has(r.g) || r.g === r.m) continue;
    if (rankOf(r.rank) === 'deprecated') continue;
    const key = `${r.g}|${r.m}`;
    if (excluded.has(key)) continue;
    const l = links.get(key) || { g: r.g, m: r.m, human: r.human === 'true' || r.human === '1', starts: [], ends: [] };
    const s = toDate(r.s, r.sP);
    const e = toDate(r.e, r.eP);
    if (s) l.starts.push({ date: s });
    if (e) l.ends.push({ date: e });
    links.set(key, l);
  }

  const people = new Set(solos);
  const subunitOf = new Map(); // sotto-unità -> gruppo principale
  const memberships = new Map(); // gruppo -> [[persona, inizio, fine]]
  for (const l of links.values()) {
    if (groups.has(l.m)) {
      // un gruppo dentro un altro gruppo = sotto-unità (es. una unit di un gruppo grande)
      if (!subunitOf.has(l.m)) subunitOf.set(l.m, l.g);
      continue;
    }
    if (!l.human) continue;
    people.add(l.m);
    const s = resolveDates(l.starts);
    const e = resolveDates(l.ends);
    if (s.conflict || e.conflict) warnings.push(`Date di appartenenza in conflitto: ${l.m} in ${l.g}`);
    // [persona, inizio, fine]; fine "?" = ex membro con data di uscita incerta
    const row = memberRow(l.m, s.date, e.date || (l.ends.length ? '?' : ''));
    if (!memberships.has(l.g)) memberships.set(l.g, []);
    memberships.get(l.g).push(row);
  }

  // --- nomi
  // Ordine: inglese, poi "mul" (nome uguale in tutte le lingue), poi il nome in alfabeto latino
  // più usato nelle altre lingue (per Kai di EXO manca l'inglese, ma c'è "Kai" in italiano, francese...),
  // e solo alla fine il coreano.
  const names = new Map();
  for (const r of labels) {
    const n = names.get(r.a) || { en: null, mul: null, ko: null, latin: new Map(), other: null, alt: new Set() };
    const lang = (r.lLang || '').toLowerCase();
    if (r.t === 'label') {
      if (lang === 'en') n.en = r.l;
      else if (lang === 'mul') n.mul = r.l;
      else if (lang === 'ko') n.ko = cleanName(r.l);
      else if (isLatin(r.l)) {
        const clean = cleanName(r.l);
        n.latin.set(clean, (n.latin.get(clean) || 0) + 1);
      } else if (!n.other) n.other = cleanName(r.l);
    } else if (['en', 'mul', 'ko'].includes(lang)) n.alt.add(r.l);
    names.set(r.a, n);
  }

  // --- date
  const dateValues = new Map(); // id|prop -> [{date, rank}]
  for (const r of times) {
    const key = `${r.a}|${r.prop}`;
    if (!dateValues.has(key)) dateValues.set(key, []);
    dateValues.get(key).push({ date: toDate(r.t, r.p), rank: rankOf(r.rank) });
  }
  const dateOf = (id, prop, what) => {
    const res = resolveDates(dateValues.get(`${id}|${prop}`) || []);
    if (res.conflict) warnings.push(`${what} in conflitto per ${id}: ${res.conflict.join(' / ')}`);
    return res.date;
  };

  // --- altri valori (colore, fandom, MusicBrainz, "fa parte di")
  const props = new Map();
  for (const r of items) {
    const key = `${r.a}|${r.prop}`;
    if (!props.has(key)) props.set(key, []);
    props.get(key).push(r);
  }
  const first = (id, prop, field = 'v') => (props.get(`${id}|${prop}`) || []).map((r) => r[field]).find(Boolean) || null;

  const nameOf = (id) => {
    const n = names.get(id);
    if (!n) return null;
    const latin = [...n.latin.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    return n.en || n.mul || latin || n.ko || n.other || null;
  };

  const out = { schema: 1, generated, source: { name: 'Wikidata', url: 'https://www.wikidata.org', license: 'CC0' }, artists: {}, people: {} };

  for (const id of groups) {
    const n = nameOf(id);
    if (!n) continue;
    const a = { n };
    const nm = names.get(id);
    if (nm.ko && nm.ko !== n) a.ko = nm.ko;
    const alt = [...nm.alt].filter((x) => x !== n && x !== a.ko);
    if (alt.length) a.al = alt.slice(0, 12);
    // debutto: "inizio attività" o "data di fondazione", la più precisa (le due spesso coincidono)
    const d1 = dateOf(id, 'P2031', 'Debutto');
    const d2 = dateOf(id, 'P571', 'Fondazione');
    const d = [d1, d2].filter(Boolean).sort((x, y) => y.length - x.length)[0];
    if (d) a.d = d;
    const end = dateOf(id, 'P576', 'Scioglimento');
    if (end) a.end = end;
    const hex = first(id, 'P462', 'hex');
    if (hex && /^[0-9a-f]{6}$/i.test(hex)) a.c = `#${hex.toLowerCase()}`;
    const mb = first(id, 'P434');
    if (mb) a.mb = mb;
    const img = commonsFile(first(id, 'P18'));
    if (img) a.img = img;
    const w = Number(first(id, 'sitelinks'));
    if (w) a.w = w;
    const parent = subunitOf.get(id) || (props.get(`${id}|P361`) || []).map((r) => r.v).find((v) => groups.has(v) && v !== id);
    if (parent) a.p = parent;
    const m = memberships.get(id);
    if (m) a.m = m;
    out.artists[id] = a;
  }

  for (const id of people) {
    const n = nameOf(id);
    if (!n) continue;
    const p = { n };
    const nm = names.get(id);
    if (nm.ko && nm.ko !== n) p.ko = nm.ko;
    const alt = [...nm.alt].filter((x) => x !== n && x !== p.ko);
    if (alt.length) p.al = alt.slice(0, 8);
    const b = dateOf(id, 'P569', 'Data di nascita');
    if (b) p.b = b;
    const full = first(id, 'P1477');
    if (full && full !== n) p.full = full;
    const mb = first(id, 'P434');
    if (mb) p.mb = mb;
    const img = commonsFile(first(id, 'P18'));
    if (img) p.img = img;
    const w = Number(first(id, 'sitelinks'));
    if (w) p.w = w;
    if (solos.has(id)) p.solo = 1;
    out.people[id] = p;
  }

  // membri che non hanno un nome su Wikidata: tolti dai gruppi
  for (const a of Object.values(out.artists)) {
    if (a.m) {
      a.m = a.m.filter((row) => out.people[row[0]]);
      if (!a.m.length) delete a.m;
    }
  }
  // sotto-unità il cui gruppo principale non c'è
  for (const a of Object.values(out.artists)) if (a.p && !out.artists[a.p]) delete a.p;

  applyOverrides(out, overrides, warnings);
  return { catalog: out, warnings };
}

const ARTIST_FIELDS = ['n', 'ko', 'd', 'end', 'fan', 'c', 'p'];
const PERSON_FIELDS = ['n', 'ko', 'b', 'full'];

export function applyOverrides(out, overrides, warnings = []) {
  const apply = (table, fixes = {}, allowed, what) => {
    for (const [id, fix] of Object.entries(fixes)) {
      if (id.startsWith('_')) continue; // commenti
      if (!fix.source || !/^https?:\/\//.test(fix.source)) {
        throw new Error(`Correzione senza fonte per ${what} ${id}: ogni correzione deve avere "source" con un link`);
      }
      const target = table[id];
      if (!target) {
        warnings.push(`Correzione per ${what} ${id}, che non è nel catalogo`);
        continue;
      }
      for (const [field, value] of Object.entries(fix)) {
        if (field === 'source' || field === 'note') continue;
        if (!allowed.includes(field)) throw new Error(`Campo sconosciuto "${field}" nella correzione di ${id}`);
        if (value === null) delete target[field];
        else target[field] = value;
        target.src = target.src || {};
        target.src[field] = fix.source;
      }
    }
  };
  apply(out.artists, overrides.artists, ARTIST_FIELDS, 'l’artista');
  apply(out.people, overrides.people, PERSON_FIELDS, 'la persona');
  for (const m of overrides.addMembers || []) {
    if (!m.source) throw new Error(`Membro aggiunto senza fonte: ${m.person} in ${m.group}`);
    const g = out.artists[m.group];
    if (!g || !out.people[m.person]) {
      warnings.push(`Membro aggiunto non trovato: ${m.person} in ${m.group}`);
      continue;
    }
    g.m = (g.m || []).filter((row) => row[0] !== m.person);
    g.m.push(memberRow(m.person, m.start, m.end));
    g.src = g.src || {};
    g.src[`m:${m.person}`] = m.source;
  }
}

// Protezione: se Wikidata risponde a metà, il nuovo catalogo sarebbe molto più piccolo.
// In quel caso non si sostituisce quello vecchio.
export function looksIncomplete(previous, next) {
  if (!previous) return false;
  // si confrontano solo gli artisti di Wikidata (esclusi quelli aggiunti dopo solo da kprofiles)
  const before = Object.values(previous.artists || {}).filter((a) => !a.kpOnly).length;
  const after = Object.values(next.artists || {}).filter((a) => !a.kpOnly).length;
  return before > 50 && after < before * 0.8;
}
