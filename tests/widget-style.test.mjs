import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanWidget, widgetColors, WIDGET_DEFAULT, WIDGET_STYLES } from '../app/js/widget-style.js';
import { cleanState } from '../app/js/store.js';

test('aspetto del widget: valori non validi tornano come all\'inizio', () => {
  assert.deepEqual(cleanWidget(null), WIDGET_DEFAULT);
  assert.deepEqual(cleanWidget({ style: 'nope', alpha: 55, size: 'xl', radius: 'm', head: 'off' }), { ...WIDGET_DEFAULT, radius: 'm', head: 'off' });
  assert.equal(cleanWidget({ style: 'mint', alpha: 40 }).alpha, 40);
  assert.equal(cleanWidget({ style: 'toString' }).style, 'grad');
});

test('colori del widget: stile fisso, stile artista e ripiego', () => {
  assert.equal(widgetColors({ style: 'dark' }), WIDGET_STYLES.dark);
  const a = widgetColors({ style: 'artist' }, '#ffeecc');
  assert.equal(a.bg[0], '#FFEECC');
  assert.equal(a.text, '#1F1B2E'); // colore chiaro: testo scuro
  assert.equal(widgetColors({ style: 'artist' }, '#202060').text, '#FFFFFF');
  assert.equal(widgetColors({ style: 'artist' }, null), WIDGET_STYLES.grad);
});

test('i dati salvati tengono l\'aspetto del widget solo se valido', () => {
  assert.equal(cleanState({ widget: { style: 'ocean', alpha: 60 } }).widget.style, 'ocean');
  assert.equal(cleanState({}).widget, undefined);
});
