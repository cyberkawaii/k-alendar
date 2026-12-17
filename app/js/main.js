// K-alendar: schermate dell'app.

import { store } from './store.js';
import { t, chooseLang, currentLang } from './i18n.js';
import { GUIDE } from './guide.js';
import { eventsInRange, inCalKind, visible, colorFor, monthGrid, todayIn, addDays, parseYmd, userTimeZone, staleSources } from './events.js';
import { buildFacts, pickFact } from './facts.js';
import { buildReminders, buildIcs, eventUtc, ALARMS } from './reminders.js';
import { buildReport, shareText } from './reports.js';
import { eventTitle, eventSub, EV_ICON } from './labels.js';
import { WIDGET_STYLES, WIDGET_OPTIONS, widgetColors, SIZE_SCALE, RADIUS_DP } from './widget-style.js';
import { indexCatalog, search, recommend, newerVersion, byNameOrder, formatPartialDate, sortedMembers, textOn, PALETTE, PALETTE as P, hash, hasHangul, romanize, isArtistId } from './core.js';

export const APP_VERSION = '0.13.0';

const view = document.getElementById('view');
const tabsEl = document.getElementById('tabs');
const sheet = document.getElementById('sheet');
const toastEl = document.getElementById('toast');

let index = null; // catalogo preparato
let photos = {}; // foto con autore e licenza (data/photos.json)
let eventsData = { sources: {}, events: [], facts: [] }; // uscite dalle fonti (data/events.json)
const TZ = userTimeZone();
let catalogError = false;

// ---------- piccoli aiuti

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

