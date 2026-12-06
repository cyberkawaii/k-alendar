// Prove automatiche con dati inventati: date di nascita da Wikipedia, foto da Commons, nomi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBirthTemplate, better } from '../scripts/lib/birthdays.mjs';
import { isFreeLicense, cleanArtist, photoName } from '../scripts/lib/commons.mjs';
import { buildCatalog, isLatin, commonsFile } from '../scripts/lib/catalog-build.mjs';

test('data di nascita dal riquadro di Wikipedia', () => {
  assert.equal(parseBirthTemplate('| birth_date = {{birth date and age|2000|3|20|df=y}}'), '2000-03-20');
  assert.equal(parseBirthTemplate('{{Birth date and age|df=yes|1999|12|1}}'), '1999-12-01');
  assert.equal(parseBirthTemplate('| 출생일 = {{출생일과 나이|2001|2|8}}'), '2001-02-08');
  assert.equal(parseBirthTemplate('{{birth date and age|2001|2}}'), '2001-02', 'solo mese: niente giorno inventato');
  assert.equal(parseBirthTemplate('{{birth date and age|2001|2|31}}'), null, 'data impossibile');
  assert.equal(parseBirthTemplate('nessun riquadro'), null);
  assert.equal(parseBirthTemplate('{{birth date and age|abc|1|1}}'), null);
});

test('una data nuova si usa solo se più precisa e compatibile', () => {
  assert.equal(better(undefined, '2000-03-20'), '2000-03-20');
  assert.equal(better('2000', '2000-03-20'), '2000-03-20');
  assert.equal(better('2001', '2000-03-20'), null, 'contraddice Wikidata: non si usa');
  assert.equal(better('2000-03-20', '2000-03-21'), null);
  assert.equal(better('2000', null), null);
});

test('foto: solo licenze libere, autore in testo semplice', () => {
  assert.ok(isFreeLicense('CC BY-SA 4.0'));
  assert.ok(isFreeLicense('CC BY 2.0'));
  assert.ok(isFreeLicense('CC0'));
  assert.ok(isFreeLicense('Public domain'));
  assert.ok(!isFreeLicense('CC BY-NC 2.0'));
  assert.ok(!isFreeLicense('Fair use'));
  assert.ok(!isFreeLicense(''));
  assert.equal(cleanArtist('<a href="//x">Kim &amp; Lee</a>'), 'Kim & Lee');
  assert.equal(photoName('Q1'), 'Q1.webp');
  assert.equal(commonsFile('http://commons.wikimedia.org/wiki/Special:FilePath/Foo%20bar.jpg'), 'Foo bar.jpg');
});

test('nomi: se manca l’inglese si usa il nome latino più comune, non il coreano', () => {
  assert.ok(isLatin('Kai'));
  assert.ok(!isLatin('카이'));
  const { catalog } = buildCatalog({
    generated: 'x',
    seeds: [{ a: 'Q1', kind: 'group' }],
    labels: [
      { a: 'Q1', l: 'Starlight', lLang: 'en', t: 'label' },
      { a: 'Q5', l: '카이', lLang: 'ko', t: 'label' },
      { a: 'Q5', l: 'Kai', lLang: 'it', t: 'label' },
      { a: 'Q5', l: 'Kai', lLang: 'fr', t: 'label' },
      { a: 'Q5', l: 'Kai (piosenkarz)', lLang: 'pl', t: 'label' },
      { a: 'Q5', l: 'Kim Jong-in', lLang: 'es', t: 'label' },
      { a: 'Q6', l: '윈터', lLang: 'ko', t: 'label' },
      { a: 'Q6', l: 'Winter', lLang: 'mul', t: 'label' },
    ],
    times: [],
    items: [{ a: 'Q5', prop: 'P18', v: 'http://commons.wikimedia.org/wiki/Special:FilePath/Kai%202019.jpg' }],
    members: [
      { g: 'Q1', m: 'Q5', rank: 'x', human: 'true' },
      { g: 'Q1', m: 'Q6', rank: 'x', human: 'true' },
    ],
  });
  assert.equal(catalog.people.Q5.n, 'Kai');
  assert.equal(catalog.people.Q5.ko, '카이');
  assert.equal(catalog.people.Q5.img, 'Kai 2019.jpg');
  assert.equal(catalog.people.Q6.n, 'Winter');
});
