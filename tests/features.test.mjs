// Prove delle funzioni della 0.10.0: promemoria a scelta, calendari in abbonamento, novità, archivio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReminders, buildIcs, cleanAlarms, notifId } from '../app/js/reminders.js';
import { cleanState } from '../app/js/store.js';
import { eventTitle, eventSub } from '../app/js/labels.js';
import { tIn } from '../app/js/i18n.js';
import { mergeWithPrevious } from '../scripts/lib/kprofiles.mjs';

const TZ = 'Europe/Rome';

test('promemoria: una settimana prima, il giorno prima e il giorno stesso', () => {
  const ev = { key: 'ev:x', date: '2027-01-10' };
  const list = buildReminders([ev], { tz: TZ, now: new Date('2027-01-01T00:00:00Z'), alarms: [7, 1, 0], label: (e, before) => ({ title: String(before) }) });
  assert.deepEqual(list.map((r) => r.title), ['7', '1', '0']);
  assert.equal(new Set(list.map((r) => r.id)).size, 3, 'ogni avviso ha il suo numero');
  assert.equal(list[2].id, notifId('ev:x'), 'quello del giorno stesso tiene il numero di prima');
  assert.equal(list[0].at.toISOString(), '2027-01-03T08:00:00.000Z', 'alle 9 di Roma, 7 giorni prima');
  // avvisi già passati: non si mettono
  const late = buildReminders([ev], { tz: TZ, now: new Date('2027-01-05T00:00:00Z'), alarms: [7, 1, 0], label: () => ({}) });
  assert.equal(late.length, 2);
});

test('scelta degli avvisi: solo valori conosciuti, in ordine', () => {
  assert.deepEqual(cleanAlarms([0, 7, 99, 'x']), [7, 0]);
  assert.deepEqual(cleanAlarms(null), [0]);
});

test('file calendario: avvisi scelti e aggiornamento per gli abbonamenti', () => {
  const now = new Date('2027-01-01T00:00:00Z');
  const ics = buildIcs(
    [
      { key: 'a', date: '2027-01-10', title: 'Tutto il giorno' },
      { key: 'b', date: '2027-01-11', utc: new Date('2027-01-11T09:00:00Z'), title: 'Con ora' },
    ],
    { now, alarms: [7, 1, 0], refresh: 'PT12H' },
  );
  assert.match(ics, /REFRESH-INTERVAL;VALUE=DURATION:PT12H/);
  for (const tr of ['-P6DT15H', '-PT15H', 'PT9H', '-P7D', '-P1D', 'PT0M']) assert.ok(ics.includes(`TRIGGER:${tr}\r\n`), tr);
  const plain = buildIcs([{ key: 'a', date: '2027-01-10', title: 'x' }], { now });
  assert.equal((plain.match(/BEGIN:VALARM/g) || []).length, 1, 'senza scelta: un avviso, come prima');
  assert.doesNotMatch(plain, /REFRESH-INTERVAL/);
});

test('dati salvati: novità e avvisi controllati', () => {
  const s = cleanState({ follow: { Q1: {} }, seen: { 'ev:a': '2027-01-10', 'ev:b': '2027-02', 'ev:c': 'domani', 'ev:d': 5 }, seenAt: 123, alarms: [1, 0, 42] });
  assert.deepEqual(s.seen, { 'ev:a': '2027-01-10', 'ev:b': '2027-02' });
  assert.equal(s.seenAt, 123);
  assert.deepEqual(s.alarms, [1, 0]);
  assert.equal(cleanState({ seen: { 'ev:a': '2027-01-10' } }).seen, undefined, 'senza la data dell’ultima visita non vale');
  assert.equal(cleanState({ alarms: [99] }).alarms, undefined);
});

test('testi degli eventi uguali per app e calendari in abbonamento', () => {
  const ctx = { t: (k, v) => tIn('it', k, v), name: (id) => ({ Q1: 'BTS' })[id] || id, personLabel: () => 'Jin (BTS)', isGroup: (id) => id === 'Q1' };
  const ctxEn = { ...ctx, t: (k, v) => tIn('en', k, v) };
  assert.equal(eventTitle({ type: 'birthday', person: 'Q2', age: 34 }, ctx), 'Jin (BTS) compie 34 anni');
  assert.equal(eventTitle({ type: 'release', artists: ['Q1'], title: 'Arirang' }, ctx), 'BTS · Arirang');
  assert.equal(eventTitle({ type: 'releaseAnniversary', artists: ['Q1'], years: 1, title: 'Arirang' }, ctx), 'BTS · 1 anno di «Arirang»');
  assert.equal(eventTitle({ type: 'releaseAnniversary', artists: ['Q1'], years: 1, title: null }, ctx), 'BTS · 1 anno dall’uscita');
  assert.equal(eventTitle({ type: 'releaseAnniversary', artists: ['Q1'], years: 2, title: '' }, ctxEn), 'BTS · 2 years since release');
  assert.equal(eventTitle({ type: 'debutAnniversary', artist: 'Q1', years: 1 }, ctxEn), 'BTS · 1 year since debut');
  assert.equal(eventSub({ type: 'birthday', person: 'Q2', via: ['Q1'] }, ctx), 'BTS');
  assert.equal(tIn('en', 'ev.birthday', { name: 'Jin', age: 34 }), 'Jin turns 34');
});

test('archivio: le uscite passate restano un anno', () => {
  const prev = [
    { id: 'kp:old', date: '2029-12-01', status: 'confirmed' },
    { id: 'kp:year', date: '2029-12-10', status: 'confirmed' },
    { id: 'kp:recent', date: '2030-11-01', status: 'confirmed' },
  ];
  const out = mergeWithPrevious(prev, [], { today: '2030-12-05', sourceOk: true }).map((e) => e.id);
  assert.deepEqual(out, ['kp:year', 'kp:recent']);
});
