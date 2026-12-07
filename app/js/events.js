// Eventi del calendario. Niente schermo qui: solo regole, così le prove automatiche le controllano.
//
// - Compleanni e anniversari NON sono salvati come eventi: si calcolano ogni anno dal catalogo.
// - Le uscite (comeback, album, singoli, debutti) arrivano da data/events.json, ognuna con la sua fonte.
// - Una data senza giorno ("2026-12") resta senza giorno: va nella sezione "giorno da confermare".
// - Gli orari hanno il loro fuso (es. Asia/Seoul) e vengono mostrati nel fuso di chi usa l'app.

// ---------- date come testo "AAAA-MM-GG", senza sorprese di fuso orario

export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

export function addDays(s, n) {
  const { y, m, d } = parseYmd(s);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function daysBetween(a, b) {
  const pa = parseYmd(a);
  const pb = parseYmd(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
}

export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// oggi nel fuso di chi usa l'app
export function todayIn(tz, now = new Date()) {
  return localParts(now, tz).date;
}

// ---------- fusi orari

function partsIn(date, tz) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute };
}

// "2026-12-09" "18:00" "Asia/Seoul" -> istante esatto (Date)
export function zonedToUtc(date, time, tz) {
  const { y, m, d } = parseYmd(date);
  const [h, min] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  // differenza tra l'ora "scritta" e quella che il fuso darebbe a quell'istante (due giri bastano anche col cambio d'ora)
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const p = partsIn(new Date(ts), tz);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    ts += guess - shown;
  }
  return new Date(ts);
}

export function localParts(date, tz) {
  const p = partsIn(date, tz);
  return { date: ymd(p.y, p.m, p.d), time: `${pad(p.h)}:${pad(p.min)}` };
}

export function userTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

// ---------- chi seguo davvero (gruppi seguiti -> membri attuali)

/**
 * Per ogni persona e gruppo da considerare, quali artisti seguiti "lo portano" nel calendario.
 * Un membro attuale di un gruppo seguito arriva tramite il gruppo; una persona seguita da sola, tramite sé stessa.
 */
export function followedScope(catalog, followedIds) {
  const people = new Map(); // persona -> [artisti seguiti che la portano]
  const groups = new Set();
  const add = (pid, via) => {
    if (!catalog.people[pid]) return;
    const list = people.get(pid) || [];
    if (!list.includes(via)) list.push(via);
    people.set(pid, list);
  };
  for (const id of followedIds) {
    const a = catalog.artists[id];
    if (a) {
      groups.add(id);
      for (const row of a.m || []) if (!row[2]) add(row[0], id);
    } else add(id, id);
  }
  return { people, groups };
}

// ---------- eventi nell'intervallo [from, to] (date locali, comprese)

/**
 * @returns {{ dated: object[], undated: object[] }}
 *   dated: eventi con il giorno, ordinati;  undated: eventi con solo il mese ("giorno da confermare")
 */
