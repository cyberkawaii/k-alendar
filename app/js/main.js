// K-alendar: schermate dell'app.

import { store } from './store.js';
import { t, chooseLang, currentLang } from './i18n.js';
import { GUIDE } from './guide.js';
import { indexCatalog, search, formatPartialDate, sortedMembers, textOn, PALETTE } from './core.js';

export const APP_VERSION = '0.1.0';

const view = document.getElementById('view');
const tabsEl = document.getElementById('tabs');
const sheet = document.getElementById('sheet');
const toastEl = document.getElementById('toast');

let index = null; // catalogo preparato
let catalogError = false;

// ---------- piccoli aiuti

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function initials(name) {
  const clean = name.replace(/\(.*\)/, '').replace(/[.\-_'’!?&]/g, ' ').trim() || name;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length > 1 && /^[A-Za-z0-9]/.test(clean)) return (words[0][0] + words[1][0]).toUpperCase();
  return [...clean].slice(0, 2).join('').toUpperCase();
}

function avatar(id, name, { person = false, button = false } = {}) {
  const color = store.colorOf(id);
  const style = color ? `style="background:${color};color:${textOn(color)}"` : '';
  const cls = `avatar${person ? ' person' : ''}`;
  if (button) return `<button class="${cls}" ${style} data-color="${id}" aria-label="${esc(t('mine.color'))}: ${esc(name)}">${esc(initials(name))}</button>`;
  return `<span class="${cls}" ${style} aria-hidden="true">${esc(initials(name))}</span>`;
}

function followButton(id) {
  const on = store.isFollowed(id);
  return `<button class="follow-btn" data-follow="${id}" aria-pressed="${on}">${on ? '✓ ' + esc(t('following')) : '+ ' + esc(t('follow'))}</button>`;
}

const fmt = (d) => formatPartialDate(d, currentLang());
const precisionNote = (d) => (!d ? '' : d.length === 4 ? t('det.yearOnly') : d.length === 7 ? t('det.monthOnly') : '');

const artistName = (id) => index.catalog.artists[id]?.n || index.personLabel(id);
const isGroup = (id) => Boolean(index.catalog.artists[id]);

function groupSubtitle(id) {
  const a = index.catalog.artists[id];
  const parts = [];
  if (a.ko) parts.push(a.ko);
  if (a.p && index.catalog.artists[a.p]) parts.push(t('kind.subunit', { g: index.catalog.artists[a.p].n }));
  if (a.d) parts.push(a.d.slice(0, 4) + (a.end ? `–${a.end.slice(0, 4)}` : ''));
  return parts.join(' · ');
}

function personSubtitle(id) {
  const p = index.catalog.people[id];
  const parts = [];
  const g = index.mainGroup(id);
  if (g) {
    const current = (index.groupsOf.get(id) || []).some((x) => x.id === g && x.current);
    parts.push(t(current ? 'memberOf' : 'formerMemberOf', { g: index.catalog.artists[g].n }));
  }
  if (p.ko) parts.push(p.ko);
  return parts.join(' · ');
}

// ---------- barra in basso

const ICONS = {
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  mine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  catalog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  guide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
};
const TABS = ['calendar', 'mine', 'catalog', 'guide', 'settings'];

function renderTabs(active) {
  tabsEl.innerHTML = TABS.map(
    (tab) => `<button data-tab="${tab}" ${tab === active ? 'aria-current="page"' : ''}>${ICONS[tab]}<span>${esc(t('tab.' + tab))}</span></button>`,
  ).join('');
}

tabsEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (b) location.hash = b.dataset.tab;
});

// ---------- schermate

function currentTab() {
  const h = location.hash.slice(1);
  return TABS.includes(h) ? h : 'calendar';
}

function render() {
  const tab = currentTab();
  renderTabs(tab);
  ({ calendar: renderCalendar, mine: renderMine, catalog: renderCatalog, guide: renderGuide, settings: renderSettings })[tab]();
}

