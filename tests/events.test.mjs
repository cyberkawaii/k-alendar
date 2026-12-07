// Prove automatiche con dati inventati: calendario, fusi orari, curiosità.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventsInRange, zonedToUtc, localParts, addDays, monthGrid, visible, colorFor, staleSources, followedScope } from '../app/js/events.js';
import { buildFacts, pickFact } from '../app/js/facts.js';

const catalog = {
  artists: {
    G1: { n: 'Starlight', d: '2019-04-02', m: [['P1'], ['P2'], ['P3'], ['P4', '2019', '2021']] },
    G2: { n: 'Moonbeam', d: '2020', m: [['P5']] },
    G3: { n: 'Starlight Unit', p: 'G1', m: [['P1']] },
  },
  people: {
    P1: { n: 'Mina', b: '2000-12-10' },
    P2: { n: 'Joon', b: '2000-12-25' },
    P3: { n: 'Leap', b: '2004-02-29' },
    P4: { n: 'Gone', b: '1999-12-11' }, // ex membro: il suo compleanno non arriva tramite il gruppo
    P5: { n: 'Mina', b: '2001-03' }, // solo il mese: niente compleanno nel calendario
    P6: { n: 'Solo', b: '1995-12-12', solo: 1 },
  },
};

test('chi entra nel calendario: membri attuali dei gruppi seguiti e persone seguite', () => {
  const { people, groups } = followedScope(catalog, ['G1', 'P6', 'P1']);
  assert.deepEqual([...groups], ['G1']);
  assert.deepEqual(people.get('P1'), ['G1', 'P1']);
  assert.ok(people.has('P6'));
  assert.ok(!people.has('P4'), 'gli ex membri no');
});

test('compleanni e anniversari calcolati ogni anno', () => {
  const { dated } = eventsInRange({ catalog, followedIds: ['G1', 'G2'], from: '2026-12-01', to: '2026-12-31', tz: 'Europe/Rome' });
  const keys = dated.map((e) => `${e.date} ${e.type} ${e.person || e.artist}`);
  assert.deepEqual(keys, ['2026-12-10 birthday P1', '2026-12-25 birthday P2']);
  assert.equal(dated[0].age, 26);
  const april = eventsInRange({ catalog, followedIds: ['G1', 'G2'], from: '2026-04-01', to: '2026-04-30', tz: 'Europe/Rome' }).dated;
  assert.deepEqual(april.map((e) => [e.type, e.years]), [['debutAnniversary', 7]], 'debutto con solo l’anno (G2): nessun anniversario');
});

test('nati il 29 febbraio: negli anni non bisestili il 28, con la nota', () => {
  const { dated } = eventsInRange({ catalog, followedIds: ['G1'], from: '2027-02-01', to: '2027-03-31', tz: 'UTC' });
  const leap = dated.find((e) => e.person === 'P3');
  assert.equal(leap.date, '2027-02-28');
  assert.equal(leap.leapNote, true);
  const leapYear = eventsInRange({ catalog, followedIds: ['G1'], from: '2028-02-01', to: '2028-03-31', tz: 'UTC' }).dated.find((e) => e.person === 'P3');
  assert.equal(leapYear.date, '2028-02-29');
});

test('fusi orari: 18:00 a Seoul diventa l’ora di chi usa l’app', () => {
  const when = zonedToUtc('2026-12-09', '18:00', 'Asia/Seoul');
  assert.equal(when.toISOString(), '2026-12-09T09:00:00.000Z');
  assert.deepEqual(localParts(when, 'Europe/Rome'), { date: '2026-12-09', time: '10:00' });
  assert.deepEqual(localParts(when, 'America/Los_Angeles'), { date: '2026-12-09', time: '01:00' });
  // a mezzanotte di Seoul in America è ancora il giorno prima
  assert.deepEqual(localParts(zonedToUtc('2026-12-09', '00:00', 'Asia/Seoul'), 'America/New_York'), { date: '2026-12-08', time: '10:00' });
  // ora legale in Europa
  assert.deepEqual(localParts(zonedToUtc('2026-07-01', '18:00', 'Asia/Seoul'), 'Europe/Rome'), { date: '2026-07-01', time: '11:00' });
});

