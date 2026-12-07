import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameInTitle, titleFits, isPhotoTitle, ownPhoto } from '../scripts/find-photos.mjs';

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

test('foto del gruppo intero data a un membro o a un sotto-gruppo: non è la sua', () => {
  const kevin = { names: ['Kevin'], others: ['THE BOYZ', '더보이즈'] };
  assert.equal(ownPhoto('THE_BOYZ_‘BE_AWARE’_Showcase_230220.jpg', kevin), false);
  assert.equal(ownPhoto('Kevin_(THE_BOYZ)_at_Music_Bank.jpg', kevin), true);
  assert.equal(ownPhoto('Kevin_2024.jpg', kevin), true);
  const unit = { names: ['3RACHA'], others: ['Stray Kids'] };
  assert.equal(ownPhoto('Stray_Kids_at_the_40th_Golden_Disc_Awards.png', unit), false);
  assert.equal(ownPhoto('170915_KBS_뮤직뱅크_라니아_01.jpg', { names: ['Yumin'], others: ['RaNia', '라니아'] }), false);
});
