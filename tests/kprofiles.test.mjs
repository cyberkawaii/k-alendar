// Prove con una pagina inventata nello stile delle liste mensili di kprofiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMonthPage, parsePeriod, splitArtist, nameIndex, matchArtist, buildEvents, mergeWithPrevious, monthPageUrl } from '../scripts/lib/kprofiles.mjs';

const URL_DEC = monthPageUrl(2030, 12);
const page = `<html><div class="entry-content"><p>Intro December 9th text without separator</p>
<p><strong>❀ November 30th ❀</strong><br/>🇰🇷 ✧➳ <span>Starlight</span> ║〘</strong>Old Song<strong>〙║ [Comeback]<br/></p>
<p><strong>❀ December 3rd ❀</strong><br/>🇰🇷 ✧➳ <span>MINA [Starlight]</span> ║〘</strong>Solo &amp; Me<strong>〙║ [Solo Release]<br/>
🇰🇷 ✧➳ Nobody Known ║〘Hello〙║ [Release]<br/>
🇰🇷 ✧➳ Joon [Moonbeam] X Mina [Starlight] ║〘Duet〙║ [Release]</p>
<p>♪ ~{ January Releases } ~ ♪</p>
<p>Moonbeam ║〘-〙║ (01.09.2031)║ Comeback<br/>Starlight ║〘-〙║ (01.-.2031)║ Japanese Comeback</p>
<p>♪ ~{ COMING SOON/NOT ANNOUNCED/RUMORED }~ ♪</p>
<p>Starlight *Comeback (4th Quarter 2030)<br/>Moonbeam “Night” *Comeback (February 17th, 2031)<br/>Twin *Debut (March 2031)<br/>Moonbeam *Comeback (2031)</p>
<p>Made by: someone</p></div></html>`;

const catalog = {
  artists: {
    G1: { n: 'Starlight', m: [['P1'], ['P2']] },
    G2: { n: 'Moonbeam', m: [['P3']] },
    T1: { n: 'Twin' },
    T2: { n: 'Twin' }, // omonimi: non si collega da solo
  },
  people: {
    P1: { n: 'Kim Mi-na' },
    P2: { n: 'Mina Park', solo: 1 },
    P3: { n: 'Joon' },
  },
};

test('legge le tre parti della pagina e non inventa date', () => {
  const items = parseMonthPage(page, 2030, 12, URL_DEC);
  const short = items.map((i) => `${i.date} ${i.name}${i.group ? ` [${i.group}]` : ''} ${i.title || '-'} ${i.section}`);
  assert.deepEqual(short, [
    '2030-11-30 Starlight Old Song days',
    '2030-12-03 MINA [Starlight] Solo & Me days',
    '2030-12-03 Nobody Known Hello days',
    '2030-12-03 Joon [Moonbeam] X Mina [Starlight] Duet days',
    '2031-01-09 Moonbeam - upcoming',
    '2031-01 Starlight - upcoming',
    '2031-02-17 Moonbeam Night soon',
    '2031-03 Twin - soon',
  ]);
});

test('periodi: giorno o mese sì, trimestre e anno no', () => {
  assert.equal(parsePeriod('February 3rd, 2027'), '2027-02-03');
  assert.equal(parsePeriod('January 2027'), '2027-01');
  assert.equal(parsePeriod('4th Quarter 2026'), null);
  assert.equal(parsePeriod('2027'), null);
});

test('nomi tra parentesi: gruppo, ex gruppo, vecchio nome', () => {
  assert.deepEqual(splitArtist('YUKI [former PURPLE KISS]'), { name: 'YUKI', group: 'PURPLE KISS', former: true, alias: null });
  assert.deepEqual(splitArtist('i-dle [formerly (G)I-DLE]'), { name: 'i-dle', group: null, former: false, alias: '(G)I-DLE' });
});

test('collegamento prudente: omonimi solo col gruppo, nome proprio senza cognome', () => {
  const idx = nameIndex(catalog);
  assert.deepEqual(matchArtist({ name: 'MINA', group: 'Starlight' }, idx), ['P1'], '"Kim Mi-na" → MINA, solo dentro Starlight');
  assert.equal(matchArtist({ name: 'Twin' }, idx), null, 'due Twin nel catalogo: va collegato a mano');
  assert.deepEqual(matchArtist({ name: 'Twin' }, idx, { Twin: 'T2' }), ['T2']);
  assert.equal(matchArtist({ name: 'Unknown', group: 'Starlight' }, idx), null);
  assert.deepEqual(matchArtist({ name: 'Joon [Moonbeam] X Mina [Starlight]' }, idx), ['P3', 'P1']);
});

test('eventi: stato, fonte con link, doppioni uniti, nomi da collegare', () => {
  const items = parseMonthPage(page, 2030, 12, URL_DEC);
  // la stessa uscita annunciata in un'altra pagina con un altro giorno → conflitto
  items.push({ name: 'Moonbeam', title: null, kind: 'Comeback', date: '2031-01-10', section: 'days', url: monthPageUrl(2031, 1) });
  const { events, unmatched } = buildEvents(items, nameIndex(catalog), { today: '2030-12-05', monthName: () => 'Month' });
  const by = (t) => events.find((e) => e.title === t);
  assert.equal(by('Old Song').status, 'confirmed');
  assert.equal(by('Night').status, 'rumor');
  assert.equal(by('Solo & Me').src[0].url, URL_DEC);
  const jan = events.filter((e) => e.artists[0] === 'G2' && e.date.startsWith('2031-01'));
  assert.equal(jan.length, 1, 'stessa uscita: un solo evento');
  assert.equal(jan[0].date, '2031-01-10', 'vince la lista per giorno');
  assert.deepEqual(jan[0].conflict.map((c) => c.date), ['2031-01-09']);
  assert.equal(jan[0].src.length, 2);
  assert.deepEqual(unmatched.map((u) => u.name).sort(), ['Nobody Known', 'Twin']);
  assert.ok(events.every((e) => e.src.length && e.date.length >= 7));
});

test('dati di ieri: fonte rotta → si tiene tutto; fonte ok → restano solo le uscite passate', () => {
  const prev = [
    { id: 'kp:a', date: '2030-11-01', status: 'confirmed' },
    { id: 'kp:b', date: '2030-12-20', status: 'announced' },
  ];
  assert.deepEqual(mergeWithPrevious(prev, [], { today: '2030-12-05', sourceOk: false }), prev);
  const merged = mergeWithPrevious(prev, [{ id: 'kp:c', date: '2030-12-25', status: 'announced' }], { today: '2030-12-05', sourceOk: true });
  assert.deepEqual(merged.map((e) => e.id), ['kp:a', 'kp:c'], 'b sparita dalla fonte = rinviata, si toglie');
});
