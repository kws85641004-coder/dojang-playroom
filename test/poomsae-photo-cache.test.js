const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'poomsae-study.js'), 'utf8');
const revision = '20261210-photo-clean-2';
const careRevision = '20261210-care-clean-1';

// Exercise the private URL helper without a DOM dependency or test-only public API.
// poomsae-numbering.test.js separately covers all rendered learning/quiz/listening mappings.
const helper = source.match(/    function safeImage\(value\) \{[\s\S]*?\n    \}/);
assert.ok(helper, 'Shared photo URL helper exists');
const safeImage = vm.runInNewContext('(' + helper[0] + ')', {
  URL,
  doc: { baseURI: 'https://dojang.example/' }
});

test('all eight Taegeuk photo sets get a stable new cache key without mutating source data', () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'poomsae-data.js'), 'utf8'), context);
  const data = context.window.PoomsaePhotoData;
  const original = JSON.stringify(data);
  const sets = data.sets.filter(set => /^taegeuk-[1-8]$/.test(set.id));
  assert.equal(sets.length, 8);
  for (const set of sets) {
    const labels = set.cards.map(card => card.label);
    assert.equal(labels.length >= 4, true, set.id + ' has four bookend cards');
    assert.equal(labels.slice(0, 2).join('|'), '차렷|준비', set.id + ' opening labels are preserved');
    assert.equal(labels.slice(-2).join('|'), '바로|쉬어', set.id + ' closing labels are preserved');
    assert.equal(labels.filter(label => ['차렷', '준비', '바로', '쉬어'].includes(label)).length, 4, set.id + ' has exactly four bookend labels');
    for (const card of set.cards) {
      const oldURL = new URL(card.image, 'https://dojang.example/');
      const nextURL = new URL(safeImage(card.image));
      assert.notEqual(nextURL.href, oldURL.href, card.image + ' bypasses the old URL cache');
      assert.equal(nextURL.origin, oldURL.origin);
      assert.equal(nextURL.pathname, oldURL.pathname, 'Server still resolves the same file');
      assert.equal(nextURL.search, '?v=' + revision);
      assert.equal(safeImage(card.image), nextURL.href, 'No timestamp or per-render cache churn');
      assert.equal(safeImage(nextURL.href), nextURL.href, 'Revision is not duplicated');
    }
  }
  assert.equal(JSON.stringify(data), original, 'Steps, decimal links, captions and dimensions unchanged');
});

test('only Taegeuk 1–8 step photos change to the Taegeuk cache key', () => {
  for (const image of [
    '/assets/poomsae/basic-stance/step-001.webp',
    '/assets/poomsae/required/step-001.webp',
    '/assets/poomsae/taegeuk-9/step-001.webp',
    '/assets/poomsae/taegeuk-1/other.webp'
  ]) assert.equal(safeImage(image), new URL(image, 'https://dojang.example/').href);
});

test('care photos get their own stable cache key without changing the Taegeuk key', () => {
  for (const image of [
    '/assets/poomsae/care/belt-01-1.webp',
    '/assets/poomsae/care/belt-07-2.webp',
    '/assets/poomsae/care/dobok-08-2.webp',
    '/assets/poomsae/care/dobok-09-1.webp'
  ]) {
    const result = new URL(safeImage(image));
    assert.equal(result.search, '?v=' + careRevision);
    assert.equal(safeImage(result.href), result.href);
  }
  const taegeuk = new URL(safeImage('/assets/poomsae/taegeuk-1/step-001.webp'));
  assert.equal(taegeuk.search, '?v=' + revision);
  for (const image of ['/assets/poomsae/care/other-01-1.webp', '/assets/poomsae/care/belt-01-3.webp']) {
    assert.equal(safeImage(image), new URL(image, 'https://dojang.example/').href);
  }
});

test('revision preserves other query parameters and fragments and replaces stale revisions', () => {
  const result = new URL(safeImage('/assets/poomsae/taegeuk-8/step-024.webp?view=detail&v=old#photo'));
  assert.equal(result.pathname, '/assets/poomsae/taegeuk-8/step-024.webp');
  assert.equal(result.searchParams.get('view'), 'detail');
  assert.deepEqual(result.searchParams.getAll('v'), [revision]);
  assert.equal(result.hash, '#photo');
});

test('cache revision retains the existing same-origin image safety checks', () => {
  for (const value of [
    null, undefined, 1, '', ' ',
    'https://other.example/assets/poomsae/taegeuk-1/step-001.webp',
    '//other.example/assets/poomsae/taegeuk-1/step-001.webp',
    'javascript:alert(1)', 'data:image/webp;base64,AA=='
  ]) assert.equal(safeImage(value), '', String(value));
});

test('linked-pair photos in the latest application HTML use the same photo cache revision', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(/\/poomsae-study\.js\?v=20261216-if102/.test(html), 'updated poomsae-study script bypasses stale browser cache');
  assert.ok(/\/poomsae-study\.css\?v=20261216-if102/.test(html), 'poomsae-study stylesheet shares the same cache revision');
  assert.ok(source.includes('function photoGroup(cards, cls, concealName)'), 'linked photos are rendered through photoGroup');
  assert.ok(source.includes('const src = safeImage(card.image);'), 'photoGroup applies shared cache revision via safeImage');
});
