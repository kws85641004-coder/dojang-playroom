const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v123 sb42, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-weekday\.js\?v=20261217-sb42/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v123/);
});

test('연결 동작 구령은 사진 순서대로 서기+동작을 읽는다', () => {
  const wd = read('sb-weekday.js');
  assert.match(wd, /function entrySpeechText\(e\)/);
  assert.match(wd, /e\.cards\.map\(function \(c\)/);
  assert.match(wd, /\(c\.stance \+ " "\)/);
  /* 구령 읽기·퀴즈 정답·듣고 맞추기 모두 같은 순서로 읽는다 */
  assert.match(wd, /entrySpeechText\(e\) \+ \(e\.desc/);
  assert.match(wd, /"정답은 " \+ entrySpeechText\(cur\.entry\)/);
  assert.match(wd, /e\.num \+ "동작\. " \+ entrySpeechText\(e\)/);
  /* 서기를 몰아서 먼저 읽는 옛 방식은 없다 */
  assert.doesNotMatch(wd, /e\.stance \? \(e\.stance \+ ", "\)/);
});

test('태극 2장 10동작 구령 문장', () => {
  global.window = {};
  require(path.join(root, 'poomsae-data.js'));
  const set = window.PoomsaePhotoData.sets.find((s) => s.id === 'taegeuk-2');
  const grp = set.cards.filter((c) => /^11\./.test(c.step));
  assert.equal(grp.length, 2);
  const speech = grp.map((c) => (c.stance ? c.stance + ' ' : '') + c.label).join(', ');
  assert.equal(speech, '앞 굽이 앞 차기, 앞 굽이 얼굴 반대 지르기');
});
