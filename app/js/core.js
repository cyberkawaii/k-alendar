// Regole dell'app che non toccano lo schermo: ricerca nel catalogo, nomi, colori, date.
// Sono separate dal resto così le prove automatiche (tests/) le possono controllare.

// Colori automatici: diversi tra loro e leggibili sia col tema chiaro sia con quello scuro.
export const PALETTE = [
  '#e11d48', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1',
  '#a855f7', '#ec4899', '#84cc16', '#0ea5e9', '#d946ef', '#10b981', '#f59e0b', '#8b5cf6',
];

// Sceglie per un nuovo artista il colore usato meno dagli artisti già seguiti
// (a parità, quello "suo", sempre lo stesso per lo stesso artista).
export function pickColor(id, usedColors = [], official) {
  if (official) return official;
  const count = new Map(PALETTE.map((c) => [c, 0]));
  for (const c of usedColors) if (count.has(c)) count.set(c, count.get(c) + 1);
  const min = Math.min(...count.values());
  const start = hash(id) % PALETTE.length;
  for (let i = 0; i < PALETTE.length; i++) {
    const c = PALETTE[(start + i) % PALETTE.length];
    if (count.get(c) === min) return c;
  }
  return PALETTE[start];
}

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Testo scuro o chiaro sopra un colore, per leggerlo bene.
export function textOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? '#111111' : '#ffffff';
}

// "Stray Kids", "스트레이 키즈", "stray-kids" -> "straykids"
export function normalize(text = '') {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s\-_.·'’!?&()[\]:,/]+/g, '');
}

// Prepara il catalogo: chi fa parte di cosa, nomi da mostrare senza confondere gli omonimi.
export function indexCatalog(catalog) {
  const groupsOf = new Map(); // persona -> [{ id, current }]
  const subunits = new Map(); // gruppo -> [sotto-unità]
  for (const [gid, a] of Object.entries(catalog.artists)) {
    for (const row of a.m || []) {
      const list = groupsOf.get(row[0]) || [];
      list.push({ id: gid, current: !row[2] });
      groupsOf.set(row[0], list);
    }
    if (a.p) {
      const list = subunits.get(a.p) || [];
      list.push(gid);
      subunits.set(a.p, list);
    }
  }
  // gruppo principale di una persona: uno attuale (non una sotto-unità), altrimenti il primo
  const mainGroup = (pid) => {
    const list = groupsOf.get(pid) || [];
    const pick = (arr) => arr.find((g) => !catalog.artists[g.id].p) || arr[0];
    const g = pick(list.filter((x) => x.current)) || pick(list);
    return g ? g.id : null;
  };
  // omonimi: due persone con lo stesso nome vengono mostrate con il gruppo accanto
  const byName = new Map();
  for (const [pid, p] of Object.entries(catalog.people)) {
    const key = normalize(p.n);
    byName.set(key, (byName.get(key) || 0) + 1);
  }
  const personLabel = (pid) => {
    const p = catalog.people[pid];
    if (!p) return pid;
    if (byName.get(normalize(p.n)) > 1) {
      const g = mainGroup(pid);
      if (g) return `${p.n} (${catalog.artists[g].n})`;
      if (p.b) return `${p.n} (${p.b.slice(0, 4)})`;
    }
    return p.n;
  };

  // voci della ricerca: gruppi e solisti
  const entries = [];
  for (const [id, a] of Object.entries(catalog.artists)) {
    const memberNames = (a.m || []).flatMap((r) => {
      const p = catalog.people[r[0]];
      return p ? [p.n, p.ko, hasHangul(p.n) && romanize(p.n), ...(p.al || [])].filter(Boolean) : [];
    });
    entries.push({
      id,
      kind: 'group',
      w: a.w || 0,
      name: a.n,
      keys: [a.n, a.ko, hasHangul(a.n) && romanize(a.n), ...(a.al || [])].filter(Boolean).map(normalize),
      memberKeys: memberNames.map(normalize),
    });
  }
  for (const [id, p] of Object.entries(catalog.people)) {
    if (!p.solo) continue;
    entries.push({
      id,
      kind: 'person',
      w: p.w || 0,
      name: personLabel(id),
      keys: [p.n, p.ko, p.full, hasHangul(p.n) && romanize(p.n), ...(p.al || [])].filter(Boolean).map(normalize),
      memberKeys: [],
    });
  }
  // prima i più conosciuti (presenti in più Wikipedia), poi in ordine alfabetico
  entries.sort((x, y) => y.w - x.w || x.name.localeCompare(y.name, 'en', { sensitivity: 'base' }));

  return { catalog, groupsOf, subunits, mainGroup, personLabel, entries };
}

