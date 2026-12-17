// Prove automatiche con dati inventati: costruzione del catalogo da Wikidata.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, toDate, resolveDates, cleanName, looksIncomplete } from '../scripts/lib/catalog-build.mjs';

const PREF = 'http://wikiba.se/ontology#PreferredRank';
const NORM = 'http://wikiba.se/ontology#NormalRank';
const DEPR = 'http://wikiba.se/ontology#DeprecatedRank';

// Due gruppi inventati con due persone omonime ("Mina"), una sotto-unità e un ex membro.
function fakeInput(overrides = {}) {
  return {
    generated: '2026-01-01T00:00:00Z',
    overrides,
    seeds: [
      { a: 'Q1', kind: 'group' },
      { a: 'Q2', kind: 'group' },
      { a: 'Q3', kind: 'group' },
      { a: 'Q30', kind: 'person' },
    ],
    labels: [
      { a: 'Q1', l: 'Starlight', lLang: 'en', t: 'label' },
      { a: 'Q1', l: '스타라이트', lLang: 'ko', t: 'label' },
      { a: 'Q1', l: 'STL', lLang: 'en', t: 'alt' },
      { a: 'Q2', l: 'Moonbeam', lLang: 'en', t: 'label' },
      { a: 'Q3', l: 'Starlight Unit', lLang: 'en', t: 'label' },
      { a: 'Q10', l: 'Mina', lLang: 'en', t: 'label' },
      { a: 'Q10', l: '미나 (가수)', lLang: 'ko', t: 'label' },
      { a: 'Q11', l: 'Joon', lLang: 'en', t: 'label' },
      { a: 'Q20', l: 'Mina', lLang: 'en', t: 'label' },
      { a: 'Q30', l: 'Solo Star', lLang: 'en', t: 'label' },
    ],
    times: [
      { a: 'Q1', prop: 'P571', t: '2019-01-01T00:00:00Z', p: '9', rank: NORM },
      { a: 'Q1', prop: 'P2031', t: '2019-04-02T00:00:00Z', p: '11', rank: NORM },
      { a: 'Q10', prop: 'P569', t: '2001-05-06T00:00:00Z', p: '11', rank: NORM },
      { a: 'Q11', prop: 'P569', t: '1999-01-01T00:00:00Z', p: '9', rank: NORM },
      // due date diverse per la stessa persona, nessuna preferita: non si sceglie
      { a: 'Q20', prop: 'P569', t: '2002-02-02T00:00:00Z', p: '11', rank: NORM },
      { a: 'Q20', prop: 'P569', t: '2003-03-03T00:00:00Z', p: '11', rank: NORM },
      // data preferita contro data normale: vince la preferita
      { a: 'Q30', prop: 'P569', t: '1995-07-07T00:00:00Z', p: '11', rank: PREF },
      { a: 'Q30', prop: 'P569', t: '1996-08-08T00:00:00Z', p: '11', rank: NORM },
    ],
    items: [{ a: 'Q1', prop: 'P434', v: 'mbid-1' }],
    members: [
      { g: 'Q1', m: 'Q10', rank: NORM, human: 'true' },
      { g: 'Q1', m: 'Q10', rank: NORM, human: 'true' }, // stessa cosa vista dall'altra direzione
      { g: 'Q1', m: 'Q11', rank: NORM, human: 'true', s: '2019-01-01T00:00:00Z', sP: '9', e: '2021-06-30T00:00:00Z', eP: '11' },
      { g: 'Q1', m: 'Q11', rank: NORM, human: 'true', s: '2019-04-02T00:00:00Z', sP: '11' },
      { g: 'Q2', m: 'Q20', rank: NORM, human: 'true' },
      { g: 'Q2', m: 'Q99', rank: DEPR, human: 'true' }, // appartenenza segnata come sbagliata
      { g: 'Q1', m: 'Q3', rank: NORM, human: 'false' }, // sotto-unità
      { g: 'Q1', m: 'Q12', rank: NORM, human: 'true' }, // persona senza nome: scartata
    ],
  };
}

test('le date tengono solo la precisione che hanno', () => {
  assert.equal(toDate('2000-03-20T00:00:00Z', '11'), '2000-03-20');
  assert.equal(toDate('+2000-03-01T00:00:00Z', '10'), '2000-03');
  assert.equal(toDate('2000-01-01T00:00:00Z', '9'), '2000');
  assert.equal(toDate('2000-01-01T00:00:00Z', '8'), null);
  assert.equal(toDate('-0500-01-01T00:00:00Z', '9'), null);
});

