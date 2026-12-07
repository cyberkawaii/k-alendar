import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameInTitle, titleFits, isPhotoTitle } from '../scripts/find-photos.mjs';

test('foto trovata con la ricerca: il nome intero nel titolo, per i membri anche il gruppo', () => {
  assert.ok(nameInTitle('IU', 'File:IU at Melon Music Awards 2019.jpg'));
  assert.ok(!nameInTitle('IU', 'File:Seoul Olympic Stadium.jpg'), 'non dentro un’altra parola');
  assert.ok(nameInTitle('Stray Kids', 'File:StrayKids 2023.jpg'));
  const jay = { kind: 'person', names: ['Jay'], extra: ['ENHYPEN'] };
  assert.ok(titleFits('File:ENHYPEN Jay at KCON 2023.jpg', jay));
  assert.ok(!titleFits('File:Jay Park at Waterbomb.jpg', jay), 'un altro Jay');
  assert.ok(!titleFits('File:ENHYPEN logo.png', { kind: 'group', names: ['ENHYPEN'], extra: [] }), 'niente loghi');
  assert.ok(!isPhotoTitle('File:Some album cover.jpg'));
  assert.ok(!isPhotoTitle('File:Wordmark.svg'));
  assert.ok(!titleFits('File:Kim at a party.jpg', { kind: 'person', names: ['Kim'], extra: [] }), 'nome troppo comune senza gruppo');
});