// Ricerca: prima chi ha il nome uguale, poi chi inizia così, poi chi lo contiene,
// infine i gruppi che hanno un membro con quel nome.
export function search(index, query, kind = 'all') {
  const q = normalize(query);
  const pool = index.entries.filter((e) => kind === 'all' || e.kind === kind);
  if (!q) return pool.map((e) => ({ ...e, score: 0 }));
  const out = [];
  for (const e of pool) {
    let score = 0;
    if (e.keys.some((k) => k === q)) score = 4;
    else if (e.keys.some((k) => k.startsWith(q))) score = 3;
    else if (q.length >= 2 && e.keys.some((k) => k.includes(q))) score = 2;
    else if (q.length >= 2 && e.memberKeys.some((k) => k === q || k.startsWith(q))) score = 1;
    if (score) out.push({ ...e, score });
  }
  return out.sort((a, b) => b.score - a.score || b.w - a.w || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

// Date con precisione variabile: "2000-03-20", "2000-03", "2000"
export function formatPartialDate(date, lang = 'it') {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  const opts = { timeZone: 'UTC', year: 'numeric' };
  if (m) opts.month = 'long';
  if (d) opts.day = 'numeric';
  return new Intl.DateTimeFormat(lang, opts).format(new Date(Date.UTC(y, (m || 1) - 1, d || 1)));
}

// Membri ordinati: prima gli attuali, poi gli ex; dentro, dal più grande al più piccolo.
export function sortedMembers(catalog, group) {
  return (group.m || [])
    .map(([id, start, end]) => ({ id, start: start || null, end: end || null, current: !end, person: catalog.people[id] }))
    .filter((m) => m.person)
    .sort((a, b) => (a.current === b.current ? (a.person.b || '9999').localeCompare(b.person.b || '9999') : a.current ? -1 : 1));
}

// Controlla un file di backup prima di caricarlo.
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('not-json');
  }
  if (!data || data.app !== 'K-alendar' || typeof data.follow !== 'object' || Array.isArray(data.follow)) {
    throw new Error('not-backup');
  }
  const follow = {};
  for (const [id, v] of Object.entries(data.follow)) {
    if (!/^(Q\d+|kp-Q\d+-[a-z0-9]+)$/.test(id)) continue; // codici Wikidata o membri presi da kprofiles
    const c = v && typeof v.c === 'string' && /^#[0-9a-f]{6}$/i.test(v.c) ? v.c.toLowerCase() : undefined;
    follow[id] = c ? { c } : {};
  }
  const out = { follow };
  if (['auto', 'light', 'dark'].includes(data.theme)) out.theme = data.theme;
  if (['auto', 'it', 'en'].includes(data.lang)) out.lang = data.lang;
  return out;
}

// Traslitterazione del coreano in lettere latine (romanizzazione riveduta, forma semplice).
// Serve solo come aiuto per leggere e cercare i pochi nomi che su Wikidata esistono solo in coreano:
// non è il nome ufficiale.
const RR_INITIAL = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const RR_VOWEL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const RR_FINAL = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];

export const hasHangul = (text = '') => /[가-힣]/.test(text);

export function romanize(text = '') {
  let out = '';
  let wordStart = true;
  for (const ch of text) {
    const code = ch.charCodeAt(0) - 0xac00;
    if (code < 0 || code > 11171) {
      out += ch;
      wordStart = /\s/.test(ch);
      continue;
    }
    const ini = Math.floor(code / 588);
    const vow = Math.floor((code % 588) / 28);
    const fin = code % 28;
    let syl = RR_INITIAL[ini] + RR_VOWEL[vow] + RR_FINAL[fin];
    if (wordStart) syl = syl.charAt(0).toUpperCase() + syl.slice(1);
    out += syl;
    wordStart = false;
  }
  return out;
}