function initials(name) {
  const clean = name.replace(/\(.*\)/, '').replace(/[.\-_'’!?&]/g, ' ').trim() || name;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length > 1 && /^[A-Za-z0-9]/.test(clean)) return (words[0][0] + words[1][0]).toUpperCase();
  return [...clean].slice(0, 2).join('').toUpperCase();
}

// colore "di riserva" per chi non è seguito: sempre lo stesso per lo stesso artista
const tintOf = (id) => store.colorOf(id) || P[hash(id) % P.length];

/**
 * Foto (se c'è una foto libera) oppure iniziali colorate.
 * size: sm | md | xl | tile;  round: per le persone;  ring: bordo col colore dell'artista seguito
 */
function ph(id, name, { size = 'sm', round = false, ring = false, button = false, label = '' } = {}) {
  const photo = photos[id];
  const color = store.colorOf(id);
  const tint = tintOf(id);
  const cls = ['ph', size === 'tile' ? 'tile-media' : `ph-${size}`, round && 'round', ring && color && 'ring', !photo && 'no-photo'].filter(Boolean).join(' ');
  const vars = [`--ring:${color || 'transparent'}`];
  if (!photo) {
    if (color) vars.push(`--ph-bg:${color}`, `--ph-fg:${textOn(color)}`);
    else vars.push(`--ph-bg:color-mix(in srgb, ${tint} 20%, var(--surface-2))`, `--ph-fg:${tint}`);
  }
  // foto dei gruppi nelle schede grandi: intera (nessun membro tagliato), con lo sfondo sfocato ai lati
  const whole = photo && size === 'tile' && Boolean(index?.catalog.artists[id]);
  const inner = !photo
    ? esc(initials(name))
    : whole
      ? `<span class="ph-blur" style="background-image:url('img/${esc(photo.f)}')"></span><img class="whole" src="img/${esc(photo.f)}" alt="" loading="lazy" decoding="async">`
      : `<img src="img/${esc(photo.f)}" alt="" loading="lazy" decoding="async">`;
  if (button) return `<button class="${cls}" style="${vars.join(';')}" data-color="${id}" aria-label="${esc(label)}">${inner}</button>`;
  return `<span class="${cls}" style="${vars.join(';')}" aria-hidden="true">${inner}</span>`;
}

function followButton(id) {
  const on = store.isFollowed(id);
  return `<button class="follow-btn" data-follow="${id}" aria-pressed="${on}">${on ? '✓ ' + esc(t('following')) : '+ ' + esc(t('follow'))}</button>`;
}

const fmt = (d) => formatPartialDate(d, currentLang());
const precisionNote = (d) => (!d ? '' : d.length === 4 ? t('det.yearOnly') : d.length === 7 ? t('det.monthOnly') : '');

// Un artista o una persona del catalogo, dal codice.
const itemOf = (id) => index.catalog.artists[id] || index.catalog.people[id];
const fmtStamp = (d) => new Date(d).toLocaleString(currentLang(), { dateStyle: 'long', timeStyle: 'short' });
const artistName = (id) => index.catalog.artists[id]?.n || index.personLabel(id);
const isGroup = (id) => Boolean(index.catalog.artists[id]);

function groupSubtitle(id) {
  const a = index.catalog.artists[id];
  const parts = [];
  if (hasHangul(a.n)) parts.push(romanize(a.n));
  if (a.p && index.catalog.artists[a.p]) parts.push(t('kind.subunit', { g: index.catalog.artists[a.p].n }));
  else if (a.ko) parts.push(a.ko);
  if (a.d) parts.push(a.d.slice(0, 4) + (a.end ? `–${a.end.slice(0, 4)}` : ''));
  return parts.join(' · ');
}

function personSubtitle(id) {
  const p = index.catalog.people[id];
  const g = index.mainGroup(id);
  const rom = hasHangul(p.n) ? `${romanize(p.n)} · ` : '';
  if (g) {
    const current = (index.groupsOf.get(id) || []).some((x) => x.id === g && x.current);
    return rom + t(current ? 'memberOf' : 'formerMemberOf', { g: index.catalog.artists[g].n });
  }
  return [t('kind.solo'), p.ko].filter(Boolean).join(' · ');
}

// ---------- barra in basso

const ICONS = {
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  mine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-9.2-9.3C1.7 7.4 4 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.1 0 5.4 2.9 4.3 6.2C19.5 15.4 12 20 12 20z"/></svg>',
  catalog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  guide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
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

const title = (text) => `<h2 class="page-title">${esc(text)}</h2>`;

// ---------- calendario

const UI_ICONS = {
  disc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.2 6.2L20 11.5l-5.8 2.3L12 20l-2.2-6.2L4 11.5l5.8-2.3z"/></svg>',
  cake: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6zM12 12V8M4 16c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5M12 5.2c.8-.9 1.2-1.7 0-2.7-1.2 1-.8 1.8 0 2.7z"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 14.9 8.9 21.4 9.8 16.7 14.4 17.8 20.8 12 17.7 6.2 20.8 7.3 14.4 2.6 9.8 9.1 8.9 12 3"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M9 9v11M15 9v11"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="3" y="4" width="18" height="4" rx="1.5"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
  sub: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M12 14v4M10 16h4"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="M21 15l-5-5-7 7"/></svg>',
  headphones: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2" y="14" width="4" height="6" rx="2"/><rect x="18" y="14" width="4" height="6" rx="2"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h12l-2.2 4.5L17 13H5"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3L2.5 19.5a1.5 1.5 0 0 0 1.3 2.25h16.4a1.5 1.5 0 0 0 1.3-2.25L12 3z"/><path d="M12 10v4.5M12 18h.01"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
};
const evSvg = (type) => ({ birthday: UI_ICONS.cake, debutAnniversary: UI_ICONS.spark, releaseAnniversary: UI_ICONS.disc, release: UI_ICONS.disc, debut: UI_ICONS.star }[type] || UI_ICONS.disc);

const calState = { y: null, m: null, selected: null, filterOpen: false };
let currentFact = null;

function weekStart() {
  return /^(en-us|en-ca|ja|ko|pt-br|he)/i.test(navigator.language || '') ? 0 : 1;
}

function factCard() {
  const ids = store.followedIds();
  if (!index || !ids.length) return '';
  const facts = buildFacts({ catalog: index.catalog, followedIds: ids, extra: eventsData.facts || [] });
  if (!facts.length) return '';
  if (!currentFact || !facts.some((f) => f.id === currentFact.id)) {
    currentFact = pickFact(facts, store.get().lastFact);
    store.setLastFact(currentFact.id);
  }
  const f = currentFact;
  const name = artistName(f.artist);
  return `<div class="card fact-card">
      ${ph(f.artist, name, { size: 'md', round: !isGroup(f.artist) })}
      <div class="fact-body">
        <div class="fact-kicker">${esc(t('fact.title'))}</div>
        <p class="fact-text">${esc(f.text)}</p>
        <div class="fact-actions">
          ${facts.length > 1 ? `<button class="btn small" data-nextfact>${esc(t('fact.next'))}</button>` : ''}
          ${f.src ? `<a class="btn small" href="${esc(f.src.url)}" target="_blank" rel="noopener">${esc(t('fact.more'))} ↗</a>` : ''}
        </div>
        ${f.src ? `<div class="credit" style="margin-top:8px">${esc(t('fact.from', { s: f.src.name }))}</div>` : ''}
      </div>
    </div>`;
}

// ---------- novità dall'ultima volta
// Si ricordano (solo su questo telefono) le prossime uscite già viste, con la loro data. All'apertura si
// mostra cosa è nuovo: uscite annunciate, giorno arrivato per una data che aveva solo il mese, data cambiata.
// Gli artisti appena aggiunti non contano: le loro uscite non sono "novità".

function releaseMap() {
  const today = todayIn(TZ);
  const { dated, undated } = eventsInRange({ catalog: index.catalog, followedIds: store.followedIds(), releases: eventsData.events || [], from: today, to: addDays(today, 395), tz: TZ });
  const map = new Map();
  for (const e of [...dated, ...undated]) if (inCalKind(e, 'releases') && e.type !== 'releaseAnniversary') map.set(e.key, e);
  return map;
}
const releaseDay = (e) => e.month || e.date;

function newsItems() {
  const { seen, seenAt } = store.get();
  if (!seen) return [];
  const follow = store.get().follow;
  const old = (e) => (e.via || []).some((v) => follow[v] && (!follow[v].at || follow[v].at <= seenAt));
  const out = [];
  for (const e of releaseMap().values()) {
    if (!old(e)) continue;
    const before = seen[e.key];
    const now = releaseDay(e);
    if (!before) out.push({ e, why: 'new' });
    else if (before.length === 7 && now.length === 10) out.push({ e, why: 'dated' });
    else if (before !== now) out.push({ e, why: 'moved' });
  }
  return out;
}

function markNewsSeen() {
  const map = {};
  for (const [k, e] of releaseMap()) map[k] = releaseDay(e);
  store.setSeen(map);
}

function newsCard() {
  if (!store.get().seen) {
    // prima volta: si ricorda cosa c'è, senza mostrare niente
    if ((eventsData.events || []).length) setTimeout(markNewsSeen, 0);
    return '';
  }
  const items = newsItems();
  if (!items.length) return '';
  for (const { e } of items) lastEvents.set(e.key, e);
  return `<h3 class="h-ico">${UI_ICONS.spark}<span>${esc(t('news.title'))}</span></h3>
    <div class="card ev-list news-list">
      ${items.map(({ e, why }) => eventRow(e, { showDate: true, note: t(`news.${why}`) })).join('')}
      <div class="btn-row" style="padding:8px"><button class="btn small" data-newsok>${esc(t('news.ok'))}</button></div>
    </div>`;
}

function filterChips() {
  const ids = store.followedIds().filter((id) => itemOf(id));
  const hidden = store.get().hidden;
  const anyHidden = ids.some((id) => hidden[id]);
  if (ids.length < 2 && !anyHidden) return '';
  return `<div class="filter-row" role="group" aria-label="${esc(t('cal.filter'))}">
      <button class="fchip" data-showall aria-pressed="${!anyHidden}">${esc(t('cal.all'))}</button>
      ${ids
        .sort((a, b) => byNameOrder(artistName(a), artistName(b)))
        .map((id) => `<button class="fchip" data-hide="${id}" aria-pressed="${!hidden[id]}" style="--c:${store.colorOf(id)}">${ph(id, artistName(id), { size: 'xs', round: !isGroup(id) })}<span>${esc(artistName(id))}</span></button>`)
        .join('')}
    </div>`;
}

function evMainId(ev) {
  return ev.person || ev.artist || (ev.artists || [])[0];
}

const labelCtx = () => ({ t, name: artistName, personLabel: index.personLabel, isGroup });
const evTitle = (ev) => eventTitle(ev, labelCtx());
const evSub = (ev) => eventSub(ev, labelCtx());

function statusBadge(ev) {
  if (!ev.status || ev.type === 'birthday' || ev.type === 'debutAnniversary' || ev.type === 'releaseAnniversary') return '';
  return `<span class="status status-${esc(ev.status)}">${esc(t(`status.${ev.status}`))}</span>`;
}

function eventRow(ev, { showDate = false, note = '' } = {}) {
  const hidden = store.get().hidden;
  const color = colorFor(ev, (id) => store.colorOf(id), hidden) || 'var(--accent)';
  const main = evMainId(ev);
  const known = main && itemOf(main);
  return `<button class="ev" data-event="${esc(ev.key)}" style="--c:${color}">
      ${known ? ph(main, artistName(main), { size: 'sm', round: !isGroup(main) }) : `<span class="ph ph-sm">${evSvg(ev.type)}</span>`}
      <span class="ev-main">
        <span class="ev-title"><span class="ev-ico" aria-hidden="true">${evSvg(ev.type)}</span>${esc(evTitle(ev))}</span>
        <span class="ev-sub">${esc([showDate ? fmt(ev.month || ev.date) : '', evSub(ev)].filter(Boolean).join(' · '))}</span>
      </span>
      ${note ? `<span class="status status-new">${esc(note)}</span>` : statusBadge(ev)}
    </button>`;
}

let lastEvents = new Map(); // chiave -> evento, per aprire la scheda

const calKind = () => (store.get().calKind === 'occasions' ? 'occasions' : 'releases');

function collect(from, to) {
  const { dated, undated } = eventsInRange({ catalog: index.catalog, followedIds: store.followedIds(), releases: eventsData.events || [], from, to, tz: TZ });
  const hidden = store.get().hidden;
  const kind = calKind();
  const d = dated.filter((e) => visible(e, hidden) && inCalKind(e, kind));
  const u = undated.filter((e) => visible(e, hidden) && inCalKind(e, kind));
  for (const e of [...d, ...u]) lastEvents.set(e.key, e);
  return { dated: d, undated: u };
}

function dayLabel(date, today) {
  if (date === today) return t('cal.today');
  if (date === addDays(today, 1)) return t('cal.tomorrow');
  const { y, m, d } = parseYmd(date);
  return new Intl.DateTimeFormat(currentLang(), { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, m - 1, d)));
}

function undatedBlock(list) {
  if (!list.length) return '';
  return `<h3>${esc(t('cal.undated'))}</h3>
    <p class="muted small" style="margin-top:-4px">${esc(t('cal.undatedNote'))}</p>
    <div class="card ev-list">${list.map(eventRow).join('')}</div>`;
}

function renderCalendar() {
  const ids = index ? store.followedIds().filter((id) => itemOf(id)) : [];
  if (!ids.length || !index) {
    view.innerHTML = `${title(t('cal.title'))}
      <div class="card hero-card">
        <p style="font-size:1.15rem;font-weight:800">${esc(index ? t('cal.none') : t('cat.loading'))}</p>
        ${index ? `<a class="btn" href="#catalog">${esc(t('mine.goCatalog'))}</a>` : ''}
      </div>`;
    return;
  }
  lastEvents = new Map();
  const today = todayIn(TZ);
  if (!calState.y) {
    const p = parseYmd(today);
    calState.y = p.y;
    calState.m = p.m;
    calState.selected = today;
  }
  const news = newsCard();
  const v = store.get().calView === 'list' ? 'list' : 'month';
  const stale = staleSources(eventsData.sources);
  const hidden = store.get().hidden;
  const visibleCount = ids.filter((id) => !hidden[id]).length;
  const anyHidden = visibleCount < ids.length;
  const allHidden = visibleCount === 0;
  const canFilter = ids.length >= 2 || anyHidden;
  const showFilter = canFilter && (calState.filterOpen || anyHidden);
  const monthLabel = new Intl.DateTimeFormat(currentLang(), { timeZone: 'UTC', month: 'long' }).format(new Date(Date.UTC(calState.y, calState.m - 1, 1)));
  const isAtToday = today.slice(0, 7) === `${calState.y}-${String(calState.m).padStart(2, '0')}` && (!calState.selected || calState.selected === today);
  view.innerHTML = `
    <div class="cal-head">
      <h2 class="cal-head-title">${v === 'month' ? `${esc(monthLabel)}<span class="cal-year">${calState.y}</span>` : esc(t('cal.list'))}</h2>
      <div class="cal-head-actions">
        <button class="cal-pill" data-calview="${v === 'list' ? 'month' : 'list'}">${v === 'list' ? UI_ICONS.grid : UI_ICONS.list}<span>${esc(v === 'list' ? t('cal.month') : t('cal.listShort'))}</span></button>
        ${canFilter ? `<button class="cal-pill icon-only" data-togglefilter aria-pressed="${showFilter}" aria-label="${esc(t('cal.filter'))}">${UI_ICONS.filter}${anyHidden ? `<span class="cal-fcount">${visibleCount}/${ids.length}</span>` : ''}</button>` : ''}
      </div>
    </div>
    ${news}
    ${factCard()}
    ${stale.map((s) => `<div class="banner">${UI_ICONS.alert}<span>${esc(t('cal.stale', { name: s.name, d: new Date(s.lastOk).toLocaleDateString(currentLang(), { dateStyle: 'long' }) }))}</span></div>`).join('')}
    <div class="cal-utabs" role="group" aria-label="${esc(t('cal.kind'))}">
      <button class="cal-utab" data-calkind="releases" aria-pressed="${calKind() === 'releases'}">${UI_ICONS.disc}<span>${esc(t('cal.releases'))}</span></button>
      <button class="cal-utab" data-calkind="occasions" aria-pressed="${calKind() === 'occasions'}">${UI_ICONS.spark}<span>${esc(t('cal.occasions'))}</span></button>
      ${v === 'month' ? `<div class="cal-nav">
        ${isAtToday ? '' : `<button class="btn small today-btn" data-gotoday>${esc(t('cal.today'))}</button>`}
        <button class="icon-round" data-month="-1" aria-label="${esc(t('cal.prev'))}">‹</button>
        <button class="icon-round" data-month="1" aria-label="${esc(t('cal.next'))}">›</button>
      </div>` : ''}
    </div>
    ${showFilter ? filterChips() : ''}
    ${allHidden ? `<div class="empty"><p>${esc(t('cal.allHidden'))}</p><button class="btn small" data-showall>${esc(t('cal.all'))}</button></div>` : '<div id="calbody"></div>'}
    ${(eventsData.events || []).length || calKind() === 'occasions' ? '' : `<p class="muted small info-note">${UI_ICONS.info}<span>${esc(t('cal.releasesSoon'))}</span></p>`}
    ${calKind() === 'releases' && !allHidden ? `<div class="cal-past-wrap"><button class="btn small" data-past>${UI_ICONS.archive}<span>${esc(t('cal.past'))}</span></button></div>` : ''}`;
  if (allHidden) return;
  if (v === 'list') renderList(today);
  else renderMonth(today);
}

function renderList(today) {
  const to = addDays(today, 29);
  const { dated, undated } = collect(today, to);
  const body = view.querySelector('#calbody');
  if (!dated.length && !undated.length) {
    body.innerHTML = `<div class="empty"><div class="empty-art">${ICONS.calendar}</div><p>${esc(t(calKind() === 'occasions' ? 'cal.noOccasions' : 'cal.noEvents'))}</p></div>`;
    return;
  }
  const byDay = new Map();
  for (const e of dated) byDay.set(e.date, [...(byDay.get(e.date) || []), e]);
  body.innerHTML =
    [...byDay]
      .map(([date, list]) => `<h3 class="${date === today ? 'is-today' : ''}">${esc(dayLabel(date, today))}</h3><div class="card ev-list">${list.map(eventRow).join('')}</div>`)
      .join('') + undatedBlock(undated);
}

function renderMonth(today) {
  if (!calState.y) {
    const p = parseYmd(today);
    calState.y = p.y;
    calState.m = p.m;
    calState.selected = today;
  }
  const { y, m } = calState;
  const days = monthGrid(y, m, weekStart());
  const { dated, undated } = collect(days[0], days[days.length - 1]);
  const byDay = new Map();
  for (const e of dated) byDay.set(e.date, [...(byDay.get(e.date) || []), e]);
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(currentLang(), { timeZone: 'UTC', weekday: 'narrow' }).format(new Date(Date.UTC(2024, 0, 7 + weekStart() + i))),
  );
  const hidden = store.get().hidden;
  const monthKey = `${y}-${String(m).padStart(2, '0')}`;
  if (!calState.selected || parseYmd(calState.selected).m !== m) calState.selected = today.slice(0, 7) === monthKey ? today : `${monthKey}-01`;
  const sel = calState.selected;
  const selEvents = byDay.get(sel) || [];
  // agenda continua: mostra subito anche i prossimi giorni con eventi del mese, così non resta una pagina vuota
  const nextDays = [...byDay.entries()]
    .filter(([date]) => date > sel && date.startsWith(monthKey))
    .slice(0, selEvents.length ? 1 : 2);
  view.querySelector('#calbody').innerHTML = `
    <div class="month-open">
      <div class="wd">${weekdays.map((w) => `<span>${esc(w)}</span>`).join('')}</div>
      <div class="days">
        ${days
          .map((d) => {
            const list = byDay.get(d) || [];
            const other = parseYmd(d).m !== m;
            const dots = list
              .slice(0, 3)
              .map((e) => `<i style="background:${colorFor(e, (id) => store.colorOf(id), hidden) || 'var(--accent)'}"></i>`)
              .join('');
            return `<button class="day${other ? ' other' : ''}${d === today ? ' today' : ''}${d === sel ? ' sel' : ''}" data-day="${d}" aria-label="${esc(dayLabel(d, today))}${list.length ? ` · ${list.length}` : ''}">
              <span class="num">${parseYmd(d).d}</span><span class="dots">${dots}</span></button>`;
          })
          .join('')}
      </div>
    </div>
    <h3 class="${sel === today ? 'is-today' : ''}">${esc(dayLabel(sel, today))}</h3>
    ${selEvents.length ? `<div class="card ev-list">${selEvents.map(eventRow).join('')}</div>` : `<p class="muted small">${esc(t('cal.noDayEvents'))}</p>`}
    ${nextDays.map(([date, list]) => `<h3 class="${date === today ? 'is-today' : ''}">${esc(dayLabel(date, today))}</h3><div class="card ev-list">${list.map(eventRow).join('')}</div>`).join('')}
    ${undatedBlock(undated.filter((e) => e.month === monthKey))}`;
}

let activeEvent = null;
let cardStyle = 'grad';

function eventCountdown(ev) {
  if (!ev.date || ev.month) return null;
  const a = parseYmd(todayIn(TZ));
  const b = parseYmd(ev.date);
  const diff = Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  if (diff === 0) return { text: t('ev.cdToday'), past: false };
  if (diff === 1) return { text: t('ev.cdTomorrow'), past: false };
  if (diff > 1) return { text: t('ev.cdIn', { n: diff }), past: false };
  if (diff === -1) return { text: t('ev.cdYesterday'), past: true };
  return { text: t('ev.cdAgo', { n: -diff }), past: true };
}

function openEvent(key, opts = {}) {
  const ev = lastEvents.get(key) || (activeEvent?.key === key ? activeEvent : null);
  if (!ev) return;
  activeEvent = ev;
  const main = evMainId(ev);
  const known = main && itemOf(main);
  const artistCol = colorFor(ev, (id) => store.colorOf(id), {}) || (main && tintOf(main)) || '#a855f7';
  const when = ev.month ? fmt(ev.month) : fmt(ev.date);
  const timeLine = ev.localTime
    ? `${t('ev.timeLocal', { t: ev.localTime })}${ev.time && ev.tz ? ` · ${t('ev.timeOrig', { t: ev.time, place: ev.tz.split('/').pop().replace(/_/g, ' ') })}` : ''}`
    : '';
  const sources = ev.src || [];
  const cd = eventCountdown(ev);
  const st = statusBadge(ev);
  const cardStyles = [
    ['grad', t('card.styleGrad'), 'var(--grad)'],
    ['artist', t('card.styleArtist'), artistCol],
    ['oled', t('card.styleOled'), '#0c0b10'],
  ];
  openSheet(`
    ${known ? hero(main, artistName(main), { person: !isGroup(main) }) : `<div class="hero"><button class="close-btn" data-close aria-label="${esc(t('det.close'))}">✕</button></div>`}
    <div class="sheet-body" data-sheet="${esc(ev.key)}" data-mode="event" style="--c:${artistCol}">
      ${cd || st ? `<div class="ev-top-pills">${cd ? `<span class="cd-pill${cd.past ? ' past' : ''}">${esc(cd.text)}</span>` : ''}${st}</div>` : ''}
      <h2 class="ev-sheet-title"><span class="ev-ico" aria-hidden="true">${evSvg(ev.type)}</span><span>${esc(evTitle(ev))}</span></h2>
      <div class="facts">
        ${fact(t('ev.when'), esc(when), ev.month ? t('cal.undatedNote') : timeLine)}
        ${ev.kind ? fact(t('ev.type'), esc(ev.kind)) : ''}
      </div>
      ${ev.conflict ? `<div class="banner">${UI_ICONS.alert}<span>${esc(t('ev.conflict', { dates: ev.conflict.map((c) => `${fmt(c.date)} (${c.source})`).join(', ') }))}</span></div>` : ''}
      <div class="card-box">
        <div class="card-styles" role="group" aria-label="${esc(t('card.button'))}">
          ${cardStyles.map(([k, label, bg]) => `<button class="card-style-pill" data-cardstyle="${k}" aria-pressed="${cardStyle === k}"><i class="cs-dot" style="background:${bg}"></i><span>${esc(label)}</span></button>`).join('')}
        </div>
        <div class="btn-row"><button class="btn primary small" data-postcard="${esc(ev.key)}">${UI_ICONS.image}<span>${esc(t('card.button'))}</span></button></div>
      </div>
      ${listenLinks(ev)}
      ${sources.length ? `<h3>${esc(t('ev.sources'))}</h3><ul class="src-list">${sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name || sourceName(s.url))} ↗</a></li>`).join('')}</ul>` : ''}
      ${known ? `<p style="margin-top:18px"><button class="btn small" data-open="${main}">${esc(artistName(main))} →</button></p>` : ''}
      ${ev.type === 'birthday' || ev.type === 'debutAnniversary' ? credits(main, index.catalog.people[main] || index.catalog.artists[main]) : ''}
      ${reportBtn()}
    </div>`, { ...opts, opener: () => openEvent(key, { fromStack: true }) });
  reportTarget = { kind: 'event', title: evTitle(ev), when: ev.localTime ? `${when}, ${ev.localTime}` : when, id: ev.id || ev.key, sources: sources.map((s) => s.url) };
}

// link di ricerca per ascoltare un'uscita (non il brano preciso: non si indovina quale sia)
function listenLinks(ev) {
  if (ev.type !== 'release' && ev.type !== 'debut') return '';
  const q = encodeURIComponent([...(ev.artists || []).map((a) => artistName(a)), ev.title || ''].join(' ').trim());
  const link = (href, label) => `<a class="btn small" href="${href}" target="_blank" rel="noopener">${label} ↗</a>`;
  return `<h3 class="h-ico">${UI_ICONS.headphones}<span>${esc(t('ev.listen'))}</span></h3>
    <div class="btn-row">${link(`https://open.spotify.com/search/${q}`, 'Spotify')}${link(`https://www.youtube.com/results?search_query=${q}`, 'YouTube')}${link(`https://music.apple.com/search?term=${q}`, 'Apple Music')}</div>
    <p class="muted small">${esc(t('ev.listenNote'))}</p>`;
}

// archivio: le uscite dei propri artisti nell'ultimo anno, dalla più recente, divise per mese
function openPast(opts = {}) {
  const today = todayIn(TZ);
  const hidden = store.get().hidden;
  const { dated } = eventsInRange({ catalog: index.catalog, followedIds: store.followedIds(), releases: eventsData.events || [], from: addDays(today, -365), to: addDays(today, -1), tz: TZ });
  const list = dated.filter((e) => visible(e, hidden) && inCalKind(e, 'releases') && e.type !== 'releaseAnniversary').reverse();
  for (const e of list) lastEvents.set(e.key, e);
  const byMonth = new Map();
  for (const e of list) byMonth.set(e.date.slice(0, 7), [...(byMonth.get(e.date.slice(0, 7)) || []), e]);
  openSheet(`<div class="hero"><button class="close-btn" data-close aria-label="${esc(t('det.close'))}">✕</button></div>
    <div class="sheet-body">
      <h2 class="sheet-h">${UI_ICONS.archive}<span>${esc(t('cal.past'))}</span></h2>
      <p class="muted small">${esc(t('cal.pastHelp'))}</p>
      ${list.length
        ? [...byMonth].map(([m, evs]) => `<h3>${esc(fmt(m))}</h3><div class="card ev-list">${evs.map((e) => eventRow(e, { showDate: true })).join('')}</div>`).join('')
        : `<p class="empty">${esc(t('cal.noPast'))}</p>`}
    </div>`, { ...opts, opener: () => openPast({ fromStack: true }) });
}

let mineEdit = false;

// prossimo evento in arrivo per ciascun artista seguito (un solo calcolo per tutti)
function nextEventByArtist(ids) {
  const today = todayIn(TZ);
  const { dated, undated } = eventsInRange({ catalog: index.catalog, followedIds: ids, releases: eventsData.events || [], from: today, to: addDays(today, 365), tz: TZ });
  const shortDate = (d) => {
    if (d === today) return t('cal.today');
    if (d === addDays(today, 1)) return t('cal.tomorrow');
    if (d.length === 7) return formatPartialDate(d, currentLang());
    const p = parseYmd(d);
    return new Intl.DateTimeFormat(currentLang(), { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d)));
  };
  const next = new Map();
  const put = (ev, d) => {
    const label = ev.type === 'release' || ev.type === 'debut'
      ? (ev.title || ev.kind || t(ev.type === 'debut' ? 'ev.debut' : 'ev.release'))
      : evTitle(ev);
    const text = `${shortDate(d)} · ${label}`;
    for (const v of ev.via || []) if (!next.has(v)) next.set(v, text);
  };
  for (const ev of dated) put(ev, ev.date);
  for (const ev of undated) put(ev, ev.month);
  return next;
}

function renderMine() {
  if (!needCatalog()) return;
  const ids = store.followedIds().filter((id) => itemOf(id));
  // seguiti ma non più nel catalogo (codice cambiato o scheda tolta): si mostrano, così si possono togliere
  const lost = store.followedIds().filter((id) => !itemOf(id));
  const lostBlock = lost.length
    ? `<h3>${esc(t('mine.lost'))} · ${lost.length}</h3><p class="muted small">${esc(t('mine.lostHelp'))}</p><div class="mine-grid">${lost
        .map((id) => `<div class="mine-card"><span class="ph ph-md no-photo">?</span><div class="row-main"><div class="row-title">${esc(id)}</div></div><button class="btn small danger" data-unfollow="${esc(id)}">${esc(t('mine.remove'))}</button></div>`)
        .join('')}</div>`
    : '';
  if (!ids.length) {
    mineEdit = false;
    view.innerHTML = `${title(t('mine.title'))}${lostBlock}
      <div class="empty"><div class="empty-art">${ICONS.mine}</div><p>${esc(t('mine.empty'))}</p><a class="btn primary" href="#catalog">${esc(t('mine.goCatalog'))}</a></div>`;
    return;
  }
  const byName = (a, b) => byNameOrder(artistName(a), artistName(b));
  const groups = ids.filter(isGroup).sort(byName);
  const people = ids.filter((id) => !isGroup(id)).sort(byName);
  const nextBy = nextEventByArtist(ids);
  const row = (id) => `
    <div class="mine-row" style="--ring:${store.colorOf(id)}">
      <div class="ph-wrap">
        ${ph(id, artistName(id), { size: 'sm', round: !isGroup(id), ring: true, button: true, label: `${t('mine.color')}: ${artistName(id)}` })}
        <span class="ph-pip" aria-hidden="true"><i></i></span>
      </div>
      <button class="row-main" data-open="${id}">
        <div class="row-title">${esc(artistName(id))}</div>
        <div class="row-sub">${esc(nextBy.get(id) || (isGroup(id) ? groupSubtitle(id) : personSubtitle(id)))}</div>
      </button>
      ${mineEdit
        ? `<button class="mine-rm" data-unfollow="${id}" aria-label="${esc(t('mine.remove'))}: ${esc(artistName(id))}">✕</button>`
        : `<span class="mine-chev" aria-hidden="true">${UI_ICONS.chev}</span>`}
    </div>`;
  view.innerHTML = `
    <div class="cal-head">
      <h2 class="cal-head-title">${esc(t('tab.mine'))}<span class="cal-year">${ids.length}</span></h2>
      <div class="cal-head-actions">
        <button class="cal-pill icon-only" data-sharelist title="${esc(t('share.button'))}" aria-label="${esc(t('share.button'))}">${UI_ICONS.share}</button>
        <button class="cal-pill icon-only" data-subscribe title="${esc(t('sub.button'))}" aria-label="${esc(t('sub.button'))}">${UI_ICONS.sub}</button>
        <button class="cal-pill" data-mineedit aria-pressed="${mineEdit}"><span>${esc(t(mineEdit ? 'mine.done' : 'mine.edit'))}</span></button>
      </div>
    </div>
    ${groups.length ? `<h3>${esc(t('mine.groups'))} · ${groups.length}</h3><div class="mine-list">${groups.map(row).join('')}</div>` : ''}
    ${people.length ? `<h3>${esc(t('mine.people'))} · ${people.length}</h3><div class="mine-list">${people.map(row).join('')}</div>` : ''}
    ${lostBlock}`;
}

const catState = { query: '', kind: 'all', limit: 48 };

const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';

function renderCatalog() {
  if (!needCatalog()) return;
  view.innerHTML = `
    <div class="cal-head"><h2 class="cal-head-title">${esc(t('cat.title'))}</h2></div>
    <div class="search-wrap">${SEARCH_ICON}
      <input class="search" type="search" id="q" placeholder="${esc(t('cat.search'))}" value="${esc(catState.query)}" autocomplete="off" aria-label="${esc(t('cat.search'))}">
    </div>
    <div class="chips" role="group">
      ${['all', 'group', 'person']
        .map((k) => `<button class="chip" data-kind="${k}" aria-pressed="${catState.kind === k}">${esc(t({ all: 'cat.all', group: 'cat.groups', person: 'cat.solo' }[k]))}</button>`)
        .join('')}
      <span class="count" id="count"></span>
    </div>
    <div id="recs"></div>
    <div class="grid" id="results"></div>
    <div id="more"></div>`;
  const q = view.querySelector('#q');
  q.addEventListener('input', () => {
    catState.query = q.value;
    catState.limit = 48;
    renderResults();
  });
  renderResults();
}

function tile(id, name, sub, person) {
  const on = store.isFollowed(id);
  return `<div class="tile" role="button" tabindex="0" data-open="${id}" style="--ring:${store.colorOf(id) || 'transparent'}">
      ${ph(id, name, { size: 'tile' })}
      <button class="plus" data-follow="${id}" aria-pressed="${on}" aria-label="${esc((on ? t('following') : t('follow')) + ': ' + name)}">${on ? '✓' : '+'}</button>
      <div class="tile-body">
        <div class="tile-title">${esc(name)}</div>
        <div class="tile-sub">${esc(sub)}</div>
      </div>
      <span class="tile-bar"></span>
    </div>`;
}

// consigliati: solo quando non si sta cercando niente
function renderRecs() {
  const box = view.querySelector('#recs');
  if (!box) return;
  if (catState.query.trim() || catState.kind !== 'all') {
    box.innerHTML = '';
    return;
  }
  const recs = recommend(index, store.followedIds(), 12);
  if (!recs.length) {
    box.innerHTML = '';
    return;
  }
  const why = (r) => (r.why === 'popular' ? t('rec.popular') : t(`rec.${r.why}`, { g: artistName(r.via) }));
  box.innerHTML = `<h3>${esc(t(store.followedIds().length ? 'rec.title' : 'rec.titleNew'))}</h3>
    <div class="rec-row">${recs.map((r) => tile(r.id, artistName(r.id), why(r), !index.catalog.artists[r.id])).join('')}</div>
    <h3>${esc(t('rec.all'))}</h3>`;
}

function renderResults() {
  renderRecs();
  const results = search(index, catState.query, catState.kind);
  const shown = results.slice(0, catState.limit);
  view.querySelector('#count').textContent = t(results.length === 1 ? 'cat.count1' : 'cat.count', { n: results.length });
  const list = view.querySelector('#results');
  list.hidden = !shown.length;
  list.innerHTML = shown
    .map((e) => {
      const person = e.kind === 'person';
      let sub = person ? personSubtitle(e.id) : groupSubtitle(e.id);
      if (e.score === 1) sub = t('cat.memberMatch');
      return tile(e.id, e.name, sub, person);
    })
    .join('');
  view.querySelector('#more').innerHTML = !results.length
    ? `<div class="empty"><div class="empty-art">${SEARCH_ICON}</div><p>${esc(t('cat.noResults'))}</p></div>`
    : results.length > shown.length
      ? `<div style="text-align:center;margin-top:18px"><button class="btn" data-more>${esc(t('cat.more'))}</button></div>`
      : '';
}

function renderGuide() {
  const sections = GUIDE[currentLang()] || GUIDE.en;
  // il testo della guida è scritto da noi (guide.js), non arriva da fuori: si può usare l'HTML
  view.innerHTML = `${title(t('tab.guide'))}<div class="guide">${sections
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
    ${title(t('set.title'))}
    <div class="card">
      <div class="setting"><span class="setting-label">${esc(t('set.theme'))}</span>
        ${seg('theme', [['auto', t('set.auto')], ['light', t('set.light')], ['dark', t('set.dark')]], s.theme)}</div>
      <div class="setting"><span class="setting-label">${esc(t('set.lang'))}</span>
        ${seg('lang', [['auto', t('set.auto')], ['it', 'Italiano'], ['en', 'English']], s.lang)}</div>
    </div>
    <div class="card">
      <div class="setting"><span class="setting-label">${esc(t('set.remind'))}</span>
        ${NATIVE
          ? `<span class="muted small">${esc(t('set.notifyHelp'))}</span>${seg('notify', [['on', t('set.on')], ['off', t('set.off')]], s.notify ? 'on' : 'off')}`
          : `<span class="muted small">${esc(t('set.icsHelp'))}</span><div class="btn-row"><button class="btn" data-ics>${esc(t('set.ics'))}</button></div>`}
      </div>
      <div class="setting"><span class="setting-label">${esc(t('set.when'))}</span>
        <div class="filter-row">${ALARMS.map((n) => `<button class="fchip" data-alarm="${n}" aria-pressed="${store.alarms().includes(n)}"><span>${esc(t(`set.alarm${n}`))}</span></button>`).join('')}</div>
      </div>
      <div class="setting"><span class="setting-label">${esc(t('sub.title'))}</span>
        <span class="muted small">${esc(t('sub.short'))}</span>
        <div class="btn-row"><button class="btn" data-subscribe>${UI_ICONS.sub}<span>${esc(t('sub.open'))}</span></button></div>
      </div>
    </div>
    ${NATIVE || location.hostname === 'localhost' ? widgetCard() : ''}
    <div class="card">
      <div class="setting"><span class="setting-label">${esc(t('rep.setTitle'))}</span>
        <span class="muted small">${esc(t('rep.setHelp'))}</span>
        <div class="btn-row"><button class="btn" data-report="missing">${esc(t('rep.missingBtn'))}</button></div>
      </div>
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
        ${generated ? `<span>${esc(t('set.catalogDate', { d: fmtStamp(generated) }))}</span>` : ''}
        <span class="muted small">${esc(t('set.catalogSource'))}</span>
        <span class="muted small">${esc(t('set.kprofiles'))} <a href="https://kprofiles.com/comebacks/" target="_blank" rel="noopener">kprofiles.com/comebacks ↗</a></span>
        ${eventsData.generated ? `<span class="muted small">${esc(t('set.eventsDate', { d: fmtStamp(eventsData.generated) }))}</span>` : ''}
        <span class="muted small">${esc(t('set.photos'))}</span>
        <span class="muted small">${esc(t('set.privacy'))}</span>
        <span class="muted small">${esc(t('set.version', { v: APP_VERSION }))}</span>
      </div>
    </div>`;
  view.querySelector('#importFile').addEventListener('change', importFile);
}

// ---------- schede di dettaglio

let sheetStack = [];
let currentSheetOpener = null;
let sheetDepth = 0;
let suppressPop = 0;

function openSheet(html, { keepScroll = false, opener = null, fromStack = false } = {}) {
  const scroll = keepScroll && sheet.open ? sheet.scrollTop : 0;
  let pushed = false;
  if (!sheet.open) {
    sheetStack = [];
    sheetDepth = 0;
  } else if (!keepScroll && !fromStack && currentSheetOpener) {
    if (sheetStack.length < 10) {
      sheetStack.push(currentSheetOpener);
      pushed = true;
    } else {
      sheetStack.shift();
      sheetStack.push(currentSheetOpener);
    }
  }
  currentSheetOpener = opener || null;
  sheet.innerHTML = html;
  if (!sheet.open) {
    sheet.showModal();
    sheetDepth = 1;
    // un passo nella cronologia per ogni scheda: così Indietro torna passo per passo
    history.pushState({ sheet: sheetDepth }, '');
  } else if (pushed) {
    sheetDepth++;
    history.pushState({ sheet: sheetDepth }, '');
  }
  sheet.scrollTop = scroll;
}

function stepBackSheet() {
  if (!sheet.open) return false;
  if (sheetStack.length) {
    const prev = sheetStack.pop();
    if (sheetDepth > 1) {
      sheetDepth--;
      suppressPop++;
      history.back();
    }
    prev();
    return true;
  }
  sheet.close();
  return true;
}

sheet.addEventListener('close', () => {
  const backSteps = sheetDepth;
  sheetStack = [];
  currentSheetOpener = null;
  sheetDepth = 0;
  if (backSteps > 0 && history.state?.sheet) {
    suppressPop++;
    history.go(-backSteps); // scheda chiusa col bottone ✕: si tolgono i passi aggiunti
  }
});
window.addEventListener('popstate', () => {
  if (suppressPop > 0) {
    suppressPop--;
    return;
  }
  if (!sheet.open) return;
  if (sheetStack.length) {
    sheetDepth = Math.max(1, sheetDepth - 1);
    sheetStack.pop()();
  } else {
    sheetDepth = 0;
    sheet.close();
  }
});
// tasto Indietro dell'app Android (lo chiama MainActivity): prima torna alla scheda precedente o la chiude,
// poi torna al Calendario prima di chiudere l'app
window.kBack = () => {
  if (stepBackSheet()) return true;
  if (currentTab() !== 'calendar') {
    location.hash = 'calendar';
    return true;
  }
  return false;
};

function colorSection(id) {
  if (!store.isFollowed(id)) return '';
  const current = store.colorOf(id);
  return `<h3>${esc(t('det.color'))}</h3>
    <div class="swatches">
      ${PALETTE.map((c) => `<button class="swatch" style="background:${c}" data-swatch="${id}" data-value="${c}" aria-pressed="${c === current}" aria-label="${c}"></button>`).join('')}
      <input type="color" class="swatch-custom" data-custom="${id}" value="${current}" aria-label="${esc(t('det.color'))}">
    </div>`;
}

// curiosità: non copiamo i testi di kprofiles (lo chiedono loro), mandiamo al loro profilo
const factsLink = (item) => (item.kp ? `<p style="margin-top:14px"><a class="btn small" href="${esc(item.kp)}" target="_blank" rel="noopener">${esc(t('det.kpFacts'))} ↗</a></p>` : '');

function credits(id, item) {
  const photo = photos[id];
  const fixed = item.src ? [...new Set(Object.values(item.src))] : [];
  const photoLine = photo
    ? `${esc(t('det.photo'))}: ${esc(photo.by)} · ${photo.licUrl ? `<a href="${esc(photo.licUrl)}" target="_blank" rel="noopener">${esc(photo.lic)}</a>` : esc(photo.lic)} · <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(photo.file.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikimedia Commons</a><br>`
    : '';
  return `<p class="credit">${photoLine}${esc(t('det.source'))}: ${item.kpOnly ? 'kprofiles' : `<a href="https://www.wikidata.org/wiki/${id}" target="_blank" rel="noopener">${esc(t('det.sourceData'))}</a>`}
    ${item.mb ? ` · <a href="https://musicbrainz.org/artist/${esc(item.mb)}" target="_blank" rel="noopener">MusicBrainz</a>` : ''}
    ${fixed.map((u) => ` · <a href="${esc(u)}" target="_blank" rel="noopener">${esc(sourceName(u))}</a>`).join('')}
    ${item.kp ? ` · <a href="${esc(item.kp)}" target="_blank" rel="noopener">${esc(t('det.kpProfile'))}</a>` : ''}</p>`;
}

// fonti in disaccordo: si mostra il valore tenuto e, qui, l'altro con il suo link
function altNote(alt, label) {
  if (!alt) return '';
  return `<div class="banner">${UI_ICONS.alert}<span>${esc(t('det.altValue', { what: label, d: fmt(alt.date), s: alt.name }))} <a href="${esc(alt.url)}" target="_blank" rel="noopener">↗</a></span></div>`;
}

function sourceName(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function fact(label, value, note = '') {
  if (!value) return '';
  return `<div class="fact"><div class="fact-label">${esc(label)}</div><div class="fact-value">${value}</div>${note ? `<div class="fact-note">${esc(note)}</div>` : ''}</div>`;
}
const dateFact = (label, d) => (d ? fact(label, esc(fmt(d)), precisionNote(d)) : '');

// uscite di un artista nella sua scheda: le prossime e quelle dell'ultimo anno (archivio)
function artistReleases(id) {
  const today = todayIn(TZ);
  const { dated, undated } = eventsInRange({ catalog: index.catalog, followedIds: [id], releases: eventsData.events || [], from: addDays(today, -365), to: addDays(today, 395), tz: TZ });
  const rel = dated.filter((e) => inCalKind(e, 'releases'));
  const next = rel.filter((e) => e.date >= today);
  const past = rel.filter((e) => e.date < today).reverse();
  const soon = undated.filter((e) => e.month >= today.slice(0, 7));
  for (const e of [...rel, ...soon]) lastEvents.set(e.key, e);
  const row = (e) => eventRow(e, { showDate: true });
  return `${next.length || soon.length ? `<h3>${esc(t('det.nextReleases'))}</h3><div class="card ev-list">${[...next, ...soon].map(row).join('')}</div>` : ''}
    ${past.length ? `<h3>${esc(t('det.pastReleases'))}</h3><div class="card ev-list">${past.map(row).join('')}</div>` : ''}`;
}

// ---------- calendari in abbonamento (preparati dal robot: un file per artista, vedi scripts/build-feeds.mjs)

const feedUrl = (id) => `${SITE}cal/${currentLang() === 'it' ? 'it' : 'en'}/${encodeURIComponent(id)}.ics`;
const webcal = (id) => feedUrl(id).replace(/^https:/, 'webcal:');

function subscribeRow(id) {
  return `<div class="sub-row">
      ${ph(id, artistName(id), { size: 'sm', round: !isGroup(id) })}
      <span class="row-title">${esc(artistName(id))}</span>
      <span class="btn-row">
        <a class="btn small" href="${esc(webcal(id))}">${esc(t('sub.apple'))}</a>
        <a class="btn small" href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal(id))}" target="_blank" rel="noopener">Google</a>
        <button class="btn small ghost" data-copyfeed="${esc(id)}">${esc(t('sub.copy'))}</button>
      </span>
    </div>`;
}

function openSubscribe(ids, opts = {}) {
  const list = (ids || store.followedIds()).filter((id) => itemOf(id)).sort((a, b) => byNameOrder(artistName(a), artistName(b)));
  openSheet(`<div class="hero"><button class="close-btn" data-close aria-label="${esc(t('det.close'))}">✕</button></div>
    <div class="sheet-body">
      <h2 class="sheet-h">${UI_ICONS.sub}<span>${esc(t('sub.title'))}</span></h2>
      <p class="muted small">${esc(t('sub.help'))}</p>
      <p class="muted small">${esc(t('sub.google'))}</p>
      ${list.length ? `<div class="card sub-list">${list.map(subscribeRow).join('')}</div>` : `<p class="empty">${esc(t('cal.none'))}</p>`}
    </div>`, { ...opts, opener: () => openSubscribe(ids, { fromStack: true }) });
}

async function copyFeed(id) {
  try {
    await navigator.clipboard.writeText(feedUrl(id));
    toast(t('sub.copied'));
  } catch {
    prompt(t('sub.copy'), feedUrl(id));
  }
}

function openDetail(id, opts = {}) {
  reportTarget = { kind: 'artist', name: artistName(id), id, sources: [itemOf(id)?.kp || itemOf(id)?.mkp].filter(Boolean) };
  if (isGroup(id)) openGroup(id, opts);
  else if (index.catalog.people[id]) openPerson(id, opts);
}

function hero(id, name, { ko, badges = [], person = false, subscribe = false }) {
  const photo = photos[id];
  const color = store.colorOf(id);
  // gruppi con foto: la foto intera in alto come una copertina che sfuma nella scheda
  const banner = photo && !person && index.catalog.artists[id];
  return `<div class="hero${banner ? ' has-banner' : ''}" style="--ring:${color || tintOf(id)}">
      ${photo ? `<div class="hero-bg" style="background-image:url('img/${esc(photo.f)}')"></div>` : '<div class="hero-bg tint"></div>'}
      <button class="close-btn" data-close aria-label="${esc(t('det.close'))}">✕</button>
      ${banner ? `<div class="hero-cover"><img class="banner-img" src="img/${esc(photo.f)}" alt="${esc(name)}"></div>` : ''}
      <div class="hero-inner">
        ${banner ? '' : ph(id, name, { size: 'xl', round: person, ring: true })}
        <div class="hero-text">
          <h2>${esc(name)}</h2>
          ${ko ? `<div class="ko">${esc(ko)}</div>` : hasHangul(name) ? `<div class="ko">${esc(romanize(name))} <span class="badge">${esc(t('det.romanized'))}</span></div>` : ''}
          ${badges.length ? `<div class="badges">${badges.map((b) => `<span class="badge">${esc(b)}</span>`).join('')}</div>` : ''}
        </div>
      </div>
      <div class="hero-actions">
        ${followButton(id)}
        ${subscribe ? `<button class="hero-icon-btn" data-subscribe="${esc(id)}" title="${esc(t('sub.button'))}" aria-label="${esc(t('sub.button'))}">${UI_ICONS.sub}</button>` : ''}
      </div>
    </div>`;
}

function personCard(m) {
  const label = index.personLabel(m.id);
  const sub = m.person.b ? fmt(m.person.b) : t('det.noBirth');
  const on = store.isFollowed(m.id);
  return `<div class="person">
    <button class="person-open" data-open="${m.id}">
      ${ph(m.id, label, { size: 'md', round: true, ring: true })}
      <span class="person-name">${esc(m.person.n)}</span>
      <span class="person-sub">${esc(sub)}${m.end && m.end !== '?' ? `<br>${esc(t('det.left', { d: fmt(m.end) }))}` : ''}</span>
    </button>
    <button class="star" data-follow="${m.id}" aria-pressed="${on}" title="${esc(t('det.followMember'))}" aria-label="${esc(t('det.followMember'))}: ${esc(label)}">${on ? '★' : '☆'}</button>
  </div>`;
}

function openGroup(id, opts = {}) {
  const a = index.catalog.artists[id];
  const members = sortedMembers(index.catalog, a);
  const current = members.filter((m) => m.current);
  const former = members.filter((m) => !m.current);
  const subs = (index.subunits.get(id) || []).filter((s) => index.catalog.artists[s]);
  const parent = a.p && index.catalog.artists[a.p];
  const badges = [parent ? t('kind.subunit', { g: parent.n }) : t('kind.group')];
  if (current.length) badges.push(t('det.nMembers', { n: current.length }));
  if (a.end || a.disb) badges.push(t('det.disbandedBadge'));
  openSheet(`
    ${hero(id, a.n, { ko: a.ko, badges, subscribe: true })}
    <div class="sheet-body" data-sheet="${id}">
      <div class="facts">
        ${dateFact(t('det.debut'), a.d)}
        ${dateFact(t('det.disbanded'), a.end)}
        ${a.fan ? fact(t('det.fandom'), esc(a.fan)) : ''}
        ${a.colorName ? fact(t('det.officialColor'), `${a.c ? `<span class="dot" style="background:${esc(a.c)}"></span> ` : ''}${esc(a.colorName)}`) : ''}
        ${parent ? fact(t('det.parent'), `<a href="#" data-open="${a.p}">${esc(parent.n)}</a>`) : ''}
      </div>
      ${altNote(a.dalt, t('det.debut'))}
      ${colorSection(id)}
      ${artistReleases(id)}
      ${current.length ? `<h3>${esc(t('det.members'))}</h3>${a.mkp ? `<p class="credit" style="margin:-6px 0 10px">${esc(t('det.lineupFrom'))} <a href="${esc(a.mkp)}" target="_blank" rel="noopener">kprofiles ↗</a></p>` : ''}<div class="people-grid">${current.map(personCard).join('')}</div>` : ''}
      ${former.length ? `<h3>${esc(t('det.former'))}</h3><div class="people-grid">${former.map(personCard).join('')}</div>` : ''}
      ${subs.length ? `<h3>${esc(t('det.subunits'))}</h3><div class="grid">${subs.map((s) => tile(s, index.catalog.artists[s].n, groupSubtitle(s), false)).join('')}</div>` : ''}
      ${factsLink(a)}${credits(id, a)}${reportBtn()}
    </div>`, { ...opts, opener: () => openDetail(id, { fromStack: true }) });
}

function openPerson(id, opts = {}) {
  const p = index.catalog.people[id];
  const groups = index.groupsOf.get(id) || [];
  const badges = [groups.length ? t('kind.person') : t('kind.solo')];
  openSheet(`
    ${hero(id, p.n, { ko: p.ko, badges, person: true, subscribe: true })}
    <div class="sheet-body" data-sheet="${id}">
      <div class="facts">
        ${p.b ? dateFact(t('det.birth'), p.b) : fact(t('det.birth'), esc(t('det.noBirth')))}
        ${p.full ? fact(t('det.realName'), esc(p.full)) : ''}
      </div>
      ${altNote(p.balt, t('det.birth'))}
      ${colorSection(id)}
      ${artistReleases(id)}
      ${groups.length ? `<h3>${esc(t('det.groups'))}</h3><div class="grid">${groups
        .map((g) => tile(g.id, index.catalog.artists[g.id].n, t(g.current ? 'det.current' : 'det.formerShort'), false))
        .join('')}</div>` : ''}
      ${factsLink(p)}${credits(id, p)}${reportBtn()}
    </div>`, { ...opts, opener: () => openDetail(id, { fromStack: true }) });
}

function refreshSheet() {
  const body = sheet.querySelector('[data-sheet]');
  if (!sheet.open || !body) return;
  if (body.dataset.mode === 'shared') {
    pendingShare = body.dataset.ids ? body.dataset.ids.split(',') : [];
    openShared({ keepScroll: true });
  } else if (body.dataset.mode === 'color') openColorPicker(body.dataset.sheet, { keepScroll: true });
  else if (body.dataset.mode === 'event') openEvent(body.dataset.sheet, { keepScroll: true });
  else openDetail(body.dataset.sheet, { keepScroll: true });
}

function openColorPicker(id, opts = {}) {
  openSheet(`${hero(id, artistName(id), { person: !isGroup(id) })}<div class="sheet-body" data-sheet="${id}" data-mode="color">${colorSection(id)}</div>`, { ...opts, opener: () => openColorPicker(id, { fromStack: true }) });
}

// ---------- azioni (un solo ascoltatore per tutta la pagina)

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-follow],[data-unfollow],[data-open],[data-close],[data-kind],[data-more],[data-set],[data-export],[data-import],[data-swatch],[data-color],[data-event],[data-day],[data-month],[data-gotoday],[data-calview],[data-calkind],[data-togglefilter],[data-mineedit],[data-hide],[data-showall],[data-nextfact],[data-ics],[data-report],[data-update],[data-skipupdate],[data-subscribe],[data-copyfeed],[data-alarm],[data-wset],[data-newsok],[data-sharelist],[data-addall],[data-past],[data-postcard],[data-cardstyle]');
  if (!el) {
    if (e.target === sheet) sheet.close(); // tocco fuori dalla scheda
    return;
  }
  const d = el.dataset;
  if (d.event) openEvent(d.event);
  else if (d.day) {
    calState.selected = d.day;
    const p = parseYmd(d.day);
    calState.y = p.y;
    calState.m = p.m;
    renderCalendar();
  } else if (d.month) {
    calState.m += Number(d.month);
    if (calState.m < 1) (calState.m = 12), calState.y--;
    if (calState.m > 12) (calState.m = 1), calState.y++;
    calState.selected = null;
    renderCalendar();
  } else if ('gotoday' in d) {
    calState.y = null;
    renderCalendar();
  } else if ('togglefilter' in d) {
    calState.filterOpen = !calState.filterOpen;
    renderCalendar();
  } else if ('mineedit' in d) {
    mineEdit = !mineEdit;
    renderMine();
  } else if (d.calview) store.setCalView(d.calview);
  else if (d.calkind) store.setCalKind(d.calkind);
  else if (d.hide) store.toggleHidden(d.hide);
  else if ('showall' in d) store.showAll();
  else if ('nextfact' in d) {
    const facts = buildFacts({ catalog: index.catalog, followedIds: store.followedIds(), extra: eventsData.facts || [] });
    currentFact = pickFact(facts, currentFact?.id);
    store.setLastFact(currentFact.id);
    renderCalendar();
  } else if (d.follow) {
    store.toggle(d.follow, index?.catalog.artists[d.follow]?.c);
    toast(`${artistName(d.follow)} · ${store.isFollowed(d.follow) ? t('toast.followed') : t('toast.unfollowed')}`);
  } else if (d.unfollow) store.unfollow(d.unfollow);
  else if (d.open) {
    e.preventDefault();
    openDetail(d.open);
  } else if ('close' in d) sheet.close();
  else if (d.kind) {
    catState.kind = d.kind;
    catState.limit = 48;
    view.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === d.kind));
    renderResults();
  } else if ('more' in d) {
    catState.limit += 96;
    renderResults();
  } else if (d.set === 'theme') store.setTheme(d.value);
  else if (d.set === 'lang') store.setLang(d.value);
  else if (d.set === 'notify') setNotify(d.value === 'on');
  else if ('ics' in d) downloadIcs();
  else if ('subscribe' in d) openSubscribe(d.subscribe ? [d.subscribe] : null);
  else if (d.copyfeed) copyFeed(d.copyfeed);
  else if (d.alarm) store.toggleAlarm(Number(d.alarm));
  else if (d.wset) store.setWidget(d.wset, d.wset === 'alpha' ? Number(d.value) : d.value);
  else if ('newsok' in d) markNewsSeen();
  else if ('sharelist' in d) shareList();
  else if (d.addall) addAll(d.addall);
  else if ('past' in d) openPast();
  else if (d.postcard) sharePostcard(d.postcard);
  else if (d.cardstyle) {
    cardStyle = d.cardstyle;
    sheet.querySelectorAll('[data-cardstyle]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cardstyle === cardStyle));
  }
  else if ('report' in d) sendReport(d.report);
  else if ('update' in d) applyUpdate();
  else if (d.skipupdate) {
    localStorage.setItem(SKIP_KEY, d.skipupdate);
    sheet.close();
  }
  else if ('export' in d) exportChoices();
  else if ('import' in d) view.querySelector('#importFile').click();
  else if (d.swatch) store.setColor(d.swatch, d.value);
  else if (d.color) openColorPicker(d.color);
});

// schede del catalogo: si aprono anche con Invio da tastiera
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.tile[data-open]')) {
    e.preventDefault();
    openDetail(e.target.dataset.open);
  }
});

document.addEventListener('change', (e) => {
  if (e.target.dataset?.custom) store.setColor(e.target.dataset.custom, e.target.value.toLowerCase());
});

function exportChoices() {
  saveFile(`k-alendar-${new Date().toISOString().slice(0, 10)}.json`, store.exportText(), 'application/json');
}

// salva un file: sul sito lo scarica; nell'app Android (dove scaricare non fa nulla) lo scrive nella
// memoria dell'app e apre il menu Condividi del telefono, da cui si sceglie dove salvarlo
async function saveFile(name, text, type) {
  const P = window.Capacitor?.Plugins;
  const isBlob = text instanceof Blob;
  if (NATIVE && P?.Filesystem && P?.Share) {
    try {
      // un'immagine si scrive come base64 (senza "encoding"), un testo così com'è
      const file = isBlob ? { data: await blobBase64(text) } : { data: text, encoding: 'utf8' };
      const { uri } = await P.Filesystem.writeFile({ path: name, directory: 'CACHE', ...file });
      await P.Share.share({ title: name, files: [uri] });
    } catch (err) {
      if (!/cancel/i.test(String(err?.message || err))) toast(t('set.saveFail'));
    }
    return;
  }
  const blob = isBlob ? text : new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function blobBase64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1]);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}

async function importFile(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (store.followedIds().length && !confirm(t('set.importConfirm'))) return;
  try {
    const n = store.importText(await file.text());
    if (index?.catalog.moved) store.remap(index.catalog.moved);
    toast(t('set.imported', { n }));
  } catch {
    toast(t('set.importError'));
  }
}

// ---------- segnalazioni (si mandano con la condivisione del telefono, a chi si vuole)

let reportTarget = null;
const reportBtn = () => `<p style="margin-top:18px"><button class="btn small ghost" data-report>${UI_ICONS.flag}<span>${esc(t('rep.button'))}</span></button></p>`;

async function sendReport(kind) {
  const target = kind === 'missing' ? { kind: 'missing' } : reportTarget;
  if (!target) return;
  const text = buildReport({ ...target, t, version: APP_VERSION });
  const r = await shareText(text, { title: t('rep.head') });
  if (r === 'copied') toast(t('rep.copied'));
  else if (r === 'failed') toast(t('rep.failed'));
}

// ---------- lista condivisa con un link (dentro ci sono solo i codici degli artisti, nient'altro)

const SHARE_PREFIX = '#add=';
let pendingShare = null;

function shareList() {
  const ids = store.followedIds().filter((id) => itemOf(id));
  const link = `${SITE}${SHARE_PREFIX}${ids.map(encodeURIComponent).join(',')}`;
  shareText(`${t('share.text')}\n${link}`, { title: 'K-alendar' }).then((r) => {
    if (r === 'copied') toast(t('share.copied'));
    else if (r === 'failed') prompt(t('share.button'), link);
  });
}

// link aperto: si leggono i codici e si toglie il link dalla barra (così non si riapre)
function readSharedLink() {
  if (!location.hash.startsWith(SHARE_PREFIX)) return false;
  let decoded = '';
  try {
    decoded = decodeURIComponent(location.hash.slice(SHARE_PREFIX.length));
  } catch {
    history.replaceState(null, '', `${location.pathname}${location.search}#calendar`);
    return false;
  }
  const ids = [...new Set(decoded.split(',').map((s) => s.trim()))].filter(isArtistId).slice(0, 500);
  history.replaceState(null, '', `${location.pathname}${location.search}#calendar`);
  pendingShare = ids;
  if (index) openShared();
  return true;
}

