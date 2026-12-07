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

/**
 * @param dated eventi di eventsInRange (già nel fuso di chi usa l'app)
 * @param label (ev) => { title, body }
 * @returns notifiche future, al massimo `max`, le più vicine
 */
export function buildReminders(dated, { tz, now = new Date(), label, max = 60 }) {
  const out = [];
  const seen = new Set();
  for (const ev of dated) {
    if (seen.has(ev.key)) continue;
    seen.add(ev.key);
    const at = eventUtc(ev, tz) || zonedToUtc(ev.date, REMIND_HOUR, tz);
    if (at <= now) continue;
    out.push({ id: notifId(ev.key), key: ev.key, date: ev.date, at, ...label(ev) });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, max);
}

// ---------- file .ics (standard dei calendari: Apple, Google, Outlook)

const icsText = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsDate = (d) => d.replace(/-/g, '');
const icsUtc = (dt) => dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// righe lunghe spezzate a 75 caratteri, come vuole lo standard
function fold(line) {
  const parts = [];
  let rest = line;
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74));
    rest = ' ' + rest.slice(74);
  }
  parts.push(rest);
  return parts.join('\r\n');
}

/**
 * @param items [{ key, date (AAAA-MM-GG), utc? (Date, se c'è l'ora), title, desc?, url? }]
 */
export function buildIcs(items, { name = 'K-alendar', now = new Date() } = {}) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//K-alendar//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsText(name)}`];
  for (const it of items) {
    L.push('BEGIN:VEVENT', `UID:${icsText(it.key)}@k-alendar`, `DTSTAMP:${icsUtc(now)}`);
    if (it.utc) {
      L.push(`DTSTART:${icsUtc(it.utc)}`, `DTEND:${icsUtc(new Date(it.utc.getTime() + 3600000))}`);
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(it.title)}`, 'TRIGGER:PT0M', 'END:VALARM');
    } else {
      L.push(`DTSTART;VALUE=DATE:${icsDate(it.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(it.date, 1))}`);
      // giornata intera: avviso alle 9 del mattino
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(it.title)}`, 'TRIGGER:PT9H', 'END:VALARM');
    }
    L.push(`SUMMARY:${icsText(it.title)}`);
    if (it.desc) L.push(`DESCRIPTION:${icsText(it.desc)}`);
    if (it.url) L.push(`URL:${icsText(it.url)}`);
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
