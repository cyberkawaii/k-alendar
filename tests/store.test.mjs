import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, remapIds, isArtistId } from '../app/js/core.js';
import { cleanState } from '../app/js/store.js';

test('file salvato: tutti i codici (Wikidata e kprofiles) e le preferenze del calendario', () => {
  const r = parseBackup(JSON.stringify({ app: 'K-alendar', follow: { Q1: { c: '#FF0000' }, 'kp-nine-i': {}, 'kp-yoon-seobin': {}, 'kp-nine-i-jewon': {}, 'kp-Q5-abc': {}, '<script>': {}, '../x': {} }, calView: 'list', calKind: 'occasions', hidden: { 'kp-nine-i': 1, Q9: 1 }, alarms: [0, 7, 99], widget: { style: 'ocean', alpha: 60, size: 'l', radius: 'none', head: 'off' } }));
  assert.deepEqual(Object.keys(r.follow), ['Q1', 'kp-nine-i', 'kp-yoon-seobin', 'kp-nine-i-jewon', 'kp-Q5-abc']);
  assert.equal(r.calView, 'list');
  assert.equal(r.calKind, 'occasions');
  assert.deepEqual(r.hidden, { 'kp-nine-i': 1 }, 'nascosto solo se seguito');
  assert.deepEqual(r.alarms, [7, 0]);
  assert.deepEqual(r.widget, { style: 'ocean', alpha: 60, size: 'l', radius: 'none', head: 'off' });
  assert.equal(isArtistId('kp-'), false);
});

test('dati salvati rovinati: si scarta il valore rovinato, l’app non si blocca', () => {
  for (const bad of [null, 5, 'x', [], { follow: null }, { follow: [] }, { follow: { Q1: null }, hidden: null }]) {
    const s = cleanState(bad);
    assert.equal(typeof s.follow, 'object');
    assert.equal(typeof s.hidden, 'object');
  }
  const s = cleanState({ follow: { Q1: null, 'kp-x': { c: 'rosso' }, bad: {} }, hidden: { Q1: 1, Q2: 1 }, theme: 'neon', calKind: 'occasions' });
  assert.deepEqual(Object.keys(s.follow), ['Q1', 'kp-x']);
  assert.match(s.follow.Q1.c, /^#[0-9a-f]{6}$/);
  assert.deepEqual(s.hidden, { Q1: 1 });
  assert.equal(s.theme, 'auto');
  assert.equal(s.calKind, 'occasions');
});

test('codici cambiati: si segue il nuovo, anche dopo più passaggi', () => {
  assert.deepEqual(remapIds(['kp-bss', 'Q1', 'kp-a'], { 'kp-bss': 'Q116196063', 'kp-a': 'kp-b', 'kp-b': 'Q2' }), { 'kp-bss': 'Q116196063', 'kp-a': 'Q2' });
  assert.doesNotThrow(() => remapIds(['kp-a'], { 'kp-a': 'kp-b', 'kp-b': 'kp-a' }), 'giro chiuso: si ferma');
});
