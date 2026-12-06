import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from '../app/js/reports.js';
globalThis.document ??= { documentElement: {} };
globalThis.navigator ??= { languages: ['it'] };
const { t, chooseLang } = await import('../app/js/i18n.js');

test('segnalazione: solo evento, fonte e versione, nessun dato della persona', () => {
  chooseLang('it');
  const txt = buildReport({ kind: 'event', t, version: '0.6.0', title: 'ITZY · Song', when: '9 dicembre 2026', id: 'kp:Q1:song', sources: ['https://example.org/list'] });
  assert.equal(txt, ['K-alendar · segnalazione', 'Evento: ITZY · Song', 'Quando: 9 dicembre 2026', 'Codice: kp:Q1:song', 'Fonti: https://example.org/list', 'Versione 0.6.0', '', 'Cosa c’è di sbagliato (e, se puoi, il link di una fonte):'].join('\n'));
  const miss = buildReport({ kind: 'missing', t, version: '0.6.0' });
  assert.ok(miss.includes('Manca un evento') && !miss.includes('Codice'));
});
