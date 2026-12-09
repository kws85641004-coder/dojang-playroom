const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

test('all eight taegeuk forms and six basic/required photo sets have complete local references', () => {
  const context = {window: {}};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'poomsae-data.js'), 'utf8'), context);
  const sets = context.window.PoomsaePhotoData.sets;
  assert.equal(sets.length, 14);
  const ids = new Set(sets.map(set => set.id));
  for (let i = 1; i <= 8; i++) assert.ok(ids.has(`taegeuk-${i}`));
  for (const id of ['basic-stance', 'basic-block', 'basic-hand', 'basic-kick', 'basic-other', 'required']) assert.ok(ids.has(id));
  const images = new Set();
  for (const set of sets) {
    assert.ok(set.cards.length > 5, set.id);
    set.cards.forEach((card, i) => {
      assert.equal(card.index, i + 1, set.id);
      assert.ok(card.label.trim(), `${set.id}:${i + 1}`);
      assert.match(card.image, /^\/assets\/poomsae\/[a-z0-9-]+\/step-\d+\.webp$/);
      assert.ok(card.width >= 100 && card.height >= 100, card.image);
      assert.ok(!images.has(card.image), card.image);
      images.add(card.image);
      const file = path.join(root, card.image);
      assert.ok(fs.statSync(file).size > 500, card.image);
      const header = fs.readFileSync(file).subarray(0, 12);
      assert.equal(header.toString('ascii', 0, 4), 'RIFF');
      assert.equal(header.toString('ascii', 8, 12), 'WEBP');
    });
  }
  assert.ok(images.size > 250);
  const required = sets.find(set => set.id === 'required');
  assert.ok(required.heading.includes('유급자'));
});
