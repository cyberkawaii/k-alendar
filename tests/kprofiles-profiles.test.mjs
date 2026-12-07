// Prove con una pagina profilo inventata nello stile di kprofiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile, parseLongDate, colorCode, titleMatches, matchMembers, verifyGroup, applyProfiles, applyNewEntries, isKpopPage, memberOf } from '../scripts/lib/kprofiles-profiles.mjs';

const page = `<style>.entry-content{x:1}</style><div class="entry-content"><p>Add CommentStarlight Members Profile and Facts:</p>
<p>Starlight (스타라이트) is a 3-member girl group. They debuted on April 2nd, 2019, with “Nova”.</p>
<p>Starlight Fandom Name: Starlings<br/>Fandom Name Meaning: N/A<br/>Starlight Official Colors: Pastel Moon (Not official)</p>
<p>Stage Name: Mina (미나)<br/>Birth Name: Kim Mi-na (김미나)<br/>Birthday: December 10th, 2000</p>
<p>Mina Facts:<br/>– She likes cats.</p>
<p>Stage Name: Joon (준)<br/>Birthday: March 5th</p>
<p>Stage Name: Leap<br/>Birthday: February 29th, 2004</p>
<p>Note 1: Please don’t copy-paste.<br/>Stage Name: Fake<br/>Birthday: January 1st, 1990</p></div>`;

const catalog = () => ({
  artists: { G1: { n: 'Starlight', d: '2019', m: [['P1'], ['P2'], ['P3']] }, G2: { n: 'Empty', d: '2020' } },
  people: {
    P1: { n: 'Kim Mi-na', ko: '김미나', b: '2000-12' },
    P2: { n: 'Joon' },
    P3: { n: 'Leap', b: '2004-03-01' },
  },
});

test('legge fandom, colore, debutto e membri; si ferma alle note', () => {
  const p = parseProfile(page);
  assert.equal(p.debut, '2019-04-02');
  assert.equal(p.fandom, 'Starlings');
  assert.equal(p.color, 'Pastel Moon');
  assert.deepEqual(p.members.map((m) => [m.stage, m.birth]), [['Mina', '2000-12-10'], ['Joon', null], ['Leap', '2004-02-29']]);
});

test('pagine scritte in modo diverso: "Stage / Birth Name" e voci sulla stessa riga', () => {
  const p = parseProfile(`<div class="entry-content"><p>Duo Members Profile:</p><p>Stage / Birth Name: Kim Ji Woong (김지웅)<br/>Position: Vocalist, VisualBirthday: December 14th, 1998Zodiac Sign: Sagittarius</p></div>`);
  assert.deepEqual(p.members.map((m) => [m.stage, m.full, m.birth, m.ko[0]]), [['Kim Ji Woong', 'Kim Ji Woong', '1998-12-14', '김지웅']]);
});

test('date: senza anno non si indovina', () => {
  assert.equal(parseLongDate('March 5th'), null);
  assert.equal(parseLongDate('October 3rd, 1997'), '1997-10-03');
});

test('colore: codice solo se scritto o nome semplice', () => {
  assert.equal(colorCode('Pastel Moon'), null);
  assert.equal(colorCode('Purple'), '#8b5cf6');
  assert.equal(colorCode('Neon #AB12CD'), '#ab12cd');
});

test('titoli: nome giusto, gruppo tra parentesi per le persone', () => {
  assert.ok(titleMatches('Starlight Members Profile', 'Starlight', [], true));
  assert.ok(titleMatches('Nicholas (&amp;TEAM) Profile &amp; Facts', 'Nicholas', ['&TEAM']));
  assert.ok(!titleMatches('Nicholas (OTHER) Profile', 'Nicholas', ['&TEAM']));
  assert.ok(!titleMatches('Rose Trap Members Profile', 'Rose', []));
});

const URL_S = 'https://example.org/starlight';

