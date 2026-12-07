// Lettura delle liste mensili di comeback di kprofiles.com (permesso ricevuto, con credito e link
// alla lista originale). Funzioni pure: niente rete qui, così si possono provare con dati inventati.
//
// Regola fissa: se non c'è una fonte, l'evento non c'è. Mai inventare una data:
// giorno preciso → data; solo il mese → solo il mese; trimestre o anno → si scarta.

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export function monthPageUrl(year, month) {
  return `https://kprofiles.com/${MONTHS[month - 1]}-${year}-kpop-comebacks-debuts-releases/`;
}

const pad = (n) => String(n).padStart(2, '0');

// HTML della pagina → righe di testo pulite (solo il corpo dell'articolo)
export function pageLines(html) {
  let s = html;
  let start = s.indexOf('<div class="entry-content');
  if (start < 0) start = s.indexOf('entry-content');
  if (start >= 0) s = s.slice(start);
  const end = s.search(/Made by:|<\/article/);
  if (end >= 0) s = s.slice(0, end);
  s = s
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, '$1')
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  s = decodeEntities(s);
  return s
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

export function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

// "Ti" tolto: bandiere ed emoji decorative prima del nome
function cleanArtistText(s) {
  return s
    .replace(/^.*➳/, '')
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/^[^\p{L}\p{N}(]+/u, '')
    .trim();
}

// "ARTISTA [GRUPPO]" → { name, group, former }
export function splitArtist(text) {
  const m = text.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (!m) return { name: text.trim() };
  let group = m[2].trim();
  let former = false;
  let alias = null;
  const f = group.match(/^formerly\s+(.+)$/i);
  if (f) {
    alias = f[1].trim(); // "i-dle [formerly (G)I-DLE]": vecchio nome dello stesso artista
    group = null;
  } else if (/^former\s+/i.test(group)) {
    former = true;
    group = group.replace(/^former\s+/i, '');
  }
  return { name: m[1].trim(), group, former, alias };
}

function dayHeader(line, year, month) {
  const m = line.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)\b/);
  if (!m || line.includes('║')) return null;
  const mon = MONTHS.indexOf(m[1].toLowerCase()) + 1;
  // la pagina di dicembre inizia con gli ultimi giorni di novembre; quella di gennaio può avere dicembre
  let y = year;
  if (month === 1 && mon === 12) y -= 1;
  if (month === 12 && mon === 1) y += 1;
  return `${y}-${pad(mon)}-${pad(Number(m[2]))}`;
}

// periodo scritto a parole nella parte "in arrivo": solo giorno o mese, mai trimestre/anno
export function parsePeriod(text) {
  const t = text.trim();
  let m = t.match(/^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i);
  if (m) return `${m[3]}-${pad(MONTHS.indexOf(m[1].toLowerCase()) + 1)}-${pad(Number(m[2]))}`;
  m = t.match(/^(?:(?:early|mid|late)\s+)?(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})$/i);
  if (m) return `${m[2]}-${pad(MONTHS.indexOf(m[1].toLowerCase()) + 1)}`;
  return null;
}

// tutte le voci di una pagina mensile
export function parseMonthPage(html, year, month, url) {
  const lines = pageLines(html);
  const items = [];
  let section = 'intro';
  let day = null;
  for (const line of lines) {
    if (/Releases\s*}/i.test(line) && /~\{/.test(line)) {
      section = 'upcoming';
      continue;
    }
    if (/COMING SOON|NOT ANNOUNCED|RUMOU?RED/i.test(line) && /~\{/.test(line)) {
      section = 'soon';
      continue;
    }
    const d = dayHeader(line, year, month);
    if (d && section !== 'upcoming' && section !== 'soon') {
      section = 'days';
      day = d;
      continue;
    }
    if (section === 'days' && day) {
      // ARTISTA ║〘Titolo〙║ [Tipo]
      const m = line.match(/^(.*?)║\s*〘(.*?)〙\s*║\s*\[([^\]]+)\]/);
      if (!m) continue;
      items.push({ ...splitArtist(cleanArtistText(m[1])), title: cleanTitle(m[2]), kind: m[3].trim(), date: day, section: 'days', url });
    } else if (section === 'upcoming') {
      // ARTISTA ║〘-〙║ (MM.DD.YYYY)║ Tipo   — "12.-.2026" = solo il mese
      const m = line.match(/^(.*?)║\s*〘(.*?)〙\s*║\s*\((\d{1,2})\.(\d{1,2}|-)\.(\d{4})\)\s*║\s*(.+)$/);
      if (!m) continue;
      const date = m[4] === '-' ? `${m[5]}-${pad(m[3])}` : `${m[5]}-${pad(m[3])}-${pad(m[4])}`;
      items.push({ ...splitArtist(cleanArtistText(m[1])), title: cleanTitle(m[2]), kind: m[6].trim(), date, section: 'upcoming', url });
    } else if (section === 'soon') {
      // ARTISTA “Titolo” *Tipo (periodo)
      const m = line.match(/^(.*?)\s*\*([^()]+?)\s*\(([^()]+)\)\s*$/);
      if (!m) continue;
      const date = parsePeriod(m[3]);
      if (!date) continue; // trimestre, anno o niente: data troppo vaga, non si mostra
      let who = m[1];
      let title = null;
      const q = who.match(/^(.*?)\s*[“"](.+?)[”"]\s*$/);
      if (q) {
        who = q[1];
        title = cleanTitle(q[2]);
      }
      items.push({ ...splitArtist(cleanArtistText(who)), title, kind: m[2].trim(), date, section: 'soon', url });
    }
  }
  return items;
}

