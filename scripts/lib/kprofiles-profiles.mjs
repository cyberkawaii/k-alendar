// Dati dai profili di kprofiles.com: nome del fandom, colore ufficiale, data di debutto,
// compleanni, formazione (chi è entrato e chi è uscito). Sempre con il link al profilo (lo chiede
// la nota in fondo a ogni pagina: niente copia-incolla dei testi, ma le informazioni si possono
// usare mettendo il link). Funzioni pure: niente rete qui.

import { normalize, romanize, hasHangul } from '../../app/js/core.js';
import { pageLines, decodeEntities } from './kprofiles.mjs';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const pad = (n) => String(n).padStart(2, '0');
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13 };

// "October 3rd, 1997" → "1997-10-03"; senza anno → null (non si indovina)
export function parseLongDate(text) {
  const m = (text || '').match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/i);
  if (!m) return null;
  return `${m[3]}-${pad(MONTHS.indexOf(m[1].toLowerCase()) + 1)}-${pad(Number(m[2]))}`;
}

const hangul = (s) => (s || '').match(/[가-힣]+(?:\s[가-힣]+)*/g) || [];

// una frase che dice che qualcuno ha lasciato il gruppo
const LEFT_RE = /\b(left|leave|leaving|departure|departed|withdr[ae]w|withdrawal|graduat\w*)\b[^.]*\b(group|team|unit)\b|\b(group|team)\b[^.]*\b(departure|withdrawal)\b/i;

// legge una pagina profilo (di gruppo o di una persona)
export function parseProfile(html) {
  const lines = pageLines(html);
  const out = { title: null, ko: null, count: null, debut: null, fandom: null, color: null, members: [] };
  // kprofiles mette i gruppi sciolti nella categoria "Disbanded" (anche se ne elenca i membri senza dirlo)
  out.disbanded = /"articleSection":\[[^\]]*"Disbanded"/.test(html);
  // categorie della pagina ("Kpop Boy Groups", "Units"…): servono per riconoscere i gruppi K-pop
  const sec = html.match(/"articleSection":\[([^\]]*)\]/);
  const pt = html.match(/<title>([^<]*)<\/title>/i);
  out.pageTitle = pt ? decodeEntities(pt[1]).replace(/\s*\(Updated!?\)|\s*-\s*Kpop Profiles\s*$/gi, '').trim() : null;
  out.sections = sec ? [...sec[1].matchAll(/"([^"]*)"/g)].map((m) => decodeEntities(m[1])) : [];
  const titleAt = lines.findIndex((l) => /Profiles?\b.*:\s*$/i.test(l) && l.length < 120);
  const start = Math.max(0, titleAt);
  out.title = titleAt >= 0 ? lines[titleAt] : null;
  // nome scritto come sul sito: "Add CommentBLACKPINK Members Profile and Facts:" → "BLACKPINK"
  out.name =
    (out.title || '')
      .replace(/^Add Comment/i, '')
      .replace(/\s*\(.*$/, '')
      .replace(/\s*(?:Members?\s+)?Profiles?\b.*$/i, '')
      .trim() || null;
  const intro = lines.slice(start, start + 6).join(' ');
  out.ko = hangul((intro.match(/\(([^)]*)\)/) || [])[1])[0] || null; // nome coreano del gruppo, es. "(싸이커스)"
  // debutto: "They debuted on October 24, 2018". Non la canzone pre-debutto; se ci sono più debutti
  // (in Cina e poi in Corea, in Giappone e poi in Corea) vale il primo, il più vecchio
  for (const deb of intro.matchAll(/(?<!pre-)\b(?:debuted|made (?:their|its|her|his)(?: [A-Za-z-]+)? debut)\b([^.]*?)\bon\s+([A-Z][a-z]+\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})/g)) {
    if (/unit|solo|actor|actress|drama/i.test(deb[1])) continue;
    const d = parseLongDate(deb[2]);
    if (d && (!out.debut || d < out.debut)) out.debut = d;
  }
  // "is a 5-member group", "an eight-member": serve "a"/"an" davanti, altrimenti "ALPHA DRIVE ONE Member Profiles" sarebbe un gruppo da 1
  const cnt = intro.match(/\ban?\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen)[-\s]member\b/i);
  if (cnt) out.count = Number(cnt[1]) || NUMBERS[cnt[1].toLowerCase()] || null;

  let cur = null;
  let section = 'current'; // current | former | other (tirocinanti, concorrenti…: non sono membri)
  for (let i = start; i < lines.length; i++) {
    const l = lines[i];
    if (/^Note \d|^Made by|^Comebacks/i.test(l)) break;
    let m;
    if (/^Former Members?\s*:?\s*$/i.test(l)) {
      section = 'former';
      cur = null;
      continue;
    }
    if (/^(?:Former\s+)?(?:Trainees?|Pre-?debut\b.*|Contestants?|Producers?|Staff)\s*:?\s*$/i.test(l)) {
      section = 'other';
      cur = null;
      continue;
    }
    if (!out.fandom && (m = l.match(/Fandom Name:\s*(.+)$/i)) && !/Meaning/i.test(l)) out.fandom = clean(m[1]);
    else if (!out.color && (m = l.match(/Official Colou?rs?:\s*(.+)$/i)) && !/Meaning/i.test(l)) out.color = clean(m[1]);
    else if ((m = l.match(/^Stage(\s*\/\s*Birth)?\s+Name:\s*(.+?)(?=\s*(?:Birth Name|Position|Birthday):|$)/i))) {
      // "Stage Name: Mina (미나)" oppure "Stage / Birth Name: Kim Ji Woong (김지웅)"
      const name = cleanStage(m[2]);
      cur = section === 'other' ? null : { stage: name, ko: hangul(m[2]), birth: null, full: m[1] ? name : null, former: section === 'former', left: null };
      if (cur) out.members.push(cur);
    } else if (cur && (m = l.match(/^Birth Name:\s*(.+)$/i))) {
      cur.full = m[1].replace(/\(.*?\)/g, '').trim();
      cur.ko.push(...hangul(m[1]));
    } else if (cur && (m = l.match(/^Korean Name:\s*(.+)$/i))) cur.ko.push(...hangul(m[1]));
    else if (cur && cur.former && !cur.left && /^[–-]/.test(l) && LEFT_RE.test(l)) cur.left = parseLongDate(l);
    // il compleanno a volte è attaccato ad altre voci sulla stessa riga ("Position: …Birthday: …")
    if (cur && !cur.birth && (m = l.match(/Birth\s*(?:day|date):\s*(.+)$/i))) cur.birth = parseLongDate(m[1]);
  }
  return out;
}

