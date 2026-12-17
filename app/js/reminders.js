// Promemoria: notifiche sul telefono (app Android) e file calendario .ics (per iPhone e per chiunque).
// Solo regole, niente schermo: le prove automatiche le controllano.
// Si avvisa solo per eventi con il giorno preciso: con solo il mese non c'è niente da avvisare.

import { zonedToUtc, addDays } from './events.js';
import { hash } from './core.js';

export const REMIND_HOUR = '09:00';

// numero intero stabile per ogni evento (Android vuole un numero, non un testo)
export const notifId = (key) => (hash(key) % 2000000000) + 1;

// istante esatto di un evento con l'ora (eventsInRange ha già messo giorno e ora nel fuso di chi usa l'app);
// senza ora: null. Si avvisa all'ora dell'uscita se si sa, altrimenti alle 9 del mattino.
export const eventUtc = (ev, tz) => (ev.localTime ? zonedToUtc(ev.date, ev.localTime, tz) : null);

// quando avvisare, in giorni prima dell'evento: 0 = il giorno stesso, 1 = il giorno prima, 7 = una settimana prima
export const ALARMS = [7, 1, 0];
export const cleanAlarms = (list) => (Array.isArray(list) ? ALARMS.filter((a) => list.includes(a)) : [0]);

/**
 * @param dated eventi di eventsInRange (già nel fuso di chi usa l'app)
 * @param label (ev, before) => { title, body }   before: giorni prima dell'evento
 * @param alarms giorni prima in cui avvisare (vedi ALARMS)
 * @returns notifiche future, al massimo `max`, le più vicine
 */
export function buildReminders(dated, { tz, now = new Date(), label, max = 60, alarms = [0] }) {
  const out = [];
  const seen = new Set();
  for (const ev of dated) {
    if (seen.has(ev.key)) continue;
    seen.add(ev.key);
    for (const before of alarms) {
      // il giorno stesso: all'ora dell'uscita se si sa; prima: alle 9 del mattino di quel giorno
      const at = before ? zonedToUtc(addDays(ev.date, -before), REMIND_HOUR, tz) : eventUtc(ev, tz) || zonedToUtc(ev.date, REMIND_HOUR, tz);
      if (at <= now) continue;
      out.push({ id: notifId(before ? `${ev.key}:${before}` : ev.key), key: ev.key, date: ev.date, at, before, ...label(ev, before) });
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, max);
}

// ---------- file .ics (standard dei calendari: Apple, Google, Outlook)

const icsText = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsDate = (d) => d.replace(/-/g, '');
const icsUtc = (dt) => dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// righe lunghe spezzate a 75 byte UTF-8, come vuole lo standard (senza mai spezzare emoji o caratteri coreani)
const utf8 = new TextEncoder();
function fold(line) {
  if (utf8.encode(line).length <= 75) return line;
  const parts = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const cb = utf8.encode(ch).length;
    if (bytes + cb > 75 && cur) {
      parts.push(cur);
      cur = ' ' + ch;
      bytes = 1 + cb;
    } else {
      cur += ch;
      bytes += cb;
    }
  }
  if (cur) parts.push(cur);
  return parts.join('\r\n');
}

// avviso n giorni prima: per un evento con l'ora, rispetto all'ora; per la giornata intera, alle 9 del mattino
function trigger(before, timed) {
  if (timed) return before ? `-P${before}D` : 'PT0M';
  if (!before) return 'PT9H';
  return before === 1 ? '-PT15H' : `-P${before - 1}DT15H`;
}

/**
 * @param items [{ key, date (AAAA-MM-GG), utc? (Date, se c'è l'ora), title, desc?, url? }]
 * @param alarms giorni prima in cui avvisare (0 = il giorno stesso)
 * @param refresh per i calendari in abbonamento: ogni quanto ricontrollare (es. 'PT12H')
 */
export function buildIcs(items, { name = 'K-alendar', now = new Date(), alarms = [0], refresh = null } = {}) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//K-alendar//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsText(name)}`];
  if (refresh) L.push(`REFRESH-INTERVAL;VALUE=DURATION:${refresh}`, `X-PUBLISHED-TTL:${refresh}`);
  for (const it of items) {
    L.push('BEGIN:VEVENT', `UID:${icsText(it.key)}@k-alendar`, `DTSTAMP:${icsUtc(now)}`);
    if (it.utc) {
      L.push(`DTSTART:${icsUtc(it.utc)}`, `DTEND:${icsUtc(new Date(it.utc.getTime() + 3600000))}`);
    } else {
      L.push(`DTSTART;VALUE=DATE:${icsDate(it.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(it.date, 1))}`);
    }
    for (const before of alarms) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(it.title)}`, `TRIGGER:${trigger(before, Boolean(it.utc))}`, 'END:VALARM');
    L.push(`SUMMARY:${icsText(it.title)}`);
    if (it.desc) L.push(`DESCRIPTION:${icsText(it.desc)}`);
    if (it.url) L.push(`URL:${String(it.url).replace(/[\r\n]+/g, '')}`);
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
