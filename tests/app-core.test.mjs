// Prove automatiche con dati inventati: ricerca, omonimi, colori, salvataggi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexCatalog, search, normalize, pickColor, PALETTE, textOn, formatPartialDate, sortedMembers, parseBackup } from '../app/js/core.js';

const catalog = {
  artists: {
    Q1: { n: 'Starlight', ko: '스타라이트', al: ['STL'], m: [['Q10'], ['Q11', '2019', '2021-06-30']] },
    Q2: { n: 'Moonbeam', m: [['Q20']] },
    Q3: { n: 'Starlight Unit', p: 'Q1', m: [['Q10']] },
  },
  people: {
    Q10: { n: 'Mina', ko: '미나', b: '2001-05-06' },
    Q11: { n: 'Joon', b: '1999' },
    Q20: { n: 'Mina', b: '2002-02-02' },
    Q30: { n: 'Solo Star', solo: 1 },
  },
};

test('normalize ignora maiuscole, spazi e trattini', () => {
  assert.equal(normalize('Stray Kids'), normalize('stray-kids'));
  assert.equal(normalize('Beyoncé'), 'beyonce');
});

test('omonimi mostrati con il loro gruppo', () => {
  const idx = indexCatalog(catalog);
  assert.equal(idx.personLabel('Q10'), 'Mina (Starlight)', 'il gruppo principale, non la sotto-unità');
  assert.equal(idx.personLabel('Q20'), 'Mina (Moonbeam)');
  assert.equal(idx.personLabel('Q11'), 'Joon');
  assert.equal(idx.mainGroup('Q11'), 'Q1');
  assert.deepEqual(idx.subunits.get('Q1'), ['Q3']);
});

test('ricerca: nome, sigla, coreano, nome di un membro', () => {
  const idx = indexCatalog(catalog);
  assert.equal(search(idx, 'starlight')[0].id, 'Q1');
  assert.equal(search(idx, 'STL')[0].id, 'Q1');
  assert.equal(search(idx, '스타')[0].id, 'Q1');
  const byMember = search(idx, 'joon');
  assert.equal(byMember[0].id, 'Q1');
  assert.equal(byMember[0].score, 1);
  assert.deepEqual(search(idx, 'mina', 'group').map((r) => r.id).sort(), ['Q1', 'Q2', 'Q3']);
  assert.deepEqual(search(idx, '', 'person').map((r) => r.id), ['Q30'], 'solo i solisti sono voci a sé');
  assert.equal(search(idx, 'zzzz').length, 0);
});

test('colori: diversi per ogni artista finché ce ne sono', () => {
  const used = [];
  for (let i = 0; i < PALETTE.length; i++) used.push(pickColor(`Q${i}`, used));
  assert.equal(new Set(used).size, PALETTE.length);
  assert.equal(pickColor('Q1', [], '#123456'), '#123456', 'il colore ufficiale vince');
  assert.equal(pickColor('Q5', []), pickColor('Q5', []), 'sempre lo stesso per lo stesso artista');
  assert.equal(textOn('#ffffff'), '#111111');
  assert.equal(textOn('#000000'), '#ffffff');
});

test('date parziali: mai inventare il giorno', () => {
  assert.match(formatPartialDate('2000-03-20', 'it'), /20 marzo 2000/);
  assert.equal(formatPartialDate('2000-03', 'it'), 'marzo 2000');
  assert.equal(formatPartialDate('2000', 'en'), '2000');
  assert.equal(formatPartialDate(null), '');
});

test('membri: prima gli attuali, poi gli ex', () => {
  const list = sortedMembers(catalog, catalog.artists.Q1);
  assert.deepEqual(list.map((m) => [m.id, m.current]), [['Q10', true], ['Q11', false]]);
});

test('salvataggi: si accettano solo file di K-alendar, puliti', () => {
  const ok = parseBackup(JSON.stringify({ app: 'K-alendar', follow: { Q1: { c: '#ABCDEF' }, Q2: {}, bad: { c: 'x' }, Q3: { c: 'red' } }, theme: 'dark', lang: 'xx' }));
  assert.deepEqual(ok, { follow: { Q1: { c: '#abcdef' }, Q2: {}, Q3: {} }, theme: 'dark' });
  assert.throws(() => parseBackup('not json'), /not-json/);
  assert.throws(() => parseBackup('{"follow":{}}'), /not-backup/);
  assert.throws(() => parseBackup('{"app":"K-alendar","follow":[]}'), /not-backup/);
});