export function eventsInRange({ catalog, followedIds, releases = [], from, to, tz }) {
  const { people, groups } = followedScope(catalog, followedIds);
  const followed = new Set(followedIds);
  const dated = [];
  const undated = [];
  const years = [];
  for (let y = parseYmd(from).y; y <= parseYmd(to).y; y++) years.push(y);
  const inRange = (d) => d >= from && d <= to;

  // compleanni
  for (const [pid, via] of people) {
    const b = catalog.people[pid].b;
    if (!b || b.length !== 10) continue; // senza giorno non si può mettere nel calendario
    const { y: by, m, d } = parseYmd(b);
    for (const y of years) {
      if (y < by) continue;
      let day = ymd(y, m, d);
      let leapNote = false;
      if (m === 2 && d === 29 && !isLeap(y)) {
        day = ymd(y, 2, 28);
        leapNote = true;
      }
      if (!inRange(day)) continue;
      dated.push({ key: `bday:${pid}:${y}`, type: 'birthday', date: day, person: pid, via, age: y - by, leapNote, status: 'confirmed' });
    }
  }

  // anniversari di debutto (solo con il giorno preciso)
  for (const gid of groups) {
    const dd = catalog.artists[gid].d;
    if (!dd || dd.length !== 10) continue;
    const { y: dy, m, d } = parseYmd(dd);
    for (const y of years) {
      if (y <= dy) continue;
      const day = m === 2 && d === 29 && !isLeap(y) ? ymd(y, 2, 28) : ymd(y, m, d);
      if (inRange(day)) dated.push({ key: `debut:${gid}:${y}`, type: 'debutAnniversary', date: day, artist: gid, via: [gid], years: y - dy, status: 'confirmed' });
    }
  }

  // uscite e debutti dalle fonti, e i loro anniversari
  for (const ev of releases) {
    const via = (ev.artists || []).filter((a) => followed.has(a) || people.has(a));
    // un evento di un membro conta anche per il suo gruppo seguito
    const viaAll = new Set();
    for (const a of ev.artists || []) {
      if (followed.has(a)) viaAll.add(a);
      for (const g of people.get(a) || []) viaAll.add(g);
    }
    if (!via.length && !viaAll.size) continue;
    const base = { ...ev, via: [...viaAll] };
    if (ev.date.length === 7) {
      // solo il mese: niente giorno inventato
      if (ev.date >= from.slice(0, 7) && ev.date <= to.slice(0, 7)) undated.push({ ...base, key: `ev:${ev.id}`, month: ev.date });
      continue;
    }
    if (ev.date.length !== 10) continue;
    let day = ev.date;
    let localTime = null;
    if (ev.time && ev.tz) {
      const local = localParts(zonedToUtc(ev.date, ev.time, ev.tz), tz);
      day = local.date;
      localTime = local.time;
    }
    if (inRange(day)) dated.push({ ...base, key: `ev:${ev.id}`, date: day, localTime });
    // anniversario dell'uscita: solo per uscite confermate e già avvenute
    if (ev.status === 'confirmed' && ev.type === 'release') {
      const { y: ry, m, d } = parseYmd(ev.date);
      for (const y of years) {
        if (y <= ry) continue;
        const aday = m === 2 && d === 29 && !isLeap(y) ? ymd(y, 2, 28) : ymd(y, m, d);
        if (inRange(aday)) dated.push({ ...base, key: `rel:${ev.id}:${y}`, type: 'releaseAnniversary', date: aday, years: y - ry, localTime: null });
      }
    }
  }

  const order = { release: 0, debut: 1, birthday: 2, debutAnniversary: 3, releaseAnniversary: 4 };
  dated.sort((a, b) => a.date.localeCompare(b.date) || (a.localTime || '99').localeCompare(b.localTime || '99') || (order[a.type] ?? 9) - (order[b.type] ?? 9));
  return { dated, undated };
}

// due viste del calendario: uscite (comeback, album, singoli, debutti) e ricorrenze (compleanni, anniversari)
export const OCCASIONS = new Set(['birthday', 'debutAnniversary', 'releaseAnniversary']);
export const inCalKind = (ev, kind) => (kind === 'occasions' ? OCCASIONS.has(ev.type) : !OCCASIONS.has(ev.type));

// filtro per gruppo: un evento si vede se almeno uno degli artisti che lo portano non è nascosto
export function visible(ev, hidden) {
  return !ev.via || !ev.via.length || ev.via.some((v) => !hidden[v]);
}

// colore di un evento: quello del primo artista seguito (e non nascosto) che lo porta
export function colorFor(ev, colorOf, hidden = {}) {
  const v = (ev.via || []).find((x) => !hidden[x]) || (ev.via || [])[0];
  return (v && colorOf(v)) || null;
}

// giorni del mese per la griglia, a partire dal lunedì (o dalla domenica)
export function monthGrid(year, month, weekStart = 1) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() - weekStart + 7) % 7;
  const start = addDays(ymd(year, month, 1), -offset);
  const days = [];
  for (let i = 0; i < 42; i++) days.push(addDays(start, i));
  // via l'ultima settimana se è tutta del mese dopo
  while (days.length > 35 && parseYmd(days[days.length - 7]).m !== month) days.splice(-7);
  return days;
}

// fonte che non risponde da più di 2 giorni: l'app lo dice
export function staleSources(sources = {}, now = new Date()) {
  return Object.entries(sources)
    .filter(([, s]) => s.lastOk && now - new Date(s.lastOk) > 2 * 86400000)
    .map(([id, s]) => ({ id, name: s.name || id, lastOk: s.lastOk }));
}
