// Le scelte di chi usa l'app: restano solo su questo telefono o browser (localStorage).
// Niente account, niente server, niente statistiche.

import { pickColor, parseBackup } from './core.js';

const KEY = 'kalendar.v1';
const listeners = new Set();

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data && typeof data.follow === 'object') return { theme: 'auto', lang: 'auto', calView: 'month', hidden: {}, ...data };
  } catch {
    /* dati rovinati: si riparte da zero */
  }
  return { follow: {}, theme: 'auto', lang: 'auto', calView: 'month', hidden: {} };
}

let state = load();

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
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
    if (state.follow[id]) return;
    const used = Object.values(state.follow).map((f) => f.c);
    state.follow[id] = { c: pickColor(id, used, official), at: Date.now() };
    save();
  },
  unfollow(id) {
    delete state.follow[id];
    delete state.hidden[id];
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
    localStorage.setItem(KEY, JSON.stringify(state));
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
  exportText() {
    const follow = {};
    for (const [id, f] of Object.entries(state.follow)) follow[id] = { c: f.c };
    return JSON.stringify({ app: 'K-alendar', type: 'choices', v: 1, saved: new Date().toISOString(), follow, theme: state.theme, lang: state.lang }, null, 1);
  },
  // sostituisce le scelte con quelle del file (dopo averle controllate)
  importText(text) {
    const data = parseBackup(text);
    const used = [];
    for (const [id, f] of Object.entries(data.follow)) {
      if (!f.c) f.c = pickColor(id, used);
      used.push(f.c);
    }
    state = { ...state, ...data };
    save();
    return Object.keys(data.follow).length;
  },
};