function openShared(opts = {}) {
  const ids = (pendingShare || []).filter((id) => itemOf(id));
  pendingShare = null;
  const row = (id) => `<div class="sub-row">
      ${ph(id, artistName(id), { size: 'sm', round: !isGroup(id) })}
      <button class="row-main" data-open="${esc(id)}"><span class="row-title">${esc(artistName(id))}</span></button>
      ${followButton(id)}
    </div>`;
  openSheet(`<div class="hero"><button class="close-btn" data-close aria-label="${esc(t('det.close'))}">✕</button></div>
    <div class="sheet-body" data-sheet="shared" data-mode="shared" data-ids="${esc(ids.join(','))}">
      <h2 class="sheet-h">${UI_ICONS.share}<span>${esc(t('share.title'))}</span></h2>
      <p class="muted small">${esc(t('share.help'))}</p>
      ${ids.length
        ? `<div class="btn-row" style="margin:10px 0"><button class="btn primary" data-addall="${esc(ids.join(','))}">${esc(t('share.addAll'))}</button></div><div class="card sub-list">${ids.map(row).join('')}</div>`
        : `<p class="empty">${esc(t('share.none'))}</p>`}
    </div>`, { ...opts, opener: () => { pendingShare = ids; openShared({ fromStack: true }); } });
}