test('uscite: giorno spostato dal fuso, solo-mese a parte, membri portano al gruppo', () => {
  const releases = [
    { id: 'r1', type: 'release', artists: ['G1'], title: 'Nova', date: '2026-12-10', time: '00:00', tz: 'Asia/Seoul', status: 'announced', src: [{ url: 'https://example.org/1' }] },
    { id: 'r2', type: 'release', artists: ['G1'], title: 'Someday', date: '2026-12', status: 'rumor', src: [{ url: 'https://example.org/2' }] },
    { id: 'r3', type: 'release', artists: ['P2'], title: 'Solo song', date: '2026-12-20', status: 'confirmed', src: [{ url: 'https://example.org/3' }] },
    { id: 'r4', type: 'release', artists: ['G2'], title: 'Not followed', date: '2026-12-20', status: 'confirmed', src: [] },
    { id: 'r5', type: 'release', artists: ['G1'], title: 'Old hit', date: '2020-12-15', status: 'confirmed', src: [{ url: 'https://example.org/5' }] },
  ];
  const { dated, undated } = eventsInRange({ catalog, followedIds: ['G1'], releases, from: '2026-12-01', to: '2026-12-31', tz: 'America/New_York' });
  const r1 = dated.find((e) => e.id === 'r1');
  assert.equal(r1.date, '2026-12-09', 'mezzanotte a Seoul = il 9 a New York');
  assert.equal(r1.localTime, '10:00');
  assert.deepEqual(undated.map((e) => e.id), ['r2']);
  assert.deepEqual(dated.find((e) => e.id === 'r3').via, ['G1'], 'uscita di un membro: compare col gruppo');
  assert.ok(!dated.some((e) => e.id === 'r4'));
  const anniv = dated.find((e) => e.type === 'releaseAnniversary');
  assert.equal(anniv.years, 6);
  assert.equal(anniv.date, '2026-12-15');
});

test('filtro per gruppo e colori', () => {
  const ev = { via: ['G1', 'P1'] };
  assert.equal(visible(ev, {}), true);
  assert.equal(visible(ev, { G1: 1 }), true);
  assert.equal(visible(ev, { G1: 1, P1: 1 }), false);
  const colors = { G1: '#111111', P1: '#222222' };
  assert.equal(colorFor(ev, (id) => colors[id]), '#111111');
  assert.equal(colorFor(ev, (id) => colors[id], { G1: 1 }), '#222222');
});

test('griglia del mese', () => {
  const days = monthGrid(2026, 12, 1);
  assert.equal(days[0], '2026-11-30', 'inizia di lunedì');
  assert.equal(days.length % 7, 0);
  assert.ok(days.includes('2026-12-31'));
  assert.equal(monthGrid(2026, 2, 1)[0], '2026-01-26');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('fonti ferme da più di 2 giorni', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  const s = staleSources({ a: { name: 'A', lastOk: '2026-12-10T01:00:00Z' }, b: { name: 'B', lastOk: '2026-12-01T01:00:00Z' } }, now);
  assert.deepEqual(s.map((x) => x.id), ['b']);
});

test('curiosità: solo da fonti esterne, con link, solo per chi segui', () => {
  const extra = [
    { id: 'k1', artist: 'G1', text: 'Fact one', src: { name: 'kprofiles', url: 'https://example.org/p' } },
    { id: 'k2', artist: 'G2', text: 'Not followed', src: { name: 'kprofiles', url: 'https://example.org/q' } },
    { id: 'k3', artist: 'P1', text: 'Member fact', src: { name: 'kprofiles', url: 'https://example.org/r' } },
    { id: 'k4', artist: 'G1', text: 'No source' },
  ];
  const facts = buildFacts({ catalog, followedIds: ['G1'], extra });
  assert.deepEqual(facts.map((f) => f.id), ['k1', 'k3'], 'membro attuale sì, gruppo non seguito no, senza fonte no');
  assert.deepEqual(buildFacts({ catalog, followedIds: ['G1'] }), [], 'nessuna curiosità inventata dai nostri dati');
});

test('curiosità a caso, mai la stessa due volte di fila', () => {
  const facts = [{ id: 'a' }, { id: 'b' }];
  for (let i = 0; i < 20; i++) assert.equal(pickFact(facts, 'a', Math.random).id, 'b');
  assert.equal(pickFact([{ id: 'a' }], 'a').id, 'a');
  assert.equal(pickFact([], null), null);
});

test('due viste: uscite e ricorrenze', async () => {
  const { inCalKind } = await import('../app/js/events.js');
  assert.ok(inCalKind({ type: 'release' }, 'releases'));
  assert.ok(inCalKind({ type: 'debut' }, 'releases'));
  assert.ok(!inCalKind({ type: 'birthday' }, 'releases'));
  for (const type of ['birthday', 'debutAnniversary', 'releaseAnniversary']) assert.ok(inCalKind({ type }, 'occasions'));
  assert.ok(!inCalKind({ type: 'release' }, 'occasions'));
});
