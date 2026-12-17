const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const core = read('sb-core.js');
const coreCss = read('sb-core.css');
const home = read('sb-home.js');
const equip = read('sb-equip.js');
const weekday = read('sb-weekday.js');
const weekdayCss = read('sb-weekday.css');
const records = read('sb-records.js');
const recordsCss = read('sb-records.css');
const index = read('index.html');

test('cache sb29, live if104 preserved, version label v100', () => {
  assert.match(index, /sb-core\.js\?v=20261217-sb29/);
  assert.match(index, /if104/);
  assert.match(core, /VERSION = "20261217-sb29"/);
  assert.match(core, /새 스케치북 v110/);
});

test('font weight 800 everywhere in sketchbook, big stage symmetric padding', () => {
  for (const src of [coreCss, read('sb-equip.css'), read('sb-home.css'), recordsCss, weekdayCss, core, home, equip, weekday, records]) {
    assert.doesNotMatch(src, /font-weight: 700;|fontWeight = "700"/);
  }
  assert.match(coreCss, /padding: 56px 36px 56px;/);
  assert.match(coreCss, /\.sb-big-stage\.has-hud \{\n  padding-top: 72px;\n  padding-bottom: 72px;/);
});

test('refresh keeps position, big screen entry cleans setting connections', () => {
  assert.match(home, /ifirst_sb_pos_v1/);
  assert.match(home, /var pos = loadPos\(\);/);
  assert.match(home, /큰화면으로 넘어가면 설정 화면의 연결·타이머를 끊는다/);
  assert.match(weekday, /saveSbPos\("mon", activeSub\)/);
  assert.match(weekday, /saveSbPos\("wed", activeSub\)/);
  assert.match(weekday, /saveSbPos\("fri", activeSub\)/);
});

test('vehicle: no duplicate launch button; draw sample never persisted as picked', () => {
  assert.match(equip, /하단 공통 \[화면 전환\] 버튼을 숨겨 중복을 없앤다/);
  assert.match(equip, /function persistDraw\(\)/);
  assert.match(equip, /샘플로 뽑힌 이름이 영구 기록에 남아 동명 실제 아이가 제외되지 않게/);
  assert.match(equip, /var isSample = !!st\.rosterIsSample;/);
});

test('roulette under 2 items is not silently replaced, interval total remaining, tue hub links', () => {
  assert.doesNotMatch(weekday, /items\.length < 2\) items = WHEEL_PRESETS/);
  assert.match(weekday, /프리셋으로 몰래 바꾸지 않고 부족한 상태를 그대로 보여 준다/);
  assert.match(weekday, /function totalRemainSec\(\)/);
  assert.match(weekday, /전체 남은 /);
  assert.match(weekday, /\["vehicle", "🚌 차량 추적"\]/);
  assert.match(weekday, /\["wifi", "📶 와이파이 QR"\]/);
});

test('wednesday: listen range split, defaults restored, quiz all/min-1, look 3s, care steps', () => {
  assert.match(weekday, /var listenForms =/);
  assert.doesNotMatch(weekday, /activeIds\.length < 4/);
  assert.match(weekday, /var listenCueCount = 0;/);
  assert.match(weekday, /var listenGapMs = 3000;/);
  assert.match(weekday, /출제 범위는 최소 1장 이상 선택해 주세요/);
  assert.match(weekday, /var allBtn = mk\("button"/);
  assert.match(weekday, /var autoSec = 3;/);
  assert.match(weekday, /secBtn\.disabled = false;/);
  assert.match(weekday, /\{ unitLabel: "단계" \}/);
  assert.match(weekday, /연속 정답!/);
});

test('friday dodge: count voice, editor validation, draft guard, long card fit', () => {
  assert.match(weekday, /숫자 음성 켜짐/);
  assert.match(weekday, /function speakCount\(sec\)/);
  assert.match(weekday, /사용 중인 능력이 .*최소 3개 이상 켜 주세요/);
  assert.match(weekday, /function preserveDraft\(host\)/);
  assert.match(weekday, /sbw-dodge-name[\s\S]{0,200}fitTextInBox\(nm, nm/);
  assert.match(weekdayCss, /\.sbw-dodge-desc \{[\s\S]{0,400}overflow-wrap: anywhere;/);
});

test('charades: no duplicate words, reset needs confirmation', () => {
  assert.match(weekday, /주제가 겹쳐도 같은 단어는 한 번만 출제한다/);
  assert.match(weekday, /내가 만든 주제가 사라져요 · 한 번 더 누르면 복원/);
});

test('jump records: 10 rows fit, entry and ranking filters split', () => {
  assert.match(records, /is-dense/);
  assert.match(recordsCss, /\.sbr-big-list\.is-dense \.sbr-big-row/);
  assert.match(records, /입력 종목·시간과 순위 필터는 따로 둔다/);
  assert.doesNotMatch(records, /state\.bestEvent = sel\.value;\n      render\(\);\n    \}\)\);\n    fields\.appendChild\(labeledSelect\("측정 시간"/);
});