function addAll(list) {
  let n = 0;
  for (const id of list.split(',')) {
    if (!itemOf(id) || store.isFollowed(id)) continue;
    store.follow(id, index.catalog.artists[id]?.c);
    n++;
  }
  toast(t('share.added', { n }));
}

// ---------- cartolina di un evento (un'immagine da mandare in chat o nelle storie)
// Disegnata sul telefono, niente server. Se c'è la foto, sotto c'è sempre chi l'ha fatta e la licenza.

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// testo spezzato in righe che stanno nella larghezza (al massimo maxLines, con … alla fine)
function wrapLines(ctx, text, width, maxLines) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= width || !cur) cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

async function makePostcard(ev, style = cardStyle) {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const font = getComputedStyle(document.body).fontFamily;
  const main = evMainId(ev);
  const known = main && itemOf(main);
  const color = colorFor(ev, (id) => store.colorOf(id), {}) || (main && tintOf(main)) || '#a855f7';
  // sfondo: 3 stili (viola-rosa, colore dell'artista, scuro elegante OLED)
  if (style === 'oled') {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#161321');
    g.addColorStop(0.55, '#09080f');
    g.addColorStop(1, '#000000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (style === 'artist') {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, 'rgba(10, 6, 20, .18)');
    veil.addColorStop(0.55, 'rgba(10, 6, 20, .48)');
    veil.addColorStop(1, 'rgba(10, 6, 20, .82)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#7c3aed');
    g.addColorStop(0.55, '#c026d3');
    g.addColorStop(1, '#ec4899');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  // riquadro della foto (o delle iniziali)
  const px = 70;
  const py = 70;
  const pw = W - 140;
  const phH = 660;
  const photo = known && photos[main];
  let img = null;
  if (photo) img = await loadImage(`img/${photo.f}`).catch(() => loadImage(`${SITE}img/${photo.f}`).catch(() => null));
  ctx.save();
  roundRect(ctx, px, py, pw, phH, 56);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.clip();
  if (img) {
    const wholeGroup = Boolean(index?.catalog.artists[main]);
    if (wholeGroup) {
      // foto intera dei gruppi (nessun membro tagliato ai lati) sopra sfondo sfocato
      const bs = Math.max(pw / img.width, phH / img.height);
      const bw = img.width * bs;
      const bh = img.height * bs;
      ctx.save();
      ctx.filter = 'blur(24px) saturate(1.3)';
      ctx.globalAlpha = 0.78;
      ctx.drawImage(img, px + (pw - bw) / 2, py + (phH - bh) / 2, bw, bh);
      ctx.restore();
      const s = Math.min(pw / img.width, phH / img.height);
      const iw = img.width * s;
      const ih = img.height * s;
      ctx.drawImage(img, px + (pw - iw) / 2, py + (phH - ih) / 2, iw, ih);
    } else {
      const s = Math.max(pw / img.width, phH / img.height);
      const iw = img.width * s;
      const ih = img.height * s;
      ctx.drawImage(img, px + (pw - iw) / 2, py + (phH - ih) / 3, iw, ih);
    }
  } else {
    ctx.fillStyle = textOn(color);
    ctx.font = `800 260px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(known ? initials(artistName(main)) : '♪', W / 2, py + phH / 2);
  }
  ctx.restore();
  ctx.lineWidth = 10;
  ctx.strokeStyle = style === 'oled' ? color : 'rgba(255,255,255,.9)';
  roundRect(ctx, px, py, pw, phH, 56);
  ctx.stroke();
  // testi (spaziati così non toccano mai i crediti della foto in fondo)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 62px ${font}`;
  let y = py + phH + 95;
  for (const line of wrapLines(ctx, evTitle(ev).trim(), W - 140, 3)) {
    ctx.fillText(line, px, y);
    y += 74;
  }
  ctx.font = `700 42px ${font}`;
  ctx.fillStyle = style === 'oled' ? 'rgba(220,214,240,.88)' : 'rgba(255,255,255,.9)';
  const when = [fmt(ev.month || ev.date), ev.localTime ? t('ev.timeLocal', { t: ev.localTime }) : '', ev.kind || ''].filter(Boolean).join(' · ');
  for (const line of wrapLines(ctx, when, W - 140, 2)) {
    ctx.fillText(line, px, y + 10);
    y += 50;
  }
  // in fondo: nome dell'app e, se c'è la foto, autore e licenza
  ctx.font = `800 40px ${font}`;
  ctx.fillStyle = style === 'oled' ? (textOn(color) === '#111111' ? color : '#c4b5fd') : '#ffffff';
  ctx.fillText('K-alendar', px, H - 56);
  if (img && photo) {
    ctx.font = `500 26px ${font}`;
    ctx.fillStyle = style === 'oled' ? 'rgba(200,194,220,.82)' : 'rgba(255,255,255,.88)';
    const credit = wrapLines(ctx, `${t('card.photo')}: ${photo.by} · ${photo.lic} · Wikimedia Commons`, W - 140, 2);
    credit.forEach((line, i) => ctx.fillText(line, px, H - 120 - (credit.length - 1 - i) * 34));
  }
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
}

async function sharePostcard(key) {
  const ev = lastEvents.get(key) || (activeEvent?.key === key ? activeEvent : null);
  if (!ev) return;
  try {
    const blob = await makePostcard(ev, cardStyle);
    const name = `k-alendar-${(ev.key || 'evento').replace(/[^a-z0-9]+/gi, '-')}.png`;
    const file = new File([blob], name, { type: 'image/png' });
    if (!NATIVE && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: evTitle(ev) });
      } catch (err) {
        if (err?.name !== 'AbortError') saveFile(name, blob, 'image/png');
      }
      return;
    }
    await saveFile(name, blob, 'image/png');
  } catch (err) {
    console.error('Cartolina non creata', err);
    toast(t('card.fail'));
  }
}