function needCatalog() {
  if (index) return true;
  view.innerHTML = `<p class="empty">${esc(catalogError ? t('cat.error') : t('cat.loading'))}</p>`;
  return false;
}

function renderCalendar() {
  const n = store.followedIds().length;
  view.innerHTML = `
    <h2>${esc(t('cal.title'))}</h2>
    <div class="card">
      <p>${esc(n ? t('cal.following', { n }) : t('cal.none'))}</p>
      <p class="muted small">${esc(t('cal.soon'))}</p>
      ${n ? '' : `<a class="btn primary" href="#catalog">${esc(t('mine.goCatalog'))}</a>`}
    </div>`;
}

function renderMine() {
  if (!needCatalog()) return;
  const ids = store.followedIds().filter((id) => index.catalog.artists[id] || index.catalog.people[id]);
  if (!ids.length) {
    view.innerHTML = `<h2>${esc(t('mine.title'))}</h2>
      <div class="empty"><p>${esc(t('mine.empty'))}</p><a class="btn primary" href="#catalog">${esc(t('mine.goCatalog'))}</a></div>`;
    return;
  }
  const byName = (a, b) => artistName(a).localeCompare(artistName(b), 'en', { sensitivity: 'base' });
  const groups = ids.filter(isGroup).sort(byName);
  const people = ids.filter((id) => !isGroup(id)).sort(byName);
  const row = (id) => `
    <li class="row">
      ${avatar(id, artistName(id), { person: !isGroup(id), button: true })}
      <button class="row-main" data-open="${id}">
        <div class="row-title">${esc(artistName(id))}</div>
        <div class="row-sub">${esc(isGroup(id) ? groupSubtitle(id) : personSubtitle(id))}</div>
      </button>
      <button class="btn small danger" data-unfollow="${id}">${esc(t('mine.remove'))}</button>
    </li>`;
  view.innerHTML = `
    <h2>${esc(t('mine.title'))}</h2>
    ${groups.length ? `<h3>${esc(t('mine.groups'))}</h3><ul class="list card">${groups.map(row).join('')}</ul>` : ''}
    ${people.length ? `<h3>${esc(t('mine.people'))}</h3><ul class="list card">${people.map(row).join('')}</ul>` : ''}`;
}

const catState = { query: '', kind: 'all', limit: 60 };

function renderCatalog() {
  if (!needCatalog()) return;
  view.innerHTML = `
    <h2>${esc(t('cat.title'))}</h2>
    <input class="search" type="search" id="q" placeholder="${esc(t('cat.search'))}" value="${esc(catState.query)}" autocomplete="off" aria-label="${esc(t('cat.search'))}">
    <div class="chips" role="group">
      ${['all', 'group', 'person']
        .map((k) => `<button class="chip" data-kind="${k}" aria-pressed="${catState.kind === k}">${esc(t({ all: 'cat.all', group: 'cat.groups', person: 'cat.solo' }[k]))}</button>`)
        .join('')}
    </div>
    <p class="muted small" id="count"></p>
    <ul class="list card" id="results"></ul>
    <div id="more"></div>`;
  const q = view.querySelector('#q');
  q.addEventListener('input', () => {
    catState.query = q.value;
    catState.limit = 60;
    renderResults();
  });
  renderResults();
}

function renderResults() {
  const results = search(index, catState.query, catState.kind);
  const shown = results.slice(0, catState.limit);
  view.querySelector('#count').textContent = t('cat.count', { n: results.length });
  const list = view.querySelector('#results');
  list.hidden = !shown.length;
  list.innerHTML = shown
    .map((e) => {
      const person = e.kind === 'person';
      let sub = person ? personSubtitle(e.id) : groupSubtitle(e.id);
      if (e.score === 1) sub = t('cat.memberMatch') + (sub ? ' · ' + sub : '');
      return `<li class="row">
        ${avatar(e.id, e.name, { person })}
        <button class="row-main" data-open="${e.id}">
          <div class="row-title">${esc(e.name)}</div>
          <div class="row-sub">${esc(sub)}</div>
        </button>
        ${followButton(e.id)}
      </li>`;
    })
    .join('');
  view.querySelector('#more').innerHTML = !results.length
    ? `<p class="empty">${esc(t('cat.noResults'))}</p>`
    : results.length > shown.length
      ? `<div style="text-align:center;margin-top:12px"><button class="btn" data-more>${esc(t('cat.more'))}</button></div>`
      : '';
}