test('date in conflitto: mai scegliere a caso', () => {
  assert.deepEqual(resolveDates([{ date: '2000' }, { date: '2000-03-20' }]), { date: '2000-03-20' });
  const r = resolveDates([{ date: '2000-03-20' }, { date: '2001-03-20' }]);
  assert.equal(r.date, null);
  assert.ok(r.conflict);
  assert.deepEqual(resolveDates([{ date: '2000-03-20', rank: 'preferred' }, { date: '2001-03-20' }]), { date: '2000-03-20' });
  assert.deepEqual(resolveDates([{ date: '2000-03-20', rank: 'deprecated' }]), { date: null });
});

test('i nomi coreani perdono le parentesi di Wikipedia', () => {
  assert.equal(cleanName('미나 (가수)'), '미나');
  assert.equal(cleanName('아이엔'), '아이엔');
});

test('catalogo: gruppi, membri, sotto-unità, omonimi', () => {
  const { catalog, warnings } = buildCatalog(fakeInput());
  const a = catalog.artists.Q1;
  assert.equal(a.n, 'Starlight');
  assert.equal(a.ko, '스타라이트');
  assert.deepEqual(a.al, ['STL']);
  assert.equal(a.d, '2019-04-02', 'il debutto più preciso vince');
  assert.equal(a.mb, 'mbid-1');
  // Q10 una volta sola anche se arriva da due direzioni; Q11 ex membro con date unite; Q12 senza nome tolto
  assert.deepEqual(a.m, [['Q10'], ['Q11', '2019-04-02', '2021-06-30']]);
  assert.equal(catalog.artists.Q3.p, 'Q1', 'sotto-unità collegata al gruppo');
  assert.equal(catalog.artists.Q2.m.length, 1, 'appartenenza deprecata ignorata');
  // omonimi: due codici diversi, nessuna fusione per nome
  assert.equal(catalog.people.Q10.n, 'Mina');
  assert.equal(catalog.people.Q20.n, 'Mina');
  assert.equal(catalog.people.Q10.ko, '미나');
  assert.equal(catalog.people.Q10.b, '2001-05-06');
  assert.equal(catalog.people.Q11.b, '1999', 'solo l’anno se si sa solo l’anno');
  assert.equal(catalog.people.Q20.b, undefined, 'date in conflitto: nessuna data');
  assert.ok(warnings.some((w) => w.includes('Q20')));
  assert.equal(catalog.people.Q30.b, '1995-07-07');
  assert.equal(catalog.people.Q30.solo, 1);
  assert.equal(catalog.people.Q12, undefined);
});

test('correzioni a mano: applicate solo con una fonte', () => {
  const { catalog } = buildCatalog(
    fakeInput({
      excludeMembers: [{ group: 'Q1', person: 'Q10' }],
      artists: { Q2: { d: '2020-10-10', source: 'https://example.org/moonbeam' } },
      people: { Q20: { b: '2002-02-02', source: 'https://example.org/mina' } },
    }),
  );
  assert.deepEqual(catalog.artists.Q1.m, [['Q11', '2019-04-02', '2021-06-30']]);
  assert.equal(catalog.artists.Q2.d, '2020-10-10');
  assert.equal(catalog.artists.Q2.src.d, 'https://example.org/moonbeam');
  assert.equal(catalog.people.Q20.b, '2002-02-02');

  assert.throws(() => buildCatalog(fakeInput({ artists: { Q2: { d: '2020-10-10' } } })), /senza fonte/);
  assert.throws(() => buildCatalog(fakeInput({ artists: { Q2: { boh: 1, source: 'https://x.org' } } })), /Campo sconosciuto/);
});

test('protezione dalle risposte a metà', () => {
  const many = (n, extraKp = 0) => ({
    artists: {
      ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`Q${i}`, {}])),
      ...Object.fromEntries(Array.from({ length: extraKp }, (_, i) => [`kp-g${i}`, { kpOnly: 1 }])),
    },
  });
  assert.equal(looksIncomplete(many(100), many(95)), false);
  assert.equal(looksIncomplete(many(100), many(40)), true);
  assert.equal(looksIncomplete(many(100, 60), many(98)), false, 'gli artisti solo di kprofiles non falsano il confronto con Wikidata');
  assert.equal(looksIncomplete(null, many(1)), false);
});