// ---------- promemoria

// dentro l'app Android (Capacitor) ci sono le notifiche; nel sito si usa il file calendario
const NATIVE = Boolean(window.Capacitor?.isNativePlatform?.());
const Notif = () => window.Capacitor?.Plugins?.LocalNotifications;

function upcoming(days) {
  const today = todayIn(TZ);
  const hidden = store.get().hidden || {};
  return eventsInRange({ catalog: index.catalog, followedIds: store.followedIds(), releases: eventsData.events, from: today, to: addDays(today, days), tz: TZ })
    .dated.filter((ev) => visible(ev, hidden));
}

const evLink = (ev) => (ev.src && ev.src[0]?.url) || null;

async function setNotify(on) {
  if (on) {
    const p = await Notif()?.requestPermissions().catch(() => null);
    if (p?.display !== 'granted') {
      toast(t('set.notifyDenied'));
      return;
    }
  }
  store.setNotify(on);
}

// rifà tutti i promemoria e aggiorna il widget solo quando cambia davvero qualcosa di utile
let syncTimer = null;
let lastNotifSig = '';
let lastWidgetSig = '';
function syncReminders(force = false) {
  if (!NATIVE || !index) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    const s = store.get();
    const today = todayIn(TZ);
    const dataStamp = `${index.catalog.generated || ''}|${eventsData.generated || ''}|${today}|${currentLang()}`;
    const followSig = Object.entries(s.follow).sort().map(([id, f]) => `${id}:${f.c}`).join(',');
    const hiddenSig = Object.keys(s.hidden || {}).sort().join(',');
    const widgetSig = `${dataStamp}|${followSig}|${hiddenSig}|${JSON.stringify(store.widget())}`;
    if (force || widgetSig !== lastWidgetSig) {
      lastWidgetSig = widgetSig;
      syncWidget();
    }
    const notifSig = `${dataStamp}|${Boolean(s.notify)}|${store.alarms().join(',')}|${store.followedIds().sort().join(',')}|${hiddenSig}`;
    if (!force && notifSig === lastNotifSig) return;
    lastNotifSig = notifSig;
    const N = Notif();
    if (!N) return;
    try {
      const pending = await N.getPending();
      if (pending.notifications.length) await N.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      if (!s.notify) return;
      const list = buildReminders(upcoming(60), {
        tz: TZ,
        alarms: store.alarms(),
        max: 150,
        label: (ev, before) => ({ title: `${before ? `${t(`rem.before${before}`)} · ` : ''}${evTitle(ev)}`, body: evSub(ev) || formatPartialDate(ev.date, currentLang()) }),
      });
      if (list.length) await N.schedule({ notifications: list.map((r) => ({ id: r.id, title: r.title, body: r.body, schedule: { at: r.at, allowWhileIdle: true }, extra: { key: r.key, date: r.date } })) });
    } catch (err) {
      lastNotifSig = '';
      console.error('Promemoria non impostati', err);
    }
  }, 500);
}