test('kprofiles prima di tutto: date diverse → vince kprofiles, l’altra resta come avviso', () => {
  const cat = catalog();
  const p = parseProfile(page);
  const matched = matchMembers(p, cat, 'G1');
  assert.deepEqual(matched.map((m) => m.id), ['P1', 'P2', 'P3']);
  assert.ok(verifyGroup(p, cat, 'G1', matched));
  assert.ok(!verifyGroup(p, cat, 'G2', []), 'gruppo senza membri e debutto diverso: no');
  const { conflicts, lineup } = applyProfiles(cat, { G1: { url: URL_S, page: p } });
  assert.equal(cat.artists.G1.d, '2019-04-02', 'debutto completato (prima solo l’anno)');
  assert.equal(cat.artists.G1.fan, 'Starlings');
  assert.equal(cat.artists.G1.c, undefined, 'colore dal nome strano: nessun codice inventato');
  assert.equal(cat.people.P1.b, '2000-12-10', 'compleanno completato');
  assert.equal(cat.people.P1.bsrc.url, URL_S);
  assert.equal(cat.people.P1.n, 'Mina', 'nome come lo scrivono i fan');
  assert.deepEqual(cat.people.P1.al, ['Kim Mi-na'], 'il nome di prima resta per la ricerca');
  assert.equal(cat.people.P3.b, '2004-02-29', 'in conflitto: vince kprofiles');
  assert.deepEqual(cat.people.P3.balt, { date: '2004-03-01', name: 'Wikidata', url: 'https://www.wikidata.org/wiki/P3' });
  assert.deepEqual(conflicts.map((c) => c.id), ['P3']);
  assert.deepEqual(lineup, [], 'formazione uguale: nessun cambio');
  // rifarlo non cambia niente
  applyProfiles(cat, { G1: { url: URL_S, page: p } });
  assert.equal(cat.people.P3.balt.date, '2004-03-01');
});

const lineupPage = `<div class="entry-content"><p>X Members Profile and Facts:</p><p>X (엑스) is a 3-member boy group.</p>
<p>Stage Name: Alpha (알파)<br/>Birthday: January 1st, 2000</p>
<p>Stage Name: Delta (델타)<br/>Birthday: February 2nd, 2001</p>
<p>Stage Name: Echo (에코)<br/>Birthday: March 3rd, 2002</p>
<p>Former Member:</p><p>Stage Name: Bravo (브라보)<br/>Birthday: April 4th, 1999</p>
<p>Bravo Facts:<br/>– He likes rain.<br/>– On August 13, 2026, it was announced that he had left the group.</p>
<p>Former Trainees:</p><p>Stage Name: Trainee<br/>Birthday: May 5th, 2005</p></div>`;

test('formazione: chi è uscito, chi è entrato, chi era già nel catalogo come solista', () => {
  const p = parseProfile(lineupPage);
  assert.equal(p.count, 3);
  assert.deepEqual(p.members.map((m) => [m.stage, m.former, m.left]), [['Alpha', false, null], ['Delta', false, null], ['Echo', false, null], ['Bravo', true, '2026-08-13']], 'i tirocinanti non sono membri');
  const cat = {
    artists: { X: { n: 'X', m: [['A'], ['B']] } },
    people: { A: { n: 'Alpha' }, B: { n: 'Bravo' }, S: { n: 'Delta Solo', ko: '델타', b: '2001-02-02', solo: 1 } },
  };
  const { lineup } = applyProfiles(cat, { X: { url: 'https://example.org/x', page: p } });
  const rows = Object.fromEntries(cat.artists.X.m.map((r) => [r[0], r[2] || null]));
  assert.deepEqual(rows, { A: null, B: '2026-08-13', S: null, 'kp-X-echo': null });
  assert.equal(cat.people['kp-X-echo'].b, '2002-03-03');
  assert.deepEqual(lineup.map((l) => `${l.person} ${l.change}`), ['B left', 'S joined', 'kp-X-echo joined']);
  applyProfiles(cat, { X: { url: 'https://example.org/x', page: p } });
  assert.equal(cat.artists.X.m.length, 4, 'applicare due volte non duplica');
});