function renderGuide() {
  const sections = GUIDE[currentLang()] || GUIDE.en;
  // il testo della guida è scritto da noi (guide.js), non arriva da fuori: si può usare l'HTML
  view.innerHTML = `<h2>${esc(t('tab.guide'))}</h2><div class="guide">${sections
    .map((s) => `<section class="card"><h3>${esc(s.h)}</h3>${s.p.map((p) => `<p>${p}</p>`).join('')}</section>`)
    .join('')}</div>`;
}

function renderSettings() {
  const s = store.get();
  const seg = (name, options, value) =>
    `<div class="segmented" role="group">${options
      .map(([v, label]) => `<button data-set="${name}" data-value="${v}" aria-pressed="${value === v}">${esc(label)}</button>`)
      .join('')}</div>`;
  const generated = index?.catalog.generated;
  view.innerHTML = `
    <h2>${esc(t('set.title'))}</h2>
    <div class="card">
      <div class="setting"><span class="setting-label">${esc(t('set.lang'))}</span>
        ${seg('lang', [['auto', t('set.auto')], ['it', 'Italiano'], ['en', 'English']], s.lang)}</div>
      <div class="setting"><span class="setting-label">${esc(t('set.theme'))}</span>
        ${seg('theme', [['auto', t('set.auto')], ['light', t('set.light')], ['dark', t('set.dark')]], s.theme)}</div>
    </div>
    <div class="card">
      <div class="setting"><span class="setting-label">${esc(t('set.backup'))}</span>
        <span class="muted small">${esc(t('set.backupHelp'))}</span>
        <div class="btn-row">
          <button class="btn" data-export>${esc(t('set.export'))}</button>
          <button class="btn" data-import>${esc(t('set.import'))}</button>
          <input type="file" id="importFile" accept="application/json,.json" hidden>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="setting"><span class="setting-label">${esc(t('set.data'))}</span>
        ${generated ? `<span>${esc(t('set.catalogDate', { d: new Date(generated).toLocaleString(currentLang(), { dateStyle: 'long', timeStyle: 'short' }) }))}</span>` : ''}
        <span class="muted small">${esc(t('set.catalogSource'))}</span>
        <span class="muted small">${esc(t('set.privacy'))}</span>
        <span class="muted small">${esc(t('set.version', { v: APP_VERSION }))}</span>
      </div>
    </div>`;
  view.querySelector('#importFile').addEventListener('change', importFile);
}

// ---------- schede di dettaglio

function openSheet(html) {
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
}

function colorSection(id) {
  if (!store.isFollowed(id)) return '';
  const current = store.colorOf(id);
  return `<h3>${esc(t('det.color'))}</h3>
    <div class="swatches">
      ${PALETTE.map((c) => `<button class="swatch" style="background:${c}" data-swatch="${id}" data-value="${c}" aria-pressed="${c === current}" aria-label="${c}"></button>`).join('')}
      <input type="color" class="swatch-custom" data-custom="${id}" value="${current}" aria-label="${esc(t('det.color'))}">
    </div>`;
}

function sourceLine(id, item) {
  const fixed = item.src ? [...new Set(Object.values(item.src))] : [];
  return `<p class="note">${esc(t('det.source'))}: <a href="https://www.wikidata.org/wiki/${id}" target="_blank" rel="noopener">${esc(t('det.sourceData'))}</a>
    ${item.mb ? ` · <a href="https://musicbrainz.org/artist/${esc(item.mb)}" target="_blank" rel="noopener">MusicBrainz</a>` : ''}
    ${fixed.map((u) => ` · <a href="${esc(u)}" target="_blank" rel="noopener">${esc(t('det.fixedBy'))}</a>`).join('')}</p>`;
}