// widget "Prossimo evento" (app Android): gli si mandano i prossimi eventi, il resto lo fa il widget
function syncWidget() {
  const W = window.Capacitor?.Plugins?.KWidget;
  if (!W) return;
  const hidden = store.get().hidden;
  const items = upcoming(120)
    .slice(0, 80)
    .map((ev) => ({ t: `${EV_ICON[ev.type] || ''} ${evTitle(ev)}`.trim(), d: ev.date, h: ev.localTime || '', c: colorFor(ev, (id) => store.colorOf(id), hidden) || '' }));
  // aspetto scelto in Impostazioni; per lo stile "artista" i colori li calcola il widget dal primo evento
  const w = store.widget();
  const st = WIDGET_STYLES[w.style];
  const style = { bg: st ? st.bg : null, text: st ? st.text : null, alpha: w.alpha, scale: SIZE_SCALE[w.size], radius: RADIUS_DP[w.radius], head: w.head === 'on' };
  W.update({ items: JSON.stringify(items), lang: currentLang(), style: JSON.stringify(style) }).catch(() => {});
}

// Impostazioni → Widget: stili, trasparenza, testo, angoli, con un'anteprima
function widgetCard() {
  const w = store.widget();
  const next = index ? upcoming(120)[0] : null; // dati non ancora caricati: anteprima senza evento
  const artistColor = next ? colorFor(next, (id) => store.colorOf(id), store.get().hidden) : null;
  const wseg = (key, labels) =>
    `<div class="segmented" role="group">${WIDGET_OPTIONS[key]
      .map((v, i) => `<button data-wset="${key}" data-value="${v}" aria-pressed="${w[key] === v}">${esc(labels[i])}</button>`)
      .join('')}</div>`;
  const swatches = Object.keys(WIDGET_STYLES)
    .map((k) => {
      const c = widgetColors({ style: k }, artistColor || '#a855f7');
      return `<button class="swatch wstyle" data-wset="style" data-value="${k}" aria-pressed="${w.style === k}" aria-label="${esc(t(`wid.s.${k}`))}" title="${esc(t(`wid.s.${k}`))}" style="background:linear-gradient(135deg,${c.bg.join(',')});color:${c.text}">${k === 'artist' ? '♪' : ''}</button>`;
    })
    .join('');
  return `<div class="card">
      <div class="setting"><span class="setting-label">${esc(t('wid.title'))}</span>
        <span class="muted small">${esc(t('wid.help'))}</span>
        ${widgetPreview(w, widgetColors(w, artistColor), next)}
      </div>
      <div class="setting"><span class="setting-label">${esc(t('wid.style'))}: <span class="muted">${esc(t(`wid.s.${w.style}`))}</span></span>
        <div class="swatches">${swatches}</div></div>
      <div class="setting"><span class="setting-label">${esc(t('wid.alpha'))}</span>${wseg('alpha', WIDGET_OPTIONS.alpha.map((a) => t(`wid.a${a}`)))}</div>
      <div class="setting"><span class="setting-label">${esc(t('wid.size'))}</span>${wseg('size', WIDGET_OPTIONS.size.map((x) => t(`wid.size${x}`)))}</div>
      <div class="setting"><span class="setting-label">${esc(t('wid.radius'))}</span>${wseg('radius', WIDGET_OPTIONS.radius.map((x) => t(`wid.r${x}`)))}</div>
      <div class="setting"><span class="setting-label">${esc(t('wid.head'))}</span>${wseg('head', [t('wid.show'), t('wid.hide')])}</div>
    </div>`;
}