function cleanTitle(t) {
  const s = (t || '').trim();
  return !s || /^[-–—‐?]+$/.test(s) || /^tba$/i.test(s) ? null : s;
}

export function eventType(kind) {
  return /debut/i.test(kind || '') ? 'debut' : 'release';
}

// ---------------------------------------------------------------- collegamento al catalogo

import { normalize } from '../../app/js/core.js';

// indice nome → id, per gruppi e persone
export function nameIndex(catalog) {
  const artists = new Map();
  const people = new Map();
  const add = (map, key, id) => {
    const k = normalize(key || '');
    if (!k) return;
    if (!map.has(k)) map.set(k, new Set());
    map.get(k).add(id);
  };
  for (const [id, a] of Object.entries(catalog.artists)) {
    add(artists, a.n, id);
    add(artists, a.ko, id);
    for (const al of a.al || []) add(artists, al, id);
  }
  for (const [id, p] of Object.entries(catalog.people)) {
    add(people, p.n, id);
    add(people, p.ko, id);
    for (const al of p.al || []) add(people, al, id);
  }
  // membri di ogni gruppo (anche ex membri)
  const members = new Map();
  for (const [gid, a] of Object.entries(catalog.artists)) members.set(gid, (a.m || []).map((m) => m[0]));
  return { artists, people, members, catalog };
}

const pick = (set) => (set && set.size === 1 ? [...set][0] : null);

// un nome di kprofiles → id del catalogo, oppure null (finisce nella lista "da collegare").
// Prudente: con omonimi si collega solo se il gruppo tra parentesi lo rende certo.
export function matchArtist(item, idx, links = {}) {
  const raw = item.group ? `${item.name} [${item.group}]` : item.name;
  // collaborazioni con parentesi: "A [G1] X B [G2]" → ogni parte; si collegano quelle note
  if (/\]\s+(?:X|×|&)\s+|\s+(?:X|×)\s+.*\[/.test(raw) && links[raw] === undefined) {
    const parts = raw.split(/\s+(?:X|×|&)\s+/).map((p) => splitArtist(p));
    const ids = parts.map((p) => matchArtist(p, idx, links)).filter(Boolean).flat();
    return ids.length ? [...new Set(ids)] : null;
  }
  if (links[raw] !== undefined) return links[raw] ? [links[raw]].flat() : null;
  if (links[item.name] !== undefined && !item.group) return links[item.name] ? [links[item.name]].flat() : null;
  const key = normalize(item.name);

  if (item.group) {
    const groups = idx.artists.get(normalize(item.group));
    const gid = pick(groups);
    if (!gid) return null;
    // sotto-unità con nome proprio (es. "NCT U [NCT]")
    const units = [...(idx.artists.get(key) || [])].filter((id) => id === gid || idx.catalog.artists[id]?.p === gid);
    if (units.length === 1) return units;
    // un membro del gruppo: nome uguale, poi nome proprio senza cognome ("Yoon Jeong-han" → "Jeonghan")
    const mem = idx.members.get(gid) || [];
    const namesOf = (pid) => {
      const p = idx.catalog.people[pid] || {};
      return [p.n, p.ko, p.full, ...(p.al || [])].filter(Boolean);
    };
    const tries = [
      (n) => normalize(n) === key,
      (n) => n.includes(' ') && normalize(n.split(/\s+/).slice(1).join(' ')) === key,
      (n) => key.length >= 4 && normalize(n).endsWith(key),
    ];
    for (const ok of tries) {
      const found = mem.filter((pid) => namesOf(pid).some(ok));
      if (found.length === 1) return found;
      if (found.length > 1) return null;
    }
    return null;
  }

  const a = idx.artists.get(key);
  if (a && a.size === 1) return [pick(a)];
  if (a && a.size > 1) return null; // omonimi: serve il collegamento a mano
  if (item.alias) {
    const al = pick(idx.artists.get(normalize(item.alias)));
    if (al) return [al];
  }
  const p = [...(idx.people.get(key) || [])].filter((pid) => idx.catalog.people[pid]?.solo);
  if (p.length === 1) return p;
  // collaborazioni: "A X B", "A & B", "A, B"
  const parts = item.name.split(/\s+(?:X|x|×|&)\s+|,\s+/).filter(Boolean);
  if (parts.length > 1) {
    const ids = parts.map((part) => matchArtist({ name: part }, idx, links));
    if (ids.every(Boolean)) return ids.flat();
  }
  return null;
}