test('formazione: membro "attuale" su Wikidata che kprofiles non nomina → solo segnalato', () => {
  const p = parseProfile(`<div class="entry-content"><p>Y Members Profile:</p><p>Y is a boy group.</p><p>Stage Name: Alpha<br/>Birthday: January 1st, 2000</p><p>Stage Name: Beta<br/>Birthday: January 2nd, 2000</p></div>`);
  const cat = { artists: { Y: { n: 'Y', m: [['A'], ['B'], ['Z']] } }, people: { A: { n: 'Alpha' }, B: { n: 'Beta' }, Z: { n: 'Wrong Person' } } };
  const { lineup } = applyProfiles(cat, { Y: { url: 'https://example.org/y', page: p } });
  assert.deepEqual(cat.artists.Y.m.map((r) => r[0]), ['A', 'B', 'Z'], 'non si toglie nessuno');
  assert.deepEqual(lineup, []);
});

test('doppione di Wikidata nello stesso gruppo: stesso compleanno e stesso nome → tolto', () => {
  const p = parseProfile(`<div class="entry-content"><p>D Members Profile:</p><p>D is a 2-member group.</p><p>Stage Name: Alpha<br/>Birthday: January 1st, 2000</p><p>Stage Name: Jungwon (정원)<br/>Birthday: February 9th, 2004</p></div>`);
  const cat = { artists: { D: { n: 'D', m: [['A'], ['J'], ['J2'], ['X']] } }, people: { A: { n: 'Alpha' }, J: { n: 'Jungwon', ko: '정원', b: '2004-02-09' }, J2: { n: 'Yang Jungwon', b: '2004-02-09' }, X: { n: 'Other', b: '2004-02-09' } } };
  const { lineup } = applyProfiles(cat, { D: { url: 'https://example.org/d', page: p } });
  assert.deepEqual(cat.artists.D.m.map((r) => r[0]), ['A', 'J', 'X'], 'stesso giorno ma altro nome: resta (solo segnalato)');
  assert.deepEqual(lineup.map((l) => `${l.person} ${l.change}`), ['J2 duplicate']);
});

test('formazione: nome non riconosciuto o pagina incoerente → nessun doppione, nessun cambio', () => {
  const html = `<div class="entry-content"><p>W Members Profile:</p><p>W is a 2-member group.</p><p>Stage Name: Alpha<br/>Birthday: January 1st, 2000</p><p>Stage Name: Kiki<br/>Birthday: January 9th, 2001</p></div>`;
  const cat = { artists: { W: { n: 'W', m: [['A'], ['K']] } }, people: { A: { n: 'Alpha' }, K: { n: 'Park Ji-yeon' } } };
  const { conflicts } = applyProfiles(cat, { W: { url: 'https://example.org/w', page: parseProfile(html) } });
  assert.deepEqual(cat.artists.W.m, [['A'], ['K']], 'Kiki potrebbe essere Park Ji-yeon: non si aggiunge');
  assert.deepEqual(conflicts.map((c) => c.field), ['lineup']);
  const wrongCount = parseProfile(html.replace('2-member', '5-member').replace('Stage Name: Kiki', 'Stage Name: Alpha2'));
  const cat2 = { artists: { W: { n: 'W', m: [['A']] } }, people: { A: { n: 'Alpha' } } };
  applyProfiles(cat2, { W: { url: 'https://example.org/w', page: wrongCount } });
  assert.deepEqual(cat2.artists.W.m, [['A']], 'dice 5 membri ma ne elenca 2: formazione non toccata');
});