// anteprima del widget (più piccola del vero), sopra uno sfondo a righe per far vedere la trasparenza
function widgetPreview(w, col, ev) {
  const a = Math.round((w.alpha / 100) * 255).toString(16).padStart(2, '0');
  const bg = `linear-gradient(135deg,${col.bg.map((c) => c + a).join(',')})`;
  let count = '♪';
  let unit = '';
  if (ev) {
    const p = parseYmd(ev.date);
    const days = Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.parse(`${todayIn(TZ)}T00:00:00Z`)) / 86400000);
    if (days <= 0) count = t('wid.today');
    else if (days === 1) count = t('wid.tomorrow');
    else [count, unit] = [String(days), t('wid.days')];
  }
  const title = ev ? `${EV_ICON[ev.type] || ''} ${evTitle(ev)}`.trim() : t('wid.empty');
  const date = ev ? formatPartialDate(ev.date, currentLang()) : '';
  return `<div class="wprev-wall" aria-label="${esc(t('wid.preview'))}">
      <div class="wprev" style="background:${bg};color:${col.text};border-radius:${Math.round(RADIUS_DP[w.radius] * 0.8)}px;--ws:${SIZE_SCALE[w.size]}">
        ${w.head === 'on' ? '<div class="wp-head">K-alendar</div>' : ''}
        <div class="wp-count">${esc(count)}${unit ? ` <small>${esc(unit)}</small>` : ''}</div>
        <div class="wp-title">${esc(title)}</div>
        ${date ? `<div class="wp-date">${esc(date)}</div>` : ''}
      </div>
    </div>`;
}