function dateFact(label, d) {
  if (!d) return '';
  const note = precisionNote(d);
  return `<dt>${esc(label)}</dt><dd>${esc(fmt(d))}${note ? ` <span class="note">(${esc(note)})</span>` : ''}</dd>`;
}

function openDetail(id) {
  if (isGroup(id)) openGroup(id);
  else if (index.catalog.people[id]) openPerson(id);
}

function sheetHead(id, name, person) {
  return `<div class="sheet-head">
      ${avatar(id, name, { person })}
      <h2 style="flex:1;min-width:0">${esc(name)}</h2>
      ${followButton(id)}
      <button class="icon-btn" data-close aria-label="${esc(t('det.close'))}">✕</button>
    </div>`;
}

function memberRow(m) {
  const label = index.personLabel(m.id);
  const sub = [m.person.ko, m.person.b ? `${t('det.birth')}: ${fmt(m.person.b)}` : '', m.end && m.end !== '?' ? t('det.left', { d: fmt(m.end) }) : '']
    .filter(Boolean)
    .join(' · ');
  const on = store.isFollowed(m.id);
  return `<li class="row">
    ${avatar(m.id, label, { person: true })}
    <button class="row-main" data-open="${m.id}">
      <div class="row-title">${esc(label)}</div>
      <div class="row-sub">${esc(sub)}</div>
    </button>
    <button class="star" data-follow="${m.id}" aria-pressed="${on}" title="${esc(t('det.followMember'))}" aria-label="${esc(t('det.followMember'))}: ${esc(label)}">${on ? '★' : '☆'}</button>
  </li>`;
}

function openGroup(id) {
  const a = index.catalog.artists[id];
  const members = sortedMembers(index.catalog, a);
  const current = members.filter((m) => m.current);
  const former = members.filter((m) => !m.current);
  const subs = (index.subunits.get(id) || []).filter((s) => index.catalog.artists[s]);
  const parent = a.p && index.catalog.artists[a.p];
  openSheet(`
    ${sheetHead(id, a.n, false)}
    <div class="sheet-body" data-sheet="${id}">
      <dl class="facts">
        ${a.ko ? `<dt>한국어</dt><dd>${esc(a.ko)}</dd>` : ''}
        ${parent ? `<dt>${esc(t('kind.group'))}</dt><dd><a href="#" data-open="${a.p}">${esc(t('kind.subunit', { g: parent.n }))}</a></dd>` : ''}
        ${dateFact(t('det.debut'), a.d)}
        ${dateFact(t('det.disbanded'), a.end)}
      </dl>
      ${colorSection(id)}
      ${current.length ? `<h3>${esc(t('det.members'))}</h3><ul class="list">${current.map(memberRow).join('')}</ul>` : ''}
      ${former.length ? `<h3>${esc(t('det.former'))}</h3><ul class="list">${former.map(memberRow).join('')}</ul>` : ''}
      ${subs.length ? `<h3>${esc(t('det.subunits'))}</h3><ul class="list">${subs
        .map((s) => `<li class="row">${avatar(s, index.catalog.artists[s].n)}<button class="row-main" data-open="${s}"><div class="row-title">${esc(index.catalog.artists[s].n)}</div><div class="row-sub">${esc(groupSubtitle(s))}</div></button>${followButton(s)}</li>`)
        .join('')}</ul>` : ''}
      ${sourceLine(id, a)}
    </div>`);
}

