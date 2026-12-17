import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReminders, buildIcs, notifId, eventUtc } from '../app/js/reminders.js';

const label = (ev) => ({ title: ev.key, body: 'b' });

test('promemoria: alle 9 del mattino, o all’ora dell’uscita; niente passato; niente doppioni', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  const dated = [
    { key: 'a', date: '2026-12-06' }, // oggi alle 9: già passato
    { key: 'b', date: '2026-12-08' },
    { key: 'c', date: '2026-12-07', localTime: '10:00' },
    { key: 'b', date: '2026-12-08' },
  ];
  const r = buildReminders(dated, { tz: 'Europe/Rome', now, label });
  assert.deepEqual(r.map((x) => [x.title, x.at.toISOString()]), [
    ['c', '2026-12-07T09:00:00.000Z'],
    ['b', '2026-12-08T08:00:00.000Z'],
  ]);
  assert.equal(r[0].id, notifId('c'));
  assert.ok(Number.isInteger(r[0].id) && r[0].id > 0 && r[0].id <= 2000000000);
});

test('promemoria: al massimo quanti ne servono', () => {
  const dated = Array.from({ length: 100 }, (_, i) => ({ key: `k${i}`, date: `2027-01-${String((i % 28) + 1).padStart(2, '0')}` }));
  assert.equal(buildReminders(dated, { tz: 'UTC', now: new Date('2026-12-01'), label, max: 60 }).length, 60);
});

test('file .ics: giornata intera o con l’ora, testo protetto', () => {
  const ics = buildIcs(
    [
      { key: 'bday:P1:2026', date: '2026-12-31', title: 'Mina, 26; auguri' },
      { key: 'ev:x', date: '2026-12-09', utc: eventUtc({ date: '2026-12-09', localTime: '10:00' }, 'Europe/Rome'), title: 'X · Song', url: 'https://example.org/a' },
    ],
    { now: new Date('2026-12-06T00:00:00Z') },
  );
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101'));
  assert.ok(ics.includes('SUMMARY:Mina\\, 26\\; auguri'));
  assert.ok(ics.includes('DTSTART:20261209T090000Z'));
  assert.ok(ics.includes('URL:https://example.org/a'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  const enc = new TextEncoder();
  assert.ok(ics.split('\r\n').every((l) => enc.encode(l).length <= 75));
});

test('file .ics: righe lunghe con emoji e coreano spezzate a 75 byte senza rovinare i caratteri, URL intatti', () => {
  const longTitle = '💿 스트레이 키즈 · ' + '가나다라마바사 '.repeat(8) + '🎂✨🌟';
  const url = 'https://example.org/a,b;c?x=1';
  const ics = buildIcs([{ key: 'ev:long', date: '2026-12-31', title: longTitle, url }], { now: new Date('2026-12-06T00:00:00Z') });
  const enc = new TextEncoder();
  const lines = ics.split('\r\n');
  assert.ok(lines.every((l) => enc.encode(l).length <= 75), 'ogni riga sta nei 75 byte UTF-8');
  assert.ok(!ics.includes('\uFFFD'), 'nessun carattere rotto');
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes(`URL:${url}\r\n`), 'virgole e punti e virgola nell’URL restano intatti');
});