test('gruppo senza membri su Wikidata: membri da kprofiles solo con nome coreano o anno uguale', () => {
  const html = `<div class="entry-content"><p>Nova Members Profile:</p><p>Nova (노바) is a 2-member boy group. They debuted on May 1st, 2023.</p>
<p>Stage Name: Ari (아리)<br/>Birthday: June 2nd, 2004</p><p>Stage Name: Bo<br/>Birthday: July 3rd</p></div>`;
  const p = parseProfile(html);
  assert.equal(p.ko, '노바');
  assert.equal(p.name, 'Nova');
  const cat = { artists: { N: { n: 'Nova', ko: '노바' }, O: { n: 'Nova', ko: '다른', d: '2010' } }, people: {} };
  assert.ok(verifyGroup(p, cat, 'N', []), 'stesso nome coreano');
  assert.ok(!verifyGroup(p, cat, 'O', []), 'omonimo con altro nome coreano e altro anno: no');
  applyProfiles(cat, { N: { url: 'https://example.org/nova', page: p } });
  assert.deepEqual(cat.artists.N.m, [['kp-N-ari'], ['kp-N-bo']]);
  assert.equal(cat.people['kp-N-ari'].b, '2004-06-02');
  assert.equal(cat.people['kp-N-bo'].b, undefined, 'senza anno: niente data');
  assert.equal(cat.people['kp-N-ari'].kpOnly, 1);
  applyProfiles(cat, { N: { url: 'https://example.org/nova', page: p } });
  assert.equal(cat.artists.N.m.length, 2, 'applicare due volte non duplica');
});

test('nome del gruppo scritto come sul sito', () => {
  const p = parseProfile(page);
  assert.equal(p.name, 'Starlight');
  const cat = catalog();
  cat.artists.G1.n = 'STARLIGHT';
  applyProfiles(cat, { G1: { url: URL_S, page: p } });
  assert.equal(cat.artists.G1.n, 'Starlight');
  assert.deepEqual(cat.artists.G1.al, ['STARLIGHT']);
});

test('pagina di un altro gruppo omonimo: membri diversi → non si usa', () => {
  const cat = catalog();
  cat.people.P1 = { n: 'Somebody' };
  cat.people.P2 = { n: 'Else' };
  cat.people.P3 = { n: 'Other' };
  const p = parseProfile(page);
  const matched = matchMembers(p, cat, 'G1');
  assert.equal(matched.length, 0);
  assert.ok(!verifyGroup(p, cat, 'G1', matched));
});

test('debutto: non la canzone pre-debutto né il debutto in Giappone; gruppo sciolto dalla categoria', () => {
  const html = `<script>{"articleSection":["Disbanded","Kpop Boy Groups"]}</script><div class="entry-content"><p>Z Members Profile:</p><p>Z (제트), known pre-debut as Z Kids, is a 2-member boy group. They released the pre-debut song, Hi on July 9, 2018. They made their Japanese debut on May 1, 2019. They made their Korean debut on October 24, 2018..</p><p>Stage Name: Hoyoung<br/>Birthday: January 1st, 2000</p><p>Stage Name: Dawon<br/>Birth Name: Lee Sang Hyuk (이상혁)<br/>Birthday: July 26th, 1994</p></div>`;
  const p = parseProfile(html);
  assert.equal(p.debut, '2018-10-24', 'il debutto in Giappone (dopo) non conta');
  assert.equal(p.disbanded, true);
  assert.equal(parseProfile(html.replace('"Disbanded",', '')).disbanded, false);
  // nomi scritti in modo diverso: solo in coreano, nome vero invece del nome d'arte
  const cat = { artists: { Z: { n: 'Z', m: [['A'], ['B']] } }, people: { A: { n: '호영' }, B: { n: 'Lee Sang-hyuk' } } };
  assert.deepEqual(matchMembers(p, cat, 'Z').map((m) => m.id), ['A', 'B']);
  // sciolto: la formazione non si tocca, il gruppo è segnato come sciolto
  const cat2 = { artists: { Z: { n: 'Z', m: [['A', null, '2019'], ['B', null, '2019']] } }, people: { A: { n: 'Hoyoung' }, B: { n: 'Dawon' } } };
  const { conflicts } = applyProfiles(cat2, { Z: { url: 'https://example.org/z', page: p } });
  assert.equal(cat2.artists.Z.disb, 1);
  assert.deepEqual(conflicts.filter((c) => c.field === 'member'), []);
});