// ---------------------------------------------------------------- dalle voci agli eventi

const RANK = { days: 3, upcoming: 2, soon: 1 };

function slug(s) {
  return normalize(s || '').slice(0, 40) || 'x';
}

// voci di più pagine → eventi unici. Stessa uscita in più posti: vince la voce più sicura
// (lista per giorno > annunciati > in arrivo); una data diversa e precisa diventa un conflitto.
export function buildEvents(items, idx, { links = {}, today, monthName = (u) => u } = {}) {
  const unmatched = new Map();
  const byKey = new Map();
  for (const it of items) {
    const ids = matchArtist(it, idx, links);
    const label = it.group ? `${it.name} [${it.group}]` : it.name;
    if (!ids) {
      const u = unmatched.get(label) || { name: label, count: 0, example: it.url };
      u.count++;
      unmatched.set(label, u);
      continue;
    }
    const artistKey = [...ids].sort().join('+');
    const what = it.title ? slug(it.title) : `${slug(it.kind)}:${it.date.slice(0, 7)}`;
    const key = `${artistKey}:${what}`;
    const status = it.section === 'soon' ? 'rumor' : it.section === 'days' && it.date.length === 10 && it.date <= today ? 'confirmed' : 'announced';
    const ev = {
      id: `kp:${key}`.replace(/[^A-Za-z0-9:+_-]/g, ''),
      type: eventType(it.kind),
      artists: ids,
      name: label,
      title: it.title,
      kind: it.kind,
      date: it.date,
      tz: 'Asia/Seoul',
      status,
      rank: RANK[it.section],
      src: [{ name: `kprofiles · ${monthName(it.url)}`, url: it.url }],
    };
    const old = byKey.get(key);
    if (!old) {
      byKey.set(key, ev);
      continue;
    }
    const [win, lose] = ev.rank > old.rank || (ev.rank === old.rank && ev.date.length > old.date.length) ? [ev, old] : [old, ev];
    // stesso giorno o una sola delle due con il giorno: niente conflitto
    if (win.date.length === 10 && lose.date.length === 10 && win.date !== lose.date) {
      win.conflict = [...(win.conflict || []), { date: lose.date, source: lose.src[0].name }];
    }
    for (const s of lose.src) if (!win.src.some((x) => x.url === s.url)) win.src.push(s);
    byKey.set(key, win);
  }
  const events = [...byKey.values()].map(({ rank, ...e }) => e);
  events.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return { events, unmatched: [...unmatched.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)) };
}

// unisce con i dati di ieri: gli eventi passati restano (storia e anniversari); quelli futuri
// spariti dalla fonte si tolgono (rinviati/annullati), a meno che la fonte non abbia risposto.
export function mergeWithPrevious(prev = [], fresh = [], { today, sourceOk }) {
  if (!sourceOk) return prev;
  const ids = new Set(fresh.map((e) => e.id));
  // le uscite passate restano un anno (archivio dell'app), poi si tolgono
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const kept = prev.filter((e) => !ids.has(e.id) && e.id.startsWith('kp:') && e.date.length === 10 && e.date < today && e.date >= yearAgo && e.status === 'confirmed');
  return [...kept, ...fresh].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