// nome d'arte senza note: "So Geon (소건) [formerly Ken]" → "So Geon"; "DK / Dokyeom" → "DK"
export function cleanStage(s) {
  return String(s || '')
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .split(/\s+\/\s+|\s*,\s*formerly\b/i)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

function clean(s) {
  const v = decodeEntities(s).replace(/\s*\(.*$/, '').trim();
  return !v || /^(n\/a|none|tba|unknown|-)$/i.test(v) ? null : v;
}

// colore ufficiale → codice solo se è scritto (es. #FF00AA) o è un nome di colore semplice;
// nomi come "Pearl Neo Champagne" restano solo come testo (mai indovinare)
const SIMPLE = {
  black: '#111111', white: '#f5f5f5', red: '#e11d48', pink: '#ec4899', purple: '#8b5cf6', violet: '#8b5cf6',
  blue: '#3b82f6', green: '#22c55e', yellow: '#facc15', orange: '#f97316', mint: '#5eead4', gold: '#d4a017',
  silver: '#a8a9ad', navy: '#1e3a8a', lime: '#84cc16', teal: '#14b8a6', sky: '#38bdf8', lavender: '#b4a7f5',
};
export function colorCode(text) {
  if (!text) return null;
  const hex = text.match(/#[0-9a-f]{6}\b/i);
  if (hex) return hex[0].toLowerCase();
  const k = text.trim().toLowerCase();
  return SIMPLE[k] || null;
}

// titolo della ricerca → il profilo giusto?  "BLACKPINK Members Profile" / "Nicholas (&TEAM) Profile & Facts"
export function titleMatches(title, name, groupNames = [], isGroup = false) {
  const t = decodeEntities(title || '');
  const m = t.match(/^(.*?)\s*(?:\(([^)]*)\))?\s*(?:Members\s+)?Profiles?\b/i);
  if (!m) return false;
  if (normalize(m[1]) !== normalize(name)) return false;
  if (!m[2] || isGroup) return true; // per i gruppi la parentesi è un altro nome, es. "(SNSD)"
  return groupNames.some((g) => normalize(m[2]).includes(normalize(g)));
}

// "호영" e "Hoyoung", "민찬" e "Minchan": stesse lettere a parte le varianti comuni (eo/o, ou/o, oo/u)
// (e g/k, d/t, b/p, r/l, che si scrivono in tutti e due i modi: "강민" → "Gangmin" o "Kangmin")
const loose = (x) =>
  normalize(x)
    .replace(/eo|ou|oo/g, (m) => ({ eo: 'o', ou: 'o', oo: 'u' })[m])
    .replace(/[gdbr]/g, (m) => ({ g: 'k', d: 't', b: 'p', r: 'l' })[m])
    .replace(/[^a-z]/g, '');
function romanMatch(ko, stage) {
  const k = ko.replace(/\s/g, '');
  const want = loose(stage);
  if (want.length < 3) return false;
  const given = k.length === 3 ? loose(romanize(k.slice(1))) : null; // nome senza cognome
  return loose(romanize(k)) === want || given === want;
}

// membri della pagina → persone del catalogo (solo dentro quel gruppo, solo se certo)
export function matchMembers(page, catalog, gid) {
  const ids = (catalog.artists[gid]?.m || []).map((m) => m[0]);
  const result = [];
  const used = new Set();
  for (const pm of page.members) {
    const key = normalize(pm.stage);
    const tries = [
      (p) => [p.n, ...(p.al || [])].some((n) => n && normalize(n) === key),
      (p) => p.ko && pm.ko.includes(p.ko),
      (p) => [p.n, p.full].some((n) => n && n.includes(' ') && normalize(n.split(/\s+/).slice(1).join(' ')) === key),
      // nome vero: "Dawon" con Birth Name "Lee Sang Hyuk" ↔ scheda "Lee Sang-hyuk"
      (p) => pm.full && [p.n, p.full, ...(p.al || [])].some((n) => n && normalize(n) === normalize(pm.full)),
      // nome all'occidentale: "Jeromy Batac" ↔ "Jeromy"
      (p) => /^[A-Za-z]+\s+[A-Za-z]+$/.test(p.n || '') && normalize(p.n.split(/\s+/)[0]) === key,
      // nome solo in coreano: "호영" ↔ "Hoyoung" (romanizzazione a grandi linee)
      (p) => [p.n, p.ko].some((n) => n && hasHangul(n) && romanMatch(n, pm.stage)),
      (p) => pm.birth && pm.birth.length === 10 && p.b === pm.birth, // stesso giorno di nascita, nello stesso gruppo
    ];
    let found = null;
    for (const ok of tries) {
      const c = ids.filter((id) => !used.has(id) && catalog.people[id] && ok(catalog.people[id]));
      if (c.length === 1) {
        found = c[0];
        break;
      }
      // più schede ma tutte con lo stesso compleanno: è la stessa persona doppia su Wikidata,
      // si usa la più conosciuta (l'altra viene tolta come doppione)
      if (c.length > 1 && c.every((id) => prec(catalog.people[id].b) === 10 && catalog.people[id].b === catalog.people[c[0]].b)) {
        found = c.sort((x, y) => (catalog.people[y].w || 0) - (catalog.people[x].w || 0))[0];
        break;
      }
      if (c.length > 1) break;
    }
    if (found) {
      used.add(found);
      result.push({ id: found, page: pm });
    }
  }
  return result;
}

const prec = (d) => (d ? d.length : 0);
const compatible = (a, b) => !a || !b || a.startsWith(b) || b.startsWith(a);

// la pagina è davvero di questo gruppo? almeno metà dei membri riconosciuti (o 2), nessun
// compleanno in contrasto per la maggioranza
export function verifyGroup(page, catalog, gid, matched) {
  const a = catalog.artists[gid];
  const known = (a.m || []).length;
  // gruppo senza membri nel catalogo: stesso nome coreano oppure stesso anno di debutto
  if (!known) {
    const sameKo = a.ko && page.ko && a.ko.replace(/\s/g, '') === page.ko.replace(/\s/g, '');
    const sameYear = page.debut && a.d && page.debut.slice(0, 4) === a.d.slice(0, 4);
    return Boolean((sameKo || sameYear) && page.members.length);
  }
  if (!matched.length) return false;
  if (matched.length < Math.min(2, page.members.length) && matched.length < page.members.length / 2) return false;
  const clash = matched.filter(({ id, page: pm }) => {
    const b = catalog.people[id].b;
    return prec(b) === 10 && prec(pm.birth) === 10 && b !== pm.birth;
  }).length;
  return clash <= matched.length / 2;
}

// la pagina è coerente con sé stessa? ("is a 5-member group" e 5 membri attuali elencati)
export function pageConsistent(page) {
  const current = page.members.filter((m) => !m.former).length;
  // pagina letta male: più di 3 nomi coreani per una persona vuol dire voci di membri diversi attaccate
  if (page.members.some((m) => m.ko.length > 3)) return false;
  return current > 0 && (page.count === null || page.count === current);
}

const src = (url) => ({ name: 'kprofiles', url });
const wikidata = (id) => ({ name: 'Wikidata', url: `https://www.wikidata.org/wiki/${id}` });

// kprofiles è la fonte principale (più aggiornata): se le date non vanno d'accordo vince kprofiles
// e l'altra data resta visibile come avviso, con il suo link
function setBirth(p, birth, url, conflicts, pid) {
  if (!birth) return;
  if (!p.kp) p.kp = url;
  if (compatible(p.b, birth)) {
    if (prec(birth) > prec(p.b)) {
      p.b = birth;
      p.bsrc = src(url);
    }
  } else {
    conflicts.push({ id: pid, field: 'birthday', kept: birth, other: p.b, url });
    p.balt = { date: p.b, ...wikidata(pid) };
    p.b = birth;
    p.bsrc = src(url);
  }
}

// nome come lo scrivono i fan ("Jeonghan", "ITZY"); quello di prima resta come altro nome per la ricerca
function setName(item, name) {
  if (!name || name === item.n) return;
  if (item.n) item.al = [...new Set([...(item.al || []), item.n])].filter((x) => x !== name);
  item.n = name;
}

// persone già nel catalogo (per esempio solisti o membri di altri gruppi): stesso nome coreano
// e stesso giorno di nascita → si usa quella persona invece di crearne una nuova
function personIndex(catalog) {
  const map = new Map();
  for (const [id, p] of Object.entries(catalog.people)) {
    if (!p.ko || prec(p.b) !== 10) continue;
    const k = `${p.b}|${p.ko.replace(/\s/g, '')}`;
    map.set(k, map.has(k) ? null : id); // due persone uguali: non si sceglie
  }
  return map;
}

// applica al catalogo i profili verificati (cache del robot). Ritorna i conflitti
// (si tiene il valore che c'era) e le modifiche alla formazione, da controllare.
export function applyProfiles(catalog, cache) {
  const conflicts = [];
  const lineup = [];
  const people = personIndex(catalog);
  const names = new Map(); // persona → { name, size }: vince la pagina con più membri (il gruppo principale)
  for (const [id, c] of Object.entries(cache)) {
    if (!c?.url && c?.memberPages && catalog.artists[id]) applyMemberPages(catalog, id, c.memberPages, { conflicts, lineup, people });
    if (!c?.url) continue;
    const a = catalog.artists[id];
    if (a && c.page) applyGroup(catalog, id, c.url, c.page, { conflicts, lineup, people, names });
    else if (catalog.people[id] && c.births) {
      for (const [pid, b] of Object.entries(c.births)) if (catalog.people[pid]) setBirth(catalog.people[pid], b, c.url, conflicts, pid);
    }
  }
  for (const [pid, { name }] of names) if (catalog.people[pid]) setName(catalog.people[pid], name);
  return { conflicts, lineup };
}

function applyGroup(catalog, gid, url, page, { conflicts, lineup, people, names }) {
  const a = catalog.artists[gid];
  // pulizia anche per le pagine salvate prima delle ultime correzioni
  for (const pm of page.members) pm.stage = cleanStage(pm.stage);
  if (page.name) page.name = page.name.replace(/\s+Members?$/i, '');
  a.kp = url;
  if (page.fandom && !a.fan) a.fan = page.fandom;
  if (page.color) {
    a.colorName = page.color;
    const code = colorCode(page.color);
    if (code && !a.c) a.c = code;
  }
  if (page.debut) {
    if (compatible(a.d, page.debut)) {
      if (prec(page.debut) > prec(a.d)) {
        a.d = page.debut;
        a.dsrc = src(url);
      }
    } else {
      conflicts.push({ id: gid, field: 'debut', kept: page.debut, other: a.d, url });
      a.dalt = { date: a.d, ...wikidata(gid) };
      a.d = page.debut;
      a.dsrc = src(url);
    }
  }
  // nome del gruppo scritto come su kprofiles ("ITZY" invece di "Itzy"); se è un altro nome, solo come alias
  if (page.name) {
    if (normalize(page.name) === normalize(a.n)) setName(a, page.name);
    else if (!(a.al || []).some((x) => normalize(x) === normalize(page.name))) a.al = [...(a.al || []), page.name];
  }
  if (!a.m) a.m = [];
  const matched = matchMembers(page, catalog, gid);
  for (const { id, page: pm } of matched) {
    setBirth(catalog.people[id], pm.birth, url, conflicts, id);
    const size = page.members.length;
    if (pm.stage && (!names.has(id) || names.get(id).size < size)) names.set(id, { name: pm.stage, size });
  }

  // formazione: solo se la pagina è coerente con sé stessa
  if (!pageConsistent(page)) return;
  if (page.disbanded && !a.end) a.disb = 1; // sciolto secondo kprofiles (Wikidata non ha la data)
  if (a.end || page.disbanded) return; // gruppo sciolto: kprofiles elenca i membri senza dire che è finita
  const known = new Set(matched.map((m) => m.page));
  for (const { id, page: pm } of matched) {
    const row = a.m.find((r) => r[0] === id);
    if (pm.former && !row[2]) {
      row[2] = pm.left || '?';
      a.mkp = url;
      lineup.push({ group: gid, person: id, change: 'left', date: pm.left || null, url });
    } else if (!pm.former && row[2]) {
      // per kprofiles è ancora un membro, per Wikidata è uscito: si segnala soltanto
      conflicts.push({ id, field: 'member', kept: `uscito ${row[2]}`, other: 'membro attuale secondo kprofiles', group: gid, url });
    }
  }
  // membri nuovi: solo se tutti i membri attuali del catalogo sono stati riconosciuti nella pagina,
  // altrimenti un nome scritto in modo diverso diventerebbe un doppione
  const matchedIds = new Set(matched.map((m) => m.id));
  // doppioni di Wikidata (due schede per la stessa persona, es. "Jungwon" e "Yang Jungwon"):
  // stesso giorno di nascita e stesso nome di un membro già riconosciuto → si toglie il doppione
  const pageOf = new Map(matched.map((m) => [m.id, m.page]));
  const twinOf = (pid) => {
    const p = catalog.people[pid];
    if (!p) return null;
    // la scheda in più porta il nome vero o il nome coreano di un membro riconosciuto
    // ("Lee Sang-hyuk" = Dawon degli SF9, "강민" = Kangmin dei VERIVERY), anche con un compleanno diverso
    const mine = [p.n, p.full, p.ko, ...(p.al || [])].filter(Boolean);
    const byName = [...matchedIds].find((mid) => {
      const pm = pageOf.get(mid);
      const q = catalog.people[mid];
      const sameBirth = !p.b || !q.b || p.b === q.b; // col nome vero serve anche lo stesso compleanno
      return mine.some((n) => (sameBirth && pm.full && normalize(n) === normalize(pm.full)) || (hasHangul(n) && pm.ko.includes(n.replace(/\s/g, ''))));
    });
    if (byName) return byName;
    if (prec(p.b) !== 10) return null;
    const names = [p.n, ...(p.al || [])].map(normalize).filter((x) => x.length >= 3);
    return [...matchedIds].find((mid) => {
      const q = catalog.people[mid];
      if (q.b !== p.b) return false;
      const qn = [q.n, ...(q.al || [])].map(normalize).filter((x) => x.length >= 3);
      if (names.some((x) => qn.some((y) => x.includes(y) || y.includes(x)))) return true;
      // una scheda col nome in coreano e una in lettere latine ("강민" e "Kangmin")
      return [p.n, p.ko].some((k) => k && hasHangul(k) && [q.n, ...(q.al || [])].some((n) => n && !hasHangul(n) && romanMatch(k, n)));
    });
  };
  for (const r of a.m.filter((r) => !matchedIds.has(r[0]))) {
    const twin = twinOf(r[0]);
    if (!twin) continue;
    a.m = a.m.filter((x) => x !== r);
    lineup.push({ group: gid, person: r[0], change: 'duplicate', of: twin, url });
  }
  const unknown = a.m.filter((r) => !matchedIds.has(r[0]));
  const unknownCurrent = unknown.filter((r) => !r[2]);
  const fresh = page.members.filter((pm) => !known.has(pm));
  if (fresh.length && unknown.length) {
    conflicts.push({ id: gid, field: 'lineup', kept: unknown.map((r) => r[0]), other: fresh.map((pm) => pm.stage), url });
    return;
  }
  // il catalogo ha membri "attuali" che kprofiles non nomina: forse la pagina è scritta in modo
  // diverso e non tutti sono stati letti. Non si toglie nessuno: si segnala soltanto
  if (unknownCurrent.length) conflicts.push({ id: gid, field: 'not-on-page', kept: unknownCurrent.map((r) => r[0]), url });
  for (const pm of fresh) {
    const ko = pm.ko[0] ? pm.ko[0].replace(/\s/g, '') : null;
    let pid = ko && pm.birth?.length === 10 ? people.get(`${pm.birth}|${ko}`) : null;
    if (!pid) {
      pid = `kp-${gid}-${normalize(pm.stage).replace(/[^a-z0-9]/g, '') || a.m.length}`;
      if (!catalog.people[pid]) {
        catalog.people[pid] = { n: pm.stage, ...(pm.ko[0] ? { ko: pm.ko[0] } : {}), ...(pm.full && pm.full !== pm.stage ? { full: pm.full } : {}), kp: url, kpOnly: 1 };
        if (pm.birth) catalog.people[pid].b = pm.birth;
        if (pm.birth) catalog.people[pid].bsrc = src(url);
      }
    }
    if (a.m.some((r) => r[0] === pid)) continue;
    a.m.push(pm.former ? [pid, null, pm.left || '?'] : [pid]);
    a.mkp = url;
    lineup.push({ group: gid, person: pid, change: pm.former ? 'added-former' : 'joined', url });
  }
}

// ---------------------------------------------------------------- pagine dalla lista del sito (sitemap)

const slugify = (t) => normalize(String(t || '').replace(/&/g, ' and ').replace(/\+/g, ' plus '));

// "https://kprofiles.com/bts-bangtan-boys-members-profile/" → { url, base: "bts-bangtan-boys", group: true }
export function profileSlug(url) {
  const m = String(url).match(/kprofiles\.com\/([a-z0-9-]+)\/?$/i);
  if (!m) return null;
  const slug = m[1].toLowerCase();
  const p = slug.match(/^(.+?)-(members-)?profiles?(?:-.*)?$/);
  if (!p) return null;
  return { url, base: p[1], group: Boolean(p[2]) };
}

// pagine profilo possibili per un nome: indirizzo uguale al nome, oppure nome + altro nome
// ("bts-bangtan-boys", "lisa-blackpink"); la verifica sui membri decide poi quale è giusta
export function slugCandidates(slugs, names, { group, extra = [] }) {
  const keys = [...new Set(names.map(slugify).filter((k) => k.length >= 2))];
  const extraKeys = extra.map(slugify).filter(Boolean);
  const out = [];
  for (const s of slugs) {
    if (s.group !== group) continue;
    const parts = s.base.split('-');
    const whole = parts.join('');
    let score = 0;
    if (keys.includes(whole)) score = 3;
    else
      for (let i = 1; i < parts.length; i++) {
        const head = parts.slice(0, i).join('');
        const tail = parts.slice(i).join('');
        if (keys.includes(head) && (extraKeys.length === 0 || extraKeys.some((e) => tail.includes(e) || e.includes(tail)))) score = Math.max(score, extraKeys.length ? 2 : 1);
      }
    if (score) out.push({ ...s, score });
  }
  return out.sort((a, b) => b.score - a.score || a.base.length - b.base.length).slice(0, 4);
}

// ---------------------------------------------------------------- artisti che ha solo kprofiles

// la pagina è di un artista K-pop? (categorie della pagina, es. "Kpop Boy Groups", "Kpop Solo Singers")
export function isKpopPage(page, kind) {
  const s = page.sections || [];
  if (s.some((x) => /disbanded|pre-?debut|trainee|kid groups|temporary/i.test(x))) return false;
  return kind === 'p' ? s.some((x) => /kpop solo/i.test(x)) : s.some((x) => /kpop|^units$/i.test(x));
}

const keyOf = (s) => normalize(s).replace(/[^a-z0-9가-힣]/g, '');

// gruppo principale di un sotto-gruppo: "EXO-KASE (EXO) Members Profile" oppure l'indirizzo
// "qqq-onlyoneof-sub-unit-members-profile". Solo se il nome porta a un solo artista del catalogo.
function parentOf(catalog, page, base, selfId) {
  const names = new Map();
  for (const [id, a] of Object.entries(catalog.artists)) {
    if (id === selfId) continue;
    for (const n of [a.n, ...(a.al || [])]) {
      const k = keyOf(n);
      if (k.length >= 2) names.set(k, names.has(k) && names.get(k) !== id ? null : id);
    }
  }
  const tries = [];
  const paren = (page.title || '').match(/\(([^)]+)\)/);
  if (paren) tries.push(paren[1].replace(/\b(sub-?unit|unit|of)\b/gi, ''));
  const rest = base.replace(new RegExp('^' + slugify(page.name || '').replace(/[^a-z0-9]/g, '').split('').join('-?') + '(?=-|$)'), '').replace(/^-/, '');
  if (rest !== base) tries.push(rest.replace(/-?(sub-?unit|unit)$/, '').replace(/-/g, ' '));
  for (const t of tries) {
    const id = names.get(keyOf(t));
    if (id) return id;
  }
  return null;
}

// persona già nel catalogo? stesso giorno di nascita e stesso nome coreano (d'arte o vero)
function findPerson(people, pm, catalog) {
  if (pm.birth?.length !== 10) return null;
  for (const ko of pm.ko) {
    const id = people.get(`${pm.birth}|${ko.replace(/\s/g, '')}`);
    if (id) return id;
  }
  if (!catalog) return null;
  // senza nome coreano nel catalogo: stesso giorno di nascita e almeno un nome in comune
  // (d'arte, vero, altro nome, o il coreano letto in lettere latine), con una sola persona possibile
  if (!people.byBirth) {
    people.byBirth = new Map();
    for (const [id, p] of Object.entries(catalog.people)) if (prec(p.b) === 10) people.byBirth.set(p.b, [...(people.byBirth.get(p.b) || []), id]);
  }
  const mine = [pm.stage, pm.full, ...pm.ko].filter(Boolean).map(keyOf).filter((k) => k.length >= 2);
  const hits = (people.byBirth.get(pm.birth) || []).filter((id) => {
    const p = catalog.people[id];
    const theirs = [p.n, p.full, p.ko, ...(p.al || [])].filter(Boolean);
    if (theirs.map(keyOf).some((k) => mine.includes(k))) return true;
    return pm.ko.some((k) => theirs.some((n) => !hasHangul(n) && romanMatch(k, n)));
  });
  return hits.length === 1 ? hits[0] : null;
}

function newPerson(catalog, pid, pm, url) {
  if (!catalog.people[pid]) catalog.people[pid] = { kpOnly: 1 };
  const p = catalog.people[pid];
  Object.assign(p, { n: pm.stage, kp: url });
  if (pm.ko[0]) p.ko = pm.ko[0];
  if (pm.full && normalize(pm.full) !== normalize(pm.stage)) p.full = pm.full.replace(/\s*,.*$/, '');
  if (pm.birth) Object.assign(p, { b: pm.birth, bsrc: src(url) });
  return p;
}

// aggiunge al catalogo gruppi e solisti che Wikidata non ha. entries: [{ url, base, kind, page }]
// Ritorna l'elenco di quello che è stato aggiunto o riconosciuto, da controllare se serve.
export function applyNewEntries(catalog, entries) {
  const people = personIndex(catalog);
  const added = [];
  const byName = new Map();
  for (const [id, a] of Object.entries(catalog.artists)) if (!a.kpOnly) for (const n of [a.n, ...(a.al || [])]) byName.set(keyOf(n), id);
  for (const e of entries) {
    const page = e.page;
    if (!page || !isKpopPage(page, e.kind)) continue;
    for (const pm of page.members) pm.stage = cleanStage(pm.stage);
    if (e.kind === 'p') {
      const pm = page.members[0];
      if (!pm?.stage) continue;
      const old = findPerson(people, pm, catalog);
      if (old) {
        const p = catalog.people[old];
        if (!p.solo) added.push({ id: old, change: 'solo', url: e.url });
        p.solo = 1;
        if (!p.kp) p.kp = e.url;
        continue;
      }
      const pid = `kp-${e.base}`;
      const p = newPerson(catalog, pid, pm, e.url);
      p.solo = 1;
      if (page.fandom) p.fan = page.fandom;
      added.push({ id: pid, change: 'new-solo', url: e.url });
      continue;
    }
    // gruppi: nome e membri dalla pagina; un gruppo con lo stesso nome di uno del catalogo non si
    // aggiunge (sarebbe un doppione scritto in un altro modo)
    const name = (page.name || '').replace(/\s+Members?$/i, '');
    if (!name || byName.has(keyOf(name)) || !pageConsistent(page)) continue;
    const gid = `kp-${e.base}`;
    const ko = page.ko && !page.members.some((m) => m.ko.includes(page.ko)) ? page.ko : null;
    const a = (catalog.artists[gid] = { n: name, ...(ko ? { ko } : {}), kp: e.url, kpOnly: 1, m: [] });
    if (page.debut) Object.assign(a, { d: page.debut, dsrc: src(e.url) });
    if (page.fandom) a.fan = page.fandom;
    if (page.color) {
      a.colorName = page.color;
      const code = colorCode(page.color);
      if (code) a.c = code;
    }
    for (const pm of page.members) {
      if (!pm.stage) continue;
      let pid = findPerson(people, pm, catalog);
      if (!pid) {
        pid = `${gid}-${normalize(pm.stage).replace(/[^a-z0-9]/g, '') || a.m.length}`;
        newPerson(catalog, pid, pm, e.url);
      }
      if (a.m.some((r) => r[0] === pid)) continue;
      a.m.push(pm.former ? [pid, null, pm.left || '?'] : [pid]);
    }
    // gruppo principale: dal titolo o dall'indirizzo; altrimenti l'unico gruppo che ha tutti i membri attuali (BSS → SEVENTEEN)
    let parent = parentOf(catalog, page, e.base, gid);
    const cur = a.m.filter((r) => !r[2]).map((r) => r[0]);
    if (!parent && cur.length >= 2) {
      const homes = Object.entries(catalog.artists).filter(([id, x]) => id !== gid && !x.kpOnly && cur.every((pid) => (x.m || []).some((r) => r[0] === pid)));
      if (homes.length === 1) parent = homes[0][0];
    }
    if (parent) a.p = parent;
    added.push({ id: gid, change: 'new-group', url: e.url });
  }
  return added;
}

// ---------------------------------------------------------------- gruppi senza pagina di gruppo

// la pagina di una persona dice che fa parte del gruppo? "Woojin (LNGSHOT) Profile" → 'current',
// "Jisung (QQQ) / Love (Former OnlyOneOf) Profile" → 'former' per OnlyOneOf
export function memberOf(pageTitle, names) {
  const keys = names.map(keyOf).filter((k) => k.length >= 2);
  for (const m of String(pageTitle || '').matchAll(/\(([^)]+)\)/g)) {
    const former = /^\s*(former|ex[-\s])/i.test(m[1]);
    const k = keyOf(m[1].replace(/^\s*(former|ex[-\s])\s*/i, ''));
    if (keys.includes(k)) return former ? 'former' : 'current';
  }
  return null;
}

