// Le scelte di chi usa l'app: restano solo su questo telefono o browser (localStorage).
// Niente account, niente server, niente statistiche.

import { pickColor, parseBackup, isArtistId, remapIds } from './core.js';
import { ALARMS, cleanAlarms } from './reminders.js';
import { cleanWidget, WIDGET_DEFAULT } from './widget-style.js';

const KEY = 'kalendar.v1';
const listeners = new Set();

const DEFAULTS = { follow: {}, theme: 'auto', lang: 'auto', calView: 'month', hidden: {} };
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

// dati salvati controllati uno per uno: un valore rovinato si scarta, non blocca l'app
export function cleanState(data) {
  const out = { ...DEFAULTS, follow: {}, hidden: {} };
  if (!isObj(data)) return out;
  if (isObj(data.follow)) {
    for (const [id, f] of Object.entries(data.follow)) {
      if (!isArtistId(id)) continue;
      const c = isObj(f) && typeof f.c === 'string' && /^#[0-9a-f]{6}$/i.test(f.c) ? f.c.toLowerCase() : null;
      out.follow[id] = { c: c || pickColor(id, []), ...(isObj(f) && typeof f.at === 'number' ? { at: f.at } : {}) };
    }
  }
  if (isObj(data.hidden)) for (const id of Object.keys(data.hidden)) if (out.follow[id]) out.hidden[id] = 1;
  if (['auto', 'light', 'dark'].includes(data.theme)) out.theme = data.theme;
  if (['auto', 'it', 'en'].includes(data.lang)) out.lang = data.lang;
  if (['month', 'list'].includes(data.calView)) out.calView = data.calView;
  if (['releases', 'occasions'].includes(data.calKind)) out.calKind = data.calKind;
  if (typeof data.notify === 'boolean') out.notify = data.notify;
  if (typeof data.lastFact === 'string') out.lastFact = data.lastFact;
  // novità: le uscite già viste (codice evento -> data), per dire cosa è cambiato dall'ultima volta
  if (isObj(data.seen) && typeof data.seenAt === 'number') {
    out.seen = {};
    for (const [k, v] of Object.entries(data.seen).slice(0, 3000)) if (k.length < 200 && typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(v)) out.seen[k] = v;
    out.seenAt = data.seenAt;
  }
  if (Array.isArray(data.alarms) && cleanAlarms(data.alarms).length) out.alarms = cleanAlarms(data.alarms);
  if (isObj(data.widget)) out.widget = cleanWidget(data.widget);
  return out;
}

function load() {
  try {
    return cleanState(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return cleanState(null); // dati illeggibili: si riparte da zero
  }
}

let state = load();

function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* memoria piena o non disponibile: le scelte valgono finché l'app resta aperta */
  }
}

function save() {
  write();
  for (const fn of listeners) fn(state);
}

export const store = {
  get: () => state,
  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  isFollowed: (id) => Boolean(state.follow[id]),
  followedIds: () => Object.keys(state.follow),
  colorOf: (id) => state.follow[id]?.c || null,
  follow(id, official) {
    if (state.follow[id] || !isArtistId(id)) return;
    const used = Object.values(state.follow).map((f) => f.c);
    const ok = typeof official === 'string' && /^#[0-9a-f]{6}$/i.test(official) ? official.toLowerCase() : null;
    state.follow[id] = { c: pickColor(id, used, ok), at: Date.now() };
    save();
  },
  unfollow(id) {
    delete state.follow[id];
    delete state.hidden[id];
    // con meno di 2 artisti seguiti la barra del filtro non serve: non lasciare l'ultimo artista nascosto
    if (Object.keys(state.follow).length < 2) state.hidden = {};
    save();
  },
  toggle(id, official) {
    if (state.follow[id]) store.unfollow(id);
    else store.follow(id, official);
  },
  setColor(id, color) {
    if (!state.follow[id]) return;
    state.follow[id].c = color;
    save();
  },
  // filtro del calendario: artisti nascosti (restano seguiti)
  isHidden: (id) => Boolean(state.hidden[id]),
  toggleHidden(id) {
    if (state.hidden[id]) delete state.hidden[id];
    else state.hidden[id] = 1;
    save();
  },
  showAll() {
    state.hidden = {};
    save();
  },
  setCalView(v) {
    state.calView = v;
    save();
  },
  // vista del calendario: 'releases' (uscite) o 'occasions' (compleanni e anniversari)
  setCalKind(k) {
    state.calKind = k;
    save();
  },
  // ricorda l'ultima curiosità senza avvisare lo schermo (non serve ridisegnare)
  setLastFact(id) {
    state.lastFact = id;
    write();
  },
  setTheme(theme) {
    state.theme = theme;
    save();
  },
  setLang(lang) {
    state.lang = lang;
    save();
  },
  // promemoria sul telefono (solo app Android)
  setNotify(on) {
    state.notify = Boolean(on);
    save();
  },
  // quando avvisare (giorni prima dell'evento); almeno uno resta acceso
  alarms: () => state.alarms || [0],
  toggleAlarm(n) {
    if (!ALARMS.includes(n)) return;
    const cur = store.alarms();
    const next = cur.includes(n) ? cur.filter((x) => x !== n) : cleanAlarms([...cur, n]);
    if (!next.length) return;
    state.alarms = next;
    save();
  },
  // aspetto del widget (app Android)
  widget: () => state.widget || WIDGET_DEFAULT,
  setWidget(key, value) {
    const next = cleanWidget({ ...store.widget(), [key]: value });
    if (next[key] !== value) return;
    state.widget = next;
    save();
  },
  setSeen(map) {
    state.seen = map;
    state.seenAt = Date.now();
    save();
  },
  exportText() {
    const follow = {};
    for (const [id, f] of Object.entries(state.follow)) follow[id] = { c: f.c };
    return JSON.stringify({ app: 'K-alendar', type: 'choices', v: 3, saved: new Date().toISOString(), follow, theme: state.theme, lang: state.lang, calView: state.calView, calKind: state.calKind, hidden: state.hidden, alarms: store.alarms(), widget: store.widget() }, null, 1);
  },
  // sostituisce le scelte con quelle del file (dopo averle controllate)
  importText(text) {
    const data = parseBackup(text);
    const used = [];
    for (const [id, f] of Object.entries(data.follow)) {
      if (!f.c) f.c = pickColor(id, used);
      used.push(f.c);
    }
    const next = { ...state, hidden: {}, ...data };
    // riparte pulito per "Novità dall'ultima volta" (altrimenti le uscite appena importate sembrano tutte nuove)
    delete next.seen;
    delete next.seenAt;
    state = next;
    save();
    return Object.keys(data.follow).length;
  },
  // artisti che hanno cambiato codice: si seguono con quello nuovo, con lo stesso colore
  remap(moved) {
    const map = remapIds(Object.keys(state.follow), moved);
    const pairs = Object.entries(map);
    if (!pairs.length) return 0;
    for (const [from, to] of pairs) {
      if (!state.follow[to]) state.follow[to] = state.follow[from];
      delete state.follow[from];
      if (state.hidden[from]) state.hidden[to] = 1;
      delete state.hidden[from];
    }
    save();
    return pairs.length;
  },
};