test('artisti che ha solo kprofiles: sotto-gruppo con membri già noti, gruppo nuovo, solista', () => {
  const unit = parseProfile(`<script>{"articleSection":["Kpop Boy Groups","Units"]}</script><div class="entry-content"><p>Duo (Moon Sub-Unit) Members Profile:</p><p>Duo is a 2-member unit of Moon.</p><p>Stage Name: Aro (아로)<br/>Birth Name: Kim Aro (김아로)<br/>Birthdate: May 1, 2000</p><p>Stage Name: Bin (빈)<br/>Birthday: June 2, 2001</p></div>`);
  assert.equal(unit.members[0].birth, '2000-05-01', '"Birthdate" come "Birthday"');
  const solo = parseProfile(`<script>{"articleSection":["Korean Actors","Kpop Solo Singers"]}</script><div class="entry-content"><p>Stage Name: Sol (솔)<br/>Birthday: March 3, 1999</p></div>`);
  const gone = parseProfile(`<script>{"articleSection":["Disbanded","Kpop Girl Groups"]}</script><div class="entry-content"><p>Old Members Profile:</p><p>Stage Name: X<br/>Birthday: March 3, 1990</p></div>`);
  assert.equal(isKpopPage(unit, 'g'), true);
  assert.equal(isKpopPage(solo, 'p'), true);
  assert.equal(isKpopPage(gone, 'g'), false, 'sciolto: non si aggiunge');
  const cat = { artists: { M: { n: 'Moon', m: [['A']] } }, people: { A: { n: 'Aro', ko: '김아로', b: '2000-05-01' } } };
  const added = applyNewEntries(cat, [
    { url: 'u1', base: 'duo-moon-sub-unit', kind: 'g', page: unit },
    { url: 'u2', base: 'sol', kind: 'p', page: solo },
    { url: 'u3', base: 'old', kind: 'g', page: gone },
    { url: 'u4', base: 'moon', kind: 'g', page: { ...unit, name: 'Moon' } },
  ]);
  assert.deepEqual(added.map((x) => x.id), ['kp-duo-moon-sub-unit', 'kp-sol'], 'nome uguale a un gruppo del catalogo: niente doppione');
  const g = cat.artists['kp-duo-moon-sub-unit'];
  assert.equal(g.p, 'M', 'gruppo principale dal titolo');
  assert.deepEqual(g.m.map((r) => r[0]), ['A', 'kp-duo-moon-sub-unit-bin'], 'persona già nota riusata');
  assert.equal(cat.people['kp-sol'].solo, 1);
  assert.equal(cat.people['kp-sol'].b, '1999-03-03');
});

test('"ALPHA DRIVE ONE Member Profiles" non è un gruppo da 1; pagine dei membri col gruppo nel titolo', () => {
  const p = parseProfile(`<title>ALPHA DRIVE ONE Members Profile (Updated!) - Kpop Profiles</title><div class="entry-content"><p>ALPHA DRIVE ONE Member Profiles:</p><p>Stage Name: Leo (리오)<br/>Birthday: August 22, 2002</p><p>Stage Name: Arno (아르노)<br/>Birthday: July 7, 2002</p></div>`);
  assert.equal(p.count, null);
  assert.equal(p.pageTitle, 'ALPHA DRIVE ONE Members Profile');
  assert.equal(parseProfile('<div class="entry-content"><p>X Profile:</p><p>X is an eight-member boy group.</p></div>').count, 8);
  assert.equal(memberOf('Woojin (LNGSHOT) Profile and Facts', ['Lngshot']), 'current');
  assert.equal(memberOf('Jisung (QQQ) / Love (Former OnlyOneOf) Profile and Facts', ['OnlyOneOf']), 'former');
  assert.equal(memberOf('Woojin (LNGSHOT) Profile and Facts', ['ONE']), null);
});