// tocco sulla notifica: si apre il calendario su quel giorno, con la scheda dell'evento
let pendingOpen = null;
function openFromReminder(extra) {
  if (!extra?.key || !extra?.date) return;
  if (!index) {
    pendingOpen = extra;
    return;
  }
  pendingOpen = null;
  const p = parseYmd(extra.date);
  Object.assign(calState, { y: p.y, m: p.m, selected: extra.date });
  if (location.hash !== '#calendar') location.hash = 'calendar';
  else render();
  setTimeout(() => {
    // anche se ora il calendario mostra l'altra vista (Uscite o Ricorrenze)
    const { dated } = eventsInRange({ catalog: index.catalog, followedIds: store.followedIds(), releases: eventsData.events || [], from: addDays(extra.date, -1), to: addDays(extra.date, 1), tz: TZ });
    const ev = dated.find((e) => e.key === extra.key);
    if (ev) lastEvents.set(ev.key, ev);
    openEvent(extra.key);
  }, 50);
}
if (NATIVE) Notif()?.addListener?.('localNotificationActionPerformed', (a) => openFromReminder(a?.notification?.extra));

function downloadIcs() {
  if (!index) return;
  const items = upcoming(365).map((ev) => ({ key: ev.key, date: ev.date, utc: eventUtc(ev, TZ), title: evTitle(ev), desc: evSub(ev), url: evLink(ev) }));
  if (!items.length) {
    toast(t('set.icsEmpty'));
    return;
  }
  saveFile('k-alendar.ics', buildIcs(items, { name: 'K-alendar', alarms: store.alarms() }), 'text/calendar');
}

// ---------- avviso di aggiornamento
// Sito: si confronta la versione con app/changelog.json sul sito. App Android: con l'ultima versione
// pubblicata su GitHub (così l'avviso arriva solo quando l'APK c'è davvero). "Più tardi" la nasconde
// fino alla versione dopo.

const RELEASES = 'https://github.com/cyberkawaii/k-alendar/releases/latest';
const SKIP_KEY = 'kalendar.skipUpdate';
let lastUpdateCheck = 0;

async function checkUpdate() {
  if (Date.now() - lastUpdateCheck < 30 * 60 * 1000 || !navigator.onLine) return;
  lastUpdateCheck = Date.now();
  try {
    const log = await (await fetch(`${NATIVE ? SITE : ''}changelog.json`, { cache: 'no-store' })).json();
    let latest = log.versions[0].v;
    if (NATIVE) {
      // versione dell'ultimo APK: nelle note della versione c'è "app-version: 0.8.0"
      const rel = await (await fetch('https://api.github.com/repos/cyberkawaii/k-alendar/releases/latest', { cache: 'no-store' })).json();
      latest = (String(rel.body || '').match(/app-version:\s*([\d.]+)/) || [])[1];
      if (!latest) return;
    }
    if (!newerVersion(latest, APP_VERSION) || localStorage.getItem(SKIP_KEY) === latest || sheet.open) return;
    const news = log.versions.filter((x) => newerVersion(x.v, APP_VERSION) && !newerVersion(x.v, latest));
    const lang = currentLang() === 'it' ? 'it' : 'en';
    openSheet(`<div class="hero"><button class="close-btn" data-close aria-label="${esc(t('det.close'))}">✕</button></div>
      <div class="sheet-body">
        <h2 class="sheet-h">${UI_ICONS.spark}<span>${esc(t('upd.title', { v: latest }))}</span></h2>
        <p class="muted small">${esc(t(NATIVE ? 'upd.appHelp' : 'upd.siteHelp'))}</p>
        ${news.map((x) => `<h3>${esc(t('upd.version', { v: x.v }))}</h3><ul class="news">${(x[lang] || x.en).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`).join('')}
        <div class="btn-row" style="margin-top:18px">
          ${NATIVE ? `<a class="btn" href="${RELEASES}" target="_blank" rel="noopener">${esc(t('upd.download'))}</a>` : `<button class="btn" data-update>${esc(t('upd.reload'))}</button>`}
          <button class="btn ghost" data-skipupdate="${esc(latest)}">${esc(t('upd.later'))}</button>
        </div>
      </div>`);
  } catch {
    /* senza connessione o GitHub non risponde: si riprova più tardi */
  }
}

async function applyUpdate() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
  } catch {
    /* niente */
  }
  location.reload();
}

let lastDataLoad = 0;
let lastToday = todayIn(TZ);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  checkUpdate();
  const nowDay = todayIn(TZ);
  const dayChanged = nowDay !== lastToday;
  if (dayChanged) {
    lastToday = nowDay;
    calState.y = null; // aggiorna "Oggi" se l'app è rimasta aperta fino al giorno dopo
    if (index) {
      render();
      syncReminders(true);
    }
  }
  if (navigator.onLine && (dayChanged || Date.now() - lastDataLoad > 3 * 3600 * 1000)) {
    loadData();
  }
});

// ---------- tema, lingua e avvio

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  const dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]').content = dark ? '#000000' : '#f7f5fb';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(store.get().theme));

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
  syncReminders();
});

window.addEventListener('hashchange', () => {
  mineEdit = false;
  if (readSharedLink()) return render();
  if (sheet.open) sheet.close();
  render();
  view.focus({ preventScroll: true });
  scrollTo(0, 0);
});

// L'app Android contiene una copia dei dati del giorno in cui è stata costruita: per avere le novità
// li legge dal sito (aggiornato ogni giorno dal robot) e, senza connessione, usa la copia interna.
const SITE = 'https://cyberkawaii.github.io/k-alendar/';
// L'ultima copia scaricata resta nella memoria dell'app: senza connessione si usa quella, non i dati
// (più vecchi) del giorno in cui l'app è stata costruita.
async function loadJson(url) {
  if (NATIVE) {
    const FS = window.Capacitor?.Plugins?.Filesystem;
    const path = `copia-${url.replace(/[^a-z0-9.]/gi, '-')}`;
    try {
      const res = await fetch(SITE + url, { cache: 'no-cache' });
      if (res.ok) {
        const text = await res.text();
        const data = JSON.parse(text);
        FS?.writeFile({ path, data: text, directory: 'DATA', encoding: 'utf8' }).catch(() => {});
        return data;
      }
    } catch {
      /* senza connessione: ultima copia scaricata */
    }
    try {
      const saved = await FS?.readFile({ path, directory: 'DATA', encoding: 'utf8' });
      if (saved?.data) return JSON.parse(saved.data);
    } catch {
      /* nessuna copia: quella dentro l'app */
    }
  }
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}
// foto arrivate dopo la costruzione dell'app Android: si prendono dal sito (anche lo sfondo sfocato)
if (NATIVE) {
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img.tagName !== 'IMG' || img.dataset.remote) return;
      const path = img.getAttribute('src') || '';
      if (!path.startsWith('img/')) return;
      img.dataset.remote = 1;
      const remote = SITE + path;
      img.src = remote;
      const blur = img.parentElement?.querySelector('.ph-blur') || img.closest('.hero')?.querySelector('.hero-bg');
      if (blur) blur.style.backgroundImage = `url('${remote}')`;
    },
    true,
  );
}

let loadingData = false;
async function loadData() {
  if (loadingData) return;
  loadingData = true;
  try {
    const [cat, pics, evs] = await Promise.allSettled([loadJson('data/catalog.json'), loadJson('data/photos.json'), loadJson('data/events.json')]);
    if (pics.status === 'fulfilled') photos = pics.value.photos || {};
    if (evs.status === 'fulfilled') eventsData = { sources: {}, events: [], facts: [], ...evs.value };
    if (cat.status === 'fulfilled') {
      index = indexCatalog(cat.value);
      const n = store.remap(cat.value.moved || {});
      if (n) console.info(`${n} artisti seguiti ora hanno un nuovo codice`);
      lastDataLoad = Date.now();
    } else if (!index) {
      console.error('Catalogo non caricato', cat.reason);
      catalogError = true;
    }
    render();
    refreshSheet();
    syncReminders();
    if (pendingOpen) openFromReminder(pendingOpen);
    if (pendingShare) openShared();
    setTimeout(checkUpdate, 3000);
  } finally {
    loadingData = false;
  }
}

applyTheme(store.get().theme);
lastLang = chooseLang(store.get().lang);
readSharedLink();
render();
loadData();

if (!NATIVE && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