function openPerson(id) {
  const p = index.catalog.people[id];
  const label = index.personLabel(id);
  const groups = index.groupsOf.get(id) || [];
  openSheet(`
    ${sheetHead(id, label, true)}
    <div class="sheet-body" data-sheet="${id}">
      <dl class="facts">
        ${p.ko ? `<dt>한국어</dt><dd>${esc(p.ko)}</dd>` : ''}
        ${p.full ? `<dt>${esc(t('det.realName'))}</dt><dd>${esc(p.full)}</dd>` : ''}
        ${dateFact(t('det.birth'), p.b)}
      </dl>
      ${colorSection(id)}
      ${groups.length ? `<h3>${esc(t('det.groups'))}</h3><ul class="list">${groups
        .map((g) => {
          const ga = index.catalog.artists[g.id];
          return `<li class="row">${avatar(g.id, ga.n)}<button class="row-main" data-open="${g.id}"><div class="row-title">${esc(ga.n)}</div><div class="row-sub">${esc(t(g.current ? 'memberOf' : 'formerMemberOf', { g: ga.n }))}</div></button>${followButton(g.id)}</li>`;
        })
        .join('')}</ul>` : ''}
      ${sourceLine(id, p)}
    </div>`);
}

function refreshSheet() {
  const body = sheet.querySelector('[data-sheet]');
  if (!sheet.open || !body) return;
  if (body.dataset.mode === 'color') openColorPicker(body.dataset.sheet);
  else openDetail(body.dataset.sheet);
}

function openColorPicker(id) {
  openSheet(`${sheetHead(id, artistName(id), !isGroup(id))}<div class="sheet-body" data-sheet="${id}" data-mode="color">${colorSection(id)}</div>`);
}

// ---------- azioni (un solo ascoltatore per tutta la pagina)

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-follow],[data-unfollow],[data-open],[data-close],[data-kind],[data-more],[data-set],[data-export],[data-import],[data-swatch],[data-color]');
  if (!el) {
    if (e.target === sheet) sheet.close(); // tocco fuori dalla scheda
    return;
  }
  const d = el.dataset;
  if (d.follow) {
    store.toggle(d.follow);
    toast(`${artistName(d.follow)}: ${store.isFollowed(d.follow) ? t('following') : t('mine.remove')}`);
  } else if (d.unfollow) store.unfollow(d.unfollow);
  else if (d.open) {
    e.preventDefault();
    openDetail(d.open);
  } else if ('close' in d) sheet.close();
  else if (d.kind) {
    catState.kind = d.kind;
    catState.limit = 60;
    view.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === d.kind));
    renderResults();
  } else if ('more' in d) {
    catState.limit += 100;
    renderResults();
  } else if (d.set === 'theme') store.setTheme(d.value);
  else if (d.set === 'lang') store.setLang(d.value);
  else if ('export' in d) exportChoices();
  else if ('import' in d) view.querySelector('#importFile').click();
  else if (d.swatch) store.setColor(d.swatch, d.value);
  else if (d.color) openColorPicker(d.color);
});

document.addEventListener('change', (e) => {
  if (e.target.dataset?.custom) store.setColor(e.target.dataset.custom, e.target.value.toLowerCase());
});

function exportChoices() {
  const blob = new Blob([store.exportText()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `k-alendar-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importFile(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (store.followedIds().length && !confirm(t('set.importConfirm'))) return;
  try {
    const n = store.importText(await file.text());
    toast(t('set.imported', { n }));
  } catch {
    toast(t('set.importError'));
  }
}

// ---------- tema, lingua e avvio

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

let lastLang = null;
store.onChange((s) => {
  applyTheme(s.theme);
  chooseLang(s.lang);
  const tab = currentTab();
  // nel catalogo si aggiorna solo l'elenco, così la casella di ricerca non perde il cursore
  if (tab === 'catalog' && index && lastLang === currentLang()) renderResults();
  else render();
  lastLang = currentLang();
  refreshSheet();
});

window.addEventListener('hashchange', () => {
  if (sheet.open) sheet.close();
  render();
  view.focus({ preventScroll: true });
  scrollTo(0, 0);
});

async function loadCatalog() {
  try {
    const res = await fetch('data/catalog.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    index = indexCatalog(await res.json());
  } catch (err) {
    console.error('Catalogo non caricato', err);
    catalogError = true;
  }
  render();
}

applyTheme(store.get().theme);
lastLang = chooseLang(store.get().lang);
render();
loadCatalog();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