// gruppo che su kprofiles ha solo le pagine dei membri (gruppi appena nati, es. LNGSHOT):
// si aggiungono i membri che mancano, con il link alla loro pagina. Non si toglie mai nessuno.
function applyMemberPages(catalog, gid, pages, { conflicts, lineup, people }) {
  const a = catalog.artists[gid];
  if (!a.m) a.m = [];
  for (const mp of pages) {
    if (!mp.member) continue;
    const pm = { ...mp.member, stage: cleanStage(mp.member.stage), former: mp.role === 'former' };
    const matched = matchMembers({ members: [pm], count: null }, catalog, gid);
    if (matched.length) {
      setBirth(catalog.people[matched[0].id], pm.birth, mp.url, conflicts, matched[0].id);
      continue;
    }
    let pid = findPerson(people, pm, catalog);
    if (pid) setBirth(catalog.people[pid], pm.birth, mp.url, conflicts, pid);
    else {
      pid = `kp-${gid}-${normalize(pm.stage).replace(/[^a-z0-9]/g, '') || a.m.length}`;
      newPerson(catalog, pid, pm, mp.url);
    }
    if (a.m.some((r) => r[0] === pid)) continue;
    a.m.push(pm.former ? [pid, null, '?'] : [pid]);
    a.mkp = mp.url;
    lineup.push({ group: gid, person: pid, change: pm.former ? 'added-former' : 'joined', url: mp.url });
  }
}
